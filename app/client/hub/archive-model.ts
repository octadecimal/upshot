import type { HubArchived } from "../../shared/hub-items.ts";
import { workRow } from "./keep-work.ts";

/** The place of a plan's row. The plan is known by its file name, so a renamed one has another place. */
export const planRow = (name: string) => `plan:${name}`;
export const rowOf = (what: HubArchived) => "plan" in what ? planRow(what.plan) : workRow(what.item);
export const archivedRows = (archived: readonly HubArchived[]): ReadonlySet<string> => new Set(archived.map(rowOf));

/** A choice about where an item shows. It deletes nothing. */
export interface ArchiveChoice {
  action: "archive" | "bring-back";
  what: HubArchived;
}

/** What each choice says where the row was. */
export const ARCHIVE_WORDS = { archive: "Archived. Nothing is deleted.", "bring-back": "Back at its place in the timeline." } as const;

/** Whether a choice still changes anything. */
export function archiveApplies({ action, what }: ArchiveChoice, archived: ReadonlySet<string>): boolean {
  return archived.has(rowOf(what)) === (action === "bring-back");
}

/** What was archived since a view opened: the whole time, and at any time. */
export interface ArchiveMemory {
  view: string;
  archived: readonly HubArchived[] | null;
  always: ReadonlySet<string>;
  ever: ReadonlySet<string>;
}

/** Takes in an answer of the PC. Another view starts again from what is archived then. */
export function remember(memory: ArchiveMemory | null, view: string, archived: readonly HubArchived[] | null): ArchiveMemory {
  if (memory?.view === view && memory.archived === archived) return memory;
  const now = archivedRows(archived ?? []);
  if (memory?.view !== view || memory.archived === null || archived === null) return { view, archived, always: now, ever: now };
  return { view, archived, always: new Set([...memory.always].filter((row) => now.has(row))), ever: new Set([...memory.ever, ...now]) };
}

/** The rows that this view showed and that are on the other side now, whichever window did that. */
export function movedRows({ archived, always, ever }: ArchiveMemory, isArchive: boolean): ReadonlySet<string> {
  const now = archivedRows(archived ?? []);
  return new Set(isArchive ? [...ever].filter((row) => !now.has(row)) : [...now].filter((row) => !always.has(row)));
}

/**
 * What a view has of all plans or one-offs: `here` is on its side and counts, and `shown` also has those that left it and whose
 * place a line now takes. `isArchive` is the view of what is archived.
 */
export function ofView<Item>(
  all: readonly Item[], rowOfItem: (item: Item) => string, archived: ReadonlySet<string>, isArchive: boolean, left: { has: (row: string) => boolean },
): { here: Item[]; shown: Item[] } {
  const isHere = (item: Item) => archived.has(rowOfItem(item)) === isArchive;
  return { here: all.filter(isHere), shown: all.filter((item) => isHere(item) || left.has(rowOfItem(item))) };
}
