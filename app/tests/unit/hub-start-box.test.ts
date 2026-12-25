import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { ConnectionProblem } from "../../client/connection/index.ts";
import { hubEntryWords, hubTimeline } from "../../client/hub/activity-model.ts";
import { StartBox } from "../../client/hub/start-box.ts";
import { ASKING, blockedWords, enterMeans, guessKind, LOST, NOT_SENT, OFF, ownStarts, startNote } from "../../client/hub/start-words.ts";
import type { HubSection } from "../../shared/hub.ts";
import { type HubStart, type HubStarts, LONGEST_TEXT, type StartRequest, startRequestSchema, titleOf } from "../../shared/hub-threads.ts";

const project = "a".repeat(64);
const run = "run-1";
const at = "2026-12-20T12:00:00.000Z";
const startOf = (changes: Partial<HubStart> = {}): HubStart => ({ press: randomUUID(), title: "A", kind: "idea", pressedAt: at, state: "starting", reason: null, thread: null, ...changes });
const lost = () => { throw new ConnectionProblem("unreachable"); };
const refused = (code: string, message: string) => () => { throw new ConnectionProblem("refused", code, message); };

/** A box whose server answers what a test says. `known` answers the question about a press. */
function opened(answer: (request: StartRequest) => unknown, known: (query: URLSearchParams) => unknown = () => assert.fail("nothing was lost")) {
  const [sent, asked, accepted]: [StartRequest[], URLSearchParams[], (readonly [string, string | null])[]] = [[], [], []];
  let pauses = 0;
  const box = new StartBox(project, async (method, path, schema, body) => {
    await Promise.resolve();
    if (method === "POST") {
      assert.equal(path, "/api/hub-threads/starts");
      const request = startRequestSchema.parse(body);
      sent.push(request);
      return schema.parse(await answer(request));
    }
    const { pathname, searchParams } = new URL(path, "http://localhost");
    assert.equal(pathname, "/api/hub-threads/starts/press");
    asked.push(searchParams);
    return schema.parse(await known(searchParams));
  }, async () => { pauses += 1; await Promise.resolve(); });
  const page = { run, accepted: (start: HubStart, replaced: string | null) => { accepted.push([start.press, replaced]); } };
  return { box, page, sent, asked, accepted, pauses: () => pauses };
}

const accept = (request: StartRequest) => ({ state: "accepted", isNew: true, start: startOf({ press: request.press, title: titleOf(request.text), kind: request.kind }) });

test("one press sends exactly what was typed, and another one in the same moment sends nothing", async () => {
  const { box, page, sent, accepted } = opened(accept);
  const text = "  Pin a plan\n\nto the top \n";
  box.write(text);
  await Promise.all([box.press(page), box.press(page), box.press(page)]);
  assert.deepEqual(sent, [{ project, press: sent[0]?.press, run, kind: "idea", text }]);
  assert.deepEqual([box.now.text, box.now.phase, box.now.notice, accepted], ["", "ready", null, [[sent[0]?.press, null]]]);
  await box.press(page);
  for (const nothing of [" \n ", "\u200b", "\u3164\n\u202e", "\u0001"]) {
    box.write(nothing);
    await box.press(page);
  }
  assert.equal(sent.length, 1, "nothing is sent without words that a person can see");
  box.write("Another");
  await box.press(page);
  assert.notEqual(sent[1]?.press, sent[0]?.press);
});

test("the text cannot change while it is sent", async () => {
  const answered = Promise.withResolvers<undefined>();
  const { box, page, sent } = opened(async (request) => {
    await answered.promise;
    return accept(request);
  });
  box.write("An idea");
  const pressed = box.press(page);
  assert.equal(box.now.phase, "sending");
  box.write("An idea, and more");
  box.choose("fix");
  assert.deepEqual([box.now.text, box.now.chosen], ["An idea", null]);
  answered.resolve(undefined);
  await pressed;
  assert.equal(sent[0]?.text, "An idea");
});

test("a chosen kind stays until the text is gone", async () => {
  const { box, page, sent } = opened(accept);
  box.write("The page is broken");
  box.choose("question");
  box.write("The page is broken again");
  await box.press(page);
  box.write("The page is broken");
  await box.press(page);
  box.write("Something");
  box.choose("fix");
  box.write("");
  box.write("Something");
  await box.press(page);
  assert.deepEqual(sent.map(({ kind }) => kind), ["question", "fix", "idea"]);
});

test("a refused press keeps the text and says why", async () => {
  for (const [answer, notice] of [
    [refused("busy", "Another thread is starting."), "Another thread is starting."], [() => ({ state: "off" }), OFF],
    [() => { throw new ConnectionProblem("different-server"); }, NOT_SENT], [() => { throw new ConnectionProblem("sign-in-needed"); }, NOT_SENT],
  ] as const) {
    const { box, page, accepted } = opened(answer);
    box.write("An idea");
    await box.press(page);
    assert.deepEqual([box.now.text, box.now.phase, box.now.notice, accepted], ["An idea", "ready", notice, []]);
    box.write("An idea!");
    assert.equal(box.now.notice, null, "the words go once the person goes on");
  }
});

test("a lost answer is asked for by the press, and never sent again", async () => {
  let failures = 2;
  const start = startOf({ title: "An idea" });
  const phases: string[] = [];
  const { box, page, sent, asked, accepted, pauses } = opened(() => {
    phases.push(box.now.phase);
    return lost();
  }, () => {
    phases.push(box.now.phase);
    return failures-- > 0 ? lost() : { state: "known", start };
  });
  box.write("An idea");
  await box.press(page);
  assert.deepEqual([sent.length, asked.length, pauses()], [1, 3, 2]);
  assert.deepEqual(Object.fromEntries(asked[0] ?? []), { project, press: sent[0]?.press, run });
  assert.deepEqual([phases, box.now.phase, box.now.text, accepted.length], [["sending", "asking", "asking", "asking"], "ready", "", 1]);
  assert.match(ASKING, /did not answer/);
});

test("a press that never arrived is not sent by itself, and the next one takes its ID", async () => {
  let isLost = true;
  const { box, page, sent } = opened((request) => isLost ? lost() : accept(request), () => ({ state: "never" }));
  box.write("An idea");
  await box.press(page);
  assert.deepEqual([box.now.text, box.now.notice, sent.length], ["An idea", NOT_SENT, 1]);
  isLost = false;
  await box.press(page);
  assert.equal(sent[1]?.press, sent[0]?.press);
  box.write("Another");
  await box.press(page);
  assert.notEqual(sent[2]?.press, sent[0]?.press);
});

test("a refusal leaves the ID of the press that never arrived in place, because that press can still arrive", async () => {
  const answers = [lost, () => ({ state: "off" }), refused("busy", "Busy."), () => { throw new ConnectionProblem("unverified"); }, accept, accept];
  const { box, page, sent } = opened((request) => answers.shift()?.(request), () => ({ state: "never" }));
  box.write("An idea");
  for (let press = 0; press < 5; press += 1) await box.press(page);
  assert.deepEqual([new Set(sent.map(({ press }) => press)).size, sent.length, box.now.text], [1, 5, ""]);
  box.write("Another");
  await box.press(page);
  assert.notEqual(sent[5]?.press, sent[0]?.press);
});

test("an ID that was used up is not sent for ever", async () => {
  const answers = [lost, refused("press-used", "Used."), accept];
  const { box, page, sent } = opened((request) => answers.shift()?.(request), () => ({ state: "never" }));
  box.write("An idea");
  for (let press = 0; press < 3; press += 1) await box.press(page);
  assert.equal(sent[1]?.press, sent[0]?.press);
  assert.notEqual(sent[2]?.press, sent[0]?.press);
  assert.equal(box.now.text, "");
});

test("trying a failed start again never takes the ID of the box's own press", async () => {
  const answers = [accept, lost, lost, accept, accept];
  const { box, page, sent } = opened((request) => answers.shift()?.(request), () => ({ state: "never" }));
  box.write("A bug");
  await box.press(page);
  const failed = sent[0]?.press ?? "";
  box.write("An idea");
  await box.press(page);
  await box.again(failed, page);
  await box.again(failed, page);
  await box.press(page);
  const [, own, retry, again, last] = sent.map(({ press }) => press);
  assert.notEqual(retry, own);
  assert.deepEqual([again, last], [retry, own], "each of the two goes on with its own");
  assert.deepEqual([box.now.text, sent.at(-1)?.text], ["", "An idea"]);
});

test("when the lost press had arrived after all, a changed text is not taken for sent", async () => {
  let isLost = true;
  const early = startOf({ title: "An idea" });
  const { box, page, accepted } = opened(() => isLost ? lost() : { state: "accepted", isNew: false, start: early }, () => ({ state: "never" }));
  box.write("An idea");
  await box.press(page);
  isLost = false;
  box.write("An idea\nwith more to it");
  await box.press(page);
  assert.equal(box.now.text, "An idea\nwith more to it");
  assert.match(box.now.notice ?? "", /“An idea”.*not sent/);
  assert.deepEqual(accepted, [[early.press, null]]);
});

test("when nobody knows the press any more it may have started, and the next one gets an ID of its own", async () => {
  for (const known of [() => ({ state: "forgotten" }), () => ({ state: "off" }), refused("unknown-project", "No."), () => { throw new ConnectionProblem("unreadable"); }]) {
    let isLost = true;
    const { box, page, sent } = opened((request) => isLost ? lost() : accept(request), known);
    box.write("An idea");
    await box.press(page);
    assert.deepEqual([box.now.text, box.now.notice, sent.length], ["An idea", LOST, 1]);
    isLost = false;
    await box.press(page);
    assert.notEqual(sent[1]?.press, sent[0]?.press);
  }
});

test("a failed start is tried again with its whole text, while the box keeps what it holds", async () => {
  const { box, page, sent, accepted } = opened(accept);
  const text = "A bug\nwith the details";
  box.write(text);
  await box.press(page);
  const failed = sent[0]?.press ?? "";
  box.write("Something else");
  await box.again(failed, page);
  assert.deepEqual(sent[1], { project, press: sent[1]?.press, run, kind: "fix", text, replaces: failed });
  assert.notEqual(sent[1].press, failed);
  assert.deepEqual([box.now.text, accepted.at(-1)], ["Something else", [sent[1].press, failed]]);
  assert.deepEqual(Object.keys(box.now.kept), [sent[1].press]);
  await box.again(failed, page);
  assert.equal(sent.length, 2, "its text went with the new press");
  box.drop(sent[1].press);
  assert.deepEqual(box.now.kept, {});
});

test("the page keeps no text of a start that had its thread when the page heard of it", async () => {
  const start = startOf({ state: "started" });
  const { box, page, accepted } = opened(lost, () => ({ state: "known", start }));
  box.write("An idea");
  await box.press(page);
  assert.deepEqual([box.now.text, box.now.kept, accepted.length], ["", {}, 1]);

  let isLost = true;
  const late = opened(() => isLost ? lost() : { state: "accepted", isNew: false, start }, () => ({ state: "never" }));
  late.box.write("An idea");
  await late.box.press(late.page);
  isLost = false;
  late.box.write("An idea, and more");
  await late.box.press(late.page);
  assert.deepEqual([late.box.now.text, late.box.now.kept], ["An idea, and more", {}]);
});

test("what is dropped is gone from everything that the box holds, also while it is sent", async () => {
  const words = { text: "A bug", kind: "fix" } as const;
  const gone = Promise.withResolvers<undefined>();
  const answers = [accept, lost, async () => { await gone.promise; return lost(); }, accept];
  const { box, page, sent } = opened((request) => answers.shift()?.(request), () => ({ state: "never" }));
  box.write(words.text);
  await box.press(page);
  const failed = sent[0]?.press ?? "";
  await box.again(failed, page);
  box.drop(failed);
  // Only a new ID shows that nothing of the unsent press was left.
  box.state.kept.set({ [failed]: words });
  const again = box.again(failed, page);
  box.drop(failed);
  gone.resolve(undefined);
  await again;
  box.state.kept.set({ [failed]: words });
  await box.again(failed, page);
  assert.equal(new Set(sent.map(({ press }) => press)).size, 4);
});

test("a text goes with its row, and never because of a list from before its start", async () => {
  const { box, page, sent } = opened(accept);
  for (const text of ["First", "Second", "Third"]) {
    box.write(text);
    await box.press(page);
  }
  const [first = "", second = "", third = ""] = sent.map(({ press }) => press);
  const lists: (HubStarts | null)[] = [];
  const settle = (starts: HubStart[], ...answers: (HubStarts | null)[]) => {
    lists.push(...answers);
    return box.settle(starts, async () => {
      await Promise.resolve();
      return lists.shift() ?? null;
    });
  };
  const all = [first, second, third].map((press) => startOf({ press }));
  await settle(all, { state: "read", starts: [] });
  assert.equal(lists.splice(0).length, 1, "a full list asks nothing");
  await settle([], { state: "read", starts: all });
  await settle([], null);
  await settle([], { state: "off" });
  assert.deepEqual(Object.keys(box.now.kept).sort(), [first, second, third].sort());
  await settle([startOf({ press: first, state: "started" }), startOf({ press: second })], { state: "read", starts: [startOf({ press: second })] });
  assert.deepEqual(Object.keys(box.now.kept), [second]);

  // What is kept while the list is on its way is not in it, and stays.
  await box.settle([], async () => {
    box.write("Fourth");
    await box.press(page);
    return { state: "read", starts: [] };
  });
  assert.deepEqual(Object.keys(box.now.kept), [sent[3]?.press]);
});

test("only a bare Enter sends, and not one that is held or ends a composition", () => {
  const key = { key: "Enter", shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, repeat: false, isComposing: false };
  assert.equal(enterMeans(key), "send");
  assert.equal(enterMeans({ ...key, repeat: true }), "held");
  for (const other of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }, { key: "a" }]) {
    assert.equal(enterMeans({ ...key, ...other }), "other", JSON.stringify(other));
  }
});

test("the kind is guessed from the words", () => {
  for (const [text, kind] of [
    ["Pin a plan", "idea"], ["Why is it slow", "question"], ["Is it broken?", "question"], ["The page is broken", "fix"], ["Error on start", "fix"], ["whatever", "idea"], ["", "idea"],
  ] as const) assert.equal(guessKind(text), kind, text);
});

test("a fix without a default branch and a text that is too long are blocked, and nothing else is", () => {
  const unavailable = (reason: "no-default-branch" | "unreadable"): HubSection => ({ id: project, name: "A", status: "unavailable", reason });
  assert.match(blockedWords("A bug", "fix", unavailable("no-default-branch")) ?? "", /no verified default branch/);
  assert.match(blockedWords("A bug", "fix", unavailable("unreadable")) ?? "", /could not read the default branch/);
  for (const kind of ["idea", "question"] as const) assert.equal(blockedWords("x".repeat(LONGEST_TEXT), kind, unavailable("unreadable")), null);
  assert.match(blockedWords("x".repeat(LONGEST_TEXT + 1), "idea", unavailable("unreadable")) ?? "", /8,001 characters/);
});

test("a start has a row of its own unless T3 lists its thread, and counts as a thread", () => {
  const [starting, failed, unclear, listed, hidden, gone] = [
    startOf(), startOf({ state: "not-started", reason: "closed" }), startOf({ state: "unclear" }), startOf({ state: "started" }), startOf({ state: "started" }), startOf({ state: "started" }),
  ];
  const starts = [starting, failed, unclear, listed, hidden, gone];
  const thread = { key: "b".repeat(64), title: "T", state: "working" as const, startedAt: at, changedAt: at, link: null, start: { press: listed.press, kind: "idea" } };
  assert.deepEqual(ownStarts(starts, { state: "read", threads: [thread], more: 1, moreStarts: [hidden.press] }), [starting, failed, unclear, gone]);
  for (const list of [null, { state: "closed" }] as const) assert.deepEqual(ownStarts(starts, list), [starting, failed, unclear]);
  const { days } = hubTimeline([], [], "thread", "UTC", Date.parse(at), [thread], [failed]);
  assert.equal(hubEntryWords(days[0]?.items ?? []), "2 threads");
  for (const type of ["plan", "activity"] as const) {
    const shown = hubTimeline([], [], type, "UTC", Date.parse(at), [thread], [starting, failed, unclear, gone]).days.flatMap(({ items }) => items);
    assert.deepEqual(shown.map(({ key }) => key).sort(), [starting, failed, unclear].map(({ press }) => `start:${press}`).sort(), "a start without a thread is never hidden");
  }
});

test("a row says what is certain, and whether the text is still here", () => {
  assert.equal(startNote({ state: "starting", reason: null }, true), null);
  assert.equal(startNote({ state: "started", reason: null }, true), null, "a list from before the start says nothing about its thread");
  assert.match(startNote({ state: "started", reason: null }, true, true) ?? "", /does not list it/);
  assert.match(startNote({ state: "not-started", reason: "stopped" }, true) ?? "", /server stopped first, so nothing started/);
  assert.match(startNote({ state: "unclear", reason: null }, true) ?? "", /may be running.*won't start it again by itself/);
  assert.match(startNote({ state: "not-started", reason: "closed" }, true) ?? "", /isn't running, so nothing started\. Your text is kept/);
  assert.match(startNote({ state: "not-started", reason: "off" }, false) ?? "", /nothing started\. This page has only its title/);
});

test("starting another from an unclear start is a new press, which leaves that row and its text", async () => {
  let isLost = false;
  const { box, sent, page } = opened((request) => {
    if (isLost) return lost();
    return { state: "accepted", isNew: true, start: startOf({ press: request.press, title: titleOf(request.text), state: "unclear" }) };
  }, () => ({ state: "never" }));
  box.write("An idea\nwith more");
  await box.press(page);
  const [first] = sent;
  assert.ok(first !== undefined);
  isLost = true;
  await box.another(first.press, page);
  isLost = false;
  await box.another(first.press, page);
  const [, unsent, again] = sent;
  assert.ok(unsent !== undefined && again !== undefined);
  assert.notEqual(unsent.press, first.press);
  assert.equal(again.press, unsent.press, "a press that never arrived is sent under its own ID");
  assert.deepEqual(sent.map(({ text, replaces }) => [text, replaces]), [["An idea\nwith more", undefined], ["An idea\nwith more", undefined], ["An idea\nwith more", undefined]]);
  assert.deepEqual(Object.keys(box.now.kept).sort(), [first.press, again.press].sort());
});
