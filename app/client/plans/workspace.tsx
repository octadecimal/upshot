import type { ReactNode } from "react";
import { Link } from "react-router";

import type { AvailableProject, ProjectSection, Slice } from "../../shared/project.ts";
import { useGeneral, useNow, useOverview, useProject } from "../data/index.ts";
import { linkTo, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { buttonClass, Choice, clockTime, EmptyState, Field, Loading, Notice, Sheet } from "../ui/index.ts";
import { plural } from "./marks.tsx";
import { SliceLinks, useChange, useLinkHere, useSearch, useSliceSheet } from "./place.tsx";
import { SliceCard } from "./slice-card.tsx";
import { defaultSlice, planProgress, readFilter, type StatusFilter } from "./slices.ts";
import { Worktrees } from "./worktrees.tsx";

/** A project with the filters that List, Board and Graph share. */
export interface View {
  project: AvailableProject;
  /** One plan, or every plan. */
  plan: string | null;
  showsMerged: boolean;
  status: StatusFilter | null;
  query: string;
}

interface WorkspaceProps {
  title: string;
  /** The slices that show with these filters. The card says so when the one that it explains is not among them. */
  shownIn: (view: View) => readonly Slice[];
  /** More filters, before the search. */
  filters?: (view: View) => ReactNode;
  children: (view: View) => ReactNode;
}

/** The frame of List, Board and Graph: the filters, the view itself and the card of one slice. */
export function Workspace({ title, ...parts }: WorkspaceProps) {
  const { project: id } = useParameters();
  const section = useProject(id);
  return (
    <Screen place={section?.data.name ?? null} title={title}>
      {section === null
        ? id === null ? <ChooseProject /> : <Loading>Loading this project</Loading>
        : section.data.state === "unavailable"
          ? <Unavailable project={section.data} />
          : <Project {...parts} project={section.data} staleSince={section.stale?.since ?? null} />}
    </Screen>
  );
}

function ChooseProject() {
  const projects = useOverview()?.data.projects ?? [];
  const linkHere = useLinkHere();
  if (projects.length === 0) return <NoProjects />;
  return (
    <EmptyState
      action={<div className="flex flex-wrap justify-center gap-2">{projects.map(({ id, name }) => <Link key={id} className={buttonClass()} to={linkHere({ project: id })}>{name}</Link>)}</div>}
      icon="list"
      title="Choose a project"
    >
      Slices belong to the plans of one project.
    </EmptyState>
  );
}

export function NoProjects() {
  return (
    <EmptyState icon="document" title="No projects yet">
      Run <code className="font-mono text-ink">upshot dashboard register</code> with a project&apos;s folder on your PC, and it shows here.
    </EmptyState>
  );
}

const REASONS = {
  "invalid-data": "Its data could not be understood.",
  "no-answer": "It did not answer in time.",
} as const;

export function unavailableReason({ reason }: Extract<ProjectSection, { state: "unavailable" }>): string {
  return `${REASONS[reason]} The dashboard tries again by itself.`;
}

function Unavailable({ project }: { project: Extract<ProjectSection, { state: "unavailable" }> }) {
  return <Notice icon="warning" level={2} title={`${project.name} could not be read`}>{unavailableReason(project)}</Notice>;
}

function Project({ project, staleSince, shownIn, filters, children }: Omit<WorkspaceProps, "title"> & { project: AvailableProject; staleSince: string | null }) {
  const { plan, show, status, slice: chosen } = useParameters();
  const { openOnly } = useGeneral();
  const isPhone = useIsPhone();
  const now = useNow();
  const [query] = useSearch(project.id);
  const sheet = useSliceSheet();
  const view: View = { project, plan, showsMerged: show === null ? !openOnly : show === "merged", status: readFilter(status), query };
  const missing = <MissingPlan {...view} />;
  const hasSlices = project.slices.length > 0 && (plan === null || project.plans.some(({ name }) => name === plan));
  const shown = hasSlices ? shownIn(view) : [];
  const explained = chosen === null ? (isPhone ? null : defaultSlice(shown)) : project.slices.find(({ ref }) => ref === chosen) ?? null;
  const card = explained === null
    ? <p className="text-sub">{chosen === null ? "Choose a slice to read about it here." : `${chosen} is not in the plans any more. It was removed, or the link is wrong.`}</p>
    : <SliceCard isShown={shown.includes(explained)} slice={explained} view={view} />;
  return (
    <SliceLinks shown={explained?.ref ?? null}>
      <div className="flex flex-col gap-3">
        {staleSince === null ? null : (
          <Notice icon="clock" level={2} title="These plans are old">{`The project could not be read since ${clockTime(Date.parse(staleSince), now)}. This is what it held before.`}</Notice>
        )}
        {project.decision === null ? null : <Decision decision={project.decision} />}
        <Problems problems={project.problems} />
        <div className="grid grid-cols-[minmax(0,1fr)_clamp(15rem,28%,22rem)] items-start gap-3 phone:block">
          <div className="flex min-w-0 flex-col gap-3">
            <OtherVersion project={project} />
            {isPhone ? <PlanSelect project={project} /> : null}
            {hasSlices ? <><Filters view={view}>{filters?.(view)}</Filters>{children(view)}</> : missing}
          </div>
          {isPhone ? null : (
            <aside aria-label="Slice details" className="sticky top-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border border-edge bg-surface p-3.5">{card}</aside>
          )}
        </div>
        <Worktrees project={project} />
      </div>
      {isPhone && sheet.isOpen && chosen !== null ? <Sheet title={chosen} onClose={sheet.close}>{card}</Sheet> : null}
    </SliceLinks>
  );
}

/** Why there are no slices to show. */
function MissingPlan({ project, plan }: View) {
  const { sources, planVersions, plans } = project;
  const version = planVersions.find((one) => one.plan === plan);
  const toAll = <Link className={buttonClass()} to={linkTo("/list", { project: project.id })}>All plans</Link>;
  if (version?.source.kind === "worktree" && !plans.some(({ name }) => name === plan)) {
    return (
      <EmptyState action={<Link className={buttonClass()} to={linkTo("/plan", { project: project.id, plan, worktree: version.source.id })}>Read the plan</Link>} icon="document" title="This plan is still in its worktree">
        {`${version.title} is only in ${version.source.branch ?? "another worktree"}. Its slices show here once it reaches the default branch.`}
      </EmptyState>
    );
  }
  if (plan !== null && !plans.some(({ name }) => name === plan)) return <EmptyState action={toAll} icon="document" title="This plan is not in the project">It was removed, or the link is wrong.</EmptyState>;
  if (plans.length > 0) return <EmptyState icon="document" title="No slices yet">The plans of {project.name} have no slices.</EmptyState>;
  if (sources.plans === "unavailable" && !sources.noPlans) return <Notice icon="warning" level={2} title="The plans could not be read">The dashboard tries again by itself.</Notice>;
  return <EmptyState icon="document" title="No plans yet">{project.name} has no plans on its default branch. Its running tasks and worktrees show all the same.</EmptyState>;
}

/** Says that the slices are not those of the plan's version that the person chose. */
function OtherVersion({ project }: { project: AvailableProject }) {
  const { plan, worktree } = useParameters();
  const version = project.planVersions.find(({ plan: name, source }) => name === plan && source.kind === "worktree" && source.id === worktree);
  if (version?.source.kind !== "worktree" || !project.plans.some(({ name }) => name === plan)) return null;
  return (
    <p className="text-sub">
      These are the slices on the default branch. <Link className="font-semibold text-mint underline underline-offset-2" to={linkTo("/plan", { project: project.id, plan, worktree })}>Read the version in {version.source.branch ?? "the worktree"}</Link>
    </p>
  );
}

/** A phone has no bar with the plans, so it chooses one here. */
function PlanSelect({ project }: { project: AvailableProject }) {
  const { plan } = useParameters();
  const change = useChange();
  if (project.plans.length < 2) return null;
  return (
    <Field isLabelHidden label="Plan">
      {(control) => (
        <select {...control} value={plan ?? ""} onChange={({ target }) => { change({ plan: target.value === "" ? null : target.value, worktree: null, slice: null }); }}>
          <option value="">All plans</option>
          {planProgress(project).map(({ name, title, merged, total }) => <option key={name} value={name}>{`${title} (${String(merged)} of ${String(total)} merged)`}</option>)}
        </select>
      )}
    </Field>
  );
}

function Filters({ view: { project, showsMerged }, children }: { view: View; children: ReactNode }) {
  const [query, search] = useSearch(project.id);
  const change = useChange();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <div className="ml-auto flex items-center gap-2 phone:w-full phone:flex-col phone:items-stretch">
        <div className="w-40 min-[1401px]:w-56 phone:w-full">
          <Field isLabelHidden label="Search slices">
            {(control) => (
              <input
                {...control}
                autoCapitalize="none"
                autoComplete="off"
                enterKeyHint="search"
                placeholder="Search slices"
                spellCheck={false}
                type="search"
                value={query}
                onChange={({ target }) => { search(target.value); }}
              />
            )}
          </Field>
        </div>
        <Choice
          label="Merged slices"
          options={[{ value: "open", label: "Open only" }, { value: "merged", label: "Include merged" }]}
          value={showsMerged ? "merged" : "open"}
          onChange={(show) => { change({ show }); }}
        />
      </div>
    </div>
  );
}

/** What a project waits for in the chat of its agent. The dashboard cannot answer it. */
export function Decision({ decision: { title, detail, checklist }, name = null, to = null }: { decision: NonNullable<AvailableProject["decision"]>; name?: string | null; to?: string | null }) {
  return (
    <section className="rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3">
      <p className="label text-amber">{name === null ? "Waiting for you" : `${name} waits for you`}</p>
      <h2 className="mt-1 text-sm font-semibold phone:text-base">{title}</h2>
      {detail === null ? null : <p className="mt-0.5 whitespace-pre-line text-sub">{detail}</p>}
      {checklist.length === 0 ? null : <ol className="mt-1.5 list-decimal pl-5">{checklist.map((step) => <li key={step}>{step}</li>)}</ol>}
      <p className="mt-1.5 text-sub">Answer in the project&apos;s chat.{to === null ? null : <> <Link className="inline-flex items-center font-semibold text-mint underline underline-offset-2 phone:min-h-11" to={to}>Open {name}</Link></>}</p>
    </section>
  );
}

function Problems({ problems }: { problems: readonly string[] }) {
  if (problems.length === 0) return null;
  return (
    <details className="rounded-xl border border-amber/40 bg-amber/8 px-3.5">
      <summary className="py-2.5 font-semibold text-amber phone:min-h-11">{plural(problems.length, "plan issue")}</summary>
      <ul className="list-disc pb-3 pl-5">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
    </details>
  );
}
