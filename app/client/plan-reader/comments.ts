import type { Reply } from "../../shared/inbox.ts";
import { isSameSource, type PlanSource, type PlanVersion } from "../../shared/plan.ts";
import { headingFinder, type Outline, paragraphId } from "./outline.ts";

export type Comment = Reply & { target: Extract<Reply["target"], { kind: "paragraph" }> };

export interface Version {
  projectId: string;
  plan: string;
  source: PlanSource;
}

/** The comments on one version of a plan, oldest first. Those of a version that is gone are with the first one that is left. */
export function commentsOn(replies: readonly Reply[], { projectId, plan, source }: Version, versions: readonly PlanVersion[]): Comment[] {
  const sources = versions.filter((version) => version.plan === plan).map((version) => version.source);
  const isFirst = sources[0] !== undefined && isSameSource(sources[0], source);
  return replies.flatMap(({ target, ...reply }) => {
    if (target.kind !== "paragraph" || target.projectId !== projectId || target.plan !== plan) return [];
    const isHere = isSameSource(target.source, source) || (isFirst && !sources.some((one) => isSameSource(one, target.source)));
    return isHere ? [{ ...reply, target }] : [];
  });
}

/** Where each comment shows. The maps are by the ID of a paragraph and of a heading. */
export interface PlacedComments {
  /** On a paragraph that is in the text. */
  beside: Map<string, Comment[]>;
  /** On text that changed since, or that a slice's header took over: at the nearest heading. */
  near: Map<string, Comment[]>;
  /** On the whole plan. */
  whole: Comment[];
}

export function placeComments(comments: readonly Comment[], outline: Outline): PlacedComments {
  const placed: PlacedComments = { beside: new Map(), near: new Map(), whole: [] };
  const add = (map: Map<string, Comment[]>, id: string, comment: Comment) => { map.set(id, [...map.get(id) ?? [], comment]); };
  const inText = new Set(outline.shown.filter(({ type }) => type !== "heading").map(({ paragraph }) => paragraphId(paragraph)));
  const title = outline.title === null ? null : paragraphId(outline.title.paragraph);
  const headingOf = headingFinder(outline);
  for (const comment of comments) {
    const id = paragraphId(comment.target.paragraph);
    const heading = headingOf(comment.target.paragraph);
    if (id === title) placed.whole.push(comment);
    else if (inText.has(id)) add(placed.beside, id, comment);
    else if (heading === null) placed.whole.push(comment);
    else add(placed.near, paragraphId(heading.paragraph), comment);
  }
  return placed;
}
