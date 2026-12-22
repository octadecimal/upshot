import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, mergeTests, type Page } from "@playwright/test";
import Fastify from "fastify";
import { z } from "zod";

import { readBuildInfo } from "../../server/build-info/index.ts";
import { Identity, randomText } from "../../server/identity/index.ts";
import { addPages } from "../../server/pages/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CHECKS_PATH, checkSelection } from "../../shared/checks.ts";
import { PLAN_DETAIL_PATH } from "../../shared/plan-detail.ts";
import { overviewOf } from "../../shared/project.ts";
import { WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import type { StreamEvent } from "../../shared/sections.ts";
import { proofRequestSchema } from "../../shared/sign-in.ts";
import { HISTORY_PATH, historySelection, packHistory } from "../../shared/timeline-history.ts";
import { plan, write } from "../unit/git-fixture.ts";
import { openStore } from "../unit/store-fixture.ts";
import { aProject, aTask } from "../unit/timeline-fixture.ts";
import { BUILD, connection, opened, start, test as built } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, WIDTHS } from "./checks.ts";
import { serveBrowser, openDemoPage, removePhone, test as served } from "./demo-site.ts";

/** Without the check for errors on the page: a browser reports each request to a server that is away. */
const test = mergeTests(built, served);
test.use({ launchOptions: serveBrowser });
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const CLOCK = /\b\d{2}:\d{2}\b/;
const UPSHOT = join(import.meta.dirname, "..", "..", "..", "tools", "upshot.mjs");
/** A reconnect can wait for the longest pause. */
const BACK = { timeout: 40_000 };

/** What says that the server is away, and leads to the details: a phone's banner, or the button in the desktop's bar. */
const lost = (page: Page) => page.getByRole("link", { name: /^Can't reach/ }).or(page.getByRole("button", { name: /^Connection: Paused/ }));

/** Opens a project's plan in a page that is signed in. */
async function openPlan(page: Page, projectId: string): Promise<void> {
  await page.goto(new URL(`/plan?project=${projectId}&plan=sync.md`, page.url()).href);
  await expect(title(page)).toHaveText("Offline sync");
}

/** Opens the connection's panel or sheet. */
async function openConnection(page: Page): Promise<void> {
  await connection(page).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("a change in a file and one by a command in another process reach the page by themselves @smoke", async ({ installation, page }, { annotations }) => {
  const { id, root } = openStore(installation.home).register("Atlas");
  await page.goto(await installation.link());
  await opened(page);
  await openPlan(page, id);
  let before = performance.now();
  write(root, { "docs/plans/sync.md": plan("Offline sync, again", "active") });
  await expect(title(page)).toHaveText("Offline sync, again", { timeout: 15_000 });
  annotations.push({ type: "from a file", description: `${String(Math.round(performance.now() - before))} ms` });

  await page.goto(new URL("/running", page.url()).href);
  const running = page.getByRole("button", { name: "1 running" }).or(page.getByRole("link", { name: "Running 1" }));
  await expect(title(page)).toHaveText("Running");
  await expect(running).toBeHidden();
  const task = ["--run", randomUUID(), "--id", "backfill", "--attempt", "a1", "--state", "started", "--project", id];
  before = performance.now();
  expect(await start([UPSHOT, "dashboard", "publish", ...task], installation.home).done).toMatchObject({ code: 0, stderr: "" });
  const published = performance.now();
  await expect(running).toBeVisible({ timeout: 15_000 });
  annotations.push({ type: "from another process", description: `${String(Math.round(performance.now() - published))} ms after it ended, ${String(Math.round(performance.now() - before))} ms after it started` });
});

test("on this PC, a server that stops leaves the last data with its time, and the steps that the page names bring it back", async ({ installation, page, context }) => {
  const { id, root } = openStore(installation.home).register("Atlas");
  await page.goto(await installation.link());
  await opened(page);
  await openPlan(page, id);
  await page.evaluate("localStorage.setItem('upshot.draft', 'words that I typed')");
  await installation.next("stop");
  await expect(title(page)).toHaveText("Offline sync");
  await lost(page).click();
  await expect(page.getByText(/^Last contact at \d{2}:\d{2}, less than a minute ago\. Everything shown is from then\.$/)).toBeVisible();
  await expect(page.getByText("upshot dashboard", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Tried again just now. Still no answer.")).toBeVisible();

  write(root, { "docs/plans/sync.md": plan("Offline sync, again", "active") });
  const opener = await context.newPage();
  await opener.goto(await installation.link());
  await opened(opener);
  await expect(title(page)).toHaveText("Offline sync, again", BACK);
  expect(await page.evaluate("localStorage.getItem('upshot.draft')")).toBe("words that I typed");
});

test("receiver bookmarks survive pairing and private data clears on disconnect @smoke", async ({ page, context }) => {
  test.setTimeout(60_000);
  const server = Fastify();
  const info = readBuildInfo(BUILD);
  const identity = new Identity();
  const token = randomText();
  const run = randomUUID();
  const now = Date.now();
  const time = new Date(now).toISOString();
  const source = { name: "Fixture Laptop", status: "incomplete report", lastContact: now, lastRead: now - 100, expiresAt: now + 60_000 };
  const task = aTask("fixture", { title: "Fixture private running task", sliceRef: null, reportedAt: time, startedAt: time, expiresAt: now + 60_000 });
  const project = aProject({ name: "Fixture private project", tasks: [task], activeCount: { coverage: "incomplete", verified: 1 },
    sharing: { sources: [source], waits: [], localOnly: false, receiver: null, activityCoverage: "partial" } });
  const envelope = { revision: 1, changedAt: time, stale: null };
  const sections = [
    { ...envelope, name: "overview", data: overviewOf([project]) },
    { ...envelope, name: `project:${project.id}`, data: project },
  ] as const;
  let closeStream: () => void = () => undefined;
  let address = "";
  let workspaceReads = 0;
  let historyEnabled: boolean | undefined;
  let historyQueries = 0;
  let historyReads = 0;
  let afterHistoryIndex: "replace" | "withdraw" | undefined;
  const historyRecords = packHistory([{
    attempt: "a".repeat(64), run: "b".repeat(64), plan: ["history-only", "Fixture private history"], slice: ["Aa", "Private history slice"],
    role: "planning", execution: "reporter", events: [["start", now - 100]],
  }], { missing: 0, rejected: 0, omittedGroups: 0, omittedEvents: 0 });
  const historyScope = { scope: randomUUID(), revision: randomUUID(), source: source.name, project: project.id,
    readAt: now, expiresAt: now + 60_000, refresh: "ok", coverage: historyRecords.coverage, evidenceOffset: 0 };
  let reconnect: PromiseWithResolvers<undefined> | undefined;
  const apiPaths = new Set<string>();
  const checkReads: unknown[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/")) apiPaths.add(path);
  });
  const sendPage = addPages(server, BUILD, info, "receiver");
  server.setNotFoundHandler(sendPage);
  server.post("/api/pair", () => ({ token, publicKey: identity.publicKey }));
  server.post("/api/proof", ({ body }) => ({ run, signature: identity.prove(address, run, proofRequestSchema.parse(body).challenge) }));
  server.get("/api/events", async (request, reply) => {
    expect(request.headers.authorization).toBe("Bearer " + token);
    await reconnect?.promise;
    reply.hijack();
    reply.raw.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    const events: StreamEvent[] = [
      { event: "hello", runId: run, build: info.build, now: time, isDemo: false },
      ...sections.map(section => ({ event: "section", section } as const)),
      { event: "ready" },
    ];
    reply.raw.write(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(""));
    closeStream = () => { reply.raw.end(); };
  });
  server.get(WORKSPACE_PATH, (_request, reply) => {
    workspaceReads += 1;
    reply.header("cache-control", "no-store");
    const dates = { source: "Fixture Laptop", lastRead: now - 100, expiresAt: now + 60_000, refresh: "ok" };
    return { now, availability: { plans: "last-known", questions: "last-known", quota: "last-known" }, snapshots: [
      { ...dates, kind: "plans", project: project.id, plans: [{ key: "fixture-plan", state: null, slices: [{ id: "1", state: "in progress" }] }] },
      { ...dates, kind: "questions", project: project.id, questions: [{ id: "b".repeat(64), text: "Fixture private question", deadline: null }] },
      { ...dates, kind: "quota", pool: "a".repeat(64), window: "weekly", reading: { provider: "codex", remainingPercent: 70, resetAt: null } },
    ] };
  });
  server.post(CHECKS_PATH, (request, reply) => {
    checkReads.push(request.body);
    if (request.headers.authorization !== "Bearer " + token) return reply.code(401).send();
    const selection = checkSelection.parse(request.body);
    return reply.header("cache-control", "no-store").send(selection.project === project.id && selection.ref === "fixture-plan/1"
      ? { repository: "fixture/private-checks", number: 42, source: "host", result: null, stale: false } : null);
  });
  // This older receiver has the v1 summary and exact check read, without a detail index.
  server.get(PLAN_DETAIL_PATH, (request, reply) => {
    expect(request.headers.authorization).toBe("Bearer " + token);
    return reply.code(404).send({ error: { code: "not-found", message: "Plan details are unavailable." } });
  });
  server.get(HISTORY_PATH, (request, reply) => {
    expect(request.headers.authorization).toBe("Bearer " + token);
    historyQueries++;
    if (historyEnabled === undefined) return reply.type("text/html").send("<!doctype html><title>Older receiver</title>");
    return reply.header("cache-control", "no-store").send({ now, scopes: historyEnabled ? [historyScope] : [] });
  });
  server.post(HISTORY_PATH, (request, reply) => {
    expect(request.headers.authorization).toBe("Bearer " + token);
    const { scope, revision } = historySelection.parse(request.body);
    expect({ scope, revision }).toEqual({ scope: historyScope.scope, revision: historyScope.revision });
    historyReads++;
    if (afterHistoryIndex) {
      historyEnabled = afterHistoryIndex !== "withdraw";
      historyScope.revision = randomUUID();
      afterHistoryIndex = undefined;
      return reply.header("cache-control", "no-store").send(null);
    }
    return reply.header("cache-control", "no-store").send(historyEnabled ? { now, scope: historyScope, records: historyRecords } : null);
  });
  address = await server.listen({ host: "127.0.0.1", port: 0 });
  try {
    await page.addInitScript(copy => {
      if (sessionStorage.getItem("seeded") !== null) return;
      localStorage.setItem("upshot.last-data", copy);
      sessionStorage.setItem("seeded", "yes");
    }, JSON.stringify({ heardAt: now, contactAt: now, isDemo: false, sections }));
    const bookmark = `/timeline?project=${project.id}`;
    await page.goto(address + bookmark);
    await expect(page.getByRole("heading", { name: "Pair with the private receiver" })).toBeVisible();
    expect(apiPaths.has(CHECKS_PATH)).toBe(false);
    expect(apiPaths.has(PLAN_DETAIL_PATH)).toBe(false);
    await page.getByLabel("Pairing code").fill("ABC123");
    await page.getByRole("button", { name: "Pair", exact: true }).click();
    await expect(page).toHaveURL(address + bookmark);
    await expect(page.getByRole("heading", { name: "Timeline", exact: true, level: 1 })).toBeVisible();
    await expect.poll(() => historyQueries).toBeGreaterThan(0);
    const views = page.getByRole("navigation", { name: "Views" });
    const viewport = page.viewportSize();
    if (viewport) {
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expect(page).toHaveURL(address + bookmark);
      await expect(views).toBeVisible();
      await page.setViewportSize(viewport);
    }
    const list = views.getByRole("link", { name: "List", exact: true });
    await list.focus();
    await page.keyboard.press("Enter");
    const listAddress = address + `/list?project=${project.id}`;
    await expect(page).toHaveURL(listAddress);
    await expect(list).toHaveAttribute("aria-current", "page");
    const timelineQueries = historyQueries;
    const sliceRow = page.getByRole("main").getByRole("link", { name: /fixture-plan\/1/ })
      .and(page.locator('[data-slice="fixture-plan/1"]'));
    await expect(sliceRow).toBeVisible();
    await expect(page.getByText("Plan details need a compatible source and receiver")).toBeVisible();
    expect(checkReads).toEqual([]);
    await sliceRow.click();
    const details = page.getByRole("dialog").or(page.getByRole("complementary", { name: "Slice details" }));
    await expect(details.getByRole("heading", { name: "fixture-plan/1", exact: true })).toBeVisible();
    const checkLink = page.getByRole("link", { name: "fixture/private-checks #42" });
    await expect(checkLink).toBeVisible();
    expect(checkReads).toEqual([{ project: project.id, ref: "fixture-plan/1" }]);
    reconnect = Promise.withResolvers<undefined>();
    await page.evaluate("window.dispatchEvent(new Event('online'))");
    await expect(page.getByRole("status")).toHaveText("Checking the receiver");
    await expect(checkLink).toHaveCount(0);
    expect(checkReads).toHaveLength(1);
    expect(await page.evaluate("JSON.stringify(localStorage).includes('fixture/private-checks')")).toBe(false);
    reconnect.resolve(undefined);
    await expect(checkLink).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(listAddress);
    await expect(list).toHaveAttribute("aria-current", "page");
    await page.getByRole("group", { name: "State" }).getByRole("button", { name: /^in progress/i }).click();
    await page.reload();
    await expect(page).toHaveURL(/status=in\+progress$/);
    await expect(sliceRow).toBeVisible();
    await views.getByRole("link", { name: "Board", exact: true }).click();
    await expect(page.getByRole("region", { name: "Board" }).getByRole("heading", { name: /^in progress/i })).toBeVisible();
    await views.getByRole("link", { name: "Graph", exact: true }).click();
    await expect(page.getByText(/Dependency edges are unavailable/)).toBeVisible();
    await page.getByRole("link", { name: "Needs you", exact: true }).click();
    await expect(page.getByText("Fixture private question")).toBeVisible();
    await expect(page.getByRole("button", { name: /reply|answer/i })).toHaveCount(0);
    await page.getByRole("banner").getByRole("button", { name: /^(Shared capacity left|Quota)/ }).click();
    await page.getByRole("group", { name: "Capacity" }).getByRole("link", { name: "Open Quota" }).click();
    await expect(page.getByText("Reset unknown")).toBeVisible();
    await page.getByRole("link", { name: "Retriever module settings", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
    const sources = page.getByRole("region", { name: "Fixture private project · Reporting sources" });
    await expect(sources).toContainText("Fixture Laptop");
    await expect(sources).toContainText("Partial coverage");
    await expect(page.getByRole("region", { name: "Sharing on this device" })).toContainText("This paired browser can read approved work.");
    await expect(page.getByRole("link", { name: "Back to Timeline" })).toHaveAttribute("href", bookmark);
    await page.goto(address + `/open-on-pc?project=${project.id}`);
    await expect(page.getByText("upshot dashboard", { exact: true })).toBeVisible();
    expect([...apiPaths].sort()).toEqual(["/api/events", "/api/pair", "/api/proof", HISTORY_PATH, WORKSPACE_PATH, CHECKS_PATH, PLAN_DETAIL_PATH].sort());
    await page.goto(address + "/plans?project=missing");
    await expect(page.getByText("This project is not on the dashboard")).toBeVisible();
    const projectQuery = `?project=${project.id}`;
    await page.goto(address + "/companion/plans" + projectQuery);
    await expect(page.getByRole("heading", { name: "Plans", level: 1, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "fixture-plan", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Full dashboard", exact: true }).click();
    await expect(page).toHaveURL(address + "/plans" + projectQuery);
    expect(historyQueries).toBe(timelineQueries);
    historyEnabled = true;
    await page.goto(address + bookmark);
    await expect.poll(() => historyReads).toBe(1);
    const metadataRefresh = () => page.waitForResponse(response => response.url() === address + HISTORY_PATH
      && response.request().method() === "GET");
    await metadataRefresh();
    expect(historyReads).toBe(1);
    const recorded = page.getByRole("button", { name: "Recorded planning", exact: true });
    const inspector = page.getByRole("complementary", { name: "Inspector" });
    await page.getByRole("button", { name: "Fixture private history", exact: true }).click();
    await expect(inspector.getByRole("heading", { name: "Fixture private history" })).toBeVisible();
    await expect(inspector.getByRole("link", { name: "Open plan" })).toHaveCount(0);
    await expect(page).toHaveURL(address + bookmark);
    await page.getByRole("button", { name: "Private history slice", exact: true }).click();
    await expect(inspector.getByRole("heading", { name: "Private history slice" })).toBeVisible();
    await expect(inspector.getByRole("link")).toHaveCount(0);
    await expect(page).toHaveURL(address + bookmark);
    await recorded.click();
    await expect(inspector.getByRole("heading", { name: "Recorded planning" })).toBeVisible();
    await expect(page).toHaveURL(address + bookmark);
    historyScope.revision = randomUUID();
    afterHistoryIndex = "replace";
    await expect.poll(() => historyReads, { timeout: 9_000 }).toBe(3);
    await expect(inspector.getByRole("heading", { name: "Recorded planning" })).toBeVisible();
    historyScope.revision = randomUUID();
    afterHistoryIndex = "withdraw";
    const removed = await page.waitForResponse(async response => {
      if (response.url() !== address + HISTORY_PATH || response.request().method() !== "GET") return false;
      const data: unknown = await response.json();
      return typeof data === "object" && data !== null && "scopes" in data && Array.isArray(data.scopes) && data.scopes.length === 0;
    });
    expect(await removed.json()).toMatchObject({ scopes: [] });
    expect(historyReads).toBe(4);
    await expect(recorded).toHaveCount(0);
    await expect(inspector.getByRole("heading", { name: "Right now" })).toBeVisible();
    historyEnabled = true;
    await expect.poll(() => historyReads, { timeout: 9_000 }).toBe(5);
    reconnect = Promise.withResolvers<undefined>();
    await page.evaluate("window.dispatchEvent(new Event('online'))");
    await expect(page.getByRole("status")).toHaveText("Checking the receiver");
    expect(historyReads).toBe(5);
    reconnect.resolve(undefined);
    await expect.poll(() => historyReads).toBe(6);
    expect(await page.evaluate("caches.match('/api/receiver/history/v1').then(Boolean)")).toBe(false);
    expect(await page.evaluate("JSON.stringify(localStorage).includes('Fixture private history')")).toBe(false);
    await page.goto(address + `/running?project=${project.id}`);
    const activity = page.getByText("Fixture private running task", { exact: true });
    await expect(activity).toBeVisible();
    await expect(page.getByText(/Last successful read/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Running 1" })).toHaveCount(0);
    await expect.poll(() => workspaceReads).toBeGreaterThan(0);
    await page.evaluate("navigator.serviceWorker.ready.then(() => undefined)");
    await expect.poll(() => page.evaluate("Boolean(navigator.serviceWorker.controller)")).toBe(true);
    expect(await page.evaluate("localStorage.getItem('upshot.last-data')")).toBeNull();
    reconnect = Promise.withResolvers<undefined>();
    await page.evaluate("window.dispatchEvent(new Event('online'))");
    await expect(page.getByRole("status")).toHaveText("Checking the receiver");
    await expect(page.getByText("Receiver unreachable", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Fixture (private|Laptop)/)).toHaveCount(0);
    reconnect.resolve(undefined);
    await expect(activity).toBeVisible();
    await context.setOffline(true);
    closeStream();
    await expect(page.getByText("Receiver unreachable", { exact: true })).toBeVisible();
    await expect(activity).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Receiver unreachable", { exact: true })).toBeVisible();
    await expect(page.getByText(/Fixture (private|Laptop)/)).toHaveCount(0);
    expect(await page.evaluate("localStorage.getItem('upshot.last-data')")).toBeNull();
    expect(await page.evaluate("caches.match('/api/receiver/workspace').then(Boolean)")).toBe(false);
    expect(await page.evaluate("caches.match('/api/slice-checks/v1').then(Boolean)")).toBe(false);
  } finally {
    reconnect?.resolve(undefined);
    await page.close();
    closeStream();
    server.server.closeAllConnections();
    await server.close();
  }
});

test("two tabs get the same change, and one that closes does not end the other", async ({ demo, page, context }) => {
  const { data: { sections } } = demo;
  const overview = sections.get("overview");
  if (overview?.name !== "overview") throw new Error("The demo has no overview.");
  const set = (verified: number) => { sections.set({ name: "overview", data: { ...overview.data, activeCount: { coverage: "complete", verified } } }); };
  await page.goto(demo.link());
  await opened(page);
  await page.goto(`${demo.address}/running`);
  const tab = await context.newPage();
  await tab.goto(`${demo.address}/running`);
  const running = (one: Page, count: number) => one.getByRole("button", { name: `${String(count)} running` }).or(one.getByRole("link", { name: `Running ${String(count)}` }));
  set(21);
  for (const one of [page, tab]) await expect(running(one, 21)).toBeVisible();
  await tab.close();
  set(22);
  await expect(running(page, 22)).toBeVisible();
});

test("the desktop's bar stays one line while the server is away, and its panel is accessible", async ({ demo, page }, { project }) => {
  test.skip(project.name !== "desktop", "This is the desktop's bar.");
  await page.goto(demo.link());
  await opened(page);
  await demo.stop();
  await expect(lost(page)).toBeVisible();
  for (const width of WIDTHS["desktop"] ?? []) {
    await page.setViewportSize({ width, height: 800 });
    // Linux has wider system fonts, so the same words need more room there.
    if (process.platform === "win32") expect((await boxOf(page.getByRole("banner"), "the bar")).height, String(width)).toBeLessThan(50);
    await lost(page).click();
    await expect(page.getByRole("group", { name: "Connection" })).toBeInViewport({ ratio: 1 });
    await expectSound(page, `the paused bar at ${String(width)}`);
    await page.keyboard.press("Escape");
  }
});

test.describe("the phone app", () => {
  test.beforeEach(({}, { project }) => { test.skip(project.name !== "phone", "Only a phone has the installed app."); });

  test("it opens while the PC is away with the last data and its time, and is live again when the PC is back", async ({ startDemo, page, context }) => {
    const known = { listener: "phone", identity: new Identity(), sessions: new PcSessions() } as const;
    const first = await startDemo(known);
    const port = Number(new URL(first.address).port);
    await openDemoPage(page, first);
    await opened(page);
    await page.evaluate("navigator.serviceWorker.ready.then(() => undefined)");
    expect(await page.evaluate("caches.keys().then(async (names) => (await Promise.all(names.map(async (name) => (await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname)))).flat())"))
      .toEqual(expect.arrayContaining(["/", "/app.js", "/index.css", "/manifest.webmanifest"]));
    await first.stop();
    await expect(page.getByRole("link", { name: /^Can't reach your PC\./ })).toBeVisible();

    await page.close();
    const again = await context.newPage();
    await again.clock.install();
    await again.goto(`${first.address}/needs-you`);
    await expect(title(again)).toHaveText("4 things need you");
    await expect(again.getByRole("link", { name: /^Can't reach your PC\. Showing what it sent at \d{2}:\d{2}\. Details$/ })).toBeVisible();
    for (const width of WIDTHS["phone"] ?? []) {
      await again.setViewportSize({ width, height: 800 });
      await expectSound(again, `offline at ${String(width)}`);
    }
    await openConnection(again);
    await expect(again.getByRole("dialog").getByText(CLOCK)).toBeVisible();
    await expectSound(again, "the connection sheet while the PC is away");
    for (const control of await again.getByRole("dialog").getByRole("button").all()) {
      const { width, height } = await boxOf(control, await control.innerText());
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    }
    await enlargeText(again);
    await expectSound(again, "the same with larger text");

    // Hold automatic reconnect while the replacement proxy starts, so Try again still has a job.
    await again.clock.pauseAt(new Date(await again.evaluate(() => Date.now()) + 1000));
    const second = await startDemo({ ...known, port });
    const overview = second.data.sections.get("overview");
    if (overview?.name !== "overview") throw new Error("The demo has no overview.");
    second.data.sections.set({ name: "overview", data: { ...overview.data, activeCount: { coverage: "complete", verified: 33 } } });
    await again.getByRole("button", { name: "Try again" }).click();
    await again.clock.resume();
    await expect(again.getByText("These projects are invented", { exact: false })).toBeVisible();
    await again.getByRole("button", { name: "Close" }).click();
    await expect(again.getByRole("link", { name: "Running 33" })).toBeVisible();
    await expect(again.getByRole("link", { name: /^Can't reach/ })).toBeHidden();
    const keys = await again.evaluate("caches.keys().then(async (names) => (await Promise.all(names.map(async (name) => (await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname)))).flat())");
    expect(z.array(z.string()).parse(keys).filter((path) => path.startsWith("/api/")), "no answer of the server is kept").toEqual([]);
  });

  test("a device that was removed keeps nothing", async ({ startDemo, page }) => {
    const server = await startDemo({ listener: "phone" });
    await openDemoPage(page, server);
    await opened(page);
    await page.evaluate("localStorage.setItem('upshot.draft', 'words that I typed')");
    await removePhone(server);
    await expect(page.getByRole("heading", { name: "You are signed out" })).toBeVisible();
    expect(await page.evaluate("Object.keys(localStorage)")).toEqual([]);
  });
});

for (const listener of ["pc", "phone"] as const) {
  test(`a server from a new build makes the page offer a reload, which keeps the drafts: ${listener}`, async ({ startDemo, page }) => {
    const folder = mkdtempSync(join(tmpdir(), "upshot build "));
    cpSync(BUILD, folder, { recursive: true });
    const info = z.looseObject({ build: z.string() }).parse(JSON.parse(readFileSync(join(folder, "build.json"), "utf8")));
    writeFileSync(join(folder, "build.json"), JSON.stringify({ ...info, build: "feedfeedfeed" }));
    const known = { listener, identity: new Identity(), sessions: new PcSessions() };
    const first = await startDemo(known);
    await openDemoPage(page, first);
    await opened(page);
    if (listener === "phone") await page.evaluate("navigator.serviceWorker.ready.then(() => undefined)");
    await page.evaluate("localStorage.setItem('upshot.draft', 'words that I typed'); window.isSamePage = true");
    await first.stop();
    await startDemo({ ...known, folder, port: Number(new URL(first.address).port) });

    await expect(connection(page)).toContainText("Updated", BACK);
    await openConnection(page);
    await expectSound(page, "the offer to reload");
    expect(await page.evaluate("window.isSamePage"), "the page does not reload by itself").toBe(true);
    await page.getByRole("button", { name: "Reload the page", exact: true }).click();
    await expect(connection(page)).toContainText("Demo", BACK);
    expect(await page.evaluate("document.querySelector('meta[name=upshot-build]').content")).toBe("feedfeedfeed");
    expect(await page.evaluate("localStorage.getItem('upshot.draft')")).toBe("words that I typed");
    rmSync(folder, { recursive: true });
  });
}

test("the demo command opens invented data beside the person's own server, and leaves nothing behind", async ({ installation, page }) => {
  const own = new URL(await installation.link());
  const { stdout } = await installation.next(["--demo", "--no-open"]);
  const link = /^http:\S+$/m.exec(stdout)?.[0] ?? "";
  expect(new URL(link).origin).not.toBe(own.origin);
  await page.goto(link);
  await opened(page);
  await expect(connection(page)).toContainText("Demo");
  const home = installation.file("demo-home");
  expect(existsSync(home)).toBe(true);
  expect((await installation.next(["--demo", "stop"])).stdout).toBe("The demo's server stopped, and its data is deleted.");
  expect(existsSync(home)).toBe(false);
  expect((await installation.next("status")).stdout).toContain(own.origin);
  await expect(connection(page)).toHaveText(/Offline|Paused/);
  await openConnection(page);
  await expect(page.getByText("upshot dashboard --demo")).toBeVisible();
});
