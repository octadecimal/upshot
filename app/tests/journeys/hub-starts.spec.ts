import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { connection, opened } from "./built-server.ts";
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
const STARTS = "**/api/hub-threads/starts";

const actionsOf = (page: Page) => page.getByRole("region", { name: "T3 actions" });
const boxIn = (page: Page) => page.getByRole("region", { name: "Start a thread" });
const fieldOf = (page: Page) => boxIn(page).getByRole("textbox");
const threadOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });
const startOf = (page: Page, title: string) => page.locator("[data-start]").filter({ hasText: title });

async function turnOn(page: Page, project = harbor): Promise<void> {
  await page.goto(`/hub?project=${project}`);
  await actionsOf(page).getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(fieldOf(page)).toBeVisible();
}

async function behave(page: Page, words: string): Promise<void> {
  const choice = page.getByRole("group", { name: "How the invented T3 Code behaves" }).getByRole("button", { name: words });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
}

/** Every press that the page sends from now on. */
function pressesOf(page: Page): string[] {
  const presses: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith("/api/hub-threads/starts")) presses.push(request.postData() ?? ""); });
  return presses;
}

test.use({ scenario: "combined" });
test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

test("starts one thread from what is typed, and remembers it until it is told not to @smoke", async ({ page }) => {
  await page.goto(`/hub?project=${harbor}`);
  await expect(actionsOf(page).getByRole("heading", { name: "T3 actions are off" })).toBeVisible();
  await expect(boxIn(page)).toHaveCount(0);
  await turnOn(page);
  const presses = pressesOf(page);
  const field = fieldOf(page);
  await expect(boxIn(page)).toContainText("Enter starts a thread in this project.");
  await field.press("Enter");
  await field.pressSequentially("Pin a plan to the top");
  await field.press("Shift+Enter");
  await field.pressSequentially("  It stays there.");
  await expect(boxIn(page).getByRole("button", { name: "Idea" })).toHaveAttribute("aria-pressed", "true");
  await expect(boxIn(page)).toContainText("Enter starts it now in the project folder, or in a new worktree if T3 Code is set to that, with the project's default model and full access.");
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }))");
  expect(presses).toEqual([]);
  // Two presses in one moment, before the page can draw anything.
  await page.evaluate("for (const _ of [1, 2]) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))");
  await expect(field).toHaveValue("");
  await expect(startOf(page, "Pin a plan to the top")).toContainText("starting…");
  const thread = threadOf(page, "Pin a plan to the top");
  await expect(thread).toContainText("working");
  await expect(thread).toContainText("Idea");
  await expect(startOf(page, "Pin a plan to the top")).toHaveCount(0);
  await expect(page.locator("[data-thread]")).toHaveCount(7);
  expect(presses).toHaveLength(1);
  await thread.getByRole("button").click();
  expect(await thread.getByRole("listitem").first().locator("p").last().textContent()).toBe("Pin a plan to the top\n  It stays there.");

  await page.reload();
  await expect(thread).toContainText("Idea");
  await expect(page.locator("[data-thread]")).toHaveCount(7);
  await thread.getByRole("button").click();
  await thread.getByRole("button", { name: "Remove" }).click();
  await expect(thread).not.toContainText("Idea");
  await expect(thread.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await expect(thread.getByRole("button").first()).toBeFocused();
  await expect(page.locator("[data-thread]")).toHaveCount(7);
  expect(presses).toHaveLength(1);
});

test("a fix says where it runs, and the person can change the kind", async ({ page }) => {
  await turnOn(page);
  const box = boxIn(page);
  await fieldOf(page).fill("The start page is broken");
  await expect(box.getByRole("button", { name: "Fix" })).toHaveAttribute("aria-pressed", "true");
  await expect(box).toContainText("Enter starts it now in its own worktree from main, as last fetched, with the project's default model and full access.");
  await box.getByRole("button", { name: "Question" }).click();
  await expect(box).toContainText("in the project folder, or in a new worktree");
  await expect(fieldOf(page)).toBeFocused();
  await box.getByRole("button", { name: "Fix" }).click();
  await fieldOf(page).press("Enter");
  await expect(threadOf(page, "The start page is broken")).toContainText("Fix");

  await fieldOf(page).fill("x".repeat(8001));
  await expect(box).toContainText("This is 8,001 characters long, and the Hub sends at most 8,000.");
  await fieldOf(page).press("Enter");
  await expect(fieldOf(page)).toHaveValue(/^x{8001}$/);
});

test("a start that fails keeps its text until a reload, and trying again takes its place", async ({ page }) => {
  await turnOn(page);
  await behave(page, "is closed");
  await fieldOf(page).fill("Why is the log empty?");
  await fieldOf(page).press("Enter");
  const failed = startOf(page, "Why is the log empty?");
  await expect(failed).toContainText("not started");
  await expect(failed).toContainText("T3 Code isn't running, so nothing started. Your text is kept in this page.");

  // Looking at another screen loses nothing.
  await fieldOf(page).fill("Not sent yet");
  await page.getByRole("link", { name: "List", exact: true }).click();
  await page.goBack();
  await expect(fieldOf(page)).toHaveValue("Not sent yet");

  await failed.getByRole("button", { name: "Try again" }).click();
  await expect(failed).toHaveCount(1);
  await expect(failed).toContainText("not started");
  await behave(page, "answers");
  await failed.getByRole("button", { name: "Try again" }).click();
  await expect(threadOf(page, "Why is the log empty?")).toContainText("Question");
  await expect(failed).toHaveCount(0);
  await expect(fieldOf(page)).toHaveValue("Not sent yet");

  await behave(page, "is closed");
  await fieldOf(page).fill("Another one\nwith details");
  await fieldOf(page).press("Enter");
  const other = startOf(page, "Another one");
  await expect(other).toContainText("not started");
  await page.reload();
  await expect(other).toContainText("This page has only its title, not the whole text.");
  await expect(other.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await other.getByRole("button", { name: "Remove" }).click();
  await expect(other).toHaveCount(0);
  await expect(fieldOf(page)).toBeFocused();
});

test("a start without an answer may have started, and nothing starts it again", async ({ page }) => {
  await turnOn(page);
  await behave(page, "confirms no start");
  const presses = pressesOf(page);
  await fieldOf(page).fill("Pin a plan");
  await fieldOf(page).press("Enter");
  const unclear = startOf(page, "Pin a plan");
  await expect(unclear).toContainText("may have started");
  await expect(unclear).toContainText("the Hub won't start it again by itself");
  await expect(unclear.getByRole("button")).toHaveText(["Look for it in T3 Code", "Start another anyway", "Remove"]);
  await behave(page, "answers");
  await page.reload();
  await expect(unclear).toContainText("may have started");
  // The person has to know of it, so no filter hides it.
  const types = page.getByRole("navigation", { name: "Filter by type" });
  for (const type of [/^Plans/, /^Recent activity/, /^All/]) {
    await types.getByRole("link", { name: type }).click();
    await expect(types.getByRole("link", { name: type })).toHaveAttribute("aria-current", /./);
    await expect(unclear).toBeVisible();
  }
  await page.getByRole("link", { name: /still open$/ }).click();
  await expect(page.locator("[data-thread]")).toHaveCount(0);
  await expect(unclear).toBeVisible();
  await unclear.getByRole("button", { name: "Remove" }).click();
  await expect(unclear).toHaveCount(0);
  expect(presses).toHaveLength(1);
});

test("a lost answer is asked for, and only a press that never arrived can be sent again", async ({ page, problems }) => {
  await turnOn(page);
  const presses = pressesOf(page);
  // The server gets this one, and the page does not hear of it.
  await page.route(STARTS, async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await fieldOf(page).fill("Arrived");
  await fieldOf(page).press("Enter");
  await expect(threadOf(page, "Arrived")).toHaveCount(1);
  await expect(fieldOf(page)).toHaveValue("");
  expect(presses).toHaveLength(1);

  await page.route(STARTS, (route) => route.abort(), { times: 1 });
  await fieldOf(page).fill("Never arrived");
  await fieldOf(page).press("Enter");
  await expect(boxIn(page)).toContainText("This was not sent, and nothing started.");
  await expect(fieldOf(page)).toHaveValue("Never arrived");
  await expect(startOf(page, "Never arrived")).toHaveCount(0);
  await fieldOf(page).press("Enter");
  await expect(threadOf(page, "Never arrived")).toHaveCount(1);
  expect(presses).toHaveLength(3);
  expect(presses[2]).toBe(presses[1]);
  // The browser itself reports the two requests that this test cut off.
  expect(problems.splice(0).every((problem) => problem.includes("ERR_FAILED"))).toBe(true);
});

test("a start that ended before the page heard of it shows its thread", async ({ page, demo, problems }) => {
  await turnOn(page);
  const other = await page.context().newPage();
  await other.goto(demo.link());
  await opened(other);
  await other.goto(`/hub?project=${harbor}`);
  await page.route(STARTS, async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  // The page reads T3's list when it is connected again, and hears of the start only after that and after its end.
  const heard = Promise.withResolvers<undefined>();
  await page.route(`${STARTS}?project=*`, async (route) => {
    await heard.promise;
    await route.continue();
  });
  await page.route("**/api/hub-threads/starts/press?*", async (route) => {
    await expect(async () => {
      await other.evaluate("dispatchEvent(new Event('focus'))");
      await expect(threadOf(other, "Ended already")).toHaveCount(1, { timeout: 500 });
    }).toPass();
    await route.continue();
    heard.resolve(undefined);
  }, { times: 1 });
  await fieldOf(page).fill("Ended already");
  await fieldOf(page).press("Enter");
  await expect(fieldOf(page)).toHaveValue("");
  // Sooner than the list is read by itself.
  await expect(threadOf(page, "Ended already")).toHaveCount(1, { timeout: 3000 });
  await expect(startOf(page, "Ended already")).toHaveCount(0);
  expect(problems.splice(0).every((problem) => problem.includes("ERR_FAILED"))).toBe(true);
});

test("a second window cannot start another thread meanwhile, and shows the first", async ({ page, demo, problems }) => {
  await turnOn(page);
  const other = await page.context().newPage();
  await other.goto(demo.link());
  await opened(other);
  await other.goto(`/hub?project=${harbor}`);
  await fieldOf(other).fill("From the second window");
  await fieldOf(page).fill("From the first window");
  await fieldOf(page).press("Enter");
  await expect(startOf(page, "From the first window")).toContainText("starting…");
  await fieldOf(other).press("Enter");
  await expect(boxIn(other)).toContainText("Another thread is starting in this project. Your text is still here.");
  await expect(fieldOf(other)).toHaveValue("From the second window");
  await expect(threadOf(page, "From the first window")).toHaveCount(1);
  await other.evaluate("dispatchEvent(new Event('focus'))");
  await expect(threadOf(other, "From the first window")).toHaveCount(1);
  await fieldOf(other).press("Enter");
  await expect(threadOf(other, "From the second window")).toHaveCount(1);
  expect(problems).toEqual([]);
});

test("without a default branch the box still starts ideas, and says why a fix cannot start", async ({ page, demo }) => {
  demo.data.sections.set({ name: `hub:${harbor}`, data: { id: harbor, name: "Harbor", status: "unavailable", reason: "no-default-branch" } });
  await turnOn(page);
  const presses = pressesOf(page);
  await fieldOf(page).fill("The start page is broken");
  await expect(boxIn(page)).toContainText("A fix can't start here. It needs its own worktree, and this project has no verified default branch to start it from.");
  await fieldOf(page).press("Enter");
  await expectSound(page, "a fix that cannot start");
  expect(presses).toEqual([]);
  await boxIn(page).getByRole("button", { name: "Idea" }).click();
  await fieldOf(page).press("Enter");
  await expect(threadOf(page, "The start page is broken")).toContainText("Idea");
  expect(presses).toHaveLength(1);
});

test("a start that another tab removed leaves no text in this one", async ({ page, demo }) => {
  await turnOn(page);
  await behave(page, "is closed");
  await fieldOf(page).fill("Private failure\nwith details");
  await fieldOf(page).press("Enter");
  const failed = startOf(page, "Private failure");
  await expect(failed.getByRole("button", { name: "Try again" })).toBeVisible();
  const read = page.waitForResponse(`${STARTS}?project=*`);
  await page.evaluate("dispatchEvent(new Event('focus'))");
  const withIt = await (await read).text();
  const tab = await page.context().newPage();
  await tab.goto(demo.link());
  await opened(tab);
  await tab.goto(`/hub?project=${harbor}`);
  await startOf(tab, "Private failure").getByRole("button", { name: "Remove" }).click();
  await expect(startOf(tab, "Private failure")).toHaveCount(0);
  // The page misses the row in one list, and makes sure with another before it lets go of the text.
  let reads = 0;
  const sure = page.waitForResponse((response) => response.url().includes("/api/hub-threads/starts?project=") && ++reads === 2);
  await page.evaluate("dispatchEvent(new Event('focus'))");
  await (await sure).finished();
  await expect(failed).toHaveCount(0);
  // Only the row can show what the page still has, so it comes back once more.
  await page.route(`${STARTS}?project=*`, (route) => route.fulfill({ body: withIt, contentType: "application/json" }));
  await page.evaluate("dispatchEvent(new Event('focus'))");
  await expect(failed).toContainText("This page has only its title, not the whole text.");
});

test("signing out leaves no text for the next person", async ({ page, demo }) => {
  await turnOn(page);
  await fieldOf(page).fill("Private thought");
  await connection(page).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "You are signed out" })).toBeVisible();
  // Signing in on another tab brings this one back without a reload, so its memory is the same.
  const tab = await page.context().newPage();
  await tab.goto(demo.link());
  await opened(tab);
  await opened(page);
  await expect(fieldOf(page)).toHaveValue("");
});

test("signing out in another tab leaves no text either, and a sign-in that only ended keeps it", async ({ page, demo }) => {
  await turnOn(page);
  await behave(page, "is closed");
  await fieldOf(page).fill("Private failure");
  await fieldOf(page).press("Enter");
  const failed = startOf(page, "Private failure");
  await expect(failed.getByRole("button", { name: "Try again" })).toBeVisible();
  await fieldOf(page).fill("Private thought");
  const tab = await page.context().newPage();
  await tab.goto(demo.link());
  await opened(tab);

  // What a page does once it finds that the server restarted.
  await tab.evaluate("localStorage.removeItem('upshot.sign-in')");
  await expect(page.getByRole("heading", { name: "Open the dashboard again" })).toBeVisible();
  await tab.goto(demo.link());
  await opened(tab);
  await expect(fieldOf(page)).toHaveValue("Private thought");
  await expect(failed.getByRole("button", { name: "Try again" })).toBeVisible();

  await connection(tab).click();
  await tab.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "You are signed out" })).toBeVisible();
  await tab.goto(demo.link());
  await opened(tab);
  await expect(fieldOf(page)).toHaveValue("");
  await expect(failed).toContainText("This page has only its title, not the whole text.");
});

test("is accessible and fits in every state", async ({ page }, testInfo) => {
  test.slow();
  const capture = async (name: string) => {
    await testInfo.attach(name, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
  };
  await turnOn(page);
  await fieldOf(page).fill("Why does the receiver keep two feeds?");
  await fieldOf(page).press("Enter");
  await expect(threadOf(page, "Why does the receiver keep two feeds?")).toHaveCount(1);
  await behave(page, "is closed");
  await fieldOf(page).fill("The Hub shows a deleted plan, so fix it");
  await fieldOf(page).press("Enter");
  await expect(startOf(page, "The Hub shows a deleted plan")).toContainText("not started");
  await behave(page, "confirms no start");
  await fieldOf(page).fill("Pin a plan to the top of the Hub");
  await fieldOf(page).press("Enter");
  await expect(startOf(page, "Pin a plan to the top of the Hub")).toContainText("may have started");
  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 1100 });
    await fieldOf(page).fill("");
    await expectSound(page, `the empty box at ${String(width)}px`);
    await fieldOf(page).fill("The Hub shows the wrong start date");
    await expectSound(page, `the box at ${String(width)}px`);
    await capture(`hub-starts-${String(width)}.png`);
  }
  // The text goes on over more lines, and the page does not get wider.
  await page.setViewportSize({ width: 728, height: 1100 });
  const before = await boxOf(fieldOf(page), "the box");
  await fieldOf(page).fill(`${"averylongwordwithoutanyspaces".repeat(8)}\nשלום עולם\nThird`);
  expect((await boxOf(fieldOf(page), "the box")).height).toBeGreaterThan(before.height * 2);
  await expectSound(page, "a long text in the box");
});
