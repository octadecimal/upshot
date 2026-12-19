import assert from "node:assert/strict";
import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { test } from "node:test";

import { closeAtEnd, openInboxIn, PC, QUESTION, replyTo } from "./inbox-fixture.ts";

/*
 * Two other processes act on one record at the same moment, again and again. Which of them wins may depend on the
 * machine, and the test never does: it checks that exactly one wins, and that the record says the same.
 */
const ROUNDS = 40;
const open = openInboxIn();
const { inbox } = open;

async function racer(): Promise<ChildProcess> {
  const child = fork(join(import.meta.dirname, "inbox-racer.ts"), [open.folder], { env: { ...process.env, HOME: open.folder, USERPROFILE: open.folder } });
  const ended = once(child, "exit");
  closeAtEnd(() => {
    child.kill();
    return ended;
  });
  await once(child, "message");
  return child;
}
const racers = await Promise.all([racer(), racer()]);

async function ask(child: ChildProcess, step: string): Promise<string> {
  const answer = once(child, "message");
  child.send(step);
  return String((await answer)[0]);
}

/** Runs two steps at once, and gives their answers in the order of the steps. The process that hears first changes each round. */
async function race(round: number, first: string, second: string): Promise<[string, string]> {
  const [one, two] = round % 2 === 0 ? racers : racers.toReversed();
  assert.ok(one !== undefined && two !== undefined);
  return round % 4 < 2 ? Promise.all([ask(one, first), ask(two, second)]) : swap(await Promise.all([ask(two, second), ask(one, first)]));
}
const swap = ([a, b]: [string, string]): [string, string] => [b, a];

/** A question with a waiting reply, from a session of its own. */
function prepare() {
  const session = open.session();
  const question = inbox.ask(session, QUESTION);
  return { session: session.id, questionId: question.id, replyId: inbox.send(replyTo(question), PC, () => "version-gone").id };
}
const stateOf = (id: string) => {
  const { questions, replies } = inbox.section();
  return [...questions, ...replies].find((one) => one.id === id);
};

test("an edit and a pickup: one wins, and the agent has the words that were saved", async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const { session, replyId } = prepare();
    const [edit, take] = await race(round, `edit ${replyId}`, `take - ${session}`);
    // A pickup after the edit takes the new words. Only an edit after the pickup loses, and it must hear that.
    assert.equal(take, "win");
    const saved = stateOf(replyId);
    assert.ok(saved !== undefined && "body" in saved);
    assert.deepEqual([edit, saved.body.option, saved.version, saved.state], edit === "win" ? ["win", "b", 2, "picked-up"] : ["picked-up", "a", 1, "picked-up"]);
  }
});

test("two pickups: exactly one has the reply", async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const { session, replyId } = prepare();
    const answers = await race(round, `take - ${session}`, `take - ${session}`);
    assert.deepEqual(answers.toSorted(), ["nothing", "win"]);
    assert.equal(stateOf(replyId)?.state, "picked-up");
  }
});

test("a dismissal and a pickup: exactly one wins, and the question and its reply agree", async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const { session, questionId, replyId } = prepare();
    const [dismiss, take] = await race(round, `dismiss ${questionId}`, `take - ${session}`);
    const states = [stateOf(questionId)?.state, stateOf(replyId)?.state];
    if (take === "win") assert.deepEqual([dismiss, ...states], ["question-closed", "answered", "picked-up"]);
    else assert.deepEqual([dismiss, take, ...states], ["win", "nothing", "dismissed", "outdated"]);
  }
});

test("a process that dies inside a transaction changes nothing and locks nobody out", async () => {
  const { replyId, session } = prepare();
  const before = inbox.section();
  const child = await racer();
  const ended = once(child, "exit");
  child.send("die");
  await ended;
  assert.deepEqual(inbox.section(), before);
  assert.equal(inbox.take({ id: session, provider: "claude" }, null).replies[0]?.reply.id, replyId);
});
