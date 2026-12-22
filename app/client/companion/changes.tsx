import { useEffect, useState } from "react";
import { Link } from "react-router";

import { COMPANION_CHANGES, type Change, type ChangePage, changePage } from "../../shared/companion-changes.ts";
import { ask } from "../connection/index.ts";
import { linkTo } from "../frame/index.ts";
import { clockTime } from "../ui/index.ts";

const storageKey = (project: string) => "upshot.companion.position." + project;
function position(project: string) {
  try { return localStorage.getItem(storageKey(project)); } catch { return null; }
}
function storePosition(project: string, cursor: string) {
  try { localStorage.setItem(storageKey(project), cursor); } catch { /* Private storage can be disabled. */ }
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

export function SinceLastLook({ projects, now }: { projects: readonly { id: string; name: string }[]; now: number }) {
  const [opened, open] = useState(false);
  if (!projects.length) return null;
  return <section className="comp-card comp-pad comp-changes" aria-label="Since your last look">
    <details onToggle={event => { if (event.currentTarget.open) open(true); }}>
      <summary>Since your last look</summary>
      <p className="comp-small">Shared changes stay in receiver memory for up to 24 hours. Your place is saved on this device.</p>
      {opened ? projects.map(project => <ProjectChanges key={project.id} project={project} now={now} />) : null}
    </details>
  </section>;
}

function ProjectChanges({ project, now }: { project: { id: string; name: string }; now: number }) {
  const id = project.id;
  const [cursor, move] = useState(() => position(id));
  const [response, show] = useState<{ cursor: string | null; page: ChangePage | null }>();
  useEffect(() => {
    let read: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function stop() { read?.abort(); clearTimeout(timer); }
    async function refresh() {
      stop();
      if (document.hidden) { show(undefined); return; }
      const current = read = new AbortController();
      const page = await ask("POST", COMPANION_CHANGES, changePage.nullable(), { project: id, cursor }, current.signal, "optional")
        .catch(() => null);
      if (current.signal.aborted) return;
      show({ cursor, page });
      if (cursor === null && page) {
        storePosition(id, page.cursor);
        move(page.cursor);
      } else timer = setTimeout(() => { void refresh(); }, 10_000);
    }
    const wake = () => { void refresh(); };
    wake();
    document.addEventListener("visibilitychange", wake);
    return () => { stop(); document.removeEventListener("visibilitychange", wake); };
  }, [id, cursor]);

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
          {row.ref === null ? null : <Link className="comp-jump" to={linkTo("/slice", { project: id, slice: row.ref })}><bdi>{row.ref}</bdi></Link>}
        </li>)}</ol> : null}
        {page.cursor !== cursor ? <button className="comp-jump" type="button" onClick={() => {
          storePosition(id, page.cursor);
          move(page.cursor);
        }}>{page.more ? "Mark these seen and show more" : "Mark these changes seen"}</button> : null}
      </>}
  </div>;
}
