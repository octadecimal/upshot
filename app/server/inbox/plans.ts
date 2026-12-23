import type { ParagraphPlace, ReadRequest } from "../../shared/inbox.ts";
import { type Block, isSameSource, type Paragraph, paragraphKey, type PlanDocument, type PlanSource } from "../../shared/plan.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { isProjectSection } from "../../shared/sections.ts";
import type { DataCore } from "../data/index.ts";
import { plainText } from "../plans/index.ts";
import type { CommentTarget, Fate, Lost } from "./service.ts";

const LONGEST_EXCERPT = 400;
/** A version must stay away for this long while its checkout is still there. Two full looks of the server fit in it. */
const BELIEVED_GONE_AFTER = 2 * 60_000;

/** Tells whether a text has a paragraph, given the text's blocks. */
export function paragraphsIn(blocks: readonly Block[]): (paragraph: Paragraph) => boolean {
  const keys = new Set(blocks.map(({ paragraph }) => paragraphKey(paragraph)));
  return (paragraph) => keys.has(paragraphKey(paragraph));
}

/** What the server's newest sections say about the plans that comments and read marks are for. */
export class LivePlans {
  readonly #data: Pick<DataCore, "sections" | "plan">;
  readonly #now: () => number;
  /** Since when a version is missing although its checkout is still there. */
  readonly #missingSince = new Map<string, number>();

  constructor(data: Pick<DataCore, "sections" | "plan">, now: () => number) {
    this.#data = data;
    this.#now = now;
  }

  /** Where a new comment's paragraph is, with the start of its text to show once it changed. */
  placeOf({ projectId, plan, source, paragraph }: ParagraphPlace): Pick<CommentTarget, "source" | "excerpt"> | Lost {
    const document = this.#data.plan(projectId, plan, source);
    if (document === null) return "version-gone";
    const block = document.blocks.find((one) => paragraphKey(one.paragraph) === paragraphKey(paragraph));
    return block === undefined ? "paragraph-changed" : { source: document.source, excerpt: excerptOf(block) };
  }

  /** Whether this is the text of a plan that is proposed now. */
  isProposed(read: ReadRequest): boolean {
    return this.#versions(read).some(({ hash, state }) => hash === read.hash && state === "proposed");
  }

  /** Whether a plan still has this text somewhere, or nothing is known about its project. */
  isCurrent(read: ReadRequest): boolean {
    return this.#project(read.projectId) === null || this.#versions(read).some(({ hash }) => hash === read.hash);
  }

  /** What became of a waiting comment. It stays as it is whenever the newest data leaves room for doubt. */
  fateOf(target: CommentTarget): Fate {
    const { projectId, plan, source, paragraph } = target;
    const project = this.#project(projectId);
    if (project === null || this.#data.sections.get(`project:${projectId}`)?.stale !== null) return "stays";
    const documents = this.#versions(target).map((version) => ({ source: version.source, document: this.#data.plan(projectId, plan, version.source) }));
    const own = documents.find((one) => isSameSource(one.source, source));
    const key = JSON.stringify([projectId, plan, source.kind === "worktree" ? source.id : null]);
    if (own !== undefined) {
      this.#missingSince.delete(key);
      return own.document === null || has(own.document, paragraph) ? "stays" : "paragraph-changed";
    }
    const certainty = howGone(project, source);
    if (certainty === "unknown") return "stays";
    if (certainty === "unlikely") {
      const since = this.#missingSince.get(key) ?? this.#now();
      this.#missingSince.set(key, since);
      if (this.#now() - since < BELIEVED_GONE_AFTER) return "stays";
    }
    // The default branch's version is listed first. A worktree that is still there may have its text listed under
    // another one with the same text, but a branch that merged leaves its comments only to the default branch.
    const places = documents.filter((one) => one.source.kind === "default" || (source.kind === "worktree" && certainty === "unlikely"));
    return places.find(({ document }) => has(document, paragraph))?.source ?? "version-gone";
  }

  #versions({ projectId, plan }: Pick<ReadRequest, "projectId" | "plan">): AvailableProject["planVersions"] {
    return this.#project(projectId)?.planVersions.filter((version) => version.plan === plan) ?? [];
  }

  #project(projectId: string): AvailableProject | null {
    const section = this.#data.sections.get(`project:${projectId}`);
    return section !== undefined && isProjectSection(section) && section.data.state === "available" ? section.data : null;
  }
}

/**
 * How sure it is that a version which is not listed is gone, and not only away for a moment. Git takes files away and
 * writes them again while it switches branches or rebases, also in the project's own checkout.
 */
function howGone({ planVersions, worktrees, sources }: AvailableProject, source: PlanSource): "certain" | "unlikely" | "unknown" {
  // Where a comment goes depends on the default version, so that has to be known. It may well hold no plan.
  if (sources.plans === "unavailable" && !sources.noPlans && !planVersions.some((version) => version.source.kind === "default")) return "unknown";
  if (source.kind === "default") return "unlikely";
  const worktree = worktrees.find(({ id }) => id === source.id);
  if (worktree !== undefined) return worktree.prunable ? "certain" : "unlikely";
  return sources.worktrees === "available" && sources.worktreesTotal === null ? "certain" : "unknown";
}

function has(document: PlanDocument | null, paragraph: Paragraph): boolean {
  return document !== null && paragraphsIn(document.blocks)(paragraph);
}

function excerptOf(block: Block): string {
  const text = textOf(block).replace(/\s+/g, " ").trim();
  return text.length <= LONGEST_EXCERPT ? text : `${text.slice(0, LONGEST_EXCERPT - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;
}

function textOf(block: Block): string {
  switch (block.type) {
    case "heading":
    case "paragraph":
    case "item": return plainText(block.text);
    case "code":
    case "html": return block.text;
    case "table": return [block.header, ...block.rows].map((row) => row.map(plainText).join(" | ")).join("\n");
    case "rule": return "";
  }
}
