import assert from "node:assert/strict";

import { expect, test, type Page } from "@playwright/test";

import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { receiverDemoWorkspace, type ReceiverDemo } from "../../demo/index.ts";
import { WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { BUILD, Installation } from "./built-server.ts";
import { boxOf, enlargeText, expectSound } from "./checks.ts";

const questionText = "Keep the last-used palette for this project?";

async function inCompanion(page: Page, address: string) {
  await page.goto(address + "/demo");
  await page.getByRole("link", { name: "Companion", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Running", exact: true })).toBeVisible();
}

async function startExample(scenario: ReceiverDemo) {
  const installation = new Installation();
  const args = ["--demo", "--receiver=" + scenario];
  const stop = async () => {
    const result = await installation.next([...args, "stop"]);
    expect(result.code, result.stderr || result.stdout).toBe(0);
    await installation.remove();
  };
  try {
    const result = await installation.next(["serve", ...args]);
    expect(result.code, result.stderr).toBe(0);
    const address = /http:\/\/127\.0\.0\.1:\d+/.exec(result.stdout)?.[0];
    assert.ok(address, result.stdout);
    return { address, stop };
  } catch (error) {
    await stop().catch((cleanupError: unknown) => {
      throw new AggregateError([error, cleanupError], "The receiver demo failed to start and could not be disposed.");
    });
    throw error;
  }
}

test("the companion keeps project selection across its guarded viewer routes @smoke", async ({ page }, info) => {
  const listener = await startExample("live");
  try {
    await inCompanion(page, listener.address);
    await expect(page.getByLabel("4 running")).toBeVisible();
    await expect(page.getByText("Waiting for CI")).toBeVisible();
    await info.attach("R2 comparison, both sources reporting", { body: await page.screenshot(), contentType: "image/png" });
    const filter = page.getByRole("combobox", { name: "Filter by project" });
    await filter.selectOption({ label: "Mosaic" });
    const selection = new URL(page.url()).search;
    expect(selection).toMatch(/^\?project=/);
    await expect(page.getByLabel("2 running", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByLabel("1 shared question", { exact: true })).toBeVisible();
    await expect(page.getByText("Waiting for CI")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Atlas" })).toHaveCount(0);

    const nav = page.getByRole("navigation", { name: "Workspace" });
    await nav.getByRole("link", { name: "Plans" }).press("Enter");
    await expect(page).toHaveURL(listener.address + "/companion/plans" + selection);
    await expect(page.getByRole("heading", { name: "Plans", exact: true })).toBeFocused();
    await page.getByText("Slice states").click();
    await expect(page.getByText("#1", { exact: true })).toBeVisible();
    await nav.getByRole("link", { name: "Needs you" }).click();
    await expect(page.getByText(questionText)).toHaveCount(1);
    await expect(page.getByRole("button", { name: /reply|queue|send/i })).toHaveCount(0);
    await nav.getByRole("link", { name: "Quota" }).click();
    await expect(page.getByRole("progressbar")).toHaveCount(3);
    await page.getByRole("link", { name: "Receiver online" }).click();
    await expect(page.getByText("Read-only viewer", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(listener.address + "/companion/receiver" + selection);
    await expect(page.getByText("Source computers")).toBeVisible();
    await page.getByRole("link", { name: "Full dashboard", exact: true }).click();
    await expect(page).toHaveURL(listener.address + "/plans" + selection);
    await page.getByRole("link", { name: "Companion", exact: true }).click();
    await expect(page).toHaveURL(listener.address + "/companion" + selection);
    await page.goto(listener.address + "/companion/running" + selection);
    await expect(page.getByLabel("2 running", { exact: true })).toBeVisible();
  } finally {
    await page.close().finally(listener.stop);
  }
});

for (const scenario of ["sleep", "sleep-empty", "sleep-expired", "off"] as const) {
  test(`the companion distinguishes the ${scenario} state`, async ({ page }, info) => {
    const listener = await startExample(scenario);
    try {
      await inCompanion(page, listener.address);
      if (scenario === "off") {
        await expect(page.getByRole("heading", { name: "Sharing is off" })).toBeVisible();
        await expect(page.getByText("Laptop", { exact: true })).toHaveCount(0);
        return;
      }
      await expect(page.getByRole("heading", { name: "Current activity unknown" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Last known plans" })).toBeVisible();
      await expect(page.getByLabel(/\d running/)).toHaveCount(0);
      if (scenario === "sleep") {
        const question = page.getByText(questionText, { exact: true });
        await expect(question).toHaveCount(1);
        await expect(page.getByText(/Open at last report/)).toBeVisible();
        await info.attach("R2 comparison, neither source reporting", { body: await page.screenshot(), contentType: "image/png" });
        await expect(page.getByRole("navigation", { name: "Workspace" }).getByLabel(/shared questions/)).toHaveCount(0);
        for (const width of [701, 700, 390]) {
          await page.setViewportSize({ width, height: 844 });
          if (width > 700) await expect(page.getByRole("complementary", { name: "Workspace overview" }).getByText(questionText)).toBeVisible();
          else await expect(page.getByRole("complementary", { name: "Workspace overview" }).getByText(questionText)).toHaveCount(0);
          await expect(question).toHaveCount(1);
          if (width <= 700) {
            const rendered = (await page.getByRole("main").innerText()).toLowerCase();
            expect(rendered.indexOf(questionText.toLowerCase())).toBeLessThan(rendered.indexOf("last known plans"));
          }
        }
        await enlargeText(page);
        const running = page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Running" });
        expect((await boxOf(running, "compact Running tab")).height).toBeGreaterThanOrEqual(44);
        await page.evaluate(`document.querySelector("main h2 bdi").textContent =
          "A deliberately long project label with a nonbreaking key: example-with-an-extraordinarily-long-identifier"`);
        await expectSound(page, "compact companion at larger text");
      } else {
        await expect(page.getByText(questionText)).toHaveCount(0);
        await expect(page.getByText(scenario === "sleep-empty" ? "No open questions in this snapshot." : /No unexpired question snapshot/)).toBeVisible();
      }
    } finally {
      await page.close().finally(listener.stop);
    }
  });
}

for (const feed of ["plans", "questions", "quota"] as const) {
  test(`the companion keeps unrelated reports when ${feed} sharing is off`, async ({ page }) => {
    const listener = await startServer({ home: createDemoHome("sleep"), folder: BUILD });
    assert.ok(listener);
    try {
      await page.route("**" + WORKSPACE_PATH, async route => {
        const workspace = receiverDemoWorkspace("sleep", Date.UTC(2026, 11, 19, 18, 30));
        const snapshots = workspace.snapshots.filter(row => row.kind !== feed).map(row => row.kind !== "quota" ? row : ({
          ...row, reading: { ...row.reading, resetAt: null },
        }));
        await route.fulfill({ json: { ...workspace, availability: { ...workspace.availability, [feed]: "off" }, snapshots } });
      });
      await inCompanion(page, listener.address);
      await expect(page.getByRole("heading", { name: "Sharing off", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Last known plans" })).toHaveCount(feed === "plans" ? 0 : 1);
      await expect(page.getByText(questionText)).toHaveCount(feed === "questions" ? 0 : 1);
      await expect(page.getByText("Reset unknown", { exact: true })).toHaveCount(feed === "quota" ? 0 : 3);
      if (feed === "plans") {
        await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Plans" }).click();
        await expect(page.getByRole("heading", { name: "Plan summaries are not shared" })).toBeVisible();
        await expect(page.getByText(/This feed requires its own permission/)).toBeVisible();
      }
    } finally {
      await page.close();
      await listener.stop();
    }
  });
}

test("the companion explains expired plans and identifies missing projects when some plans are available", async ({ page }) => {
  const listener = await startServer({ home: createDemoHome("sleep"), folder: BUILD });
  assert.ok(listener);
  let planState: "expired" | "mixed" | "empty" = "expired";
  try {
    await page.route("**" + WORKSPACE_PATH, async route => {
      const workspace = receiverDemoWorkspace("sleep", Date.UTC(2026, 11, 19, 18, 30));
      const snapshots = workspace.snapshots.filter(row => row.kind !== "plans"
        || (planState !== "expired" && row.plans.some(plan => plan.key === "offline-maps")))
        .map(row => row.kind === "plans" && planState === "empty" ? { ...row, plans: [] } : row);
      await route.fulfill({ json: { ...workspace, snapshots,
        availability: { ...workspace.availability, plans: planState === "expired" ? "unknown" : "last-known" } } });
    });
    await inCompanion(page, listener.address);
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Plans" }).click();
    await expect(page.getByRole("heading", { name: "Plan summaries unavailable" })).toBeVisible();
    await expect(page.getByText("No shared plan summaries are available for this selection.")).toBeVisible();
    await expect(page.getByText(/This feed requires its own permission/)).toHaveCount(0);
    planState = "mixed";
    await page.reload();
    await expect(page.getByRole("heading", { name: "offline-maps", exact: true })).toBeVisible();
    const mosaic = page.locator("section").filter({ has: page.getByRole("heading", { name: "Mosaic", exact: true }) });
    await expect(mosaic).toContainText("Plan summary unavailable");
    await expect(page.getByRole("heading", { name: "Plan summaries unavailable" })).toHaveCount(0);
    planState = "empty";
    await page.reload();
    await expect(page.getByRole("heading", { name: "No shared plan keys" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Plan summaries unavailable" })).toHaveCount(0);
  } finally {
    await page.close().finally(listener.stop);
  }
});

test("the companion clears names, cards and counts when the viewer stream is lost @smoke", async ({ page }) => {
  const listener = await startExample("lost");
  try {
    await inCompanion(page, listener.address);
    await expect(page.getByLabel("4 running")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cannot reach the receiver" })).toBeVisible();
    await expect(page.getByLabel("4 running")).toHaveCount(0);
    await expect(page.getByText("Atlas", { exact: true })).toHaveCount(0);
    await expect(page.getByText(questionText)).toHaveCount(0);
    await page.getByRole("link", { name: "Receiver unreachable" }).click();
    await expect(page.getByText("Source computers")).toHaveCount(0);
  } finally {
    await page.close().finally(listener.stop);
  }
});
