import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { run } from "../../cli/index.ts";
import { Identity, openIdentity } from "../../server/identity/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import { MachineStore, originFingerprint, paths, peerId, Receiver, registeredProject, Sender, type Transport } from "../../server/machines/index.ts";
import { envelope, invitation, opening } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { build, newHome } from "./fixtures.ts";

function repository(home: string, name: string, url: string) {
  const root = join(home, name);
  mkdirSync(root);
  runGitText(root, ["init"]);
  runGitText(root, ["config", "remote.origin.url", url]);
  return root;
}

test("offline registration recreates an identical ID with a new private generation", () => {
  const home = newHome();
  const root = repository(home, "atlas", "git@code.example.test:Team/Atlas.git");
  const registry = openRegistry(home);
  const first = registry.register(root);
  const record = () => readFileSync(join(registry.store, "projects", first.id + ".json"), "utf8");
  const before = record();
  assert.match(before, /"generation":"[a-f0-9-]{36}"/i);
  registry.register(root);
  assert.equal(record(), before);
  registry.remove(first.id);
  assert.equal(registry.register(root).id, first.id);
  assert.notEqual(record(), before);
});

test("machine sharing is disabled in a fresh installation", async () => {
  const answer = await run(["dashboard", "machines", "status"], { home: newHome(), folder: build });
  assert.equal(answer.code, 0, answer.stderr);
  assert.match(answer.stdout, /sharing is off/i);
});


const destination = "https://office.example.ts.net:8443";
const ssh = "git@CODE.example.test:Team/Atlas.git";
const https = "https://user:password@code.example.test/Team/Atlas";
const payload = { fixture: "fixture-only", current: true };

function pairedFixture(t: TestContext, versions?: number[]) {
  const left = newHome();
  const right = newHome();
  const a = new MachineStore(left);
  const b = new MachineStore(right);
  let time = 100_000;
  const now = () => time;
  const receiverKey = openIdentity(openPrivateFolder(left, { create: true }));
  const senderKey = openIdentity(openPrivateFolder(right, { create: true }));
  let receiver = new Receiver(a, receiverKey, now);
  let pending: ((signal: AbortSignal) => Promise<void>) | undefined;
  let offline = false;
  const captured: unknown[] = [];
  const transport: Transport = async (address, path, body, signal) => {
    assert.equal(address, destination);
    captured.push(body);
    if (offline) throw new Error("fixture disconnected");
    if (path === paths.hello) return receiver.start(address, opening.parse(body));
    await pending?.(signal);
    signal.throwIfAborted();
    return receiver.exchange(address, envelope.parse(body));
  };
  let sender = new Sender(b, senderKey, transport, now, versions);
  t.after(() => sender.close());
  async function approve(name: string, receiving = https, sending = ssh) {
    const local = openRegistry(left).register(repository(left, name, receiving));
    const remote = openRegistry(right).register(repository(right, name, sending));
    const grant = sender.offer(peerId(receiverKey.publicKey), remote.id, originFingerprint(sending));
    assert.equal(await sender.poll(), true);
    assert.equal(receiver.expected(local.id)[0]?.status, "pending");
    receiver.approve(grant, local.id);
    assert.equal(await sender.poll(), true);
    return { grant, local, remote };
  }
  return {
    a, b, receiverKey, senderKey, now, captured, transport, approve, left, right,
    pending: (value?: typeof pending) => { pending = value; },
    offline: (value: boolean) => { offline = value; },
    advance: (ms: number) => { time += ms; },
    get sender() { return sender; },
    get receiver() { return receiver; },
    async restart(afterVersions = versions) {
      await sender.close();
      receiver = new Receiver(a, receiverKey, now);
      sender = new Sender(b, senderKey, transport, now, afterVersions);
    },
    pair: () => sender.pair(receiver.invite(destination, "Office"), "Laptop"),
  };
}

test("origin fingerprints use one Git fetch URL and isolate forks, aliases and multiple clones", () => {
  assert.equal(originFingerprint(ssh), originFingerprint(https));
  assert.equal(originFingerprint("ssh://git@code.example.test/Team/Atlas.git"), originFingerprint(ssh));
  assert.equal(originFingerprint("SSH://git@code.example.test:22/Team/Atlas.git"), originFingerprint(ssh));
  assert.notEqual(originFingerprint("https://code.example.test/team/Atlas"), originFingerprint(ssh));
  assert.notEqual(originFingerprint("https://code.example.test/Someone/Atlas"), originFingerprint(ssh));
  assert.throws(() => originFingerprint("git@alias:Team/Atlas"), /aliases/i);
  assert.throws(() => originFingerprint("https://code.example.test/Other/../Team/Atlas"));
  const home = newHome();
  const registry = openRegistry(home);
  const base = registry.register(repository(home, "uno", ssh));
  const clone = registry.register(repository(home, "two", https));
  runGitText(base.path, ["config", "remote.backup.url", "https://elsewhere.example.test/Other/Repo"]);
  const selected = registeredProject(home, base.id);
  assert.equal(selected.fingerprint, registeredProject(home, clone.id).fingerprint);
  assert.notEqual(selected.generation, registeredProject(home, clone.id).generation);
  runGitText(base.path, ["config", "--add", "remote.origin.url", https]);
  assert.throws(() => registeredProject(home, base.id), /one standard/i);
});

test("pinning, approvals, encrypted scoped reports and restart use fresh proof", async t => {
  const fixture = pairedFixture(t);
  const code = fixture.receiver.invite(destination, "Office");
  const decoded = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
  await fixture.sender.pair(code, "Laptop");
  const outsider = new Sender(new MachineStore(newHome()), new Identity(), fixture.transport, fixture.now);
  t.after(() => outsider.close());
  await assert.rejects(outsider.pair(code, "Other"), /invitation|proof|pairing/i);
  assert.equal(fixture.a.status().peers.length, 1);
  const grant = await fixture.approve("atlas");
  assert.equal(fixture.receiver.expected(grant.local.id)[0]?.name, "Laptop");
  assert.ok(fixture.sender.correlation(grant.grant));
  assert.equal(await fixture.sender.sendReport(grant.grant, payload), true);
  assert.deepEqual(fixture.receiver.latest().map(row => row.snapshot), [payload]);
  const sent = JSON.stringify(fixture.captured);
  assert.ok(!sent.includes("fixture-only") && !sent.includes(decoded.secret) && !sent.includes("Team/Atlas"));
  const last = envelope.parse(fixture.captured.at(-1));
  assert.throws(() => fixture.receiver.exchange(destination, last), /expired|replayed/i);
  await fixture.restart();
  assert.throws(() => fixture.receiver.exchange(destination, last), /expired|replayed/i);
  assert.deepEqual(fixture.receiver.latest(), []);
  await fixture.sender.poll();
  assert.equal(await fixture.sender.sendReport(grant.grant, payload), true);
  assert.equal(fixture.receiver.latest().length, 1);
});

test("offline project and machine revocations survive restart and never resurrect an old registration", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const first = await fixture.approve("atlas");
  const second = await fixture.approve("grove", "https://code.example.test/Team/Grove", "git@code.example.test:Team/Grove.git");
  fixture.offline(true);
  fixture.b.revoke(first.grant);
  assert.equal(await fixture.sender.poll(), false);
  assert.ok(fixture.b.read().grants.find(one => one.id === first.grant)?.notify);
  await fixture.restart();
  fixture.offline(false);
  await fixture.sender.poll();
  assert.ok(fixture.a.read().grants.find(one => one.id === first.grant)?.revoked);
  assert.equal(await fixture.sender.sendReport(first.grant, payload), false);
  assert.equal(await fixture.sender.sendReport(second.grant, payload), true);
  const registry = openRegistry(fixture.left);
  fixture.offline(true);
  registry.remove(second.local.id);
  assert.equal(registry.register(second.local.path).id, second.local.id);
  await fixture.restart();
  fixture.offline(false);
  await fixture.sender.poll();
  assert.equal(await fixture.sender.sendReport(second.grant, payload), false);
  assert.deepEqual(fixture.receiver.expected(second.local.id), []);
  fixture.a.revoke(peerId(fixture.senderKey.publicKey));
  await fixture.sender.poll();
  assert.ok(fixture.b.read().peers[0]?.revoked);
  assert.equal(fixture.a.read().peers[0]?.notify, false);
});

test("revoking while a report is in flight cancels it and leaves the other project available", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const first = await fixture.approve("atlas");
  const second = await fixture.approve("grove", "https://code.example.test/Team/Grove", "git@code.example.test:Team/Grove.git");
  const entered = Promise.withResolvers<undefined>();
  const hold = Promise.withResolvers<undefined>();
  fixture.pending(async () => {
    entered.resolve(undefined);
    await hold.promise;
  });
  const sending = fixture.sender.sendReport(first.grant, payload);
  await entered.promise;
  fixture.sender.revoke(first.grant);
  fixture.pending();
  hold.resolve(undefined);
  assert.equal(await sending, false);
  assert.deepEqual(fixture.receiver.latest(), []);
  assert.equal(await fixture.sender.sendReport(second.grant, payload), true);
});

test("mixed feed versions and a changed key cannot resume export", async t => {
  const fixture = pairedFixture(t, [2]);
  await fixture.pair();
  const { grant, local } = await fixture.approve("atlas");
  assert.equal(fixture.sender.contact(grant)?.status, "update-required");
  assert.equal(fixture.receiver.expected(local.id)[0]?.status, "update required");
  assert.equal(await fixture.sender.sendReport(grant, payload), false);
  await fixture.restart([1, 2]);
  await fixture.sender.poll();
  assert.equal(await fixture.sender.sendReport(grant, payload), true);
  const wrong = new Receiver(fixture.a, new Identity(), fixture.now);
  const changeKey: Transport = (address, path, body) => Promise.resolve(path === paths.hello
    ? wrong.start(address, opening.parse(body)) : wrong.exchange(address, envelope.parse(body)));
  const sender = new Sender(fixture.b, fixture.senderKey, changeKey, fixture.now);
  t.after(() => sender.close());
  assert.equal(await sender.poll(), false);
  assert.equal(await sender.sendReport(grant, payload), false);
});

test("a sender cannot switch roles or destinations until it revokes, and old invitations expire", async t => {
  const fixture = pairedFixture(t);
  const code = fixture.receiver.invite(destination, "Office");
  fixture.advance(120_001);
  await assert.rejects(fixture.sender.pair(code, "Laptop"), /invitation|pairing/i);
  await fixture.pair();
  const local = new Receiver(fixture.b, fixture.senderKey, fixture.now);
  assert.throws(() => local.invite(destination, "Laptop"), /revoke/i);
  const other = new Receiver(new MachineStore(newHome()), new Identity(), fixture.now);
  await assert.rejects(fixture.sender.pair(other.invite(destination, "Other"), "Laptop"), /revoke/i);
});

test("unsafe or damaged state stops sharing, and offline reset rotates keys and generations", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const { local } = await fixture.approve("atlas");
  const generation = registeredProject(fixture.left, local.id).generation;
  const folder = openPrivateFolder(fixture.left, { create: true });
  folder.write("machines.json", "{");
  assert.throws(() => fixture.receiver.latest(), /unreadable/i);
  fixture.a.reset();
  assert.notEqual(openIdentity(folder).publicKey, fixture.receiverKey.publicKey);
  assert.notEqual(registeredProject(fixture.left, local.id).generation, generation);
  assert.deepEqual(fixture.a.status().peers, []);
});

test("each sender has distinct permissions and shares only the receiver's project correlation key", async t => {
  const fixture = pairedFixture(t);
  await fixture.pair();
  const first = await fixture.approve("atlas");
  const otherHome = newHome();
  const otherProject = openRegistry(otherHome).register(repository(otherHome, "atlas", ssh));
  const other = new Sender(new MachineStore(otherHome), new Identity(), fixture.transport, fixture.now);
  t.after(() => other.close());
  await other.pair(fixture.receiver.invite(destination, "Office"), "Spare");
  const second = other.offer(peerId(fixture.receiverKey.publicKey), otherProject.id, originFingerprint(ssh));
  await other.poll();
  assert.equal(await other.sendReport(first.grant, payload), false);
  assert.equal(await other.sendReport(second, payload), false);
  fixture.receiver.approve(second, first.local.id);
  await other.poll();
  assert.equal(other.correlation(second), fixture.sender.correlation(first.grant));
  assert.equal(await other.sendReport(second, payload), true);
  assert.equal(await fixture.sender.sendReport(first.grant, payload), true);
  assert.equal(fixture.receiver.latest().length, 2);
  fixture.a.revoke(first.grant);
  assert.deepEqual(fixture.receiver.latest().map(row => row.grant), [second]);
  fixture.b.revoke(first.grant);
  await fixture.sender.poll();
  assert.equal(fixture.a.read().grants.find(grant => grant.id === first.grant)?.notify, false);
  assert.equal(fixture.b.read().grants.find(grant => grant.id === first.grant)?.notify, false);
});
