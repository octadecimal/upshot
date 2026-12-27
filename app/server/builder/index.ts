import { createHash } from "node:crypto";
import { lstatSync } from "node:fs";
import { join } from "node:path";

import type { HubSection } from "../../shared/hub.ts";
import { type PlanContent, planContentSchema } from "../../shared/plan.ts";
import { buildDashboardSnapshot, buildSliceSnapshot, checkoutName, readObservations, readPersistedCapacity, sampledSession, type LinkedCandidate, type LoadedPlans, type SnapshotMemory, type VerifiedWorktree } from "../library/index.ts";
import { loadedPlansSchema, readVersions } from "../plans/index.ts";
import type { PlanSet } from "../../shared/project.ts";
import { SNAPSHOT_DEADLINE_MS, type BuiltProject, type Request, type Sample, type SampleProofs, type Scan } from "../protocol/index.ts";
import { sampleIsCurrent } from "./activity-report.ts";
import { buildHubSection } from "./hub.ts";
import { phoneActivity, withHubActivity } from "./hub-activity.ts";
import { inspectInputs } from "./inputs.ts";
import { buildPhoneHub } from "./phone-hub.ts";
import { planSetOf, projectOf, quotaOf } from "./projection.ts";
import { readRegistrations, type Registration, storeFolder } from "./registrations.ts";
import { placeSection, placingFor } from "./repository-projects.ts";
import { byCheckout, verifySampleCheckouts } from "./sample-checkouts.ts";

export { buildHubSection } from "./hub.ts";
export { buildPhoneHub } from "./phone-hub.ts";
export { pathCleaner } from "./projection.ts";
export { activityKey, readActivityReport, readLocalActivity } from "./activity-report.ts";
export { HistorySamples } from "./history-samples.ts";
export { readLocalHistory } from "./recorded-history.ts";
export { isRegistered, readRegistrations, storeFolder } from "./registrations.ts";

/** The 3.x snapshot names the plugin that built it. The new dashboard has its own build record, so nothing is named here. */
const BUILD_INFO = { upshotVersion: null, buildHash: null };

/** Answers one request from files under `home`. It runs in the worker, because the 3.x libraries wait for Git. */
export function answer(home: string, request: Request): Scan | BuiltProject {
  if (request.ask === "scan") return scan(home, request.now);
  const registration = readRegistrations(home).find(({ id }) => id === request.id);
  if (registration === undefined) throw new Error("The project is no longer registered.");
  return readProject({
    home, registration, now: request.now, fresh: request.fresh, known: request.known,
    samples: request.samples, sampleProofs: request.sampleProofs,
  });
}

/** What a set of plans says about its slices, from their texts alone. */
export function readPlanSet(indexText: string, plans: readonly { name: string; text: string }[]): PlanSet {
  return planSetOf(buildSliceSnapshot({ indexText, plans: [...plans] }));
}

export function scan(home: string, now: number): Scan {
  const store = storeFolder(home);
  const registrations = readRegistrations(home);
  const inputs = registrations.map((registration) => inspectInputs(home, registration));
  return {
    projects: registrations.map(({ id, name, path }, index) => ({
      id, name, root: path, fingerprint: JSON.stringify([name, path, inputs[index]?.git, inputs[index]?.reports]),
    })),
    quota: quotaOf(buildDashboardSnapshot([], capacityEvidence(store, now), undefined, now, { buildInfo: BUILD_INFO })),
    watch: [store, ...["projects", "capacity", "observations"].map((name) => `${store}/${name}`), ...inputs.flatMap(({ folders }) => folders)],
  };
}

interface Evidence {
  version: 1;
  projects: unknown[];
  capacity?: NonNullable<ReturnType<typeof readPersistedCapacity>>;
  workspacePoolIds?: string[];
}

function capacityEvidence(store: string, now: number): Evidence {
  try {
    const capacity = readPersistedCapacity(store, now);
    if (capacity === null) return { version: 1, projects: [] };
    const { pools } = capacity;
    return { version: 1, projects: [], capacity, workspacePoolIds: pools.map(({ id }) => id) };
  } catch {
    return { version: 1, projects: [] };
  }
}

/** What Git said about a project the last time it was asked. Reports change far more often than plans do. */
interface GitFacts {
  inputs: string;
  parts: Partial<SnapshotMemory>;
  plans: LoadedPlans | null;
  defaultPlans: LoadedPlans | null;
  worktrees: VerifiedWorktree[];
  candidates?: Map<string, LinkedCandidate> | undefined;
  lastChecked?: string | undefined;
  lastDiscovered?: string | undefined;
  /** The plan texts of the last answer. */
  contents: Map<string, PlanContent>;
  hub?: HubSection | undefined;
}
const remembered = new Map<string, GitFacts>();

export interface ProjectRequest {
  home: string;
  registration: Registration;
  now: number;
  fresh: boolean;
  known: readonly string[];
  samples?: Sample[] | undefined;
  sampleProofs?: SampleProofs | undefined;
}

/** Builds one project. Data that does not fit the contracts makes this project unavailable, and no other. */
export function readProject(request: ProjectRequest): BuiltProject {
  const { id, name, path } = request.registration;
  try {
    if (path === null) throw new Error("The registration cannot be read.");
    return buildProject(request, path);
  } catch {
    const hub: HubSection = { id, name, status: "unavailable", reason: "invalid-data" };
    return {
      section: { id, name, state: "unavailable", reason: "invalid-data" },
      hub,
      phoneHub: buildPhoneHub(hub, []),
      reports: [],
      contents: [],
      pools: [],
    };
  }
}

function buildProject({ home, registration, now, fresh, known, samples = [], sampleProofs = [] }: ProjectRequest, path: string): BuiltProject {
  const deadline = performance.now() + SNAPSHOT_DEADLINE_MS - 1_000;
  const { id, name } = registration;
  const entry = { id, name, path };
  const inputs = inspectInputs(home, registration).git;
  const before = remembered.get(id);
  const facts: GitFacts = !fresh && before?.inputs === inputs ? before : {
    inputs, parts: {}, plans: null, defaultPlans: null, worktrees: [],
    lastChecked: before?.lastChecked, lastDiscovered: before?.lastDiscovered, contents: new Map(),
  };
  const store = storeFolder(home);
  const { projects } = readObservations(store, [entry], now);
  const capacity = capacityEvidence(store, now);
  const build = (evidence: unknown[], suppressed?: Map<string, number[]>, indexes?: Map<unknown, number>) => buildDashboardSnapshot([entry], { ...capacity, workspacePoolIds: [], projects: evidence }, id, now, {
    buildInfo: BUILD_INFO,
    taskDetails: true,
    onPlans: (plans, defaultPlans) => { facts.plans = plans; facts.defaultPlans = defaultPlans; },
    onWorktree: (worktree) => { facts.worktrees.push(worktree); },
    onCandidates: (candidates) => { facts.candidates = byCheckout(candidates, entry); },
    ...(suppressed && { onSuppressed: (taskId, by) => {
      const sampleIndexes = by.flatMap(record => {
        const index = indexes?.get(record["attemptId"]);
        return index === undefined ? [] : [index];
      });
      if (sampleIndexes.length) suppressed.set(taskId, sampleIndexes);
    } }),
    remember: <Part extends keyof SnapshotMemory>(part: Part, read: () => SnapshotMemory[Part]) => {
      if (!Object.hasOwn(facts.parts, part)) {
        const value = read();
        facts.parts[part] = value;
        return structuredClone(value);
      }
      // The builder writes into what it gets, so each snapshot has its own copy.
      const value = facts.parts[part];
      return value === undefined ? read() : structuredClone(value);
    },
  });
  const snapshot = build(projects);
  const sent = before?.contents;
  const { versions, contents, firstTexts } = readVersions(
    loadedPlansSchema.nullable().parse(facts.plans), facts.worktrees, loadedPlansSchema.nullable().parse(facts.defaultPlans),
  );
  const folders = [path, home, ...facts.worktrees.map((worktree) => worktree.path)];
  const projection = { id, name, planVersions: versions, noPlansFolder: hasNoPlansFolder(path), folders };
  const { section: unplaced, reports, pools } = projectOf(snapshot, projection);
  const root = facts.parts.root;
  // The plans are read once for each state of Git, and the activity from the records of this answer.
  const commit = facts.hub ??= buildHubSection({ id, name, root: path, gitRoot: root });
  const placing = placingFor(commit, firstTexts);
  const section = placeSection(unplaced, placing, projects[0]?.assignments ?? [], facts.worktrees);
  const hub = withHubActivity(commit, projects[0], folders, facts.worktrees, placing);
  const phoneHub = buildPhoneHub(facts.hub, phoneActivity(facts.hub, projects[0], folders));
  const target = root ? { common: createHash("sha256").update(root.commonDir).digest("hex") } : undefined;
  const display = byCheckout(facts.worktrees.map(tree => [tree.id, tree] as const), entry);
  // Sampled checkouts beyond the display are verified separately and reported by sampleIndexes.
  const discoveryComplete = target !== undefined && section.sources.worktrees === "available"
    && section.worktrees.every(tree => tree.prunable || display.has(checkoutName(entry, tree.id)));
  // Only the stored projection above may feed ActivityLog. Reuse its Git facts, never its report clock.
  const [stored] = projects;
  const records = stored?.assignments ?? [];
  const current = samples.filter(sample => sampleIsCurrent(sample, now));
  const proofs = new Map(sampleProofs.flatMap(({ index, proof }) => {
    const sample = samples[index];
    return sample ? [[sample, proof] as const] : [];
  }));
  const extra = root ? verifySampleCheckouts({
    root, home, id, samples: current.filter(sample => sample.checkout !== id), display, cached: facts === before, deadline, facts, proofs,
  }) : new Map<Sample, LinkedCandidate>();
  const liveSamples = new Set(current.filter(sample => root &&
    (((sample.checkout === id || display.has(sample.checkout)) && !proofs.has(sample)) || extra.has(sample))));
  const sessions = [...liveSamples].flatMap(sample => {
    const { checkout, sessionKey, attemptId, observedAt, state, crossEnvironmentParent } = sample;
    if (!root || crossEnvironmentParent) return [];
    const tree = extra.get(sample) ?? display.get(checkout);
    // Bound evidence and published attempts own their ages and outcomes, even after a later poll.
    if (records.some(record => record.t3AttemptId === attemptId || record.attemptId === attemptId ||
      (record.sessionKey === sessionKey && Math.max(record.observedAt, record.endedAt ?? 0) >= observedAt))) return [];
    const session = sampledSession(sessionKey, tree?.path ?? path, tree !== undefined || root.gitDir !== root.commonDir, tree?.branch);
    return [{ ...session, attemptId, observedAt, state }];
  });
  const suppressed = new Map<string, number[]>();
  const indexes = new Map(samples.flatMap((sample, index) =>
    sessions.some(session => session.attemptId === sample.attemptId) ? [[sample.attemptId, index] as const] : []));
  const liveRecords = [...records, ...sessions];
  const liveTasks = sessions.length === 0 ? undefined : placeSection(projectOf(build([{
    id, ...stored, assignmentsComplete: false, assignments: liveRecords,
  }], suppressed, indexes), projection).section, placing, liveRecords, facts.worktrees).tasks;
  facts.contents = contents;
  remembered.set(id, facts);
  return {
    section, hub, phoneHub, target, discoveryComplete, liveTasks,
    hasProjectFolders: commit.status === "available" && commit.projects?.some(project => project.folder !== undefined),
    sampleIndexes: samples.flatMap((sample, index) => liveSamples.has(sample) ? [index] : []),
    sampleProofs: samples.flatMap((sample, index) => {
      const proof = proofs.get(sample);
      return proof === undefined ? [] : [{ index, proof }];
    }),
    liveSuppressions: [...suppressed].map(([taskId, sampleIndexes]) => ({ taskId, sampleIndexes })),
    reports,
    // The planning index also decides what a text means, so a known text is sent again when it was read again.
    contents: [...contents].filter(([key, content]) => !known.includes(key) || sent?.get(key) !== content).map(([, content]) => planContentSchema.parse(content)),
    pools,
  };
}

/** Tells a project without plans from one whose folder cannot be read now. */
function hasNoPlansFolder(path: string): boolean {
  const isThere = (...name: string[]) => lstatSync(join(path, ...name), { throwIfNoEntry: false }) !== undefined;
  try {
    return isThere(".git") && !isThere("docs", "plans");
  } catch {
    return false;
  }
}
