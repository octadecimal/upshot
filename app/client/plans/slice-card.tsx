import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import { Link } from "react-router";

import { projectIn } from "../../shared/repository-projects.ts";
import { UNPLACED } from "../../shared/project-entry.ts";
import type { Slice } from "../../shared/project.ts";
import { useIsPhone, useParameters, useProjectLink } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { EvidenceDetails, gitHubLink } from "./evidence.tsx";
import { dependencyGraph } from "./graph.ts";
import { StatusTag } from "./marks.tsx";
import { SliceLink, useLinkHere, useSearch } from "./place.tsx";
import { SharedSliceActions, SharedSliceDetail, SliceActivity } from "./shared-slice.tsx";
import type { View } from "./workspace.tsx";

const link = "font-semibold text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center";

interface CardProps {
  slice: Slice;
  view: View;
  standalone?: boolean;
  /** Whether the view beside the card shows this slice too. */
  isShown: boolean;
}

/** Everything that its plan says about one slice, with links to the slices around it. */
export function SliceCard({ slice, view, isShown, standalone = false }: CardProps) {
  const isPhone = useIsPhone();
  if (!view.hasPlanDetails) return <SharedSliceDetail owner={view.project} slice={slice} showHeading={!isPhone}>
    {isShown ? null : <Hidden slice={slice} view={view} />}
    <EvidenceDetails project={view.project} slice={slice.ref} />
  </SharedSliceDetail>;
  return <DetailedSliceCard slice={slice} view={view} isShown={isShown} standalone={standalone} />;
}

function DetailedSliceCard({ slice, view, isShown, standalone = false }: CardProps) {
  const { project, repository = project } = view;
  const linkTo = useProjectLink();
  const { ref, title, plan, summary, state, ready, authorizedOn, gates, merge, dependsOn, prs } = slice;
  const heading = useRef<HTMLHeadingElement>(null);
  const isFollowing = useRef(false);
  useEffect(() => {
    // The link that was pressed is gone with the earlier slice, so the keyboard goes on at the new one's title.
    if (isFollowing.current) heading.current?.focus();
    isFollowing.current = false;
  }, [ref]);
  const follow = ({ target }: MouseEvent) => {
    if (target instanceof Element && target.closest("[data-slice]") !== null) isFollowing.current = true;
  };
  const titles = new Map(repository.slices.map((one) => [one.ref, one.title]));
  const area = projectIn(repository, { sliceRef: ref });
  const to = (one: string) => {
    const other = projectIn(repository, { sliceRef: one });
    return <SliceLink className={link} slice={one}>{[one, titles.get(one),
      repository.projects?.length && other !== area ? other ?? UNPLACED : undefined].filter((part) => part !== undefined).join(" · ")}</SliceLink>;
  };
  const cycle = dependencyGraph(repository, { plan: null, showsMerged: true }).cycles.find((refs) => refs.includes(ref));
  const neededBy = repository.slices.filter((one) => one.dependsOn.some(({ target }) => target === ref));
  const section = gitHubLink(slice.url);
  const excerpt = view.excerpts?.find(row => row.key === plan)?.slices.find(row => row.id === slice.id);
  const hiddenWaits = excerpt?.waits ?? 0;
  return (
    <article className="flex flex-col gap-2.5" onClickCapture={follow}>
      <header>
        <p className="font-mono text-xs text-dim phone:hidden">{ref}</p>
        <h2 ref={heading} className="mt-0.5 text-base/snug font-semibold" tabIndex={-1}>{title}</h2>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1"><StatusTag project={project} slice={slice} knowsReadiness={view.knowsReadiness} /><span className="text-sub">{project.plans.find(({ name }) => name === plan)?.title ?? plan}</span></p>
      </header>
      {isShown ? null : <Hidden slice={slice} view={view} />}
      {summary === "" ? null : <p className="whitespace-pre-line">{summary}</p>}
      {excerpt && (excerpt.title.quality !== "full" || excerpt.summary.quality !== "full") ? <p className="text-xs text-sub">Shared excerpt</p> : null}
      <dl className="divide-y divide-hair border-y border-hair">
        {state === "authorized" && view.knowsReadiness ? <Fact name="Readiness">{ready ? "Ready to build" : "Blocked"}</Fact> : null}
        {authorizedOn === null ? null : <Fact name="Authorized">{authorizedOn}</Fact>}
        {gates === null ? null : <Fact name="Gates">{gates}</Fact>}
        {merge === null ? null : <Fact name="Merge">{merge === "on green" ? "When its checks pass" : "After you test it"}</Fact>}
        {prs.length === 0 ? null : <Fact name="Delivered in"><Lines>{prs.map(({ number, url }) => <PullRequest key={number} number={number} url={gitHubLink(url)} />)}</Lines></Fact>}
        {cycle === undefined ? null : (
          <Fact name="Cycle">
            <Lines>{cycle.map((one) => <span key={one}>{one !== ref ? to(one) : cycle.length === 1 ? "It waits for itself" : "This slice"}</span>)}</Lines>
          </Fact>
        )}
        <Fact name="Depends on">
          {dependsOn.length === 0 && !hiddenWaits ? "Nothing" : (
            <Lines>
              {dependsOn.map(({ text, target, resolved }) => target === null
                ? <span key={text}>{text} <span className="text-amber">Not found</span></span>
                : <span key={target}>{to(target)} <span className={resolved ? "text-merged" : "text-amber"}>{resolved ? "Merged" : "Waiting"}</span></span>)}
              {hiddenWaits > 0 && <span className="text-amber">{hiddenWaits} {hiddenWaits === 1 ? "dependency reference unavailable" : "dependency references unavailable"}</span>}
            </Lines>
          )}
        </Fact>
        <Fact name="Needed by">{neededBy.length === 0 ? "Nothing" : <Lines>{neededBy.map((one) => <span key={one.ref}>{to(one.ref)}</span>)}</Lines>}</Fact>
      </dl>
      <SliceActivity owner={project} slice={slice} />
      <EvidenceDetails project={view.project} slice={slice.ref} />
      {PAGE.isReceiver ? <SharedSliceActions owner={project.id} slice={slice} standalone={standalone} /> : <p className="flex flex-wrap gap-x-4 gap-y-1">
        <Link className={link} to={linkTo("/slice", { project: project.id, slice: ref })}>Phases and tasks</Link>
        <Link className={link} to={linkTo("/plan", { project: project.id, plan, slice: ref })}>Read it in the plan</Link>
        {section === null ? null : <a className={link} href={section} rel="noopener noreferrer" target="_blank">On GitHub</a>}
      </p>}
    </article>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return <div className="flex flex-wrap gap-x-3 gap-y-0.5 py-1.5"><dt className="w-22 flex-none text-sub">{name}</dt><dd className="min-w-32 flex-1">{children}</dd></div>;
}

function Lines({ children }: { children: readonly ReactNode[] }) {
  return <span className="flex flex-col gap-1">{children}</span>;
}

function PullRequest({ number, url }: { number: number; url: string | null }) {
  const name = `PR #${String(number)}`;
  return <span>{url === null ? name : <a className={link} href={url} rel="noopener noreferrer" target="_blank">{name}</a>}</span>;
}

/** Says why the slice is only in the card, and shows it in the view. */
function Hidden({ slice, view: { project, plan, showsMerged } }: Pick<CardProps, "slice" | "view">) {
  const linkHere = useLinkHere();
  const { show } = useParameters();
  const [, search] = useSearch(project.id);
  const isElsewhere = plan !== null && slice.plan !== plan;
  const isMerged = slice.state === "merged" && !showsMerged;
  const why = isElsewhere ? "This slice is in another plan" : isMerged ? "Merged slices are hidden" : "The filters hide this slice";
  const shown = { slice: slice.ref, plan: isElsewhere ? slice.plan : plan, worktree: null, status: null, show: isMerged ? "merged" : show } as const;
  return (
    <p className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-sub">
      {why}. <Link preventScrollReset replace className={link} to={linkHere(shown)} onClick={() => { search(""); }}>Show it</Link>
    </p>
  );
}
