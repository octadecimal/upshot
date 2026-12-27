import { randomUUID } from "node:crypto";

import { expect, type Locator, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import type { AvailableProject, Slice, Task } from "../../shared/project.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { aSlice, aTask } from "../unit/timeline-fixture.ts";
import { opened } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
import { editProject, test as served } from "./demo-site.ts";

const atlas = idOf(0xa1);
const ADDRESS = `/timeline?project=${atlas}`;

/** Signed in to a server of its own, over the Timeline study at 00:48 UTC, which is 19:48 of the day before on the person's clock. */
const unchecked = served.extend({
  scenario: "timeline",
  timezoneId: "America/New_York",
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
const test = mergeTests(unchecked, checked);
/** The clock of this server runs, and the one of its page is the test's own. */
const running = test.extend({ demo: async ({ startDemo, scenario }, use) => { await use(await startDemo({ scenario, isDemo: false })); } });
/** Without the check for errors on the page: a browser reports each request to a server that is away. */
const away = unchecked.extend({ demo: async ({ startDemo, scenario }, use) => { await use(await startDemo({ scenario, isDemo: false })); } });
for (const one of [test, running, away]) one.beforeEach(({}, { project }) => { one.skip(project.name !== "desktop", "A phone has its own Timeline."); });

const NOW = Date.UTC(2026, 11, 19, 0, 48);
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const ENGINE = "Parallel engine execution and fast-path acceleration";
const STORE = "Content-addressed asset store and upload endpoints";
const WALLET = "Wallet tokenization fallback and retry ledger";
const PROPAGATION = "Asset propagation across duplicate and template flows";
const REPLAYS = "Recorded playtest replays in CI";

const button = (page: Page, name: string | RegExp) => page.getByRole("main").getByRole("button", { name, exact: true });
const title = (page: Page, name: string | RegExp) => page.locator("[data-rows] [data-select]").filter({ hasText: name }).first();
const row = (page: Page, name: string | RegExp) => page.locator(".tl-row").filter({ has: page.locator("[data-select]", { hasText: name }) }).first();
const readout = (page: Page) => page.locator("[data-readout]");
const live = (page: Page) => button(page, /^(Live|Paused)$/);
const legend = (page: Page) => page.getByRole("list", { name: "Legend" });
const column = (page: Page) => boxOf(page.locator("[data-column]"), "the chart's column");
/** A value that the style of each mark sets, such as its color. */
const styled = async (marks: Locator, name: string) => (await Promise.all((await marks.all()).map((mark) => mark.getAttribute("style")))).map((style) => new RegExp(`${name}: ?([^;]+)`).exec(style ?? "")?.[1]);
/** What moves at the end of a slice's last bar. */
const animationOf = (page: Page, ref: string): Promise<string> => page.evaluate(`getComputedStyle([...document.querySelector('[data-select="slice:${ref}"]').closest(".tl-row").querySelectorAll(".tl-bar")].at(-1), "::after").animationName`);
const variable = (page: Page, name: string): Promise<number> => page.evaluate(`Number(document.querySelector('.tl').style.getPropertyValue('${name}'))`);

async function open(page: Page, more = ""): Promise<void> {
  await page.goto(`${ADDRESS}${more}`);
  await expect(page.locator(".tl")).toBeVisible();
}

function edit(demo: DemoServer, change: (project: AvailableProject) => Partial<AvailableProject>): void {
  editProject(demo, atlas, change);
}

function editTask(demo: DemoServer, id: string, changes: Partial<Task>): void {
  edit(demo, ({ tasks }) => ({ tasks: tasks.map((task) => task.id === id ? { ...task, ...changes } : task) }));
}

/** Presses in the chart's column at a part of its width, moves to another, and leaves the button down. */
async function drag(page: Page, over: Locator, from: number, to: number): Promise<void> {
  const [{ x, width }, { y, height }] = [await column(page), await boxOf(over, "the place of the drag")];
  await page.mouse.move(x + from * width, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + (from + to) / 2 * width, y + height / 2);
  await page.mouse.move(x + to * width, y + height / 2);
}

test("the Timeline shows each plan's slices with their phases, and every choice is accessible and fits @smoke", async ({ page }, { project }) => {
  test.slow();
  await open(page);
  await expect(row(page, STORE)).toContainText(/#2 · 2 tasks.*Building.*1h 51m/);
  await expect(row(page, PROPAGATION)).toContainText(/a long wait.*Waiting.*50m/);
  await expect(row(page, /^Media library/)).toContainText(/1 building · 1 reviewing · 1 queued · 1 waiting · 1 unknown · 1 merged.*1\/6 merged/);
  const queued = row(page, /^Media library/).locator('.tl-pip[data-stage="queued"]');
  await expect(queued).toHaveCSS("border-top-style", "dashed");
  await expect(queued).toHaveCSS("box-shadow", "none");
  await expect(row(page, "Flake triage report")).toContainText("Not started");
  await expect(row(page, "Admin storage telemetry dashboard").locator(".tl-dashed")).toHaveCount(1);
  await expect(row(page, "Bulk import from archive").locator(".tl-hint")).toHaveText("Unknown");
  await expect(title(page, STORE)).toHaveAccessibleDescription("Building 1h 51m");
  await expect(row(page, STORE)).toContainText("Planning from Fri 18 Dec, 17:57 to 18:09. Building since Fri 18 Dec, 18:09.");
  for (const width of WIDTHS[project.name] ?? []) {
    await page.setViewportSize({ width, height: 900 });
    for (const names of [[], ["Flat", "24h"], [/^Merged/, "All", "Model"], ["By plan", "Plan", "Close all rows"], ["Open all rows"]]) {
      for (const name of names) await button(page, name).click();
      await expectSound(page, `${String(width)} after ${names.join(", ")}`);
    }
    for (const name of ["30m", "Status", /^Merged/]) await button(page, name).click();
  }
  await enlargeText(page);
  await expectSound(page, "larger text");
});

test("each mark has one meaning: stripes wait, a cap grows, a fade goes on, and a label has room", async ({ page, demo }) => {
  await open(page);
  const bars = (name: string) => row(page, name).locator(".tl-bar");
  await expect(bars(PROPAGATION)).toHaveCount(2);
  await expect(bars(PROPAGATION).nth(0)).toHaveClass(/tl-solid/);
  await expect(bars(PROPAGATION).nth(1)).toHaveClass(/tl-hatched/);
  await expect(bars(PROPAGATION).nth(1)).toHaveText("Waiting on CI · 22m");
  await expect(page.locator(".tl-hatched[data-cap]"), "nothing that waits grows").toHaveCount(0);
  await expect(page.locator(".tl-hatched:not([data-phase=waiting])")).toHaveCount(0);
  await expect(bars(STORE)).toHaveAttribute("data-cap", "live");
  await expect(bars(STORE), "it began before the window").toHaveAttribute("data-cut", "start");
  await expect(bars(REPLAYS)).toHaveAttribute("data-cut", "");
  await expect(bars(REPLAYS)).toHaveText("Building · 9m");

  // Nine minutes of a window of 30, which has a little room after now.
  const [whole, bar] = [await column(page), await boxOf(bars(REPLAYS), "the bar")];
  expect((bar.x - whole.x) / whole.width).toBeCloseTo(21 / 30 / 1.045, 2);
  expect((bar.x + bar.width - whole.x) / whole.width).toBeCloseTo(1 / 1.045, 2);

  await expect(legend(page).getByRole("listitem")).toHaveText(["Planning", "Building", "Reviewing", "Queued", "Unknown", "Ad-hoc session", "Waiting", "Merged", "Running now"]);
  expect(await animationOf(page, "checkout/7")).toBe("live");
  editTask(demo, "checkout-7-1", { quietSince: ago(31), reportedAt: ago(31) });
  await expect(bars(WALLET)).toHaveAttribute("data-cap", "quiet");
  await expect(row(page, WALLET)).toContainText("quiet for 31m");
  expect(await animationOf(page, "checkout/7")).toBe("none");
  await expect(legend(page)).toContainText("Quiet for long");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.evaluate("document.querySelector('.tl').getAnimations({ subtree: true }).length"), "nothing moves").toBe(0);
});

test("the color says the phase, the provider or the plan, and a wait keeps its stripes in each", async ({ page }) => {
  await open(page);
  await button(page, "24h").click();
  const bars = row(page, PROPAGATION).locator(".tl-bar");
  expect(await styled(bars, "--c")).toEqual(["var(--color-mint)", "var(--color-amber)"]);
  await button(page, "Model").click();
  expect(await styled(bars, "--c")).toEqual(["var(--color-violet)", "var(--color-amber)"]);
  await expect(legend(page)).toContainText("ClaudeCodexAntigravity");
  await button(page, "Plan").click();
  expect(await styled(bars, "--c")).toEqual([expect.stringMatching(/^var\(--tl-plan-\d+\)$/), "var(--color-amber)"]);
  await expect(legend(page)).toContainText(ENGINE);
  await expect(row(page, PROPAGATION).locator(".tl-hatched")).toHaveCount(1);
});

test("a slice that failed, was dropped or lost its task says so with a shape and a word", async ({ page, demo }) => {
  edit(demo, ({ slices, tasks }) => ({
    slices: slices.map((slice): Slice => slice.ref === "playtest/3" ? { ...slice, state: "not kept" } : slice),
    tasks: tasks.filter(({ sliceRef }) => sliceRef !== "playtest/1")
      .map((task): Task => task.sliceRef === "playtest/2" ? { ...task, state: "failed", active: false, endedAt: ago(2) } : task),
  }));
  await open(page);
  for (const [name, stage, word] of [[REPLAYS, "failed", "Failed"], ["Cascade drop animation timing verifier", "unknown", "Unknown"], ["Flake triage report", "closed", "Not kept"]] as const) {
    await expect(row(page, name)).toContainText(word);
    await expect(row(page, name).locator("[data-ring]")).toHaveAttribute("data-ring", stage);
  }
  await expect(row(page, REPLAYS).locator(".tl-bar")).toHaveClass(/tl-low/);
  await expect(row(page, "Cascade drop animation timing verifier").locator(".tl-hint[data-unknown=true]")).toHaveText("Unknown");
  await expect(row(page, /^Playtest harness/).locator("[data-stage]")).toHaveCount(3);
  await expectSound(page, "slices that ended badly");
});

test("what is outside the window leaves a word, and a complete plan shows its whole count", async ({ page, demo }) => {
  edit(demo, ({ plans }) => ({ plans: plans.map((plan) => plan.name === "checkout.md" ? { ...plan, state: "complete" as const, completedAt: ago(12) } : plan) }));
  await open(page);
  const plan = row(page, /^Saved carts/);
  await expect(plan).toBeHidden();
  await button(page, /^Merged/).click();
  await expect(plan).toContainText("Complete · 6/7 merged");
  const [words, cell] = [await boxOf(plan.getByText("Complete"), "the count"), await boxOf(plan.locator("> :last-child"), "its cell")];
  expect(words.x, "nothing of the count is cut off").toBeGreaterThanOrEqual(cell.x);
  await expect(plan.locator(".tl-diamond"), "the plan's end").toHaveCount(1);
  await expect(row(page, "Read path and cache keys").locator(".tl-hint")).toHaveText(/^‹ merged .* ago · PR #\d+$/);
});

test("a closed plan draws a lane for up to six slices, and an open one only a line", async ({ page, demo }) => {
  await open(page);
  const plan = row(page, ENGINE);
  const lanes = async () => new Set(await styled(plan.locator(".tl-mini"), "--lane")).size;
  await expect(plan.locator(".tl-hairline")).toHaveCount(1);
  await plan.getByRole("button", { name: `Slices of ${ENGINE}` }).click();
  await expect(plan.locator(".tl-hairline")).toHaveCount(0);
  await expect(title(page, "Bounded compute pool and worker telemetry")).toBeHidden();
  expect(await lanes()).toBe(3);
  await expect(plan).not.toContainText("not drawn");
  for (const [count, drawn] of [[1, 1], [6, 6], [8, 6]] as const) {
    const refs = Array.from({ length: count }, (_, index) => `engine/${String(index + 1)}`);
    edit(demo, ({ slices, tasks }) => ({
      slices: [...slices.filter((slice) => slice.plan !== "engine.md"), ...refs.map((ref) => aSlice(ref, { startedAt: ago(9) }))],
      tasks: [...tasks.filter(({ sliceRef }) => sliceRef?.startsWith("engine/") !== true), ...refs.map((sliceRef) => aTask(sliceRef.replace("/", "-"), { sliceRef, startedAt: ago(9), reportedAt: ago(1) }))],
    }));
    await expect(plan).toContainText(`${String(count)} building`);
    expect(await lanes()).toBe(drawn);
  }
  await expect(plan).toContainText("2 more not drawn");
});

test("ad-hoc work stands last while it is idle and first while it runs", async ({ page, demo }) => {
  await open(page);
  const groups = page.getByRole("list", { name: "Plans" }).locator(".tl-row[data-look=plan]");
  await expect(groups.last()).toContainText(/Ad-hoc sessions.*6 sessions.*Idle.*last 11m ago/);
  await expect(groups.last().locator(".tl-blip")).toHaveCount(2);
  edit(demo, ({ tasks }) => ({ tasks: [...tasks, aTask("t-loose", { title: "A loose task", sliceRef: null, startedAt: ago(5), reportedAt: ago(1) })] }));
  await expect(groups.first()).toContainText(/Ad-hoc sessions.*6 sessions · 1 unlinked.*Active · 1/);
  await expect(groups.first().locator("[data-kind=task]")).toHaveAttribute("data-cap", "live");
  await expect(title(page, "A loose task"), "it opens while something runs").toBeVisible();
  await button(page, "Flat").click();
  await expect(page.getByRole("list", { name: "Slices", exact: true }).locator(".tl-row").first()).toContainText("Ad-hoc sessions");
});

test("the window moves earlier and later, and Live leads back to now", async ({ page }) => {
  await open(page);
  await expect(readout(page)).toHaveText("19:18 – 19:48 · Fri 18 Dec");
  await expect(live(page)).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Later")).toHaveAttribute("aria-disabled", "true");
  await button(page, "Earlier").click();
  await expect(readout(page)).toHaveText("19:03 – 19:33 · Fri 18 Dec");
  await expect(live(page)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("status").filter({ hasText: "19:03" })).toHaveCount(1);
  await expect(page.locator(".tl-now-mark")).toBeHidden();
  await expectSound(page, "a window that does not show now");
  await button(page, "Earlier").click();
  await expect(readout(page)).toHaveText("18:48 – 19:18 · Fri 18 Dec");
  await button(page, "Later").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(readout(page), "it stops at now").toHaveText("19:18 – 19:48 · Fri 18 Dec");
  await expect(live(page)).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Later"), "the focus stays where it was").toBeFocused();
  await expect(button(page, "Later"), "a disabled button would lose it").toHaveJSProperty("disabled", false);
  await button(page, "Earlier").click();
  await live(page).click();
  await expect(readout(page)).toHaveText("19:18 – 19:48 · Fri 18 Dec");
  await button(page, "UTC").click();
  await expect(readout(page)).toHaveText("00:18 – 00:48 · Sat 19 Dec");
  await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board" }).click();
  await page.goBack();
  await expect(readout(page), "the choices last while the page is open").toHaveText("00:18 – 00:48 · Sat 19 Dec");
});

test("the lines behind the rows stand at the axis' times, and the milestones stand on it", async ({ page }) => {
  await open(page);
  await button(page, "6h").click();
  // Without the tick that makes room for the Now mark.
  const gaps: number[] = await page.evaluate(`(() => {
    const center = (mark) => { const { left, width } = mark.getBoundingClientRect(); return left + width / 2; };
    const lines = [...document.querySelectorAll(".tl-grid-line")].map(center);
    return [...document.querySelectorAll(".tl-tick")].map((tick) => Math.min(...lines.map((line) => Math.abs(line - center(tick)))));
  })()`);
  expect(gaps.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...gaps)).toBeLessThanOrEqual(1);

  const pins = page.getByRole("list", { name: "Milestones" }).getByRole("button");
  const [axis, whole] = [await boxOf(page.locator(".tl-axis"), "the axis"), await column(page)];
  expect(await pins.count()).toBeGreaterThan(1);
  for (const pin of await pins.all()) {
    const { x, y, width } = await boxOf(pin, "a milestone");
    expect(y).toBeGreaterThanOrEqual(axis.y);
    expect(x + width / 2).toBeGreaterThanOrEqual(whole.x);
    expect(x + width / 2).toBeLessThanOrEqual(whole.x + whole.width);
  }
  await pins.last().click();
  await expect(pins.last()).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/item=milestone/);
  await button(page, "24h").click();
  await expect(pins.filter({ hasText: /^\d+$/ }).first(), "those too close share a mark").toHaveAccessibleName(/^\d+ milestones: PR #\d+ merged, /);
});

test("a drag across the axis or a row looks closer, and selects nothing", async ({ page }) => {
  await open(page);
  const brush = page.locator(".tl-axis .tl-drag");
  await drag(page, page.locator("[data-axis]"), 0.2, 0.4);
  await expect(brush).toBeVisible();
  await page.mouse.up();
  await expect(brush).toBeHidden();
  await expect(readout(page)).toHaveText("19:24 – 19:30 · Fri 18 Dec");
  await expect(live(page)).toHaveAttribute("aria-pressed", "false");
  await page.locator("[data-axis]").dblclick({ position: { x: 20, y: 6 } });
  await expect(readout(page)).toHaveText("19:18 – 19:48 · Fri 18 Dec");

  await drag(page, row(page, STORE), 0.6, 0.3);
  await page.mouse.up();
  await expect(readout(page)).toHaveText("19:27 – 19:36 · Fri 18 Dec");
  await expect(page).toHaveURL(ADDRESS);
  await page.keyboard.press("Escape");
  await expect(live(page)).toHaveAttribute("aria-pressed", "true");

  await drag(page, row(page, STORE), 0.6, 0.3);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-dragging]")).toHaveCount(0);
  await page.mouse.up();
  await expect(page).toHaveURL(ADDRESS);
  await expect(readout(page)).toHaveText("19:18 – 19:48 · Fri 18 Dec");

  await drag(page, row(page, STORE), 0.5, 0.502);
  await page.mouse.up();
  await expect(title(page, STORE), "a press that hardly moves is a press").toHaveAttribute("aria-pressed", "true");
});

test("a live update keeps the drag, the window, the selection, the open rows and the focus", async ({ page, demo }) => {
  await open(page);
  await title(page, STORE).click();
  await drag(page, row(page, STORE), 0.3, 0.6);
  const brush = page.locator(".tl-layer .tl-drag");
  const before = await boxOf(brush, "the drag");
  editTask(demo, "checkout-7-1", { title: "A new title of the task" });
  await expect(title(page, "A new title of the task")).toBeVisible();
  expect(await boxOf(brush, "the drag after the update")).toMatchObject({ x: before.x, width: before.width });
  await page.mouse.up();
  await expect(readout(page)).toHaveText("19:27 – 19:36 · Fri 18 Dec");
  await title(page, STORE).focus();
  editTask(demo, "checkout-7-1", { title: "Another title of the task" });
  await expect(title(page, "Another title of the task")).toBeVisible();
  await expect(readout(page)).toHaveText("19:27 – 19:36 · Fri 18 Dec");
  await expect(title(page, STORE)).toHaveAttribute("aria-pressed", "true");
  await expect(title(page, STORE)).toBeFocused();
});

test("the address holds the selection, which the keyboard can change and Back undoes", async ({ page }) => {
  await page.goto("/plans");
  await open(page);
  await title(page, STORE).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${ADDRESS}&slice=media%2F2`);
  await expect(title(page, STORE)).toHaveAttribute("aria-pressed", "true");
  await expect(row(page, STORE)).toHaveAttribute("data-selected", "true");
  await expect(title(page, STORE)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/item=task%3Amedia-2/);
  await title(page, ENGINE).click();
  await expect(page).toHaveURL(`${ADDRESS}&item=plan%3Aengine.md`);
  await expect(page.locator("[data-selected=true]")).toHaveCount(1);
  await page.reload();
  await expect(title(page, ENGINE)).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(page, "one step back leaves the selection, however much was looked at").toHaveURL(ADDRESS);
  await expect(page.locator("[data-selected=true]")).toHaveCount(0);

  await title(page, ENGINE).click();
  await title(page, ENGINE).click();
  await expect(page, "a second press takes it back").toHaveURL(ADDRESS);
  await open(page, "&slice=engine/1");
  await expect(title(page, "Work-stealing scheduler behind a feature flag"), "a merged slice that a link names is shown").toHaveAttribute("aria-pressed", "true");
  await open(page, "&item=nothing");
  await expect(page.locator("[data-selected=true]")).toHaveCount(0);
});

test("a link to a task opens its row, which can still be closed", async ({ page }) => {
  const selected = page.locator("[data-selected=true]");
  for (const [id, name] of [["media-2-1", "Planning"], ["session-1", "Ad-hoc session"]] as const) {
    const address = `${ADDRESS}&item=task%3A${id}`;
    await open(page, `&item=task%3A${id}`);
    await expect(selected, "the task is shown, although its row starts closed").toContainText(name);
    const group = page.locator("li").filter({ has: selected }).filter({ has: page.locator(".tl-chevron") }).last();
    const label = await group.locator(".tl-chevron").first().getAttribute("aria-label");
    const chevron = page.getByRole("button", { name: label ?? "", exact: true });

    await chevron.click();
    await expect(chevron).toHaveAttribute("aria-expanded", "false");
    await expect(selected).toHaveCount(0);
    await expect(page, "the task stays selected").toHaveURL(address);
    await chevron.click();
    await expect(selected).toContainText(name);

    await open(page, `&item=task%3A${id}`);
    await title(page, ENGINE).click();
    await expect(row(page, ENGINE)).toHaveAttribute("data-selected", "true");
    await expect(chevron, "the row stays open when something else is selected").toHaveAttribute("aria-expanded", "true");
  }
});

test("one press of Escape closes one thing", async ({ page }) => {
  await open(page, "&slice=media/2");
  await button(page, "Earlier").click();
  await page.getByRole("button", { name: "10 running" }).click();
  await expect(page.getByRole("group", { name: "Running tasks" })).toBeVisible();
  // From the chart, which would take the press for itself.
  await title(page, STORE).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Running tasks" })).toBeHidden();
  await expect(live(page), "the window stays").toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(live(page)).toHaveAttribute("aria-pressed", "true");
  await expect(title(page, STORE), "the selection stays").toHaveAttribute("aria-pressed", "true");
});

test("the time under the pointer shows, and takes no press from the row", async ({ page }) => {
  await open(page);
  const [{ x, width }, { y, height }] = [await column(page), await boxOf(row(page, STORE), "the row")];
  await page.mouse.move(x + width * 20 / 30 / 1.045, y + height / 2);
  await expect(page.locator(".tl-cross")).toHaveText(/^19:3[78]:\d{2}$/);
  await page.mouse.down();
  await page.mouse.up();
  await expect(title(page, STORE)).toHaveAttribute("aria-pressed", "true");
  await row(page, /^Media library/).locator(".tl-pip").first().click();
  await expect(title(page, /^Media library/), "a press on a square is one on its row").toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(x - 50, y + height / 2);
  await expect(page.locator(".tl-cross")).toHaveCount(0);

  await page.setViewportSize({ width: 1100, height: 600 });
  await page.evaluate("scrollTo(0, 500)");
  await page.mouse.move(600, 400);
  const [head, time] = [await boxOf(page.locator(".tl-head"), "the head"), await boxOf(page.locator(".tl-cross b"), "the time")];
  expect(time.y, "the time stands below the head, also after scrolling").toBeGreaterThanOrEqual(head.y + head.height);
  expect(time.y).toBeLessThan(head.y + head.height + 10);
});

test("text from a project is shown as text", async ({ page, demo }) => {
  const text = "<img src=x onerror=alert(1)> & <b>bold</b> </script>";
  edit(demo, ({ slices, plans, tasks }) => ({
    slices: slices.map((slice) => slice.ref === "media/2" ? { ...slice, title: text } : slice),
    plans: plans.map((plan) => plan.name === "engine.md" ? { ...plan, title: text } : plan),
    tasks: tasks.map((task) => task.id === "engine-2-1" ? { ...task, title: text, model: text } : task),
  }));
  await open(page);
  await button(page, "Open all rows").click();
  await button(page, "Plan").click();
  await expect(page.locator("[data-select]", { hasText: text })).toHaveCount(3);
  await expect(page.locator("main img, main [data-select] b")).toHaveCount(0);
  await expectSound(page, "text with markup");
});

test.describe("with questions", () => {
  test.use({ scenario: "busy" });
  test("an open question makes its slice wait on the person, until the agent has read the reply", async ({ page, demo: { data: { sections } } }) => {
    const inbox = sections.get("inbox");
    if (inbox?.name !== "inbox") throw new Error("The demo has no inbox.");
    const { data } = inbox;
    const question = data.questions.find(({ sliceRef, state }) => sliceRef === "sync/3" && state === "open");
    if (question === undefined) throw new Error("The demo has no question on this slice.");
    const answer = (state: "waiting" | "picked-up"): InboxSection => ({
      ...data,
      // It stays open until the agent picks the reply up.
      questions: data.questions.map((one) => one.id === question.id && state === "picked-up" ? { ...one, state: "answered", closedAt: one.askedAt } : one),
      replies: [...data.replies, {
        id: randomUUID(), target: { kind: "question", questionId: question.id, revision: question.revision }, body: { option: null, note: "The later one wins." }, version: 1, state,
        from: { kind: "pc" }, delivery: "checkpoint", sentAt: question.askedAt, pickedUpAt: state === "waiting" ? null : question.askedAt, pickedUpBy: null, doneAt: null, outdatedAt: null, result: null,
      }],
    });
    await open(page);
    const slice = row(page, "Merge rules for records edited and deleted at once");
    await expect(slice).toContainText("Waiting on you");
    await expect(slice.locator(".tl-hatched")).toHaveText(/^Waiting on you · /);
    sections.set({ name: "inbox", data: answer("waiting") });
    await expect(slice).toContainText("Reply not read yet");
    sections.set({ name: "inbox", data: answer("picked-up") });
    await expect(slice.locator(".tl-bar").last()).toHaveAttribute("data-cap", "live");
    await expect(slice).not.toContainText("Reply not read yet");
  });
});

test("without a project there is a choice, and a project that did not arrive or cannot be read says so", async ({ page, demo: { data: { sections } } }) => {
  await page.goto("/timeline");
  await page.getByRole("list", { name: "Projects" }).getByRole("link", { name: "Atlas" }).click();
  await expect(page).toHaveURL(ADDRESS);
  await expect(page.locator(".tl")).toBeVisible();
  sections.set({ name: `project:${atlas}`, data: { id: atlas, name: "Atlas", state: "unavailable", reason: "no-answer" } });
  await expect(page.getByRole("alert")).toContainText("Atlas could not be read");
  sections.remove(`project:${atlas}`);
  await page.reload();
  await expect(page.getByText("Loading the Timeline")).toBeVisible();
});

test("a project out of date, without work, or without plans says what it shows", async ({ page, demo }) => {
  await open(page);
  demo.data.sections.markStale(`project:${atlas}`, "timeout");
  await expect(page.getByRole("status").filter({ hasText: /out of date since \d{2}:\d{2}, because reading it takes too long/ })).toBeVisible();
  await expect(page.locator(".tl")).toBeVisible();

  edit(demo, ({ tasks }) => ({
    plans: [], planVersions: [], slices: [], milestones: [], activeCount: { verified: 1, coverage: "incomplete" },
    tasks: [...tasks.filter(({ sliceRef }) => sliceRef === null), aTask("t-1", { title: "A loose task", sliceRef: null, startedAt: ago(5), reportedAt: ago(1) })],
  }));
  await expect(page.getByRole("list", { name: "Running" }).locator("[data-select]")).toHaveText(["A loose task"]);
  await expect(page.getByText("running now at least")).toBeVisible();
  for (const name of ["Flat", /^Merged/, "Open all rows"]) await expect(button(page, name)).toHaveCount(0);
  await page.getByText("Earlier (6)").click();
  await expect(page.getByRole("list", { name: "Earlier" }).locator("[data-select]")).toHaveCount(6);
  await expectSound(page, "a project without plans");

  edit(demo, () => ({ tasks: [] }));
  await expect(page.getByRole("heading", { name: "Nothing happened here yet" })).toBeVisible();
});

test("a view that leaves everything out offers what merged, and a plan that is not merged yet leads to the others", async ({ page, demo }) => {
  edit(demo, ({ plans, slices }) => ({
    plans: plans.map((plan) => ({ ...plan, state: "complete" as const, completedAt: ago(12) })),
    slices: slices.map((slice): Slice => ({ ...slice, state: "merged", mergedAt: slice.mergedAt ?? ago(12) })),
  }));
  await open(page, "&plan=media.md");
  await expect(page.getByText("Nothing is open here. 6 merged slices are hidden.")).toBeVisible();
  await button(page, "Show what merged").click();
  await expect(row(page, /^Media library/)).toContainText("Complete · 6/6 merged");
  await expect(row(page, ENGINE)).toHaveCount(0);
  await page.goto(`${ADDRESS}&plan=gone.md`);
  await expect(page.getByRole("heading", { name: "This plan is not in the project" })).toBeVisible();
  await page.getByRole("link", { name: "Show all plans" }).click();
  await expect(page).toHaveURL(ADDRESS);
});

/** How many slices the test of a big project has. */
const MANY = 200;

/** A project with that many slices in ten plans, of which every fourth runs. */
function manySlices(): Partial<AvailableProject> {
  const plans = Array.from({ length: 10 }, (_, index) => `plan-${String(index + 1)}`);
  const slices = Array.from({ length: MANY }, (_, index) => (
    aSlice(`${plans[index % plans.length] ?? ""}/${String(Math.floor(index / plans.length) + 1)}`, { title: `Slice ${String(index + 1)} of many`, startedAt: ago(300) })
  ));
  const tasks = slices.flatMap(({ ref, title: name }, index) => { const id = ref.replace("/", "-"); return [
    aTask(`${id}-plan`, { sliceRef: ref, title: name, role: "Planning", state: "completed", startedAt: ago(200), endedAt: ago(90), reportedAt: ago(90) }),
    aTask(`${id}-build`, { sliceRef: ref, title: name, startedAt: ago(90), reportedAt: ago(1), ...index % 4 === 0 ? {} : { state: "completed" as const, active: false, endedAt: ago(index % 25 + 1) } }),
  ]; });
  return { slices, tasks, plans: plans.map((name) => ({ name: `${name}.md`, title: name, state: "active", startedAt: ago(300), completedAt: null })), planVersions: [], milestones: [] };
}

/**
 * Counts the components that React draws again, as its developer tools do: one that did work in a commit has the flag
 * 1. `rows` are those that draw a plan, a slice, a task or a bar, known by the names of what they are given.
 */
const COUNT_DRAWN = `(() => {
  window.drawn = { rows: 0, all: 0 };
  const ROWS = ["selectedTask", "sliceTitle", "planColor", "shown", "piece"];
  const visit = (fiber, before) => {
    if (fiber === before) return;
    const isComponent = typeof fiber.type === "function" || fiber.tag === 14 || fiber.tag === 15;
    if (isComponent && (fiber.flags & 1) === 1) {
      window.drawn.all += 1;
      if (ROWS.some((name) => name in (fiber.memoizedProps ?? {}))) window.drawn.rows += 1;
    }
    if (before !== null && fiber.child === before.child) return;
    for (let child = fiber.child; child !== null; child = child.sibling) visit(child, child.alternate);
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount: () => undefined, onPostCommitFiberRoot: () => undefined,
    onCommitFiberRoot: (_, { current }) => { visit(current, current.alternate); },
  };
})()`;

running("while time passes, no row of 200 slices is drawn again, and the open bars grow", async ({ page, demo }) => {
  edit(demo, manySlices);
  await page.clock.install();
  await page.addInitScript(COUNT_DRAWN);
  await open(page);
  await button(page, "Open all rows").click();
  await expect(page.locator("[data-select^='slice:']")).toHaveCount(MANY);
  const bar = row(page, "Slice 1 of many").locator(".tl-bar").last();
  await expect(bar).toHaveAttribute("data-cap", "live");
  /** What was drawn since the last time that this was asked. */
  const drawn = (): Promise<{ rows: number; all: number }> => page.evaluate("(() => { const counted = window.drawn; window.drawn = { rows: 0, all: 0 }; return counted; })()");
  expect((await drawn()).rows, "the counter sees every slice and task").toBeGreaterThan(3 * MANY);
  const before = await variable(page, "--data");
  for (let tick = 0; tick < 3; tick++) await page.clock.runFor(10_000);
  await expect.poll(() => variable(page, "--data")).toBeGreaterThan(before + 0.4);
  const { rows, all } = await drawn();
  expect(rows).toBe(0);
  expect(all, "the axis follows the clock").toBeGreaterThan(0);

  await title(page, "Slice 1 of many").click();
  await expect(title(page, "Slice 1 of many")).toHaveAttribute("aria-pressed", "true");
  const pressed = await drawn();
  expect(pressed.rows, "a press draws its own row again").toBeGreaterThan(0);
  expect(pressed.rows, "and not those of the others").toBeLessThan(MANY / 4);
});

for (const area of [null, "Beacon"]) {
  running(`project labels stay stable as the Timeline moves (${area ?? "whole repository"}) @smoke`, async ({ page, demo }) => {
    const many = manySlices();
    edit(demo, () => ({
      ...many, projects: ["Beacon"],
      plans: many.plans?.map(plan => ({ ...plan, project: "Beacon" })) ?? [],
    }));
    await page.clock.install();
    await page.addInitScript(COUNT_DRAWN);
    const address = area === null ? "" : `&area=${area}`;
    await open(page, address);
    await button(page, "Open all rows").click();
    await expect(page.locator("[data-select^='slice:']")).toHaveCount(MANY);
    await expect(page.locator("[data-rows]").getByText("Beacon ·", { exact: true })).toHaveCount(area === null ? 10 : 0);
    const drawn = (): Promise<{ rows: number; all: number }> => page.evaluate("(() => { const counted = window.drawn; window.drawn = { rows: 0, all: 0 }; return counted; })()");
    expect((await drawn()).rows).toBeGreaterThan(3 * MANY);
    const before = await variable(page, "--data");
    for (let tick = 0; tick < 3; tick++) await page.clock.runFor(10_000);
    await expect.poll(() => variable(page, "--data")).toBeGreaterThan(before + 0.4);
    const { rows, all } = await drawn();
    expect(rows).toBe(0);
    expect(all, "the axis follows the clock").toBeGreaterThan(0);
  });
}

test("a stale project pauses its Timeline while the server stays connected", async ({ page, demo }) => {
  await open(page);
  await expect(live(page)).toHaveText("Live");
  await expect(page.getByText("running now", { exact: true }).last()).toBeVisible();
  const project = demo.data.sections.get(`project:${atlas}`);
  if (project === undefined || !("state" in project.data)) throw new Error("The demo has no Atlas project.");
  demo.data.sections.markStale(`project:${atlas}`, "timeout");
  await expect(live(page)).toHaveText("Paused");
  await expect(page.getByText(/running at \d/)).toBeVisible();
  expect(await animationOf(page, "media/2")).toBe("none");
  demo.data.sections.set({ name: `project:${atlas}`, data: project.data });
  await expect(live(page)).toHaveText("Live");
});

away("while the server is away, the bars stop at the last update and the chart can still be used", async ({ page, demo }) => {
  await page.clock.install();
  await open(page);
  await expect(live(page)).toHaveText("Live");
  const gap = async () => await variable(page, "--now") - await variable(page, "--data");
  expect(await gap()).toBe(0);
  await demo.stop();
  await expect(live(page)).toHaveText("Paused");
  const stopped = await variable(page, "--data");
  for (let tick = 0; tick < 6; tick++) await page.clock.runFor(10_000);
  await expect.poll(gap).toBeGreaterThan(0.6);
  expect(await variable(page, "--data")).toBe(stopped);
  expect(await animationOf(page, "media/2"), "nothing looks as if it ran").toBe("none");
  await title(page, STORE).click();
  await expect(title(page, STORE)).toHaveAttribute("aria-pressed", "true");
  await button(page, "Earlier").click();
  await expect(live(page)).toHaveAttribute("aria-pressed", "false");
  await expectSound(page, "the Timeline without its server");
});
