import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { Link } from "react-router";

import type { Question, Reply } from "../../shared/inbox.ts";
import type { AvailableProject, ProjectSection, Slice } from "../../shared/project.ts";
import { linkTo } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { type Provider, providerName } from "../ui/index.ts";

/** How this page calls its server and itself, for somebody who holds a phone or who sits at the PC. */
export const HERE = PAGE.isPhoneListener ? { server: "your PC", place: "on this phone" } : { server: "the dashboard's server", place: "in this browser" };

/** The agent's name, at the start of a sentence. */
export function agentName(provider: Provider): string {
  return provider === "other" ? "The agent" : providerName(provider);
}

export interface Place {
  project: string;
  /** The plan's title. */
  plan: string | null;
  slice: Slice | null;
  sliceId: string | null;
  section: AvailableProject | null;
}

/** Where a question or a comment belongs, as far as the projects that are known say it. */
export function placeOf({ projectId, plan, sliceRef }: Pick<Question, "projectId" | "plan" | "sliceRef">, projects: readonly ProjectSection[]): Place {
  const project = projects.find(({ id }) => id === projectId);
  const section = project?.state === "available" ? project : null;
  const slice = section?.slices.find(({ ref }) => ref === sliceRef) ?? null;
  return {
    project: project?.name ?? "A project",
    plan: section?.planVersions.find((version) => version.plan === plan)?.title ?? plan,
    slice, sliceId: slice?.id ?? sliceRef?.split("/")[1] ?? null, section,
  };
}

/** A place in one line, such as `Atlas · Offline sync #3`. The number stays when the title is too long. */
export function Where({ place: { project, plan, sliceId } }: { place: Pick<Place, "project" | "plan" | "sliceId"> }) {
  return (
    <span className="flex min-w-0 flex-1 items-baseline">
      <span className="truncate">{project}{plan === null ? null : ` · ${plan}`}</span>
      <span className="flex-none whitespace-pre">{sliceId === null ? null : ` #${sliceId}`}</span>
    </span>
  );
}

export function questionLink({ id, projectId }: Question): string {
  return linkTo("/question", { project: projectId, question: id });
}

/** Where a comment's paragraph is. The plan reader finds it through the comment. */
export function commentLink({ id, target }: Reply, to: typeof linkTo = linkTo): string {
  if (target.kind !== "paragraph") return linkTo("/plans");
  const { projectId, plan, source } = target;
  return to("/plan", { project: projectId, plan, worktree: source.kind === "worktree" ? source.id : null, comment: id });
}

/** Stands for an option whose words are gone, because the question has others now. */
export const EARLIER_OPTION = "An option of the question as it was then";

/** What the person answered, in their own words. */
export function replyText({ body, optionLabel }: Reply): { title: string; note: string | null } {
  if (body.option === null) return { title: body.note ?? "", note: null };
  return { title: optionLabel ?? EARLIER_OPTION, note: body.note };
}

/** A tag in small capitals, beside a title. */
export function Tag({ tone, children }: { tone: "mint" | "rose"; children: string }) {
  const color = tone === "mint" ? "border-mint/45 bg-mint/8 text-mint" : "border-rose/45 bg-rose/8 text-rose";
  return <span className={`inline-block rounded-md border px-1.5 py-0.5 font-mono text-2xs font-semibold tracking-wider whitespace-nowrap uppercase ${color}`}>{children}</span>;
}

/** A small link in running text, with room for a finger on a phone. */
export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="inline-flex items-center gap-0.5 font-semibold text-mint hover:underline phone:min-h-11 phone:text-sm" to={to}>{children}</Link>;
}

/** Gives the focus to what took the place of the control that had it, and only then. `shown` says what is there now. */
export function useFocusKept(target: RefObject<HTMLElement | null>, shown: string): void {
  const last = useRef(shown);
  useEffect(() => {
    if (last.current === shown) return;
    last.current = shown;
    if (document.activeElement === document.body) target.current?.focus();
  }, [shown, target]);
}
