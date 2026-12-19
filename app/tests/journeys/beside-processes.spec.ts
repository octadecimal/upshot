import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { expect } from "@playwright/test";
import { z } from "zod";

import { openStore } from "../unit/store-fixture.ts";
import { BUILD, start, test } from "./built-server.ts";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const statusSchema = z.object({ running: z.boolean(), url: z.string().optional() });

/** Copies the plugin as a member gets it: the files that Git tracks, without an install step, and here with the fresh build. */
function install(folder: string): void {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0");
  for (const file of tracked.filter((name) => name !== "" && !name.startsWith("dist/") && existsSync(join(ROOT, name)))) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    cpSync(join(ROOT, file), join(folder, file));
  }
  cpSync(BUILD, join(folder, "dist"), { recursive: true });
}

/** The hash of each file below a folder. */
function hashes(folder: string, isWanted: (file: string) => boolean): Record<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll("\\", "/")).filter(isWanted).sort();
  return Object.fromEntries(files.map((file) => [file, createHash("sha256").update(readFileSync(join(folder, file))).digest("hex")]));
}

const isNew = (file: string) => file.startsWith("app/");

test("an installed copy runs the new server beside the 3.x server, and neither changes the other's files @smoke", async ({ installation: { home } }) => {
  test.setTimeout(90_000);
  const plugin = join(home, "plugin");
  install(plugin);
  const upshot = (...args: string[]) => start([join(plugin, "tools", "upshot.mjs"), "dashboard", ...args], home).done;
  const { register, publish } = openStore(home);
  const { id } = register("Atlas");
  publish(id, "started");
  const folder = join(home, ".upshot-dashboard");
  const status = async () => statusSchema.parse(JSON.parse((await upshot("status")).stdout));

  const serving = upshot("serve");
  try {
    await expect.poll(async () => (await status()).running, { timeout: 20_000 }).toBe(true);
    const { url = "" } = await status();
    expect((await fetch(url)).status).toBe(200);
    const theirs = hashes(folder, (file) => !isNew(file));
    expect(Object.keys(theirs)).toEqual(expect.arrayContaining(["preview/state/server-info", "preview/content/dashboard.html"]));

    const started = await upshot("next", "--no-open");
    expect(started).toMatchObject({ code: 0, stderr: "" });
    const address = new URL(/^http:\S+$/m.exec(started.stdout)?.[0] ?? "").origin;
    expect(address).not.toBe(new URL(url).origin);
    // The new server has read the project and its task once it notes when the task reported.
    await expect.poll(() => reports(join(folder, "app", "dashboard.sqlite"))).toEqual([{ project: id }]);
    for (const one of [address, url]) expect((await fetch(one)).status, one).toBe(200);
    expect((await status()).running).toBe(true);
    expect(hashes(folder, (file) => !isNew(file)), "the 3.x files while both servers run").toEqual(theirs);

    // What the new server leaves stays as it is while the 3.x server works and stops.
    expect(await upshot("next", "stop")).toMatchObject({ code: 0, stderr: "" });
    expect(hashes(folder, (file) => !isNew(file)), "the 3.x files after the new server stopped").toEqual(theirs);
    const ours = hashes(folder, isNew);
    expect(Object.keys(ours)).toEqual(expect.arrayContaining(["app/dashboard.sqlite", "app/server.json"]));
    expect((await fetch(url)).status).toBe(200);
    expect(await upshot("snapshot", "--stage")).toMatchObject({ code: 0 });
    expect(await upshot("stop")).toMatchObject({ code: 0 });
    await serving;
    expect(hashes(folder, isNew), "the new server's files after the 3.x server worked").toEqual(ours);
  } finally {
    await upshot("stop");
    await serving;
  }
});

function reports(file: string): unknown[] {
  const sql = new DatabaseSync(file, { readOnly: true, timeout: 1000 });
  try {
    return sql.prepare("SELECT project FROM reports").all();
  } finally {
    sql.close();
  }
}
