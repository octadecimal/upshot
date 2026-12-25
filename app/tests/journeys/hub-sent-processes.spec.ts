import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { expect } from "@playwright/test";

import { type AreaMigrations, AREAS, openDatabase } from "../../server/database/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { BUILD, start, test } from "./built-server.ts";

const read = (body: string): unknown => JSON.parse(body);

/** Every file below a folder, with a hash of its bytes. */
function contentsOf(folder: string): Record<string, string> {
  if (!existsSync(folder)) return {};
  return Object.fromEntries(readdirSync(folder, { recursive: true, encoding: "utf8" }).map((name) => join(folder, name)).filter((path) => statSync(path).isFile())
    .map((path) => [path, createHash("sha256").update(readFileSync(path)).digest("hex")]));
}

test("dashboard hub-sent, run as an installed plugin runs it, only looks at the database", async ({ installation: { home } }) => {
  const plugin = join(home, "plugin");
  cpSync(join(import.meta.dirname, "..", "..", "..", "tools"), join(plugin, "tools"), { recursive: true });
  cpSync(join(import.meta.dirname, "..", "..", "..", "package.json"), join(plugin, "package.json"));
  cpSync(BUILD, join(plugin, "dist"), { recursive: true });
  const code = "c".repeat(64);
  const hash = createHash("sha256").update(code).digest("hex");
  /** A person's home folder with a database that has these areas, and one code of a registered project in it when it can hold one. */
  const homeWith = (name: string, areas: readonly AreaMigrations[] | null) => {
    const folder = join(home, name);
    mkdirSync(folder);
    if (areas === null) return folder;
    const project = join(folder, "atlas");
    mkdirSync(project);
    runGitText(project, ["init", "-b", "main"]);
    const { id } = openRegistry(folder).register(project);
    const database = openDatabase(openPrivateFolder(folder, { create: true }).path, areas);
    if (areas.some(({ area }) => area === "hub-codes")) {
      database.write("hub-codes", (sql) => sql.prepare("INSERT INTO hub_codes (hash, action, project, repository, subject, pressed_at, press, thread) VALUES (?, 'merge', ?, 'github.com/acme/atlas', '7', ?, 'press', 'one')")
        .run(hash, id, new Date().toISOString()));
    }
    database.close();
    return folder;
  };
  const sent = (folder: string, ...more: string[]) => start([join(plugin, "tools", "upshot.mjs"), "dashboard", "hub-sent", code, ...more], folder).done;
  const cases = {
    none: homeWith("none", null),
    older: homeWith("older", AREAS.filter(({ area }) => area !== "hub-codes")),
    current: homeWith("current", AREAS),
    newer: homeWith("newer", AREAS.map((one) => one.area === "hub-codes" ? { ...one, steps: [...one.steps, "ALTER TABLE hub_codes ADD COLUMN more TEXT"] } : one)),
  };
  const before = Object.fromEntries(Object.entries(cases).map(([name, folder]) => [name, contentsOf(folder)]));

  for (const name of ["none", "older"] as const) {
    const result = await sent(cases[name]);
    expect([name, result.stdout.trim(), result.stderr, result.code]).toEqual([name, "no record", "", 1]);
  }
  const found = await sent(cases.current);
  expect([found.stdout.trim().split("\n").slice(0, 3), found.code]).toEqual([["action: merge", "pull request: 7", "repository: github.com/acme/atlas"], 0]);
  expect(read((await sent(cases.current, "--json")).stdout)).toMatchObject({ record: { action: "merge", pullRequest: "7", repository: "github.com/acme/atlas", thread: "one" } });
  const refused = await sent(cases.newer);
  expect([refused.stdout.trim(), refused.code]).toEqual(["", 1]);
  expect(refused.stderr).toContain("A newer version of Upshot wrote the Hub's records, so this code shows nothing. Ask the person.");

  expect(Object.fromEntries(Object.entries(cases).map(([name, folder]) => [name, contentsOf(folder)]))).toEqual(before);
  expect(readdirSync(cases.none)).toEqual([]);
});
