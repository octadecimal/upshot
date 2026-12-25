import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../../..");
const ENTRY = join(ROOT, "app", "cli", "entry.ts");

const waitSchema = z.object({
  pr: z.number(),
  branch: z.string(),
  slices: z.array(z.string()),
  minutes: z.number(),
  lastGreenAt: z.string(),
  mergedAt: z.string(),
});

const reportSchema = z.object({
  dates: z.object({
    requested: z.object({ from: z.string().nullable(), to: z.string().nullable() }),
    observed: z.object({
      prs: z.object({ from: z.string().nullable(), to: z.string().nullable() }),
      runs: z.object({ from: z.string().nullable(), to: z.string().nullable() }),
    }),
  }),
  repository: z.object({
    bookkeeping: z.object({
      bookkeepingMerged: z.number(),
      totalMerged: z.number(),
      share: z.number().nullable(),
      bookkeepingAll: z.number(),
      totalAll: z.number(),
    }),
    fullRunEvidence: z.enum(["observed", "partial", "missing_jobs"]),
    validatePackageMedianMinutes: z.number().nullable(),
    fullRunsPerSliceMedian: z.number().nullable(),
    estimated: z.object({
      validatePackageMedianMinutes: z.number().nullable(),
      fullRunsPerSliceMedian: z.number().nullable(),
    }),
    slicesWithFailedRun: z.object({ failed: z.number(), total: z.number() }),
    failedRunsByStep: z.record(z.string(), z.number()),
    longestWaitAfterGreen: waitSchema.nullable(),
    longestSliceWaitAfterGreen: waitSchema.nullable(),
    runnerWait: z.object({
      sampleCount: z.number(),
      medianSeconds: z.number().nullable(),
      maxSeconds: z.number().nullable(),
    }),
  }),
  slices: z.array(z.object({
    ref: z.string(),
    prs: z.array(z.number()),
    fullRuns: z.number(),
    unknownFullRuns: z.number(),
    draftRuns: z.number(),
    otherRuns: z.number(),
    cancelledRuns: z.number(),
    unfinishedRuns: z.number(),
    reruns: z.number(),
    failedRuns: z.number(),
    failedRunsByStep: z.record(z.string(), z.number()),
    timeToMergeMinutes: z.number().nullable(),
    changedLines: z.number().nullable(),
  })),
  unmatchedPrs: z.array(z.object({
    number: z.number(),
    title: z.string(),
    branch: z.string(),
    state: z.string(),
  })),
  tokenUse: z.literal("unknown"),
  missingData: z.object({
    runsWithoutJobs: z.number(),
    failedRunsWithoutJobs: z.number(),
    missingEarlierAttempts: z.number(),
    runsWithoutRunnerWait: z.number(),
    mergesWithoutEligibleGreen: z.number(),
    prsWithoutLineCounts: z.number(),
    runsWithoutTimings: z.number(),
  }),
});

void describe("measure cli", () => {
  const temps: string[] = [];

  after(() => {
    for (const dir of temps) rmSync(dir, { recursive: true, force: true });
  });

  function writeExport(files: Record<string, unknown>, encoding: "utf8" | "utf16le-bom" = "utf8"): string {
    const dir = mkdtempSync(join(tmpdir(), "upshot-measure-"));
    temps.push(dir);
    for (const [name, value] of Object.entries(files)) {
      const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
      if (encoding === "utf16le-bom") {
        writeFileSync(join(dir, name), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]));
      } else {
        writeFileSync(join(dir, name), text, "utf8");
      }
    }
    return dir;
  }

  function runMeasure(...args: string[]) {
    const result = spawnSync(process.execPath, [ENTRY, "measure", ...args], { cwd: ROOT, encoding: "utf8" });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  it("classifies full runs, draft runs, other runs, reruns, cancelled runs, failed steps, bookkeeping, waits, and unmatched PRs", () => {
    const dir = writeExport({
      "prs.json": [
        {
          number: 10,
          title: "docs: add search plan",
          body: "Adds plan.",
          state: "MERGED",
          headRefName: "plan-search",
          createdAt: "2026-12-20T09:00:00Z",
          mergedAt: "2026-12-20T09:30:00Z",
          additions: 100,
          deletions: 0,
        },
        {
          number: 11,
          title: "docs: start search build",
          body: "Marks slices in progress.",
          state: "MERGED",
          headRefName: "build-search",
          createdAt: "2026-12-20T09:40:00Z",
          mergedAt: "2026-12-20T09:50:00Z",
          additions: 4,
          deletions: 2,
        },
        {
          number: 12,
          title: "feat: index titles",
          body: "Slice: search/1\n\nAdds title index.",
          state: "MERGED",
          headRefName: "search-1",
          createdAt: "2026-12-20T10:00:00Z",
          mergedAt: "2026-12-20T12:00:00Z",
          additions: 120,
          deletions: 30,
        },
        {
          number: 13,
          title: "feat: search box and shortcut",
          body: "Slice: search/2\nSlice: search/3\n\nShared PR.",
          state: "MERGED",
          headRefName: "search-2",
          createdAt: "2026-12-20T12:00:00Z",
          mergedAt: "2026-12-20T13:30:00Z",
          additions: 200,
          deletions: 50,
        },
        {
          number: 14,
          title: "fix: hotfix outside plans",
          body: "Fixes a typo.",
          state: "MERGED",
          headRefName: "fix-typo",
          createdAt: "2026-12-20T14:00:00Z",
          mergedAt: "2026-12-20T14:15:00Z",
          additions: 5,
          deletions: 5,
        },
      ],
      "runs.json": [
        // Draft run on search-1 (fast checks only, no journeys)
        {
          databaseId: 1001,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "search-1",
          createdAt: "2026-12-20T10:05:00Z",
          startedAt: "2026-12-20T10:05:10Z",
          updatedAt: "2026-12-20T10:08:10Z",
          attempt: 1,
        },
        // Cancelled run on search-1
        {
          databaseId: 1002,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "cancelled",
          headBranch: "search-1",
          createdAt: "2026-12-20T10:15:00Z",
          startedAt: "2026-12-20T10:15:20Z",
          updatedAt: "2026-12-20T10:18:00Z",
          attempt: 1,
        },
        // Full run on search-1 that failed in browser journeys (attempt 1)
        {
          databaseId: 1003,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "search-1",
          createdAt: "2026-12-20T10:20:00Z",
          startedAt: "2026-12-20T10:20:30Z",
          updatedAt: "2026-12-20T10:35:30Z",
          attempt: 1,
        },
        // Rerun of 1003 (attempt 2) that succeeded; GitHub retains original createdAt!
        {
          databaseId: 1003,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "search-1",
          createdAt: "2026-12-20T10:20:00Z",
          startedAt: "2026-12-20T10:40:40Z",
          updatedAt: "2026-12-20T10:50:40Z",
          attempt: 2,
        },
        // Full run on shared PR search-2 that succeeded 15 min before merge
        {
          databaseId: 1004,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "search-2",
          createdAt: "2026-12-20T13:00:00Z",
          startedAt: "2026-12-20T13:00:15Z",
          updatedAt: "2026-12-20T13:15:00Z",
          attempt: 1,
        },
      ],
      "jobs.json": [
        {
          runId: 1001,
          attempt: 1,
          jobs: [
            {
              name: "draft (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-20T10:05:00Z",
              startedAt: "2026-12-20T10:05:10Z",
              completedAt: "2026-12-20T10:08:10Z",
              steps: [{ name: "Dashboard app - lint, types and unit tests", conclusion: "success" }],
            },
          ],
        },
        {
          runId: 1002,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "cancelled",
              createdAt: "2026-12-20T10:15:00Z",
              startedAt: "2026-12-20T10:15:20Z",
              completedAt: "2026-12-20T10:18:00Z",
              steps: [{ name: "Dashboard app - every browser journey", conclusion: "cancelled" }],
            },
          ],
        },
        {
          runId: 1003,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "failure",
              createdAt: "2026-12-20T10:20:00Z",
              startedAt: "2026-12-20T10:20:30Z",
              completedAt: "2026-12-20T10:35:30Z",
              steps: [
                { name: "Dashboard app - lint, types and unit tests", conclusion: "success" },
                { name: "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox", conclusion: "failure" },
              ],
            },
          ],
        },
        {
          runId: 1003,
          attempt: 2,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-20T10:40:00Z",
              startedAt: "2026-12-20T10:40:40Z",
              completedAt: "2026-12-20T10:50:40Z",
              steps: [
                { name: "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox", conclusion: "success" },
              ],
            },
          ],
        },
        {
          runId: 1004,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-20T13:00:00Z",
              startedAt: "2026-12-20T13:00:15Z",
              completedAt: "2026-12-20T13:15:00Z",
              steps: [
                { name: "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox", conclusion: "success" },
              ],
            },
          ],
        },
      ],
    });

    const jsonResult = runMeasure(dir, "--json");
    assert.equal(jsonResult.code, 0, jsonResult.stderr);
    const report = reportSchema.parse(JSON.parse(jsonResult.stdout));

    assert.equal(report.repository.fullRunEvidence, "observed");
    assert.equal(report.repository.bookkeeping.bookkeepingMerged, 2);
    assert.equal(report.repository.bookkeeping.totalMerged, 5);
    assert.equal(report.repository.bookkeeping.share, 0.4);
    assert.deepEqual(report.unmatchedPrs.map((pr) => pr.number), [14]);

    const s1 = report.slices.find((s) => s.ref === "search/1");
    const s2 = report.slices.find((s) => s.ref === "search/2");
    const s3 = report.slices.find((s) => s.ref === "search/3");
    assert.ok(s1 && s2 && s3);

    assert.equal(s1.fullRuns, 2);
    assert.equal(s1.unknownFullRuns, 0);
    assert.equal(s1.draftRuns, 1);
    assert.equal(s1.otherRuns, 0);
    assert.equal(s1.cancelledRuns, 1);
    assert.equal(s1.unfinishedRuns, 0);
    assert.equal(s1.reruns, 1);
    assert.equal(s1.failedRuns, 1);
    assert.deepEqual(s1.failedRunsByStep, {
      "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox": 1,
    });
    assert.equal(s1.timeToMergeMinutes, 120);
    assert.equal(s1.changedLines, 150);

    assert.deepEqual(s2.prs, [13]);
    assert.deepEqual(s3.prs, [13]);
    assert.equal(s2.fullRuns, 1);
    assert.equal(s3.fullRuns, 1);
    assert.equal(s2.changedLines, 250);
    assert.equal(s3.changedLines, 250);
    assert.equal(s2.timeToMergeMinutes, 90);

    assert.deepEqual(report.repository.failedRunsByStep, {
      "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox": 1,
    });

    assert.ok(report.repository.longestWaitAfterGreen !== null);
    assert.equal(report.repository.longestWaitAfterGreen.pr, 12);
    assert.ok(Math.abs(report.repository.longestWaitAfterGreen.minutes - 69.33333333333333) < 0.01);

    // Runner waits from explicit per-job createdAt/startedAt: 10s, 20s, 30s, 40s, 15s => median 20s, max 40s
    assert.equal(report.repository.runnerWait.sampleCount, 5);
    assert.equal(report.repository.runnerWait.medianSeconds, 20);
    assert.equal(report.repository.runnerWait.maxSeconds, 40);

    const textResult = runMeasure(dir);
    assert.equal(textResult.code, 0, textResult.stderr);
    assert.match(textResult.stdout, /2026-12-20/);
    assert.match(textResult.stdout, /search\/1/);
    assert.match(textResult.stdout, /#14/);
    assert.match(textResult.stdout, /40\.0%/);
    assert.match(textResult.stdout, /Token use per slice and coordinator run: unknown/);
  });

  it("counts slices with other runs (failing before journeys) and excludes fetch/setup steps from journey detection", () => {
    const dir = writeExport({
      "prs.json": [
        {
          number: 40,
          title: "feat: lint failure before journeys",
          body: "Slice: alpha/1",
          state: "MERGED",
          headRefName: "alpha-1",
          createdAt: "2026-12-21T10:00:00Z",
          mergedAt: "2026-12-21T11:00:00Z",
          additions: 10,
          deletions: 2,
        },
      ],
      "runs.json": [
        {
          databaseId: 4001,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "alpha-1",
          createdAt: "2026-12-21T10:05:00Z",
          startedAt: "2026-12-21T10:05:05Z",
          updatedAt: "2026-12-21T10:07:05Z",
          attempt: 1,
        },
      ],
      "jobs.json": [
        {
          runId: 4001,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "failure",
              createdAt: "2026-12-21T10:05:00Z",
              startedAt: "2026-12-21T10:05:05Z",
              completedAt: "2026-12-21T10:07:05Z",
              steps: [
                { name: "Fetch the two dashboard builds for the upgrade and return journeys", conclusion: "success" },
                { name: "Dashboard app - lint, types and unit tests", conclusion: "failure" },
                { name: "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox", conclusion: "skipped" },
              ],
            },
          ],
        },
      ],
    });

    const result = runMeasure(dir, "--json");
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));

    const alpha1 = report.slices[0];
    assert.ok(alpha1 !== undefined);
    // Fetch step mentions "journeys" but is NOT a journey test step -> classified as other, not full
    assert.equal(alpha1.fullRuns, 0);
    assert.equal(alpha1.otherRuns, 1);
    assert.equal(alpha1.failedRuns, 1);
    // Slice with only "other" runs is still counted in slicesWithFailedRun!
    assert.deepEqual(report.repository.slicesWithFailedRun, { failed: 1, total: 1 });
  });

  it("never borrows another attempt's jobs, flags missing earlier attempts, and avoids fake runner waits on reruns", () => {
    const dir = writeExport({
      "prs.json": [
        {
          number: 50,
          title: "feat: rerun with hidden attempt 1",
          body: "Slice: rerun/1",
          state: "MERGED",
          headRefName: "rerun-1",
          createdAt: "2026-12-21T10:00:00Z",
          mergedAt: "2026-12-21T11:30:00Z",
          additions: 20,
          deletions: 5,
        },
      ],
      "runs.json": [
        // Only attempt 2 is present (typical `gh run list` output); createdAt is from attempt 1 (20 min earlier)
        {
          databaseId: 5001,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "rerun-1",
          createdAt: "2026-12-21T10:05:00Z",
          startedAt: "2026-12-21T10:25:00Z",
          updatedAt: "2026-12-21T10:40:00Z",
          attempt: 2,
        },
        // Separate run where attempt 1 is present without jobs, and jobs.json only has attempt 2
        {
          databaseId: 5002,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "rerun-1",
          createdAt: "2026-12-21T10:45:00Z",
          startedAt: "2026-12-21T10:45:00Z",
          updatedAt: "2026-12-21T10:55:00Z",
          attempt: 1,
        },
      ],
      "jobs.json": [
        {
          runId: 5002,
          attempt: 2,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              startedAt: "2026-12-21T11:00:00Z",
              completedAt: "2026-12-21T11:10:00Z",
              steps: [{ name: "Dashboard app - smoke journey in the installed Edge", conclusion: "success" }],
            },
          ],
        },
      ],
    });

    const result = runMeasure(dir, "--json");
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));

    const slice = report.slices[0];
    assert.ok(slice !== undefined);
    // Attempt 1 of 5002 MUST NOT borrow attempt 2's jobs! Both runs lack jobs for their own attempt.
    assert.equal(slice.fullRuns, 0);
    assert.equal(slice.unknownFullRuns, 2);
    assert.equal(report.missingData.missingEarlierAttempts, 1);
    assert.equal(report.missingData.runsWithoutJobs, 2);
    // Neither run has explicit job createdAt+startedAt, so runnerWait must be unavailable (NOT 1200s or 0s!)
    assert.equal(report.repository.runnerWait.sampleCount, 0);
    assert.equal(report.repository.runnerWait.medianSeconds, null);
    assert.equal(report.repository.runnerWait.maxSeconds, null);
    assert.equal(report.missingData.runsWithoutRunnerWait, 2);
  });

  it("windows runs and merges independently of PR creation, excludes post-window merges, and uses job completion with narrow lateness tolerance", () => {
    const dir = writeExport({
      "prs.json": [
        // Opened Dec 20 (before --from), ran & merged Dec 21 (inside window), green settled 2s after merge
        {
          number: 60,
          title: "feat: opened before window",
          body: "Slice: win/1",
          state: "MERGED",
          headRefName: "win-1",
          headRefOid: "sha-merged-60",
          createdAt: "2026-12-20T22:00:00Z",
          mergedAt: "2026-12-21T02:00:00Z",
          additions: 30,
          deletions: 10,
        },
        // Opened Dec 21, merged Dec 22 (after --to Dec 21) -> must NOT count as merged in Dec 21 window
        {
          number: 61,
          title: "docs: plan merged after window",
          body: "Plan PR.",
          state: "MERGED",
          headRefName: "plan-future",
          createdAt: "2026-12-21T12:00:00Z",
          mergedAt: "2026-12-22T12:00:00Z",
          additions: 50,
          deletions: 0,
        },
        // Opened Dec 20, last green Dec 20 23:50 (before --from), merged Dec 21 00:05 (in window)
        {
          number: 62,
          title: "feat: green before window merged in window",
          body: "Slice: win/2",
          state: "MERGED",
          headRefName: "win-2",
          headRefOid: "sha-merged-62",
          createdAt: "2026-12-20T23:00:00Z",
          mergedAt: "2026-12-21T00:05:00Z",
          additions: 15,
          deletions: 5,
        },
      ],
      "runs.json": [
        // Older green run for PR #60 (110 min before merge)
        {
          databaseId: 6001,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "win-1",
          headSha: "sha-old-60",
          createdAt: "2026-12-21T00:00:00Z",
          startedAt: "2026-12-21T00:00:05Z",
          updatedAt: "2026-12-21T00:10:00Z",
          attempt: 1,
        },
        // Actual merged-head green run for PR #60: job completed 2s after mergedAt, updatedAt mutated hours later
        {
          databaseId: 6002,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "win-1",
          headSha: "sha-merged-60",
          createdAt: "2026-12-21T01:45:00Z",
          startedAt: "2026-12-21T01:45:05Z",
          updatedAt: "2026-12-21T08:00:00Z",
          attempt: 1,
        },
        // Preceding green run for PR #62 on Dec 20 (before --from Dec 21)
        {
          databaseId: 6003,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "win-2",
          headSha: "sha-merged-62",
          createdAt: "2026-12-20T23:35:00Z",
          startedAt: "2026-12-20T23:35:05Z",
          updatedAt: "2026-12-20T23:50:00Z",
          attempt: 1,
        },
      ],
      "jobs.json": [
        {
          runId: 6001,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-21T00:00:00Z",
              startedAt: "2026-12-21T00:00:05Z",
              completedAt: "2026-12-21T00:10:00Z",
              steps: [{ name: "Dashboard app - every browser journey", conclusion: "success" }],
            },
          ],
        },
        {
          runId: 6002,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-21T01:45:00Z",
              startedAt: "2026-12-21T01:45:05Z",
              completedAt: "2026-12-21T02:00:02Z",
              steps: [{ name: "Dashboard app - every browser journey", conclusion: "success" }],
            },
          ],
        },
        {
          runId: 6003,
          attempt: 1,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-20T23:35:00Z",
              startedAt: "2026-12-20T23:35:05Z",
              completedAt: "2026-12-20T23:50:00Z",
              steps: [{ name: "Dashboard app - every browser journey", conclusion: "success" }],
            },
          ],
        },
      ],
    });

    const result = runMeasure(dir, "--from", "2026-12-21", "--to", "2026-12-21", "--json");
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));

    // Only PR #60 and #62 merged on Dec 21; PR #61 merged Dec 22 so it's excluded from merged bookkeeping!
    assert.equal(report.repository.bookkeeping.totalMerged, 2);
    assert.equal(report.repository.bookkeeping.bookkeepingMerged, 0);

    // PR #60's 2s-late job completion on the merged revision is chosen (wait = 0 min), NOT the 110-min older run!
    // So longestWaitAfterGreen is PR #62 (green Dec 20 23:50 -> merged Dec 21 00:05 = 15 min), using pre-window green run!
    assert.ok(report.repository.longestWaitAfterGreen !== null);
    assert.equal(report.repository.longestWaitAfterGreen.pr, 62);
    assert.equal(report.repository.longestWaitAfterGreen.minutes, 15);

    // PR #60's duration uses job completedAt (02:00:02 - 01:45:05 = ~14.95 min), NOT mutable updatedAt (08:00:00)!
    assert.ok(report.repository.validatePackageMedianMinutes !== null);
    assert.ok(report.repository.validatePackageMedianMinutes < 15);
  });

  it("handles unfinished runs, missing jobs (unknownFullRuns vs estimated), missing line counts, and UTF-16LE exports", () => {
    const dir = writeExport(
      {
        "prs.json": [
          {
            number: 20,
            title: "feat: branch matched slice",
            body: "No Slice header here.",
            state: "OPEN",
            headRefName: "alpha-1",
            createdAt: "2026-12-19T08:00:00Z",
            mergedAt: null,
          },
          {
            number: 21,
            title: "feat: out of window",
            body: "Slice: alpha/2",
            state: "MERGED",
            headRefName: "alpha-2",
            createdAt: "2026-12-10T08:00:00Z",
            mergedAt: "2026-12-10T09:00:00Z",
            additions: 10,
            deletions: 5,
          },
        ],
        "runs.json": [
          {
            databaseId: 2001,
            workflowName: "Validate package",
            event: "pull_request",
            status: "completed",
            conclusion: "failure",
            headBranch: "alpha-1",
            createdAt: "2026-12-19T08:10:00Z",
            startedAt: "0001-01-01T00:00:00Z",
            updatedAt: "0001-01-01T00:00:00Z",
            attempt: 1,
          },
          // Unfinished run must NOT count as full or unknownFull
          {
            databaseId: 2002,
            workflowName: "Validate package",
            event: "pull_request",
            status: "in_progress",
            conclusion: null,
            headBranch: "alpha-1",
            createdAt: "2026-12-19T08:20:00Z",
            startedAt: "2026-12-19T08:20:05Z",
            updatedAt: "2026-12-19T08:22:00Z",
            attempt: 1,
          },
        ],
      },
      "utf16le-bom",
    );

    const result = runMeasure(dir, "--from", "2026-12-18", "--to", "2026-12-20", "--json");
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));

    assert.equal(report.dates.requested.from, "2026-12-18");
    assert.equal(report.dates.requested.to, "2026-12-20");
    assert.equal(report.repository.fullRunEvidence, "missing_jobs");
    assert.deepEqual(report.slices.map((s) => s.ref), ["alpha/1"]);
    const alpha1 = report.slices[0];
    assert.ok(alpha1 !== undefined);
    assert.equal(alpha1.fullRuns, 0);
    assert.equal(alpha1.unknownFullRuns, 1);
    assert.equal(alpha1.unfinishedRuns, 1);
    assert.equal(alpha1.failedRuns, 1);
    assert.equal(alpha1.timeToMergeMinutes, null);
    assert.equal(alpha1.changedLines, null);
    assert.equal(report.missingData.runsWithoutJobs, 2);
    assert.equal(report.missingData.failedRunsWithoutJobs, 1);
    assert.equal(report.missingData.prsWithoutLineCounts, 1);
    assert.equal(report.missingData.runsWithoutTimings, 1);
    assert.equal(report.repository.bookkeeping.share, null);
    assert.equal(report.repository.longestWaitAfterGreen, null);
    assert.equal(report.repository.validatePackageMedianMinutes, null);
  });

  it("supports explicit --prs, --runs, and --jobs flags as well as embedded run jobs", () => {
    const dir = writeExport({
      "my-prs.json": [
        {
          number: 30,
          title: "feat: embedded jobs",
          body: "Slice: beta/1",
          state: "MERGED",
          headRefName: "beta-1",
          createdAt: "2026-12-21T10:00:00Z",
          mergedAt: "2026-12-21T10:30:00Z",
          additions: 40,
          deletions: 10,
        },
      ],
      "my-runs.json": [
        {
          databaseId: 3001,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "beta-1",
          createdAt: "2026-12-21T10:05:00Z",
          startedAt: "2026-12-21T10:05:12Z",
          updatedAt: "2026-12-21T10:15:12Z",
          attempt: 1,
          jobs: [
            {
              name: "journeys (ubuntu-latest)",
              conclusion: "failure",
              createdAt: "2026-12-21T10:05:00Z",
              startedAt: "2026-12-21T10:05:12Z",
              completedAt: "2026-12-21T10:15:12Z",
              steps: [{ name: "Run Playwright journeys", conclusion: "failure" }],
            },
          ],
        },
      ],
    });

    const result = runMeasure(
      "--prs",
      join(dir, "my-prs.json"),
      "--runs",
      join(dir, "my-runs.json"),
      "--json",
    );
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));
    const beta1 = report.slices[0];
    assert.ok(beta1 !== undefined);
    assert.equal(beta1.ref, "beta/1");
    assert.equal(beta1.fullRuns, 1);
    assert.equal(beta1.failedRuns, 1);
    assert.deepEqual(beta1.failedRunsByStep, { "Run Playwright journeys": 1 });
    assert.equal(report.repository.runnerWait.medianSeconds, 12);
  });

  it("rejects stale prior green on headSha mismatch, avoids ambiguous untagged jobs, ignores setup-only split journey failures, and lists unmatched PRs with in-window runs", () => {
    const dir = writeExport({
      "prs.json": [
        // Stale prior green on old SHA; current merged SHA failed -> must NOT use stale 120-min green!
        {
          number: 70,
          title: "feat: stale prior green with failing head",
          body: "Slice: stale/1",
          state: "MERGED",
          headRefName: "stale-1",
          headRefOid: "sha-new-70",
          createdAt: "2026-12-21T09:00:00Z",
          mergedAt: "2026-12-21T12:00:00Z",
          additions: 10,
          deletions: 5,
        },
        // Split journey job that failed during checkout/setup before any test step ran
        {
          number: 71,
          title: "feat: split journey setup failure",
          body: "Slice: stale/2",
          state: "OPEN",
          headRefName: "stale-2",
          createdAt: "2026-12-21T10:00:00Z",
          mergedAt: null,
          additions: 5,
          deletions: 0,
        },
        // Unmatched PR opened before --from and merged after --to, with an in-window run
        {
          number: 72,
          title: "chore: unmatched active during window",
          body: "No slice header.",
          state: "MERGED",
          headRefName: "misc-cleanup",
          createdAt: "2026-12-19T10:00:00Z",
          mergedAt: "2026-12-23T10:00:00Z",
          additions: 8,
          deletions: 2,
        },
      ],
      "runs.json": [
        // Older green run on stale SHA (120 min before merge)
        {
          databaseId: 7001,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "stale-1",
          headSha: "sha-old-70",
          createdAt: "2026-12-21T09:45:00Z",
          startedAt: "2026-12-21T09:45:05Z",
          updatedAt: "2026-12-21T10:00:00Z",
          attempt: 1,
        },
        // Failing run on the merged SHA
        {
          databaseId: 7002,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "stale-1",
          headSha: "sha-new-70",
          createdAt: "2026-12-21T11:40:00Z",
          startedAt: "2026-12-21T11:40:05Z",
          updatedAt: "2026-12-21T11:55:00Z",
          attempt: 1,
        },
        // Multi-attempt run (attempts 1 and 2 both present) with untagged jobs in jobs.json -> ambiguous!
        {
          databaseId: 7003,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "stale-2",
          createdAt: "2026-12-21T10:05:00Z",
          startedAt: "2026-12-21T10:05:05Z",
          updatedAt: "2026-12-21T10:15:00Z",
          attempt: 1,
        },
        {
          databaseId: 7003,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "stale-2",
          createdAt: "2026-12-21T10:05:00Z",
          startedAt: "2026-12-21T10:20:05Z",
          updatedAt: "2026-12-21T10:30:00Z",
          attempt: 2,
        },
        // Split journey job that failed in setup/checkout before journey test step started
        {
          databaseId: 7004,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          headBranch: "stale-2",
          createdAt: "2026-12-21T10:35:00Z",
          startedAt: "2026-12-21T10:35:05Z",
          updatedAt: "2026-12-21T10:36:00Z",
          attempt: 1,
        },
        // In-window run for unmatched PR #72 (opened before --from, merged after --to)
        {
          databaseId: 7005,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "misc-cleanup",
          createdAt: "2026-12-21T11:00:00Z",
          startedAt: "2026-12-21T11:00:05Z",
          updatedAt: "2026-12-21T11:10:00Z",
          attempt: 1,
        },
      ],
      "jobs.json": [
        // Untagged jobs for multi-attempt run 7003 -> must NOT attach to attempt 1
        {
          runId: 7003,
          jobs: [
            {
              name: "test (ubuntu-latest)",
              conclusion: "success",
              createdAt: "2026-12-21T10:20:00Z",
              startedAt: "2026-12-21T10:20:05Z",
              completedAt: "2026-12-21T10:30:00Z",
              steps: [{ name: "Dashboard app - every browser journey", conclusion: "success" }],
            },
          ],
        },
        // Split journey job 7004 failed in setup before any journey test step ran
        {
          runId: 7004,
          attempt: 1,
          jobs: [
            {
              name: "journeys (ubuntu-latest)",
              conclusion: "failure",
              createdAt: "2026-12-21T10:35:00Z",
              startedAt: "2026-12-21T10:35:05Z",
              completedAt: "2026-12-21T10:36:00Z",
              steps: [
                { name: "Set up job", conclusion: "success" },
                { name: "Checkout repository", conclusion: "failure" },
                { name: "Run Playwright journeys", conclusion: "skipped" },
              ],
            },
          ],
        },
      ],
    });

    const result = runMeasure(dir, "--from", "2026-12-21", "--to", "2026-12-21", "--json");
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));

    // Stale prior green on sha-old-70 must NOT be accepted for PR #70 (headRefOid sha-new-70)
    assert.equal(report.repository.longestWaitAfterGreen, null);
    assert.equal(report.repository.longestSliceWaitAfterGreen, null);
    assert.equal(report.missingData.mergesWithoutEligibleGreen, 1);

    // stale/2: run 7003 attempts 1 & 2 both lack unambiguous jobs -> unknownFullRuns = 2, fullRuns = 0;
    // run 7004 failed in Checkout before journey step started -> otherRuns = 1, fullRuns = 0
    const stale2 = report.slices.find((s) => s.ref === "stale/2");
    assert.ok(stale2 !== undefined);
    assert.equal(stale2.fullRuns, 0);
    assert.equal(stale2.unknownFullRuns, 2);
    assert.equal(stale2.otherRuns, 1);

    // Unmatched PR #72 had an in-window run even though opened/merged out of window -> must be listed!
    assert.deepEqual(report.unmatchedPrs.map((pr) => pr.number), [72]);
  });

  it("exits 2 with usage on missing input or invalid flags", () => {
    const missing = runMeasure();
    assert.equal(missing.code, 2);
    assert.match(missing.stderr, /Usage:[\s\S]*measure/);

    const badFlag = runMeasure("--bogus");
    assert.equal(badFlag.code, 2);
    assert.match(badFlag.stderr, /Usage:[\s\S]*measure/);
  });
});
