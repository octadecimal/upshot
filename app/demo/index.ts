import type { PhoneHubActivityItem } from "../shared/hub.ts";
import type { PlanDocument } from "../shared/plan.ts";
import { overviewOf, type AvailableProject, type ProjectSection } from "../shared/project.ts";
import { isRunning } from "../shared/timeline/index.ts";
import { isProjectSection, type Section, type SectionContent, type SectionName } from "../shared/sections.ts";
import { indexText } from "./describe.ts";
import { busyInbox, quietInbox } from "./inbox.ts";
import { atlasPlans, CONFLICT_RULES, EARLIER_CONFLICT_RULES, GROVE_PLANS, HOOKS, KEY_TEST, RELAY_PLANS, syncPlan } from "./phone-plans.ts";
import { demoProject, type DemoReader, fileOf } from "./project.ts";
import { pairedDevices, phoneQuota, timelineQuota } from "./quota.ts";
import { SESSIONS, TIMELINE_PLANS } from "./timeline-plans.ts";
import { harborDemo, hubDemo } from "./hub.ts";
import { harborKept, harborPhoneActivity } from "./hub-activity.ts";
import { restorationDemo } from "./restoration.ts";
import { lanternDemo } from "./lantern.ts";

import { type CheckView, summarizeChecks } from "../shared/checks.ts";
import { idOf } from "./project.ts";

export function demoChecks(project: string, ref: string, now: number): CheckView {
  if (project === idOf(0xb3) && ref === "offline-maps/5") return { repository: "example/atlas", number: 105, source: "host", stale: false,
    result: { head: "ef01".repeat(10), readAt: now, incomplete: false, jobs: [
      { kind: "check", id: 3, name: "Desktop browser journeys", outcome: "pending", at: now - 180_000, duration: null },
    ] } };
  if (!(project === idOf(0xa1) && ref === "sync/3") && !([idOf(0xb1), idOf(0xb3)].includes(project) && ref === "offline-maps/Aa")) return null;
  return { repository: "example/atlas", number: 104, source: "host", stale: false,
    result: { head: "abcd".repeat(10), readAt: now, incomplete: false, jobs: [
      { kind: "check", id: 1, name: "Desktop browser journeys", outcome: "failed", at: now - 240_000, duration: 92_000 },
      { kind: "check", id: 2, name: "Unit tests", outcome: "passed", at: now - 300_000, duration: 38_000 },
    ] } };
}

export function demoCheckSummaries(sections: readonly Section[], now: number) {
  return sections.flatMap((section) => {
    if (!isProjectSection(section) || section.data.state !== "available") return [];
    const { data } = section;
    const refs = data.summary?.plans.flatMap(({ key, slices }) => slices.map(({ id }) => key + "/" + id))
      ?? data.slices.map(slice => slice.ref);
    return refs.flatMap(ref => {
      const view = demoChecks(data.id, ref, now);
      return view ? [summarizeChecks({ project: data.id, ref }, view)] : [];
    });
  });
}

export type { DemoReader } from "./project.ts";
export { INVENTED_ENVIRONMENT, inventedThreads, inventedWaits, type SentInDemo, type StartedInDemo } from "./hub-threads.ts";
import { buildReceiverDemo as receiverDemo, phoneStudyReceiver, type ReceiverDemo } from "./receiver.ts";
export { RECEIVER_DEMOS, receiverDemoHistory, receiverDemoHistorySources, receiverDemoOf, receiverDemoWorkspace, type ReceiverDemo } from "./receiver.ts";

/**
 * What the demo can show. `busy` is the phone study, `quiet` is its day on which nothing needs the person,
 * `timeline` is the Timeline study, `trouble` has data that cannot be read, and `empty` has no project.
 */
export const DEMO_SCENARIOS = ["busy", "combined", "quiet", "timeline", "trouble", "empty", "hub", "restore-seven", "restore-twenty", "restore-hundred"] as const;
export type DemoScenario = (typeof DEMO_SCENARIOS)[number];

export interface Demo {
  /** The recent work that a paired phone gets for a project, by its ID. None for a project that is not here. */
  phoneActivity?: Readonly<Record<string, readonly PhoneHubActivityItem[]>>;
  /** The moment at which the demo's clock stands still. */
  now: number;
  sections: SectionContent[];
  /** The sections whose newest data could not be read. */
  stale: SectionName[];
  documents: PlanDocument[];
  /** What the invented person has kept in a project's Hub. */
  kept?: { project: string; items: ReturnType<typeof harborKept> } | undefined;
}

const PHONE_NOW = Date.UTC(2026, 11, 19, 14, 32);
const TIMELINE_NOW = Date.UTC(2026, 11, 19, 0, 48);
const EMPTY_INBOX: SectionContent = { name: "inbox", data: { questions: [], replies: [], readPlans: [] } };
const NO_DEVICES: SectionContent = { name: "devices", data: { devices: [] } };

/** Invented data for every screen and state. It is the same in every run. */
export function buildDemo(scenario: DemoScenario, reader: DemoReader): Demo {
  switch (scenario) {
    case "hub": return hubDemo(reader);
    case "restore-seven": return restorationDemo("seven", reader);
    case "restore-twenty": return restorationDemo("twenty", reader);
    case "restore-hundred": return restorationDemo("hundred", reader);
    case "combined": return phoneDemo(false, reader, true);
    case "busy":
    case "quiet":
      return phoneDemo(scenario === "quiet", reader);
    case "timeline": {
      const { section, documents } = demoProject({ number: 0xa1, name: "Atlas", now: TIMELINE_NOW, plans: TIMELINE_PLANS, sessions: SESSIONS }, reader);
      return demoOf(TIMELINE_NOW, [section], documents, [{ name: "quota", data: timelineQuota(TIMELINE_NOW) }, EMPTY_INBOX, NO_DEVICES]);
    }
    case "trouble": {
      const { now, sections, documents } = phoneDemo(false, reader);
      const projects = sections.flatMap((section) => isProjectSection(section) ? [section.data] : []).map((project): ProjectSection => (
        project.name === "Relay" ? { id: project.id, name: project.name, state: "unavailable", reason: "invalid-data" } : project
      ));
      const others = sections.filter(({ name }) => name !== "overview" && !name.startsWith("project:"));
      return {
        ...demoOf(now, projects, documents, others),
        stale: projects.filter(({ name }) => name === "Grove").map(({ id }) => `project:${id}` as const),
      };
    }
    case "empty":
      return demoOf(PHONE_NOW, [], [], [{ name: "quota", data: { coverage: "unavailable", pools: [] } }, EMPTY_INBOX, NO_DEVICES]);
  }
}

export function buildReceiverDemo(scenario: ReceiverDemo, reader: DemoReader): Demo {
  return scenario === "phone" ? phoneStudyReceiver(phoneDemo(false, reader), reader) : receiverDemo(scenario, reader);
}

function phoneDemo(quiet: boolean, reader: DemoReader, combined = false): Demo {
  const now = PHONE_NOW;
  const decided = syncPlan("Defines what happens for each kind of conflict. The later change wins, and an edit brings a deleted record back.");
  const atlas = demoProject({ number: 0xa1, name: "Atlas", now, plans: atlasPlans(quiet), worktreePlans: [{ plan: decided, branch: "sync-3" }] }, reader);
  const grove = demoProject({ number: 0xa2, name: "Grove", now, plans: GROVE_PLANS }, reader);
  const relay = demoProject({ number: 0xa3, name: "Relay", now, plans: RELAY_PLANS, worktreePlans: [{ plan: HOOKS, branch: "plan-hooks" }], decision: quiet ? null : KEY_TEST }, reader);
  const projects = [atlas, grove, relay];
  const documents = projects.flatMap((project) => project.documents);

  const seen = quiet ? CONFLICT_RULES : EARLIER_CONFLICT_RULES;
  const earlierSync = reader.content(fileOf(syncPlan(seen)), indexText(atlasPlans(quiet)));
  const inbox = (quiet ? quietInbox : busyInbox)({
    now, documents,
    projectOf: (plan) => documents.find((document) => document.plan === plan)?.projectId ?? "",
    conflictRules: { document: { ...earlierSync, projectId: atlas.section.id, source: { kind: "default" } }, text: seen },
  });
  const harbor = combined ? harborDemo(reader, now) : null;
  const lantern = combined ? lanternDemo(reader, now) : null;
  const more = [harbor, lantern].filter((one) => one !== null);
  const allProjects = [...projects.map(({ section }) => section), ...more.map(({ project }) => project)];
  const allDocuments = [...documents, ...more.flatMap((one) => one.documents)];
  const extraHubs: SectionContent[] = more.map(({ project, hub }) => ({ name: `hub:${project.id}`, data: hub }));
  const demo = demoOf(now, allProjects.map((section) => combined && section.name === "Atlas" ? machinesDemo(section, now) : section), allDocuments, [
    { name: "quota", data: phoneQuota(now) }, { name: "inbox", data: inbox }, { name: "devices", data: pairedDevices(now) }, ...extraHubs,
  ]);
  return harbor === null ? demo
    : { ...demo, phoneActivity: { [harbor.project.id]: harborPhoneActivity(now) }, kept: { project: harbor.project.id, items: harborKept(now) } };
}

function demoOf(now: number, projects: readonly ProjectSection[], documents: PlanDocument[], others: readonly SectionContent[]): Demo {
  const providedHubs = new Set(others.filter(({ name }) => name.startsWith("hub:")).map(({ name }) => name));
  const hubs: SectionContent[] = projects.flatMap((project, index): SectionContent[] => {
    if (providedHubs.has(`hub:${project.id}`)) return [];
    if (project.state === "unavailable") {
      return [{ name: `hub:${project.id}`, data: { id: project.id, name: project.name, status: "unavailable", reason: "invalid-data" } }];
    }
    return [{
      name: `hub:${project.id}`,
      data: {
        id: project.id,
        name: project.name,
        status: "available",
        branch: "main",
        commit: idOf(0xd0 + index).slice(0, 40),
        noPlans: project.plans.length === 0,
        history: "available",
        plans: project.plans.map((plan, planIndex) => ({
          ...plan,
          firstSeenAt: plan.startedAt ?? new Date(now - (planIndex + 1) * 86_400_000).toISOString(),
          unreadableSlices: 0,
        })),
        slices: project.slices,
        problems: project.problems,
      },
    }];
  });
  return {
    now, documents, stale: [],
    sections: [...projects.map((data): SectionContent => ({ name: `project:${data.id}`, data })), ...hubs, { name: "overview", data: overviewOf(projects) }, ...others],
  };
}

function machinesDemo(section: AvailableProject, now: number): AvailableProject {
  const expiresAt = now + 60_000;
  const tasks = section.tasks.map(task => isRunning(task) ? { ...task, machine: "Desktop", expiresAt } : task);
  const current = tasks.find(task => task.sliceRef !== null && isRunning(task) && task.quietSince === null);
  if (current) tasks.push({ ...current, id: "demo-laptop-review", role: "Review", machine: "Laptop", note: null, noteAt: null,
    verifiedChildUntil: expiresAt });
  return { ...section, tasks,
    ...(current && { subagents: { coverage: "partial" as const, verified: 1, expiresAt } }),
    sharing: { localOnly: false, receiver: null, waits: [
      { id: "demo-laptop-wait", machine: "Laptop", sliceRef: "worker-sync/28", state: "ci", at: now - 20_000, expiresAt },
    ],
      sources: [{ name: "Laptop", status: "current", lastContact: now, expiresAt: now + 60_000 },
        { name: "Spare PC", status: "offline", lastContact: now - 120_000 }] },
    activeCount: { ...section.activeCount, coverage: "incomplete" },
  };
}
