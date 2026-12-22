import assert from "node:assert/strict";

import { expect, test } from "@playwright/test";

import { receiverDemoWorkspace } from "../../demo/index.ts";
import { idOf } from "../../demo/project.ts";
import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { CHECKS_PATH } from "../../shared/checks.ts";
import { PLAN_DETAIL_PATH } from "../../shared/plan-detail.ts";
import { QUESTION_ACTIONS, WORKSPACE_PATH, workspaceViewerView } from "../../shared/receiver-workspace.ts";
import { HISTORY_PATH, historyCopy, historyIndex } from "../../shared/timeline-history.ts";
import { BUILD } from "./built-server.ts";
import { editProject, test as receiverTest } from "./demo-site.ts";

receiverTest("Timeline keeps the read time for history when a source is unavailable or needs an update", async ({ page, startDemo }) => {
  const listener = await startDemo({ receiverDemo: "live" });
  const atlas = idOf(0xb1);
  await page.goto(listener.address + "/demo");
  await page.getByRole("link", { name: "Timeline", exact: true }).click();
  const timeline = page.getByRole("region", { name: "Atlas", exact: true });
  for (const status of ["project unavailable", "update required"]) {
    editProject(listener, atlas, project => {
      assert.ok(project.sharing);
      return { sharing: { ...project.sharing, activityCoverage: "partial",
        sources: project.sharing.sources.map(row => row.name === "Desktop" ? { ...row, status } : row) } };
    });
    await expect(timeline.getByText(`Desktop · ${status}`, { exact: true })).toBeVisible();
    await expect(timeline.getByText(/Desktop · Last known history · Read \d/)).toBeVisible();
  }
});

test("explicit action requests show who needs to act and what an answer unlocks @smoke", async ({ page }, info) => {
  const listener = await startServer({ home: createDemoHome("actions"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await expect(page.getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
    await page.goto(listener.address + "/companion");
    await expect(page.getByRole("region", { name: "Blocked on you" })).toContainText("Test offline maps on your phone");
    await expect(page.getByText("Test offline maps on your phone", { exact: true })).toHaveCount(1);
    await expect(page.getByText("No open questions in this snapshot.")).toHaveCount(0);
    await page.goto(listener.address + (info.project.name === "phone" ? "/companion/needs-you" : "/needs-you"));
    if (info.project.name === "phone") {
      await expect(page.getByRole("link", { name: "1 blocked on you Needs you" })).toBeVisible();
      const blockers = page.getByRole("region", { name: "Blocked on you" });
      await blockers.getByText("What’s waiting?", { exact: true }).click();
      await expect(blockers.getByText("Approve the tested change for merge.")).toBeVisible();
      await expect(blockers.getByRole("link", { name: "offline-maps/Aa", exact: true })).toBeVisible();
      await expect(blockers.getByRole("link", { name: "offline-maps/5", exact: true })).toBeVisible();
      await expect(blockers.getByText("fixture-sha-7", { exact: true })).toBeVisible();
      await blockers.getByText("Original conversation", { exact: true }).click();
      await expect(blockers.getByText(/On Desktop, open the original chat/)).toBeVisible();
      await expect(page.getByRole("region", { name: "Other action requests" })).toContainText("Answered · Awaiting pickup");
    } else {
      const actions = page.getByRole("region", { name: "Shared action requests" });
      await expect(page.getByRole("link", { name: "Needs you", exact: true })).toHaveAccessibleDescription(/2 open at last report/);
      await expect(actions).toContainText("Blocked on you");
      await expect(actions).toContainText("Test offline maps on your phone");
      await expect(actions).toContainText("offline-maps/Aa, offline-maps/5");
      await expect(actions).toContainText("Approve the tested change for merge.");
      await expect(actions).toContainText("fixture-sha-7");
      await expect(actions).toContainText("Original chat on Desktop");
      await expect(actions).toContainText("Answered · Awaiting pickup");
      await expect(actions.getByRole("button")).toHaveCount(0);
    }
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("the compact receiver header counts authorized questions while activity is away", async ({ page }, { project }) => {
  const listener = await startServer({ home: createDemoHome("sleep"), folder: BUILD });
  assert.ok(listener);
  let state: "open" | "partial-empty" | "complete-empty" = "open";
  try {
    await page.setViewportSize({ width: project.name === "phone" ? 390 : 1100, height: 800 });
    await page.route("**" + WORKSPACE_PATH, async route => {
      assert.equal(route.request().headers()["accept"], QUESTION_ACTIONS);
      const workspace = receiverDemoWorkspace("sleep", Date.UTC(2026, 11, 19, 18, 30));
      const copy = workspace.snapshots.find(row => row.kind === "questions");
      assert.ok(copy);
      const questions = state === "open" ? copy.questions : [];
      const questionSources = [{ project: copy.project, source: copy.source, status: state === "open" ? "available" : "empty" }];
      if (state !== "complete-empty") questionSources.push({ project: copy.project, source: "Fixture station", status: "missing" });
      await route.fulfill({ json: { ...workspace, questionSources,
        snapshots: workspace.snapshots.map(row => row.kind === "questions" ? { ...copy, lastRead: workspace.now, questions } : row) } });
    });
    await page.goto(listener.address + "/demo");
    await expect(page).toHaveURL(listener.address + "/plans");
    const banner = page.getByRole("banner");
    const needs = banner.getByRole("link", { name: "Needs you", exact: true });
    await expect(needs).toHaveAccessibleDescription("At least 1 open in recent reports. Question coverage is incomplete or unknown.");
    await expect(needs).toContainText("1+");
    const box = await banner.boundingBox();
    assert.ok(box);
    if (project.name === "desktop") expect(box.height).toBeLessThan(50);
    await banner.getByRole("button", { name: "Project All projects" }).click();
    await banner.getByRole("link", { name: "Mosaic", exact: true }).click();
    await expect(needs).toHaveAttribute("href", /\/needs-you\?project=/);
    await needs.click();
    await expect(needs).toHaveAttribute("aria-current", "page");
    const openBox = await banner.boundingBox();
    assert.ok(openBox);
    state = "partial-empty";
    await page.reload();
    await expect(needs).toHaveAccessibleDescription("Open question total unknown");
    await expect(needs).toContainText("–");
    const emptyBox = await banner.boundingBox();
    assert.ok(emptyBox);
    expect(openBox.height).toBeLessThanOrEqual(emptyBox.height);
    state = "complete-empty";
    await page.reload();
    await expect(needs).toHaveAccessibleDescription("0 open at last report");
    await expect(needs).toContainText("0");
  } finally {
    await page.close().finally(listener.stop);
  }
});

test("Retriever settings keeps viewer access and the Timeline address @smoke", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    const requests: string[] = [];
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/")) requests.push(`${request.method()} ${url.origin}${url.pathname}`);
    });
    await page.goto(listener.address + "/demo");
    await expect(page).toHaveURL(listener.address + "/plans");
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    await expect(page.getByRole("main").getByRole("heading", { name: "Timeline", level: 1 })).toBeAttached();
    await expect(page.getByRole("main").getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
    const address = page.url();
    const retriever = page.getByRole("link", { name: "Retriever module settings" });
    await expect(retriever).toHaveAccessibleDescription("Connected");
    await retriever.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/settings\?section=machines$/);
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Reporting sources" })).toContainText("Desktop");
    await expect(page.getByRole("region", { name: "Sharing on this device" })).toContainText("approved work");
    await expect(page.getByRole("link", { name: "Companion" })).toHaveCount(0);
    await page.getByRole("link", { name: "Back to Timeline" }).click();
    await expect(page).toHaveURL(address);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
    const directReadsFrom = requests.length;
    for (const section of ["devices", "routing", "machines"]) {
      await page.goto(listener.address + "/settings?section=" + section);
      await expect(page).toHaveURL(listener.address + "/settings?section=" + section);
      await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Settings" }).getByRole("link")).toHaveCount(1);
      await expect(page.getByRole("switch", { includeHidden: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Paired viewers", includeHidden: true })).toHaveCount(0);
    }
    const viewerReads = [
      `POST ${listener.address}/api/proof`, `POST ${listener.address}/api/sign-in`,
      `GET ${listener.address}/api/events`, `GET ${listener.address}${WORKSPACE_PATH}`,
    ];
    const timelineReads = [`GET ${listener.address}${HISTORY_PATH}`, `POST ${listener.address}${HISTORY_PATH}`,
      `GET ${listener.address}${CHECKS_PATH}`, `GET ${listener.address}${PLAN_DETAIL_PATH}`];
    expect(requests).toContain(`GET ${listener.address}/api/events`);
    expect(requests.filter(request => ![...viewerReads, ...timelineReads].includes(request))).toEqual([]);
    expect(requests.slice(directReadsFrom).filter(request => !viewerReads.includes(request))).toEqual([]);
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("changing projects from a receiver slice returns to a useful reader view", async ({ page }, info) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    // Wait for the demo ticket to be exchanged before making a second document request.
    await expect(page.getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
    const sliceHeading = page.getByRole("main").getByRole("heading", { name: "offline-maps/Aa", exact: true });
    await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Timeline" }).click();
    const atlas = page.getByRole("region", { name: "Atlas", exact: true });
    await atlas.getByRole("button", { name: "Cache the walking route", exact: true }).click();
    await atlas.getByRole("link", { name: "Open slice in List" }).click();
    if (info.project.name === "phone") await page.getByRole("main").locator('[data-slice="offline-maps/Aa"]').click();
    await page.getByRole("link", { name: "Slice page" }).click();
    await expect(sliceHeading).toBeVisible();
    const checks = page.getByRole("region", { name: "GitHub checks" });
    await expect(checks).toContainText("1 passed · 1 failed");
    await checks.getByText("All checks").click();
    await expect(checks.getByRole("link", { name: "Desktop browser journeys" })).toHaveAttribute("href", "https://github.com/example/atlas/runs/1");
    await page.goBack();
    await expect(page).toHaveURL(/\/list\?.*slice=offline-maps%2FAa/);
    const legacy = listener.address + "/slice?project=" + idOf(0xb1) + "&plan=offline-maps&slice=offline-maps%2FAa";
    await page.goto(legacy);
    await expect(page).toHaveURL(legacy);
    await expect(sliceHeading).toBeVisible();
    await page.getByRole("button", { name: "Project Atlas" }).click();
    await page.getByRole("group", { name: "Choose a project" }).getByRole("link", { name: "Mosaic" }).click();
    await expect(page).toHaveURL(/\/list\?project=/);
    await expect(page.getByRole("heading", { name: "Slice summary unavailable" })).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(legacy);
    await expect(sliceHeading).toBeVisible();
    await page.getByRole("button", { name: /^Shared capacity left/ }).click();
    await page.getByRole("group", { name: "Capacity" }).getByRole("link", { name: "Open Quota" }).click();
    await expect(page.getByRole("button", { name: "All plans" })).toHaveCount(0);
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("the shared Plan tab uses the exact owning project and keeps Back history @smoke", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await expect(page.getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
    const owner = idOf(0xb1);
    const graph = `/graph?of=${owner}&slice=offline-maps%2FAa`;
    await page.goto(listener.address + graph);
    const tabs = page.getByRole("navigation", { name: "Views" });
    const plan = tabs.getByRole("link", { name: "Plan", exact: true });
    const destination = `/plan?project=${owner}&plan=offline-maps&slice=offline-maps%2FAa`;
    await expect(plan).toHaveAttribute("href", destination);
    await plan.click();
    await expect(page).toHaveURL(listener.address + destination);
    await page.goBack();
    await expect(page).toHaveURL(listener.address + graph);
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("Board, List and Plan use the viewport and keep the selected shared slice @smoke", async ({ page }, info) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  const main = page.getByRole("main");
  const inspector = page.getByRole("complementary", { name: "Slice details" });
  const ref = "offline-maps/5";
  const row = main.locator(`[data-slice="${ref}"]`);
  try {
    await page.goto(listener.address + "/demo");
    if (info.project.name === "desktop") {
      await page.setViewportSize({ width: 2000, height: 900 });
      await page.goto(listener.address + "/board");
      const boards = page.getByRole("region", { name: "Board" });
      await expect(boards).toHaveCount(2);
      await expect(inspector).toHaveCount(1);
      await expect(inspector).toContainText("Plan overview");
      const columns = async () => (await Promise.all([boards.first().boundingBox(), boards.last().boundingBox(), inspector.boundingBox()]))
        .map(box => {
          assert.ok(box);
          return { x: box.x, width: box.width };
        });
      const before = await columns();
      expect(before[0]).toEqual(before[1]);
      await row.click();
      await expect(page).toHaveURL(/\/board\?.*of=/);
      await expect(inspector).toContainText("Waiting for CI");
      await expect(row).toHaveAttribute("aria-current", "true");
      expect(await columns()).toEqual(before);
      const other = main.locator('[data-slice="color-tools/3"]');
      await other.click();
      await expect(inspector.getByRole("heading", { name: "color-tools/3" })).toBeVisible();
      await expect(row).not.toHaveAttribute("aria-current", "true");
      expect(await columns()).toEqual(before);
      await page.goto(listener.address + "/plan");
      await row.click();
      await expect(inspector.getByRole("heading", { name: ref, exact: true })).toBeVisible();
      await expect(inspector).toContainText("Waiting for CI");
      await expect(main.getByRole("heading", { name: "Mosaic", exact: true, level: 2 })).toBeVisible();
    }
    const widths = info.project.name === "desktop" ? [2000, 1425, 768] : [390];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(listener.address + "/board?project=" + idOf(0xb1) + "&plan=offline-maps");
      const board = page.getByRole("region", { name: "Board" });
      await expect(board.getByRole("heading", { name: /Authorized/ })).toBeVisible();
      await row.click();
      await expect(page).toHaveURL(/\/board\?.*slice=offline-maps%2F5/);
      const details = width < 700 ? page.getByRole("dialog") : inspector;
      await expect(details).toContainText(ref);
      await expect(details).toContainText("Waiting for CI");
      await expect(details).not.toContainText("Blocked by");
      await expect(details).toContainText("Checks unavailable");
      await expect(details).toContainText("Subagent count unavailable");
      if (width < 700) await page.goBack();
      else {
        await expect(row).toHaveAttribute("aria-current", "true");
        const area = await board.boundingBox();
        const rail = await inspector.boundingBox();
        assert.ok(area && rail);
        expect(area.x + area.width).toBeLessThanOrEqual(rail.x);
        const available = await page.evaluate<number>("document.documentElement.clientWidth");
        expect(rail.x + rail.width).toBeGreaterThan(available - 40);
        if (width >= 1425) {
          expect(area.width).toBeGreaterThan(width * 0.7);
          const lane = await board.locator("section").first().boundingBox();
          assert.ok(lane);
          expect(lane.width).toBeGreaterThan(area.width * 0.30);
        }
      }
      expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(width);
      const boardAddress = page.url();
      for (const name of ["List", "Plan", "Graph"]) {
        await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name, exact: true }).click();
        await expect(row).toBeVisible();
        if (width >= 700) {
          await expect(inspector.getByRole("heading", { name: ref })).toBeVisible();
          await expect(row).toHaveAttribute("aria-current", "true");
        }
        expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(width);
        if (name === "Graph") await expect(main.getByText("Dependency edges are unavailable")).toBeVisible();
      }
      await page.goto(boardAddress);
      await expect(row).toBeVisible();
    }
    await page.goto(listener.address + "/list?plan=offline-maps&of=" + idOf(0xb1) + "&slice=offline-maps%2Fmissing");
    if (info.project.name === "desktop") await expect(inspector).toContainText("No current shared summary for offline-maps/missing");
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("verified Timeline plan and slice bookmarks survive history titles and Retriever navigation", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    const atlas = page.getByRole("region", { name: "Atlas", exact: true });
    const inspector = atlas.getByRole("complementary", { name: "Inspector" });
    await atlas.getByRole("button", { name: "Offline maps", exact: true }).click();
    const planUrl = page.url();
    expect(new URL(planUrl).searchParams.get("item")).toBe("plan:offline-maps");
    expect(new URL(planUrl).searchParams.has("of")).toBe(true);
    await expect(inspector.getByRole("heading", { name: "Offline maps" })).toBeVisible();
    await expect(inspector.getByRole("link", { name: "Open plan" })).toBeVisible();
    await page.goBack();
    await expect(inspector.getByRole("heading", { name: "Right now" })).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(planUrl);
    await expect(inspector.getByRole("heading", { name: "Offline maps" })).toBeVisible();
    await atlas.getByRole("button", { name: "Cache the walking route", exact: true }).click();
    const sliceUrl = page.url();
    expect(new URL(sliceUrl).searchParams.get("slice")).toBe("offline-maps/Aa");
    expect(sliceUrl).not.toMatch(/Cache|walking/);
    await expect(inspector.getByRole("link", { name: "Read the plan" })).toBeVisible();
    await page.getByRole("link", { name: "Retriever module settings" }).click();
    await page.getByRole("link", { name: "Back to Timeline" }).click();
    await expect(page).toHaveURL(sliceUrl);
    await expect(inspector.getByRole("heading", { name: "Cache the walking route" })).toBeVisible();
    await page.goto(sliceUrl);
    await expect(inspector.getByRole("heading", { name: "Cache the walking route" })).toBeVisible();
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("receiver Timeline uses the desktop chart with concurrent reports, waits and source filters", async ({ page }, { project }) => {
  const listener = await startServer({ home: createDemoHome("live"), folder: BUILD });
  assert.ok(listener);
  try {
    await page.goto(listener.address + "/demo");
    await expect(page).toHaveURL(listener.address + "/plans");
    const historyRequests: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith(HISTORY_PATH)) historyRequests.push(request.method());
    });
    const records = page.waitForResponse(response => response.url().endsWith(HISTORY_PATH) && response.request().method() === "POST");
    const refresh = page.waitForResponse(response => response.ok() && response.url().endsWith(HISTORY_PATH)
      && response.request().method() === "GET" && historyRequests.filter(method => method === "GET").length > 1);
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    const first = await records;
    expect(first.headers()["cache-control"]).toBe("no-store");
    expect(historyCopy.parse(await first.json()).records.slices[0]?.[2]).toBe("Cache the walking route");
    expect(historyIndex.parse(await (await refresh).json()).scopes).toHaveLength(1);
    expect(historyRequests).toEqual(["GET", "POST", "GET"]);
    await expect(page.getByRole("link", { name: "Open on this PC" })).toHaveAttribute("href", "/open-on-pc");
    const atlas = page.getByRole("region", { name: "Atlas", exact: true });
    const chart = atlas.getByRole("region", { name: "Timeline", exact: true });
    const tasks = chart.getByRole("list", { name: /^Tasks of (Cache the walking route|offline-maps\/Aa)$/ });
    const desktop = tasks.locator(".tl-row").filter({ hasText: "Desktop" }).getByRole("button");
    const laptop = tasks.locator(".tl-row").filter({ hasText: "Laptop" }).getByRole("button");
    await expect(desktop).toBeVisible();
    await expect(laptop).toBeVisible();
    await expect(chart.getByRole("img", { name: "Timed reports: 2 verified at once in this window" })).toBeVisible();
    await expect(chart.getByText("Waiting for CI", { exact: true })).toBeVisible();
    await desktop.focus();
    await page.keyboard.press("Enter");
    const inspector = atlas.getByRole("complementary", { name: "Inspector" });
    await expect(inspector).toContainText("Desktop");
    await expect(page).toHaveURL(/[?&]of=/);
    await page.keyboard.press("Escape");
    await expect(inspector.getByRole("heading", { name: "Right now" })).toBeVisible();
    await expect(desktop).toBeFocused();

    const source = atlas.getByRole("combobox", { name: "Reporting source" });
    if (project.name === "phone") {
      for (const control of [source, chart.getByRole("button", { name: "Earlier" }), chart.getByRole("button", { name: "Open all rows" }),
        page.getByRole("link", { name: "Retriever module settings" })]) {
        const bounds = await control.boundingBox();
        assert.ok(bounds);
        expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(390);
    } else {
      await page.goto(listener.address + "/timeline?project=" + idOf(0xb1) + "&plan=offline-maps");
      await expect(page.getByRole("complementary", { name: "Inspector" })).toBeVisible();
      for (const [width, height] of [[1280, 800], [1425, 900], [2000, 739]] as const) {
        await page.setViewportSize({ width, height });
        const bar = page.getByRole("banner");
        const barBounds = await bar.boundingBox();
        assert.ok(barBounds);
        expect(barBounds.height).toBeLessThan(50);
        for (const name of ["Atlas", "offline-maps"]) {
          const hidden = await page.evaluate<number>(`(() => {
            const label = document.querySelector('.dashboard-bar [title="${name}"]');
            return label ? label.scrollWidth - label.clientWidth : Infinity;
          })()`);
          expect(hidden, `${name} at ${String(width)}px`).toBeLessThanOrEqual(0);
        }
        const rail = await page.getByRole("complementary", { name: "Inspector" }).boundingBox();
        assert.ok(rail);
        expect(rail.width).toBe(332);
        expect(rail.y).toBeGreaterThanOrEqual(barBounds.height);
      }
      await page.goto(listener.address + "/timeline");
    }
    await source.selectOption("Laptop");
    await expect(desktop).toHaveCount(0);
    await expect(laptop).toBeVisible();
    await expect(chart.getByText("Waiting for CI", { exact: true })).toHaveCount(0);
    await source.selectOption("");
    await expect(desktop).toBeVisible();

    const range = chart.getByRole("group", { name: "Range of time" });
    await expect(range.getByRole("button", { name: "6h", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(range.getByRole("button", { name: "All", exact: true })).toHaveCount(0);
    const recorded = tasks.getByRole("button", { name: "Recorded implementation", exact: true });
    await expect(recorded).toHaveCount(0);
    await range.getByRole("button", { name: "72h", exact: true }).click();
    expect(await chart.locator("[data-axis] .tl-tick").count()).toBeLessThanOrEqual(4);
    await expect(recorded).toBeVisible();
    await recorded.click();
    await expect(inspector.getByRole("heading", { name: "Recorded implementation" })).toBeVisible();
    await expect(inspector).toContainText("Completed");
    await expect(page).toHaveURL(listener.address + "/timeline");
    await source.selectOption("Laptop");
    await expect(inspector.getByRole("heading", { name: "Right now" })).toBeVisible();
    await expect(chart.getByText("Timeline history is off", { exact: false })).toBeVisible();
    await expect(range.getByRole("button", { name: "72h", exact: true })).toHaveCount(0);
    await expect(chart.getByRole("list", { name: "Tasks of offline-maps/Aa" })).toBeVisible();
    await source.selectOption("");
    await expect(range.getByRole("button", { name: "72h", exact: true })).toHaveAttribute("aria-pressed", "true");
    await range.getByRole("button", { name: "2h", exact: true }).click();
    await expect(range.getByRole("button", { name: "2h", exact: true })).toHaveAttribute("aria-pressed", "true");
    await chart.getByRole("button", { name: "Flat" }).click();
    await expect(chart.getByRole("list", { name: "Slices", exact: true })).toBeVisible();
    if (project.name === "desktop") {
      const axis = await chart.locator("[data-axis]").boundingBox();
      assert.ok(axis);
      await page.mouse.move(axis.x + axis.width * 0.2, axis.y + axis.height / 2);
      await page.mouse.down();
      await page.mouse.move(axis.x + axis.width * 0.7, axis.y + axis.height / 2, { steps: 8 });
      await page.mouse.up();
      const now = chart.getByRole("button", { name: "Live", exact: true });
      await expect(now).toHaveAttribute("aria-pressed", "false");
      await now.click();
      await expect(now).toHaveAttribute("aria-pressed", "true");
    }
    const address = new URL(page.url());
    address.searchParams.set("plan", "color-tools");
    address.searchParams.set("item", "task:expired");
    await page.goto(address.href);
    await expect(desktop).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "This task is not on the dashboard" })).toBeVisible();
    const mosaic = page.getByRole("region", { name: "Mosaic", exact: true });
    await expect(mosaic.getByRole("list", { name: "Tasks of color-tools/3" })).toBeVisible();
    await expect(mosaic.getByRole("button", { name: "Plan the next release", exact: true })).toBeVisible();
    await expect(mosaic.getByRole("img", { name: "Timed reports: 1 verified at once in this window" })).toBeVisible();
    // The filtered Timeline can still finish its own read during navigation.
    const companion = await page.context().newPage();
    try {
      const companionHistory: string[] = [];
      companion.on("request", request => {
        if (request.url().endsWith(HISTORY_PATH)) companionHistory.push(request.method());
      });
      const workspace = companion.waitForResponse(response => response.url().endsWith(WORKSPACE_PATH) && response.ok());
      await companion.goto(listener.address + "/companion");
      await workspace;
      expect(companionHistory).toEqual([]);
    } finally {
      await companion.close();
    }
  } finally {
    await page.close();
    await listener.stop();
  }
});

test("the receiver demo clears its verified viewer data on connection loss @smoke", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("lost"), folder: BUILD });
  assert.ok(listener);
  try {
    const reading = page.waitForResponse(response => response.url().endsWith(WORKSPACE_PATH) && response.ok());
    await page.goto(listener.address + "/demo");
    const workspace = workspaceViewerView.parse(await (await reading).json());
    expect(workspace.snapshots).toHaveLength(6);
    await expect(page).toHaveURL(listener.address + "/plans");
    await expect(page.getByRole("heading", { name: "Plans", exact: true }).first()).toBeVisible();
    const atlas = page.getByText("Atlas", { exact: true }).first();
    await expect(atlas).toBeVisible();
    await expect(page.getByRole("heading", { name: "Receiver unreachable" })).toBeVisible();
    await expect(atlas).toHaveCount(0);
  } finally {
    await page.close();
    await listener.stop();
  }
});

for (const [scenario, expected] of [
  ["sleep", /Limited history.*Earliest retained.*18 attempts omitted.*42 events omitted/],
  ["sleep-empty", /No recorded activity in this time window/],
  ["sleep-expired", /Recorded history expired/],
] as const) {
  test(`the Timeline explains ${scenario} history without counting it as live`, async ({ page }) => {
    const listener = await startServer({ home: createDemoHome(scenario), folder: BUILD });
    assert.ok(listener);
    try {
      await page.goto(listener.address + "/demo");
      await page.getByRole("link", { name: "Timeline", exact: true }).click();
      const atlas = page.getByRole("region", { name: "Atlas", exact: true });
      await expect(atlas.getByText(expected)).toBeVisible();
      await expect(atlas.getByText("running total unknown", { exact: true })).toBeVisible();
      const bar = page.getByRole("banner");
      await expect(bar.getByRole("link", { name: /^Needs you/ })).toContainText(scenario === "sleep" ? "1?" : "–");
      await expect(bar.getByRole("button", { name: /^Shared capacity left/ })).toContainText("72%?");
      if (scenario === "sleep") {
        await expect(atlas.getByText(/Last known history/)).toBeVisible();
        await atlas.getByRole("button", { name: "72h", exact: true }).click();
        await expect(atlas.getByRole("button", { name: "Recorded implementation" })).toBeVisible();
        await expect(atlas.getByRole("img", { name: /Timed reports: 1 verified at once/ })).toBeVisible();
      }
    } finally {
      await page.close();
      await listener.stop();
    }
  });
}
