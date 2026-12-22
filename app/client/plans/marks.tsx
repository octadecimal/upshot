import type { AvailableProject, Slice } from "../../shared/project.ts";
import { useInbox } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { currentStage, waitingOn } from "../../shared/timeline/index.ts";
import { type Stage, StageMark, stageName } from "../ui/index.ts";
import { type SliceStatus, sliceStatus } from "./slices.ts";

const STATUSES: Readonly<Record<SliceStatus, { name: string; stage: Stage }>> = {
  "in progress": { name: "In progress", stage: "implementation" },
  ready: { name: "Ready", stage: "not-started" },
  blocked: { name: "Blocked", stage: "waiting" },
  proposed: { name: "Proposed", stage: "not-started" },
  merged: { name: "Merged", stage: "merged" },
  "not kept": { name: "Not kept", stage: "not-started" },
  superseded: { name: "Superseded", stage: "not-started" },
};

/** Plan filters use recorded status. The mark shows what is happening now. */
export function StatusTag({ slice, project, knowsReadiness = !PAGE.isReceiver }: { slice: Slice; project: AvailableProject; knowsReadiness?: boolean }) {
  const report = project.sharing?.waits.find(wait => wait.sliceRef === slice.ref);
  if (PAGE.isReceiver && report && slice.state === "in progress") return <StatusMark stage="waiting"
    name={report.state === "ci" ? "Waiting for CI" : report.state === "approval" ? "Waiting for approval" : "Waiting for a dependency"} />;
  if (!knowsReadiness) return <StatusMark stage={slice.state === "merged" ? "merged" : "unknown"}
    name={slice.state.charAt(0).toUpperCase() + slice.state.slice(1)} />;
  return <LocalStatusTag slice={slice} project={project} />;
}

function LocalStatusTag({ slice, project }: { slice: Slice; project: AvailableProject }) {
  const wait = waitingOn(useInbox()?.data ?? null, project.id, slice);
  const status = sliceStatus(slice);
  const current = currentStage(project, slice).stage;
  const phase = current === "closed" || current === "not-started" || current === "unknown" ? null : current;
  const stage = wait ? "waiting" : phase ?? STATUSES[status].stage;
  const name = wait?.label ?? (phase === null ? STATUSES[status].name : stageName(phase));
  return <StatusMark stage={stage} name={name} />;
}

function StatusMark({ stage, name }: { stage: Stage; name: string }) {
  return (
    <span data-plan-status={stage} className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-sub phone:text-compact">
      <span aria-hidden="true" className="inline-flex"><StageMark stage={stage} /></span>
      <span>{name}</span>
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
export function Pips({ slices, project }: { slices: readonly Slice[]; project: AvailableProject }) {
  const inbox = useInbox()?.data ?? null;
  return <span aria-hidden="true" className="flex flex-none flex-wrap gap-0.75 empty:hidden">{slices.map((slice) => {
    const wait = waitingOn(inbox, project.id, slice);
    const stage = currentStage(project, slice).stage;
    const fill = stage === "closed" || stage === "not-started" ? PIPS[sliceStatus(slice)] : {
      waiting: "hatched border border-amber", queued: "border border-dashed border-sub", unknown: "border border-dim",
      failed: "bg-rose", implementation: "bg-mint", planning: "bg-sky", review: "bg-violet", merged: "bg-merged",
    }[stage];
    return <i key={slice.ref} className={`size-2 rounded-xs ${wait ? "hatched border border-amber" : fill}`} title={wait?.label} />;
  })}</span>;
}

/** The plain words in a small frame that a card adds to say why it wants to be opened. */
export function Tag({ tone = "border-edge text-sub", children, compact = false }: { tone?: string; children: string; compact?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full border font-semibold ${compact ? "px-1 py-0.5 text-2xs" : "px-2 py-0.5 text-xs"} ${tone}`}>{children}</span>;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}
