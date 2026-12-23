import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { GitHub, hostToken, type Send } from "../../server/machines/github.ts";
import { Checks, MachineStore, originFingerprint, peerId, REPORT_CONSENT } from "../../server/machines/index.ts";
import { openIdentity } from "../../server/identity/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { CompanionChanges } from "../../server/receiver/changes.ts";
import { changePage } from "../../shared/companion-changes.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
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

test("Companion keeps permitted check changes through delayed reads, incomplete reruns and PR closure", async t => {
  let clock = Date.parse("2026-12-21T00:00:00Z");
  const now = () => clock;
  const viewer = "a".repeat(64), other = "b".repeat(64);
  const allowed = new Set([viewer, other]);
  const store = new MachineStore(temporaryFolder());
  const peer = openIdentity(openPrivateFolder(temporaryFolder(), { create: true })).publicKey;
  const fingerprint = originFingerprint("https://github.com/Team/Atlas");
  const project = { id: "c".repeat(64), generation: randomUUID(), fingerprint };
  const source = { id: "d".repeat(64), generation: randomUUID(), fingerprint };
  const grant = randomUUID(), relationship = randomUUID(), approval = randomUUID(), generation = randomUUID();
  store.change(state => {
    state.peers.push({ key: peer, label: "Desktop", role: "receive", origin: "https://fixture.example.ts.net:8443", relationship,
      revoked: false, notify: false });
    state.grants.push({ id: grant, peer, sender: source, receiver: project, approval, consentVersion: REPORT_CONSENT,
      summaryPermission: { enabled: true, revision: 1, consentVersion: SUMMARY_CONSENT }, revoked: false, notify: false });
    state.receiverProjects = [{ ...project, label: "Atlas", senders: [peerId(peer)], summarySource: {
      grant, generation, permissionRevision: 1, consentVersion: SUMMARY_CONSENT,
    } }];
    state.checks = [{ relationship, grant, approval, generation, summaryRevision: 1, detailRevision: 1, project: source,
      receiver: project, sentAt: now(), rows: [{ item: { ...item, published: now() }, confirmed: now(), viewers: [viewer] }] }];
  });
  let phase: "pending" | "progress" | "delayed" | "partial" | "closed" = "pending";
  let head = sha;
  const github = new GitHub(now, path => {
    if (phase === "delayed") return Promise.resolve({ status: 503, headers: {} });
    if (path.endsWith("/pulls/42")) return Promise.resolve(ok({ ...pr, head: { sha: head }, state: phase === "closed" ? "closed" : "open" }));
    if (path.includes("check-runs")) {
      const jobs = [run(11, 1, phase === "partial" ? "success" : null)];
      if (phase === "progress") jobs.push(run(12, 2, "success"));
      return Promise.resolve(ok({ total_count: phase === "partial" ? 2 : jobs.length,
        check_runs: path.endsWith("page=1") ? jobs.map(job => ({ ...job, head_sha: head })) : [] }));
    }
    return Promise.resolve(ok({ sha: head, total_count: 0, statuses: [] }));
  }, () => undefined);
  const checks = new Checks(store, now, () => [...allowed], github);
  t.after(() => checks.close());
  const log = new CompanionChanges();
  async function sample(elapsed = 0) {
    clock += elapsed;
    await checks.poll();
    for (const [audience, lanes] of checks.changeLanes(store.read(), allowed, allowed)) {
      log.sample(audience, [...lanes, { scope: "fixture plans", project: project.id, complete: true, facts: [] }], now());
    }
  }
  await sample();
  const baseline = changePage.parse(log.read(viewer, project.id, null)).cursor;
  const otherBaseline = changePage.parse(log.read(other, project.id, null)).cursor;
  phase = "progress";
  await sample(6 * 60_000);
  assert.deepEqual(changePage.parse(log.read(viewer, project.id, baseline)).rows, []);
  head = "b".repeat(40);
  await sample(6 * 60_000);
  const pushed = changePage.parse(log.read(viewer, project.id, baseline));
  assert.deepEqual(pushed.rows.map(row => row.kind === "checks" && row.state), ["pending", "pending"]);
  phase = "delayed";
  await sample(6 * 60_000);
  const delayed = changePage.parse(log.read(viewer, project.id, baseline));
  assert.deepEqual(delayed.rows, pushed.rows);
  assert.equal(delayed.gap, false);
  assert.equal(delayed.partial, true);
  phase = "partial";
  await sample(6 * 60_000);
  const partial = changePage.parse(log.read(viewer, project.id, baseline));
  assert.deepEqual(partial.rows.map(row => row.kind === "checks" && row.state), ["pending", "pending", "other", "other"]);
  phase = "pending";
  await sample(6 * 60_000);
  const rerun = changePage.parse(log.read(viewer, project.id, partial.cursor));
  assert.deepEqual(rerun.rows.map(row => row.kind === "checks" && row.state), ["pending", "pending"]);
  store.change(state => {
    const bound = state.checks?.[0]?.rows[0];
    assert.ok(bound);
    bound.item = { ...bound.item, run: randomUUID() };
  });
  await sample(6 * 60_000);
  const newRun = changePage.parse(log.read(viewer, project.id, rerun.cursor));
  assert.deepEqual(newRun.rows.map(row => row.kind === "checks" && row.state), ["pending", "pending"]);
  phase = "closed";
  await sample(6 * 60_000);
  assert.equal(checks.view(project.id, "maps/Aa", viewer), null);
  assert.deepEqual(changePage.parse(log.read(viewer, project.id, baseline)).rows, [...partial.rows, ...rerun.rows, ...newRun.rows]);
  assert.equal(changePage.parse(log.read(viewer, project.id, baseline)).gap, false);
  assert.deepEqual(changePage.parse(log.read(other, project.id, otherBaseline)).rows, []);
  assert.doesNotMatch(JSON.stringify(partial.rows), /Unit tests|Team\/Atlas|private text/);
  store.change(state => {
    const binding = state.grants.find(row => row.id === grant);
    assert.ok(binding);
    binding.detailPermission = { enabled: false, revision: 2 };
  });
  await sample();
  assert.deepEqual(changePage.parse(log.read(viewer, project.id, baseline)).rows, []);
});
