import { type MachineWait, type ProjectSection, type ProjectSharing, receiverActivityCoverage, type Task } from "../../shared/project.ts";
import { isClosed, isRunning } from "../../shared/timeline/index.ts";
import { reportAge, REPORT_CLOCK_TOLERANCE, type Receiver, type Sender, type State } from "../machines/index.ts";
import type { readLocalActivity } from "../builder/index.ts";
import { type ActivitySource, CombinedActivity, type CombinedWork } from "./combined.ts";

export interface MachineActivity {
  receiver: Pick<Receiver, "activity">;
  sender: Pick<Sender, "destination">;
}

type LocalActivity = ReturnType<typeof readLocalActivity>;
const LOCAL_ID = "local-observations";
const MINUTE = 60_000;

export function sharedProject(
  project: ProjectSection, machines: MachineActivity, combined: CombinedActivity,
  now: number, read: (grant: string, key: Uint8Array) => LocalActivity,
): ProjectSection {
  return projectActivity(project, machines.receiver.activity(project.id), combined, now, { destination: machines.sender.destination(), read });
}

export function receivedProject(project: ProjectSection, receiver: Pick<Receiver, "activity">, combined: CombinedActivity,
  now: number, state?: State): ProjectSection {
  return projectActivity(project, receiver.activity(project.id, state), combined, now);
}

function projectActivity(
  project: ProjectSection, activity: ReturnType<Receiver["activity"]>, combined: CombinedActivity, now: number,
  desktop?: { destination: ReturnType<Sender["destination"]>; read: (grant: string, key: Uint8Array) => LocalActivity },
): ProjectSection {
  const destination = desktop?.destination;
  const { localName, sources, reports, key } = activity;
  if (!sources.length && destination === undefined) {
    combined.collect([], now, performance.now());
    return project;
  }

  const tick = performance.now();
  const remote = new Map(reports.map(report => [report.grant, report]));
  const input: ActivitySource[] = reports.map(report => ({
    id: report.grant, name: report.name, report: report.snapshot,
    deadline: Math.ceil(now + MINUTE - reportAge(report, now, tick)), clockTolerance: REPORT_CLOCK_TOLERANCE,
  }));
  const allowed = new Set([LOCAL_ID, ...sources.map(row => row.grant)]);
  combined.forgetRevoked(allowed);
  const local = key === undefined ? undefined : desktop?.read(LOCAL_ID, key);
  if (local) input.push({ id: LOCAL_ID, name: localName, report: local.report, deadline: Infinity });

  const { work, waits, subagents, childUntil } = combined.collect(input, now, tick, null);
  const childCount = desktop && !local && !input.length ? undefined
    : input.length < sources.length + Number(desktop !== undefined) && subagents.coverage === "complete"
    ? { ...subagents, coverage: subagents.verified ? "partial" as const : "unknown" as const } : subagents;
  if (desktop && local?.report.readHealth !== "ok") {
    waits.push(...localWaits(project, now, localName).filter(wait =>
      !waits.some(current => current.machine === localName && current.sliceRef === wait.sliceRef)));
  }
  const sharing: ProjectSharing = { localOnly: destination !== undefined, receiver: destination ?? null, waits, localWaitsProjected: true,
    sources: sources.map(({ grant, name, status, lastContact, authenticatedAt, lastRead }) => {
      const current = remote.get(grant);
      const expiresAt = current ? Math.ceil(now + MINUTE - reportAge(current, now, tick)) : undefined;
      if (desktop) return { name, lastContact, expiresAt, status: current ? health(current.snapshot) : status };
      const off = ["sender revoked", "grant revoked", "grant required", "pairing required", "pending", "consent required"].includes(status);
      return { name: status === "sender revoked" ? "Expected sender" : name, lastContact: authenticatedAt ?? null, lastRead, expiresAt,
        status: current ? health(current.snapshot) : off ? "sharing off"
          : status === "project unavailable" || status === "update required" ? status
            : lastContact === null ? "no report" : "report expired" };
    }),
  };
  if (!desktop) sharing.activityCoverage = receiverActivityCoverage(sharing.sources);
  if (local && health(local.report) !== "current") {
    sharing.sources.unshift({ name: localName, status: health(local.report), lastContact: null });
  }

  const existing = project.tasks ?? [];
  const ids = local?.ids ?? new Map<string, string>();
  const owned = new Set(ids.values());
  const localById = new Map(existing.map(row => [row.id, row]));
  const localMatches = Map.groupBy(work.filter(row => row.source === LOCAL_ID), row => ids.get(row.key));
  const slices = project.state === "available" ? project.slices : [];
  const plans = new Set(project.state === "available" ? [...project.plans.map(({ name }) => name), ...project.planVersions.map(({ plan }) => plan)] : []);
  const active = work.flatMap(row => {
    const sliceRef = row.reference.kind === "slice" ? row.reference.key : null;
    const slice = slices.find(slice => slice.ref === sliceRef);
    if (slice && (slice.state === "merged" || isClosed(slice))) return [];
    const existingId = row.source === LOCAL_ID ? ids.get(row.key) : undefined;
    const localTask = !row.attributionConflict && existingId !== undefined && localMatches.get(existingId)?.length === 1
      ? localById.get(existingId) : undefined;
    const shown = row.reference.kind === "plan" && plans.has(`${row.reference.key}.md`);
    return [taskOf(row, localTask, slice?.title, childUntil.get(row.key), shown)];
  });
  const tasks = [...existing.flatMap(row => {
    if (owned.has(row.id) && row.active) return [];
    if (!local || !row.active) return [row];
    const reported = row.reportedAt === null ? null : Date.parse(row.reportedAt);
    const expiresAt = reported === null ? 0 : reported + (row.source === "t3" ? MINUTE : 60 * MINUTE);
    return expiresAt > now ? [{ ...row, expiresAt }] : [];
  }), ...active];
  if (project.state === "unavailable") return { ...project, sharing, tasks, subagents: childCount };
  const coverage = !desktop ? (sharing.activityCoverage === "complete" ? "complete" : "incomplete")
    : local && sharing.sources.every(row => row.status === "current")
    && (project.activeCount.coverage === "complete" || (project.sources.assignments === "available" && !project.sources.assignmentsReadFailed))
    ? "complete" : project.activeCount.coverage === "complete" && !sources.length ? "complete" : "incomplete";
  const seen = Math.max(0, ...sharing.sources.map(source => source.lastRead ?? 0));
  const freshness = input.length > 0 ? (coverage === "complete" ? "available" : "partial") : seen > 0 ? "stale" : "unavailable";
  return { ...project, sharing, tasks, subagents: childCount, activeCount: { coverage, verified: tasks.filter(isRunning).length },
    sources: desktop ? project.sources : { ...project.sources, assignments: freshness,
      assignmentsObservedAt: seen ? new Date(seen).toISOString() : null } };
}

/** A project may have local wait evidence before it has a usable sharing key. */
export function localWaits(project: ProjectSection, now: number, machine: string): MachineWait[] {
  if (project.state !== "available") return [];
  const reports = Map.groupBy(project.reports ?? [], row => row.sliceRef);
  return [...reports].flatMap(([sliceRef, history]) => {
    const latest = history.at(-1);
    if (!latest) return [];
    const { state, at } = latest;
    const expiresAt = at + 60 * MINUTE;
    return expiresAt <= now || (state !== "ci" && state !== "approval" && state !== "dependency") ? [] : [{
      id: `local-wait:${sliceRef}`, sliceRef, machine, state, at, expiresAt,
    }];
  });
}

function health(report: ActivitySource["report"]): string {
  if (report.sampleHealth === "failed") return "T3 read failed";
  if (report.sampleHealth === "unread") return "T3 read pending";
  if (report.readHealth === "partial") return "incomplete report";
  return "current";
}

const ROLE = { implementation: "Implementation", review: "Review", planning: "Planning", session: "Session" } as const;
function taskOf(row: CombinedWork, local: Task | undefined, sliceTitle: string | undefined, childUntil: number | undefined,
  planShown: boolean): Task {
  const reference = row.reference.kind === "project" ? null : row.reference.key;
  const role = ROLE[row.role];
  const task = local ?? {
    id: row.source + ":" + row.key, title: sliceTitle ?? reference ?? (row.sampled ? "T3 session" : role), role,
    source: row.sampled ? "t3" : null, sliceRef: row.reference.kind === "slice" ? row.reference.key : null,
    note: null, noteAt: null, quietSince: null, endedAt: null, prOpenedAt: null, ciGreenAt: null,
    harness: null, model: null, subscription: null, rationale: null, learning: null, poolIds: [],
  };
  return { ...task, role, state: row.state, active: true, evidence: "current", machine: row.machine, reporter: row.reporter, machineGroup: row.group,
    verifiedChildUntil: childUntil === undefined ? undefined : Math.floor(childUntil),
    machineExpiresAt: row.machineExpiresAt === undefined ? undefined : Math.floor(row.machineExpiresAt),
    // A plan that the section now shows says the project itself.
    ...(row.reference.kind === "plan" && { planKey: row.reference.key + ".md" }),
    ...(planShown && { project: undefined }),
    expiresAt: Number.isFinite(row.expiresAt) ? Math.max(0, Math.floor(row.expiresAt)) : undefined,
    reportedAt: new Date(row.observedAt).toISOString(),
    startedAt: local?.startedAt ?? (row.startedAt === undefined ? null : new Date(row.startedAt).toISOString()),
  };
}
