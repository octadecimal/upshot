import type { AreaMigrations } from "../index.ts";

/**
 * The codes that the Hub added to a build request or a merge approval. Only `hash` comes from a code, so the file does not hold
 * one. `press` is the ID of the person's press. No message is stored.
 */
export const hubCodes: AreaMigrations = {
  area: "hub-codes",
  steps: [
    // `subject` is the slice or the pull request's number. `folder` is the registered folder of a build. `thread` and `environment`
    // are T3's IDs, once they are known.
    `CREATE TABLE hub_codes (
      hash TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      project TEXT NOT NULL,
      repository TEXT,
      folder TEXT,
      subject TEXT NOT NULL,
      pressed_at TEXT NOT NULL,
      press TEXT NOT NULL,
      thread TEXT,
      environment TEXT
    ) STRICT;
    CREATE INDEX hub_codes_by_press ON hub_codes (press)`,
  ],
};
