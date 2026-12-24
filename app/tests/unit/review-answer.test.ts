import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { run } from "../../cli/entry.ts";
import { reviewDestination } from "../../server/review-scope/index.ts";
import { build as cliFolder } from "./fixtures.ts";
import { git, repository, temporaryFolder } from "./git-fixture.ts";

function fixture() {
  const home = temporaryFolder();
  const root = repository(home);
  git(root, "remote", "add", "origin", "https://forge.example/team/atlas.git");
  const folder = join(home, ".upshot-reviews");
  const build = {
    root, kind: "build", project: "forge.example/team/atlas/123", visibility: "public",
    providers: ["north", "east"], material: ["plan", "diff", "instructions", "pull-request"], limits: "included only",
  };
  const plan = { ...build, kind: "plan", material: ["draft", "index", "brief", "approach"] };
  const offered = { ...build, coverage: "by-risk" };
  const command = (action: string, data: unknown) => run(["review-answer", action], { home, folder: cliFolder, input: JSON.stringify(data) });
  async function answer(action: string, data: unknown) {
    const result = await command(action, data);
    assert.equal(result.code, 0, result.stderr);
    return result.stdout;
  }
  return { home, root, folder, build: offered, plan, command, answer };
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
    assert.equal(await answer("check", plan), choice === "review" ? "ask" : choice);
  }
  await answer("forget", { root: build.root, kind: "build" });
  assert.equal(await answer("check", build), "ask");
  assert.equal(await answer("check", plan), "skip");
  await answer("save", { ...plan, answer: "ask-each-time" });
  assert.equal(await answer("check", plan), "ask-each-time");
  await answer("forget", { root: plan.root, kind: "plan" });
  await answer("save", { ...plan, answer: "review" });
  assert.equal(await answer("check", { ...plan, material: ["draft"] }), "review");
});

test("a second plan recognizes each answer before checking independent approach inputs", async () => {
  const { plan, answer } = fixture();
  const draft = { ...plan, material: ["draft", "index", "brief"] };
  for (const choice of ["review", "approach", "skip", "ask-each-time"]) {
    await answer("save", { ...plan, answer: choice });
    assert.equal(await answer("check", draft), choice);
    const withApproach = await answer("check", plan);
    assert.equal(withApproach, choice === "review" ? "ask" : choice);
    if (choice === "skip") {
      assert.equal(await answer("check", { ...draft, providers: ["north"] }), "skip");
      assert.equal(await answer("check", { ...draft, providers: ["west"] }), "ask");
      assert.equal(await answer("check", { ...draft, material: [...draft.material, "evidence"] }), "ask");
    }
  }
});

test("strip credentials only from the remote authority, leaving the path intact", () => {
  const address = "ssh://forge.example:2222/team/archive://docs@v1";
  assert.equal(reviewDestination(address), address);
  assert.equal(reviewDestination("ssh://git@forge.example:2222/team/atlas"), "ssh://forge.example:2222/team/atlas");
});

test("remote credentials, queries, fragments and scp users never enter the fingerprint", async () => {
  const { root, build, answer } = fixture();
  git(root, "remote", "set-url", "--push", "origin", "git@forge.example:team/atlas.git");
  await answer("save", { ...build, answer: "review" });
  git(root, "remote", "set-url", "origin", "https://tester:fake@forge.example/team/atlas.git?token=x#user");
  git(root, "remote", "set-url", "--push", "origin", "another@forge.example:team/atlas.git");
  assert.equal(await answer("check", build), "review");
  git(root, "remote", "set-url", "--push", "origin", "another@forge.example:other/atlas.git");
  assert.equal(await answer("check", build), "ask");
});

test("an unsafe remote cannot create an answer or authorize a send", async () => {
  const { root, build, home, answer, command } = fixture();
  for (const destination of ["relative/path", "https://:bad/path", "helper::https://example.invalid/path"]) {
    git(root, "remote", "set-url", "origin", destination);
    for (const choice of ["review", "ask-each-time"]) {
      assert.notEqual((await command("save", { ...build, answer: choice })).code, 0);
    }
    assert.equal(await answer("check", build), "ask");
    assert.deepEqual(readdirSync(home), ["atlas"]);
  }
});

test("a changed fetch, push, additional or absent remote invalidates a matching offer without storing URLs", async () => {
  const { root, build, folder, answer, command } = fixture();
  await answer("save", { ...build, answer: "review" });
  git(root, "remote", "set-url", "origin", "https://tester:fake-secret@forge.example/fork/private.git");
  assert.equal(await answer("check", build), "ask");
  await answer("save", { ...build, answer: "skip" });
  assert.equal(await answer("check", build), "skip");
  for (const name of readdirSync(folder)) {
    assert.doesNotMatch(readFileSync(join(folder, name), "utf8"), /tester|fake-secret|fork|https:/);
  }
  git(root, "remote", "set-url", "--push", "origin", "git@forge.example:team/atlas.git");
  assert.equal(await answer("check", build), "ask");
  await answer("save", { ...build, answer: "review" });
  git(root, "remote", "add", "backup", "git@forge.example:backup/atlas.git");
  assert.equal(await answer("check", build), "ask");
  git(root, "remote", "remove", "backup");
  assert.equal(await answer("check", build), "review");
  git(root, "remote", "remove", "origin");
  assert.equal(await answer("check", build), "ask");
  assert.notEqual((await command("save", { ...build, answer: "review" })).code, 0);
});

test("ask each time follows the project and kind across offers until explicitly cleared", async () => {
  const { build, plan, answer, command } = fixture();
  await answer("save", { ...build, answer: "ask-each-time" });
  const next = { ...build, providers: ["south"], material: [...build.material, "artifact"], limits: "two slices" };
  assert.equal(await answer("check", next), "ask-each-time");
  assert.equal(await answer("check", plan), "ask");
  assert.equal(await answer("check", { ...next, project: "forge.example/team/other/456" }), "ask");
  assert.notEqual((await command("save", { ...next, answer: "review" })).code, 0);
  assert.equal(await answer("check", build), "ask-each-time");
  await answer("forget", { root: build.root, kind: "build" });
  await answer("save", { ...next, answer: "review" });
  assert.equal(await answer("check", next), "review");
});

test("a recheck sharing review findings needs those findings in the offer", async () => {
  const { build, answer } = fixture();
  const recheck = { ...build, material: [...build.material, "findings"] };
  await answer("save", { ...build, answer: "review" });
  assert.equal(await answer("check", recheck), "ask");
  await answer("save", { ...recheck, answer: "review" });
  assert.equal(await answer("check", recheck), "review");
  assert.equal(await answer("check", build), "review");
});

test("a plan send can narrow the approved sets but only an approach choice covers approach inputs", async () => {
  const { plan, answer, command } = fixture();
  await answer("save", { ...plan, answer: "review" });
  const send = { ...plan, providers: ["north"], material: ["draft", "index", "brief"] };
  assert.equal(await answer("check", send), "review");
  for (const change of [
    { material: ["approach"] }, { material: ["evidence"] }, { providers: ["west"] },
    { visibility: "private" }, { limits: "none" }, { project: "forge.example/team/atlas/456" },
  ]) assert.equal(await answer("check", { ...send, ...change }), "ask");
  for (const empty of [{ providers: [] }, { material: [] }]) {
    assert.equal((await command("check", { ...send, ...empty })).code, 2);
  }
  await answer("save", { ...plan, answer: "approach" });
  assert.equal(await answer("check", { ...send, material: ["approach"] }), "approach");
  assert.equal(await answer("check", send), "approach");
});

test("a concurrent writer cannot race an ask-each-time change", async () => {
  const { build, folder, command, answer } = fixture();
  await answer("save", { ...build, answer: "skip" });
  const writer = new DatabaseSync(join(folder, "reviews.lock"));
  try {
    writer.exec("BEGIN EXCLUSIVE");
    assert.notEqual((await command("save", { ...build, answer: "review" })).code, 0);
  } finally {
    writer.close();
  }
  assert.equal(await answer("check", build), "skip");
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
  const name = readdirSync(folder).find(entry => entry.endsWith(".json"));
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

/** Rewrites the one saved build answer as it was written before build offers named their coverage. */
function forgetCoverage(folder: string) {
  const name = readdirSync(folder).find(entry => entry.endsWith(".build.json"));
  assert.ok(name);
  const path = join(folder, name);
  const choice: unknown = JSON.parse(readFileSync(path, "utf8"));
  assert.ok(choice !== null && typeof choice === "object");
  const old = Object.fromEntries(Object.entries(choice).filter(([key]) => key !== "checksum" && key !== "coverage"));
  const checksum = createHash("sha256").update(JSON.stringify(old)).digest("hex");
  writeFileSync(path, JSON.stringify({ ...old, checksum }) + "\n");
}

test("a build answer saved before offers named coverage cannot authorize the wider review", async () => {
  const { build, folder, answer, command } = fixture();
  await answer("save", { ...build, answer: "review" });
  forgetCoverage(folder);
  assert.equal(await answer("check", build), "ask");
  await answer("save", { ...build, answer: "review" });
  assert.equal(await answer("check", build), "review");

  await answer("save", { ...build, answer: "skip" });
  forgetCoverage(folder);
  assert.equal(await answer("check", build), "skip");

  await answer("save", { ...build, answer: "ask-each-time" });
  assert.equal(await answer("check", build), "ask-each-time");

  const uncovered = Object.fromEntries(Object.entries(build).filter(([key]) => key !== "coverage"));
  await answer("forget", { root: build.root, kind: "build" });
  await answer("save", { ...build, answer: "review" });
  for (const offer of [uncovered, { ...build, coverage: "member-visible" }]) {
    assert.equal(await answer("check", offer), "ask");
    assert.notEqual((await command("save", { ...offer, answer: "review" })).code, 0);
  }
});

test("a saved plan answer still applies, and a plan offer names no coverage", async () => {
  const { plan, answer, command } = fixture();
  await answer("save", { ...plan, answer: "review" });
  assert.equal(await answer("check", { ...plan, material: ["draft"] }), "review");
  assert.equal(await answer("check", { ...plan, coverage: "by-risk" }), "ask");
  assert.notEqual((await command("save", { ...plan, coverage: "by-risk", answer: "review" })).code, 0);
});
