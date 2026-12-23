import { z } from "zod";

/** Parses a timestamp string, treating GitHub's zero-value sentinel (`0001-01-01...`) and blanks as null. */
export function normalizeTimestamp(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.startsWith("0001-")) return null;
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return trimmed;
}

const optionalString = z.string().nullable().optional();
const optionalNumber = z.number().nullable().optional();

const rawStepSchema = z.object({
  name: z.string(),
  status: optionalString,
  conclusion: optionalString,
  number: optionalNumber,
  startedAt: optionalString,
  started_at: optionalString,
  completedAt: optionalString,
  completed_at: optionalString,
});

const rawJobSchema = z.object({
  databaseId: optionalNumber,
  id: optionalNumber,
  runId: optionalNumber,
  run_id: optionalNumber,
  runAttempt: optionalNumber,
  run_attempt: optionalNumber,
  name: z.string(),
  status: optionalString,
  conclusion: optionalString,
  createdAt: optionalString,
  created_at: optionalString,
  startedAt: optionalString,
  started_at: optionalString,
  completedAt: optionalString,
  completed_at: optionalString,
  steps: z.array(rawStepSchema).optional(),
});

const rawRunSchema = z.object({
  databaseId: optionalNumber,
  id: optionalNumber,
  workflowName: optionalString,
  name: optionalString,
  event: optionalString,
  status: optionalString,
  conclusion: optionalString,
  headBranch: optionalString,
  head_branch: optionalString,
  headSha: optionalString,
  head_sha: optionalString,
  createdAt: optionalString,
  created_at: optionalString,
  startedAt: optionalString,
  run_started_at: optionalString,
  updatedAt: optionalString,
  updated_at: optionalString,
  attempt: optionalNumber,
  run_attempt: optionalNumber,
  isDraft: z.boolean().nullable().optional(),
  jobs: z.array(rawJobSchema).optional(),
});

const rawPrSchema = z.object({
  number: z.number().int().positive(),
  title: optionalString,
  body: optionalString,
  state: optionalString,
  isDraft: z.boolean().nullable().optional(),
  headRefName: optionalString,
  headRefOid: optionalString,
  head: z.object({ ref: z.string(), sha: optionalString }).optional(),
  baseRefName: optionalString,
  createdAt: optionalString,
  created_at: optionalString,
  mergedAt: optionalString,
  merged_at: optionalString,
  closedAt: optionalString,
  closed_at: optionalString,
  additions: optionalNumber,
  deletions: optionalNumber,
  changedFiles: optionalNumber,
  changed_files: optionalNumber,
});

const runJobsEnvelopeSchema = z.object({
  runId: optionalNumber,
  run_id: optionalNumber,
  databaseId: optionalNumber,
  id: optionalNumber,
  attempt: optionalNumber,
  run_attempt: optionalNumber,
  jobs: z.array(rawJobSchema),
});

export interface ExportedStep {
  name: string;
  status: string | null;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface ExportedJob {
  runId: number | null;
  attempt: number | null;
  name: string;
  status: string | null;
  conclusion: string | null;
  createdAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  steps: ExportedStep[];
}

export interface ExportedRun {
  databaseId: number;
  workflowName: string | null;
  event: string | null;
  status: string | null;
  conclusion: string | null;
  headBranch: string;
  headSha: string | null;
  createdAt: string | null;
  startedAt: string | null;
  updatedAt: string | null;
  attempt: number;
  isDraft: boolean | null;
  jobs: ExportedJob[] | null;
}

export interface ExportedPr {
  number: number;
  title: string;
  body: string;
  state: string;
  headRefName: string;
  headRefOid: string | null;
  createdAt: string | null;
  mergedAt: string | null;
  closedAt: string | null;
  additions: number | null;
  deletions: number | null;
}

export type JobsByRunKey = Map<string, ExportedJob[]>;

function normalizeStep(raw: z.infer<typeof rawStepSchema>): ExportedStep {
  return {
    name: raw.name,
    status: raw.status ?? null,
    conclusion: raw.conclusion === "" ? null : (raw.conclusion ?? null),
    startedAt: normalizeTimestamp(raw.startedAt ?? raw.started_at),
    completedAt: normalizeTimestamp(raw.completedAt ?? raw.completed_at),
  };
}

function normalizeJob(
  raw: z.infer<typeof rawJobSchema>,
  fallbackRunId: number | null = null,
  fallbackAttempt: number | null = null,
): ExportedJob {
  return {
    runId: raw.runId ?? raw.run_id ?? fallbackRunId,
    attempt: raw.runAttempt ?? raw.run_attempt ?? fallbackAttempt,
    name: raw.name,
    status: raw.status ?? null,
    conclusion: raw.conclusion === "" ? null : (raw.conclusion ?? null),
    createdAt: normalizeTimestamp(raw.createdAt ?? raw.created_at),
    startedAt: normalizeTimestamp(raw.startedAt ?? raw.started_at),
    completedAt: normalizeTimestamp(raw.completedAt ?? raw.completed_at),
    steps: (raw.steps ?? []).map(normalizeStep),
  };
}

export function runJobKey(runId: number, attempt: number | null): string {
  return attempt === null ? String(runId) : `${String(runId)}:${String(attempt)}`;
}

/** Validates exported PR records (accepting either an array or `{ pull_requests | prs }` wrapper). */
export function parseExportedPrs(data: unknown): ExportedPr[] {
  const listSchema = z.union([
    z.array(rawPrSchema),
    z.object({ prs: z.array(rawPrSchema) }).transform((v) => v.prs),
    z.object({ pull_requests: z.array(rawPrSchema) }).transform((v) => v.pull_requests),
  ]);
  const parsed = listSchema.parse(data);
  return parsed.map((raw) => {
    const mergedAt = normalizeTimestamp(raw.mergedAt ?? raw.merged_at);
    const rawState = (raw.state ?? (mergedAt !== null ? "MERGED" : "OPEN")).toUpperCase();
    return {
      number: raw.number,
      title: raw.title ?? "",
      body: raw.body ?? "",
      state: rawState,
      headRefName: raw.headRefName ?? raw.head?.ref ?? "",
      headRefOid: raw.headRefOid ?? raw.head?.sha ?? null,
      createdAt: normalizeTimestamp(raw.createdAt ?? raw.created_at),
      mergedAt,
      closedAt: normalizeTimestamp(raw.closedAt ?? raw.closed_at),
      additions: raw.additions ?? null,
      deletions: raw.deletions ?? null,
    };
  });
}

/** Validates exported workflow run records (accepting either an array or `{ workflow_runs | runs }` wrapper). */
export function parseExportedRuns(data: unknown): ExportedRun[] {
  const listSchema = z.union([
    z.array(rawRunSchema),
    z.object({ runs: z.array(rawRunSchema) }).transform((v) => v.runs),
    z.object({ workflow_runs: z.array(rawRunSchema) }).transform((v) => v.workflow_runs),
  ]);
  const parsed = listSchema.parse(data);
  return parsed.map((raw, index) => {
    const databaseId = raw.databaseId ?? raw.id ?? index + 1;
    const attempt = raw.attempt ?? raw.run_attempt ?? 1;
    const conclusion = raw.conclusion === "" ? null : (raw.conclusion ?? null);
    return {
      databaseId,
      workflowName: raw.workflowName ?? raw.name ?? null,
      event: raw.event ?? null,
      status: raw.status ?? null,
      conclusion,
      headBranch: raw.headBranch ?? raw.head_branch ?? "",
      headSha: raw.headSha ?? raw.head_sha ?? null,
      createdAt: normalizeTimestamp(raw.createdAt ?? raw.created_at),
      startedAt: normalizeTimestamp(raw.startedAt ?? raw.run_started_at),
      updatedAt: normalizeTimestamp(raw.updatedAt ?? raw.updated_at),
      attempt: attempt >= 1 ? Math.trunc(attempt) : 1,
      isDraft: raw.isDraft ?? null,
      jobs: raw.jobs !== undefined ? raw.jobs.map((job) => normalizeJob(job, databaseId, attempt)) : null,
    };
  });
}

/**
 * Validates exported job records from any of the standard `gh` shapes:
 * - Array of `{ runId, attempt?, jobs: [...] }` envelopes (from `gh run view --json ...`)
 * - Array of flat job objects carrying `runId` / `run_id`
 * - Object `{ jobs: [...] }` (from `gh api repos/.../actions/runs/<id>/jobs`)
 * - Object keyed by run id `{ "<runId>": [...] }`
 */
export function parseExportedJobs(data: unknown): JobsByRunKey {
  const map: JobsByRunKey = new Map();
  const pushJob = (runId: number, attempt: number | null, job: ExportedJob): void => {
    const exactKey = runJobKey(runId, attempt);
    const existing = map.get(exactKey) ?? [];
    existing.push(job);
    map.set(exactKey, existing);
  };

  const envelopes = z.array(runJobsEnvelopeSchema).safeParse(data);
  if (envelopes.success) {
    for (const env of envelopes.data) {
      const runId = env.runId ?? env.run_id ?? env.databaseId ?? env.id ?? null;
      const attempt = env.attempt ?? env.run_attempt ?? null;
      for (const rawJob of env.jobs) {
        const job = normalizeJob(rawJob, runId, attempt);
        if (job.runId !== null) pushJob(job.runId, job.attempt, job);
      }
    }
    return map;
  }

  const singleEnvelope = runJobsEnvelopeSchema.safeParse(data);
  if (singleEnvelope.success) {
    const env = singleEnvelope.data;
    const runId = env.runId ?? env.run_id ?? env.databaseId ?? env.id ?? null;
    const attempt = env.attempt ?? env.run_attempt ?? null;
    for (const rawJob of env.jobs) {
      const job = normalizeJob(rawJob, runId, attempt);
      if (job.runId !== null) pushJob(job.runId, job.attempt, job);
    }
    return map;
  }

  const flatJobs = z.array(rawJobSchema).safeParse(data);
  if (flatJobs.success) {
    for (const rawJob of flatJobs.data) {
      const job = normalizeJob(rawJob);
      if (job.runId !== null) pushJob(job.runId, job.attempt, job);
    }
    return map;
  }

  const keyed = z.record(z.string(), z.array(rawJobSchema)).safeParse(data);
  if (keyed.success) {
    for (const [key, jobs] of Object.entries(keyed.data)) {
      const [idPart, attemptPart] = key.split(":");
      const runId = Number(idPart);
      if (!Number.isFinite(runId)) continue;
      const attempt = attemptPart !== undefined && Number.isFinite(Number(attemptPart)) ? Number(attemptPart) : null;
      for (const rawJob of jobs) {
        pushJob(runId, attempt, normalizeJob(rawJob, runId, attempt));
      }
    }
    return map;
  }

  throw new Error("Unrecognized jobs JSON format. Expected an array of run job envelopes, flat jobs with runId, or a map by runId.");
}
