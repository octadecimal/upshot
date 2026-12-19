import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { editRequestSchema, hasNoResult, replySchema, sendRequestSchema } from "../../shared/inbox.ts";
import { ATLAS, commentOn, copyWith, DAY, GROVE, HOUR, inPlace, type OpenInbox, openInboxIn, PC, QUESTION, refusal, replyTo, START } from "./inbox-fixture.ts";

const PHONE = { kind: "device", name: "Pocket phone" } as const;
const at = (time: number) => new Date(time).toISOString();
const stateOf = ({ inbox }: OpenInbox, id: string) => {
  const { questions, replies } = inbox.section();
  return [...questions, ...replies].find((one) => one.id === id)?.state;
};
const replyOf = ({ inbox }: OpenInbox, id: string) => inbox.section().replies.find((one) => one.id === id);

test("a question goes from asked to answered, and its reply from waiting to done", () => {
  const open = openInboxIn();
  const { inbox, clock } = open;
  const agent = open.session("codex");
  const question = inbox.ask(agent, QUESTION);
  assert.deepEqual(inbox.section(), {
    questions: [{ ...QUESTION, id: question.id, provider: "codex", revision: 1, previous: null, askedAt: at(START), state: "open" }], replies: [], readPlans: [],
  });
  assert.deepEqual(inbox.take(agent, null), { replies: [], comments: [], dismissed: [] });

  clock.now += HOUR;
  const request = replyTo(question, { option: "b", note: "Show it in Recently deleted." });
  const waiting = inbox.send(request, PHONE, inPlace);
  assert.deepEqual(waiting, {
    ...request, optionLabel: "Keep the delete", version: 1, state: "waiting", from: PHONE, delivery: "checkpoint", sentAt: at(START + HOUR), pickedUpAt: null, pickedUpBy: null, doneAt: null, outdatedAt: null, result: null,
  });
  assert.equal(stateOf(open, question.id), "open");

  clock.now += HOUR;
  const { replies: [taken] } = inbox.take(agent, null);
  assert.deepEqual(taken?.reply, { ...waiting, state: "picked-up", pickedUpAt: at(START + 2 * HOUR), pickedUpBy: "codex" });
  assert.deepEqual(taken.question, { ...question, state: "answered", closedAt: at(START + 2 * HOUR) });
  assert.deepEqual(inbox.take(agent, null).replies, [], "nothing is handed out twice");

  clock.now += HOUR;
  const done = inbox.finish(agent, request.id, "Kept the delete.");
  assert.deepEqual(done, { ...taken.reply, state: "done", doneAt: at(START + 3 * HOUR), result: "Kept the delete." });
  assert.deepEqual(inbox.section().replies, [done]);
});

test("sending twice saves once, also after the reply was picked up", () => {
  const open = openInboxIn();
  const agent = open.session();
  const request = replyTo(open.inbox.ask(agent, QUESTION));
  const first = open.inbox.send(request, PC, inPlace);
  assert.deepEqual(open.inbox.send(request, PC, inPlace), first);
  open.inbox.take(agent, null);
  assert.equal(open.inbox.send(request, PC, inPlace).state, "picked-up");
  assert.equal(open.inbox.section().replies.length, 1);
  const other = replyTo(open.inbox.ask(agent, QUESTION));
  assert.throws(() => open.inbox.send({ ...other, id: request.id }, PC, inPlace), refusal("conflict", "edited"), "the ID belongs to another target");
});

test("an edit names the version that it saw, and may be sent again", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const agent = open.session();
  const { id } = inbox.send(replyTo(inbox.ask(agent, QUESTION)), PC, inPlace);
  const body = { option: "b", note: null };
  const edited = inbox.edit({ id, version: 1, body }, PHONE);
  assert.deepEqual([edited.version, edited.body, edited.from, edited.sentAt], [2, body, PHONE, at(START)]);
  assert.deepEqual(inbox.edit({ id, version: 1, body }, PHONE), edited, "a repeated edit");
  assert.throws(() => inbox.edit({ id, version: 1, body: { option: "a", note: null } }, PC), refusal("conflict", "edited"));
  assert.throws(() => inbox.edit({ id, version: 2, body: { option: "z", note: null } }, PC), refusal("invalid", "invalid-body"));
  assert.throws(() => inbox.edit({ id: randomUUID(), version: 1, body }, PC), refusal("not-found", "not-found"));
  inbox.take(agent, null);
  assert.throws(() => inbox.edit({ id, version: 2, body: { option: "a", note: null } }, PC), (error: unknown) => {
    assert.match(String(error), /Claude already picked this up/);
    return refusal("conflict", "picked-up")(error);
  });
  assert.deepEqual(replyOf(open, id)?.body, body);
  inbox.finish(agent, id, "Done.");
  assert.throws(() => inbox.edit({ id, version: 2, body: { option: "a", note: null } }, PC), refusal("conflict", "finished"));
});

test("a reply must fit its question", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const agent = open.session();
  const question = inbox.ask(agent, { ...QUESTION, allowText: false });
  const send = (request: ReturnType<typeof replyTo>) => () => inbox.send(request, PC, inPlace);
  assert.throws(send(replyTo(question, { option: "z", note: null })), refusal("invalid", "invalid-body"));
  assert.throws(send(replyTo(question, { option: "a", note: "More" })), refusal("invalid", "invalid-body"));
  assert.throws(send(replyTo({ ...question, revision: 2 })), refusal("conflict", "question-changed"));
  assert.throws(send(replyTo({ ...question, id: randomUUID() })), refusal("not-found", "not-found"));
  const inChat = inbox.ask(agent, { ...QUESTION, answerIn: "chat" });
  assert.throws(send(replyTo(inChat)), refusal("not-allowed", "chat-only"));
  inbox.send(replyTo(question), PC, inPlace);
  assert.throws(send(replyTo(question)), refusal("conflict", "already-replied"));
  inbox.take(agent, null);
  assert.throws(send(replyTo(question)), refusal("conflict", "question-closed"));
  assert.throws(() => inbox.send({ ...commentOn("One"), body: { option: "a", note: null } }, PC, inPlace), refusal("invalid", "invalid-body"));
});

test("a revision raises the number, keeps the text before it, and outdates a waiting reply", () => {
  const open = openInboxIn();
  const { inbox, clock } = open;
  const agent = open.session();
  const question = inbox.ask(agent, QUESTION);
  const { id } = inbox.send(replyTo(question), PC, inPlace);
  assert.equal(inbox.revise(agent, question.id, { text: QUESTION.text, reason: "Nothing new" }).revision, 1, "the same words are no revision");
  assert.equal(stateOf(open, id), "waiting");
  clock.now += HOUR;
  const revised = inbox.revise(agent, question.id, { detail: null, text: "Which change wins, also for photos?", reason: "Photos too" });
  assert.deepEqual(revised, {
    ...question, text: "Which change wins, also for photos?", detail: null, revision: 2, previous: { text: QUESTION.text, reason: "Photos too", changedAt: at(START + HOUR) },
  });
  assert.deepEqual([replyOf(open, id)?.state, replyOf(open, id)?.outdatedBecause, replyOf(open, id)?.outdatedAt], ["outdated", "question-changed", at(START + HOUR)]);
  assert.throws(() => inbox.edit({ id, version: 1, body: { option: "b", note: null } }, PC), refusal("conflict", "outdated"));
  assert.deepEqual(inbox.take(agent, null).replies, []);
  inbox.send(replyTo(revised), PC, inPlace);
  assert.equal(inbox.take(agent, null).replies.length, 1);
  assert.throws(() => inbox.revise(agent, question.id, { text: "Too late", reason: null }), refusal("conflict", "picked-up"));
});

test("a reply keeps the label of its option, also after the question has other options", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const agent = open.session();
  const question = inbox.ask(agent, QUESTION);
  const request = replyTo(question, { option: "a", note: null });
  const edit = (version: number, option: string | null) => inbox.edit({ id: request.id, version, body: { option, note: "Why" } }, PC);
  assert.equal(inbox.send(request, PC, inPlace).optionLabel, "Keep the edit");
  assert.equal(edit(1, "b").optionLabel, "Keep the delete");
  assert.equal("optionLabel" in edit(2, null), false);
  assert.equal(edit(3, "a").optionLabel, "Keep the edit");
  inbox.revise(agent, question.id, { options: [{ id: "a", label: "Ask the person", effect: null, suggested: false }], reason: null });
  assert.deepEqual([replyOf(open, request.id)?.state, replyOf(open, request.id)?.optionLabel], ["outdated", "Keep the edit"]);

  const comment = commentOn("The goal");
  assert.equal("optionLabel" in inbox.send(comment, PC, inPlace), false);
  assert.equal("optionLabel" in inbox.edit({ id: comment.id, version: 1, body: { option: null, note: "More" } }, PC), false);
});

test("a page cannot name the label, and a reply from before the label still reads", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const request = replyTo(inbox.ask(open.session(), QUESTION));
  assert.equal(sendRequestSchema.safeParse(request).success, true);
  assert.equal(sendRequestSchema.safeParse({ ...request, optionLabel: "Merge it" }).success, false);
  assert.equal(editRequestSchema.safeParse({ id: request.id, version: 1, body: request.body, optionLabel: "Merge it" }).success, false);
  const saved = inbox.send(request, PC, inPlace);
  open.database.write("inbox", (sql) => { sql.prepare("UPDATE inbox_replies SET record = json_remove(record, '$.optionLabel') WHERE id = ?").run(saved.id); });
  const older = replyOf(open, saved.id);
  assert.ok(older !== undefined && !("optionLabel" in older));
  assert.deepEqual(replySchema.parse(older), older);
});

test("a question that is withdrawn says why its waiting reply was not used", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const agent = open.session();
  for (const because of ["withdrawn", "answered-in-chat"] as const) {
    const question = inbox.ask(agent, QUESTION);
    const { id } = inbox.send(replyTo(question), PC, inPlace);
    assert.equal(inbox.withdraw(agent, question.id, because).state, "withdrawn");
    assert.deepEqual([replyOf(open, id)?.state, replyOf(open, id)?.outdatedBecause], ["outdated", because]);
    assert.throws(() => inbox.withdraw(agent, question.id, because), refusal("conflict", "question-closed"));
    assert.throws(() => { inbox.dismiss(question.id); }, refusal("conflict", "question-closed"));
  }
  const answered = inbox.ask(agent, QUESTION);
  inbox.send(replyTo(answered), PC, inPlace);
  inbox.take(agent, null);
  assert.throws(() => inbox.withdraw(agent, answered.id, "withdrawn"), refusal("conflict", "picked-up"));
});

test("a dismissed question outdates its reply, and its agent hears of it once", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const agent = open.session();
  const question = inbox.ask(agent, QUESTION);
  const { id } = inbox.send(replyTo(question), PC, inPlace);
  inbox.dismiss(question.id);
  inbox.dismiss(question.id);
  assert.deepEqual([stateOf(open, question.id), replyOf(open, id)?.outdatedBecause], ["dismissed", "dismissed"]);
  assert.throws(() => inbox.revise(agent, question.id, { text: "Again?", reason: null }), refusal("conflict", "question-closed"));
  assert.equal(inbox.hasOpenQuestion(agent), false);
  assert.deepEqual(inbox.take(agent, null).dismissed.map((one) => one.id), [question.id]);
  assert.deepEqual(inbox.take(agent, null).dismissed, []);
  assert.throws(() => { inbox.dismiss(randomUUID()); }, refusal("not-found", "not-found"));
});

test("a session reaches only what its own key asked or took", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const [own, other] = [open.session(), open.session()];
  assert.deepEqual(inbox.findSession(`key of ${own.id}`), own);
  assert.equal(inbox.findSession("a key that nobody has"), null);
  const question = inbox.ask(own, QUESTION);
  const { id } = inbox.send(replyTo(question), PC, inPlace);
  assert.throws(() => inbox.revise(other, question.id, { text: "Mine now", reason: null }), refusal("not-allowed", "wrong-key"));
  assert.throws(() => inbox.withdraw(other, question.id, "withdrawn"), refusal("not-allowed", "wrong-key"));
  assert.deepEqual(inbox.take(other, null).replies, []);
  assert.throws(() => inbox.finish(own, id, "Too early"), refusal("not-allowed", "wrong-key"), "it was never taken");
  inbox.take(own, null);
  assert.throws(() => inbox.finish(other, id, "Not mine"), refusal("not-allowed", "wrong-key"));
  assert.throws(() => inbox.finish(own, randomUUID(), "None"), refusal("not-found", "not-found"));
  assert.equal(stateOf(open, id), "picked-up");
});

test("after two hours without a result the person may close it, and a late finish is refused", () => {
  const open = openInboxIn();
  const { inbox, clock } = open;
  const agent = open.session();
  const { id } = inbox.send(replyTo(inbox.ask(agent, QUESTION)), PC, inPlace);
  assert.throws(() => { inbox.close(id); }, refusal("conflict", "too-early"), "it still waits");
  inbox.take(agent, null);
  clock.now += 2 * HOUR;
  assert.throws(() => { inbox.close(id); }, refusal("conflict", "too-early"));
  clock.now += 1;
  const taken = replyOf(open, id);
  assert.ok(taken !== undefined && hasNoResult(taken, clock.now) && !hasNoResult(taken, clock.now - 1));
  inbox.close(id);
  inbox.close(id);
  assert.deepEqual([replyOf(open, id)?.state, replyOf(open, id)?.result], ["done", "Closed by you"]);
  assert.throws(() => inbox.finish(agent, id, "Late"), refusal("conflict", "finished"));
  assert.equal(replyOf(open, id)?.result, "Closed by you");
});

test("a project holds at most 200 open questions", () => {
  const open = openInboxIn();
  const agent = open.session();
  const first = open.inbox.ask(agent, QUESTION);
  for (let count = 1; count < 200; count += 1) open.inbox.ask(agent, QUESTION);
  assert.throws(() => open.inbox.ask(agent, QUESTION), refusal("not-allowed", "too-many-questions"));
  open.inbox.ask(agent, { ...QUESTION, projectId: GROVE });
  open.inbox.withdraw(agent, first.id, "withdrawn");
  open.inbox.ask(agent, QUESTION);
});

test("a read mark is for one exact text, and is saved once", () => {
  const { inbox, clock } = openInboxIn();
  const read = { projectId: ATLAS, plan: "sync.md", hash: "c".repeat(64) };
  inbox.markRead(read);
  clock.now += HOUR;
  inbox.markRead(read);
  inbox.markRead({ ...read, hash: "d".repeat(64) });
  assert.deepEqual(inbox.section().readPlans, [{ ...read, readAt: at(START) }, { ...read, hash: "d".repeat(64), readAt: at(START + HOUR) }]);
});

test("what ended goes after 30 days, and what waits or has no result stays", () => {
  const open = openInboxIn();
  const { inbox, clock } = open;
  const agent = open.session();
  const ended = inbox.ask(agent, QUESTION);
  inbox.send(replyTo(ended), PC, inPlace);
  const [finished] = inbox.take(agent, null).replies;
  inbox.finish(agent, finished?.reply.id ?? "", "Done.");
  const dropped = inbox.ask(agent, QUESTION);
  inbox.dismiss(dropped.id);
  const taken = inbox.ask(agent, QUESTION);
  inbox.send(replyTo(taken), PC, inPlace);
  inbox.take(agent, null);
  const waiting = inbox.ask(agent, QUESTION);
  inbox.send(replyTo(waiting), PC, inPlace);
  const comment = inbox.send(commentOn("One"), PC, inPlace);
  const [old, current] = ["c", "d"].map((letter) => ({ projectId: ATLAS, plan: "sync.md", hash: letter.repeat(64) }));
  assert.ok(old !== undefined && current !== undefined);
  inbox.markRead(old);
  inbox.markRead(current);
  const idle = open.session();

  clock.now += 30 * DAY;
  const before = inbox.section();
  const prune = () => { inbox.prune(({ hash }) => hash === current.hash); };
  prune();
  assert.deepEqual(inbox.section(), before);
  assert.deepEqual(inbox.forgetOldSessions(), []);
  clock.now += 1;
  prune();
  const after = inbox.section();
  assert.deepEqual(after.questions.map(({ id }) => id).sort(), [taken.id, waiting.id].sort());
  assert.deepEqual(after.replies.map(({ state }) => state).sort(), ["picked-up", "waiting", "waiting"]);
  assert.ok(after.replies.some(({ id }) => id === comment.id));
  assert.deepEqual(after.readPlans.map(({ hash }) => hash), [current.hash]);
  assert.deepEqual(inbox.forgetOldSessions(), [idle.id], "a session that still has an item stays");
});

test("a project that was removed takes everything of its own with it", () => {
  const open = openInboxIn();
  const { inbox } = open;
  const agent = open.session();
  for (const projectId of [ATLAS, GROVE]) {
    const question = inbox.ask(agent, { ...QUESTION, projectId });
    inbox.send(replyTo(question), PC, inPlace);
    inbox.markRead({ projectId, plan: "sync.md", hash: "c".repeat(64) });
  }
  inbox.send(commentOn("One"), PC, inPlace);
  inbox.forgetProjects((id) => id === GROVE);
  const { questions, replies, readPlans } = inbox.section();
  assert.deepEqual(questions.map(({ projectId }) => projectId), [GROVE]);
  assert.deepEqual(replies.map(({ target }) => target.kind === "question" && target.questionId), [questions[0]?.id]);
  assert.deepEqual(readPlans.map(({ projectId }) => projectId), [GROVE]);
  assert.equal(inbox.take(agent, copyWith(["One"])).comments.length, 0);
});

test("looking without a result changes nothing, so it wakes nobody", () => {
  const open = openInboxIn();
  const agent = open.session();
  open.inbox.ask(agent, QUESTION);
  open.inbox.send(commentOn("One"), PC, inPlace);
  let changes = 0;
  open.database.watch("inbox", () => { changes += 1; });
  open.inbox.take(agent, copyWith(["Two"]));
  open.inbox.prune(() => true);
  open.inbox.forgetProjects(() => true);
  open.inbox.forgetOldSessions();
  open.inbox.settleComments(() => "stays");
  assert.equal(changes, 0);
});
