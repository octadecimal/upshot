import { currentStage } from "../../shared/timeline/index.ts";
import type { Block, PlanSource } from "../../shared/plan.ts";
import type { AvailableProject } from "../../shared/project.ts";
import type { linkTo } from "../frame/index.ts";
import type { Stage } from "../ui/index.ts";
import type { Comment, PlacedComments } from "./comments.ts";
import type { Draft } from "./drafts.ts";
import { anchorLink, headingElement, type Outline, paragraphId, type SliceHeader } from "./outline.ts";
import type { PlanAddress } from "./use-document.ts";
import type { Selection } from "./use-selection.ts";

/** One version of a plan on the screen, with everything that is drawn into its text. */
export interface View {
  project: AvailableProject;
  address: PlanAddress;
  link: typeof linkTo;
  source: PlanSource;
  outline: Outline;
  comments: readonly Comment[];
  placed: PlacedComments;
  drafts: readonly Draft[];
  changed: ReadonlySet<string> | null;
  selection: Selection;
  /** The paragraph that a phone's bottom bar offers to comment on. */
  tapped: string | null;
  /** Set on a phone, where a tap anywhere on a paragraph chooses it. */
  tap: ((id: string) => void) | null;
  /** The open question of each slice that has one, by the slice's reference. */
  questions: ReadonlyMap<string, { id: string; label: string }>;
}

/** The comments that show at a paragraph, with those on text near it that is gone. */
export function commentsAt({ placed, outline }: View, id: string): Comment[] {
  if (outline.title !== null && paragraphId(outline.title.paragraph) === id) return placed.whole;
  return [...placed.beside.get(id) ?? [], ...placed.near.get(id) ?? []];
}

export function blockOf({ outline }: View, id: string | null): Block | null {
  return outline.ids.get(id ?? "") ?? null;
}

/** The address of a heading in this plan. */
export function headingLink({ link, address: { projectId, plan, worktree } }: View, anchor: string): string {
  return link("/plan", { project: projectId, plan, worktree }) + anchorLink(anchor);
}

/** The address of another plan, as the same worktree has it when it changed that one too. Null when the project has no such plan. */
export function planLink({ project, link, address: { worktree } }: View, plan: string, slice: string | null = null): string | null {
  const versions = project.planVersions.filter((version) => version.plan === plan);
  if (versions.length === 0) return null;
  const isInWorktree = versions.some(({ source }) => source.kind === "worktree" && source.id === worktree);
  return link("/plan", { project: project.id, plan, worktree: isInWorktree ? worktree : null, slice });
}

/** Where a slice's `Depends on` leads: `Slice 2` is in this plan, and `carts/3` may be in another. */
export function dependencyLink(view: View, { slice }: SliceHeader, text: string): string | null {
  const id = /^Slice (\S+)$/.exec(text)?.[1];
  const ref = id === undefined ? text : `${slice.ref.slice(0, slice.ref.lastIndexOf("/"))}/${id}`;
  const here = view.outline.document.slices.find((one) => one.ref === ref);
  if (here !== undefined) return headingLink(view, here.anchor);
  const plan = view.project.slices.find((one) => one.ref === ref)?.plan;
  return plan === undefined ? null : planLink(view, plan, ref);
}

/** How far a slice is. The plan says when it merged, and the agents' tasks say what they do now. */
export function stageOf({ project, questions }: View, { ref, state }: SliceHeader["slice"]): Stage {
  if (state === "merged") return "merged";
  if (state === "not kept" || state === "superseded") return "not-started";
  if (questions.has(ref)) return "waiting";
  const slice = project.slices.find(one => one.ref === ref);
  if (!slice) return state === "in progress" ? "unknown" : "not-started";
  const { stage } = currentStage(project, { ...slice, state });
  return stage === "closed" ? "not-started" : stage;
}

/** The element on the page that an address means. */
export function aimOf(view: View | null, { hash, slice, isComment }: { hash: string; slice: string | null; isComment: boolean }): string | null {
  if (view === null) return null;
  if (hash !== "") return headingElement(decoded(hash.slice(1)));
  const { outline, selection: { open } } = view;
  const block = blockOf(view, open);
  if (block !== null && (isComment || slice === null)) return paragraphElement(paragraphId(block.paragraph));
  const anchor = slice === null ? undefined : outline.document.slices.find(({ ref }) => ref === slice)?.anchor;
  return anchor === undefined ? null : headingElement(anchor);
}

export function paragraphElement(id: string): string {
  return `paragraph-${id}`;
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return "";
  }
}

const LONGEST = 60;

/** The first words of a text, for the name of a control. */
export function firstWords(text: string): string {
  const words = text.replace(/\s+/g, " ").trim();
  return words.length <= LONGEST ? words : `${words.slice(0, LONGEST).replace(/\s\S*$/, "")}…`;
}
