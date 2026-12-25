import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { Worker } from "node:worker_threads";

import { z } from "zod";

import { writeManifest } from "../../build/manifest.ts";
import { buildNode } from "../../build/node.ts";
import { openDataCore } from "../../server/data/index.ts";
import { isProjectSection } from "../../shared/sections.ts";
import { commit, git, plan, repository, temporaryFolder } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";

const folder = temporaryFolder();
const built = join(folder, "built");
mkdirSync(built);
await buildNode(built, []);
const { build } = writeManifest(built);
const workerFile = join(built, "worker.mjs");

test("the worker builds a project from a folder that holds only built files", async () => {
  const home = join(folder, "home");
  const { register, publish } = openStore(home);
  const { id } = register("Atlas");
  publish(id, "started", { note: "Backfilled 3 of 8 shards" });
  const core = openDataCore({ home, build, version: "4.0.0", workerFile });
  await core.refresh();
  const section = core.sections.get(`project:${id}`);
  const text = core.plan(id, "sync.md", { kind: "default" });
  await core.close();
  assert.ok(section !== undefined && isProjectSection(section) && section.data.state === "available", JSON.stringify(section));
  assert.deepEqual(section.data.tasks.map(({ state, note }) => [state, note]), [["started", "Backfilled 3 of 8 shards"]]);
  assert.deepEqual(text?.blocks.map(({ type }) => type), ["heading", "paragraph", "heading", "paragraph"]);
});

test("a worker without a home folder says which build it is, and ends", async () => {
  const worker = new Worker(workerFile, { execArgv: [] });
  const messages: unknown[] = [];
  worker.on("message", (message) => { messages.push(message); });
  const { promise, resolve, reject } = Promise.withResolvers<number>();
  worker.on("exit", resolve).on("error", reject);
  assert.equal(await promise, 0);
  assert.deepEqual(messages, [{ type: "ready", build }]);
});

/** The limits of tracked files, which the package test reads too. */
const budgets = z.object({
  limit: z.number(),
  dist_files: z.number(),
  own_limits: z.record(z.string(), z.number()),
  large_files: z.array(z.string()),
  image_suffixes: z.array(z.string()),
}).parse(JSON.parse(readFileSync(join(import.meta.dirname, "../../../tests/size_budgets.json"), "utf8")));

test("a fresh build is within the limits of size and count that it would have as tracked files", () => {
  const out = join(folder, "full");
  execFileSync(process.execPath, [join(import.meta.dirname, "../../build/main.ts"), "--out", out], { stdio: "pipe" });
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const names = files.map((entry) => `dist/${relative(out, join(entry.parentPath, entry.name)).replaceAll("\\", "/")}`);
  assert.ok(names.includes("dist/command.mjs") && names.includes("dist/client/app.js"), names.join(", "));
  const over = names.flatMap((name) => {
    if (budgets.large_files.includes(name) || budgets.image_suffixes.some((suffix) => name.endsWith(suffix))) return [];
    const size = statSync(join(out, name.slice("dist/".length))).size;
    const own = budgets.own_limits[name];
    // A file's own limit is the most it may hold. Every other file stays below the shared one.
    return (own === undefined ? size >= budgets.limit : size > own) ? [`${name} is ${String(size)} bytes`] : [];
  });
  assert.deepEqual(over, []);
  assert.ok(names.length <= budgets.dist_files, `${String(names.length)} files, and the limit is ${String(budgets.dist_files)}`);
  // The rules for built modules, which CI otherwise applies only to the committed dist/.
  const python = process.platform === "win32" ? "python" : "python3";
  const check = spawnSync(python, [join(import.meta.dirname, "../../../tests/built_files.py"), "check", out], { encoding: "utf8" });
  assert.equal(check.status, 0, check.error?.message ?? check.stdout + check.stderr);
});

test("only the programs area and the launcher can start a program", () => {
  const files = readdirSync(built).filter((name) => readFileSync(join(built, name), "utf8").includes('child_process'));
  assert.deepEqual(files, ["launcher.mjs", "programs.mjs"]);
});

test("the built plan command reads a Git delivery through the programs module", () => {
  const cwd = repository(folder, "delivery");
  commit(cwd, {
    "docs/plans/sync.md": plan("Offline sync", "active", "## Slice 1: Sync\n\n- **Status:** authorized on Dec 13, 2026\n"),
  });
  git(cwd, "commit", "--allow-empty", "-m", "Implement sync (#12)\n\nSlice: sync/1");
  const stdout = execFileSync(process.execPath, [join(built, "command.mjs"), "plans", "status", "sync/1"], {
    cwd, encoding: "utf8",
  });
  assert.equal(stdout, "sync/1  merged, unconfirmed\n");
});
