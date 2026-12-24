import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { hubTimeline } from "../../client/hub/activity-model.ts";
import { readProject } from "../../server/builder/index.ts";
import { openRegistry, publishObservation } from "../../server/library/index.ts";
import type { HubActivityItem, HubPlan } from "../../shared/hub.ts";
import { newHome } from "./fixtures.ts";
import { repository } from "./git-fixture.ts";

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
    task("fixed", { title: "A fix", sessionKey: session("c") }),
    task("fixer", { ...hook, title: "The same work", sessionKey: session("c"), startedAt: now - 5 * HOUR }),
  ]);

  const { items } = activity();
  assert.deepEqual(items.map(({ title, role, startedAt }) => [title, role, startedAt]).sort(), [
    ["A fix", "Implementation", new Date(now - 5 * HOUR).toISOString()],
    ["Explore caching", "Session", new Date(now - 3 * HOUR).toISOString()],
  ]);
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
