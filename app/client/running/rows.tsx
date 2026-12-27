import type { ReactNode } from "react";
import { Link } from "react-router";

import { CheckStatus } from "../checks/index.tsx";
import { type Task, taskMachineLabel } from "../../shared/project.ts";
import { useConnection, useDataTime, useNow, useVerifiedChild } from "../data/index.ts";
import { useProjectLink, useIsPhone, useRowArea } from "../frame/index.ts";
import { clockTime, LiveDot, longDuration, ProviderMark, type Stage, StageMark } from "../ui/index.ts";
import { providerOfWork, type Wait, type Work } from "./tasks.ts";

const MINUTE = 60_000;
const STAGES: Readonly<Record<Exclude<Task["role"], "Session">, Stage>> = { Planning: "planning", Implementation: "implementation", Review: "review" };
const WAITS: Readonly<Record<Wait["on"], string>> = { you: "Answer", agent: "Reply sent", chat: "In chat" };

/** Says when something was and how long it lasts. While the server is away nobody knows how long, so then it is the time of day. */
function useTimes(): { ago: (time: string) => string; lasting: (time: string) => string; clock: (time: string) => string } {
  const now = useNow();
  const until = useDataTime();
  const isAway = useConnection() === "unreachable";
  const clock = (time: string) => clockTime(Date.parse(time), now);
  return {
    clock,
    ago: (time) => {
      if (isAway) return `at ${clock(time)}`;
      return now - Date.parse(time) < MINUTE ? "just now" : `${longDuration(now - Date.parse(time))} ago`;
    },
    lasting: (time) => {
      if (isAway) return `since ${clock(time)}`;
      return until - Date.parse(time) < MINUTE ? "<1m" : longDuration(until - Date.parse(time));
    },
  };
}

/** Leads to the question while the person can answer it, and otherwise to the slice. A session without a slice leads nowhere. */
function useAddress({ project, slice, wait }: Work, global = false): string | null {
  const linkTo = useProjectLink();
  const isPhone = useIsPhone();
  const place = { project: project.id, ...(global && { area: null }) };
  if (wait?.on === "you") return linkTo("/question", { ...place, question: wait.question.id });
  if (slice === null) return null;
  return isPhone ? linkTo("/slice", { ...place, slice: slice.ref }) : linkTo("/timeline", { ...place, plan: slice.plan, slice: slice.ref });
}

function Row({ work, className, children, global = false }: { work: Work; className: string; children: ReactNode; global?: boolean }) {
  const address = useAddress(work, global);
  return address === null
    ? <div className={className}>{children}</div>
    : <Link className={`${className} -outline-offset-2 hover:bg-hover`} to={address}>{children}</Link>;
}

/** The project, the plan and the slice's number. */
function usePlace({ project, planTitle, slice, task }: Work): string {
  const area = useRowArea(slice?.plan ?? task?.planKey ?? null, slice?.ref ?? task?.sliceRef ?? null, task?.project, project.id);
  const label = slice === null ? planTitle ?? task?.sliceRef ?? task?.planKey : `${planTitle ?? slice.plan} #${slice.id}`;
  return [project.name, area, label].filter(Boolean).join(" · ");
}

/** A task that has been silent for too long, with what it said last. */
export function QuietCard({ work }: { work: Work }) {
  const { ago, lasting, clock } = useTimes();
  const { task, title } = work;
  const place = usePlace(work);
  if (task?.quietSince == null) return null;
  const silence = lasting(task.quietSince);
  return (
    <li>
      <Row className="relative block overflow-hidden rounded-2xl border border-edge bg-surface p-3.5 pl-4.75" work={work}>
        <span aria-hidden="true" className="absolute inset-y-0 left-0 hatched w-1.25 bg-amber/20" />
        <span className="flex items-center gap-1.5 text-compact text-sub">
          <ProviderMark provider={providerOfWork(work)} />
          <span className="min-w-0 flex-1">{place} · {task.role}{machineOf(task)}</span>
          {task.startedAt === null ? null : <span className="flex-none font-mono font-semibold text-amber">{lasting(task.startedAt)}</span>}
        </span>
        <b className="mt-1.5 block text-base font-semibold">{title}</b>
        <span className="mt-2 block text-compact text-sub">
          No checkpoint {silence.startsWith("since") ? silence : `for ${silence}`}.{" "}
          {task.note === null ? `The last report came ${ago(task.quietSince)}.` : `Last: “${task.note}” at ${clock(task.noteAt ?? task.quietSince)}.`} It may be stuck.
        </span>
      </Row>
    </li>
  );
}

/** One task that runs, or one slice that waits for an answer. */
export function WorkRow({ work }: { work: Work }) {
  const { ago, lasting } = useTimes();
  const { task, title, isRunning, wait } = work;
  const place = usePlace(work);
  const child = useVerifiedChild(task);
  const ref = work.slice?.ref ?? task?.sliceRef;
  const since = wait === null ? task?.startedAt ?? null : wait.question.askedAt;
  const role = task === null ? null : isRunning ? task.role : `${task.role} ended${task.endedAt === null ? "" : ` ${ago(task.endedAt)}`}`;
  return (
    <li className="border-hair not-first:border-t">
      <Row className="flex min-h-14 items-center gap-2.75 py-2.75 pr-3 pl-3.5" work={work}>
        <span className="grid w-5 flex-none place-items-center">{wait === null ? <RoleMark role={task?.role ?? "Session"} /> : <StageMark stage="waiting" />}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="line-clamp-2 text-sm font-semibold phone:text-[0.9375rem]">{title}</b>
          <span className="text-compact text-sub"><ProviderMark provider={providerOfWork(work)} /> {place}{role === null ? null : ` · ${role}`}{machineOf(task)}</span>
          {child || ref ? <span className="flex flex-wrap items-center gap-1.5 text-compact text-sub">
            {child ? <span>Verified subagent</span> : null}
            {ref ? <CheckStatus project={work.project.id} slice={ref} /> : null}
          </span> : null}
          {isRunning && task !== null ? <Checkpoint ago={ago} task={task} /> : null}
        </span>
        <span className="flex flex-none flex-col items-end gap-0.5 text-right text-compact font-semibold">
          {wait === null ? null : <span className={wait.on === "you" ? "text-amber" : "text-sub"}>{WAITS[wait.on]}</span>}
          <span className={`font-mono ${wait === null ? "text-sub" : "text-dim"}`}>{since === null ? "–" : lasting(since)}</span>
        </span>
      </Row>
    </li>
  );
}

function RoleMark({ role }: { role: Task["role"] }) {
  return role === "Session" ? <LiveDot /> : <StageMark stage={STAGES[role]} />;
}

/** What the task said last. One that says nothing about its work still reports. */
function Checkpoint({ task: { note, noteAt, reportedAt }, ago }: { task: Task; ago: (time: string) => string }) {
  const at = note === null ? reportedAt : noteAt ?? reportedAt;
  const time = at === null ? null : ago(at);
  let text: string;
  if (note === null) text = time === null ? "No checkpoint yet" : `No checkpoint yet, last report ${time}`;
  else text = time === null ? note : `${time.charAt(0).toUpperCase()}${time.slice(1)}: ${note}`;
  return <span className="line-clamp-3 text-compact text-dim">{text}</span>;
}

/** The same in one line, for the desktop's panel. */
export function PanelRow({ work }: { work: Work }) {
  const { lasting } = useTimes();
  const { task, title, wait, project } = work;
  const child = useVerifiedChild(task);
  const ref = work.slice?.ref ?? task?.sliceRef;
  const since = wait?.question.askedAt ?? task?.quietSince ?? task?.startedAt ?? null;
  const state = wait !== null ? "waits" : task?.quietSince != null ? "quiet" : null;
  return (
    <li>
      <Row global className="flex min-h-7.5 items-center gap-2 rounded-lg border border-edge bg-panel px-2 py-1" work={work}>
        <ProviderMark provider={providerOfWork(work)} />
        <span className="min-w-0 flex-1 truncate text-ink" title={title}><span className="sr-only">{project.name}: </span>{title}{machineOf(task)}</span>
        {child && <span className="text-2xs text-sub">Subagent</span>}
        {ref && <CheckStatus project={project.id} slice={ref} />}
        <span className={`flex-none font-mono text-2xs font-medium ${state === null ? "text-sub" : "text-amber"}`}>{state === null ? null : `${state} `}{since === null ? "–" : lasting(since)}</span>
      </Row>
    </li>
  );
}

function machineOf(task: Task | null) {
  const label = task === null ? null : taskMachineLabel(task);
  return label === null ? null : <> · <bdi>{label}</bdi></>;
}
