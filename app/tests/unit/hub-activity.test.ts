import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { hubTimeline } from "../../client/hub/activity-model.ts";
import { keptWork } from "../../client/hub/keep-work.ts";
import { readProject } from "../../server/builder/index.ts";
import { openRegistry, publishObservation } from "../../server/library/index.ts";
import { PcSessions, type Session } from "../../server/sessions/index.ts";
import { type HubActivityItem, type HubPlan, hubSectionSchema } from "../../shared/hub.ts";
import type { StreamEvent } from "../../shared/sections.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, newHome, stopAtEnd } from "./fixtures.ts";
import { commit, git, repository } from "./git-fixture.ts";
import { openStream } from "./stream-fixture.ts";

const HOUR = 60 * 60_000;
const session = (name: string) => createHash("sha256").update(name).digest("hex");

/** A registered project whose `main` has one plan with one slice, and a way to report work in it. */
function fixture() {
  const home = newHome();
  const root = repository(home, "atlas");
  mkdirSync(join(root, "docs", "plans"), { recursive: true });
  writeFileSync(join(root, "docs", "plans.md"), "# Plans\n\n| Document | Read when |\n| --- | --- |\n| [Sync](plans/sync.md) | Always |\n");
  writeFileSync(join(root, "docs", "plans", "sync.md"), "# Sync\n\n**Status:** active\n\n## Slices\n\n### Slice 1: First\n\n- **Status:** proposed\n\n**Outcome** Ship it.\n");
  execFileSync("git", ["add", "-A"], { cwd: root, windowsHide: true });
  execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "commit", "-q", "-m", "plans"], { cwd: root, windowsHide: true });
  execFileSync("git", ["branch", "-M", "main"], { cwd: root, windowsHide: true });

  const registry = openRegistry(home);
  const registration = registry.register(root, "Atlas");
  const now = Date.now();
  const runId = randomUUID();
  const report = (assignments: Record<string, unknown>[], observedAt = now, run = runId) => publishObservation(registry, {
    version: 1, projectId: registration.id, runId: run, observedAt, assignments,
  }, observedAt);
  const activity = () => {
    const { hub } = readProject({ home, registration, now: Date.now(), fresh: true, known: [] });
    assert.ok(hub.status === "available" && hub.activity !== undefined);
    return hub.activity;
  };
  return { home, root, registry, registration, now, report, activity };
}

const task = (id: string, more: Record<string, unknown> = {}) => ({ id, attemptId: `${id}-1`, state: "completed", ...more });
const titles = (items: readonly HubActivityItem[]) => items.map(({ title }) => title).sort();

test("a record that names a known slice or plan belongs to it, and only the others are activity", () => {
  const { now, report, activity } = fixture();
  report([
    task("slice", { title: "Known slice", sliceRef: "sync/1" }),
    task("plan", { title: "Known plan, no slice", kind: "plan", planKey: "sync", state: "pending" }),
    task("gone-slice", { title: "Missing slice", sliceRef: "sync/9", startedAt: now - HOUR }),
    task("gone-plan", { title: "Missing plan", kind: "plan", planKey: "search" }),
    task("review", { title: "Review of a plan", kind: "review" }),
    task("loose", { title: "Loose work" }),
  ]);

  const { items, partial } = activity();
  assert.equal(partial, false);
  assert.deepEqual(titles(items), ["Loose work", "Missing plan", "Missing slice", "Review of a plan"]);
  const found = new Map(items.map((item) => [item.id, item]));
  assert.equal(found.get("gone-slice")?.notFound, "sync/9");
  assert.equal(found.get("gone-slice")?.startedAt, new Date(now - HOUR).toISOString());
  assert.equal(found.get("gone-plan")?.notFound, "search");
  assert.equal(found.get("gone-plan")?.role, "Planning");
  assert.equal(found.get("review")?.role, "Review");
  assert.equal(found.get("review")?.notFound, null);
  assert.equal(found.get("loose")?.role, "Implementation");
  assert.equal(found.get("loose")?.startedAt, null, "a missing start stays missing");
});

test("the attempts of one session are one item at the earliest start, and a session that did a task is that task", () => {
  const { now, report, activity } = fixture();
  const hook = { kind: "session", source: "claude-hook" };
  report([
    task("turns", { ...hook, attemptId: "turn-1", title: "Older title", sessionKey: session("a"), startedAt: now - 3 * HOUR }),
    task("turns", { ...hook, attemptId: "turn-2", title: "Explore caching", sessionKey: session("a"), startedAt: now - HOUR }),
    task("seen-twice", { kind: "session", source: "t3", attemptId: "turn-3", sessionKey: session("a"), startedAt: now - 2 * HOUR }),
    task("built", { title: "Built the slice", sliceRef: "sync/1", sessionKey: session("b") }),
    task("builder", { ...hook, title: "Its session", sessionKey: session("b") }),
    task("fixed", { title: "A fix", sessionKey: session("c"), startedAt: now - HOUR }),
    task("fixer", { ...hook, title: "The same work", sessionKey: session("c"), startedAt: now - 5 * HOUR }),
  ]);

  const { items } = activity();
  assert.deepEqual(items.map(({ title, role, startedAt }) => [title, role, startedAt]).sort(), [
    ["A fix", "Implementation", new Date(now - 5 * HOUR).toISOString()],
    ["Explore caching", "Session", new Date(now - 3 * HOUR).toISOString()],
  ]);
});

test("an item carries the hash of each of its sessions once, also of the sessions that did its task", () => {
  const { report, activity } = fixture();
  const hook = { kind: "session", source: "claude-hook" };
  report([
    task("loose", { title: "No session known" }),
    task("one", { ...hook, title: "One session", attemptId: "turn-1", sessionKey: session("a") }),
    task("one", { ...hook, title: "One session", attemptId: "turn-2", sessionKey: session("a") }),
    task("twice", { title: "Run twice", attemptId: "run-1", sessionKey: session("b") }),
    task("twice", { title: "Run twice", attemptId: "run-2", sessionKey: session("c") }),
    task("twice", { title: "Run twice", attemptId: "run-3", sessionKey: session("b") }),
    task("done", { title: "Done by sessions" , sessionKey: session("d") }),
    task("doer", { ...hook, title: "Its session", sessionKey: session("d") }),
    task("seen", { kind: "session", source: "t3", title: "The same session", sessionKey: session("d") }),
  ]);
  assert.deepEqual(new Map(activity().items.map(({ title, sessions }) => [title, sessions?.toSorted()])), new Map([
    ["No session known", undefined],
    ["One session", [session("a")]],
    ["Run twice", [session("b"), session("c")].sort()],
    ["Done by sessions", [session("d")]],
  ]));
});

test("a slice of a plan that could not all be read is not called missing", () => {
  const { root, report, activity } = fixture();
  writeFileSync(join(root, "docs", "plans", "sync.md"), "# Sync\n\n**Status:** active\n\n## Slices\n\n### Slice 1: First\n\n- **Status:** proposed\n\n**Outcome** Ship it.\n\n### Slice 2: Second\n\nNo field list.\n");
  execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "commit", "-q", "-a", "-m", "break a slice"], { cwd: root, windowsHide: true });
  report([task("unread", { title: "Unread slice", sliceRef: "sync/2" }), task("gone", { title: "Missing plan", sliceRef: "search/1" })]);

  assert.deepEqual(titles(activity().items), ["Missing plan"]);
});

test("a real Hub matches a plain pull number only with one matching origin and no competing plan", () => {
  const { home, root, registration } = fixture();
  commit(root, {
    "docs/plans.md": readFileSync(join(root, "docs/plans.md"), "utf8") + "| [Other](plans/other.md) | Always |\n",
    "docs/plans/other.md": "# Other\n\n**Status:** active\n\n## Slices\n\n### Slice 2: Next\n\n- **Status:** merged in #42\n\n**Outcome** Done.\n",
  });
  const key = session("one");
  const item = { id: "one", title: "One", type: "Session", sessions: [key], startedAt: null, link: null, plan: null, declined: null };
  const thread = { key, title: "Test", link: null, startedAt: new Date().toISOString(), changedAt: new Date().toISOString(), state: "answered" as const };
  const suggest = (repository = "Example/Atlas", branches: string[] = [], host = "github.com") => {
    const { hub, phoneHub } = readProject({ home, registration, now: Date.now(), fresh: true, known: [] });
    assert.ok(hub.status === "available");
    assert.deepEqual(hub.slices.find(({ ref }) => ref === "other/2")?.prs, [{ number: 42, url: null }]);
    assert.doesNotMatch(JSON.stringify(phoneHub), /example\/atlas|github\.com|"origin"|private-token/i);
    assert.doesNotMatch(JSON.stringify(hub), /private-token/);
    const pulls = [{ host, repository, number: 42, state: "open" as const }];
    return keptWork([item], [{ ...item, branches, role: "Session", notFound: null }], {
      ...hub, partial: false, list: { state: "read", threads: [{ ...thread, pulls }], more: 0 },
    }).oneOffs[0]?.suggestion;
  };
  assert.equal(suggest(), undefined);
  git(root, "remote", "add", "origin", "https://private-token@GitHub.com/Example/ATLAS.git");
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  git(root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  assert.deepEqual(suggest()?.reasons, [{ slice: "2", pull: 42 }]);
  assert.equal(suggest("example/atlas", ["sync-1"]), undefined);
  assert.equal(suggest("other/atlas"), undefined);
  assert.equal(suggest("example/atlas", [], "other.example"), undefined);
  git(root, "remote", "set-url", "origin", "git@github.com:Example/Atlas.git");
  assert.equal(suggest()?.plan.name, "other.md");
  git(root, "remote", "set-url", "--add", "origin", "https://github.com/other/atlas.git");
  assert.equal(suggest(), undefined);
});

test("only the PC sees a slice branch, and only while the session's verified worktree exists", () => {
  const { home, root, registration, report, activity } = fixture();
  const tree = join(home, "topic");
  git(root, "worktree", "add", "-q", "-b", "dev/sync-1", tree);
  const worktreeKey = session(realpathSync.native(tree));
  const record = { kind: "session", source: "claude-hook", title: "Check this", worktreeKey };
  const endedAt = Date.now();
  report([task("loose", { ...record, endedAt }), task("loose", { ...record, attemptId: "next", state: "started" })], endedAt);
  const { hub, phoneHub } = readProject({ home, registration, now: Date.now(), fresh: true, known: [] });
  assert.ok(hub.status === "available");
  assert.deepEqual(hub.activity?.items[0]?.branches, ["dev/sync-1"]);
  assert.doesNotMatch(JSON.stringify(phoneHub), /dev\/sync-1|branches/);
  git(tree, "commit", "--allow-empty", "-m", "same branch");
  assert.deepEqual(activity().items[0]?.branches, ["dev/sync-1"]);
  git(tree, "switch", "-c", "sync-1");
  assert.equal(activity().items[0]?.branches, undefined, "switched after the last report");
  report([task("loose", { ...record, attemptId: "next" })], Date.now());
  assert.deepEqual(activity().items[0]?.branches, ["sync-1"], "seen after switching");
  git(root, "worktree", "remove", tree);
  assert.equal(activity().items[0]?.branches, undefined);
  git(root, "worktree", "add", "-q", tree, "sync-1");
  assert.equal(activity().items[0]?.branches, undefined, "recreated at the same path");
});

test("a title keeps no path of this computer", () => {
  const { root, report, activity } = fixture();
  report([task("path", { title: `Look at ${join(root, "notes.txt")}` })]);
  assert.equal(activity().items[0]?.title, "Look at [path]");
});

test("an unreadable record makes the coverage partial, and reading writes nothing", () => {
  const { home, registry, registration, report, activity } = fixture();
  report([task("loose", { title: "Loose work" })]);
  const folder = join(registry.store, "observations", registration.id);
  writeFileSync(join(folder, `${randomUUID()}.json`), "{", { mode: 0o600 });
  const files = () => readdirSync(home, { recursive: true, encoding: "utf8" }).filter((name) => statSync(join(home, name)).isFile())
    .map((name) => `${name}:${createHash("sha256").update(readFileSync(join(home, name))).digest("hex")}`).sort();

  const before = files();
  const read = activity();
  assert.equal(read.partial, true);
  assert.deepEqual(titles(read.items), ["Loose work"]);
  assert.deepEqual(files(), before);
});

test("activity that Upshot no longer keeps leaves the Hub", () => {
  const { now, report, activity } = fixture();
  const hook = { kind: "session", source: "codex-hook" };
  report([task("oldest", { ...hook, title: "The oldest session" })], now - 2 * HOUR);
  assert.deepEqual(titles(activity().items), ["The oldest session"]);

  // A run file keeps at most 200 finished sessions.
  report(Array.from({ length: 200 }, (_, index) => task(`later-${String(index)}`, hook)), now - HOUR);
  const { items } = activity();
  assert.equal(items.length, 200);
  assert.equal(items.some(({ id }) => id === "oldest"), false);
});

test("the timeline mixes both types, newest first, and can keep one of them", () => {
  const plan = (name: string, firstSeenAt: string | null): HubPlan => ({
    name, title: name, state: "active", startedAt: null, completedAt: null, firstSeenAt, unreadableSlices: 0,
  });
  const item = (id: string, startedAt: string | null): HubActivityItem => ({ id, title: id, role: "Session", startedAt, notFound: null });
  const plans = [plan("a.md", "2026-12-20T10:00:00.000Z"), plan("z.md", null)];
  const activity = [item("new", "2026-12-21T10:00:00.000Z"), item("same-day", "2026-12-20T12:00:00.000Z"), item("undated", null)];
  const view = (type: "plan" | "activity" | null) => {
    const { days, undated } = hubTimeline(plans, activity, type, "UTC", Date.UTC(2026, 11, 23));
    return { days: days.map((day) => day.items.map(({ name }) => name)), undated: undated.map(({ name }) => name) };
  };

  assert.deepEqual(view(null), { days: [["new"], ["same-day", "a.md"]], undated: ["undated", "z.md"] });
  assert.deepEqual(view("plan"), { days: [["a.md"]], undated: ["z.md"] });
  assert.deepEqual(view("activity"), { days: [["new"], ["same-day"]], undated: ["undated"] });
});

class PhoneSessions extends PcSessions {
  override find(token: string): ReturnType<PcSessions["find"]> {
    const session = super.find(token);
    return typeof session === "string" ? session : { ...session, audience: "phone" } satisfies Session;
  }
}

test("a live change of activity reaches no phone stream, and no project section changes with it", async () => {
  const id = "b1".repeat(32);
  const pc = await startDemoServer({ home: join(newHome(), "pc"), folder: build });
  stopAtEnd(pc);
  const phoneSessions = new PhoneSessions();
  const phone = await startDemoServer({ home: join(newHome(), "phone"), folder: build, sessions: phoneSessions });
  stopAtEnd(phone);

  const hub = (items: HubActivityItem[]) => hubSectionSchema.parse({
    id, name: "Atlas", status: "available", branch: "main", commit: "a".repeat(40), noPlans: false, history: "available",
    plans: [], slices: [], problems: [], activity: { partial: false, items },
    ...(items.length > 0 && { origin: { host: "github.com", repository: "example/atlas" } }),
  });
  const unlinked: HubActivityItem = { branches: ["dev/sync-1"], id: "loose", title: "Loose work", role: "Session", startedAt: null, notFound: null };
  const streams = await Promise.all([pc, phone].map(async (server) => {
    server.data.sections.set({ name: `hub:${id}`, data: hub([]) });
    const token = server.sessions.trade(server.sessions.createTicket());
    assert.ok(token !== null);
    const stream = await openStream(server.address, token);
    await stream.until((event) => event.event === "ready");
    return stream;
  }));
  const opened = streams.map((stream) => stream.events.length);

  for (const server of [pc, phone]) {
    server.data.sections.set({ name: `hub:${id}`, data: hub([unlinked]) });
    server.data.sections.set({ name: "overview", data: { projects: [], activeCount: { coverage: "complete", verified: 77 } } });
  }
  const marker = (event: StreamEvent) => event.event === "section" && event.section.name === "overview" && event.section.data.activeCount.verified === 77;
  await Promise.all(streams.map((stream) => stream.until(marker)));

  const [toPc, toPhone] = streams.map((stream, index) => stream.events.slice(opened[index]).flatMap((event) => event.event === "section" ? [event.section.name] : []));
  assert.deepEqual(toPc, [`hub:${id}`, "overview"]);
  assert.deepEqual(toPhone, ["overview"]);
  assert.match(JSON.stringify(streams[0]?.events), /example\/atlas/);
  assert.doesNotMatch(JSON.stringify(streams[1]?.events), /example\/atlas|dev\/sync-1/);
  for (const stream of streams) stream.leave();
});
