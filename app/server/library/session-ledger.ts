// The session ledger: one private file for each project, with one record for each live session. It holds no
// title, free text or thread id. Only `upshot dashboard session` writes it and `upshot hub status` reads it.
import { z } from "zod";

import { activityPlanSchema, activitySliceRef } from "../../shared/activity-report.ts";
import { waitForLock } from "../lock/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";

export const SESSION_KINDS = ["brainstorm", "plan", "build", "slice"] as const;
export const SESSION_WAITS = ["answer", "testing", "approval", "checks", "merge", "slot"] as const;
/** A record not seen for this long no longer says what its session does. */
export const SESSION_FRESH_MS = 60 * 60_000;
/** A record not seen for this long goes at the next write. */
export const SESSION_KEPT_MS = 7 * 24 * 60 * 60_000;
const MOST_RECORDS = 100;
const LOCK_LIMIT = 5_000;

// No later than a date can hold.
const time = z.int().nonnegative().max(8.64e15);
const sessionSchema = z.strictObject({
  run: z.uuid(),
  kind: z.enum(SESSION_KINDS),
  plan: activityPlanSchema.nullable(),
  slices: z.array(z.string().max(128).regex(activitySliceRef)).max(16),
  branch: z.string().max(200).regex(/^[\w./#@+-]+$/).nullable(),
  pullRequest: z.int().positive().nullable(),
  state: z.enum(["working", "waiting"]),
  waitsFor: z.enum(SESSION_WAITS).nullable(),
  began: time,
  seen: time,
}).refine((record) => (record.state === "waiting") === (record.waitsFor !== null), "A waiting session names what it waits for, and only it.");
export type SessionRecord = z.infer<typeof sessionSchema>;

const fileSchema = z.strictObject({ version: z.literal(1), sessions: z.array(z.unknown()).max(MOST_RECORDS) });
const runOf = z.object({ run: z.string() });
const seenOf = z.object({ seen: time });

/** What a session states about itself. `seen` and `began` are the writer's. */
export type SessionReport = Omit<SessionRecord, "began" | "seen">;

export interface Ledger {
  /** `missing` means that no session was ever written here. */
  state: "read" | "missing" | "unreadable";
  sessions: SessionRecord[];
  /** Records that are in the file and cannot be read. */
  damaged: number;
}

const fileName = (projectId: string) => {
  if (!/^[a-f0-9]{64}$/.test(projectId)) throw new Error("Invalid project.");
  return `sessions-${projectId}.json`;
};

/** Reads without creating or changing anything. */
export function readSessions(home: string, projectId: string): Ledger {
  try {
    const text = openPrivateFolder(home, { create: false })?.read(fileName(projectId));
    if (text === undefined || text === null) return { state: "missing", sessions: [], damaged: 0 };
    const rows = fileSchema.parse(JSON.parse(text)).sessions;
    const sessions = rows.flatMap((row) => sessionSchema.safeParse(row).data ?? []);
    return { state: "read", sessions, damaged: rows.length - sessions.length };
  } catch {
    return { state: "unreadable", sessions: [], damaged: 0 };
  }
}

/** Sets the record of one run, or removes it when `report` is null. */
export async function writeSession(home: string, projectId: string, run: string, report: SessionReport | null, now: number): Promise<void> {
  const name = fileName(projectId);
  const folder = openPrivateFolder(home, { create: true });
  // The lock of the file of pull requests. The system releases it after a crash.
  const release = await waitForLock(folder, "registrations.lock", LOCK_LIMIT);
  if (release === null) throw new Error("The session ledger is changing. Try again.");
  try {
    const text = folder.read(name);
    if (text === null && report === null) return;
    let rows: unknown[] = [];
    if (text !== null) {
      try {
        rows = fileSchema.parse(JSON.parse(text)).sessions;
      } catch {
        throw new Error(`The session ledger cannot be read. Delete ${folder.file(name)} to start a new one.`);
      }
    }
    const before = rows.flatMap((row) => sessionSchema.safeParse(row).data ?? []).find((record) => record.run === run);
    if (report !== null) {
      if (report.kind === "slice" && report.slices.length === 0) throw new Error("A slice session names its slice with --slice.");
      // A slice that a build launched has the build's run UUID, and would take over its record.
      if (before !== undefined && before.kind !== report.kind) {
        throw new Error(`This run already records a ${before.kind} session. Use a run UUID of its own, or end that session first if it is yours.`);
      }
    }
    // A record of a newer version stays as it is until it is as old as any other.
    const kept = rows.filter((row) => {
      const seen = seenOf.safeParse(row).data?.seen;
      return runOf.safeParse(row).data?.run !== run && (seen === undefined || seen + SESSION_KEPT_MS > now);
    });
    if (report !== null) {
      if (kept.length >= MOST_RECORDS) throw new Error("The session ledger is full. End the sessions that are over.");
      kept.push(sessionSchema.parse({ ...report, run, began: before?.began ?? now, seen: now }));
    }
    folder.write(name, JSON.stringify({ version: 1, sessions: kept }));
  } finally {
    release();
  }
}
