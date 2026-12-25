// What `upshot hub status` adds to the plan map: the sessions of this project, what waits for the person and
// how many slices run. It reads the session ledger, each build's run file, the file of pull requests and, through
// its caller, the inbox. What it cannot tell it calls unknown, never none. It changes nothing.
import { stripVTControlCharacters } from "node:util";

import { queuedStop } from "../../shared/queued.ts";

import { ASSIGNMENT_FRESH_MS, compareAttempts, readObservationRuns } from "./observations.ts";
import { openRegistry, type Registry } from "./registry.ts";
import { type Ledger, readSessions, SESSION_FRESH_MS, type SessionRecord } from "./session-ledger.ts";

/** The waits that only the person can end. */
const FOR_YOU = new Set<string>(["answer", "testing", "approval"]);
/** How much of a question the text shows. */
const QUESTION_WIDTH = 100;

export interface InboxQuestions {
  /** `missing` means that this computer has no inbox. */
  state: "read" | "missing" | "unreadable";
  questions: { text: string; plan: string | null; sliceRef: string | null }[];
}

interface HubSlice {
  ref: string;
  /** `running` and `reserved` come from the run file, and `not running` is a slice without a worker. */
  state: "running" | "reserved" | "unknown" | "not running";
  /** What its build last reported about it. */
  report: string | null;
  pullRequest: number | null;
}

interface HubSession {
  kind: SessionRecord["kind"];
  /** Plan file names. */
  plans: string[];
  /** `unknown` when the session was not seen for an hour. `waitsFor` then holds what it last said. */
  state: "working" | "waiting" | "unknown";
  waitsFor: SessionRecord["waitsFor"];
  branch: string | null;
  pullRequest: number | null;
  slices: HubSlice[];
  began: string;
  lastSeen: string;
}

interface Waiting {
  source: "session" | "slice" | "inbox";
  /** What it is about: a plan, slices, or null. */
  about: string | null;
  /** The word the session gave, or the question's text. */
  what: string;
  /** The record was not seen for an hour, so this may be over. */
  unknown: boolean;
}

export interface HubSessions {
  sessions: HubSession[];
  waiting: Waiting[];
  /** The slices that run, or null when nothing can be told about them. */
  running: { slices: string[]; complete: boolean } | null;
  /** What could not be read, in words for the person. */
  unknown: string[];
  /** No session was ever recorded for this project. */
  none: boolean;
}

interface Given {
  home: string;
  /** The folder of the checkout. */
  root: string;
  now: number;
  inbox: (projectId: string) => InboxQuestions;
}

const nothing = (why: string): HubSessions => ({ sessions: [], waiting: [], running: null, unknown: [why], none: false });

export function hubSessions({ home, root, now, inbox }: Given): HubSessions {
  let registry: Registry;
  let id: string;
  try {
    registry = openRegistry(home);
    const resolved = registry.resolve(root);
    if (resolved.ambiguous) return nothing("this folder matches more than one registered project");
    if (!resolved.registered || !resolved.project) return nothing("this project is not registered, so no session is recorded");
    id = resolved.project.id;
  } catch {
    return nothing("the registered projects cannot be read");
  }
  return projectSessions(registry, id, readSessions(home, id), inbox(id), now);
}

function projectSessions(registry: Registry, id: string, ledger: Ledger, inbox: InboxQuestions, now: number): HubSessions {
  const unknown: string[] = [];
  if (ledger.state === "unreadable") unknown.push("the session ledger cannot be read");
  if (ledger.damaged > 0) unknown.push(`${String(ledger.damaged)} session record${ledger.damaged === 1 ? "" : "s"} cannot be read`);
  if (inbox.state === "unreadable") unknown.push("the inbox cannot be read");

  const runs = ledger.sessions.some((record) => record.kind === "build") ? readObservationRuns(registry.store, id, now) : null;
  let pulls: ReturnType<Registry["currentPulls"]> = [];
  if (ledger.sessions.length > 0) {
    try {
      pulls = registry.currentPulls(id, now);
    } catch {
      unknown.push("the pull requests cannot be read");
    }
  }

  let complete = ledger.damaged === 0;
  const running = new Set<string>();
  const waiting: Waiting[] = [];
  const sessions = ledger.sessions.toSorted((a, b) => a.began - b.began).map((record): HubSession => {
    // A record from the future, after a clock that was set back, says nothing about now.
    const fresh = record.seen <= now && record.seen + SESSION_FRESH_MS > now;
    const own = pulls.filter((pull) => pull.run === record.run);
    const numberOf = (ref: string) => own.find((pull) => pull.refs.includes(ref))?.number ?? null;
    let slices: HubSlice[] = record.slices.map((ref) => ({
      ref, state: !fresh ? "unknown" : record.state === "working" ? "running" : "not running", report: null, pullRequest: numberOf(ref),
    }));
    if (record.kind === "build") {
      const run = runs?.runs.find((one) => one.runId === record.run);
      if (run === undefined) {
        complete = false;
        unknown.push(runs?.assignmentsReadFailed === true ? "a build's run file cannot be read" : "a build has published no slices");
      }
      slices = buildSlices(run, record.slices, own.flatMap((pull) => pull.refs), now)
        .map((slice) => ({ ...slice, state: fresh || slice.state === "not running" ? slice.state : "unknown", pullRequest: numberOf(slice.ref) }));
    }
    if (record.kind === "build" || record.kind === "slice") {
      // A slice session without a slice may run one that nobody can name.
      if (!fresh || (record.kind === "slice" && record.slices.length === 0)) complete = false;
      for (const slice of slices) {
        if (slice.state === "running") running.add(slice.ref);
        if (slice.state === "unknown") complete = false;
      }
    }
    const about = [record.plan, ...record.slices].find((one) => one !== null) ?? null;
    if (record.waitsFor !== null && FOR_YOU.has(record.waitsFor)) {
      waiting.push({ source: "session", about, what: `${record.kind} session: ${record.waitsFor}`, unknown: !fresh });
    }
    for (const slice of slices) {
      if (slice.report === "approval") waiting.push({ source: "slice", about: slice.ref, what: "approval", unknown: !fresh });
    }
    const plans = [record.plan, ...slices.map((slice) => slice.ref.slice(0, slice.ref.indexOf("/")))].filter((plan) => plan !== null);
    return {
      kind: record.kind,
      plans: [...new Set(plans)].map((plan) => `${plan}.md`),
      state: fresh ? record.state : "unknown",
      waitsFor: record.waitsFor,
      branch: record.branch,
      pullRequest: record.pullRequest,
      slices,
      began: new Date(record.began).toISOString(),
      lastSeen: new Date(record.seen).toISOString(),
    };
  });
  for (const { text, plan, sliceRef } of inbox.questions) {
    waiting.push({ source: "inbox", about: sliceRef ?? plan, what: text, unknown: false });
  }
  return {
    sessions,
    waiting,
    running: ledger.state === "unreadable" ? null : { slices: [...running].toSorted(), complete },
    unknown: [...new Set(unknown)],
    none: ledger.state === "missing",
  };
}

type Run = ReturnType<typeof readObservationRuns>["runs"][number];

/** How much each state of a worker says about its slice. */
const STRENGTH = { running: 3, unknown: 2, reserved: 1, "not running": 0 } as const;

/** Only a fresh `started` worker runs. What a stale one that had not ended does now cannot be told. */
function workerState(attempt: Run["assignments"][number], now: number): HubSlice["state"] {
  if (attempt.state !== "started" && attempt.state !== "pending" && attempt.state !== "reserved") return "not running";
  if (attempt.observedAt + ASSIGNMENT_FRESH_MS <= now) return "unknown";
  return attempt.state === "started" ? "running" : "reserved";
}

/** The slices of a build that are not over: those with a worker, a report or a pull request. */
function buildSlices(run: Run | undefined, named: readonly string[], pulled: readonly string[], now: number) {
  // The latest attempt of each task, as the Dashboard takes them: an earlier one no longer owns its task.
  const tasks = (run?.assignments ?? []).filter((attempt) => attempt.kind === undefined).toSorted(compareAttempts);
  const workers = [...new Map(tasks.map((attempt) => [attempt.id, attempt])).values()];
  const reports = run?.reports ?? [];
  const refs = new Set([...workers.flatMap((attempt) => attempt.sliceRef ?? []), ...reports.map((report) => report.sliceRef), ...named, ...pulled]);
  return [...refs].toSorted().flatMap((ref): Omit<HubSlice, "pullRequest">[] => {
    const own = workers.filter((one) => one.sliceRef === ref);
    const last = reports.filter((one) => one.sliceRef === ref).toSorted((a, b) => a.at - b.at).at(-1);
    const startedSince = last?.state === "queued" && own.some((one) => {
      // A completed worker that was published without its start still ran.
      const ended = one.endedAt ?? one.observedAt;
      const stop = one.state === "completed" ? ended : queuedStop(one.state, one.startedAt ?? null, ended);
      return stop !== null && stop >= last.at;
    });
    const report = last === undefined || startedSince || last.state === "resumed" || last.state === "reset" || last.state === "cancelled" ? null : last.state;
    const state = own.map((one) => workerState(one, now)).reduce<HubSlice["state"]>((best, one) => STRENGTH[one] > STRENGTH[best] ? one : best, "not running");
    return state === "not running" && report === null && !pulled.includes(ref) ? [] : [{ ref, state, report }];
  });
}

const printable = (line: string) => stripVTControlCharacters(line).replaceAll(/\s+/g, " ").replace(/\p{Cc}/gu, "").trim();
const minute = (iso: string) => `${iso.slice(0, 16).replace("T", " ")} UTC`;

function sessionLines(session: HubSession) {
  const waits = session.waitsFor === null ? "" : ` for ${session.waitsFor}`;
  const state = session.state === "unknown"
    ? `unknown, last seen ${minute(session.lastSeen)} (it said ${session.waitsFor === null ? "working" : `waiting${waits}`})`
    : `${session.state}${waits}, seen ${minute(session.lastSeen)}`;
  const facts = [
    ...(session.branch === null ? [] : [`branch ${session.branch}`]),
    ...(session.pullRequest === null ? [] : [`PR #${String(session.pullRequest)}`]),
  ];
  return [
    `${session.kind}  ${state}${facts.length === 0 ? "" : `; ${facts.join(", ")}`}`,
    ...session.slices.map((slice) => `  ${slice.ref}  ${slice.state}${slice.report === null ? "" : `, ${slice.report}`}${slice.pullRequest === null ? "" : `, PR #${String(slice.pullRequest)}`}`),
  ];
}

const clip = (text: string) => text.length <= QUESTION_WIDTH ? text : `${text.slice(0, QUESTION_WIDTH)}…`;

/** The lines of the plan map's text: before the areas, under each plan, and after them. */
export function hubSessionsText(all: HubSessions, planNames: readonly string[]) {
  const count = all.running === null ? "unknown"
    : all.running.complete ? `${String(all.running.slices.length)} recorded`
      : `at least ${String(all.running.slices.length)}, and more may run`;
  const waiting = [
    ...all.waiting.map((one) => {
      const what = one.source === "inbox" ? `inbox question: ${clip(printable(one.what))}` : one.what;
      return `  ${one.unknown ? "unknown, was " : ""}${what}${one.about === null ? "" : ` (${one.about})`}`;
    }),
    ...all.unknown.map((why) => `  unknown: ${why}`),
  ];
  const elsewhere = all.sessions.filter((session) => !session.plans.some((plan) => planNames.includes(plan)));
  return {
    before: [
      `Slices running: ${count}.`,
      ...(all.none ? ["No session has been recorded for this project."] : []),
      "Waiting for you:",
      ...(waiting.length === 0 ? ["  nothing is recorded"] : waiting),
    ],
    plan: (name: string) => {
      const own = all.sessions.filter((session) => session.plans.includes(name));
      return own.length === 0 ? [] : ["    sessions:", ...own.flatMap(sessionLines).map((line) => `      ${line}`)];
    },
    after: elsewhere.length === 0 ? [] : ["", "Other sessions", ...elsewhere.flatMap(sessionLines).map((line) => `  ${line}`)],
  };
}
