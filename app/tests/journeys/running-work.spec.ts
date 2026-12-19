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
    { ...projectOf(demo, RELAY), activeCount: { coverage: "incomplete", verified: 0 } },
    { id: grove.id, name: grove.name, state: "unavailable", reason: "no-answer" },
    { ...projectOf(demo, ATLAS), tasks: atlas.tasks.map((task, index) => index < 2 ? { ...task, active: true, state: "started" as const, evidence: "stale" as const } : { ...task, active: false }) },
  );
  demo.data.sections.markStale(ATLAS, "timeout");
  await openRunning(page, demo);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "No running task is known" })).toBeVisible();
  await expect(main).toContainText("Not read: Grove. Tasks there are missing from this list.");
  await expect(main).toContainText("not every task report of Relay could be read");
  await expect(main).toContainText("2 more tasks began and have not reported for an hour or more.");
  await expect(main).toContainText(/Old data: Atlas could not be read again\. Its tasks are as of \d\d:\d\d\./);
  await expectSound(page, "the incomplete list");
});

test("with every task ended in data that is old, nobody can say that nothing runs", async ({ page, demo }) => {
  demo.data.sections.set({ name: "inbox", data: { questions: [], replies: [], readPlans: [] } });
  keepRunning(demo, () => false);
  demo.data.sections.markStale(ATLAS, "timeout");
  await openRunning(page, demo);
  await expect(page.getByRole("heading", { name: "No running task is known" })).toBeVisible();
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
served("while the PC is away the list says from when it is, and its times stand still", async ({ page, demo }) => {
  await openRunning(page, demo);
  await expect(group(page, /^Running/)).toBeVisible();
  await demo.stop();
  await expect(page.getByRole("main").getByRole("heading", { level: 2, name: /^Running at \d\d:\d\d 3$/ })).toBeVisible({ timeout: 15_000 });
  await expect(group(page, /^Running/)).toContainText(/At \d\d:\d\d: Wiring the per-record badge states.*since \d\d:\d\d/);
  await expect(group(page, /^Quiet/)).toContainText(/No checkpoint since \d\d:\d\d\./);
  await expectSound(page, "the list while the PC is away");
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
