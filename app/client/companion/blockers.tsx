import { useState } from "react";
import { Link } from "react-router";

import { actionLabel, isCurrentMemberBlocker } from "../../shared/human-action.ts";
import type { ProjectSection } from "../../shared/project.ts";
import type { ActionCopy, WorkspaceView } from "../../shared/receiver-workspace.ts";
import { CheckStatus, useCheckSummaries } from "../checks/index.tsx";
import { type ReceiverPlan, receiverPlanRows } from "../data/index.ts";
import { linkTo } from "../frame/index.ts";
import { clockTime, Icon, shortDuration } from "../ui/index.ts";

function actionKey(row: ActionCopy) { return row.project + "/" + row.id; }

export function selectActions(rows: readonly ActionCopy[], workspace: WorkspaceView | null, now: number) {
  const deadlines = new Map(workspace?.snapshots.flatMap(row => row.kind === "questions" && row.expiresAt > now
    ? row.questions.map(question => [row.project + "/" + row.source + "/" + question.id, question.deadline] as const) : []));
  const all = [...Map.groupBy(rows, actionKey).values()].flatMap(group => {
    const row = group.toSorted((a, b) => b.revision - a.revision || b.confirmedUntil - a.confirmedUntil)[0];
    if (!row || row.expiresAt <= now) return [];
    return [{ row, deadline: deadlines.get(row.project + "/" + row.source + "/" + row.legacyId) ?? null }];
  });
  const blockers = all.filter(({ row }) => isCurrentMemberBlocker(row, now)).sort((a, b) =>
    (a.deadline ?? Number.MAX_SAFE_INTEGER) - (b.deadline ?? Number.MAX_SAFE_INTEGER) || a.row.askedAt - b.row.askedAt);
  const blocked = new Set(blockers.map(({ row }) => actionKey(row)));
  return { blockers, others: all.filter(({ row }) => !blocked.has(actionKey(row))) };
}

type Actions = ReturnType<typeof selectActions>;
export type Names = ReadonlyMap<string, { name: string; titles: ReadonlyMap<string, string> }>;

export function projectNames(projects: readonly ProjectSection[], plans: readonly ReceiverPlan[]): Names {
  const byId = new Map(plans.map(row => [row.project.id, row]));
  return new Map(projects.map(project => {
    const row = byId.get(project.id);
    return [project.id, { name: project.name, titles: new Map(row ? receiverPlanRows(row).slices.map(slice => [slice.ref, slice.title]) : []) }];
  }));
}

export function ActionCards({ rows, names, now, urgent = false }: {
  rows: Actions["blockers"]; names: Names; now: number; urgent?: boolean;
}) {
  if (!rows.length) return null;
  return <section className="comp-group" aria-label={urgent ? "Blocked on you" : "Other action requests"}>
    <h2 className={urgent ? "label text-amber" : "label"}>{urgent ? `Blocked on you · ${String(rows.length)}` : "Other action requests"}</h2>
    {rows.map(({ row, deadline }) => {
      const project = names.get(row.project);
      const kind = row.request.kind === "test" ? "Hands-on test" : row.request.kind === "approval" ? "Approval" : "Decision";
      const first = row.request.slices[0];
      return <article key={actionKey(row)} className={`comp-card comp-work${urgent ? " comp-attention comp-blocker" : ""}`}>
        <div className="comp-meta"><span className={urgent ? "text-amber" : undefined}>{urgent ? kind : actionLabel(row.state, false, row.confirmedUntil > now)}</span>
          {project && <bdi>{project.name}</bdi>}
          <span className="comp-time">{shortDuration(Math.max(0, now - row.askedAt))} ago</span>
        </div>
        <h3 className="comp-workname">{row.text}</h3>
        <p className="text-sub">{row.request.reason}</p>
        <p className="comp-small"><bdi>{row.source}</bdi>{first === undefined ? null : <> · <bdi>{project?.titles.get(first) ?? first}</bdi></>}
          {deadline === null ? null : ` · Due ${clockTime(deadline, now)}`}</p>
        {first === undefined ? null : <div className="comp-check"><CheckStatus project={row.project} slice={first} /></div>}
        <details className="comp-action-details"><summary>What’s waiting?</summary>
          <p>{row.request.unlocks}</p>
          <p className="comp-small">{kind} · {row.request.actor === "member" ? "You" : row.request.actor === "reviewer" ? "Reviewer" : "Another participant"} · <bdi>{row.request.revision}</bdi></p>
          {row.request.slices.length > 0 ? <ul>{row.request.slices.map(ref => <li key={ref}>
            {project?.titles.has(ref) ? <Link className="comp-jump" to={linkTo("/slice", { project: row.project, slice: ref })}>{project.titles.get(ref)} <Icon name="forward" /></Link> : <bdi>{ref}</bdi>}
            <CheckStatus project={row.project} slice={ref} />
          </li>)}</ul> : null}
        </details>
        {row.state !== "open" || row.confirmedUntil <= now ? null : row.replyIn === "chat" ? <CopyDirections row={row} />
          : <Link className="comp-jump" to={linkTo("/question", { project: row.project, question: row.id })}>View {kind.toLowerCase()}<Icon name="forward" /></Link>}
      </article>;
    })}
  </section>;
}

function CopyDirections({ row }: { row: ActionCopy }) {
  const directions = `On ${row.source}, open the original chat containing “${row.text}” (${row.request.revision}).`;
  const [copied, setCopied] = useState(false);
  return <details className="comp-action-details"><summary>Original conversation</summary>
    <p>{directions}</p>
    {window.isSecureContext ? <button className="comp-jump" type="button" onClick={() => {
      void navigator.clipboard.writeText(directions).then(() => setCopied(true), () => setCopied(false));
    }}>{copied ? "Directions copied" : "Copy directions"}</button> : null}
  </details>;
}

export function FailedChecks({ names }: { names: Names }) {
  const failed = [...useCheckSummaries().values()].filter(row => names.has(row.project) && (row.outcomes?.failed ?? 0) > 0);
  if (!failed.length) return null;
  return <section className="comp-group" aria-label="Failed checks">
    <h2 className="label">Failed checks</h2>
    {failed.map(row => <article className="comp-card comp-work" key={row.project + "/" + row.ref}>
      <p className="comp-small"><bdi>{names.get(row.project)?.name}</bdi></p>
      <Link className="comp-jump" to={linkTo("/slice", { project: row.project, slice: row.ref })}>
        {names.get(row.project)?.titles.get(row.ref) ?? row.ref}<Icon name="forward" />
      </Link><div className="comp-check"><CheckStatus project={row.project} slice={row.ref} /></div>
    </article>)}
  </section>;
}
