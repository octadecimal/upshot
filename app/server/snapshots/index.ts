import { randomBytes } from "node:crypto";

import type { HubSection, PhoneHubSection } from "../../shared/hub.ts";
import { isSameSource, type PlanContent, type PlanDocument, type PlanSource } from "../../shared/plan.ts";
import { type AvailableProject, overviewOf, type ProjectSection } from "../../shared/project.ts";
import { isRunning } from "../../shared/timeline/index.ts";
import type { QuotaPool, QuotaSection } from "../../shared/quota.ts";
import { isHubSection, isPhoneHubSection, isProjectSection, type SectionName } from "../../shared/sections.ts";
import type { ActivityLog } from "../activity/index.ts";
import { HistorySamples, readLocalActivity, readLocalHistory, storeFolder } from "../builder/index.ts";
import { versionKey } from "../plans/index.ts";
import { type Cli, T3Sync } from "../t3-sync/index.ts";
import { type PhoneHubBuild, SAMPLE_FRESH_MS, type Report, type Sample, type Scan, type Target } from "../protocol/index.ts";
import type { SectionStore } from "../sections/index.ts";
import { NoAnswer, type NoAnswerReason, SnapshotClient } from "./client.ts";
import { CombinedActivity } from "./combined.ts";
import { phoneHubBeside } from "./phone-hub.ts";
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
  /** The registered folder that `target` is about. */
  root?: string | null;
  discoveryComplete?: boolean;
  hasProjectFolders?: boolean;
  stored?: ProjectSection;
  live?: ProjectSection;
  phoneHub?: PhoneHubBuild;
  combined?: CombinedActivity;
  samples: Sample[];
  accepted: Sample[];
  projected?: Sample[];
  suppressions?: Map<string, Sample[]>;
  proofs: Map<Sample, string | null>;
  contents: Map<string, PlanContent>;
  pools: QuotaPool[];
}

function sameRun(a: Sample, b: Sample): boolean {
  return a.sessionKey === b.sessionKey && a.attemptId === b.attemptId && a.checkout === b.checkout
    && a.executionEnvironment === b.executionEnvironment && a.crossEnvironmentParent === b.crossEnvironmentParent;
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
  readonly #localChildKey = randomBytes(32);
  readonly #history = new Map<string, { scope: string; samples: HistorySamples }>();
  #burst: NodeJS.Timeout | null = null;
  #running: Promise<void> = Promise.resolve();
  /** The run that has not started yet. Every wish until then joins it. */
  #next: Promise<void> | null = null;
  /** The stored readings of the last scan. */
  #quota: QuotaSection | null = null;
  #rebuildWanted = true;
  #rebuiltAt = 0;
  #closed = false;
  #sampleExpiry: NodeJS.Timeout | undefined;

  constructor(options: SnapshotOptions) {
    this.#options = options;
    this.sync = new T3Sync({ home: options.home, now: options.now, cli: options.cli, healthChanged: id => { this.#publishFolderCoverage(id); }, changed: (id, samples) => {
      if (!samples.length && this.#history.has(id) && !this.sync.status().enabled) this.#history.delete(id);
      const held = this.#projects.get(id);
      if (!held || this.#closed) return;
      held.samples = samples;
      held.accepted = held.accepted.filter(old => samples.some(sample => sameRun(old, sample)));
      for (const sample of held.proofs.keys()) {
        if (!samples.includes(sample)) held.proofs.delete(sample);
      }
      held.fingerprint = "";
      // A hung or restarting worker must not extend a sample's lifetime.
      if (held.stored) {
        this.#publishProject(id, held);
        if (this.#scan) this.#publishOverview(this.#scan);
      }
      this.#scheduleSampleExpiry();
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

  #publishFolderCoverage(id?: string): void {
    if (this.#closed) return;
    for (const [key, held] of this.#projects) {
      if (held.hasProjectFolders && (id === undefined || key === id)) this.#publishProject(key, held);
    }
    if (this.#scan) this.#publishOverview(this.#scan);
  }

  followMachines(machines: MachineActivity): void {
    this.#machines = machines;
    this.#publishActivity();
  }

  localActivity(projectId: string, grantId: string, correlationKey: Uint8Array) {
    const held = this.#projects.get(projectId);
    const now = this.#options.now();
    const activity = this.#sampledActivity(projectId, held, now);
    const project = held?.live && this.#currentProject(held.live, held, activity.samples);
    const nativeTurns = new Map(project?.tasks?.flatMap(task => task.source?.endsWith("-hook") && isRunning(task) && task.reportedAt !== null
      ? [[task.id, Date.parse(task.reportedAt)] as const] : []) ?? []);
    // Keep the original checkout evidence and strip the child flag if a later list withdrew it.
    const current = activity.samples.some(sample => sample.verifiedChild) ? this.sync.activity(projectId, now).samples : [];
    const samples = activity.samples.map(sample => sample.verifiedChild
      && !current.some(fresh => fresh.verifiedChild && sameRun(sample, fresh))
      ? { ...sample, verifiedChild: undefined } : sample);
    return readLocalActivity({ projectId, grantId, correlationKey, now, store: storeFolder(this.#options.home),
      checkouts: activity.samples.map(sample => sample.checkout), discoveryComplete: held?.discoveryComplete === true && !activity.uncovered && !held.hasProjectFolders,
      samples, sampleHealth: activity.sampleHealth, nativeTurns });
  }

  sampleHistory(targets: readonly { project: string; scope: string; ready: boolean }[]): void {
    const eligible = new Map(targets.map(target => [target.project, target.scope]));
    for (const [project, memory] of this.#history) if (eligible.get(project) !== memory.scope) this.#history.delete(project);
    const now = this.#options.now();
    for (const { project, scope, ready } of targets) {
      const held = this.#projects.get(project);
      if (!held?.target) { this.#history.delete(project); continue; }
      const activity = this.#sampledActivity(project, held, now);
      if (activity.sampleHealth === "disabled") { this.#history.delete(project); continue; }
      const current = this.#history.get(project);
      if (!current && !ready) continue;
      const memory = current ?? { scope, samples: new HistorySamples() };
      this.#history.set(project, memory);
      memory.samples.observe(activity.samples, now, activity.uncovered || activity.sampleHealth !== "ok");
    }
  }

  localHistory(project: string, scope: string, key: Uint8Array, signal: AbortSignal) {
    const now = this.#options.now();
    const held = this.#projects.get(project)?.stored;
    const memory = this.#history.get(project);
    const enabled = this.sync.status().enabled;
    const root = this.#scan?.projects.find(({ id }) => id === project)?.root ?? null;
    return readLocalHistory({ store: storeFolder(this.#options.home), project, root, key, now, signal,
      ...(held?.state === "available" && { titles: held }),
      ...(enabled && { samples: memory?.scope === scope ? memory.samples.read(now)
        : { samples: [], missing: 1, omittedGroups: 0, omittedEvents: 0 } }) });
  }

  #sampledActivity(id: string, held: Held | undefined, now: number) {
    const raw = this.sync.activity(id, now);
    const accepted = held?.accepted ?? [];
    const samples = accepted.filter(old => old.observedAt <= now && now - old.observedAt < SAMPLE_FRESH_MS &&
      raw.samples.some(sample => sameRun(old, sample)));
    // Until the build completes, a fresh poll can keep an existing proof but cannot renew its clock.
    const uncovered = raw.deferred || raw.samples.some(sample => !samples.some(old => sameRun(old, sample)));
    return { samples, uncovered, sampleHealth: raw.sampleHealth };
  }

  #scheduleSampleExpiry(): void {
    clearTimeout(this.#sampleExpiry);
    if (this.#closed) return;
    const next = Math.min(...[...this.#projects.values()].flatMap(held =>
      held.accepted.map(sample => sample.observedAt + SAMPLE_FRESH_MS)));
    if (!Number.isFinite(next)) return;
    this.#sampleExpiry = setTimeout(() => {
      const now = this.#options.now();
      for (const [id, held] of this.#projects) {
        const current = held.accepted.filter(sample => now - sample.observedAt < SAMPLE_FRESH_MS);
        if (current.length === held.accepted.length) continue;
        held.accepted = current;
        this.#publishProject(id, held);
      }
      if (this.#scan) this.#publishOverview(this.#scan);
      this.#scheduleSampleExpiry();
    }, Math.max(1, next - this.#options.now())).unref();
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
    const { uncovered, samples, sampleHealth } = this.#sampledActivity(id, held, now());
    let data = this.#currentProject(held.live, held, samples);
    if (data.state === "available" && (uncovered || sampleHealth === "failed" || sampleHealth === "unread")) {
      data = { ...data, activeCount: { ...data.activeCount, coverage: "incomplete" } };
    }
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
    if (data.state === "available" && held.hasProjectFolders && sampleHealth !== "disabled") {
      data = { ...data, activeCount: { ...data.activeCount, coverage: "incomplete" } };
    }
    if (activityOnly && !data.sharing && (before === undefined || !("sharing" in before.data))) return;
    if (data.subagents === undefined && data.state === "available") {
      try {
        const at = now();
        const local = this.localActivity(id, "local-observations", this.#localChildKey);
        if (local.report.children) {
          const { subagents, childUntil, work, duplicates } = new CombinedActivity().collect([
            { id: "local", name: "This PC", report: local.report, deadline: Infinity },
          ], at, performance.now());
          const duplicateRows = new Set(duplicates);
          const byTask = Map.groupBy([...work, ...duplicates], row => local.ids.get(row.key));
          const tasks = data.tasks.flatMap(task => {
            const rows = byTask.get(task.id);
            const row = rows?.length === 1 ? rows[0] : undefined;
            if (row?.observedAt !== Date.parse(task.reportedAt ?? "") || !isRunning(task)) return [task];
            if (duplicateRows.has(row)) return [];
            const until = childUntil.get(row.key);
            if (until === undefined) return [task];
            return [{ ...task, verifiedChildUntil: Math.floor(until), ...(row.attributionConflict && {
              title: task.role, sliceRef: null, planKey: undefined, project: undefined,
            }) }];
          });
          const activeCount = tasks.length === data.tasks.length ? data.activeCount
            : { ...data.activeCount, verified: tasks.filter(isRunning).length };
          data = { ...data, subagents, tasks, activeCount };
        }
      } catch { /* A failed observation read leaves child coverage unknown. */ }
    }
    if (activityOnly && before?.stale) {
      sections.updateStale({ name, data });
    } else sections.set({ name, data });
    this.#publishPhoneHub(id, held);
  }

  /** A phone's Hub follows each change of the project section, which decides what of the activity may be in it. */
  #publishPhoneHub(id: string, { phoneHub }: Held): void {
    if (phoneHub === undefined) return;
    const { sections } = this.#options;
    const content = { name: `phone-hub:${id}` as const, data: phoneHubBeside(phoneHub, this.#section(id)) };
    // Its plans are as old as those of the PC's Hub.
    if (sections.get(`hub:${id}`)?.stale) sections.updateStale(content);
    else sections.set(content);
  }

  #currentProject(live: ProjectSection, held: Held, samples: Sample[]): ProjectSection {
    const stored = held.stored;
    if (live.state !== "available" || stored?.state !== "available" || live === stored) return live;
    const removed = held.projected?.filter(sample => !samples.includes(sample)) ?? [];
    if (!removed.length) return live;
    if (!samples.length) return stored;
    const tasks = live.tasks.filter(task => !removed.some(sample =>
      task.id === "t3-" + sample.sessionKey.slice(0, 16) && task.reportedAt === new Date(sample.observedAt).toISOString()));
    const represented = new Set(tasks.map(task => task.id));
    for (const task of stored.tasks) {
      if (represented.has(task.id) || held.suppressions?.get(task.id)?.some(sample => samples.includes(sample))) continue;
      tasks.push(task);
    }
    return { ...live, tasks, activeCount: { coverage: "incomplete", verified: tasks.filter(task =>
      task.active && task.evidence === "current").length } };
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
    clearTimeout(this.#sampleExpiry);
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
    // What T3 said about the folder that a project left is dropped before the new folder is built with it.
    if (scan.projects.some(({ id, root }) => {
      const held = this.#projects.get(id);
      return held?.target !== undefined && held.root !== root;
    })) this.#followT3(scan);
    for (const { id, name, root, fingerprint } of scan.projects) {
      const held = this.#projects.get(id) ?? {
        fingerprint: "", samples: [], accepted: [], proofs: new Map<Sample, string | null>(),
        contents: new Map<string, PlanContent>(), pools: [],
      };
      if (!rebuild && held.fingerprint === fingerprint) continue;
      this.#projects.set(id, held);
      // It counts as built even when that fails, so that a project that cannot be built is not tried at every check.
      held.fingerprint = fingerprint;
      // A poll may have finished while another project was building.
      await this.#build({ id, name, root, held, at: held.samples.length ? now() : at, fresh: rebuild });
      if (this.#isClosed()) return;
      this.#publishOverview(scan);
      this.publishQuota();
    }
    this.#followT3(scan);
  }

  #followT3(scan: Scan): void {
    this.sync.follow(new Map(scan.projects.flatMap(({ id, root }) => {
      const held = this.#projects.get(id);
      return root && held?.target && held.root === root ? [[id, { ...held.target, root }] as const] : [];
    })));
  }

  async #build({ id, name, root, held, at, fresh }: { id: string; name: string; root: string | null; held: Held; at: number; fresh: boolean }): Promise<void> {
    const { sections } = this.#options;
    const { samples } = held;
    try {
      const sampleProofs = samples.flatMap((sample, index) => {
        const proof = held.proofs.get(sample);
        return proof === undefined ? [] : [{ index, proof }];
      });
      const built = await this.#client.project({ now: at, id, fresh, known: [...held.contents.keys()], samples, sampleProofs });
      if (this.#isClosed() || held.samples !== samples) return;
      held.target = built.target;
      held.root = root;
      held.discoveryComplete = built.discoveryComplete === true;
      held.hasProjectFolders = built.hasProjectFolders === true;
      held.accepted = (built.sampleIndexes ?? []).flatMap(index => {
        const sample = samples[index];
        return sample ? [sample] : [];
      });
      held.projected = held.accepted;
      held.suppressions = new Map((built.liveSuppressions ?? []).map(({ taskId, sampleIndexes }) => [
        taskId, sampleIndexes.flatMap(index => {
          const sample = samples[index];
          return sample ? [sample] : [];
        }),
      ]));
      for (const { index, proof } of built.sampleProofs ?? []) {
        const sample = samples[index];
        if (sample) held.proofs.set(sample, proof);
      }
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
      held.phoneHub = built.phoneHub;
      this.#scheduleSampleExpiry();
      const hub = built.hub.status === "available" && built.hub.projects
        ? { ...built.hub, projects: built.hub.projects.map(({ name }) => ({ name })) }
        : built.hub;
      sections.set({ name: `hub:${id}`, data: hub });
      this.#publishProject(id, held);
    } catch (error) {
      if (this.#isClosed() || held.samples !== samples) return;
      held.discoveryComplete = false;
      if (samples.length) held.fingerprint = "";
      const unavailable = { id, name, status: "unavailable", reason: "no-answer" } as const;
      if (this.#hubSection(id)?.status === "available") sections.markStale(`hub:${id}`, reasonOf(error));
      else sections.set({ name: `hub:${id}`, data: unavailable });
      if (this.#phoneHubSection(id)?.status === "available") sections.markStale(`phone-hub:${id}`, reasonOf(error));
      // Each later change of the project section sends this again, so it may not keep an older reason.
      else held.phoneHub = { section: unavailable, activity: [] };
      if (this.#section(id)?.state === "available") sections.markStale(`project:${id}`, reasonOf(error));
      else {
        held.live = { id, name, state: "unavailable", reason: "no-answer" };
        this.#publishProject(id, held);
      }
      this.#publishPhoneHub(id, held);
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
      this.#options.sections.remove(`hub:${id}`);
      this.#options.sections.remove(`phone-hub:${id}`);
    }
  }

  /** The overview names every registered project, so it waits until each of them has a section. */
  #publishOverview(scan: Scan): void {
    const projects = scan.projects.flatMap(({ id }) => this.#section(id) ?? []);
    if (projects.length === scan.projects.length) this.#options.sections.set({ name: "overview", data: overviewOf(projects) });
  }

  #section(id: string): ProjectSection | undefined {
    const section = this.#options.sections.get(`project:${id}`);
    return section !== undefined && isProjectSection(section) ? section.data : undefined;
  }

  #hubSection(id: string): HubSection | undefined {
    const section = this.#options.sections.get(`hub:${id}`);
    return section !== undefined && isHubSection(section) ? section.data : undefined;
  }

  #phoneHubSection(id: string): PhoneHubSection | undefined {
    const section = this.#options.sections.get(`phone-hub:${id}`);
    return section !== undefined && isPhoneHubSection(section) ? section.data : undefined;
  }

  /** It may close while a run waits for the worker. */
  #isClosed(): boolean {
    return this.#closed;
  }

  #names(): SectionName[] {
    return [
      ...[...this.#projects.keys()].flatMap((id): SectionName[] => [`project:${id}`, `hub:${id}`, `phone-hub:${id}`]),
      "overview",
      "quota",
    ];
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
