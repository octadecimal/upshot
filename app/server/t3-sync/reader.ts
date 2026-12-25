import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { tokenSchema } from "../../shared/values.ts";
import { canonicalPath, checkoutName, explicitChildParent, folderId, isLocalPath, supervisesChild, t3AttemptId, t3SessionKey } from "../library/index.ts";
import { isT3Id, localWindowsPath, NotLaunched, type ProgramRun, runProgram, type T3Command, t3Installation, t3Launch, T3Unavailable, type ThreadCommand } from "../programs/index.ts";
import type { Sample, Target } from "../protocol/index.ts";

export const t3Id = z.string().refine(isT3Id);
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
  return { ...state, environmentId: t3Id.parse(metadata(home, "environment-id")) };
}

function running(folder: string) {
  try {
    const home = localWindowsPath(folder);
    return { home, before: localTarget(home) };
  } catch {
    throw new T3Unavailable("closed");
  }
}

type Asked<Command> = (command: Command, signal: AbortSignal) => Promise<{ environmentId: string; output: string }>;
/** What only reads from T3. The activity sync has no more than this. */
export type Cli = Asked<ThreadCommand>;
/**
 * The one way to ask T3, which can also start a thread and send to one. A command that was certainly not run fails with
 * `NotLaunched`. Any other failure of a start or a send leaves open what T3 did.
 */
export type T3Cli = Asked<T3Command>;

export function desktopCli(profile: string, execute = runProgram, env = process.env): T3Cli {
  return async (command, signal) => {
    if (process.platform !== "win32") throw new T3Unavailable("unsupported");
    // First, so that nobody is told to open an app that this PC does not have.
    const installed = t3Installation(env);
    const { home, before } = running(env["T3CODE_HOME"] ?? join(profile, ".t3"));
    const result = await execute(prepared(() => t3Launch(installed, home, command, signal, env)));
    if (result.ended === "not-started") throw new NotLaunched("T3 could not be run.");
    if (result.ended !== "exited" || result.code !== 0 || JSON.stringify(localTarget(home)) !== JSON.stringify(before)) {
      throw new Error("Read failed.");
    }
    return { environmentId: before.environmentId, output: result.output };
  };
}

function prepared(launch: () => ProgramRun): ProgramRun {
  try {
    return launch();
  } catch (error) {
    throw new NotLaunched("The command was refused.", { cause: error });
  }
}

const row = z.object({
  threadId: t3Id, projectId: t3Id, environmentId: t3Id.optional(),
  status: tokenSchema, latestRunId: t3Id.nullable(), activeRunId: t3Id.nullish(),
  delegatedFrom: z.object({ environmentId: t3Id.optional(), threadId: t3Id }).nullish(),
  parentThreadId: t3Id.nullish(), relationshipToParent: tokenSchema.nullish(),
  pendingBackgroundTasks: z.array(z.object({ kind: tokenSchema, childThreadId: z.unknown().optional() })).optional(),
  blockedOnThreadWait: z.boolean().optional(),
});
type Row = z.infer<typeof row>;
const detail = z.object({
  environmentId: t3Id.optional(),
  thread: row.extend({ activeRunId: t3Id.nullable(), worktreePath: z.string().nullable() }),
});
export const inactive: ReadonlySet<string> = new Set(["idle", "completed", "failed", "cancelled", "rolled_back", "interrupted"]);
const pending = new Set(["preparing", "queued", "starting"]);
export const active: ReadonlySet<string> = new Set([...pending, "running", "waiting"]);

function foreignDelegation(item: Row, local: string): boolean {
  const from = item.delegatedFrom?.environmentId;
  return from !== undefined && from !== local;
}

/** A list holds the project's whole history, so a busy PC can need several seconds. The poll keeps its own limit. */
const LIST_DEADLINE = 10_000;
const SHOW_DEADLINE = 4_000;

/** Asks T3 one thing within its deadline, and refuses an answer that is not whole. */
export async function read(cli: Cli, command: ThreadCommand, signal: AbortSignal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout("list" in command ? LIST_DEADLINE : SHOW_DEADLINE)]);
  deadline.throwIfAborted();
  const { output, environmentId } = await cli(command, deadline);
  deadline.throwIfAborted();
  if (Buffer.byteLength(output) > 1024 * 1024 || output.includes("\ufffd")) throw new Error("Incomplete output.");
  const data: unknown = JSON.parse(output);
  return { data, local: t3Id.parse(environmentId) };
}

export async function listThreads(cli: Cli, target: Target, signal: AbortSignal) {
  const { data, local } = await read(cli, { list: target.root }, signal);
  const rows = z.array(row).max(4096).parse(data);
  const keys = new Set<string>();
  const parents = new Set<string>();
  const eligible = rows.filter(item => {
    if (item.environmentId !== undefined && item.environmentId !== local) throw new Error("Different environment.");
    if (inactive.has(item.status) && item.activeRunId) throw new Error("Contradictory run.");
    if (item.projectId !== rows[0]?.projectId || keys.has(item.threadId)) throw new Error("Ambiguous list.");
    keys.add(item.threadId);
    // A foreign parent can own work on this PC. Require the list to identify the worker as local explicitly.
    return !foreignDelegation(item, local) || (item.environmentId === local && active.has(item.status));
  });
  const byId = new Map(eligible.map(item => [item.threadId, item]));
  for (const item of eligible) {
    if (inactive.has(item.status) || foreignDelegation(item, local)) continue;
    if (item.relationshipToParent === "subagent" && item.parentThreadId) parents.add(item.parentThreadId);
    if (item.delegatedFrom) parents.add(item.delegatedFrom.threadId);
  }
  return eligible.map(item => ({
    item, local, key: t3SessionKey(item.threadId), inactive: inactive.has(item.status),
    candidate: active.has(item.status), parent: parents.has(item.threadId),
    supervisor: supervisesChild(byId.get(explicitChildParent(item) ?? ""), item.threadId, true),
  }));
}

/** Where to read, and the project that the runs there belong to. */
export type ProjectTarget = Target & { id: string };

type Candidate = Awaited<ReturnType<typeof listThreads>>[number];

export class RejectedCheckout extends Error {}

function waitingOnWorkers(item: Row): boolean {
  return item.blockedOnThreadWait === true || item.pendingBackgroundTasks?.some(task => task.kind === "subagent") === true;
}

function idleWaitOnWorkers(item: Row): boolean {
  return item.status === "waiting" && !item.activeRunId && waitingOnWorkers(item);
}

function monitorOnlyWait(item: Row): boolean {
  const tasks = item.pendingBackgroundTasks;
  return item.status === "waiting" && !item.activeRunId && item.blockedOnThreadWait !== true
    && tasks !== undefined && tasks.length > 0 && tasks.every(task => task.kind === "monitor");
}

/** A thread that waits on workers has no run of its own, and the list may leave those workers out. */
export const WAITS_ON_WORKERS = "waits-on-workers";

export async function showThread(cli: Cli, target: ProjectTarget, { item, local, parent, supervisor }: Candidate, signal: AbortSignal,
  now: () => number): Promise<Sample | typeof WAITS_ON_WORKERS | null> {
  const result = await read(cli, { show: item.threadId }, signal);
  const { thread, environmentId = local } = detail.parse(result.data);
  const crossEnvironmentParent = foreignDelegation(item, local);
  if ((thread.environmentId ?? local) !== local || foreignDelegation(thread, local) !== crossEnvironmentParent
    || (crossEnvironmentParent && (thread.environmentId !== local || thread.delegatedFrom?.threadId !== item.delegatedFrom?.threadId
      || thread.delegatedFrom?.environmentId !== item.delegatedFrom?.environmentId))) throw new Error("Different environment.");
  if (local !== result.local || environmentId !== local || thread.projectId !== item.projectId || thread.threadId !== item.threadId) {
    throw new Error("Unrelated thread.");
  }
  if (inactive.has(thread.status) && thread.activeRunId === null) return null;
  if (!parent && item.latestRunId !== null && item.latestRunId === thread.latestRunId
    && monitorOnlyWait(item) && monitorOnlyWait(thread)) return null;
  if (item.latestRunId !== null && item.latestRunId === thread.latestRunId
    && idleWaitOnWorkers(item) && idleWaitOnWorkers(thread)) return WAITS_ON_WORKERS;
  if (!active.has(thread.status) || !thread.activeRunId || thread.latestRunId !== thread.activeRunId ||
      (item.activeRunId && item.activeRunId !== thread.activeRunId) ||
      thread.latestRunId !== item.latestRunId) throw new Error("Unconfirmed run.");
  // The CLI may omit subagents from a list. A missing child cannot prove the parent works independently.
  if (thread.status === "waiting" &&
      (parent || !thread.pendingBackgroundTasks || waitingOnWorkers(item) || waitingOnWorkers(thread))) return null;
  const path = thread.worktreePath ?? target.root;
  let top: string;
  try {
    if (!isLocalPath(path)) throw new Error("Not local.");
    top = process.platform === "win32" ? canonicalPath(localWindowsPath(path)) : canonicalPath(path);
  } catch {
    // This result identifies the run but invalidates its former checkout.
    throw new RejectedCheckout("Checkout unavailable.");
  }
  const checkout = checkoutName({ id: target.id, path: target.root }, folderId(top));
  const supervisorId = explicitChildParent(thread);
  const verifiedChild = supervisor && !crossEnvironmentParent && item.status === "running" && thread.status === "running"
    && supervisorId !== undefined && supervisorId === explicitChildParent(item);
  return {
    sessionKey: t3SessionKey(thread.threadId), attemptId: t3AttemptId(thread.threadId, thread.activeRunId),
    checkout, observedAt: now(), state: pending.has(thread.status) ? "pending" : "started",
    executionEnvironment: local, ...(crossEnvironmentParent && { crossEnvironmentParent: true }),
    ...(verifiedChild && { verifiedChild: true }),
  };
}
