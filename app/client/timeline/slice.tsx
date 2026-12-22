import { useMemo } from "react";
import { Link } from "react-router";

import { summaryPlanRows } from "../../shared/plan-summary.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { timelineOf } from "../../shared/timeline/index.ts";
import { useInbox, useProject, useReceiverSummaries } from "../data/index.ts";
import { linkTo, OpenOnPC, Screen, useParameters } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { SharedSliceDetail } from "../plans/index.tsx";
import { buttonClass, EmptyState, Loading } from "../ui/index.ts";
import { Callouts, Group, Phases, SliceFacts, StateLine, TaskList } from "./card.tsx";
import { StaleLine, Unreadable } from "./notes.tsx";
import { useZone } from "./view.ts";

/** One slice with its phases, tasks and checkpoints. */
export function SliceScreen() {
  return PAGE.isReceiver ? <SharedSlice /> : <LocalSlice />;
}

function SharedSlice() {
  const { project, of, plan, slice } = useParameters();
  const owner = useReceiverSummaries().find(row => row.project.id === (project ?? of));
  const selected = owner === undefined ? undefined : summaryPlanRows(owner.plans).slices
    .find(row => row.ref === slice && (plan === null || row.plan === plan));
  return <Screen place={owner?.project.name ?? null} title="Slice">
    {owner === undefined || selected === undefined
      ? <EmptyState action={<OpenOnPC />} icon="list" title="Slice summary unavailable">No permitted slice summary matches this selection.</EmptyState>
      : <div className="max-w-160 rounded-xl border border-edge bg-surface p-3.5">
        <SharedSliceDetail owner={owner.project} slice={selected} standalone />
      </div>}
  </Screen>;
}

function LocalSlice() {
  const { project: id, slice: ref } = useParameters();
  const section = useProject(id);
  const project = section?.data.state === "available" ? section.data : null;
  const slice = project?.slices.find((one) => one.ref === ref);
  const plan = project?.plans.find(({ name }) => name === slice?.plan);
  const place = [section?.data.name, plan?.title].filter((part) => part !== undefined).join(" · ");
  return (
    <Screen place={place === "" ? null : place} title={slice === undefined ? "Slice" : `Slice ${slice.id}`}>
      <div className="mx-auto flex w-full max-w-160 flex-col gap-3.5 pt-2">
        {section !== null && section.stale !== null ? <StaleLine name={section.data.name} stale={section.stale} /> : null}
        {id === null ? <Unnamed /> : section === null ? <Loading>Loading the slice</Loading> : section.data.state === "unavailable" ? <Unreadable project={section.data} /> : <SliceContent project={section.data} sliceRef={ref} />}
      </div>
    </Screen>
  );
}

function Unnamed() {
  return <EmptyState action={<Link className={buttonClass()} to={linkTo("/plans")}>All projects</Link>} icon="warning" title="No slice is chosen">The link names no project and slice.</EmptyState>;
}

function SliceContent({ project, sliceRef }: { project: AvailableProject; sliceRef: string | null }) {
  const zone = useZone();
  const inbox = useInbox()?.data ?? null;
  const timeline = useMemo(() => timelineOf(project, inbox), [project, inbox]);
  const node = timeline.plans.flatMap(({ slices }) => slices).find(({ slice }) => slice.ref === sliceRef);
  if (node === undefined) {
    return (
      <EmptyState action={<Link className={buttonClass()} to={linkTo("/timeline", { project: project.id })}>Open the Timeline</Link>} icon="warning" title="This slice is not in the project">
        It was removed or renamed in its plan, or the link is wrong.
      </EmptyState>
    );
  }
  const { slice, tasks } = node;
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-xl/snug font-bold tracking-tight">{slice.title}</h2>
        <StateLine node={node} />
      </div>
      <Callouts inbox={inbox} node={node} projectId={project.id} zone={zone} />
      <Phases node={node} zone={zone} />
      <Group count={tasks.length} title="Tasks">
        {tasks.length === 0 ? <p className="text-sm text-sub">No agent reported a task for this slice.</p> : <TaskList slice={slice} tasks={tasks} zone={zone} />}
      </Group>
      <Group title="Details"><div className="rounded-2xl border border-edge bg-surface px-3.5 py-3"><SliceFacts node={node} zone={zone} /></div></Group>
      <Group title="In the plan">
        {slice.summary === "" ? null : <p className="rounded-2xl border border-edge bg-surface px-3.5 py-3 phone:text-[0.9375rem]">{slice.summary}</p>}
        <Link className={buttonClass()} to={linkTo("/plan", { project: project.id, plan: slice.plan, slice: slice.ref })}>Read it in the plan</Link>
      </Group>
    </>
  );
}
