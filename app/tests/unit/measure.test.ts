import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { z } from "zod";

const ROOT = resolve(import.meta.dirname, "../../..");
const ENTRY = join(ROOT, "app", "cli", "entry.ts");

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
    validatePackageMedianMinutes: z.number().nullable(),
    fullRunsPerSliceMedian: z.number().nullable(),
    slicesWithFailedRun: z.object({ failed: z.number(), total: z.number() }),
    failedRunsByStep: z.record(z.string(), z.number()),
    longestWaitAfterGreen: z.object({
      pr: z.number(),
      branch: z.string(),
      slices: z.array(z.string()),
      minutes: z.number(),
      lastGreenAt: z.string(),
      mergedAt: z.string(),
    }).nullable(),
    longestSliceWaitAfterGreen: z.object({
      pr: z.number(),
      branch: z.string(),
      slices: z.array(z.string()),
      minutes: z.number(),
      lastGreenAt: z.string(),
      mergedAt: z.string(),
    }).nullable(),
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
    draftRuns: z.number(),
    cancelledRuns: z.number(),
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
  missingData: z.object({
    runsWithoutJobs: z.number(),
    failedRunsWithoutJobs: z.number(),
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

  it("classifies full runs, draft runs, reruns, cancelled runs, failed steps, bookkeeping, waits, and unmatched PRs", () => {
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
        // Rerun of 1003 (attempt 2) that succeeded
        {
          databaseId: 1003,
          workflowName: "Validate package",
          event: "pull_request",
          status: "completed",
          conclusion: "success",
          headBranch: "search-1",
          createdAt: "2026-12-20T10:40:00Z",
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

    // Bookkeeping: PR #10 (plan-search) + PR #11 (build-search) = 2 of 5 merged
    assert.equal(report.repository.bookkeeping.bookkeepingMerged, 2);
    assert.equal(report.repository.bookkeeping.totalMerged, 5);
    assert.equal(report.repository.bookkeeping.share, 0.4);

    // Unmatched PR: #14 (fix-typo)
    assert.deepEqual(report.unmatchedPrs.map((pr) => pr.number), [14]);

    // Slices: search/1, search/2, search/3
    const s1 = report.slices.find((s) => s.ref === "search/1");
    const s2 = report.slices.find((s) => s.ref === "search/2");
    const s3 = report.slices.find((s) => s.ref === "search/3");
    assert.ok(s1 && s2 && s3);

    assert.equal(s1.fullRuns, 2);
    assert.equal(s1.draftRuns, 1);
    assert.equal(s1.cancelledRuns, 1);
    assert.equal(s1.reruns, 1);
    assert.equal(s1.failedRuns, 1);
    assert.deepEqual(s1.failedRunsByStep, {
      "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox": 1,
    });
    assert.equal(s1.timeToMergeMinutes, 120);
    assert.equal(s1.changedLines, 150);

    // Shared PR #13 covers both search/2 and search/3
    assert.deepEqual(s2.prs, [13]);
    assert.deepEqual(s3.prs, [13]);
    assert.equal(s2.fullRuns, 1);
    assert.equal(s3.fullRuns, 1);
    assert.equal(s2.changedLines, 250);
    assert.equal(s3.changedLines, 250);
    assert.equal(s2.timeToMergeMinutes, 90);

    // Repository-level failed step count is deduplicated across shared PRs
    assert.deepEqual(report.repository.failedRunsByStep, {
      "Dashboard app - every browser journey in Chromium, and the sign-in in Firefox": 1,
    });

    // Longest wait after green: PR #12 green at 10:50:40, merged at 12:00:00 => 69.333... min
    assert.ok(report.repository.longestWaitAfterGreen !== null);
    assert.equal(report.repository.longestWaitAfterGreen.pr, 12);
    assert.ok(Math.abs(report.repository.longestWaitAfterGreen.minutes - 69.33333333333333) < 0.01);

    // Runner waits: 10s, 20s, 30s, 40s, 15s => sorted [10, 15, 20, 30, 40] => median 20s, max 40s
    assert.equal(report.repository.runnerWait.sampleCount, 5);
    assert.equal(report.repository.runnerWait.medianSeconds, 20);
    assert.equal(report.repository.runnerWait.maxSeconds, 40);

    // Text output includes dates, slices, repository summary, and unmatched PR
    const textResult = runMeasure(dir);
    assert.equal(textResult.code, 0, textResult.stderr);
    assert.match(textResult.stdout, /2026-12-20/);
    assert.match(textResult.stdout, /search\/1/);
    assert.match(textResult.stdout, /#14/);
    assert.match(textResult.stdout, /40\.0%/);
  });

  it("handles missing jobs, missing PR line counts, missing timestamps, date filtering, and UTF-16LE exports", () => {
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
        ],
      },
      "utf16le-bom",
    );

    const result = runMeasure(dir, "--from", "2026-12-18", "--to", "2026-12-20", "--json");
    assert.equal(result.code, 0, result.stderr);
    const report = reportSchema.parse(JSON.parse(result.stdout));

    assert.equal(report.dates.requested.from, "2026-12-18");
    assert.equal(report.dates.requested.to, "2026-12-20");
    assert.deepEqual(report.slices.map((s) => s.ref), ["alpha/1"]);
    const alpha1 = report.slices[0];
    assert.ok(alpha1 !== undefined);
    assert.equal(alpha1.fullRuns, 1);
    assert.equal(alpha1.failedRuns, 1);
    assert.equal(alpha1.timeToMergeMinutes, null);
    assert.equal(alpha1.changedLines, null);
    assert.equal(report.missingData.runsWithoutJobs, 1);
    assert.equal(report.missingData.failedRunsWithoutJobs, 1);
    assert.equal(report.missingData.prsWithoutLineCounts, 1);
    assert.equal(report.missingData.runsWithoutTimings, 1);
    assert.equal(report.repository.bookkeeping.share, null);
    assert.equal(report.repository.longestWaitAfterGreen, null);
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

  it("exits 2 with usage on missing input or invalid flags", () => {
    const missing = runMeasure();
    assert.equal(missing.code, 2);
    assert.match(missing.stderr, /Usage:[\s\S]*measure/);

    const badFlag = runMeasure("--bogus");
    assert.equal(badFlag.code, 2);
    assert.match(badFlag.stderr, /Usage:[\s\S]*measure/);
  });
});
