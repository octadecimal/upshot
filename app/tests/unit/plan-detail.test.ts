import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { Identity } from "../../server/identity/index.ts";
import { buildSliceSnapshot } from "../../server/library/index.ts";
import { begin } from "../../server/machines/channel.ts";
import { DetailFeed } from "../../server/machines/detail-feed.ts";
import { encodeDetail, projectDetail } from "../../server/machines/detail-source.ts";
import { MachineStore, peerId, Receiver, REPORT_CONSENT, revisionOf, SnapshotApprovals } from "../../server/machines/index.ts";
import { type DetailMessage, type DetailRead, envelope, mutualFeatures, response } from "../../server/machines/wire.ts";
import { defaultDetail, detailGraph, detailPlans, type DetailPlans } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { SNAPSHOT_BYTES } from "../../shared/receiver-workspace.ts";
import { newHome } from "./fixtures.ts";

function fixture() {
  let clock = 100_000;
  const now = () => clock;
  const source = new Identity();
  const identity = new Identity();
  const key = source.publicKey;
  const relationship = randomUUID();
  const fingerprint = "1".repeat(64);
  const project = { id: "2".repeat(64), generation: randomUUID(), fingerprint };
  const receiver = { id: "3".repeat(64), generation: randomUUID(), fingerprint };
  const origin = "https://fixture.example.ts.net:8443";
  const grant = randomUUID();
  const approval = randomUUID();
  const generation = randomUUID();
  const store = new MachineStore(newHome());
  store.change(state => {
    state.peers.push({ key, relationship, origin, role: "receive", label: "Source", revoked: false, notify: false });
    state.grants.push({ id: grant, peer: key, sender: project, receiver, approval, revoked: false, notify: false,
      summaryPermission: { enabled: true, revision: 1, consentVersion: SUMMARY_CONSENT }, consentVersion: REPORT_CONSENT });
    state.receiverProjects = [{ ...receiver, label: "Atlas", senders: [peerId(key)],
      summarySource: { grant, generation, permissionRevision: 1, consentVersion: SUMMARY_CONSENT } }];
  });
  const base = { grant, relationship, approval, project, receiver, action: "plan-detail", version: 1,
    permission: defaultDetail, summaryRevision: 1 } as const;
  const saved = { feed: "plans", relationship, grant, project: receiver.id, generation: randomUUID(), sourceGeneration: generation,
    senderGeneration: project.generation, receiverGeneration: receiver.generation, disclosureVersion: 1,
    audience: randomUUID(), approvalRevision: 1 } as const;
  const viewers = new Set(["desktop"]);
  const owners = new SnapshotApprovals(store, "receive", { now });
  const host = new Receiver(store, identity, now, undefined, now,
    { lookup: () => ({ scope: saved, viewers, readAfter: 0 }) }, owners);
  const detail = host.details;
  const read = () => ({ ...base, readAt: clock, sentAt: clock, generation, saved });
  const part = (data: string, revision: string, ordinal = 0, count = 1): DetailRead =>
    ({ ...read(), kind: "part", data, ordinal, count, revision });
  const apply = (message: DetailMessage) => detail.accept(key, message).status;
  const index = (viewer = "desktop") => detail.index(viewer).projects[0];
  const open = async (kind: "workspace" | "detail", part = false, versions = [4]) => {
    const { opening, finish } = await begin(source, origin, identity.publicKey,
      kind === "workspace" ? { kind, relationship } : { kind, relationship, part }, versions);
    const channel = finish(await host.start(origin, opening, "workspace"));
    return async (message: object) => {
      const request = await channel.seal("request", 1, message);
      assert.ok(Buffer.byteLength(JSON.stringify(request)) < 64 * 1024);
      const answer = await host.exchange(origin, request, "workspace");
      return response.parse(await channel.open("response", envelope.parse(answer)));
    };
  };
  return { viewers, detail, store, base, index, read, part, apply, open, now, advance(ms = 1) { clock += ms; } };
}

function largePlans(): DetailPlans {
  const title = { text: "界".repeat(160), quality: "full" };
  return detailPlans.parse(Array.from({ length: 128 }, (_, p) => ({
    key: "plan-" + String(p), state: "active", title,
    slices: Array.from({ length: 4 }, (_, s) => ({
      id: String(s), state: "in progress", title, summary: { text: "語".repeat(175), quality: "full" },
      merge: null, gated: false, ready: false, waits: 0, targets: s ? [[p * 4 + s - 1, true]] : [],
    })),
  })));
}

test("project reads omit unsafe complete excerpts before shortening and retain exact resolved edges", () => {
  const indexText = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Maps |\n";
  const text = "# Offline maps\n\n**Status:** active\n\n[Planning index](../plans.md)\n\n**Goal** Maps\n\n## Slices\n\n"
    + "### Slice 1: Store maps\n\n- **Status:** merged in #234\n\n**Outcome** " + "x".repeat(500) + " https://example.test\n\n"
    + "### Slice Aa: Cache the walking route\n\n- **Status:** in progress\n- **Merge:** after testing\n- **Depends on:** Slice 1\n\n**Outcome** " + "界".repeat(550);
  const snapshot = buildSliceSnapshot({ indexText, plans: [{ name: "atlas.md", text }] });
  assert.deepEqual(snapshot.problems, []);
  const result = projectDetail(snapshot);
  assert.ok(typeof result !== "string");
  const raw = Buffer.concat(result.parts.map(p => Buffer.from(p, "base64url"))).toString();
  assert.doesNotMatch(raw, /234|xxx|example|\.md|https|Outcome/);
  const plans = detailPlans.parse(JSON.parse(raw));
  const { slices } = detailGraph(plans);
  assert.equal(slices[0]?.summary.quality, "omitted");
  assert.equal(slices[1]?.summary.text.length, 480);
  assert.equal(slices[1].summary.quality, "shortened");
  assert.equal(slices[1].merge, "after testing");
  assert.deepEqual(slices[0].dependents, ["atlas/Aa"]);
  assert.deepEqual(slices[1].dependsOn, [{ target: "atlas/1", resolved: true }]);
  assert.equal(projectDetail({ ...snapshot, plans: Array.from({ length: 129 }, () => snapshot.plans[0] ?? assert.fail()) }), "too-large");
});

test("atomic detail replacement, separate saved audience, monotone withdrawal and immutable failure deadlines", () => {
  const f = fixture();
  const { revision, parts } = encodeDetail([]);
  const data = parts.join("");
  const first = f.part(data, revision);
  assert.equal(f.apply(first), "accepted");
  const original = f.index();
  assert.ok(original?.revision);
  assert.equal(f.apply(first), "workspace-denied");
  f.advance();
  const renew = { ...f.read(), kind: "renew", revision } as const;
  assert.equal(f.apply(renew), "accepted");
  assert.equal(f.detail.copy("desktop", original.project, original.revision), null);
  const deadline = f.index()?.expiresAt;
  f.advance();
  assert.equal(f.apply(f.part(data, revision, 0, 2)), "accepted");
  assert.equal(f.index()?.refresh, "delayed");
  assert.equal(f.apply(f.part(data, "0".repeat(64), 1, 2)), "workspace-denied");
  assert.equal(f.index()?.refresh, "failed");
  assert.equal(f.index()?.expiresAt, deadline);
  f.advance();
  assert.equal(f.apply({ ...f.read(), kind: "failed", reason: "too-large" }), "accepted");
  assert.equal(f.index()?.refresh, "too-large");
  assert.equal(f.index()?.expiresAt, deadline);
  assert.equal(f.index("phone")?.coverage, "current");
  f.advance(60_000);
  assert.equal(f.index("phone")?.coverage, "unavailable");
  assert.equal(f.index()?.coverage, "last-known");
  f.viewers.add("phone");
  assert.equal(f.index("phone")?.coverage, "unavailable");
  f.viewers.clear();
  assert.equal(f.index()?.coverage ?? "unavailable", "unavailable");
  assert.equal(f.apply({ ...f.base, kind: "check", permission: { enabled: false, revision: 2 } }), "detail-selection");
  assert.equal(f.index(), undefined);
  assert.equal(f.apply(f.part(data, revision)), "workspace-denied");
  assert.equal(new MachineStore(f.store.home).read().grants[0]?.detailPermission?.enabled, false);
});

test("channel 4 isolates 64-part reads, reserves controls and preserves v3 decisions byte for byte", async () => {
  const f = fixture();
  const decisions = { action: "workspace-decisions", decisions: [] };
  const features = [{ name: "plan-detail", versions: [1] }];
  assert.deepEqual(mutualFeatures([...features, { name: "future", versions: [1] }]), features);
  assert.deepEqual(mutualFeatures([{ name: "plan-detail", versions: [2] }]), []);
  const legacy = await (await f.open("workspace", false, [3, 2]))(decisions);
  assert.equal(JSON.stringify(legacy), JSON.stringify({ status: "workspace-decisions", decisions: [] }));
  await assert.rejects(f.open("detail"), /refused/);
  const negotiate = async () => (await f.open("workspace"))({ ...decisions, features });
  assert.deepEqual(await negotiate(), { status: "workspace-decisions", decisions: [], features });
  const plans = largePlans();
  const { revision } = encodeDetail(plans);
  const bytes = Buffer.from(JSON.stringify(plans));
  const size = Math.ceil(bytes.length / 64);
  const start = performance.now();
  for (let i = 0; i < 2; i++) {
    let total = 0;
    for (let n = 0; n < 64; n++) {
      const data = bytes.subarray(n * size, (n + 1) * size).toString("base64url");
      const part = f.part(data, revision, n, 64);
      const length = Buffer.byteLength(JSON.stringify(part));
      assert.ok(length <= SNAPSHOT_BYTES);
      total += length;
      const send = await f.open("detail", true);
      if (n === 1) {
        await assert.rejects(f.open("detail"), /refused/);
        assert.equal((await negotiate()).status, "workspace-decisions");
      }
      assert.equal((await send(part)).status, "accepted");
      if (i === 0 && n < 63) assert.equal(f.index()?.coverage, "unavailable");
    }
    assert.ok(total <= 1024 * 1024);
    assert.ok(performance.now() - start < 60_000);
    const entry = f.index();
    assert.ok(entry?.revision);
    assert.deepEqual(f.detail.copy("desktop", entry.project, entry.revision)?.plans, plans);
    f.advance();
  }
  await assert.rejects(f.open("detail", true), /refused/);
  for (let n = 0; n < 64; n++) {
    const check = await f.open("detail");
    assert.equal((await check({ ...f.base, kind: "check" })).status, "detail-selection");
  }
  await assert.rejects(f.open("detail"), /refused/);
  assert.equal((await negotiate()).status, "workspace-decisions");
  f.advance(60_000);
  const withdraw = await f.open("detail");
  assert.equal((await withdraw({ ...f.base, kind: "check", permission: { enabled: false, revision: 2 } })).status, "detail-selection");
  assert.equal(f.index(), undefined);
  await (await f.open("workspace", false, [3]))(decisions);
  await assert.rejects(f.open("detail"), /refused/);
});

test("skew, stale stages, digest changes, source switches and permission loss cannot resurrect a read", () => {
  const f = fixture();
  const { revision } = encodeDetail([]);
  const data = Buffer.from("[]").toString("base64url");
  assert.equal(f.apply({ ...f.part(data, revision), sentAt: f.now() + 5_001 }), "workspace-denied");
  assert.equal(f.apply(f.part(data, "f".repeat(64))), "workspace-denied");
  f.advance();
  assert.equal(f.apply(f.part(data, revision, 0, 2)), "accepted");
  const late = f.part(data, revision, 1, 2);
  f.advance(60_000);
  assert.equal(f.apply({ ...late, sentAt: f.now() }), "workspace-denied");
  assert.equal(f.apply(f.part(data, revision)), "accepted");
  f.advance();
  assert.equal(f.apply(f.part(data, revision, 0, 2)), "accepted");
  f.store.change(state => {
    const project = state.receiverProjects?.[0];
    assert.ok(project?.summarySource);
    project.summarySource.generation = randomUUID();
  });
  assert.equal(f.apply(f.part(data, revision, 1, 2)), "workspace-denied");
  assert.equal(f.index(), undefined);
  assert.equal(f.apply({ ...f.read(), kind: "renew", revision }), "workspace-denied");
});

test("competing projects renew from fresh reads, recover from lost copies and yield to withdrawals", async t => {
  const store = new MachineStore(newHome());
  const peer = { key: new Identity().publicKey, relationship: randomUUID(), origin: "https://fixture.example.ts.net:8443",
    label: "Receiver", role: "send" as const, revoked: false, notify: false };
  const grants = Array.from({ length: 3 }, (_, i) => {
    const project = { id: String(i).repeat(64), generation: randomUUID(), fingerprint: "a".repeat(64) };
    return { id: randomUUID(), sender: project, receiver: { ...project, generation: randomUUID() },
      peer: peer.key, approval: randomUUID(), consentVersion: REPORT_CONSENT, revoked: false, notify: false,
      summaryPermission: { enabled: true, revision: 1, consentVersion: SUMMARY_CONSENT } } as const;
  });
  const [a, b, c] = grants;
  assert.ok(a && b && c);
  store.change(state => { state.peers.push(peer); state.grants = grants; });
  let now = 100_000;
  const generation = randomUUID();
  const complete = new Map<string, string>();
  const messages: string[] = [];
  const read = encodeDetail(largePlans());
  let reads = 0;
  let withdraw = false;
  const feed = new DetailFeed(store, () => now, (_peer, message, ready) => {
    assert.ok(ready());
    const { grant } = message;
    messages.push(message.kind);
    if (message.kind === "check") return Promise.resolve({ status: "detail-selection", generation, revision: complete.get(grant) ?? null });
    if (message.kind === "part" && message.ordinal + 1 === message.count) complete.set(grant, message.revision);
    if (withdraw && message.kind === "part") {
      withdraw = false;
      store.setDetail(b.id, false, revisionOf(store.read()));
    }
    return Promise.resolve({ status: "accepted" });
  }, undefined, { current: () => "current", read: () => { reads++; return read; } });
  t.after(() => feed.close());
  feed.negotiate(peer, true);
  await Promise.all([feed.poll(), feed.poll()]);
  assert.equal(reads, 1);
  await feed.poll();
  await feed.poll();
  assert.deepEqual([...complete.keys()], [a.id, b.id]);
  assert.equal(feed.status(c.id), "delayed");
  now += 30_000;
  await feed.poll();
  assert.equal(messages.at(-1), "renew");
  assert.equal(reads, 4);
  now += 30_000;
  await feed.poll();
  assert.equal(feed.status(c.id), "current");
  complete.delete(a.id);
  await feed.poll();
  await feed.poll();
  assert.equal(complete.get(a.id), read.revision);
  now += 60_000;
  complete.clear();
  withdraw = true;
  await feed.poll();
  await feed.poll();
  assert.equal(feed.status(b.id), "off");
  assert.equal(messages.at(-1), "check");
  assert.equal(complete.size, 0);
});
