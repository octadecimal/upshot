import { randomUUID } from "node:crypto";

import { buildDemo, buildReceiverDemo, type DemoScenario, type ReceiverDemo } from "../../demo/index.ts";
import { isSameSource } from "../../shared/plan.ts";
import { isHubSection } from "../../shared/sections.ts";
import { buildPhoneHub, readPlanSet } from "../builder/index.ts";
import { openDatabase } from "../database/index.ts";
import { seedItems } from "../hub-items/index.ts";
import { seedInbox } from "../inbox/index.ts";
import { readPlan } from "../plans/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { SectionStore } from "../sections/index.ts";
import type { DataCore } from "./index.ts";

export interface DemoCoreOptions {
  /** A temporary folder. The database is made there, so that a demo never reaches a member's data. */
  home: string;
  build: string;
  version: string;
  runId?: string;
  scenario?: DemoScenario;
  receiverDemo?: ReceiverDemo;
}

/** The same as `openDataCore`, over invented data whose clock stands still. */
export function openDemoCore({ home, build, version, runId = randomUUID(), scenario = "combined", receiverDemo }: DemoCoreOptions): DataCore {
  const reader = { content: readPlan, set: readPlanSet };
  const demo = receiverDemo === undefined ? buildDemo(scenario, reader) : buildReceiverDemo(receiverDemo, reader);
  let now = demo.now - STALE_FOR;
  const sections = new SectionStore(() => now);
  for (const content of demo.sections) sections.set(content);
  now = demo.now;
  // What a paired phone gets of each Hub, by the same function as over real data.
  if (receiverDemo === undefined) {
    for (const content of demo.sections) {
      if (!isHubSection(content)) continue;
      const { section } = buildPhoneHub(content.data, []);
      const items = demo.phoneActivity?.[section.id] ?? [];
      sections.set({ name: `phone-hub:${section.id}`,
        data: section.status === "available" ? { ...section, activity: { ...section.activity, items: [...items] } } : section });
    }
  }
  for (const content of demo.sections) if (!demo.stale.includes(content.name)) sections.set(content);
  for (const name of demo.stale) sections.markStale(name, "timeout");
  sections.set({ name: "server", data: { runId, version, build, ready: true, startedAt: new Date(now).toISOString() } });
  const database = openDatabase(openPrivateFolder(home, { create: true }).path);
  for (const { name, data } of demo.sections) if (name === "inbox") seedInbox(database, data);
  if (demo.kept !== undefined) seedItems(database, demo.kept.project, demo.kept.items);
  return {
    home,
    isDemo: true,
    ...(receiverDemo === undefined ? {} : { receiverDemo }),
    sections,
    database,
    plan: (projectId, plan, source) => demo.documents.find((one) => one.projectId === projectId && one.plan === plan && isSameSource(one.source, source)) ?? null,
    isRegistered: (projectId) => demo.sections.some(({ name }) => name === `project:${projectId}`),
    now: () => demo.now,
    refresh: () => Promise.resolve(),
    close: () => {
      database.close();
      return Promise.resolve();
    },
  };
}

const STALE_FOR = 12 * 60_000;
