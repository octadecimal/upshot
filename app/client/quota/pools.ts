import { bindingWindow, poolState, type QuotaPool, type QuotaReader, type QuotaSection, type QuotaWindow } from "../../shared/quota.ts";

const ORDER: readonly QuotaPool["provider"][] = ["claude", "codex", "antigravity", "other"];

export interface ProviderQuota {
  provider: QuotaPool["provider"];
  pools: QuotaPool[];
  /** Null when this server has no reader for the provider, or does not say. */
  reader: QuotaReader | null;
}

/** Every provider with a limit or a reader, in an order that stays the same. */
export function quotaByProvider({ pools, readers = [] }: QuotaSection): ProviderQuota[] {
  return ORDER.map((provider) => ({
    provider,
    pools: pools.filter((pool) => pool.provider === provider),
    reader: readers.find((one) => one.provider === provider) ?? null,
  })).filter((one) => one.pools.length > 0 || one.reader !== null);
}

export interface PoolLimit {
  state: ReturnType<typeof poolState>["state"];
  /** The limit to name: what stops the pool, or what stops its next task first. Null when nothing was ever read. */
  window: QuotaWindow | null;
  /** What to show for the whole pool. Null means that nobody knows. */
  left: number | null;
}

/** Puts the two shared rules together: whether a pool can run, and which of its limits binds. */
export function limitOf(pool: QuotaPool): PoolLimit {
  const { state, window } = poolState(pool);
  // A pool can also be empty because running tasks hold what is left.
  if (state === "empty") return { state, window, left: 0 };
  const binding = bindingWindow(pool);
  return { state, window: binding ?? window, left: binding?.remaining ?? null };
}

/** The pools that surely cannot run, whether every other one surely can, and the one with the least left that can. */
export function summaryOf(pools: readonly QuotaPool[]): { empty: QuotaPool[]; isCertain: boolean; lowest: { pool: QuotaPool; left: number } | null } {
  const limits = pools.map((pool) => ({ pool, ...limitOf(pool) }));
  const usable = limits.flatMap(({ pool, state, left }) => state === "available" && left !== null ? [{ pool, left }] : []).sort((a, b) => a.left - b.left);
  return {
    empty: limits.filter(({ state }) => state === "empty").map(({ pool }) => pool),
    isCertain: limits.every(({ state }) => state === "available" || state === "empty"),
    lowest: usable[0] ?? null,
  };
}

/** Whether a number is a share of the whole limit. Only then can a meter show it. */
export function isShare({ unit }: Pick<QuotaWindow, "unit">): boolean {
  return unit === null || unit === "%" || unit === "percent";
}

/** What is left, in words. A rest that rounds to nothing is not nothing. */
export function amount(left: number, window: Pick<QuotaWindow, "unit"> | null): string {
  const rounded = left > 0 && left < 1 ? "<1" : String(Math.round(left));
  return window === null || isShare(window) ? `${rounded}%` : `${rounded} ${window.unit ?? ""}`;
}

/** A pool's name below its provider's, which 3.x puts in front. */
export function poolName({ name, subscription }: QuotaPool, providerName: string): string {
  const text = name ?? subscription ?? "Limits";
  const prefix = `${providerName} · `;
  return text.startsWith(prefix) && text.length > prefix.length ? text.slice(prefix.length) : text;
}

/** A pool's name where its provider is not beside it. */
export function fullPoolName(pool: QuotaPool, providerName: string, joint = " "): string {
  const name = poolName(pool, providerName);
  return name.startsWith(providerName) ? name : `${providerName}${joint}${name}`;
}
