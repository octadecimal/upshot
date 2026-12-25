import { expect, mergeTests, type Page } from "@playwright/test";
import { z } from "zod";

import { idOf } from "../../demo/project.ts";
import { approvalWords } from "../../shared/hub-replies.ts";
import { buildSentence, startRequestSchema } from "../../shared/hub-threads.ts";
import { opened } from "./built-server.ts";
import { expectSound, test as checked } from "./checks.ts";
import { test as served } from "./demo-site.ts";

const test = mergeTests(served, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});

const harbor = idOf(0xa4);
const HUB = `/hub?project=${harbor}`;
const PLAN = `${HUB}&plan=platform-migration.md`;
const DIGEST = "A weekly digest of what merged";
const FEEDS = "Why does the receiver keep two copies of a feed?";
const DATE = "The Hub shows the wrong start date";
const FOLDERS = "Clear out old preview folders";
const IMAGE = "Try a smaller image for the start page";
/** A code, or anything as long and random as one, which no page may show. */
const CODE = /\b[0-9a-f]{64}\b/;

const boxIn = (page: Page) => page.getByRole("region", { name: "Start a thread" });
const fieldOf = (page: Page) => boxIn(page).getByRole("textbox");
const cellOf = (page: Page, slice: string) => page.locator(`[data-slice="${slice}"]`);
const threadOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });
const approvalsIn = (page: Page, title: string) => threadOf(page, title).getByRole("region", { name: "Approve a tested pull request" });
const messagesIn = (page: Page, title: string) => threadOf(page, title).getByRole("list", { name: "Last messages" }).getByRole("listitem");

async function turnOn(page: Page, address = HUB): Promise<void> {
  await page.goto(HUB);
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(fieldOf(page)).toBeVisible();
  if (address !== HUB) await page.goto(address);
}

const read = (body: string): unknown => JSON.parse(body);
const startOf = (body: string) => startRequestSchema.parse(read(body));

/** The body of every request that the page sends to a path from now on. */
function sentTo(page: Page, path: string): string[] {
  const bodies: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith(path)) bodies.push(request.postData() ?? ""); });
  return bodies;
}

test.use({ scenario: "combined" });
test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

test("Build this slice writes the request, and only Enter on the unchanged sentence starts a build @smoke", async ({ page }) => {
  await page.goto(PLAN);
  await expect(cellOf(page, "platform-migration/8")).toBeVisible();
  await expect(page.getByRole("button", { name: "Build this slice" })).toHaveCount(0);
  await turnOn(page, PLAN);
  const presses = sentTo(page, "/api/hub-threads/starts");
  // Only a proposed or authorized slice has the button.
  await expect(cellOf(page, "platform-migration/1").getByRole("button", { name: "Build this slice" })).toHaveCount(0);
  const field = fieldOf(page);
  await cellOf(page, "platform-migration/8").getByRole("button", { name: "Build this slice" }).click();
  await expect(field).toHaveValue(buildSentence("platform-migration/8"));
  await expect(field).toBeFocused();
  await expect(boxIn(page)).toContainText("The Hub adds a code, so that the thread can check that you pressed this.");
  await expect(boxIn(page)).toContainText("The build checks by its own rules whether it may work on this slice, so this does not promise that work starts.");
  await expectSound(page, "a build request in the box");

  // A box that holds other text is asked about first.
  await field.fill("An idea of my own");
  const other = cellOf(page, "platform-migration/9");
  await other.getByRole("button", { name: "Build this slice" }).click();
  await expect(other).toContainText("The box already holds text. Replace it?");
  // The focus goes into the question, and back to the button when the text is kept.
  await expect(other.getByRole("button", { name: "Replace it" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(other.getByRole("button", { name: "Build this slice" })).toBeFocused();
  await expect(field).toHaveValue("An idea of my own");
  // The question is about the text that was there. Once the box was emptied it is gone, also when the box holds text again.
  await page.keyboard.press("Enter");
  await expect(other).toContainText("Replace it?");
  await field.fill("");
  await expect(other.getByRole("button", { name: "Build this slice" })).toBeVisible();
  await field.fill("An idea of my own");
  await expect(other).not.toContainText("Replace it?");
  await other.getByRole("button", { name: "Build this slice" }).click();
  await other.getByRole("button", { name: "Replace it" }).click();
  await expect(field).toHaveValue(buildSentence("platform-migration/9"));
  await expect(field).toBeFocused();

  // Any change makes it an ordinary message, and the line says so.
  await field.press("End");
  await field.pressSequentially(" Soon");
  await expect(boxIn(page)).toContainText("This is no longer the exact request to build platform-migration/9, so it goes as an ordinary message, without a code.");
  await expect(boxIn(page)).not.toContainText("The Hub adds a code");
  for (let count = 0; count < 5; count += 1) await field.press("Backspace");
  await expect(boxIn(page)).toContainText("The Hub adds a code");
  expect(presses).toEqual([]);

  await field.press("Enter");
  await expect(field).toHaveValue("");
  await page.goto(HUB);
  const thread = threadOf(page, buildSentence("platform-migration/9"));
  await expect(thread).toContainText("working");
  await expect(thread).toContainText("Build");
  expect(presses.map((body) => [startOf(body).kind, startOf(body).text])).toEqual([["build", buildSentence("platform-migration/9")]]);
  // The thread got a code, and the page shows only that there is one.
  await thread.getByRole("button").first().click();
  await expect(messagesIn(page, buildSentence("platform-migration/9")).first()).toContainText("Hub code: (not shown here)");
  await expect(messagesIn(page, buildSentence("platform-migration/9")).first()).toContainText("references/hub-code.md");
  expect(await page.locator("body").innerText()).not.toMatch(CODE);
});

test("an edited request starts an ordinary thread, without a code", async ({ page }) => {
  await turnOn(page, PLAN);
  const presses = sentTo(page, "/api/hub-threads/starts");
  await cellOf(page, "platform-migration/8").getByRole("button", { name: "Build this slice" }).click();
  const text = `${buildSentence("platform-migration/8")} And say what you found.`;
  await fieldOf(page).fill(text);
  await fieldOf(page).press("Enter");
  await expect(fieldOf(page)).toHaveValue("");
  await page.goto(HUB);
  const thread = threadOf(page, text);
  await expect(thread).toContainText("working");
  expect(presses.map((body) => startOf(body).kind)).toEqual(["idea"]);
  await thread.getByRole("button").first().click();
  await expect(messagesIn(page, text).first()).toContainText("And say what you found.");
  await expect(messagesIn(page, text).first()).not.toContainText("Hub code");
});

test("Tested, merge sends one approval for an open pull request, and claims nothing about it @smoke", async ({ page }) => {
  await turnOn(page);
  const presses = sentTo(page, "/api/hub-threads/replies/approval");
  // No pull request, and one that T3 last saw as closed.
  for (const title of [FOLDERS, IMAGE]) {
    await threadOf(page, title).getByRole("button").first().click();
    await expect(threadOf(page, title).getByRole("region", { name: "Reply" })).toBeVisible();
    await expect(approvalsIn(page, title)).toHaveCount(0);
  }

  await threadOf(page, DATE).getByRole("button").first().click();
  const approvals = approvalsIn(page, DATE);
  // Each open one has its own button, and the merged one has none.
  await expect(approvals.getByRole("button", { name: /^Tested, merge #/ })).toHaveText(["Tested, merge #41", "Tested, merge #43"]);
  await expect(approvals).toContainText(`“${approvalWords("example/demo", 43)}”`);
  await expect(approvals).toContainText("T3 Code last saw these pull requests as open. The Hub has not looked at the commit or at any check, and does not ask GitHub.");
  await expect(approvals).toContainText("with a code that the thread can check");
  await expect(approvals.locator('[data-pull="github.com/example/demo#41"]')).toContainText("Another thread listed here has #41 too:");
  await expect(approvals.locator('[data-pull="github.com/example/demo#43"]')).not.toContainText("Another thread");
  // The approval stands below the messages.
  const lastMessage = await messagesIn(page, DATE).last().boundingBox();
  const first = await approvals.boundingBox();
  expect((first?.y ?? 0) >= (lastMessage?.y ?? 0) + (lastMessage?.height ?? 0)).toBe(true);
  await expectSound(page, "a thread with two open pull requests");

  const button = approvals.getByRole("button", { name: "Tested, merge #43" });
  // Two presses in one moment, before the page can draw anything.
  await button.focus();
  await page.evaluate("for (const _ of [1, 2]) document.activeElement.click()");
  const own = approvals.locator('[data-pull="github.com/example/demo#43"]');
  await expect(own).toContainText("Sent. What the thread does with it shows in T3 Code.");
  expect(presses).toHaveLength(1);
  expect(Object.keys(z.record(z.string(), z.unknown()).parse(read(presses[0] ?? "{}"))).sort()).toEqual(["attempt", "host", "number", "press", "project", "repository", "run", "seen", "shown", "thread"]);
  const sent = messagesIn(page, DATE).filter({ hasText: "Tested, merge #43 in example/demo." });
  await expect(sent).toHaveCount(1);
  await expect(sent).toContainText("Hub code: (not shown here)");
  await expect(approvals).not.toContainText(/merged|passed|green|ready to merge/i);
  expect(await page.locator("body").innerText()).not.toMatch(CODE);

  // The page names the other thread with the same pull request and opens it, and chooses none.
  await approvals.locator('[data-pull="github.com/example/demo#41"]').getByRole("link", { name: FEEDS }).click();
  await expect(threadOf(page, FEEDS).getByRole("button").first()).toHaveAttribute("aria-expanded", "true");
  await expect(approvalsIn(page, FEEDS).getByRole("button", { name: "Tested, merge #41" })).toBeVisible();
  expect(presses).toHaveLength(1);
});

test("the name of another thread with the same pull request opens it, also under a filter that hid it", async ({ page }) => {
  await turnOn(page);
  await threadOf(page, DATE).getByRole("button").first().click();
  // A draft keeps this thread under any filter, and the other one goes.
  await threadOf(page, DATE).getByRole("region", { name: "Reply" }).getByRole("textbox").fill("A draft");
  const types = page.getByRole("navigation", { name: "Filter by type" });
  await types.getByRole("link", { name: /^Plans/ }).click();
  await expect(types.getByRole("link", { name: /^Plans/ })).toHaveAttribute("aria-current", /./);
  // The row of the other thread, and not the open row that names it.
  const row = page.locator("[data-thread]").getByRole("button", { name: `Thread ${FEEDS}` });
  await expect(page.locator("[data-thread]")).toHaveCount(1);
  await expect(row).toHaveCount(0);
  await approvalsIn(page, DATE).locator('[data-pull="github.com/example/demo#41"]').getByRole("link", { name: FEEDS }).click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(row).toBeFocused();
  await expect(types.getByRole("link", { name: /^All/ })).toHaveAttribute("aria-current", /./);
  await expect(approvalsIn(page, FEEDS).getByRole("button", { name: "Tested, merge #41" })).toBeVisible();
});

test("an approval is not sent when the thread got a message that the page had not shown", async ({ page }) => {
  await turnOn(page);
  const link = page.url();
  await threadOf(page, FEEDS).getByRole("button").first().click();
  const approvals = approvalsIn(page, FEEDS);
  const button = approvals.getByRole("button", { name: "Tested, merge #41" });
  await expect(button).toHaveAttribute("aria-disabled", "false");
  await expect(messagesIn(page, FEEDS).filter({ hasText: "It is at another revision now" })).toHaveCount(0);
  // Another window adds a message after this page read the thread, before the press arrives.
  await page.route("**/api/hub-threads/replies/approval", async (route) => {
    const other = await page.context().newPage();
    await other.goto(link);
    await threadOf(other, FEEDS).getByRole("button").first().click();
    const field = threadOf(other, FEEDS).getByRole("region", { name: "Reply" }).getByRole("textbox");
    await field.fill("It is at another revision now");
    await field.press("Enter");
    await expect(threadOf(other, FEEDS).getByRole("region", { name: "Reply" })).toContainText("Sent.");
    await other.close();
    await route.continue();
  });
  await button.click();
  await expect(approvals).toContainText("This thread has newer messages than this page showed, so nothing was sent. Read them, and press again if it still holds.", { timeout: 30_000 });
  await expect(messagesIn(page, FEEDS).filter({ hasText: "It is at another revision now" })).toHaveCount(1);
  await expect(messagesIn(page, FEEDS).filter({ hasText: "Tested, merge #41" })).toHaveCount(0);
  await page.unroute("**/api/hub-threads/replies/approval");
  await button.click();
  await expect(approvals).toContainText("Sent. What the thread does with it shows in T3 Code.");
  await expect(messagesIn(page, FEEDS).filter({ hasText: "Tested, merge #41" })).toHaveCount(1);
});

test("an approval is held while a question waits, and says why", async ({ page }) => {
  await turnOn(page);
  const presses = sentTo(page, "/api/hub-threads/replies/approval");
  await threadOf(page, DIGEST).getByRole("button").first().click();
  const approvals = approvalsIn(page, DIGEST);
  const button = approvals.getByRole("button", { name: "Tested, merge #44" });
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(approvals).toContainText("A question waits in this thread, so the Hub sends no approval: it could be taken as an answer, or wait behind the request. Settle that first.");
  await button.click({ force: true });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(approvals).not.toContainText("Sent");
  expect(presses).toEqual([]);
});

test("an approval that T3 does not confirm is not sent again by itself", async ({ page }) => {
  await turnOn(page);
  const presses = sentTo(page, "/api/hub-threads/replies/approval");
  const choice = page.getByRole("group", { name: "How the invented T3 Code behaves" }).getByRole("button", { name: "confirms no start" });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  await threadOf(page, FEEDS).getByRole("button").first().click();
  const approvals = approvalsIn(page, FEEDS);
  await approvals.getByRole("button", { name: "Tested, merge #41" }).click();
  await expect(approvals).toContainText("T3 Code didn't confirm this, so the approval may not have arrived. The Hub won't send it again by itself. Look at the thread before you press again.");
  expect(presses).toHaveLength(1);
});

test("is accessible and fits in every state", async ({ page }, testInfo) => {
  test.slow();
  const capture = async (name: string) => { await testInfo.attach(name, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" }); };
  await turnOn(page, PLAN);
  const cell = cellOf(page, "platform-migration/10");
  await cell.getByRole("button", { name: "Build this slice" }).click();
  await expect(boxIn(page)).toContainText("platform-migration/10 is only proposed");
  for (const width of [728, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await expectSound(page, `a build request at ${String(width)}px`);
    await capture(`hub-codes-build-box-${String(width)}.png`);
  }
  // The question about a box that holds text stays inside its cell.
  await fieldOf(page).fill("An idea of my own");
  for (const width of [728, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await cell.getByRole("button", { name: "Build this slice" }).click();
    await expect(cell).toContainText("Replace it?");
    await cell.scrollIntoViewIfNeeded();
    await expectSound(page, `the question in a cell at ${String(width)}px`);
    await capture(`hub-codes-build-ask-${String(width)}.png`);
    await cell.getByRole("button", { name: "Keep it" }).click();
  }
  await fieldOf(page).fill("");

  await page.goto(HUB);
  await threadOf(page, DATE).getByRole("button").first().click();
  await expect(approvalsIn(page, DATE)).toBeVisible();
  for (const width of [728, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await approvalsIn(page, DATE).scrollIntoViewIfNeeded();
    await expectSound(page, `two approvals at ${String(width)}px`);
    await capture(`hub-codes-approval-${String(width)}.png`);
  }
  await approvalsIn(page, DATE).getByRole("button", { name: "Tested, merge #43" }).click();
  await expect(approvalsIn(page, DATE)).toContainText("Sent. What the thread does with it shows in T3 Code.");
  await threadOf(page, DIGEST).getByRole("button").first().click();
  await expect(approvalsIn(page, DIGEST)).toContainText("A question waits in this thread");
  for (const width of [728, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await approvalsIn(page, DIGEST).scrollIntoViewIfNeeded();
    await expectSound(page, `a held approval at ${String(width)}px`);
    await capture(`hub-codes-approval-held-${String(width)}.png`);
  }
});
