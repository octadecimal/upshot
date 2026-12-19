import { useSyncExternalStore } from "react";

import { isSameSource, type PlanSource, type PlanVersion } from "../../shared/plan.ts";
import type { Comment, Version } from "./comments.ts";
import { type Draft, Drafts } from "./drafts.ts";

export const drafts = new Drafts(localStorage);

export function worktreeOf(source: PlanSource): string | null {
  return source.kind === "worktree" ? source.id : null;
}

/** The comments that were typed on this version and not sent. Those of a version that is gone are with the first one, as sent comments are. */
export function useDrafts(version: Version, versions: readonly PlanVersion[], comments: readonly Comment[]): Draft[] {
  const sources = versions.filter(({ plan }) => plan === version.plan).map(({ source }) => source);
  const isFirst = sources[0] !== undefined && isSameSource(sources[0], version.source);
  const worktrees = sources.map(worktreeOf);
  const list = () => drafts.listOf(version).filter(({ id, worktree }) => (
    !comments.some((comment) => comment.id === id) && (worktree === worktreeOf(version.source) || (isFirst && !worktrees.includes(worktree)))
  ));
  // Only which drafts there are, so that typing in one draws nothing but its own field again.
  useSyncExternalStore((changed) => drafts.subscribe(changed), () => list().map(({ id }) => id).join(" "));
  return list();
}
