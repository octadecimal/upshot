import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync as readText } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { git, repository, temporaryFolder } from "./git-fixture.ts";

const guide = readText(new URL("../../../references/ci-completion.md", import.meta.url), "utf8");

/** The one command in the guidance that starts with these words, with the slice and commit filled in. */
function command(start: string, commit: string): string[] {
  const [line, ...others] = guide.split(/\r?\n/).filter((found) => found.startsWith(start));
  assert.ok(line !== undefined && others.length === 0, `expected one command starting ${start}`);
  return line.replaceAll("<plan>-<id>", "atlas-1").replaceAll(/<(?:claimed-)?commit>/g, commit).split(" ").slice(1);
}

function push(folder: string, args: readonly string[]) {
  return new Promise<{ code: number | null; result: string }>((resolve, reject) => {
    const child = spawn("git", ["-C", folder, ...args], { stdio: ["ignore", "pipe", "ignore"] });
    let printed = "";
    child.stdout.on("data", (part: Buffer) => { printed += part.toString(); });
    child.once("error", reject);
    child.once("close", (code) => {
      resolve({ code, result: printed.split(/\r?\n/).find((line) => line.includes("refs/heads/atlas-1")) ?? "" });
    });
  });
}

const claimed = (result: string) => result.startsWith("*") && result.endsWith("[new branch]");

/** A bare remote and two clones of it, as two machines. */
function machines() {
  const folder = temporaryFolder();
  const origin = repository(folder, "origin");
  git(folder, "clone", "-q", "--bare", origin, "remote.git");
  const clone = (name: string) => {
    git(folder, "clone", "-q", "remote.git", name);
    return join(folder, name);
  };
  const one = clone("one");
  return { remote: join(folder, "remote.git"), one, two: clone("two"), tip: git(one, "rev-parse", "HEAD").trim() };
}

const CLAIM = "git push --porcelain --force-with-lease=refs/heads/<plan>-<id>: ";
const RELEASE = "git push --porcelain --force-with-lease=refs/heads/<plan>-<id>:<claimed-commit>";

void test("a claim succeeds beside a prefixed branch, so the step before it refuses one", async () => {
  const { one, two, tip } = machines();
  git(two, "push", "-q", "origin", "HEAD:refs/heads/kd/atlas-1");
  git(one, "fetch", "-q", "origin");
  assert.ok(claimed((await push(one, command(CLAIM, tip))).result), "the claim command cannot see it");
  const step = /^2\. On the fetched default branch[\s\S]*?^3\. /m.exec(guide.replaceAll("\r\n", "\n"))?.[0] ?? "";
  assert.match(step.replaceAll(/\s+/g, " "), /`authorized on <date>`.*no pushed branch under any prefix.*open or merged pull request/);
});

void test("two claims racing from one commit have one winner", async () => {
  for (let round = 0; round < 3; round += 1) {
    const { one, two, tip } = machines();
    const args = command(CLAIM, tip);
    const results = await Promise.all([push(one, args), push(two, args)]);
    assert.equal(results.filter(({ result }) => claimed(result)).length, 1, JSON.stringify(results));
  }
});

void test("a taken name is never claimed, moved or overwritten", async () => {
  const { remote, one, two, tip } = machines();
  const at = () => git(remote, "rev-parse", "refs/heads/atlas-1").trim();
  assert.ok(claimed((await push(one, command(CLAIM, tip))).result));

  const same = await push(two, command(CLAIM, tip));
  assert.equal(same.code, 0, "Git reports success for the same commit");
  assert.ok(same.result.startsWith("="), same.result);
  assert.equal(claimed(same.result), false);

  // A plain push would fast-forward the other claim from a newer commit.
  git(two, "commit", "-q", "--allow-empty", "-m", "Later");
  const newer = git(two, "rev-parse", "HEAD").trim();
  const later = await push(two, command(CLAIM, newer));
  assert.equal(claimed(later.result), false);
  assert.ok(later.result.startsWith("!"), later.result);
  assert.equal(at(), tip);
});

void test("releasing a claim deletes only the commit that was claimed", async () => {
  const { remote, one, tip } = machines();
  assert.ok(claimed((await push(one, command(CLAIM, tip))).result));
  git(one, "switch", "-q", "-c", "atlas-1");
  git(one, "commit", "-q", "--allow-empty", "-m", "Work");
  git(one, "push", "-q", "origin", "atlas-1");
  assert.ok((await push(one, command(RELEASE, tip))).result.startsWith("!"));
  const moved = git(one, "rev-parse", "HEAD").trim();
  assert.equal(git(remote, "rev-parse", "refs/heads/atlas-1").trim(), moved);
  assert.ok((await push(one, command(RELEASE, moved))).result.startsWith("-"));
  assert.equal(git(remote, "for-each-ref", "refs/heads/atlas-1"), "");
});
