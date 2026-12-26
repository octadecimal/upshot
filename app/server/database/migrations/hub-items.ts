import type { AreaMigrations } from "../index.ts";

/**
 * The work that a person kept, and what a person archived. An item is there until the person removes it or its project, so
 * nothing here has a limit or an end. No branch, message or prompt is stored.
 */
export const hubItems: AreaMigrations = {
  area: "hub-items",
  steps: [
    // `id` and `sessions`, a JSON array of hashes, are those of the recent activity that the item came from. `link` is the address
    // of its thread in T3, once a list named it. `type` is open text, so that a later value needs no step here. An archived row
    // names a plan's file or an item, and goes with that item.
    `CREATE TABLE hub_items (
      project TEXT NOT NULL,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      started_at TEXT,
      sessions TEXT NOT NULL,
      link TEXT,
      PRIMARY KEY (project, id)
    ) STRICT;
    CREATE TABLE hub_archived (
      project TEXT NOT NULL,
      plan TEXT,
      item TEXT,
      CHECK ((plan IS NULL) <> (item IS NULL)),
      UNIQUE (project, plan),
      UNIQUE (project, item),
      FOREIGN KEY (project, item) REFERENCES hub_items (project, id) ON DELETE CASCADE
    ) STRICT`,
    // The file name of the plan that the person attached the item to. The plan can be gone since, so it names none that has to be there.
    "ALTER TABLE hub_items ADD COLUMN plan TEXT",
    // The person's answer, as JSON: "all" or the names of plans declined. Null before any answer.
    "ALTER TABLE hub_items ADD COLUMN declined TEXT",
  ],
};
