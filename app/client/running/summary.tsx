import type { MachineWait } from "../../shared/project.ts";
import { CheckStatus } from "../checks/index.tsx";
import { excerptTitle, type ReceiverPlan, useNow } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { clockTime } from "../ui/index.ts";
import { QuietCard, WorkRow } from "./rows.tsx";
import type { Work } from "./tasks.ts";

export type ProjectWait = MachineWait & { project: string; projectId: string };

type Row = { kind: "work"; work: Work } | { kind: "wait"; wait: ProjectWait };
const key = (projectId: string, ref: string) => projectId + "/" + ref;

export function placeSummaryRows(summaries: readonly ReceiverPlan[], work: readonly Work[], waits: readonly ProjectWait[]) {
  const places = new Map<string, Row[]>();
  for (const { project: { id }, plans } of summaries) {
    for (const plan of plans) {
      places.set(key(id, plan.key), []);
      for (const slice of plan.slices) places.set(key(id, plan.key + "/" + slice.id), []);
    }
  }
  const attachedWork = new Set<string>();
  const attachedWaits = new Set<ProjectWait>();
  for (const one of work) {
    const ref = one.task?.sliceRef ?? one.task?.planKey?.slice(0, -3);
    const rows = ref === undefined ? undefined : places.get(key(one.project.id, ref));
    if (!rows) continue;
    rows.push({ kind: "work", work: one });
    attachedWork.add(one.key);
  }
  for (const wait of waits) {
    const rows = places.get(key(wait.projectId, wait.sliceRef));
    if (!rows) continue;
    rows.push({ kind: "wait", wait });
    attachedWaits.add(wait);
  }
  return { summaries, places, attachedWork, attachedWaits };
}

export function SummaryPlans({ summaries, places }: Pick<ReturnType<typeof placeSummaryRows>, "summaries" | "places">) {
  const now = useNow();
  return summaries.map(({ project: { id, name }, plans, detail, label, source, readAt, status, detailNotice }) => (
    <section className="mt-5" key={id}>
      <h2 className="label">{name} plans</h2>
      <p className="mt-1 text-compact text-sub">
        {label}
        {source === null ? null : <> · Source <bdi>{source}</bdi></>}
        {readAt === null ? null : <> · Last read at {clockTime(readAt, now)}</>}
      </p>
      {PAGE.isReceiver && detailNotice && <p className="text-compact text-sub" role="status">{detailNotice}</p>}
      {status === "available" && plans.length === 0 ? <p className="mt-2 text-sm">No plans</p> : null}
      {plans.length === 0 ? null : (
        <ul className="mt-2 rounded-2xl border border-edge bg-surface">
          {plans.map(plan => {
            const excerpts = detail?.find(row => row.key === plan.key);
            return (
            <li key={plan.key} className="border-hair px-3.5 py-2.75 not-first:border-t">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"><b className="min-w-0 wrap-anywhere">{excerptTitle(excerpts?.title.text, plan.key)}</b><span className="text-sub">{plan.state}</span></p>
              <SummaryRows rows={places.get(key(id, plan.key))} />
              {plan.slices.length === 0 ? null : (
                <ul className="mt-1 border-l border-edge pl-3">
                  {plan.slices.map(slice => (
                    <li key={slice.id} className="py-1">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-compact">
                        <b className="min-w-0 wrap-anywhere">{slice.id} {excerpts?.slices.find(one => one.id === slice.id)?.title.text}</b>
                        <span className="text-sub">{slice.state}</span>
                        <CheckStatus project={id} slice={plan.key + "/" + slice.id} />
                      </p>
                      <SummaryRows rows={places.get(key(id, plan.key + "/" + slice.id))} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
            );
          })}
        </ul>
      )}
    </section>
  ));
}

function SummaryRows({ rows }: { rows: readonly Row[] | undefined }) {
  if (!rows?.length) return null;
  return <ul>{rows.map(row => row.kind === "wait" ? <MachineWaitRow key={row.wait.id} wait={row.wait} />
    : row.work.task?.quietSince == null ? <WorkRow key={row.work.key} work={row.work} />
      : <QuietCard key={row.work.key} work={row.work} />)}</ul>;
}

export function MachineWaitRow({ wait }: { wait: ProjectWait }) {
  return (
    <li className="border-hair px-3.5 py-2.75 text-sm not-first:border-t">
      <b>{wait.state === "ci" ? "Waiting for CI" : wait.state === "approval" ? "Waiting for approval" : "Waiting for a dependency"}</b>
      <p className="text-compact text-sub">{wait.project} · {wait.sliceRef} · <bdi>{wait.machine}</bdi></p>
      <CheckStatus project={wait.projectId} slice={wait.sliceRef} />
    </li>
  );
}
