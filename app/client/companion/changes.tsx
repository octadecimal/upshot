import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";

import { COMPANION_CHANGES, COMPANION_POSITION_PREFIX, type Change, type ChangePage, changePage, changeRead } from "../../shared/companion-changes.ts";
import { ask } from "../connection/index.ts";
import { linkTo } from "../frame/index.ts";
import { clockTime } from "../ui/index.ts";
import type { Names } from "./blockers.tsx";

const storageKey = (project: string) => COMPANION_POSITION_PREFIX + project;
function position(project: string) {
  try { return changeRead.shape.cursor.safeParse(localStorage.getItem(storageKey(project))).data ?? null; } catch { return null; }
}
function advancePosition(project: string, previous: string | null, cursor: string) {
  const stored = position(project);
  // A second tab may have advanced this device's position.
  if (stored !== null && stored !== previous) return stored;
  try { localStorage.setItem(storageKey(project), cursor); } catch { /* Private storage can be disabled. */ }
  return cursor;
}

function description(row: Change) {
  switch (row.kind) {
    case "request": return "New request";
    case "answered": return "Answered · Awaiting pickup";
    case "picked-up": return "Picked up";
    case "resumed": return "Work resumed";
    case "slice": return `${row.from} → ${row.to}`;
    case "checks": return row.state === "other" ? "Checks changed" : "Checks " + row.state;
  }
}

export function SinceLastLook({ projects, now }: { projects: Names; now: number }) {
  const [counts, show] = useState<ReadonlyMap<string, { count: number; more: boolean }>>(() => new Map());
  const update = useCallback((id: string, count: number, more: boolean) => {
    show(previous => {
      const previousCount = previous.get(id);
      return previousCount?.count === count && previousCount.more === more ? previous : new Map(previous).set(id, { count, more });
    });
  }, []);
  if (!projects.size) return null;
  const readings = [...projects.keys()].flatMap(id => counts.get(id) ?? []);
  const unread = readings.reduce((total, row) => total + row.count, 0);
  const more = readings.some(row => row.more);
  return <section className="comp-card comp-pad comp-changes" aria-label="Since your last look">
    <details>
      <summary>Since your last look{unread > 0 ? ` · ${String(unread)}${more ? "+" : ""}` : ""}</summary>
      <p className="comp-small">Shared changes stay in receiver memory for up to 24 hours. Your place is saved on this device.</p>
      {[...projects].map(([id, project]) => <ProjectChanges key={id} id={id} project={project} now={now} report={update} />)}
    </details>
  </section>;
}

function ProjectChanges({ id, project, now, report }: {
  id: string; project: { name: string; titles: ReadonlyMap<string, string> }; now: number;
  report: (id: string, count: number, more: boolean) => void;
}) {
  const [cursor, move] = useState(() => position(id));
  const [response, show] = useState<{ cursor: string | null; page: ChangePage | null }>();
  useEffect(() => {
    let read: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function stop() { read?.abort(); clearTimeout(timer); }
    async function refresh() {
      stop();
      if (document.hidden) { show(undefined); report(id, 0, false); return; }
      const current = read = new AbortController();
      const page = await ask("POST", COMPANION_CHANGES, changePage.nullable(), { project: id, cursor }, current.signal, "optional")
        .catch(() => null);
      if (current.signal.aborted) return;
      show({ cursor, page });
      report(id, page?.rows.length ?? 0, page?.more ?? false);
      if (cursor === null && page) {
        move(advancePosition(id, cursor, page.cursor));
      } else timer = setTimeout(() => { void refresh(); }, 10_000);
    }
    const wake = () => { void refresh(); };
    const sync = (event: StorageEvent) => { if (event.key === storageKey(id)) move(position(id)); };
    wake();
    document.addEventListener("visibilitychange", wake);
    addEventListener("storage", sync);
    return () => { stop(); document.removeEventListener("visibilitychange", wake); removeEventListener("storage", sync); };
  }, [id, cursor, report]);

  const page = response?.cursor === cursor ? response.page : undefined;
  return <div className="comp-reading mt-3">
    <h3><bdi>{project.name}</bdi></h3>
    {page === undefined ? <p className="comp-small">Checking for changes</p>
      : page === null ? <p className="comp-small">Changes are unavailable.</p> : <>
        {page.gap ? <p className="comp-small text-amber">Some changes are missing after a restart, a retention limit or a coverage gap.</p> : null}
        {page.partial ? <p className="comp-small text-amber">Some sources could not report changes.</p> : null}
        {page.rows.length === 0 && !page.gap && !page.partial ? <p className="comp-small">No changes since your last look.</p> : null}
        {page.rows.length > 0 ? <ol className="comp-divided">{page.rows.map((row, index) => <li key={index}>
          <p>{description(row)} · <span className="comp-small">{clockTime(row.at, now)}</span></p>
          {row.ref === null ? "action" in row ? <Link className="comp-jump" to={linkTo("/companion/needs-you", { project: id })}>Open project requests</Link> : null
            : <Link className="comp-jump" to={linkTo("/slice", { project: id, slice: row.ref })}><bdi>{project.titles.get(row.ref) ?? row.ref}</bdi></Link>}
        </li>)}</ol> : null}
        {page.cursor !== cursor ? <button className="comp-jump" type="button" onClick={() => {
          move(advancePosition(id, cursor, page.cursor));
        }}>{page.more ? "Mark these seen and show more" : "Mark these changes seen"}</button> : null}
      </>}
  </div>;
}
