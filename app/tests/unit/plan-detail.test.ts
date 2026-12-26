import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { Identity } from "../../server/identity/index.ts";
import { buildSliceSnapshot } from "../../server/library/index.ts";
import { begin } from "../../server/machines/channel.ts";
import { DetailFeed } from "../../server/machines/detail-feed.ts";
import { encodeDetail, projectDetail } from "../../server/machines/detail-source.ts";
import { Checks, GitHub, MachineStore, originFingerprint, peerId, Receiver, REPORT_CONSENT, revisionOf, SnapshotApprovals } from "../../server/machines/index.ts";
import { type DetailMessage, type DetailRead, envelope, mutualFeatures, response } from "../../server/machines/wire.ts";
import { defaultDetail, detailGraph, detailPlans, type DetailPlans, safeExcerpt } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { SNAPSHOT_BYTES } from "../../shared/receiver-workspace.ts";
import { newHome } from "./fixtures.ts";

function fixture(retained = new Set<string>(), fingerprint = "1".repeat(64)) {
  let clock = 100_000;
  const now = () => clock;
  const source = new Identity();
  const identity = new Identity();
  const key = source.publicKey;
  const relationship = randomUUID();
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
    { lookup: () => ({ scope: saved, viewers, readAfter: 0 }),
      retained: () => ({ scope: saved, viewers: retained, readAfter: 0 }) }, owners);
  const detail = host.details;
  const read = () => ({ ...base, readAt: clock, sentAt: clock, generation, saved });
  const part = (data: string, revision: string, ordinal = 0, count = 1): DetailRead =>
    ({ ...read(), kind: "part", data, ordinal, count, revision });
  const apply = (message: DetailMessage) => detail.accept(key, message).status;
  const index = (viewer = "desktop") => detail.index(viewer).projects[0];
  const open = async (kind: "workspace" | "detail" | "checks", part = false, versions = [4]) => {
    const { opening, finish } = await begin(source, origin, identity.publicKey,
      kind === "detail" ? { kind, relationship, part } : { kind, relationship }, versions);
    const channel = finish(await host.start(origin, opening, "workspace"));
    return async (message: object) => {
      const request = await channel.seal("request", 1, message);
      assert.ok(Buffer.byteLength(JSON.stringify(request)) < 64 * 1024);
      const answer = await host.exchange(origin, request, "workspace");
      return response.parse(await channel.open("response", envelope.parse(answer)));
    };
  };
  return { key, generation, viewers, detail, store, base, index, read, part, apply, open, now, advance(ms = 1) { clock += ms; } };
}

test("check openings cannot consume the workspace or detail budget, or carry other messages", async () => {
  const f = fixture();
  const negotiate = { action: "workspace-decisions", decisions: [],
    features: [{ name: "pull-checks", versions: [1] }, { name: "plan-detail", versions: [1] }] };
  await assert.rejects(f.open("checks"), /refused/);
  await (await f.open("workspace"))(negotiate);
  await assert.rejects((await f.open("checks"))(negotiate), /refused/);
  const publication = { ...f.base, action: "pull-checks", enabled: true, generation: f.generation,
    detailRevision: 1, sentAt: f.now(), pulls: [], observed: [] };
  const { permission, ...message } = publication;
  assert.ok(permission.enabled);
  await assert.rejects((await f.open("workspace"))(message), /refused/);
  for (let i = 1; i < 64; i++) {
    f.advance();
    assert.equal((await (await f.open("checks"))({ ...message, sentAt: f.now() })).status, "accepted");
  }
  await assert.rejects(f.open("checks"), /limit/);
  for (let i = 0; i < 33; i++) assert.equal((await (await f.open("workspace"))(negotiate)).status, "workspace-decisions");
  await f.open("detail");
});

test("closed, expired, empty and signed-out audiences stay retired across restart and republish", async () => {
  for (const reason of ["closed", "expired", "empty", "logout", "lost"]) {
    const f = fixture(new Set(), originFingerprint("https://github.com/team/atlas"));
    const phone = "a".repeat(64);
    const viewers = new Set(reason === "empty" ? [] : [phone]);
    const reader = new GitHub(f.now, () => Promise.resolve({ status: 200, headers: {}, data: {
      state: "closed", number: 8, head: { sha: "e".repeat(40) }, base: { repo: { full_name: "team/atlas" } },
    } }), () => undefined);
    const restart = () => new Checks(new MachineStore(f.store.home), f.now, () => [...viewers], reader);
    let checks = restart();
    const item = { number: 8, refs: ["p/Aa"], run: randomUUID(), repository: "team/atlas", published: f.now() };
    const send = (row = item) => checks.accept(f.key, { action: "pull-checks", version: 1, grant: f.base.grant,
      approval: f.base.approval, project: f.base.project, receiver: f.base.receiver, relationship: f.base.relationship,
      generation: f.generation, summaryRevision: 1, detailRevision: 1, enabled: true, pulls: [row], observed: [], sentAt: f.now() });
    assert.ok(send());
    if (reason === "closed") await checks.poll();
    if (reason === "expired") f.advance(86_400_000);
    if (reason === "logout") checks.forget(phone);
    if (reason === "lost") {
      viewers.clear();
      await checks.poll();
    }
    checks = restart();
    viewers.add(phone);
    viewers.add("b".repeat(64));
    f.advance();
    assert.ok(send({ ...item, published: f.now() }));
    assert.deepEqual(f.store.read().checks?.[0]?.rows, [], reason);
    f.advance();
    assert.ok(send({ ...item, run: randomUUID(), published: f.now() }));
    assert.equal(checks.view(f.base.receiver.id, "p/Aa", phone)?.number, 8);
  }
});

test("source-only checks keep the publication audience and expire independently of summaries", async () => {
  const f = fixture(new Set(), originFingerprint("https://github.com/team/atlas"));
  const phone = "a".repeat(64);
  const laptop = "b".repeat(64);
  const viewers = new Set([phone]);
  let calls = 0;
  const reader = new GitHub(f.now, () => {
    calls++;
    return Promise.resolve({ status: 404, headers: {} });
  }, () => undefined);
  const checks = new Checks(f.store, f.now, () => [...viewers], reader);
  const result = { head: "e".repeat(40), jobs: [], readAt: f.now(), incomplete: false };
  const item = { number: 8, refs: ["p/Aa"], run: randomUUID(), repository: "team/atlas", published: f.now() };
  const message = { action: "pull-checks", version: 1, grant: f.base.grant, approval: f.base.approval, project: f.base.project,
    receiver: f.base.receiver, relationship: f.base.relationship, generation: f.generation, summaryRevision: 1,
    detailRevision: 1, enabled: true, pulls: [item], observed: [{ number: 8, result }], sentAt: f.now() } as const;
  const send = (repository = item.repository) => checks.accept(f.key, { ...message, sentAt: f.now(),
    pulls: [{ ...item, repository }], observed: [...message.observed] });
  const view = (id = phone) => checks.view(f.base.receiver.id, "p/Aa", id);
  assert.equal(send("foreign/project"), false);
  await checks.poll();
  assert.equal(calls, 0);
  assert.ok(send());
  assert.equal(send(), false);
  await checks.poll();
  assert.equal(view()?.source, "source");
  assert.equal(view()?.stale, false);
  viewers.add(laptop);
  f.advance(301_000);
  assert.ok(send());
  assert.equal(view(laptop), null);
  assert.equal(view()?.stale, true);
  viewers.delete(phone);
  assert.equal(view(), null);
  await checks.poll();
  assert.equal(calls, 1);
  viewers.add(phone);
  assert.equal(view(), null);
  f.advance();
  assert.ok(send());
  assert.equal(view(laptop), null);
  assert.equal(view(), null);
  f.advance(86_400_000);
  assert.ok(send());
  assert.equal(view(), null);
  assert.deepEqual(f.store.read().checks?.[0]?.rows, []);
});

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

function sample(body: string) {
  const indexText = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Maps |\n";
  const text = "# Maps\n\n**Status:** active\n\n[Planning index](../plans.md)\n\n**Goal** Maps\n\n## Slices\n\n" + body;
  const snapshot = buildSliceSnapshot({ indexText, plans: [{ name: "atlas.md", text }] });
  assert.deepEqual(snapshot.problems, []);
  const result = projectDetail(snapshot);
  assert.ok(typeof result !== "string");
  const raw = Buffer.concat(result.parts.map(p => Buffer.from(p, "base64url"))).toString();
  return detailGraph(detailPlans.parse(JSON.parse(raw))).slices;
}

test("duplicate dependencies collapse while self and cyclic waits remain explicit", () => {
  const [one, two] = sample("### Slice 1: First\n\n- **Status:** in progress\n- **Depends on:** Slice 2, Slice 2\n\n"
    + "### Slice 2: Second\n\n- **Status:** in progress\n- **Depends on:** Slice 1, Slice 2\n");
  assert.deepEqual(one?.dependsOn, [{ target: "atlas/2", resolved: false }]);
  assert.deepEqual(two?.dependsOn, [{ target: "atlas/1", resolved: false }, { target: "atlas/2", resolved: false }]);
  assert.deepEqual(two.dependents, ["atlas/1", "atlas/2"]);
  assert.equal(two.ready, false);
});

test("repository-sized formatted excerpts keep useful prose and remove unsafe spans", () => {
  const titles = ["Upload a **file**", "_Branch_ picker", "CI/CD status", "Review PR comments"];
  const summaries = [
    "Keep the `file` visible in [the view](https://secret.test/private) and hide **noise**.",
    "Use branch `secret-name` to stage docs/secret.md with C:\\secret\\test and secret.ts for review.",
    "Publish CI for a slice's pull request. See PR #873: secret. <!-- secret -->",
    "Keep the commit list on `main`. Comment: secret",
  ];
  const slices = sample(Array.from({ length: 200 }, (_, n) =>
    "### Slice " + String(n + 1) + ": " + String(titles[n % 4]) + "\n\n- **Status:** in progress\n\n**Outcome** "
      + String(summaries[n % 4]) + "\n").join("\n"));
  assert.equal(slices.filter(row => row.summary.text.length >= 12 && row.summary.quality === "partial").length, 200);
  assert.deepEqual(slices.slice(0, 4).map(row => row.title.text), ["Upload a file", "Branch picker", "CI/CD status", "Review PR comments"]);
  assert.match(slices[0]?.summary.text ?? "", /Keep the file visible in the view/);
  for (const row of slices) assert.doesNotMatch(JSON.stringify(row), /secret|873|https|main|[\x60*]/i);
  for (const unsafe of ["#873", "PR 873", "pull request #873", "branch: private", "branch picker-secret", "git switch -c private",
    "private branch", "on main", "HEAD", "comment: private", "https://hidden.test", "src/secret", "secret.ts", "`private`", "<b>text</b>"]) {
    assert.equal(safeExcerpt(unsafe), false, unsafe);
  }
});

test("branch code and plural or hyphenated PR references stay out of projected and received excerpts", () => {
  const [row] = sample("### Slice 1: Compare branches `secret-a` and **`secret-b`**\n\n"
    + "- **Status:** in progress\n\n**Outcome** Merge `secret-a` into the release branch. Keep the checks visible.");
  assert.deepEqual(row?.title, { text: "Compare branches … and …", quality: "partial" });
  assert.match(row.summary.text, /Keep the checks visible/);
  assert.equal(row.summary.quality, "partial");
  assert.doesNotMatch(row.summary.text, /secret/);
  for (const ref of ["PR-873", "PRs 873 and 874", "pull requests 873, 874", "PRs-873", "PR‑873"]) {
    const [slice] = sample("### Slice 1: Check " + ref + "\n\n- **Status:** in progress\n\n**Outcome** Show the `file` picker.");
    assert.deepEqual(slice?.title, { text: "Check …", quality: "partial" });
    assert.deepEqual(slice.summary, { text: "Show the file picker.", quality: "full" });
    assert.equal(safeExcerpt(ref), false, ref);
  }
});

test("a link to a PR, an HTML comment and residual unsafe markup cannot escape as prose", () => {
  const [row] = sample("### Slice 1: Keep [secret](https://example.test/pull/17) and <!-- secret --> hide\n\n"
    + "- **Status:** in progress\n\n**Outcome** Still [unsafe with no closing bracket");
  assert.deepEqual(row?.title, { text: "Keep … and … hide", quality: "partial" });
  assert.deepEqual(row.summary, { text: "", quality: "omitted" });
});

test("project reads remove unsafe spans before shortening and retain exact resolved edges", () => {
  const indexText = "# Planning index\n\n| Document | Read when |\n| --- | --- |\n| [Atlas](plans/atlas.md) | Maps |\n";
  const text = "# Offline maps\n\n**Status:** active\n\n[Planning index](../plans.md)\n\n**Goal** Maps\n\n## Slices\n\n"
    + "### Slice 1: Store maps\n\n- **Status:** merged in #234\n\n**Outcome** " + "x".repeat(500) + " https://example.test\n\n"
    + "### Slice Aa: Cache the walking route\n\n- **Status:** in progress\n- **Merge:** after testing\n- **Depends on:** Slice 1\n\n**Outcome** " + "界".repeat(550);
  const snapshot = buildSliceSnapshot({ indexText, plans: [{ name: "atlas.md", text }] });
  assert.deepEqual(snapshot.problems, []);
  const result = projectDetail(snapshot);
  assert.ok(typeof result !== "string");
  const raw = Buffer.concat(result.parts.map(p => Buffer.from(p, "base64url"))).toString();
  assert.doesNotMatch(raw, /234|example|\.md|https|Outcome/);
  const plans = detailPlans.parse(JSON.parse(raw));
  const { slices } = detailGraph(plans);
  assert.equal(slices[0]?.summary.quality, "partial");
  assert.equal(slices[0].summary.text.length, 480);
  assert.equal(slices[1]?.summary.text.length, 480);
  assert.equal(slices[1].summary.quality, "shortened");
  assert.equal(slices[1].merge, "after testing");
  assert.deepEqual(slices[0].dependents, ["atlas/Aa"]);
  assert.deepEqual(slices[1].dependsOn, [{ target: "atlas/1", resolved: true }]);
  assert.equal(projectDetail({ ...snapshot, plans: Array.from({ length: 129 }, () => snapshot.plans[0] ?? assert.fail()) }), "too-large");
});

test("saved details use one operation's grant state and survive only a temporary verification pause", t => {
  const f = fixture();
  const { saved } = f.read();
  const viewer = { id: "a".repeat(64), name: "Desktop" };
  const peer = f.store.read().peers[0];
  assert.ok(peer);
  const selection = { scope: saved, viewers: [viewer] };
  const { feed, grant, project, senderGeneration, receiverGeneration, disclosureVersion, relationship } = saved;
  const target = { feed, grant, project, senderGeneration, receiverGeneration, summaryRevision: 1 };
  const offer = { id: randomUUID(), relationship, disclosureVersion, target };
  f.store.change(state => {
    state.snapshots = { version: 1, rows: [{ peer: peer.key, offer, selection, confirmed: { selection, readAfter: 0 },
      retained: [], retired: null }] };
  });
  const owners = new SnapshotApprovals(f.store, "receive", { now: f.now, viewers: () => [viewer] });
  const receiver = new Receiver(f.store, new Identity(), f.now, undefined, f.now, undefined, owners);
  const reads = t.mock.method(f.store, "read");
  const { revision, parts } = encodeDetail([]);
  assert.equal(receiver.details.accept(peer.key, f.part(parts.join(""), revision)).status, "accepted");
  assert.equal(reads.mock.callCount(), 1);
  reads.mock.resetCalls();
  receiver.suspend();
  receiver.refresh();
  assert.ok(reads.mock.callCount() <= 3);
  reads.mock.resetCalls();
  f.advance(60_000);
  const [entry] = receiver.details.index(viewer.id).projects;
  assert.equal(entry?.coverage, "last-known");
  assert.equal(reads.mock.callCount(), 1);
  receiver.disconnect();
  assert.deepEqual(receiver.details.index(viewer.id).projects, []);
});

test("only the approved subset retains an existing copy, without extending it or authorizing renewals", () => {
  const retained = new Set<string>();
  const f = fixture(retained);
  f.viewers.add("phone");
  const read = encodeDetail([]);
  assert.equal(f.apply(f.part(read.parts.join(""), read.revision)), "accepted");
  const published = f.now();
  f.viewers.clear();
  retained.add("desktop");
  retained.add("guest");
  f.advance();
  assert.equal(f.apply({ ...f.read(), kind: "renew", revision: read.revision }), "workspace-denied");
  f.advance(60_000);
  assert.equal(f.index("desktop")?.coverage, "last-known");
  assert.equal(f.index("desktop")?.expiresAt, published + 72 * 3_600_000);
  assert.equal(f.index("phone")?.coverage, "unavailable");
  assert.equal(f.index("guest")?.coverage, "unavailable");
  retained.clear();
  assert.equal(f.index(), undefined);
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
  assert.equal(f.index()?.revision, original.revision);
  assert.equal(f.detail.copy("desktop", original.project, original.revision)?.project.readAt, f.now());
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

test("an authenticated control invalidates an abandoned detail hello", async () => {
  const f = fixture();
  await (await f.open("workspace"))({ action: "workspace-decisions", decisions: [], features: [{ name: "plan-detail", versions: [1] }] });
  const unused = await f.open("detail", true);
  const check = await f.open("detail");
  await assert.rejects(unused({ ...f.base, kind: "check" }), /expired or replayed/);
  assert.equal((await check({ ...f.base, kind: "check" })).status, "detail-selection");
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
        await assert.rejects(f.open("detail", true), /refused/);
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

test("renegotiating during detail refresh does not back off the next project", async t => {
  const store = new MachineStore(newHome());
  const peer = { key: new Identity().publicKey, relationship: randomUUID(), origin: "https://fixture.example.ts.net:8443",
    label: "Receiver", role: "send" as const, revoked: false, notify: false };
  const project = { id: "a".repeat(64), generation: randomUUID(), fingerprint: "b".repeat(64) };
  store.change(state => {
    state.peers.push(peer);
    state.grants.push({ id: randomUUID(), sender: project, receiver: { ...project, generation: randomUUID() },
      peer: peer.key, approval: randomUUID(), consentVersion: REPORT_CONSENT, revoked: false, notify: false,
      summaryPermission: { enabled: true, revision: 1, consentVersion: SUMMARY_CONSENT } });
  });
  const openings: string[] = [];
  const feed = new DetailFeed(store, () => 100_000, (_peer, message) => {
    openings.push(message.kind);
    return Promise.resolve({ status: "ignored" });
  });
  t.after(() => feed.close());
  feed.negotiate(peer, true);
  const pending = feed.poll();
  feed.negotiate(peer, false);
  await pending;
  feed.negotiate(peer, true);
  await feed.poll();
  assert.deepEqual(openings, ["check"]);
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
