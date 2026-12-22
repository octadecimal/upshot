import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { GitHub, hostToken, type Send } from "../../server/machines/github.ts";
import { Checks, MachineStore } from "../../server/machines/index.ts";
import { openRegistry } from "../../server/library/index.ts";
import { git, repository, temporaryFolder } from "./git-fixture.ts";

const sha = "a".repeat(40);
const item = { repository: "Team/Atlas", number: 42, run: randomUUID(), refs: ["maps/Aa", "maps/5"], published: 1 };
const pr = { state: "open", number: 42, base: { repo: { full_name: "Team/Atlas" } },
  head: { sha, repo: { full_name: "fork/maps" } }, body: "private text" };
const stop = new AbortController();
const ok = (data: unknown) => ({ status: 200, headers: {}, data });
function run(id: number, provider: number, conclusion: string | null) {
  return { id, app: { id: provider }, check_suite: { id: 1 }, name: "Unit tests", head_sha: sha,
    status: conclusion ? "completed" : "queued", conclusion, started_at: "2026-01-01T00:00:00Z",
    completed_at: conclusion ? "2026-01-01T00:01:20Z" : null, output: "private text" };
}
const status = { id: 7, context: "build", state: "failure", updated_at: "2026-01-01T00:00:00Z" };
function response(path: string) {
  if (path.endsWith("/pulls/42")) return ok(pr);
  if (path.includes("/check-runs?")) return ok({ total_count: 3,
    check_runs: path.endsWith("page=1") ? [run(11, 1, null)] : [run(10, 1, "success"), run(12, 2, "failure")] });
  return ok({ sha, total_count: 2, statuses: path.endsWith("page=1") ? [status] : [{ ...status, id: 6, state: "success" }] });
}

test("fork head, paged reruns, duplicate providers, contexts and changed heads", async () => {
  const calls: string[] = [];
  let last = pr;
  const reader = new GitHub(Date.now, (path, token) => {
    assert.equal(token, undefined);
    calls.push(path);
    return Promise.resolve(calls.length === 6 ? ok(last) : response(path));
  }, () => { throw new Error("Public data should not look up a credential"); });
  const read = () => reader.read(item, () => true, stop.signal);
  const result = await read();
  assert.ok(typeof result !== "string");
  assert.equal(result.incomplete, false);
  assert.deepEqual(result.jobs.map(job => [job.id, job.outcome, job.duration]), [[11, "pending", null], [12, "failed", 80_000], [7, "failed", null]]);
  assert.doesNotMatch(JSON.stringify(result), /private text|fork/);
  assert.deepEqual(calls.slice(1, 5).map(path => path.startsWith("/repos/Team/Atlas/commits/" + sha)), Array(4).fill(true));
  for (const [change, expected] of [[{ ...pr, state: "closed" }, "closed"], [{ ...pr, head: { ...pr.head, sha: "b".repeat(40) } }, "changed"],
    [{ ...pr, number: 43 }, "denied"]] as const) {
    calls.length = 0;
    last = change;
    assert.equal(await read(), expected);
  }
});

test("reruns replace only the same app, suite and job, retaining ambiguous failures", async () => {
  const rows = [run(1, 1, "failure"), run(3, 1, "success"), { ...run(2, 1, "failure"), check_suite: { id: 2 } },
    { ...run(4, 1, "failure"), check_suite: null }, { ...run(5, 1, "success"), check_suite: null }];
  const reader = new GitHub(Date.now, path => Promise.resolve(path.includes("check-runs")
    ? ok({ total_count: rows.length, check_runs: rows }) : response(path)), () => undefined);
  const result = await reader.read(item, () => true, stop.signal);
  assert.ok(typeof result !== "string");
  assert.deepEqual(result.jobs.filter(row => row.kind === "check").map(row => [row.id, row.outcome]),
    [[3, "passed"], [2, "failed"], [4, "failed"], [5, "passed"]]);
});

test("redirects, revocation in flight, deadlines and retry budgets stop additional requests", async () => {
  for (const code of [302, 429, 403, 503, 200]) {
    let calls = 0;
    let live = true;
    const reader = new GitHub(() => 1000, (_path, _token, signal) => {
      calls++;
      assert.equal(signal.aborted, false);
      if (code === 200) live = false;
      return Promise.resolve({ status: code, headers: code === 429 ? { "retry-after": "120" }
        : code === 403 ? { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "123" } : { location: "https://example.test" }, data: pr });
    }, () => undefined);
    assert.equal(await reader.read(item, () => live, stop.signal), "unavailable");
    if (code === 429 || code === 403) assert.ok(reader.until >= 121_000);
    assert.equal(await reader.read(item, () => true, AbortSignal.abort()), "unavailable");
    assert.equal(calls, 1);
  }
});

test("job projection distinguishes skipped, cancelled, unknown and partial coverage", async () => {
  const rows = [run(5, 1, "skipped"), run(6, 2, "cancelled"), { ...run(7, 3, "neutral"), name: "ghp_fixture" }];
  const reader = new GitHub(Date.now, path => Promise.resolve(ok(path.includes("/pulls/") ? pr
    : path.includes("check-runs") ? { total_count: 4, check_runs: path.endsWith("page=1") ? rows : [] }
      : { sha, total_count: 0, statuses: [] })), () => undefined);
  const result = await reader.read(item, () => true, stop.signal);
  assert.ok(typeof result !== "string" && result.incomplete);
  assert.deepEqual(result.jobs.map(row => row.outcome), ["skipped", "cancelled", "unknown"]);
  assert.doesNotMatch(JSON.stringify(result), /ghp_fixture/);
});

test("private checks retry with a host-only service credential and forget a pass on expiry", async () => {
  const file = join(temporaryFolder(), "credential");
  writeFileSync(file, "fixture-only\n", { mode: 0o600 });
  const env = { UPSHOT_GITHUB_TOKEN_FILE: file };
  const seen: (string | undefined)[] = [];
  const send: Send = (path, token) => {
    seen.push(token);
    return Promise.resolve(token === "fixture-only" ? response(path) : { status: 401, headers: {} });
  };
  const reader = new GitHub(Date.now, send, () => hostToken(env));
  assert.equal(typeof await reader.read(item, () => true, stop.signal), "object");
  assert.deepEqual(seen.slice(0, 2), [undefined, "fixture-only"]);
  writeFileSync(file, "expired");
  assert.equal(await reader.read(item, () => true, stop.signal), "denied");
  assert.equal(hostToken({ UPSHOT_GITHUB_TOKEN_FILE: "relative" }), undefined);
  assert.equal(hostToken({ GH_TOKEN: "", GITHUB_TOKEN: "fixture" }), "fixture");
  if (process.platform !== "win32") {
    chmodSync(file, 0o440);
    assert.equal(hostToken({ ...env, CREDENTIALS_DIRECTORY: temporaryFolder(), GH_TOKEN: "fixture" }), undefined);
  }
});

test("one poll for a shared pull, no polling without a binding, stale on failure and purged after closure", async () => {
  const home = temporaryFolder();
  const root = repository(home, "atlas");
  git(root, "remote", "add", "origin", "https://github.com/Team/Atlas");
  const registry = openRegistry(home);
  const project = registry.register(root).id;
  let clock = 1000;
  let calls = 0;
  let code = 200;
  const now = () => clock;
  const reader = new GitHub(now, path => {
    calls++;
    return Promise.resolve(code === 200 ? response(path) : code === 410 ? ok({ ...pr, state: "closed" }) : { status: code, headers: {} });
  }, () => undefined);
  const checks = new Checks(new MachineStore(home), now, undefined, reader);
  const view = () => checks.view(project, "maps/Aa");
  await checks.poll();
  assert.equal(calls, 0);
  registry.publishPull(project, item, false);
  await Promise.all([checks.poll(), checks.poll()]);
  assert.equal(calls, 6);
  assert.equal(view()?.stale, false);
  assert.deepEqual(view(), checks.view(project, "maps/5"));
  code = 500;
  clock += 100_000;
  await checks.poll();
  assert.equal(view()?.stale, true);
  code = 401;
  clock += 100_000;
  await checks.poll();
  assert.equal(view()?.result, null);
  code = 410;
  clock += 200_000;
  await checks.poll();
  assert.equal(view(), null);
});
