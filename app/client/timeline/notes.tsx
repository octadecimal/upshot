import type { ProjectSection } from "../../shared/project.ts";
import type { Stale } from "../../shared/sections.ts";
import { useNow } from "../data/index.ts";
import { clockTime, ErrorState } from "../ui/index.ts";

/* What a screen says about a project that it could not read, or not in time. */

const REASONS = { timeout: "reading it takes too long", crash: "reading it stopped", error: "reading it failed" } as const satisfies Record<NonNullable<Stale>["reason"], string>;

export function StaleLine({ name, stale }: { name: string; stale: NonNullable<Stale> }) {
  const now = useNow();
  return <p className="mb-2 text-xs text-amber phone:text-compact" role="status">{name} has been out of date since {clockTime(Date.parse(stale.since), now)}, because {REASONS[stale.reason]}.</p>;
}

export function Unreadable({ project: { name, reason } }: { project: Extract<ProjectSection, { state: "unavailable" }> }) {
  return (
    <ErrorState title={`${name} could not be read`}>
      {reason === "no-answer" ? "Reading it took too long." : "Its files are not in a form that the dashboard knows."} The dashboard tries again by itself, and nothing was changed.
    </ErrorState>
  );
}
