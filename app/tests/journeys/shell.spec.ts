import { expect, mergeTests, type Page } from "@playwright/test";

import { type DemoFile, readDemo } from "../../build/demo.ts";
import { PARENTS } from "../../client/frame/links.ts";
import { connection, opened, test as served } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";

/** Each test starts signed in to a server of its own. */
const test = mergeTests(served, checked).extend({
  baseURL: async ({ installation }, use) => { await use(new URL(await installation.link()).origin); },
  page: async ({ page, installation }, use) => {
    await page.goto(await installation.link());
    await opened(page);
    await use(page);
  },
});
const LONG_NAME = "Customer identity and access management for every regional storefront";
const PHONE_TABS = ["Needs you 4", "Running 7", "Plans", "Quota a limit is used up"];
const VIEWS = ["Plan", "List", "Board", "Graph", "Timeline"];

const busy = await readDemo("busy");
const empty = await readDemo("empty");

async function show(page: Page, demo: DemoFile, name?: string): Promise<void> {
  const body = JSON.stringify(demo);
  await page.route("**/demo.json", (route) => route.fulfill({ contentType: "application/json", body: name === undefined ? body : body.replaceAll('"name":"Atlas"', `"name":${JSON.stringify(name)}`) }));
}

function projectId(name: string): string {
  const overview = busy.sections.find((section) => section.name === "overview");
  const id = overview?.data.projects.find((project) => project.name === name)?.id;
  if (id === undefined) throw new Error(`The demo has no project ${name}.`);
  return id;
}

const title = (page: Page) => page.getByRole("heading", { level: 1 });
/** Waits until a screen has drawn itself. "Not loading" would also be true of a page that has drawn nothing yet. */
const settled = (page: Page) => expect(title(page)).toHaveText(/^(?!Upshot$)./);
const atlas = projectId("Atlas");
const relay = projectId("Relay");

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
  await expect(page.getByRole("button", { name: /^Capacity left: Claude 12%, Codex 64%, Antigravity 0%$/ })).toBeVisible();
  for (const name of VIEWS) {
    const tab = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-current", "page");
    await expect(title(page)).toHaveText(name);
  }
});

const ADDRESSES = Object.keys(PARENTS).map((path) => `${path}?project=${atlas}`);

for (const [label, demo] of Object.entries({ "a long project name": busy, "no projects": empty })) {
  test(`every screen is accessible and fits at every width, also with larger text: ${label}`, async ({ page }, { project }) => {
    test.slow();
    await show(page, demo, LONG_NAME);
    const addresses = demo === empty ? Object.keys(PARENTS) : [...ADDRESSES, `/plan?project=${relay}&plan=hooks.md`];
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
  test(`what can be pressed while the projects load is still there afterwards: ${path}`, async ({ page }) => {
    const answer = Promise.withResolvers<null>();
    await page.route("**/demo.json", async (route) => {
      await answer.promise;
      await route.continue();
    });
    await page.goto(path);
    await expect(page.getByText("Loading your projects")).toBeVisible();
    await page.evaluate("window.early = [...document.querySelectorAll('a, button')]");
    answer.resolve(null);
    await settled(page);
    expect(await page.evaluate("window.early.filter((one) => !one.isConnected).map((one) => one.textContent || one.ariaLabel)")).toEqual([]);
  });
}

test("data that cannot be loaded says so, and can be tried again", async ({ page, problems }) => {
  await page.route("**/demo.json", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Your projects could not be loaded");
  await expect(connection(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Back" }), "nothing is behind the first screen").toBeHidden();
  await expectSound(page, "the failed state");
  await page.unroute("**/demo.json");
  await page.getByRole("button", { name: "Try again" }).click();
  await settled(page);
  await expect(page.getByRole("alert")).toBeHidden();
  expect(problems.splice(0), "the browser reports the request itself").toHaveLength(1);
});

test.describe("on a phone", () => {
  test.beforeEach(({}, { project }) => { test.skip(project.name !== "phone", "This is the phone's navigation."); });

  test("the browser's Back button follows tabs, filters and sheets", async ({ page }) => {
    await page.goto("/");
    const main = page.getByRole("navigation", { name: "Main" });
    await main.getByRole("link", { name: /^Running/ }).click();
    await page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: "Grove" }).click();
    await page.getByRole("link", { name: "Timeline" }).click();
    await expect(page).toHaveURL(`/timeline?project=${projectId("Grove")}`);
    await page.getByRole("link", { name: "Connection: Demo" }).click();
    await expect(page.getByRole("dialog", { name: "Connection" })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page).toHaveURL(`/timeline?project=${projectId("Grove")}`);
    await page.goBack();
    await expect(page).toHaveURL(`/running?project=${projectId("Grove")}`);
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
    await expect(page.getByText(/^Version 4\.0\.0\S*, build [0-9a-f]{12}$/)).toBeVisible();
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
    await page.getByRole("link", { name: "Atlas" }).click();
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
    const order = [
      button("Skip to the content"), link(/^Upshot/), button("Project Atlas"), button("Plan All plans"), ...VIEWS.map(link),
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
      for (const width of [1440, 1250, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await height(), String(width)).toBeLessThan(50);
      }
    }
    await page.setViewportSize({ width: 800, height: 800 });
    expect(await height()).toBeGreaterThan(60);
    await expectSound(page, "a wrapped bar");
  });
});
