import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { Identity } from "../../server/identity/index.ts";
import { checkedHistory, fitHistory, historyBinding, type HistoryRead, ReceiverHistory } from "../../server/machines/history.ts";
import { peerId, type Grant, type State } from "../../server/machines/state.ts";
import type { HistoryPublication } from "../../server/machines/wire.ts";
import { ReceiverWorkspace } from "../../server/machines/workspace.ts";
import { SNAPSHOT_BYTES, SNAPSHOT_SCOPES, type SnapshotPublication, type SnapshotScope } from "../../shared/receiver-workspace.ts";
import { DEFAULT_HISTORY_PERMISSION, HISTORY_AGE, type HistoryEvidence, unpackHistory } from "../../shared/timeline-history.ts";

const now = Date.UTC(2026, 11, 21, 18);
const key = (n: number) => n.toString(16).padStart(64, "0");
const selection = (n: number) => ({ id: key(n), fingerprint: key(99), generation: randomUUID() });
const sourceKey = new Identity().publicKey;
const relationship = randomUUID();
const source = { key: sourceKey, label: "Fixture sender", role: "receive", origin: "https://fixture.example.ts.net:8443",
  relationship, revoked: false, notify: false } as const;

function fixture() {
  const receiver = selection(1);
  const grant: Grant = { id: randomUUID(), peer: sourceKey, sender: selection(2), receiver, approval: randomUUID(),
    consentVersion: 1, revoked: false, notify: false };
  const binding = historyBinding(grant);
  assert.ok(binding);
  const state: State = { label: "Fixture receiver", peers: [source], grants: [grant],
    receiverProjects: [{ ...receiver, label: "Sample project", senders: [peerId(sourceKey)] }],
    version: 1, resetting: false, correlations: [] };
  const header = (sentAt = now): Omit<HistoryPublication, "result"> =>
    ({ ...binding, action: "timeline-history", version: 1, sentAt, permission: DEFAULT_HISTORY_PERMISSION });
  let wall = now;
  let tick = 0;
  const make = () => new ReceiverHistory(() => wall, () => tick);
  const history = make();
  return { grant, state, header, history, make,
    at: (time: number, ticks = time - now) => { wall = time; tick = ticks; },
    accept: (message: unknown, occupied = 0) => history.accept(state, sourceKey, relationship, message, occupied),
    scope: () => history.index(state).scopes[0],
  };
}

function evidence(at: number, index = 0): HistoryEvidence {
  return { attempt: key(index + 1), run: key(10000 + Math.floor(index / 4)), role: "implementation", execution: "reporter",
    plan: [`dashboard-${String(index % 3)}`, `Publish Dashboard ${String(index % 3)}`],
    slice: [`${String(index % 12 + 1)}a`, `Validate retries and retain confirmed observations ${String(index % 12)}`],
    events: [["start", at], ["sample", at + 12_000, at + 180_000, "started"],
      ["sample", at + 190_000, at + 200_000, "started"], ["end", at + 213_000, "completed"]] };
}

function read(rows: HistoryEvidence[], readAt = now): HistoryRead {
  return { kind: "history", evidence: rows, readAt, missing: 2, rejected: 1 };
}

test("a 72-hour dense fixture keeps the newest coherent evidence and reports the exact omitted groups", () => {
  const f = fixture();
  const times = (n: number) => Array.from({ length: n }, (_, i) => evidence(now - HISTORY_AGE + 1 + Math.floor(i * HISTORY_AGE / n), i));
  const sparse = fitHistory(f.header(), read(times(18)));
  assert.ok(sparse?.result.kind === "history");
  assert.equal(sparse.result.records.groups.length, 18);
  assert.equal(sparse.result.records.coverage.omittedGroups, 0);
  const input = times(576);
  const dense = fitHistory(f.header(), read(input));
  assert.ok(dense?.result.kind === "history");
  const { coverage, groups, runs, plans, slices } = dense.result.records;
  assert.ok(Buffer.byteLength(JSON.stringify(dense)) <= SNAPSHOT_BYTES);
  assert.ok(groups.length > 75 && groups.length < 576);
  assert.equal(coverage.omittedGroups, 576 - groups.length);
  assert.equal(coverage.omittedEvents, coverage.omittedGroups * 4);
  assert.equal(coverage.earliest, input[coverage.omittedGroups]?.events[0]?.[1]);
  assert.deepEqual(groups.map(row => row[0]), input.slice(coverage.omittedGroups).reverse().map(row => row.attempt));
  assert.equal(plans.length, 3);
  assert.equal(slices.length, 12);
  assert.ok(runs.length < groups.length);
  assert.ok(groups.every(row => row[6].length === 4));
  assert.deepEqual([coverage.missing, coverage.rejected], [2, 1]);
  assert.equal(f.accept(dense), "accepted");
});

test("the maximum receiver history load stays within the publication and scope budgets", t => {
  const { history, state } = fixture();
  const other = { ...source, key: new Identity().publicKey, relationship: randomUUID(), label: "Second fixture sender" };
  const peers = [source, other];
  const projects = Array.from({ length: SNAPSHOT_SCOPES / peers.length }, (_, i) => ({
    ...selection(i + 10), fingerprint: key(200 + i), label: `Synthetic project ${String(i + 1)}`, senders: peers.map(row => peerId(row.key)),
  }));
  const grants = projects.flatMap((project, i) => peers.map((peer, index): Grant => ({
    id: randomUUID(), peer: peer.key, sender: { ...selection(i * peers.length + index + 100), fingerprint: project.fingerprint },
    receiver: { id: project.id, fingerprint: project.fingerprint, generation: project.generation },
    approval: randomUUID(), consentVersion: 1, revoked: false, notify: false,
  })));
  const many: State = { ...state, peers, grants, receiverProjects: projects };
  const dense = read(Array.from({ length: 576 }, (_, i) => evidence(now - HISTORY_AGE + 1 + Math.floor(i * HISTORY_AGE / 576), i)));
  const before = process.memoryUsage();
  let maxPublication = 0;
  for (const grant of grants) {
    const peer = peers.find(row => row.key === grant.peer);
    const binding = historyBinding(grant);
    assert.ok(peer && binding);
    const publication = fitHistory({ ...binding, action: "timeline-history", version: 1, sentAt: now, permission: DEFAULT_HISTORY_PERMISSION }, dense);
    assert.ok(publication?.result.kind === "history");
    const bytes = Buffer.byteLength(JSON.stringify(publication));
    assert.ok(bytes <= SNAPSHOT_BYTES);
    maxPublication = Math.max(maxPublication, bytes);
    assert.equal(history.accept(many, peer.key, peer.relationship, publication, 0), "accepted");
  }
  const start = performance.now();
  const index = history.index(many, true);
  const metadataMs = performance.now() - start;
  assert.equal(index.scopes.length, SNAPSHOT_SCOPES);
  const firstRead = performance.now();
  let copyBytes = 0;
  for (const { scope, revision } of index.scopes) {
    const copy = history.copy(many, scope, revision);
    assert.ok(copy);
    copyBytes += Buffer.byteLength(JSON.stringify(copy));
  }
  const indexBytes = Buffer.byteLength(JSON.stringify(index));
  assert.ok(indexBytes < copyBytes / 10);
  const memory = process.memoryUsage();
  t.diagnostic([
    "32 scopes, 2 sources, 16 projects.",
    `Max publication ${String(maxPublication)} bytes.`,
    `Index ${String(indexBytes)} bytes in ${metadataMs.toFixed(1)} ms.`,
    `Copies ${String(copyBytes)} bytes in ${(performance.now() - firstRead).toFixed(1)} ms.`,
    `Heap delta ${String(memory.heapUsed - before.heapUsed)} bytes. RSS delta ${String(memory.rss - before.rss)} bytes.`,
  ].join(" "));
});

test("history rejects malformed fields, timestamp bounds, wrong projects and oversized transport data", () => {
  const f = fixture();
  const row = evidence(now - 300_000);
  const good = fitHistory(f.header(), read([row]));
  assert.ok(good?.result.kind === "history");
  assert.equal(f.accept({ ...good, receiver: selection(30) }), "workspace-denied");
  assert.equal(f.accept({ ...good, project: selection(31) }), "workspace-denied");
  assert.equal(f.accept({ ...good, sentAt: now + 5_001 }), "workspace-denied");
  const extra = { ...row, path: "/synthetic/private" };
  const invalid: HistoryEvidence[] = [
    extra,
    { ...row, plan: ["dashboard", "hidden\u202etitle"] },
    { ...row, events: [["end", now + 1, "completed"]] },
  ];
  const checked = fitHistory(f.header(), read(invalid));
  assert.ok(checked?.result.kind === "history");
  assert.equal(checked.result.records.coverage.rejected, 4);
  assert.deepEqual(checked.result.records.groups, []);
  const { records } = good.result;
  assert.equal(checkedHistory({ ...good, result: { ...good.result, records: { ...records, runs: [] } } }), undefined);
  const groups = Array.from({ length: 300 }, (_, i) => {
    const group = records.groups[0];
    assert.ok(group);
    return [key(i + 1), ...group.slice(1)];
  });
  assert.equal(checkedHistory({ ...good, result: { ...good.result, records: { ...records, groups } } }), undefined);
});

test("an oversized recent group does not hide the complete evidence groups behind it", () => {
  const f = fixture();
  const heavy = { ...evidence(now - 2_000, 2), events: Array.from({ length: 1024 }, (_, i): HistoryEvidence["events"][number] =>
    ["sample", now - 2_000 + i, now - 2_000 + i, "started"]) };
  const small = evidence(now - 300_000, 1);
  const publication = fitHistory(f.header(), read([heavy, small]));
  assert.ok(publication?.result.kind === "history");
  assert.deepEqual(publication.result.records.groups.map(([attempt]) => attempt), [small.attempt]);
  assert.equal(publication.result.records.coverage.omittedGroups, 1);
  assert.equal(publication.result.records.coverage.omittedEvents, heavy.events.length);
});

test("history replacement is atomic, failures do not renew it and capacity preserves existing copies", () => {
  const f = fixture();
  const row = evidence(now - 300_000);
  const fresh = fitHistory(f.header(), read([row]));
  assert.equal(f.accept(fresh, SNAPSHOT_SCOPES), "workspace-capacity");
  assert.equal(f.accept(fitHistory(f.header(), { kind: "failed", readAt: now }), SNAPSHOT_SCOPES), "accepted");
  assert.equal(f.history.size, 0);
  assert.equal(f.accept(fresh, SNAPSHOT_SCOPES - 1), "accepted");
  const first = f.scope();
  assert.ok(first);
  f.at(now + 1);
  assert.equal(f.accept(fitHistory(f.header(now + 1), read([row], now + 1)), SNAPSHOT_SCOPES - 1), "accepted");
  assert.equal(f.scope()?.revision, first.revision, "unchanged records use the same revision");
  f.at(now + 2);
  assert.equal(f.accept(fitHistory(f.header(now + 2), { kind: "failed", readAt: now + 2 })), "accepted");
  assert.equal(f.scope()?.refresh, "stale");
  assert.equal(f.scope()?.expiresAt, now + 1 + HISTORY_AGE);
  assert.equal(f.accept(fresh), "workspace-denied");
  f.at(now + 3);
  assert.equal(f.accept(fitHistory(f.header(now + 3), read([], now + 3))), "accepted");
  const empty = f.scope();
  assert.ok(empty);
  assert.equal(f.history.copy(f.state, first.scope, first.revision), null);
  assert.deepEqual(f.history.copy(f.state, empty.scope, empty.revision)?.records.groups, []);
});

test("durable workspace reservations take precedence over new history after receiver startup", () => {
  const f = fixture();
  const quotaScope = (n: number): Extract<SnapshotScope, { feed: "quota" }> => ({
    feed: "quota", pool: key(n), window: "session", relationship, generation: randomUUID(),
    audience: randomUUID(), approvalRevision: 1, disclosureVersion: 1,
  });
  const scopes = Array.from({ length: SNAPSHOT_SCOPES }, (_, index) => quotaScope(index));
  const viewer = { id: key(100), name: "Fixture paired browser" };
  f.state.snapshots = { version: 1, rows: scopes.map(scope => {
    const { feed, pool, window } = scope;
    const selection = { scope, viewers: [viewer] };
    return { peer: sourceKey, offer: { id: randomUUID(), relationship, disclosureVersion: 1, target: { feed, pool, window } },
      selection, confirmed: { selection, readAfter: now }, retained: [], retired: null };
  }) };
  const publication = (scope: SnapshotScope): SnapshotPublication => ({
    action: "workspace-update", version: 1, scope, sentAt: now,
    result: { kind: "quota", readAt: now, reading: { provider: "codex", remainingPercent: 50, resetAt: null } },
  });
  const workspace = new ReceiverWorkspace(() => now, () => 0,
    { lookup: (_peer, scope) => ({ scope, viewers: new Set([viewer.id]), readAfter: now }) });
  const sourceLabel = () => source.label;
  const earlier = scopes[0];
  assert.ok(earlier);
  assert.equal(workspace.occupied(f.state).size, SNAPSHOT_SCOPES);
  const history = fitHistory(f.header(), read([evidence(now - 300_000)]));
  assert.equal(f.accept(history, workspace.occupied(f.state).size), "workspace-capacity");
  assert.equal(workspace.accept(sourceKey, publication(earlier), sourceLabel, 0, f.state), "accepted");
  assert.equal(workspace.occupied(f.state).size, SNAPSHOT_SCOPES, "a saved copy uses the slot already reserved by its grant");
  assert.equal(workspace.accept(sourceKey, publication(quotaScope(999)), sourceLabel, 0, f.state), "workspace-capacity");
  f.state.snapshots.rows.pop();
  assert.equal(f.accept(history, workspace.occupied(f.state).size), "accepted");
  assert.equal(workspace.accept(sourceKey, publication(quotaScope(999)), sourceLabel, f.history.size, f.state), "workspace-capacity");
});

test("a monotonic boundary clips samples and removes old titles even with a backwards wall clock", () => {
  const f = fixture();
  const at = now - HISTORY_AGE + 100;
  assert.equal(f.accept(fitHistory(f.header(), read([evidence(at)]))), "accepted");
  f.at(now - 1000, 12_200);
  const scope = f.scope();
  assert.ok(scope);
  const copy = f.history.copy(f.state, scope.scope, scope.revision);
  assert.ok(copy);
  assert.deepEqual(unpackHistory(copy.records)[0]?.events[0], ["sample", at + 12_100, at + 180_000, "started"]);
  f.at(now - 1000, 213_100);
  const expired = f.scope();
  assert.ok(expired);
  const records = f.history.copy(f.state, expired.scope, expired.revision)?.records;
  assert.ok(records);
  assert.deepEqual(records.runs, []);
  assert.deepEqual(records.plans, []);
  assert.deepEqual(records.slices, []);
  assert.equal(f.history.index(f.state, true).sources?.[0]?.state, "expired");
  f.at(now - 1000, HISTORY_AGE);
  f.history.prune(f.state);
  assert.equal(f.history.size, 0);
  assert.equal(f.history.index(f.state, true).sources?.[0]?.state, "expired");
});

test("opt-out, binding loss and restart clear private copies and reject earlier revisions", () => {
  const f = fixture();
  const good = fitHistory(f.header(), read([evidence(now - 300_000)]));
  assert.equal(f.accept(good), "accepted");
  f.grant.historyPermission = { revision: 2, enabled: false };
  f.history.prune(f.state);
  assert.equal(f.history.size, 0);
  assert.equal(f.history.index(f.state, true).sources?.[0]?.state, "off");
  assert.equal(f.accept(good), "workspace-denied");
  f.grant.historyPermission = { revision: 3, enabled: true };
  f.at(now + 1);
  const header = { ...f.header(now + 1), permission: f.grant.historyPermission };
  const next = fitHistory(header, read([evidence(now - 300_000)], now + 1));
  assert.equal(f.accept(next), "accepted");
  f.at(now + 2);
  const restarted = f.make();
  assert.deepEqual(restarted.index(f.state).scopes, []);
  assert.equal(restarted.accept(f.state, sourceKey, relationship, next, 0), "workspace-denied");
  f.grant.revoked = true;
  assert.equal(f.scope(), undefined);
  assert.deepEqual(f.history.index(f.state, true).sources, []);
});
