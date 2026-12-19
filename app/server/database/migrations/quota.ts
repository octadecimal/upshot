import type { AreaMigrations } from "../index.ts";

export const quota: AreaMigrations = {
  area: "quota",
  steps: [
    // `run` names the run that is under way, and `run_until` ends its claim when its process is gone.
    `CREATE TABLE quota_readers (
      provider TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      scope TEXT NOT NULL,
      credits INTEGER,
      credits_at INTEGER,
      problem TEXT,
      needs TEXT,
      failures INTEGER NOT NULL DEFAULT 0,
      unproven INTEGER NOT NULL DEFAULT 0,
      tried_at INTEGER,
      reading TEXT,
      run TEXT,
      run_until INTEGER
    ) STRICT`,
  ],
};
