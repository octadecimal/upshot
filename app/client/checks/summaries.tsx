import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

import { CHECKS_PATH, type CheckSummary, checkSummaries } from "../../shared/checks.ts";
import { ask } from "../connection/index.ts";
import { useIsConnected } from "../data/index.ts";

const Summaries = createContext<ReadonlyMap<string, CheckSummary>>(new Map());
const key = (project: string, ref: string) => project + "/" + ref;

export function CheckSummaryProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const connected = useIsConnected();
  const active = enabled && connected;
  const [rows, show] = useState(empty);
  useEffect(() => {
    if (!active) return;
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      const answer = await ask("GET", CHECKS_PATH, checkSummaries, undefined, stop.signal, "optional").catch(() => []);
      if (stop.signal.aborted) return;
      show(new Map(answer.map(row => [key(row.project, row.ref), row])));
      timer = setTimeout(() => { void refresh(); }, 10_000);
    }
    void refresh();
    return () => { stop.abort(); clearTimeout(timer); show(empty); };
  }, [active]);
  return <Summaries value={active ? rows : empty}>{children}</Summaries>;
}

const empty: ReadonlyMap<string, CheckSummary> = new Map();

export function useProjectChecks(project: string) {
  return [...useContext(Summaries).values()].some(row => row.project === project);
}

export function CheckStatus({ project, slice }: { project: string; slice: string }) {
  const reading = useContext(Summaries).get(key(project, slice));
  if (!reading) return null;
  const { outcomes, incomplete, stale, source } = reading;
  const { failed = 0, pending = 0, passed = 0, cancelled = 0, skipped = 0, unknown = 0 } = outcomes ?? {};
  const tone = stale ? "text-sub" : failed ? "text-rose" : pending ? "text-sky"
    : passed && !incomplete && !cancelled && !unknown && !skipped ? "text-mint" : "text-sub";
  const state = failed ? `${String(failed)} failed` : pending ? `${String(pending)} pending` : cancelled ? `${String(cancelled)} cancelled`
    : unknown ? `${String(unknown)} unknown` : skipped ? `${String(skipped)} skipped` : passed ? `${String(passed)} passed`
    : outcomes === null ? "unavailable" : incomplete ? "unknown" : "no checks";
  const label = ["CI", state, stale ? "stale" : null, incomplete ? "partial" : null, source === "source" ? "source read" : null]
    .filter(part => part !== null).join(" · ");
  return <span className={`inline-flex max-w-full rounded border border-current/30 px-1 text-xs font-semibold wrap-anywhere ${tone}`}>{label}</span>;
}
