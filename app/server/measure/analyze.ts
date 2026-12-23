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
  draftRuns: number;
  cancelledRuns: number;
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
    validatePackageMedianMinutes: number | null;
    fullRunsPerSliceMedian: number | null;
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
  missingData: {
    runsWithoutJobs: number;
    failedRunsWithoutJobs: number;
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

type RunKind = "full" | "draft" | "cancelled" | "other";

interface ClassifiedRun {
  run: ExportedRun;
  jobs: ExportedJob[] | null;
  kind: RunKind;
  failedSteps: string[];
  durationMinutes: number | null;
  completedAt: string | null;
}

function resolveJobs(run: ExportedRun, jobsByRun: JobsByRunKey): ExportedJob[] | null {
  if (run.jobs !== null) return run.jobs;
  const exact = jobsByRun.get(runJobKey(run.databaseId, run.attempt));
  if (exact !== undefined) return exact;
  return jobsByRun.get(runJobKey(run.databaseId, null)) ?? null;
}

function isJourneyName(name: string): boolean {
  return /journey/i.test(name);
}

function isDraftJobName(name: string): boolean {
  return /^draft(?:\s|\()/i.test(name.trim());
}

function classifyRun(run: ExportedRun, jobs: ExportedJob[] | null): ClassifiedRun {
  const startIso = run.startedAt ?? run.createdAt;
  const endIso = run.updatedAt;
  const durationMinutes =
    startIso !== null && endIso !== null && Date.parse(endIso) >= Date.parse(startIso)
      ? (Date.parse(endIso) - Date.parse(startIso)) / 60_000
      : null;

  let completedAt = endIso;
  if (jobs !== null && jobs.length > 0) {
    let maxJobMs = completedAt !== null ? Date.parse(completedAt) : Number.NEGATIVE_INFINITY;
    for (const job of jobs) {
      if (job.completedAt === null) continue;
      const ms = Date.parse(job.completedAt);
      if (ms > maxJobMs) {
        maxJobMs = ms;
        completedAt = job.completedAt;
      }
    }
  }

  const conclusion = (run.conclusion ?? "").toLowerCase();
  if (conclusion === "cancelled") {
    return { run, jobs, kind: "cancelled", failedSteps: [], durationMinutes, completedAt };
  }

  const failedSteps: string[] = [];
  if (FAILED_CONCLUSIONS.has(conclusion)) {
    if (jobs !== null && jobs.length > 0) {
      for (const job of jobs) {
        const jobFailedSteps = job.steps.filter((step) => FAILED_CONCLUSIONS.has((step.conclusion ?? "").toLowerCase()));
        if (jobFailedSteps.length > 0) {
          for (const step of jobFailedSteps) failedSteps.push(step.name);
        } else if (FAILED_CONCLUSIONS.has((job.conclusion ?? "").toLowerCase())) {
          failedSteps.push(job.name);
        }
      }
    }
  }

  if (jobs !== null && jobs.length > 0) {
    const ranJourneys = jobs.some((job) => {
      if (isJourneyName(job.name) && COMPLETED_CONCLUSIONS.has((job.conclusion ?? "").toLowerCase())) return true;
      return job.steps.some((step) => isJourneyName(step.name) && COMPLETED_CONCLUSIONS.has((step.conclusion ?? "").toLowerCase()));
    });
    if (ranJourneys) {
      return { run, jobs, kind: "full", failedSteps, durationMinutes, completedAt };
    }
    const isDraft = run.isDraft === true || jobs.some((job) => isDraftJobName(job.name));
    return { run, jobs, kind: isDraft ? "draft" : "other", failedSteps, durationMinutes, completedAt };
  }

  // Without job/step details, a non-cancelled Validate package PR run is treated as a full run
  // unless explicitly marked draft, and counted in `missingData.runsWithoutJobs`.
  const kind: RunKind = run.isDraft === true ? "draft" : "full";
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
  const runTime = run.createdAt ?? run.startedAt;
  if (runTime === null) return candidates[candidates.length - 1] ?? null;
  const runMs = Date.parse(runTime);
  for (const pr of candidates) {
    const startMs = pr.createdAt !== null ? Date.parse(pr.createdAt) : Number.NEGATIVE_INFINITY;
    const endIso = pr.mergedAt ?? pr.closedAt;
    const endMs = endIso !== null ? Date.parse(endIso) + 60_000 : Number.POSITIVE_INFINITY;
    if (runMs >= startMs - 60_000 && runMs <= endMs) return pr;
  }
  const prior = candidates.filter((pr) => pr.createdAt !== null && Date.parse(pr.createdAt) <= runMs);
  return prior[prior.length - 1] ?? candidates[candidates.length - 1] ?? null;
}

function increment(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

function runnerWaitsSeconds(runs: readonly ClassifiedRun[]): number[] {
  const waits: number[] = [];
  for (const { run, jobs } of runs) {
    let usedJobWaits = false;
    if (jobs !== null && jobs.length > 0) {
      for (const job of jobs) {
        if (job.createdAt !== null && job.startedAt !== null) {
          const diff = (Date.parse(job.startedAt) - Date.parse(job.createdAt)) / 1000;
          if (diff >= 0) {
            waits.push(diff);
            usedJobWaits = true;
          }
        }
      }
      if (!usedJobWaits && run.createdAt !== null) {
        const starts = jobs
          .map((job) => (job.startedAt !== null ? Date.parse(job.startedAt) : Number.POSITIVE_INFINITY))
          .filter((ms) => Number.isFinite(ms));
        const earliest = starts.length > 0 ? Math.min(...starts) : null;
        if (earliest !== null) {
          const diff = (earliest - Date.parse(run.createdAt)) / 1000;
          if (diff >= 0) {
            waits.push(diff);
            usedJobWaits = true;
          }
        }
      }
    }
    if (!usedJobWaits && run.createdAt !== null && run.startedAt !== null) {
      const diff = (Date.parse(run.startedAt) - Date.parse(run.createdAt)) / 1000;
      if (diff >= 0) waits.push(diff);
    }
  }
  return waits;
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

  const prs = allPrs.filter((pr) => inWindow(pr.createdAt ?? pr.mergedAt, fromMs, toMs));
  const dedupedRuns = deduplicateRuns(allRuns).filter((run) => inWindow(run.createdAt ?? run.startedAt, fromMs, toMs));

  const classifiedAllRuns = dedupedRuns.map((run) => classifyRun(run, resolveJobs(run, jobsByRun)));
  const vpPrRuns = classifiedAllRuns.filter((item) => isValidatePackagePrRun(item.run));

  const prsByBranch = new Map<string, ExportedPr[]>();
  for (const pr of prs) {
    if (pr.headRefName === "") continue;
    const list = prsByBranch.get(pr.headRefName) ?? [];
    list.push(pr);
    prsByBranch.set(pr.headRefName, list);
  }
  for (const list of prsByBranch.values()) {
    list.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.number - b.number);
  }

  const runsByPr = new Map<number, ClassifiedRun[]>();
  for (const item of vpPrRuns) {
    const matched = matchRunToPr(item.run, prsByBranch.get(item.run.headBranch) ?? []);
    if (matched === null) continue;
    const list = runsByPr.get(matched.number) ?? [];
    list.push(item);
    runsByPr.set(matched.number, list);
  }

  let bookkeepingMerged = 0;
  let totalMerged = 0;
  let bookkeepingAll = 0;
  let prsWithoutLineCounts = 0;
  const unmatchedPrs: UnmatchedPr[] = [];
  const prsBySlice = new Map<string, ExportedPr[]>();
  const slicesByPr = new Map<number, string[]>();

  for (const pr of prs) {
    if (pr.additions === null || pr.deletions === null) prsWithoutLineCounts += 1;
    const merged = pr.state === "MERGED" || pr.mergedAt !== null;
    if (merged) totalMerged += 1;

    const bookkeeping = isBookkeepingBranch(pr.headRefName);
    if (bookkeeping) {
      bookkeepingAll += 1;
      if (merged) bookkeepingMerged += 1;
    }

    const matchedSlices = bookkeeping ? [] : matchPrSlices(pr);
    slicesByPr.set(pr.number, matchedSlices);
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

  // Missing data counts across Validate package PR runs
  let runsWithoutJobs = 0;
  let failedRunsWithoutJobs = 0;
  let runsWithoutTimings = 0;
  for (const item of vpPrRuns) {
    if (item.jobs === null) {
      runsWithoutJobs += 1;
      if (FAILED_CONCLUSIONS.has((item.run.conclusion ?? "").toLowerCase())) failedRunsWithoutJobs += 1;
    }
    if (item.durationMinutes === null) runsWithoutTimings += 1;
  }

  // Per-slice metrics
  const sliceEntries: SliceMeasure[] = [];
  const uniqueSliceRunKeys = new Set<string>();
  const sliceFullDurations: number[] = [];
  const repoFailedSteps: Record<string, number> = {};

  for (const [ref, slicePrs] of [...prsBySlice.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sortedPrs = [...slicePrs].sort((a, b) => a.number - b.number);
    const seenRunKeys = new Set<string>();
    let fullRuns = 0;
    let draftRuns = 0;
    let cancelledRuns = 0;
    let reruns = 0;
    let failedRuns = 0;
    const failedRunsByStep: Record<string, number> = {};

    for (const pr of sortedPrs) {
      for (const item of runsByPr.get(pr.number) ?? []) {
        const key = runJobKey(item.run.databaseId, item.run.attempt);
        if (seenRunKeys.has(key)) continue;
        seenRunKeys.add(key);

        if (item.run.attempt > 1) reruns += 1;
        if (item.kind === "full") fullRuns += 1;
        else if (item.kind === "draft") draftRuns += 1;
        else if (item.kind === "cancelled") cancelledRuns += 1;

        const isFailed = FAILED_CONCLUSIONS.has((item.run.conclusion ?? "").toLowerCase());
        if (isFailed) {
          failedRuns += 1;
          for (const step of item.failedSteps) increment(failedRunsByStep, step);
        }

        // Repository-wide slice aggregates deduplicate shared-PR runs by run key
        if (!uniqueSliceRunKeys.has(key)) {
          uniqueSliceRunKeys.add(key);
          if (item.kind === "full" && COMPLETED_CONCLUSIONS.has((item.run.conclusion ?? "").toLowerCase()) && item.durationMinutes !== null) {
            sliceFullDurations.push(item.durationMinutes);
          }
          if (isFailed) {
            for (const step of item.failedSteps) increment(repoFailedSteps, step);
          }
        }
      }
    }

    const mergedPrs = sortedPrs.filter((pr) => pr.createdAt !== null && pr.mergedAt !== null);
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
      draftRuns,
      cancelledRuns,
      reruns,
      failedRuns,
      failedRunsByStep,
      timeToMergeMinutes,
      changedLines,
    });
  }

  const slicesWithRuns = sliceEntries.filter((s) => s.fullRuns + s.draftRuns + s.cancelledRuns > 0);
  const fullRunsPerSliceMedian = median(slicesWithRuns.map((s) => s.fullRuns));
  const slicesWithFailedRun = {
    failed: slicesWithRuns.filter((s) => s.failedRuns > 0).length,
    total: slicesWithRuns.length,
  };

  // Longest wait after green (all merged PRs and slice merged PRs)
  let longestWaitAfterGreen: WaitAfterGreen | null = null;
  let longestSliceWaitAfterGreen: WaitAfterGreen | null = null;
  for (const pr of prs) {
    if (pr.mergedAt === null) continue;
    const mergedMs = Date.parse(pr.mergedAt);
    const greenRuns = (runsByPr.get(pr.number) ?? []).filter(
      (item) =>
        (item.run.conclusion ?? "").toLowerCase() === "success" &&
        item.completedAt !== null &&
        Date.parse(item.completedAt) <= mergedMs,
    );
    if (greenRuns.length === 0) continue;
    greenRuns.sort((a, b) => Date.parse(a.completedAt ?? "") - Date.parse(b.completedAt ?? ""));
    const lastGreen = greenRuns[greenRuns.length - 1];
    if (lastGreen?.completedAt === null || lastGreen === undefined) continue;
    const waitMinutes = (mergedMs - Date.parse(lastGreen.completedAt)) / 60_000;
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

  const waits = runnerWaitsSeconds(vpPrRuns);
  unmatchedPrs.sort((a, b) => a.number - b.number);

  return {
    dates: {
      requested: { from: fromStr, to: toStr },
      observed: {
        prs: observedRange(prs.map((pr) => pr.createdAt ?? pr.mergedAt)),
        runs: observedRange(dedupedRuns.map((run) => run.createdAt ?? run.startedAt)),
      },
    },
    repository: {
      bookkeeping: {
        bookkeepingMerged,
        totalMerged,
        share: totalMerged > 0 ? bookkeepingMerged / totalMerged : null,
        bookkeepingAll,
        totalAll: prs.length,
      },
      validatePackageMedianMinutes: median(sliceFullDurations),
      fullRunsPerSliceMedian,
      slicesWithFailedRun,
      failedRunsByStep: repoFailedSteps,
      longestWaitAfterGreen,
      longestSliceWaitAfterGreen,
      runnerWait: {
        sampleCount: waits.length,
        medianSeconds: median(waits),
        maxSeconds: waits.length > 0 ? Math.max(...waits) : null,
      },
    },
    slices: sliceEntries,
    unmatchedPrs,
    missingData: {
      runsWithoutJobs,
      failedRunsWithoutJobs,
      prsWithoutLineCounts,
      runsWithoutTimings,
    },
  };
}
