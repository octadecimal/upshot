import { type Allowance, allowanceSchema, type ReadingChange, type Readings } from "../../shared/settings.ts";
import { scopeSchema } from "../../shared/quota.ts";

const UNITS: Readonly<Record<string, number>> = { m: 60_000, h: 3_600_000, d: 86_400_000 };
const WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

/** The moment that a text names: a time with its zone, or how long from now, such as `+4h`. Whole seconds are enough. */
export function momentOf(text: string, now: number): string | null {
  const typed = text.trim();
  const [, count, unit] = /^\+(\d+)([mhd])$/.exec(typed) ?? [];
  const time = count !== undefined && unit !== undefined ? now + Number(count) * (UNITS[unit] ?? 0) : WITH_ZONE.test(typed) ? Date.parse(typed) : Number.NaN;
  const moment = new Date(Math.floor(time / 1000) * 1000);
  return Number.isNaN(moment.getTime()) ? null : moment.toISOString();
}

/** What was typed for each limit, by its name. */
export type Typed = Readonly<Record<string, { left: string; reset: string }>>;
export interface ReadingProblem {
  field: string | null;
  problem: string;
}

/** The reading that the person typed, or the first field that is wrong. A limit without any text is left out. */
export function readingOf(allowance: Allowance, typed: Typed, now: number): { reading: ReadingChange } | ReadingProblem {
  for (const [field, value] of Object.entries(allowance)) {
    if (field !== "provider" && !scopeSchema.safeParse(value).success) return { field, problem: "Use letters, digits, dots, dashes and underscores, and begin with a letter or digit." };
  }
  const windows: ReadingChange["windows"] = [];
  for (const [window, { left, reset }] of Object.entries(typed)) {
    if (left.trim() === "" && reset.trim() === "") continue;
    const remaining = left.trim() === "" ? Number.NaN : Number(left);
    if (!(remaining >= 0 && remaining <= 100)) return { field: `left ${window}`, problem: "Type a number from 0 to 100." };
    const resetAt = reset.trim() === "" ? null : momentOf(reset, now);
    if (resetAt === null && reset.trim() !== "") {
      return { field: `reset ${window}`, problem: "Type a time with its zone, such as 2026-12-19T18:00Z, or how long from now, such as +4h." };
    }
    if (resetAt !== null && Date.parse(resetAt) <= now) return { field: `reset ${window}`, problem: "This moment has passed." };
    windows.push({ window, remaining, resetAt });
  }
  return windows.length === 0 ? { field: null, problem: "Type what is left of at least one limit." } : { reading: { allowance, windows } };
}

/** The allowances that some readings are about, as far as a person can type one for them. */
export function allowancesOf(readings: Readings["readings"]): { id: string; allowance: Allowance }[] {
  const ids = new Set(readings.flatMap(({ pools }) => pools.map(({ id }) => id)));
  return [...ids].flatMap((id) => {
    const allowance = allowanceOf(id);
    return allowance === null ? [] : [{ id, allowance }];
  });
}

/** Reads the ID of a pool. Null for one that nobody types. */
export function allowanceOf(id: string): Allowance | null {
  const [kind, scope, part, ...more] = id.split(":");
  if (more.length > 0) return null;
  const said = kind === "codex-chatgpt" ? { provider: "codex", scope, limit: part }
    : kind === "claude-subscription" && part === undefined ? { provider: "claude", scope }
      : kind === "antigravity" ? { provider: "antigravity", scope, group: part } : null;
  return allowanceSchema.safeParse(said).data ?? null;
}
