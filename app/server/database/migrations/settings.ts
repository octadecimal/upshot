import type { AreaMigrations } from "../index.ts";

export const settings: AreaMigrations = {
  area: "settings",
  steps: [
    // Only what `ui-prefs.json` cannot hold, because 3.5 refuses that whole file for one value it does not know.
    "CREATE TABLE preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT",
  ],
};
