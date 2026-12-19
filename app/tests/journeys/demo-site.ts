import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { mergeTests, test as base } from "@playwright/test";

import type { DemoScenario } from "../../demo/index.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { sectionSchema } from "../../shared/sections.ts";
import { type DemoServer, type DemoServerOptions, startDemoServer } from "../unit/demo-server.ts";
import { BUILD } from "./built-server.ts";
import { test as checked } from "./checks.ts";

type Start = (options?: Partial<DemoServerOptions>) => Promise<DemoServer>;

/** Gives a test servers over invented data in this process, with the built page. They stop when the test ends. */
export const test = base.extend<{ scenario: DemoScenario; startDemo: Start; demo: DemoServer }>({
  scenario: ["busy", { option: true }],
  startDemo: async ({}, use) => {
    const root = mkdtempSync(join(tmpdir(), "upshot journey "));
    const servers: DemoServer[] = [];
    await use(async (options = {}) => {
      const server = await startDemoServer({ home: join(root, String(servers.length)), folder: BUILD, ...options });
      servers.push(server);
      return server;
    });
    await Promise.all(servers.map((server) => server.stop()));
    rmSync(root, { recursive: true, maxRetries: 10, retryDelay: 100 });
  },
  demo: async ({ startDemo, scenario }, use) => { await use(await startDemo({ scenario })); },
});

/** The same, for a test that fails when the page reports an error. The page goes before its server does, or it would report that. */
export const watched = mergeTests(test, checked).extend({
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await use(page);
  },
});

/** Gives a project another name in every section that has it. */
export function rename({ data: { sections } }: DemoServer, from: string, to: string): void {
  for (const section of sections.list("pc")) {
    const text = JSON.stringify(section).replaceAll(`"name":${JSON.stringify(from)}`, `"name":${JSON.stringify(to)}`);
    sections.set(sectionSchema.parse(JSON.parse(text)));
  }
}

/** Changes a project on the server, which sends it to the page. */
export function editProject({ data: { sections } }: DemoServer, id: string, change: (project: AvailableProject) => Partial<AvailableProject>): void {
  const section = sections.get(`project:${id}`);
  if (section === undefined || !("state" in section.data) || section.data.state !== "available") throw new Error("The demo has no such project.");
  sections.set({ name: `project:${id}`, data: { ...section.data, ...change(section.data) } });
}

/** Says whether the server has read every project, as `openDataCore` does. */
export function setReady({ data: { sections } }: DemoServer, ready: boolean): void {
  const server = sections.get("server");
  if (server?.name !== "server") throw new Error("The demo has no server section.");
  sections.set({ name: "server", data: { ...server.data, ready } });
}
