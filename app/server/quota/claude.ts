import { z } from "zod";

import { readUsage, type UsageLimit } from "./claude-usage.ts";
import { askProgram, parseJson, type ReaderContext } from "./programs.ts";
import { type NoReading, type Outcome, poolOf } from "./reading.ts";

/** The first version with `--safe-mode`. */
const OLDEST = "2.1.169";
const ARGUMENTS = ["-p", "/usage", "--output-format", "json", "--safe-mode", "--no-session-persistence", "--settings", '{"disableAllHooks":true}'];
const SIGNED_OUT = /\/login|not logged in/i;

const envelopeSchema = z.looseObject({ type: z.literal("result") });
const usedNothingSchema = z.object({ total_cost_usd: z.number(), num_turns: z.number(), usage: z.looseObject({ input_tokens: z.number(), output_tokens: z.number() }) });

/** Reads Claude's limits from `/usage`, which Claude Code answers by itself, without the model. */
export async function readClaude(context: ReaderContext): Promise<Outcome> {
  const result = await askProgram(context, { program: "claude", args: ARGUMENTS, oldest: OLDEST });
  if (result.problem !== undefined) return result;
  const { data: envelope } = envelopeSchema.safeParse(parseJson(result.output));
  if (envelope === undefined) return { problem: result.ended === "cut-off" ? "too-slow" : "failed", unproven: true };
  const text = z.string().safeParse(envelope["result"]).data ?? "";
  const cost = costOf(envelope);
  if (cost !== null) return cost;
  if (envelope["is_error"] !== false) return { problem: SIGNED_OUT.test(text) ? "signed-out" : "failed" };
  const observedAt = context.now();
  const limits = readUsage(text, observedAt);
  return limits === null ? { problem: "unknown-reply" } : { reading: { observedAt, pools: poolsOf(limits, context.scope) } };
}

/** Why the reader must not run again, or null when the envelope shows that the run used nothing. */
function costOf(envelope: z.infer<typeof envelopeSchema>): NoReading | null {
  const { total_cost_usd: cost, num_turns: turns, usage, modelUsage } = envelope;
  const models = z.record(z.string(), z.unknown()).safeParse(modelUsage).data ?? {};
  const used = [cost, turns, ...tokensIn(usage), Object.keys(models).length];
  if (used.some((value) => typeof value === "number" && value !== 0)) return { problem: "spent", stop: true };
  return usedNothingSchema.safeParse(envelope).success ? null : { problem: "unproven", stop: true };
}

/** Every count of tokens, at any depth, because a later version may add one. */
function tokensIn(value: unknown): unknown[] {
  const fields = z.record(z.string(), z.unknown()).safeParse(value).data ?? {};
  return Object.entries(fields).flatMap(([name, field]) => /tokens/i.test(name) && typeof field === "number" ? [field] : tokensIn(field));
}

function poolsOf(limits: readonly UsageLimit[], scope: string) {
  const main = `claude-subscription:${scope}`;
  const windowsOf = (model: string | null) => limits.filter((limit) => limit.model === model)
    .map(({ window, used, resetAt }) => ({ window, remaining: 100 - used, resetAt }));
  const families = limits.flatMap(({ model }) => model ?? []);
  return [
    poolOf(main, { windows: windowsOf(null), canSpendCredits: null }),
    ...families.map((family) => ({
      id: `${main}:${family}`, name: `Claude · ${family.charAt(0).toUpperCase()}${family.slice(1)}`, subscription: "Claude",
      canSpendCredits: null, windows: windowsOf(family),
    })),
  ];
}
