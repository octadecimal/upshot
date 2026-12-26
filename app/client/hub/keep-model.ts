import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import type { HubActivityItem } from "../../shared/hub.ts";
import { type HubItem, hubItemsSchema, ITEMS_PATH, keptAnswerSchema } from "../../shared/hub-items.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useAnswer } from "../data/index.ts";
import { stillApplies, type WorkChoice, workRow } from "./keep-work.ts";
import { useLook } from "./threads-model.ts";

export const CHOICE_WORDS = {
  keep: "Kept. It stays here when its session record is gone.",
  back: "Back in recent activity. It goes when its session record goes.",
} as const;

export interface Choice extends WorkChoice {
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
) & {
  /** Set once the view changed. The line then shows with its row, and no longer keeps the row in a view. */
  moved?: boolean;
};

/** The session records that the page has: its recent activity, and whether all of them could be read. */
export interface Records {
  activity: readonly HubActivityItem[];
  canRemove: boolean;
}

export interface KeptHandle {
  /** The kept items, or null before the first answer. */
  items: readonly HubItem[] | null;
  isUnread: boolean;
  reload: () => void;
  /** The line of each row. A done one shows only while its Undo still gives back what was there. */
  lines: ReadonlyMap<string, Line>;
  /** The rows that a choice keeps in this view. */
  stays: ReadonlyMap<string, Line>;
  canRemove: boolean;
  /** What to say to a screen reader. */
  said: string;
  choose: (choice: Choice) => void;
  undo: (row: string) => void;
}

/**
 * The project's kept items, and what the person's last choices on them did. A done line stays until the view changes, and an
 * unsaved one until it is saved. `view` names the filters, `changed` what else makes the items worth reading again.
 */
export function useKept(project: string, view: string, changed: unknown, records: Records): KeptHandle {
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
  const [lines, setLines] = useState<ReadonlyMap<string, Line>>(new Map());
  const [said, setSaid] = useState("");
  const shownView = useRef(0);
  const busy = useRef(new Set<string>());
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
    const { action, id, title, row, words, next, from } = choice;
    if (busy.current.has(id)) return;
    busy.current.add(id);
    const own = shownView.current;
    const unsaved = (why: string) => {
      show(row, { kind: "unsaved", words: `Not saved. ${why}`, retry: choice, moved: own !== shownView.current });
      setSaid(`${title}: not saved. ${why}`);
      setFocus({ row });
    };
    let after = row;
    let undo: Choice | undefined;
    try {
      // Another window may have changed what an Undo was for, or a forget whose activity the item knows only by a session.
      const mayDiffer = choice.isUndo === true || (action === "forget" && choice.isRemoval !== true && from !== id);
      const items = mayDiffer ? (await look())?.items : data?.items ?? [];
      if (items === undefined) {
        unsaved("Your PC did not answer.");
        return;
      }
      if (!stillApplies(choice, items, latest.current.activity, latest.current.canRemove)) {
        show(row, null);
        setSaid(`${title} changed meanwhile, so nothing was done.`);
        setFocus({ row });
        return;
      }
      const body = { project, id };
      const since = finished.current;
      let answer;
      if (action === "keep") {
        const kept = await ask("POST", `${ITEMS_PATH}/keep`, keptAnswerSchema, body);
        if (row.startsWith("work:")) after = workRow(kept.kept);
        undo = { action: "forget", id: kept.kept, title, row: after, from: id, isUndo: true };
        answer = kept;
      } else {
        answer = await ask("POST", `${ITEMS_PATH}/forget`, hubItemsSchema, body);
        if (row.startsWith("work:") && from !== undefined) after = workRow(from);
        if (from !== undefined) undo = { action: "keep", id: from, title, row: after, isUndo: true };
      }
      const isNewest = finished.current === since;
      finished.current += 1;
      if (isNewest) accept(answer);
      else await look();
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      unsaved(error.reason === "refused" ? error.message : "Your PC did not answer.");
      return;
    } finally {
      busy.current.delete(id);
    }
    const line: Line | null = words === undefined || undo === undefined || own !== shownView.current ? null : { kind: "done", words, undo };
    show(after, line, row);
    setSaid(words === undefined ? next === undefined ? `Undone. ${title} is as it was.` : `${title} was removed.` : `${title}: ${words}`);
    setFocus({ row: after, next });
  };

  const items = data?.items ?? null;
  const shown = new Map([...lines].filter(([, line]) => line.kind === "unsaved"
    || items !== null && stillApplies(line.undo, items, records.activity, records.canRemove)));

  return {
    items,
    isUnread: data === null && problem !== null,
    reload: () => { void look(); },
    lines: shown,
    stays: new Map([...shown].filter(([, line]) => line.moved !== true)),
    canRemove: records.canRemove,
    said,
    choose: (choice) => { void save(choice); },
    undo: (row) => {
      const line = shown.get(row);
      if (line?.kind === "done") void save(line.undo);
    },
  };
}

/** Moves the focus to the row's next choice, unless the person has moved on meanwhile. */
function focusAfter(row: string, next: HTMLElement | null | undefined): void {
  const found = document.querySelector<HTMLElement>(`main [data-hub-row="${CSS.escape(row)}"]`);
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
