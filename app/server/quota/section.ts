import type { QuotaPool, QuotaSection } from "../../shared/quota.ts";
import { storedCounts } from "./evidence.ts";
import type { Reading } from "./reading.ts";
import type { ReaderRecord } from "./store.ts";
import { MAX_AGE } from "./stored.ts";

type QuotaWindow = QuotaPool["windows"][number];

/** Puts the collected readings beside the stored ones that the section has, so that each pool is there once. */
export function addReadings({ coverage, pools }: QuotaSection, records: readonly ReaderRecord[], now: number): QuotaSection {
  const readers = records.map(({ provider, state, problem, needs, triedAt, reading }) => ({
    provider, state, problem, needs, triedAt: timeOf(triedAt), readAt: timeOf(reading?.observedAt ?? null),
  }));
  const merged = new Map(pools.map((pool) => [pool.id, pool]));
  for (const { provider, reading } of records) {
    for (const pool of reading?.pools ?? []) {
      const { id, name, subscription } = pool;
      const windows = windowsOf(pool, reading?.observedAt ?? 0, merged.get(id)?.windows ?? [], now);
      merged.set(id, { id, provider, name, subscription, windows });
    }
  }
  const all = [...merged.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  const hasReadings = records.some(({ reading }) => reading !== null);
  return { coverage: hasReadings ? coverageOf(all) : coverage, pools: all, readers };
}

function windowsOf({ windows }: Reading["pools"][number], observedAt: number, stored: readonly QuotaWindow[], now: number): QuotaWindow[] {
  const newer = stored.filter((one) => storedCounts(one.observedAt === null ? null : Date.parse(one.observedAt), observedAt));
  const current = windows.map(({ window, remaining, resetAt }): QuotaWindow => {
    const saved = newer.find((one) => one.window === window);
    if (saved !== undefined) return saved;
    const hasReset = resetAt !== null && resetAt <= now;
    // What running tasks hold back is in the stored row, also when that has no reading.
    const reserved = stored.find((one) => one.window === window)?.reserved ?? null;
    const left = hasReset ? null : remaining;
    return {
      window, remaining: left, reserved, available: left === null ? null : Math.max(0, left - (reserved ?? 0)), unit: left === null ? null : "%",
      observedAt: timeOf(observedAt), resetAt: timeOf(resetAt), stale: hasReset || observedAt > now || now - observedAt >= MAX_AGE,
    };
  });
  return [...current, ...newer.filter((one) => !current.includes(one))];
}

function coverageOf(pools: readonly QuotaPool[]): QuotaSection["coverage"] {
  const windows = pools.flatMap((pool) => pool.windows);
  const current = windows.filter((window) => !window.stale && window.remaining !== null);
  if (current.length === 0) return "unavailable";
  return current.length === windows.length ? "available" : "partial";
}

function timeOf(at: number | null): string | null {
  return at === null ? null : new Date(at).toISOString();
}
