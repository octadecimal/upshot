import assert from "node:assert/strict";
import { expect, mergeTests } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import type { HubPlan } from "../../shared/hub.ts";
import { isHubSection } from "../../shared/sections.ts";
import { planNamed, slice } from "../unit/plans-fixture.ts";
import { opened } from "./built-server.ts";
import { expectSound, test as checked } from "./checks.ts";
import { serveBrowser, test as served } from "./demo-site.ts";

const test = mergeTests(served, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
test.use({ launchOptions: serveBrowser, scenario: "combined" });

const harbor = idOf(0xa4);
const NAME = "wide-rollout.md";
const TITLE = "A wide rollout with many slices";
const HUB = `/hub?project=${harbor}`;
const OPEN = `${HUB}&plan=${NAME}`;

const pr = (number: number, url: string | null = `https://github.com/octadecimal/example/pull/${String(number)}`) => ({ number, url });

/** 33 slices: eleven that start at once, and two waves of eleven behind them. */
function rollout() {
  return Array.from({ length: 33 }, (_, index) => {
    const number = index + 1;
    const after = number <= 11 ? [] : [`wide-rollout/${String(number - 11)}`];
    const title = `Roll out the bounded read-only adapter number ${String(number)}`;
    if (number === 1) return slice("wide-rollout/1", "merged", after, { title, prs: [pr(401)] });
    if (number === 2) return slice("wide-rollout/2", "merged", after, { title, prs: [pr(402, null), pr(403), pr(404, "https://example.com/pull/404")] });
    if (number === 3) return slice("wide-rollout/3", "merged", after, { title, prs: [pr(405, null)] });
    if (number === 12) return slice("wide-rollout/12", "proposed", [...after, "platform-migration/10"], { title });
    return slice(`wide-rollout/${String(number)}`, number > 22 ? "proposed" : "authorized", after, { title });
  });
}

test("a plan opens in place into waves, with pull requests, and Back closes it", async ({ page, demo }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
  const section = demo.data.sections.get(`hub:${harbor}`);
  assert.ok(section && isHubSection(section) && section.data.status === "available");
  const hub = section.data;
  const plan: HubPlan = { ...planNamed(NAME, TITLE), firstSeenAt: "2026-12-23T13:00:00.000Z", unreadableSlices: 0 };
  const slices = rollout();
  const show = (changes: Partial<HubPlan> = {}, more = slices) => {
    demo.data.sections.set({ name: `hub:${harbor}`, data: { ...hub, plans: [{ ...plan, ...changes }, ...hub.plans], slices: [...hub.slices, ...more] } });
  };
  show();

  await page.setViewportSize({ width: 728, height: 900 });
  await page.goto(HUB);
  const title = page.getByRole("link", { name: TITLE });
  await expect(title).toHaveAttribute("aria-expanded", "false");
  await title.click();
  await expect(page).toHaveURL(OPEN);
  await expect(title).toHaveAttribute("aria-expanded", "true");

  // Three waves of eleven, with every slice's id, title and state.
  for (const wave of [1, 2, 3]) await expect(page.getByRole("list", { name: `Wave ${String(wave)}` }).locator("[data-slice]")).toHaveCount(11);
  const cell = (number: number) => page.locator(`[data-slice="wide-rollout/${String(number)}"]`);
  await expect(cell(1)).toContainText("merged");
  await expect(page.getByText(/does not say what is authorized, running or next/)).toHaveCount(1);

  // Only a verified GitHub address is a link. The others stay as plain numbers, in the plan's order.
  await expect(cell(1).getByRole("link", { name: "#401" })).toHaveAttribute("href", "https://github.com/octadecimal/example/pull/401");
  await expect(cell(2)).toContainText(/#402\s*#403\s*#404/);
  await expect(cell(2).getByRole("link", { name: /^#/ })).toHaveText(["#403"]);
  await expect(cell(3)).toContainText("#405");
  await expect(cell(3).getByRole("link", { name: "#405" })).toHaveCount(0);
  await expect(cell(4)).toContainText("No pull request named");
  await expect(cell(12)).toContainText("Also waits for platform-migration/10");

  // 33 slices fit at 728 px without scrolling sideways.
  await expectSound(page, "hub waves at 728px");
  await testInfo.attach("hub-waves-33-728.png", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await page.emulateMedia({ colorScheme: "light" });
  await expectSound(page, "hub waves at 728px (light)");
  await page.emulateMedia({ colorScheme: "dark" });

  // A slice of a real plan arrives at its heading in that plan.
  await page.goto(`${HUB}&plan=platform-migration.md`);
  await page.locator('[data-slice="platform-migration/10"]').getByRole("link", { name: "10 Legacy adapter removal" }).click();
  await expect(page.getByRole("heading", { name: /Legacy adapter removal/ })).toBeInViewport();
  await page.goto(OPEN);

  // A slice opens in its plan, and Back returns to the open grid.
  await cell(4).getByRole("link", { name: /Roll out/ }).click();
  await expect(page).toHaveURL(`/plan?project=${harbor}&plan=${NAME}&slice=wide-rollout%2F4`);
  await page.goBack();
  await expect(page).toHaveURL(OPEN);
  await expect(cell(4)).toBeVisible();

  // Closing what was opened here goes back, so Back does not open it again.
  await page.goto(HUB);
  await title.click();
  await expect(page).toHaveURL(OPEN);
  await title.click();
  await expect(page).toHaveURL(HUB);
  await expect(cell(4)).toHaveCount(0);
  await page.goForward();
  await expect(cell(4)).toBeVisible();

  // Moving to another open plan keeps one step back to the closed Hub.
  await page.getByRole("link", { name: "Empty backlog placeholder" }).click();
  await expect(page.getByText("This plan has no slices.")).toBeVisible();
  await expect(cell(4)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(HUB);
  await expect(title).toHaveAttribute("aria-expanded", "false");

  // Cycles and unreadable slices are named. A plan opened by its address closes without leaving the Hub.
  show({ unreadableSlices: 2 }, [slice("wide-rollout/1", "proposed", ["wide-rollout/2"]), slice("wide-rollout/2", "proposed", ["wide-rollout/1"])]);
  await page.goto(OPEN);
  await expect(page.getByRole("heading", { name: "Some slices wait on each other" })).toBeVisible();
  await expect(page.getByText("wide-rollout/1, wide-rollout/2 wait on each other.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "This grid is incomplete" })).toBeVisible();
  await expect(page.getByText("2 slices of this plan could not be read.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Slices" }).locator("[data-slice]")).toHaveCount(2);
  await expectSound(page, "hub waves with the unreadable and cycle notices");
  await title.click();
  await expect(page).toHaveURL(HUB);
});
