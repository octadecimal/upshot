import { hookstate, useHookstate } from "@hookstate/core";
import { type ComponentProps, createContext, type ReactNode, use } from "react";
import { Link, type LinkProps, useNavigate } from "react-router";

import { type Params, useIsPhone, useParameters, usePath, useProjectLink, useSheet } from "../frame/index.ts";

const SHEET = "slice";

/** Gives a link to this screen with other filters. What is not named stays as it is. */
export function useLinkHere(): (changes: Params) => string {
  const path = usePath() ?? "/list";
  const here = useParameters();
  const linkTo = useProjectLink();
  return (changes) => linkTo(path, { ...here, ...changes });
}

/** Changes a filter. Back leaves the screen rather than going through every filter. */
export function useChange(): (changes: Params) => void {
  const linkHere = useLinkHere();
  const navigate = useNavigate();
  return (changes) => { void navigate(linkHere(changes), { replace: true, preventScrollReset: true }); };
}

interface Slices {
  /** The slice that the card explains. */
  shown: string | null;
  linkOf: (ref: string) => Pick<LinkProps, "to" | "state" | "replace">;
}
const SlicesContext = createContext<Slices>({ shown: null, linkOf: () => ({ to: "" }) });

/**
 * Lets everything inside link to a slice. The address holds which one it is. A wide page has the slice's card beside the
 * list. On a shared view Back restores the selection that was there before the press. A phone shows a sheet.
 */
export function SliceLinks({ shown, owner, children, standalone = false }: {
  shown: string | null; owner?: string | undefined; children: ReactNode; standalone?: boolean;
}) {
  const isPhone = useIsPhone();
  const { project, area, of: chosenOwner, slice: chosenSlice } = useParameters();
  const linkHere = useLinkHere();
  const { isOpen, link, state } = useSheet(SHEET);
  const linkOf = (slice: string) => {
    if (standalone) return { to: linkHere({ slice, plan: slice.split("/")[0] ?? null }) };
    const of = owner !== undefined && project === null ? owner : null;
    if (!isPhone) {
      const crossing = area !== null && new URL(linkHere({ slice }), location.origin).searchParams.get("area") !== area;
      return {
        to: linkHere(of === null ? crossing ? { slice, plan: null, worktree: null } : { slice } : { slice, of }),
        replace: !crossing && (owner === undefined || (slice === chosenSlice && (of === null || of === chosenOwner))),
      };
    }
    const to = new URL(link, location.origin);
    to.searchParams.set("slice", slice);
    if (of !== null) to.searchParams.set("of", of);
    return { to: `${to.pathname}${to.search}`, state, replace: isOpen };
  };
  return <SlicesContext value={{ shown, linkOf }}>{children}</SlicesContext>;
}

export function useSliceSheet(): { isOpen: boolean; close: () => void } {
  return useSheet(SHEET);
}

export function useSelectedSlice(): string | null {
  return use(SlicesContext).shown;
}

export function SliceLink({ slice, ...rest }: { slice: string } & Omit<ComponentProps<typeof Link>, "to">) {
  const { shown, linkOf } = use(SlicesContext);
  return <Link data-slice={slice} {...rest} {...linkOf(slice)} preventScrollReset aria-current={slice === shown ? "true" : undefined} />;
}

/** What the person searches for in one project. List, Board and Graph share it, and a reload clears it. */
const search = hookstate<{ project: string | null; text: string }>({ project: null, text: "" });

export function useSearch(project: string): [text: string, change: (text: string) => void] {
  const { project: of, text } = useHookstate(search).get();
  return [of === project ? text : "", (next) => { search.set({ project, text: next }); }];
}
