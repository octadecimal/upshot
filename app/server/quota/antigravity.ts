import fs from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { askProgram, parseJson, type ReaderContext } from "./programs.ts";
import { canReset, type NoReading, type Outcome, type PoolReading, poolOf, SESSION, WEEK } from "./reading.ts";

/** The first version with `agy usage`. */
const OLDEST = "1.5.22";
const SETTINGS = [".gemini", "antigravity-cli", "settings.json"];

const bucketSchema = z.strictObject({
  id: z.string().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  window: z.enum(["weekly", "5h"]),
  remaining_fraction: z.number().min(0).max(1),
  reset_time: z.iso.datetime({ offset: true }).transform((time) => Date.parse(time)).optional(),
  disabled: z.boolean().optional(),
});
const groupSchema = z.object({
  name: z.enum(["Gemini Models", "Claude and GPT models"]),
  buckets: z.array(bucketSchema),
});
/** The undocumented reply form observed in agy 1.6.1. */
const replySchema = z.object({
  status: z.literal("SUCCESS"),
  command: z.object({
    name: z.literal("usage"),
    data: z.object({ groups: z.array(groupSchema).min(1) }),
  }),
});

/** Reads Antigravity's limits. Its settings say whether credits are spent once a limit is reached. */
export async function readAntigravity(context: ReaderContext): Promise<Outcome> {
  const result = await askProgram(context, { program: "agy", args: ["usage", "--json"], oldest: OLDEST });
  if (result.problem !== undefined) return result;
  const credits = canSpendCredits(context.home);
  if (result.ended === "cut-off") return { problem: "too-slow", credits };
  if (result.code !== 0) return { problem: "failed", credits };
  const { data } = replySchema.safeParse(parseJson(result.output));
  const unknownReply: NoReading & { credits: boolean | null } = { problem: "unknown-reply", credits };
  if (data === undefined) return unknownReply;

  const observedAt = context.now();
  const pools: PoolReading[] = [];
  const seenGroups = new Set<string>();
  for (const { name, buckets } of data.command.data.groups) {
    if (seenGroups.has(name)) return unknownReply;
    seenGroups.add(name);
    const group = name === "Gemini Models" ? "gemini" : "claude_gpt";
    const seenWindows = new Set<string>();
    const windows: PoolReading["windows"] = [];
    for (const bucket of buckets) {
      const { disabled, reset_time: resetAt } = bucket;
      const window = bucket.window === "weekly" ? "weekly" : "five_hour";
      if (seenWindows.has(window)) return unknownReply;
      seenWindows.add(window);
      if (disabled === true) continue;
      const length = window === "weekly" ? WEEK : SESSION;
      if (resetAt === undefined || !canReset(resetAt, { observedAt, length })) return unknownReply;
      windows.push({ window, remaining: bucket.remaining_fraction * 100, resetAt });
    }
    if (windows.length === 0) return unknownReply;
    pools.push(poolOf(`antigravity:${context.scope}:${group}`, { canSpendCredits: credits, windows }));
  }
  return { reading: { observedAt, pools }, credits };
}

/** One key of the settings file, which is off when the file does not have it. Nothing else in the file is kept. */
function canSpendCredits(home: string): boolean | null {
  let text: string;
  try {
    text = fs.readFileSync(join(home, ...SETTINGS), "utf8");
  } catch {
    return null;
  }
  const { data } = z.object({ useG1Credits: z.boolean().default(false) }).safeParse(parseJson(text));
  return data?.useG1Credits ?? null;
}
