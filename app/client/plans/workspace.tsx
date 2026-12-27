import type { ReactNode } from "react";
import { Link } from "react-router";

import { SliceChecks } from "../checks/index.tsx";
import type { DetailPlans } from "../../shared/plan-detail.ts";
import { narrowProject } from "../../shared/project-entry.ts";
import type { AvailableProject, ProjectSection, Slice } from "../../shared/project.ts";
import { useGeneral, useNow, useOverview, useProject, useReceiverPlans } from "../data/index.ts";
import { OpenOnPC, Screen, useIsPhone, useParameters, useProjectArea, useProjectLink } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { buttonClass, Choice, clockTime, EmptyState, Field, Loading, Notice, Sheet } from "../ui/index.ts";
import { InspectorLayout, PlanOverview } from "./inspector.tsx";
import { plural } from "./marks.tsx";
import { SliceLinks, useChange, useLinkHere, useSearch, useSliceSheet } from "./place.tsx";
import { type Presentation, receiverPresentation } from "./presentation.ts";
import { SliceCard } from "./slice-card.tsx";
import { planProgress, readFilter, slicesOf, type StatusFilter } from "./slices.ts";
import { Worktrees } from "./worktrees.tsx";

/** A project with the filters that List, Board and Graph share. */
export interface View {
  project: AvailableProject;
  repository?: AvailableProject;
  /** One plan, or every plan. */
  plan: string | null;
  showsMerged: boolean;
  status: StatusFilter | null;
  query: string;
  knowsReadiness: boolean;
  hasPlanDetails: boolean;
  detailLoading?: boolean;
  excerpts?: DetailPlans;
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
  const area = useProjectArea();
  if (PAGE.isReceiver) return <SharedWorkspace title={title} {...parts} />;
  return (
    <Screen place={section?.data.name ?? null} title={title}>
      {section === null
        ? id === null ? <ChooseProject /> : <Loading>Loading this project</Loading>
        : section.data.state === "unavailable"
          ? <Unavailable project={section.data} />
          : <LocalProject {...parts} title={title} project={narrowProject(section.data, area)} repository={section.data} staleSince={section.stale?.since ?? null} />}
    </Screen>
  );
}

function SharedWorkspace({ title, ...parts }: WorkspaceProps) {
  const { project, of, plan, slice, worktree } = useParameters();
  const now = useNow();
  const summaries = useReceiverPlans().filter(row => project === null || row.project.id === project);
  const owner = project ?? of ?? (summaries.length === 1 ? summaries[0]?.project.id : null) ?? null;
  const isOutline = title === "Plan";
  const scoped = summaries.filter(row => plan === null || project !== null || row.project.id === owner || row.plans.some(one => one.key === plan));
  const available = scoped.flatMap(row => {
    const source = receiverPresentation(row);
    return source === null || (isOutline && worktree !== null) ? [] : [{ id: row.project.id, source }];
  });
  const selectedMissing = owner !== null && !summaries.some(row => row.project.id === owner);
  const chosenSource = available.find(row => row.id === owner)?.source;
  const scopedPlan = plan ?? (isOutline ? slice?.split("/")[0] ?? null : null);
  return (
    <Screen title={title}>
      <SharedLayout {...parts} title={title} sources={available.map(({ id, source }) => ({
        source, plan: id === owner ? scopedPlan : plan, chosen: id === owner ? slice : null,
      }))} chosen={slice} chosenSource={chosenSource}>
        <div className="flex min-w-0 flex-col gap-4">
          {selectedMissing ? <EmptyState icon="document" title="This project is unavailable">Choose an available shared project.</EmptyState> : null}
          {summaries.length === 0 && !selectedMissing ? <EmptyState icon="document" title="No shared projects">Shared projects appear here when a source is approved.</EmptyState> : null}
          {scoped.map(({ project: section, status, label, source, readAt, detailNotice, detailLoading }) => {
            const chosen = owner === section.id ? slice : null;
            const unavailable = status !== "available" || section.state !== "available";
            const data = available.find(row => row.id === section.id)?.source;
            return <section key={section.id} className="flex min-w-0 flex-col gap-2.5">
              <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-semibold wrap-anywhere">{section.name}</h2>
                <p className="text-compact text-sub">{label}{source === null ? null : <> · <bdi>{source}</bdi></>}{readAt === null ? null : <> · Read {clockTime(readAt, now)}</>}</p>
                {detailNotice && <p className="basis-full text-compact text-sub" role="status">{detailNotice}</p>}
              </header>
              {unavailable && detailLoading ? <Loading>Loading shared plans</Loading> : unavailable ? (
                <EmptyState icon="document" title={status === "off" ? "No shared plans" : chosen === null ? "Plans unavailable" : "Slice summary unavailable"}>
                  {status === "off" ? "Plan summary sharing is off for this project." : "No current plan summary is available for this project."}
                </EmptyState>
              ) : data === undefined ? (
                <EmptyState icon="document" title="Plan version unavailable">Worktree versions are available on the source PC.</EmptyState>
              ) : (
                <SharedProject {...parts} title={title} plan={section.id === owner ? scopedPlan : plan} source={data} chosen={chosen} />
              )}
              {unavailable && chosen ? <SliceChecks project={section.id} slice={chosen} /> : null}
              <OpenOnPC owner={section.id} />
            </section>;
          })}
          {project === null && scoped.length === 0 && plan !== null && !selectedMissing
            ? <EmptyState icon="document" title="Plan summary unavailable">No permitted summary matches this plan.</EmptyState> : null}
        </div>
      </SharedLayout>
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

function usePlanView(source: Presentation, plan: string | null, isOutline: boolean): View {
  const { show, status } = useParameters();
  const { openOnly } = useGeneral();
  const [query] = useSearch(source.project.id);
  const showsMerged = isOutline || (show === null ? status === "merged" || (!PAGE.isReceiver && !openOnly) : show === "merged");
  return { ...source, plan, showsMerged, status: isOutline ? null : readFilter(status), query: isOutline ? "" : query };
}

function detailOf(view: View, shownIn: WorkspaceProps["shownIn"], chosen: string | null) {
  if (chosen === null) return null;
  const slice = view.project.slices.find(({ ref }) => ref === chosen);
  if (slice === undefined) return <MissingSlice chosen={chosen} />;
  return <SliceCard isShown={shownIn(view).includes(slice)} slice={slice} view={view} />;
}

function MissingSlice({ chosen }: { chosen: string }) {
  return <p className="text-sub wrap-anywhere">{PAGE.isReceiver ? `No current shared summary for ${chosen}.`
    : `${chosen} is not in the plans any more. It was removed, or the link is wrong.`}</p>;
}

function SharedLayout({ children, sources, chosen, chosenSource, shownIn, title }: Omit<WorkspaceProps, "children"> & {
  children: ReactNode;
  sources: { source: Presentation; plan: string | null; chosen: string | null }[];
  chosen: string | null;
  chosenSource: Presentation | undefined;
}) {
  const selected = sources.find(row => row.source === chosenSource);
  const overview = sources.filter(({ source, plan }) => source.project.plans.some(row => plan === null || row.name === plan));
  const detail = chosen !== null
    ? selected === undefined ? <MissingSlice chosen={chosen} /> : <SharedDetail {...selected} shownIn={shownIn} title={title} />
    : overview.length === 0 ? null : <PlanOverview shared views={overview.map(({ source, plan }) => ({ ...source, plan }))} />;
  return <InspectorLayout detail={detail} hasSelection={chosen !== null}><div className="min-w-0">{children}</div></InspectorLayout>;
}

function SharedDetail({ source, plan, chosen, shownIn, title }: {
  source: Presentation; plan: string | null; chosen: string | null; shownIn: WorkspaceProps["shownIn"]; title: string;
}) {
  const view = usePlanView(source, plan, title === "Plan");
  return <SliceLinks owner={source.project.id} shown={chosen}>{detailOf(view, shownIn, chosen)}</SliceLinks>;
}

function SharedProject({ source, plan, chosen, shownIn, title, filters, children }: WorkspaceProps & {
  source: Presentation; plan: string | null; chosen: string | null;
}) {
  const view = usePlanView(source, plan, title === "Plan");
  const { project } = source;
  const isPhone = useIsPhone();
  const sheet = useSliceSheet();
  const hasPlan = project.plans.some(row => plan === null || row.name === plan);
  return <SliceLinks owner={project.id} shown={chosen}>
    {hasPlan ? <>
      {title === "Plan" ? null : <Filters view={view} showMerged={title !== "Board" && (title !== "Graph" || plan === null || !view.hasPlanDetails)}>{filters?.(view)}</Filters>}
      {children(view)}
    </> : <MissingPlan {...view} />}
    {isPhone && sheet.isOpen && chosen !== null ? <Sheet title={chosen} onClose={sheet.close}>{detailOf(view, shownIn, chosen)}</Sheet> : null}
  </SliceLinks>;
}

function LocalProject({ project, repository, staleSince, shownIn, filters, children, title }: WorkspaceProps & {
  project: AvailableProject; repository: AvailableProject; staleSince: string | null;
}) {
  const { plan, slice: chosen } = useParameters();
  const view = { ...usePlanView({ project, hasPlanDetails: true, knowsReadiness: true }, plan, title === "Plan"), repository };
  const isPhone = useIsPhone();
  const now = useNow();
  const sheet = useSliceSheet();
  const hasSlices = slicesOf(project, plan).length > 0;
  const card = detailOf(view, shownIn, chosen);
  const detail = card ?? (hasSlices ? <PlanOverview views={[view]} /> : null);
  return (
    <SliceLinks shown={chosen}>
      <div className="flex flex-col gap-3">
        {staleSince === null ? null : (
          <Notice icon="clock" level={2} title="These plans are old">{`The project could not be read since ${clockTime(Date.parse(staleSince), now)}. This is what it held before.`}</Notice>
        )}
        {project.decision === null ? null : <Decision decision={project.decision} />}
        <Problems problems={project.problems} />
        <InspectorLayout detail={detail} hasSelection={chosen !== null}>
          <div className="flex min-w-0 flex-col gap-3">
            <OtherVersion project={project} />
            {isPhone ? <PlanSelect project={project} /> : null}
            {hasSlices ? <>{title === "Plan" ? null : <Filters view={view} showMerged={title !== "Board" && (title !== "Graph" || plan === null)}>{filters?.(view)}</Filters>}{children(view)}</> : <MissingPlan {...view} />}
          </div>
        </InspectorLayout>
        <Worktrees project={project} />
      </div>
      {isPhone && sheet.isOpen && chosen !== null ? <Sheet title={chosen} onClose={sheet.close}>{card}</Sheet> : null}
    </SliceLinks>
  );
}

/** Why there are no slices to show. */
function MissingPlan({ project, plan }: View) {
  const linkTo = useProjectLink();
  const { sources, planVersions, plans } = project;
  const version = planVersions.find((one) => one.plan === plan);
  const toAll = <Link className={buttonClass()} to={linkTo("/list", { project: project.id })}>All plans</Link>;
  if (PAGE.isReceiver) return <EmptyState icon="document" title={plan === null ? "No shared slices" : "Plan summary unavailable"}>
    {plan === null ? "The current summary contains no slices." : "No permitted slice summary matches this plan."}
  </EmptyState>;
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
  const linkTo = useProjectLink();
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

function Filters({ view: { project, showsMerged, status }, children, showMerged }: { view: View; children: ReactNode; showMerged: boolean }) {
  const [query, search] = useSearch(project.id);
  const change = useChange();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <div className={`ml-auto flex items-center gap-2 phone:w-full phone:flex-col phone:items-stretch${project.projects?.length ? " phone:[&_button]:min-w-0 phone:[&_button]:whitespace-normal" : ""}`}>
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
        {showMerged ? <Choice
          label="Merged slices"
          options={[{ value: "open", label: "Open only" }, { value: "merged", label: "Include merged" }]}
          value={showsMerged ? "merged" : "open"}
          onChange={(show) => { change({ show, ...(show === "open" && status === "merged" && { status: null }) }); }}
        /> : null}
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
