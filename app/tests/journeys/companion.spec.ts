import assert from "node:assert/strict";

import { expect, test, type Page } from "@playwright/test";

import { createDemoHome } from "../../server/demo-home/index.ts";
import { startServer } from "../../server/index.ts";
import { receiverDemoWorkspace, type ReceiverDemo } from "../../demo/index.ts";
import { idOf } from "../../demo/project.ts";
import { COMPANION_CHANGES } from "../../shared/companion-changes.ts";
import { QUESTION_ACTIONS, WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { BUILD, Installation } from "./built-server.ts";
import { boxOf, enlargeText, expectSound } from "./checks.ts";
import { editProject, test as receiverTest } from "./demo-site.ts";

const questionText = "Keep the last-used palette for this project?";

for (const width of [360, 390, 430, 1440]) {
  receiverTest(`Companion prioritizes a confirmed blocker and shares permitted details at ${String(width)}px`, async ({ page, startDemo }, info) => {
    receiverTest.skip((width === 1440) !== (info.project.name === "desktop"), "Compare layout at its intended device widths.");
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    const listener = await startDemo({ receiverDemo: "companion" });
    const posts: string[] = [];
    page.on("request", request => { if (request.method() === "POST") posts.push(new URL(request.url()).pathname); });
    await inCompanion(page, listener.address);
    const blockers = page.getByRole("region", { name: "Blocked on you" });
    const nav = page.getByRole("navigation", { name: "Workspace" }).filter({ visible: true });
    await expect(blockers.getByRole("heading", { name: "Test offline maps on your phone" })).toBeVisible();
    await expect(nav.getByLabel("1 blocked on you")).toBeVisible();
    expect(await page.getByRole("heading", { level: 2 }).first().textContent()).toContain("Blocked on you");
    await info.attach(`Companion Running at ${String(width)}px`, { body: await page.screenshot(), contentType: "image/png" });
    const previousPermission = await page.evaluate("Notification.permission");
    await nav.getByRole("link", { name: "Needs you" }).click();
    await expect(blockers).toBeVisible();
    const changes = page.getByRole("region", { name: "Since your last look" }).locator("summary");
    await expect(changes).toContainText("· 2");
    await changes.click();
    await expect(page.getByText(/Checks passed ·/)).toBeVisible();
    await page.getByRole("button", { name: "Mark these changes seen" }).click();
    await expect(page.getByText(/Checks passed ·/)).toHaveCount(0);
    await expect(blockers).toBeVisible();
    await info.attach(`Companion Needs you at ${String(width)}px`, { body: await page.screenshot(), contentType: "image/png" });
    expect(await page.evaluate("Notification.permission")).toBe(previousPermission);
    expect(posts).toContain(COMPANION_CHANGES);
    expect(posts.every(path => !path.includes("/inbox/") && !path.includes("alert"))).toBe(true);
    await nav.getByRole("link", { name: "Plans" }).click();
    await expect(page.getByRole("link", { name: "Offline maps", exact: true })).toBeVisible();
    await page.getByText("Slices and dependencies", { exact: true }).click();
    const slice = page.getByRole("listitem").filter({ has: page.locator("summary").filter({ hasText: "Cache the walking route" }) });
    await slice.locator("summary").first().click();
    await expect(slice.getByText("Prerequisites", { exact: true })).toBeVisible();
    await expect(slice.getByText("Dependents", { exact: true })).toBeVisible();
    await info.attach(`Companion Plans at ${String(width)}px`, { body: await page.screenshot(), contentType: "image/png" });
    await slice.getByRole("link", { name: "Open slice" }).click();
    await expect(page).toHaveURL(/\/slice\?/);
    await page.goBack();
    await expect(page).toHaveURL(/\/companion\/plans/);
    if (width === 390 || width === 1440) {
      await expect(page.getByRole("heading", { name: "Plans", exact: true, level: 1 })).toBeVisible();
      await nav.getByRole("link", { name: "Needs you" }).click();
      await expect(page).toHaveURL(listener.address + "/companion/needs-you");
      // History can update before the new view replaces the previous filter.
      await expect(page.getByRole("heading", { name: "Needs you", exact: true, level: 1 })).toBeVisible();
      if (width === 390) {
        const filters = page.getByRole("group", { name: "Filter by project" });
        await filters.getByRole("link", { name: "Mosaic", exact: true }).click();
      } else {
        await page.getByRole("combobox", { name: "Filter by project" }).selectOption({ label: "Mosaic" });
      }
      await expect(page).toHaveURL(listener.address + "/companion/needs-you?project=" + idOf(0xb2));
      await expect(blockers).toHaveCount(0);
      await expect(nav.getByLabel("1 blocked on you")).toBeVisible();
      await page.getByRole("link", { name: "1 blocked on you in other project · View" }).click();
      await expect(page).toHaveURL(listener.address + "/companion/needs-you");
      await expect(blockers).toBeVisible();
    }
    if (width === 390) {
      await page.context().setOffline(true);
      try {
        await expect(page.getByRole("heading", { name: "Cannot reach the receiver" })).toBeVisible();
        await expect(blockers).toHaveCount(0);
      } finally {
        await page.context().setOffline(false);
      }
      await expect(blockers).toBeVisible({ timeout: 12_000 });
      let answeredElsewhere = false;
      let stale = false;
      await page.route("**" + WORKSPACE_PATH, async route => {
        const workspace = receiverDemoWorkspace("companion", listener.data.now(), true, true);
        await route.fulfill({ json: { ...workspace, actions: workspace.actions?.map(row =>
          row.state === "open" ? { ...row, replyIn: "dashboard", state: answeredElsewhere ? "answered" : "open",
            confirmedUntil: stale ? 0 : row.confirmedUntil } : row) } });
      });
      await page.reload();
      await blockers.getByRole("link", { name: "View hands-on test" }).click();
      await expect(page.getByRole("heading", { name: "Test offline maps on your phone" })).toBeVisible();
      await expect(page.getByText(/Open the Dashboard inbox on Desktop/i)).toBeVisible();
      stale = true;
      await page.reload();
      await expect(page.getByText("Open at last report", { exact: true })).toBeVisible();
      await expect(page.getByText(/Open the Dashboard inbox on Desktop/i)).toHaveCount(0);
      stale = false;
      answeredElsewhere = true;
      await page.reload();
      await expect(page.getByText("Answered · Awaiting pickup", { exact: true })).toBeVisible();
      await page.goBack();
      const handled = page.getByRole("region", { name: "Other action requests" }).getByRole("article")
        .filter({ hasText: "Test offline maps on your phone" });
      await expect(handled).toContainText("Answered · Awaiting pickup");
      await expect(blockers).toHaveCount(0);
    }
  });
}

receiverTest("a gateway failure during a workspace poll keeps authorized questions", async ({ page, startDemo }, { project }) => {
  const listener = await startDemo({ receiverDemo: "live" });
  await inCompanion(page, listener.address);
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Needs you" }).click();
  await expect(page.getByText(questionText, { exact: true })).toBeVisible();
  let workspaceReads = 0;
  await page.route("**" + WORKSPACE_PATH, route => {
    workspaceReads++;
    return route.continue();
  });
  const status = project.name === "phone" ? 502 : 504;
  await page.route("**/api/proof", route => route.fulfill({ status, body: "Gateway unavailable" }));
  await expect(page.getByText(/Refresh unknown/)).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText(questionText, { exact: true })).toBeVisible();
  expect(workspaceReads).toBe(0);
  await page.unroute("**/api/proof");
  await expect(page.getByText(/Refresh unknown/)).toHaveCount(0, { timeout: 12_000 });
  await expect(page.getByText(questionText, { exact: true })).toBeVisible();
  expect(workspaceReads).toBeGreaterThan(0);
});

receiverTest("small phones show verified work before detailed source gaps and timestamps", async ({ page, startDemo }, { project }) => {
  receiverTest.skip(project.name !== "phone", "This journey checks a 360px phone.");
  await page.setViewportSize({ width: 360, height: 700 });
  const listener = await startDemo({ receiverDemo: "live" });
  const atlas = idOf(0xb1);
  editProject(listener, atlas, project => {
    assert.ok(project.sharing);
    const now = listener.data.now();
    return {
      activeCount: { coverage: "incomplete", verified: project.activeCount.verified },
      sharing: { ...project.sharing, activityCoverage: "partial", sources: [
        { name: "Desktop", status: "incomplete report", lastContact: now, lastRead: now - 4 * 60_000, expiresAt: now + 60_000 },
        ...Array.from({ length: 14 }, (_, index) => ({
          name: `Remote research computer ${String(index + 1)}`, status: index ? "no report" : "report expired",
          lastContact: now - 20 * 60_000,
        })),
      ] },
    };
  });
  await inCompanion(page, listener.address);
  const tasks = page.getByRole("list", { name: "Running tasks" });
  await expect(tasks.getByText("Atlas", { exact: true }).first()).toBeInViewport();
  const gaps = page.getByRole("list", { name: "Activity coverage by project and computer" });
  await expect(gaps.getByRole("listitem").filter({ hasText: "Desktop" })).toHaveText(/Atlas.*Desktop.*incomplete report.*Last read 4m ago/);
  await expect(gaps.getByRole("listitem").filter({ hasText: /^Atlas.*computer 1 ·/ })).toHaveText(/report expired.*Last contact/);
  await expect(gaps.getByRole("listitem").filter({ hasText: "computer 14" })).toHaveText(/no report.*Last contact/);
  expect(await page.evaluate<number>("document.querySelector('main').scrollWidth - document.querySelector('main').clientWidth")).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Receiver online" }).click();
  await expect(page.getByText("incomplete report · Last read 4m ago", { exact: true })).toBeVisible();
  await expect(page.getByText(/report expired · Last contact/)).toBeVisible();
});

receiverTest("the receiver explains when a selected plan source needs fresh consent", async ({ page, startDemo }) => {
  const listener = await startDemo({ receiverDemo: "live" });
  const atlas = idOf(0xb1);
  editProject(listener, atlas, () => ({
    summary: { coverage: "consent-required", source: "Desktop", lastRead: null, expiresAt: null, plans: [] },
  }));
  await page.route("**" + WORKSPACE_PATH, route => route.fulfill({ json: {
    now: listener.data.now(), snapshots: [], availability: { plans: "off", questions: "off", quota: "off" },
  } }));
  await inCompanion(page, listener.address);
  await page.goto(listener.address + "/companion/plans?project=" + atlas);
  await expect(page.getByText("Plan summary consent required", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Plan summaries are not shared" })).toHaveCount(0);
  await page.getByRole("link", { name: "Receiver online" }).click();
  await expect(page.getByText("Consent required", { exact: true })).toBeVisible();
  await page.goto(listener.address + "/plans?project=" + atlas);
  await expect(page.getByRole("main")).toContainText("Plan summary consent required");
});

test("question badges and coverage are independent of running activity", async ({ page }, info) => {
  const listener = await startServer({ home: createDemoHome("sleep"), folder: BUILD });
  assert.ok(listener);
  let legacy = false;
  try {
    await page.route("**" + WORKSPACE_PATH, async route => {
      expect(route.request().headers()["accept"]).toBe(QUESTION_ACTIONS);
      const workspace = receiverDemoWorkspace("sleep", Date.UTC(2026, 11, 19, 18, 30));
      const copy = workspace.snapshots.find(row => row.kind === "questions");
      assert.ok(copy);
      await route.fulfill({ json: legacy ? workspace : { ...workspace, questionSources: [
        { project: copy.project, source: copy.source, status: "available" },
        { project: copy.project, source: "Fixture station", status: "expired" },
        { project: copy.project, source: "Fixture tablet", status: "missing" },
        { project: copy.project, source: "Fixture laptop", status: "failed" },
      ] } });
    });
    await inCompanion(page, listener.address);
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByLabel("1 known shared question")).toBeVisible();
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Needs you" }).click();
    await expect(page.getByText("Question coverage is incomplete")).toBeVisible();
    await expect(page.getByText("Fixture station", { exact: true })).toBeVisible();
    await expect(page.getByText("Question snapshot expired")).toBeVisible();
    await expect(page.getByText("No question snapshot received")).toBeVisible();
    await expect(page.getByText("Question refresh failed")).toBeVisible();
    if (info.project.name === "phone") {
      const mosaic = page.getByRole("group", { name: "Filter by project" }).getByRole("link", { name: /Mosaic/ });
      await expect(mosaic).toContainText("1");
      await expect(mosaic).toContainText("known");
    }
    await page.goto(listener.address + "/needs-you");
    await expect(page.getByText(questionText)).toBeVisible();
    await expect(page.getByText("Question coverage is incomplete")).toBeVisible();
    await expect(page.getByText("Fixture station", { exact: true })).toBeVisible();
    legacy = true;
    await page.reload();
    await expect(page.getByText(questionText)).toBeVisible();
    await expect(page.getByText("Question coverage is unknown.")).toBeVisible();
    await expect(page.getByText("Fixture station", { exact: true })).toHaveCount(0);
  } finally {
    await page.close().finally(listener.stop);
  }
});

test("a failed question refresh removes the zero from Companion and shared Needs you", async ({ page }, { project }) => {
  const listener = await startServer({ home: createDemoHome("sleep-empty"), folder: BUILD });
  assert.ok(listener);
  let refresh: "ok" | "unknown" = "ok";
  try {
    await page.route("**" + WORKSPACE_PATH, async route => {
      const now = Date.UTC(2026, 11, 19, 18, 30);
      const workspace = receiverDemoWorkspace("sleep-empty", now, true);
      await route.fulfill({ json: { ...workspace, snapshots: workspace.snapshots.map(row =>
        row.kind === "questions" ? { ...row, lastRead: now, refresh } : row) } });
    });
    await inCompanion(page, listener.address);
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Needs you" }).click();
    const freshCount = project.name === "phone" ? page.getByRole("heading", { name: "Questions · 0", exact: true })
      : page.getByText("0 shared questions", { exact: true });
    await expect(freshCount).toBeVisible();
    const chips = page.getByRole("group", { name: "Filter by project" });
    if (project.name === "phone") await expect(chips.getByRole("link", { name: /Mosaic.*0/ })).toBeVisible();

    refresh = "unknown";
    await page.reload();
    await expect(page.getByText("Question coverage is incomplete")).toBeVisible();
    await expect(freshCount).toHaveCount(0);
    if (project.name === "phone") await expect(chips.getByRole("link", { name: "Mosaic", exact: true })).toBeVisible();
    await page.goto(listener.address + "/needs-you");
    await expect(page.getByText("Question snapshot is out of date · Earlier copy shown")).toBeVisible();
    await expect(page.getByText("No open questions in this snapshot.")).toBeVisible();
    await expect(page.getByText("0 shared questions", { exact: true })).toHaveCount(0);
  } finally {
    await page.close().finally(listener.stop);
  }
});

async function inCompanion(page: Page, address: string) {
  await page.goto(address + "/demo");
  await expect(page.getByRole("link", { name: "Timeline", exact: true })).toBeVisible();
  await page.goto(address + "/companion");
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
    const chooseProject = async (label: string) => {
      const chips = page.getByRole("group", { name: "Filter by project" });
      if (await chips.isVisible()) await chips.getByRole("link").filter({ hasText: new RegExp(`^${label}(?: ?\\d+)?$`) }).click();
      else await page.getByRole("combobox", { name: "Filter by project" }).selectOption({ label });
    };
    await chooseProject("Mosaic");
    const selection = new URL(page.url()).search;
    expect(selection).toMatch(/^\?project=/);
    await expect(page.getByLabel("2 running", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Workspace" }).getByLabel("1 shared question", { exact: true })).toBeVisible();
    await expect(page.getByText("Waiting for CI")).toHaveCount(0);
    if (info.project.name === "desktop") {
      await expect(page.getByRole("heading", { name: "Mosaic", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Atlas", exact: true })).toHaveCount(0);
      await expect(page.getByRole("list", { name: "Running tasks" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Receiver online" })).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "Workspace" })).toHaveCount(1);
    } else {
      await expect(page.getByRole("list", { name: "Running tasks" }).getByText("Atlas", { exact: true })).toHaveCount(0);
    }

    const nav = page.getByRole("navigation", { name: "Workspace" });
    await nav.getByRole("link", { name: "Plans" }).press("Enter");
    await expect(page).toHaveURL(listener.address + "/companion/plans" + selection);
    await expect(page.getByRole("heading", { name: "Plans", exact: true })).toBeFocused();
    if (info.project.name === "phone") {
      await expect(page.getByRole("group", { name: "Filter by project" }).getByRole("link", { name: /Mosaic.*1/ })).toBeVisible();
    }
    await page.getByText("Slice states").click();
    await expect(page.getByText("#1", { exact: true })).toBeVisible();
    await nav.getByRole("link", { name: "Needs you" }).click();
    await expect(page.getByText(questionText)).toHaveCount(1);
    await expect(page.getByText("Open the original conversation on Laptop to check and reply.")).toBeVisible();
    await chooseProject("Atlas");
    await expect(page.getByText(questionText)).toHaveCount(0);
    await chooseProject("Mosaic");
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
    await expect(page.getByRole("link", { name: "Companion", exact: true })).toHaveCount(0);
    await page.goto(listener.address + "/companion/running" + selection);
    await expect(page.getByLabel("2 running", { exact: true })).toBeVisible();
  } finally {
    await page.close().finally(listener.stop);
  }
});

test("the phone study keeps its dock and makes only viewer feed reads", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "The phone study comparison uses the 390 × 844 viewport.");
  const listener = await startExample("phone");
  try {
    await inCompanion(page, listener.address);
    const requests: string[] = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/api/")) requests.push(`${request.method()} ${path}`);
    });
    await page.reload();
    const nav = page.getByRole("navigation", { name: "Workspace" });
    await expect(nav.getByLabel("3 shared questions")).toBeVisible();
    await expect(page.getByRole("list", { name: "Running tasks" })).toBeVisible();
    const quiet = page.getByRole("list", { name: "Quiet tasks" });
    await expect(page.getByRole("heading", { name: "Quiet too long · 1" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Running · 3" })).toBeVisible();
    await expect(quiet.getByText(/Last checkpoint/)).toBeVisible();
    const quietTime = quiet.getByText("2h ago", { exact: true });
    await expect(quietTime).toHaveClass(/text-amber/);
    const runningFilters = page.getByRole("group", { name: "Filter by project" });
    await expect(runningFilters.getByRole("link", { name: /All projects.*4/ })).toBeVisible();
    await expect(runningFilters.getByRole("link", { name: /Grove.*1/ })).toBeVisible();
    await info.attach("Companion Running, 390 × 844", { body: await page.screenshot(), contentType: "image/png" });
    const dock = await boxOf(nav, "sticky phone dock");
    await page.getByRole("link", { name: "Full dashboard", exact: true }).scrollIntoViewIfNeeded();
    expect(await page.evaluate("document.querySelector('main').scrollTop")).toBeGreaterThan(0);
    expect(await boxOf(nav, "sticky phone dock after scroll")).toEqual(dock);
    await nav.getByRole("link", { name: "Needs you" }).click();
    await expect(page.getByRole("heading", { name: "Needs you", exact: true })).toBeFocused();
    await expect(page.getByText(/largest upload/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Questions · 3" })).toBeVisible();
    await info.attach("Companion Needs you, 390 × 844", { body: await page.screenshot(), contentType: "image/png" });
    await enlargeText(page);
    for (const link of await nav.getByRole("link").all()) {
      const target = await boxOf(link, "phone tab at larger text");
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
    const filter = page.getByRole("group", { name: "Filter by project" });
    expect((await boxOf(filter.getByRole("link", { name: /All projects/ }), "project chip")).height).toBeGreaterThanOrEqual(44);
    expect((await boxOf(page.getByRole("link", { name: "Receiver online" }), "connection pill")).height).toBeGreaterThanOrEqual(44);
    await expectSound(page, "phone study Needs you at larger text");
    await nav.getByRole("link", { name: "Plans" }).click();
    await nav.getByRole("link", { name: "Quota" }).click();
    await expect(page.getByRole("heading", { name: "Quota", exact: true })).toBeVisible();
    expect(requests).toContain("GET " + WORKSPACE_PATH);
    expect(requests.filter(request => /history|timeline/i.test(request)
      || (!request.startsWith("GET ") && request !== "POST /api/proof" && request !== "POST " + COMPANION_CHANGES))).toEqual([]);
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
        await expect(page.getByRole("navigation", { name: "Workspace" }).getByLabel("1 known shared question")).toBeVisible();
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
        await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Needs you" }).click();
        await expect(page.getByText("These questions may already have been answered.")).toBeVisible();
      } else {
        await expect(page.getByText(questionText)).toHaveCount(0);
        await expect(page.getByText(scenario === "sleep-empty" ? "No open questions in this snapshot." : "Question snapshot expired")).toBeVisible();
        if (scenario === "sleep-empty") {
          await expect(page.getByText("Question snapshot is out of date · Earlier copy shown")).toBeVisible();
        }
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
