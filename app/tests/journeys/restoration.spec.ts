import assert from "node:assert/strict";

import { expect, mergeTests, test as receiver, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { BUILD } from "./built-server.ts";
import { boxOf, expectSound, test as checked } from "./checks.ts";
import { test as served } from "./demo-site.ts";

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
