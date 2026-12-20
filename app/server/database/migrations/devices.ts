import type { AreaMigrations } from "../index.ts";

export const devices: AreaMigrations = { area: "devices", steps: [
  `CREATE TABLE phones (
    id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, name TEXT NOT NULL, paired INTEGER NOT NULL, seen INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE phone_access (id INTEGER PRIMARY KEY CHECK(id = 1), settings TEXT NOT NULL) STRICT;`,
] };
