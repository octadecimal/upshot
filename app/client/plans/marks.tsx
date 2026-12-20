import type { AvailableProject, Slice, Task } from "../../shared/project.ts";
import { useInbox } from "../data/index.ts";
import { isRunning, waitingOn } from "../../shared/timeline/index.ts";
import { type Stage, StageMark } from "../ui/index.ts";
import { type SliceStatus, sliceStatus } from "./slices.ts";

const STATUSES: Readonly<Record<SliceStatus, { name: string; color: string; stage: Stage }>> = {
  "in progress": { name: "In progress", color: "text-mint", stage: "implementation" },
  ready: { name: "Ready", color: "text-ink", stage: "not-started" },
  blocked: { name: "Blocked", color: "text-amber", stage: "waiting" },
  proposed: { name: "Proposed", color: "text-sub", stage: "not-started" },
  merged: { name: "Merged", color: "text-merged", stage: "merged" },
  "not kept": { name: "Not kept", color: "text-dim", stage: "not-started" },
  superseded: { name: "Superseded", color: "text-dim", stage: "not-started" },
};

const PHASES: Readonly<Record<Task["role"], { stage: Stage; name: string } | null>> = {
  Planning: { stage: "planning", name: "planning" },
  Implementation: { stage: "implementation", name: "implementation" },
  Review: { stage: "review", name: "review" },
  Session: null,
};

/** A slice's state, in a shape and in words. A slice in progress also says which phase runs now. */
export function StatusTag({ slice, project, isShort = false }: { slice: Slice; project: AvailableProject; /** Leaves the phase's word to the shape, where there is no room for it. */ isShort?: boolean }) {
  const wait = waitingOn(useInbox()?.data ?? null, project.id, slice);
  const { tasks } = project;
  const status = sliceStatus(slice);
  const { name, color, stage } = wait === null ? STATUSES[status] : { name: wait.label, color: "text-amber", stage: "waiting" as const };
  const running = wait === null && status === "in progress" ? tasks.findLast((task) => task.sliceRef === slice.ref && isRunning(task)) : undefined;
  const phase = running === undefined ? null : PHASES[running.role];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold phone:text-compact ${color}`}>
      <span aria-hidden="true" className="inline-flex"><StageMark stage={phase?.stage ?? stage} /></span>
      <span>{name}{phase === null ? null : <span className={isShort ? "sr-only" : undefined}> · {phase.name}</span>}</span>
    </span>
  );
}

/** How much of something is merged. It stands beside the words that say the same. */
export function ProgressBar({ done, total, className = "w-24" }: { done: number; total: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-block h-1 flex-none overflow-hidden rounded-full bg-edge-strong ${className}`}>
      <span className="block h-full bg-merged" style={{ width: `${String(total === 0 ? 0 : 100 * done / total)}%` }} />
    </span>
  );
}

const PIPS: Readonly<Record<SliceStatus, string>> = {
  merged: "bg-merged", "in progress": "bg-mint", blocked: "hatched inset-ring inset-ring-amber/70", ready: "inset-ring inset-ring-sub", proposed: "inset-ring inset-ring-edge-strong",
  "not kept": "inset-ring inset-ring-edge", superseded: "inset-ring inset-ring-edge",
};

/** A square for each slice of a plan, beside the words that say the same. */
export function Pips({ slices, projectId }: { slices: readonly Slice[]; projectId: string }) {
  const inbox = useInbox()?.data ?? null;
  return <span aria-hidden="true" className="flex flex-none flex-wrap gap-0.75 empty:hidden">{slices.map((slice) => {
    const wait = waitingOn(inbox, projectId, slice);
    return <i key={slice.ref} className={`size-2 rounded-xs ${wait ? "hatched border border-amber" : PIPS[sliceStatus(slice)]}`} title={wait?.label} />;
  })}</span>;
}

/** The plain words in a small frame that a card adds to say why it wants to be opened. */
export function Tag({ tone = "border-edge text-sub", children }: { tone?: string; children: string }) {
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${tone}`}>{children}</span>;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}
