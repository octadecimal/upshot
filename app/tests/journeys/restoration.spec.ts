import assert from "node:assert/strict";

import { expect, mergeTests, test as receiver, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { CHECKS_PATH, type CheckSummary, type CheckView, outcomes } from "../../shared/checks.ts";
import { BUILD } from "./built-server.ts";
import { boxOf, expectSound, test as checked } from "./checks.ts";
import { editProject, test as served } from "./demo-site.ts";

const atlas = idOf(0xb3);
const main = (page: Page) => page.getByRole("main");
const rail = (page: Page) => page.getByRole("complementary", { name: "Slice details" });
const graph = (page: Page) => page.getByRole("group", { name: "Dependency graph" });
const node = (page: Page, id: string) => graph(page).locator(`[data-slice="offline-maps/${id}"]`);

for (const density of ["seven", "twenty"] as const) {
  receiver(`restored receiver ${density} shows the shared plan and its evidence @smoke`, async ({ page }, info) => {
    const demo = await startServer({ home: createDemoHome(`restore-${density}`), folder: BUILD });
    assert.ok(demo);
    try {
      await page.goto(demo.address + "/demo");
      await expect(main(page).getByRole("link", { name: /Offline maps/ })).toBeVisible();
      const project = `project=${atlas}&plan=offline-maps`;
      await page.goto(`${demo.address}/graph?${project}`);
      await expect(graph(page).locator("[data-edge]")).toHaveCount(density === "seven" ? 8 : 21);
      const pending = node(page, "5").getByText("CI · 1 pending", { exact: true });
      await expect(pending).toBeVisible();
      const badgeBox = await boxOf(pending, "Pending check badge");
      const nodeBox = await boxOf(node(page, "5"), "Slice with pending check");
      expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(nodeBox.x + nodeBox.width);
      if (density === "seven") await expect(graph(page)).toHaveCSS("grid-template-columns", "196px 196px 196px 196px");
      await expect(node(page, "Aa")).toContainText("CI · 1 failed");
      await node(page, "Aa").click();
      const details = info.project.name === "phone" ? page.getByRole("dialog") : rail(page);
      await expect(details.getByRole("heading", { name: "Cache the walking route" })).toBeVisible();
      await expect(details).toContainText("Desktop browser journeys");
      await expect(details).toContainText("At least 1 verified running subagent");
      await expect(page.getByRole("banner").getByText("2 sub", { exact: true })).toBeVisible();
      await details.getByText("All checks", { exact: true }).click();
      await expect(details.getByText(/^Unit tests · passed/)).toBeVisible();
      await details.getByRole("link", { name: /Verify an offline walk/ }).click();
      await expect(details.getByRole("heading", { name: "Verify an offline walk" })).toBeFocused();
      await details.getByRole("link", { name: /Cache the walking route/ }).click();
      await expect(node(page, "Aa")).toHaveAttribute("aria-current", "true");
      if (info.project.name === "desktop") {
        for (const [width, height, expected] of [[1280, 800, 984], [1425, 900, 1129], [2000, 739, 1704]] as const) {
          await page.setViewportSize({ width, height });
          const box = await boxOf(graph(page).locator("../.."), "Graph viewport");
          expect(box.x).toBeCloseTo(14, 0);
          expect(Math.abs(box.width - expected)).toBeLessThanOrEqual(2);
          expect(await page.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(width);
        }
        await rail(page).getByRole("button", { name: "Close slice" }).click();
        await expect(rail(page)).toContainText(`3/${density === "seven" ? "7" : "20"} merged`);
        await page.getByRole("button", { name: "Hide inspector" }).click();
        await expect(rail(page)).toHaveCount(0);
        await page.getByRole("button", { name: "Show inspector" }).click();
        if (density === "seven") {
          for (const [width, height, expected] of [[1425, 900, 1129], [2000, 739, 1704]] as const) {
            await page.setViewportSize({ width, height });
            await page.goto(`${demo.address}/list?${project}`);
            const list = main(page).getByRole("heading", { name: "Offline maps" }).locator("../..");
            await expect(list.locator("[data-slice]")).toHaveCount(4);
            const rows = await boxOf(list, "Plan rows");
            expect([rows.x, rows.width]).toEqual([14, expected]);
            await page.goto(`${demo.address}/board?${project}`);
            const board = main(page).getByRole("region", { name: "Board" });
            for (const [lane, count] of [["In progress", 2], ["Authorized", 1], ["Proposed", 1]] as const) {
              const column = board.locator("section").filter({ has: page.getByRole("heading", { name: lane }) });
              await expect(column.locator("[data-slice]")).toHaveCount(count);
            }
            const lanes = await boxOf(board, "Board lanes");
            expect([lanes.x, lanes.width]).toEqual([14, expected]);
          }
        }
      } else {
        await page.goto(`${demo.address}/list?${project}`);
        const headingLink = main(page).getByRole("link", { name: "Offline maps", exact: true });
        expect((await boxOf(headingLink, "Phone plan link")).height).toBeGreaterThanOrEqual(44);
      }
      await page.goto(`${demo.address}/plan?${project}`);
      const headings = main(page).getByRole("heading", { level: 3 });
      await expect(headings.filter({ hasText: "Cache the walking route" })).toHaveCount(1);
      await expect(main(page).getByText(/Store the route and nearby map tiles/)).toBeVisible();
    } finally {
      await page.close();
      await demo.stop();
    }
  });
}

served("graph evidence stays inside a two-line card at comparison widths", async ({ page, startDemo }, info) => {
  served.skip(info.project.name !== "desktop", "The comparison widths use the desktop workspace.");
  const demo = await startDemo({ receiverDemo: "restore-seven" });
  const title = "Download detailed trail geometry and cached elevation maps for the entire walking route";
  editProject(demo, atlas, project => ({
    slices: project.slices.map(slice => slice.id === "Aa" ? { ...slice, title } : slice),
  }));
  const mixed: CheckSummary = { project: atlas, ref: "offline-maps/Aa", source: "source", stale: true, incomplete: true,
    outcomes: { failed: 1, pending: 2, passed: 9, cancelled: 1, skipped: 2, unknown: 1 } };
  const detail: CheckView = { repository: "example/atlas", number: 104, source: mixed.source, stale: mixed.stale, result: {
    head: "a".repeat(40), readAt: Date.UTC(2026, 11, 19, 18, 30), incomplete: mixed.incomplete,
    jobs: outcomes.flatMap(outcome => Array.from({ length: mixed.outcomes?.[outcome] ?? 0 }, (_, index) => ({
      name: `${outcome} check ${String(index + 1)}`, outcome, kind: "check" as const, at: null, duration: null,
    }))).map((job, index) => ({ ...job, id: index + 1 })),
  } };
  try {
    await page.route("**" + CHECKS_PATH, route => route.fulfill({ json: route.request().method() === "GET" ? [mixed] : detail }));
    await page.goto(demo.address + "/demo");
    await expect(main(page).getByRole("link", { name: /Offline maps/ })).toBeVisible();
    await page.goto(`${demo.address}/graph?project=${atlas}&plan=offline-maps&slice=offline-maps%2FAa`);
    const card = node(page, "Aa");
    const heading = card.getByText(title, { exact: true });
    const badge = card.getByText(/CI · 1 failed · 2 pending · 9 passed · 1 cancelled · 2 skipped · 1 unknown · stale · partial · source read/);
    const child = card.getByText("1+ sub", { exact: true });
    const next = node(page, "5");
    const edge = graph(page).locator('[data-edge="offline-maps/Aa offline-maps/7"] path').first();
    const lines = edge.locator("../..");
    await expect(rail(page).getByRole("region", { name: "GitHub checks" })).toContainText("Stale · Incomplete · Source read");
    for (const [width, height] of [[1280, 800], [1425, 900], [2000, 739]] as const) {
      await page.setViewportSize({ width, height });
      await expect(heading).toBeVisible();
      await expect(badge).toBeVisible();
      await expect(child).toBeVisible();
      await page.evaluate("document.fonts.ready.then(() => undefined)");
      const lineHeight = await page.evaluate<number>(
        `parseFloat(getComputedStyle(document.querySelector('[data-slice="offline-maps/Aa"] .line-clamp-2')).lineHeight)`);
      expect(Math.round((await boxOf(heading, "Two-line graph title")).height / lineHeight)).toBe(2);
      const bounds = await boxOf(card, "Card with two-line title and mixed evidence");
      for (const evidence of [badge, child]) {
        const box = await boxOf(evidence, "Graph card evidence");
        expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height);
        expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
      }
      expect((await boxOf(next, "Next graph card")).y).toBeGreaterThan(bounds.y + bounds.height);
      await expect.poll(async () => {
        const startY = /^M[\d.]+ ([\d.]+)C/.exec(await edge.getAttribute("d") ?? "")?.[1];
        const [, , , units] = (await lines.getAttribute("viewBox") ?? "").split(" ");
        const plane = await boxOf(lines, "Graph lines");
        const start = plane.y + Number(startY) / Number(units) * plane.height;
        return Math.abs(start - (bounds.y + bounds.height / 2));
      }).toBeLessThan(1);
      await page.screenshot({ path: info.outputPath(`mixed-graph-${String(width)}.png`), animations: "disabled" });
    }
  } finally {
    await page.close();
  }
});

const local = mergeTests(served, checked).extend({
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await expect(main(page).getByRole("heading", { level: 1 })).toBeAttached();
    await use(page);
  },
});

local.use({ scenario: "restore-hundred" });

local("a dense local plan scrolls to the final slice and keeps it inspectable", async ({ page, demo }) => {
  await page.goto(`${demo.address}/list?project=${atlas}&plan=offline-maps.md`);
  const final = main(page).locator('[data-slice="offline-maps/100"]');
  const first = main(page).locator('[data-slice="offline-maps/6"]');
  await expect(final).toBeAttached();
  expect((await boxOf(first, "First measured row")).height).toBe((await boxOf(final, "Last measured row")).height);
  await final.click();
  await expect(main(page).getByRole("heading", { name: "Check trail segment 100" }).or(
    page.getByRole("dialog").getByRole("heading", { name: "Check trail segment 100" }),
  )).toBeInViewport();
  await expectSound(page, "dense plan");
});
