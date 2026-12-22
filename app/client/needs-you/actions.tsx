import { actionLabel, isCurrentMemberBlocker } from "../../shared/human-action.ts";
import { useIsConnected, useProjects, useReceiverWorkspace } from "../data/index.ts";
import { clockTime } from "../ui/index.ts";

export function SharedActions({ project }: { project: string | null }) {
  const workspace = useReceiverWorkspace();
  const connected = useIsConnected();
  const projects = useProjects();
  const now = workspace?.now ?? 0;
  const rows = workspace?.actions?.filter(row => project === null || row.project === project) ?? [];
  const gap = workspace?.actionGaps?.some(id => project === null || id === project);
  if (!rows.length && !gap) return null;
  return <section className="flex flex-col gap-2.5 wrap-anywhere" aria-label="Shared action requests">
    {gap ? <p className="text-sub">Some action requests could not be confirmed.</p> : null}
    {rows.map(row => {
      const fresh = connected && row.confirmedUntil > now;
      const blocked = connected && isCurrentMemberBlocker(row, now);
      const name = projects.find(project => project.id === row.project)?.name;
      return <article className="rounded-xl border border-edge bg-surface p-3.5" key={`${row.project}/${row.id}`}>
        <p className={blocked ? "text-amber" : "text-sub"}>{actionLabel(row.state, blocked, fresh)}</p>
        <h2 className="font-semibold">{row.text}</h2>
        <p>{row.request.reason}</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2">
          {name === undefined ? null : <><dt>Project</dt><dd><bdi>{name}</bdi></dd></>}
          <dt>Who</dt><dd>{row.request.actor === "member" ? "You" : row.request.actor === "reviewer" ? "Reviewer" : "Another participant"}</dd>
          <dt>Action</dt><dd>{row.request.kind === "test" ? "Hands-on test" : row.request.kind === "approval" ? "Approval" : "Decision"}</dd>
          <dt>Unlocks</dt><dd>{row.request.unlocks}</dd>
          {row.request.slices.length > 0 ? <><dt>Slices</dt><dd><bdi>{row.request.slices.join(", ")}</bdi></dd></> : null}
          <dt>Revision</dt><dd><bdi>{row.request.revision}</bdi></dd>
          <dt>Asked</dt><dd>{clockTime(row.askedAt, now)}</dd>
          {row.state === "open" ? <><dt>Respond in</dt><dd>{row.replyIn === "chat" ? "Original chat" : "Dashboard inbox"} on <bdi>{row.source}</bdi></dd></> : null}
          {row.state === "open" ? null : <><dt>Source</dt><dd><bdi>{row.source}</bdi></dd></>}
        </dl>
      </article>;
    })}
  </section>;
}
