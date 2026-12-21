import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { Identity } from "../../server/identity/index.ts";
import { MachineStore, peerId, REPORT_CONSENT, SnapshotApprovals } from "../../server/machines/index.ts";
import { ReceiverWorkspace } from "../../server/machines/workspace.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import type { SnapshotOffer } from "../../shared/snapshot-consent.ts";
import type { SnapshotScope } from "../../shared/receiver-workspace.ts";
import { newHome } from "./fixtures.ts";

const origin = "https://fixture.example.ts.net:8443";
const ownerReview = { disclosureVersion: 1 } as const;
const pool = "a".repeat(64);
const first = { id: "1".repeat(64), name: "First browser" };
const second = { id: "2".repeat(64), name: "Second browser" };
const repair = { id: "3".repeat(64), name: first.name };

function fixture() {
  let time = 1000;
  let viewers = [first, second];
  const now = () => time;
  const endpoint = new Identity().publicKey;
  const receiverStore = new MachineStore(newHome());
  const receiver = () => new SnapshotApprovals(receiverStore, "receive", { now, viewers: () => viewers, compatibility: () => "ready" });
  receiverStore.change(state => { state.receiverProjects = []; });
  function sender(label: string) {
    const key = new Identity().publicKey;
    const relationship = randomUUID();
    const store = new MachineStore(newHome());
    const open = () => new SnapshotApprovals(store, "send", { now, compatibility: () => "ready" });
    store.change(state => { state.peers.push({ key: endpoint, origin, label: "Fixture receiver", relationship, role: "send", revoked: false, notify: false }); });
    receiverStore.change(state => { state.peers.push({ key, origin, label, relationship, role: "receive", revoked: false, notify: false }); });
    function offer(window = "weekly") {
      const source = open();
      source.change({ action: "offer-quota", ...ownerReview, revision: source.settings().revision, pool, window });
      const row = source.changesFor(endpoint).find(row => !row.retired && row.offer.target.feed === "quota" && row.offer.target.window === window);
      assert.ok(row);
      receiver().receiveOffer(key, row.offer);
      return row.offer;
    }
    function confirm(offer: SnapshotOffer) {
      const selected = receiver().changesFor(key).find(row => row.offer.id === offer.id)?.selection;
      assert.ok(selected);
      const source = open();
      source.receiveSelection(endpoint, offer.id, selected);
      source.change({ action: "confirm", ...ownerReview, revision: source.settings().revision, id: offer.id, generation: selected.scope.generation });
      receiver().receiveConfirmation(key, offer.id, selected);
      return selected;
    }
    return { key, relationship, store, open, offer, confirm };
  }
  function select(offer: SnapshotOffer, previous: string | null = null, audience = [first.id, second.id], revision = receiver().settings().revision) {
    receiver().change({ action: "select", ...ownerReview, id: offer.id, revision, previous, viewers: audience,
      ...(offer.target.feed === "quota" ? { pool } : {}) });
  }
  const workspace = new ReceiverWorkspace(now, now, receiver());
  const source = () => "Fixture PC";
  const read = (peer: string, scope: SnapshotScope, readAt = time) => workspace.accept(peer, {
    action: "workspace-update", version: 1, scope, sentAt: time,
    result: { kind: "quota", readAt, reading: { provider: "codex", remainingPercent: 34, resetAt: null } },
  }, source);
  return { endpoint, receiver, receiverStore, sender, select, read,
    time: (next: number) => { time = next; }, viewers: (next: typeof viewers) => { viewers = next; },
    view: (id: string) => workspace.view(id, source) };
}

test("requires three independent decisions and retires a withdrawn approval across restarts", () => {
  const f = fixture();
  const pc = f.sender("Laptop");
  const oldRevision = f.receiver().settings().revision;
  assert.equal(f.receiverStore.read().snapshots, undefined);
  assert.equal(f.receiver().settings().records.length, 0);
  const offer = pc.offer();
  assert.throws(() => f.select(offer, null, [first.id], oldRevision));
  f.select(offer);
  const selection = f.receiver().changesFor(pc.key)[0]?.selection;
  assert.ok(selection);
  assert.equal(f.read(pc.key, selection.scope), false);
  pc.open().receiveSelection(f.endpoint, offer.id, selection);
  assert.equal(pc.open().lookup(f.endpoint, selection.scope), undefined);
  const confirmed = pc.confirm(offer);
  assert.ok(pc.open().lookup(f.endpoint, confirmed.scope));
  assert.equal(f.read(pc.key, confirmed.scope, 999), false);
  assert.equal(f.read(pc.key, confirmed.scope), true);
  const separate = pc.offer("daily");
  f.select(separate);
  const daily = pc.confirm(separate).scope;
  pc.open().change({ action: "withdraw", id: offer.id, revision: pc.open().settings().revision });
  assert.equal(pc.open().lookup(f.endpoint, confirmed.scope), undefined);
  assert.ok(pc.open().lookup(f.endpoint, daily));
  const withdrawal = pc.open().changesFor(f.endpoint).find(row => row.offer.id === offer.id)?.withdrawal;
  assert.ok(withdrawal);
  assert.throws(() => pc.open().acknowledgeWithdrawal(f.endpoint, offer.id, randomUUID()));
  assert.equal(f.receiver().receiveWithdrawal(pc.key, withdrawal), withdrawal.token);
  pc.open().acknowledgeWithdrawal(f.endpoint, offer.id, withdrawal.token);
  assert.equal(f.view(first.id).snapshots.length, 0);
  assert.ok(f.receiver().lookup(pc.key, daily));
  assert.throws(() => f.receiver().receiveOffer(pc.key, offer));
  assert.throws(() => f.receiver().receiveConfirmation(pc.key, offer.id, confirmed));
  assert.equal(pc.open().changesFor(f.endpoint).find(row => row.offer.id === offer.id)?.withdrawal, null);
});

test("rotation removes old publications, preserves a narrowed audience, and never expands an old copy", () => {
  const f = fixture();
  const pc = f.sender("Laptop");
  const offer = pc.offer();
  f.select(offer);
  const initial = pc.confirm(offer);
  assert.equal(f.read(pc.key, initial.scope), true);
  f.viewers([second, repair]);
  f.receiver().reconcileViewers(first.id);
  const rotation = f.receiver().changesFor(pc.key)[0]?.selection;
  assert.ok(rotation);
  assert.notEqual(rotation.scope.generation, initial.scope.generation);
  assert.notEqual(rotation.scope.audience, initial.scope.audience);
  assert.equal(f.view(first.id).snapshots.length, 0);
  assert.equal(f.view(repair.id).snapshots.length, 0);
  assert.equal(f.view(second.id).snapshots.length, 1);
  f.time(1001);
  assert.equal(f.read(pc.key, initial.scope), false);
  assert.throws(() => f.receiver().receiveConfirmation(pc.key, offer.id, initial));
  pc.confirm(offer);
  assert.equal(f.read(pc.key, rotation.scope, 1000), false);
  assert.equal(f.read(pc.key, rotation.scope), true);
  assert.equal(f.view(second.id).snapshots.length, 1);
  assert.throws(() => pc.open().receiveSelection(f.endpoint, offer.id, initial));
  f.select(offer, rotation.scope.generation, [second.id, repair.id]);
  assert.equal(f.view(second.id).snapshots.length, 0);
  assert.equal(f.view(repair.id).snapshots.length, 0);
  f.time(1002);
  assert.ok(f.read(pc.key, pc.confirm(offer).scope));
  assert.equal(f.view(repair.id).snapshots.length, 1);
});

test("quota switching compares the previous generation, clears its copy and does not fail over", () => {
  const f = fixture();
  const laptop = f.sender("Laptop");
  const desktop = f.sender("Desktop");
  const original = laptop.offer();
  f.select(original);
  const first = laptop.confirm(original).scope;
  assert.ok(f.read(laptop.key, first));
  const next = desktop.offer();
  assert.throws(() => f.select(next));
  f.select(next, first.generation);
  assert.equal(f.view(second.id).snapshots.length, 0);
  assert.equal(f.read(laptop.key, first), false);
  assert.ok(f.receiver().changesFor(laptop.key).find(row => row.offer.id === original.id)?.withdrawal);
  f.time(1001);
  const secondScope = desktop.confirm(next).scope;
  assert.ok(f.read(desktop.key, secondScope));
  f.receiverStore.revoke(peerId(desktop.key));
  assert.equal(f.view(second.id).snapshots.length, 0);
  assert.equal(f.read(laptop.key, first), false);
  assert.throws(() => f.receiver().receiveOffer(desktop.key, next));
});

test("changed disclosure cannot inherit an approval and an unsupported store version fails closed", () => {
  const f = fixture();
  const pc = f.sender("Laptop");
  const offer = pc.offer();
  const incompatible = { ...offer, id: randomUUID(), disclosureVersion: 2 };
  f.receiver().receiveOffer(pc.key, incompatible);
  assert.equal(f.receiver().settings().records.find(row => row.offer.id === incompatible.id)?.state, "incompatible");
  assert.throws(() => f.select(incompatible));
  f.select(offer);
  const active = pc.confirm(offer).scope;
  assert.equal(f.view(second.id).availability.quota, "unknown");
  const folder = openPrivateFolder(f.receiverStore.home, { create: false });
  assert.ok(folder);
  const state = f.receiverStore.read();
  folder.write("machines.json", JSON.stringify({ ...state, snapshots: { ...state.snapshots, version: 2 } }));
  assert.throws(() => f.receiver().lookup(pc.key, active), /unreadable/);
});

test("an old project grant enables no feed, and replacing a plan source retires only plan retention", () => {
  const f = fixture();
  const pc = f.sender("Laptop");
  const project = { id: "b".repeat(64), generation: randomUUID(), fingerprint: "c".repeat(64) };
  const source = { ...project, generation: randomUUID() };
  const grant = randomUUID();
  const sourceGeneration = randomUUID();
  f.receiverStore.change(state => {
    state.grants.push({ id: grant, peer: pc.key, sender: source, receiver: project, approval: randomUUID(),
      consentVersion: REPORT_CONSENT, revoked: false, notify: false,
      summaryPermission: { enabled: true, consentVersion: SUMMARY_CONSENT, revision: 1 } });
    state.receiverProjects?.push({ ...project, label: "Atlas", senders: [peerId(pc.key)],
      summarySource: { grant, generation: sourceGeneration, permissionRevision: 1, consentVersion: SUMMARY_CONSENT } });
  });
  assert.equal(f.receiver().settings().records.length, 0);
  const binding = { grant, project: project.id, senderGeneration: source.generation, receiverGeneration: project.generation };
  const questions: SnapshotOffer = { id: randomUUID(), relationship: pc.relationship, ...ownerReview, target: { ...binding, feed: "questions" } };
  const plans: SnapshotOffer = { ...questions, id: randomUUID(), target: { ...binding, feed: "plans", summaryRevision: 1 } };
  for (const offer of [plans, questions]) {
    f.receiver().receiveOffer(pc.key, offer);
    f.select(offer);
    const selected = f.receiver().changesFor(pc.key).find(row => row.offer.id === offer.id)?.selection;
    assert.ok(selected);
    f.receiver().receiveConfirmation(pc.key, offer.id, selected);
    assert.ok(f.receiver().lookup(pc.key, selected.scope));
  }
  f.receiverStore.change(state => {
    const project = state.receiverProjects?.[0];
    if (project?.summarySource) project.summarySource.generation = randomUUID();
  });
  assert.equal(f.receiver().settings().records.find(row => row.offer.id === plans.id)?.state, "withdrawal-pending");
  assert.equal(f.receiver().settings().records.find(row => row.offer.id === questions.id)?.state, "active");
});
