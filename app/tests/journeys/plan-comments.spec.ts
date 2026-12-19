import { randomUUID } from "node:crypto";

import { expect } from "@playwright/test";
import { z } from "zod";

import { Inbox } from "../../server/inbox/index.ts";
import { sendRequestSchema } from "../../shared/inbox.ts";
import { write } from "../unit/git-fixture.ts";
import { inPlace } from "../unit/inbox-fixture.ts";
import { openStore } from "../unit/store-fixture.ts";
import { opened, test as built } from "./built-server.ts";
import { boxOf, expectSound } from "./checks.ts";
import { agent, comment, commentsOn, open, openThread, panel, plan, replies, row, setPlan, test, writing } from "./plan-site.ts";

const TEAM = "One mail for each team.";
const REPORT = plan(`## Goal\n\nSend a report each night.\n\n## Rules\n\n${TEAM}\n\nNo mail on a holiday.`);

/** Paragraphs that fill several screens. */
const long = (count: number, name: string) => Array.from({ length: count }, (_, index) => `${name} ${String(index + 1)} says something that is long enough to take its own line on every screen.`).join("\n\n");

test("a person comments on a paragraph, edits the comment, and sees what the agent did with it", async ({ demo, page }, { project }) => {
  setPlan(demo, "report.md", REPORT);
  await open(page, demo, "report.md");
  await comment(page, demo, TEAM, "What about <b>people</b> in two teams?");
  const item = panel(page).getByRole("listitem");
  await expect(item).toContainText("Waiting");
  await expect(panel(page).getByRole("status")).toContainText("Sent.");
  await expect(writing(page)).toHaveValue("");
  await item.getByRole("button", { name: "Edit" }).click();
  await panel(page).getByRole("textbox", { name: "Change your comment" }).fill("One mail for a person in two teams?");
  await panel(page).getByRole("button", { name: "Save" }).click();
  await expect(item).toContainText("One mail for a person in two teams?");
  await expect(panel(page).getByRole("button", { name: "Save" })).toBeHidden();
  expect(commentsOn(demo, "report.md")).toEqual([["waiting", 2, "One mail for a person in two teams?"]]);

  const { take, finish } = agent(demo);
  const [taken] = take("report.md");
  await expect(item).toContainText("Codex picked it up");
  await expect(panel(page).getByRole("button", { name: "Edit" })).toBeHidden();
  finish(taken?.id ?? "", "Yes, one for each person.");
  await expect(item).toContainText("Yes, one for each person.");
  await expect(item).toContainText("Done");
  await expectSound(page, "a thread");
  await writing(page).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Comments on this paragraph" })).toBeHidden();
  await expect(page.getByRole("link", { name: `1 comment · Done on “${TEAM}”` })).toBeVisible();
  // The focus is where it was before: on the paragraph's button, or in the bar for the paragraph that was tapped.
  await expect(project.name === "phone" ? page.getByRole("link", { name: "Comment", exact: true }) : page.getByRole("link", { name: /^1 comment · Done/ })).toBeFocused();
});

test("an edit that loses the race with an agent keeps its words and can go as a new comment", async ({ demo, page, problems }) => {
  setPlan(demo, "report.md", REPORT);
  await open(page, demo, "report.md");
  await comment(page, demo, TEAM, "First words.");
  await panel(page).getByRole("button", { name: "Edit" }).click();
  const editing = panel(page).getByRole("textbox", { name: "Change your comment" });
  await editing.fill("Better words.");
  // The agent takes it while the edit is on its way, before the page can hear of that.
  await page.route("**/api/inbox/edit", async (route) => {
    expect(agent(demo).take("report.md")).toHaveLength(1);
    await route.continue();
  });
  await panel(page).getByRole("button", { name: "Save" }).click();
  await expect(panel(page).getByText("Codex already picked this up. Your text was not sent.")).toBeVisible();
  await expect(editing).toHaveValue("Better words.");
  await page.unroute("**/api/inbox/edit");
  await page.reload();
  await expect(editing).toHaveValue("Better words.");
  await panel(page).getByRole("button", { name: "Send as a new comment" }).click();
  await expect(panel(page).getByRole("listitem")).toHaveCount(2);
  await expect(panel(page).getByRole("listitem").last()).toContainText("Better words.");
  expect(commentsOn(demo, "report.md")).toEqual([["picked-up", 1, "First words."], ["waiting", 1, "Better words."]]);
  // The browser reports the refusal.
  expect(problems.splice(0).filter((text) => !text.includes("409"))).toEqual([]);
});

test("a person who edits one comment in two places sees the other words before replacing them", async ({ demo, page }) => {
  setPlan(demo, "report.md", REPORT);
  await open(page, demo, "report.md");
  const id = await comment(page, demo, TEAM, "First words.");
  await panel(page).getByRole("button", { name: "Edit" }).click();
  const editing = panel(page).getByRole("textbox", { name: "Change your comment" });
  await editing.fill("Words from here.");
  new Inbox(demo.data.database, demo.data.now).edit({ id, version: 1, body: { option: null, note: "Words from the phone." } }, { kind: "device", name: "Phone" });
  await expect(panel(page).getByText("It says now: Words from the phone.")).toBeVisible();
  await expect(editing).toHaveValue("Words from here.");
  await panel(page).getByRole("button", { name: "Replace it" }).click();
  await expect(editing).toBeHidden();
  expect(commentsOn(demo, "report.md")).toEqual([["waiting", 3, "Words from here."]]);
});

test("a lost answer does not save a comment twice, and a draft survives a reload", async ({ demo, page, problems }) => {
  setPlan(demo, "report.md", REPORT);
  await open(page, demo, "report.md");
  await openThread(page, TEAM);
  await writing(page).fill("Half a thou");
  await page.reload();
  await expect(writing(page)).toHaveValue("Half a thou");
  await writing(page).fill("A whole thought.");
  // Neither the request nor its answer arrives the first time, and only the answer is lost the second time.
  const ids: unknown[] = [];
  await page.route("**/api/inbox/send", async (route) => {
    ids.push(z.object({ id: z.uuid() }).parse(route.request().postDataJSON()).id);
    if (ids.length === 2) await route.fetch();
    await route.abort();
  });
  const send = panel(page).getByRole("button", { name: "Send" });
  await send.click();
  await expect(panel(page).getByText(/Your text is still here, and sending it again saves it once/)).toBeVisible();
  await expect(writing(page)).toHaveValue("A whole thought.");
  await send.click();
  // The comment is there although its answer was lost, so the page knows that it was sent.
  await expect(panel(page).getByRole("listitem").filter({ hasText: "A whole thought." })).toBeVisible();
  await expect(panel(page).getByRole("status")).toContainText("Sent.");
  await expect(writing(page)).toHaveValue("");
  expect(new Set(ids).size).toBe(1);
  expect(commentsOn(demo, "report.md")).toEqual([["waiting", 1, "A whole thought."]]);
  expect(await page.evaluate("Object.keys(localStorage).filter((name) => name.startsWith('upshot.comment-draft.'))")).toEqual([]);
  // The browser reports the answers that this test took away.
  expect(problems.splice(0).filter((text) => !text.includes("ERR_FAILED"))).toEqual([]);
});

test("sending again after a lost answer does not replace what the comment says since on another device", async ({ demo, page, problems }) => {
  setPlan(demo, "report.md", REPORT);
  await open(page, demo, "report.md");
  await openThread(page, TEAM);
  await writing(page).fill("Words from here.");
  // The comment is saved and changed on a phone before the page hears anything, and the answer is lost.
  await page.route("**/api/inbox/send", async (route) => {
    const inbox = new Inbox(demo.data.database, demo.data.now);
    const { id } = inbox.send(sendRequestSchema.parse(route.request().postDataJSON()), { kind: "pc" }, inPlace);
    inbox.edit({ id, version: 1, body: { option: null, note: "Words from the phone." } }, { kind: "device", name: "Phone" });
    await route.abort();
  }, { times: 1 });
  const send = panel(page).getByRole("button", { name: "Send" });
  await send.click();
  await expect(panel(page).getByRole("listitem").filter({ hasText: "Words from the phone." })).toBeVisible();
  await expect(panel(page).getByText(/Your text is still here/)).toBeVisible();
  await page.reload();
  await expect(writing(page)).toHaveValue("Words from here.");
  await send.click();
  await expect(panel(page).getByText("This was edited somewhere else. Your text was not sent.")).toBeVisible();
  await expect(writing(page)).toHaveValue("Words from here.");
  expect(commentsOn(demo, "report.md")).toEqual([["waiting", 2, "Words from the phone."]]);
  await send.click();
  await expect(panel(page).getByRole("listitem")).toHaveCount(2);
  expect(commentsOn(demo, "report.md")).toEqual([["waiting", 2, "Words from the phone."], ["waiting", 1, "Words from here."]]);
  // The browser reports the answer that this test took away.
  expect(problems.splice(0).filter((text) => !text.includes("ERR_FAILED"))).toEqual([]);
});

test("a plan that changes keeps the reading position, says so, and leaves an outdated comment near its heading", async ({ demo, page }, { project }) => {
  const text = (rule: string, intro: number) => plan(`## Intro\n\n${long(intro, "Intro")}\n\n## Rules\n\n${rule}\n\n${long(30, "Detail")}\n\n## End\n\nDone.`);
  setPlan(demo, "report.md", text(TEAM, 12));
  await open(page, demo, "report.md");
  await comment(page, demo, TEAM, "Why one?");
  await writing(page).fill("And never sent.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Comments on this paragraph" })).toBeHidden();
  const reading = row(page, "Detail 9 says");
  const top = async () => (await boxOf(reading, "the paragraph")).y;
  const id = await reading.getAttribute("id") ?? "";
  const read = () => page.evaluate(`scrollBy(0, document.getElementById('${id}').getBoundingClientRect().top - innerHeight / 3)`);
  await read();
  const before = await top();
  setPlan(demo, "report.md", text("One mail for each person.", 40));
  await expect(page.getByText("This plan changed.")).toBeVisible();
  await expect(page.getByText(/29 parts are new and marked/)).toBeVisible();
  expect(Math.abs(await top() - before), "how far the text moved").toBeLessThanOrEqual(2);
  await expect(row(page, "One mail for each person.")).toContainText("Changed");

  await page.getByRole("link", { name: "1 comment · Outdated on “Rules”" }).click();
  const section = page.getByRole("heading", { name: "Comments on this section" });
  await expect(section).toBeVisible();
  const item = panel(page).getByRole("listitem").filter({ hasText: "Why one?" });
  await expect(item).toContainText(TEAM);
  await expect(item).toContainText("The text changed before an agent read this.");
  await page.keyboard.press("Escape");
  await expect(section).toBeHidden();
  // A draft whose paragraph is gone is not lost either.
  if (project.name === "phone") await page.getByRole("link", { name: "Comments, 1" }).click();
  const unsent = panel(page).getByRole("region", { name: "Not sent" });
  await expect(unsent.getByRole("textbox")).toHaveValue("And never sent.");
  await expectSound(page, "all comments with a draft");
  await unsent.getByRole("button", { name: "Delete this draft" }).click();
  await expect(unsent).toBeHidden();
  await page.keyboard.press("Escape");
  await read();
  const marked = await top();
  await page.getByRole("button", { name: "Hide this and the marks" }).click();
  await expect(page.getByText("This plan changed.")).toBeHidden();
  expect(Math.abs(await top() - marked), "how far the text moved without the marks").toBeLessThanOrEqual(2);
  await expect(row(page, "One mail for each person.")).not.toContainText("Changed");
});

test("a link to a comment opens its paragraph, or the nearest heading once that changed", async ({ demo, page }) => {
  const text = (rule: string) => plan(`## Goal\n\n${long(20, "Goal")}\n\n## Rules\n\n${rule}\n\n${long(20, "Detail")}`);
  setPlan(demo, "report.md", text(TEAM));
  await open(page, demo, "report.md");
  const id = await comment(page, demo, TEAM, "Why one?");

  await open(page, demo, "report.md", `&comment=${id}`);
  await expect(panel(page).getByRole("heading", { name: "Comments on this paragraph" })).toBeVisible();
  await expect(panel(page).getByRole("listitem")).toContainText("Why one?");
  await expect(row(page, TEAM)).toBeInViewport();
  await panel(page).getByRole("button", { name: /^Close/ }).click();
  await expect(page).not.toHaveURL(/comment=/);
  // Its worktree may be gone since the link was made.
  await open(page, demo, "report.md", `&worktree=${"d".repeat(64)}&comment=${id}`);
  await expect(panel(page).getByRole("listitem")).toContainText("Why one?");

  setPlan(demo, "report.md", text("Two mails."));
  await expect.poll(() => commentsOn(demo, "report.md")).toEqual([["outdated", 1, "Why one?"]]);
  await open(page, demo, "report.md", `&comment=${id}`);
  await expect(panel(page).getByRole("heading", { name: "Comments on this section" })).toBeVisible();
  await expect(panel(page).getByRole("listitem")).toContainText(TEAM);
  await expect(page.locator("article").getByRole("heading", { name: "Rules" })).toBeInViewport();

  const onOtherPlan = replies(demo).find(({ target }) => target.kind === "paragraph" && target.plan === "hooks.md")?.id ?? "";
  for (const unknown of [randomUUID(), onOtherPlan, "<script>"]) {
    await open(page, demo, "report.md", `&comment=${encodeURIComponent(unknown)}`);
    await expect(page.getByRole("heading", { name: /^Comments on this (paragraph|section)/ }), unknown).toBeHidden();
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(await page.evaluate("scrollY")).toBe(0);
  }
});

built("a comment on a real plan reaches an agent's command, and a change in the file shows in the open plan", async ({ installation, page }) => {
  const { id, root } = openStore(installation.home).register("Atlas");
  write(root, { "docs/plans/sync.md": plan(`Send a report each night.\n\n${TEAM}`) });
  await page.goto(await installation.link());
  await opened(page);
  await page.goto(new URL(`/plan?project=${id}&plan=sync.md`, page.url()).href);
  await openThread(page, TEAM);
  await writing(page).fill("Why one?");
  await panel(page).getByRole("button", { name: "Send" }).click();
  const item = panel(page).getByRole("listitem");
  await expect(item).toContainText("Waiting");
  write(root, { "docs/plans/sync.md": plan(`Send a report each night, at two.\n\n${TEAM}`) });
  await expect(row(page, "Send a report each night, at two.")).toContainText("Changed", { timeout: 15_000 });
  await expect(item).toContainText("Waiting");
  const taken = await installation.upshot(["inbox", "take", "--provider", "codex", "--plan", "sync.md", "--folder", root]);
  expect(taken.stdout, taken.stderr).toContain("Why one?");
  await expect(item).toContainText("Picked up");
});
