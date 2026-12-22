import { overviewOf, type AvailableProject, type Task } from "../shared/project.ts";
import { currentSnapshots, snapshotDeadline, workspaceView, type SavedSnapshot, type SuccessfulSnapshot } from "../shared/receiver-workspace.ts";
import type { Demo } from "./index.ts";
import { demoProject, idOf, type DemoReader } from "./project.ts";

export const RECEIVER_DEMOS = ["live", "sleep", "sleep-empty", "sleep-expired", "lost", "off"] as const;
export type ReceiverDemo = (typeof RECEIVER_DEMOS)[number];

export function receiverDemoOf(value: string): ReceiverDemo | undefined {
  return RECEIVER_DEMOS.find(example => example === value);
}

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 19, 18, 30);
const ATLAS = idOf(0xb1);
const MOSAIC = idOf(0xb2);
const MACHINES = ["Desktop", "Laptop"] as const;

export function buildReceiverDemo(scenario: ReceiverDemo, reader: DemoReader): Demo {
  const live = scenario === "live" || scenario === "lost";
  const projects = scenario === "off" ? [] : [
    project(0xb1, "Atlas", live, [task("offline-maps/Aa", "Implementation", "Desktop", 26), task("offline-maps/Aa", "Review", "Laptop", 8)], reader),
    project(0xb2, "Mosaic", live, [task("color-tools/3", "Implementation", "Laptop", 18), task(null, "Planning", "Desktop", 6)], reader),
  ];
  return {
    now: NOW, documents: [], stale: [],
    sections: [
      ...projects.map(data => ({ name: `project:${data.id}` as const, data })),
      { name: "overview", data: overviewOf(projects) },
    ],
  };
}

function project(number: number, name: string, live: boolean, tasks: Task[], reader: DemoReader): AvailableProject {
  const { section } = demoProject({ number, name, now: NOW, plans: [] }, reader);
  const sources = MACHINES.map((name, index) => {
    const lastContact = NOW - (live ? (index + 1) * 3 * SECOND : (index === 0 ? 18 : 42) * MINUTE);
    return {
      name, status: live ? "current" : "no report", lastContact,
      lastRead: lastContact - SECOND, ...(live ? { expiresAt: lastContact + MINUTE } : {}),
    };
  });
  return {
    ...section, progress: null, tasks: live ? tasks : [],
    sources: { ...section.sources, plans: "unavailable", assignments: "unavailable", worktrees: "unavailable",
      assignmentsObservedAt: null, worktreesTotal: null },
    activeCount: { coverage: live ? "complete" : "incomplete", verified: live ? tasks.length : 0 },
    sharing: { localOnly: false, receiver: null, waits: live && section.id === ATLAS ? [{
      id: "atlas-ci", machine: MACHINES[0], sliceRef: "offline-maps/5", state: "ci", at: NOW - 20 * SECOND, expiresAt: NOW + 54 * SECOND,
    }] : [], sources, activityCoverage: live ? "complete" : "unknown" },
  };
}

function task(sliceRef: string | null, role: Task["role"], machine: string, minutes: number): Task {
  const read = NOW - 6 * SECOND;
  return {
    id: `demo-receiver-${machine}-${role}`, title: sliceRef ?? "Plan the next release", sliceRef, role, machine,
    model: null, source: null, state: "started", active: true, evidence: "current", expiresAt: read + MINUTE,
    reportedAt: new Date(read).toISOString(), startedAt: new Date(NOW - minutes * MINUTE).toISOString(),
    endedAt: null, quietSince: null, note: null, noteAt: null, rationale: null, prOpenedAt: null, ciGreenAt: null,
    harness: null, subscription: null, learning: null, poolIds: [],
  };
}

export function receiverDemoWorkspace(scenario: ReceiverDemo, now: number) {
  if (scenario === "off") return workspaceView.parse({ now, availability: { plans: "off", questions: "off", quota: "off" }, snapshots: [] });
  const live = scenario === "live" || scenario === "lost";
  const desktop = live ? NOW : NOW - 19 * MINUTE;
  const laptop = live ? NOW : NOW - 43 * MINUTE;
  const questionRead = scenario === "sleep-expired" ? NOW - 24 * HOUR - 10 * MINUTE : laptop;
  const timestamps = (result: SuccessfulSnapshot) => ({
    lastRead: result.readAt, expiresAt: snapshotDeadline(result, result.readAt, result.readAt), refresh: "ok" as const,
  });
  const plan = (project: string, key: string, merged: number, ongoing: number, count: number, readAt: number, source: string): SavedSnapshot => {
    const plans = [{ key, state: "active" as const, slices: Array.from({ length: count }, (_, index) => ({
      id: key === "offline-maps" && index === 3 ? "Aa" : String(index + 1),
      state: index < merged ? "merged" as const : index < merged + ongoing ? "in progress" as const : "proposed" as const,
    })) }];
    return { kind: "plans", project, source, plans, ...timestamps({ kind: "plans", plans, readAt }) };
  };
  const questions = scenario === "sleep-empty" ? [] : [{
    id: idOf(0xb3), text: "Keep the last-used palette for this project?", deadline: NOW + HOUR,
  }];
  const snapshots = currentSnapshots([
    plan(ATLAS, "offline-maps", 3, 2, 6, desktop, "Desktop"),
    plan(MOSAIC, "color-tools", 2, 1, 5, laptop, "Laptop"),
    { kind: "questions", project: MOSAIC, source: "Laptop", questions, ...timestamps({ kind: "questions", questions, readAt: questionRead }) },
    ...(["codex", "claude", "antigravity"] as const).map((provider, index): SavedSnapshot => {
      const reading = { provider, remainingPercent: [72, 38, 14][index] ?? 0, resetAt: NOW + (index === 2 ? 21 : 48) * HOUR };
      const readAt = live ? NOW - 2 * MINUTE : NOW - 22 * MINUTE;
      return { kind: "quota", pool: idOf(0xb4 + index), window: "weekly", source: "Desktop", reading,
        ...timestamps({ kind: "quota", reading, readAt }) };
    }),
  ], now);
  const availability = (kind: SavedSnapshot["kind"]) => snapshots.some(row => row.kind === kind) ? "last-known" : "unknown";
  return workspaceView.parse({ now, snapshots, availability: { plans: availability("plans"), questions: availability("questions"), quota: availability("quota") } });
}
