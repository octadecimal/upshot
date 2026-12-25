import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, expect, type BrowserContext, type Page } from "@playwright/test";

import { readLocalHistory } from "../../server/builder/index.ts";
import { openRegistry, publishObservation } from "../../server/library/index.ts";
import { HistoryFeed } from "../../server/machines/history-feed.ts";
import { REPORT_CONSENT } from "../../server/machines/index.ts";
import type { ActivityReport } from "../../shared/activity-report.ts";
import { COMPANION_POSITION_PREFIX, changeRead } from "../../shared/companion-changes.ts";
import { detailCopy, detailIndex, PLAN_DETAIL_PATH } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { WORKSPACE_PATH, workspaceView } from "../../shared/receiver-workspace.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { receiverConsentPath, SNAPSHOT_DISCLOSURE } from "../../shared/snapshot-consent.ts";
import { HISTORY_PATH, historyCopy, historyIndex } from "../../shared/timeline-history.ts";
import { serveBrowser, test } from "./demo-site.ts";
import { checkout, planPrivate, quotaPrivate, receiverFixture, receiverHost, receiverOrigin, report, sourceFixture } from "./receiver-fixture.ts";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const question = "Should the synthetic survey use the north site?";
const optionPrivate = "Synthetic private answer option";
const dashboardAlias = "https://dashboard.example.test/";
const personalAlias = "https://personal.example.test/";
const companionAlias = "https://companion.example.test/";
const unknown = "Current activity unknown";

const atlasSlices = [
  ["1", "Map tile storage", "merged in #101", "", "Keep downloaded tiles in a bounded local store."],
  ["2", "Save trail geometry", "merged in #102", "Slice 1", "Record trail coordinates for later use."],
  ["3", "Download queue", "merged in #103", "Slice 1", "Resume downloads after losing service."],
  ["Aa", "Cache the walking route", "in progress", "Slice 2, Slice 3", "Store the route and nearby map tiles together."],
  ["5", "Show download progress", "in progress", "Slice 3", "Show how much of the map is available offline."],
  ["6", "Retry missing tiles", "proposed", "Slice 5", "Retry incomplete downloads on reconnect."],
  ["7", "Verify an offline walk", "authorized on Dec 22, 2026", "Slice Aa, Slice 5", "Check the route with the device in airplane mode."],
] as const;

function atlasPlans(routeTitle: string) {
  const markdown = "# Offline maps\n\n**Status:** active\n\n[Planning index](../plans.md)\n\n## Slices\n\n"
    + atlasSlices.map(([id, title, status, depends, summary]) => `### Slice ${id}: ${id === "Aa" ? routeTitle : title}\n\n`
      + `- **Status:** ${status}\n`
      + (id === "Aa" ? "- **Merge:** after testing\n" : "")
      + (depends ? `- **Depends on:** ${depends}\n` : "")
      + `\n**Outcome** ${summary}\n\n`).join("");
  return { "offline-maps": { title: "Offline maps", markdown } };
}

async function shortcuts(context: BrowserContext) {
  for (const [alias, destination] of [[personalAlias, "/plans"], [dashboardAlias, "/plans"], [companionAlias, "/companion"]] as const) {
    await context.route(alias, route => route.fulfill({ status: 302, headers: { location: receiverOrigin + destination } }));
  }
}

async function pair(page: Page, receiver: Awaited<ReturnType<typeof receiverFixture>>, name: string, alias: string) {
  const { code } = await receiver.command({ action: "viewer-code" });
  assert.ok(code);
  await page.goto(alias);
  await page.getByLabel("Name for this browser").fill(name);
  await page.getByLabel("Pairing code").fill(code);
  const paired = page.waitForResponse(response => response.url() === receiverOrigin + "/api/pair" && response.ok());
  await page.getByRole("button", { name: "Pair", exact: true }).click();
  const { token } = signInSchema.parse(await (await paired).json());
  return { token, code };
}

async function readWorkspace(page: Page, token: string) {
  return workspaceView.parse(await page.evaluate(async ({ path, token }) => {
    const response = await fetch(path, { headers: { authorization: "Bearer " + token } });
    if (!response.ok) throw new Error("Fixture workspace read failed: " + String(response.status));
    if (response.headers.get("cache-control") !== "no-store") throw new Error("Workspace is cacheable.");
    return response.json();
  }, { path: WORKSPACE_PATH, token }));
}

async function readDetails(page: Page, token: string, project: string) {
  const path = PLAN_DETAIL_PATH;
  const headers = { authorization: "Bearer " + token };
  const index = detailIndex.parse(await page.evaluate(async ({ path, headers }) =>
    (await fetch(path, { headers })).json(), { path, headers }));
  const revision = index.projects.find(row => row.project === project)?.revision;
  assert.ok(revision);
  return detailCopy.parse(await page.evaluate(async ({ path, headers, body }) => (await fetch(path, {
    method: "POST", headers: { ...headers, "content-type": "application/json" }, body,
  })).json(), { path, headers, body: JSON.stringify({ project, revision }) }));
}

async function visitDestinations(page: Page) {
  for (const shortcut of [personalAlias, dashboardAlias]) {
    await page.goto(shortcut);
    await expect(page).toHaveURL(receiverOrigin + "/plans");
    await page.getByRole("link", { name: "Timeline", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Timeline", exact: true, level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Companion", exact: true })).toHaveCount(0);
    await page.goto(companionAlias);
    await expect(page).toHaveURL(receiverOrigin + "/companion");
    await page.getByRole("link", { name: "Full dashboard", exact: true }).click();
    await expect(page).toHaveURL(receiverOrigin + "/plans");
  }
  await page.goto(companionAlias);
  await expect(page).toHaveURL(receiverOrigin + "/companion");
  await expect(page.getByRole("heading", { name: "Running", exact: true, level: 1 })).toBeVisible();
}

test("paired Dashboard updates titles, exact checks and child proofs without a plan reload", async ({ startDemo }, info) => {
  const viewport = info.project;
  test.skip(viewport.name !== "desktop", "This journey uses separate paired browser profiles and exercises all comparison widths.");
  test.setTimeout(140_000);
  const root = mkdtempSync(join(tmpdir(), "upshot-restored-receiver-"));
  let offset = 0;
  const now = () => Date.now() + offset;
  const sha = "a".repeat(40);
  let retry = false;
  const receiver = await receiverFixture(root, now, path => {
    assert.ok(path.startsWith("/repos/Team/Atlas/"));
    const data = path.endsWith("/pulls/42") ? { state: "open", number: 42, head: { sha }, base: { repo: { full_name: "Team/Atlas" } } }
      : path.includes("/check-runs?") ? { total_count: 1, check_runs: [{ id: retry ? 2 : 1, app: { id: 1 }, check_suite: { id: 1 },
        name: "Browser journeys", head_sha: sha, status: retry ? "queued" : "completed", conclusion: retry ? null : "failure",
        started_at: new Date(now() - 500).toISOString(), completed_at: retry ? null : new Date(now()).toISOString() }] }
        : { sha, total_count: 0, statuses: [] };
    return Promise.resolve({ status: 200, headers: {
      "x-ratelimit-remaining": "4000", "x-ratelimit-reset": String(Math.ceil((now() + hour) / 1000)),
    }, data });
  });
  try {
    await receiver.start();
    const sourceApp = await startDemo({ scenario: "combined" });
    const source = sourceFixture(sourceApp, receiver.transport, now, "Desktop");
    try {
      const atlas = checkout(sourceApp.data.home, "atlas", true, {
        origin: "https://github.com/Team/Atlas", plans: atlasPlans("Cache the walking route"),
      });
      const identity = (await receiver.status()).machines.identity;
      const { code } = await receiver.command({ action: "invite", label: "Fixture receiver" });
      assert.ok(identity && code);
      await source.sender.pair(code, source.label);
      const { project } = await receiver.command({ action: "project-add", label: "Atlas", fingerprint: atlas.fingerprint, senders: [source.id] });
      assert.ok(project);
      const grant = source.sender.offer(identity, atlas.project.id, atlas.fingerprint);
      expect(await source.sender.poll()).toBe(true);
      await receiver.command({ action: "approve", grant, project, fingerprint: atlas.fingerprint, consentVersion: REPORT_CONSENT });
      await source.sender.poll();
      source.sender.summaryConsent(grant, true);
      await source.sender.pollSummaries();
      await receiver.command({ action: "summary-select", project, grant, previous: null, consentVersion: SUMMARY_CONSENT });
      await source.sender.pollSummaries();
      const peer = source.store.read().peers[0];
      assert.ok(peer);
      const publish = async () => {
        expect(await source.sender.syncWorkspaceDecisions(peer, [], source.approvals)).toBe(true);
        await source.sender.pollSummaries();
        await source.sender.details.poll();
      };
      await publish();
      const activity = (state: "started" | "pending", child: boolean): ActivityReport => {
        const at = now(), childKey = "e".repeat(64);
        const base = report(grant, source.label, at, false);
        return { ...base, version: 3 as const, children: { coverage: child ? "partial" as const : "complete" as const,
          proofs: child ? [{ key: childKey, environment: "d".repeat(64), t3: true, observedAt: at }] : [] },
        assignments: base.assignments.map(row => row.kind === "current" ? { ...row, state, t3Key: childKey,
          reference: { kind: "slice", key: "offline-maps/Aa" } } : row) };
      };
      expect(await source.sender.sendReport(grant, activity("started", true))).toBe(true);
      await serveBrowser({}, async ({ args }) => {
        const edge = process.platform === "win32" && process.env["PLAYWRIGHT_BROWSERS_PATH"] === undefined;
        const browser = await chromium.launch({ ...(edge ? { channel: "msedge" } : {}), args: [
          ...args, "--host-resolver-rules=MAP " + receiverHost + " 127.0.0.1:" + String(receiver.browserPort),
        ] });
        try {
          const viewer = await browser.newPage();
          const limited = await browser.newPage();
          viewer.setDefaultTimeout(10_000);
          limited.setDefaultTimeout(10_000);
          const { token } = await pair(viewer, receiver, "Walking planner", receiverOrigin + "/plans");
          await pair(limited, receiver, "Activity observer", receiverOrigin + "/companion");
          const graphPath = receiverOrigin + "/graph?project=" + project + "&plan=offline-maps";
          const holdCopy = Promise.withResolvers<undefined>();
          const detailUrl = "**" + PLAN_DETAIL_PATH;
          await viewer.route(detailUrl, async route => {
            if (route.request().method() === "POST") await holdCopy.promise;
            await route.continue();
          });
          try {
            await viewer.goto(graphPath);
            await expect(viewer.getByText("Loading plan details", { exact: true })).toBeVisible();
            await expect(viewer.getByText("Dependency edges are unavailable")).toHaveCount(0);
            await expect(viewer.getByText("Plan details unavailable from the source")).toHaveCount(0);
          } finally {
            holdCopy.resolve(undefined);
          }
          const graph = viewer.getByRole("group", { name: "Dependency graph" });
          const route = graph.locator('[data-slice="offline-maps/Aa"]');
          await expect(graph.locator("[data-edge]")).toHaveCount(8);
          await viewer.unroute(detailUrl);
          await expect(route).toContainText("Cache the walking route");
          await expect(route).toContainText(/1\+ sub/);
          await route.click();
          const rail = viewer.getByRole("complementary", { name: "Slice details" });
          await expect(rail.getByRole("heading", { name: "Cache the walking route" })).toBeVisible();
          for (const [width, height] of [[1280, 800], [1425, 900], [2000, 739]] as const) {
            await viewer.setViewportSize({ width, height });
            expect(await viewer.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(width);
          }
          const registry = openRegistry(sourceApp.data.home);
          registry.publishPull(atlas.project.id, { run: randomUUID(), number: 42, repository: "Team/Atlas", refs: ["offline-maps/Aa"], published: now() }, false);
          await publish();
          await expect(route).toContainText("CI · 1 failed", { timeout: 25_000 });
          const initial = await readDetails(viewer, token, project);
          retry = true;
          offset += 35_000;
          await publish();
          const renewed = await readDetails(viewer, token, project);
          expect(renewed.project.revision).toBe(initial.project.revision);
          expect(renewed.project.expiresAt).toBeGreaterThan(initial.project.expiresAt ?? 0);
          offset += 30_000;
          await expect(route).toContainText("CI · 1 pending", { timeout: 25_000 });
          const sliceAddress = "&slice=offline-maps%2FAa";
          for (const view of ["list", "board", "graph", "plan", "timeline"] as const) {
            expect(await source.sender.sendReport(grant, activity("started", true))).toBe(true);
            await viewer.goto(`${receiverOrigin}/${view}?project=${project}&plan=offline-maps${sliceAddress}`);
            await expect(viewer.getByText("Cache the walking route", { exact: true }).first()).toBeVisible();
            await expect(viewer.getByRole("banner").getByText("1+ sub", { exact: true })).toBeVisible();
            if (view === "timeline") await expect(viewer.locator('[aria-label="Plan data"]')).toContainText(/Current plan details · Desktop · Read /);
            for (const [width, height] of [[1280, 800], [1425, 900], [2000, 739]] as const) {
              await viewer.setViewportSize({ width, height });
              await viewer.screenshot({ path: info.outputPath(`receiver-${view}-${String(width)}.png`), animations: "disabled" });
            }
          }
          await publish();
          await viewer.goto(graphPath + sliceAddress);
          await expect(route).toContainText("CI · 1 pending", { timeout: 25_000 });
          await expect(route).toContainText("Cache the walking route");
          expect(await source.sender.sendReport(grant, activity("started", true))).toBe(true);
          await expect(route).toContainText(/1\+ sub/);
          expect(await source.sender.sendReport(grant, activity("pending", true))).toBe(true);
          await expect(route).not.toContainText(/1\+ sub/);
          const running = viewer.getByRole("banner").getByRole("button", { name: /running/i });
          await running.click();
          await expect(viewer.getByRole("group", { name: "Running tasks" })).toContainText("At least 1 running subagent");
          await running.click();
          expect(await source.sender.sendReport(grant, activity("pending", false))).toBe(true);
          await running.click();
          await expect(viewer.getByRole("group", { name: "Running tasks" })).not.toContainText("At least 1 running subagent");
          await running.click();
          await viewer.getByRole("link", { name: "Plan", exact: true }).click();
          await expect(viewer.getByRole("main").getByRole("heading", { name: "Cache the walking route", level: 3 })).toBeVisible();
          await viewer.goBack();
          await expect(route).toHaveAttribute("aria-current", "true");
          const local = await browser.newPage();
          local.setDefaultTimeout(10_000);
          await local.goto(sourceApp.link());
          await expect(local.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
          await local.goto(sourceApp.address + "/settings?section=machines");
          const details = local.getByRole("switch", { name: /^Share plan details for atlas$/i });
          await expect(details).toBeChecked();
          await details.click();
          await publish();
          await expect(viewer.getByText("Plan details sharing is off at the source")).toBeVisible();
          await expect(viewer.getByText("Cache the walking route", { exact: true })).toHaveCount(0);
          await expect(graph).toHaveCount(0);
          await expect(viewer.getByText("Current summary", { exact: false })).toBeVisible();
          await limited.goto(graphPath);
          await expect(limited.getByText("Plan details sharing is off at the source")).toBeVisible();
          await local.close();
        } finally { await browser.close(); }
      });
    } finally { await source.stop(); }
  } finally {
    await receiver.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test("two PCs and a phone share activity and only the approved last-known feeds", async ({ startDemo }, { project: viewport }) => {
  test.skip(viewport.name !== "desktop", "This journey opens both widths in independent browser profiles.");
  test.setTimeout(180_000);
  const root = mkdtempSync(join(tmpdir(), "upshot-combined-receiver-"));
  const home = join(root, "receiver");
  mkdirSync(home);
  let wall = Date.now();
  const now = () => wall;
  const receiver = await receiverFixture(home, now);
  const sources: ReturnType<typeof sourceFixture>[] = [];
  try {
    await receiver.start();
    const desktopApp = await startDemo({ scenario: "combined" });
    const laptopApp = await startDemo({ scenario: "combined" });
    const desktop = sourceFixture(desktopApp, receiver.transport, now, "Desktop");
    const laptop = sourceFixture(laptopApp, receiver.transport, now, "Laptop");
    sources.push(desktop, laptop);
    const atlasDesktop = checkout(desktopApp.data.home, "atlas");
    const atlasLaptop = checkout(laptopApp.data.home, "atlas");
    const atlasLab = checkout(laptopApp.data.home, "atlas-lab");
    const unresolved = checkout(desktopApp.data.home, "unresolved", false);
    const silent = checkout(laptopApp.data.home, "silent");
    const off = checkout(desktopApp.data.home, "off");
    const identity = (await receiver.status()).machines.identity;
    assert.ok(identity);
    for (const source of sources) {
      const { code } = await receiver.command({ action: "invite", label: "Fixture receiver" });
      assert.ok(code);
      await source.sender.pair(code, source.label);
    }
    const add = async (label: string, fingerprint: string, ...senders: typeof sources) => {
      const { project } = await receiver.command({ action: "project-add", label, fingerprint, senders: senders.map(row => row.id) });
      assert.ok(project);
      return project;
    };
    const atlas = await add("Atlas", atlasDesktop.fingerprint, desktop, laptop);
    const lab = await add("Atlas Lab", atlasLab.fingerprint, laptop);
    const missing = await add("Unresolved", unresolved.fingerprint, desktop);
    const silentProject = await add("Silent", silent.fingerprint, laptop);
    const disabled = await add("Sharing disabled", off.fingerprint, desktop);
    const grant = async (source: typeof desktop, checkout: typeof atlasDesktop, project: string) => {
      const id = source.sender.offer(identity, checkout.project.id, checkout.fingerprint);
      expect(await source.sender.poll()).toBe(true);
      await receiver.command({ action: "approve", grant: id, project,
        fingerprint: checkout.fingerprint, consentVersion: REPORT_CONSENT });
      expect(await source.sender.poll()).toBe(true);
      assert.ok(source.store.read().grants.find(row => row.id === id)?.approval);
      return id;
    };
    const desktopGrant = await grant(desktop, atlasDesktop, atlas);
    const laptopGrant = await grant(laptop, atlasLaptop, atlas);
    const labGrant = await grant(laptop, atlasLab, lab);
    const missingGrant = await grant(desktop, unresolved, missing);
    await grant(laptop, silent, silentProject);
    const disabledGrant = await grant(desktop, off, disabled);
    await receiver.command({ action: "revoke", id: disabledGrant });
    const childKey = "e".repeat(64);
    const send = async (source: typeof desktop, id: string, wait = false) => {
      // A fresh fixture report must also be fresh on the browser's advancing clock.
      wall = Math.max(wall + 10, Date.now());
      const activity = report(id, source.label, now(), wait);
      if (id === desktopGrant || id === laptopGrant) {
        activity.version = 3;
        activity.children = { coverage: "partial", proofs: [{
          key: childKey, environment: "d".repeat(64), t3: true, observedAt: now(),
        }] };
        activity.assignments = activity.assignments.map(row => id === desktopGrant ? { ...row, t3Key: childKey } : row);
      }
      expect(await source.sender.sendReport(id, activity)).toBe(true);
    };
    const publishWork = () => Promise.all([send(desktop, desktopGrant, true), send(laptop, laptopGrant)]);
    await publishWork();
    await send(laptop, labGrant);
    await send(desktop, missingGrant);
    const selectSummary = async (source: typeof desktop, grant: string, project: string) => {
      source.sender.summaryConsent(grant, true);
      await source.sender.pollSummaries();
      await receiver.command({ action: "summary-select", project, grant, previous: null, consentVersion: SUMMARY_CONSENT });
      await source.sender.pollSummaries();
    };
    await selectSummary(desktop, desktopGrant, atlas);
    await selectSummary(laptop, labGrant, lab);
    await selectSummary(desktop, missingGrant, missing);

    await serveBrowser({}, async ({ args }) => {
      const edge = process.platform === "win32" && process.env["PLAYWRIGHT_BROWSERS_PATH"] === undefined;
      const browser = await chromium.launch({ ...(edge ? { channel: "msedge" } : {}), args: [
        ...args, "--host-resolver-rules=MAP " + receiverHost + " 127.0.0.1:" + String(receiver.browserPort),
      ] });
      try {
        const admin = await browser.newPage();
        const first = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const second = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        admin.setDefaultTimeout(10_000);
        first.setDefaultTimeout(10_000);
        second.setDefaultTimeout(10_000);
        await Promise.all([shortcuts(first), shortcuts(second)]);
        const desktopPage = await first.newPage();
        const laptopPage = await second.newPage();
        const phone = await first.newPage();
        await phone.setViewportSize({ width: 390, height: 844 });
        const traces: string[] = [];
        const workspaceReads: string[] = [];
        for (const context of [first, second]) {
          context.on("request", request => { traces.push(request.url()); });
          context.on("response", async response => {
            if (response.url() === receiverOrigin + WORKSPACE_PATH && response.ok()) {
              try { workspaceReads.push(await response.text()); } catch { /* A navigation can cancel a read. */ }
            }
          });
        }
        const trusted = await pair(desktopPage, receiver, "Approved viewer", personalAlias);
        const other = await pair(laptopPage, receiver, "Activity-only viewer", companionAlias);
        await expect(desktopPage).toHaveURL(receiverOrigin + "/plans");
        await expect(laptopPage).toHaveURL(receiverOrigin + "/companion");
        await Promise.all([desktopPage, laptopPage, phone].map(visitDestinations));

        const local = await browser.newPage();
        for (const pc of [desktopApp, laptopApp]) {
          await local.goto(pc.link());
          await local.getByRole("link", { name: "Timeline", exact: true }).click();
          await expect(local.getByRole("heading", { name: "Timeline", exact: true, level: 1 })).toBeVisible();
          await expect(local.getByRole("link", { name: "Open on this PC", exact: true })).toHaveCount(0);
          await local.getByRole("link", { name: "Settings", exact: true }).click();
          await expect(local.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
        }

        // The preceding browser checks may outlast the short-lived task reports.
        await publishWork();
        // The quiet project makes global coverage partial. Exact filters recover
        // complete counts without pulling in the similarly named project.
        await publishWork();
        const filter = desktopPage.getByRole("combobox", { name: "Filter by project" });
        await filter.selectOption(atlas);
        await expect(desktopPage.getByLabel("2 running", { exact: true })).toBeVisible();
        await expect.poll(() => receiver.activityTrace.split("\n").some(line =>
          line.includes('"name":"project:' + atlas + '"') && line.includes('"subagents":{"coverage":"partial","verified":1')
          && line.includes('"verifiedChildUntil":'))).toBe(true);
        await expect(desktopPage.getByText("Waiting for CI")).toBeVisible();
        await expect(desktopPage).toHaveURL(receiverOrigin + "/companion?project=" + atlas);
        await desktopPage.getByRole("link", { name: "Full dashboard", exact: true }).click();
        await desktopPage.getByRole("link", { name: "Timeline", exact: true }).click();
        await expect(desktopPage).toHaveURL(receiverOrigin + "/timeline?project=" + atlas);
        const peer = desktop.store.read().peers[0];
        assert.ok(peer);
        const syncHistory = () => desktop.sender.syncWorkspaceDecisions(peer, [], desktop.approvals);
        expect(await syncHistory()).toBe(true);
        await desktop.sender.details.poll();
        const details = await readDetails(desktopPage, trusted.token, atlas);
        expect(details.project.coverage).toBe("current");
        expect(details.plans[0]?.slices[0]?.summary.text).toBe(planPrivate);
        wall += 10;
        const history = desktopPage.waitForResponse(response => response.url() === receiverOrigin + HISTORY_PATH
          && response.request().method() === "POST");
        const registry = openRegistry(desktopApp.data.home);
        publishObservation(registry, { version: 1, projectId: atlasDesktop.project.id, runId: randomUUID(), observedAt: now(), assignments: [{
          id: "survey-recorded", attemptId: "survey-recorded-1", state: "completed", sliceRef: "survey/Aa",
          startedAt: now() - 50, endedAt: now() - 25, title: "private source note excluded from Timeline",
        }] }, now());
        const feed = new HistoryFeed(desktop.sender, { sampleHistory: () => undefined,
          localHistory: (project, _scope, key, signal) => readLocalHistory({ project, root: null, key, signal, store: registry.store, now: now(),
            titles: { plans: [{ name: "survey.md", title: "Synthetic history title" }], slices: [] } }) });
        try {
          feed.changed();
          const evidence = historyCopy.parse(await (await history).json()).records;
          expect(evidence.plans[0]?.[1]).toBe("Synthetic history title");
          expect(evidence.groups[0]?.[6]).toEqual([["start", now() - 50], ["end", now() - 25, "completed"]]);
          expect(JSON.stringify(evidence)).not.toContain("private source note");
        } finally { await feed.close(); }
        await local.goto(desktopApp.address + "/settings?section=machines");
        const detailSwitch = local.getByRole("switch", { name: /^Share plan details for atlas$/i });
        await expect(detailSwitch).toBeChecked();
        await expect(local.getByText(/Excerpts may reveal sensitive information/)).toBeVisible();
        await detailSwitch.click();
        await expect(detailSwitch).not.toBeChecked();
        await local.reload();
        await expect(detailSwitch).not.toBeChecked();
        await detailSwitch.click();
        await expect(detailSwitch).toBeChecked();
        await local.reload();
        const historySwitch = local.getByRole("switch", { name: /^Share Timeline history for atlas$/i });
        await expect(historySwitch).toBeChecked();
        await historySwitch.click();
        await expect(historySwitch).not.toBeChecked();
        expect(await desktop.sender.publishHistory(desktopGrant, () => assert.fail("Disabled history must not be read"))).toBe("disabled");
        const cleared = desktopPage.waitForResponse(async response => response.ok() && response.url() === receiverOrigin + HISTORY_PATH
          && response.request().method() === "GET" && historyIndex.parse(await response.json()).scopes.length === 0);
        expect(await syncHistory()).toBe(true);
        expect((await cleared).ok()).toBe(true);
        await local.close();
        await publishWork();
        const reported = desktopPage.getByRole("region", { name: "Timeline", exact: true });
        const tasks = reported.locator('.tl-row[data-look="task"]').filter({ has: desktopPage.getByRole("button", { name: "survey/Aa", exact: true }) });
        await expect(tasks.filter({ hasText: "Desktop" })).toBeVisible();
        await expect(tasks.filter({ hasText: "Laptop" })).toBeVisible();
        await expect(tasks).toHaveCount(2);
        await desktopPage.getByRole("banner").getByRole("button", { name: /running/i }).click();
        const runningPanel = desktopPage.getByRole("group", { name: "Running tasks" });
        await expect(runningPanel.getByText("At least 1 running subagent", { exact: true })).toBeVisible();
        await runningPanel.getByRole("link", { name: "Open Running" }).click();
        await expect(desktopPage.getByRole("main").getByText("At least 1 running subagent", { exact: true })).toBeVisible();
        await expect(desktopPage.getByRole("main").getByText("survey/Aa", { exact: true })).toHaveCount(2);
        await send(laptop, labGrant);
        await desktopPage.goto(receiverOrigin + "/timeline?project=" + lab);
        await expect(tasks.filter({ hasText: "Laptop" })).toBeVisible();
        await expect(tasks.filter({ hasText: "Desktop" })).toHaveCount(0);
        await Promise.all([desktopPage, phone].map(async page => {
          await page.goto(receiverOrigin + "/companion/plans?project=" + missing);
          await expect(page.getByRole("heading", { name: "Unresolved", exact: true })).toBeVisible();
          await expect(page.getByText("Plan summary unavailable", { exact: true })).toBeVisible();
          await expect(page.getByRole("heading", { name: "Plan summaries are not shared" })).toHaveCount(0);
          await page.getByRole("link", { name: "Full dashboard", exact: true }).click();
          await expect(page.getByRole("main")).toContainText("Plan summary unavailable");
        }));
        await desktopPage.goto(receiverOrigin + "/companion?project=" + disabled);
        await expect(desktopPage.getByRole("main")).toContainText(/sharing is off|no activity is shared/i);
        await desktopPage.goto(receiverOrigin + "/companion?project=" + atlas.slice(0, -1));
        await expect(desktopPage.getByRole("main")).toContainText(/project.*unavailable/i);

        await desktop.stop();
        wall += minute + 5000;
        await send(laptop, laptopGrant);
        const running = receiverOrigin + "/companion?project=" + atlas;
        await phone.goto(running);
        await expect(phone.getByRole("heading", { name: "Activity coverage is partial" })).toBeVisible();
        await expect(phone.getByLabel(/\d running/)).toHaveCount(0);
        await expect(phone.getByRole("list", { name: "Activity coverage by project and computer" }))
          .toContainText(/Atlas.*Desktop.*Report expired/i);
        await expect(phone.getByRole("list", { name: "Running tasks" })).toContainText("Laptop");
        expect(await phone.evaluate<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(390);
        await desktopPage.goto(receiverOrigin + "/running?project=" + atlas);
        await expect(desktopPage.getByRole("main")).toContainText(/Desktop.*report expired/i);
        await expect(desktopPage.getByRole("main").getByText("survey/Aa", { exact: true })).toHaveCount(1);
        await laptop.stop();
        wall += minute + 5000;
        await phone.reload();
        await expect(phone.getByRole("heading", { name: unknown })).toBeVisible({ timeout: 12_000 });
        await Promise.all([desktopPage, phone].map(async page => {
          await page.goto(receiverOrigin + "/companion/plans?project=" + missing);
          await expect(page.getByRole("heading", { name: "Unresolved", exact: true })).toBeVisible();
          await expect(page.getByText("Plan summary unavailable", { exact: true })).toBeVisible();
          await expect(page.getByRole("heading", { name: "Plan summaries are not shared" })).toHaveCount(0);
        }));
        desktop.start();
        desktop.sender.summaryConsent(missingGrant, false);
        await desktop.sender.pollSummaries();
        expect(desktop.sender.summaryStatus(missingGrant)).toBe("off");
        await expect(phone.getByRole("heading", { name: "Plan summaries are not shared" })).toBeVisible();
        await expect(phone.getByText("Plan summary unavailable", { exact: true })).toHaveCount(0);
        for (const [page, token] of [[phone, trusted.token], [laptopPage, other.token]] as const) {
          expect(await readWorkspace(page, token)).toMatchObject({ snapshots: [],
            availability: { plans: "off", questions: "off", quota: "off" } });
        }

        laptop.start();
        await publishWork();
        const advanceFeeds = async (rounds: number) => {
          for (let i = 0; i < rounds; i++) {
            wall += 2500;
            await desktop.pollFeeds();
          }
        };
        await advanceFeeds(1);
        const openedQuestion = desktop.inbox.ask(desktop.agent, {
          projectId: atlasDesktop.project.id, plan: "survey.md", sliceRef: "survey/1",
          text: question, detail: null, options: [{ id: "site", label: optionPrivate, effect: null, suggested: true }],
          allowText: true, answerIn: "dashboard",
        });
        const resetAt = now() + 4 * hour;
        const quota = desktop.quota(resetAt);
        const review = { disclosureVersion: SNAPSHOT_DISCLOSURE } as const;
        for (const feed of ["plans", "questions"] as const) desktop.approvals.change({
          action: "offer-project", feed, grant: desktopGrant, ...review, revision: desktop.approvals.settings().revision,
        });
        desktop.approvals.change({ action: "offer-quota", ...quota, ...review, revision: desktop.approvals.settings().revision });
        await advanceFeeds(10);
        await admin.goto(receiver.adminOrigin);
        await admin.getByLabel("Receiver admin ticket").fill((await receiver.ticket()).ticket);
        await admin.getByLabel("Receiver admin ticket").press("Enter");
        await admin.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Devices" }).click();
        const sharing = admin.getByRole("region", { name: "Snapshot sharing" });
        for (const name of ["Saved plans", "Open questions", "Quota"]) {
          const row = sharing.getByRole("article").filter({ has: admin.getByText(name, { exact: true }) });
          await row.getByRole("checkbox", { name: /^Approved viewer\b/ }).check();
          await row.getByRole("button", { name: "Review selection" }).click();
          await expect(admin.getByRole("dialog")).toContainText("Approved viewer");
          await admin.getByRole("button", { name: "Save permission" }).click();
          await expect(row.getByText("Selected audience", { exact: true })).toBeVisible();
        }
        await advanceFeeds(4);
        for (const row of desktop.approvals.settings().records) {
          assert.ok(row.selection, `No selection for ${row.offer.target.feed}`);
          desktop.approvals.change({ action: "confirm", id: row.offer.id, generation: row.selection.scope.generation,
            ...review, revision: desktop.approvals.settings().revision });
        }
        await advanceFeeds(3);
        desktop.quota(resetAt);
        await advanceFeeds(15);
        const snapshots = await readWorkspace(phone, trusted.token);
        expect(snapshots.snapshots.map(row => row.kind).sort()).toEqual(["plans", "questions", "quota"]);
        const plans = snapshots.snapshots.find(row => row.kind === "plans");
        const questions = snapshots.snapshots.find(row => row.kind === "questions");
        const allowance = snapshots.snapshots.find(row => row.kind === "quota");
        assert.ok(plans && questions && allowance);
        expect(plans.expiresAt).toBe(plans.lastRead + 3 * day);
        expect(questions.expiresAt).toBe(questions.lastRead + day);
        expect(allowance.expiresAt).toBe(resetAt);
        expect(allowance.reading.remainingPercent).toBe(63);
        expect(questions.questions.map(row => row.text)).toEqual([question]);
        expect((await readWorkspace(laptopPage, other.token)).snapshots).toEqual([]);
        // The source lane is explicitly driven by this fixture. Let its current read lapse
        // after the retained copy is published, without sending further plan reads.
        wall += 30_000;
        await desktop.sender.pollSummaries();
        await desktop.sender.details.poll();
        const approved = await readDetails(desktopPage, trusted.token, atlas);
        expect(approved.project.coverage).toBe("current");
        wall += 61_000;
        const retained = await readDetails(desktopPage, trusted.token, atlas);
        expect(retained.project.coverage).toBe("last-known");
        expect(retained.project.revision).toBe(approved.project.revision);
        const plansPath = "/list?project=" + atlas;
        await desktopPage.goto(receiverOrigin + plansPath);
        await expect(desktopPage.getByText("Last known plan details", { exact: false })).toBeVisible();
        await expect(desktopPage.getByRole("heading", { name: planPrivate, exact: true })).toBeVisible();
        await expect(desktopPage.getByRole("main").locator('[data-slice="survey/1"]')).toBeVisible();
        await desktopPage.getByRole("main").locator('[data-slice="survey/1"]').click();
        await expect(desktopPage.getByRole("complementary", { name: "Slice details" })).toContainText("survey/1");
        await laptopPage.goto(receiverOrigin + plansPath);
        await expect(laptopPage.getByRole("heading", { name: "Plans unavailable" })).toBeVisible();
        await expect(laptopPage.getByText("Plan details permission required")).toBeVisible();
        // Both projects publish the same plan and slice keys. Match the bookmark by project ID.
        await laptop.sender.pollSummaries();
        await laptopPage.goto(receiverOrigin + "/board?project=" + lab);
        const laptopBoard = laptopPage.getByRole("main");
        await expect(laptopBoard.getByRole("heading", { name: "Atlas Lab", exact: true, level: 2 })).toBeVisible();
        await expect(laptopBoard.getByRole("region", { name: "Board" }).locator('[data-slice="survey/1"]')).toBeVisible();
        await desktopPage.goto(receiverOrigin + "/needs-you?project=" + atlas);
        await desktopPage.getByRole("link").filter({ hasText: question }).click();
        const questionAddress = desktopPage.url();
        await expect(desktopPage.getByRole("heading", { name: question })).toBeVisible();
        await expect(desktopPage.getByRole("button", { name: /reply|answer/i })).toHaveCount(0);
        await laptopPage.goto(questionAddress);
        await expect(laptopPage.getByRole("heading", { name: "Question unavailable" })).toBeVisible();
        await desktopPage.goto(receiverOrigin + "/quota");
        await expect(desktopPage.getByRole("main")).toContainText("63%");
        await expect(desktopPage.getByRole("main")).toContainText("Reading expires");
        await laptopPage.goto(receiverOrigin + "/quota");
        await expect(laptopPage.getByRole("heading", { name: "No shared quota readings" })).toBeVisible();
        const questionSelection = desktop.approvals.settings().records.find(row => row.offer.target.feed === "questions")?.selection;
        assert.ok(questionSelection);
        wall += 10;
        expect(await desktop.sender.publishWorkspaceFrom(() => ({
          action: "workspace-update", version: 1, scope: questionSelection.scope, sentAt: now(),
          result: { kind: "failed", readAt: now() },
        }))).toBe(true);
        const failedRenewal = (await readWorkspace(desktopPage, trusted.token)).snapshots.find(row => row.kind === "questions");
        expect(failedRenewal).toEqual({ ...questions, refresh: "unknown" });
        await send(laptop, laptopGrant);
        await phone.goto(running);
        await expect(phone.getByRole("heading", { name: "Activity coverage is partial" })).toBeVisible();
        await expect(phone.getByRole("navigation", { name: "Workspace" }).getByLabel("1 known shared question")).toBeVisible();
        await expect(phone.getByText("Question refresh failed · Earlier copy shown")).toBeVisible();
        const lastKnown = snapshots.snapshots.map(row => row.kind === "questions" ? { ...row, refresh: "unknown" } : row);
        await desktopPage.goto(questionAddress);
        await expect(desktopPage.getByRole("main")).toContainText("Refresh unknown");
        await expect(desktopPage.getByRole("heading", { name: question })).toBeVisible();
        const viewerSettings = receiverOrigin + "/settings?section=devices";
        await phone.goto(viewerSettings);
        await expect(phone.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
        await expect(phone.getByRole("region", { name: "Sharing on this device" })).toContainText("Available");
        await laptopPage.goto(viewerSettings);
        await expect(laptopPage.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
        await expect(laptopPage.getByRole("region", { name: "Sharing on this device" })).not.toContainText("Available");
        await expect(laptopPage.getByRole("heading", { name: "Paired viewers", includeHidden: true })).toHaveCount(0);
        await desktop.stop();
        await laptop.stop();
        wall += minute + 5000;
        await phone.close();
        const freshPhone = await first.newPage();
        await freshPhone.setViewportSize({ width: 390, height: 844 });
        await freshPhone.goto(running);
        await expect(freshPhone.getByRole("heading", { name: unknown })).toBeVisible();
        await expect(freshPhone.getByText(question, { exact: true })).toHaveCount(1);
        await expect(freshPhone.getByText(/Open at last report/)).toBeVisible();
        await expect(freshPhone.getByRole("heading", { name: "Last known plans" })).toBeVisible();
        const main = (await freshPhone.getByRole("main").innerText()).toLowerCase();
        expect(main.indexOf(question.toLowerCase())).toBeLessThan(main.indexOf("last known plans"));
        expect((await readWorkspace(freshPhone, trusted.token)).snapshots).toEqual(lastKnown);
        await laptopPage.goto(running);
        await expect(laptopPage.getByRole("heading", { name: unknown })).toBeVisible();
        await expect(laptopPage.getByText(question, { exact: true })).toHaveCount(0);
        await expect(laptopPage.getByRole("heading", { name: "Last known plans" })).toHaveCount(0);
        await expect(freshPhone.getByRole("button", { name: /reply|enqueue|start work|change sharing/i })).toHaveCount(0);

        for (const [method, path] of [["POST", receiverConsentPath], ["POST", "/api/command/receiver"],
          ["POST", "/api/inbox/send"], ["POST", "/api/settings/machines"], ["GET", "/api/plan-text"]] as const) {
          expect(await freshPhone.evaluate(async ({ method, path, token }) => (await fetch(path, {
            method, headers: { authorization: "Bearer " + token, ...(method === "POST" ? { "content-type": "application/json" } : {}) },
            ...(method === "POST" ? { body: "{}" } : {}),
          })).status, { method, path, token: trusted.token })).toBe(404);
        }
        const excluded = [planPrivate, quotaPrivate, optionPrivate, root];
        const storage = await freshPhone.evaluate("JSON.stringify({ local: {...localStorage}, session: {...sessionStorage} })");
        const saved = await freshPhone.evaluate(() => Object.keys(localStorage).map(key => ({ key, cursor: localStorage.getItem(key) })));
        expect(saved.some(({ key }) => key === "upshot.sign-in")).toBe(true);
        const positions = saved.filter(({ key }) => key !== "upshot.sign-in");
        expect(positions.length).toBeGreaterThan(0);
        for (const { key, cursor } of positions) {
          expect(key.startsWith(COMPANION_POSITION_PREFIX)).toBe(true);
          expect(cursor).not.toBeNull();
          expect(changeRead.safeParse({ project: key.slice(COMPANION_POSITION_PREFIX.length), cursor }).success).toBe(true);
        }
        expect(await freshPhone.evaluate("Object.keys(sessionStorage)")).toEqual([]);
        expect(JSON.stringify(storage)).not.toContain(question);
        expect(workspaceReads.length).toBeGreaterThan(0);
        for (const marker of excluded) expect(workspaceReads.join("\n")).not.toContain(marker);
        expect(receiver.activityTrace).toContain('"event":"section"');
        for (const marker of [...excluded, question, '"snapshots":', '"remainingPercent":']) {
          expect(receiver.activityTrace).not.toContain(marker);
        }
        const cached: string[] = await freshPhone.evaluate("(async () => Promise.all((await caches.keys()).map(async key => "
          + "(await (await caches.open(key)).keys()).map(request => request.url))).then(rows => rows.flat()))()");
        expect(cached.every(url => !new URL(url).pathname.startsWith("/api/"))).toBe(true);
        for (const value of [trusted.code, other.code, trusted.token, other.token, question]) {
          expect(traces.some(url => url.includes(value))).toBe(false);
        }
        expect(traces.filter(url => new URL(url).pathname.startsWith("/api/"))
          .every(url => new URL(url).origin === receiverOrigin)).toBe(true);

        desktop.start();
        desktop.inbox.withdraw(desktop.agent, openedQuestion.id, "answered-in-chat");
        await advanceFeeds(10);
        await desktop.stop();
        const needs = receiverOrigin + "/companion/needs-you?project=" + atlas;
        await freshPhone.goto(needs);
        await expect(freshPhone.getByText("No open questions in this snapshot.")).toBeVisible();
        const empty = (await readWorkspace(freshPhone, trusted.token)).snapshots.find(row => row.kind === "questions");
        assert.ok(empty);
        expect(empty.questions).toEqual([]);
        wall = resetAt;
        expect((await readWorkspace(freshPhone, trusted.token)).snapshots.some(row => row.kind === "quota")).toBe(false);
        wall = empty.expiresAt;
        await freshPhone.reload();
        const coverage = freshPhone.getByRole("region", { name: "Question coverage" });
        await expect(coverage.getByText("Question snapshot expired")).toBeVisible();
        await expect(coverage.getByText("Desktop", { exact: true })).toBeVisible();
        expect((await readWorkspace(freshPhone, trusted.token)).snapshots.map(row => row.kind)).toEqual(["plans"]);

        receiver.disconnect();
        await expect(freshPhone.getByRole("heading", { name: "Cannot reach the receiver" })).toBeVisible({ timeout: 20_000 });
        await expect(freshPhone.getByText("Atlas", { exact: true })).toHaveCount(0);
        receiver.reconnect();
        await freshPhone.goto(running);
        await expect(freshPhone.getByRole("heading", { name: "Last known plans" })).toBeVisible();
        const viewers = (await receiver.command({ action: "viewer-list" })).viewers;
        const narrowed = viewers?.find(row => row.name === "Activity-only viewer");
        assert.ok(narrowed);
        await receiver.command({ action: "viewer-revoke", id: narrowed.id });
        await expect(laptopPage.getByRole("heading", { name: /you are signed out/i })).toBeVisible();
        const quotaApproval = desktop.approvals.settings().records.find(row => row.offer.target.feed === "quota");
        assert.ok(quotaApproval);
        desktop.approvals.change({ action: "withdraw", id: quotaApproval.offer.id, revision: desktop.approvals.settings().revision });
        await receiver.stop();
        await receiver.start();
        expect((await receiver.status()).access.address).toBe(receiverOrigin);
        await freshPhone.goto(running);
        await expect(freshPhone.getByRole("heading", { name: unknown })).toBeVisible();
        expect((await readWorkspace(freshPhone, trusted.token)).snapshots).toEqual([]);
        desktop.start();
        laptop.start();
        const recoveryStarted = performance.now();
        await publishWork();
        desktop.quota(now() + 4 * hour);
        await advanceFeeds(13);
        await expect(freshPhone.getByLabel("2 running", { exact: true })).toBeVisible();
        const recoveryMs = Math.round(performance.now() - recoveryStarted);
        test.info().annotations.push({ type: "fixture recovery", description: `${String(recoveryMs)} ms from first replacement through feed polling to visible work` });
        const recovered = (await readWorkspace(freshPhone, trusted.token)).snapshots;
        expect(recovered.map(row => row.kind).sort()).toEqual(["plans", "questions"]);
        expect(recovered.every(row => row.lastRead > empty.lastRead)).toBe(true);
        expect(recovered.find(row => row.kind === "questions")?.questions).toEqual([]);
        await laptopPage.goto(companionAlias);
        await expect(laptopPage.getByRole("heading", { name: "Pair with the private receiver" })).toBeVisible();
        const questionApproval = desktop.approvals.settings().records.find(row => row.offer.target.feed === "questions");
        assert.ok(questionApproval);
        desktop.approvals.change({ action: "withdraw", id: questionApproval.offer.id, revision: desktop.approvals.settings().revision });
        await advanceFeeds(3);
        const afterWithdrawal = await readWorkspace(freshPhone, trusted.token);
        expect(afterWithdrawal.availability.questions).toBe("off");
        expect(afterWithdrawal.snapshots.map(row => row.kind)).toEqual(["plans"]);
        const freshPlans = recovered.find(row => row.kind === "plans");
        assert.ok(freshPlans);
        await desktop.stop();
        await laptop.stop();
        wall = freshPlans.expiresAt;
        expect((await readWorkspace(freshPhone, trusted.token)).snapshots).toEqual([]);
      } finally {
        await browser.close();
      }
    });
    for (const file of readdirSync(home, { withFileTypes: true, recursive: true })) {
      if (!file.isFile()) continue;
      const content = readFileSync(join(file.parentPath, file.name));
      for (const text of [question, optionPrivate, planPrivate, quotaPrivate]) expect(content.includes(text)).toBe(false);
    }
  } finally {
    await Promise.all(sources.map(source => source.stop()));
    await receiver.close();
    rmSync(root, { recursive: true, maxRetries: 10, retryDelay: 100 });
  }
});
