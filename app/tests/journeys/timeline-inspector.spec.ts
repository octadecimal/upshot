import { expect, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import type { AvailableProject, Slice, Task } from "../../shared/project.ts";
import { aReply, aTask } from "../unit/timeline-fixture.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened } from "./built-server.ts";
import { enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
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
/** Without the check for errors on the page: a browser reports each request to a server that is away. */
const away = unchecked.extend({ demo: async ({ startDemo, scenario }, use) => { await use(await startDemo({ scenario, isDemo: false })); } });
for (const one of [test, away]) one.beforeEach(({}, { project }) => { one.skip(project.name !== "desktop", "A phone has a sheet instead."); });

const NOW = Date.UTC(2026, 11, 19, 0, 48);
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const STORE = "Content-addressed asset store and upload endpoints";
const WALLET = "Wallet tokenization fallback and retry ledger";
const PROPAGATION = "Asset propagation across duplicate and template flows";
const DISCOVERY = "Fast-screened discovery with checkpoint restore";
const SCHEDULER = "Work-stealing scheduler behind a feature flag";

const rail = (page: Page) => page.getByRole("complementary", { name: "Inspector" });
const heading = (page: Page) => rail(page).getByRole("heading", { level: 2 });
const title = (page: Page, name: string | RegExp) => page.locator("[data-rows] [data-select]").filter({ hasText: name }).first();
const row = (page: Page, name: string | RegExp) => page.locator(".tl-row").filter({ has: page.locator("[data-select]", { hasText: name }) }).first();
const close = (page: Page) => rail(page).getByRole("button", { name: "Close", exact: true });
const pick = (page: Page, name: string | RegExp) => rail(page).getByRole("button", { name });
const fact = (page: Page, name: string) => rail(page).locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd");
const count = (page: Page, name: string) => rail(page).getByRole("list", { name: "Counts" }).getByRole("listitem").filter({ hasText: new RegExp(`${name}$`) });

async function open(page: Page, more = ""): Promise<void> {
  await page.goto(`${ADDRESS}${more}`);
  await expect(page.locator(".tl")).toBeVisible();
}

function edit(demo: DemoServer, change: (project: AvailableProject) => Partial<AvailableProject>): void {
  editProject(demo, atlas, change);
}

function editSlice(demo: DemoServer, ref: string, changes: Partial<Slice>): void {
  edit(demo, ({ slices }) => ({ slices: slices.map((slice) => slice.ref === ref ? { ...slice, ...changes } : slice) }));
}

function editTask(demo: DemoServer, id: string, changes: Partial<Task>): void {
  edit(demo, ({ tasks }) => ({ tasks: tasks.map((task) => task.id === id ? { ...task, ...changes } : task) }));
}

async function expectSoundAt(page: Page, widths: readonly number[], where: string): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expectSound(page, `${where} at ${String(width)}`);
  }
}

test("each kind of thing on the Timeline has a card that explains it @smoke", async ({ page, demo }, { project }) => {
  test.slow();
  const widths = WIDTHS[project.name] ?? [];
  editSlice(demo, "media/2", { merge: "on green", prs: [{ number: 231, url: "https://github.com/example/atlas/pull/231" }] });
  editTask(demo, "engine-2-1", { note: "Restored 3 of 4 checkpoints", noteAt: ago(5), rationale: "It has to keep the order.", learning: { summary: "The screen needs the seed.", detail: null } });
  await open(page);

  await title(page, STORE).click();
  await expect(heading(page)).toHaveText(STORE);
  await expect(rail(page)).toContainText(/Building· 1h 51m so far/);
  await expect(rail(page)).toContainText("strict quota, and reference-in-use enforcement");
  await expect(rail(page).getByRole("list", { name: "Phases" }).getByRole("listitem")).toHaveText([/^Planning17:57 to 18:0912m$/, /^Building18:09 to now1h 39m$/]);
  await expect(fact(page, "Plan start")).toHaveText("17:57");
  await expect(fact(page, "Model")).toHaveText("Opus 5.5");
  await expect(fact(page, "Depends on")).toHaveText("Slice 1");
  await expect(fact(page, "Merge")).toHaveText("When its checks pass");
  await expect(fact(page, "Merged"), "a fact that nobody knows leaves no line").toHaveCount(0);
  await expect(fact(page, "Pull request").getByRole("link")).toHaveAttribute("href", "https://github.com/example/atlas/pull/231");
  await expect(rail(page).getByRole("link", { name: "Open slice in List" })).toHaveAttribute("href", `/list?project=${atlas}&plan=media.md&slice=media%2F2`);
  await expect(rail(page).getByRole("link", { name: "Read the plan" })).toHaveAttribute("href", `/plan?project=${atlas}&plan=media.md&slice=media%2F2`);
  await expectSoundAt(page, widths, "a slice");

  // From one card to the next, with the keyboard.
  await pick(page, /^Media library/).focus();
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText(/^Media library/);
  await expect(rail(page), "the pressed name is gone with its card").toBeFocused();
  await expect(rail(page)).toContainText("1 of 6 slices merged1 building · 1 reviewing · 1 queued · 1 waiting · 1 unknown · 1 merged");
  await expect(rail(page).getByRole("list", { name: "Slices" }).getByRole("listitem")).toHaveCount(6);
  await expect(pick(page, "#5 Admin storage telemetry dashboard")).toContainText("Queued");
  await expect(rail(page).getByRole("link", { name: "Open plan" })).toHaveAttribute("href", `/plan?project=${atlas}&plan=media.md`);
  await expectSoundAt(page, widths, "a plan");

  await title(page, DISCOVERY).click();
  await expect(rail(page).getByRole("heading", { name: "Tasks · 2" })).toBeVisible();
  await pick(page, /Discovery screen and checkpoint restore/).click();
  await expect(page).toHaveURL(/item=task%3Aengine-2-1/);
  await expect(heading(page)).toHaveText("Discovery screen and checkpoint restore");
  for (const words of ["Running· 1h 39m", "Restored 3 of 4 checkpoints · 19:43", "It has to keep the order.", "The screen needs the seed."]) await expect(rail(page)).toContainText(words);
  await expectSoundAt(page, widths, "a task");
  await pick(page, `#2 ${DISCOVERY}`).click();
  await expect(heading(page)).toHaveText(DISCOVERY);

  await title(page, "Ad-hoc sessions").click();
  await expect(fact(page, "Sessions")).toHaveText("6");
  await expect(fact(page, "Last one ended")).toHaveText("11m ago");
  await expectSoundAt(page, widths, "the sessions");
  await rail(page).getByRole("list", { name: "Tasks" }).getByRole("button").first().click();
  await expect(fact(page, "Role")).toHaveText("Session");

  await page.getByRole("button", { name: "24h", exact: true }).click();
  const pin = page.getByRole("list", { name: "Milestones" }).getByRole("button", { name: /^\d+ milestones/ }).first();
  const size = Number(/^\d+/.exec(await pin.getAttribute("aria-label") ?? "")?.[0]);
  await pin.click();
  await expect(heading(page)).toHaveText(/^PR #\d+ merged$/);
  const together = rail(page).getByRole("list", { name: "At the same mark" }).getByRole("button");
  await expect(together, "the others of the mark are not lost").toHaveCount(size - 1);
  const other = /^PR #\d+ merged/.exec(await together.first().textContent() ?? "")?.[0] ?? "";
  await together.first().click();
  await expect(heading(page)).toHaveText(other);
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await expectSoundAt(page, widths, "a milestone");
  await enlargeText(page);
  await expectSound(page, "a card with larger text");
});

test("a card closes with its button or Escape, one thing at a time, and gives the focus back to its row", async ({ page }) => {
  await open(page);
  await expect(close(page), "the overview is not a card").toHaveCount(0);
  await title(page, STORE).click();
  await close(page).click();
  await expect(page).toHaveURL(ADDRESS);
  await expect(heading(page)).toHaveText("Right now");
  await expect(title(page, STORE)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText(STORE);
  await page.getByRole("button", { name: "Earlier", exact: true }).click();
  await page.getByRole("button", { name: "10 running" }).click();
  await close(page).focus();
  const live = page.getByRole("main").getByRole("button", { name: "Live", exact: true });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Running tasks" })).toBeHidden();
  await expect(live, "the window stays").toHaveAttribute("aria-pressed", "false");
  await title(page, STORE).focus();
  await page.keyboard.press("Escape");
  await expect(live).toHaveAttribute("aria-pressed", "true");
  await expect(heading(page), "the card stays").toHaveText(STORE);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(ADDRESS);
  await page.keyboard.press("Escape");
  await expect(page, "there is nothing more to close").toHaveURL(ADDRESS);

  await page.evaluate("scrollTo(0, 300)");
  await title(page, PROPAGATION).click();
  const before: number = await page.evaluate("scrollY");
  await close(page).click();
  await expect(page).toHaveURL(ADDRESS);
  expect(await page.evaluate("scrollY"), "the page stays where it was").toBe(before);
});

test("the inspector can be hidden, which keeps the selection and lasts while the page is open", async ({ page }) => {
  await open(page, "&slice=media/2");
  const toggle = page.getByRole("main").getByRole("button", { name: "Inspector", exact: true });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const before = await page.locator("[data-column]").boundingBox();
  await toggle.click();
  await expect(rail(page)).toHaveCount(0);
  await expect(toggle).toBeFocused();
  expect((await page.locator("[data-column]").boundingBox())?.width, "the chart takes the room").toBeGreaterThan((before?.width ?? 0) + 200);
  await expect(title(page, STORE)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page, "Escape closes nothing that nobody sees").toHaveURL(/slice=media/);
  await title(page, PROPAGATION).click();
  await expect(rail(page), "a selection does not bring it back").toHaveCount(0);
  await expectSound(page, "without the inspector");
  await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board" }).click();
  await page.goBack();
  await expect(page.locator(".tl")).toBeVisible();
  await expect(rail(page)).toHaveCount(0);
  await toggle.click();
  await expect(heading(page)).toHaveText(PROPAGATION);
});

test("the overview counts what goes on, and names what is missing when it cannot be complete", async ({ page, demo }) => {
  await open(page);
  await expect(rail(page)).toContainText("Atlas · overview");
  for (const [name, number] of [["running", "10"], ["waiting", "1"], ["in review", "2"], ["merged", "11"]] as const) await expect(count(page, name)).toHaveText(`${number}${name}`);
  await expect(rail(page)).not.toContainText("There may be more");
  await expect(rail(page).getByRole("list", { name: "Needs attention" }).getByRole("button")).toHaveText([new RegExp(`^${PROPAGATION}waiting 22m`), /review 31m$/, /review 14m$/]);
  await expect(rail(page).getByRole("list", { name: "Recent merges" }).getByRole("button").first()).toHaveText(`${SCHEDULER}21m ago`);
  await expectSoundAt(page, [1100, 1440], "the overview");

  edit(demo, ({ sources }) => ({ sources: { ...sources, assignments: "stale" }, activeCount: { coverage: "incomplete", verified: 10 } }));
  await expect(rail(page)).toContainText("There may be more in Atlas: its tasks are out of date.");
  await expect(count(page, "running")).toHaveText("10+running");
  await expect(count(page, "merged"), "this one needs no tasks").toHaveText("11merged");
  edit(demo, ({ sources }) => ({ sources: { ...sources, plans: "partial", assignments: "unavailable" }, tasks: [], activeCount: { coverage: "incomplete", verified: 0 } }));
  await expect(rail(page)).toContainText("There may be more in Atlas: its plans were read only in part and its tasks could not be read.");
  await expect(count(page, "running"), "nobody knows, which is not the same as none").toHaveText("–Unknown numberrunning");
  await expect(count(page, "merged")).toHaveText("11+merged");
  await expectSound(page, "an overview that is not complete");

  await page.goto(`${ADDRESS}&plan=engine.md`);
  await expect(rail(page)).toContainText("Parallel engine execution and fast-path acceleration · overview");
  await expect(count(page, "merged")).toHaveText("1+merged");
  await rail(page).getByRole("list", { name: "Recent merges" }).getByRole("button").click();
  await expect(heading(page)).toHaveText(SCHEDULER);
});

test("a selected slice that merges or disappears says so, and the focus and the place stay", async ({ page, demo }) => {
  await open(page);
  await title(page, STORE).focus();
  await page.keyboard.press("Enter");
  const status = rail(page).getByRole("status").first();
  await expect(status).toHaveText(`${STORE}: Building`);
  const before = await row(page, STORE).boundingBox();

  edit(demo, ({ slices, tasks }) => ({
    slices: slices.map((slice) => slice.ref === "media/2" ? { ...slice, state: "merged" as const, mergedAt: ago(0), mergePr: 231, prs: [{ number: 231, url: null }] } : slice),
    tasks: tasks.map((task) => task.sliceRef === "media/2" && task.active ? { ...task, state: "completed" as const, active: false, endedAt: ago(0) } : task),
  }));
  await expect(status).toHaveText(`${STORE}: Merged`);
  await expect(rail(page)).toContainText("Merged· 1h 51m in all");
  await expect(rail(page)).toContainText("Merged slices are hidden. Its row stays until you close this.");
  await expect(fact(page, "Pull request"), "an address that is not known is no link").toHaveText("#231");
  await expect(title(page, STORE)).toBeFocused();
  expect((await row(page, STORE).boundingBox())?.height).toBe(before?.height);
  await expect(row(page, STORE)).toHaveAttribute("data-selected", "true");

  edit(demo, ({ slices }) => ({ slices: slices.filter(({ ref }) => ref !== "media/2") }));
  await expect(heading(page)).toHaveText("This slice is not in the project");
  await expect(rail(page)).toContainText("media/2");
  await expect(rail(page)).toContainText("It was removed or renamed in its plan, or the link is wrong.");
  await expect(rail(page), "the row that had the focus is gone").toBeFocused();
  await expect(page).toHaveURL(/slice=media%2F2/);
  await expectSound(page, "a slice that is gone");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(ADDRESS);
  await expect(rail(page)).toBeFocused();

  for (const [item, words] of [["plan%3Agone.md", "This plan is not in the project"], ["task%3Agone", "This task is not on the dashboard"], ["milestone%3Agone", "This milestone is not in the project"]] as const) {
    await open(page, `&item=${item}`);
    await expect(heading(page)).toHaveText(words);
  }
});

test("a merged slice that a link named leaves the rows when its card closes", async ({ page }) => {
  await open(page, "&slice=engine/1");
  await expect(heading(page)).toHaveText(SCHEDULER);
  await expect(fact(page, "Merged")).toHaveText("19:27");
  await close(page).click();
  await expect(title(page, SCHEDULER)).toHaveCount(0);
  await expect(rail(page), "its row went, so the focus is here").toBeFocused();
});

test("a slice with one task of the same name shows that task in its own row", async ({ page, demo }) => {
  await open(page);
  await expect(row(page, WALLET)).toContainText(/#7 ·.*Opus 5\.5 · Implementation/);
  await expect(page.getByRole("button", { name: `Tasks of ${WALLET}` })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Tasks of ${DISCOVERY}` })).toBeVisible();
  await open(page, "&item=task%3Acheckout-7-1");
  await expect(row(page, WALLET), "the row stands for its task").toHaveAttribute("data-selected", "true");
  await expect(title(page, WALLET)).toHaveAttribute("aria-pressed", "false");
  await expect(heading(page)).toHaveText("Implementation");
  editTask(demo, "checkout-7-1", { title: "The fallback provider" });
  await expect(page.getByRole("button", { name: `Tasks of ${WALLET}` }), "a task with a name of its own has a row").toBeVisible();
  edit(demo, ({ tasks }) => ({ tasks: tasks.map((task) => task.id === "checkout-7-1" ? { ...task, title: WALLET, quietSince: ago(31), reportedAt: ago(31), note: "Waiting for the sandbox", noteAt: ago(31) } : task) }));
  await title(page, WALLET).click();
  await expect(rail(page)).toContainText("Quiet for 31m");
  await expect(rail(page)).toContainText("Last checkpoint: Waiting for the sandbox · 19:17");
});

test("text from a project is text in every card, and a pull request leads nowhere but to GitHub", async ({ page, demo }) => {
  const text = "<img src=x onerror=alert(1)> & <b>bold</b>";
  editSlice(demo, "engine/2", { title: text, summary: text, dependsOn: [{ text, resolved: false, target: null }], prs: [{ number: 9, url: "https://github.com.example.com/pull/9" }] });
  editTask(demo, "engine-2-1", { title: `${text} 2`, note: text, noteAt: ago(2), rationale: text, learning: { summary: text, detail: text } });
  edit(demo, ({ plans }) => ({ plans: plans.map((plan) => plan.name === "engine.md" ? { ...plan, title: text } : plan) }));
  await open(page, "&slice=engine/2");
  await expect(heading(page)).toHaveText(text);
  await expect(fact(page, "Depends on")).toHaveText(`${text} (not merged)`);
  await expect(fact(page, "Pull request")).toHaveText("#9");
  await expect(fact(page, "Pull request").getByRole("link")).toHaveCount(0);
  await pick(page, `${text} 2`).click();
  await expect(heading(page)).toHaveText(`${text} 2`);
  // The plan, the reason for the model and both parts of what was learned. The checkpoint has its time behind it.
  await expect(rail(page).getByText(text, { exact: true })).toHaveCount(4);
  await expect(rail(page).getByText(`${text} · 19:46`)).toBeVisible();
  await open(page, "&item=plan%3Aengine.md");
  await expect(heading(page)).toHaveText(text);
  await expect(page.locator("aside img")).toHaveCount(0);
  await expectSound(page, "cards with markup");
});

test("the reference of a slice can be copied, and a browser that refuses says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "&slice=media/2");
  await page.evaluate("navigator.clipboard.writeText = (text) => { window.copied = text; return Promise.resolve(); }");
  await pick(page, "Copy media/2").click();
  await expect(rail(page).getByRole("status").filter({ hasText: "Copied" })).toHaveCount(1);
  expect(await page.evaluate("window.copied")).toBe("media/2");
  await page.evaluate("navigator.clipboard.writeText = () => Promise.reject(new Error('no'))");
  await pick(page, "Copy media/2").click();
  await expect(rail(page).getByText("Copying failed")).toBeVisible();
});

test("a project without plans has an overview and a card for each task", async ({ page, demo }) => {
  edit(demo, ({ tasks, sources }) => ({
    plans: [], planVersions: [], slices: [], milestones: [], activeCount: { verified: 1, coverage: "complete" }, sources: { ...sources, plans: "unavailable", noPlans: true },
    tasks: [...tasks.filter(({ sliceRef }) => sliceRef === null), aTask("t-1", { title: "A loose task", sliceRef: null, startedAt: ago(5), reportedAt: ago(1) })],
  }));
  await open(page);
  await expect(count(page, "running")).toHaveText("1running");
  await expect(rail(page)).not.toContainText("There may be more");
  await title(page, "A loose task").click();
  await expect(heading(page)).toHaveText("A loose task");
  await expect(rail(page)).toContainText("Running· 5m");
  await expectSound(page, "a task of a project without plans");
});

test.describe("with questions", () => {
  test.use({ scenario: "busy", timezoneId: "UTC" });
  test("a slice that waits on the person leads to its question, and follows what becomes of the reply", async ({ page, demo: { data: { sections } } }) => {
    const inbox = sections.get("inbox");
    if (inbox?.name !== "inbox") throw new Error("The demo has no inbox.");
    const { data } = inbox;
    const question = data.questions.find(({ sliceRef, state }) => sliceRef === "sync/3" && state === "open");
    if (question === undefined) throw new Error("The demo has no question on this slice.");
    const replyWith = (state: "waiting" | "outdated") => {
      const reply = aReply(1, { target: { kind: "question", questionId: question.id, revision: question.revision }, state });
      sections.set({ name: "inbox", data: { ...data, replies: [...data.replies.filter(({ target }) => target.kind !== "question" || target.questionId !== question.id), reply] } });
    };
    await open(page, "&slice=sync/3");
    const answer = (name: string) => rail(page).getByRole("link", { name, exact: true });
    await expect(rail(page)).toContainText("Claude asked a question");
    await expect(rail(page)).toContainText(question.text);
    await expect(answer("Answer")).toHaveAttribute("href", `/question?project=${atlas}&question=${question.id}`);
    await expectSound(page, "a slice with a question");
    await answer("Answer").focus();
    replyWith("waiting");
    await expect(rail(page)).toContainText("Claude has not read your reply yet");
    await expect(answer("See your reply")).toBeVisible();
    replyWith("outdated");
    await expect(rail(page)).toContainText("Claude changed a question after you answered");
    await answer("Answer again").click();
    await expect(page).toHaveURL(new RegExp(`/question\\?.*question=${question.id}`));
    await page.goBack();
    await expect(rail(page), "Back leads to the card").toContainText("Claude changed a question");
  });
});

away("while the server is away, the cards say from when they are", async ({ page, demo }) => {
  await page.clock.install();
  await open(page);
  await expect(heading(page)).toHaveText("Right now");
  await demo.stop();
  await expect(heading(page)).toHaveText(/^At \d{2}:\d{2}$/);
  for (let tick = 0; tick < 7; tick++) await page.clock.runFor(10_000);
  await title(page, STORE).click();
  await expect(rail(page).getByRole("list", { name: "Phases" }), "nobody knows whether it goes on").toContainText(/Building18:09 to 19:481h 39m/);
  await expectSound(page, "a card without the server");
});
