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
const REPLIES = "**/api/hub-threads/replies";
const DIGEST = "A weekly digest of what merged";
const FEEDS = "Why does the receiver keep two copies of a feed?";
const DATE = "The Hub shows the wrong start date";
const FOLDERS = "Clear out old preview folders";

const threadOf = (page: Page, title: string) => page.locator("[data-thread]").filter({ hasText: title });
const replyIn = (page: Page, title: string) => threadOf(page, title).getByRole("region", { name: "Reply" });
const fieldIn = (page: Page, title: string) => replyIn(page, title).getByRole("textbox");
const toggleOf = (page: Page, title: string) => threadOf(page, title).getByRole("button").first();
const messagesIn = (page: Page, title: string) => threadOf(page, title).getByRole("list", { name: "Last messages" }).getByRole("listitem");

async function turnOn(page: Page): Promise<void> {
  await page.goto(`/hub?project=${harbor}`);
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(threadOf(page, DIGEST)).toBeVisible();
}

async function behave(page: Page, words: string): Promise<void> {
  const choice = page.getByRole("group", { name: "How the invented T3 Code behaves" }).getByRole("button", { name: words });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
}

/** Every reply that the page sends from now on. */
function pressesOf(page: Page): string[] {
  const presses: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith("/api/hub-threads/replies")) presses.push(request.postData() ?? ""); });
  return presses;
}

async function secondWindow(page: Page, link: string): Promise<Page> {
  const other = await page.context().newPage();
  await other.goto(link);
  await opened(other);
  await other.goto(`/hub?project=${harbor}`);
  return other;
}

test.use({ scenario: "combined" });
test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "The Hub opens on desktop widths."); });

test("answers the question of a thread once, and a message starts a new turn @smoke", async ({ page }) => {
  await turnOn(page);
  const presses = pressesOf(page);
  await toggleOf(page, DIGEST).click();
  const thread = threadOf(page, DIGEST);
  await expect(thread).toContainText("This thread is waiting on your answer. The Hub can't show the question's choices.");
  await expect(replyIn(page, DIGEST)).toContainText("Enter sends this as your answer.");
  await expect(replyIn(page, DIGEST).getByRole("link", { name: "Needs you" })).toHaveAttribute("href", "/needs-you");
  const field = fieldIn(page, DIGEST);
  await field.press("Enter");
  await field.pressSequentially("Put it on the page");
  await field.press("Shift+Enter");
  await field.pressSequentially("  and שלום");
  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }))");
  expect(presses).toEqual([]);
  // Two presses in one moment, before the page can draw anything.
  await page.evaluate("for (const _ of [1, 2]) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))");
  await expect(replyIn(page, DIGEST)).toContainText("Sending…");
  await expect(replyIn(page, DIGEST)).toContainText("T3 Code took your answer.");
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await expect(thread).toContainText("working");
  await expect(thread).not.toContainText("This thread is waiting");
  await expect(replyIn(page, DIGEST)).toContainText("Enter sends it for the next turn. It doesn't interrupt the thread.");
  await expect(messagesIn(page, DIGEST).filter({ hasText: "Put it on the page" })).toHaveCount(1);
  expect(await messagesIn(page, DIGEST).filter({ hasText: "Put it on the page" }).locator("p").last().textContent()).toBe("Put it on the page\n  and שלום");
  expect(presses).toHaveLength(1);

  await toggleOf(page, FEEDS).click();
  await expect(replyIn(page, FEEDS)).toContainText("Enter starts a new turn.");
  await fieldIn(page, FEEDS).fill("Which one do viewers get?");
  await fieldIn(page, FEEDS).press("Enter");
  await expect(replyIn(page, FEEDS)).toContainText("Sent.");
  await expect(threadOf(page, FEEDS)).toContainText("working");
  // What became of it is said once.
  await toggleOf(page, FEEDS).click();
  await toggleOf(page, FEEDS).click();
  await expect(replyIn(page, FEEDS)).toContainText("It doesn't interrupt the thread.");
  await expect(replyIn(page, FEEDS)).not.toContainText("Sent.");
  expect(presses).toHaveLength(2);

  await page.reload();
  await expect(threadOf(page, FEEDS)).toContainText("working");
  expect(presses, "a reload sends nothing").toHaveLength(2);
});

test("a permission request stays, and the page says that a reply does not decide it", async ({ page }) => {
  await turnOn(page);
  await toggleOf(page, FOLDERS).click();
  await expect(replyIn(page, FOLDERS)).toContainText("Enter sends it for the next turn. It doesn't decide the permission request.");
  await fieldIn(page, FOLDERS).fill("Only the two oldest");
  await fieldIn(page, FOLDERS).press("Enter");
  await expect(replyIn(page, FOLDERS)).toContainText("Sent.");
  await expect(threadOf(page, FOLDERS)).toContainText("A permission request waits in T3 Code. Open the thread there to decide.");
});

test("a thread that cannot be read or is gone takes no reply, and says why", async ({ page }) => {
  await turnOn(page);
  const presses = pressesOf(page);
  const long = "Read through a very long build log";
  await toggleOf(page, long).click();
  await expect(threadOf(page, long)).toContainText("Without them the Hub can't send a reply. Open the thread in T3 Code.");
  await expect(fieldIn(page, long)).toHaveCount(0);

  await toggleOf(page, FEEDS).click();
  await fieldIn(page, FEEDS).fill("One more thing");
  await page.route("**/api/hub-threads/messages?*", (route) => route.fulfill({ json: { state: "gone" } }));
  await toggleOf(page, FEEDS).click();
  await toggleOf(page, FEEDS).click();
  await expect(threadOf(page, FEEDS)).toContainText("This thread is no longer in the project's list in T3 Code.");
  await expect(replyIn(page, FEEDS)).toContainText("So the Hub can't send a reply.");
  await fieldIn(page, FEEDS).press("Enter");
  await expect(fieldIn(page, FEEDS)).toHaveValue("One more thing");
  expect(presses).toEqual([]);
});

test("a second window that still shows the question sends nothing", async ({ page, demo, problems }) => {
  await turnOn(page);
  const other = await secondWindow(page, demo.link());
  for (const one of [page, other]) {
    await toggleOf(one, DIGEST).click();
    await fieldIn(one, DIGEST).fill("Put it on the page");
  }
  await fieldIn(page, DIGEST).press("Enter");
  await expect(replyIn(page, DIGEST)).toContainText("T3 Code took your answer.");
  await fieldIn(other, DIGEST).press("Enter");
  await expect(replyIn(other, DIGEST)).toContainText(/Something else waits in this thread than this page showed, so nothing was sent\.|What waits in this thread changed while you wrote, so nothing was sent\./);
  await expect(fieldIn(other, DIGEST)).toHaveValue("Put it on the page");
  await expect(messagesIn(other, DIGEST).filter({ hasText: "Put it on the page" })).toHaveCount(1);
  // The person read it again, and wants to say it all the same.
  await fieldIn(other, DIGEST).press("Enter");
  await expect(replyIn(other, DIGEST)).toContainText("Sent.");
  await expect(messagesIn(other, DIGEST).filter({ hasText: "Put it on the page" })).toHaveCount(2);
  expect(problems).toEqual([]);
});

test("a question that comes up while the person writes is read first", async ({ page }) => {
  await turnOn(page);
  const presses = pressesOf(page);
  const nothing = { state: "read", messages: [], waiting: { questions: 0, permissions: 0, digest: "0".repeat(64) } };
  await page.route("**/api/hub-threads/messages?*", (route) => route.fulfill({ json: nothing }), { times: 1 });
  await toggleOf(page, DIGEST).click();
  await fieldIn(page, DIGEST).fill("Go on with it");
  await page.evaluate("dispatchEvent(new Event('focus'))");
  await expect(threadOf(page, DIGEST)).toContainText("This thread is waiting on your answer.");
  await fieldIn(page, DIGEST).press("Enter");
  await expect(replyIn(page, DIGEST)).toContainText("What waits in this thread changed while you wrote, so nothing was sent.");
  expect(presses).toEqual([]);
  await fieldIn(page, DIGEST).press("Enter");
  await expect(replyIn(page, DIGEST)).toContainText("T3 Code took your answer.");
  expect(presses).toHaveLength(1);
});

test("a reply without a confirmation keeps its text and is not sent again, and an answer that was not taken says so", async ({ page }) => {
  await turnOn(page);
  await behave(page, "confirms no start");
  const presses = pressesOf(page);
  await toggleOf(page, DIGEST).click();
  await fieldIn(page, DIGEST).fill("The third choice");
  await fieldIn(page, DIGEST).press("Enter");
  await expect(replyIn(page, DIGEST)).toContainText("The same question still waits, so your answer was not taken.");
  await expect(fieldIn(page, DIGEST)).toHaveValue("The third choice");

  await toggleOf(page, FEEDS).click();
  await fieldIn(page, FEEDS).fill("Which one?");
  await fieldIn(page, FEEDS).press("Enter");
  await expect(replyIn(page, FEEDS)).toContainText("T3 Code didn't confirm this, so it may not have arrived.");
  await expect(fieldIn(page, FEEDS)).toHaveValue("Which one?");
  await toggleOf(page, FEEDS).click();
  await expect(threadOf(page, FEEDS)).toContainText("reply may not have arrived");
  await expect(threadOf(page, DIGEST)).toContainText("reply not sent");

  // The person has to know of it, so no filter hides it, and neither does T3 when it closes.
  const types = page.getByRole("navigation", { name: "Filter by type" });
  for (const type of [/^Plans/, /^Recent activity/]) {
    await types.getByRole("link", { name: type }).click();
    await expect(types.getByRole("link", { name: type })).toHaveAttribute("aria-current", /./);
    await expect(page.locator("[data-thread]")).toHaveCount(2);
    await expect(threadOf(page, FEEDS)).toBeVisible();
  }
  await types.getByRole("link", { name: /^All/ }).click();
  await page.getByRole("link", { name: /still open$/ }).click();
  await expect(page.locator("[data-thread]")).toHaveCount(2);
  await expect(page.getByText(/4 threads/)).toBeVisible();
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page.locator("[data-thread]")).toHaveCount(6);
  await behave(page, "is closed");
  await expect(page.locator("[data-thread]")).toHaveCount(2);
  await expect(threadOf(page, FEEDS)).toContainText("state not known");
  await toggleOf(page, FEEDS).click();
  await expect(fieldIn(page, FEEDS)).toHaveValue("Which one?");
  await expect(replyIn(page, FEEDS)).toContainText("The Hub can't send a reply now.");
  expect(presses).toHaveLength(2);
  await fieldIn(page, FEEDS).fill("");
  await expect(fieldIn(page, FEEDS), "a field stays under the hands of who clears it").toBeFocused();
  await toggleOf(page, FEEDS).click();
  await expect(threadOf(page, FEEDS)).toHaveCount(0);
  await behave(page, "answers");
  await expect(page.locator("[data-thread]")).toHaveCount(6);
  expect(presses, "nothing sent a second time by itself").toHaveLength(2);
});

for (const stillWaits of [false, true]) {
  test(`only the read that the page shows says what became of an answer, when its question ${stillWaits ? "still waits" : "is gone"}`, async ({ page }) => {
    await turnOn(page);
    await behave(page, "confirms no start");
    const presses = pressesOf(page);
    await toggleOf(page, DIGEST).click();
    await fieldIn(page, DIGEST).fill("The third choice");
    // The list that is read after the reply says that the thread changed, so a second read of it replaces the one after the reply.
    const listed = page.waitForResponse("**/api/hub-threads?*");
    await page.evaluate("dispatchEvent(new Event('focus'))");
    let list = (await (await listed).text()).replace(/"changedAt":"[^"]+"/g, '"changedAt":"2026-12-25T00:00:00.000Z"');
    await page.route("**/api/hub-threads?*", (route) => route.fulfill({ contentType: "application/json", body: list }));
    const reads = [Promise.withResolvers<undefined>(), Promise.withResolvers<undefined>()] as const;
    const gone = { state: "read", messages: [], waiting: { questions: 0, permissions: 0, digest: "0".repeat(64) } };
    let asked = 0;
    let isGone = !stillWaits;
    await page.route("**/api/hub-threads/messages?*", async (route) => {
      asked += 1;
      const isFirst = asked === 1;
      await reads[isFirst ? 0 : 1].promise;
      await (isFirst || !isGone ? route.continue() : route.fulfill({ json: gone }));
    });
    await fieldIn(page, DIGEST).press("Enter");
    await expect.poll(() => asked).toBe(2);
    const reply = replyIn(page, DIGEST);
    await expect(reply).toContainText("it may not have arrived");
    const release = async (read: 0 | 1) => {
      const response = page.waitForResponse("**/api/hub-threads/messages?*");
      reads[read].resolve(undefined);
      await (await response).finished();
      // Long enough for the page to draw what it got.
      await page.evaluate("new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))");
    };
    if (stillWaits) {
      // What this read says is equal to what the page showed before the reply, and it still counts as new.
      await release(0);
      await expect(reply).toContainText("it may not have arrived");
      await release(1);
      await expect(reply).toContainText("The same question still waits, so your answer was not taken.");
      // T3 took it late, and the page reads the thread again because it changed.
      isGone = true;
      list = list.replaceAll("2026-12-25T00:00:00.000Z", "2026-12-25T00:01:00.000Z");
      await page.evaluate("dispatchEvent(new Event('focus'))");
      await expect(reply).toContainText("it may not have arrived");
      await toggleOf(page, DIGEST).click();
      await expect(threadOf(page, DIGEST)).toContainText("reply may not have arrived");
      expect(presses).toHaveLength(1);
      return;
    }
    await release(1);
    await expect(threadOf(page, DIGEST)).toContainText("This thread has no messages yet.");
    await release(0);
    await expect(reply).toContainText("it may not have arrived");
    // Enter goes by the read on the screen, which the person was told to read.
    await fieldIn(page, DIGEST).press("Enter");
    await expect.poll(() => presses.length).toBe(2);
    expect(presses[1]).toContain(`"shown":"${gone.waiting.digest}"`);
  });
}

test("a read after the last reply counts, also after a quick second press and in a row that was closed meanwhile", async ({ page }) => {
  await turnOn(page);
  await behave(page, "confirms no start");
  const presses = pressesOf(page);
  await toggleOf(page, DIGEST).click();
  await fieldIn(page, DIGEST).fill("The third choice");
  let gate = Promise.withResolvers<undefined>();
  await page.route("**/api/hub-threads/messages?*", async (route) => {
    await gate.promise;
    await route.continue();
  });
  const reply = replyIn(page, DIGEST);
  await fieldIn(page, DIGEST).press("Enter");
  await expect(reply).toContainText("it may not have arrived");
  await fieldIn(page, DIGEST).press("Enter");
  await expect(reply).toContainText("Sending…");
  await expect(reply).toContainText("it may not have arrived");
  gate.resolve(undefined);
  await expect(reply).toContainText("The same question still waits, so your answer was not taken.");

  gate = Promise.withResolvers<undefined>();
  await fieldIn(page, DIGEST).press("Enter");
  await expect(reply).toContainText("it may not have arrived");
  await toggleOf(page, DIGEST).click();
  await toggleOf(page, DIGEST).click();
  await expect(reply).toContainText("it may not have arrived");
  gate.resolve(undefined);
  await expect(reply).toContainText("The same question still waits, so your answer was not taken.");
  expect(presses).toHaveLength(3);
});

test("under a filter that hides threads, a row whose reply was sent stays until the person closes it or changes the filter", async ({ page }) => {
  await turnOn(page);
  const types = page.getByRole("navigation", { name: "Filter by type" });
  const filters = [
    { title: DIGEST, filter: types.getByRole("link", { name: /^Plans/ }), result: "T3 Code took your answer." },
    { title: FEEDS, filter: types.getByRole("link", { name: /^Recent activity/ }), result: "Sent." },
    { title: DATE, filter: page.getByRole("link", { name: /still open$/ }), result: "Sent." },
  ];
  for (const { title, filter, result } of filters) {
    for (const end of ["closes", "changes the filter"]) {
      await toggleOf(page, title).click();
      await fieldIn(page, title).fill("Go on with it");
      await filter.click();
      await expect(page.locator("[data-thread]")).toHaveCount(1);
      const list = page.waitForResponse(/\/api\/hub-threads\?/);
      await fieldIn(page, title).press("Enter");
      await expect(replyIn(page, title)).toContainText(end === "closes" ? result : "Sent.");
      // The list that is read after the reply marks the row no longer, and takes nothing away.
      await list;
      await expect(threadOf(page, title)).toContainText("working");
      await expect(replyIn(page, title)).toContainText(end === "closes" ? result : "Sent.");
      await expect(fieldIn(page, title)).toBeFocused();
      if (end === "closes") {
        await toggleOf(page, title).click();
        await expect(page.locator("[data-thread]")).toHaveCount(0);
      } else {
        const other = filters.find((one) => one.title !== title && one.title !== DATE)?.filter;
        if (title === DATE) await page.getByRole("link", { name: "Show everything" }).click();
        await other?.click();
        await expect(page.locator("[data-thread]")).toHaveCount(0);
      }
      const all = page.getByRole("link", { name: "Show everything" }).or(types.getByRole("link", { name: /^All/ }));
      await all.click();
      await expect(page.locator("[data-thread]")).toHaveCount(6);
      // The thread is still the open one after a filter hid it.
      if (end !== "closes") await toggleOf(page, title).click();
    }
  }
});

test("a lost answer is asked for, and only a press that never arrived can be sent again", async ({ page, problems }) => {
  await turnOn(page);
  const presses = pressesOf(page);
  await toggleOf(page, FEEDS).click();
  // The server gets this one, and the page does not hear of it.
  await page.route(REPLIES, async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await fieldIn(page, FEEDS).fill("Arrived");
  await fieldIn(page, FEEDS).press("Enter");
  await expect(replyIn(page, FEEDS)).toContainText("Sent.");
  await expect(messagesIn(page, FEEDS).filter({ hasText: "Arrived" })).toHaveCount(1);
  expect(presses).toHaveLength(1);

  await page.route(REPLIES, (route) => route.abort(), { times: 1 });
  await fieldIn(page, FEEDS).fill("Never got there");
  await fieldIn(page, FEEDS).press("Enter");
  await expect(replyIn(page, FEEDS)).toContainText("This was not sent. Your text is still here. You can try again.");
  await expect(fieldIn(page, FEEDS)).toHaveValue("Never got there");
  await fieldIn(page, FEEDS).press("Enter");
  await expect(messagesIn(page, FEEDS).filter({ hasText: "Never got there" })).toHaveCount(1);
  expect(presses).toHaveLength(3);
  const ids = presses.map((press) => /"press":"([^"]+)"/.exec(press)?.[1]);
  expect(ids[2]).toBe(ids[1]);
  expect(ids[1]).not.toBe(ids[0]);
  // The browser itself reports the two requests that this test cut off.
  expect(problems.splice(0).every((problem) => problem.includes("ERR_FAILED"))).toBe(true);
});

test("a draft outlives another screen and a closed thread, and goes with a reload", async ({ page }) => {
  await turnOn(page);
  await toggleOf(page, DATE).click();
  await fieldIn(page, DATE).fill("Also look at the list");
  await toggleOf(page, DATE).click();
  await expect(threadOf(page, DATE)).toContainText("reply not sent yet");
  await page.getByRole("link", { name: "List", exact: true }).click();
  await page.goBack();
  await expect(threadOf(page, DATE)).toContainText("reply not sent yet");
  await toggleOf(page, DATE).click();
  await expect(fieldIn(page, DATE)).toHaveValue("Also look at the list");
  await page.reload();
  await expect(threadOf(page, DATE)).toBeVisible();
  await expect(threadOf(page, DATE)).not.toContainText("reply not sent yet");
  await toggleOf(page, DATE).click();
  await expect(fieldIn(page, DATE)).toHaveValue("");
});

test("signing out in another tab leaves no text for the next person", async ({ page, demo }) => {
  await turnOn(page);
  await toggleOf(page, DATE).click();
  await fieldIn(page, DATE).fill("Private thought");
  const tab = await page.context().newPage();
  await tab.goto(demo.link());
  await opened(tab);
  await connection(tab).click();
  await tab.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "You are signed out" })).toBeVisible();
  await tab.goto(demo.link());
  await opened(tab);
  await expect(threadOf(page, DATE)).toBeVisible();
  await expect(page.locator("[data-thread]").filter({ hasText: "reply not sent yet" })).toHaveCount(0);
  await toggleOf(page, DATE).click();
  await expect(fieldIn(page, DATE)).toHaveValue("");
});

test("is accessible and fits in every state", async ({ page }, testInfo) => {
  test.slow();
  // A picture of the whole page makes the window narrow for a moment, and the Hub of a narrow window has no threads.
  const capture = async (name: string, title: string) => {
    await threadOf(page, title).scrollIntoViewIfNeeded();
    await testInfo.attach(name, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
  };
  await turnOn(page);
  await toggleOf(page, DIGEST).click();
  await expect(fieldIn(page, DIGEST)).toBeVisible();
  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 1100 });
    await expectSound(page, `an empty reply at ${String(width)}px`);
    await capture(`hub-replies-question-${String(width)}.png`, DIGEST);
  }
  await fieldIn(page, DIGEST).fill("Put it on the page");
  await behave(page, "confirms no start");
  await fieldIn(page, DIGEST).press("Enter");
  await expect(replyIn(page, DIGEST)).toContainText("your answer was not taken");
  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 1100 });
    await expectSound(page, `an answer that was not taken at ${String(width)}px`);
    await capture(`hub-replies-not-taken-${String(width)}.png`, DIGEST);
  }
  await behave(page, "answers");
  await toggleOf(page, FOLDERS).click();
  await fieldIn(page, FOLDERS).fill("Only the two oldest");
  await toggleOf(page, DATE).click();
  await fieldIn(page, DATE).fill("x".repeat(8001));
  await expect(replyIn(page, DATE)).toContainText("This is 8,001 characters long");
  await fieldIn(page, DATE).fill("Also look at the list");
  for (const width of [728, 1280]) {
    await page.setViewportSize({ width, height: 1100 });
    await expectSound(page, `a draft at ${String(width)}px`);
    await capture(`hub-replies-draft-${String(width)}.png`, DATE);
  }
  // The text goes on over more lines, and the page does not get wider.
  await page.setViewportSize({ width: 728, height: 1100 });
  const before = await boxOf(fieldIn(page, DATE), "the reply");
  await fieldIn(page, DATE).fill(`${"averylongwordwithoutanyspaces".repeat(8)}\nשלום עולם\nThird`);
  expect((await boxOf(fieldIn(page, DATE), "the reply")).height).toBeGreaterThan(before.height * 2);
  await expectSound(page, "a long reply");
});
