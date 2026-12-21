import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { snapshotPublication, type SnapshotScope } from "../../shared/receiver-workspace.ts";
import { openDatabase } from "../../server/database/index.ts";
import { publishQuotaWindow } from "../../server/machines/quota-source.ts";
import { ReceiverWorkspace, type SnapshotApproval, type SnapshotAuthority } from "../../server/machines/workspace.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { ReaderStore } from "../../server/quota/index.ts";
import { newHome } from "./fixtures.ts";

const DAY = 86_400_000;
const START = 1_800_000_000_000;
type Scope = Extract<SnapshotScope, { feed: "quota" }>;
const scope: Scope = { feed: "quota", disclosureVersion: 1, approvalRevision: 1,
  relationship: randomUUID(), audience: randomUUID(), generation: randomUUID(), pool: "a".repeat(64), window: "session" };
const weekly = { ...scope, window: "weekly" };
const secondPool = { ...scope, pool: "b".repeat(64) };

function fixture(t: TestContext) {
  let now = START;
  let selectedReaderScope = "private-fixture-account";
  const approved = new Map<Scope, SnapshotApproval>();
  const database = openDatabase(openPrivateFolder(newHome(), { create: true }).path);
  t.after(() => { database.close(); });
  const readers = new ReaderStore(database);
  readers.enable("codex", { scope: selectedReaderScope, canSpendCredits: undefined }, now);
  const clock = () => now;
  const authority: SnapshotAuthority = {
    lookup: (peer, seen) => peer === "fixture-peer"
      ? [...approved.values()].find(one => one.scope.generation === seen.generation && one.scope.feed === "quota"
        && seen.feed === "quota" && one.scope.pool === seen.pool && one.scope.window === seen.window) : undefined,
    forViewer: () => [...approved.keys()].map(entry => ({ scope: entry, peer: "fixture-peer" })),
  };
  const receiver = new ReceiverWorkspace(clock, () => now - START, authority);
  const label = () => "Synthetic laptop";
  const messages: unknown[] = [];
  const localPoolId = "local-private-pool";
  const otherPoolId = "other-private-pool";
  const publish = (target = scope, beforeSend?: () => void) => publishQuotaWindow({
    peer: "fixture-peer", authority, now: clock, readers,
    select: (_peer, seen) => ({ provider: "codex", readerScope: selectedReaderScope,
      poolId: seen.pool === secondPool.pool ? otherPoolId : localPoolId,
      window: seen.window === weekly.window ? "10080 min" : "300 min" }),
    sender: { publishWorkspace(input, _signal, ready) {
      beforeSend?.();
      if (!ready?.()) return Promise.resolve(false);
      messages.push(input);
      return Promise.resolve(receiver.accept("fixture-peer", input, label));
    } },
  }, target);
  return {
    readers, publish, messages, receiver, label, advance: (ms: number) => { now += ms; },
    approve: (target = scope) => approved.set(target, { scope: target, viewers: new Set(["viewer"]), readAfter: now }),
    revoke: (target = scope) => approved.delete(target),
    changeSelection: (name: string) => { selectedReaderScope = name; },
    view: () => receiver.view("viewer", label),
    read: (resetAt: number | null = START + 60_000, duplicate = false) => {
      const run = readers.claim("codex", now);
      assert.ok(run);
      const session = { window: "300 min", remaining: 42.5, resetAt };
      const pool = { id: localPoolId, name: "Private plan", subscription: "Private subscription", canSpendCredits: true,
        windows: [session, { window: "10080 min", remaining: 18, resetAt: null }, ...(duplicate ? [session] : [])] };
      readers.finish("codex", run, { reading: { observedAt: now, pools: [pool, { ...pool, id: otherPoolId }] } }, now);
    },
    fail: () => {
      const run = readers.claim("codex", now);
      assert.ok(run);
      readers.finish("codex", run, { problem: "failed", needs: "Private diagnostics" }, now);
    },
  };
}

test("only approved post-consent observations publish, with safe fields and independent deadlines", async t => {
  const f = fixture(t);
  f.read();
  assert.equal(await f.publish(), false);
  f.advance(1);
  for (const target of [scope, weekly, secondPool]) f.approve(target);
  assert.equal(await f.publish(), false);
  assert.deepEqual(f.messages, []);
  f.read();
  f.advance(1);
  assert.equal(await f.publish(), true);
  assert.equal(await f.publish(weekly), true);
  assert.equal(await f.publish(secondPool), true);
  assert.deepEqual(f.messages[0], {
    action: "workspace-update", version: 1, scope, sentAt: START + 2,
    result: { kind: "quota", readAt: START + 1, reading: { provider: "codex", remainingPercent: 42.5, resetAt: START + 60_000 } },
  });
  assert.equal(await f.publish(), false);
  assert.deepEqual(f.view().snapshots.map(row => [row.lastRead, row.expiresAt]), [
    [START + 1, START + 60_000], [START + 1, START + DAY + 1], [START + 1, START + 60_000],
  ]);
  f.advance(59_998);
  assert.equal(await f.publish(), false);
  assert.equal(f.view().snapshots.length, 1);
  const saved = f.view().snapshots[0];
  assert.equal(saved?.kind === "quota" && saved.reading.resetAt, null);
  f.advance(DAY - 60_000 + 1);
  assert.equal(await f.publish(weekly), false);
  assert.equal(f.view().availability.quota, "unknown");
});

test("a failed refresh preserves expiry and a disabled, replaced or withdrawn source cannot dispatch", async t => {
  const f = fixture(t);
  f.approve();
  f.read();
  assert.equal(await f.publish(), true);
  f.advance(1);
  f.fail();
  assert.equal(await f.publish(), true);
  assert.deepEqual(snapshotPublication.parse(f.messages[1]).result, { kind: "failed", readAt: START + 1 });
  assert.equal(f.view().snapshots[0]?.expiresAt, START + 60_000);
  assert.equal(f.view().snapshots[0]?.refresh, "unknown");
  f.advance(1);
  f.read();
  assert.equal(await f.publish(scope, () => f.changeSelection("another-local-reader")), false);
  f.changeSelection("private-fixture-account");
  assert.equal(await f.publish(scope, () => f.readers.disable("codex")), false);
  f.revoke();
  assert.deepEqual(f.view().snapshots, []);
});

test("ambiguous windows and malformed or contradictory resets are rejected", async t => {
  const f = fixture(t);
  f.approve();
  f.read(START + 60_000, true);
  assert.equal(await f.publish(), false);
  f.read(START);
  assert.equal(await f.publish(), false);
  f.read(START + 0.5);
  assert.equal(await f.publish(), false);
  assert.deepEqual(f.messages, []);
  assert.equal(f.receiver.accept("fixture-peer", {
    action: "workspace-update", version: 1, scope, sentAt: START,
    result: { kind: "quota", readAt: START, reading: { provider: "codex", remainingPercent: 12, resetAt: Number.MAX_SAFE_INTEGER } },
  }, f.label), false);
});
