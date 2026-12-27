import { Link } from "react-router";

import { isRunning } from "../../shared/timeline/index.ts";
import { taskMachineLabel } from "../../shared/project.ts";
import type { PlanSource, PlanVersion } from "../../shared/plan.ts";
import { useProjectLink, useIsPhone } from "../frame/index.ts";
import { Icon } from "../ui/index.ts";
import { minutesToRead } from "./outline.ts";
import { worktreeOf } from "./use-drafts.ts";
import type { View } from "./view.ts";

const STATES = {
  proposed: { name: "Proposed", color: "border-sky/50 text-sky" },
  active: { name: "Active", color: "border-mint/50 text-mint" },
  complete: { name: "Complete", color: "border-merged/50 text-merged" },
  superseded: { name: "Superseded", color: "border-edge-strong text-sub" },
} as const;

/** What the plan is, how far it is and which version this is. */
export function PlanHeader({ view, versions, isRead }: { view: View; versions: readonly PlanVersion[]; isRead: boolean }) {
  const linkTo = useProjectLink();
  const isPhone = useIsPhone();
  const { document } = view.outline;
  const state = document.state === null ? null : STATES[document.state];
  const merged = document.slices.filter((slice) => slice.state === "merged").length;
  const refs = new Set(view.project.slices.filter(slice => slice.plan === view.address.plan).map(slice => slice.ref));
  const machines = [...new Set(view.project.tasks.filter(task => isRunning(task)
    && (task.planKey === view.address.plan || (task.sliceRef !== null && refs.has(task.sliceRef))))
    .map(taskMachineLabel).filter(label => label !== null))];
  return (
    <header className="flex flex-col gap-2">
      {isPhone ? null : <p className="text-xs text-sub">{view.project.name} <span aria-hidden="true" className="text-dim">›</span> <Link className="hover:text-ink hover:underline" to={linkTo("/plans", { project: view.project.id })}>Plans</Link></p>}
      {/* The frame has the real heading, which a screen reader reads first. */}
      <p aria-hidden="true" className="text-2xl/[1.25] font-bold tracking-tight phone:text-[1.625rem]/[1.2]">{document.title}</p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sub phone:text-sm">
        {state === null ? null : <span className={`rounded border px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase ${state.color}`}>{state.name}</span>}
        {document.slices.length === 0 ? null : (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span aria-hidden="true" className="inline-flex flex-wrap gap-1">
              {document.slices.map((slice) => <span key={slice.ref} title={view.questions.get(slice.ref)?.label} className={`size-2 rounded-xs border ${view.questions.has(slice.ref) ? "hatched border-amber" : slice.state === "merged" ? "border-merged bg-merged" : slice.state === "in progress" ? "border-mint bg-mint/40" : "border-control"}`} />)}
            </span>
            {merged} of {document.slices.length} {document.slices.length === 1 ? "slice" : "slices"} merged
          </span>
        )}
        {machines.map(machine => <bdi key={machine}>{machine}</bdi>)}
        <span>About {minutesToRead(document)} min</span>
        {isRead ? <span className="inline-flex items-center gap-1 text-mint"><Icon name="check" />Read</span> : null}
      </p>
      {versions.length > 1 || view.source.kind === "worktree" ? <Versions versions={versions} view={view} /> : null}
      {document.state === "proposed" ? (
        <p className="mt-1 rounded-xl border border-edge bg-bg px-3.5 py-3 text-sub phone:bg-surface phone:text-[0.9375rem]">
          <b className="text-ink">Read and comment here.</b> The go-ahead to build stays in chat. {isPhone ? "Tap a paragraph to comment on it." : <>Use the <Icon className="inline size-4 align-text-bottom" name="message" /> button beside a paragraph to comment on it.</>} Agents see comments when they next check for them.
        </p>
      ) : null}
    </header>
  );
}

export function versionName(source: PlanSource): string {
  return source.kind === "default" ? "Default branch" : source.branch ?? "A worktree without a branch";
}

/** Each version with its address, the default branch's first. */
export function VersionLinks({ projectId, versions, current }: { projectId: string; versions: readonly PlanVersion[]; current: PlanSource | null }) {
  const linkTo = useProjectLink();
  return (
    <ul className="flex flex-wrap gap-1.5">
      {versions.map(({ plan, source }) => {
        const worktree = worktreeOf(source);
        const isCurrent = current !== null && worktreeOf(current) === worktree;
        return (
          <li key={worktree ?? "default"}>
            <Link
              aria-current={isCurrent ? "true" : undefined}
              className="inline-flex min-h-7.5 items-center rounded-lg border border-edge bg-bg px-2.5 text-sub hover:bg-hover hover:text-ink aria-current:border-mint/40 aria-current:bg-mint/10 aria-current:font-semibold aria-current:text-mint phone:min-h-11 phone:px-3.5 phone:text-sm"
              to={linkTo("/plan", { project: projectId, plan, worktree })}
            >
              <bdi>{versionName(source)}</bdi>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Versions({ view, versions }: { view: View; versions: readonly PlanVersion[] }) {
  return (
    <nav aria-label="Versions of this plan" className="mt-1 flex flex-col gap-1.5">
      <p className="text-sub phone:text-sm">
        {versions.length === 1 ? "This plan is not on the default branch yet. You are reading" : `This plan has ${String(versions.length)} versions. You are reading`} <b className="text-ink"><bdi>{versionName(view.source)}</bdi></b>.
      </p>
      {versions.length === 1 ? null : <VersionLinks current={view.source} projectId={view.project.id} versions={versions} />}
    </nav>
  );
}
