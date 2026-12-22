import { hookstate, useHookstate } from "@hookstate/core";
import { type ReactNode, useEffect, useRef } from "react";

import { waitingOn } from "../../shared/timeline/index.ts";
import { useInbox } from "../data/index.ts";
import { useIsPhone } from "../frame/index.ts";
import { Button } from "../ui/index.ts";
import { ProgressBar } from "./marks.tsx";
import { SliceLink, SliceLinks, useChange } from "./place.tsx";
import { planProgress, sliceStatus, slicesOf } from "./slices.ts";
import type { View } from "./workspace.tsx";
import "./workspace.css";

const inspectorVisible = hookstate(true);

export function InspectorLayout({ children, detail, hasSelection }: {
  children: ReactNode; detail: ReactNode; hasSelection: boolean;
}) {
  const visibility = useHookstate(inspectorVisible);
  const visible = visibility.get();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLElement>(null);
  const toggled = useRef(false);
  const followedOverview = useRef(false);
  useEffect(() => {
    if (toggled.current) toggleRef.current?.focus();
    toggled.current = false;
  }, [visible]);
  useEffect(() => {
    if (!hasSelection || !followedOverview.current) return;
    followedOverview.current = false;
    const focus = requestAnimationFrame(() => { rail.current?.querySelector<HTMLElement>("article h2")?.focus(); });
    return () => { cancelAnimationFrame(focus); };
  }, [hasSelection]);
  const isPhone = useIsPhone();
  const change = useChange();
  if (isPhone || detail === null) return children;
  const toggle = <Button ref={toggleRef} aria-expanded={visible} tone="quiet" onClick={() => { toggled.current = true; visibility.set(!visible); }}>
    {visible ? "Hide inspector" : "Show inspector"}
  </Button>;
  return <div className="plan-workspace flex min-w-0 flex-col gap-2">
    {visible ? null : <div className="flex justify-end">{toggle}</div>}
    <div className={visible ? "grid grid-cols-[minmax(0,1fr)_268px] items-start" : "min-w-0"}>
      {children}
      {visible ? <aside ref={rail} aria-label="Slice details" className="sticky top-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-lg border border-edge bg-surface p-3 wrap-anywhere"
        onClickCapture={({ target }) => {
          if (target instanceof Element && target.closest("[data-overview-slice]") !== null) followedOverview.current = true;
        }}>
        <div className="mb-1.5 flex flex-wrap justify-end gap-1">
          {hasSelection ? <Button tone="quiet" onClick={() => { change({ slice: null, of: null }); toggleRef.current?.focus(); }}>Close slice</Button> : null}
          {toggle}
        </div>
        {detail}
      </aside> : null}
    </div>
  </div>;
}

export function PlanOverview({ views, shared = false }: {
  views: readonly Pick<View, "project" | "plan" | "knowsReadiness">[]; shared?: boolean;
}) {
  const inbox = useInbox()?.data ?? null;
  return <section className="space-y-3">
    <h2 className="text-base font-semibold">Plan overview</h2>
    {views.map(({ project, plan, knowsReadiness }) => {
      const slices = slicesOf(project, plan);
      const plans = planProgress(project).filter(row => plan === null || row.name === plan);
      const active = slices.filter(slice => slice.state === "in progress").map(slice => ({ slice }));
      const sharedWaits = Map.groupBy(project.sharing?.waits ?? [], wait => wait.sliceRef);
      const blocked = slices.flatMap(slice => {
        const action = waitingOn(inbox, project.id, slice)?.label;
        const waits = sharedWaits.get(slice.ref)?.map(({ state }) => state === "ci" ? "Waiting for CI"
          : state === "approval" ? "Waiting for approval" : "Waiting for a dependency") ?? [];
        const labels = [...new Set(action ? [action, ...waits] : waits)];
        if (!labels.length && knowsReadiness && sliceStatus(slice) === "blocked") labels.push("Blocked");
        return labels.length ? [{ slice, label: labels.join(" · ") }] : [];
      });
      return <SliceLinks key={project.id} owner={shared ? project.id : undefined} shown={null}>
        <section className="space-y-2 border-t border-hair pt-2">
          {plan === null ? <h3 className="label">{project.name}</h3> : null}
          <OverviewGroup title="Blocked or waiting" entries={blocked} />
          <OverviewGroup title="In progress" entries={active} />
          <ul className="space-y-1">
            {plans.map(({ name, title, merged, total }) => <li key={name}>
              <p className="flex flex-wrap items-center justify-between gap-x-2"><b>{title}</b><span className="text-sub">{merged}/{total} merged</span></p>
              <ProgressBar done={merged} total={total} className="w-full" />
            </li>)}
          </ul>
          {knowsReadiness ? null : <p className="text-sub">Readiness unavailable</p>}
        </section>
      </SliceLinks>;
    })}
  </section>;
}

function OverviewGroup({ title, entries }: { title: string; entries: { slice: View["project"]["slices"][number]; label?: string }[] }) {
  if (entries.length === 0) return null;
  return <div className="space-y-1">
    <h3 className="label">{title} · {entries.length}</h3>
    <ul className="space-y-1">
      {entries.map(({ slice, label }) => <li key={slice.ref}>
        <SliceLink className="block rounded border border-edge px-2 py-1 hover:bg-hover" data-overview-slice="" data-slice={undefined} slice={slice.ref}>
          <span className="block font-mono text-xs text-dim">{slice.ref}</span>
          {slice.title === slice.ref ? null : <strong>{slice.title}</strong>}
          {label === undefined ? null : <span className="block text-xs text-amber">{label}</span>}
        </SliceLink>
      </li>)}
    </ul>
  </div>;
}
