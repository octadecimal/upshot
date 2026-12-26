// The slots of this computer: how many slices all builds together may run, who holds a place, and which builds wait
// for one. One private file serves every project. Only `upshot hub limit` and `upshot hub slot` write it, and
// `upshot hub status` reads it.
import { stripVTControlCharacters } from "node:util";

import { z } from "zod";

import { activitySliceRef } from "../../shared/activity-report.ts";
import { waitForLock } from "../lock/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";

export const DEFAULT_LIMIT = 3;
export const MOST_SLOTS = 50;
/** A slot that is not refreshed, and a build that does not ask again, end after this long. */
export const SLOT_MS = 4 * 60 * 60_000;
/** No clock is this far ahead by chance. A later time says nothing about now, so what it dates has ended. */
const AHEAD_MS = 5 * 60_000;
/** An ended slot is still told about for this long, because its slice may go on. */
const ENDED_TOLD_MS = 24 * 60 * 60_000;
const FILE = "slots.json";
const LOCK = "slots.lock";
const LOCK_LIMIT = 5_000;
const MOST_ENTRIES = 1_000;
const NAME_WIDTH = 80;

// No later than a date can hold.
const time = z.int().nonnegative().max(8.64e15);
export const sliceSchema = z.string().max(128).regex(activitySliceRef);
/** Where a message reaches a coordinator. It is printed inside a command, so it holds nothing that a shell reads. */
export const threadSchema = z.string().max(200).regex(/^[A-Za-z0-9][\w:./@-]*$/);
const holder = z.strictObject({
  slice: sliceSchema,
  run: z.uuid(),
  /** The name of a registered project, or null for any other. */
  project: z.string().max(NAME_WIDTH).nullable(),
});
const slotSchema = holder.extend({ since: time, seen: time });
const waitSchema = holder.extend({ thread: threadSchema.nullable(), asked: time });
const fileSchema = z.strictObject({
  version: z.literal(1),
  /** Null until the person sets one. */
  limit: z.int().min(1).max(MOST_SLOTS).nullable(),
  slots: z.array(slotSchema).max(MOST_ENTRIES),
  waits: z.array(waitSchema).max(MOST_ENTRIES),
});
type SlotFile = z.infer<typeof fileSchema>;
export type Slot = z.infer<typeof slotSchema>;
export type Wait = z.infer<typeof waitSchema>;
/** `inFuture`: its last refresh is a time that has not come yet, so it cannot be told how old it is. */
export type EndedSlot = Slot & { inFuture: boolean };

export interface Slots {
  /** When this was read. */
  now: number;
  limit: number;
  /** The slots that count. */
  held: Slot[];
  /** Slots that ended although nobody gave them back. They count no more, and their slices may still run. */
  ended: EndedSlot[];
  /** What builds wait for: one entry for each slice that was refused. */
  waits: Wait[];
}

export interface Claim {
  run: string;
  slice: string;
  project: string | null;
}

/** A project's name as the file holds it: one short line. */
export function projectLabel(name: string): string | null {
  const line = stripVTControlCharacters(name).replaceAll(/[\s\p{C}]+/gu, " ").trim();
  return line === "" ? null : line.slice(0, NAME_WIDTH);
}

const isFuture = (at: number, now: number) => at > now + AHEAD_MS;
const isFresh = (at: number, now: number) => !isFuture(at, now) && at + SLOT_MS > now;

function view({ limit, slots, waits }: SlotFile, now: number): Slots {
  return {
    now,
    limit: limit ?? DEFAULT_LIMIT,
    held: slots.filter((slot) => isFresh(slot.seen, now)),
    ended: slots.filter((slot) => !isFresh(slot.seen, now)).map((slot) => ({ ...slot, inFuture: isFuture(slot.seen, now) })),
    waits,
  };
}

/** Drops what is over. */
function current(file: SlotFile, now: number): SlotFile {
  return {
    ...file,
    slots: file.slots.filter((slot) => slot.seen + ENDED_TOLD_MS > now),
    waits: file.waits.filter((wait) => isFresh(wait.asked, now)),
  };
}

function unusable(path: string, why: string, after = "") {
  return new Error(`The slots of this computer cannot be used, so no slot is given: ${why}\nDelete ${path} and run the command again.${after}`);
}
const FORGOTTEN = ` Every build then takes its slots again, and the limit is ${String(DEFAULT_LIMIT)} until you set it.`;

const reason = (error: unknown) => error instanceof z.ZodError || error instanceof SyntaxError ? "the file is damaged"
  : error instanceof Error ? error.message : String(error);

type Folder = NonNullable<ReturnType<typeof openPrivateFolder>>;

function read(folder: Folder | null, now: number): SlotFile {
  if (folder === null) return { version: 1, limit: null, slots: [], waits: [] };
  try {
    const text = folder.read(FILE);
    return text === null ? { version: 1, limit: null, slots: [], waits: [] } : current(fileSchema.parse(JSON.parse(text)), now);
  } catch (error) {
    throw unusable(folder.file(FILE), reason(error), FORGOTTEN);
  }
}

/** Reads without creating or changing anything. Throws when the file cannot be used. */
export function readSlots(home: string, now: number): Slots {
  return view(read(openPrivateFolder(home, { create: false }), now), now);
}

function save(folder: Folder, file: SlotFile) {
  // Checked before it is written, so that this command never leaves a file that the next one cannot use.
  if (!fileSchema.safeParse(file).success) throw unusable(folder.file(FILE), "the file is full", FORGOTTEN);
  try {
    folder.write(FILE, JSON.stringify(file), { flush: true });
  } catch (error) {
    // The error's own words name a file that is gone by now.
    const code = error instanceof Error && "code" in error ? ` (${String(error.code)})` : "";
    throw unusable(folder.file(FILE), `the file cannot be written${code}. It may be read-only, or another program holds it`, FORGOTTEN);
  }
}

/** Reads, decides and writes in one step, which no other process can come between. */
async function change<Result>(home: string, clock: () => number, edit: (file: SlotFile, now: number) => Result): Promise<Result & { slots: Slots }> {
  const folder = openPrivateFolder(home, { create: true });
  let release;
  try {
    release = await waitForLock(folder, LOCK, LOCK_LIMIT);
  } catch (error) {
    throw unusable(folder.file(LOCK), reason(error));
  }
  if (release === null) throw new Error("Another command is changing the slots, so no slot is given. Try again.");
  try {
    const now = clock();
    const file = read(folder, now);
    const result = edit(file, now);
    save(folder, file);
    return { ...result, slots: view(file, now) };
  } finally {
    release();
  }
}

const same = ({ run, slice }: Claim) => (one: Claim) => one.run === run && one.slice === slice;

/**
 * Takes a slot, or refreshes the one that this build holds for this slice. When none is free, the build waits.
 * `ended` is this slice's own slot when it had ended before.
 */
export function takeSlot(home: string, claim: Claim, thread: string | null, clock: () => number) {
  return change(home, clock, (file, now) => {
    const { held, ended, limit } = view(file, now);
    const refreshed = held.find(same(claim));
    const before = refreshed === undefined ? ended.find(same(claim)) ?? null : null;
    // One coordinator runs a build, so what it said last about its thread holds for everything it waits for.
    const known = thread ?? file.waits.find((wait) => wait.run === claim.run)?.thread ?? null;
    file.waits = file.waits.filter((wait) => !same(claim)(wait));
    if (refreshed !== undefined || held.length < limit) {
      file.slots = [...file.slots.filter((slot) => !same(claim)(slot)), { ...claim, since: refreshed?.since ?? now, seen: now }];
      return { outcome: refreshed === undefined ? "taken" as const : "refreshed" as const, ended: before };
    }
    file.waits = [...file.waits.map((wait) => (wait.run === claim.run ? { ...wait, thread: known } : wait)), { ...claim, thread: known, asked: now }];
    return { outcome: "refused" as const, ended: before };
  });
}

/** Gives a slot back, and ends the wait for that slice. */
export function releaseSlot(home: string, claim: Omit<Claim, "project">, clock: () => number) {
  return change(home, clock, (file, now) => {
    const is = same({ ...claim, project: null });
    const { held, ended } = view(file, now);
    file.slots = file.slots.filter((slot) => !is(slot));
    file.waits = file.waits.filter((wait) => !is(wait));
    return { outcome: held.some(is) ? "released" as const : ended.some(is) ? "ended" as const : "none" as const };
  });
}

/** Sets how many slices may run at once. Nothing that runs is stopped. */
export function setLimit(home: string, limit: number, clock: () => number) {
  return change(home, clock, (file) => {
    file.limit = limit;
    return {};
  });
}
