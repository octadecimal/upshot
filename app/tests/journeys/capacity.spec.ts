import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

import { saveCapacity } from "../../../tools/dashboard/capacity-store.mjs";
import type { QuotaPool, QuotaReader, QuotaSection, QuotaWindow } from "../../shared/quota.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened, test as built } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, WIDTHS } from "./checks.ts";
import { serveBrowser, openDemoPage, test as served, watched as test } from "./demo-site.ts";

test.use({ launchOptions: serveBrowser });

async function openQuota(page: Page, demo: DemoServer): Promise<void> {
  await openDemoPage(page, demo);
  await opened(page);
  await page.goto(`${demo.address}/quota`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quota");
}

/** A provider's card. */
const card = (page: Page, provider: string) => page.getByRole("main").locator("section").filter({ has: page.getByRole("heading", { level: 2, name: provider, exact: true }) });

function setQuota({ data: { sections } }: DemoServer, data: Partial<QuotaSection>): void {
  sections.set({ name: "quota", data: { coverage: "available", pools: [], ...data } });
}

function windowOf({ data }: DemoServer, window: string, remaining: number | null, change: Partial<QuotaWindow> = {}): QuotaWindow {
  const at = (minutes: number) => new Date(data.now() + minutes * 60_000).toISOString();
  return { window, remaining, reserved: null, available: remaining, unit: "percent", observedAt: at(-4), resetAt: at(125), stale: false, ...change };
}

const poolOf = (provider: QuotaPool["provider"], name: string, ...windows: QuotaWindow[]): QuotaPool => ({ id: `${provider}-${name}`, provider, name, subscription: null, windows });
const readerOf = (provider: QuotaReader["provider"], change: Partial<QuotaReader> = {}): QuotaReader => ({ provider, state: "on", problem: null, needs: null, triedAt: null, readAt: null, ...change });

test("each provider shows what is left of every limit, and a pool that cannot run says why @smoke", async ({ page, demo }) => {
  await openQuota(page, demo);
  await expect(page.getByRole("main")).toContainText("Antigravity Group A: Pro models can't run tasks. Lowest usable: Claude Opus only at 12%.");
  const claude = card(page, "Claude");
  await expect(claude.getByRole("listitem")).toHaveText([/^Session78% leftResets in 2h 10m \(\d\d:\d\d\)$/, /^Week41% leftResets in 2d 8h \(\w{3} \d+ \w{3}, \d\d:\d\d\)$/, /^Week12% leftResets in 2d 8h/]);
  await expect(claude.getByText("Low", { exact: true })).toHaveCount(1);
  const antigravity = card(page, "Antigravity");
  await expect(antigravity).toContainText("Can't run");
  await expect(antigravity).toContainText("The session has room, but the week is used up. This pool can't run tasks until the week resets in 1d 6h.");
  await expect(antigravity.getByRole("listitem").nth(1)).toHaveText(/^Week0% leftUsed up, resets in 1d 6h/);
  await expect(antigravity.getByRole("listitem").nth(2)).toHaveText(/^Session55% leftStaleRead 52m ago, may have changed$/);
  await expect(antigravity.getByRole("listitem").nth(3), "a limit without a reading is not empty").toHaveText("WeekNo reading yet");
  await expect(page.getByRole("main")).toContainText("Readings come from this PC's background check. A pool is only as usable as its emptiest limit.");
});

test.describe("readers", () => {
  test.use({ scenario: "timeline" });

  test("a reader that is off, stopped or in trouble says so, and what to do on the PC", async ({ page, demo }) => {
    await openQuota(page, demo);
    const off = card(page, "Antigravity");
    await expect(off).toContainText("No reading yet");
    await expect(off).toContainText("Upshot does not check Antigravity's limits.");
    await expect(off).toContainText("The demo checks no provider.");
    await expect(off.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings?section=providers");
    await expect(card(page, "Codex")).toContainText("Codex took too long and was ended. Last tried 1m ago. Upshot tries again by itself.");
    await expect(card(page, "Claude")).toContainText("Read 1m ago");
    setQuota(demo, { readers: [readerOf("claude", { state: "stopped", problem: "spent" }), readerOf("codex")] });
    await expect(card(page, "Claude")).toContainText(/which costs quota or money\. The reader turned itself off\..*you can turn it on again in Settings\./);
    await expect(card(page, "Codex")).toContainText("The background check is on and has read nothing yet.");
    await expect(page.getByRole("main")).toContainText("No limit was read yet.");
    await expectSound(page, "readers without a reading");
  });

  test("a phone learns that only its PC can turn a reader on", async ({ page, startDemo }) => {
    const demo = await startDemo({ scenario: "timeline", listener: "phone" });
    await openQuota(page, demo);
    await expect(card(page, "Antigravity")).toContainText("Upshot does not check Antigravity's limits. Only your PC can turn it on.");
    await expect(page.getByRole("main").getByRole("link", { name: "Settings" })).toHaveCount(0);
    await expect(page.getByRole("main")).toContainText("Readings come from your PC's background check.");
  });
});

test("no reading, all well, held by tasks, and old as a whole each say what is true", async ({ page, demo }) => {
  setQuota(demo, { coverage: "unavailable" });
  await openQuota(page, demo);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "No quota readings" })).toBeVisible();
  setQuota(demo, { pools: [poolOf("codex", "All models", windowOf(demo, "300 min", 90), windowOf(demo, "10080 min", 80))] });
  await expect(main).toContainText("Every pool can run tasks. Lowest usable: Codex All models at 80%.");
  await expect(main.getByRole("listitem")).toHaveText([/^Session90% left/, /^Week80% left/]);
  setQuota(demo, { pools: [poolOf("codex", "All models", windowOf(demo, "weekly", 5, { reserved: 5, available: 0 }))] });
  await expect(main).toContainText("Running tasks hold all that is left of the week.");
  demo.data.sections.markStale("quota", "timeout");
  await expect(main).toContainText(/Old data: the readings could not be loaded again\. They are as of \d\d:\d\d\./);
});

test("markup and long names stay text, at every width", async ({ page, demo }, { project }) => {
  const name = `<img src=x onerror="document.title='broken'"> ${"unbroken".repeat(20)}`;
  setQuota(demo, { pools: [poolOf("claude", name, windowOf(demo, "weekly", 0), windowOf(demo, name, 4)), poolOf("other", name, windowOf(demo, "weekly", 1_234_567, { unit: "credits" }))] });
  await openQuota(page, demo);
  await expect(card(page, "Claude").getByRole("heading", { level: 3 })).toContainText("<img src=x onerror=");
  for (const width of WIDTHS[project.name] ?? []) {
    await page.setViewportSize({ width, height: 800 });
    await expectSound(page, `long names at ${String(width)}`);
  }
  await enlargeText(page);
  await expectSound(page, "long names with larger text");
  if (project.name === "desktop") {
    await page.getByRole("button", { name: /^Capacity left/ }).click();
    await expect(page.getByRole("group", { name: "Capacity" })).toBeInViewport({ ratio: 1 });
    await expectSound(page, "long names in the panel");
  }
  await expect(page).toHaveTitle("Quota · Upshot");
});

for (const scenario of ["busy", "timeline"] as const) {
  test(`the quota screen is accessible at every width with the ${scenario} demo`, async ({ page, startDemo }, { project }) => {
    await openQuota(page, await startDemo({ scenario }));
    for (const width of WIDTHS[project.name] ?? []) {
      await page.setViewportSize({ width, height: 800 });
      await expectSound(page, `quota at ${String(width)}`);
    }
    await enlargeText(page);
    await expectSound(page, "quota with larger text");
  });
}

test.describe("on a desktop", () => {
  test.beforeEach(({}, { project }) => { test.skip(project.name !== "desktop", "This is the desktop's bar."); });

  test("the bar has a meter for each pool at the limit that binds, and the panel names that limit @smoke", async ({ page, demo }) => {
    await openQuota(page, demo);
    const bar = page.getByRole("button", { name: /^Capacity left/ });
    await expect(bar).toHaveAccessibleName("Capacity left: Claude All models 41%; Claude Opus only 12%; Codex All models 64%; Antigravity Group A: Pro models 0%; Antigravity Group B: Fast models 55% at its last reading;");
    await bar.click();
    const rows = page.getByRole("group", { name: "Capacity" });
    await expect(rows).toContainText(/Claude · All models41%Week binds · resets in 2d 8h \(.+?\) · session 78%/);
    await expect(rows).toContainText(/Claude · Opus only12%Week · resets in 2d 8h/);
    await expect(rows).toContainText(/Antigravity · Group A: Pro models0%Week used up · session 100% does not help · resets in 1d 6h/);
    await expect(rows).toContainText(/Group B: Fast models55%StaleSession binds · read 52m ago, may have changed · week has no reading/);
  });

  test("a reader that is off leaves its place in the bar empty, and the panel says how to turn it on", async ({ page, startDemo }) => {
    await openQuota(page, await startDemo({ scenario: "timeline" }));
    const bar = page.getByRole("button", { name: /^Capacity left/ });
    await expect(bar).toHaveAccessibleName("Capacity left: Claude All models 62%; Codex All models 36% at its last reading; Antigravity Group A: Pro models not known;");
    await bar.click();
    await expect(page.getByRole("group", { name: "Capacity" })).toContainText("you can turn it on in Settings.");
    await expect(page.getByRole("group", { name: "Capacity" })).toContainText("Codex took too long and was ended.");
  });

  test("the bar stays one line with many pools", async ({ page, demo }) => {
    const names = ["All models", "Opus only"];
    setQuota(demo, { pools: (["claude", "codex", "antigravity"] as const).flatMap((provider) => names.map((name) => poolOf(provider, name, windowOf(demo, "weekly", 100)))) });
    await openQuota(page, demo);
    await expect(page.getByRole("button", { name: /^Capacity left/ })).toHaveText(/(100%.*){6}/);
    // Linux has wider system fonts, so the same words need more room there.
    if (process.platform !== "win32") return;
    for (const width of [1440, 1250]) {
      await page.setViewportSize({ width, height: 800 });
      expect((await boxOf(page.getByRole("banner"), "the bar")).height, String(width)).toBeLessThan(50);
    }
  });
});

/** A browser reports each request to a server that is away, so this one does not check for errors on the page. */
served("while the PC is away the numbers say from when they are", async ({ page, demo }) => {
  await openQuota(page, demo);
  await expect(card(page, "Claude")).toBeVisible();
  await demo.stop();
  await expect(page.getByRole("main")).toContainText(/Readings as of \d\d:\d\d\./, { timeout: 15_000 });
  await expect(card(page, "Claude")).toContainText("78% left");
});

/** The whole way: a file that another program writes, the server's worker, the stream and the page. */
built("a reading that is saved on this PC shows by itself, and so does the next one @smoke", async ({ installation, app: page }) => {
  await page.goto(new URL("/quota", page.url()).href);
  await expect(page.getByRole("main")).toContainText("No limit was read yet.");
  await expect(card(page, "Codex")).toContainText("Upshot does not check Codex's limits. You can turn it on in Settings.");
  await card(page, "Codex").getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("switch", { name: "Read the quota of Codex" })).not.toBeChecked();
  await page.goBack();
  await page.evaluate("window.isSamePage = true");
  const save = (remaining: number) => {
    const now = Date.now();
    const pools = [{ targetProvider: "claude", windows: [{ window: "seven_day", remaining }] }];
    saveCapacity(join(installation.home, ".upshot-dashboard"), "manual", { version: 1, observedAt: now, scope: "home", pools }, now);
  };
  save(70);
  await expect(card(page, "Claude")).toContainText("70% left", { timeout: 15_000 });
  save(0);
  await expect(card(page, "Claude")).toContainText("Can't run", { timeout: 15_000 });
  expect(await page.evaluate("window.isSamePage")).toBe(true);
});
