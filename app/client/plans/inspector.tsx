import { type ReactNode, useEffect, useRef, useState } from "react";

import { useIsPhone } from "../frame/index.ts";
import { Button } from "../ui/index.ts";
import { ProgressBar } from "./marks.tsx";
import { SliceLink, SliceLinks, useChange } from "./place.tsx";
import { planProgress, sliceStatus, slicesOf } from "./slices.ts";
import type { View } from "./workspace.tsx";
import "./workspace.css";

export function InspectorLayout({ children, detail, hasSelection }: {
  children: ReactNode; detail: ReactNode; hasSelection: boolean;
}) {
  const [visible, setVisible] = useState(true);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  useEffect(() => {
    if (toggled.current) toggleRef.current?.focus();
    toggled.current = false;
  }, [visible]);
  const isPhone = useIsPhone();
  const change = useChange();
  if (isPhone || detail === null) return children;
  const toggle = <Button ref={toggleRef} aria-expanded={visible} tone="quiet" onClick={() => { toggled.current = true; setVisible(!visible); }}>
    {visible ? "Hide inspector" : "Show inspector"}
  </Button>;
  return <div className="plan-workspace flex min-w-0 flex-col gap-2">
    {visible ? null : <div className="flex justify-end">{toggle}</div>}
    <div className={visible ? "grid grid-cols-[minmax(0,1fr)_268px] items-start" : "min-w-0"}>
      {children}
      {visible ? <aside aria-label="Slice details" className="sticky top-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-lg border border-edge bg-surface p-3 wrap-anywhere">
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
  return <section className="space-y-3">
    <h2 className="text-base font-semibold">Plan overview</h2>
    {views.map(({ project, plan, knowsReadiness }) => {
      const slices = slicesOf(project, plan);
      const plans = planProgress(project).filter(row => plan === null || row.name === plan);
      const active = slices.filter(slice => slice.state === "in progress");
      const blocked = slices.filter(slice => (knowsReadiness && sliceStatus(slice) === "blocked")
        || project.sharing?.waits.some(wait => wait.sliceRef === slice.ref));
      return <SliceLinks key={project.id} owner={shared ? project.id : undefined} shown={null}>
        <section className="space-y-2 border-t border-hair pt-2">
          {plan === null ? <h3 className="label">{project.name}</h3> : null}
          <ul className="space-y-1">
            {plans.map(({ name, title, merged, total }) => <li key={name}>
              <p className="flex flex-wrap items-center justify-between gap-x-2"><b>{title}</b><span className="text-sub">{merged}/{total} merged</span></p>
              <ProgressBar done={merged} total={total} className="w-full" />
            </li>)}
          </ul>
          <OverviewGroup title="In progress" slices={active} />
          <OverviewGroup title="Blocked or waiting" slices={blocked} />
          {knowsReadiness ? null : <p className="text-sub">Readiness unavailable</p>}
        </section>
      </SliceLinks>;
    })}
  </section>;
}

function OverviewGroup({ title, slices }: { title: string; slices: View["project"]["slices"] }) {
  if (slices.length === 0) return null;
  return <div className="space-y-1">
    <h3 className="label">{title} · {slices.length}</h3>
    <ul className="space-y-1">
      {slices.map(slice => <li key={slice.ref}>
        <SliceLink className="block rounded border border-edge px-2 py-1 hover:bg-hover" data-slice={undefined} slice={slice.ref}>
          <span className="block font-mono text-xs text-dim">{slice.ref}</span>
          {slice.title === slice.ref ? null : <strong>{slice.title}</strong>}
        </SliceLink>
      </li>)}
    </ul>
  </div>;
}
