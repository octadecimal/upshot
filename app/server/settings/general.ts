import { createHash } from "node:crypto";

import { z } from "zod";

import { DEFAULT_GENERAL, type General, type generalAnswerSchema, generalSchema } from "../../shared/settings.ts";
import type { Database } from "../database/index.ts";
import { readUiPrefs, writeUiPrefs } from "../library/index.ts";
import { ChangedElsewhere, isUnsafe, reasonOf, SettingRefused } from "./refusals.ts";

type Answer = z.infer<typeof generalAnswerSchema>;
type View = General["view"];

const VIEW = "view";
/** The views that 3.5 knows. It refuses its whole file for any other. */
const OLD_VIEWS = ["list", "board", "graph", "timeline"] as const;
const storedSchema = z.object({
  prefs: z.object({
    refreshIntervalSec: z.number(), timeZoneMode: generalSchema.shape.timeZone, defaultOpenOnly: z.boolean(), defaultView: z.enum(OLD_VIEWS),
  }),
  revision: z.string().nullable(),
});
type Stored = z.infer<typeof storedSchema>;

/**
 * How the screens show things. 3.x and 4.0 share `ui-prefs.json`, so that going back to 3.5 keeps the choices. A view
 * that the file does not say, such as Plan, is in the app's database, which then goes before the file.
 */
export class GeneralSettings {
  readonly #database: Database;
  readonly #store: string;

  constructor(database: Database, store: string) {
    this.#database = database;
    this.#store = store;
  }

  read(): Answer {
    const view = this.#database.read(readView);
    try {
      const stored = this.#readFile();
      return { general: generalOf(stored, view), revision: revisionOf(stored.revision, view), problem: null };
    } catch (error) {
      return { general: { ...DEFAULT_GENERAL, ...(view === null ? {} : { view }) }, revision: null, problem: reasonOf(error) };
    }
  }

  save(general: General, revision: string | null): Answer {
    this.#database.write("settings", (sql) => {
      const view = readView(sql);
      const stored = this.#readForChange();
      if (revisionOf(stored.revision, view) !== revision) throw new ChangedElsewhere();
      // 3.5 keeps its own view until the person chooses another one that it knows.
      const isNew = general.view !== generalOf(stored, view).view;
      const defaultView = (isNew ? OLD_VIEWS.find((one) => one === general.view) : undefined) ?? stored.prefs.defaultView;
      writeUiPrefs(this.#store, { ...stored.prefs, timeZoneMode: general.timeZone, defaultOpenOnly: general.openOnly, defaultView }, stored.revision);
      if (defaultView === general.view) sql.prepare("DELETE FROM preferences WHERE name = ?").run(VIEW);
      else sql.prepare("INSERT INTO preferences (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2").run(VIEW, general.view);
    });
    return this.read();
  }

  #readFile(): Stored {
    return storedSchema.parse(readUiPrefs(this.#store));
  }

  /** A file that this version cannot read may come from a newer one, so it is never replaced. */
  #readForChange(): Stored {
    try {
      return this.#readFile();
    } catch (error) {
      if (isUnsafe(error)) throw error;
      throw new SettingRefused(`The file ui-prefs.json holds something that this version does not know, so nothing was saved. ${reasonOf(error)}`);
    }
  }
}

type Sql = Parameters<Parameters<Database["read"]>[0]>[0];

function readView(sql: Sql): View | null {
  const row = sql.prepare("SELECT value FROM preferences WHERE name = ?").get(VIEW);
  // A view of a later version counts as none.
  return z.object({ value: generalSchema.shape.view }).safeParse(row).data?.value ?? null;
}

function generalOf({ prefs, revision }: Stored, view: View | null): General {
  const own = revision === null ? DEFAULT_GENERAL.view : prefs.defaultView;
  return { timeZone: prefs.timeZoneMode, openOnly: prefs.defaultOpenOnly, view: view ?? own };
}

function revisionOf(file: string | null, view: View | null): string | null {
  return file === null && view === null ? null : createHash("sha256").update(JSON.stringify([file, view])).digest("hex");
}
