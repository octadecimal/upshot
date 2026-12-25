import { type ReactNode, useState } from "react";

import type { StartKind } from "../../shared/hub-threads.ts";
import { THREAD_SHAPE } from "./activity.tsx";
import { KIND_WORDS } from "./start-words.ts";
import type { StartsHandle } from "./starts-model.ts";

/** The place on the timeline where something new begins. */
export const RAIL_PLUS = "absolute -left-[2.03125rem] grid size-4.25 place-items-center rounded-full border border-dim bg-bg text-xs leading-none text-sub";
export const QUIET_LINK = "cursor-pointer underline decoration-edge-strong underline-offset-4 hover:text-ink";

/** Each kind has a shape of its own, so that color is never the only cue. */
export function KindMark({ kind, byArea = false }: { kind: StartKind; byArea?: boolean }) {
  const color = byArea ? "text-sub" : { idea: "text-amber", fix: "text-rose", question: "text-mint", build: "text-sky" }[kind];
  const shape = {
    idea: "size-2.25 rounded-full bg-current", fix: "size-2 rotate-45 rounded-[1.5px] bg-current", question: "size-2.25 rounded-full border-2 border-current bg-bg",
    build: "size-2.25 rounded-[2.5px] border-2 border-current bg-bg",
  }[kind];
  return <i aria-hidden="true" className={`block shrink-0 ${shape} ${color}`} />;
}

/** The mark of a thread on the timeline: its kind's when the Hub started it, and otherwise the speech bubble. */
export function ThreadMark({ kind, byArea }: { kind: StartKind | null; byArea: boolean }) {
  if (kind === null) return <i className={`${THREAD_SHAPE} ring-[3px] ring-bg ${byArea ? "bg-sub" : "bg-violet"}`} />;
  return <span className="rounded-full bg-bg p-[3px]"><KindMark byArea={byArea} kind={kind} /></span>;
}

export function KindWord({ kind }: { kind: StartKind }) {
  return <span className="shrink-0 text-2xs font-medium text-sub">{KIND_WORDS[kind]}</span>;
}

interface RemoveStartProps {
  starts: StartsHandle;
  press: string;
  /** Moves the focus on from the button, which goes away with the record. */
  focusNext: () => void;
  children?: ReactNode;
}

/** Removes the Hub's record of a start. It never touches the thread. */
export function RemoveStart({ starts, press, focusNext, children }: RemoveStartProps) {
  const [isRemoving, setRemoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const remove = async () => {
    setRemoving(true);
    const why = await starts.remove(press);
    setRemoving(false);
    setProblem(why);
    if (why === null) focusNext();
  };
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-2.5 pb-3 text-compact text-sub">
      {children === undefined ? null : <span className="max-w-[64ch]">{children}</span>}
      <button aria-disabled={isRemoving} className={QUIET_LINK} type="button" onClick={() => { if (!isRemoving) void remove(); }}>Remove</button>
      {problem === null ? null : <span className="text-rose" role="alert">{problem}</span>}
    </div>
  );
}
