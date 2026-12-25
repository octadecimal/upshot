import type { DateWindow, MeasureReport, WaitAfterGreen } from "./analyze.ts";

function formatRange(range: DateWindow): string {
  if (range.from === null && range.to === null) return "none";
  return `${range.from ?? "?"} .. ${range.to ?? "?"}`;
}

function formatMinutes(minutes: number | null): string {
  return minutes === null ? "n/a" : `${minutes.toFixed(1)} min`;
}

function formatSeconds(seconds: number | null): string {
  return seconds === null ? "n/a" : `${seconds.toFixed(1)} s`;
}

function formatWait(wait: WaitAfterGreen | null): string {
  if (wait === null) return "n/a";
  const label = wait.slices.length > 0 ? wait.slices.join(", ") : wait.branch;
  return `${formatMinutes(wait.minutes)} (PR #${String(wait.pr)}, ${label}; green ${wait.lastGreenAt} -> merged ${wait.mergedAt})`;
}

/** Formats a baseline report as deterministic plain text. */
export function formatMeasureText(report: MeasureReport): string {
  const lines: string[] = [];
  const { dates, repository, slices, unmatchedPrs, missingData } = report;

  lines.push("Baseline measurement");
  lines.push(`Requested dates: ${formatRange(dates.requested)}`);
  lines.push(`Observed PR dates: ${formatRange(dates.observed.prs)}`);
  lines.push(`Observed run dates: ${formatRange(dates.observed.runs)}`);
  lines.push("");

  lines.push("Repository");
  const bk = repository.bookkeeping;
  const shareText = bk.share === null ? "n/a" : `${(bk.share * 100).toFixed(1)}%`;
  lines.push(`  Bookkeeping share: ${String(bk.bookkeepingMerged)}/${String(bk.totalMerged)} merged (${shareText}; ${String(bk.bookkeepingAll)}/${String(bk.totalAll)} all PRs)`);
  lines.push(`  Full-run evidence: ${repository.fullRunEvidence}`);
  lines.push(`  Validate package median (observed full slice runs): ${formatMinutes(repository.validatePackageMedianMinutes)}`);
  lines.push(`  Full CI runs per slice (observed median): ${repository.fullRunsPerSliceMedian === null ? "n/a" : repository.fullRunsPerSliceMedian.toFixed(1)}`);
  if (repository.fullRunEvidence !== "observed") {
    const estRuns = repository.estimated.fullRunsPerSliceMedian === null ? "n/a" : repository.estimated.fullRunsPerSliceMedian.toFixed(1);
    lines.push(
      `  Estimated (including runs without job details): ${formatMinutes(repository.estimated.validatePackageMedianMinutes)} median, ${estRuns} runs/slice`,
    );
  }
  lines.push(`  Slices with a failed run: ${String(repository.slicesWithFailedRun.failed)}/${String(repository.slicesWithFailedRun.total)}`);
  lines.push(`  Longest wait after green (all merged PRs): ${formatWait(repository.longestWaitAfterGreen)}`);
  lines.push(`  Longest wait after green (slice PRs): ${formatWait(repository.longestSliceWaitAfterGreen)}`);
  if (repository.runnerWait.sampleCount > 0) {
    lines.push(
      `  Wait for runners: median ${formatSeconds(repository.runnerWait.medianSeconds)}, max ${formatSeconds(repository.runnerWait.maxSeconds)} (${String(repository.runnerWait.sampleCount)} job samples)`,
    );
  } else {
    lines.push("  Wait for runners: unavailable (requires per-job createdAt and startedAt from REST API)");
  }

  const stepEntries = Object.entries(repository.failedRunsByStep).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (stepEntries.length > 0) {
    lines.push("  Failed runs by step:");
    for (const [step, count] of stepEntries) lines.push(`    ${String(count)}  ${step}`);
  }
  lines.push("");

  lines.push(`Slices (${String(slices.length)})`);
  if (slices.length === 0) {
    lines.push("  none");
  } else {
    for (const slice of slices) {
      const prsText = slice.prs.map((n) => `#${String(n)}`).join(", ");
      const linesText = slice.changedLines === null ? "n/a" : `${String(slice.changedLines)} lines`;
      lines.push(
        `  ${slice.ref}  PRs: ${prsText}  full: ${String(slice.fullRuns)}  unknown: ${String(slice.unknownFullRuns)}  draft: ${String(slice.draftRuns)}  other: ${String(slice.otherRuns)}  cancelled: ${String(slice.cancelledRuns)}  unfinished: ${String(slice.unfinishedRuns)}  reruns: ${String(slice.reruns)}  failed: ${String(slice.failedRuns)}  merge: ${formatMinutes(slice.timeToMergeMinutes)}  changed: ${linesText}`,
      );
      const sliceSteps = Object.entries(slice.failedRunsByStep).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      for (const [step, count] of sliceSteps) {
        lines.push(`    failed step: ${String(count)}  ${step}`);
      }
    }
  }
  lines.push("");

  lines.push(`Unmatched PRs (${String(unmatchedPrs.length)})`);
  if (unmatchedPrs.length === 0) {
    lines.push("  none");
  } else {
    for (const pr of unmatchedPrs) {
      lines.push(`  #${String(pr.number)}  ${pr.branch}  [${pr.state}]  ${pr.title}`);
    }
  }

  lines.push("");
  lines.push(`Token use per slice and coordinator run: ${report.tokenUse}`);

  const missingParts: string[] = [];
  if (missingData.runsWithoutJobs > 0) missingParts.push(`${String(missingData.runsWithoutJobs)} runs without jobs`);
  if (missingData.failedRunsWithoutJobs > 0) missingParts.push(`${String(missingData.failedRunsWithoutJobs)} failed runs without jobs`);
  if (missingData.missingEarlierAttempts > 0) missingParts.push(`${String(missingData.missingEarlierAttempts)} missing earlier attempts`);
  if (missingData.runsWithoutRunnerWait > 0) missingParts.push(`${String(missingData.runsWithoutRunnerWait)} runs without runner wait`);
  if (missingData.mergesWithoutEligibleGreen > 0) missingParts.push(`${String(missingData.mergesWithoutEligibleGreen)} merges without eligible green`);
  if (missingData.prsWithoutLineCounts > 0) missingParts.push(`${String(missingData.prsWithoutLineCounts)} PRs without line counts`);
  if (missingData.runsWithoutTimings > 0) missingParts.push(`${String(missingData.runsWithoutTimings)} runs without timings`);
  if (missingParts.length > 0) {
    lines.push("");
    lines.push(`Missing data: ${missingParts.join(", ")}`);
  }

  return lines.join("\n");
}
