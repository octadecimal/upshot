import { z } from "zod";

import { providerSchema, timeSchema } from "./values.ts";

/** What is left of one limit. `remaining` is null when nothing is known, which is not the same as zero. */
export const quotaWindowSchema = z.object({
  window: z.string().nullable(),
  remaining: z.number().nullable(),
  reserved: z.number().nullable(),
  available: z.number().nullable(),
  unit: z.string().nullable(),
  observedAt: timeSchema.nullable(),
  resetAt: timeSchema.nullable(),
  stale: z.boolean(),
});

const WINDOWS: ReadonlyMap<string, string> = new Map([["five_hour", "session"], ["300 min", "session"], ["seven_day", "week"], ["10080 min", "week"], ["weekly", "week"]]);

/** The name of a limit: `session`, `week`, or what its provider calls it. */
export function windowName(window: string | null): string {
  return window === null ? "limit" : WINDOWS.get(window) ?? window;
}

/** One allowance that a provider counts by itself. Each of its windows must have something left. */
export const quotaPoolSchema = z.object({
  id: z.string(),
  provider: providerSchema,
  name: z.string().nullable(),
  subscription: z.string().nullable(),
  windows: z.array(quotaWindowSchema),
});
export type QuotaPool = z.infer<typeof quotaPoolSchema>;
export type QuotaWindow = z.infer<typeof quotaWindowSchema>;

/** The limit of a pool that stops its next task first, or null when nothing is known. */
export function bindingWindow({ windows }: QuotaPool): QuotaWindow | null {
  return windows.filter(({ remaining }) => remaining !== null).sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))[0] ?? null;
}

/** The providers whose quota Upshot can read in the background, once the person turns that on. */
export const readerProviderSchema = z.enum(["codex", "claude", "antigravity"]);
export type ReaderProvider = z.infer<typeof readerProviderSchema>;
export const READER_PROVIDERS = readerProviderSchema.options;

/** Why a reader has no new reading. The last two also turn it off. */
export const readerProblemSchema = z.enum([
  "not-installed", "unsupported-install", "unknown-version", "old-version", "signed-out", "no-subscription",
  "too-slow", "failed", "unknown-reply", "spent", "unproven",
]);
export type ReaderProblem = z.infer<typeof readerProblemSchema>;

/** One provider's reader. `stopped` means that it turned itself off, and `problem` says why. */
export const quotaReaderSchema = z.object({
  provider: readerProviderSchema,
  state: z.enum(["off", "on", "stopped"]),
  problem: readerProblemSchema.nullable(),
  /** The oldest version that works, when the installed one is older. */
  needs: z.string().nullable(),
  triedAt: timeSchema.nullable(),
  readAt: timeSchema.nullable(),
});
export type QuotaReader = z.infer<typeof quotaReaderSchema>;

/** The section `quota`. */
export const quotaSectionSchema = z.object({
  coverage: z.enum(["available", "partial", "unavailable"]),
  pools: z.array(quotaPoolSchema),
  readers: z.array(quotaReaderSchema).optional(),
});
export type QuotaSection = z.infer<typeof quotaSectionSchema>;

/** A name for a subscription, which 3.x also allows. */
export const scopeSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/);

/** `POST /api/quota/enable`. Without `scope`, the one that readings already have is used. */
export const enableReaderSchema = z.strictObject({
  provider: readerProviderSchema,
  scope: scopeSchema.optional(),
  /** For Claude: whether usage credits can be spent once a limit is reached. Upshot cannot see it. */
  canSpendCredits: z.boolean().optional(),
}).refine(({ provider, canSpendCredits }) => provider === "claude" || canSpendCredits === undefined);
export type EnableReader = z.infer<typeof enableReaderSchema>;
export const disableReaderSchema = z.strictObject({ provider: readerProviderSchema });

/** `GET /api/quota/readers`, which only the PC may ask: each reader with what the person chose for it. */
export const readerSettingsSchema = z.object({
  readers: z.array(z.object({
    ...quotaReaderSchema.shape,
    scope: z.string().nullable(),
    /** The scopes that readings already have. With several, the person chooses one. */
    scopes: z.array(z.string()),
    /** Whether credits can be spent, and since when that is known. It counts until `until`. */
    credits: z.object({ canSpend: z.boolean(), at: timeSchema, until: timeSchema }).nullable(),
  })),
});
export type ReaderSettings = z.infer<typeof readerSettingsSchema>;

/**
 * Whether a pool can be used, and the window that decides it. One empty window is enough to stop a pool. A window
 * whose reading is old or missing can be empty too, so it comes before one that has something left.
 */
export function poolState({ windows }: Pick<QuotaPool, "windows">): { state: "available" | "empty" | "stale" | "missing"; window: QuotaWindow | null } {
  const known = windows.filter((window) => !window.stale && leftOf(window) !== null).sort((a, b) => (leftOf(a) ?? 0) - (leftOf(b) ?? 0));
  const empty = known.filter((window) => leftOf(window) === 0).sort((a, b) => (b.resetAt ?? "").localeCompare(a.resetAt ?? ""));
  if (empty[0] !== undefined) return { state: "empty", window: empty[0] };
  const stale = windows.find((window) => window.stale);
  if (stale !== undefined) return { state: "stale", window: stale };
  const missing = windows.find((window) => leftOf(window) === null);
  if (missing !== undefined || known[0] === undefined) return { state: "missing", window: missing ?? null };
  return { state: "available", window: known[0] };
}

function leftOf({ available, remaining }: QuotaWindow): number | null {
  return available ?? remaining;
}

const PROGRAMS: Readonly<Record<ReaderProvider, string>> = { codex: "Codex", claude: "Claude Code", antigravity: "The Antigravity CLI" };

/** Says in words why a reader has no new reading, and what the person can do. */
export function describeReaderProblem({ provider, problem, needs }: Pick<QuotaReader, "provider" | "needs"> & { problem: ReaderProblem }): string {
  const program = PROGRAMS[provider];
  switch (problem) {
    case "not-installed": return `${program} was not found on this PC's search path.`;
    case "unsupported-install": return `${program} is installed in a way that Upshot cannot start without a shell.`;
    case "unknown-version": return `${program} gave no version that Upshot can read, so it was not asked.`;
    case "old-version": return `${program} needs version ${needs ?? "unknown"} or later. Update it, then turn the reader on again.`;
    case "signed-out": return `${program} is not signed in.`;
    case "no-subscription": return `${program} is signed in without a subscription, so it has no limits to read.`;
    case "too-slow": return `${program} took too long and was ended.`;
    case "failed": return `${program} ended with an error. It may need a new sign-in.`;
    case "unknown-reply": return `${program} gave a reply in a form that Upshot does not know, so nothing was read from it.`;
    case "spent": return `${program} used the model to answer, which costs quota or money. The reader turned itself off.`;
    case "unproven": return `${program} did not show that its answer was free. The reader turned itself off.`;
  }
}
