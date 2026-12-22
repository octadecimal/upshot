import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { openDatabase } from "../../server/database/index.ts";
import { openIdentity } from "../../server/identity/index.ts";
import { Inbox, type NewQuestion } from "../../server/inbox/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import {
  MachineStore, paths, peerId, publishOpenQuestions, Receiver, registeredProject, REPORT_CONSENT, Sender,
  type SnapshotApproval, type SnapshotAuthority,
} from "../../server/machines/index.ts";
import { envelope, opening } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { type SnapshotScope, WORKSPACE_VERSION } from "../../shared/receiver-workspace.ts";
import { newHome } from "./fixtures.ts";

const start = Date.parse("2026-12-21T00:00:00Z");
const day = 86_400_000;
const project = { id: "a".repeat(64), generation: randomUUID() };
const viewer = "fixture viewer";
const origin = "https://receiver.example.ts.net:8443";
type QuestionScope = Extract<SnapshotScope, { feed: "questions" }>;

function workspaceFixture(t: TestContext) {
  let clock = start;
  const now = () => clock;
  const approvals = new Map<string, SnapshotApproval>();
  const authority: SnapshotAuthority = { lookup: peer => approvals.get(peer) };
  const receiverHome = newHome();
  const receiverIdentity = openIdentity(openPrivateFolder(receiverHome, { create: true }));
  const receiverKey = receiverIdentity.publicKey;
  const receiverStore = new MachineStore(receiverHome);
  const receiver = new Receiver(receiverStore, receiverIdentity, now, undefined, () => clock - start, authority);

  function pc(name: string) {
    const home = newHome();
    const folder = openPrivateFolder(home, { create: true });
    const identity = openIdentity(folder);
    const key = identity.publicKey;
    runGitText(home, ["init", "-b", "main"]);
    runGitText(home, ["config", "remote.origin.url", "https://code.example.test/Team/Fixture"]);
    const registered = openRegistry(home).register(home);
    const local = registeredProject(home, registered.id, true);
    const store = new MachineStore(home);
    const scope: QuestionScope = {
      feed: "questions", relationship: randomUUID(), generation: randomUUID(), audience: randomUUID(),
      disclosureVersion: 1, approvalRevision: 1, grant: randomUUID(), project: project.id,
      senderGeneration: local.generation, receiverGeneration: project.generation,
    };
    const binding = { ...project, fingerprint: local.fingerprint };
    const grant = { id: scope.grant, sender: local, receiver: binding,
      approval: randomUUID(), consentVersion: REPORT_CONSENT, revoked: false, notify: false } as const;
    const peer = { origin, relationship: scope.relationship, revoked: false, notify: false };
    store.change(state => {
      state.peers.push({ ...peer, key: receiverKey, label: "Receiver", role: "send" });
      state.grants.push({ ...grant, peer: receiverKey });
    });
    receiverStore.change(state => {
      state.peers.push({ ...peer, key, label: name, role: "receive" });
      state.grants.push({ ...grant, peer: key });
      state.receiverProjects = [{ ...binding, label: "Fixture", senders: state.peers.map(one => peerId(one.key)) }];
    });
    const database = openDatabase(folder.path);
    t.after(() => database.close());
    const inbox = new Inbox(database, now);
    const session = { id: randomUUID(), provider: "codex" as const };
    inbox.addSession(session, randomUUID());
    const ask = (text: string, changes: Partial<NewQuestion> = {}) => inbox.ask(session, {
      projectId: local.id, plan: "fixture.md", sliceRef: "fixture/1a", text, detail: null, options: [],
      allowText: true, answerIn: "dashboard", ...changes,
    });
    let approved: SnapshotApproval | undefined;
    const localAuthority: SnapshotAuthority = { lookup: peer => peer === receiverKey ? approved : undefined };
    let pauseHello: (() => Promise<void>) | undefined;
    const sender = new Sender(store, identity, async (_origin, path, payload) => {
      if (path === paths.workspaceHello) {
        await pauseHello?.();
        return receiver.start(origin, opening.parse(payload), "workspace");
      }
      assert.equal(path, paths.workspaceExchange);
      return receiver.exchange(origin, envelope.parse(payload), "workspace");
    }, now, undefined, undefined, undefined, localAuthority);
    t.after(() => sender.close());
    let readDuration = 0;
    let sendLag = 0;
    let observed = false;
    const problems: (string | undefined)[] = [];
    const reads: string[] = [];
    const read = { openQuestionsFor: (id: string) => {
      reads.push(id);
      const rows = inbox.openQuestionsFor(id);
      clock += readDuration;
      observed = true;
      return rows;
    } };
    const sourceClock = () => {
      const time = clock;
      if (observed) {
        observed = false;
        clock += sendLag;
      }
      return time;
    };
    return {
      inbox, session, database, ask, scope, reads, problems,
      approve: (readAfter = now()) => {
        approved = { scope, readAfter, viewers: new Set([viewer]) };
        approvals.set(key, approved);
      },
      deny: () => { approved = undefined; approvals.delete(key); },
      delays: (read: number, send: number) => { readDuration = read; sendLag = send; },
      publish: (requested = scope) => publishOpenQuestions(requested, {
        store, authority: localAuthority, inbox: read, sender, now: sourceClock,
        diagnose: (problem: string | undefined) => problems.push(problem),
      }),
      blockNextSend: () => {
        const parked = Promise.withResolvers<undefined>();
        const gate = Promise.withResolvers<undefined>();
        const release = () => gate.resolve(undefined);
        t.after(release);
        pauseHello = () => {
          pauseHello = undefined;
          parked.resolve(undefined);
          return gate.promise;
        };
        const sentAt = now();
        const sent = sender.publishWorkspace({
          action: "workspace-update", version: WORKSPACE_VERSION, scope, sentAt,
          result: { kind: "questions", questions: [], readAt: sentAt },
        });
        return { parked: parked.promise, release, sent };
      },
    };
  }

  return {
    pc, time: (at: number) => { clock = at; },
    read: (who = viewer) => receiver.workspace(who).snapshots.filter(row => row.kind === "questions"),
  };
}

test("publishes the revised open set from the exact project without local reply or chat data", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  const first = desktop.ask("Previous fixture words", { options: [{ id: "one", label: "private option", effect: null, suggested: false }] });
  const answered = desktop.ask("Answered locally");
  const dismissed = desktop.ask("Dismissed locally");
  const withdrawn = desktop.ask("Withdrawn locally", { answerIn: "chat" });
  desktop.ask("Same plan key in another project", { projectId: "b".repeat(64) });
  desktop.inbox.send({ id: randomUUID(), target: { kind: "question", questionId: answered.id, revision: 1 },
    body: { option: null, note: "local reply" } }, { kind: "pc" }, () => "version-gone");
  assert.equal(desktop.inbox.take(desktop.session, null).replies.length, 1);
  desktop.inbox.dismiss(dismissed.id);
  desktop.inbox.withdraw(desktop.session, withdrawn.id, "answered-in-chat");
  assert.equal(await desktop.publish(), false, "an active grant alone does not allow an inbox read");
  assert.deepEqual(desktop.reads, []);
  assert.deepEqual(f.read(), []);

  desktop.approve();
  assert.equal(await desktop.publish({ ...desktop.scope, senderGeneration: randomUUID() }), false);
  assert.deepEqual(desktop.reads, []);
  assert.equal(await desktop.publish(), true);
  const original = f.read()[0]?.questions[0];
  assert.ok(original);
  assert.notEqual(original.id, first.id);
  assert.deepEqual(f.read("other viewer"), []);

  f.time(start + 10);
  const text = '<img src=x onerror="alert(1)">';
  desktop.inbox.revise(desktop.session, first.id, { reason: "private revision reason", text: "\u202E" + text, detail: "😊".repeat(300) });
  desktop.delays(5, 1_000);
  assert.equal(await desktop.publish(), true);
  const [saved] = f.read();
  assert.deepEqual(saved?.questions, [{
    id: original.id, text, detail: "😊".repeat(256), revision: 2, askedAt: start, deadline: null, plan: "fixture", slice: "1a",
  }]);
  assert.equal(saved.lastRead, start + 15);

  f.time(start + 2_000);
  desktop.inbox.dismiss(first.id);
  assert.equal(await desktop.publish(), true);
  assert.deepEqual(f.read()[0]?.questions, []);
});

test("reads and stamps question updates and failures after earlier workspace sends leave the queue", { timeout: 20_000 }, async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  desktop.approve();
  const first = desktop.ask("Before waiting");
  const block = desktop.blockNextSend();
  await block.parked;
  const queued = desktop.publish();
  f.time(start + 6_000);
  desktop.inbox.revise(desktop.session, first.id, { text: "Revised while waiting", reason: null });
  block.release();
  assert.equal(await block.sent, false, "the earlier envelope aged past the receiver's skew tolerance");
  assert.equal(await queued, true, "the queued publisher must read a fresh revision when it gets the slot");
  assert.equal(f.read()[0]?.questions[0]?.text, "Revised while waiting");
  assert.equal(f.read()[0]?.lastRead, start + 6_000);

  f.time(start + 6_001);
  const failing = desktop.blockNextSend();
  await failing.parked;
  const queuedFailure = desktop.publish();
  desktop.database.close();
  f.time(start + 12_001);
  failing.release();
  assert.equal(await failing.sent, false);
  assert.equal(await queuedFailure, true, "a queued read failure is still a fresh failure report");
  assert.equal(f.read()[0]?.refresh, "unknown");
  assert.equal(f.read()[0]?.expiresAt, start + 6_000 + day);

  const reads = desktop.reads.length;
  const raisedFloor = desktop.blockNextSend();
  await raisedFloor.parked;
  const retired = desktop.publish();
  desktop.approve(start + 15_000);
  raisedFloor.release();
  assert.equal(await raisedFloor.sent, false);
  assert.equal(await retired, false);
  assert.equal(desktop.reads.length, reads, "a queued caller must honor the current approval's read floor before reading");
});

test("keeps sources independent and retains a bounded copy only until its original deadline", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  const laptop = f.pc("Laptop");
  const original = desktop.ask("Desktop question");
  laptop.ask("Laptop question");
  desktop.approve();
  laptop.approve();
  assert.equal(await desktop.publish(), true);
  assert.equal(await laptop.publish(), true);
  assert.deepEqual(f.read().map(row => [row.source, row.questions[0]?.text]), [
    ["Desktop", "Desktop question"], ["Laptop", "Laptop question"],
  ]);
  assert.notEqual(f.read()[0]?.questions[0]?.id, f.read()[1]?.questions[0]?.id);

  f.time(start + 10);
  const large = Array.from({ length: 10 }, () => desktop.ask("問".repeat(500), { detail: "詳".repeat(512) }));
  assert.equal(await desktop.publish(), true, "a set within the item cap can exceed the wire byte limit");
  assert.equal(desktop.problems.at(-1), "byte-limit");
  assert.equal(f.read()[0]?.refresh, "unknown");
  assert.equal(f.read()[0]?.questions[0]?.text, original.text);
  for (const question of large) desktop.inbox.dismiss(question.id);

  f.time(start + 15);
  for (let i = 0; i < 31; i++) desktop.ask("Bounded set");
  assert.equal(await desktop.publish(), true);
  assert.equal(f.read()[0]?.questions.length, 32);
  assert.equal(desktop.problems.at(-1), undefined);
  f.time(start + 16);
  desktop.ask("One over the question limit");
  assert.equal(await desktop.publish(), true, "the receiver acknowledges a failed observation");
  assert.equal(desktop.problems.at(-1), "question-limit");
  assert.equal(f.read()[0]?.refresh, "unknown");
  assert.equal(f.read()[0]?.questions[0]?.text, original.text);
  assert.equal(f.read()[0]?.expiresAt, start + 15 + day);

  f.time(start + 20);
  desktop.database.close();
  assert.equal(await desktop.publish(), true);
  assert.equal(desktop.problems.at(-1), undefined);
  assert.equal(f.read()[0]?.lastRead, start + 15);
  assert.equal(f.read()[0]?.questions.length, 32);
  laptop.deny();
  assert.equal(await laptop.publish(), false);
  assert.deepEqual(f.read().map(row => row.source), ["Desktop"]);
  f.time(start + 15 + day);
  assert.deepEqual(f.read(), []);
});

test("the local sender accepts exactly 24 KiB and diagnoses one excess UTF-8 byte", async t => {
  const f = workspaceFixture(t);
  const pc = f.pc("Desktop");
  pc.approve();
  const text = "問".repeat(460);
  const detail = "詳".repeat(512);
  for (let i = 0; i < 7; i++) pc.ask(text, { detail });
  const sizing = { action: "workspace-update", version: 1, scope: pc.scope, sentAt: start,
    result: { kind: "questions", readAt: start, questions: Array.from({ length: 8 }, (_, i) => ({
      id: "a".repeat(64), text, detail: i < 7 ? detail : "", deadline: null, askedAt: start, revision: 1, plan: "fixture", slice: "1a",
    })) } };
  const remaining = 24 * 1024 - Buffer.byteLength(JSON.stringify(sizing));
  const lastDetail = "詳".repeat(Math.floor(remaining / 3)) + "x".repeat(remaining % 3);
  assert.ok(lastDetail.length > 0 && lastDetail.length < 512);
  const last = pc.ask(text, { detail: lastDetail });
  assert.equal(await pc.publish(), true);
  assert.equal(f.read()[0]?.questions.length, 8);
  assert.equal(f.read()[0]?.refresh, "ok");
  assert.equal(pc.problems.at(-1), undefined);

  f.time(start + 1);
  pc.inbox.revise(pc.session, last.id, { detail: lastDetail + "x", reason: null });
  assert.equal(await pc.publish(), true);
  assert.equal(pc.problems.at(-1), "byte-limit");
  assert.equal(f.read()[0]?.refresh, "unknown");
  assert.equal(f.read()[0]?.lastRead, start);
});
