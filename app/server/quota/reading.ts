import { z } from "zod";

import type { ReaderProblem } from "../../shared/quota.ts";
import { describePoolIdentity } from "../library/index.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** How long the windows are that the providers name. */
export const SESSION = 5 * HOUR;
export const WEEK = 7 * 24 * HOUR;

/** Whether a window of this length can reset then. A clock that differs by a moment does not matter. */
export function canReset(resetAt: number, { observedAt, length }: { observedAt: number; length: number }): boolean {
  return resetAt > observedAt && resetAt - observedAt <= length + 5 * MINUTE;
}

/** A moment that can be written as a date and time. */
export const momentSchema = z.int().min(0).max(Date.UTC(9999, 0));

/** One provider's limits at one moment, in the names that 3.x gives them. */
export const readingSchema = z.object({
  observedAt: momentSchema,
  pools: z.array(z.object({
    id: z.string(),
    name: z.string(),
    subscription: z.string(),
    /** Whether credits pay once a limit is reached, or null when the provider does not say it. */
    canSpendCredits: z.boolean().nullable(),
    windows: z.array(z.object({ window: z.string(), remaining: z.number().min(0).max(100), resetAt: momentSchema.nullable() })).min(1),
  })).min(1),
  // Kept only in the reader database. A missing window loses its continuity.
  shareWindows: z.array(z.strictObject({ pool: z.string(), window: z.string(), generation: z.uuid() })).optional(),
});
export type Reading = z.infer<typeof readingSchema>;
export type PoolReading = Reading["pools"][number];

/** What one run of a reader gives: a reading, or why there is none. */
export type Outcome = ({ reading: Reading } | NoReading) & {
  /** Whether credits can be spent on this provider, when that comes from somewhere else than the reading. */
  credits?: boolean | null;
};
export interface NoReading {
  problem: ReaderProblem;
  needs?: string;
  /** The reader turns itself off, because the next run would be no better or could cost something. */
  stop?: true;
  /** The program ran and did not show that it was free. */
  unproven?: true;
}

const identitySchema = z.object({ name: z.string(), subscription: z.string() });

/** A pool with the names that 3.x shows for its ID. */
export function poolOf(id: string, { windows, canSpendCredits }: Pick<PoolReading, "windows" | "canSpendCredits">): PoolReading {
  return { id, ...identitySchema.parse(describePoolIdentity(id)), canSpendCredits, windows };
}
