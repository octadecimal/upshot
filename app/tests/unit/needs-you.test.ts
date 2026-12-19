import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { ConnectionProblem } from "../../client/connection/index.ts";
import { bodyOf, type Draft, nextDraft, readDraft } from "../../client/needs-you/drafts.ts";
import { isDraftNeeded, repliesIn, situationOf } from "../../client/needs-you/situation.ts";
import { type Post, sendDraft } from "../../client/needs-you/send.ts";
import { agentPresence, changedWords, inOrder } from "../../client/needs-you/words.ts";
import { Refused } from "../../server/inbox/index.ts";
import { needsYou } from "../../shared/attention.ts";
import { editRequestSchema, type InboxSection, type Question, sendRequestSchema } from "../../shared/inbox.ts";
import { type AvailableProject, projectSectionSchema } from "../../shared/project.ts";
import { readDemo } from "./demo-server.ts";
import { newHome } from "./fixtures.ts";
import { HOUR, inPlace, openInboxIn, PC, QUESTION, replyTo } from "./inbox-fixture.ts";

const PHONE = { kind: "device", name: "Pocket phone" } as const;

/** A real inbox with one question, and what a page that looks at it knows. */
function setUp(asked: Partial<typeof QUESTION> = {}) {
  const open = openInboxIn();
  const agent = open.session("codex");
  const { id } = open.inbox.ask(agent, { ...QUESTION, ...asked });
  const question = (): Question => {
    const found = open.inbox.section().questions.find((one) => one.id === id);
    assert.ok(found !== undefined);
    return found;
  };
  const show = (draft: Draft | null) => situationOf(question(), open.inbox.section().replies, draft);
  return {
    ...open, agent, id, question, show,
    /** What the form holds after the person changed something in it. */
    type: (draft: Draft | null, changes: Partial<Pick<Draft, "option" | "note">>): Draft => {
      const situation = show(draft);
      assert.ok(situation.show === "form", situation.show);
      return nextDraft(question(), situation, changes, randomUUID());
    },
  };
}
type SetUp = ReturnType<typeof setUp>;

/** The server's routes without a network. `lose` drops the answer of the next request after the server acted on it. */
function server({ inbox }: SetUp) {
  const sent: string[] = [];
  const state = { lose: false };
  const post: Post = (name, schema, body) => {
    sent.push(name);
    try {
      const answer = name === "edit" ? inbox.edit(editRequestSchema.parse(body), PC) : inbox.send(sendRequestSchema.parse(body), PC, inPlace);
      if (state.lose) {
        state.lose = false;
        return Promise.reject(new ConnectionProblem("unreachable"));
      }
      return Promise.resolve(schema.parse(answer));
    } catch (error) {
      return Promise.reject(error instanceof Refused ? new ConnectionProblem("refused", error.code, error.message) : new Error("The test failed.", { cause: error }));
    }
  };
  return { post, sent, state };
}

/** Sends as the screen does: what is sent is kept with the draft before the request leaves. */
async function send(one: SetUp, post: Post, draft: Draft): Promise<{ draft: Draft; error: unknown }> {
  const kept = { ...draft, sent: [...draft.sent, bodyOf(draft)] };
  try {
    await sendDraft(post, one.id, draft);
    return { draft: kept, error: null };
  } catch (error) {
    return { draft: kept, error };
  }
}
const refusedWith = (code: string) => (error: unknown) => error instanceof ConnectionProblem && error.reason === "refused" && error.code === code;

test("a draft keeps one ID from the first letter on, and another one for other words of the question", () => {
  const one = setUp();
  const first = one.type(null, { note: "Keep" });
  const second = one.type(first, { note: "Keep both", option: "a" });
  assert.equal(second.id, first.id);
  assert.deepEqual(bodyOf(second), { option: "a", note: "Keep both" });

  one.inbox.revise(one.agent, one.id, { text: "Which change wins, and for how long?", reason: null });
  const changed = one.show(second);
  assert.ok(changed.show === "form" && changed.isOlder, "the text stays, for the new words of the question");
  assert.deepEqual([changed.draft?.note, changed.draft?.option], ["Keep both", null], "an option of the earlier words may mean something else now");
  const third = one.type(second, { option: "b" });
  assert.notEqual(third.id, first.id);
  assert.deepEqual([third.revision, third.note], [2, "Keep both"]);
});

test("what a draft sends has no control characters and no empty note", () => {
  const one = setUp();
  assert.deepEqual(bodyOf(one.type(null, { note: " a\u0007b\n\tc \r\n" })), { option: null, note: "ab\n\tc" });
  assert.deepEqual(bodyOf(one.type(null, { note: " \n", option: "a" })), { option: "a", note: null });
});

test("only a whole draft is read back from the browser's storage", () => {
  const draft = setUp().type(null, { note: "Keep" });
  assert.deepEqual(readDraft(JSON.stringify(draft)), draft);
  for (const text of [null, "", "{", "[]", JSON.stringify({ ...draft, id: "1" })]) assert.equal(readDraft(text), null);
});

test("a reply that was saved although its answer was lost is saved once when it is sent again", async () => {
  const one = setUp();
  const { post, state, sent } = server(one);
  state.lose = true;
  const lost = await send(one, post, one.type(null, { note: "Keep the edit" }));
  assert.ok(lost.error instanceof ConnectionProblem && lost.error.reason === "unreachable");
  const again = await send(one, post, lost.draft);
  assert.equal(again.error, null);
  assert.deepEqual(sent, ["send", "send"]);
  assert.deepEqual(one.inbox.section().replies.map(({ body, version }) => [body.note, version]), [["Keep the edit", 1]]);
  assert.equal(one.show(again.draft).show, "reply", "the page shows the saved reply in place of the draft");
});

test("words that changed after a lost answer reach the reply that was saved", async () => {
  const one = setUp();
  const { post, state, sent } = server(one);
  state.lose = true;
  const lost = await send(one, post, one.type(null, { note: "Keep the edit" }));
  const changed = { ...lost.draft, note: "Keep both" };
  // The page has not seen the saved reply yet.
  assert.equal((await send(one, post, changed)).error, null);
  assert.deepEqual(sent, ["send", "send", "edit"]);
  assert.deepEqual(one.inbox.section().replies.map(({ body, version }) => [body.note, version]), [["Keep both", 2]]);
});

test("after a lost answer the page knows its own reply, and more words are an edit of it", async () => {
  const one = setUp();
  const { post, state } = server(one);
  state.lose = true;
  const lost = await send(one, post, one.type(null, { note: "Keep the edit" }));
  const changed = { ...lost.draft, note: "Keep both" };
  const situation = one.show(changed);
  assert.ok(situation.show === "form" && situation.isEdit);
  assert.equal(situation.draft?.version, 1);
  // The same for an edit whose answer was lost.
  state.lose = true;
  const edited = await send(one, post, one.type(changed, {}));
  const more = one.show({ ...edited.draft, note: "Keep all three" });
  assert.ok(more.show === "form");
  assert.equal(more.draft?.version, 2);
});

test("an edit that loses to the agent keeps its text, and the data names the agent", async () => {
  const one = setUp();
  const { post } = server(one);
  one.inbox.send(replyTo(one.question()), PC, inPlace);
  const [reply] = one.inbox.section().replies;
  assert.ok(reply !== undefined);
  const draft = one.type({ id: reply.id, version: 1, revision: 1, option: "a", note: "", sent: [] }, { note: "Wait" });
  one.inbox.take(one.agent, null);
  const { error } = await send(one, post, draft);
  assert.ok(refusedWith("picked-up")(error));
  const situation = one.show(draft);
  assert.ok(situation.show === "kept" && situation.because === "picked-up");
  assert.deepEqual([situation.draft.note, situation.reply?.pickedUpBy], ["Wait", "codex"]);
});

test("an edit or a reply from another device is not overwritten unseen", async () => {
  const one = setUp();
  const { post } = server(one);
  const draft = one.type(null, { note: "From the PC" });
  const other = replyTo(one.question(), { option: null, note: "From the phone" });
  one.inbox.send(other, PHONE, inPlace);
  assert.ok(refusedWith("already-replied")((await send(one, post, draft)).error));
  const replied = one.show(draft);
  assert.ok(replied.show === "kept" && replied.because === "replied");

  const editing: Draft = { id: other.id, version: 1, revision: 1, option: null, note: "From the PC", sent: [] };
  one.inbox.edit({ id: other.id, version: 1, body: { option: "b", note: null } }, PHONE);
  const edited = one.show(editing);
  assert.ok(edited.show === "kept" && edited.because === "edited");
  assert.ok(refusedWith("edited")((await send(one, post, editing)).error));
  assert.equal(one.inbox.section().replies[0]?.body.option, "b");
});

test("text for a question that ended stays, and a draft that holds nothing does not", () => {
  const one = setUp();
  const draft = one.type(null, { note: "Keep" });
  one.inbox.withdraw(one.agent, one.id, "withdrawn");
  const situation = one.show(draft);
  assert.ok(situation.show === "kept" && situation.because === "closed");
  assert.equal(one.show({ ...draft, note: " " }).show, "closed");
});

test("a question for the chat never has a form", () => {
  const one = setUp({ answerIn: "chat" });
  assert.equal(one.show(null).show, "chat");
  assert.throws(() => one.inbox.send(replyTo(one.question()), PC, inPlace), (error) => error instanceof Refused && error.code === "chat-only");
});

test("a question that changed shows the reply that was not used", () => {
  const one = setUp();
  one.inbox.send(replyTo(one.question(), { option: null, note: "30 days" }), PC, inPlace);
  assert.equal(one.show(null).show, "reply");
  one.inbox.revise(one.agent, one.id, { text: "Which change wins, and for how long?", reason: "Time matters." });
  const situation = one.show(null);
  assert.ok(situation.show === "form");
  assert.deepEqual([situation.reply, situation.earlier?.body.note, situation.earlier?.outdatedBecause], [null, "30 days", "question-changed"]);
});

test("a draft is deleted once its reply arrived, or its question is gone", async () => {
  const one = setUp();
  const { post } = server(one);
  const typed = one.type(null, { note: "Keep" });
  assert.equal(isDraftNeeded(typed, one.id, one.inbox.section()), true);
  const { draft } = await send(one, post, typed);
  assert.equal(isDraftNeeded(draft, one.id, one.inbox.section()), false);
  assert.equal(isDraftNeeded({ ...draft, note: "More" }, one.id, one.inbox.section()), true);
  assert.equal(isDraftNeeded(typed, one.id, { questions: [], replies: [], readPlans: [] }), false);
});

test("the words that are new in a question are marked, and nothing else", () => {
  assert.deepEqual(changedWords("What is the largest upload we accept?", "What is the largest upload we accept, and should video have a higher limit?"),
    ["What is the largest upload we accept", ", and should video have a higher limit", "?"]);
  assert.deepEqual(changedWords("Keep it?", "Keep it?"), ["Keep it?", "", ""]);
  assert.deepEqual(changedWords("a a", "a a a"), ["a a", " a", ""]);
  assert.deepEqual(changedWords("Yes", "No"), ["", "No", ""]);
});

const sections = await readDemo(newHome());
const inbox: InboxSection = sections.flatMap((section) => section.name === "inbox" ? [section.data] : [])[0] ?? { questions: [], replies: [], readPlans: [] };
const projects = sections.flatMap((section) => "state" in section.data ? [section.data] : []);
const byRef = (ref: string) => {
  const question = inbox.questions.find(({ sliceRef }) => sliceRef === ref);
  assert.ok(question !== undefined);
  return question;
};
const projectOf = ({ projectId }: Question): AvailableProject => {
  const project = projects.find(({ id }) => id === projectId);
  assert.ok(project?.state === "available");
  return project;
};

test("whether an agent runs is known only from a current report of its own task", () => {
  const presence = (ref: string) => agentPresence(byRef(ref), projectOf(byRef(ref)));
  assert.deepEqual(["sync/3", "media/2", "search/3"].map(presence), ["running", "running", "idle"]);
  const question = byRef("sync/3");
  const project = projectOf(question);
  assert.equal(agentPresence({ ...question, sliceRef: null }, project), "unknown");
  assert.equal(agentPresence(question, undefined), "unknown");
  const stale = projectSectionSchema.parse({ ...project, tasks: project.tasks.map((task) => ({ ...task, evidence: "stale" })) });
  assert.equal(agentPresence(question, stale), "unknown", "an old report does not tell that the session ended");
  const other = projectSectionSchema.parse({ ...project, tasks: project.tasks.map((task) => ({ ...task, harness: "codex" })) });
  assert.equal(agentPresence(question, other), "unknown", "another agent's task says nothing about this one");
});

test("questions come before changed questions, and an agent that waits before one that is idle", () => {
  assert.deepEqual(inOrder(needsYou(inbox, projects).questions, projects).map(({ sliceRef }) => sliceRef), ["sync/3", "search/3", "media/2"]);
});

test("the replies are listed with the latest change first, without those to a dismissed question", () => {
  const one = setUp();
  one.inbox.send(replyTo(one.question()), PC, inPlace);
  one.clock.now += HOUR;
  const { id } = one.inbox.ask(one.agent, { ...QUESTION, projectId: "b".repeat(64) });
  const second = one.inbox.section().questions.find((question) => question.id === id);
  assert.ok(second !== undefined);
  one.inbox.send(replyTo(second), PC, inPlace);
  const listed = (projectId: string | null) => repliesIn(one.inbox.section(), projectId).map(({ question }) => question?.id);
  assert.deepEqual(listed(null), [id, one.id]);
  assert.deepEqual(listed(QUESTION.projectId), [one.id]);
  one.inbox.dismiss(id);
  assert.deepEqual(listed(null), [one.id]);
  one.clock.now += HOUR;
  const third = one.inbox.ask(one.session(), { ...QUESTION, text: "A third question" });
  one.inbox.send(replyTo(third), PC, inPlace);
  assert.deepEqual(listed(null), [third.id, one.id]);
  one.clock.now += HOUR;
  one.inbox.take(one.agent, null);
  assert.deepEqual(listed(null), [one.id, third.id], "what an agent just took comes before what was sent later");
});
