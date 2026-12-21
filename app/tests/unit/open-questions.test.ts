import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { openDatabase } from "../../server/database/index.ts";
import { openIdentity } from "../../server/identity/index.ts";
import { Inbox, type NewQuestion } from "../../server/inbox/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import {
  MachineStore, publishOpenQuestions, registeredProject, REPORT_CONSENT, type SnapshotApproval, type SnapshotAuthority,
} from "../../server/machines/index.ts";
import { ReceiverWorkspace } from "../../server/machines/workspace.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import type { SnapshotScope } from "../../shared/receiver-workspace.ts";
import { newHome } from "./fixtures.ts";

const start = Date.parse("2026-12-21T00:00:00Z");
const day = 86_400_000;
const project = { id: "a".repeat(64), generation: randomUUID() };
const viewer = "fixture viewer";
type QuestionScope = Extract<SnapshotScope, { feed: "questions" }>;

function workspaceFixture(t: TestContext) {
  let clock = start;
  const now = () => clock;
  const labels = new Map<string, string>();
  const approvals = new Map<string, SnapshotApproval>();
  const authority: SnapshotAuthority = { lookup: peer => approvals.get(peer) };
  const receiver = new ReceiverWorkspace(now, () => clock - start, authority);
  const receiverHome = openPrivateFolder(newHome(), { create: true });
  const receiverKey = openIdentity(receiverHome).publicKey;
  const source = (peer: string) => labels.get(peer);

  function pc(name: string) {
    const home = newHome();
    const folder = openPrivateFolder(home, { create: true });
    const key = openIdentity(folder).publicKey;
    labels.set(key, name);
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
    store.change(state => {
      state.peers.push({ key: receiverKey, origin: "https://receiver.example.ts.net:8443", label: "Receiver",
        role: "send", relationship: scope.relationship, revoked: false, notify: false });
      state.grants.push({ id: scope.grant, peer: receiverKey, sender: local, receiver: { ...project, fingerprint: local.fingerprint },
        approval: randomUUID(), consentVersion: REPORT_CONSENT, revoked: false, notify: false });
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
    const sender = { publishWorkspace: (input: unknown) => Promise.resolve(receiver.accept(key, input, source)) };
    let readDuration = 0;
    let sendLag = 0;
    let observed = false;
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
      inbox, session, database, ask, scope, reads,
      approve: () => {
        approved = { scope, readAfter: now(), viewers: new Set([viewer]) };
        approvals.set(key, approved);
      },
      deny: () => { approved = undefined; approvals.delete(key); },
      delays: (read: number, send: number) => { readDuration = read; sendLag = send; },
      publish: (requested = scope) => publishOpenQuestions(requested, {
        store, authority: localAuthority, inbox: read, sender, now: sourceClock,
      }),
    };
  }

  return {
    pc, time: (at: number) => { clock = at; },
    read: (who = viewer) => receiver.view(who, source).snapshots.filter(row => row.kind === "questions"),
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
  assert.equal(f.read()[0]?.refresh, "unknown");
  assert.equal(f.read()[0]?.questions[0]?.text, original.text);
  for (const question of large) desktop.inbox.dismiss(question.id);

  f.time(start + 15);
  for (let i = 0; i < 32; i++) desktop.ask("Oversized set");
  assert.equal(await desktop.publish(), true, "the receiver acknowledges a failed observation");
  assert.equal(f.read()[0]?.refresh, "unknown");
  assert.equal(f.read()[0]?.questions[0]?.text, original.text);
  assert.equal(f.read()[0]?.expiresAt, start + day);

  f.time(start + 20);
  desktop.database.close();
  assert.equal(await desktop.publish(), true);
  assert.equal(f.read()[0]?.lastRead, start);
  assert.equal(f.read()[0]?.questions.length, 1);
  laptop.deny();
  assert.equal(await laptop.publish(), false);
  assert.deepEqual(f.read().map(row => row.source), ["Desktop"]);
  f.time(start + day);
  assert.deepEqual(f.read(), []);
});
