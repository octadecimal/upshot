import type { AreaMigrations } from "../index.ts";

/**
 * The threads that the Hub started, or tried to. `press` is the ID of the person's press. Only the title comes from what the
 * person wrote. `kind`, `state` and `reason` are open text, so that a later value needs no step here.
 */
export const hubStarts: AreaMigrations = {
  area: "hub-starts",
  steps: [
    // `base` is the branch that the worktree of a fix starts from. `thread` and `environment` are T3's IDs, once it answered.
    `CREATE TABLE hub_starts (
      press TEXT PRIMARY KEY,
      project TEXT NOT NULL,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      pressed_at TEXT NOT NULL,
      state TEXT NOT NULL,
      reason TEXT,
      base TEXT,
      thread TEXT,
      environment TEXT
    ) STRICT;
    CREATE INDEX hub_starts_by_project ON hub_starts (project, pressed_at);
    CREATE UNIQUE INDEX hub_one_start_at_a_time ON hub_starts (project) WHERE state = 'starting'`,
  ],
};
