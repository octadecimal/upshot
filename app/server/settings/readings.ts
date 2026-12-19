import { z } from "zod";

import { type Allowance, type ReadingChange, type readingRemovalSchema, type Readings, readingsSchema } from "../../shared/settings.ts";
import { providerSchema } from "../../shared/values.ts";
import { clearCapacity, describePoolIdentity, listCapacity, normalizePoolId, saveCapacity } from "../library/index.ts";
import { reasonOf } from "./refusals.ts";

const recordsSchema = z.array(z.object({
  provider: z.string(), scope: z.string(), observedAt: z.number(), stale: z.boolean(),
  pools: z.array(z.object({ id: z.string(), name: z.string().optional() })),
  observations: z.array(z.object({ poolId: z.string(), window: z.string(), remaining: z.number(), resetAt: z.number().nullish() })),
}));
const identitySchema = z.object({ provider: providerSchema });
const clearedSchema = z.object({ cleared: z.number() });
const timeOf = (time: number) => new Date(time).toISOString();

/** The quota readings in `~/.upshot-dashboard/capacity/`, which a person typed or a command saved. 3.x shares them. */
export class ReadingSettings {
  readonly #store: string;

  constructor(store: string) {
    this.#store = store;
  }

  read(now: number): Readings {
    try {
      return readingsSchema.parse({
        problem: null,
        readings: recordsSchema.parse(listCapacity(this.#store, now)).map(({ provider: source, scope, observedAt, stale, pools, observations }) => ({
          source, scope, observedAt: timeOf(observedAt), isStale: stale,
          pools: pools.map(({ id, name }) => ({
            id, name: name ?? null, provider: identitySchema.parse(describePoolIdentity(id)).provider,
            windows: observations.filter(({ poolId }) => poolId === id).map(({ window, remaining, resetAt }) => ({
              window, remaining, resetAt: resetAt === undefined || resetAt === null ? null : timeOf(resetAt),
            })),
          })),
        })),
      });
    } catch (error) {
      return { readings: [], problem: reasonOf(error) };
    }
  }

  /** Saves what the person read now. Each allowance has a file of its own, so that one never replaces another. */
  save({ allowance, windows }: ReadingChange, now: number): void {
    const poolId = poolOf(allowance);
    saveCapacity(this.#store, "manual", {
      version: 1, observedAt: now, source: "user", scope: fileScope(poolId),
      pools: [{ poolId, windows: windows.map(({ window, remaining, resetAt }) => ({ window, remaining, ...(resetAt === null ? {} : { resetsAt: Date.parse(resetAt) }) })) }],
    }, now);
  }

  /** Says how many files it deleted or shortened. */
  remove(removal: z.infer<typeof readingRemovalSchema>, now: number): number {
    const which = "all" in removal ? { all: true } : { provider: removal.source, scope: removal.scope };
    return clearedSchema.parse(clearCapacity(this.#store, which, now)).cleared;
  }
}

function poolOf(allowance: Allowance): string {
  switch (allowance.provider) {
    case "codex": return `codex-chatgpt:${allowance.scope}:${allowance.limit}`;
    case "claude": return `claude-subscription:${allowance.scope}`;
    case "antigravity": return `antigravity:${allowance.scope}:${allowance.group}`;
  }
}

/** The name that 3.x gives the file of a typed reading: a 64-bit FNV-1a hash of the allowance's ID. */
export function fileScope(poolId: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const character of z.string().parse(normalizePoolId(poolId))) hash = ((hash ^ BigInt(character.charCodeAt(0))) * 0x100000001b3n) & 0xffffffffffffffffn;
  return `p-${hash.toString(16).padStart(16, "0")}`;
}
