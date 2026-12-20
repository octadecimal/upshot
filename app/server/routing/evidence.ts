import { z } from 'zod';

import { codexBuckets, codexCapacity } from '../../../tools/dashboard/codex-capacity.mjs';
import type { Observation } from './capacity.ts';

type AllowanceCost = { kind: 'included' } | { kind: 'metered'; includedExhausted: true } | null;
const claudeWindows = ['five_hour', 'seven_day'];

function resetTime(resets: unknown, observedAt: number): number | undefined {
  if (typeof resets !== 'number' || !Number.isSafeInteger(resets)) return undefined;
  const milliseconds = resets * 1000;
  return Number.isSafeInteger(milliseconds) && milliseconds > observedAt && milliseconds <= 8.64e15 ? milliseconds : undefined;
}

const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs = 3_600_000;
const windowNames = ['five_hour', 'weekly'];
const geminiModel = /^gemini(?:$|[-_.])/;
const claudeGptModel = /^(?:claude|gpt)(?:$|[-_.])/;
const antigravityHarness = /^antigravity(?:$|[-_])/;
const questionReasons = new Set(['capacity-unverified', 'cost-unverified']);
const isToken = (value: unknown): value is string => typeof value === 'string' && token.test(value);
const recordSchema = z.custom<Record<string, unknown>>(value => value !== null && typeof value === 'object');

/** Ordered quota group aliases tracked by Antigravity. See references/providers/antigravity.md. */
export const ANTIGRAVITY_GROUPS = Object.freeze(['gemini', 'claude_gpt']);

/** Return the Antigravity quota group alias (`gemini` or `claude_gpt`) for a model ID, or null. See references/providers/antigravity.md. */
export function antigravityGroupFor(modelId: unknown) {
  if (typeof modelId !== 'string') return null;
  const id = modelId.toLowerCase();
  if (geminiModel.test(id)) return 'gemini';
  if (claudeGptModel.test(id)) return 'claude_gpt';
  return null;
}

function isAntigravityRoute(candidate: Record<string, unknown> | undefined): candidate is Record<string, unknown> {
  if (candidate === undefined) return false;
  const { host, harness } = candidate;
  if (host != null) return host === 'antigravity';
  if (harness != null) {
    return typeof harness === 'string' && antigravityHarness.test(harness.toLowerCase());
  }
  return true;
}

/** Return the Antigravity quota group aliases whose routes are held for unverified capacity or cost. See references/providers/antigravity.md. */
export function antigravityQuestionGroups(selection: unknown, candidates: unknown) {
  const chosen = recordSchema.safeParse(selection).data;
  if (chosen?.['status'] !== 'held' || !Array.isArray(chosen['alternatives']) || !Array.isArray(candidates)) {
    return [];
  }
  const byRoute = new Map<unknown, Record<string, unknown>>();
  const candidateList: unknown[] = candidates;
  for (const input of candidateList) {
    const candidate = recordSchema.safeParse(input).data;
    if (candidate !== undefined) byRoute.set(candidate['routeId'], candidate);
  }
  const needed = new Set<string>();
  const alternatives: unknown[] = chosen['alternatives'];
  for (const input of alternatives) {
    const entry = recordSchema.safeParse(input).data;
    if (entry === undefined) continue;
    const code = recordSchema.safeParse(entry['decision']).data?.['code'];
    if (typeof code !== 'string' || !questionReasons.has(code)) continue;
    const candidate = byRoute.get(entry['routeId']);
    if (!isAntigravityRoute(candidate)) continue;
    const group = antigravityGroupFor(candidate['modelId']);
    if (group) needed.add(group);
  }
  return ANTIGRAVITY_GROUPS.filter(group => needed.has(group));
}

/** Convert a member's Antigravity quota report and overage evidence into selector capacity and cost evidence. See references/providers/antigravity.md. */
export function antigravityRoutingEvidence(input: unknown, now: number) {
  const { version, account, observedAt, groups, creditOveragesOff } = recordSchema.safeParse(input).data ?? {};
  if (version !== 1 || !isToken(account) || typeof observedAt !== 'number' || !Number.isSafeInteger(observedAt)
    || observedAt < 0 || observedAt > now) {
    throw new Error('Invalid Antigravity capacity evidence.');
  }
  const pools = [];
  const observations: Observation[] = [];
  for (const [group, input] of Object.entries(recordSchema.safeParse(groups).data ?? {})) {
    const report = recordSchema.safeParse(input).data;
    if (!isToken(group) || report === undefined) continue;
    const poolId = `antigravity:${account}:${group}`;
    const present = windowNames.filter(window => recordSchema.safeParse(report[window]).success);
    pools.push({ id: poolId, name: `Antigravity · ${group}`, subscription: 'Antigravity', windows: present });
    for (const window of present) {
      const { remainingPercent: remaining, resetsAt: resets } = recordSchema.parse(report[window]);
      const resetAt = resetTime(resets, observedAt);
      if (typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0 || remaining > 100
        || (resets != null && resetAt === undefined)) continue;
      observations.push({ poolId, window, source: 'user', observedAt, resetAt, remaining, unit: '%' });
    }
  }
  return { pools, observations, maxAgeMs, cost: creditOveragesOff === true ? { kind: 'included' } : null };
}

/** Convert a Claude Code status line or member reading into selector capacity and cost evidence. See references/providers/claude-code.md. */
export function claudeRoutingEvidence(input: unknown, now: number) {
  const { version, subscription, source, observedAt, rateLimits, usageCreditsSpendable } = recordSchema.safeParse(input).data ?? {};
  if (version !== 1 || typeof subscription !== 'string' || !token.test(subscription)
    || (source !== 'telemetry' && source !== 'user') || typeof observedAt !== 'number' || !Number.isSafeInteger(observedAt)
    || observedAt < 0 || observedAt > now) {
    throw new Error('Invalid Claude capacity evidence.');
  }
  const poolId = `claude-subscription:${subscription}`;
  const pool = { id: poolId, name: 'Claude subscription', subscription: 'Claude', windows: [...claudeWindows] };
  const observations: Observation[] = [];
  const rates = recordSchema.safeParse(rateLimits).data;
  for (const window of claudeWindows) {
    const reading = recordSchema.safeParse(rates?.[window]).data;
    if (reading === undefined) continue;
    const { used_percentage: used, resets_at: resets } = reading;
    const resetAt = resetTime(resets, observedAt);
    if (typeof used !== 'number' || !Number.isFinite(used) || used < 0 || used > 100
      || (resets != null && resetAt === undefined)) continue;
    observations.push({ poolId, window, source, observedAt, resetAt, remaining: 100 - used, unit: '%' });
  }
  const spendable = typeof usageCreditsSpendable === 'boolean' ? usageCreditsSpendable : undefined;
  return { pools: [pool], observations, maxAgeMs,
    costs: { [poolId]: allowanceCost({ pool, observations, spendable, now, maxAgeMs }) } };
}

/** Decide the cost of one pool from its usable windows and whether credits can be spent. */
export function allowanceCost({
  pool, observations, spendable, now, maxAgeMs: maximumAge,
}: { pool: { id: string; windows: readonly string[] }; observations: readonly Pick<Observation, 'poolId' | 'window' | 'observedAt' | 'resetAt' | 'remaining'>[]; spendable: unknown; now: number; maxAgeMs: number }): AllowanceCost {
  const usable = pool.windows.map(window => observations.find(entry => entry.poolId === pool.id
    && entry.window === window && now - entry.observedAt < maximumAge
    && (entry.resetAt === undefined || (entry.resetAt ?? 0) > now)));
  if (usable.some(entry => entry?.remaining !== undefined && entry.remaining <= 0)) {
    if (spendable === true) return { kind: 'metered', includedExhausted: true };
    return spendable === false ? { kind: 'included' } : null;
  }
  return usable.length > 0 && usable.every(entry => entry?.remaining !== undefined && entry.remaining > 0)
    ? { kind: 'included' } : null;
}

const codexCapacitySchema = z.object({
  pools: z.array(z.object({ id: z.string(), name: z.string(), subscription: z.string(), windows: z.array(z.string()) })),
  observations: z.array(z.object({
    poolId: z.string(), window: z.string(), source: z.string(), observedAt: z.number(),
    resetAt: z.number().optional(), remaining: z.number(), unit: z.string(),
  })),
  maxAgeMs: z.number(),
});
const codexBucketsSchema = z.map(z.string(), z.object({ creditsSpendable: z.unknown().optional() }));

/** Convert a sanitized Codex App Server reading into selector capacity and cost evidence. See references/providers/codex.md. */
export function codexRoutingEvidence(input: unknown, now: number) {
  // The legacy reader owns the result validation and its diagnostics until that reader moves.
  const rawCapacity: unknown = codexCapacity(input, now);
  const { pools, observations, maxAgeMs: maximumAge } = codexCapacitySchema.parse(rawCapacity);
  const { result, subscription } = recordSchema.parse(input);
  const rawBuckets: unknown = codexBuckets(result);
  const buckets = codexBucketsSchema.parse(rawBuckets);
  const costs: Record<string, AllowanceCost> = {};
  for (const pool of pools) {
    const limitId = pool.id.slice(`codex-chatgpt:${String(subscription)}:`.length);
    const spendable = buckets.get(limitId)?.creditsSpendable;
    costs[pool.id] = allowanceCost({ pool, observations, spendable, now, maxAgeMs: maximumAge });
  }
  return { pools, observations, maxAgeMs: maximumAge, costs };
}
