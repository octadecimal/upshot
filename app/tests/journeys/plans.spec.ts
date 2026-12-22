import { expect, type Locator, mergeTests, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import type { AvailableProject } from "../../shared/project.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
import { test as served } from "./demo-site.ts";

/** Each test starts signed in to a server of its own, over the demo's data. */
const test = mergeTests(served, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});

const atlas = idOf(0xa1);
const grove = idOf(0xa2);
const relay = idOf(0xa3);
const MARKUP = "<img src=x onerror=\"document.title='taken over'\"> & <b>bold</b>";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const main = (page: Page) => page.getByRole("main");
const search = (page: Page) => page.getByRole("searchbox", { name: "Search slices" });
const slice = (inside: Page | Locator, ref: string) => inside.locator(`main a[data-slice="${ref}"], a[data-slice="${ref}"]`).first();
/** The card of one slice: beside the view on a wide page, and in a sheet on a phone. */
const card = (page: Page) => page.getByRole("complementary", { name: "Slice details" }).or(page.getByRole("dialog"));
const node = (page: Page, ref: string) => page.getByRole("group", { name: "Dependency graph" }).locator(`[data-slice="${ref}"]`);

/** Changes what the server knows about one project, as a new read of its folder does. */
function change({ data: { sections } }: DemoServer, id: string, edit: (project: AvailableProject) => AvailableProject): void {
  const section = sections.get(`project:${id}`);
  if (section === undefined || !("data" in section) || !("state" in section.data) || section.data.state !== "available") throw new Error("The demo has no such project.");
  sections.set({ name: `project:${id}`, data: edit(section.data) });
}

function editSlice(ref: string, edit: Partial<AvailableProject["slices"][number]>): (project: AvailableProject) => AvailableProject {
  return (project) => ({ ...project, slices: project.slices.map((one) => one.ref === ref ? { ...one, ...edit } : one) });
}

const waitsFor = (...refs: string[]) => refs.map((ref) => ({ text: ref, target: ref, resolved: false }));
const isPhone = (name: string) => name === "phone";

test("the list groups slices by plan and leaves out merged ones until they are asked for @smoke", async ({ page }) => {
  await page.goto(`/list?project=${atlas}`);
  await expect(title(page)).toHaveText("List");
  const plan = main(page).locator("section").filter({ has: page.getByRole("heading", { name: "Offline sync and conflict handling" }) });
  await expect(plan).toContainText("1 of 5 merged · 3 running");
  await expect(slice(plan, "sync/2")).toContainText("Reviewing");
  await expect(slice(plan, "sync/3")).toContainText("Waiting on you");
  await expect(slice(plan, "sync/5")).toContainText("Blocked");
  await expect(slice(plan, "sync/1")).toBeHidden();
  await page.getByRole("button", { name: "Include merged" }).click();
  await expect(slice(plan, "sync/1")).toContainText("Merged");
  await expect(page).toHaveURL(/show=merged/);
  await page.reload();
  await expect(slice(plan, "sync/1"), "the address keeps the filter").toBeVisible();
  await page.getByRole("group", { name: "State" }).getByRole("button", { name: /^Merged / }).click();
  await expect(page).toHaveURL(/status=merged/);
  await page.getByRole("button", { name: "Open only" }).click();
  await expect(page.getByRole("button", { name: "Open only" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).not.toHaveURL(/status=merged/);
  await expect(slice(plan, "sync/1")).toBeHidden();
});

test("states and words narrow the list, and an empty result says how to get out of it", async ({ page }) => {
  await page.goto(`/list?project=${atlas}`);
  const states = page.getByRole("group", { name: "State" });
  await states.getByRole("button", { name: /^Blocked/ }).click();
  await expect(slice(page, "sync/5")).toBeVisible();
  await expect(main(page).getByRole("listitem").locator("a[data-slice]")).toHaveCount(2);
  await search(page).pressSequentially("BATTERY retry", { delay: 5 });
  await expect(search(page)).toHaveValue("BATTERY retry");
  await expect(main(page).getByRole("listitem").locator("a[data-slice]")).toHaveCount(1);
  await search(page).fill("no such words");
  await expect(main(page).getByRole("heading", { name: "No slice matches" })).toBeVisible();
  await page.getByRole("button", { name: "Clear the filters" }).click();
  await expect(search(page)).toHaveValue("");
  await expect(slice(page, "sync/2")).toBeVisible();
});

test("the board has a lane for each state, with the merged slices apart", async ({ page }) => {
  await page.goto(`/board?project=${atlas}&plan=sync.md`);
  const lane = (name: string) => page.getByRole("region", { name: "Board" }).locator("section").filter({ has: page.getByRole("heading", { name }) });
  await expect(lane("In progress").locator("[data-slice]")).toHaveCount(3);
  await expect(slice(lane("In progress"), "sync/3")).toContainText("Waiting on you");
  await expect(lane("Authorized").locator("[data-slice]")).toHaveCount(1);
  await expect(lane("Proposed")).toContainText("None");
  const merged = page.getByRole("button", { name: "Show merged" });
  await expect(merged).toHaveAttribute("aria-expanded", "false");
  await merged.click();
  await expect(slice(main(page), "sync/1")).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide merged" })).toHaveAttribute("aria-expanded", "true");
  await page.goto(`/board?project=${atlas}&plan=sync.md&status=merged&show=merged`);
  await page.getByRole("button", { name: "Hide merged" }).click();
  await expect(slice(main(page), "sync/1")).toBeHidden();
  await expect(page.getByRole("button", { name: "Show merged" })).toHaveAttribute("aria-expanded", "false");
});

test("a slice's card has what its plan says, with its gates, and follows its links", async ({ page, demo }, { project }) => {
  change(demo, atlas, editSlice("sync/3", { gates: "Security review first", url: "https://github.com/example/atlas/blob/main/docs/plans/sync.md#slice-3" }));
  await page.goto(`/list?project=${atlas}&plan=sync.md`);
  await slice(main(page), "sync/3").click();
  await expect(card(page).getByRole("heading", { name: "Merge rules for records edited and deleted at once" })).toBeVisible();
  for (const text of ["Security review first", "After you test it", "sync/2 · Conflict detection on reconnect Waiting", "sync/5 · Background retry"]) await expect(card(page)).toContainText(text);
  await expect(card(page).getByRole("link", { name: "On GitHub" })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page).toHaveURL(/slice=sync%2F3/);

  await card(page).getByRole("link", { name: /^sync\/2/ }).click();
  const next = card(page).getByRole("heading", { name: "Conflict detection on reconnect" });
  await expect(next, "the keyboard goes on in the card").toBeFocused();
  await card(page).getByRole("link", { name: /^sync\/1/ }).click();
  await expect(card(page)).toContainText("Merged slices are hidden");
  await expect(card(page)).toContainText("PR #212");
  await card(page).getByRole("link", { name: "Show it" }).click();
  if (isPhone(project.name)) await page.goto(page.url().replace(/&sheet=\w+/, ""));
  await expect(slice(main(page).getByRole("listitem"), "sync/1")).toBeVisible();
});

test("an address in a plan is a link only when it leads to GitHub", async ({ page, demo }) => {
  change(demo, atlas, editSlice("sync/3", { url: "https://github.com.example.com/atlas", prs: [{ number: 9, url: "javascript:alert(1)" }, { number: 10, url: "https://github.com/example/atlas/pull/10" }] }));
  await page.goto(`/list?project=${atlas}&slice=sync/3&sheet=slice`);
  const delivered = card(page).getByRole("definition").filter({ hasText: "PR #9" });
  const links = delivered.locator("a");
  await expect(delivered).toBeVisible();
  await expect(links).toHaveText(["PR #10"]);
  await expect(links).toHaveAttribute("href", "https://github.com/example/atlas/pull/10");
  await expect(links).toHaveAttribute("target", "_blank");
  await expect(card(page).getByRole("link", { name: "On GitHub" })).toHaveCount(0);
});

test("a slice that is gone says so, and so does a plan", async ({ page }) => {
  await page.goto(`/board?project=${atlas}&slice=sync/99&sheet=slice`);
  await expect(card(page)).toContainText("sync/99 is not in the plans any more");
  await page.goto(`/graph?project=${atlas}&plan=gone.md`);
  await expect(main(page).getByRole("heading", { name: "This plan is not in the project" })).toBeVisible();
  await page.getByRole("link", { name: "All plans" }).click();
  await expect(slice(main(page), "sync/2")).toBeVisible();
});

test("a plan that is only in a worktree has no slices yet, and leads to its text", async ({ page }) => {
  await page.goto(`/graph?project=${relay}&plan=hooks.md&worktree=${idOf(0xa300)}`);
  await expect(main(page)).toContainText("Webhook delivery retries is only in plan-hooks.");
  await page.getByRole("link", { name: "Read the plan" }).click();
  await expect(title(page)).toHaveText("Webhook delivery retries");
  await page.goto(`/list?project=${atlas}&plan=sync.md&worktree=${idOf(0xa100)}`);
  await expect(main(page)).toContainText("These are the slices on the default branch. Read the version in sync-3");
});

test("the keyboard goes through the graph along its links, and Enter shows a slice @smoke", async ({ page }) => {
  await page.goto(`/graph?project=${atlas}&plan=sync.md`);
  await expect(node(page, "sync/1")).toHaveAttribute("tabindex", "0");
  await expect(node(page, "sync/2"), "one Tab press goes past the whole graph").toHaveAttribute("tabindex", "-1");
  await node(page, "sync/1").focus();
  for (const [key, ref] of [["ArrowRight", "sync/2"], ["ArrowDown", "sync/4"], ["ArrowDown", "sync/4"], ["ArrowUp", "sync/2"], ["ArrowRight", "sync/3"], ["ArrowRight", "sync/5"], ["ArrowRight", "sync/5"], ["ArrowLeft", "sync/3"], ["Home", "sync/1"], ["End", "sync/5"]] as const) {
    await page.keyboard.press(key);
    await expect(node(page, ref), key).toBeFocused();
    await expect(node(page, ref), key).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(card(page).getByRole("heading", { name: "Merge rules for records edited and deleted at once" })).toBeVisible();
  await expect(node(page, "sync/2")).toContainText("Comes before the chosen slice");
  await expect(node(page, "sync/5")).toContainText("Waits for the chosen slice");
  await expect(node(page, "sync/4")).not.toContainText("the chosen slice");
  await page.goto(`/graph?project=${atlas}&plan=sync.md&slice=sync/5`);
  await expect(node(page, "sync/5"), "the graph opens at the chosen slice").toBeInViewport({ ratio: 1 });
});

test("words say the same as the graph's lines", async ({ page, demo }) => {
  change(demo, atlas, editSlice("sync/5", { dependsOn: waitsFor("sync/3", "media/2") }));
  await page.goto(`/graph?project=${atlas}&plan=sync.md`);
  await expect(main(page).locator("[data-edge]")).toHaveCount(4);
  await expect(node(page, "sync/5")).toContainText("Also waits for media/2 (waiting)");
  await page.getByText("Dependencies in words").click();
  const words = page.locator("details", { hasText: "Dependencies in words" }).getByRole("listitem");
  await expect(words).toHaveText([
    /^sync\/1 .* waits for nothing\.$/, /^sync\/2 .* waits for sync\/1 \(merged\)\.$/, /^sync\/4 .* waits for sync\/1 \(merged\)\.$/,
    /^sync\/3 .* waits for sync\/2 \(not merged yet\)\.$/, /^sync\/5 .* waits for sync\/3 \(not merged yet\), media\/2 \(not merged yet\)\.$/,
  ]);
  await search(page).fill("conflict");
  await expect(main(page).getByRole("status").first()).toContainText("5 matches");
  await search(page).fill("badges");
  await expect(main(page).getByRole("status").first()).toContainText("1 match");
  await expect(node(page, "sync/4")).toContainText("Matches the search");
});

test("a two-line node keeps its title and status above an external wait", async ({ page, demo }) => {
  const name = "Verify that long route names stay visible on saved offline trail maps";
  change(demo, atlas, editSlice("sync/5", { title: name, dependsOn: waitsFor("sync/3", "media/2") }));
  await page.goto(`/graph?project=${atlas}&plan=sync.md`);
  const sliceNode = node(page, "sync/5");
  await sliceNode.scrollIntoViewIfNeeded();
  const titleBox = await boxOf(sliceNode.getByText(name, { exact: true }), "Two-line title");
  const waitBox = await boxOf(sliceNode.getByText(/Also waits for media/), "External wait");
  const nodeBox = await boxOf(sliceNode, "Node");
  expect(titleBox.height).toBeGreaterThan(25);
  expect(titleBox.y + titleBox.height).toBeLessThan(waitBox.y);
  expect(waitBox.y + waitBox.height).toBeLessThanOrEqual(nodeBox.y + nodeBox.height);
});

test("slices that wait on each other are named, in the graph and in the card", async ({ page, demo }) => {
  change(demo, atlas, (project) => editSlice("sync/2", { dependsOn: waitsFor("sync/3") })(editSlice("sync/4", { dependsOn: waitsFor("sync/4") })(project)));
  await page.goto(`/graph?project=${atlas}&plan=sync.md`);
  const notice = main(page).locator("section").filter({ has: page.getByRole("heading", { name: "Some slices wait on each other" }) }).last();
  for (const ref of ["sync/2", "sync/3", "sync/4"]) await expect(notice).toContainText(ref);
  await expectSound(page, "a cycle");
  await node(page, "sync/4").click();
  await expect(card(page)).toContainText("It waits for itself");
  await page.goto(`/graph?project=${atlas}&plan=sync.md&slice=sync/3&sheet=slice`);
  await expect(card(page).getByRole("definition").filter({ hasText: "This slice" })).toContainText("sync/2 · Conflict detection on reconnect");
});

test("a new read changes what shows, and keeps the filter, the words, the focus and the place in the graph", async ({ page, demo }) => {
  await page.goto(`/graph?project=${atlas}&plan=sync.md`);
  await page.setViewportSize({ width: 390, height: 600 });
  await node(page, "sync/5").focus();
  const place = () => boxOf(node(page, "sync/5"), "the slice in the graph");
  const before = await place();
  change(demo, atlas, editSlice("sync/5", { title: "Retry in the background" }));
  await expect(node(page, "sync/5")).toContainText("Retry in the background");
  await expect(node(page, "sync/5")).toBeFocused();
  expect(await place()).toEqual(before);

  await page.goto(`/list?project=${atlas}&status=blocked`);
  await search(page).fill("retry");
  change(demo, atlas, editSlice("sync/5", { title: "Retry once more" }));
  await expect(slice(main(page).getByRole("listitem"), "sync/5")).toContainText("Retry once more");
  await expect(search(page)).toHaveValue("retry");
  await expect(search(page)).toBeFocused();
});

test("text in a plan stays text", async ({ page, demo }) => {
  change(demo, atlas, (project) => ({
    ...editSlice("sync/2", { title: MARKUP, summary: MARKUP, gates: MARKUP })(project),
    plans: project.plans.map((plan) => ({ ...plan, title: MARKUP })), planVersions: project.planVersions.map((plan) => ({ ...plan, title: MARKUP })),
    problems: [MARKUP], decision: { title: MARKUP, detail: MARKUP, checklist: [MARKUP] },
  }));
  for (const path of ["/plans", "/list", "/board", "/graph"]) {
    await page.goto(`${path}?project=${atlas}&slice=sync/2&sheet=slice`);
    await expect(page.getByText(MARKUP).first()).toBeAttached();
    expect(await page.locator("img, main b:text-is('bold')").count(), path).toBe(0);
    await expect(page).not.toHaveTitle(/taken over/);
  }
});

test("a project's own decision, plan issues and worktrees show with its slices", async ({ page, demo }) => {
  change(demo, relay, (project) => ({
    ...project, problems: ["keys.md: Slice 3 has no Merge item."],
    worktrees: project.worktrees.map((one, index) => index === 1 ? { ...one, detached: true, branch: null, dirty: null, prunable: true } : one),
  }));
  await page.goto(`/list?project=${relay}`);
  await expect(main(page)).toContainText("Test key scopes before slice 2 goes on");
  await expect(main(page)).toContainText("Try to write with it. It should be refused.");
  await page.getByText("1 plan issue").click();
  await expect(page.getByText("keys.md: Slice 3 has no Merge item.")).toBeVisible();
  await page.getByText("Linked worktrees (2)").click();
  const rows = page.locator("details", { hasText: "Linked worktrees" }).getByRole("listitem");
  await expect(rows.nth(0)).toContainText(/plan-hooks.*1 ahead.*No changes/);
  await expect(rows.nth(1)).toContainText(/Detached.*Changes not known.*Folder is gone/);
});

test("a project without plans, and one whose plans could not be read, say which it is", async ({ page, demo }) => {
  const without = (noPlans: boolean) => (project: AvailableProject): AvailableProject => ({
    ...project, plans: [], planVersions: [], slices: [], progress: null, sources: { ...project.sources, plans: "unavailable", noPlans },
  });
  change(demo, grove, without(true));
  for (const path of ["/list", "/board", "/graph"]) {
    await page.goto(`${path}?project=${grove}`);
    await expect(main(page).getByRole("heading", { name: "No plans yet" })).toBeVisible();
    await expectSound(page, `${path} without plans`);
  }
  change(demo, grove, without(false));
  await expect(main(page).getByRole("heading", { name: "The plans could not be read" })).toBeVisible();
});

test("a project whose plans are all finished shows them on request", async ({ page, demo }) => {
  change(demo, atlas, (project) => ({ ...project, slices: project.slices.map((one) => ({ ...one, state: "merged" as const, dependsOn: one.dependsOn.map((dependency) => ({ ...dependency, resolved: true })) })) }));
  await page.goto(`/graph?project=${atlas}`);
  await expect(main(page).getByRole("heading", { name: "No plan is under way" })).toBeVisible();
  await page.goto(`/list?project=${atlas}`);
  await expect(main(page)).toContainText("All 13 slices of this project are merged.");
  await main(page).getByRole("button", { name: "Include merged" }).last().click();
  await expect(slice(main(page).getByRole("listitem"), "media/3")).toBeVisible();
});

test.describe("trouble", () => {
  test.use({ scenario: "trouble" });
  test("a project that cannot be read says why, and an old one says since when", async ({ page }, { project }) => {
    await page.goto("/plans");
    if (isPhone(project.name)) {
      await expect(main(page)).toContainText("Its data could not be understood. The dashboard tries again by itself.");
    } else {
      const row = (name: string) => main(page).getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) });
      await expect(row("Relay")).toContainText("Progress not known");
      await expect(main(page)).toContainText("At least 6 running");
      await row("Relay").getByRole("button", { name: "Could not be read about Relay" }).click();
      await expect(page.getByRole("group", { name: "What is not known about Relay" })).toContainText("Its data could not be understood.");
      await expect(row("Grove")).toContainText(/Not read since .*\d{2}:\d{2}/);
    }
    for (const path of ["/list", "/board", "/graph"]) {
      await page.goto(`${path}?project=${relay}`);
      await expect(main(page).getByRole("heading", { name: "Relay could not be read" })).toBeVisible();
    }
    await expectSound(page, "a project that cannot be read");
    await page.goto(`/list?project=${grove}`);
    await expect(main(page).getByRole("heading", { name: "These plans are old" })).toBeVisible();
    await expect(slice(main(page), "search/2")).toBeVisible();
    await expectSound(page, "an old project");
  });
});

test.describe("no projects", () => {
  test.use({ scenario: "empty" });
  test("without projects, each screen says how to add one", async ({ page }) => {
    for (const path of ["/plans", "/list", "/board", "/graph"]) {
      await page.goto(path);
      await expect(main(page).getByRole("heading", { name: "No projects yet" })).toBeVisible();
      await expect(main(page)).toContainText("upshot dashboard register");
    }
  });
});

test("a view without a project lets the person choose one", async ({ page }) => {
  await page.goto("/board");
  await main(page).getByRole("link", { name: "Relay" }).click();
  await expect(page).toHaveURL(`/board?project=${relay}`);
  await expect(slice(main(page), "keys/2")).toBeVisible();
});

test("every state of the views is accessible and fits at every width, also with larger text", async ({ page, demo }, { project }) => {
  test.slow();
  change(demo, atlas, (one) => ({ ...editSlice("sync/5", { gates: "Security review first", dependsOn: waitsFor("sync/3", "media/2") })(one), problems: ["One problem"] }));
  for (const address of ["/list?show=merged", "/board?show=merged", "/graph?show=merged&slice=sync/3", "/graph?plan=sync.md&slice=sync/5&sheet=slice", "/list?slice=sync/1&sheet=slice"]) {
    await page.goto(`${address}&project=${atlas}`);
    await expect(main(page).locator("[data-slice]").first()).toBeAttached();
    if (!address.includes("sheet")) for (const summary of await page.locator("summary").all()) await summary.click();
    for (const width of WIDTHS[project.name] ?? []) {
      await page.setViewportSize({ width, height: 800 });
      await expectSound(page, `${address} at ${String(width)}`);
    }
    await enlargeText(page);
    await page.setViewportSize({ width: Math.min(...WIDTHS[project.name] ?? []), height: 800 });
    await expectSound(page, `${address} with larger text`);
  }
});

test("while the server is away, the plans stay and every filter works", async ({ page, demo, problems }, { project }) => {
  await page.goto(`/graph?project=${atlas}`);
  await expect(node(page, "sync/2")).toBeVisible();
  await demo.stop();
  const lost = page.getByRole("link", { name: /^Can't reach/ }).or(page.getByRole("button", { name: /^Connection: Paused/ }));
  await expect(lost).toBeVisible({ timeout: 40_000 });
  await node(page, "sync/2").click();
  await expect(card(page)).toContainText("Conflict detection on reconnect");
  if (isPhone(project.name)) await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Include merged" }).click();
  await search(page).fill("badges");
  await expect(main(page).getByRole("status").first()).toContainText("1 match");
  // The browser reports each request that the stopped server did not answer.
  expect(problems.filter((problem) => !problem.includes("ERR_CONNECTION_REFUSED"))).toEqual([]);
  problems.length = 0;
});

test.describe("on a phone", () => {
  test.beforeEach(({}, { project }) => { test.skip(!isPhone(project.name), "This is the phone's layout."); });

  test("Plans shows each project with its recent work and its plans, and leads to them", async ({ page }) => {
    await page.goto("/plans");
    const project = (name: string) => main(page).locator("section").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });
    await expect(project("Atlas")).toContainText("5 pieces of work in the last 2 hours");
    const plan = (name: string) => main(page).getByRole("link").filter({ has: page.getByRole("heading", { name }) });
    await expect(plan("Offline sync and conflict handling")).toContainText(/1 of 5 merged · 3 running.*1 question.*2 comments.*Also in sync-3/);
    await expect(plan("Search index rebuild")).toContainText("Quiet task");
    await expect(plan("Webhook delivery retries")).toContainText(/Proposed · not started.*New plan.*Only in plan-hooks/);
    await expect(main(page)).toContainText("Test key scopes before slice 2 goes on");
    await plan("Webhook delivery retries").click();
    await expect(title(page)).toHaveText("Webhook delivery retries");
    await page.goBack();
    await page.getByRole("link", { name: "Slices of Atlas" }).click();
    await expect(page).toHaveURL(`/list?project=${atlas}`);
    await expect(page.getByRole("link", { name: /^(Board|Graph)$/ }), "Board and Graph are not among a phone's views").toHaveCount(0);
  });

  test("recent work uses the Timeline colors for planning and review", async ({ page, demo }) => {
    change(demo, atlas, (project) => ({
      ...project,
      tasks: project.tasks.map((task) => task.role === "Implementation" ? { ...task, role: "Planning" } : task),
    }));
    await page.goto(`/plans?project=${atlas}`);
    await expect(main(page).locator("i.absolute.bg-sky").first()).toBeVisible();
    await expect(main(page).locator("i.absolute.bg-violet").first()).toBeVisible();
  });

  test("an incomplete project with no known workers keeps its coverage cue", async ({ page, demo }) => {
    change(demo, atlas, (project) => ({ ...project, activeCount: { coverage: "incomplete", verified: 0 }, tasks: [] }));
    await page.goto(`/plans?project=${atlas}`);
    const plan = main(page).getByRole("link").filter({ has: page.getByRole("heading", { name: "Offline sync and conflict handling" }) });
    await expect(plan).toContainText("1 of 5 merged · 0+ running");
  });

  test("a finished plan steps back", async ({ page, demo }) => {
    change(demo, atlas, (project) => ({ ...project, planVersions: project.planVersions.map((plan) => plan.plan === "media.md" ? { ...plan, state: "complete" as const } : plan) }));
    await page.goto(`/plans?project=${atlas}`);
    const plan = main(page).getByRole("heading", { name: "Media library uploads" });
    await expect(plan).toBeHidden();
    await page.getByText("1 finished plan").click();
    await expect(plan).toBeVisible();
  });

  test("Back closes a slice's card and returns to the row that opened it", async ({ page }) => {
    await page.goto(`/list?project=${atlas}`);
    const row = slice(main(page), "media/3");
    await row.click();
    await expect(page.getByRole("dialog", { name: "media/3" })).toBeVisible();
    await page.getByRole("dialog").getByRole("link", { name: /^media\/2/ }).click();
    await expect(page.getByRole("dialog", { name: "media/2" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page).toHaveURL(`/list?project=${atlas}`);
    await expect(row).toBeFocused();
  });

  test("a phone chooses the plan above the list", async ({ page }) => {
    await page.goto(`/list?project=${atlas}`);
    const plans = page.getByRole("combobox", { name: "Plan" });
    expect((await boxOf(search(page), "the search")).width, "the search is as wide as the plans").toBe((await boxOf(plans, "the plans")).width);
    await plans.selectOption({ label: "Media library uploads (1 of 3 merged)" });
    await expect(page).toHaveURL(`/list?project=${atlas}&plan=media.md`);
    await expect(main(page).locator("a[data-slice]")).toHaveCount(2);
  });

  test("every control is big enough for a finger", async ({ page }) => {
    for (const path of ["/plans", "/list", "/board", "/graph", "/list?slice=sync/3&sheet=slice"]) {
      await page.goto(`${path}${path.includes("?") ? "&" : "?"}project=${atlas}`);
      await expect(main(page).locator("a").first()).toBeAttached();
      const sheet = path.includes("sheet") ? page.getByRole("dialog", { name: "sync/3" }) : null;
      if (sheet) {
        await expect(sheet).toBeVisible();
        // A fractional translation during the entrance can round the two edges differently.
        await expect(sheet).toHaveCSS("transform", "none");
      }
      const inside = sheet ?? page;
      for (const control of await inside.locator("a:visible, button:visible, input:visible, select:visible, summary:visible").all()) {
        const name = `${path}: ${await control.getAttribute("aria-label") ?? await control.innerText()}`;
        const { width, height } = await boxOf(control, name);
        expect(Math.min(width, height), name).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

test.describe("on a wide page", () => {
  test.beforeEach(({}, { project }) => { test.skip(isPhone(project.name), "This is the desktop's layout."); });

  test("the overview has what waits, how far each project is, and which models work @smoke", async ({ page }) => {
    await page.goto("/plans");
    await expect(main(page)).toContainText("Relay waits for you");
    const list = main(page).locator("section").filter({ has: page.getByRole("heading", { name: "3 projects" }) });
    const row = (name: string) => list.locator("li").filter({ has: page.getByRole("link", { name, exact: true }) });
    await expect(row("Atlas")).toContainText("6 of 13 merged");
    await expect(row("Atlas")).toContainText("5 linked worktrees");
    await expect(row("Atlas")).toContainText("4 running");
    await expect(row("Atlas").getByRole("img", { name: "Antigravity" })).toBeVisible();
    await expect(row("Atlas")).toContainText("2 things need you");
    await expect(row("Atlas")).toContainText("Everything read");

    const models = page.getByRole("region", { name: "Models at work" });
    await expect(models).toContainText("7 running");
    await expect(models.getByRole("listitem").first()).toContainText(/Sol 3 tasks.*64% left/);
    await expect(models.getByRole("listitem").filter({ hasText: "Opus 5.5" })).toContainText(/1 task.*12% left/);
    await expect(models.getByRole("listitem").filter({ hasText: "Gemini 3" })).toContainText(/1 task.*0% left/);

    await row("Grove").getByRole("link", { name: "Grove" }).click();
    await expect(page, "a project opens in the default view").toHaveURL(`/timeline?project=${grove}`);
  });

  test("the overview narrows to projects that are active or that wait", async ({ page, demo }) => {
    change(demo, grove, (project) => ({ ...project, activeCount: { coverage: "incomplete", verified: 0 }, tasks: [] }));
    const overview = demo.data.sections.get("overview");
    if (overview?.name !== "overview") throw new Error("The demo has no overview.");
    demo.data.sections.set({ name: "overview", data: {
      activeCount: { coverage: "incomplete", verified: 5 },
      projects: overview.data.projects.map((row) => row.id === grove ? { ...row, activeCount: { coverage: "incomplete", verified: 0 } } : row),
    } });
    await page.goto("/plans");
    const names = main(page).getByRole("region", { name: "3 projects" }).locator("li > div:first-child > a");
    await page.getByRole("button", { name: "Active 2+" }).click();
    await expect(names).toHaveText(["Atlas", "Relay"]);
    await page.getByRole("button", { name: "All 3" }).click();
    await page.getByRole("button", { name: "Not everything is known about Grove" }).click();
    await expect(page.getByRole("group", { name: "What is not known about Grove" })).toContainText("More tasks may be running than Upshot knows of.");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Waiting 3$/ }).click();
    await expect(names).toHaveCount(3);
  });

  test("the inspector opens at the overview, and tabs keep the chosen slice and filters", async ({ page }) => {
    await page.goto(`/list?project=${atlas}&plan=sync.md`);
    await expect(card(page).getByRole("heading", { name: "Plan overview" })).toBeVisible();
    await slice(main(page).getByRole("listitem"), "sync/4").click();
    await expect(slice(main(page).getByRole("listitem"), "sync/4")).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "Include merged" }).click();
    for (const name of ["Board", "Graph", "List"]) {
      await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name }).click();
      await expect(title(page)).toHaveText(name);
      await expect(card(page).getByRole("heading", { name: "Sync status in the header and per-record badges" })).toBeVisible();
      if (name === "Board") await expect(page.getByRole("button", { name: "Hide merged" })).toHaveAttribute("aria-expanded", "true");
      else if (name === "Graph") await expect(page.getByRole("button", { name: "Include merged" })).toHaveCount(0);
      else await expect(page.getByRole("button", { name: "Include merged" })).toHaveAttribute("aria-pressed", "true");
    }
    await expect(slice(main(page).getByRole("listitem"), "sync/1")).toBeVisible();
  });

  test("verified blockers come first and keep keyboard focus when opening the rail", async ({ page, demo }) => {
    change(demo, atlas, project => {
      const source = project.slices.find(slice => slice.ref === "sync/1");
      if (source === undefined) throw new Error("Missing synthetic merged slice");
      const finished = Array.from({ length: 31 }, (_, index) => `finished-${String(index)}`);
      return { ...project,
        plans: [...finished.map(name => ({ name: name + ".md", title: name, state: "complete" as const, startedAt: null, completedAt: null })), ...project.plans],
        slices: [...finished.map(plan => ({ ...source, ref: plan + "/1", plan: plan + ".md" })), ...project.slices],
      };
    });
    await page.goto(`/list?project=${atlas}`);
    const inspector = card(page);
    const waiting = inspector.getByRole("link", { name: /^sync\/3 .*Waiting on you/ });
    await expect(waiting).toBeInViewport();
    await waiting.press("Enter");
    await expect(inspector.getByRole("heading", { name: "Merge rules for records edited and deleted at once" })).toBeFocused();
    await page.getByRole("button", { name: "Hide inspector" }).click();
    await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board", exact: true }).click();
    await expect(inspector).toHaveCount(0);
    await page.getByRole("button", { name: "Show inspector" }).click();
    await expect(inspector.getByRole("heading", { name: "Merge rules for records edited and deleted at once" })).toBeVisible();
  });

  test("a tab leaves out what only the screen before it selects", async ({ page }) => {
    const kept = { project: atlas, plan: "sync.md", slice: "sync/4", show: "merged", status: "merged" };
    await page.goto(`/timeline?${new URLSearchParams({ ...kept, question: "a-question", comment: "a-comment", item: "task:one" }).toString()}`);
    const tabs = page.getByRole("navigation", { name: "Views" }).getByRole("link");
    await expect(tabs).toHaveCount(5);
    for (const tab of await tabs.all()) {
      const address = new URL(await tab.getAttribute("href") ?? "", page.url());
      expect(Object.fromEntries(address.searchParams)).toEqual(address.pathname === "/timeline" ? { ...kept, item: "task:one" } : kept);
    }
  });
});
