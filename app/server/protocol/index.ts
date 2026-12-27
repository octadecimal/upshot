import { z } from "zod";

import { hubSectionSchema, phoneHubActivityItemSchema, phoneHubSectionSchema } from "../../shared/hub.ts";
import { planContentSchema } from "../../shared/plan.ts";
import { projectSectionSchema, taskSchema } from "../../shared/project.ts";
import { quotaPoolSchema, quotaSectionSchema } from "../../shared/quota.ts";
import { countSchema, executionEnvironmentSchema, hashSchema } from "../../shared/values.ts";

export const MAX_T3_SHOWS = 4;
export const SNAPSHOT_DEADLINE_MS = 30_000;
export const SAMPLE_FRESH_MS = 60_000;
const sampleProofs = z.array(z.object({ index: countSchema, proof: hashSchema.nullable() })).max(64);
export type SampleProofs = z.infer<typeof sampleProofs>;

/** The worker alone knows Git. The server only passes opaque checkout and run keys back. */
export const sampleSchema = z.strictObject({
  sessionKey: hashSchema, attemptId: z.string().regex(/^t3-[a-f0-9]{24}$/),
  checkout: hashSchema, observedAt: countSchema, state: z.enum(["pending", "started"]),
  executionEnvironment: executionEnvironmentSchema.optional(),
  crossEnvironmentParent: z.literal(true).optional(),
  verifiedChild: z.literal(true).optional(),
});
export type Sample = z.infer<typeof sampleSchema>;
const targetSchema = z.object({ common: hashSchema });
export type Target = z.infer<typeof targetSchema> & { root: string };

/** What the server asks the snapshot worker. `now` comes with each request, so one clock decides what is old. */
export const requestSchema = z.discriminatedUnion("ask", [
  /** Which projects are there, and did anything change that a snapshot is built from? */
  z.object({ ask: z.literal("scan"), now: countSchema }),
  /** Build one project. `fresh` asks Git again even when nothing seems to have changed. `known` names the texts to leave out. */
  z.object({
    ask: z.literal("project"), now: countSchema, id: hashSchema, fresh: z.boolean(), known: z.array(z.string()),
    samples: z.array(sampleSchema).max(64).optional(), sampleProofs: sampleProofs.optional(),
  }),
]);
export type Request = z.infer<typeof requestSchema>;

export const scanSchema = z.object({
  projects: z.array(z.object({ id: hashSchema, name: z.string(), root: z.string().nullable(), fingerprint: z.string() })),
  quota: quotaSectionSchema,
  /** Folders whose changes hint that a project changed. They stay inside the server. */
  watch: z.array(z.string()),
});
export type Scan = z.infer<typeof scanSchema>;

/** When a running task last reported. */
export const reportSchema = z.object({ taskId: z.string(), attemptId: z.string(), at: countSchema });
export type Report = z.infer<typeof reportSchema>;

/** The Hub for phones without its activity, and the activity that may join it, each with the task that it is about. The task stays inside the server. */
const phoneHubBuildSchema = z.object({
  section: phoneHubSectionSchema,
  activity: z.array(z.object({ task: z.string(), item: phoneHubActivityItemSchema })),
});
export type PhoneHubBuild = z.infer<typeof phoneHubBuildSchema>;

export const builtProjectSchema = z.object({
  section: projectSectionSchema,
  hub: hubSectionSchema,
  phoneHub: phoneHubBuildSchema,
  target: targetSchema.optional(),
  discoveryComplete: z.boolean().optional(),
  hasProjectFolders: z.boolean().optional(),
  liveTasks: z.array(taskSchema).optional(),
  /** Positions in this build's sample input, after checkout verification. */
  sampleIndexes: z.array(countSchema).optional(),
  sampleProofs: sampleProofs.optional(),
  liveSuppressions: z.array(z.object({ taskId: z.string(), sampleIndexes: z.array(countSchema) })).optional(),
  reports: z.array(reportSchema),
  contents: z.array(planContentSchema),
  pools: z.array(quotaPoolSchema),
});
export type BuiltProject = z.infer<typeof builtProjectSchema>;

/** What the worker sends: that it started, then one answer to each request. */
export const messageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), build: z.string() }),
  z.object({ type: z.literal("answer"), number: countSchema, answer: z.unknown() }),
  z.object({ type: z.literal("failed"), number: countSchema }),
]);
export type Message = z.infer<typeof messageSchema>;

export const questionSchema = z.object({ number: countSchema, request: requestSchema });
/** What the worker is started with. Without it, the worker only says that it started. */
export const workerDataSchema = z.object({ home: z.string() });
