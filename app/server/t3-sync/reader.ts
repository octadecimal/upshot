import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { tokenSchema } from "../../shared/values.ts";
import { canonicalPath, isLocalPath, t3AttemptId, t3SessionKey } from "../library/index.ts";
import { localWindowsPath, runProgram, t3Launch, type ThreadCommand } from "../programs/index.ts";
import type { Sample, Target } from "../protocol/index.ts";

const runtime = z.object({
  version: z.literal(1), origin: z.string(), port: z.int().min(1).max(65535),
  pid: z.int().positive(), startedAt: z.string().min(1),
});

function metadata(home: string, name: string): string {
  const path = localWindowsPath(join(home, "userdata", name), true);
  if (lstatSync(path).size > 16_384) throw new Error("Invalid metadata.");
  return readFileSync(path, "utf8").trim();
}

/** These commands use the running server in this home and do not start one. Refuse a change mid-read. */
function localTarget(home: string) {
  const state = runtime.parse(JSON.parse(metadata(home, "server-runtime.json")));
  if (state.origin !== "http://127.0.0.1:" + String(state.port)) throw new Error("Not local.");
  process.kill(state.pid, 0);
  return { ...state, environmentId: tokenSchema.parse(metadata(home, "environment-id")) };
}

export type Cli = (command: ThreadCommand, signal: AbortSignal) => Promise<{ environmentId: string; output: string }>;

export function desktopCli(profile: string, execute = runProgram, env = process.env): Cli {
  return async (command, signal) => {
    if (process.platform !== "win32") throw new Error("Unsupported installation.");
    const home = localWindowsPath(env["T3CODE_HOME"] ?? join(profile, ".t3"));
    const before = localTarget(home);
    const result = await execute(t3Launch(home, command, signal, env));
    if (result.ended !== "exited" || result.code !== 0 || JSON.stringify(localTarget(home)) !== JSON.stringify(before)) {
      throw new Error("Read failed.");
    }
    return { environmentId: before.environmentId, output: result.output };
  };
}

const row = z.object({
  threadId: tokenSchema, projectId: tokenSchema, environmentId: tokenSchema.optional(),
  status: tokenSchema, latestRunId: tokenSchema.nullable(), activeRunId: tokenSchema.nullish(),
  delegatedFrom: z.object({ environmentId: tokenSchema.optional(), threadId: tokenSchema }).nullish(),
  parentThreadId: tokenSchema.nullish(), relationshipToParent: tokenSchema.nullish(),
  pendingBackgroundTasks: z.array(z.object({ kind: tokenSchema })).optional(),
  blockedOnThreadWait: z.boolean().optional(),
});
type Row = z.infer<typeof row>;
const detail = z.object({
  environmentId: tokenSchema.optional(),
  thread: row.extend({ activeRunId: tokenSchema.nullable(), worktreePath: z.string().nullable() }),
});
const inactive = new Set(["idle", "completed", "failed", "cancelled", "rolled_back", "interrupted"]);
const pending = new Set(["preparing", "queued", "starting"]);
const active = new Set([...pending, "running", "waiting"]);

function checkEnvironment(item: Row, local: string): void {
  if ([item.environmentId, item.delegatedFrom?.environmentId].some(id => id !== undefined && id !== local)) {
    throw new Error("Different environment.");
  }
}

async function read(cli: Cli, command: ThreadCommand, signal: AbortSignal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(4_000)]);
  deadline.throwIfAborted();
  const { output, environmentId } = await cli(command, deadline);
  deadline.throwIfAborted();
  if (Buffer.byteLength(output) > 1024 * 1024 || output.includes("\ufffd")) throw new Error("Incomplete output.");
  const data: unknown = JSON.parse(output);
  return { data, local: tokenSchema.parse(environmentId) };
}

export async function listThreads(cli: Cli, target: Target, signal: AbortSignal) {
  const { data, local } = await read(cli, { list: target.root }, signal);
  const rows = z.array(row).max(4096).parse(data);
  const keys = new Set<string>();
  const parents = new Set<string>();
  for (const item of rows) {
    checkEnvironment(item, local);
    if (inactive.has(item.status) && item.activeRunId) throw new Error("Contradictory run.");
    if (item.projectId !== rows[0]?.projectId || keys.has(item.threadId)) throw new Error("Ambiguous list.");
    keys.add(item.threadId);
    if (item.relationshipToParent === "subagent" && item.parentThreadId) parents.add(item.parentThreadId);
    if (item.delegatedFrom) parents.add(item.delegatedFrom.threadId);
  }
  return rows.map(item => ({
    item, local, key: t3SessionKey(item.threadId), inactive: inactive.has(item.status),
    candidate: active.has(item.status), parent: parents.has(item.threadId),
  }));
}

type Candidate = Awaited<ReturnType<typeof listThreads>>[number];

function waitingOnWorkers(item: Row): boolean {
  return item.blockedOnThreadWait === true || item.pendingBackgroundTasks?.some(task => task.kind === "subagent") !== false;
}

export async function showThread(cli: Cli, target: Target, { item, local, parent }: Candidate, signal: AbortSignal, now: () => number): Promise<Sample | null> {
  const result = await read(cli, { show: item.threadId }, signal);
  const { thread, environmentId = local } = detail.parse(result.data);
  checkEnvironment(thread, local);
  if (local !== result.local || environmentId !== local || thread.projectId !== item.projectId || thread.threadId !== item.threadId) {
    throw new Error("Unrelated thread.");
  }
  if (inactive.has(thread.status) && thread.activeRunId === null) return null;
  if (!active.has(thread.status) || !thread.activeRunId || thread.latestRunId !== thread.activeRunId ||
      (item.activeRunId && item.activeRunId !== thread.activeRunId) ||
      thread.latestRunId !== item.latestRunId) throw new Error("Unconfirmed run.");
  // The CLI may omit subagents from a list. A missing child cannot prove the parent works independently.
  if (thread.status === "waiting" && (parent || waitingOnWorkers(item) || waitingOnWorkers(thread))) return null;
  const path = thread.worktreePath ?? target.root;
  if (!isLocalPath(path)) throw new Error("Not local.");
  const top = process.platform === "win32" ? canonicalPath(localWindowsPath(path)) : canonicalPath(path);
  const checkout = createHash("sha256").update(top).digest("hex");
  if (!target.checkouts.includes(checkout)) throw new Error("Different checkout.");
  return {
    sessionKey: t3SessionKey(thread.threadId), attemptId: t3AttemptId(thread.threadId, thread.activeRunId),
    checkout, observedAt: now(), state: pending.has(thread.status) ? "pending" : "started",
  };
}
