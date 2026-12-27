import { useMemo } from "react";
import { Link } from "react-router";

import { findVersion } from "../../shared/plan.ts";
import { narrowProject } from "../../shared/project-entry.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { useInbox, useOverview, useProject } from "../data/index.ts";
import { linkTo, Screen, useIsPhone, useParameters, useProjectArea, useProjectLink } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { buttonClass, EmptyState, Loading } from "../ui/index.ts";
import { Chart } from "./chart.tsx";
import { StaleLine, Unreadable } from "./notes.tsx";
import { PhoneTimeline } from "./phone.tsx";
import { ReceiverReportTimeline } from "./receiver.tsx";

export { SliceScreen } from "./slice.tsx";

/** When each slice was planned, built, reviewed and merged. */
export function TimelineScreen() {
  const isPhone = useIsPhone();
  return PAGE.isReceiver ? <ReceiverReportTimeline /> : isPhone ? <PhoneTimeline /> : <Screen title="Timeline"><DesktopTimeline /></Screen>;
}

function DesktopTimeline() {
  const { project: id, plan } = useParameters();
  const section = useProject(id);
  const area = useProjectArea();
  const inbox = useInbox()?.data ?? null;
  const repository = section?.data;
  const project = useMemo(() => repository?.state === "available" ? narrowProject(repository, area) : repository, [repository, area]);
  if (id === null) return <ProjectList />;
  if (section === null || project === undefined) return <Loading>Loading the Timeline</Loading>;
  const { stale } = section;
  if (project.state === "unavailable") return <Unreadable project={project} />;
  return (
    <>
      {stale === null ? null : <StaleLine name={project.name} stale={stale} />}
      <ProjectTimeline key={project.id} inbox={inbox} plan={plan} project={project} showProjectLabels={area === null}
        confirmedThrough={stale === null ? undefined : Date.parse(stale.since)} />
    </>
  );
}

function ProjectTimeline({ project, plan, inbox, confirmedThrough, showProjectLabels }: Parameters<typeof Chart>[0]) {
  if (plan !== null && !project.plans.some(({ name }) => name === plan)) return <PlanElsewhere plan={plan} project={project} />;
  if (project.plans.length === 0 && project.tasks.length === 0) {
    return <EmptyState icon="clock" title="Nothing happened here yet">A slice appears when someone authorizes or starts it, and a task when an agent reports it.</EmptyState>;
  }
  return <Chart inbox={inbox} plan={plan} project={project} confirmedThrough={confirmedThrough} showProjectLabels={showProjectLabels} />;
}

/** A plan that only a worktree has. Its slices have no times before they reach the default branch. */
function PlanElsewhere({ project: { id, planVersions }, plan }: { project: AvailableProject; plan: string }) {
  const version = findVersion(planVersions, plan, null);
  const scopedLink = useProjectLink();
  const action = <Link className={buttonClass()} to={scopedLink("/timeline", { project: id })}>Show all plans</Link>;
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
