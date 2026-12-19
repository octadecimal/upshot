import { useNavigate, useSearchParams } from "react-router";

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

export function withSelection(search: URLSearchParams, selection: Selection | null): URLSearchParams {
  const next = new URLSearchParams(search);
  next.delete("slice");
  next.delete("item");
  const slice = nameIn(selection, "slice");
  if (slice !== null) next.set("slice", slice);
  else if (selection !== null) next.set("item", selection);
  return next;
}

/** The one selection, which the address holds. The browser's Back button leaves it, and not each thing that was looked at. */
export function useSelection(): [Selection | null, (selection: Selection | null) => void] {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const selected = selectionIn(search);
  return [selected, (selection) => {
    void navigate({ search: withSelection(search, selection).toString() }, { replace: selected !== null, preventScrollReset: true });
  }];
}
