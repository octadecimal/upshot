import type { AreaMigrations } from "../index.ts";

/**
 * Questions, replies, comments and read marks. A `record` is the whole item in the form of its contract, and the
 * columns beside it are made from it, so that the two cannot disagree. A contract with a new optional field needs no
 * step here. One with a new value for an old field does, because a version from before it cannot read the record.
 */
export const inbox: AreaMigrations = {
  area: "inbox",
  steps: [
    // One agent session, with the hash of its key. `told` is 1 once the agent heard that its question was dismissed.
    `CREATE TABLE inbox_sessions (
      id TEXT PRIMARY KEY,
      key_hash TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL,
      started_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE inbox_questions (
      id TEXT PRIMARY KEY,
      session TEXT NOT NULL REFERENCES inbox_sessions (id),
      told INTEGER NOT NULL DEFAULT 0,
      record TEXT NOT NULL,
      project TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.projectId'),
      state TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.state')
    ) STRICT;
    CREATE INDEX inbox_questions_by_session ON inbox_questions (session, state);
    CREATE TABLE inbox_replies (
      id TEXT PRIMARY KEY,
      taken_by TEXT REFERENCES inbox_sessions (id),
      record TEXT NOT NULL,
      question TEXT GENERATED ALWAYS AS (record ->> '$.target.questionId'),
      project TEXT GENERATED ALWAYS AS (record ->> '$.target.projectId'),
      plan TEXT GENERATED ALWAYS AS (record ->> '$.target.plan'),
      state TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.state')
    ) STRICT;
    CREATE UNIQUE INDEX inbox_one_waiting_reply ON inbox_replies (question) WHERE state = 'waiting';
    CREATE INDEX inbox_comments ON inbox_replies (project, plan, state);
    CREATE TABLE inbox_read_plans (
      project TEXT NOT NULL,
      plan TEXT NOT NULL,
      hash TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (project, plan, hash)
    ) STRICT, WITHOUT ROWID`,
  ],
};
