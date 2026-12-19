import { z } from "zod";

import { scopeSchema } from "../../shared/quota.ts";
import { codexRoutingEvidence } from "../library/index.ts";
import { askProgram, parseJson, type ReaderContext } from "./programs.ts";
import { canReset, type NoReading, type Outcome, poolOf, type Reading } from "./reading.ts";

const ACCOUNT = 2;
const LIMITS = 3;
const lineOf = (message: object) => `${JSON.stringify(message)}\n`;
const OPENING = lineOf({ id: 1, method: "initialize", params: { clientInfo: { name: "upshot_dashboard", version: "1" } } });
const ASK_ACCOUNT = lineOf({ method: "initialized", params: {} }) + lineOf({ id: ACCOUNT, method: "account/read", params: { refreshToken: false } });
const ASK_LIMITS = lineOf({ id: LIMITS, method: "account/rateLimits/read" });

/** An answer to a question. A message with a method is the server's own. */
const answerSchema = z.object({ id: z.int(), method: z.undefined().optional(), result: z.unknown().optional(), error: z.unknown().optional() });
const accountSchema = z.object({ account: z.looseObject({ type: z.string() }).nullable() });
const MINUTE = 60_000;
const LONGEST = 366 * 24 * 60;
const windowSchema = z.object({
  usedPercent: z.number().min(0).max(100), windowDurationMins: z.int().positive().max(LONGEST), resetsAt: z.int().positive().nullish(),
});
/** Only whether credits can be spent is taken from them. The amounts are left where they came from. */
const creditsSchema = z.object({ hasCredits: z.boolean(), unlimited: z.boolean() }).transform(({ hasCredits, unlimited }) => hasCredits || unlimited);
const bucketSchema = z.object({
  limitId: scopeSchema.nullish(), primary: windowSchema.nullish(), secondary: windowSchema.nullish(), credits: creditsSchema.nullish().catch(null),
}).transform(({ credits, ...bucket }) => ({ ...bucket, creditsSpendable: credits ?? null }));
const limitsSchema = z.object({ rateLimits: bucketSchema, rateLimitsByLimitId: z.record(z.string(), bucketSchema).nullish() })
  .refine(({ rateLimitsByLimitId }) => Object.entries(rateLimitsByLimitId ?? {}).every(([id, { limitId }]) => id === limitId));
const evidenceSchema = z.object({
  pools: z.array(z.object({ id: z.string(), windows: z.array(z.string()) })),
  observations: z.array(z.object({ poolId: z.string(), window: z.string(), remaining: z.number(), resetAt: z.number().optional() })),
});

/** Reads Codex's limits through its App Server, which answers without the model. */
export async function readCodex(context: ReaderContext): Promise<Outcome> {
  let refusal: NoReading | null = null;
  let limits: { given: unknown; observedAt: number } | null = null;
  const result = await askProgram(context, {
    program: "codex", args: ["app-server"],
    conversation: {
      opening: OPENING,
      hear: (line, input) => {
        const { data: message } = answerSchema.safeParse(parseJson(line));
        if (message === undefined || refusal !== null || limits !== null) return;
        if (message.error !== undefined) refusal = { problem: "failed" };
        else if (message.id === 1) input.send(ASK_ACCOUNT);
        else if (message.id === ACCOUNT) refusal = refusalOf(message.result);
        else if (message.id === LIMITS) limits = { given: message.result, observedAt: context.now() };
        if (refusal !== null || limits !== null) input.end();
        else if (message.id === ACCOUNT) input.send(ASK_LIMITS);
      },
    },
  });
  return concludeFrom(result, { refusal, limits }, context.scope);
}

/** What was heard counts, also when the program then had to be ended. */
function concludeFrom(
  result: Awaited<ReturnType<typeof askProgram>>,
  { refusal, limits }: { refusal: NoReading | null; limits: { given: unknown; observedAt: number } | null },
  scope: string,
): Outcome {
  if (limits !== null) return limitsOf(limits, scope);
  if (refusal !== null) return refusal;
  return result.problem !== undefined ? result : { problem: result.ended === "cut-off" ? "too-slow" : "failed" };
}

/** Why this account has no limits to ask for, or null when it has. */
function refusalOf(given: unknown): NoReading | null {
  const { data } = accountSchema.safeParse(given);
  if (data === undefined) return { problem: "unknown-reply" };
  if (data.account === null) return { problem: "signed-out" };
  return data.account.type === "chatgpt" ? null : { problem: "no-subscription" };
}

function limitsOf({ given, observedAt }: { given: unknown; observedAt: number }, scope: string): Outcome {
  const { data: limits } = limitsSchema.safeParse(given);
  if (limits === undefined) return { problem: "unknown-reply" };
  const buckets = [limits.rateLimits, ...Object.values(limits.rateLimitsByLimitId ?? {})];
  const windows = buckets.flatMap(({ primary, secondary }) => [primary ?? [], secondary ?? []].flat());
  const isKnown = windows.every(({ resetsAt, windowDurationMins }) => !resetsAt || canReset(resetsAt * 1000, { observedAt, length: windowDurationMins * MINUTE }));
  if (!isKnown) return { problem: "unknown-reply" };
  const { pools, observations } = evidenceSchema.parse(codexRoutingEvidence({ version: 1, subscription: scope, observedAt, result: limits }, observedAt));
  // The 3.x function leaves out a window that it does not accept.
  if (observations.length !== pools.flatMap((pool) => pool.windows).length) return { problem: "unknown-reply" };
  const read: Reading["pools"] = pools.filter(({ windows }) => windows.length > 0).map(({ id }) => poolOf(id, {
    canSpendCredits: buckets.findLast(({ limitId }) => id === `codex-chatgpt:${scope}:${limitId ?? ""}`)?.creditsSpendable ?? null,
    windows: observations.filter(({ poolId }) => poolId === id).map(({ window, remaining, resetAt }) => ({ window, remaining, resetAt: resetAt ?? null })),
  }));
  return read.length === 0 ? { problem: "unknown-reply" } : { reading: { observedAt, pools: read } };
}
