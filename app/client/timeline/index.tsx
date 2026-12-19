import { Link } from "react-router";

import { findVersion } from "../../shared/plan.ts";
import type { AvailableProject } from "../../shared/project.ts";
import type { Stale } from "../../shared/sections.ts";
import { useInbox, useNow, useOverview, useProject } from "../data/index.ts";
import { linkTo, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { RunningTabs } from "../running/index.tsx";
import { buttonClass, clockTime, EmptyState, ErrorState, Loading } from "../ui/index.ts";
import { Chart } from "./chart.tsx";

/** When each slice was planned, built, reviewed and merged. */
export function TimelineScreen() {
  const isPhone = useIsPhone();
  if (!isPhone) return <Screen title="Timeline"><DesktopTimeline /></Screen>;
  return (
    <Screen title="Running" top={<RunningTabs current="/timeline" />}>
      <EmptyState icon="clock" title="The Timeline is not here yet">You will see here when each slice was planned, built, reviewed and merged.</EmptyState>
    </Screen>
  );
}

function DesktopTimeline() {
  const { project: id, plan } = useParameters();
  const section = useProject(id);
  const inbox = useInbox()?.data ?? null;
  if (id === null) return <ProjectList />;
  if (section === null) return <Loading>Loading the Timeline</Loading>;
  const { data: project, stale } = section;
  if (project.state === "unavailable") {
    return (
      <ErrorState title={`${project.name} could not be read`}>
        {project.reason === "no-answer" ? "Reading it took too long." : "Its files are not in a form that the dashboard knows."} The dashboard tries again by itself, and nothing was changed.
      </ErrorState>
    );
  }
  return (
    <>
      {stale === null ? null : <StaleLine stale={stale} />}
      <ProjectTimeline key={project.id} inbox={inbox} plan={plan} project={project} />
    </>
  );
}

function ProjectTimeline({ project, plan, inbox }: Parameters<typeof Chart>[0]) {
  if (plan !== null && !project.plans.some(({ name }) => name === plan)) return <PlanElsewhere plan={plan} project={project} />;
  if (project.plans.length === 0 && project.tasks.length === 0) {
    return <EmptyState icon="clock" title="Nothing happened here yet">A slice appears when someone authorizes or starts it, and a task when an agent reports it.</EmptyState>;
  }
  return <Chart inbox={inbox} plan={plan} project={project} />;
}

/** A plan that only a worktree has. Its slices have no times before they reach the default branch. */
function PlanElsewhere({ project: { id, planVersions }, plan }: { project: AvailableProject; plan: string }) {
  const version = findVersion(planVersions, plan, null);
  const action = <Link className={buttonClass()} to={linkTo("/timeline", { project: id })}>Show all plans</Link>;
  return version === undefined
    ? <EmptyState action={action} icon="warning" title="This plan is not in the project">It was renamed or removed, or the link is wrong.</EmptyState>
    : <EmptyState action={action} icon="clock" title={`${version.title} is not on the default branch yet`}>Its slices get a Timeline when the plan merges.</EmptyState>;
}

function ProjectList() {
  const projects = useOverview()?.data.projects ?? [];
  if (projects.length === 0) return <EmptyState icon="clock" title="No projects yet">A project that you add to the dashboard gets a Timeline here.</EmptyState>;
  return (
    <EmptyState action={(
      <ul aria-label="Projects" className="flex flex-wrap justify-center gap-2">
        {projects.map(({ id, name }) => <li key={id}><Link className={buttonClass()} to={linkTo("/timeline", { project: id })}>{name}</Link></li>)}
      </ul>
    )} icon="clock" title="Choose a project"
    >
      The Timeline shows one project at a time.
    </EmptyState>
  );
}

const REASONS = { timeout: "reading it takes too long", crash: "reading it stopped", error: "reading it failed" } as const satisfies Record<NonNullable<Stale>["reason"], string>;

function StaleLine({ stale }: { stale: NonNullable<Stale> }) {
  const now = useNow();
  return <p className="mb-2 text-xs text-amber" role="status">This project has been out of date since {clockTime(Date.parse(stale.since), now)}, because {REASONS[stale.reason]}.</p>;
}

/** One slice with its phases, tasks and checkpoints. */
export function SliceScreen() {
  const { project: id, slice } = useParameters();
  const project = useProject(id)?.data;
  const found = project?.state === "available" ? project.slices.find(({ ref }) => ref === slice) : undefined;
  return (
    <Screen place={project?.name ?? null} title={found === undefined ? "Slice" : `Slice ${found.id}`}>
      <EmptyState icon="clock" title="Slices are not here yet">You will see the phases and tasks of {found?.title ?? "a slice"} here.</EmptyState>
    </Screen>
  );
}
