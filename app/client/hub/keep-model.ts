import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import type { HubActivityItem, HubPlan } from "../../shared/hub.ts";
import {
  attachAnswerSchema, type HubArchived, type HubItem, type HubItems, hubItemsSchema, ITEM_CHANGED, ITEMS_PATH, keptAnswerSchema, PLAN_GONE,
} from "../../shared/hub-items.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useAnswer } from "../data/index.ts";
import { ARCHIVE_WORDS, archiveApplies, type ArchiveChoice, archivedRows, type ArchiveMemory, choiceKey, movedRows, planRow, remember } from "./archive-model.ts";
import { stillApplies, type WorkChoice, workRow } from "./keep-work.ts";
import { useLook } from "./threads-model.ts";

export const CHOICE_WORDS = {
  keep: "Kept. It stays here when its session record is gone.",
  back: "Back in recent activity. It goes when its session record goes.",
  detach: "Detached. It is a one-off again.",
} as const;

export type Choice = ChoiceParts & (WorkChoice | ArchiveChoice);

interface ChoiceParts {
  title: string;
  /** An Undo, which looks again at what is kept before it does anything. */
  isUndo?: boolean;
  /** The row where the choice was made. */
  row: string;
  /** What the choice says where it was saved, with the Undo that gives back what was there. A removal and an Undo say nothing. */
  words?: string;
  /** For a removal, which takes the row away: what takes the focus then. */
  next?: HTMLElement | null;
  /** The activity that an item to forget came from, which Undo keeps again. */
  from?: string | undefined;
}

export type Line = (
  | { kind: "done"; words: string; undo: Choice }
  | { kind: "unsaved"; words: string; retry: Choice }
  /** The server said no, and would again. */
  | { kind: "refused"; words: string; choice: Choice }
) & {
  /** Set once the view changed. The line then shows with its row, and no longer keeps the row in a view. */
  moved?: boolean;
};

/** What the page has of the project: its recent activity, whether all session records could be read, and its plans. */
export interface Records {
  activity: readonly HubActivityItem[];
  canRemove: boolean;
  /** Null while they cannot be read. */
  plans: readonly Pick<HubPlan, "name" | "title">[] | null;
}

export interface KeptHandle {
  /** The kept items, or null before the first answer. */
  items: readonly HubItem[] | null;
  isUnread: boolean;
  /** The rows of what is archived. Empty before the first answer. */
  archived: ReadonlySet<string>;
  /** The rows that the view showed and that an archive choice took out of it. A line takes the place of each. */
  left: ReadonlySet<string>;
  reload: () => void;
  /** The line of each row. A done one shows only while its Undo still gives back what was there, and a refused one while the item stays. */
  lines: ReadonlyMap<string, Line>;
  /** The rows that a choice keeps in this view. */
  stays: ReadonlyMap<string, Line>;
  pending?: ReadonlySet<string>;
  canRemove: boolean;
  /** What to say to a screen reader. */
  said: string;
  choose: (choice: Choice) => void;
  undo: (row: string) => void;
}

/**
 * The project's kept items, and what the person's last choices on them did. A line stays until the view changes, and an
 * unsaved one until it is saved or another window changed the item. `view` names the filters, `isArchive` is set in the view of
 * what is archived, and `changed` is what else makes the items worth reading again.
 */
export function useKept(project: string, view: string, isArchive: boolean, changed: unknown, records: Records): KeptHandle {
  const { data, problem, reload, accept } = useAnswer(`${ITEMS_PATH}?project=${project}`, hubItemsSchema, 0, "optional");
  // How many reads and saves have finished, so that a late answer to a save does not replace a newer one.
  const finished = useRef(0);
  const look = useCallback(async () => {
    const answer = await reload();
    finished.current += 1;
    return answer;
  }, [reload]);
  useLook(look);
  // A read of the threads can have given an item its link.
  useEffect(() => { if (changed !== null) void look(); }, [changed, look]);
  const latest = useRef(records);
  useLayoutEffect(() => { latest.current = records; });
  const [held, setMemory] = useState<ArchiveMemory | null>(null);
  const memory = remember(held, view, data?.archived ?? null);
  if (memory !== held) setMemory(memory);
  const [lines, setLines] = useState<ReadonlyMap<string, Line>>(new Map());
  const [said, setSaid] = useState("");
  const shownView = useRef(0);
  const busy = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState<{ row: string; next?: HTMLElement | null | undefined } | null>(null);
  useLayoutEffect(() => () => {
    shownView.current += 1;
    setLines((before) => new Map([...before].flatMap(([row, line]) => line.kind === "unsaved" ? [[row, { ...line, moved: true }]] : [])));
  }, [view]);
  useEffect(() => {
    if (focus !== null) focusAfter(focus.row, focus.next);
  }, [focus]);

  const show = useCallback((row: string, line: Line | null, from?: string) => {
    setLines((before) => {
      const next = new Map(before);
      if (from !== undefined) next.delete(from);
      if (line === null) next.delete(row);
      else next.set(row, line);
      return next;
    });
  }, []);

  const save = async (choice: Choice) => {
    const { title, row, words, next, from } = choice;
    const key = choiceKey(choice);
    if (busy.current.has(key)) return;
    busy.current.add(key);
    setPending((before) => new Set(before).add(row));
    const own = shownView.current;
    const unsaved = (why: string) => {
      show(row, { kind: "unsaved", words: `Not saved. ${why}`, retry: choice, moved: own !== shownView.current });
      setSaid(`${title}: not saved. ${why}`);
      setFocus({ row });
    };
    const drop = () => {
      show(row, null);
      setSaid(`${title} changed meanwhile, so nothing was done.`);
      setFocus({ row });
    };
    let after = row;
    let undo: Choice | undefined;
    try {
      // Another window may have changed what an Undo was for, or a forget whose activity the item knows only by a session.
      const mayDiffer = choice.isUndo === true || choice.action === "attach" || (choice.action === "forget" && choice.isRemoval !== true && from !== choice.id);
      const known = mayDiffer ? await look() : data ?? NOTHING;
      if (known === null) {
        unsaved("Your PC did not answer.");
        return;
      }
      if (!applies(choice, known, latest.current)) {
        drop();
        return;
      }
      const since = finished.current;
      let answer;
      if ("what" in choice) {
        const { action, what } = choice;
        answer = await ask("POST", `${ITEMS_PATH}/${action}`, hubItemsSchema, { project, what });
        undo = { action: action === "archive" ? "bring-back" : "archive", what, title, row, isUndo: true };
      } else if (choice.action === "keep") {
        const { id, plan = null } = choice;
        const kept = await ask("POST", `${ITEMS_PATH}/keep`, keptAnswerSchema, plan === null ? { project, id, restore: choice.declined } : { project, id, plan });
        if (row.startsWith("work:")) after = workRow(kept.kept);
        // Another window can have kept it already. An attach then only took it to the plan, or it was there and nothing is to undo.
        undo = kept.did === "nothing" ? undefined
          : plan !== null && kept.did === "attached" ? { action: "attach", id: kept.kept, plan: null, was: plan, title, row: after, isUndo: true }
          : { action: "forget", id: kept.kept, was: plan, title, row: after, from: id, isUndo: true };
        answer = kept;
      } else if (choice.action === "attach") {
        const { action, id, plan = null, was = null } = choice;
        const { suggestions } = choice;
        const saved = await ask("POST", `${ITEMS_PATH}/attach`, attachAnswerSchema, { project, id, plan, was, suggestions, isUndo: choice.isUndo });
        answer = saved;
        if (saved.changed) {
          undo = { action, id, plan: was, was: plan, title, row, isUndo: true,
            suggestions: suggestions === undefined ? undefined : { before: suggestions.after, after: suggestions.before } };
        }
      } else {
        answer = await ask("POST", `${ITEMS_PATH}/forget`, hubItemsSchema, { project, id: choice.id, was: choice.was ?? null, declined: choice.declined });
        if (row.startsWith("work:") && from !== undefined) after = workRow(from);
        if (from !== undefined) undo = { action: "keep", id: from, declined: choice.declined, title, row: after, isUndo: true };
      }
      const isNewest = finished.current === since;
      finished.current += 1;
      if (isNewest) accept(answer);
      else await look();
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      // Another window was faster than the look. What the row shows then says what became of it.
      const now = error.code === ITEM_CHANGED || error.code === PLAN_GONE ? await look() : null;
      if (now !== null && !applies(choice, now, latest.current)) {
        drop();
        return;
      }
      if (error.code === PLAN_GONE || error.code === ITEM_CHANGED) {
        show(row, { kind: "refused", words: error.message, choice, moved: own !== shownView.current });
        setSaid(`${title}: ${error.message}`);
        setFocus({ row });
        return;
      }
      unsaved(error.reason === "refused" ? error.message : "Your PC did not answer.");
      return;
    } finally {
      busy.current.delete(key);
      setPending((before) => new Set([...before].filter((one) => one !== row)));
    }
    const line: Line | null = words === undefined || undo === undefined || own !== shownView.current ? null : { kind: "done", words, undo };
    show(after, line, row);
    setSaid(words === undefined ? next === undefined ? `Undone. ${title} is as it was.` : `${title} was removed.` : `${title}: ${words}`);
    setFocus({ row: after, next });
  };

  const items = data?.items ?? null;
  const archived = archivedRows(data?.archived ?? []);
  const own = new Map([...lines].filter(([, line]) => {
    const choice = choiceOf(line);
    if (line.kind !== "unsaved") return data !== null && applies(choice, data, records);
    if (data === null) return true;
    // Another window can have done what this one could not save, or something else that the row then says. Like an Undo, an attach is over
    // once the item is at its plan. What is archived has no choice about its plan.
    return applies({ ...choice, isUndo: true }, data, records) && ("what" in choice || !archived.has(choiceKey(choice)));
  }));
  const isArchiveLine = (line: Line | undefined) => line !== undefined && "what" in choiceOf(line);
  const moved = movedRows(memory, isArchive);
  const stays = new Map([...own].filter(([, line]) => line.moved !== true));
  // A row that another window took out of this view leaves the same line as one that this window did. It replaces a line from an earlier view.
  const others = placesOf(records.plans ?? [], items ?? []).filter(({ row }) => moved.has(row) && !isArchiveLine(stays.get(row))).map(({ what, row, title }): [string, Line] => (
    [row, { kind: "done", words: ARCHIVE_WORDS[isArchive ? "bring-back" : "archive"], undo: { action: isArchive ? "archive" : "bring-back", what, row, title, isUndo: true } }]));
  const shown = new Map([...own, ...others]);

  return {
    items,
    isUnread: data === null && problem !== null,
    archived,
    // A line from an earlier view shows only with its row.
    left: new Set([...shown].filter(([row, line]) => isArchiveLine(line) && archived.has(row) !== isArchive && line.moved !== true).map(([row]) => row)),
    reload: () => { void look(); },
    lines: shown,
    stays,
    pending,
    canRemove: records.canRemove,
    said,
    choose: (choice) => { void save(choice); },
    undo: (row) => {
      const line = shown.get(row);
      if (line?.kind === "done") void save(line.undo);
    },
  };
}

const NOTHING: HubItems = { items: [], archived: [] };

/** What the button of a line would do, and what a refused one is about. */
export const choiceOf = (line: Line): Choice => line.kind === "done" ? line.undo : line.kind === "unsaved" ? line.retry : line.choice;
/** Whether a line is about a kept item's plan or about keeping it, and not about archiving it. */
export const isAbout = (line: Line, id: string) => {
  const choice = choiceOf(line);
  return !("what" in choice) && choice.id === id;
};

function applies(choice: Choice, { items, archived }: HubItems, { activity, canRemove, plans }: Records): boolean {
  if (choice.action === "attach" && archived.some((what) => "item" in what && what.item === choice.id)) return false;
  return "what" in choice ? archiveApplies(choice, { archived, items, plans }) : stillApplies(choice, items, activity, canRemove);
}

/** Everything that can be archived, with the row and the title it has. */
function placesOf(plans: NonNullable<Records["plans"]>, items: readonly HubItem[]): { what: HubArchived; row: string; title: string }[] {
  return [
    ...plans.map(({ name, title }) => ({ what: { plan: name }, row: planRow(name), title })),
    ...items.map(({ id, title }) => ({ what: { item: id }, row: workRow(id), title })),
  ];
}

/** The row in the page with this place. */
export function rowElement(row: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`main [data-hub-row="${CSS.escape(row)}"]`);
}

/** Moves the focus to the row's next choice, unless the person has moved on meanwhile. */
function focusAfter(row: string, next: HTMLElement | null | undefined): void {
  const found = rowElement(row);
  const active = document.activeElement;
  if (active !== null && active !== document.body && found?.contains(active) !== true) return;
  const target = found?.querySelector<HTMLElement>("[data-hub-line]") ?? found?.querySelector<HTMLElement>("[data-hub-stop]")
    ?? (next?.isConnected === true ? next : null);
  target?.focus();
}

/** The stop after a row, or else the one before it, which takes the focus when the row goes. */
export function neighbourStop(row: string): HTMLElement | null {
  const stops = [...document.querySelectorAll<HTMLElement>("main [data-hub-stop]")];
  const inRow = (stop: HTMLElement) => stop.closest("[data-hub-row]")?.getAttribute("data-hub-row") === row;
  const at = stops.findIndex(inRow);
  if (at < 0) return null;
  return stops.slice(at + 1).find((stop) => !inRow(stop)) ?? stops[at - 1] ?? null;
}
