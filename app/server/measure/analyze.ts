import { type ExportedJob, type ExportedPr, type ExportedRun, type JobsByRunKey, runJobKey } from "./schema.ts";

export interface DateWindow {
  from: string | null;
  to: string | null;
}

export interface WaitAfterGreen {
  pr: number;
  branch: string;
  slices: string[];
  minutes: number;
  lastGreenAt: string;
  mergedAt: string;
}

export interface SliceMeasure {
  ref: string;
  prs: number[];
  fullRuns: number;
  unknownFullRuns: number;
  draftRuns: number;
  otherRuns: number;
  cancelledRuns: number;
  unfinishedRuns: number;
  reruns: number;
  failedRuns: number;
  failedRunsByStep: Record<string, number>;
  timeToMergeMinutes: number | null;
  changedLines: number | null;
}

export interface UnmatchedPr {
  number: number;
  title: string;
  branch: string;
  state: string;
}

export type FullRunEvidence = "observed" | "partial" | "missing_jobs";

export interface MeasureReport {
  dates: {
    requested: DateWindow;
    observed: {
      prs: DateWindow;
      runs: DateWindow;
    };
  };
  repository: {
    bookkeeping: {
      bookkeepingMerged: number;
      totalMerged: number;
      share: number | null;
      bookkeepingAll: number;
      totalAll: number;
    };
    fullRunEvidence: FullRunEvidence;
    validatePackageMedianMinutes: number | null;
    fullRunsPerSliceMedian: number | null;
    estimated: {
      validatePackageMedianMinutes: number | null;
      fullRunsPerSliceMedian: number | null;
    };
    slicesWithFailedRun: { failed: number; total: number };
    failedRunsByStep: Record<string, number>;
    longestWaitAfterGreen: WaitAfterGreen | null;
    longestSliceWaitAfterGreen: WaitAfterGreen | null;
    runnerWait: {
      sampleCount: number;
      medianSeconds: number | null;
      maxSeconds: number | null;
    };
  };
  slices: SliceMeasure[];
  unmatchedPrs: UnmatchedPr[];
  /** No export the command reads holds token counts, so this is always unknown. */
  tokenUse: "unknown";
  missingData: {
    runsWithoutJobs: number;
    failedRunsWithoutJobs: number;
    missingEarlierAttempts: number;
    runsWithoutRunnerWait: number;
    mergesWithoutEligibleGreen: number;
    prsWithoutLineCounts: number;
    runsWithoutTimings: number;
  };
}

export interface MeasureOptions {
  from?: string | null;
  to?: string | null;
}

const BOOKKEEPING_BRANCH = /^(?:plan-|build-)/;
const NON_SLICE_BRANCH_PREFIX = /^(?:plan-|build-|release-|pr-?|fix-|feat-|chore-|docs-|ci-|test-|refactor-|revert-|dependabot)/;
const SLICE_HEADER_LINE = /^Slice:\s+([a-z0-9][a-z0-9-]*\/(?:\d+[a-z]?|[A-Z][a-z]?))\s*$/i;
const SLICE_BRANCH_NAME = /^([a-z0-9][a-z0-9-]*)-(\d+[a-z]?)$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const COMPLETED_CONCLUSIONS = new Set(["success", "failure", "timed_out"]);
const FAILED_CONCLUSIONS = new Set(["failure", "timed_out"]);
const NON_JOURNEY_STEP_PREFIX = /^(?:fetch|post|set up|setup|install|download|upload|cache|checkout|complete)\b/i;
const NON_JOURNEY_JOB_PREFIX = /^(?:draft|fetch|setup|changes)\b/i;
/** Narrow grace window (ms) for GitHub check/job completion timestamps settling just after merge on the merged revision. */
const GREEN_AFTER_MERGE_TOLERANCE_MS = 120_000;

/** Parses a `--from` or `--to` bound into epoch milliseconds (inclusive). */
export function parseDateBound(value: string, bound: "from" | "to"): number {
  const trimmed = value.trim();
  const iso = DATE_ONLY.test(trimmed)
    ? `${trimmed}${bound === "from" ? "T00:00:00.000Z" : "T23:59:59.999Z"}`
    : trimmed;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`Invalid --${bound} date: ${value}`);
  return ms;
}

export function isBookkeepingBranch(branch: string): boolean {
  return BOOKKEEPING_BRANCH.test(branch);
}

/** Extracts contiguous leading `Slice: <plan>/<id>` lines from a PR description. */
export function sliceRefsFromBody(body: string): string[] {
  const refs: string[] = [];
  const seen = new Set<string>();
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let started = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!started && line === "") continue;
    const match = SLICE_HEADER_LINE.exec(line);
    if (match === null) break;
    started = true;
    const ref = match[1];
    if (ref !== undefined && !seen.has(ref)) {
      seen.add(ref);
      refs.push(ref);
    }
  }
  return refs;
}

/** Infers a slice reference from a branch name such as `upshot-5-1` or `dh/dashboard-restore-3`. */
export function sliceRefFromBranch(branch: string): string | null {
  if (branch === "" || isBookkeepingBranch(branch)) return null;
  const bare = branch.includes("/") ? branch.slice(branch.indexOf("/") + 1) : branch;
  if (bare.includes("/") || NON_SLICE_BRANCH_PREFIX.test(bare)) return null;
  const match = SLICE_BRANCH_NAME.exec(bare);
  if (match === null) return null;
  const plan = match[1];
  const id = match[2];
  return plan !== undefined && id !== undefined ? `${plan}/${id}` : null;
}

/** Matches a PR to zero, one, or several slices via `Slice:` lines first, then branch name. */
export function matchPrSlices(pr: ExportedPr): string[] {
  const fromBody = sliceRefsFromBody(pr.body);
  if (fromBody.length > 0) return fromBody;
  const fromBranch = sliceRefFromBranch(pr.headRefName);
  return fromBranch === null ? [] : [fromBranch];
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  return left !== undefined && right !== undefined ? (left + right) / 2 : null;
}

function observedRange(timestamps: readonly (string | null)[]): DateWindow {
  let minMs = Number.POSITIVE_INFINITY;
  let maxMs = Number.NEGATIVE_INFINITY;
  let minIso: string | null = null;
  let maxIso: string | null = null;
  for (const ts of timestamps) {
    if (ts === null) continue;
    const ms = Date.parse(ts);
    if (Number.isNaN(ms)) continue;
    if (ms < minMs) {
      minMs = ms;
      minIso = ts;
    }
    if (ms > maxMs) {
      maxMs = ms;
      maxIso = ts;
    }
  }
  return { from: minIso, to: maxIso };
}

function inWindow(timestamp: string | null, fromMs: number | null, toMs: number | null): boolean {
  if (fromMs === null && toMs === null) return true;
  if (timestamp === null) return false;
  const ms = Date.parse(timestamp);
  if (Number.isNaN(ms)) return false;
  if (fromMs !== null && ms < fromMs) return false;
  if (toMs !== null && ms > toMs) return false;
  return true;
}

/** The timestamp used to place a run in a date window (startedAt for reruns since GitHub retains original createdAt). */
function runEventTimestamp(run: ExportedRun): string | null {
  return run.attempt > 1 ? (run.startedAt ?? run.createdAt) : (run.createdAt ?? run.startedAt);
}

type RunKind = "full" | "unknown" | "draft" | "other" | "cancelled" | "unfinished";

interface ClassifiedRun {
  run: ExportedRun;
  jobs: ExportedJob[] | null;
  kind: RunKind;
  failedSteps: string[];
  durationMinutes: number | null;
  completedAt: string | null;
}

/**
 * Resolves jobs for a run without ever borrowing another attempt's jobs.
 * Untagged jobs (`attempt === null`) are used only when this is the sole recorded attempt (`attempt === 1` and `attemptCount === 1`).
 */
function resolveJobs(run: ExportedRun, jobsByRun: JobsByRunKey, attemptCount: number): ExportedJob[] | null {
  if (run.jobs !== null) return run.jobs;
  const exact = jobsByRun.get(runJobKey(run.databaseId, run.attempt));
  if (exact !== undefined) return exact;
  if (run.attempt === 1 && attemptCount === 1) return jobsByRun.get(runJobKey(run.databaseId, null)) ?? null;
  return null;
}

/** True for an actual browser journey test step, excluding setup/fetch/upload steps that merely mention journeys. */
export function isJourneyTestStep(name: string): boolean {
  const trimmed = name.trim();
  if (NON_JOURNEY_STEP_PREFIX.test(trimmed)) return false;
  return /\bjourneys?\b/i.test(trimmed);
}

/** True for a dedicated browser journey job (Slice 2+), excluding draft/fetch/setup/changes jobs. */
export function isJourneyJob(name: string): boolean {
  const trimmed = name.trim();
  if (NON_JOURNEY_JOB_PREFIX.test(trimmed)) return false;
  return /\bjourneys?\b/i.test(trimmed);
}

function isDraftJobName(name: string): boolean {
  return /^draft(?:\s|\()/i.test(name.trim());
}

function classifyRun(run: ExportedRun, jobs: ExportedJob[] | null): ClassifiedRun {
  // Prefer actual job completion timestamps over mutable `run.updatedAt`.
  let completedAt: string | null = null;
  let earliestJobStart: string | null = null;
  if (jobs !== null && jobs.length > 0) {
    let maxJobMs = Number.NEGATIVE_INFINITY;
    let minJobStartMs = Number.POSITIVE_INFINITY;
    for (const job of jobs) {
      if (job.completedAt !== null) {
        const ms = Date.parse(job.completedAt);
        if (ms > maxJobMs) {
          maxJobMs = ms;
          completedAt = job.completedAt;
        }
      }
      if (job.startedAt !== null) {
        const ms = Date.parse(job.startedAt);
        if (ms < minJobStartMs) {
          minJobStartMs = ms;
          earliestJobStart = job.startedAt;
        }
      }
    }
  }
  completedAt ??= run.updatedAt;

  const startIso = run.startedAt ?? earliestJobStart ?? (run.attempt === 1 ? run.createdAt : null);
  const durationMinutes =
    startIso !== null && completedAt !== null && Date.parse(completedAt) >= Date.parse(startIso)
      ? (Date.parse(completedAt) - Date.parse(startIso)) / 60_000
      : null;

  const status = (run.status ?? "").toLowerCase();
  const conclusion = (run.conclusion ?? "").toLowerCase();

  if (conclusion === "cancelled") {
    return { run, jobs, kind: "cancelled", failedSteps: [], durationMinutes, completedAt };
  }
  if ((status !== "" && status !== "completed") || conclusion === "") {
    return { run, jobs, kind: "unfinished", failedSteps: [], durationMinutes: null, completedAt: null };
  }

  const failedSteps: string[] = [];
  if (FAILED_CONCLUSIONS.has(conclusion) && jobs !== null && jobs.length > 0) {
    for (const job of jobs) {
      const jobFailedSteps = job.steps.filter((step) => FAILED_CONCLUSIONS.has((step.conclusion ?? "").toLowerCase()));
      if (jobFailedSteps.length > 0) {
        for (const step of jobFailedSteps) failedSteps.push(step.name);
      } else if (FAILED_CONCLUSIONS.has((job.conclusion ?? "").toLowerCase())) {
        failedSteps.push(job.name);
      }
    }
  }

  if (jobs !== null && jobs.length > 0) {
    const ranJourneys = jobs.some((job) => {
      if (isJourneyJob(job.name)) {
        if (job.steps.length === 0) return COMPLETED_CONCLUSIONS.has((job.conclusion ?? "").toLowerCase());
        return job.steps.some(
          (step) => !NON_JOURNEY_STEP_PREFIX.test(step.name.trim()) && COMPLETED_CONCLUSIONS.has((step.conclusion ?? "").toLowerCase()),
        );
      }
      return job.steps.some((step) => isJourneyTestStep(step.name) && COMPLETED_CONCLUSIONS.has((step.conclusion ?? "").toLowerCase()));
    });
    if (ranJourneys) {
      return { run, jobs, kind: "full", failedSteps, durationMinutes, completedAt };
    }
    const isDraft = run.isDraft === true || jobs.some((job) => isDraftJobName(job.name));
    return { run, jobs, kind: isDraft ? "draft" : "other", failedSteps, durationMinutes, completedAt };
  }

  // Without job/step details, never assert that journeys actually ran.
  const kind: RunKind = run.isDraft === true ? "draft" : "unknown";
  return { run, jobs: null, kind, failedSteps, durationMinutes, completedAt };
}

function isValidatePackagePrRun(run: ExportedRun): boolean {
  const wfOk = run.workflowName === null || run.workflowName === "Validate package";
  const eventOk = run.event === null || run.event === "pull_request" || run.event === "pull_request_target";
  return wfOk && eventOk;
}

function deduplicateRuns(runs: readonly ExportedRun[]): ExportedRun[] {
  const byKey = new Map<string, ExportedRun>();
  for (const run of runs) {
    const key = runJobKey(run.databaseId, run.attempt);
    if (!byKey.has(key)) byKey.set(key, run);
  }
  return [...byKey.values()];
}

function matchRunToPr(run: ExportedRun, candidates: readonly ExportedPr[]): ExportedPr | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0] ?? null;
  const runTime = runEventTimestamp(run);
  if (runTime === null) return candidates[candidates.length - 1] ?? null;
  const runMs = Date.parse(runTime);
  for (const pr of candidates) {
    const startMs = pr.createdAt !== null ? Date.parse(pr.createdAt) : Number.NEGATIVE_INFINITY;
    const endIso = pr.mergedAt ?? pr.closedAt;
    const endMs = endIso !== null ? Date.parse(endIso) + GREEN_AFTER_MERGE_TOLERANCE_MS : Number.POSITIVE_INFINITY;
    if (runMs >= startMs - 60_000 && runMs <= endMs) return pr;
  }
  const prior = candidates.filter((pr) => pr.createdAt !== null && Date.parse(pr.createdAt) <= runMs);
  return prior[prior.length - 1] ?? candidates[candidates.length - 1] ?? null;
}

function increment(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

/**
 * Computes runner queue wait strictly from explicit per-job `createdAt` and `startedAt`.
 * Never falls back to `run.startedAt - run.createdAt` (which is 0 on first attempts and measures rerun delay on reruns).
 */
function collectRunnerWaits(runs: readonly ClassifiedRun[]): { waits: number[]; runsWithoutRunnerWait: number } {
  const waits: number[] = [];
  let runsWithoutRunnerWait = 0;
  for (const { jobs } of runs) {
    let runHadWait = false;
    if (jobs !== null && jobs.length > 0) {
      for (const job of jobs) {
        if (job.createdAt !== null && job.startedAt !== null) {
          const diff = (Date.parse(job.startedAt) - Date.parse(job.createdAt)) / 1000;
          if (diff >= 0) {
            waits.push(diff);
            runHadWait = true;
          }
        }
      }
    }
    if (!runHadWait) runsWithoutRunnerWait += 1;
  }
  return { waits, runsWithoutRunnerWait };
}

function countMissingEarlierAttempts(runs: readonly ExportedRun[]): number {
  const attemptsByRunId = new Map<number, Set<number>>();
  for (const run of runs) {
    const set = attemptsByRunId.get(run.databaseId) ?? new Set<number>();
    set.add(run.attempt);
    attemptsByRunId.set(run.databaseId, set);
  }
  let missing = 0;
  for (const attempts of attemptsByRunId.values()) {
    const maxAttempt = Math.max(...attempts);
    for (let a = 1; a < maxAttempt; a += 1) {
      if (!attempts.has(a)) missing += 1;
    }
  }
  return missing;
}

/** True when a green run is valid preceding (or narrowly settling) evidence for a merged PR. */
function isPrecedingGreenForMerge(item: ClassifiedRun, pr: ExportedPr, mergedMs: number): boolean {
  if ((item.run.conclusion ?? "").toLowerCase() !== "success") return false;
  if (item.completedAt === null) return false;
  // Reject stale prior revisions whenever both the merged PR SHA and run SHA are known.
  if (pr.headRefOid !== null && item.run.headSha !== null && pr.headRefOid !== item.run.headSha) return false;

  const completedMs = Date.parse(item.completedAt);
  if (completedMs <= mergedMs) return true;

  // Narrow tolerance when check/job metadata settles just after merge on the same revision.
  if (completedMs > mergedMs + GREEN_AFTER_MERGE_TOLERANCE_MS) return false;
  const startIso = item.run.startedAt ?? item.run.createdAt;
  if (startIso === null || Date.parse(startIso) > mergedMs) return false;
  return true;
}

/** Computes the repeatable baseline report purely from exported GitHub JSON records. */
export function measureBaseline(
  allPrs: readonly ExportedPr[],
  allRuns: readonly ExportedRun[],
  jobsByRun: JobsByRunKey = new Map(),
  options: MeasureOptions = {},
): MeasureReport {
  const fromStr = options.from ?? null;
  const toStr = options.to ?? null;
  const fromMs = fromStr !== null ? parseDateBound(fromStr, "from") : null;
  const toMs = toStr !== null ? parseDateBound(toStr, "to") : null;

  const dedupedAllRuns = deduplicateRuns(allRuns);
  const attemptCountsByRunId = new Map<number, number>();
  for (const run of dedupedAllRuns) {
    attemptCountsByRunId.set(run.databaseId, (attemptCountsByRunId.get(run.databaseId) ?? 0) + 1);
  }
  const classifiedAllRuns = dedupedAllRuns.map((run) =>
    classifyRun(run, resolveJobs(run, jobsByRun, attemptCountsByRunId.get(run.databaseId) ?? 1)),
  );
  const allVpPrRuns = classifiedAllRuns.filter((item) => isValidatePackagePrRun(item.run));

  // Window runs by their own execution/creation date, independently of PR creation.
  const windowRuns = classifiedAllRuns.filter((item) => inWindow(runEventTimestamp(item.run), fromMs, toMs));
  const windowVpPrRuns = windowRuns.filter((item) => isValidatePackagePrRun(item.run));

  // Index ALL PRs by branch so runs and merges in-window still match PRs opened before `--from`.
  const allPrsByBranch = new Map<string, ExportedPr[]>();
  const slicesByPr = new Map<number, string[]>();
  for (const pr of allPrs) {
    const bookkeeping = isBookkeepingBranch(pr.headRefName);
    slicesByPr.set(pr.number, bookkeeping ? [] : matchPrSlices(pr));
    if (pr.headRefName === "") continue;
    const list = allPrsByBranch.get(pr.headRefName) ?? [];
    list.push(pr);
    allPrsByBranch.set(pr.headRefName, list);
  }
  for (const list of allPrsByBranch.values()) {
    list.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.number - b.number);
  }

  // Map ALL Validate package PR runs to PRs (used for pre-window green lookup on in-window merges).
  const allRunsByPr = new Map<number, ClassifiedRun[]>();
  for (const item of allVpPrRuns) {
    const matched = matchRunToPr(item.run, allPrsByBranch.get(item.run.headBranch) ?? []);
    if (matched === null) continue;
    const list = allRunsByPr.get(matched.number) ?? [];
    list.push(item);
    allRunsByPr.set(matched.number, list);
  }

  // Map IN-WINDOW Validate package PR runs to PRs.
  const windowRunsByPr = new Map<number, ClassifiedRun[]>();
  const prsWithWindowRuns = new Set<number>();
  for (const item of windowVpPrRuns) {
    const matched = matchRunToPr(item.run, allPrsByBranch.get(item.run.headBranch) ?? []);
    if (matched === null) continue;
    prsWithWindowRuns.add(matched.number);
    const list = windowRunsByPr.get(matched.number) ?? [];
    list.push(item);
    windowRunsByPr.set(matched.number, list);
  }

  // Window PRs: merges by `mergedAt`, PR inventory by `createdAt` or `mergedAt` in window.
  let bookkeepingMerged = 0;
  let totalMerged = 0;
  let bookkeepingAll = 0;
  let totalAll = 0;
  let prsWithoutLineCounts = 0;
  const unmatchedPrs: UnmatchedPr[] = [];
  const prsBySlice = new Map<string, ExportedPr[]>();
  const windowPrTimestamps: (string | null)[] = [];

  for (const pr of allPrs) {
    const createdInWindow = inWindow(pr.createdAt, fromMs, toMs);
    const mergedInWindow = pr.mergedAt !== null && inWindow(pr.mergedAt, fromMs, toMs);
    const hasWindowRuns = prsWithWindowRuns.has(pr.number);
    const activeInWindow = createdInWindow || mergedInWindow || hasWindowRuns;
    if (!activeInWindow) continue;

    if (createdInWindow) windowPrTimestamps.push(pr.createdAt);
    if (mergedInWindow) windowPrTimestamps.push(pr.mergedAt);

    const bookkeeping = isBookkeepingBranch(pr.headRefName);
    if (createdInWindow || mergedInWindow) {
      totalAll += 1;
      if (pr.additions === null || pr.deletions === null) prsWithoutLineCounts += 1;
      if (bookkeeping) bookkeepingAll += 1;
    }
    if (mergedInWindow) {
      totalMerged += 1;
      if (bookkeeping) bookkeepingMerged += 1;
    }

    const matchedSlices = slicesByPr.get(pr.number) ?? [];
    if (!bookkeeping && matchedSlices.length === 0) {
      unmatchedPrs.push({ number: pr.number, title: pr.title, branch: pr.headRefName, state: pr.state });
      continue;
    }
    for (const ref of matchedSlices) {
      const list = prsBySlice.get(ref) ?? [];
      list.push(pr);
      prsBySlice.set(ref, list);
    }
  }

  // Missing data counts across in-window Validate package PR runs
  let runsWithoutJobs = 0;
  let failedRunsWithoutJobs = 0;
  let runsWithoutTimings = 0;
  for (const item of windowVpPrRuns) {
    if (item.jobs === null) {
      runsWithoutJobs += 1;
      if (FAILED_CONCLUSIONS.has((item.run.conclusion ?? "").toLowerCase())) failedRunsWithoutJobs += 1;
    }
    if (item.kind !== "unfinished" && item.durationMinutes === null) runsWithoutTimings += 1;
  }
  const missingEarlierAttempts = countMissingEarlierAttempts(windowVpPrRuns.map((item) => item.run));
  const { waits: runnerWaits, runsWithoutRunnerWait } = collectRunnerWaits(windowVpPrRuns);

  // Per-slice metrics
  const sliceEntries: SliceMeasure[] = [];
  const uniqueSliceRunKeys = new Set<string>();
  const observedFullDurations: number[] = [];
  const estimatedFullDurations: number[] = [];
  const repoFailedSteps: Record<string, number> = {};

  for (const [ref, slicePrs] of [...prsBySlice.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sortedPrs = [...slicePrs].sort((a, b) => a.number - b.number);
    const seenRunKeys = new Set<string>();
    let fullRuns = 0;
    let unknownFullRuns = 0;
    let draftRuns = 0;
    let otherRuns = 0;
    let cancelledRuns = 0;
    let unfinishedRuns = 0;
    let reruns = 0;
    let failedRuns = 0;
    const failedRunsByStep: Record<string, number> = {};

    for (const pr of sortedPrs) {
      for (const item of windowRunsByPr.get(pr.number) ?? []) {
        const key = runJobKey(item.run.databaseId, item.run.attempt);
        if (seenRunKeys.has(key)) continue;
        seenRunKeys.add(key);

        if (item.run.attempt > 1) reruns += 1;
        if (item.kind === "full") fullRuns += 1;
        else if (item.kind === "unknown") unknownFullRuns += 1;
        else if (item.kind === "draft") draftRuns += 1;
        else if (item.kind === "other") otherRuns += 1;
        else if (item.kind === "cancelled") cancelledRuns += 1;
        else unfinishedRuns += 1;

        const isFailed = item.kind !== "unfinished" && FAILED_CONCLUSIONS.has((item.run.conclusion ?? "").toLowerCase());
        if (isFailed) {
          failedRuns += 1;
          for (const step of item.failedSteps) increment(failedRunsByStep, step);
        }

        if (!uniqueSliceRunKeys.has(key)) {
          uniqueSliceRunKeys.add(key);
          const completed = COMPLETED_CONCLUSIONS.has((item.run.conclusion ?? "").toLowerCase());
          if (completed && item.durationMinutes !== null) {
            if (item.kind === "full") {
              observedFullDurations.push(item.durationMinutes);
              estimatedFullDurations.push(item.durationMinutes);
            } else if (item.kind === "unknown") {
              estimatedFullDurations.push(item.durationMinutes);
            }
          }
          if (isFailed) {
            for (const step of item.failedSteps) increment(repoFailedSteps, step);
          }
        }
      }
    }

    // Only count merges within the requested window (`mergedAt <= toMs` and `>= fromMs` when bounded).
    const mergedPrs = sortedPrs.filter(
      (pr) => pr.createdAt !== null && pr.mergedAt !== null && inWindow(pr.mergedAt, fromMs, toMs),
    );
    let timeToMergeMinutes: number | null = null;
    if (mergedPrs.length > 0) {
      const starts = mergedPrs.map((pr) => Date.parse(pr.createdAt ?? ""));
      const ends = mergedPrs.map((pr) => Date.parse(pr.mergedAt ?? ""));
      const diff = (Math.max(...ends) - Math.min(...starts)) / 60_000;
      if (diff >= 0) timeToMergeMinutes = diff;
    }

    const countedPrs = sortedPrs.filter((pr) => pr.additions !== null && pr.deletions !== null);
    const changedLines =
      countedPrs.length > 0
        ? countedPrs.reduce((sum, pr) => sum + (pr.additions ?? 0) + (pr.deletions ?? 0), 0)
        : null;

    sliceEntries.push({
      ref,
      prs: sortedPrs.map((pr) => pr.number),
      fullRuns,
      unknownFullRuns,
      draftRuns,
      otherRuns,
      cancelledRuns,
      unfinishedRuns,
      reruns,
      failedRuns,
      failedRunsByStep,
      timeToMergeMinutes,
      changedLines,
    });
  }

  // Count EVERY slice with any associated run (including `other`, `unknown`, `draft`, `cancelled`, `unfinished`).
  const slicesWithRuns = sliceEntries.filter(
    (s) => s.fullRuns + s.unknownFullRuns + s.draftRuns + s.otherRuns + s.cancelledRuns + s.unfinishedRuns > 0,
  );
  const slicesWithFailedRun = {
    failed: slicesWithRuns.filter((s) => s.failedRuns > 0).length,
    total: slicesWithRuns.length,
  };

  const fullRunEvidence: FullRunEvidence =
    runsWithoutJobs === 0 ? "observed" : runsWithoutJobs === windowVpPrRuns.length ? "missing_jobs" : "partial";
  const observedFullRunsMedian = fullRunEvidence === "missing_jobs" ? null : median(slicesWithRuns.map((s) => s.fullRuns));
  const estimatedFullRunsMedian = median(slicesWithRuns.map((s) => s.fullRuns + s.unknownFullRuns));

  // Longest wait after green: evaluate merges in-window using ALL preceding green runs (even before `--from`).
  let longestWaitAfterGreen: WaitAfterGreen | null = null;
  let longestSliceWaitAfterGreen: WaitAfterGreen | null = null;
  let mergesWithoutEligibleGreen = 0;
  for (const pr of allPrs) {
    if (pr.mergedAt === null || !inWindow(pr.mergedAt, fromMs, toMs)) continue;
    const mergedMs = Date.parse(pr.mergedAt);
    const greenRuns = (allRunsByPr.get(pr.number) ?? []).filter((item) => isPrecedingGreenForMerge(item, pr, mergedMs));
    if (greenRuns.length === 0) {
      mergesWithoutEligibleGreen += 1;
      continue;
    }
    greenRuns.sort((a, b) => Date.parse(a.completedAt ?? "") - Date.parse(b.completedAt ?? ""));
    const lastGreen = greenRuns[greenRuns.length - 1];
    if (lastGreen?.completedAt === null || lastGreen === undefined) continue;
    const waitMinutes = Math.max(0, (mergedMs - Date.parse(lastGreen.completedAt)) / 60_000);
    const candidate: WaitAfterGreen = {
      pr: pr.number,
      branch: pr.headRefName,
      slices: slicesByPr.get(pr.number) ?? [],
      minutes: waitMinutes,
      lastGreenAt: lastGreen.completedAt,
      mergedAt: pr.mergedAt,
    };
    if (longestWaitAfterGreen === null || candidate.minutes > longestWaitAfterGreen.minutes) {
      longestWaitAfterGreen = candidate;
    }
    if (candidate.slices.length > 0 && (longestSliceWaitAfterGreen === null || candidate.minutes > longestSliceWaitAfterGreen.minutes)) {
      longestSliceWaitAfterGreen = candidate;
    }
  }

  unmatchedPrs.sort((a, b) => a.number - b.number);

  return {
    dates: {
      requested: { from: fromStr, to: toStr },
      observed: {
        prs: observedRange(windowPrTimestamps),
        runs: observedRange(windowRuns.map((item) => runEventTimestamp(item.run))),
      },
    },
    repository: {
      bookkeeping: {
        bookkeepingMerged,
        totalMerged,
        share: totalMerged > 0 ? bookkeepingMerged / totalMerged : null,
        bookkeepingAll,
        totalAll,
      },
      fullRunEvidence,
      validatePackageMedianMinutes: fullRunEvidence === "missing_jobs" ? null : median(observedFullDurations),
      fullRunsPerSliceMedian: observedFullRunsMedian,
      estimated: {
        validatePackageMedianMinutes: median(estimatedFullDurations),
        fullRunsPerSliceMedian: estimatedFullRunsMedian,
      },
      slicesWithFailedRun,
      failedRunsByStep: repoFailedSteps,
      longestWaitAfterGreen,
      longestSliceWaitAfterGreen,
      runnerWait: {
        sampleCount: runnerWaits.length,
        medianSeconds: median(runnerWaits),
        maxSeconds: runnerWaits.length > 0 ? Math.max(...runnerWaits) : null,
      },
    },
    slices: sliceEntries,
    unmatchedPrs,
    tokenUse: "unknown",
    missingData: {
      runsWithoutJobs,
      failedRunsWithoutJobs,
      missingEarlierAttempts,
      runsWithoutRunnerWait,
      mergesWithoutEligibleGreen,
      prsWithoutLineCounts,
      runsWithoutTimings,
    },
  };
}
