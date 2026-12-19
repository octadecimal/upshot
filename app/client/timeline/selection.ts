import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

/** One selected thing, as one text: `slice:sync/3`, `plan:sync.md`, `task:…`, `milestone:…` or `sessions`. */
export type Selection = `slice:${string}` | `plan:${string}` | `task:${string}` | `milestone:${string}` | "sessions";

const ITEM = /^(?:(?:plan|task|milestone):.+|sessions)$/;

export function isSelection(text: string): text is Selection {
  return ITEM.test(text) || /^slice:.+$/.test(text);
}

/** The name behind the kind, such as `sync/3`, or `null` when something else is selected. */
export function nameIn(selection: Selection | null, kind: "slice" | "plan" | "task" | "milestone"): string | null {
  return selection?.startsWith(`${kind}:`) === true ? selection.slice(kind.length + 1) : null;
}

/** What the address selects. A slice has its own parameter, as on the other screens, and everything else is an `item`. */
export function selectionIn(search: URLSearchParams): Selection | null {
  const slice = search.get("slice");
  if (slice !== null && slice !== "") return `slice:${slice}`;
  const item = search.get("item");
  return item !== null && ITEM.test(item) && isSelection(item) ? item : null;
}

/** `of` is the project that the selection belongs to, where the address shows every project. */
export function withSelection(search: URLSearchParams, selection: Selection | null, of: string | null = null): URLSearchParams {
  const next = new URLSearchParams(search);
  for (const name of ["slice", "item", "of"]) next.delete(name);
  const slice = nameIn(selection, "slice");
  if (slice !== null) next.set("slice", slice);
  else if (selection !== null) next.set("item", selection);
  if (selection !== null && of !== null) next.set("of", of);
  return next;
}

/** The one selection, which the address holds. The browser's Back button leaves it, and not each thing that was looked at. */
export function useSelection(): [Selection | null, (selection: Selection | null, of?: string | null) => void] {
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const selected = selectionIn(search);
  return [selected, (selection, of = null) => {
    void navigate({ search: withSelection(search, selection, of).toString() }, { replace: selected !== null, preventScrollReset: true, state: selected === null || wasSelectedHere(location.state) ? SELECTED_HERE : null });
  }];
}

const SELECTED_HERE = { selectedHere: true };

/**
 * Leaves the selection as the browser's Back button does, for a sheet that shows it. Without an entry of the same
 * screen before this one, the selection goes from the address instead.
 */
export function useLeaveSelection(): () => void {
  const location = useLocation();
  const navigate = useNavigate();
  const isLeaving = useRef(false);
  useEffect(() => { isLeaving.current = false; }, [location.key]);
  return () => {
    // Going back takes a moment, and a second press of Escape must not leave the screen.
    if (isLeaving.current) return;
    isLeaving.current = true;
    if (wasSelectedHere(location.state)) void navigate(-1);
    else void navigate({ search: withSelection(new URLSearchParams(location.search), null).toString() }, { replace: true, preventScrollReset: true });
  };
}

function wasSelectedHere(state: unknown): boolean {
  return typeof state === "object" && state !== null && "selectedHere" in state;
}
