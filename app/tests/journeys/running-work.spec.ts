import { randomUUID } from "node:crypto";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { type AvailableProject, overviewOf, type ProjectSection } from "../../shared/project.ts";
import { openStore } from "../unit/store-fixture.ts";
import { opened, start, test as built } from "./built-server.ts";
import { enlargeText, expectSound, WIDTHS } from "./checks.ts";
import { test as served, watched as test } from "./demo-site.ts";
import type { DemoServer } from "../unit/demo-server.ts";

const ATLAS = `project:${idOf(0xa1)}` as const;
const GROVE = `project:${idOf(0xa2)}` as const;
const RELAY = `project:${idOf(0xa3)}` as const;
const UPSHOT = join(import.meta.dirname, "..", "..", "..", "tools", "upshot.mjs");
const isPhone = (name: string) => name === "phone";

function projectOf({ data: { sections } }: DemoServer, name: typeof ATLAS): AvailableProject {
  const section = sections.get(name);
  if (section === undefined || !("state" in section.data) || section.data.state !== "available") throw new Error(`The demo has no ${name}.`);
  return section.data;
}

/** Puts projects in place, with the overview that the server makes from them. */
function setProjects({ data: { sections } }: DemoServer, ...changed: ProjectSection[]): void {
  for (const project of changed) sections.set({ name: `project:${project.id}`, data: project });
  const all = sections.list("pc").flatMap((section): ProjectSection[] => "state" in section.data ? [section.data] : []);
  sections.set({ name: "overview", data: overviewOf(all) });
}

/** The demo with only these tasks running. */
function keepRunning(demo: DemoServer, keep: (title: string) => boolean): void {
  setProjects(demo, ...[ATLAS, GROVE, RELAY].map((name) => {
    const project = projectOf(demo, name);
    const tasks = project.tasks.map((task) => task.active && !keep(task.title) ? { ...task, active: false, state: "completed" as const, endedAt: task.reportedAt } : task);
    return { ...project, tasks, activeCount: { ...project.activeCount, verified: tasks.filter(({ active }) => active).length } };
  }));
}

async function openRunning(page: Page, demo: DemoServer): Promise<void> {
  await page.goto(demo.link());
  await opened(page);
  await page.goto(`${demo.address}/running`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Running");
}

/** The list below a heading. */
const group = (page: Page, title: RegExp) => page.getByRole("main").locator("section").filter({ has: page.getByRole("heading", { level: 2, name: title }) });

test("many tasks are listed with the quiet one first, then those that run, then those that wait @smoke", async ({ page, demo }, { project }) => {
  await openRunning(page, demo);
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([/^Quiet too long 1$/, /^Running 3$/, /^Waiting 5$/]);
  await expect(group(page, /^Quiet/)).toContainText("Backfill job with checkpoints");
  await expect(group(page, /^Quiet/)).toContainText(/Grove · Search index rebuild without downtime #2 · Implementation.*2h 11m.*No checkpoint for 48m\. Last: “Backfilled 3 of 8 shards” at \d\d:\d\d\. It may be stuck\./);
  const badges = group(page, /^Running/).getByRole("link", { name: /Sync status in the header/ });
  await expect(badges.getByRole("img", { name: "Antigravity" })).toBeVisible();
  await expect(badges).toContainText("Atlas · Offline sync and conflict handling #4 · Implementation");
  await expect(badges).toContainText("1m ago: Wiring the per-record badge states");
  await expect(badges).toContainText("44m");
  const waiting = group(page, /^Waiting/).getByRole("listitem");
  await expect(waiting).toContainText([/Answer.*41m/s, /Planning ended 35m ago.*Answer/s, /Answer.*23m/s, /Reply sent/, /In chat/]);
  await waiting.first().getByRole("link").click();
  await expect(page).toHaveURL(/\/question\?project=a?[0-9a-f]+&question=/);
  await page.goBack();
  await badges.click();
  await expect(page).toHaveURL(isPhone(project.name) ? /\/slice\?project=\w+&slice=sync%2F4$/ : /\/timeline\?project=\w+&plan=sync\.md&slice=sync%2F4$/);
});

test("a project's filter keeps only its work", async ({ page, demo }) => {
  await openRunning(page, demo);
  await page.goto(`${demo.address}/running?project=${idOf(0xa3)}`);
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([/^Running 1$/]);
  await expect(page.getByRole("main")).not.toContainText("Grove ·");
});

test("receiver plan summaries attach only exact work and drop it back to Running when a slice disappears @smoke", async ({ page, demo }) => {
  const atlas = projectOf(demo, ATLAS);
  const readAt = demo.data.now();
  const current = atlas.tasks.find(one => one.state === "started" && one.active);
  if (!current) throw new Error("The demo needs a running task.");
  const project: AvailableProject = {
    ...atlas, plans: [], slices: [], planVersions: [],
    tasks: [
      { ...current, id: "summary-match", title: "Reported work", sliceRef: "partial-rollout/1", machine: "Desktop", quietSince: null },
      { ...current, id: "summary-miss", title: "Other live work", sliceRef: "partial-rollout/10", machine: "Laptop", quietSince: null },
    ],
    summary: { coverage: "available", source: "Desktop", lastRead: readAt, expiresAt: readAt + 60_000,
      plans: [{ key: "partial-rollout", state: "active", slices: [{ id: "1", state: "in progress" }] }] },
  };
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  setProjects(demo, project);
  await openRunning(page, demo);
  await page.goto(`${demo.address}/running?project=${project.id}`);
  const tree = group(page, /^Atlas plans$/);
  await expect(tree).toContainText("Source Desktop");
  await expect(tree).toContainText("Reported work");
  await expect(tree).not.toContainText("Other live work");
  await expect(tree.getByRole("link")).toHaveCount(0);
  await expect(group(page, /^Running/)).toContainText("Other live work");
  const savedProject = `JSON.parse(localStorage.getItem("upshot.last-data") ?? "null")?.sections.find(
    section => section.name === ${JSON.stringify(ATLAS)})?.data`;
  await expect.poll(async () => page.evaluate(`Boolean((${savedProject})?.tasks.some(task => task.id === "summary-match"))`)).toBe(true);
  expect(await page.evaluate(`Boolean((${savedProject})?.summary)`)).toBe(false);
  await expectSound(page, "compact plan summaries");
  setProjects(demo, { ...project, summary: { coverage: "available", source: "Desktop", lastRead: readAt,
    expiresAt: readAt + 60_000, plans: [{ key: "partial-rollout", state: "active", slices: [] }] } });
  await expect(tree).not.toContainText("Reported work");
  await expect(group(page, /^Running/)).toContainText("Reported work");
  setProjects(demo, project);
  await expect(tree).toContainText("Reported work");
});

test("one task, then none", async ({ page, demo }) => {
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  keepRunning(demo, (title) => title.startsWith("Key rotation"));
  await openRunning(page, demo);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("listitem")).toContainText("Key rotation with an overlap window");
  keepRunning(demo, () => false);
  await expect(page.getByRole("heading", { name: "Nothing is running" })).toBeVisible();
  await expectSound(page, "nothing runs");
});

test("a list that may lack tasks says which project was not read, and never that nothing runs", async ({ page, demo }) => {
  const atlas = projectOf(demo, ATLAS);
  const grove = projectOf(demo, GROVE);
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  keepRunning(demo, () => false);
  setProjects(
    demo,
    { ...projectOf(demo, RELAY), activeCount: { coverage: "incomplete", verified: 0 }, sources: { ...projectOf(demo, RELAY).sources, assignments: "partial" } },
    { id: grove.id, name: grove.name, state: "unavailable", reason: "no-answer" },
    { ...projectOf(demo, ATLAS), tasks: atlas.tasks.map((task, index) => index < 2 ? { ...task, active: true, state: "started" as const, evidence: "stale" as const } : { ...task, active: false }) },
  );
  demo.data.sections.markStale(ATLAS, "timeout");
  await openRunning(page, demo);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "No running task is known" })).toBeVisible();
  await expect(main).toContainText("Project unavailable: Grove. Some activity may be missing.");
  await expect(main).toContainText("Relay. Only reported tasks are shown.");
  await expect(main).not.toContainText("could not be read.");
  await expect(main).toContainText("2 more tasks began and have not reported for an hour or more.");
  await expect(main).toContainText(/Old data: Atlas could not be read again\. Its tasks are as of \d\d:\d\d\./);
  await expectSound(page, "the incomplete list");
});

test("both Running views explain report gaps and recover when coverage is complete @smoke", async ({ page, demo }, { project }) => {
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  keepRunning(demo, () => false);
  const atlas = projectOf(demo, ATLAS);
  const grove = projectOf(demo, GROVE);
  const relay = projectOf(demo, RELAY);
  const patch = (project: AvailableProject, sources: Partial<AvailableProject["sources"]>): AvailableProject => ({
    ...project, activeCount: { coverage: "incomplete", verified: 0 }, sources: { ...project.sources, ...sources },
  });
  setProjects(demo,
    patch(atlas, { assignments: "stale", assignmentsObservedAt: new Date(demo.data.now() - 3_600_000).toISOString(), assignmentsReadFailed: true }),
    patch(grove, { assignments: "unavailable", assignmentsObservedAt: null }),
    patch(relay, { assignments: "partial" }),
  );
  await openRunning(page, demo);
  const main = page.getByRole("main");
  const panel = page.getByRole("group", { name: "Running tasks" });
  if (isPhone(project.name)) await expect(page.getByRole("link", { name: "Running 0+" })).toBeVisible();
  else await page.getByRole("button", { name: "At least 0 running" }).click();
  for (const view of isPhone(project.name) ? [main] : [main, panel]) {
    await expect(view).toContainText("No running task is known");
    await expect(view).toContainText(/Last task report from Atlas at \d\d:\d\d/);
    await expect(view).toContainText("Some task reports from Atlas could not be read.");
    await expect(view).toContainText("No task reports from Grove.");
    await expect(view).toContainText("Relay. Only reported tasks are shown.");
  }
  if (isPhone(project.name)) {
    await page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: "Grove" }).click();
    await expect(main).toContainText("No task reports from Grove.");
    await expect(main).not.toContainText(/Last task report from Atlas|Only reported tasks|could not be read/);
  }
  setProjects(demo, atlas, grove, relay);
  await expect(main).toContainText("Nothing is running");
  await expect(main).not.toContainText("No task reports");
  if (!isPhone(project.name)) await expect(panel).toContainText("Nothing is running.");
  if (isPhone(project.name)) await page.getByRole("navigation", { name: "Project" }).getByRole("link", { name: "All" }).click();
  setProjects(demo, patch(atlas, { assignments: "available" }), patch(grove, { assignments: "stale", assignmentsObservedAt: null }));
  for (const view of isPhone(project.name) ? [main] : [main, panel]) {
    await expect(view).toContainText("Atlas. Only reported tasks are shown.");
    await expect(view).toContainText("Task reports from Grove are out of date.");
  }
});

test("with every task ended in data that is old, nobody can say that nothing runs", async ({ page, demo }, { project }) => {
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  keepRunning(demo, () => false);
  demo.data.sections.markStale(ATLAS, "timeout");
  await openRunning(page, demo);
  await expect(page.getByRole("heading", { name: "No running task is known" })).toBeVisible();
  if (isPhone(project.name)) {
    await expect(page.getByRole("link", { name: "Running 0 with cached data" })).toBeVisible();
  } else {
    await page.getByRole("button", { name: "0 running with cached data" }).click();
    await expect(page.getByRole("group", { name: "Running tasks" })).toContainText("No running task is known.");
  }
});

test("markup and long words in what an agent wrote stay text, at every width", async ({ page, demo }, { project }) => {
  const atlas = projectOf(demo, ATLAS);
  const markup = `<img src=x onerror="document.title='broken'"> **bold** ${"unbroken".repeat(20)}`;
  setProjects(demo, {
    ...atlas, name: `<b>Atlas</b>${"x".repeat(60)}`,
    tasks: atlas.tasks.map((task) => task.active ? { ...task, title: markup, sliceRef: null, role: "Session" as const, source: "claude-hook" as const, harness: "claude-code", poolIds: [], note: markup } : task),
  });
  await openRunning(page, demo);
  const row = group(page, /^Running/).getByRole("listitem").filter({ hasText: "<b>Atlas</b>" }).first();
  await expect(row).toContainText("<img src=x onerror=");
  await expect(row.getByRole("img", { name: "Claude" })).toBeVisible();
  await expect(row.getByRole("link"), "a session without a slice leads nowhere").toHaveCount(0);
  await expect(page).toHaveTitle("Running · Upshot");
  for (const width of WIDTHS[project.name] ?? []) {
    await page.setViewportSize({ width, height: 800 });
    await expectSound(page, `long words at ${String(width)}`);
  }
  await enlargeText(page);
  await expectSound(page, "long words with larger text");
});

test("the desktop's panel lists the tasks that its number counts, and each leads to its slice or question", async ({ page, demo }, { project }) => {
  test.skip(isPhone(project.name), "This is the desktop's bar.");
  await openRunning(page, demo);
  const opener = page.getByRole("button", { name: "7 running" });
  const panel = page.getByRole("group", { name: "Running tasks" });
  await opener.click();
  await expect(panel.getByRole("listitem")).toHaveCount(7);
  await expect(panel.getByRole("listitem").first()).toContainText(/Backfill job with checkpoints.*quiet 48m/);
  await expect(panel.getByRole("listitem").last()).toContainText("waits 9m");
  await panel.getByRole("link", { name: /Key rotation/ }).click();
  await expect(page).toHaveURL(/\/timeline\?project=\w+&plan=keys\.md&slice=keys%2F2$/);
  await expect(panel).toBeHidden();
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  keepRunning(demo, () => false);
  await page.getByRole("button", { name: "0 running" }).click();
  await expect(panel).toContainText("Nothing is running.");
});

/** A browser reports each request to a server that is away, so this one does not check for errors on the page. */
served("while the PC is away both lists date their counts, and their times stand still", async ({ page, demo }, { project }) => {
  await openRunning(page, demo);
  await expect(group(page, /^Running/)).toBeVisible();
  const panel = page.getByRole("group", { name: "Running tasks" });
  if (!isPhone(project.name)) await page.getByRole("button", { name: "7 running" }).click();
  await demo.stop();
  await expect(page.getByRole("main").getByRole("heading", { level: 2, name: /^Running at \d\d:\d\d 3$/ })).toBeVisible({ timeout: 15_000 });
  await expect(group(page, /^Running/)).toContainText(/At \d\d:\d\d: Wiring the per-record badge states.*since \d\d:\d\d/);
  await expect(group(page, /^Quiet/)).toContainText(/No checkpoint since \d\d:\d\d\./);
  if (!isPhone(project.name)) {
    await expect(page.getByRole("button", { name: /^7 running at \d\d:\d\d$/ })).toBeVisible();
    await expect(panel).toContainText(/Disconnected\. Showing activity as of \d\d:\d\d/);
  } else {
    await expect(page.getByRole("link", { name: /^Running 7 at \d\d:\d\d$/ })).toBeVisible();
  }
  await expectSound(page, "the list while the PC is away");
});

for (const complete of [true, false]) {
  served(`a disconnected ${complete ? "complete" : "partial"} empty list is dated in both views`, async ({ page, demo }, { project }) => {
    demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
    keepRunning(demo, () => false);
    if (!complete) {
      const atlas = projectOf(demo, ATLAS);
      setProjects(demo, { ...atlas, activeCount: { coverage: "incomplete", verified: 0 }, sources: { ...atlas.sources, assignments: "partial" } });
    }
    await openRunning(page, demo);
    const panel = page.getByRole("group", { name: "Running tasks" });
    if (!isPhone(project.name)) await page.getByRole("button", { name: complete ? "0 running" : "At least 0 running" }).click();
    await demo.stop();
    const empty = complete ? /^Nothing ran at \d\d:\d\d\.?$/ : /^No running task was known at \d\d:\d\d\.?$/;
    await expect(page.getByRole("heading", { name: empty })).toBeVisible({ timeout: 15_000 });
    if (!isPhone(project.name)) await expect(panel.getByText(empty)).toBeVisible();
  });
}

served("a cold disconnect has no Running time or empty count", async ({ page, demo }) => {
  await page.route("**/api/events", (route) => route.abort());
  await page.goto(demo.link().replace("/#", "/running#"));
  await expect(page.getByText("The dashboard is not answering")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Showing activity as of|Nothing ran at|0 running/)).toHaveCount(0);
});

/** The whole way: a file that another process writes, the server's worker, the stream and the page. */
built("a task that an agent reports shows with its checkpoint, and goes when it ends, without a reload @smoke", async ({ installation, app: page }) => {
  const { id } = openStore(installation.home).register("Atlas");
  await page.goto(new URL("/running", page.url()).href);
  await page.evaluate("window.isSamePage = true");
  const run = randomUUID();
  const publish = async (...more: string[]) => {
    const result = await start([UPSHOT, "dashboard", "publish", "--run", run, "--id", "backfill", "--attempt", "a1", "--project", id, ...more], installation.home).done;
    expect(result).toMatchObject({ code: 0, stderr: "" });
  };
  await publish("--state", "started", "--harness", "codex", "--note", "Copied 3 of 8 shards");
  const row = page.getByRole("main").getByRole("listitem").filter({ hasText: "Copied 3 of 8 shards" });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toContainText("Atlas");
  await expect(row.getByRole("img", { name: "Codex" })).toBeVisible();
  await publish("--state", "completed");
  await expect(row).toBeHidden({ timeout: 15_000 });
  expect(await page.evaluate("window.isSamePage")).toBe(true);
});

served("combined activity shows both machines and expires in a disconnected browser @smoke", async ({ page, startDemo }) => {
  const demo = await startDemo({ scenario: "combined", isDemo: false });
  await page.clock.install({ time: new Date(demo.data.now()) });
  await openRunning(page, demo);
  const running = group(page, /^Running/);
  await expect(running).toContainText("Desktop");
  await expect(running).toContainText("Laptop");
  await expect(group(page, /^Machine waits/)).toContainText("worker-sync/28");
  await expect(page.getByRole("main")).toContainText("Spare PC · Atlas · offline · Last contact");
  await page.context().setOffline(true);
  await page.clock.fastForward(61_000);
  await expect(running).not.toContainText("Desktop");
  await expect(running).not.toContainText("Laptop");
  await expect(group(page, /^Machine waits/)).toHaveCount(0);
});
