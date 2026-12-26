import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { opened } from "./built-server.ts";
import { boxOf, expectSound, test as checked } from "./checks.ts";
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
const grove = idOf(0xa2);

const actionsOf = (page: Page) => page.getByRole("region", { name: "T3 actions" });
const rowOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });

async function turnOn(page: Page, project: string): Promise<void> {
  await page.goto(`/hub?project=${project}`);
  await actionsOf(page).getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(actionsOf(page)).toContainText("T3 actions are on.");
}

test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

test.describe("in the combined demo", () => {
  test.use({ scenario: "combined" });

  test("turns T3 actions on, reads the end of a thread and turns them off @smoke", async ({ page }) => {
    await page.goto(`/hub?project=${harbor}`);
    const actions = actionsOf(page);
    await expect(actions.getByRole("heading", { name: "T3 actions are off" })).toBeVisible();
    await expect(actions).toContainText("send replies and approvals to them");
    await expect(page.locator("[data-thread]")).toHaveCount(0);
    const types = page.getByRole("navigation", { name: "Filter by type" });
    await expect(types.getByRole("link", { name: /Threads/ })).toHaveCount(0);

    await actions.getByRole("button", { name: "Turn on T3 actions" }).click();
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    await expect(rowOf(page, "Why does the receiver keep two copies of a feed?")).toContainText("answered");
    await expect(rowOf(page, "The Hub shows the wrong start date")).toContainText("working");
    await expect(rowOf(page, "A weekly digest of what merged")).toContainText("waiting on you");

    // Only the opened thread has messages, and closing it removes them.
    const answered = rowOf(page, "Why does the receiver keep two copies of a feed?");
    await answered.getByRole("button").first().focus();
    await page.keyboard.press("Enter");
    await expect(answered.getByRole("button").first()).toHaveAttribute("aria-expanded", "true");
    const messages = answered.getByRole("list", { name: "Last messages" });
    await expect(messages.getByRole("listitem")).toHaveCount(2);
    await expect(messages.getByRole("listitem").first()).toContainText("Sent to the thread");
    await expect(messages.getByRole("listitem").last()).toContainText("Agent");
    const link = answered.getByRole("link", { name: /^Open in T3 Code/ });
    await expect(link).toHaveAttribute("href", /^https:\/\/app\.t3\.codes\//);
    await expect(link).toHaveAttribute("rel", "noreferrer");
    await answered.getByRole("button").first().click();
    await expect(messages).toHaveCount(0);

    const waiting = rowOf(page, "A weekly digest of what merged");
    await waiting.getByRole("button").first().click();
    await expect(waiting).toContainText("This thread is waiting on your answer.");
    const permission = rowOf(page, "Clear out old preview folders");
    await expect(permission).toContainText("waiting on you");
    await permission.getByRole("button").first().click();
    await expect(permission).toContainText("A permission request waits in T3 Code. Open the thread there to decide.");
    const working = rowOf(page, "The Hub shows the wrong start date");
    await working.getByRole("button").first().click();
    await expect(working.getByRole("link", { name: /^Open in T3 Code, also to stop it/ })).toBeVisible();
    const long = rowOf(page, "Read through a very long build log");
    await long.getByRole("button").first().click();
    await expect(long).toContainText("The messages are not readable here.");
    await expect(long.getByRole("link", { name: /^Open in T3 Code/ })).toBeVisible();

    // The switch is saved on the server and counts for every project.
    await page.goto(`/hub?project=${idOf(0xa1)}`);
    await expect(actionsOf(page).getByRole("button", { name: "Turn off" })).toBeVisible();
    await actionsOf(page).getByRole("button", { name: "Turn off" }).click();
    await expect(actionsOf(page).getByRole("heading", { name: "T3 actions are off" })).toBeVisible();
    await expect(page.locator("[data-thread]")).toHaveCount(0);
  });

  test("shows markup, an address and a path in a message as the text that they are", async ({ page }) => {
    await turnOn(page, harbor);
    const thread = rowOf(page, "Try a smaller image for the start page");
    await thread.getByRole("button").first().click();
    const messages = thread.getByRole("list", { name: "Last messages" });
    const text = 'Use <img src="start.png" onerror="alert(1)"> or <a href="https://example.com/">this</a>, **not** [the old one](https://example.com/old).\nIt is at https://example.com/start.png and C:\\invented\\site\\start.png';
    expect(await messages.getByRole("listitem").first().locator("p").last().textContent()).toBe(text);
    await expect(messages.locator(":not(li):not(p)")).toHaveCount(0);
    await expect(thread.getByRole("link")).toHaveText(["Needs you", /^Open in T3 Code/]);
  });

  test("filters by threads, and Still open hides them", async ({ page }) => {
    await turnOn(page, harbor);
    const types = page.getByRole("navigation", { name: "Filter by type" });
    await types.getByRole("link", { name: /Threads/ }).click();
    await expect(page).toHaveURL(`/hub?project=${harbor}&type=thread`);
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    await expect(page.locator("[data-plan]")).toHaveCount(0);

    await page.goto(`/hub?project=${harbor}`);
    await page.getByRole("link", { name: /still open$/ }).click();
    await expect(page.locator("[data-plan]").first()).toBeVisible();
    await expect(page.locator("[data-thread]")).toHaveCount(0);
  });

  test("says when T3 is closed or gives nothing, and when there are more threads", async ({ page }) => {
    await turnOn(page, grove);
    await expect(actionsOf(page)).toContainText("These are the 50 newest threads, and any older one that works or waits. T3 Code has 14 more.");
    await expect(page.locator("[data-thread]")).toHaveCount(50);

    // The words are about the rows, so they go with them.
    const more = actionsOf(page).getByText("These are the 50 newest threads");
    const types = page.getByRole("navigation", { name: "Filter by type" });
    for (const [type, rows] of [[/^Plans/, 0], [/^Recent activity/, 0], [/^Threads/, 50], [/^All/, 50]] as const) {
      await types.getByRole("link", { name: type }).click();
      await expect(types.getByRole("link", { name: type })).toHaveAttribute("aria-current", "true");
      await expect(page.locator("[data-thread]")).toHaveCount(rows);
      await expect(more).toHaveCount(rows === 0 ? 0 : 1);
    }
    await page.getByRole("link", { name: /still open$/ }).click();
    await expect(page.locator("[data-thread]")).toHaveCount(0);
    await expect(more).toHaveCount(0);
    await page.getByRole("link", { name: "Show everything" }).click();
    await expect(more).toHaveCount(1);

    const invented = page.getByRole("group", { name: "How the invented T3 Code behaves" });
    await invented.getByRole("button", { name: "is closed" }).click();
    await expect(actionsOf(page)).toContainText("T3 Code isn't running on this PC.");
    await expect(page.locator("[data-thread]")).toHaveCount(0);
    await invented.getByRole("button", { name: "goes quiet" }).click();
    await expect(actionsOf(page)).toContainText("T3 Code gave no list that can be read.", { timeout: 15_000 });
    await invented.getByRole("button", { name: "answers" }).click();
    await expect(page.locator("[data-thread]")).toHaveCount(50);
  });

  test("gives no number of threads that it does not know", async ({ page }) => {
    await turnOn(page, harbor);
    const threads = page.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name: /^Threads/ });
    const types = page.getByRole("navigation", { name: "Filter by type" });
    const all = types.getByRole("link", { name: /^All/ });
    await expect(threads).toHaveText("Threads6");
    await expect(all).toHaveText("All18");
    await threads.click();
    const invented = page.getByRole("group", { name: "How the invented T3 Code behaves" });
    await invented.getByRole("button", { name: "is closed" }).click();
    await expect(actionsOf(page)).toContainText("T3 Code isn't running on this PC.");
    await expect(threads).toHaveText("Threads");
    await expect(all).toHaveText("All");
    await expect(page.locator("[data-plan]")).toHaveCount(0);
    // Without the filter there is no choice of threads, and the total is still not known.
    await all.click();
    await expect(threads).toHaveCount(0);
    await expect(all).toHaveText("All");
    await expect(types.getByRole("link", { name: /^Plans/ })).toHaveText("Plans7");
    await expect(types.getByRole("link", { name: /^Recent activity/ })).toHaveText("Recent activity4");
    // From "goes quiet" the threads come back at once, without the end of the read that hangs.
    await invented.getByRole("button", { name: "goes quiet" }).click();
    await expect(invented.getByRole("button", { name: "goes quiet" })).toHaveAttribute("aria-pressed", "true");
    await invented.getByRole("button", { name: "answers" }).click();
    await expect(page.locator("[data-thread]")).toHaveCount(6, { timeout: 3000 });
    await expect(threads).toHaveText("Threads6");

    // An answer that this page cannot read counts as none. The rows stay, and their number is no longer sure.
    await page.route("**/api/hub-threads?*", (route) => route.fulfill({ json: {} }));
    await page.evaluate("dispatchEvent(new Event('focus'))");
    await expect(actionsOf(page)).toContainText("Your PC did not answer, so this is from an earlier read.");
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    await expect(threads).toHaveText("Threads");
    await expect(all).toHaveText("All");

    await page.unroute("**/api/hub-threads?*");
    await actionsOf(page).getByRole("button", { name: "Turn off" }).click();
    await expect(all).toHaveText("All13");
  });

  test("a change of the invented T3 answers what hangs, and nothing older replaces it", async ({ page }) => {
    await turnOn(page, harbor);
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    const invented = page.getByRole("group", { name: "How the invented T3 Code behaves" });
    await invented.getByRole("button", { name: "goes quiet" }).click();
    await expect(invented.getByRole("button", { name: "goes quiet" })).toHaveAttribute("aria-pressed", "true");
    // The rows are from before, so a thread can be opened while both of its reads hang.
    const thread = rowOf(page, "Why does the receiver keep two copies of a feed?");
    await thread.getByRole("button").first().click();
    await expect(thread).toContainText("Reading the last messages");
    const seen: string[] = [];
    page.on("response", (response) => {
      if (response.url().includes("/api/hub-threads") && response.request().method() === "GET") void response.text().then((text) => { seen.push(text); });
    });
    await invented.getByRole("button", { name: "answers" }).click();
    await expect(thread.getByRole("list", { name: "Last messages" })).toBeVisible({ timeout: 3000 });
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.filter((text) => !text.includes('"state":"read"'))).toEqual([]);
  });

  test("a leftover thread filter hides nothing when the first list fails or T3 actions are off", async ({ page }) => {
    const address = `/hub?project=${harbor}&type=thread`;
    await page.goto(address);
    await expect(actionsOf(page).getByRole("heading", { name: "T3 actions are off" })).toBeVisible();
    await expect(page.locator("[data-plan]")).toHaveCount(7);
    await actionsOf(page).getByRole("button", { name: "Turn on T3 actions" }).click();
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    await expect(page.locator("[data-plan]")).toHaveCount(0);

    await page.route("**/api/hub-threads?*", (route) => route.fulfill({ json: {} }));
    await page.goto(address);
    await expect(actionsOf(page)).toContainText("Your PC did not say whether T3 actions are on.");
    await expect(page.locator("[data-plan]")).toHaveCount(7);
    const types = page.getByRole("navigation", { name: "Filter by type" });
    await expect(types.getByRole("link", { name: /^Threads/ })).toHaveCount(0);
    await expect(types.getByRole("link", { name: /^All/ })).toHaveAttribute("aria-current", "true");
    await expect(actionsOf(page).getByRole("button", { name: "Try again" })).toBeVisible();
    // The browser can bring the page to the front by itself here, which also reads the list and takes that button away.
    await page.unroute("**/api/hub-threads?*");
    await page.evaluate("dispatchEvent(new Event('focus'))");
    await expect(page.locator("[data-thread]")).toHaveCount(6);
  });

  test("says that a thread is gone without saying that it waits", async ({ page }) => {
    await turnOn(page, harbor);
    await page.route("**/api/hub-threads/messages?*", (route) => route.fulfill({ json: { state: "gone" } }), { times: 1 });
    const digest = rowOf(page, "A weekly digest of what merged");
    await digest.getByRole("button").first().click();
    await expect(digest).toContainText("This thread is no longer in the project's list in T3 Code.");
    await expect(digest).not.toContainText("This thread is waiting");
  });

  test("reads the list again when the window comes to the front", async ({ page, demo }) => {
    await turnOn(page, harbor);
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    // Another window closes the invented T3. This one learns it only by asking again.
    const other = await page.context().newPage();
    await other.goto(demo.link());
    await opened(other);
    await other.goto(`/hub?project=${harbor}`);
    await other.getByRole("group", { name: "How the invented T3 Code behaves" }).getByRole("button", { name: "is closed" }).click();
    await expect(actionsOf(other)).toContainText("T3 Code isn't running on this PC.");
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    await page.evaluate("dispatchEvent(new Event('focus'))");
    await expect(actionsOf(page)).toContainText("T3 Code isn't running on this PC.");
  });

  test("an opened thread is read again when a newer list disagrees with it", async ({ page }) => {
    await turnOn(page, harbor);
    const digest = rowOf(page, "A weekly digest of what merged");
    // The first answer is from before the question came up.
    await page.route("**/api/hub-threads/messages?*", (route) => route.fulfill({ json: { state: "read", messages: [], waiting: { questions: 0, permissions: 0, digest: "0".repeat(64) } } }), { times: 1 });
    await digest.getByRole("button").first().click();
    await expect(digest).toContainText("This thread has no messages yet.");
    await expect(digest).not.toContainText("This thread is waiting");
    await page.evaluate("dispatchEvent(new Event('focus'))");
    await expect(digest).toContainText("This thread is waiting on your answer.");
  });

  test("is accessible and fits, off and on", async ({ page }, testInfo) => {
    const capture = async (name: string) => {
      await testInfo.attach(name, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
    };
    await page.goto(`/hub?project=${harbor}`);
    for (const width of [728, 1280]) {
      await page.setViewportSize({ width, height: 1100 });
      await expectSound(page, `T3 actions off at ${String(width)}px`);
      await capture(`hub-threads-off-${String(width)}.png`);
    }
    await turnOn(page, harbor);
    for (const title of ["Why does the receiver keep two copies of a feed?", "Clear out old preview folders", "A weekly digest of what merged"]) {
      await rowOf(page, title).getByRole("button").first().click();
      await expect(rowOf(page, title).getByRole("list", { name: "Last messages" })).toBeVisible();
    }
    for (const width of [728, 1280]) {
      await page.setViewportSize({ width, height: 1100 });
      await expectSound(page, `T3 threads at ${String(width)}px`);
      await capture(`hub-threads-on-${String(width)}.png`);
    }
  });

  test("shows the switch and the threads above the message that plans are unavailable", async ({ page, demo }) => {
    demo.data.sections.set({ name: `hub:${harbor}`, data: { id: harbor, name: "Harbor", status: "unavailable", reason: "no-default-branch" } });
    await turnOn(page, harbor);
    const notice = page.getByRole("heading", { name: "Plans unavailable" });
    await expect(page.locator("[data-thread]")).toHaveCount(6);
    const last = page.locator("[data-thread]").last();
    expect((await boxOf(last, "the last thread")).y).toBeLessThan((await boxOf(notice, "the message")).y);
    await last.getByRole("button").first().click();
    await expect(last.getByRole("list", { name: "Last messages" })).toBeVisible();
    await expectSound(page, "threads of a project without readable plans");
  });
});
