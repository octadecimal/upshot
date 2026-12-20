import { randomUUID } from "node:crypto";

import { type Browser, expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { type AgentSession, Inbox, type NewQuestion } from "../../server/inbox/index.ts";
import type { InboxSection, Question } from "../../shared/inbox.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened } from "./built-server.ts";
import { enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
import { test as served } from "./demo-site.ts";

/** Each test starts signed in to a server of its own, over the demo's data. */
const fixtures = {
  page: async ({ page, demo }: { page: Page; demo: DemoServer }, use: (page: Page) => Promise<void>) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
};
const test = mergeTests(served, checked).extend(fixtures);
/** Without the check for errors on the page: a browser reports each request that was refused or lost. */
const lossy = served.extend(fixtures);

const atlas = idOf(0xa1);
const HOUR = 60 * 60_000;
const KEEP_EDIT = { id: "a", label: "Keep the edit", effect: "The record comes back.", suggested: true };
const KEEP_DELETE = { id: "b", label: "Keep the delete", effect: null, suggested: false };
const QUESTION: NewQuestion = {
  projectId: atlas, plan: "sync.md", sliceRef: "sync/3", text: "Which change wins here?", detail: "The plan does not say.",
  options: [KEEP_EDIT, KEEP_DELETE], allowText: true, answerIn: "dashboard",
};

/** An agent's session with the demo's server, as the commands use it. `ago` sets its clock back. */
function agentOf({ data }: DemoServer, { provider = "claude", ago = 0 }: { provider?: AgentSession["provider"]; ago?: number } = {}) {
  const inbox = new Inbox(data.database, () => data.now() - ago);
  const session: AgentSession = { id: randomUUID(), provider };
  inbox.addSession(session, randomUUID());
  const taken: string[] = [];
  return {
    ask: (changes: Partial<NewQuestion> = {}) => inbox.ask(session, { ...QUESTION, ...changes }),
    revise: ({ id }: Question, text: string, reason: string | null = null) => inbox.revise(session, id, { text, reason }),
    withdraw: ({ id }: Question) => inbox.withdraw(session, id, "withdrawn"),
    take: () => {
      const all = inbox.take(session, null);
      taken.push(...all.replies.map(({ reply }) => reply.id));
      return all;
    },
    finish: (result: string) => { for (const id of taken) inbox.finish(session, id, result); },
  };
}

function inboxOf({ data }: DemoServer): InboxSection {
  return new Inbox(data.database, data.now).section();
}

function repliesTo(demo: DemoServer, question: Question) {
  return inboxOf(demo).replies.filter(({ target }) => target.kind === "question" && target.questionId === question.id);
}

const addressOf = ({ id, projectId }: Question) => `/question?project=${projectId}&question=${id}`;
async function open(page: Page, demo: DemoServer, question: Question): Promise<void> {
  await page.goto(demo.address + addressOf(question));
  await expect(page.getByRole("heading", { name: question.text })).toBeVisible();
}
const option = (page: Page, name: string) => page.getByRole("radio", { name });
const note = (page: Page) => page.getByRole("textbox", { name: "Add a note, or write your own answer" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const part = (page: Page, name: string) => page.getByRole("region", { name });

test("a person answers, changes the answer, and sees the agent read it and use it @smoke", async ({ page, demo }) => {
  const agent = agentOf(demo);
  const question = agent.ask();
  await page.goto(`${demo.address}/needs-you`);
  await page.getByRole("main").getByRole("link", { name: "Which change wins here?" }).click();
  await expect(page.getByRole("heading", { name: "Which change wins here?" })).toBeVisible();
  await expect(button(page, "Send reply"), "an empty reply says nothing").toBeDisabled();
  await option(page, "Keep the edit").check();
  await note(page).fill("Only for text.");
  await button(page, "Send reply").click();
  await expect(part(page, "Your reply")).toContainText("Keep the edit");
  await expect(part(page, "Your reply")).toContainText("Only for text.");
  await expect(part(page, "What became of it")).toContainText("Waiting for Claude to read it");
  await expect(page.locator(":focus"), "the focus goes to what took the button's place").toContainText("Keep the edit");
  expect(repliesTo(demo, question)).toMatchObject([{ state: "waiting", version: 1, body: { option: "a", note: "Only for text." } }]);

  await button(page, "Change reply").click();
  await expect(option(page, "Keep the edit")).toBeChecked();
  await option(page, "Keep the delete").check();
  await button(page, "Send the change").click();
  await expect(part(page, "Your reply")).toContainText("Keep the delete");
  expect(repliesTo(demo, question)).toMatchObject([{ state: "waiting", version: 2, body: { option: "b", note: "Only for text." } }]);

  agent.take();
  await expect(part(page, "What became of it")).toContainText("Claude picked it up");
  await expect(button(page, "Change reply")).toBeHidden();
  agent.finish("The delete wins now.");
  await expect(part(page, "What the agent did")).toContainText("The delete wins now.");
  await expect(part(page, "What became of it").getByRole("heading", { name: "Done" })).toBeVisible();
});

test("an edit that loses to the agent says who was first, and keeps the words to copy", async ({ page, demo }) => {
  const agent = agentOf(demo, { provider: "codex" });
  const question = agent.ask();
  await open(page, demo, question);
  await note(page).fill("The first answer.");
  await button(page, "Send reply").click();
  await button(page, "Change reply").click();
  await note(page).fill("A better answer.");
  agent.take();
  await expect(page.getByRole("heading", { name: "Codex already picked this up" })).toBeVisible();
  await expect(page.getByText("A better answer.")).toBeVisible();
  await expect(button(page, "Copy text")).toBeVisible();
  await expect(button(page, "Send the change")).toBeHidden();
  await expectSound(page, "the lost race");
  await page.reload();
  await expect(page.getByText("A better answer."), "the words stay after a reload").toBeVisible();
  expect(repliesTo(demo, question)).toMatchObject([{ state: "picked-up", body: { note: "The first answer." } }]);
  await button(page, "Delete it").click();
  await expect(page.getByText("A better answer.")).toBeHidden();
  await expect(part(page, "Your reply")).toContainText("The first answer.");
});

lossy("an edit that the server refuses, because the agent was first, keeps its words too", async ({ page, demo }) => {
  const agent = agentOf(demo);
  const question = agent.ask();
  await open(page, demo, question);
  await note(page).fill("The first answer.");
  await button(page, "Send reply").click();
  await button(page, "Change reply").click();
  await note(page).fill("A better answer.");
  // The agent takes it while the edit is on its way.
  await page.route("**/api/inbox/edit", async (route) => {
    agent.take();
    await route.continue();
  });
  await button(page, "Send the change").click();
  await expect(page.getByRole("heading", { name: "Claude already picked this up" })).toBeVisible();
  await expect(page.getByText("A better answer.")).toBeVisible();
});

test("a question whose agent is gone can be dismissed, and the agent hears of it", async ({ page, demo }) => {
  const agent = agentOf(demo);
  const question = agent.ask();
  await open(page, demo, question);
  await button(page, "Dismiss question").click();
  const dialog = page.getByRole("dialog", { name: "Dismiss this question?" });
  await expect(dialog).toContainText("sees that you dismissed the question when it next looks");
  await expectSound(page, "the question before a dismissal");
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(dialog).toBeHidden();
  await expect(button(page, "Dismiss question")).toBeFocused();
  await button(page, "Dismiss question").click();
  await dialog.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByRole("heading", { name: "This question was dismissed" })).toBeVisible();
  await expect(button(page, "Send reply")).toBeHidden();
  await page.goto(`${demo.address}/needs-you`);
  await expect(page.getByRole("main").getByRole("link", { name: "A record was edited" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Which change wins here?" })).toBeHidden();
  expect(agent.take().dismissed).toMatchObject([{ id: question.id }]);
});

test("a question that changes shows what is new, and keeps the words that were written for it", async ({ page, demo }) => {
  const agent = agentOf(demo);
  const question = agent.ask();
  await open(page, demo, question);
  await option(page, "Keep the edit").check();
  await note(page).fill("My earlier words.");
  await button(page, "Send reply").click();
  await expect(part(page, "Your reply")).toBeVisible();
  agent.revise(question, "Which change wins here, and for how long?", "I also need the time.");
  await expect(page.getByRole("heading", { name: "The question changed" })).toBeVisible();
  await expect(page.getByRole("insertion")).toHaveText(", and for how long");
  await page.getByText("Earlier question and your reply").click();
  await expect(page.getByText("Which change wins here?", { exact: true })).toBeVisible();
  await expect(page.getByText("I also need the time.")).toBeVisible();
  await expect(option(page, "Keep the edit"), "nothing is chosen for the new words").not.toBeChecked();
  await expectSound(page, "a changed question");
  await button(page, "Use my earlier reply as the note").click();
  await expect(note(page)).toHaveValue("Keep the edit\n\nMy earlier words.");
  agent.revise(question, "Which change wins here, and until when?");
  await expect(page.getByRole("insertion")).toHaveText("until when");
  await expect(note(page), "a change while writing keeps the note").toHaveValue("Keep the edit\n\nMy earlier words.");
  await button(page, "Send reply").click();
  await expect(part(page, "What became of it")).toContainText("Waiting for Claude");
  expect(repliesTo(demo, question)).toMatchObject([{ state: "outdated" }, { state: "waiting", target: { revision: 3 } }]);
});

test("two presses in a row save one reply", async ({ page, demo }) => {
  const question = agentOf(demo).ask();
  await open(page, demo, question);
  await option(page, "Keep the edit").check();
  let sent = 0;
  await page.route("**/api/inbox/send", async (route) => {
    sent += 1;
    await route.continue();
  });
  await button(page, "Send reply").evaluate((one: { click: () => void }) => { one.click(); one.click(); });
  await expect(part(page, "Your reply")).toBeVisible();
  expect(sent).toBe(1);
  expect(repliesTo(demo, question)).toHaveLength(1);
});

lossy("an answer that gets lost after the reply was saved still leads to one reply", async ({ page, demo }) => {
  const question = agentOf(demo).ask();
  await open(page, demo, question);
  await note(page).fill("Words that were saved.");
  // The server saves the reply, and neither its answer nor the news of it reaches the page.
  const { sections } = demo.data;
  const set = sections.set.bind(sections);
  sections.set = (content) => { if (content.name !== "inbox") set(content); };
  const requests: unknown[] = [];
  await page.route("**/api/inbox/send", async (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length > 1) return route.continue();
    await route.fetch();
    await route.abort("connectionreset");
  });
  await button(page, "Send reply").click();
  await expect(page.getByText(/may not be saved/)).toBeVisible();
  await expect(note(page)).toHaveValue("Words that were saved.");
  expect(repliesTo(demo, question)).toHaveLength(1);
  await page.reload();
  await expect(note(page), "also after a reload").toHaveValue("Words that were saved.");
  await button(page, "Send reply").click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1], "the same reply is sent again").toEqual(requests[0]);
  expect(repliesTo(demo, question)).toMatchObject([{ version: 1, body: { note: "Words that were saved." } }]);
  sections.set = set;
  set({ name: "inbox", data: inboxOf(demo) });
  await expect(part(page, "Your reply")).toContainText("Words that were saved.");
});

lossy("while the PC is away nothing can be sent, and the words are there when it is back", async ({ page, demo }) => {
  const question = agentOf(demo).ask();
  await open(page, demo, question);
  await demo.stop();
  await expect(page.getByText(/^Can't send/)).toBeVisible();
  await note(page).fill("Written without a connection.");
  await expect(button(page, "Send reply")).toBeDisabled();
  await expect(button(page, "Dismiss question")).toBeDisabled();
  await expect(page.getByText(/Your draft stays/)).toBeVisible();
  await expectSound(page, "a question while the PC is away");
  expect(await page.evaluate("Object.keys(localStorage).filter((name) => name.startsWith('upshot.reply-draft.')).length")).toBe(1);
});

for (const [code, status, message] of [["busy", 503, "The data is in use. Try again in a moment."], ["invalid-body", 400, "Choose one of the question's own options."]] as const) {
  lossy(`a refusal shows its reason and keeps the words: ${code}`, async ({ page, demo }) => {
    const question = agentOf(demo).ask();
    await open(page, demo, question);
    await note(page).fill("Words to keep.");
    await page.route("**/api/inbox/send", (route) => route.fulfill({ status, json: { error: { code, message } } }), { times: 1 });
    await button(page, "Send reply").click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByText(/^Can't send/), "the server answered, so it is not away").toBeHidden();
    await expect(note(page)).toHaveValue("Words to keep.");
    await page.reload();
    await expect(note(page)).toHaveValue("Words to keep.");
    await note(page).press("Control+Enter");
    await expect(part(page, "Your reply")).toContainText("Words to keep.");
  });
}

test("a draft is there after a reload, each question has its own, and a sent one is deleted", async ({ page, demo }) => {
  const agent = agentOf(demo);
  const [one, other] = [agent.ask(), agent.ask({ text: "Another question?" })];
  await open(page, demo, one);
  await option(page, "Keep the delete").check();
  await note(page).fill("Half a thought");
  await page.reload();
  await expect(note(page)).toHaveValue("Half a thought");
  await expect(option(page, "Keep the delete")).toBeChecked();
  await open(page, demo, other);
  await expect(note(page)).toHaveValue("");
  await open(page, demo, one);
  await button(page, "Send reply").click();
  await expect(part(page, "Your reply")).toBeVisible();
  await expect.poll(() => page.evaluate("Object.keys(localStorage).filter((name) => name.startsWith('upshot.reply-draft.')).length")).toBe(0);
});

test("markup in a question and a reply is only text", async ({ page, demo }) => {
  const markup = "<img src=x onerror=alert(1)> **bold** <b>tag</b>";
  const agent = agentOf(demo);
  const question = agent.ask({ text: markup, detail: `Detail ${markup}`, options: [{ ...KEEP_EDIT, label: `Option ${markup}`, effect: `Effect ${markup}` }, KEEP_DELETE] });
  await page.goto(`${demo.address}/needs-you`);
  await expect(page.getByRole("main").getByRole("link", { name: markup })).toBeVisible();
  await open(page, demo, question);
  for (const text of [`Detail ${markup}`, `Option ${markup}`, `Effect ${markup}`]) await expect(page.getByText(text, { exact: true })).toBeVisible();
  await option(page, `Option ${markup}`).check();
  await note(page).fill(`Note ${markup}`);
  await button(page, "Send reply").click();
  await expect(part(page, "Your reply")).toContainText(`Option ${markup}`);
  await expect(part(page, "Your reply")).toContainText(`Note ${markup}`);
  agent.take();
  agent.finish(`Result ${markup}`);
  await expect(part(page, "What the agent did")).toContainText(`Result ${markup}`);
  expect(await page.locator("main img, main b:text-is('tag')").count()).toBe(0);
});

lossy("a question for the chat has no form, and a write to it is refused", async ({ page, demo }) => {
  const question = agentOf(demo).ask({ text: "May I merge this?", options: [], allowText: false, answerIn: "chat" });
  await page.goto(`${demo.address}/needs-you`);
  await expect(page.getByRole("heading", { level: 1 }), "it is not counted").toHaveText(/^(4 things need you|Questions and replies)$/);
  await page.getByRole("main").getByRole("link", { name: "May I merge this?" }).click();
  await expect(page.getByText(/^Answer this in Claude's chat/)).toBeVisible();
  await expect(page.locator("form, textarea, [type=radio]")).toHaveCount(0);
  await expect(button(page, "Send reply")).toBeHidden();
  const refusal = await page.evaluate(`fetch("/api/inbox/send", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + JSON.parse(localStorage.getItem("upshot.sign-in")).token },
    body: ${JSON.stringify(JSON.stringify({ id: randomUUID(), target: { kind: "question", questionId: question.id, revision: 1 }, body: { option: null, note: "Yes" } }))},
  }).then(async (answer) => [answer.status, (await answer.json()).error.code])`);
  expect(refusal).toEqual([403, "chat-only"]);
  expect(repliesTo(demo, question)).toEqual([]);
});

test("a pickup without a result for two hours can be closed", async ({ page, demo }) => {
  const agent = agentOf(demo, { ago: 3 * HOUR });
  const question = agent.ask();
  new Inbox(demo.data.database, () => demo.data.now() - 3 * HOUR)
    .send({ id: randomUUID(), target: { kind: "question", questionId: question.id, revision: 1 }, body: { option: "a", note: null } }, { kind: "pc" }, () => "version-gone");
  agent.take();
  await open(page, demo, question);
  await expect(part(page, "What became of it")).toContainText("Picked up, no result");
  await button(page, "Close without a result").click();
  const dialog = page.getByRole("dialog", { name: "Close this without a result?" });
  await expect(dialog).toContainText("it sees that you closed this");
  await dialog.getByRole("button", { name: "Close it" }).click();
  await expect(part(page, "What became of it")).toContainText("Closed by you");
  await expect(button(page, "Close without a result")).toBeHidden();
  expect(() => { agent.finish("Too late."); }).toThrow(/^The person closed this/);
});

test("what was sent is listed with its state, and a comment leads to its paragraph", async ({ page, demo }) => {
  await page.goto(`${demo.address}/replies`);
  const main = page.getByRole("main");
  for (const [name, state] of [["Should a finished checklist", "Waiting"], ["Should old keys", "Picked up"], ["How long should a saved cart", "Done"]] as const) {
    await expect(main.getByRole("link", { name }).filter({ hasText: state })).toBeVisible();
  }
  const comment = main.getByRole("link", { name: "Keep it simple here: the later change wins." });
  await expect(comment).toContainText("Outdated");
  await expect(comment).toHaveAttribute("href", /^\/plan\?project=\w+&plan=sync\.md.*&comment=00000000-0000-4000-8000-200000000014$/);
});

test("two sessions show the same state within two seconds", async ({ page, demo, browser }, { annotations }) => {
  const agent = agentOf(demo);
  const question = agent.ask();
  const other = await secondSession(browser, demo, question);
  await open(page, demo, question);
  // The other page's clock stands still, and then moves by exactly two seconds for each change.
  await other.clock.pauseAt(Date.now() + 60_000);
  const within2s = async (check: () => Promise<void>) => {
    await other.clock.runFor(2000);
    await check();
  };
  await note(page).fill("The same for both.");
  await button(page, "Send reply").click();
  await expect(part(page, "Your reply")).toBeVisible();
  await within2s(() => expect(part(other, "Your reply")).toContainText("The same for both."));
  agent.take();
  await within2s(() => expect(part(other, "What became of it")).toContainText("Claude picked it up"));
  await expect(part(page, "What became of it")).toContainText("Claude picked it up");
  await other.clock.resume();
  const before = performance.now();
  agent.finish("Used it.");
  await Promise.all([page, other].map((one) => one.getByText("Used it.").waitFor()));
  annotations.push({ type: "both sessions show a change", description: `${String(Math.round(performance.now() - before))} ms` });
  await other.context().close();
});

async function secondSession(browser: Browser, demo: DemoServer, question: Question): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.clock.install();
  await page.goto(demo.link());
  await opened(page);
  await open(page, demo, question);
  return page;
}

test("every state is accessible and fits at every width, also with larger text", async ({ page, demo }, { project }) => {
  test.slow();
  const { questions } = inboxOf(demo);
  const addresses = ["/needs-you", "/replies", "/question", ...questions.map(addressOf)];
  const sizes = WIDTHS[project.name] ?? [];
  for (const address of addresses) {
    await page.goto(demo.address + address);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(?!Upshot$)./);
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 900 });
      await expectSound(page, `${address} at ${String(width)}`);
    }
    await enlargeText(page);
    await page.setViewportSize({ width: Math.min(...sizes), height: 900 });
    await expectSound(page, `${address} with larger text`);
  }
});

test("before the questions arrive the page says that it waits for them, and not that nothing is there", async ({ page, demo }) => {
  const { sections } = demo.data;
  const inbox = sections.get("inbox");
  if (inbox === undefined) throw new Error("The demo has no inbox.");
  sections.remove("inbox");
  for (const path of ["/needs-you", "/question?question=one", "/replies"]) {
    await page.goto(demo.address + path);
    await expect(page.getByText("Loading your questions")).toBeVisible();
    await expect(page.getByText(/All clear|Nothing needs you/)).toBeHidden();
  }
  sections.set(inbox);
  await expect(page.getByRole("main").getByRole("link", { name: "Should old keys" })).toBeVisible();
});

test.describe("on a quiet day", () => {
  test.use({ scenario: "quiet" });
  test("the page says that nothing needs the person", async ({ page, demo }) => {
    await page.goto(`${demo.address}/needs-you`);
    await expect(page.getByRole("main").getByRole("heading", { name: "Nothing needs you" })).toBeVisible();
  });
});

test("a revision keeps the age of the wait and names when the words changed", async ({ page, demo }) => {
  await page.goto(`${demo.address}/needs-you`);
  const changed = page.getByRole("main").getByRole("link", { name: /largest upload/ });
  await expect(changed).toContainText("41m");
  await changed.click();
  await expect(page.getByText(/changed the question 9m ago/)).toBeVisible();
});
