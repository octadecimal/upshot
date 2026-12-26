import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { randomUUID } from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { test, type TestContext } from "node:test";

import { openDatabase } from "../../server/database/index.ts";
import { openIdentity } from "../../server/identity/index.ts";
import { Inbox, type NewQuestion } from "../../server/inbox/index.ts";
import { openRegistry, runGitText } from "../../server/library/index.ts";
import {
  MachineStore, paths, peerId, publishOpenQuestions, Receiver, registeredProject, REPORT_CONSENT, Sender,
  type SnapshotApproval, SnapshotApprovals, type SnapshotAuthority,
} from "../../server/machines/index.ts";
import { ActionFeed } from "../../server/machines/action-feed.ts";
import { readActions } from "../../server/machines/open-questions.ts";
import { envelope, opening } from "../../server/machines/wire.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { CompanionChanges } from "../../server/receiver/changes.ts";
import { changePage } from "../../shared/companion-changes.ts";
import { type SnapshotScope, withoutActionCopies, WORKSPACE_VERSION } from "../../shared/receiver-workspace.ts";
import { type ActionRequest, isCurrentMemberBlocker } from "../../shared/human-action.ts";
import { newHome } from "./fixtures.ts";

const start = Date.parse("2026-12-21T00:00:00Z");
const day = 86_400_000;
const project = { id: "a".repeat(64), generation: randomUUID() };
const viewer = "fixture viewer";
const phone = "fixture phone";
const origin = "https://receiver.example.ts.net:8443";
type QuestionScope = Extract<SnapshotScope, { feed: "questions" }>;

function workspaceFixture(t: TestContext) {
  let clock = start;
  const now = () => clock;
  const approvals = new Map<string, SnapshotApproval>();
  const authority: SnapshotAuthority = {
    lookup: (peer, scope) => scope.feed !== "quota" ? approvals.get(peer + scope.grant) : undefined,
    forViewer: audience => [...approvals].flatMap(([key, approval]) => approval.scope.feed === "questions" && approval.viewers.has(audience)
      ? [{ peer: key.slice(0, -approval.scope.grant.length), scope: approval.scope }] : []),
  };
  const receiverHome = newHome();
  const receiverIdentity = openIdentity(openPrivateFolder(receiverHome, { create: true }));
  const receiverKey = receiverIdentity.publicKey;
  const receiverStore = new MachineStore(receiverHome);
  const receiverOwners = new SnapshotApprovals(receiverStore, "receive", { now });
  let receiver = new Receiver(receiverStore, receiverIdentity, now, undefined, () => clock - start, authority, receiverOwners);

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
    const offer = { id: randomUUID(), relationship: scope.relationship, disclosureVersion: 1,
      target: { feed: scope.feed, grant: scope.grant, project: scope.project, senderGeneration: scope.senderGeneration, receiverGeneration: scope.receiverGeneration } };
    const selection = { scope, viewers: [{ id: "1".repeat(64), name: "Viewer" }] };
    const snapshot = { offer, selection, confirmed: { selection, readAfter: 0 }, retained: [], retired: null };
    store.change(state => {
      state.peers.push({ ...peer, key: receiverKey, label: "Receiver", role: "send" });
      state.grants.push({ ...grant, peer: receiverKey });
      state.snapshots = { version: 1, rows: [{ ...snapshot, peer: receiverKey }] };
    });
    receiverStore.change(state => {
      state.peers.push({ ...peer, key, label: name, role: "receive" });
      state.grants.push({ ...grant, peer: key });
      state.receiverProjects = [{ ...binding, label: "Fixture", senders: state.peers.map(one => peerId(one.key)) }];
      state.snapshots ??= { version: 1, rows: [] };
      state.snapshots.rows.push({ ...snapshot, peer: key });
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
    const owners = new SnapshotApprovals(store, "send", { now });
    const published: { result: string; generation: string }[] = [];
    const scopes = [scope];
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
      negotiate: () => {
        const peer = store.read().peers[0];
        assert.ok(peer);
        return sender.syncWorkspaceDecisions(peer, [], owners);
      },
      actionFeed: new ActionFeed({
        store, authority: owners, inbox, now,
        sender: { actionsReady: peer => sender.actionsReady(peer), publishActions: async (...args) => {
          const receipts = await sender.publishActions(...args);
          published.push(...receipts ?? []);
          return receipts;
        } },
      }, () => clock - start),
      store,
      published,
      abandonActionOpening: async () => {
        const peer = store.read().peers[0];
        assert.ok(peer);
        let checks = 0;
        return sender.publishActions(peer, { action: "human-actions", version: 1, sentAt: now(),
          observations: [readActions(scope, { store, authority: localAuthority, inbox, now })] }, () => checks++ === 0);
      },
      extraScopes: (count: number) => {
        const additions = Array.from({ length: count }, () => ({ ...scope, grant: randomUUID(), generation: randomUUID() }));
        for (const [machine, counterpart] of [[store, receiverKey], [receiverStore, key]] as const) {
          machine.change(state => {
            for (const item of additions) {
              state.grants.push({ ...grant, id: item.grant, peer: counterpart });
              const selected = { ...selection, scope: item };
              state.snapshots?.rows.push({ ...snapshot, peer: counterpart,
                offer: { ...offer, id: randomUUID(), target: { ...offer.target, grant: item.grant } },
                selection: selected, confirmed: { selection: selected, readAfter: 0 } });
            }
          });
        }
        scopes.push(...additions);
      },
      revokeOriginal: () => {
        for (const machine of [store, receiverStore]) machine.change(state => {
          const original = state.grants.find(row => row.id === scope.grant);
          assert.ok(original);
          original.revoked = true;
        });
        approvals.delete(key + scope.grant);
      },
      actionRead: () => readActions(scope, { store, authority: localAuthority, inbox, now }),
      actionSend: async (observation = readActions(scope, { store, authority: localAuthority, inbox, now })) => {
        const peer = store.read().peers[0];
        assert.ok(peer);
        const [receipt] = await sender.publishActions(peer, { action: "human-actions", version: 1, sentAt: now(), observations: [observation] }, () => true) ?? [];
        if (receipt?.transfers) inbox.recordTransfers(local.id, receipt.transfers);
        return receipt?.result === "accepted";
      },
      approve: (readAfter = now()) => {
        approved = { scope, readAfter, viewers: new Set([viewer]) };
        for (const item of scopes) approvals.set(key + item.grant, { ...approved, scope: item, viewers: new Set([viewer, phone]) });
      },
      deny: () => { approved = undefined; for (const item of scopes) approvals.delete(key + item.grant); },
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
    actions: (who = viewer) => receiver.workspace(who, true, true),
    changeLanes: (who: string) => receiver.companionActionLanes(new Set([who]), receiverStore.read()).get(who) ?? [],
    restart: () => { receiver = new Receiver(receiverStore, receiverIdentity, now, undefined, () => clock - start, authority, receiverOwners); },
  };
}

test("steady open-question workspace publications start zero synchronous Git commands", async t => {
  const fixture = workspaceFixture(t);
  const pc = fixture.pc("Laptop");
  pc.approve();
  pc.ask("Verify offline maps");
  assert.equal(await pc.publish(), true);
  const git = t.mock.method(childProcess, "execFileSync");
  syncBuiltinESMExports();
  t.after(() => { git.mock.restore(); syncBuiltinESMExports(); });
  for (let round = 1; round <= 3; round++) {
    fixture.time(start + round * 5_000);
    assert.equal(await pc.publish(), true);
  }
  assert.equal(git.mock.calls.filter(call => call.arguments[0] === "git").length, 0);
});

const needsTest: ActionRequest = {
  actor: "member", kind: "test", revision: "fixture-a", reason: "Verify offline maps",
  unlocks: "Merge the tested changes", slices: ["fixture/1a", "fixture/2"], blocks: true,
};

test("confirmed inbox transitions enter only the approved catch-up audience", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  desktop.approve();
  assert.ok(await desktop.negotiate());
  const history = new CompanionChanges();
  const sample = (at: number) => {
    for (const who of [viewer, phone, "unknown viewer"]) history.sample(who, f.changeLanes(who), at);
  };
  const changes = (cursor: string | null) => changePage.parse(history.read(viewer, project.id, cursor));
  sample(start);
  const baseline = changes(null).cursor;
  f.time(start + 1);
  const question = desktop.ask("Private test question for synthetic fixture", { actionRequest: needsTest });
  const initialAction = desktop.actionRead();
  assert.equal(initialAction.result.kind, "full");
  assert.equal(initialAction.result.rows.length, 1);
  assert.ok(await desktop.actionSend(initialAction));
  assert.equal(f.actions().actions?.length, 1);
  assert.deepEqual(f.changeLanes(viewer)[0]?.facts.map(fact => fact.kind === "action" && [fact.state, fact.at]), [["request", start + 1]]);
  sample(start + 1);
  assert.deepEqual(changes(baseline).rows.map(row => row.kind), ["request"]);
  f.time(start + 2);
  assert.ok(await desktop.actionSend({ ...desktop.actionRead(), result: { kind: "failed" } }));
  sample(start + 2);
  assert.equal(changes(baseline).partial, true);
  assert.equal(changes(baseline).gap, false);
  f.time(start + 3);
  desktop.inbox.send({ id: randomUUID(), target: { kind: "question", questionId: question.id, revision: 1 },
    body: { option: null, note: "Private reply text" } }, { kind: "pc" }, () => "version-gone");
  assert.ok(await desktop.actionSend());
  sample(start + 3);
  f.time(start + 4);
  desktop.inbox.take(desktop.session, null);
  assert.ok(await desktop.actionSend());
  sample(start + 4);
  f.time(start + 5);
  desktop.inbox.acknowledgeAction(desktop.session, question.id, 1, "resumed");
  assert.ok(await desktop.actionSend());
  sample(start + 5);
  assert.deepEqual(changes(baseline).rows.map(row => row.kind), ["request", "answered", "picked-up", "resumed"]);
  assert.doesNotMatch(JSON.stringify(changes(baseline)), /Private|fixture-a|Verify offline maps/);
  assert.equal(history.read("unknown viewer", project.id, baseline), null);
  desktop.deny();
  sample(start + 6);
  assert.equal(history.read(viewer, project.id, baseline), null);
});

test("shares explicit actions with paired viewers and fences reply, revision, and transfer races", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  const laptop = f.pc("Laptop");
  desktop.approve();
  laptop.approve();
  for (const pc of [desktop, laptop]) assert.ok(await pc.negotiate());
  const chat = desktop.ask("Can you test this revision?", { actionRequest: needsTest, answerIn: "chat" });
  const ordinary = desktop.ask("An ordinary question");
  const reviewer = desktop.ask("Review the test", { actionRequest: { ...needsTest, actor: "reviewer" } });
  const answer = desktop.ask("Choose a default", { actionRequest: { ...needsTest, kind: "decision" } });
  assert.ok(await desktop.publish());
  await desktop.actionFeed.poll();
  assert.deepEqual(f.actions().actions?.map(row => row.request.actor).sort(), ["member", "member", "reviewer"]);
  assert.deepEqual(f.actions(phone).actions, f.actions().actions);
  assert.equal(f.actions().actions?.filter(row => isCurrentMemberBlocker(row, start)).length, 2);
  assert.equal(f.actions().actions?.filter(row => row.request.slices.length === 2).length, 3);
  assert.equal(f.actions("unknown viewer").actions, undefined);
  assert.equal(f.read()[0]?.questions.length, 4, "the legacy snapshot still contains all open questions");
  assert.deepEqual(withoutActionCopies(f.actions()).flatMap(row => row.kind === "questions" ?
    row.questions.map(question => question.text) : []), [ordinary.text]);
  const original = desktop.actionRead();

  f.time(start + 1);
  const revise = desktop.inbox.revise(desktop.session, chat.id, {
    reason: "New revision", actionRequest: { ...needsTest, kind: "approval", revision: "fixture-b" },
  }, 1);
  assert.equal(revise.revision, 2);
  assert.throws(() => desktop.inbox.withdraw(desktop.session, chat.id, "answered-in-chat", 1));
  const send = () => desktop.inbox.send({ id: randomUUID(), target: { kind: "question", questionId: answer.id, revision: 1 },
    body: { option: null, note: "Use the default" } }, { kind: "pc" }, () => "version-gone");
  send();
  assert.throws(send);
  desktop.inbox.dismiss(reviewer.id);
  assert.ok(await desktop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === answer.action?.identity.handle)?.state, "answered");
  assert.equal(f.actions().actions?.find(row => row.id === reviewer.action?.identity.handle)?.state, "dismissed");
  assert.equal(await desktop.actionSend(original), false);

  f.time(start + 2);
  desktop.inbox.take(desktop.session, null);
  assert.ok(await desktop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === answer.action?.identity.handle)?.state, "picked-up");
  f.time(start + 3);
  desktop.inbox.acknowledgeAction(desktop.session, answer.id, 1, "resumed");
  const previousOwner = desktop.actionRead();
  const handoff = desktop.inbox.handoff(desktop.session, chat.id, 2, laptop.scope.relationship);
  const next = laptop.ask(chat.text, { actionRequest: revise.action?.request, handoff, answerIn: "chat" });
  assert.ok(await laptop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === next.action?.identity.handle)?.source, "Desktop",
    "the new owner must wait for the old owner's transfer");
  assert.ok(await desktop.actionSend());
  assert.equal(desktop.inbox.openChatMarkers(desktop.session)[0]?.id, chat.id, "an offer keeps the originating question until adoption");
  f.time(start + 4);
  assert.ok(await laptop.actionSend());
  const moved = f.actions().actions?.filter(row => row.id === next.action?.identity.handle);
  assert.deepEqual(moved?.map(row => [row.source, row.revision, row.request.revision]), [["Laptop", 2, "fixture-b"]]);
  assert.equal(f.actions().actions?.find(row => row.id === answer.action?.identity.handle)?.state, "resumed");
  f.time(start + 5);
  assert.ok(await desktop.actionSend({ ...previousOwner, readAt: start + 5 }));
  assert.equal(desktop.inbox.openChatMarkers(desktop.session).some(row => row.id === chat.id), false);
  assert.equal(f.actions().actions?.find(row => row.id === next.action?.identity.handle)?.source, "Laptop");

  f.restart();
  f.time(start + 6);
  assert.ok(await desktop.negotiate());
  assert.ok(await laptop.negotiate());
  assert.ok(await desktop.actionSend({ ...previousOwner, readAt: start + 6 }));
  assert.equal(f.actions().actions?.some(row => row.id === next.action?.identity.handle), false, "former epoch cannot revive after restart");
  assert.ok(await laptop.actionSend());
  f.time(start + 7);
  assert.ok(await laptop.actionSend({ scope: laptop.scope, readAt: start + 7, result: { kind: "failed" } }));
  assert.equal(f.actions().actions?.find(row => row.id === next.action?.identity.handle)?.confirmedUntil, 0);
  f.time(start + 8);
  laptop.inbox.withdraw(laptop.session, next.id, "answered-in-chat", 2);
  assert.ok(await laptop.actionSend());
  assert.equal(f.actions(phone).actions?.find(row => row.id === next.action?.identity.handle)?.state, "answered");
  f.time(start + 9);
  laptop.inbox.acknowledgeAction(laptop.session, next.id, 2, "picked-up");
  assert.ok(await laptop.actionSend());
  assert.equal(f.actions(phone).actions?.find(row => row.id === next.action?.identity.handle)?.state, "picked-up");
  f.time(start + 60_010);
  assert.equal(f.actions(phone).actions?.some(row => isCurrentMemberBlocker(row, f.actions(phone).now)), false);
  laptop.deny();
  assert.equal(f.actions().actions?.some(row => row.id === next.action?.identity.handle) ?? false, false);
});

test("two paired sources renew 32 approved scopes from the inbox alongside a parked snapshot feed", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  const laptop = f.pc("Laptop");
  for (const pc of [desktop, laptop]) {
    pc.extraScopes(15);
    pc.approve();
    assert.ok(await pc.negotiate());
    pc.ask("Check this source's offline route", { actionRequest: needsTest });
  }
  const parked = desktop.blockNextSend();
  await parked.parked;
  await Promise.all([desktop.actionFeed.poll(), laptop.actionFeed.poll()]);
  for (const pc of [desktop, laptop]) {
    assert.equal(pc.published.filter(row => row.result === "accepted").length, 16);
  }
  assert.equal(f.actions(phone).actions?.length, 2);
  parked.release();
  assert.ok(await parked.sent);
  f.time(start + 20_000);
  await Promise.all([desktop.actionFeed.poll(), laptop.actionFeed.poll()]);
  assert.equal(f.actions(phone).actions?.filter(row => row.confirmedUntil === start + 80_000).length, 2);
});

test("an invalid transfer keeps the question and repeated handoffs accept newer revisions", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  const laptop = f.pc("Laptop");
  for (const pc of [desktop, laptop]) {
    pc.approve();
    assert.ok(await pc.negotiate());
  }
  const request = desktop.ask("Test on two PCs", { actionRequest: needsTest });
  const other = desktop.ask("Keep this unrelated test", { actionRequest: needsTest });
  assert.ok(await desktop.actionSend());
  f.time(start + 1);
  desktop.inbox.handoff(desktop.session, request.id, 1, randomUUID());
  assert.ok(await desktop.actionSend());
  const kept = desktop.inbox.section().questions.find(row => row.id === request.id);
  assert.equal(kept?.state, "open");
  assert.equal(kept.action?.transfer, undefined);

  f.time(start + 2);
  desktop.inbox.send({ id: randomUUID(), target: { kind: "question", questionId: request.id, revision: 1 },
    body: { option: null, note: "Tested this one" } }, { kind: "pc" }, () => "version-gone");
  assert.ok(await desktop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === request.action?.identity.handle)?.state, "answered");
  f.time(start + 3);
  const update = desktop.inbox.revise(desktop.session, request.id, {
    reason: null, actionRequest: { ...needsTest, revision: "fixture-middle" },
  }, 1);
  const offer = desktop.inbox.handoff(desktop.session, request.id, update.revision, laptop.scope.relationship);
  const adopted = laptop.ask(request.text, { actionRequest: update.action?.request, handoff: offer });
  const revised = laptop.inbox.revise(laptop.session, adopted.id, { reason: null, actionRequest: { ...needsTest, revision: "fixture-laptop" } }, 2);
  assert.ok(await desktop.actionSend());
  f.time(start + 4);
  assert.ok(await laptop.actionSend());
  assert.ok(await desktop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === request.action?.identity.handle)?.request.revision, "fixture-laptop");

  f.time(start + 5);
  const returning = laptop.inbox.handoff(laptop.session, adopted.id, revised.revision, desktop.scope.relationship);
  assert.ok(await laptop.actionSend());
  desktop.ask(request.text, { actionRequest: { ...needsTest, revision: "fixture-laptop" }, handoff: returning });
  f.time(start + 6);
  assert.ok(await desktop.actionSend());
  assert.ok(await laptop.actionSend());
  const view = f.actions();
  assert.equal(view.actions?.find(row => row.id === request.action?.identity.handle)?.source, "Desktop");
  assert.equal(view.actions.find(row => row.id === other.action?.identity.handle)?.state, "open");
  assert.equal(view.actionGaps, undefined);
});

test("an abandoned opening yields to a real withdrawal and re-sharing keeps open actions", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  desktop.approve();
  assert.ok(await desktop.negotiate());
  const one = desktop.ask("Test the next change", { actionRequest: needsTest, answerIn: "chat" });
  const two = desktop.ask("Test in the other mode", { actionRequest: needsTest });
  assert.ok(await desktop.actionSend());
  f.time(start + 1);
  assert.equal(await desktop.abandonActionOpening(), undefined);
  desktop.inbox.withdraw(desktop.session, one.id, "withdrawn", 1);
  assert.ok(await desktop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === one.action?.identity.handle)?.state, "withdrawn");
  f.time(start + 2);
  desktop.extraScopes(1);
  desktop.approve();
  desktop.revokeOriginal();
  assert.equal(f.actions().actions, undefined);
  assert.equal(await desktop.actionSend(), false);
  await desktop.actionFeed.poll();
  assert.equal(f.actions().actions?.find(row => row.id === two.action?.identity.handle)?.state, "open");
});

test("cancelling or dismissing a pending transfer cannot activate a retired destination question", async t => {
  const f = workspaceFixture(t);
  const desktop = f.pc("Desktop");
  const laptop = f.pc("Laptop");
  for (const pc of [desktop, laptop]) {
    pc.approve();
    assert.ok(await pc.negotiate());
  }
  const original = desktop.ask("Test this route before merging", { actionRequest: needsTest });
  const dismissed = desktop.ask("Test this baseline", { actionRequest: needsTest });
  assert.ok(await desktop.actionSend());
  f.time(start + 1);
  const offer = desktop.inbox.handoff(desktop.session, original.id, 1, laptop.scope.relationship);
  const staged = laptop.ask(original.text, { actionRequest: needsTest, handoff: offer });
  const other = desktop.inbox.handoff(desktop.session, dismissed.id, 1, laptop.scope.relationship);
  laptop.ask(dismissed.text, { actionRequest: needsTest, handoff: other });
  assert.ok(await desktop.actionSend());
  f.time(start + 2);
  desktop.inbox.handoff(desktop.session, original.id, 1, null);
  desktop.inbox.dismiss(dismissed.id);
  assert.ok(await desktop.actionSend());
  laptop.inbox.withdraw(laptop.session, staged.id, "withdrawn", 1);
  assert.ok(await laptop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === original.action?.identity.handle)?.source, "Desktop");
  assert.equal(f.actions().actions?.find(row => row.id === dismissed.action?.identity.handle)?.state, "dismissed");
  assert.equal(f.actions().actionGaps, undefined);

  f.time(start + 3);
  const replacement = desktop.inbox.handoff(desktop.session, original.id, 1, laptop.scope.relationship);
  assert.notEqual(replacement.offer, offer.offer);
  assert.ok(await desktop.actionSend());
  assert.ok(await laptop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === original.action?.identity.handle)?.source, "Desktop");
  f.time(start + 4);
  laptop.ask(original.text, { actionRequest: needsTest, handoff: replacement });
  assert.ok(await laptop.actionSend());
  assert.equal(f.actions().actions?.find(row => row.id === original.action?.identity.handle)?.source, "Laptop");
});

test("large closed sets cannot hide an open action or make unchanged scopes resend repeatedly", async t => {
  const f = workspaceFixture(t);
  const pc = f.pc("Desktop");
  pc.extraScopes(1);
  pc.approve();
  assert.ok(await pc.negotiate());
  for (let index = 0; index < 33; index++) {
    const closed = pc.ask("済".repeat(450), { actionRequest: needsTest });
    pc.inbox.withdraw(pc.session, closed.id, "withdrawn", 1);
  }
  const open = pc.ask("An open blocker", { actionRequest: needsTest });
  await pc.actionFeed.poll();
  f.time(start + 250);
  await pc.actionFeed.poll();
  assert.equal(f.actions().actions?.find(row => row.id === open.action?.identity.handle)?.state, "open");
  const sent = pc.published.length;
  for (let tick = 2; tick < 40; tick++) {
    f.time(start + tick * 250);
    pc.actionFeed.changed();
    await pc.actionFeed.poll();
  }
  assert.equal(pc.published.length, sent);
});

test("32 question scopes fit a renewal batch while changes and lost sends rotate fairly", async t => {
  const f = workspaceFixture(t);
  const pc = f.pc("Desktop");
  const peer = pc.store.read().peers[0];
  assert.ok(peer);
  const scopes = Array.from({ length: 32 }, () => ({
    ...pc.scope, generation: randomUUID(), grant: randomUUID(),
  }));
  const changes = scopes.map(scope => {
    const offer = { id: randomUUID(), relationship: scope.relationship, disclosureVersion: 1 as const,
      target: { feed: scope.feed, grant: scope.grant, project: scope.project, senderGeneration: scope.senderGeneration, receiverGeneration: scope.receiverGeneration } };
    return { offer, selection: { scope, viewers: [] }, confirmed: true, retired: false, withdrawal: null, readAfter: 0 };
  });
  const inbox = { actionsFor: () => [], recordTransfers: () => undefined };
  let clock = start;
  let version = 0;
  let missing = true;
  let reject: string | undefined;
  const sent: { at: number; scopes: string[]; renewed: number }[] = [];
  const observed = new Map<string, number>();
  const source = new ActionFeed({
    store: pc.store, inbox, now: () => clock,
    authority: { changesFor: () => changes, actionApproval: (_, scope) => ({ scope, readAfter: 0, viewers: new Set([viewer]) }) },
    sender: { actionsReady: () => true, publishActions: (_, message, ready) => {
      assert.ok(ready());
      assert.ok(Buffer.byteLength(JSON.stringify(message)) <= 24 * 1024);
      sent.push({ at: clock, scopes: message.observations.map(row => row.scope.grant),
        renewed: message.observations.filter(row => row.result.kind === "renew").length });
      if (missing) {
        missing = false;
        return Promise.resolve(undefined);
      }
      return Promise.resolve(message.observations.map(row => {
        if (row.scope.grant === reject) {
          reject = undefined;
          return { generation: row.scope.generation, result: "denied" as const };
        }
        observed.set(row.scope.grant, row.readAt);
        return { generation: row.scope.generation, result: "accepted" as const };
      }));
    } },
  }, () => clock - start, scope => ({
    scope, readAt: clock, result: { kind: "full", gap: false, rows: [{
      handle: scope.generation, epoch: 1, askedAt: new Date(start).toISOString(),
      revision: version + 1, state: "open", text: "Verify after opening the example.",
      legacyId: "a".repeat(64), replyIn: "chat", request: needsTest,
    }] },
  }));
  await source.poll();
  for (let attempt = 0; attempt < 12 && observed.size < 32; attempt++) {
    clock += 250;
    await source.poll();
  }
  assert.equal(observed.size, 32);
  assert.ok(clock - start <= 3_000);
  const affected = scopes[0]?.grant;
  assert.ok(affected);
  reject = affected;
  clock += 20_000;
  await source.poll();
  assert.equal(sent.at(-1)?.renewed, 32);
  clock += 2_000;
  await source.poll();
  assert.deepEqual(sent.at(-1)?.scopes, [affected]);
  for (let edit = 0; edit < 300; edit++) {
    clock += 100;
    version++;
    source.changed();
    await source.poll();
  }
  assert.ok(sent.every(({ at }) => sent.filter(row => row.at > at - 60_000 && row.at <= at).length <= 120));
  assert.ok([...observed.values()].every(at => clock - at < 60_000));
  await source.close();
});

test("only fresh affirmative reads renew an unchanged open request", async t => {
  const f = workspaceFixture(t);
  const pc = f.pc("Desktop");
  pc.approve();
  assert.ok(await pc.negotiate());
  const asked = pc.ask("Can you test offline maps?", { actionRequest: needsTest, answerIn: "chat" });
  const olderFeed = pc.blockNextSend();
  await olderFeed.parked;
  await pc.actionFeed.poll();
  assert.equal(f.actions(phone).actions?.[0]?.confirmedUntil, start + 60_000);
  olderFeed.release();
  assert.ok(await olderFeed.sent);

  f.time(start + 20_000);
  await pc.actionFeed.poll();
  assert.equal(f.actions(phone).actions?.[0]?.confirmedUntil, start + 80_000);
  f.time(start + 80_001);
  const saved = f.actions(phone);
  assert.equal(saved.actions?.[0]?.state, "open");
  assert.equal(saved.actions.filter(row => isCurrentMemberBlocker(row, saved.now)).length, 0);
  assert.deepEqual(saved.actionGaps, [pc.scope.project]);

  f.time(start + 80_002);
  assert.ok(await pc.actionSend({ scope: pc.scope, readAt: start + 80_002, result: { kind: "full", rows: [], gap: true } }));
  assert.equal(f.actions(phone).actions?.[0]?.confirmedUntil, 0, "an overload retains unresolved evidence without renewing it");
  assert.equal(f.actions(phone).actions?.[0]?.expiresAt, start + 20_000 + 86_400_000);
  f.time(start + 80_003);
  pc.inbox.withdraw(pc.session, asked.id, "withdrawn", 1);
  assert.ok(await pc.actionSend());
  assert.equal(f.actions(phone).actions?.[0]?.state, "withdrawn");
});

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
