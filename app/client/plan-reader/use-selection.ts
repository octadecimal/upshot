import { useEffect, useRef } from "react";
import { type LinkProps, useLocation, useNavigate, useSearchParams } from "react-router";

const PARAGRAPH = "paragraph";
/** In place of a paragraph's ID: every comment on the plan. */
export const ALL = "all";

type ThreadLink = Pick<LinkProps, "to" | "replace" | "preventScrollReset"> & { state: unknown };

export interface Selection {
  /** The ID of the paragraph whose comments are open, `ALL`, or null. */
  open: string | null;
  linkTo: (id: string) => ThreadLink;
  close: () => void;
}

/**
 * Whose comments are open. The address holds it, so that a link and a reload open them again. Where they cover the
 * text, the browser's Back closes them. Beside the text they are no step of their own.
 */
export function useSelection(hasRail: boolean, fromComment: string | null): Selection {
  const location = useLocation();
  const openedHere = wasOpenedHere(location.state) ? OPENED_HERE : null;
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const closing = useRef(false);
  useEffect(() => { closing.current = false; }, [location.key]);
  const open = search.get(PARAGRAPH) ?? fromComment;
  const addressWith = (id: string | null): string => {
    const next = new URLSearchParams(search);
    next.delete("comment");
    if (id === null) next.delete(PARAGRAPH);
    else next.set(PARAGRAPH, id);
    return `${location.pathname}?${next.toString()}`;
  };
  return {
    open,
    linkTo: (id) => ({
      to: addressWith(id), preventScrollReset: true,
      replace: hasRail || open !== null,
      state: hasRail ? null : open === null ? OPENED_HERE : openedHere,
    }),
    close: () => {
      // Going back takes a moment, and a second Escape press must not leave the plan.
      if (closing.current) return;
      closing.current = true;
      if (openedHere !== null) void navigate(-1);
      else void navigate(addressWith(null), { replace: true, preventScrollReset: true });
    },
  };
}

const OPENED_HERE = { openedThread: true };

function wasOpenedHere(state: unknown): boolean {
  return typeof state === "object" && state !== null && "openedThread" in state;
}
