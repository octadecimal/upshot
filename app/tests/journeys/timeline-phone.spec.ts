import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { opened } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
import { editProject, test as served } from "./demo-site.ts";

const [atlas, grove] = [idOf(0xa1), idOf(0xa2)];

/** Signed in to a server of its own, over the busy day of the phone study at 14:32. */
const unchecked = served.extend({
  timezoneId: "UTC",
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
const test = mergeTests(unchecked, checked);
/** Without the check for errors on the page: a browser reports each request to a server that is away. */
const away = unchecked.extend({ demo: async ({ startDemo, scenario }, use) => { await use(await startDemo({ scenario, isDemo: false })); } });
for (const one of [test, away]) one.beforeEach(({}, { project }) => { one.skip(project.name !== "phone", "A wide page has the chart and its inspector."); });

const CONFLICTS = "Conflict detection on reconnect";
const RULES = "Merge rules for records edited and deleted at once";
const BACKFILL = "Backfill job with checkpoints";
const PLAN = "Offline sync and conflict handling";
/** A window that shows all that a phone does, so that the width alone differs. */
const HEIGHT = 844;

const main = (page: Page) => page.getByRole("main");
const row = (page: Page, name: string) => page.locator(".tl-row").filter({ hasText: name });
const title = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });
const range = (page: Page, name: string) => page.getByRole("group", { name: "Range of time" }).getByRole("button", { name, exact: true });
const sheet = (page: Page) => page.getByRole("dialog");
const cross = (page: Page) => page.locator(".tl-cross");
const scrolled = (page: Page): Promise<number> => page.evaluate("scrollY");

async function open(page: Page, address = "/timeline"): Promise<void> {
  await page.goto(address);
  await expect(page.locator(".tl")).toBeVisible();
}

async function atEachWidth(page: Page, project: string, check: (width: number) => Promise<void>): Promise<void> {
  const widths = WIDTHS[project] ?? [];
  expect(widths.length).toBe(3);
  for (const width of widths) {
    await page.setViewportSize({ width, height: HEIGHT });
    await check(width);
  }
}

/** Moves one finger along the points, as a phone sends it. Only the browser then decides whether the page scrolls. */
async function finger(page: Page, points: readonly { x: number; y: number }[], lift = true): Promise<() => Promise<void>> {
  const session = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
  const [first, ...rest] = points;
  if (first === undefined) throw new Error("A finger needs a place to start.");
  await send("touchStart", [first]);
  for (const point of rest) await send("touchMove", [point]);
  const end = async () => {
    await send("touchEnd", []);
    await session.detach();
  };
  if (lift) await end();
  return end;
}

const between = (from: { x: number; y: number }, to: { x: number; y: number }, steps = 12) =>
  Array.from({ length: steps + 1 }, (_, step) => ({ x: from.x + (to.x - from.x) * step / steps, y: from.y + (to.y - from.y) * step / steps }));

test("the phone shows every project's work in one window, in each range and width @smoke", async ({ page }, { project }) => {
  test.slow();
  await open(page);
  await expect(range(page, "2h")).toHaveAttribute("aria-pressed", "true");
  const plan = main(page).getByRole("region", { name: PLAN });
  await expect(plan.getByRole("button", { name: new RegExp(`^${PLAN}`) })).toContainText("Atlas · 1 building · 1 reviewing · 1 waiting");
  await expect(row(page, CONFLICTS)).toContainText(/#2.*Reviewing/);
  await expect(title(page, CONFLICTS)).toHaveAccessibleDescription("Reviewing");
  await expect(row(page, RULES)).toContainText("Waiting on you");
  await expect(row(page, RULES).locator(".tl-hatched")).toHaveText("23m");
  await expect(row(page, BACKFILL)).toContainText("quiet for 48m");
  await expect(row(page, "Usage log per key").locator(".tl-dashed")).toHaveCount(1);
  await title(page, "Key rotation with an overlap window").click();
  await expect(sheet(page)).toContainText("Queued 10m · Built 52m");
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(main(page).getByRole("region", { name: "Search index rebuild without downtime" })).toContainText("Grove · 1 building · 1 waiting");
  await expect(main(page)).toContainText("running now");
  await expect(main(page)).toContainText(/peak \d+ in 2h/);
  await expect(row(page, "Local change log and outbox queue"), "what merged is hidden").toHaveCount(0);
  await expect(row(page, "Background retry with backoff"), "so is what nobody began").toHaveCount(0);

  await atEachWidth(page, project.name, async (width) => {
    for (const name of ["30m", "6h", "24h", "2h"]) {
      await range(page, name).click();
      await expect(main(page)).toContainText(`in ${name}`);
      await expectSound(page, `${name} at ${String(width)}`);
    }
    for (const control of await main(page).getByRole("button").all()) {
      const { height } = await boxOf(control, "a control of the Timeline");
      // A row's button covers the whole row, and its own box is only the title's.
      if (await control.getAttribute("data-select") === null) expect(height, await control.innerText()).toBeGreaterThanOrEqual(43);
    }
    for (const one of await page.locator(".tl-row").all()) expect((await boxOf(one, "a row")).height).toBeGreaterThanOrEqual(44);
  });

  const merged = main(page).getByRole("button", { name: /^Merged/ });
  await range(page, "24h").click();
  await merged.click();
  await expect(merged).toHaveAttribute("aria-pressed", "true");
  const hidden = Number(/\d+/.exec(await merged.innerText())?.[0]);
  await expect(page.locator("[data-ring=merged]"), "the number is that of the rows").toHaveCount(hidden);
  await expect(row(page, "Local change log and outbox queue")).toContainText("Merged");
  await expectSound(page, "with what merged");
  await range(page, "30m").click();
  await expect(merged).toHaveText("Merged 0");
  await plan.getByRole("button", { name: new RegExp(`^${PLAN}`) }).click();
  await expect(row(page, CONFLICTS)).toHaveCount(0);
  await plan.getByRole("button", { name: new RegExp(`^${PLAN}`) }).click();
  await enlargeText(page);
  await expectSound(page, "larger text");
});

test("a finger across the rows reads a time and leaves the page still, and one that moves up scrolls it", async ({ page }, { project }) => {
  await atEachWidth(page, project.name, async () => {
    // A page of its own, because the last swipe of the width before may still be moving. It returns to where it was.
    await open(page);
    await page.evaluate("scrollTo(0, 0)");
    const lane = await boxOf(row(page, CONFLICTS).locator(".tl-lane"), "a lane");
    const y = lane.y + lane.height / 2;
    const end = await finger(page, between({ x: lane.x + lane.width * 0.2, y }, { x: lane.x + lane.width * 0.5, y: y + 8 }), false);
    // The window has two hours and a little room after now.
    await expect(cross(page)).toHaveText(/^13:3[4-6]:\d{2}$/);
    const [time, axis] = [await boxOf(cross(page).locator("b"), "the time"), await boxOf(page.locator("[data-column]"), "the axis")];
    expect(time.y, "the time is not below the header").toBeGreaterThanOrEqual(axis.y + axis.height);
    expect(await scrolled(page)).toBe(0);
    await end();
    await expect(cross(page)).toHaveCount(0);
    await expect(sheet(page), "lifting the finger presses no row").toHaveCount(0);
    await expect(page).toHaveURL(/\/timeline$/);

    await finger(page, between({ x: lane.x + 100, y: y + 150 }, { x: lane.x + 104, y: y - 50 }));
    await expect.poll(() => scrolled(page), "a vertical swipe that begins on the rows").toBeGreaterThan(100);
    await expect(cross(page)).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
  });
  await open(page);
  await page.evaluate("scrollTo(0, 0)");
  const { x, y, width, height } = await boxOf(row(page, RULES).locator(".tl-lane"), "a lane");
  await page.touchscreen.tap(x + width * 0.7, y + height / 2);
  await expect(sheet(page), "a tap on a bar means its row").toBeVisible();
});

test("a slice opens a sheet that keeps the focus, and Back, Escape and its button close it", async ({ page }, { project }) => {
  test.slow();
  await page.goto("/plans");
  await open(page);
  await atEachWidth(page, project.name, async (width) => {
    for (const close of [
      () => page.goBack(),
      () => page.keyboard.press("Escape"),
      () => sheet(page).getByRole("button", { name: "Close" }).click(),
    ]) {
      await title(page, RULES).focus();
      const before = await scrolled(page);
      await page.keyboard.press("Enter");
      await expect(sheet(page)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/timeline\\?slice=sync%2F3&of=${atlas}$`));
      for (let press = 0; press < 8; press++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate("document.activeElement === document.body || document.querySelector('dialog').contains(document.activeElement)"), "the focus stays inside").toBe(true);
      }
      await close();
      await expect(sheet(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/timeline$/);
      await expect(title(page, RULES), "the focus is back on the row").toBeFocused();
      expect(await scrolled(page)).toBe(before);
    }
    await title(page, RULES).click();
    await expect(sheet(page).getByRole("heading", { level: 2 })).toHaveText(`#3 ${RULES}`);
    await expect(sheet(page)).toContainText(`Atlas · ${PLAN}`);
    await expect(sheet(page)).toContainText("Waiting on you· 1h 10m so far");
    await expect(sheet(page)).toContainText("Claude asked a question");
    await expect(sheet(page).getByRole("list", { name: "Phases" }).getByRole("listitem")).toHaveText([/^Planning13:22 to 13:3412m$/, /^Building13:34 to 14:0935m$/, /^Waiting on you14:09 to now23m$/]);
    await expect(sheet(page).getByRole("list", { name: "Tasks" }).getByRole("listitem")).toHaveCount(2);
    await expect(sheet(page)).toContainText("Stopped before the rule for edit against delete · 14:09");
    const { height } = await boxOf(sheet(page), "the sheet");
    expect(height).toBeLessThanOrEqual(HEIGHT * 0.9 + 1);
    await expectSound(page, `the sheet at ${String(width)}`);
    await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
  });
  await page.goBack();
  await expect(page, "no sheet stayed in the history").toHaveURL(/\/plans$/);
});

test("a link to a slice or a task opens its sheet, which then closes without leaving the screen", async ({ page }) => {
  await page.goto(`/timeline?project=${atlas}&slice=sync/3`);
  await expect(sheet(page)).toBeVisible();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(`/timeline?project=${atlas}`);
  await expect(row(page, BACKFILL), "only this project").toHaveCount(0);
  await page.goto(`/timeline?project=${atlas}&item=task%3Async-2-2`);
  await expect(sheet(page).getByRole("heading", { level: 2 }), "a task is part of its slice").toHaveText(`#2 ${CONFLICTS}`);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await page.goto(`/timeline?project=${atlas}&slice=sync/1`);
  await expect(sheet(page), "also when it merged and merged slices are hidden").toContainText("Merged");
  await page.goto(`/timeline?project=${atlas}&slice=sync/99`);
  await expect(sheet(page)).toContainText("This slice is not in the project");
  await expectSound(page, "the sheet of a slice that is gone");
  await page.keyboard.press("Escape");
  await main(page).getByRole("link", { name: "Show every project" }).click();
  await expect(row(page, BACKFILL)).toBeVisible();
});

test("a slice that merges or disappears while its sheet is open says so, and the sheet stays", async ({ page, demo }) => {
  await open(page);
  await title(page, CONFLICTS).click();
  await sheet(page).getByRole("button", { name: "Close" }).focus();
  editProject(demo, atlas, ({ slices, tasks }) => ({
    slices: slices.map((slice) => slice.ref === "sync/2" ? { ...slice, state: "merged" as const, mergedAt: slice.startedAt, mergePr: 240 } : slice),
    tasks: tasks.map((task) => task.sliceRef === "sync/2" && task.active ? { ...task, state: "completed" as const, active: false, endedAt: task.startedAt } : task),
  }));
  await expect(sheet(page).getByRole("status").first()).toContainText("Merged");
  await expect(sheet(page).getByRole("button", { name: "Close" })).toBeFocused();
  editProject(demo, atlas, ({ slices }) => ({ slices: slices.filter(({ ref }) => ref !== "sync/2") }));
  await expect(sheet(page)).toContainText("It was removed or renamed in its plan, or the link is wrong.");
  await expect(sheet(page).getByRole("button", { name: "Close" })).toBeFocused();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/timeline$/);
});

test("the slice screen says how it stands, what each task did, and leads to the question and the plan", async ({ page }, { project }) => {
  await open(page);
  await title(page, RULES).click();
  await sheet(page).getByRole("link", { name: "Open slice" }).click();
  await expect(page).toHaveURL(`/slice?project=${atlas}&slice=sync%2F3`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Slice 3");
  await expect(main(page)).toContainText(`Atlas · ${PLAN}`);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(RULES);
  await expect(main(page)).toContainText("Waiting on you· 1h 10m so far");
  await expect(main(page).getByRole("list", { name: "Phases" }).getByRole("listitem")).toHaveCount(3);
  await expect(main(page).getByRole("list", { name: "Tasks" }).getByRole("listitem").filter({ hasText: "Last checkpoint" })).toContainText("Stopped before the rule for edit against delete · 14:09");
  for (const words of ["Plan start13:22", "Depends onSlice 2 (not merged)", "MergeAfter your test", "Edit against delete is not decided yet"]) await expect(main(page)).toContainText(words);
  await expect(main(page).getByRole("link", { name: "Read it in the plan" })).toHaveAttribute("href", `/plan?project=${atlas}&plan=sync.md&slice=sync%2F3`);
  await expect(main(page).getByRole("link", { name: "Answer" })).toHaveAttribute("href", new RegExp(`^/question\\?project=${atlas}&question=`));
  await atEachWidth(page, project.name, async (width) => { await expectSound(page, `a slice at ${String(width)}`); });
  await page.goBack();
  await expect(sheet(page), "Back leads to the sheet").toBeVisible();

  await page.goto(`/slice?project=${grove}&slice=search/2`);
  await expect(main(page)).toContainText("Quiet for 48m");
  await expect(main(page)).toContainText("Last checkpoint: Backfilled 3 of 8 shards · 13:44");
  await page.goto(`/slice?project=${grove}&slice=search/4`);
  await expect(main(page)).toContainText("Not started");
  await expect(main(page)).toContainText("No agent reported a task for this slice.");
  await page.goto(`/slice?project=${grove}&slice=search/99`);
  await expect(page.getByRole("heading", { name: "This slice is not in the project" })).toBeVisible();
  await page.goto("/slice");
  await expect(page.getByRole("heading", { name: "No slice is chosen" })).toBeVisible();
});

test("a project that did not arrive, cannot be read or is old says so beside the others", async ({ page, demo: { data: { sections } } }) => {
  await open(page);
  sections.markStale(`project:${atlas}`, "timeout");
  await expect(main(page).getByRole("status").filter({ hasText: /^Atlas has been out of date since \d{2}:\d{2}, because reading it takes too long/ })).toBeVisible();
  sections.set({ name: `project:${grove}`, data: { id: grove, name: "Grove", state: "unavailable", reason: "no-answer" } });
  await expect(page.getByRole("alert")).toContainText("Grove could not be read");
  await expect(row(page, CONFLICTS)).toBeVisible();
  await expectSound(page, "beside a project that cannot be read");
  await page.goto(`/slice?project=${grove}&slice=search/2`);
  await expect(page.getByRole("alert")).toContainText("Grove could not be read");
  await page.goto(`/timeline?project=${grove}&slice=search/2`);
  await expect(sheet(page)).toContainText("Grove could not be read.");
  sections.remove(`project:${grove}`);
  await page.goto(`/slice?project=${grove}&slice=search/2`);
  await expect(page.getByText("Loading the slice")).toBeVisible();
  await page.goto("/timeline");
  await expect(page.getByText("Loading the Timeline")).toBeVisible();
  await expect(row(page, CONFLICTS)).toBeVisible();
});

test("text from a project is shown as text, and a day without work says so", async ({ page, demo }) => {
  const text = "<img src=x onerror=alert(1)> & <b>bold</b>";
  editProject(demo, atlas, ({ plans, slices, tasks }) => ({
    plans: plans.map((plan) => plan.name === "sync.md" ? { ...plan, title: text } : plan),
    slices: slices.map((slice) => slice.ref === "sync/2" ? { ...slice, title: text, summary: text } : slice),
    tasks: tasks.map((task) => task.sliceRef === "sync/2" ? { ...task, title: `${text} 2`, note: text } : task),
  }));
  await open(page, `/timeline?project=${atlas}`);
  await title(page, text).click();
  await expect(sheet(page).getByRole("heading", { level: 2 })).toHaveText(`#2 ${text}`);
  await expect(sheet(page)).toContainText(`Last checkpoint: ${text}`);
  await sheet(page).getByRole("link", { name: "Open slice" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(text);
  await expect(page.locator("main img, main b b")).toHaveCount(0);

  editProject(demo, atlas, ({ slices }) => ({ slices: slices.map((slice) => ({ ...slice, state: "proposed" as const })), tasks: [] }));
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  await open(page, `/timeline?project=${atlas}`);
  await expect(page.getByRole("heading", { name: "Nothing is being worked on" })).toBeVisible();
  await expectSound(page, "a day without work");
});

away("while the PC is away, the rows stop at the last update and a sheet still opens", async ({ page, demo }) => {
  await page.clock.install();
  await open(page);
  await expect(main(page)).toContainText("running now");
  await demo.stop();
  await expect(main(page)).toContainText(/running at \d{2}:\d{2}/);
  for (let tick = 0; tick < 7; tick++) await page.clock.runFor(10_000);
  expect(await page.evaluate("document.querySelector('.tl').getAnimations({ subtree: true }).length"), "nothing looks as if it ran").toBe(0);
  await title(page, RULES).click();
  await expect(sheet(page).getByRole("list", { name: "Phases" })).toContainText(/Waiting on you14:09 to 14:3223m/);
  await expectSound(page, "a sheet without the PC");
  await sheet(page).getByRole("link", { name: "Open slice" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(RULES);
  await expectSound(page, "a slice without the PC");
});
