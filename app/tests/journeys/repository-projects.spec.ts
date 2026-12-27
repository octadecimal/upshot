import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

import { expect, type Page } from "@playwright/test";

import { overviewOf } from "../../shared/project.ts";
import { isHubSection, isProjectSection } from "../../shared/sections.ts";
import { milestoneId } from "../../shared/timeline/index.ts";
import { idOf } from "../../demo/project.ts";
import type { AvailableHub } from "../../shared/hub.ts";
import { opened } from "./built-server.ts";
import { editProject, test } from "./demo-site.ts";

const repository = idOf(0xa6);
test.use({ scenario: "combined" });

const place = `project=${repository}`;

test("Lantern groups projects, keeps their addresses across views and follows a dependency @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Desktop project picker");
  await page.goto(demo.link());
  await opened(page);
  const main = page.getByRole("main");
  const lantern = main.getByRole("list", { name: "Lantern", exact: true });
  await expect(lantern.getByRole("link", { name: "Beacon", exact: true })).toBeVisible();
  await expect(lantern).toContainText("At least 1 running");
  await expect(lantern.getByRole("link", { name: "Running tasks not known" }).first()).toHaveClass(/\btext-sub\b/);
  await expect(lantern.getByRole("listitem").filter({ hasText: "Not in a project" })).toContainText("1 running");
  await page.setViewportSize({ width: 1280, height: 900 });
  await info.attach("projects-overview-1280.png", { body: await page.screenshot(), contentType: "image/png" });
  await expect(lantern.getByRole("link", { name: "Not in a project" })).toHaveAttribute("href", /area=$/);

  await page.getByRole("button", { name: /All projects/ }).click();
  const picker = page.getByRole("group", { name: "Choose a project" });
  await expect(picker.getByRole("link", { name: /^Lantern whole repository [0-9]+ open$/ })).toBeVisible();
  await expect(picker.getByRole("link", { name: /^Not in a project [0-9]+ things$/ })).toBeVisible();
  await info.attach("projects-picker-1280.png", { body: await page.screenshot(), contentType: "image/png" });
  await picker.getByRole("link", { name: /^Beacon [0-9]+ open$/ }).click();
  await expect(page).toHaveURL(/area=Beacon/);
  const views = page.getByRole("navigation", { name: "Views" });
  for (const name of ["Plan", "List", "Board", "Graph", "Timeline", "Hub"]) {
    await views.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(/area=Beacon/);
    if (name === "Board") {
      await expect(main.getByText(/Waits for.*shared-parts/)).toBeVisible();
      await info.attach("projects-board-1280.png", { body: await page.screenshot(), contentType: "image/png" });
    }
    if (name !== "Hub") {
      await expect(main.getByText("Tide charts", { exact: true })).toHaveCount(0);
      await expect(main.locator(`a[href*="${place}"]:not([href*="&area="]):not([href*="?area="])`)).toHaveCount(0);
    }
  }
  await expect(main.getByRole("heading", { name: "Beacon" })).toBeVisible();
  await views.getByRole("link", { name: "List", exact: true }).click();
  await main.locator('a[data-slice="beacon-map-layers/4"]').first().click();
  const dependency = main.getByRole("link", { name: /shared-parts\/3.*Shared/ });
  await expect(dependency).toHaveAttribute("href", /area=Shared/);
  await dependency.click();
  await expect(page).toHaveURL(/area=Shared/);
  await page.goBack();
  await expect(page).toHaveURL(/area=Beacon/);

  await page.getByRole("button", { name: /running/i }).click();
  const panel = page.getByRole("group", { name: "Running tasks" });
  await expect(panel.getByRole("link", { name: /Save a view/ })).toHaveAttribute("href", /^(?!.*area=).*beacon-map-layers/);
  await page.getByRole("link", { name: "Open Running" }).click();
  await expect(page).toHaveURL(/\/running$/);
  await expect(main.getByRole("link", { name: /Save a view/ })).toHaveAttribute("href", /^(?!.*area=).*beacon-map-layers/);
  await page.getByRole("button", { name: /All projects/ }).click();
  await picker.getByRole("link", { name: /^Beacon [0-9]+ open$/ }).click();
  await expect(page).toHaveURL(/running\?.*area=Beacon/);
  await expect(main.getByText("Check the repository setup")).toHaveCount(0);
  const attention = page.getByRole("link", { name: /need you|Nothing needs you/i }).first();
  await attention.click();
  await expect(page).toHaveURL(/\/needs-you$/);
  await page.getByRole("button", { name: /All projects/ }).click();
  await picker.getByRole("link", { name: /^Beacon [0-9]+ open$/ }).click();
  await expect(page).toHaveURL(/needs-you\?.*area=Beacon/);
});

const hubRows = (page: Page) => page.locator("main li[data-hub-row]");
const lanternHub = (area: string | null) => `/hub?${place}${area === null ? "" : `&area=${area}`}`;

function editHub(demo: Parameters<typeof editProject>[0], change: (hub: AvailableHub) => Partial<AvailableHub>): void {
  const hub = demo.data.sections.get(`hub:${repository}`);
  if (hub === undefined || !isHubSection(hub) || hub.data.status !== "available") throw new Error("Missing Lantern Hub");
  demo.data.sections.set({ ...hub, data: { ...hub.data, ...change(hub.data) } });
}

test("Lantern's project Hubs and the unplaced Hub add up to the repository @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(demo.link());
  await opened(page);
  const go = (area: string | null) => page.goto(new URL(lanternHub(area), demo.address).href);
  const keys = async () => Promise.all((await hubRows(page).all()).map((row) => row.getAttribute("data-hub-row")));
  await go(null);
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  await expect(hubRows(page)).toHaveCount(10);
  await expect(page.locator('[data-plan="beacon-map-layers.md"]').getByText("Beacon", { exact: true })).toBeVisible();
  await info.attach("projects-hub-repository-1280.png", { body: await page.screenshot(), contentType: "image/png" });
  const whole = await keys();
  const parts: (string | null)[] = [];
  for (const [area, count] of [["Beacon", 3], ["Tidewater", 2], ["Quarry", 1], ["Shared", 1], ["", 3]] as const) {
    await go(area);
    await expect(hubRows(page)).toHaveCount(count);
    parts.push(...await keys());
    if (area === "Beacon") {
      await expect(page.getByText("Check the map controls", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Show them" })).toHaveAttribute("href", /area=$/);
      await expect(page.getByText("3 other things in Lantern belong to no project.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Open Lantern’s Hub to start a thread" })).toHaveAttribute("href", /^(?!.*area=).*\/hub/);
      await page.getByRole("link", { name: "Map layers", exact: true }).click();
      await expect(page.getByRole("link", { name: "Interface parts", exact: true }).first()).toHaveAttribute("href", /area=Shared/);
      await expect(page.getByText(/Also waits for.*shared-parts\/3.*in Shared/)).toBeVisible();
      await info.attach("projects-hub-beacon-1280.png", { body: await page.screenshot(), contentType: "image/png" });
      await page.getByRole("link", { name: /^Threads 1$/ }).click();
      await expect(page).toHaveURL(/(?=.*area=Beacon)(?=.*type=thread)/);
      await expect(hubRows(page)).toHaveCount(1);
    }
    if (area === "Shared") {
      await page.getByText(/^Relied on by /).click();
      await expect(page.getByRole("link", { name: "Map layers", exact: true })).toHaveAttribute("href", /area=Beacon/);
    }
    if (area === "") {
      await expect(page.getByText(/Nothing says which project/)).toBeVisible();
      await expect(page.getByText("No single project from its plans, pull requests or activity.")).toBeVisible();
      await expect(page.getByRole("link", { name: /start a thread/ })).toHaveCount(0);
      await info.attach("projects-hub-unplaced-1280.png", { body: await page.screenshot(), contentType: "image/png" });
      await page.setViewportSize({ width: 701, height: 900 });
      await page.evaluate("document.documentElement.style.fontSize = '200%'");
      expect(await page.evaluate<string>("getComputedStyle(document.documentElement).fontSize")).toBe("32px");
      expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(701);
    }
  }
  expect(parts.sort()).toEqual(whole.sort());
  const mockup = await page.context().newPage();
  try {
    await mockup.setViewportSize({ width: 1280, height: 900 });
    await mockup.goto(pathToFileURL(resolve(import.meta.dirname, "../../../docs/plans/mockups/repository-projects/2.html")).href);
    await info.attach("projects-hub-mockup-beacon-1280.png", { body: await mockup.screenshot(), contentType: "image/png" });
    await mockup.getByRole("button", { name: "Show them" }).click();
    await info.attach("projects-hub-mockup-unplaced-1280.png", { body: await mockup.screenshot(), contentType: "image/png" });
    await mockup.getByRole("button", { name: "Lantern", exact: true }).click();
    await info.attach("projects-hub-mockup-repository-1280.png", { body: await mockup.screenshot(), contentType: "image/png" });
  } finally {
    await mockup.close();
  }
  editHub(demo, ({ plans }) => ({
    plans: plans.map((plan) => plan.name === "beacon-map-layers.md" ? { ...plan, state: "superseded",
      replacedBy: { text: "Tide charts", targets: [{ plan: "tidewater-charts.md", slice: null }] } } : plan),
  }));
  await go("Beacon");
  await expect(page.locator("[data-replacement]").getByRole("link", { name: "Tide charts" })).toHaveAttribute("href", /area=Tidewater/);
});

test("attaches across projects, archives locally, and keeps both after an area rename", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  await page.goto(demo.link());
  await opened(page);
  const go = (area: string) => page.goto(new URL(lanternHub(area), demo.address).href);
  const title = "Weekly look at dependencies";
  await go("");
  await page.getByRole("button", { name: `Choices for ${title}` }).click();
  await page.getByRole("button", { name: /^Attach to a plan/ }).click();
  await page.getByRole("combobox", { name: "Find a plan to attach to" }).fill("Tide charts");
  await page.getByRole("option", { name: /^Tide charts/ }).click();
  const target = page.getByRole("link", { name: "Tide charts", exact: true });
  await expect(target).toHaveAttribute("href", /area=Tidewater/);
  await target.click();
  await expect(page.locator('[data-oneoff="lantern-weekly"]')).toBeVisible();
  await page.locator('[data-plan="tidewater-charts.md"]').getByRole("link", { name: "Tide charts", exact: true }).click();
  await expect(page).toHaveURL(/area=Tidewater/);
  await expect(page).not.toHaveURL(/plan=/);
  await page.goBack();
  await expect(page).toHaveURL(/[?&]area=$/);
  await page.getByRole("button", { name: /Not in a project/ }).click();
  await page.getByRole("group", { name: "Choose a project" }).getByRole("link", { name: /^Tidewater / }).click();
  await expect(page.locator('[data-oneoff="lantern-weekly"]')).toBeVisible();
  await page.getByRole("button", { name: "Choices for Tide charts" }).click();
  await page.getByRole("button", { name: /^Archive/ }).click();
  const archived = page.getByRole("link", { name: "1 archived", exact: true });
  await expect(archived).toHaveAttribute("href", /(?=.*area=Tidewater)(?=.*only=archived)/);
  await archived.click();
  await expect(page).toHaveURL(/only=archived/);
  await expect(page.locator('[data-plan="tidewater-charts.md"]')).toBeVisible();
  editProject(demo, repository, ({ projects, plans }) => ({
    projects: projects?.map((name) => name === "Tidewater" ? "Estuary" : name),
    plans: plans.map((plan) => plan.project === "Tidewater" ? { ...plan, project: "Estuary" } : plan),
  }));
  editHub(demo, ({ projects, plans }) => ({
    projects: projects?.map((project) => project.name === "Tidewater" ? { ...project, name: "Estuary" } : project),
    plans: plans.map((plan) => plan.project === "Tidewater" ? { ...plan, project: "Estuary" } : plan),
  }));
  await go("Estuary");
  await expect(page.locator('[data-oneoff="lantern-weekly"]')).toBeVisible();
  await expect(page.getByRole("link", { name: "Tide charts", exact: true })).toHaveAttribute("href", /(?=.*area=Estuary)(?=.*only=archived)/);
  await archived.click();
  await expect(page.locator('[data-plan="tidewater-charts.md"]')).toBeVisible();
});

test("a reply draft and an open menu survive new evidence that moves the rows", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  await page.goto(demo.link());
  await opened(page);
  await page.goto(new URL(lanternHub("Beacon"), demo.address).href);
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = "Check the map controls";
  await page.getByRole("button", { name: new RegExp(thread) }).click();
  const reply = page.getByRole("textbox", { name: "Reply to this thread" });
  await reply.fill("Check the legend too");
  const menu = page.getByRole("button", { name: "Choices for Fix the overlapping legend" });
  await menu.click();
  const keep = page.getByRole("button", { name: "Keep as one-off", exact: true });
  await expect(keep).toBeFocused();
  editHub(demo, ({ sessionPlans, activity }) => ({
    sessionPlans: sessionPlans?.map((one) => ({ ...one, plans: ["tidewater-charts.md"] })),
    activity: { partial: false, items: activity?.items.map((one) => one.id === "lantern-legend" ? { ...one, project: "Tidewater", branches: ["tidewater-charts-2"] } : one) ?? [] },
  }));
  await expect(keep).toBeFocused();
  await expect(reply).toHaveValue("Check the legend too");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  expect(await page.evaluate<boolean>("document.activeElement.closest('main [data-hub-stop], main [data-hub-filter]') !== null")).toBe(true);
  await page.getByRole("link", { name: "Open Lantern’s Hub to start a thread" }).click();
  await expect(page).toHaveURL(new URL(lanternHub(null), demo.address).href);
  await expect(page.locator("[data-thread]").getByRole("button", { name: new RegExp(thread) })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new URL(lanternHub("Beacon"), demo.address).href);
  const returned = page.locator("[data-thread] button[data-hub-stop]").filter({ hasText: thread });
  await expect(returned).toBeVisible();
  if (await returned.getAttribute("aria-expanded") === "false") await returned.click();
  await expect(reply).toHaveValue("Check the legend too");
});

test("project addresses fall back honestly and correct a cross-project slice @smoke", async ({ page, demo }, info) => {
  await page.goto(demo.link());
  await opened(page);
  const go = (path: string) => page.goto(new URL(path, demo.address).href);
  await go(`/list?${place}&area=Beacon`);
  if (info.project.name === "phone") {
    await expect(page.getByText(/Showing the whole repository, Lantern/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tide charts" })).toBeVisible();
    await info.attach("projects-phone-390.png", { body: await page.screenshot(), contentType: "image/png" });
    return;
  }
  await go(`/list?${place}&area=Moved`);
  await expect(page.getByText("Moved is unavailable. Showing the whole repository, Lantern.")).toBeVisible();
  await go(`/list?${place}&area=Beacon&plan=beacon-map-layers.md&slice=shared-parts%2F3`);
  await expect(page).toHaveURL(/area=Shared/);
  await expect(page.getByRole("heading", { name: "Color scales" })).toBeVisible();
  await expect(page).not.toHaveURL(/plan=beacon-map-layers/);
  await go(`/timeline?${place}&area=Beacon&item=plan%3Ashared-parts.md`);
  await expect(page).toHaveURL(/area=Shared/);
  await go(`/timeline?${place}&area=Beacon&item=task%3Asession-1`);
  await expect(page).toHaveURL(/[?&]area=&/);
  const data = demo.data.sections.get(`project:${repository}`);
  const milestone = data && isProjectSection(data) && data.data.state === "available"
    ? data.data.milestones.find(row => row.plan === "shared-parts.md") : undefined;
  if (milestone === undefined) throw new Error("Missing Shared milestone");
  await go(`/timeline?${place}&area=Beacon&item=${encodeURIComponent(`milestone:${milestoneId(milestone)}`)}`);
  await expect(page).toHaveURL(/area=Shared/);
  await go(`/list?${place}&area=Beacon&slice=quarry-export%2F1`);
  await expect(page).toHaveURL(/area=Quarry/);
  await go(`/list?${place}&area=&show=merged`);
  await expect(page.getByRole("heading", { name: "Repository scripts" })).toBeVisible();
  const openedDirectly = await page.context().newPage();
  try {
    await openedDirectly.goto(new URL(`/slice?${place}&area=Beacon&slice=shared-parts%2F3`, demo.address).href);
    await expect(openedDirectly).toHaveURL(/area=Shared/);
    await openedDirectly.setViewportSize({ width: 390, height: 844 });
    await openedDirectly.getByRole("button", { name: "Back", exact: true }).click();
    await expect(openedDirectly).toHaveURL(/\/plans\?.*area=Shared/);
  } finally {
    await openedDirectly.close();
  }
});

test("dependency detail preserves names and cycles across project boundaries @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Desktop inspector");
  await page.goto(demo.link());
  await opened(page);
  const go = (path: string, query = "") => page.goto(new URL(`${path}?${place}&area=Beacon${query}`, demo.address).href);
  const slice = "&slice=beacon-map-layers%2F4";
  await go("/graph");
  await page.getByText("Dependencies in words").click();
  await expect(page.getByText(/waits for shared-parts\/3 in Shared/)).toBeVisible();
  await go("/timeline", slice);
  await expect(page.getByText(/shared-parts\/3 in Shared/)).toBeVisible();
  await go("/slice", slice);
  await expect(page.getByText(/shared-parts\/3 in Shared/)).toBeVisible();
  await go("/plan", slice + "&plan=beacon-map-layers.md");
  await expect(page.getByRole("link", { name: "shared-parts/3 in Shared" })).toBeVisible();
  editProject(demo, repository, project => ({
    slices: project.slices.map(row => row.ref === "shared-parts/3" ? {
      ...row, dependsOn: [{ target: "beacon-map-layers/4", resolved: false, text: "beacon-map-layers/4" }],
    } : row),
  }));
  await go("/graph");
  await expect(page.getByText("Some slices wait on each other")).toBeVisible();
  editProject(demo, repository, project => ({
    slices: project.slices.map(row => row.ref === "beacon-map-layers/4" ? {
      ...row, dependsOn: row.dependsOn.map(edge => ({ ...edge, resolved: true })),
    } : row),
  }));
  await go("/board");
  await expect(page.getByText("Legend", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Waits for.*shared-parts/)).toHaveCount(0);
});

test("a slice keeps the same verified subagent count inside its project @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Desktop List inspector");
  const until = demo.data.now() + 60_000;
  editProject(demo, repository, project => {
    const task = project.tasks.find(row => row.sliceRef === "beacon-map-layers/3");
    if (task === undefined) throw new Error("The demo has no Beacon assignment");
    const child = { ...task, verifiedChildUntil: until };
    return {
      tasks: [...project.tasks.filter(({ id }) => id !== child.id), child, { ...child, id: "tidewater-child", sliceRef: "tidewater-charts/2" }],
      subagents: { coverage: "complete", verified: 2, expiresAt: until },
    };
  });
  await page.goto(demo.link());
  await opened(page);
  for (const area of ["", "&area=Beacon"]) {
    await page.goto(new URL(`/list?${place}${area}&slice=beacon-map-layers%2F3`, demo.address).href);
    await expect(page.getByText("1 verified running subagent", { exact: true })).toBeVisible();
  }
});

test("global and other-repository links stay unscoped and entry coverage qualifies Active @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Desktop picker and overview");
  const { sections } = demo.data;
  const inbox = sections.get("inbox");
  if (inbox?.name !== "inbox") throw new Error("Missing demo inbox");
  const example = inbox.data.questions[0];
  if (example === undefined) throw new Error("Missing demo question");
  sections.set({ name: "inbox", data: { ...inbox.data, questions: [{
    ...example, projectId: repository, plan: "beacon-map-layers.md", sliceRef: "beacon-map-layers/4",
    state: "open", answerIn: "dashboard",
  }, ...inbox.data.questions.slice(1)] } });
  await page.goto(demo.link());
  await opened(page);
  await page.getByRole("button", { name: /running/i }).click();
  await expect(page.getByRole("group", { name: "Running tasks" }).getByRole("link", { name: /Save a view/ }))
    .toHaveAttribute("href", /^(?!.*area=).*beacon-map-layers/);
  const go = (query: string) => page.goto(new URL(query, demo.address).href);
  for (const project of ["", `&project=${idOf(0xa1)}`]) {
    await go(`/question?question=${example.id}${project}`);
    await expect(page.getByRole("link", { name: "Read this slice in the plan" }))
      .toHaveAttribute("href", /^(?!.*area=).*beacon-map-layers/);
  }
  for (const path of ["/question", "/replies"]) {
    await go(path);
    await page.getByRole("button", { name: /All projects/ }).click();
    await page.getByRole("group", { name: "Choose a project" }).getByRole("link", { name: /^Beacon [0-9]+ open$/ }).click();
    await expect(page).toHaveURL(/needs-you\?.*area=Beacon/);
  }
  editProject(demo, repository, project => ({ slices: project.slices.filter(row => row.plan !== "repository-scripts.md") }));
  const data = sections.get(`project:${repository}`);
  if (data === undefined || !isProjectSection(data)) throw new Error("Missing demo repository");
  sections.set({ name: "overview", data: overviewOf([data.data]) });
  await go("/plans");
  await expect(page.getByRole("button", { name: /^Active [0-9]+\+$/ })).toBeVisible();
  const lantern = page.getByRole("list", { name: "Lantern", exact: true });
  await expect(lantern.getByRole("listitem").filter({ hasText: "Not in a project" })).toContainText(/[0-9]+ things/);
});

test("project address correction preserves same-project filters and question context @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Desktop project views");
  editProject(demo, repository, project => ({
    plans: [...project.plans, { name: "beacon-offline.md", title: "Offline maps", project: "Beacon", state: "active", startedAt: null, completedAt: null }],
    slices: [...project.slices, ...project.slices.filter(row => row.ref === "beacon-map-layers/4").map(row => ({
      ...row, plan: "beacon-offline.md", ref: "beacon-offline/1", id: "1", title: "Save a map",
    }))],
  }));
  const { sections } = demo.data;
  const inbox = sections.get("inbox");
  const example = inbox?.name === "inbox" ? inbox.data.questions[0] : undefined;
  if (inbox?.name !== "inbox" || example === undefined) throw new Error("Missing demo question");
  sections.set({ name: "inbox", data: { ...inbox.data, questions: [{
    ...example, projectId: repository, plan: "beacon-map-layers.md", sliceRef: "beacon-map-layers/4", state: "open",
  }, ...inbox.data.questions.slice(1)] } });
  await page.goto(demo.link());
  await opened(page);
  const go = (query: string) => page.goto(new URL(query, demo.address).href);
  await test.step("a same-project slice stays in the inspector beside the chosen plan", async () => {
    await go(`/list?${place}&area=Beacon&plan=beacon-offline.md&slice=beacon-map-layers%2F4`);
    await expect.soft(page.getByText("This slice is in another plan.", { exact: false })).toBeVisible();
    await expect.soft(page).toHaveURL(/plan=beacon-offline\.md/);
    await expect.soft(page.getByRole("link", { name: "Show it", exact: true })).toBeVisible();
  });
  await test.step("a question preserves the other address parameters", async () => {
    const query = `/question?${place}&area=Beacon&question=${example.id}&plan=beacon-map-layers.md&slice=quarry-export%2F1`;
    await go(query);
    await expect(page.getByRole("heading", { name: "Questions and replies" })).toBeVisible();
    await expect(page).toHaveURL(new URL(query, demo.address).href);
  });
});

test("a plan-less Hub keeps its work and omits an empty unplaced count", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  await page.goto(demo.link());
  await opened(page);
  editHub(demo, ({ plans, activity }) => ({
    plans: plans.filter(({ project }) => project !== undefined && project !== "Quarry"),
    activity: { partial: false, items: activity?.items.filter(({ id }) => id !== "lantern-weekly") ?? [] },
  }));
  await page.goto(new URL(lanternHub("Quarry") + "&still=open", demo.address).href);
  await expect(page.getByRole("navigation", { name: "Filter by type" }).getByRole("link", { name: "All 0", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /start a thread/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Show them" })).toHaveCount(0);
  await expect(page.getByText("No plans in Quarry.")).toBeVisible();
});

test("an open attach field keeps its row when a new branch places it elsewhere", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  await page.goto(demo.link());
  await opened(page);
  await page.goto(new URL(lanternHub("Beacon"), demo.address).href);
  await page.getByRole("button", { name: "Choices for Fix the overlapping legend" }).click();
  await page.getByRole("button", { name: /^Attach to a plan/ }).click();
  const field = page.getByRole("combobox", { name: "Find a plan to attach to" });
  await field.fill("Tide");
  editHub(demo, ({ activity }) => ({
    activity: { partial: false, items: activity?.items.map((one) => one.id === "lantern-legend"
      ? { ...one, project: "Tidewater", branches: ["tidewater-charts-2"] } : one) ?? [] },
  }));
  await expect(field).toHaveValue("Tide");
  await expect(field).toBeFocused();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(field).toHaveCount(0);
});

for (const font of ["default", "wide"] as const) test(`the project and plan pickers fit beside the Hub tabs (${font} font)`, async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  await page.goto(demo.link());
  await opened(page);
  const longName = "Coastal chart reading and station maintenance for the northern estuary".slice(0, 63);
  editProject(demo, repository, ({ projects, plans, planVersions }) => ({
    projects: projects?.map((name) => name === "Beacon" ? longName : name),
    plans: plans.map((plan) => plan.project === "Beacon" ? { ...plan, project: longName } : plan),
    planVersions: planVersions.map((plan) => plan.project === "Beacon" ? { ...plan, project: longName } : plan),
  }));
  const hub = demo.data.sections.get(`hub:${repository}`);
  if (hub === undefined || !isHubSection(hub) || hub.data.status !== "available") throw new Error("Missing Lantern Hub");
  const unplacedPlan = hub.data.plans.find(({ project }) => project === undefined)?.name;
  if (unplacedPlan === undefined) throw new Error("Missing unplaced plan");
  const cases = [
    { name: "Not in a project", path: lanternHub(""), plan: unplacedPlan },
    { name: longName, path: lanternHub(encodeURIComponent(longName)), plan: "beacon-map-layers.md" },
    { name: "Relay", path: `/hub?project=${idOf(0xa3)}`, plan: null },
  ];
  const measures = [];
  for (const { name, path, plan } of cases) {
    for (const selected of plan === null ? [""] : ["", `&plan=${plan}`]) {
      await page.goto(new URL(path + selected, demo.address).href);
      const picker = page.getByRole("navigation", { name: "Project and plan" });
      const planButton = picker.getByRole("button").nth(1);
      await expect(planButton).toBeVisible();
      if (font === "wide") {
        const difference = await page.evaluate<number>(`(() => {
          const tab = document.querySelector('.dashboard-bar nav[aria-label="Views"]');
          const measure = () => {
            const range = document.createRange();
            range.selectNodeContents(tab.querySelector('a'));
            return range.getBoundingClientRect().width;
          };
          const before = measure();
          const style = new CSSStyleSheet();
          style.replaceSync('.dashboard-bar *:not(.font-mono, .font-mono *) { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.05em !important; }');
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
          return measure() - before;
        })()`);
        expect(difference).toBeGreaterThan(0);
      }
      for (const width of [1100, 1180, 1249, 1250, 1280, 1600]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate<number>("document.documentElement.scrollWidth - document.documentElement.clientWidth"),
          `${name}${selected ? " with a plan open" : ""} at ${String(width)}px`).toBeLessThanOrEqual(0);
        const tabs = await page.getByRole("navigation", { name: "Views" }).boundingBox();
        const box = await planButton.boundingBox();
        assert.ok(box && tabs);
        expect(box.x + box.width).toBeLessThanOrEqual(tabs.x);
        const names = [];
        for (const button of await picker.getByRole("button").all()) {
          const bounds = await button.boundingBox();
          const title = await button.locator("span[title]").boundingBox();
          const arrow = await button.locator("svg").boundingBox();
          assert.ok(bounds && title && arrow);
          expect(title.width).toBeGreaterThanOrEqual(31);
          names.push(title.width);
          expect(title.x + title.width).toBeLessThanOrEqual(arrow.x);
          expect(arrow.x + arrow.width).toBeLessThanOrEqual(bounds.x + bounds.width);
          expect(arrow.x + arrow.width).toBeLessThanOrEqual(tabs.x);
        }
        const bar = page.locator(".dashboard-bar");
        const header = await bar.boundingBox();
        const telemetry = await bar.locator(".dashboard-telemetry").boundingBox();
        assert.ok(header && telemetry);
        expect(telemetry.x).toBeGreaterThanOrEqual(tabs.x + tabs.width);
        expect(telemetry.x + telemetry.width).toBeLessThanOrEqual(header.x + header.width);
        const settings = await bar.getByRole("link", { name: "Settings" }).boundingBox();
        assert.ok(settings);
        // Each system has its own font, so the width where a second row begins differs. It never begins while a name can still shorten.
        const hasOneRow = Math.abs(settings.y - box.y) < 8 && header.height < 50;
        if (width === 1600) expect(hasOneRow).toBe(true);
        else if (!hasOneRow) expect(Math.max(...names), `a second row at ${String(width)}px`).toBeLessThan(33);
        measures.push({ name, openPlan: selected !== "", width, height: header.height });
      }
    }
  }
  await info.attach(`hub-header-${font}.json`, { body: JSON.stringify(measures, null, 2), contentType: "application/json" });
});

test("an attached item links back to the Hub holding its thread", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  editHub(demo, ({ activity, sessionPlans }) => ({
    activity: { partial: false, items: activity?.items.map((one) => one.id === "lantern-legend"
      ? { ...one, sessions: sessionPlans?.map(({ session }) => session) } : one) ?? [] },
  }));
  await page.goto(demo.link());
  await opened(page);
  await page.goto(new URL(lanternHub("Beacon"), demo.address).href);
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = page.locator("[data-thread]").filter({ hasText: "Check the map controls" });
  await thread.locator("button[data-hub-stop]").first().click();
  await page.getByRole("textbox", { name: "Reply to this thread" }).fill("Hold this row in Beacon");
  await thread.getByRole("button", { name: "Choices for Check the map controls" }).click();
  await page.getByRole("button", { name: /^Attach to a plan/ }).click();
  await page.getByRole("combobox", { name: "Find a plan to attach to" }).fill("Tide charts");
  await page.getByRole("option", { name: /^Tide charts/ }).click();
  await thread.getByRole("link", { name: "Tide charts", exact: true }).click();
  await expect(page).toHaveURL(/area=Tidewater/);
  await page.locator('[data-plan="tidewater-charts.md"]').getByRole("button", { name: "Fix the overlapping legend", exact: true }).click();
  await expect(page).toHaveURL(/area=Beacon/);
  await expect(thread.locator("button[data-hub-stop]").first()).toBeFocused();
});

test("a held joined row keeps its parts under filters and follows a renamed project", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Project Hubs are on the desktop");
  editHub(demo, ({ activity, sessionPlans }) => ({
    activity: { partial: false, items: activity?.items.map((one) => one.id === "lantern-legend"
      ? { ...one, sessions: sessionPlans?.map(({ session }) => session) } : one) ?? [] },
  }));
  await page.goto(demo.link());
  await opened(page);
  await page.goto(new URL(lanternHub("Beacon"), demo.address).href);
  await page.getByRole("button", { name: "Turn on T3 actions" }).click();
  const thread = page.locator("[data-thread] button[data-hub-stop]").filter({ hasText: "Check the map controls" });
  await thread.click();
  await page.getByRole("textbox", { name: "Reply to this thread" }).fill("Keep these rows together");
  editHub(demo, ({ sessionPlans }) => ({
    sessionPlans: sessionPlans?.map((one) => ({ ...one, plans: ["tidewater-charts.md"] })),
  }));
  const filters = page.getByRole("navigation", { name: "Filter by type" });
  await expect(filters.getByRole("link", { name: "All 2", exact: true })).toBeVisible();
  await filters.getByRole("link", { name: "Recent activity 1", exact: true }).click();
  await expect(page.locator('[data-activity="lantern-legend"]')).toBeVisible();
  const pick = async (from: string, to: RegExp) => {
    await page.getByRole("navigation", { name: "Project and plan" }).getByRole("button", { name: from }).click();
    await page.getByRole("group", { name: "Choose a project" }).getByRole("link", { name: to }).click();
  };
  await pick("Beacon", /^Tidewater /);
  await expect(page.locator('[data-activity="lantern-legend"]')).toHaveCount(0);
  await expect(filters.getByRole("link", { name: "All 2", exact: true })).toBeVisible();
  await pick("Tidewater", /^Quarry /);
  await expect(filters.getByRole("link", { name: "All 1", exact: true })).toBeVisible();
  await pick("Quarry", /^Shared /);
  await expect(filters.getByRole("link", { name: "All 1", exact: true })).toBeVisible();
  await pick("Shared", /^Not in a project /);
  await expect(filters.getByRole("link", { name: "All 3", exact: true })).toBeVisible();
  await pick("Not in a project", /^Lantern whole repository /);
  await expect(filters.getByRole("link", { name: "All 9", exact: true })).toBeVisible();
  await pick("Lantern", /^Beacon /);
  editProject(demo, repository, ({ projects, plans }) => ({
    projects: projects?.map((name) => name === "Beacon" ? "Estuary" : name),
    plans: plans.map((plan) => plan.project === "Beacon" ? { ...plan, project: "Estuary" } : plan),
  }));
  editHub(demo, ({ projects, plans }) => ({
    projects: projects?.map((project) => project.name === "Beacon" ? { ...project, name: "Estuary" } : project),
    plans: plans.map((plan) => plan.project === "Beacon" ? { ...plan, project: "Estuary" } : plan),
  }));
  await pick("Lantern", /^Tidewater /);
  await expect(thread).toBeVisible();
  if (await thread.getAttribute("aria-expanded") === "false") await thread.click();
  await expect(page.getByRole("textbox", { name: "Reply to this thread" })).toHaveValue("Keep these rows together");
  await filters.getByRole("link", { name: "Recent activity 1", exact: true }).click();
  await expect(page.locator('[data-activity="lantern-legend"]')).toBeVisible();
});
