import assert from "node:assert/strict";
import { test } from "node:test";

import { ConnectionProblem } from "../../client/connection/index.ts";
import { hubTimeline } from "../../client/hub/activity-model.ts";
import { ReplyBoxes, rowsWith } from "../../client/hub/reply-box.ts";
import {
  cannotReply, CHANGED_MEANWHILE, enterWords, NOT_TAKEN, outcomeOf, REPLY_LOST, REPLY_NOT_SENT, REPLY_OFF, tooLong, UNREAD_BEFORE,
} from "../../client/hub/reply-words.ts";
import { type HubReply, replyReasonSchema, type ReplyRequest, replyRequestSchema } from "../../shared/hub-replies.ts";
import { type HubThread, LONGEST_TEXT, type ThreadMessages } from "../../shared/hub-threads.ts";

const project = "a".repeat(64);
const run = "run-1";
const at = "2026-12-20T12:00:00.000Z";
const threadOf = (key = "b", state: HubThread["state"] = "working"): HubThread => ({ key: key.repeat(64), title: `Thread ${key}`, state, startedAt: at, changedAt: at, link: null });
const read = (questions = 0, digest = "0", permissions = 0) => ({ state: "read" as const, messages: [], waiting: { questions, permissions, digest: digest.repeat(64) } });
const replyOf = (changes: Partial<HubReply> = {}): HubReply => ({ attempt: 1, state: "sent", reason: null, isOther: false, ...changes });
const known = (changes: Partial<HubReply> = {}) => ({ state: "known", reply: replyOf(changes) });
const lost = () => { throw new ConnectionProblem("unreachable"); };
const accept = ({ attempt }: ReplyRequest) => ({ state: "accepted", reply: replyOf({ attempt, state: "sending" }) });

/** The boxes of a project whose server answers what a test says. */
function opened(answer: (request: ReplyRequest) => unknown, about: (query: URLSearchParams) => unknown = () => known()) {
  const [sent, asked, pauses]: [ReplyRequest[], URLSearchParams[], number[]] = [[], [], []];
  const boxes = new ReplyBoxes(project, async (method, path, schema, body) => {
    await Promise.resolve();
    if (method === "POST") {
      assert.equal(path, "/api/hub-threads/replies");
      const request = replyRequestSchema.parse(body);
      sent.push(request);
      return schema.parse(await answer(request));
    }
    const { pathname, searchParams } = new URL(path, "http://localhost");
    assert.equal(pathname, "/api/hub-threads/replies/press");
    asked.push(searchParams);
    return schema.parse(await about(searchParams));
  }, async (ms) => { pauses.push(ms); await Promise.resolve(); });
  const box = boxes.of(threadOf());
  return {
    boxes, box, sent, asked, pauses,
    write: (text: string, shown: ThreadMessages = read()) => { box.write(text, shown.state === "read" ? shown.waiting : null); },
    marks: () => boxes.marked.get({ noproxy: true }).map(({ mark }) => mark),
  };
}

test("one press sends exactly what was typed with what the page showed, and another one in the same moment sends nothing", async () => {
  let polls = 0;
  const { box, write, sent, asked, pauses } = opened(accept, () => known({ state: ++polls < 3 ? "sending" : "answered" }));
  const [text, shown] = ["  On the Dashboard\n\nשלום \n", read(1, "7")];
  write(text, shown);
  await Promise.all([box.press(shown, run), box.press(shown, run), box.press(shown, run)]);
  assert.deepEqual(sent, [{ project, thread: "b".repeat(64), press: sent[0]?.press, run, attempt: 1, shown: "7".repeat(64), text }]);
  assert.deepEqual(asked.map((query) => [query.get("press"), query.get("run"), query.get("thread")]), Array(3).fill([sent[0]?.press, run, "b".repeat(64)]));
  assert.deepEqual(pauses, [1000, 1000, 1000]);
  assert.deepEqual(box.now, { text: "", phase: "ready", outcome: { kind: "sent", words: "T3 Code took your answer." }, approval: null, ended: 1 });
  await box.press(shown, run);
  for (const nothing of [" \n ", "\u200b", "\u3164\n\u202e", "x".repeat(LONGEST_TEXT + 1)]) {
    write(nothing);
    await box.press(read(), run);
  }
  assert.equal(sent.length, 1, "nothing is sent without words that a person can see, or with too many");
  write("Another");
  await box.press(read(), run);
  assert.notEqual(sent[1]?.press, sent[0]?.press);
});

test("the text cannot change while it is sent", async () => {
  const answered = Promise.withResolvers<undefined>();
  const { box, write, sent, marks } = opened(async (request) => {
    await answered.promise;
    return accept(request);
  });
  write("Go on");
  assert.deepEqual(marks(), ["draft"]);
  const pressed = box.press(read(), run);
  assert.deepEqual([box.now.phase, marks()], ["sending", ["sending"]]);
  write("Go on, and more");
  assert.equal(box.now.text, "Go on");
  answered.resolve(undefined);
  await pressed;
  assert.deepEqual([sent[0]?.text, marks()], ["Go on", []]);
});

test("nothing is sent to a thread that the page cannot read, or where several questions wait", async () => {
  const { box, write, sent } = opened(accept);
  write("Go on");
  for (const answer of [null, read(2), { ...read(), waiting: null }, { state: "unreadable" }, { state: "gone" }, { state: "closed" }, { state: "off" }, { state: "unsupported" }] as const) {
    assert.notEqual(cannotReply(answer), null);
    await box.press(answer, run);
  }
  assert.deepEqual([sent, box.now.text], [[], "Go on"]);
  for (const answer of [read(), read(1), read(0, "0", 2), read(1, "0", 1)]) assert.equal(cannotReply(answer), null);
});

test("what comes up while the person writes has to be read before Enter sends", async () => {
  const { box, write, sent } = opened(accept);
  write("Go");
  write("Go on");
  await box.press(read(1, "7"), run);
  assert.deepEqual([sent.length, box.now.outcome, box.now.text], [0, { kind: "not-sent", words: CHANGED_MEANWHILE }, "Go on"]);
  await box.press(read(1, "8"), run);
  assert.equal(sent.length, 0, "it changed again");
  await box.press(read(1, "8"), run);
  assert.equal(sent[0]?.shown, "8".repeat(64));
  // A text that begins anew goes by what is there then.
  write("Old", read(1, "8"));
  write("", read(1, "8"));
  write("New", read(0, "9"));
  await box.press(read(0, "9"), run);
  assert.equal(sent.length, 2);
});

test("a reply that was not sent keeps its text and says why, and the thread is read again", async () => {
  for (const reason of replyReasonSchema.options) {
    const { box, boxes, write, marks } = opened(accept, () => known({ state: "not-sent", reason }));
    write("Go on");
    await box.press(read(), run);
    assert.deepEqual([box.now.text, box.now.phase, box.now.outcome?.kind, box.now.ended, boxes.ended.get(), marks()], ["Go on", "ready", "not-sent", 1, 1, ["not-sent"]]);
    assert.match(box.now.outcome?.words ?? "", /Your text is still here/);
    write("Go on!");
    assert.deepEqual([box.now.outcome, marks()], [null, ["draft"]]);
  }
});

test("after the server found another question, Enter goes by the new read", async () => {
  const { box, write, sent } = opened(accept, () => known({ state: "not-sent", reason: "changed" }));
  write("Go on", read());
  await box.press(read(), run);
  box.reread(1, read(1, "7"));
  await box.press(read(1, "8"), run);
  assert.deepEqual([sent.length, box.now.outcome?.words], [1, CHANGED_MEANWHILE], "only what that read showed is known");
  await box.press(read(1, "8"), run);
  assert.deepEqual(sent.map(({ shown }) => shown[0]), ["0", "8"]);
  box.reread(2, read(1, "9"));
  await box.press(read(1, "9"), run);
  assert.equal(sent[2]?.shown[0], "9", "what the new read showed costs no Enter more");
});

test("after a press that kept its text, a question that comes up later is read before Enter answers it", async () => {
  const results: [object, boolean][] = [
    ...replyReasonSchema.options.map((reason): [object, boolean] => [{ state: "not-sent", reason }, reason === "changed"]), [{ state: "unclear" }, true],
  ];
  for (const [reply, isToldToRead] of results) {
    for (const again of [null, { state: "closed" as const }, read()]) {
      const { box, write, sent } = opened(accept, () => known(reply));
      write("Go on");
      await box.press(read(), run);
      box.reread(1, again);
      await box.press(read(1, "7"), run);
      assert.deepEqual([sent.length, box.now.text, box.now.outcome], [1, "Go on", { kind: "not-sent", words: CHANGED_MEANWHILE }], JSON.stringify([reply, again]));
      await box.press(read(1, "7"), run);
      assert.equal(sent[1]?.shown[0], "7");
    }
    // A read that the page did not point to does not count as read by the person.
    const { box, write, sent } = opened(accept, () => known(reply));
    write("Go on");
    await box.press(read(), run);
    box.reread(1, read(1, "7"));
    await box.press(read(1, "7"), run);
    assert.equal(sent.length, isToldToRead ? 2 : 1, JSON.stringify(reply));
  }
  // The same holds when nobody knows the press any more, and when the person goes on writing.
  const { box, write, sent } = opened(accept, () => ({ state: "forgotten" }));
  write("Go on");
  await box.press(read(), run);
  write("Go on now");
  await box.press(read(1, "7"), run);
  assert.equal(sent.length, 1);
});

test("once Enter is pressed again, a read that the earlier result asked for does not count as seen", async () => {
  let isAway = false;
  const { box, write, sent } = opened((request) => isAway ? lost() : accept(request), () => isAway ? { state: "never" } : known({ state: "unclear" }));
  write("Yes");
  await box.press(read(), run);
  assert.deepEqual([box.now.outcome?.kind], ["unclear"]);
  // The read after that has not come yet, and the next press does not arrive.
  isAway = true;
  await box.press(read(), run);
  assert.deepEqual([sent.length, box.now.outcome?.words], [2, REPLY_NOT_SENT]);
  box.reread(1, read(1, "7"));
  await box.press(read(1, "7"), run);
  assert.deepEqual([sent.length, box.now.outcome?.words], [2, CHANGED_MEANWHILE]);
});

test("a text that began before the page could read the thread does not answer a question unseen", async () => {
  for (const unread of [{ state: "closed" as const }, { ...read(), waiting: null }]) {
    const { box, write, sent } = opened(accept);
    write("Go on", unread);
    write("Go on now", unread);
    await box.press(read(1, "7"), run);
    assert.deepEqual([sent.length, box.now.outcome], [0, { kind: "not-sent", words: UNREAD_BEFORE }]);
    await box.press(read(1, "7"), run);
    assert.equal(sent[0]?.shown[0], "7");
  }
  // Where nothing asks for an answer it is a message, as the person meant it.
  const { box, write, sent } = opened(accept);
  write("Go on", { state: "closed" });
  await box.press(read(), run);
  assert.equal(sent.length, 1);
  // An edit meanwhile does not forget what the person saw before it.
  write("Next", read());
  write("Next one", { state: "closed" });
  await box.press(read(1, "7"), run);
  assert.deepEqual([sent.length, box.now.outcome?.words], [1, CHANGED_MEANWHILE]);
});

test("a refused press keeps the text and says why", async () => {
  for (const [answer, words] of [
    [() => { throw new ConnectionProblem("refused", "busy", "Another reply is on its way."); }, "Another reply is on its way."], [() => ({ state: "off" }), REPLY_OFF],
    [() => { throw new ConnectionProblem("different-server"); }, REPLY_NOT_SENT], [() => { throw new ConnectionProblem("sign-in-needed"); }, REPLY_NOT_SENT],
  ] as const) {
    const { box, write, asked } = opened(answer);
    write("Go on");
    await box.press(read(), run);
    assert.deepEqual([box.now.text, box.now.phase, box.now.outcome, asked.length], ["Go on", "ready", { kind: "not-sent", words }, 0]);
  }
});

test("a lost answer is asked for by the press, and never sent again", async () => {
  let failures = 2;
  const phases: string[] = [];
  const { box, write, sent, asked, pauses } = opened(lost, () => {
    phases.push(box.now.phase);
    return failures-- > 0 ? lost() : known();
  });
  write("Go on");
  await box.press(read(), run);
  assert.deepEqual([sent.length, asked.length, pauses, phases], [1, 3, [3000, 3000], ["asking", "asking", "asking"]]);
  assert.deepEqual([box.now.text, box.now.outcome?.kind], ["", "sent"]);
});

test("a server that goes away during a send is asked until it answers", async () => {
  const answers = [lost, () => known({ state: "sending" }), lost, () => known({ state: "answered" })];
  const { box, write, sent, pauses } = opened(accept, () => answers.shift()?.());
  write("Yes", read(1));
  await box.press(read(1), run);
  assert.deepEqual([sent.length, pauses, box.now.outcome?.kind], [1, [1000, 3000, 1000, 3000], "sent"]);
});

test("a press that never arrived is not sent by itself, and the next one takes its ID, whatever happens to the text", async () => {
  let isLost = true;
  const { box, write, sent, marks } = opened((request) => isLost ? lost() : accept(request), () => isLost ? { state: "never" } : known({ attempt: 3 }));
  write("Go on");
  await box.press(read(), run);
  assert.deepEqual([sent.length, box.now.text, box.now.outcome, box.now.ended, marks()], [1, "Go on", { kind: "not-sent", words: REPLY_NOT_SENT }, 0, ["not-sent"]]);
  await box.press(read(), run);
  write("");
  assert.deepEqual(marks(), []);
  write("Stop here");
  isLost = false;
  await box.press(read(), run);
  assert.deepEqual(sent.map(({ press, attempt, text }) => [press, attempt, text]), [[sent[0]?.press, 1, "Go on"], [sent[0]?.press, 2, "Go on"], [sent[0]?.press, 3, "Stop here"]]);
  assert.deepEqual([box.now.text, box.now.outcome?.kind], ["", "sent"]);
  write("Next");
  await box.press(read(), run);
  assert.notEqual(sent[3]?.press, sent[0]?.press);
  assert.equal(sent[3]?.attempt, 1);
});

test("a refusal leaves the ID of the press that never arrived in place, because that press can still arrive", async () => {
  const answers: ((request: ReplyRequest) => unknown)[] = [lost, () => { throw new ConnectionProblem("refused", "server-restarted", "Try again."); }, accept];
  const { box, write, sent } = opened((request) => answers.shift()?.(request), () => answers.length === 2 ? { state: "never" } : known({ attempt: 2 }));
  write("Go on");
  while (answers.length > 0) await box.press(read(), run);
  assert.equal(new Set(sent.map(({ press }) => press)).size, 1);
  assert.equal(box.now.text, "");
});

test("when the lost press had arrived after all, a changed text is not taken for sent", async () => {
  for (const [changed, state, kind, text] of [[true, "sent", "not-sent", "Stop"], [true, "unclear", "unclear", "Stop"], [false, "sent", "sent", ""]] as const) {
    let isLost = true;
    const { box, write } = opened(() => {
      if (isLost) return lost();
      // The server goes by the press that came first.
      return { state: "accepted", reply: replyOf({ attempt: 1, state }) };
    }, () => ({ state: "never" }));
    write("Go on");
    await box.press(read(), run);
    isLost = false;
    if (changed) write("Stop");
    await box.press(read(), run);
    assert.deepEqual([box.now.text, box.now.outcome?.kind], [text, kind]);
    assert.equal(box.now.outcome?.words.includes("What is here now was not sent."), changed);
  }
});

test("when nobody knows the press any more it may have arrived, and the next one gets an ID of its own", async () => {
  for (const about of [() => ({ state: "forgotten" }), () => { throw new ConnectionProblem("sign-in-needed"); }, () => { throw new ConnectionProblem("unreadable"); }]) {
    const { box, write, sent, marks } = opened(lost, about);
    write("Go on");
    await box.press(read(), run);
    assert.deepEqual([box.now.text, box.now.outcome, box.now.ended, marks()], ["Go on", { kind: "unclear", words: REPLY_LOST }, 1, ["unclear"]]);
    assert.equal(sent.length, 1, "it is not sent again");
    await box.press(read(), run);
    assert.notEqual(sent[1]?.press, sent[0]?.press);
  }
  // The server had this one, so "never" from a later question is no proof that it did not send it.
  const { box, write } = opened(accept, () => ({ state: "never" }));
  write("Go on");
  await box.press(read(), run);
  assert.deepEqual(box.now.outcome, { kind: "unclear", words: REPLY_LOST });
});

test("an unclear answer was not taken when a later read shows the same question", async () => {
  const { box, write } = opened(accept, () => known({ state: "unclear" }));
  const unclear = () => [box.now.outcome?.kind, box.now.text];
  write("On the Dashboard", read(1, "7"));
  await box.press(read(1, "7"), run);
  for (const other of [null, read(0, "0"), read(1, "8"), { state: "closed" as const }, { ...read(), waiting: null }]) box.reread(1, other);
  box.reread(0, read(1, "7"));
  assert.deepEqual(unclear(), ["unclear", "On the Dashboard"], "neither another thing that waits nor an older read says so");
  box.reread(1, read(1, "7"));
  assert.deepEqual([box.now.outcome, box.now.text], [{ kind: "not-sent", words: NOT_TAKEN }, "On the Dashboard"]);

  // A message has no question, so nothing can say that it was not taken.
  write("Go on", read(0, "0"));
  await box.press(read(0, "0"), run);
  box.reread(2, read(0, "0"));
  assert.deepEqual(unclear(), ["unclear", "Go on"]);
});

test("an answer that was not taken may have arrived after all once a newer read does not show its question", async () => {
  for (const other of [read(), read(1, "8"), { ...read(), waiting: null }, { state: "closed" as const }, { state: "gone" as const }]) {
    const { box, write, sent, marks } = opened(accept, () => known({ state: "unclear" }));
    write("Yes", read(1, "7"));
    await box.press(read(1, "7"), run);
    const words = () => box.now.outcome?.words;
    const unclear = box.now.outcome;
    const still = { kind: "not-sent", words: NOT_TAKEN };
    for (const again of [read(1, "7"), read(1, "7"), null]) {
      box.reread(1, again);
      assert.deepEqual([box.now.outcome, marks()], [still, ["not-sent"]]);
    }
    box.reread(1, other);
    assert.deepEqual([box.now.outcome, box.now.text, marks()], [unclear, "Yes", ["unclear"]], JSON.stringify(other));
    box.reread(1, read(1, "7"));
    assert.deepEqual(box.now.outcome, still, "T3 was only closed, or the question is back");
    box.reread(1, read());
    // Who was about to send it again has to see that first.
    await box.press(read(), run);
    assert.deepEqual([sent.length, words()], [1, CHANGED_MEANWHILE]);
    box.reread(1, read(1, "7"));
    assert.equal(words(), CHANGED_MEANWHILE, "that press said something else");
  }
});

test("only a server that saw this very press end lets a read say that the answer was not taken", async () => {
  const shown = read(1, "7");
  // Nobody knows the press any more. T3's program can still run without the server that ran it.
  for (const about of [() => ({ state: "forgotten" }), () => { throw new ConnectionProblem("sign-in-needed"); }]) {
    const { box, write } = opened(accept, about);
    write("Yes", shown);
    await box.press(shown, run);
    box.reread(1, shown);
    assert.deepEqual(box.now.outcome, { kind: "unclear", words: REPLY_LOST });
  }
  // It was an earlier press that arrived, with or without other text, and it may have been for another question.
  for (const changed of [true, false]) {
    let isLost = true;
    const { box, write } = opened(() => isLost ? lost() : { state: "accepted", reply: replyOf({ state: "unclear" }) }, () => ({ state: "never" }));
    write("Yes", shown);
    await box.press(shown, run);
    isLost = false;
    if (changed) write("No", shown);
    await box.press(shown, run);
    const before = box.now.outcome;
    assert.equal(before?.kind, "unclear");
    box.reread(1, shown);
    assert.deepEqual(box.now.outcome, before);
  }
});

test("a sent reply is told until the thread is closed, and trouble until the person goes on", async () => {
  for (const [reply, stays] of [[{}, false], [{ isOther: true }, false], [{ state: "unclear" }, true], [{ state: "not-sent", reason: "gone" }, true]] as const) {
    const { box, write, marks } = opened(accept, () => known(reply));
    write("Go on");
    await box.press(read(), run);
    if ("isOther" in reply) assert.deepEqual(marks(), ["other"], "it is not as the page showed, so the closed row says so too");
    box.leave();
    assert.equal(box.now.outcome !== null, stays);
    write("");
    assert.deepEqual(marks(), []);
  }
});

test("an open row that loses its mark is held until the person closes it or changes the filter", async () => {
  const { boxes, box, write, marks } = opened(accept);
  const send = async () => {
    write("Hello");
    await box.press(read(), run);
    assert.equal(box.now.outcome?.kind, "sent");
  };
  const rows = () => rowsWith(boxes.marked.get({ noproxy: true }), { state: "read", threads: [], more: 0 }, false).length;
  box.open();
  assert.deepEqual(marks(), [], "an open row without a mark is in view for another reason");
  await send();
  assert.deepEqual([marks(), rows()], [[null], 1], "also when T3's list does not have the thread");
  box.leave();
  assert.deepEqual([marks(), rows()], [[], 0]);

  box.open();
  await send();
  boxes.release();
  assert.deepEqual([marks(), box.now.outcome?.kind], [[], "sent"], "the row can still be open where the new filter shows it");
  write("A draft");
  boxes.release();
  assert.deepEqual(marks(), ["draft"]);
  write("");
  assert.deepEqual(marks(), [null], "the field stays under the hands of who clears it");
  boxes.forget();
  assert.deepEqual(marks(), []);

  const later = opened(accept);
  later.box.open();
  later.write("Hello");
  const ended = later.box.press(read(), run);
  later.box.leave();
  assert.deepEqual(later.marks(), ["sending"]);
  await ended;
  assert.deepEqual(later.marks(), [], "a reply that ends after its thread was closed holds nothing");
});

test("a sign-out takes all text, also of a reply that is on its way", async () => {
  const answered = Promise.withResolvers<undefined>();
  const { boxes, box, write, asked, marks } = opened(async (request) => {
    await answered.promise;
    return accept(request);
  });
  const other = boxes.of(threadOf("c"));
  other.write("Private too", read().waiting);
  write("Private");
  const pressed = box.press(read(), run);
  assert.deepEqual(marks(), ["sending", "draft"]);
  boxes.forget();
  assert.deepEqual([box.now.text, other.now.text, marks()], ["", "", []]);
  answered.resolve(undefined);
  await pressed;
  write("Private");
  assert.deepEqual([box.now.text, box.now.outcome, marks(), asked.length], ["", null, [], 0], "the end of the reply brings nothing back");
  assert.notEqual(boxes.of(threadOf()), box);
  assert.equal(boxes.of(threadOf()).now.text, "");
});

test("typing changes the marks only when a draft begins or ends", () => {
  const { boxes, write } = opened(accept);
  const seen = [boxes.marked.get({ noproxy: true })];
  for (const text of ["G", "Go", "Go on", ""]) {
    write(text);
    seen.push(boxes.marked.get({ noproxy: true }));
  }
  assert.equal(new Set(seen).size, 3);
});

test("a thread with a draft stays under every filter and without T3's list, but not when T3 actions are off", () => {
  const [one, two] = [threadOf("b"), threadOf("c")];
  const marked = [{ thread: two, mark: "draft" as const }];
  const marks = new Map([[two.key, "draft"]]);
  const keys = (rows: readonly HubThread[]) => rows.map(({ key, state }) => [key[0], state]);
  const list = { state: "read" as const, threads: [one, two], more: 0 };
  assert.deepEqual(keys(rowsWith(marked, list, false)), [["b", "working"], ["c", "working"]]);
  assert.deepEqual(keys(rowsWith(marked, { ...list, threads: [one] }, false)), [["b", "working"], ["c", "unknown"]]);
  for (const state of ["closed", "unreadable", "unsupported"] as const) assert.deepEqual(keys(rowsWith(marked, { state }, false)), [["c", "unknown"]]);
  assert.deepEqual([rowsWith(marked, { state: "off" }, false), rowsWith(marked, null, false)], [[], []]);
  assert.deepEqual(keys(rowsWith(marked, null, true)), [["c", "unknown"]]);
  for (const [type, shown] of [[null, ["b", "c"]], ["thread", ["b", "c"]], ["plan", ["c"]], ["activity", ["c"]]] as const) {
    const { days } = hubTimeline([], [], type, "UTC", Date.parse(at), [one, two], [], marks);
    assert.deepEqual(days.flatMap(({ items }) => items.map(({ key }) => key.slice("thread:".length)[0])), shown, String(type));
  }
});

test("the line under the field says what Enter does", () => {
  const says = (state: HubThread["state"], answer: ReturnType<typeof read>) => enterWords(state, answer.waiting);
  assert.match(says("waiting", read(1)), /^sends this as your answer\.$/);
  assert.match(says("waiting", read(1, "0", 1)), /as your answer\. It doesn't decide the permission request/);
  assert.match(says("waiting", read(0, "0", 1)), /for the next turn\. It doesn't decide the permission request/);
  assert.match(says("working", read()), /for the next turn\. It doesn't interrupt/);
  for (const state of ["answered", "stopped"] as const) assert.equal(says(state, read()), "starts a new turn.");
  assert.equal(tooLong("x".repeat(LONGEST_TEXT)), null);
  assert.match(tooLong("x".repeat(LONGEST_TEXT + 1)) ?? "", /8,001 characters/);
  for (const hadQuestion of [true, false]) assert.equal(outcomeOf(replyOf({ state: "answered", isOther: true }), hadQuestion).kind, "other");
});
