import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { receiverActivityCoverage } from "../../shared/project.ts";
import { type SnapshotPublication, type SnapshotScope, snapshotViewKey, workspaceView } from "../../shared/receiver-workspace.ts";
import { workspaceNotice } from "../../server/events/index.ts";
import { ReceiverWorkspace, type SnapshotAuthority } from "../../server/machines/workspace.ts";

const DAY = 86_400_000;
const start = 1_800_000_000_000;
const key = "a".repeat(64);
const peer = "Fixture source";
const source = (seen: string) => seen === peer ? "Laptop" : undefined;
const base = { relationship: randomUUID(), generation: randomUUID(), audience: randomUUID(), disclosureVersion: 1, approvalRevision: 1 } as const;
const project = { project: key, grant: randomUUID(), senderGeneration: randomUUID(), receiverGeneration: randomUUID() };
const plans = { ...base, ...project, feed: "plans", sourceGeneration: randomUUID() } as const;
const questions = { ...base, ...project, feed: "questions" } as const;
const quota = { ...base, feed: "quota", pool: key, window: "session" } as const;

function fixture() {
  let wall = start;
  let tick = 0;
  let available = true;
  const approvals = new Map<SnapshotScope["feed"], { scope: SnapshotScope; viewers: Set<string>; readAfter: number }>();
  const authority: SnapshotAuthority = {
    lookup: (_peer, scope) => approvals.get(scope.feed),
    forViewer: viewer => [...approvals.values()].filter(one => one.viewers.has(viewer)).map(({ scope }) => ({ peer, scope })),
  };
  const make = () => new ReceiverWorkspace(() => wall, () => tick, authority);
  const store = make();
  const lookup = (seen: string) => available ? source(seen) : undefined;
  return {
    make, store, approvals,
    approve: (scope: SnapshotScope, ...viewers: string[]) => approvals.set(scope.feed, { scope, viewers: new Set(viewers), readAfter: wall }),
    time: (at: number, ticks = at - start) => { wall = at; tick = ticks; },
    removeSource: () => { available = false; store.prune(lookup); },
    accept: (scope: SnapshotScope, result: SnapshotPublication["result"], sentAt = wall, target = store) =>
      target.accept(peer, { action: "workspace-update", version: 1, scope, sentAt, result }, lookup) === "accepted",
    view: (viewer: string) => workspaceView.parse(store.view(viewer, lookup)),
    visibility: (viewer: string) => {
      const view = store.views([viewer], lookup).get(viewer);
      assert.ok(view);
      return { visible: view.snapshots.map(snapshotViewKey), questionRevision: view.questionRevision, questionCopies: view.questionCopies };
    },
  };
}

test("workspace notices keep authorized copies through unrelated changes and omit a same-label replacement", () => {
  const f = fixture();
  f.approve(questions, "first");
  f.approve(quota, "first");
  assert.ok(f.accept(questions, { kind: "questions", readAt: start, questions: [{ id: key, text: "Earlier scope", deadline: null }] }));
  assert.ok(f.accept(quota, { kind: "quota", readAt: start, reading: { provider: "codex", remainingPercent: 20, resetAt: null } }));
  const full = f.visibility("first");
  const [copy] = f.view("first").snapshots;
  assert.ok(copy?.kind === "questions");
  const copyKey = snapshotViewKey(copy);
  f.approvals.delete("quota");
  const afterQuota = f.visibility("first");
  assert.deepEqual(workspaceNotice(full, afterQuota), { event: "workspace", visible: [copyKey], questionCoverageUnchanged: true });
  const replacement = { ...questions, generation: randomUUID(), approvalRevision: 2 };
  f.time(start + 1);
  f.approve(replacement, "first");
  assert.ok(f.accept(replacement, { kind: "questions", readAt: start + 1, questions: [{ id: key, text: "Replacement scope", deadline: null }] }));
  const replaced = f.visibility("first");
  assert.deepEqual(replaced.visible, [copyKey]);
  assert.deepEqual(workspaceNotice(afterQuota, replaced), { event: "workspace", visible: [], questionCoverageUnchanged: false });
  assert.equal(workspaceNotice(replaced, replaced), undefined);
  assert.deepEqual(workspaceNotice(replaced, undefined), { event: "workspace", visible: [], questionCoverageUnchanged: false });
});

test("approval, viewer membership, scope rotation and complete question replacement are independent", () => {
  const f = fixture();
  const original = { kind: "questions", readAt: start, questions: [{ id: key, text: "Synthetic question", deadline: start + 60_000 }] } as const;
  const read = { ...original, questions: [...original.questions] };
  assert.equal(f.accept(questions, read), false);
  assert.equal(f.view("first").availability.questions, "off");
  f.approve(questions, "first", "second");
  assert.equal(f.view("first").availability.questions, "unknown");
  assert.ok(f.accept(questions, read));
  assert.equal(f.view("visitor").snapshots.length, 0);
  assert.equal(f.view("first").snapshots.length, 1);
  f.approvals.get("questions")?.viewers.delete("first");
  f.approvals.get("questions")?.viewers.add("visitor");
  assert.equal(f.view("first").snapshots.length, 0);
  assert.equal(f.view("visitor").snapshots.length, 0);
  assert.equal(f.view("second").snapshots.length, 1);
  f.time(start + 10);
  assert.ok(f.accept(questions, { kind: "failed", readAt: start + 10 }));
  assert.equal(f.view("second").snapshots[0]?.refresh, "unknown");
  assert.equal(f.view("second").snapshots[0]?.expiresAt, start + DAY);
  assert.equal(f.accept(questions, read), false);
  f.time(start + 20);
  assert.ok(f.accept(questions, { kind: "questions", readAt: start + 20, questions: [] }));
  const empty = f.view("second").snapshots[0];
  assert.deepEqual(empty?.kind === "questions" && empty.questions, []);
  const replacement = { ...questions, generation: randomUUID(), approvalRevision: 2 };
  f.time(start + 30);
  f.approve(replacement, "visitor");
  assert.equal(f.accept(questions, { ...read, readAt: start + 30 }), false);
  assert.equal(f.accept(replacement, read), false);
  assert.equal(f.view("second").snapshots.length, 0);
  assert.equal(f.view("visitor").snapshots.length, 0);
  assert.ok(f.accept(replacement, { ...read, readAt: start + 30 }));
  f.removeSource();
  assert.equal(f.view("visitor").snapshots.length, 0);
});

test("the question channel preserves only the bounded read-only fields", () => {
  const f = fixture();
  f.approve(questions, "first");
  const item = {
    id: key, text: '<img src=x onerror="alert(1)">', detail: "[literal](javascript:alert(1))",
    askedAt: start - 30, revision: 2, plan: "fixture", slice: "1a", deadline: null,
  };
  const read = { kind: "questions", readAt: start, questions: [item] } as const;
  const answerableItem = { ...item, answerIn: "dashboard" };
  assert.equal(f.accept(questions, { ...read, questions: [answerableItem] }), false);
  assert.equal(f.accept(questions, { ...read, questions: [{ ...item, detail: "x".repeat(513) }] }), false);
  assert.equal(f.accept(questions, { ...read, questions: [{ ...item, plan: "../other" }] }), false);
  assert.equal(f.accept(questions, { ...read, questions: [{ ...item, text: "hidden\u202Etext" }] }), false);
  assert.ok(f.accept(questions, { ...read, questions: [item] }));
  const saved = f.view("first").snapshots[0];
  assert.deepEqual(saved?.kind === "questions" && saved.questions, [item]);
});

test("last-known data expires at the original deadlines, including independent quota resets", () => {
  const f = fixture();
  f.approve(plans, "first");
  f.approve(questions, "first");
  f.approve(quota, "first");
  assert.ok(f.accept(plans, { kind: "plans", readAt: start, plans: [{ key: "atlas", state: "active", slices: [] }] }));
  assert.ok(f.accept(questions, { kind: "questions", readAt: start, questions: [{ id: key, text: "Fixture", deadline: start + 75 }] }));
  const reading = { provider: "codex", remainingPercent: 35, resetAt: start + 100 } as const;
  assert.ok(f.accept(quota, { kind: "quota", readAt: start, reading }));
  f.time(start + 74);
  const before = f.view("first").snapshots.find(row => row.kind === "questions");
  assert.equal(before?.questions.length, 1);
  f.time(start + 75);
  assert.equal(f.view("first").snapshots.find(row => row.kind === "questions")?.questions.length, 0);
  f.time(start + 99);
  assert.equal(f.view("first").availability.quota, "last-known");
  f.time(start + 100);
  assert.equal(f.view("first").availability.quota, "unknown");
  assert.equal(f.accept(quota, { kind: "quota", readAt: start, reading }), false);
  assert.ok(f.accept(quota, { kind: "quota", readAt: start + 100, reading: { ...reading, resetAt: start + 200 } }));
  f.time(start + 199);
  assert.equal(f.view("first").availability.quota, "last-known");
  f.time(start + 200);
  assert.equal(f.view("first").availability.quota, "unknown");
  f.time(start + DAY - 1);
  assert.equal(f.view("first").availability.questions, "last-known");
  f.time(start + DAY);
  assert.equal(f.view("first").availability.questions, "unknown");
  f.time(start + 3 * DAY - 1);
  assert.equal(f.view("first").availability.plans, "last-known");
  f.time(start + 3 * DAY);
  assert.equal(f.view("first").availability.plans, "unknown");
  f.time(start + 50, 3 * DAY + 10);
  assert.equal(f.view("first").snapshots.length, 0);
});

test("receiver restart, clock skew, extra fields and byte limits fail closed", () => {
  const f = fixture();
  f.approve(plans, "first");
  const record = { kind: "plans", readAt: start, plans: [] } as const;
  const result = { ...record, plans: [] };
  assert.equal(f.accept(plans, result, start + 5_001), false);
  assert.ok(f.accept(plans, result, start + 5_000));
  assert.equal(f.view("first").snapshots[0]?.expiresAt, start + 3 * DAY - 5_000);
  f.time(start + 10);
  assert.equal(f.accept(plans, result, start + 10, f.make()), false);
  const direct = { action: "workspace-update", version: 1, scope: plans, sentAt: start + 10, result: { ...result, readAt: start + 10 } };
  assert.equal(f.store.accept(peer, { ...direct, version: 2 }, source), "workspace-denied");
  assert.equal(f.store.accept(peer, { ...direct, result: { ...direct.result, privatePath: "fixture" } }, source), "workspace-denied");
  const large = Array.from({ length: 8 }, (_, i) => ({
    key: "a" + String(i), state: "active",
    slices: Array.from({ length: 60 }, (_, n) => ({ id: "s".repeat(60) + String(n), state: "merged" })),
  }));
  assert.equal(f.store.accept(peer, { ...direct, result: { ...direct.result, plans: large } }, source), "workspace-denied");
  assert.equal(f.store.accept(peer, direct, source), "accepted");
  f.approvals.delete("plans");
  assert.equal(f.view("first").snapshots.length, 0);
});

test("expected live sources distinguish complete, partial and unknown activity", () => {
  const row = { name: "Laptop", lastContact: null };
  assert.equal(receiverActivityCoverage([]), "unknown");
  assert.equal(receiverActivityCoverage([{ ...row, status: "sharing off" }]), "unknown");
  assert.equal(receiverActivityCoverage([{ ...row, status: "incomplete report", expiresAt: start }]), "partial");
  const complete = { ...row, status: "current", expiresAt: start };
  assert.equal(receiverActivityCoverage([complete]), "complete");
  assert.equal(receiverActivityCoverage([complete, { ...row, status: "no report" }]), "partial");
});

test("ten authorized question feeds distinguish expiry, missing reads, failure and a surviving empty read", () => {
  let now = start;
  const feeds = Array.from({ length: 11 }, (_, index) => ({
    peer: `Synthetic source ${String(index)}`,
    scope: { ...questions, relationship: randomUUID(), grant: randomUUID(), generation: randomUUID(),
      project: index === 10 ? "b".repeat(64) : key },
    viewers: new Set([index === 10 ? "other" : "first"]),
    readAfter: start,
  }));
  const workspace = new ReceiverWorkspace(() => now, () => now - start, {
    lookup: (name, scope) => feeds.find(feed => feed.peer === name && feed.scope.generation === scope.generation),
    forViewer: viewer => feeds.filter(feed => feed.viewers.has(viewer)),
  });
  const lookup = (name: string) => name;
  const publish = (index: number, result: SnapshotPublication["result"]) => {
    const feed = feeds[index];
    assert.ok(feed);
    assert.equal(workspace.accept(feed.peer, { action: "workspace-update", version: 1, scope: feed.scope, sentAt: now, result }, lookup), "accepted");
  };
  for (let index = 0; index < 9; index++) {
    publish(index, { kind: "questions", readAt: now, questions: [{ id: key, text: "Earlier question", deadline: null }] });
  }
  now += 10;
  const read = () => workspace.view("first", lookup, undefined, true);
  const states = () => new Map(read().questionSources?.map(row => [row.source, row.status]));
  assert.equal(states().get("Synthetic source 9"), "missing");
  publish(0, { kind: "failed", readAt: now });
  assert.equal(states().get("Synthetic source 0"), "failed");
  assert.equal(read().snapshots.find(row => row.source === "Synthetic source 0")?.expiresAt, start + DAY);
  publish(9, { kind: "questions", readAt: now, questions: [] });
  now = start + DAY;
  assert.deepEqual([...states().values()].sort(), ["empty", ...Array<string>(9).fill("expired")].sort());
  assert.equal(read().snapshots.length, 1);
  assert.ok(read().questionSources?.every(row => row.project === key));
  feeds[9]?.viewers.delete("first");
  assert.equal(states().size, 9);
  assert.deepEqual(read().snapshots, []);
});

test("a failed renewal after narrowing keeps the original deadline and serves only the remaining audience", () => {
  let now = start;
  const narrow = { ...questions, generation: randomUUID(), audience: randomUUID(), approvalRevision: 2 };
  const initial = { scope: questions, readAfter: start, viewers: new Set(["removed", "remaining"]) };
  let approval: SnapshotAuthority["lookup"] = () => initial;
  const narrowed = { scope: narrow, readAfter: start + 1, viewers: new Set(["remaining"]) };
  const workspace = new ReceiverWorkspace(() => now, () => now - start, {
    lookup: (peer, scope) => approval(peer, scope),
    retained: () => now > start ? { ...initial, viewers: narrowed.viewers } : undefined,
    forViewer: viewer => now > start && narrowed.viewers.has(viewer) ? [{ peer, scope: narrow }] : [],
  });
  const publish = (scope: SnapshotScope, result: SnapshotPublication["result"]) => workspace.accept(
    peer, { action: "workspace-update", version: 1, scope, sentAt: now, result }, source,
  );
  const view = (viewer: string) => workspace.view(viewer, source, undefined, true);
  assert.equal(publish(questions, { kind: "questions", readAt: now, questions: [{ id: key, text: "Retained question", deadline: null }] }), "accepted");
  now++;
  approval = () => narrowed;
  assert.deepEqual(view("removed").questionSources, []);
  assert.deepEqual(view("removed").snapshots, []);
  assert.equal(view("remaining").questionSources?.[0]?.status, "missing");
  assert.equal(publish(narrow, { kind: "failed", readAt: now }), "accepted");
  assert.equal(view("remaining").questionSources?.[0]?.status, "failed");
  assert.equal(view("remaining").snapshots[0]?.refresh, "unknown");
  assert.equal(view("remaining").snapshots[0]?.expiresAt, start + DAY);
  assert.deepEqual(view("removed").questionSources, []);
  assert.deepEqual(view("removed").snapshots, []);
  now = start + DAY;
  assert.deepEqual(view("remaining").snapshots, []);
  assert.equal(view("remaining").questionSources?.[0]?.status, "expired");
  now++;
  assert.equal(publish(narrow, { kind: "questions", readAt: now, questions: [] }), "accepted");
  assert.equal(view("remaining").questionSources?.[0]?.status, "empty");
});
