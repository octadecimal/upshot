import { Link } from "react-router";

import { StageMark } from "../ui/index.ts";
import { capital } from "./outline.ts";
import { commentsAt, headingLink, stageOf, type View } from "./view.ts";

/** The plan's sections and slices, each with the number of comments in it that are not finished. */
export function Contents({ view, replace = false }: { view: View; replace?: boolean }) {
  const counts = openComments(view);
  return (
    <ul className="flex flex-col gap-0.5 phone:gap-0 phone:overflow-hidden phone:rounded-xl phone:border phone:border-edge phone:bg-surface">
      {view.outline.entries.map(({ id, anchor, slice, title, isInside }) => {
        const count = counts.get(id) ?? 0;
        return (
          <li key={id} className="phone:not-last:border-b phone:not-last:border-hair">
            <Link
              preventScrollReset
              className={`flex min-h-8 items-center gap-2 rounded-lg px-2 py-1 text-sub hover:bg-hover hover:text-ink phone:min-h-12 phone:rounded-none phone:px-4 phone:py-2.5 phone:text-[0.9375rem] phone:text-ink ${isInside && slice === null ? "pl-5 phone:pl-8" : ""}`}
              replace={replace}
              to={headingLink(view, anchor)}
            >
              {slice === null ? null : <StageMark stage={stageOf(view, slice)} />}
              <span className="min-w-0 flex-1 truncate phone:whitespace-normal">{title}{slice === null ? null : <span className="hidden text-compact text-sub phone:block">{view.questions.get(slice.ref)?.label ?? capital(slice.state)}</span>}</span>
              {count === 0 ? null : <b className="font-mono text-xs text-amber"><span className="sr-only">, open comments: </span>{count}</b>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Counts up to the next entry, so that a comment deep in a section shows at that section. */
function openComments(view: View): Map<string, number> {
  const counts = new Map<string, number>();
  const ids = new Map(view.outline.entries.map(({ anchor, id }) => [anchor, id]));
  let entry: string | null = null;
  for (const [id, block] of view.outline.ids) {
    if (block.type === "heading") entry = ids.get(block.anchor) ?? entry;
    if (entry === null) continue;
    const open = commentsAt(view, id).filter(({ state }) => state === "waiting" || state === "picked-up").length;
    counts.set(entry, (counts.get(entry) ?? 0) + open);
  }
  return counts;
}
