import assert from "node:assert/strict";
import { test } from "node:test";

import { ConnectionProblem } from "../../client/connection/index.ts";
import { ReplyBoxes } from "../../client/hub/reply-box.ts";
import { APPROVAL_LOST, APPROVAL_NOT_SENT, APPROVAL_OFF, approvalOutcome, cannotApprove } from "../../client/hub/reply-words.ts";
import { StartBox } from "../../client/hub/start-box.ts";
import { blockedWords, buildCaution, editedWords, kindOfBox } from "../../client/hub/start-words.ts";
import { type HubSection, hubSectionSchema } from "../../shared/hub.ts";
import { type ApprovalRequest, approvalRequestSchema, approvalWords, type HubReply, replyReasonSchema } from "../../shared/hub-replies.ts";
import { buildSentence, type HubStart, type HubThread, type StartRequest, startRequestSchema, type ThreadMessages, titleOf } from "../../shared/hub-threads.ts";

const project = "a".repeat(64);
const run = "run-1";
const at = "2026-12-20T12:00:00.000Z";
const lost = () => { throw new ConnectionProblem("unreachable"); };

const sliceOf = (id: string, state: string, more: object = {}) => ({
  id, ref: `sync/${id}`, title: `Part ${id}`, state, authorizedOn: null, merge: null, gates: null, anchor: `slice-${id}`, dependsOn: [], plan: "sync.md", summary: "", url: null, prs: [],
  ready: false, authorizedAt: null, startedAt: null, mergedAt: null, mergePr: null, ...more,
});
const hubWith = (slices: object[], plan: string | null = "active"): HubSection => hubSectionSchema.parse({
  id: project, name: "Atlas", status: "available", branch: "main", commit: "a".repeat(40), noPlans: false, history: "available", problems: [],
  plans: [{ name: "sync.md", title: "Sync", state: plan, startedAt: null, completedAt: null, firstSeenAt: null, unreadableSlices: 0 }], slices,
});
const HUB = hubWith([
  sliceOf("1", "proposed", { gates: "A review", dependsOn: [{ text: "Slice 2", resolved: false, target: "sync/2" }] }), sliceOf("2", "authorized"), sliceOf("3", "in progress"),
  sliceOf("4", "merged"),
]);

function startBox(answer: (request: StartRequest) => unknown = (request) => ({
  state: "accepted", isNew: true,
  start: { press: request.press, title: titleOf(request.text), kind: request.kind, pressedAt: at, state: "starting", reason: null, thread: null } satisfies HubStart,
})) {
  const sent: StartRequest[] = [];
  const box = new StartBox(project, async (method, _path, schema, body) => {
    await Promise.resolve();
    assert.equal(method, "POST");
    const request = startRequestSchema.parse(body);
    sent.push(request);
    return schema.parse(await answer(request));
  }, () => Promise.resolve());
  return { box, sent, page: { run, accepted: () => undefined } };
}

test("Build this slice only writes the one sentence, and Enter then sends it as a build", async () => {
  const { box, sent, page } = startBox();
  assert.equal(box.fill("sync/2"), true);
  await Promise.resolve();
  assert.deepEqual([sent, box.now.text, box.now.request, kindOfBox(box.now)], [[], "Use upshot-build to build sync/2.", "sync/2", "build"], "the button alone sends nothing");
  await Promise.all([box.press(page), box.press(page)]);
  assert.deepEqual(sent, [{ project, press: sent[0]?.press, run, kind: "build", text: buildSentence("sync/2") }]);
  assert.deepEqual([box.now.text, box.now.request], ["", null]);
});

test("any change to the sentence makes it an ordinary message, and the page says so", async () => {
  const { box, sent, page } = startBox();
  box.fill("sync/2");
  for (const edited of [`${buildSentence("sync/2")} `, `${buildSentence("sync/2")}\nThen merge it.`, "Use upshot-build to build sync/1.", "use upshot-build to build sync/2."]) {
    box.write(edited);
    assert.notEqual(kindOfBox(box.now), "build", edited);
    assert.equal(box.now.request, "sync/2", "the page still knows what was changed");
  }
  assert.match(editedWords("sync/2"), /no longer the exact request to build sync\/2.*ordinary message, without a code/);
  // Writing the sentence back by hand is the same request again.
  box.write(buildSentence("sync/2"));
  assert.equal(kindOfBox(box.now), "build");
  box.write(`${buildSentence("sync/2")} And look at the tests.`);
  box.choose("idea");
  await box.press(page);
  assert.deepEqual(sent.map(({ kind }) => kind), ["idea"]);
  // A sentence that the person typed, with no press of the button, is an ordinary message too.
  box.write(buildSentence("sync/2"));
  assert.deepEqual([box.now.request, kindOfBox(box.now)], [null, "idea"]);
  // An emptied box forgets the request.
  box.fill("sync/2");
  box.write("");
  box.write(buildSentence("sync/2"));
  assert.equal(kindOfBox(box.now), "idea");
});

test("the button cannot change a box that is sending", async () => {
  const answered = Promise.withResolvers<undefined>();
  const { box, sent, page } = startBox(async (request) => {
    await answered.promise;
    return { state: "accepted", isNew: true, start: { press: request.press, title: "x", kind: request.kind, pressedAt: at, state: "starting", reason: null, thread: null } };
  });
  box.write("An idea");
  const pressed = box.press(page);
  assert.equal(box.fill("sync/2"), false);
  assert.equal(box.now.text, "An idea");
  answered.resolve(undefined);
  await pressed;
  assert.deepEqual(sent.map(({ kind, text }) => [kind, text]), [["idea", "An idea"]]);
});

test("a build is held when its slice is no longer one to build, and the page never promises that work starts", () => {
  const text = buildSentence("sync/1");
  assert.equal(blockedWords(text, "build", HUB, "sync/1"), null);
  for (const [hub, request] of [[HUB, "sync/3"], [HUB, "sync/4"], [HUB, "sync/9"], [hubWith([sliceOf("1", "proposed")], "superseded"), "sync/1"]] as const) {
    assert.match(blockedWords(buildSentence(request), "build", hub, request) ?? "", /no longer shows .* as proposed or authorized/, request);
  }
  assert.match(blockedWords(text, "build", { id: project, name: "A", status: "unavailable", reason: "no-default-branch" }, "sync/1") ?? "", /A build can't start here/);
  assert.equal(blockedWords(`${text} more`, "idea", HUB, "sync/4"), null, "an edited one goes as an ordinary message");
  assert.match(buildCaution(HUB, "sync/1"), /^sync\/1 is only proposed, has a gate and waits for another slice\. The build checks by its own rules/);
  assert.match(buildCaution(HUB, "sync/2"), /^The build checks by its own rules whether it may work on this slice, so this does not promise that work starts\.$/);
});

const thread: HubThread = { key: "b".repeat(64), title: "Thread", state: "working", startedAt: at, changedAt: at, link: null };
const pull = { host: "github.com", repository: "acme/atlas", number: 7 };
const read = (questions = 0, permissions = 0): ThreadMessages => ({ state: "read", messages: [], waiting: { questions, permissions, digest: "7".repeat(64) }, seen: "5".repeat(64) });
const replyOf = (changes: Partial<HubReply> = {}): HubReply => ({ attempt: 1, state: "sent", reason: null, isOther: false, ...changes });

function approvals(answer: (request: ApprovalRequest) => unknown, about: () => unknown = () => ({ state: "known", reply: replyOf() })) {
  const [sent, asked]: [ApprovalRequest[], string[]] = [[], []];
  const boxes = new ReplyBoxes(project, async (method, path, schema, body) => {
    await Promise.resolve();
    if (method === "POST") {
      assert.equal(path, "/api/hub-threads/replies/approval");
      assert.ok(!("text" in z(body)), "the page sends no text for an approval");
      const request = approvalRequestSchema.parse(body);
      sent.push(request);
      return schema.parse(await answer(request));
    }
    asked.push(path);
    return schema.parse(await about());
  }, () => Promise.resolve());
  return { boxes, box: boxes.of(thread), sent, asked, marks: () => boxes.marked.get({ noproxy: true }).map(({ mark }) => mark) };
}
const z = (body: unknown): object => typeof body === "object" && body !== null ? body : {};
const accepted = ({ attempt }: ApprovalRequest) => ({ state: "accepted", reply: replyOf({ attempt, state: "sending" }) });

test("one press sends one approval that names the pull request and what the page showed, and leaves the box's text alone", async () => {
  const { box, sent } = approvals(accepted);
  box.write("A draft", read().state === "read" ? { questions: 0, permissions: 0, digest: "7".repeat(64) } : null);
  await Promise.all([box.approve(pull, read(), run), box.approve(pull, read(), run), box.approve({ ...pull, number: 8 }, read(), run)]);
  assert.deepEqual(sent, [{ project, thread: thread.key, press: sent[0]?.press, run, attempt: 1, shown: "7".repeat(64), seen: "5".repeat(64), ...pull }]);
  assert.deepEqual([box.now.text, box.now.phase, box.now.approval], ["A draft", "ready", { pull: "github.com/acme/atlas#7", outcome: { kind: "sent", words: "Sent. What the thread does with it shows in T3 Code." } }]);
  await box.approve(pull, read(), run);
  assert.notEqual(sent[1]?.press, sent[0]?.press, "a later press is a new one");
});

test("nothing is sent while a question or a permission request waits, or before the thread was read", async () => {
  const { box, sent } = approvals(accepted);
  const unclear: ThreadMessages = { state: "read", messages: [], waiting: null };
  // A server that did not say which messages it gave: the page cannot say what the person saw.
  const unseen: ThreadMessages = { state: "read", messages: [], waiting: { questions: 0, permissions: 0, digest: "7".repeat(64) } };
  for (const answer of [null, read(1), read(0, 1), read(1, 1), unclear, unseen, { state: "closed" } as const]) {
    await box.approve(pull, answer, run);
    assert.notEqual(cannotApprove(answer), null);
  }
  assert.deepEqual([sent, box.now.approval], [[], null]);
  assert.match(cannotApprove(read(1)) ?? "", /^A question waits in this thread, so the Hub sends no approval/);
  assert.match(cannotApprove(read(0, 1)) ?? "", /^A permission request waits/);
  assert.equal(cannotApprove(read()), null);
});

test("a press that never arrived goes again as the same one, and one that may have arrived is never sent again by itself", async () => {
  let answer: (request: ApprovalRequest) => unknown = lost;
  let known: unknown = { state: "never" };
  const { box, sent, marks } = approvals((request) => answer(request), () => known);
  const outcome = () => box.now.approval?.outcome;
  await box.approve(pull, read(), run);
  assert.deepEqual([box.now.approval?.outcome, box.now.ended], [{ kind: "not-sent", words: APPROVAL_NOT_SENT }, 0]);
  answer = accepted;
  known = { state: "known", reply: replyOf({ attempt: 2, state: "unclear" }) };
  await box.approve(pull, read(), run);
  assert.deepEqual(sent.map(({ press, attempt }) => [press === sent[0]?.press, attempt]), [[true, 1], [true, 2]]);
  assert.deepEqual([box.now.approval?.outcome?.kind, marks(), sent.length], ["unclear", ["unclear"], 2]);
  assert.match(box.now.approval?.outcome?.words ?? "", /may not have arrived\. The Hub won't send it again by itself/);
  // The server took the press and then says nothing of it.
  known = { state: "never" };
  await box.approve({ ...pull, number: 8 }, read(), run);
  assert.deepEqual(box.now.approval, { pull: "github.com/acme/atlas#8", outcome: { kind: "unclear", words: APPROVAL_LOST } });
  // The switch is off, or the server refuses.
  answer = () => ({ state: "off" });
  await box.approve(pull, read(), run);
  assert.equal(outcome()?.words, APPROVAL_OFF);
  answer = () => { throw new ConnectionProblem("refused", "busy", "Another reply is on its way to this thread."); };
  await box.approve(pull, read(), run);
  assert.deepEqual(outcome(), { kind: "not-sent", words: "Another reply is on its way to this thread." });
});

test("what the page says about an approval never claims a check, a commit or a merge", () => {
  const said = [
    ...(["sending", "unclear", "sent", "answered"] as const).map((state) => approvalOutcome(replyOf({ state })).words),
    ...replyReasonSchema.options.map((reason) => approvalOutcome(replyOf({ state: "not-sent", reason })).words),
    APPROVAL_LOST, APPROVAL_NOT_SENT, APPROVAL_OFF, cannotApprove(null), cannotApprove(read(1, 1)),
  ];
  for (const words of said) assert.doesNotMatch(words ?? "", /merged|checks? (?:passed|are green|is green)|\bgreen\b|ready to merge|is ready|\bhead\b|approved/i, words ?? "");
  assert.equal(approvalOutcome(replyOf({ state: "sent" })).kind, "sent");
  assert.match(approvalOutcome(replyOf({ state: "not-sent", reason: "waiting" })).words, /question or a permission request waits/);
  assert.match(approvalOutcome(replyOf({ state: "not-sent", reason: "not-open" })).words, /does not list this pull request as open/);
  assert.match(approvalOutcome(replyOf({ state: "not-sent", reason: "changed" })).words, /before you press\.$/);
  assert.equal(approvalOutcome(replyOf({ state: "not-sent", reason: "new-messages" })).words, "This thread has newer messages than this page showed, so nothing was sent. Read them, and press again if it still holds.");
  // An approval that T3 took as an answer is no approval, and the page says so.
  assert.deepEqual(approvalOutcome(replyOf({ state: "answered" })), {
    kind: "other", words: "A question came up in the last moment, and this went to the thread as its answer. It does not count as an approval: the Hub deleted its code. Look at the thread in T3 Code.",
  });
  // The text that is sent says which revision, and that another thread may own the merge.
  assert.equal(approvalWords("acme/atlas", 7), "Tested, merge #7 in acme/atlas. This approves the revision I was last given for testing, and no later one. If another thread owns the merge, pass this on to it with the code.");
});
