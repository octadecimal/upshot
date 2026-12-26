import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { type HubItem, hubItemsSchema, ITEMS_PATH, keptAnswerSchema } from "../../shared/hub-items.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useAnswer } from "../data/index.ts";
import { workRow } from "./keep-work.ts";
import { useLook } from "./threads-model.ts";

export const CHOICE_WORDS = {
  keep: "Kept. It stays here when its session record is gone.",
  back: "Back in recent activity. It goes when its session record goes.",
} as const;

export interface Choice {
  action: "keep" | "forget";
  /** The activity's ID to keep, or the item's to forget. */
  id: string;
  title: string;
  /** The row where the choice was made. */
  row: string;
  /** What the choice says where it was saved, with the Undo that gives back what was there. A removal and an Undo say nothing. */
  words?: string;
  /** For a removal, which takes the row away: what takes the focus then. */
  next?: HTMLElement | null;
  /** The activity that an item to forget came from, which Undo keeps again. */
  from?: string | undefined;
}

export type Line =
  | { kind: "done"; words: string; undo: Choice }
  | { kind: "unsaved"; words: string; retry: Choice };

export interface KeptHandle {
  /** The kept items, or null before the first answer. */
  items: readonly HubItem[] | null;
  isUnread: boolean;
  reload: () => void;
  lines: ReadonlyMap<string, Line>;
  /** What to say to a screen reader. */
  said: string;
  choose: (choice: Choice) => void;
  undo: (row: string) => void;
}

/**
 * The project's kept items, and what the person's last choices on them did. The lines stay until the view changes. `view`
 * names the filters, `changed` what else makes the items worth reading again.
 */
export function useKept(project: string, view: string, changed: unknown): KeptHandle {
  const { data, problem, reload, accept } = useAnswer(`${ITEMS_PATH}?project=${project}`, hubItemsSchema, 0);
  useLook(reload);
  // A read of the threads can have given an item its link.
  useEffect(() => { if (changed !== null) void reload(); }, [changed, reload]);
  const [lines, setLines] = useState<ReadonlyMap<string, Line>>(new Map());
  const [said, setSaid] = useState("");
  const shownView = useRef(0);
  const busy = useRef(new Set<string>());
  const [focus, setFocus] = useState<{ row: string; next?: HTMLElement | null | undefined } | null>(null);
  useLayoutEffect(() => () => {
    shownView.current += 1;
    setLines(new Map());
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
    if (busy.current.has(row)) return;
    busy.current.add(row);
    const own = shownView.current;
    let after = row;
    let undo: Choice | undefined;
    try {
      const body = { project, id };
      if (action === "keep") {
        const answer = await ask("POST", `${ITEMS_PATH}/keep`, keptAnswerSchema, body);
        accept(answer);
        if (row.startsWith("work:")) after = workRow(answer.kept);
        undo = { action: "forget", id: answer.kept, title, row: after, from: id };
      } else {
        accept(await ask("POST", `${ITEMS_PATH}/forget`, hubItemsSchema, body));
        if (row.startsWith("work:") && from !== undefined) after = workRow(from);
        if (from !== undefined) undo = { action: "keep", id: from, title, row: after };
      }
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      const why = error.reason === "refused" ? error.message : "Your PC did not answer.";
      // A line of another view would have no row to stand by.
      if (own === shownView.current) show(row, { kind: "unsaved", words: `Not saved. ${why}`, retry: choice });
      setSaid(`${title}: not saved. ${why}`);
      setFocus({ row });
      return;
    } finally {
      busy.current.delete(row);
    }
    const line: Line | null = words === undefined || undo === undefined ? null : { kind: "done", words, undo };
    if (own === shownView.current) show(after, line, row);
    setSaid(words === undefined ? next === undefined ? `Undone. ${title} is as it was.` : `${title} was removed.` : `${title}: ${words}`);
    setFocus({ row: after, next });
  };

  return {
    items: data?.items ?? null,
    isUnread: data === null && problem !== null,
    reload: () => { void reload(); },
    lines,
    said,
    choose: (choice) => { void save(choice); },
    undo: (row) => {
      const line = lines.get(row);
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
