import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { z } from "zod";

import { type PlanDocument, planDocumentSchema, type planTextQuerySchema } from "../../shared/plan.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useIsConnected } from "../data/index.ts";
import { type Outline, outlineOf, paragraphId } from "./outline.ts";
import { keepPlace, type Places, placesIn } from "./place.ts";

export interface PlanAddress {
  projectId: string;
  plan: string;
  /** The ID of the worktree whose version it is, or null for the default branch's. */
  worktree: string | null;
}

interface Held {
  document: PlanDocument;
  outline: Outline;
  /** The paragraphs that are new since the person opened the plan or last said that they saw the changes. Null when nothing changed. */
  changed: ReadonlySet<string> | null;
}

export interface Reading {
  held: Held | null;
  /** Why the newest text is not here. `message` has the server's words when it refused. */
  problem: { message: string | null } | null;
  retry: () => void;
  /** The person saw that the plan changed. */
  dismissChange: () => void;
}

/**
 * The whole text of one version of a plan. It is asked for again whenever the plan's newest `hash` is another one, and
 * the reading position then stays where it is. Only this page holds the text: none of it goes into the browser's storage.
 */
export function useDocument({ projectId, plan, worktree }: PlanAddress, hash: string, article: React.RefObject<HTMLElement | null>): Reading {
  const isConnected = useIsConnected();
  const [held, setHeld] = useState<Held | null>(null);
  const [problem, setProblem] = useState<Reading["problem"]>(null);
  const [attempt, setAttempt] = useState(0);
  const before = useRef<Places | null>(null);
  const document = held?.document ?? null;
  const isNewest = document?.hash === hash;

  useEffect(() => {
    if (!isConnected || isNewest) return;
    let isLeft = false;
    const query = new URLSearchParams({ project: projectId, plan, ...(worktree === null ? {} : { worktree }) } satisfies z.input<typeof planTextQuerySchema>);
    ask("GET", `/api/plan-text?${query.toString()}`, planDocumentSchema).then((next) => {
      if (isLeft) return;
      before.current = placesIn(article.current);
      setProblem(null);
      setHeld((earlier) => ({ document: next, outline: outlineOf(next), changed: earlier === null ? null : changedSince(earlier, next) }));
    }, (error: unknown) => {
      if (!isLeft) setProblem({ message: error instanceof ConnectionProblem && error.reason === "refused" ? error.message : null });
    });
    return () => { isLeft = true; };
  }, [isConnected, isNewest, projectId, plan, worktree, hash, attempt, article]);

  // Every change of the text and of its marks moves the page by as much as the text moved, before the browser draws the new text.
  useLayoutEffect(() => {
    if (article.current !== null && before.current !== null) keepPlace(article.current, before.current);
    before.current = null;
  }, [held, article]);
  return {
    held, problem,
    retry: () => {
      setProblem(null);
      setAttempt((count) => count + 1);
    },
    dismissChange: () => {
      before.current = placesIn(article.current);
      setHeld((earlier) => earlier === null ? null : { ...earlier, changed: null });
    },
  };
}

function changedSince({ document, changed }: Held, next: PlanDocument): ReadonlySet<string> | null {
  if (next.hash === document.hash) return changed;
  const known = new Set(document.blocks.map(({ paragraph }) => paragraphId(paragraph)));
  const ids = next.blocks.map(({ paragraph }) => paragraphId(paragraph));
  return new Set(ids.filter((id) => !known.has(id) || changed?.has(id) === true));
}
