import { isSameSource, type PlanContent, type PlanDocument, type PlanSource } from "../../shared/plan.ts";
import { type AvailableProject, overviewOf, type ProjectSection } from "../../shared/project.ts";
import type { QuotaPool, QuotaSection } from "../../shared/quota.ts";
import type { SectionName } from "../../shared/sections.ts";
import type { ActivityLog } from "../activity/index.ts";
import { readLocalActivity, storeFolder } from "../builder/index.ts";
import { versionKey } from "../plans/index.ts";
import { type Cli, T3Sync } from "../t3-sync/index.ts";
import type { Report, Sample, Scan, Target } from "../protocol/index.ts";
import type { SectionStore } from "../sections/index.ts";
import { NoAnswer, type NoAnswerReason, SnapshotClient } from "./client.ts";
import { CombinedActivity } from "./combined.ts";
import { localWaits, type MachineActivity, sharedProject } from "./sharing.ts";
import { type FolderWatcher, watchFolders } from "./watcher.ts";

export type { FolderWatcher } from "./watcher.ts";
export { type MachineActivity, receivedProject } from "./sharing.ts";
export { CombinedActivity } from "./combined.ts";

const CHECK_MS = 5_000;
const REBUILD_MS = 60_000;
/** Long enough to take in a burst of file events, and too short to notice. */
const BURST_MS = 100;

/** What the server holds about a project beside its section. */
interface Held {
  fingerprint: string;
  target?: Omit<Target, "root"> | undefined;
  stored?: ProjectSection;
  live?: ProjectSection;
  combined?: CombinedActivity;
  samples: Sample[];
  contents: Map<string, PlanContent>;
  pools: QuotaPool[];
}

export interface SnapshotOptions {
  home: string;
  cli?: Cli | undefined;
  /** The built worker, or its source in a test. */
  workerFile: string;
  sections: SectionStore;
  activity: ActivityLog;
  now: () => number;
  /** Puts the readings that the server collected beside the stored ones. */
  addReadings: (quota: QuotaSection) => QuotaSection;
  watchFolders?: ((changed: () => void) => FolderWatcher) | undefined;
}

/**
 * Keeps the sections of the projects and of quota up to date. A file event is only a hint to look now: each
 * check finds what no event reported, and each rebuild finds what a check cannot see.
 */
export class Snapshots {
  readonly sync: T3Sync;
  #scan: Scan | undefined;
  #machines: MachineActivity | undefined;
  readonly #options: SnapshotOptions;
  readonly #client: SnapshotClient;
  readonly #watcher: FolderWatcher;
  readonly #check: NodeJS.Timeout;
  readonly #projects = new Map<string, Held>();
  #burst: NodeJS.Timeout | null = null;
  #running: Promise<void> = Promise.resolve();
  /** The run that has not started yet. Every wish until then joins it. */
  #next: Promise<void> | null = null;
  /** The stored readings of the last scan. */
  #quota: QuotaSection | null = null;
  #rebuildWanted = true;
  #rebuiltAt = 0;
  #closed = false;

  constructor(options: SnapshotOptions) {
    this.#options = options;
    this.sync = new T3Sync({ home: options.home, now: options.now, cli: options.cli, changed: (id, samples) => {
      const held = this.#projects.get(id);
      if (!held || this.#closed) return;
      const removed = held.samples.some(old => !samples.some(one => one.attemptId === old.attemptId));
      held.samples = samples;
      held.fingerprint = "";
      // A hung or restarting worker must not extend a sample's lifetime.
      if (removed && held.stored) {
        held.live = held.stored;
        this.#publishProject(id, held);
        if (this.#scan) this.#publishOverview(this.#scan);
      }
      void this.#look();
    } });
    this.#client = new SnapshotClient(options.workerFile, options.home);
    this.#watcher = (options.watchFolders ?? watchFolders)(() => {
      this.#burst ??= setTimeout(() => {
        this.#burst = null;
        void this.#look();
      }, BURST_MS).unref();
    });
    this.#check = setInterval(() => {
      this.#publishActivity();
      void this.#look();
    }, CHECK_MS).unref();
  }

  followMachines(machines: MachineActivity): void {
    this.#machines = machines;
    this.#publishActivity();
  }

  localActivity(projectId: string, grantId: string, correlationKey: Uint8Array) {
    const held = this.#projects.get(projectId);
    const now = this.#options.now();
    return readLocalActivity({ projectId, grantId, correlationKey, now, store: storeFolder(this.#options.home),
      checkouts: held?.target?.checkouts ?? [], ...this.sync.activity(projectId, now) });
  }

  #publishActivity(): void {
    if (!this.#machines || this.#closed) return;
    for (const [id, held] of this.#projects) {
      this.#publishProject(id, held, true);
    }
    if (this.#scan) this.#publishOverview(this.#scan);
  }

  #publishProject(id: string, held: Held, activityOnly = false): void {
    if (!held.live) return;
    const { sections, now } = this.#options;
    const name = `project:${id}` as const;
    const before = sections.get(name);
    let data = held.live;
    if (this.#machines) {
      try {
        held.combined ??= new CombinedActivity();
        data = sharedProject(data, this.#machines, held.combined, now(), (grant, key) => this.localActivity(id, grant, key));
      } catch {
        // A failed sharing read withdraws shared data while keeping the latest local projection.
        held.combined?.collect([], now(), performance.now(), null);
        data = held.stored ?? data;
        const old = before && "sharing" in before.data && before.data.sharing;
        if (old) {
          const sharing = { ...old, receiver: null, waits: localWaits(data, now(), "This PC"), localWaitsProjected: true,
            sources: old.sources.map(row => ({ ...row, status: "unavailable" })) };
          data = data.state === "available"
            ? { ...data, sharing, activeCount: { ...data.activeCount, coverage: "incomplete" } }
            : { ...data, sharing };
        }
      }
    }
    if (activityOnly && !data.sharing && (before === undefined || !("sharing" in before.data))) return;
    if (activityOnly && before?.stale) {
      sections.updateStale({ name, data });
    } else sections.set({ name, data });
  }

  /** Builds everything again, and resolves when the sections have it. */
  refresh(): Promise<void> {
    this.#rebuildWanted = true;
    this.#publishActivity();
    return this.#look();
  }

  /** The whole text of one version of a plan, or null when there is no such version. */
  plan(projectId: string, plan: string, source: PlanSource): PlanDocument | null {
    const section = this.#section(projectId);
    if (section?.state !== "available") return null;
    const version = section.planVersions.find((one) => one.plan === plan && isSameSource(one.source, source));
    const content = version === undefined ? undefined : this.#projects.get(projectId)?.contents.get(versionKey(version));
    return version === undefined || content === undefined ? null : { ...content, projectId, source: version.source };
  }

  /** Publishes the readings again, with the allowances that only a task names. Before the first scan there is nothing to publish. */
  publishQuota(): void {
    const { sections, addReadings } = this.#options;
    if (this.#quota === null || this.#isClosed()) return;
    const { coverage, pools } = this.#quota;
    const all = new Map([...this.#projects.values()].flatMap((held) => held.pools).map((pool) => [pool.id, pool]));
    for (const pool of pools) all.set(pool.id, pool);
    const stored = { coverage, pools: [...all.values()].sort((a, b) => a.id < b.id ? -1 : 1) };
    attempt(() => { sections.set({ name: "quota", data: addReadings(stored) }); });
  }

  async close(): Promise<void> {
    this.#closed = true;
    this.sync.close();
    clearInterval(this.#check);
    if (this.#burst !== null) clearTimeout(this.#burst);
    this.#watcher.close();
    await this.#client.close();
    await this.#running;
  }

  #look(): Promise<void> {
    this.#next ??= this.#running.then(() => {
      this.#next = null;
      this.#running = this.#run();
      return this.#running;
    });
    return this.#next;
  }

  async #run(): Promise<void> {
    if (this.#isClosed()) return;
    const { sections, activity, now } = this.#options;
    const at = now();
    const rebuild = this.#rebuildWanted || Math.abs(at - this.#rebuiltAt) >= REBUILD_MS;
    let scan: Scan;
    try {
      scan = await this.#client.scan(at);
    } catch (error) {
      if (!this.#isClosed()) for (const name of this.#names()) sections.markStale(name, reasonOf(error));
      return;
    }
    if (rebuild) {
      this.#rebuildWanted = false;
      this.#rebuiltAt = at;
    }
    this.#watcher.follow(scan.watch);
    this.#scan = scan;
    this.#forgetOthers(scan);
    attempt(() => { activity.keepOnly(scan.projects.map(({ id }) => id)); });
    this.#publishOverview(scan);
    this.#quota = scan.quota;
    this.publishQuota();
    for (const { id, name, fingerprint } of scan.projects) {
      const held = this.#projects.get(id) ?? { fingerprint: "", samples: [], contents: new Map<string, PlanContent>(), pools: [] };
      if (!rebuild && held.fingerprint === fingerprint) continue;
      this.#projects.set(id, held);
      // It counts as built even when that fails, so that a project that cannot be built is not tried at every check.
      held.fingerprint = fingerprint;
      // A poll may have finished while another project was building.
      await this.#build({ id, name, held, at: held.samples.length ? now() : at, fresh: rebuild });
      if (this.#isClosed()) return;
      this.#publishOverview(scan);
      this.publishQuota();
    }
    this.sync.follow(new Map(scan.projects.flatMap(({ id, root }) => {
      const target = this.#projects.get(id)?.target;
      return root && target ? [[id, { ...target, root }] as const] : [];
    })));
  }

  async #build({ id, name, held, at, fresh }: { id: string; name: string; held: Held; at: number; fresh: boolean }): Promise<void> {
    const { sections } = this.#options;
    const { samples } = held;
    try {
      const built = await this.#client.project({ now: at, id, fresh, known: [...held.contents.keys()], samples });
      if (this.#isClosed() || held.samples !== samples) return;
      held.target = built.target;
      const section = built.section.state === "available" ? this.#withQuietTasks(built.section, built.reports, at) : built.section;
      for (const content of built.contents) held.contents.set(versionKey(content), content);
      const versions = new Set(section.state === "available" ? section.planVersions.map(versionKey) : []);
      for (const key of held.contents.keys()) if (!versions.has(key)) held.contents.delete(key);
      held.pools = built.pools;
      held.stored = section;
      const tasks = built.liveTasks;
      const storedById = new Map(section.state === "available" ? section.tasks.map(task => [task.id, task]) : []);
      const data = section.state === "available" && tasks ? {
        ...section, tasks: tasks.map(task => {
          const stored = storedById.get(task.id);
          return stored?.state === task.state && stored.reportedAt === task.reportedAt ? stored : task;
        }),
        activeCount: { coverage: "incomplete" as const, verified: tasks.filter(task => task.active && task.evidence === "current").length },
      } : section;
      held.live = data;
      this.#publishProject(id, held);
    } catch (error) {
      if (this.#isClosed() || held.samples !== samples) return;
      if (samples.length) held.fingerprint = "";
      if (this.#section(id)?.state === "available") sections.markStale(`project:${id}`, reasonOf(error));
      else {
        held.live = { id, name, state: "unavailable", reason: "no-answer" };
        this.#publishProject(id, held);
      }
    }
  }

  #withQuietTasks(section: AvailableProject, reports: readonly Report[], at: number): AvailableProject {
    const { activity } = this.#options;
    let quiet = new Map<string, number>();
    attempt(() => {
      activity.record(section.id, reports);
      quiet = activity.quietTasks(section.id, at);
    });
    return {
      ...section,
      tasks: section.tasks.map((task) => {
        const since = task.active && task.evidence === "current" ? quiet.get(task.id) : undefined;
        return since === undefined ? task : { ...task, quietSince: new Date(since).toISOString() };
      }),
    };
  }

  #forgetOthers(scan: Scan): void {
    const registered = new Set(scan.projects.map(({ id }) => id));
    for (const id of this.#projects.keys()) {
      if (registered.has(id)) continue;
      this.#projects.delete(id);
      this.#options.sections.remove(`project:${id}`);
    }
  }

  /** The overview names every registered project, so it waits until each of them has a section. */
  #publishOverview(scan: Scan): void {
    const projects = scan.projects.flatMap(({ id }) => this.#section(id) ?? []);
    if (projects.length === scan.projects.length) this.#options.sections.set({ name: "overview", data: overviewOf(projects) });
  }

  #section(id: string): ProjectSection | undefined {
    const section = this.#options.sections.get(`project:${id}`);
    return section !== undefined && "state" in section.data ? section.data : undefined;
  }

  /** It may close while a run waits for the worker. */
  #isClosed(): boolean {
    return this.#closed;
  }

  #names(): SectionName[] {
    return [...[...this.#projects.keys()].map((id) => `project:${id}` as const), "overview", "quota"];
  }
}

function reasonOf(error: unknown): NoAnswerReason {
  return error instanceof NoAnswer ? error.reason : "error";
}

/** Runs something whose failure must not cost the projects their data. Without the log, only the quiet mark is missing. */
function attempt(work: () => void): void {
  try {
    work();
  } catch {
    // The next look tries again.
  }
}
