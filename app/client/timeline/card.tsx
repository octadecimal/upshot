import { type ReactNode, useState } from "react";
import { Link } from "react-router";

import type { InboxSection } from "../../shared/inbox.ts";
import { dependencyArea } from "../../shared/project-entry.ts";
import { type Slice, type Task, taskMachineLabel } from "../../shared/project.ts";
import { isLongWait, lastNote, modelName, type Next, type OpenQuestion, openQuestions, phaseDuration, providerOf, type SliceNode, waitedFor } from "../../shared/timeline/index.ts";
import { useDataTime, useIsConnected, useNow, useProject } from "../data/index.ts";
import { useProjectLink } from "../frame/index.ts";
import { buttonClass, Icon, ProviderMark, providerName } from "../ui/index.ts";
import { PHASE_COLORS } from "./colors.ts";
import { Ring, STAGE_COLORS } from "./marks.tsx";
import { lookOf } from "./pieces.ts";
import { duration, phaseWord, quietWords, spanWords, stageWord, taskState, timeWords, type Zone } from "./words.ts";
import "./timeline.css";

/* The parts that explain a slice. The inspector, a phone's sheet and its screen for a slice each put them together. */

export function Group({ title, count = null, children }: { title: string; count?: number | null; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 phone:gap-2">
      <h3 className="label">{title}{count === null ? null : ` · ${String(count)}`}</h3>
      {children}
    </section>
  );
}

/** How far the slice is, and how long it has taken or took. */
export function StateLine({ node }: { node: SliceNode }) {
  const at = useDataTime();
  const queued = phaseDuration(node.segments, at, "queued");
  const built = phaseDuration(node.segments, at, "implementation");
  const [first, last] = [node.segments[0], node.segments.at(-1)];
  const took = node.stage === "unknown" || first === undefined || last === undefined ? null : `${duration(Math.min(last.to, at) - first.from)} ${last.to === Infinity ? "so far" : "in all"}`;
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 phone:text-[0.9375rem]">
      <Ring stage={node.stage} />
      <b className="font-semibold" style={{ color: STAGE_COLORS[node.stage] }}>{stageWord(node)}</b>
      {took === null ? null : <span className="font-mono text-xs text-sub phone:text-compact">· {took}</span>}
      {node.live ? null : <span className="basis-full text-xs text-sub phone:text-compact">
        Queued {queued === null ? "–" : duration(queued)} · Built {built === null ? "–" : duration(built)}
        {node.reportedAt === null ? null : ` · Coordinator reported ${duration(at - node.reportedAt)} ago`}
      </span>}
    </p>
  );
}

/** Something that the person should know first. */
export function Callout({ title, children = null, action = null }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-1 rounded-xl border border-amber/40 bg-amber/8 px-3 py-2.5 phone:px-3.5 phone:py-3 phone:text-[0.9375rem]">
      <h3 className="font-semibold text-amber">{title}</h3>
      {children}
      {action}
    </section>
  );
}

const NEXT: Readonly<Record<Next, { title: (agent: string) => string; link: string; tone: "primary" | "secondary" }>> = {
  answer: { title: (agent) => `${agent} asked a question`, link: "Answer", tone: "primary" },
  "answer-again": { title: (agent) => `${agent} changed a question after you answered`, link: "Answer again", tone: "primary" },
  chat: { title: (agent) => `${agent} asked a question in its own chat`, link: "See the question", tone: "secondary" },
  wait: { title: (agent) => `${agent} has not read your reply yet`, link: "See your reply", tone: "secondary" },
};

function QuestionCallout({ open: { question, next } }: { open: OpenQuestion }) {
  const linkTo = useProjectLink();
  const { title, link, tone } = NEXT[next];
  return (
    <Callout
      action={<Link className={`mt-1 ${buttonClass(tone)}`} to={linkTo("/question", { project: question.projectId, question: question.id })}>{link}</Link>}
      title={title(question.provider === "other" ? "The agent" : providerName(question.provider))}
    >
      <p>{question.text}</p>
    </Callout>
  );
}

/** Why the slice does not go on: a question, silence, or that nobody works on it. */
export function Callouts({ node, projectId, inbox, zone }: { node: SliceNode; projectId: string; inbox: InboxSection | null; zone: Zone }) {
  const at = useDataTime();
  const { slice, tasks, stage, segments } = node;
  const questions = openQuestions(inbox, projectId, slice.ref);
  const isLeft = questions.length === 0 && stage === "waiting" && isLongWait(segments, at);
  return (
    <>
      {questions.map((open) => <QuestionCallout key={open.question.id} open={open} />)}
      {node.machineWaits?.length ? (
        <ul className="flex flex-col gap-1 text-compact text-sub">
          {node.machineWaits.map(wait => <li key={wait.id}><bdi>{wait.machine}</bdi> · {
            wait.state === "ci" ? "Waiting for CI" : wait.state === "approval" ? "Waiting for approval" : "Waiting for a dependency"
          }</li>)}
        </ul>
      ) : null}
      <QuietCallout tasks={tasks} zone={zone} />
      {isLeft ? <Callout title="A long wait"><p>{stageWord(node)} for {duration(waitedFor(segments, at))}.</p></Callout> : null}
    </>
  );
}

/** Nothing while anything that runs here still reports. */
export function QuietCallout({ tasks, zone }: { tasks: readonly Task[]; zone: Zone }) {
  const words = quietWords(tasks, useDataTime());
  const last = lastNote(tasks.filter(({ quietSince }) => quietSince !== null));
  if (words === null) return null;
  return (
    <Callout title={`${words.charAt(0).toUpperCase()}${words.slice(1)}`}>
      <p>That is much longer than usual. The agent may have stopped, or it waits in its own chat.</p>
      {last === null ? null : <p className="text-sub">Last checkpoint: <Checkpoint task={last} zone={zone} /></p>}
    </Callout>
  );
}

export function Checkpoint({ task: { note, noteAt }, zone }: { task: Task; zone: Zone }) {
  const now = useNow();
  return <>{note}{noteAt === null ? null : <span className="whitespace-nowrap text-dim"> · {timeWords(Date.parse(noteAt), now, zone)}</span>}</>;
}

/** Each phase with its times, below one bar with a part for each. */
export function Phases({ node: { segments }, zone }: { node: SliceNode; zone: Zone }) {
  const at = useDataTime();
  const isConnected = useIsConnected();
  if (segments.length === 0) return null;
  const phases = segments.map(({ phase, waitsFor, from, to }) => (
    { phase, waitsFor, from, to, look: lookOf(phase, false), style: { "--c": PHASE_COLORS[phase] }, length: Math.max(0, Math.min(to, at) - from) }
  ));
  return (
    <div className="rounded-xl border border-edge bg-bg px-2.5 py-2.5 phone:px-3">
      <div aria-hidden="true" className="tl-parts">
        {phases.map(({ from, look, style, length }) => <i key={from} data-look={look} style={{ ...style, flexGrow: length }} />)}
      </div>
      <ul aria-label="Phases" className="mt-2 flex flex-col gap-1.5">
        {phases.map(({ from, to, look, style, length, phase, waitsFor }) => (
          <li key={from} className="flex items-baseline gap-x-1.5">
            <i aria-hidden="true" className="tl-swatch self-center" data-look={look} style={style} />
            <span className="phone:text-[0.9375rem]">{phaseWord(phase, waitsFor)}</span>
            <span className="min-w-0 flex-1 text-xs text-dim phone:text-compact">{spanWords({ from, to }, at, zone, isConnected)}</span>
            <span className="flex-none font-mono text-xs font-semibold phone:text-compact">{duration(length)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="flex flex-col gap-1.5 phone:gap-2.5 phone:text-[0.9375rem]">{children}</dl>;
}

/** One thing that is known. Without a value it leaves no line. */
export function Fact({ name, children }: { name: string; children: ReactNode }) {
  if (children === null) return null;
  return <div className="flex items-baseline justify-between gap-3"><dt className="flex-none text-dim">{name}</dt><dd className="min-w-0 text-right">{children}</dd></div>;
}

const MERGES = { "on green": "When its checks pass", "after testing": "After your test" } as const satisfies Record<NonNullable<Slice["merge"]>, string>;

export function SliceFacts({ node: { slice, tasks, segments, mergedAt }, zone, projectId }: { node: SliceNode; zone: Zone; projectId: string }) {
  const now = useNow();
  const project = useProject(projectId)?.data;
  const start = slice.startedAt === null ? segments[0]?.from ?? null : Date.parse(slice.startedAt);
  const models = new Set(tasks.flatMap(({ model }) => model === null ? [] : [modelName(model)]));
  return (
    <Facts>
      <Fact name="Plan start">{start === null ? null : timeWords(start, now, zone)}</Fact>
      <Fact name="Merged">{mergedAt === null ? null : timeWords(mergedAt, now, zone)}</Fact>
      <Fact name={models.size === 1 ? "Model" : "Models"}>{models.size === 0 ? null : [...models].join(", ")}</Fact>
      <Fact name="Depends on">{slice.dependsOn.length === 0 ? null : slice.dependsOn.map(({ text, target, resolved }) => {
        const area = project?.state === "available" ? dependencyArea(project, slice.ref, target) : null;
        return `${text}${area === null ? "" : ` in ${area}`}${resolved ? "" : " (not merged)"}`;
      }).join(", ")}</Fact>
      <Fact name="Merge">{slice.merge === null || slice.state === "merged" ? null : MERGES[slice.merge]}</Fact>
      <Fact name={slice.prs.length === 1 ? "Pull request" : "Pull requests"}>
        {slice.prs.length === 0 ? null : <span className="flex flex-wrap justify-end gap-x-2">{slice.prs.map((pr) => <PullRequest key={pr.number} {...pr} />)}</span>}
      </Fact>
    </Facts>
  );
}

/** The address comes from a plan, so a press may lead to GitHub and nowhere else. */
export function PullRequest({ number, url }: Slice["prs"][number]) {
  const name = `#${String(number)}`;
  if (url?.startsWith("https://github.com/") !== true) return <span>{name}</span>;
  return <a className="font-semibold text-mint underline-offset-2 hover:underline phone:inline-flex phone:min-h-11 phone:items-center" href={url} rel="noopener noreferrer" target="_blank">{name}</a>;
}

/** A line in a card that leads to something else on the Timeline. */
export function PickRow({ mark, title, detail, onPick }: { mark: ReactNode; title: string; detail: ReactNode; onPick: () => void }) {
  return (
    <li>
      <button className="flex min-h-8 w-full items-center gap-2 rounded-lg border border-edge bg-panel px-2 py-1 text-left hover:border-edge-strong hover:bg-elev" type="button" onClick={onPick}>
        {mark}
        <span className="min-w-0 flex-1 truncate font-medium" title={title}>{title}</span>
        {detail === null ? null : <span className="flex-none font-mono text-2xs text-dim">{detail}</span>}
      </button>
    </li>
  );
}

/** The server gives a slice's task the slice's title when it has none of its own. Such a task is named after its role. */
export function taskName(task: Task, slice: Pick<Slice, "title"> | null): string {
  return task.title === slice?.title ? task.role : task.title;
}

interface TasksProps {
  tasks: readonly Task[];
  slice: Slice | null;
}

/** Each task in one line, which leads to its own card. */
export function TaskPicks({ tasks, slice, onPick }: TasksProps & { onPick: (task: Task) => void }) {
  const at = useDataTime();
  return (
    <ul aria-label="Tasks" className="flex flex-col gap-1.5">
      {tasks.map((task) => {
        const { word, detail } = taskState(task, at);
        const title = [taskName(task, slice), ...task.model === null ? [] : [modelName(task.model)], taskMachineLabel(task)].filter(Boolean).join(" · ");
        return <PickRow key={task.id} detail={detail ?? word} mark={<ProviderMark provider={providerOf(task)} />} title={title} onPick={() => { onPick(task); }} />;
      })}
    </ul>
  );
}

/** Each task with what it did and its last checkpoint, on a phone, where a task has no card of its own. */
export function TaskList({ tasks, slice, zone }: TasksProps & { zone: Zone }) {
  const at = useDataTime();
  return (
    <ul aria-label="Tasks" className="flex flex-col gap-2">
      {tasks.map((task) => {
        const name = taskName(task, slice);
        const { word, detail } = taskState(task, at);
        const about = [word, ...name === task.role ? [] : [task.role], ...task.model === null ? [] : [modelName(task.model)], taskMachineLabel(task)].filter(Boolean).join(" · ");
        return (
          <li key={task.id} className="flex gap-3 rounded-2xl border border-edge bg-surface px-3.5 py-2.5">
            <span className="pt-0.5"><ProviderMark provider={providerOf(task)} /></span>
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-2"><b className="min-w-0 flex-1 font-semibold">{name}</b><span className="flex-none font-mono text-compact text-dim">{detail}</span></p>
              <p className="text-sm text-sub">{about}</p>
              {task.note === null ? null : <p className="mt-0.5 text-sm">Last checkpoint: <Checkpoint task={task} zone={zone} /></p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Copies a slice's reference. On an address that the browser does not trust it offers no clipboard, and then this is only text. */
export function CopyReference({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const look = "inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge px-2.5 font-mono text-xs text-sub";
  if (!("clipboard" in navigator)) return <span className={`select-all ${look}`}>{text}</span>;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <button className={`hover:border-edge-strong hover:text-ink ${look}`} title="Copy the reference" type="button" onClick={() => { void copy(); }}>
        {state === "copied" ? <Icon className="size-3.5 text-mint" name="check" /> : null}<span className="sr-only">Copy</span> {text}
      </button>
      <span className={state === "failed" ? "text-xs text-rose" : "sr-only"} role="status">{{ idle: "", copied: "Copied", failed: "Copying failed" }[state]}</span>
    </span>
  );
}
