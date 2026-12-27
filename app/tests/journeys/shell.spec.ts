import { expect, mergeTests, type Page } from "@playwright/test";

import { PARENTS } from "../../client/frame/links.ts";
import { idOf } from "../../demo/project.ts";
import { readBuildInfo } from "../../server/build-info/index.ts";
import { BUILD, connection, opened } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
import { editProject, rename, setReady, test as served } from "./demo-site.ts";

/** Each test starts signed in to a server of its own, over the demo's data. */
const test = mergeTests(served, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
const LONG_NAME = "Customer identity and access management for every regional storefront";
const PHONE_TABS = ["Needs you 4", "Running 7", "Plans", "Quota a limit is used up"];
const VIEWS = ["Plan", "List", "Board", "Graph", "Timeline", "Hub"];

const atlas = idOf(0xa1);
const grove = idOf(0xa2);
const relay = idOf(0xa3);

const title = (page: Page) => page.getByRole("heading", { level: 1 });
/** Waits until a screen has drawn itself. "Not loading" would also be true of a page that has drawn nothing yet. */
const settled = (page: Page) => expect(title(page)).toHaveText(/^(?!Upshot$)./);

test("Plan opens the selected slice from All plans and Back restores Graph @smoke", async ({ page }, { project }) => {
  test.skip(project.name !== "desktop", "The desktop view tabs carry the selection.");
  await page.goto(`/timeline?project=${atlas}&slice=sync%2F3`);
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Views" });
  for (const view of ["Board", "List", "Graph"]) await tabs.getByRole("link", { name: view }).click();
  const graph = page.url();
  expect(new URL(graph).searchParams.get("plan")).toBeNull();
  expect(new URL(graph).searchParams.get("slice")).toBe("sync/3");

  await tabs.getByRole("link", { name: "Plan" }).click();
  await expect(page).toHaveURL(`/plan?project=${atlas}&plan=sync.md&slice=sync%2F3`);
  const heading = page.getByRole("heading", { name: /slice 3/i });
  await expect(heading).toBeFocused();
  expect((await boxOf(heading, "the focused slice heading")).y).toBeGreaterThanOrEqual((await boxOf(page.getByRole("banner"), "the bar")).height);
  await page.goBack();
  await expect(page).toHaveURL(graph);
  await page.goto(`/plan?of=${atlas}&slice=sync%2F3`);
  await expect(page).toHaveURL(`/plan?project=${atlas}&plan=sync.md&slice=sync%2F3`);
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto(`/list?project=${atlas}`);
  const lastSlice = page.locator('main [data-slice="sync/5"]');
  await lastSlice.focus();
  await page.evaluate("document.activeElement?.scrollIntoView({ block: 'start' })");
  await expect(lastSlice).toBeFocused();
  expect((await boxOf(lastSlice, "the focused list row")).y).toBeGreaterThanOrEqual((await boxOf(page.getByRole("banner"), "the bar")).height);
});

test("the Plan tab asks which project owns an ambiguous slice", async ({ page, demo }) => {
  const atlasSection = demo.data.sections.get(`project:${atlas}`);
  if (!atlasSection || !("state" in atlasSection.data) || atlasSection.data.state !== "available") throw new Error("The demo has no Atlas plans.");
  const { slices, planVersions } = atlasSection.data;
  // The saved data has one owner. Hold the live stream until the bookmark opens on that copy.
  await expect.poll(() => page.evaluate("localStorage.getItem('upshot.last-data') !== null"), { timeout: 10_000 }).toBe(true);
  const ready = Promise.withResolvers<undefined>();
  await page.route("**/api/events", async route => { await ready.promise; await route.continue(); });
  const bookmark = "/plan?slice=sync%2F3";
  try {
    await page.goto(bookmark);
    await expect(page.getByRole("main").getByRole("status")).toHaveText("Checking which project owns this slice");
    await expect(page).toHaveURL(bookmark);
    editProject(demo, relay, project => ({
      slices: [...project.slices, ...slices.filter(row => row.ref === "sync/3")],
      planVersions: [...project.planVersions, ...planVersions.filter(row => row.plan === "sync.md" && row.source.kind === "default")],
    }));
  } finally { ready.resolve(undefined); }
  await expect(page.getByRole("heading", { name: "Choose the project for this slice" })).toBeVisible();
  await expect(page).toHaveURL(bookmark);
  await expect(page.getByRole("link", { name: /^Atlas · Offline sync/ })).toHaveAttribute("href", `/plan?project=${atlas}&plan=sync.md&slice=sync%2F3`);
  await expect(page.getByRole("link", { name: /^Relay · Offline sync/ })).toHaveAttribute("href", `/plan?project=${relay}&plan=sync.md&slice=sync%2F3`);
});

test("the shell opens on the demo data and leads to its screens @smoke", async ({ page }, { project }) => {
  await page.goto("/");
  if (project.name === "phone") {
    await expect(page).toHaveURL(/\/needs-you$/);
    await expect(title(page)).toHaveText("4 things need you");
    const tabs = page.getByRole("navigation", { name: "Main" }).getByRole("link");
    for (const [index, name] of PHONE_TABS.entries()) {
      await expect(tabs.nth(index)).toHaveAccessibleName(name);
      await tabs.nth(index).click();
      await expect(tabs.nth(index)).toHaveAttribute("aria-current", "page");
    }
    await expect(title(page)).toHaveText("Quota");
    return;
  }
  await expect(page).toHaveURL(/\/plans$/);
  await expect(page.getByRole("link", { name: "4 need you" })).toBeVisible();
  await expect(page.getByRole("button", { name: "7 running" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Capacity left: Claude All models 41%;/ })).toBeVisible();
  for (const name of VIEWS) {
    const tab = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-current", "page");
    await expect(title(page)).toHaveText(name);
  }
});

const ADDRESSES = Object.keys(PARENTS).map((path) => `${path}?project=${atlas}`);

for (const [label, scenario] of [["a long project name", "busy"], ["no projects", "empty"]] as const) {
  test.describe(label, () => {
    test.use({ scenario });
    test("every screen is accessible and fits at every width, also with larger text", async ({ page, demo }, { project }) => {
      test.slow();
      rename(demo, "Atlas", LONG_NAME);
      const addresses = scenario === "empty" ? Object.keys(PARENTS) : [...ADDRESSES, `/plan?project=${relay}&plan=hooks.md`];
      for (const address of addresses) {
        await page.goto(address);
        await settled(page);
        for (const width of WIDTHS[project.name] ?? []) {
          await page.setViewportSize({ width, height: 800 });
          await expectSound(page, `${address} at ${String(width)}`);
        }
        await enlargeText(page);
        await page.setViewportSize({ width: Math.min(...WIDTHS[project.name] ?? []), height: 800 });
        await expectSound(page, `${address} with larger text`);
      }
    });
  });
}

test("every address opens its own screen, also after a reload", async ({ page }) => {
  const titles = new Map<string, string>();
  for (const path of Object.keys(PARENTS)) {
    await page.goto(`${path}?project=${atlas}`);
    await settled(page);
    titles.set(path, await page.title());
    await page.reload();
    await expect(page).toHaveTitle(titles.get(path) ?? "");
    await expect(page).toHaveURL(`${path}?project=${atlas}`);
  }
  expect([...titles.values()].filter((name) => name.includes("Not found"))).toEqual([]);
});

test("a project that is gone and an address that never was lead back to the projects", async ({ page }) => {
  for (const [address, text] of [[`/list?project=${"0".repeat(64)}`, "This project is not on the dashboard"], ["/nowhere", "There is nothing at this address"]] as const) {
    await page.goto(address);
    await expect(page.getByRole("heading", { name: text })).toBeVisible();
    const link = page.getByRole("main").getByRole("link", { name: "All projects" });
    await link.click();
    await expect(page).toHaveURL(/\/plans$/);
    await expect(title(page), "the new screen starts at its title").toBeFocused();
    await page.goBack();
    await expect(link, "going back returns to the link that led away").toBeFocused();
  }
});

for (const path of ["/needs-you", "/question"]) {
  test(`what can be pressed while the projects load is still there afterwards: ${path}`, async ({ page, demo: { data: { sections } }, demo }) => {
    const overview = sections.get("overview");
    if (overview === undefined) throw new Error("The demo has no overview.");
    sections.remove("overview");
    setReady(demo, false);
    await page.goto(path);
    await expect(page.getByText("Loading your projects")).toBeVisible();
    await page.evaluate("window.early = [...document.querySelectorAll('a, button')]");
    sections.set(overview);
    await settled(page);
    expect(await page.evaluate("window.early.filter((one) => !one.isConnected).map((one) => one.textContent || one.ariaLabel)")).toEqual([]);
  });
}

test("projects that cannot be read say so, and show as soon as they can be", async ({ page, demo: { data: { sections } } }) => {
  const overview = sections.get("overview");
  if (overview === undefined) throw new Error("The demo has no overview.");
  sections.remove("overview");
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Your projects could not be loaded");
  await expect(connection(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Back" }), "nothing is behind the first screen").toBeHidden();
  await expectSound(page, "the failed state");
  sections.set(overview);
  await settled(page);
  await expect(page.getByRole("alert")).toBeHidden();
});

test.describe("on a phone", () => {
  test.beforeEach(({}, { project }) => { test.skip(project.name !== "phone", "This is the phone's navigation."); });

  test("the browser's Back button follows tabs, filters and sheets", async ({ page }) => {
    await page.goto("/");
    const main = page.getByRole("navigation", { name: "Main" });
    await main.getByRole("link", { name: /^Running/ }).click();
    await page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: "Grove" }).click();
    await page.getByRole("link", { name: "Timeline" }).click();
    await expect(page).toHaveURL(`/timeline?project=${grove}`);
    await page.getByRole("link", { name: "Connection: Demo" }).click();
    await expect(page.getByRole("dialog", { name: "Connection" })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page).toHaveURL(`/timeline?project=${grove}`);
    await page.goBack();
    await expect(page).toHaveURL(`/running?project=${grove}`);
    await page.goBack();
    await expect(page).toHaveURL("/running");
    await page.goBack();
    await expect(page).toHaveURL("/needs-you");
  });

  test("Escape closes a sheet and gives the focus back, and leaves the screen where it was", async ({ page }) => {
    await page.goto("/needs-you");
    await page.getByRole("link", { name: "Plans" }).click();
    const opener = page.getByRole("link", { name: "Connection: Demo" });
    await opener.click();
    await expect(page.getByRole("dialog", { name: "Connection" })).toBeVisible();
    const { version, build } = readBuildInfo(BUILD);
    await expect(page.getByText(`Version ${version}, build ${build}`, { exact: true })).toBeVisible();
    await expectSound(page, "the connection sheet");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(page).toHaveURL("/plans");

    // Going back takes a moment, so a second press can come before the sheet is gone.
    await opener.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.evaluate("const close = document.querySelector('dialog [aria-label=Close]'); close.click(); close.click();");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page).toHaveURL("/plans");
  });

  test("a sheet in a copied address opens, and closes to its screen", async ({ page }) => {
    await page.goto(`/plans?project=${atlas}&sheet=connection`);
    await page.getByRole("dialog", { name: "Connection" }).getByRole("button", { name: "Close" }).click();
    await expect(page).toHaveURL(`/plans?project=${atlas}`);
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("Back on a screen that was opened by its address leads to the tab that it belongs to", async ({ page }) => {
    await page.goto(`/question?project=${atlas}&question=one`);
    await settled(page);
    await expect(page.getByRole("navigation", { name: "Main" }), "the tabs make room for the reply").toBeHidden();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(`/needs-you?project=${atlas}`);
    await expect(title(page)).toHaveText("2 things need you");
    await expect(title(page)).toBeFocused();
  });

  test("every control is big enough for a finger", async ({ page }) => {
    for (const path of ["/needs-you", "/timeline", "/question", "/plans?sheet=connection"]) {
      await page.goto(path);
      await settled(page);
      for (const control of await page.locator("a:visible, button:visible").all()) {
        const name = `${path}: ${await control.innerText()}`;
        const { width, height } = await boxOf(control, name);
        expect(Math.min(width, height), name).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

test.describe("on a wide page", () => {
  test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "This is the desktop's bar."); });

  test("the project and plan in the bar keep the tab, and the tabs keep the project and plan", async ({ page }) => {
    await page.goto("/plans");
    await page.getByRole("button", { name: "Project All projects" }).click();
    await page.getByRole("group", { name: "Choose a project" }).getByRole("link", { name: "Atlas" }).click();
    await expect(page).toHaveURL(`/timeline?project=${atlas}`);
    await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board" }).click();
    await page.getByRole("button", { name: "Plan All plans" }).click();
    await page.getByRole("link", { name: "Offline sync" }).first().click();
    await expect(page).toHaveURL(new RegExp(`/board\\?project=${atlas}&plan=sync\\.md`));
    await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Plan" }).click();
    await expect(title(page)).toHaveText("Offline sync and conflict handling");

    await page.getByRole("button", { name: "Project Atlas" }).click();
    await page.getByRole("link", { name: "Relay" }).click();
    await expect(page, "another project does not have the same plan").toHaveURL(`/plan?project=${relay}`);
    await page.goBack();
    await expect(page.getByRole("button", { name: "Project Atlas" })).toBeVisible();
  });

  test("the keyboard goes through the bar in the order that it reads, and can skip it", async ({ page }) => {
    await page.goto(`/list?project=${atlas}`);
    await expect(page.getByRole("button", { name: "7 running" })).toBeVisible();
    const link = (name: string | RegExp) => page.getByRole("link", { name, exact: true });
    const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
    const brand = link(/^Upshot/);
    const logo = brand.locator("svg[aria-hidden=true]");
    await expect(logo).toBeVisible();
    await expect(logo).toHaveCSS("width", "17px");
    await expect(logo).toHaveCSS("height", "17px");
    await expect(logo).toHaveCSS("flex-shrink", "0");
    const order = [
      button("Skip to the content"), brand, button("Project Atlas"), button("Plan All plans 3 open"), ...VIEWS.map(link),
      link("4 need you"), button("7 running"), button(/^Capacity left/), button("Connection: Demo"), link("Insights"), link("Settings"),
    ];
    for (const control of order) {
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
    }
    await page.getByRole("button", { name: "Skip to the content" }).focus();
    await page.keyboard.press("Enter");
    await expect(title(page)).toBeFocused();
  });

  test("each part of the bar that opens shows its panel under it, and Escape closes it", async ({ page }) => {
    await page.goto(`/list?project=${atlas}`);
    await settled(page);
    for (const width of WIDTHS["desktop"] ?? []) {
      await page.setViewportSize({ width, height: 800 });
      for (const [button, name] of [[/^Project /, "Choose a project"], [/^Plan /, "Choose a plan"], [/running$/, "Running tasks"], [/^Capacity left/, "Capacity"], [/^Connection/, "Connection"]] as const) {
        const opener = page.getByRole("button", { name: button });
        await opener.click();
        await expect(page.getByRole("group", { name })).toBeInViewport({ ratio: 1 });
        await expectSound(page, `${name} at ${String(width)}`);
        await page.keyboard.press("Escape");
        await expect(opener).toBeFocused();
        await expect(page.getByRole("group", { name })).toBeHidden();
      }
    }
  });

  test("the bar is one line where the design shows one, and wraps rather than overflows", async ({ page }) => {
    await page.goto(`/board?project=${relay}&plan=hooks.md`);
    await expect(page.getByRole("button", { name: "7 running" })).toBeVisible();
    const height = async () => (await boxOf(page.getByRole("banner"), "the bar")).height;
    // Linux has wider system fonts, so the same words need more room there.
    if (process.platform === "win32") {
      for (const width of [1440, 1250, 1180]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await height(), String(width)).toBeLessThan(50);
      }
      await page.setViewportSize({ width: 1100, height: 800 });
      expect(await page.evaluate<number>("document.documentElement.scrollWidth - document.documentElement.clientWidth")).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 800, height: 800 });
    expect(await height()).toBeGreaterThan(60);
    await expectSound(page, "a wrapped bar");
  });
});
