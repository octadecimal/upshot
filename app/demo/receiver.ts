import { overviewOf, type AvailableProject, type Task } from "../shared/project.ts";
import { type ActionCopy, currentSnapshots, snapshotDeadline, workspaceViewerView, type SavedSnapshot, type SuccessfulSnapshot, type WorkspaceView } from "../shared/receiver-workspace.ts";
import { isProjectSection } from "../shared/sections.ts";
import { isRunning } from "../shared/timeline/index.ts";
import { currentHistory, HISTORY_AGE, type HistoryCopy, type HistoryEvidence, type HistorySourceStatus, packHistory } from "../shared/timeline-history.ts";
import type { Demo } from "./index.ts";
import { phoneStudyQuestions } from "./inbox.ts";
import { demoProject, idOf, type DemoReader } from "./project.ts";
import { restorationDemo } from "./restoration.ts";

export const RECEIVER_DEMOS = ["phone", "live", "sleep", "sleep-empty", "sleep-expired", "lost", "off", "restore-seven", "restore-twenty", "actions", "companion"] as const;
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
const DESKTOP_GRANT = "f0b8b8b4-095d-4705-8c4a-8c31fab5f60f";
const LAPTOP_GRANT = "a9e1ecce-2b2a-4c43-8c55-236fca5f30be";
const ATLAS_HISTORY = "166a395b-3223-4cb1-b39c-50e3f985472d";

export function receiverDemoHistorySources(scenario: ReceiverDemo, copy: HistoryCopy | null): HistorySourceStatus[] {
  if (scenario === "phone" || scenario === "off" || scenario.startsWith("restore-")) return [];
  return [
    { project: ATLAS, liveSource: DESKTOP_GRANT, source: "Desktop", scope: copy?.scope.scope ?? null,
      state: copy ? "available" : "expired" },
    { project: ATLAS, liveSource: LAPTOP_GRANT, source: "Laptop", scope: null, state: "off" },
  ];
}

export function receiverDemoHistory(scenario: ReceiverDemo, now: number): HistoryCopy | null {
  if (scenario === "phone" || scenario === "off" || scenario.startsWith("restore-") || scenario === "sleep-expired" || now >= NOW + HISTORY_AGE) return null;
  const rows: HistoryEvidence[] = scenario === "sleep-empty" ? [] : [{
    attempt: idOf(0xb4), run: idOf(0xb5), plan: ["offline-maps", "Offline maps"], slice: ["Aa", "Cache the walking route"],
    role: "implementation", execution: "reporter", events: [
      ["start", NOW - 60 * HOUR], ["sample", NOW - 59 * HOUR, NOW - 56 * HOUR, "started"], ["end", NOW - 55 * HOUR, "completed"],
    ],
  }];
  if (scenario === "live" || scenario === "lost") rows.push({
    attempt: idOf(0xb6), run: idOf(0xb7), plan: ["offline-maps", "Offline maps"], slice: ["Aa", "Cache the walking route"],
    role: "implementation", execution: "reporter", events: [
      ["start", NOW - 26 * MINUTE], ["sample", NOW - 25 * MINUTE, NOW - 6 * SECOND, "started"],
    ],
  });
  const coverage = scenario === "sleep" ? { missing: 2, rejected: 1, omittedGroups: 18, omittedEvents: 42 }
    : { missing: 0, rejected: 0, omittedGroups: 0, omittedEvents: 0 };
  const records = currentHistory(packHistory(rows, coverage), now);
  return { now, records, scope: {
    scope: ATLAS_HISTORY, revision: "db733ed5-cfa2-4cc6-aad7-a2bb77d3632e",
    readAt: NOW, expiresAt: NOW + HISTORY_AGE, evidenceOffset: 0, project: ATLAS, source: "Desktop",
    refresh: scenario === "live" ? "ok" : "stale", coverage: records.coverage,
  } };
}

export function buildReceiverDemo(scenario: Exclude<ReceiverDemo, "phone">, reader: DemoReader): Demo {
  if (scenario === "restore-seven" || scenario === "restore-twenty") {
    return restorationDemo(scenario === "restore-seven" ? "seven" : "twenty", reader, true);
  }
  const live = scenario === "live" || scenario === "lost" || scenario === "actions" || scenario === "companion";
  const projects = scenario === "off" ? [] : [
    project(0xb1, "Atlas", live, [task("offline-maps/Aa", "Implementation", "Desktop", 26), task("offline-maps/Aa", "Review", "Laptop", 8)], reader),
    project(0xb2, "Mosaic", live, [task("color-tools/3", "Implementation", "Laptop", 18), task(null, "Planning", "Desktop", 6)], reader),
  ];
  if (scenario === "companion") {
    const study = restorationDemo("seven", reader, true).sections.find(isProjectSection);
    const atlas = projects[0];
    if (atlas && study?.data.state === "available") {
      projects[0] = { ...atlas, plans: study.data.plans, slices: study.data.slices, graph: study.data.graph };
    }
  }
  return {
    now: NOW, documents: [], stale: [],
    sections: [
      ...projects.map(data => ({ name: `project:${data.id}` as const, data })),
      { name: "overview", data: overviewOf(projects) },
    ],
  };
}

/** Reuse the study's running tasks while limiting the receiver demo to viewer activity. */
export function phoneStudyReceiver({ sections, now }: Demo, reader: DemoReader): Demo {
  const inbox = sections.find(section => section.name === "inbox");
  const paused = new Set(inbox?.data.questions.filter(question => question.state === "open").map(question => question.sliceRef));
  const projects = sections.flatMap((entry): AvailableProject[] => {
    if (!isProjectSection(entry) || entry.data.state !== "available") return [];
    const { data } = entry;
    const source = data.name === "Grove" ? MACHINES[1] : MACHINES[0];
    const tasks = data.tasks.filter(task => isRunning(task) && !paused.has(task.sliceRef)).map(({ id, role, sliceRef, startedAt, quietSince }) => ({
      ...task(sliceRef, role, source, 0), id, startedAt, quietSince,
      reportedAt: new Date(now - SECOND).toISOString(), expiresAt: now + MINUTE,
    }));
    const { section } = demoProject({ number: 0, name: data.name, now, plans: [] }, reader);
    return [{
      ...section, id: data.id, progress: null, tasks,
      activeCount: { coverage: "complete", verified: tasks.length },
      sharing: { localOnly: false, receiver: null, waits: [], activityCoverage: "complete", sources: [{
        name: source, status: "current", lastContact: now, lastRead: now - SECOND, expiresAt: now + MINUTE,
      }] },
    }];
  });
  return {
    now, documents: [], stale: [],
    sections: [...projects.map(data => ({ name: `project:${data.id}` as const, data })), { name: "overview", data: overviewOf(projects) }],
  };
}

function project(number: number, name: string, live: boolean, tasks: Task[], reader: DemoReader): AvailableProject {
  const { section } = demoProject({ number, name, now: NOW, plans: [] }, reader);
  const sources = MACHINES.map((name, index) => {
    const lastContact = NOW - (live ? (index + 1) * 3 * SECOND : (index === 0 ? 18 : 42) * MINUTE);
    return {
      name, status: live ? "current" : "report expired", lastContact,
      lastRead: lastContact - SECOND, ...(live ? { expiresAt: lastContact + MINUTE } : {}),
    };
  });
  return {
    ...section, progress: null,
    tasks: live ? tasks.map(task => section.id === ATLAS && task.role === "Review" ? { ...task, verifiedChildUntil: NOW + 54 * SECOND } : task) : [],
    ...(live && section.id === ATLAS && { subagents: { coverage: "partial" as const, verified: 1, expiresAt: NOW + 54 * SECOND } }),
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
    id: sliceRef === "offline-maps/Aa" && machine === "Desktop" && role === "Implementation"
      ? DESKTOP_GRANT + ":" + idOf(0xb6) : `demo-receiver-${machine}-${role}`,
    title: sliceRef ?? "Plan the next release", sliceRef, role, machine,
    model: null, source: null, state: "started", active: true, evidence: "current", expiresAt: read + MINUTE,
    reportedAt: new Date(read).toISOString(), startedAt: new Date(NOW - minutes * MINUTE).toISOString(),
    endedAt: null, quietSince: null, note: null, noteAt: null, rationale: null, prOpenedAt: null, ciGreenAt: null,
    harness: null, subscription: null, learning: null, poolIds: [],
  };
}

export function receiverDemoWorkspace(scenario: ReceiverDemo, now: number, details = false, includeActions = false) {
  if (scenario === "companion") scenario = "actions";
  const view = (snapshots: SavedSnapshot[], availability: WorkspaceView["availability"], actions?: ActionCopy[]) => {
    const unexpired = currentSnapshots(snapshots, now);
    const questionSources = details ? snapshots.flatMap(row => row.kind === "questions" ? [{
      project: row.project, source: row.source,
      status: row.expiresAt <= now ? "expired"
        : row.questions.some(question => question.deadline === null || question.deadline > now) ? "available" : "empty",
    }] : []) : undefined;
    return workspaceViewerView.parse({ now, snapshots: unexpired, availability,
      ...(details && { questionSources, ...(includeActions && actions && { actions }) }) });
  };
  if (scenario.startsWith("restore-")) return workspaceViewerView.parse({ now, snapshots: [], availability: { questions: "unknown", plans: "unknown", quota: "unknown" } });
  if (scenario === "phone") {
    const questions = phoneStudyQuestions(now);
    const snapshots = [
      { project: idOf(0xa1), source: MACHINES[0], rows: questions.filter(row => row.ref !== "search/3") },
      { project: idOf(0xa2), source: MACHINES[1], rows: questions.filter(row => row.ref === "search/3") },
    ].map(({ project, source, rows }): SavedSnapshot => {
      const questions = rows.map(({ number, text, askedAt, ref }) => {
        const [plan, slice] = ref.split("/");
        return { id: idOf(number), text, askedAt, deadline: null, ...(plan && slice ? { plan, slice } : {}) };
      });
      return {
        kind: "questions", project, source, questions, lastRead: now, refresh: "ok",
        expiresAt: snapshotDeadline({ kind: "questions", questions, readAt: now }, now, now),
      };
    });
    return view(snapshots, { questions: "last-known", plans: "unknown", quota: "unknown" });
  }
  if (scenario === "off") return view([], { plans: "off", questions: "off", quota: "off" });
  const live = scenario === "live" || scenario === "lost" || scenario === "actions";
  const desktop = live ? NOW : NOW - 19 * MINUTE;
  const laptop = live ? NOW : NOW - 43 * MINUTE;
  const questionRead = scenario === "sleep-expired" ? NOW - 24 * HOUR - 10 * MINUTE : laptop;
  const timestamps = (result: SuccessfulSnapshot) => ({
    lastRead: result.readAt, expiresAt: snapshotDeadline(result, result.readAt, result.readAt), refresh: "ok" as const,
  });
  const plan = (project: string, key: string, merged: number, ongoing: number, count: number, readAt: number, source: string): SavedSnapshot => {
    const plans = [{ key, state: "active" as const, slices: Array.from({ length: count }, (_, index) => ({
      id: key === "offline-maps" && index === 3 ? "Aa" : String(index + 1),
      state: index < merged ? "merged" as const : index < merged + ongoing ? "in progress" as const
        : index === count - 1 ? "authorized" as const : "proposed" as const,
    })) }];
    return { kind: "plans", project, source, plans, ...timestamps({ kind: "plans", plans, readAt }) };
  };
  const questions = scenario === "sleep-empty" ? [] : [{
    id: idOf(0xb3), text: "Keep the last-used palette for this project?", deadline: NOW + HOUR,
  }];
  const snapshots: SavedSnapshot[] = [
    plan(ATLAS, "offline-maps", 3, 2, 7, desktop, "Desktop"),
    plan(MOSAIC, "color-tools", 2, 1, 5, laptop, "Laptop"),
    { kind: "questions", project: MOSAIC, source: "Laptop", questions, ...timestamps({ kind: "questions", questions, readAt: questionRead }) },
      ...(scenario === "actions" ? [{
        kind: "questions" as const, project: ATLAS, source: "Desktop",
        questions: [{ id: idOf(0xba), text: "Test offline maps on your phone", deadline: null }],
        ...timestamps({ kind: "questions", questions: [], readAt: now }),
      }] : []),
    ...(["codex", "claude", "antigravity"] as const).map((provider, index): SavedSnapshot => {
      const reading = { provider, remainingPercent: [72, 38, 14][index] ?? 0, resetAt: NOW + (index === 2 ? 21 : 48) * HOUR };
      const readAt = live ? NOW - 2 * MINUTE : NOW - 22 * MINUTE;
      return { kind: "quota", pool: idOf(0xb4 + index), window: "weekly", source: "Desktop", reading,
        ...timestamps({ kind: "quota", reading, readAt }) };
    }),
  ];
  const availability = (kind: SavedSnapshot["kind"]) => snapshots.some(row => row.kind === kind && row.expiresAt > now) ? "last-known" : "unknown";
  const actions: ActionCopy[] | undefined = scenario === "actions" ? [{
    id: "ee3bd45c-09c6-4e74-8972-2c3f65ab09c7", revision: 1, project: ATLAS, source: "Desktop",
    request: { actor: "member", kind: "test", reason: "Check the route when your phone goes offline.",
      unlocks: "Approve the tested change for merge.", slices: ["offline-maps/Aa", "offline-maps/5"], revision: "fixture-sha-7", blocks: true },
    text: "Test offline maps on your phone", state: "open", legacyId: idOf(0xba), replyIn: "chat",
    askedAt: now - 3 * MINUTE, confirmedUntil: now + 30 * SECOND, expiresAt: now + HOUR,
  }, {
    id: "ee3bd45c-09c6-4e74-8972-2c3f65ab09c8", revision: 3, project: MOSAIC, source: "Laptop",
    request: { actor: "member", kind: "decision", reason: "The answer is waiting in the project's inbox.",
      unlocks: "Finish the palette setting.", slices: ["color-tools/3"], revision: "fixture-sha-3", blocks: true },
    text: "Decide how to remember a palette", state: "answered", legacyId: idOf(0xbb), replyIn: "dashboard",
    askedAt: now - 12 * MINUTE, confirmedUntil: now + 30 * SECOND, expiresAt: now + HOUR,
  }] : undefined;
  return view(snapshots, { plans: availability("plans"), questions: availability("questions"), quota: availability("quota") }, actions);
}
