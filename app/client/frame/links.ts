import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { PAGE } from "../page/index.ts";

/** What counts as a phone. `styles.css` has the same words as its `phone` variant. */
export const PHONE = "(max-width: 700px), (pointer: coarse) and (max-height: 520px)";

const SHARED_PARENTS = {
  "/needs-you": null,
  "/question": "/needs-you",
  "/replies": "/needs-you",
  "/running": null,
  "/timeline": null,
  "/plans": null,
  "/plan": "/plans",
  "/slice": "/plans",
  "/list": "/plans",
  "/board": "/plans",
  "/graph": "/plans",
  "/quota": null,
  "/insights": "/plans",
  "/settings": "/plans",
} as const satisfies Readonly<Record<string, `/${string}` | null>>;

/** PC screens and the address Back uses when the browser has no previous entry. */
export const PARENTS = {
  ...SHARED_PARENTS,
  // A paired phone comes from Plans, so its Hub has Back there. A narrow window on the PC keeps its tabs.
  "/hub": PAGE.isPhoneListener ? "/plans" : null,
} as const satisfies Readonly<Record<string, `/${string}` | null>>;

export const RECEIVER_PARENTS = {
  ...SHARED_PARENTS,
  "/open-on-pc": "/plans",
  "/companion": "/plans",
  "/companion/running": "/companion",
  "/companion/plans": "/companion",
  "/companion/needs-you": "/companion",
  "/companion/quota": "/companion",
  "/companion/receiver": "/companion",
} as const satisfies Readonly<Record<string, `/${string}` | null>>;
export type ReceiverPath = keyof typeof RECEIVER_PARENTS;
export type Path = keyof typeof PARENTS | ReceiverPath;
const ALL_PARENTS: Readonly<Record<Path, Path | null>> = { ...PARENTS, ...RECEIVER_PARENTS };

export function parentOf(path: Path): Path | null {
  return ALL_PARENTS[path];
}

export function isReceiverPath(path: Path): path is ReceiverPath {
  return Object.hasOwn(RECEIVER_PARENTS, path);
}

export function isCompanionPath(path: Path | null): boolean {
  return path === "/companion" || path?.startsWith("/companion/") === true;
}

/** What an address may name besides its screen. A filter or selection that a link should keep goes here. */
export interface Params {
  project?: string | null;
  /** An empty string identifies work outside the listed projects. */
  area?: string | null;
  /** The name of a plan's file. */
  plan?: string | null;
  /** The ID of the linked worktree whose version of the plan is meant. */
  worktree?: string | null;
  /** A slice's reference, such as `sync/3`. */
  slice?: string | null;
  /** What else the Timeline selects, such as `task:…` or `plan:sync.md`. */
  item?: string | null;
  /** The project that the Timeline's selection belongs to, where the address shows every project. */
  of?: string | null;
  question?: string | null;
  /** A part of the settings, such as `routing`. */
  section?: string | null;
  /** The ID of a comment, whose paragraph the plan reader then shows. */
  comment?: string | null;
  /** `merged` shows merged slices too, and `open` leaves them out. Without it, the settings say which. */
  show?: "merged" | "open" | null;
  /** The one state of slices that a list shows. */
  status?: string | null;
  /** The one type of item that the Hub shows. Without it, all of them. */
  type?: "plan" | "oneoff" | "activity" | "thread" | null;
  /** `open` narrows the Hub to the plans that still have work open. */
  still?: "open" | null;
  /** `archived` shows only what the person archived in the Hub. */
  only?: "archived" | null;
}

export function linkTo(path: Path, params: Params = {}): string {
  const set = Object.entries(params).flatMap(([name, value]: [string, string | null]) => value === null ? [] : [[name, value]]);
  return set.length === 0 ? path : `${path}?${new URLSearchParams(set).toString()}`;
}

/** What the current address names. */
export function useParameters(): Required<Params> {
  const [search] = useSearchParams();
  return {
    project: search.get("project"),
    area: search.get("area"),
    plan: search.get("plan"),
    worktree: search.get("worktree"),
    slice: search.get("slice"),
    item: search.get("item"),
    of: search.get("of"),
    question: search.get("question"),
    comment: search.get("comment"),
    section: search.get("section"),
    show: (["merged", "open"] as const).find((one) => one === search.get("show")) ?? null,
    status: search.get("status"),
    type: (["plan", "oneoff", "activity", "thread"] as const).find((one) => one === search.get("type")) ?? null,
    still: search.get("still") === "open" ? "open" : null,
    only: search.get("only") === "archived" ? "archived" : null,
  };
}

export function usePath(): Path | null {
  const path = useLocation().pathname.replace(/\/+$/, "").toLowerCase();
  return isPath(path) ? path : null;
}

function isPath(text: string): text is Path {
  return Object.hasOwn(PAGE.isReceiver ? RECEIVER_PARENTS : ALL_PARENTS, text);
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(watchWidth, () => matchMedia(PHONE).matches);
}

function watchWidth(changed: () => void): () => void {
  const query = matchMedia(PHONE);
  query.addEventListener("change", changed);
  return () => { query.removeEventListener("change", changed); };
}

/**
 * Goes back as the browser does. A screen that was opened by its address has nothing behind it, so it goes to its parent.
 * `openPlan` says that the page shows the address's plan open, which Back then closes first.
 */
export function useGoBack(openPlan = false): () => void {
  const location = useLocation();
  const { project, area, type } = useParameters();
  const path = usePath();
  const navigate = useNavigate();
  return () => {
    if (!isAtStart(location)) return void navigate(-1);
    const to = openPlan && path !== null ? linkTo(path, { project, area, type }) : linkTo((path === null ? null : ALL_PARENTS[path]) ?? "/plans", { project, area });
    void navigate(to, { replace: true, state: replacingState(location, null) });
  };
}

interface Entry {
  key: string;
  state: unknown;
}

/** Whether nothing of this page is behind the entry: the one it was opened with, or what took its place. */
function isAtStart({ key, state }: Entry): boolean {
  return key === FIRST || (typeof state === "object" && state !== null && "atStart" in state);
}

/**
 * The state of an entry that replaces the current one. It holds `own`, and that nothing is behind it if that is so,
 * because the router gives the new entry another key.
 */
export function replacingState(current: Entry, own: unknown): unknown {
  return isAtStart(current) ? { ...typeof own === "object" ? own : null, atStart: true } : own;
}

/** The router's key for the entry that the page was opened with. */
const FIRST = "default";

/**
 * A sheet that the address holds, so that the browser's Back button closes it. Only one is open at a time.
 * Give `link` to a `Link`, together with `state`, which tells `close` that the entry before it is the same screen.
 */
export function useSheet(name: string): { isOpen: boolean; link: string; state: object; close: () => void } {
  const location = useLocation();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const closing = useRef(false);
  useEffect(() => { closing.current = false; }, [location.key]);
  const withSheet = (value: string | null): string => {
    const next = new URLSearchParams(search);
    if (value === null) next.delete(SHEET);
    else next.set(SHEET, value);
    return `${location.pathname}?${next.toString()}`.replace(/\?$/, "");
  };
  return {
    isOpen: search.get(SHEET) === name,
    link: withSheet(name),
    state: OPENED_HERE,
    close: () => {
      // Going back takes a moment, and a second Escape press must not leave the screen.
      if (closing.current) return;
      closing.current = true;
      if (wasOpenedHere(location.state)) void navigate(-1);
      else void navigate(withSheet(null), { replace: true, state: replacingState(location, null) });
    },
  };
}

const SHEET = "sheet";
const OPENED_HERE = { openedSheet: true };

function wasOpenedHere(state: unknown): boolean {
  return typeof state === "object" && state !== null && "openedSheet" in state;
}
