import { type ReactNode, useEffect, useState } from "react";

import { CHECKS_PATH, checkView, type CheckView, outcomes } from "../../shared/checks.ts";
import { ask } from "../connection/index.ts";
import { useIsConnected, useNow } from "../data/index.ts";
import { clockTime, shortDuration } from "../ui/index.ts";

export { CheckStatus, CheckSummaryProvider, useCheckRefs, useCheckSummaries } from "./summaries.tsx";

interface Selection { project: string; slice: string; children?: ReactNode }

export function SliceChecks({ project, slice, children }: Selection) {
  return useIsConnected() ? <Reading key={project + ":" + slice} project={project} slice={slice}>{children}</Reading> : null;
}

function Reading({ project, slice, children }: Selection) {
  const [view, show] = useState<CheckView>(null);
  const now = useNow();
  useEffect(() => {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      const next = await ask("POST", CHECKS_PATH, checkView, { project, ref: slice }, stop.signal, "optional").catch(() => null);
      if (stop.signal.aborted) return;
      show(next);
      timer = setTimeout(() => { void refresh(); }, 15_000);
    }
    void refresh();
    return () => { stop.abort(); clearTimeout(timer); };
  }, [project, slice]);
  if (!view) return children;
  const { result, repository, number } = view;
  const base = "https://github.com/" + repository;
  const pr = base + "/pull/" + String(number);
  const link = "text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center";
  return <section className="min-w-0 space-y-1 border-t border-hair pt-2 wrap-anywhere" aria-label="GitHub checks">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="label">Checks</h3>
      <a href={pr} className={link} target="_blank" rel="noopener noreferrer">{repository} #{number}</a>
    </div>
    {!result ? <p className="text-sub">Checks unavailable</p> : <>
      <p className="text-xs text-sub">{view.stale ? "Stale · " : ""}{result.incomplete ? "Incomplete · " : ""}
        {view.source === "source" ? "Source read" : "Read"} {clockTime(result.readAt, now)} · <code>{result.head.slice(0, 7)}</code></p>
      {!result.jobs.length ? <p>{result.incomplete ? "Check list incomplete" : "No checks reported"}</p> : <>
        <p>{outcomes.flatMap(state => {
          const count = result.jobs.filter(job => job.outcome === state).length;
          return count ? [String(count) + " " + state] : [];
        }).join(" · ")}</p>
        <details>
          <summary className="py-1 phone:min-h-11">All checks</summary>
          <ul className="space-y-1">{result.jobs.map(job => <li key={job.kind + String(job.id)}>
            <a className={link} target="_blank" rel="noopener noreferrer"
              href={job.kind === "check" ? base + "/runs/" + String(job.id) : pr + "/checks"}>{job.name}</a>
            {" · "}<span className={job.outcome === "failed" ? "text-rose" : "text-sub"}>{job.outcome}</span>
            {job.at === null ? "" : " · " + clockTime(job.at, now)}
            {job.duration === null ? "" : " · " + shortDuration(job.duration)}
          </li>)}</ul>
        </details>
      </>}
    </>}
  </section>;
}
