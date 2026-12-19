import fs from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { askProgram, parseJson, type ReaderContext } from "./programs.ts";
import { type Outcome, poolOf } from "./reading.ts";

/** The first version with `agy usage`. */
const OLDEST = "1.5.22";
const SETTINGS = [".gemini", "antigravity-cli", "settings.json"];

const limitSchema = z.strictObject({ remainingPercent: z.number().min(0).max(100), resetsAt: z.int().positive() });
const groupSchema = z.partialRecord(z.enum(["five_hour", "weekly"]), limitSchema);
/** The groups as Upshot's provider page states them. Antigravity documents no fields, so no other form is read. */
const replySchema = z.strictObject({ groups: z.partialRecord(z.enum(["gemini", "claude_gpt"]), groupSchema) });

/** Reads Antigravity's limits. Its settings say whether credits are spent once a limit is reached. */
export async function readAntigravity(context: ReaderContext): Promise<Outcome> {
  const result = await askProgram(context, { program: "agy", args: ["usage", "--json"], oldest: OLDEST });
  if (result.problem !== undefined) return result;
  const credits = canSpendCredits(context.home);
  if (result.ended === "cut-off") return { problem: "too-slow", credits };
  if (result.code !== 0) return { problem: "failed", credits };
  const { data } = replySchema.safeParse(parseJson(result.output));
  const observedAt = context.now();
  const groups = Object.entries(data?.groups ?? {}).map(([group, limits]) => ({ group, limits: Object.entries(limits) }));
  const isKnown = groups.length > 0 && groups.every(({ limits }) => limits.length > 0 && limits.every(([, { resetsAt }]) => resetsAt * 1000 > observedAt));
  const pools = groups.map(({ group, limits }) => poolOf(`antigravity:${context.scope}:${group}`, {
    canSpendCredits: credits,
    windows: limits.map(([window, { remainingPercent, resetsAt }]) => ({ window, remaining: remainingPercent, resetAt: resetsAt * 1000 })),
  }));
  return isKnown ? { reading: { observedAt, pools }, credits } : { problem: "unknown-reply", credits };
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
