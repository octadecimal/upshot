import assert from "node:assert/strict";
import { expect, mergeTests } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { isHubSection } from "../../shared/sections.ts";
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
test.use({ launchOptions: serveBrowser });

const harbor = idOf(0xa4);
const atlas = idOf(0xa1);
const grove = idOf(0xa2);

test.describe("Hub fixture cases in default combined demo", () => {
  test.use({ scenario: "combined" });

  test("exposes Harbor with all plan cases, worktree-only fallback, Back, keyboard, and captures @smoke", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The Hub opens on desktop widths.");
    const hubTab = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Hub" });
    await expect(hubTab).toBeVisible();
    await hubTab.click();
    await expect(page).toHaveURL("/hub");

    // Without a project, Hub asks which project to open.
    await expect(page.getByRole("heading", { name: "Choose a project" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "Harbor" }).click();
    await expect(page).toHaveURL(`/hub?project=${harbor}`);

    // Header shows branch and commit as last fetched, excluding replaced plan open slices from the total.
    await expect(page.getByRole("heading", { level: 2, name: "Harbor" })).toBeVisible();
    await expect(page.getByText(/7 plans · at least 11 slices still open · main @ [0-9a-f]{7} · as last fetched/)).toBeVisible();

    // All seven fixture cases render honestly, with visible Plan type label.
    await expect(page.getByText("2 left open in a replaced plan")).toBeVisible();
    await expect(page.getByText("No slices")).toBeVisible();
    await expect(page.getByText("at least 1 still open")).toBeVisible();
    await expect(page.getByRole("region", { name: "Start date unknown" })).toContainText("Early architecture notes");
    await expect(page.locator("[data-plan]").first()).toContainText("Plan");

    // Worktree-only plan: the default-branch plan shows "This plan is not here", while the worktree link opens the draft.
    await page.getByRole("link", { name: "Early architecture notes" }).click();
    await expect(page).toHaveURL(`/hub?project=${harbor}&plan=early-notes.md`);
    await page.getByRole("link", { name: "Read the plan" }).click();
    await expect(page.getByRole("heading", { name: "This plan is not here" })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`/hub?project=${harbor}&plan=early-notes.md`);
    await page.goBack();
    await expect(page).toHaveURL(`/hub?project=${harbor}`);
    await page.getByRole("link", { name: "early-notes-draft" }).click();
    await expect(page).toHaveURL(new RegExp(`/plan\\?project=${harbor}&plan=early-notes\\.md&worktree=`));
    await expect(page.getByRole("heading", { level: 1, name: "Early architecture notes" })).toBeVisible();

    // A deep link opens and highlights the selected plan.
    await page.goto(`/hub?project=${harbor}&plan=legacy-sync.md`);
    await expect(page.getByRole("link", { name: "Legacy polling sync" })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("link", { name: "Legacy polling sync" })).toHaveAttribute("aria-expanded", "true");

    // The keyboard moves to another plan, and Back from its text returns to the open plan.
    const platform = page.locator('[data-plan="platform-migration.md"]').getByRole("link", { name: "Platform migration and modular runtime boundaries across workspaces" });
    await platform.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/hub?project=${harbor}&plan=platform-migration.md`);
    await page.getByRole("link", { name: "Read the plan" }).click();
    await expect(page).toHaveURL(`/plan?project=${harbor}&plan=platform-migration.md`);
    await page.goBack();
    await expect(page).toHaveURL(`/hub?project=${harbor}&plan=platform-migration.md`);
    await expect(platform).toHaveAttribute("aria-expanded", "true");

    // Worktree version opens in Plan.
    await page.getByRole("link", { name: "hub-modular-draft" }).click();
    await expect(page).toHaveURL(new RegExp(`/plan\\?project=${harbor}&plan=platform-migration\\.md&worktree=`));

    // Dependency reach details show direct cross-plan counts, links, and coverage/plain-text exclusions.
    await page.goto(`/hub?project=${harbor}`);
    const initialRow = page.locator("[data-plan='initial-release.md']");
    await expect(initialRow).toContainText("Relied on by at least 3 slices in at least 3 plans, at least 2 still open");
    await initialRow.locator("summary").click();
    // A slice of a replaced plan is listed and not counted as open, so its plan is marked.
    const groups = initialRow.locator("details li");
    await expect(groups.filter({ hasText: "Legacy polling sync" })).toContainText("Replaced");
    await expect(groups.filter({ hasText: "Telemetry export pipeline" })).not.toContainText("Replaced");
    await expect(initialRow).toContainText("Only resolved links to a slice are counted; dependencies in plain text or missing targets are not counted.");
    await initialRow.getByRole("link", { name: "Telemetry export pipeline" }).click();
    await expect(page).toHaveURL(`/plan?project=${harbor}&plan=contradiction.md`);
    await page.goBack();
    const reachDetails = initialRow.locator("details");
    if ((await reachDetails.getAttribute("open")) === null) {
      await reachDetails.locator("summary").click();
    }
    await initialRow.getByRole("link", { name: /^6\s+Workspace boundary lint rule\s+\(in progress\)$/ }).click();
    await expect(page).toHaveURL(new RegExp(`/plan\\?project=${harbor}&plan=platform-migration\\.md&slice=platform-migration%2F6`));

    // Check accessibility and horizontal fit at 728, 1280, and 1920 px in both color schemes with details expanded, and attach captures.
    await page.goto(`/hub?project=${harbor}`);
    await page.locator("[data-plan='initial-release.md'] summary").click();
    for (const width of [728, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expectSound(page, `hub at ${String(width)}px (dark)`);
      const shot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`hub-${String(width)}.png`, { body: shot, contentType: "image/png" });
    }
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 728, height: 900 });
    await expectSound(page, "hub at 728px (light)");
  });
});

test("switching projects, removed project, and notices work on Hub", async ({ page, demo }, { project }) => {
  test.skip(project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.goto(`/hub?project=${atlas}`);
  await expect(page.getByRole("heading", { level: 2, name: "Atlas" })).toBeVisible();

  // Switching project via the Project picker keeps /hub.
  await page.getByRole("button", { name: "Project Atlas" }).click();
  await page.getByRole("link", { name: "Grove" }).click();
  await expect(page).toHaveURL(`/hub?project=${grove}`);
  await expect(page.getByRole("heading", { level: 2, name: "Grove" })).toBeVisible();

  // Stale notice.
  demo.data.sections.markStale(`hub:${grove}`, "timeout");
  await expect(page.getByRole("heading", { name: "Showing an earlier read" })).toBeVisible();
  await expect(page.getByText(/timed out/)).toBeVisible();

  // Shallow history notice.
  const groveHub = demo.data.sections.get(`hub:${grove}`);
  assert.ok(groveHub && isHubSection(groveHub) && groveHub.data.status === "available");
  const hubData = groveHub.data;
  demo.data.sections.set({ name: `hub:${grove}`, data: { ...hubData, history: "shallow" } });
  await expect(page.getByRole("heading", { name: "Some start dates are unknown" })).toBeVisible();

  // No plans notice.
  demo.data.sections.set({ name: `hub:${grove}`, data: { ...hubData, noPlans: true, plans: [], slices: [] } });
  await expect(page.getByRole("heading", { name: "This project has no plans" })).toBeVisible();

  // Unavailable plans notices (no-default-branch and unreadable).
  demo.data.sections.set({ name: `hub:${grove}`, data: { id: grove, name: "Grove", status: "unavailable", reason: "no-default-branch" } });
  await expect(page.getByRole("heading", { name: "Plans unavailable" })).toBeVisible();
  await expect(page.getByText(/local-only repositories require main or master/)).toBeVisible();

  demo.data.sections.set({ name: `hub:${grove}`, data: { id: grove, name: "Grove", status: "unavailable", reason: "unreadable" } });
  await expect(page.getByText(/commit or planning index could not be read/)).toBeVisible();

  // The registered folder is missing. The command names the project by its ID, and no path.
  demo.data.sections.set({ name: `hub:${grove}`, data: { id: grove, name: "Grove", status: "unavailable", reason: "missing-folder" } });
  await expect(page.getByRole("heading", { name: "Folder missing" })).toBeVisible();
  await expect(page.getByText(`upshot dashboard move ${grove} NEW_FOLDER`)).toBeVisible();

  // Removed project shows the standard missing-project message.
  await page.goto(`/hub?project=${"0".repeat(64)}`);
  await expect(page.getByRole("heading", { name: "This project is not on the dashboard" })).toBeVisible();
});

served("connectivity notices distinguish unreachable, offline reload, and routine reconnect", async ({ page, demo }, { project }) => {
  test.skip(project.name !== "desktop", "The Hub opens on desktop widths.");
  await page.goto(demo.link());
  await opened(page);
  await page.goto(`${demo.address}/hub?project=${atlas}`);
  await expect(page.getByRole("heading", { level: 2, name: "Atlas" })).toBeVisible();
  await expect.poll(() => page.evaluate("localStorage.getItem('upshot.last-data') !== null"), { timeout: 10_000 }).toBe(true);

  // Offline reload with saved overview (and no saved hub section) shows a clear unreachable notice instead of infinite loading.
  await page.route("**/api/events", (route) => route.abort("failed"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Can't reach the PC" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Loading this project")).toHaveCount(0);

  // Reconnect cleanly, then verify disconnect on a loaded Hub shows "Can't reach Upshot".
  await page.unroute("**/api/events");
  await expect(page.getByRole("heading", { level: 2, name: "Atlas" })).toBeVisible({ timeout: 15_000 });

  await demo.stop();
  await expect(page.getByRole("heading", { name: "Can't reach Upshot" })).toBeVisible({ timeout: 40_000 });
});

test("narrow PC window shows the PC-only message and links to Plans", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "Tests PC narrow viewport.");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`/hub?project=${atlas}`);
  await expect(page.getByRole("heading", { name: "Open the Hub on your PC" })).toBeVisible();
  await expect(page.getByText("The Hub opens on the PC in a wider window.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Plans" })).toHaveAttribute("href", `/plans?project=${atlas}`);
});

served("paired device shows no Hub tab at wide width and reads only its own part of the Hub", async ({ page, startDemo, context }, { project }) => {
  test.skip(project.name !== "desktop", "Tests wide viewport on a paired device.");
  const paired = await startDemo({ listener: "phone" });
  const pc = await context.newPage();
  await pc.setViewportSize({ width: 1280, height: 800 });
  await pc.goto(paired.link());
  await opened(pc);
  await pc.goto(new URL("/settings?section=devices", paired.link()).href);
  await pc.getByRole("button", { name: "Pair a device" }).click();
  const code = (await pc.getByLabel("One-time code").innerText()).replaceAll(" ", "");
  await pc.close();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(paired.address);
  await page.getByLabel("Pairing code").fill(code);
  await page.getByLabel("Name for this phone").fill("Tablet");
  await page.getByRole("button", { name: "Pair", exact: true }).click();
  await opened(page);
  await expect(page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Hub" })).toHaveCount(0);
  await page.goto(`${paired.address}/hub?project=${atlas}`);
  await expect(page.getByText("T3 threads show only on your PC, so none are listed or counted here.")).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Open the Hub on your PC" })).toHaveCount(0);
});

test("receiver shows no Hub tab, treats /hub as an unknown address, and ProjectPicker recovers to /plans", async ({ page, startDemo }, { project }) => {
  test.skip(project.name !== "desktop", "Tests receiver desktop bar and unknown route.");
  const receiver = await startDemo({ receiverDemo: "live" });
  await page.goto(receiver.address + "/demo");
  await expect(page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Hub" })).toHaveCount(0);
  await page.goto(receiver.address + `/hub?project=${idOf(0xb1)}`);
  await expect(page.getByRole("heading", { name: "There is nothing at this address" })).toBeVisible();
  await page.getByRole("button", { name: "Project Atlas" }).click();
  await expect(page.getByRole("link", { name: "Mosaic" })).toHaveAttribute("href", `/plans?project=${idOf(0xb2)}`);
});
