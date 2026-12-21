import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { quotaReaderSchema, READER_PROVIDERS, readerProblemSchema, type ReaderProvider, readerProviderSchema } from "../../shared/quota.ts";
import type { Database } from "../database/index.ts";
import { parseJson } from "./programs.ts";
import { momentSchema, type Outcome, type Reading, readingSchema } from "./reading.ts";

const MINUTE = 60_000;
/** A run ends after 20 seconds. The rest is for what it takes to end it. */
const CLAIM = 30_000;
/** How long to wait after one failure, after two, and so on. The last one stays. */
const PAUSES = [1, 2, 4, 8, 15].map((minutes) => minutes * MINUTE);
/** So many runs in a row may end without proof that they were free. */
const MOST_UNPROVEN = 3;
const DAY = 24 * 60 * MINUTE;
/** What the person said about Claude counts for 30 days. Antigravity's settings are read at each run. */
const CREDITS_COUNT_FOR: Readonly<Record<ReaderProvider, number>> = { codex: 0, claude: 30 * DAY, antigravity: 60 * MINUTE };

/** What is known about one provider's reader. */
export interface ReaderRecord {
  provider: ReaderProvider;
  state: z.infer<typeof quotaReaderSchema>["state"];
  scope: string | null;
  credits: { canSpend: boolean; at: number; until: number } | null;
  problem: z.infer<typeof readerProblemSchema> | null;
  needs: string | null;
  failures: number;
  triedAt: number | null;
  reading: Reading | null;
  /** Until when a run has the reader for itself. */
  claimedUntil: number | null;
}

/** A moment that no date has is left out, and the reader then runs again soon. */
const time = momentSchema.nullable().catch(null);
const rowSchema = z.object({
  provider: readerProviderSchema, state: quotaReaderSchema.shape.state, scope: z.string(),
  credits: z.int().nullable(), credits_at: time, problem: readerProblemSchema.nullable(), needs: z.string().nullable(),
  failures: z.int(), tried_at: time, run_until: time,
  // A reading that another version wrote in another form is read again soon.
  reading: z.string().transform(parseJson).pipe(readingSchema).nullable().catch(null),
});

function storedReading(reading: Reading, last: Reading | null): Reading {
  const prior = new Map(last?.shareWindows?.map(row => [JSON.stringify([row.pool, row.window]), row.generation]));
  return { ...reading, shareWindows: reading.pools.flatMap(pool => pool.windows.map(({ window }) => ({
    pool: pool.id, window, generation: prior.get(JSON.stringify([pool.id, window])) ?? randomUUID(),
  }))) };
}

/** The readers' settings and their last readings, which the server and the commands share. */
export class ReaderStore {
  readonly #database: Database | null;

  /** Without a database nothing was ever turned on, and nothing can be. */
  constructor(database: Database | null) {
    this.#database = database;
  }

  /** Every provider, also one that nobody has turned on yet. A row that cannot be read counts as one, so that it stops no other. */
  list(): ReaderRecord[] {
    const rows = this.#database === null ? [] : this.#database.read((sql) => sql.prepare("SELECT * FROM quota_readers").all()).flatMap((row) => rowSchema.safeParse(row).data ?? []);
    return READER_PROVIDERS.map((provider) => {
      const row = rows.find((one) => one.provider === provider);
      if (row === undefined) {
        return { provider, state: "off", scope: null, credits: null, problem: null, needs: null, failures: 0, triedAt: null, reading: null, claimedUntil: null };
      }
      const { credits, credits_at: at, tried_at: triedAt, run_until: claimedUntil, ...rest } = row;
      return { ...rest, triedAt, claimedUntil, credits: credits === null || at === null ? null : { canSpend: credits === 1, at, until: at + CREDITS_COUNT_FOR[provider] } };
    });
  }

  get(provider: ReaderProvider): ReaderRecord {
    const record = this.list().find((one) => one.provider === provider);
    if (record === undefined) throw new Error(`There is no reader for ${provider}.`);
    return record;
  }

  /** Turns a reader on, or lets one that stopped start over. The reading and the answer about credits are of one scope. */
  enable(provider: ReaderProvider, { scope, canSpendCredits }: { scope: string; canSpendCredits: boolean | undefined }, now: number): void {
    this.#write((sql) => {
      sql.prepare(`INSERT INTO quota_readers (provider, state, scope) VALUES (?1, 'on', ?2) ON CONFLICT (provider) DO UPDATE SET
        state = 'on', reading = CASE WHEN scope <> ?2 THEN NULL WHEN state = 'on' THEN reading
          WHEN json_valid(reading) THEN json_remove(reading, '$.shareWindows') ELSE reading END,
        credits = CASE WHEN scope = ?2 THEN credits END, scope = ?2,
        problem = NULL, needs = NULL, failures = 0, unproven = 0, tried_at = NULL, run = NULL, run_until = NULL`).run(provider, scope);
      if (canSpendCredits !== undefined) {
        sql.prepare("UPDATE quota_readers SET credits = ?, credits_at = ? WHERE provider = ?").run(canSpendCredits ? 1 : 0, now, provider);
      }
    });
  }

  /** Turns a reader off and drops what it read. The scope and the person's answer about Claude's credits stay for the next time. */
  disable(provider: ReaderProvider): void {
    this.#write((sql) => {
      sql.prepare(`UPDATE quota_readers SET state = 'off', reading = NULL, credits = CASE provider WHEN 'claude' THEN credits END, problem = NULL, needs = NULL, failures = 0, unproven = 0,
        tried_at = NULL, run = NULL, run_until = NULL WHERE provider = ?`).run(provider);
    });
  }

  /** Takes the reader for one run, or gives null when it is off, or another run has it. */
  claim(provider: ReaderProvider, now: number): string | null {
    const run = randomUUID();
    const { changes } = this.#write((sql) => sql.prepare(`UPDATE quota_readers SET run = ?1, run_until = ?2
      WHERE provider = ?3 AND state = 'on' AND (run IS NULL OR run_until <= ?4 OR run_until > ?2)`).run(run, now + CLAIM, provider, now));
    return Number(changes) === 1 ? run : null;
  }

  /** Gives the reader back without a result. */
  release(provider: ReaderProvider, run: string): void {
    this.#write((sql) => {
      sql.prepare("UPDATE quota_readers SET run = NULL, run_until = NULL WHERE provider = ? AND run = ?").run(provider, run);
    });
  }

  /** Stores what a run gave. It counts for nothing when the reader was turned off or changed meanwhile. */
  finish(provider: ReaderProvider, run: string, outcome: Outcome, now: number): void {
    this.#write((sql) => {
      const mine = "WHERE provider = ? AND run = ?";
      if (outcome.credits !== undefined) {
        const credits = outcome.credits === null ? [null, null] : [outcome.credits ? 1 : 0, now];
        sql.prepare(`UPDATE quota_readers SET credits = ?, credits_at = ? ${mine}`).run(...credits, provider, run);
      }
      if ("reading" in outcome) {
        const previous = rowSchema.safeParse(sql.prepare(`SELECT * FROM quota_readers ${mine}`).get(provider, run));
        if (!previous.success || previous.data.state !== "on") return;
        const reading = storedReading(outcome.reading, previous.data.reading);
        sql.prepare(`UPDATE quota_readers SET reading = ?, problem = NULL, needs = NULL, failures = 0, unproven = 0, tried_at = ?, run = NULL, run_until = NULL ${mine}`)
          .run(JSON.stringify(reading), now, provider, run);
        return;
      }
      const { problem, needs = null, stop = false, unproven = false } = outcome;
      sql.prepare(`UPDATE quota_readers SET problem = ?, needs = ?, failures = failures + 1, unproven = CASE WHEN ? THEN unproven + 1 ELSE 0 END,
        state = CASE WHEN ? THEN 'stopped' ELSE state END, tried_at = ?, run = NULL, run_until = NULL ${mine}`)
        .run(problem, needs, unproven ? 1 : 0, stop ? 1 : 0, now, provider, run);
      sql.prepare("UPDATE quota_readers SET state = 'stopped', problem = 'unproven' WHERE provider = ? AND unproven >= ?").run(provider, MOST_UNPROVEN);
    });
  }

  #write<Result>(change: (sql: DatabaseSync) => Result): Result {
    if (this.#database === null) throw new Error("The quota readers have no database.");
    return this.#database.write("quota", change);
  }
}

/** Whether a run has the reader now. A claim that ends later than any can was made before the clock was set back. */
export function isClaimed({ claimedUntil }: ReaderRecord, now: number): boolean {
  return claimedUntil !== null && claimedUntil > now && claimedUntil <= now + CLAIM;
}

/** Whether it is time for the next run. A clock that was set back does not make it wait. */
export function isDue(record: ReaderRecord, now: number, interval: number): boolean {
  const { state, failures, triedAt } = record;
  if (state !== "on" || isClaimed(record, now)) return false;
  const pause = failures === 0 ? 0 : PAUSES[Math.min(failures, PAUSES.length) - 1] ?? 0;
  return triedAt === null || triedAt > now || now - triedAt >= Math.max(interval, pause);
}

/** Whether credits can be spent, or null when nothing says it now. What was learned or said counts only while the reader is on. */
export function creditsOf({ state, credits }: ReaderRecord, now: number): boolean | null {
  return state === "on" && credits !== null && credits.at <= now && now < credits.until ? credits.canSpend : null;
}
