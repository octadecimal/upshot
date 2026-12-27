import { Link } from "react-router";

import { useProjectLink } from "../frame/index.ts";
import { shownZone } from "../zone/index.ts";
import { alreadyHere, type Known } from "./already-here.ts";

interface AlreadyHereProps {
  projectId: string;
  text: string;
  known: readonly Known[];
  /** Opens a thread's row. */
  onThread: (key: string) => void;
}

/** What the project already has that the text may be about. It only points there, and Enter still starts a thread. */
export function AlreadyHere({ projectId, text, known, onThread }: AlreadyHereProps) {
  const projectLink = useProjectLink();
  const found = alreadyHere(text, known);
  if (found.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span id="hub-already-here">Already here:</span>
      <ul aria-labelledby="hub-already-here" className="contents">
        {found.map(({ kind, key, title, time }) => (
          <li key={`${kind}:${key}`} className="min-w-0">
            <Link
              className="inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-full border border-edge px-2.5 text-xs text-ink hover:bg-hover"
              // The address drops the filters, which could hide what this points to.
              to={projectLink("/hub", { project: projectId, plan: kind === "plan" ? key : null })}
              onClick={kind === "thread" ? () => { onThread(key); } : undefined}
            >
              <i aria-hidden="true" className={`block shrink-0 size-2.25 ${kind === "plan" ? "rounded-[2.5px] bg-sky" : "rounded-full rounded-bl-none bg-violet"}`} />
              <span className="sr-only">{kind === "plan" ? "Plan:" : "Thread:"}</span>
              <bdi className="min-w-0 wrap-anywhere">{title}</bdi>
              {time === null ? null : <small className="shrink-0 text-dim">{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: shownZone() }).format(new Date(time))}</small>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
