import type { AvailableProject } from "../../shared/project.ts";
import { plural } from "./marks.tsx";
import { worktreeSummary } from "./work.ts";

type Worktree = AvailableProject["worktrees"][number];

/** The linked Git worktrees of a project. They say where work is, and never that something runs. */
export function Worktrees({ project }: { project: AvailableProject }) {
  const summary = worktreeSummary(project);
  if (summary === null) return null;
  return (
    <details className="rounded-xl border border-edge bg-surface">
      <summary className="px-3.5 py-2.5 phone:min-h-11">
        <span className="font-semibold">Linked worktrees ({summary.count})</span>
        {summary.changed === 0 ? null : <span className="ml-2 text-amber">{plural(summary.changed, "has changes", "have changes")}</span>}
      </summary>
      <div className="border-t border-hair px-3.5 py-2.5">
        <p className="text-sub">Other folders on your PC with this project&apos;s files. They do not count as running tasks.</p>
        <ul className="mt-1.5 divide-y divide-hair">{project.worktrees.map((worktree) => <Row key={worktree.id} worktree={worktree} />)}</ul>
      </div>
    </details>
  );
}

function Row({ worktree }: { worktree: Worktree }) {
  const { label, branch, head, detached, locked, prunable } = worktree;
  const [state, tone] = stateOf(worktree);
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5">
      <b className="font-semibold">{label}</b>
      <span className="font-mono text-xs text-sub">{detached || branch === null ? "Detached" : branch}{head === null ? null : <span className="text-dim"> {head.slice(0, 8)}</span>}</span>
      <span className="ml-auto flex flex-wrap gap-x-3 text-xs">
        {distance(worktree)}
        <span className={tone}>{state}</span>
        {locked ? <span className="text-sub">Locked</span> : null}
        {prunable ? <span className="text-amber">Folder is gone</span> : null}
      </span>
    </li>
  );
}

function stateOf({ dirty }: Worktree): [string, string] {
  if (dirty === null) return ["Changes not known", "text-dim"];
  return dirty ? ["Has changes", "text-amber"] : ["No changes", "text-sub"];
}

function distance({ ahead, behind }: Worktree): string | null {
  const parts = [...(ahead === null || ahead === 0 ? [] : [`${String(ahead)} ahead`]), ...(behind === null || behind === 0 ? [] : [`${String(behind)} behind`])];
  return parts.length === 0 ? null : parts.join(", ");
}
