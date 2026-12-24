import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { run } from "../../cli/entry.ts";
import { build as cliFolder } from "./fixtures.ts";
import { repository, temporaryFolder } from "./git-fixture.ts";

function fixture() {
  const home = temporaryFolder();
  const root = repository(home);
  const folder = join(home, ".upshot-reviews");
  const build = {
    root, kind: "build", project: "forge.example/team/atlas/123", visibility: "public",
    providers: ["north", "east"], material: ["plan", "diff", "instructions", "pull-request"], limits: "included only",
  };
  const plan = { ...build, kind: "plan", material: ["draft", "index", "brief", "approach"] };
  const command = (action: string, data: unknown) => run(["review-answer", action], { home, folder: cliFolder, input: JSON.stringify(data) });
  async function answer(action: string, data: unknown) {
    const result = await command(action, data);
    assert.equal(result.code, 0, result.stderr);
    return result.stdout;
  }
  return { home, root, folder, build, plan, command, answer };
}

test("review choices persist separately for builds and plans, including refusal and withdrawal", async () => {
  const { build, plan, answer, home } = fixture();
  assert.equal(await answer("check", build), "ask");
  assert.deepEqual(readdirSync(home), ["atlas"]);
  for (const choice of ["skip", "review"]) {
    await answer("save", { ...build, answer: choice });
    assert.equal(await answer("check", { ...build, providers: ["east", "north"] }), choice);
  }
  assert.equal(await answer("check", plan), "ask");
  for (const choice of ["review", "approach", "skip"]) {
    await answer("save", { ...plan, answer: choice });
    assert.equal(await answer("check", plan), choice);
  }
  await answer("forget", { root: build.root, kind: "build" });
  assert.equal(await answer("check", build), "ask");
  assert.equal(await answer("check", plan), "skip");
  await answer("save", { ...plan, answer: "ask-each-time" });
  assert.equal(await answer("check", plan), "ask-each-time");
  await answer("save", { ...plan, answer: "review" });
  assert.equal(await answer("check", plan), "review");
});

test("a different project, copy, move, visibility, provider, material or limit needs a new answer", async () => {
  const { build, home, root, answer } = fixture();
  await answer("save", { ...build, answer: "review" });
  const copy = join(home, "copy");
  cpSync(root, copy, { recursive: true });
  for (const change of [
    { root: copy }, { project: "forge.example/team/atlas/456" }, { visibility: "private" }, { visibility: "unknown" },
    { providers: ["north", "west"] }, { material: [...build.material, "artifact"] }, { limits: "one slice" },
    { material: [...build.material, "private-notes"] }, { extra: true },
  ]) assert.equal(await answer("check", { ...build, ...change }), "ask");
  await answer("save", { ...build, root: copy, answer: "skip" });
  assert.equal(await answer("check", build), "review");
  const moved = join(home, "moved");
  renameSync(root, moved);
  assert.equal(await answer("check", { ...build, root: moved }), "ask");
});

test("reject ambiguous or forbidden saves and never trust a damaged answer, even a valid-looking edit", async () => {
  const { build, folder, command, answer } = fixture();
  for (const change of [
    { providers: [] }, { visibility: "unknown" }, { material: ["private-notes"] }, { answer: "approach" }, { limits: undefined },
    { material: ["brief"] }, { material: [] }, { providers: ["north", "north"] },
  ]) assert.notEqual((await command("save", { ...build, answer: "review", ...change })).code, 0);
  await answer("save", { ...build, answer: "skip" });
  const [name] = readdirSync(folder);
  assert.ok(name);
  const path = join(folder, name);
  const saved = readFileSync(path, "utf8");
  assert.match(saved, /"skip"/);
  for (const damaged of [saved.replace('"skip"', '"review"'), "{", "{}", ""]) {
    writeFileSync(path, damaged);
    assert.equal(await answer("check", build), "ask");
    assert.equal(readFileSync(path, "utf8"), damaged);
  }
});

test("a linked answer folder or home inside a repository cannot put answers in a checkout", async () => {
  const { root, folder, build, command, answer } = fixture();
  symlinkSync(root, folder, "junction");
  assert.equal(await answer("check", build), "ask");
  assert.notEqual((await command("save", { ...build, answer: "review" })).code, 0);
  const home = join(root, "nested");
  mkdirSync(home);
  const input = JSON.stringify({ ...build, answer: "review" });
  assert.notEqual((await run(["review-answer", "save"], { home, input })).code, 0);
  assert.deepEqual(readdirSync(home), []);
  assert.deepEqual(readdirSync(root).sort(), [".git", "docs", "nested"]);
});
