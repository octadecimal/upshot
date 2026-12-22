import { randomUUID } from "node:crypto";
import { join } from "node:path";

import type { ActivityReport } from "../../shared/activity-report.ts";
import type { ReceiverDemo } from "../../demo/index.ts";
import type { PlanDocument, PlanSource } from "../../shared/plan.ts";
import { ActivityLog } from "../activity/index.ts";
import { isRegistered } from "../builder/index.ts";
import { type Database, openDatabase } from "../database/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { addReadings, ReaderStore } from "../quota/index.ts";
import { SectionStore } from "../sections/index.ts";
import type { Cli, T3Sync } from "../t3-sync/index.ts";
import { type FolderWatcher, type MachineActivity, Snapshots } from "../snapshots/index.ts";

export { type DemoCoreOptions, openDemoCore } from "./demo.ts";

export interface DataCoreOptions {
  /** The folder that holds `.upshot-dashboard`. */
  home: string;
  build: string;
  version: string;
  runId?: string;
  workerFile?: string;
  cli?: Cli;
  now?: () => number;
  watchFolders?: (changed: () => void) => FolderWatcher;
}

/** Everything that the server knows, apart from who asks. */
export interface DataCore {
  /** The folder that holds `.upshot-dashboard`. A demo's is a temporary one. */
  home: string;
  /** Whether the data is invented. Nothing may then be read or started for it. */
  isDemo: boolean;
  receiverDemo?: ReceiverDemo;
  sync?: T3Sync;
  activityReport?: (project: string, grant: string, key: Uint8Array) => ActivityReport;
  history?: Pick<Snapshots, "sampleHistory" | "localHistory">;
  followMachines?: (machines: MachineActivity) => void;
  /** The current state, and every change to it. */
  sections: SectionStore;
  /** The app's one database, which the areas of later slices share. */
  database: Database;
  /** The whole text of one version of a plan, or null when there is no such version. */
  plan: (projectId: string, plan: string, source: PlanSource) => PlanDocument | null;
  /** The time that the data is about. The demo's clock stands still. */
  now: () => number;
  /** Whether a project is registered now. The last scan may be older than that. It throws when the system cannot say. */
  isRegistered: (projectId: string) => boolean;
  /** Builds every section again, and resolves when that is done. */
  refresh: () => Promise<void>;
  /**
   * Stops the checks and closes the database at once, then resolves when the worker ended. The worker waits for
   * a Git command that runs, so a caller that cannot wait still leaves a closed database. It may be called twice.
   */
  close: () => Promise<void>;
}

/**
 * Opens the data behind the dashboard and starts to keep it current. It throws `DatabaseRefused` when the app's
 * file comes from a newer version. Whoever opens it also closes it.
 */
export function openDataCore({ home, build, version, runId = randomUUID(), workerFile = WORKER, now = () => Date.now(), cli, watchFolders }: DataCoreOptions): DataCore {
  const database = openDatabase(openPrivateFolder(home, { create: true }).path);
  const sections = new SectionStore(now);
  const server = { runId, version, build, startedAt: new Date(now()).toISOString() };
  sections.set({ name: "server", data: { ...server, ready: false } });
  const readers = new ReaderStore(database);
  const snapshots = new Snapshots({
    home, workerFile, cli, sections, activity: new ActivityLog(database), now, watchFolders,
    addReadings: (quota) => addReadings(quota, readers.list(), now()),
  });
  database.watch("quota", () => { snapshots.publishQuota(); });
  let closing: Promise<void> | null = null;
  void snapshots.refresh().then(() => {
    if (closing !== null) return;
    const held = sections.get("server");
    // The settings may have been added meanwhile.
    sections.set({ name: "server", data: { ...(held?.name === "server" ? held.data : server), ready: true } });
  });
  return {
    home,
    isDemo: false,
    sync: snapshots.sync,
    activityReport: (project, grant, key) => snapshots.localActivity(project, grant, key).report,
    history: {
      sampleHistory: targets => { snapshots.sampleHistory(targets); },
      localHistory: (project, scope, key, signal) => snapshots.localHistory(project, scope, key, signal),
    },
    followMachines: machines => { snapshots.followMachines(machines); },
    sections,
    database,
    plan: (projectId, plan, source) => snapshots.plan(projectId, plan, source),
    now,
    isRegistered: (projectId) => isRegistered(home, projectId),
    refresh: () => snapshots.refresh(),
    close: () => {
      if (closing === null) {
        closing = snapshots.close();
        // Nothing writes any more: a run that still waits for the worker ends without an answer.
        database.close();
      }
      return closing;
    },
  };
}

/** A built module has the worker beside it. */
const WORKER = join(import.meta.dirname, "worker.mjs");
