import { type ReactNode, type RefObject, useEffect, useEffectEvent, useMemo, useRef } from "react";
import { Link } from "react-router";

import { SliceChecks } from "../checks/index.tsx";

import type { InboxSection } from "../../shared/inbox.ts";
import { type AvailableProject, taskMachineLabel } from "../../shared/project.ts";
import {
  cluster, milestonesIn, modelName, type Pin, type PlanNode, providerOf, rightNow, type SliceNode, timeOf, type Timeline,
} from "../../shared/timeline/index.ts";
import { useSliceSubagents, useVerifiedChild } from "../data/index.ts";
import { useProjectLink } from "../frame/index.ts";
import { buttonClass, IconButton, ProviderMark, providerName } from "../ui/index.ts";
import { PinMark } from "./axis.tsx";
import { Callouts, Checkpoint, CopyReference, Fact, Facts, Group, Phases, PickRow, PullRequest, QuietCallout, SliceFacts, StateLine, taskName, TaskPicks } from "./card.tsx";
import { Pips, Ring } from "./marks.tsx";
import { useMoment, useMoving } from "./moving.tsx";
import type { Selection } from "./selection.ts";
import { type Subject, subjectOf } from "./subject.ts";
import { countWords, duration, gapWords, machineWaitWord, pinName, breakdown, stageWord, taskState, timeWords, type Zone } from "./words.ts";

interface InspectorProps {
  project: AvailableProject;
  timeline: Timeline;
  liveLabel?: string | undefined;
  hasSummaryReference?: ((item: Selection) => boolean) | undefined;
  inbox: InboxSection | null;
  /** The name of the only plan that the chart shows. */
  plan: string | null;
  zone: Zone;
  selected: Selection | null;
  /** Whether the chart shows merged slices that are not selected. */
  showsMerged: boolean;
  onSelect: (selection: Selection) => void;
  onClose: () => void;
}

const EVER = { from: -Infinity, to: Infinity };

/** Explains what is selected, beside the chart. Without a selection it says what stands out right now. */
export function Inspector(props: InspectorProps) {
  const { project, timeline, selected, onClose } = props;
  const rail = useRef<HTMLElement>(null);
  const pins = useMemo(() => milestonesIn(project.milestones, EVER, null), [project]);
  const subject = subjectOf(selected, timeline, pins);
  useFocusKept(rail, `${subject?.kind ?? "overview"} ${selected ?? ""}`);
  useEffect(() => { rail.current?.scrollTo({ top: 0 }); }, [selected]);
  useEscape(rail, subject !== null, onClose);
  return (
    <aside ref={rail} aria-label="Inspector" className="tl-rail" tabIndex={-1}>
      <span className="sr-only" role="status">{subject === null ? "" : subjectWords(subject)}</span>
      {subject === null ? <Overview {...props} /> : <Card {...props} pins={pins} subject={subject} />}
    </aside>
  );
}

/** Gives the focus to the inspector when the control that had it went away with the earlier card, and only then. */
function useFocusKept(rail: RefObject<HTMLElement | null>, card: string): void {
  const last = useRef(card);
  useEffect(() => {
    if (last.current === card) return;
    last.current = card;
    if (document.activeElement === document.body) rail.current?.focus({ preventScroll: true });
  }, [card, rail]);
}

/** Escape closes the card, after everything that lies over the page and after a closer look at the chart. */
export function useEscape(rail: RefObject<HTMLElement | null>, isCard: boolean, onClose: () => void): void {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!isCard) return undefined;
    const press = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const isHere = event.target === document.body || (event.target instanceof Node && rail.current?.closest(".tl")?.contains(event.target) === true);
      if (!isHere || document.querySelector(":popover-open, dialog[open]") !== null) return;
      event.preventDefault();
      close();
    };
    // On the window, so that the chart's own listener on the document comes first.
    window.addEventListener("keydown", press);
    return () => { window.removeEventListener("keydown", press); };
  }, [isCard, rail]);
}

/** What a screen reader hears when a card opens, and again when its subject gets another state. */
function subjectWords(subject: Subject): string {
  switch (subject.kind) {
    case "slice": return `${subject.node.slice.title}: ${stageWord(subject.node)}`;
    case "plan": return `${subject.plan.plan.title}: ${mergedWords(subject.plan)}`;
    case "task": return taskName(subject.task, subject.slice?.slice ?? null);
    case "milestone": return pinName(subject.pin);
    case "sessions": return "Ad-hoc sessions";
    case "gone": return GONE[subject.what].title;
  }
}

function mergedWords({ merged, slices }: PlanNode): string {
  return `${String(merged)} of ${String(slices.length)} ${slices.length === 1 ? "slice" : "slices"} merged`;
}

type CardProps<Kind extends Subject["kind"]> = InspectorProps & { pins: readonly Pin[]; subject: Extract<Subject, { kind: Kind }> };

function Card({ subject, ...props }: InspectorProps & { pins: readonly Pin[]; subject: Subject }) {
  switch (subject.kind) {
    case "slice": return <SliceCard {...props} subject={subject} />;
    case "plan": return <PlanCard {...props} subject={subject} />;
    case "task": return <TaskCard {...props} subject={subject} />;
    case "milestone": return <MilestoneCard {...props} subject={subject} />;
    case "sessions": return <SessionsCard {...props} subject={subject} />;
    case "gone": return <GoneCard {...props} subject={subject} />;
  }
}

export function Frame({ place, title, onClose, children }: { place: ReactNode; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-xs text-sub">{place}</div>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      <h2 className="-mt-1 line-clamp-3 text-[0.9375rem]/snug font-bold" title={title}>{title}</h2>
      {children}
    </>
  );
}

/** A name in a card's first line that leads to its own card. */
function Crumb({ children, onPress }: { children: string; onPress: () => void }) {
  return <button className="min-h-6 max-w-full truncate rounded-sm text-left underline-offset-2 hover:text-ink hover:underline" type="button" onClick={onPress}>{children}</button>;
}

const step = <span aria-hidden="true">›</span>;

function SliceCard({ subject: { node, plan }, project, inbox, zone, plan: only, showsMerged, onSelect, onClose, liveLabel, hasSummaryReference }: CardProps<"slice">) {
  const linkTo = useProjectLink();
  const { slice, tasks, stage } = node;
  const subagents = useSliceSubagents(project, slice.ref);
  const isElsewhere = only !== null && only !== plan.name;
  return (
    <Frame
      place={<><Crumb onPress={() => { onSelect(`plan:${plan.name}`); }}>{plan.plan.title}</Crumb>{step}<span className="rounded-md border border-edge px-1.5 py-0.5 font-mono text-2xs font-semibold text-ink">#{slice.id}</span></>}
      title={slice.title}
      onClose={onClose}
    >
      <StateLine node={node} />
      {stage === "merged" && !showsMerged && !isElsewhere ? <p className="text-xs text-dim">Merged slices are hidden. Its row stays until you close this.</p> : null}
      {isElsewhere ? <p className="text-xs text-dim">The chart shows another plan, so this slice has no row there.</p> : null}
      <Callouts inbox={inbox} node={node} projectId={project.id} zone={zone} />
      <SliceChecks project={project.id} slice={slice.ref} />
      {subagents && <p className="text-xs text-sub">{subagents.complete ? null : "At least "}{subagents.verified} verified running {subagents.verified === 1 ? "subagent" : "subagents"}</p>}
      {slice.summary === "" ? null : <p className="line-clamp-4 text-sub">{slice.summary}</p>}
      <Phases node={node} zone={zone} />
      {liveLabel === undefined ? <SliceFacts projectId={project.id} node={node} zone={zone} /> : null}
      {tasks.length === 0 ? null : <Group count={tasks.length} title="Tasks"><TaskPicks slice={slice} tasks={tasks} onPick={({ id }) => { onSelect(`task:${id}`); }} /></Group>}
      {hasSummaryReference?.(`slice:${slice.ref}`) === false ? null : <div className="flex flex-wrap items-center gap-2">
        <Link className={`basis-full ${buttonClass()}`} to={linkTo("/list", { project: project.id, plan: plan.name, slice: slice.ref })}>Open slice in List</Link>
        <Link className={`flex-1 ${buttonClass()}`} to={linkTo("/plan", { project: project.id, plan: plan.name, slice: slice.ref })}>Read the plan</Link>
        <CopyReference key={slice.ref} text={slice.ref} />
      </div>}
    </Frame>
  );
}

function PlanCard({ subject: { plan: node }, project, onSelect, onClose, hasSummaryReference }: CardProps<"plan">) {
  const linkTo = useProjectLink();
  const { plan, slices, isComplete } = node;
  return (
    <Frame place={isComplete ? "Plan · complete" : "Plan"} title={plan.title} onClose={onClose}>
      <div className="flex flex-col gap-1.5 rounded-xl border border-edge bg-bg px-2.5 py-2">
        <Pips slices={slices} />
        <p className="flex flex-col gap-1 text-sub">{mergedWords(node)}<span className="font-mono text-xs font-semibold text-ink">{breakdown(node)}</span></p>
      </div>
      {slices.length === 0 ? <p className="text-sub">This plan has no slices yet.</p> : (
        <Group title="Slices">
          <ul aria-label="Slices" className="flex flex-col gap-1.5">
            {slices.map((one) => <PickRow key={one.slice.ref} detail={stageWord(one)} mark={<Ring stage={one.stage} />} title={`#${one.slice.id} ${one.slice.title}`} onPick={() => { onSelect(`slice:${one.slice.ref}`); }} />)}
          </ul>
        </Group>
      )}
      {node.tasks?.length ? <Group count={node.tasks.length} title="Tasks"><TaskPicks slice={null} tasks={node.tasks}
        onPick={({ id }) => { onSelect(`task:${id}`); }} /></Group> : null}
      {hasSummaryReference?.(`plan:${node.name}`) === false ? null
        : <Link className={buttonClass()} to={linkTo("/plan", { project: project.id, plan: node.name })}>Open plan</Link>}
    </Frame>
  );
}

function TaskCard({ subject: { task, slice, plan }, zone, onSelect, onClose, liveLabel }: CardProps<"task">) {
  const { at, now } = useMoment();
  const child = useVerifiedChild(task);
  const { word, detail } = taskState(task, at);
  const [start, end] = [timeOf(task.startedAt), timeOf(task.endedAt)];
  const provider = providerOf(task);
  return (
    <Frame
      place={plan === null
        ? <Crumb onPress={() => { onSelect("sessions"); }}>{liveLabel === undefined ? "Ad-hoc sessions" : "Project-level reports"}</Crumb>
        : <><Crumb onPress={() => { onSelect(`plan:${plan.name}`); }}>{plan.plan.title}</Crumb>{slice === null ? null : <>{step}<Crumb onPress={() => { onSelect(`slice:${slice.slice.ref}`); }}>{`#${slice.slice.id}${liveLabel === undefined ? " " + slice.slice.title : ""}`}</Crumb></>}</>}
      title={taskName(task, slice?.slice ?? null)}
      onClose={onClose}
    >
      <p className="flex items-center gap-1.5"><ProviderMark provider={provider} /><b className="font-semibold">{word}</b>{detail === null ? null : <span className="font-mono text-xs text-sub">· {detail}</span>}</p>
      {child && <p className="text-xs text-sub">Verified subagent</p>}
      <QuietCallout tasks={[task]} zone={zone} />
      {task.evidence === "unverified" ? <p className="text-xs text-dim">Nothing confirms what this task says, so it does not count as running.</p> : null}
      {task.note === null ? null : <Group title="Last checkpoint"><p><Checkpoint task={task} zone={zone} /></p></Group>}
      <Facts>
        <Fact name="Role">{task.role}</Fact>
        <Fact name="Model">{task.model === null ? null : modelName(task.model)}</Fact>
        <Fact name="Agent">{provider === "other" ? null : providerName(provider)}</Fact>
        <Fact name="Machine">{liveLabel === undefined ? null : taskMachineLabel(task)}</Fact>
        <Fact name="Started">{start === null ? liveLabel === undefined || word !== "Running" ? null : "Unknown" : timeWords(start, now, zone)}</Fact>
        <Fact name="Ended">{end === null ? null : timeWords(end, now, zone)}</Fact>
        <Fact name="Reported by">{task.recorded && task.reporter !== task.machine ? task.reporter ?? null : null}</Fact>
        <Fact name="Last confirmed">{task.recorded && end === null ? timeWords(task.recorded.lastAt, now, zone) : null}</Fact>
      </Facts>
      {task.rationale === null ? null : <Group title="Why this model"><p className="text-sub">{task.rationale}</p></Group>}
      {task.learning === null ? null : <Group title="Learned"><p>{task.learning.summary}</p>{task.learning.detail === null ? null : <p className="text-sub">{task.learning.detail}</p>}</Group>}
    </Frame>
  );
}

function MilestoneCard({ subject: { pin }, pins, timeline, plan: only, zone, onSelect, onClose }: CardProps<"milestone">) {
  const now = useMoving(({ now }) => now);
  // As text, because other milestones stand at the same mark when the window changes.
  const together = useMoving(({ window }) => cluster(milestonesIn(pins, window, only), window).find(({ items }) => items.some(({ id }) => id === pin.id))?.items.map(({ id }) => id).join("\n") ?? "");
  const others = together.split("\n").flatMap((id) => id === pin.id ? [] : pins.find((one) => one.id === id) ?? []);
  const plan = timeline.plans.find(({ name }) => name === pin.plan);
  const node = timeline.plans.flatMap(({ slices }) => slices).find(({ slice }) => slice.ref === pin.sliceRef);
  const pr = node?.slice.prs.find(({ number }) => number === pin.prNumber);
  return (
    <Frame place="Milestone" title={pinName(pin)} onClose={onClose}>
      <p className="flex items-center gap-1.5 text-sub"><PinMark kind={pin.kind} />{timeWords(pin.time, now, zone)}</p>
      {pr === undefined ? null : <Facts><Fact name="Pull request"><PullRequest {...pr} /></Fact></Facts>}
      {node === undefined ? null : (
        <Group title="Slice"><ul><PickRow detail={stageWord(node)} mark={<Ring stage={node.stage} />} title={`#${node.slice.id} ${node.slice.title}`} onPick={() => { onSelect(`slice:${node.slice.ref}`); }} /></ul></Group>
      )}
      {plan === undefined ? null : <Group title="Plan"><ul><PickRow detail={null} mark={null} title={plan.plan.title} onPick={() => { onSelect(`plan:${plan.name}`); }} /></ul></Group>}
      {others.length === 0 ? null : (
        <Group count={others.length} title="At the same mark">
          <ul aria-label="At the same mark" className="flex flex-col gap-1.5">
            {others.map((one) => <PickRow key={one.id} detail={timeWords(one.time, now, zone)} mark={<PinMark kind={one.kind} />} title={pinName(one)} onPick={() => { onSelect(`milestone:${one.id}`); }} />)}
          </ul>
        </Group>
      )}
    </Frame>
  );
}

/** How many lines of one kind a card shows. The chart has a row for each. */
const MOST = 8;

function More({ count }: { count: number }) {
  return count <= 0 ? null : <p className="text-xs text-dim">And {count} more in the chart.</p>;
}

function SessionsCard({ subject: { others: { tasks, sessions, unlinked, running, providers, lastAt, waits } }, onSelect, onClose, liveLabel, zone }: CardProps<"sessions">) {
  const at = useMoving(({ at }) => at);
  return (
    <Frame place="Outside the plans" title={liveLabel === undefined ? "Ad-hoc sessions" : "Project-level reports"} onClose={onClose}>
      {liveLabel !== undefined ? null : <p className="text-sub">Work that belongs to no slice: sessions that were only observed, and tasks that name no slice of this project.</p>}
      <Facts>
        <Fact name={liveLabel === undefined ? "Running now" : "Verified running"}>{running}</Fact>
        <Fact name="Sessions">{sessions}</Fact>
        <Fact name="Tasks without a slice">{unlinked}</Fact>
        <Fact name="Agents">{providers.map(providerName).join(", ")}</Fact>
        <Fact name="Last one ended">{lastAt === null ? null : `${duration(at - lastAt)} ago`}</Fact>
      </Facts>
      {waits?.length ? <Group title="Reported waits"><ul>{waits.map(wait => <li key={wait.id} className="text-sub">
        {machineWaitWord(wait.state)} · {wait.sliceRef} · <bdi>{wait.machine}</bdi> · {timeWords(wait.at, at, zone)}
      </li>)}</ul></Group> : null}
      {tasks.length === 0 ? null : <Group title={liveLabel === undefined ? "Latest" : "Current work"}>
        <TaskPicks slice={null} tasks={tasks.slice(0, MOST)} onPick={({ id }) => { onSelect(`task:${id}`); }} />
        <More count={tasks.length - MOST} />
      </Group>}
    </Frame>
  );
}

const GONE: Readonly<Record<Extract<Subject, { kind: "gone" }>["what"], { title: string; why: string }>> = {
  slice: { title: "This slice is not in the project", why: "It was removed or renamed in its plan, or the link is wrong." },
  plan: { title: "This plan is not in the project", why: "It was removed or renamed, or the link is wrong." },
  task: { title: "This task is not on the dashboard", why: "Old tasks are cleared after a while, or the link is wrong." },
  milestone: { title: "This milestone is not in the project", why: "Its pull request or its plan changed, or the link is wrong." },
  sessions: { title: "There are no ad-hoc sessions", why: "Old ones are cleared after a while." },
};

function GoneCard({ subject: { what, name }, onClose }: CardProps<"gone">) {
  const { title, why } = GONE[what];
  return <Frame place={name === null ? "Nothing to show" : <span className="font-mono">{name}</span>} title={title} onClose={onClose}><p className="text-sub">{why}</p></Frame>;
}

const TILES = [["running", "text-mint", "running"], ["waiting", "text-amber", "waiting"], ["inReview", "text-violet", "in review"], ["merged", "text-merged", "merged"]] as const;

function Overview({ project, timeline, inbox, plan, zone, onSelect, liveLabel }: InspectorProps) {
  const { at, now, paused } = useMoment();
  const { counts, gaps, needsAttention, latestMerges } = useMemo(() => rightNow(project, timeline, inbox, plan, liveLabel !== undefined), [project, timeline, inbox, plan, liveLabel]);
  const pick = ({ slice }: SliceNode) => () => { onSelect(`slice:${slice.ref}`); };
  return (
    <>
      <p className="text-xs text-sub">{project.plans.find(({ name }) => name === plan)?.title ?? project.name} · overview</p>
      <h2 className="text-[0.9375rem]/snug font-bold">{paused ? `At ${timeWords(at, now, zone)}` : "Right now"}</h2>
      <ul aria-label="Counts" className="grid grid-cols-4 gap-1.5">
        {TILES.map(([name, color, words]) => (
          <li key={name} className="flex flex-col rounded-lg border border-edge bg-panel px-2 py-1.5">
            <b className={`font-mono text-base font-bold ${color}`}>
              {counts[name] === null ? <><span aria-hidden="true">{countWords(null)}</span><span className="sr-only">Unknown number</span></> : countWords(counts[name])}
            </b>
            <span className="text-2xs text-sub">{words}</span>
          </li>
        ))}
      </ul>
      {liveLabel === undefined ? null : <p className="text-xs text-sub">{liveLabel}</p>}
      {gaps.length === 0 ? null : <p className="text-xs text-amber">There may be more in {project.name}: {sentence(gaps.map(gapWords))}.</p>}
      {needsAttention.length === 0 ? null : (
        <Group title="Needs attention">
          <ul aria-label="Needs attention" className="flex flex-col gap-1.5">
            {needsAttention.slice(0, MOST).map((node) => (
              <PickRow key={node.slice.ref} detail={[node.stage === "review" ? "review" : "waiting", ...node.since === null ? [] : [duration(at - node.since)]].join(" ")} mark={<Ring stage={node.stage} />} title={node.slice.title} onPick={pick(node)} />
            ))}
          </ul>
          <More count={needsAttention.length - MOST} />
        </Group>
      )}
      {latestMerges.length === 0 ? null : (
        <Group title="Recent merges">
          <ul aria-label="Recent merges" className="flex flex-col gap-1.5">
            {latestMerges.map((node) => <PickRow key={node.slice.ref} detail={node.mergedAt === null ? null : `${duration(at - node.mergedAt)} ago`} mark={<Ring stage={node.stage} />} title={node.slice.title} onPick={pick(node)} />)}
          </ul>
        </Group>
      )}
      <p className="text-xs text-dim">Select any row to inspect it.</p>
    </>
  );
}

/** Several parts as one: `a, b and c`. */
function sentence(parts: readonly string[]): string {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
}
