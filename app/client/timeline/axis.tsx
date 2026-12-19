import { type RefObject, useEffect, useMemo, useState } from "react";

import { cluster, concurrencyIn, type Mark, type Milestone, milestonesIn, type Span, ticksIn } from "../../shared/timeline/index.ts";
import { useMoment, useMomentNow, usePlace } from "./moving.tsx";
import { nameIn, type Selection } from "./selection.ts";
import { axisWords, clock, milestoneWords, offsetIn, type Zone } from "./words.ts";
import { columnOf, timeUnder } from "./zoom.ts";

const HEIGHT = 44;

/** How many tasks run now, and how many ran at once through the window. */
export function Navigator({ work, count, isComplete }: { work: readonly Span[]; count: number; isComplete: boolean }) {
  const { window, at } = useMoment();
  const { counts, peak } = concurrencyIn(work, window, at);
  const top = Math.max(peak, 4) + 0.6;
  const y = (value: number) => HEIGHT - value / top * HEIGHT;
  // The chart ends with what is known, and not at the edge of the window.
  const known = Math.max(0, Math.min(1, (Math.min(window.to, at) - window.from) / (window.to - window.from)) * 100);
  const x = (step: number) => step / counts.length * known;
  const line = counts.map((value, step) => `${step === 0 ? "M0 " : "V"}${y(value).toFixed(2)}H${x(step + 1).toFixed(3)}`).join("");
  return (
    <div className="tl-grid items-end pt-0.5">
      <p className="flex items-center gap-2 pb-1.5">
        <b className="font-mono text-[1.375rem]/none font-semibold tracking-tight">{count}{isComplete ? "" : "+"}</b>
        <span className="text-2xs/tight text-sub">
          <span className="block">{isComplete ? "running now" : "running now at least, because not everything could be read"}</span>
          <span className="block font-semibold text-sky">peak {peak} in window</span>
        </span>
      </p>
      <div className="relative h-11 select-none" data-track="">
        <svg aria-label={`Work side by side: up to ${String(peak)} at once in this window`} className="absolute inset-0 size-full" preserveAspectRatio="none" role="img" viewBox={`0 0 100 ${String(HEIGHT)}`}>
          {[2, 4, 6, 8].filter((value) => value < top).map((value) => <line key={value} className="tl-level" x1="0" x2="100" y1={y(value)} y2={y(value)} />)}
          <path className="tl-area" d={`${line}V${String(HEIGHT)}H0Z`} />
          <path className="tl-line" d={line} />
        </svg>
        <span aria-hidden="true" className="tl-drag" />
      </div>
    </div>
  );
}

/** How close to the Now mark a label may stand, as a part of the window. */
const ROOM_FOR_NOW = 0.06;

/** The times above the rows, with the Now mark and the milestones. */
export function Axis({ milestones, plan, zone, selected, children }: {
  milestones: readonly Milestone[];
  plan: string | null;
  zone: Zone;
  selected: Selection | null;
  /** What stands at the start of the line, above the names. */
  children: React.ReactNode;
}) {
  const { window, now } = useMoment();
  const place = usePlace();
  const length = window.to - window.from;
  const ticks = ticksIn(window, offsetIn(zone));
  const step = (ticks[1]?.time ?? window.to) - (ticks[0]?.time ?? window.from);
  const marks = cluster(milestonesIn(milestones, window, plan), window);
  const isNowInside = now >= window.from && now <= window.to;
  return (
    <div className="tl-grid tl-axis">
      <div className="flex items-center gap-1">{children}</div>
      <div className="relative h-full select-none" data-axis="" data-column="" data-track="" title="Drag to zoom">
        <div aria-hidden="true" className="absolute inset-0 overflow-x-clip font-mono text-2xs text-dim">
          {ticks.filter(({ time }) => !isNowInside || Math.abs(time - now) > length * ROOM_FOR_NOW).map((tick) => (
            <span key={tick.time} className="tl-tick" style={place.point(tick.time)}>{axisWords(tick, step, zone)}</span>
          ))}
        </div>
        {isNowInside ? <span className="tl-now-mark"><span className="sr-only">Now: </span>{clock(now, zone)}</span> : null}
        {marks.length === 0 ? null : (
          <ul aria-label="Milestones">
            {marks.map((mark) => <li key={mark.primary.id} className="contents"><PinButton isSelected={mark.items.some(({ id }) => id === nameIn(selected, "milestone"))} mark={mark} zone={zone} /></li>)}
          </ul>
        )}
        <span aria-hidden="true" className="tl-drag" />
      </div>
      <div className="label text-right">Progress</div>
    </div>
  );
}

/** Each kind of milestone has its own shape. */
const PINS: Readonly<Record<Milestone["kind"], { color: string; shape: React.ReactNode }>> = {
  "pr-opened": { color: "text-sky", shape: <><circle cx="6" cy="6" fill="none" r="4" stroke="currentColor" strokeWidth="1.8" /><circle cx="6" cy="6" fill="currentColor" r="1.4" /></> },
  "ci-green": { color: "text-mint", shape: <><circle cx="6" cy="6" fill="currentColor" r="5" /><path className="stroke-bg" d="M3.5 6.1 5.2 7.8 8.6 4.3" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></> },
  "pr-merged": { color: "text-merged", shape: <path d="M6 1l5 5-5 5-5-5z" fill="currentColor" /> },
  "plan-finished": { color: "text-merged", shape: <path d="M2.8 10.5v-9l7.8 2.6-7.8 2.7" fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4" /> },
};

function PinButton({ mark, zone, isSelected }: { mark: Mark; zone: Zone; isSelected: boolean }) {
  const place = usePlace();
  const { primary, items, time } = mark;
  const { color, shape } = PINS[primary.kind];
  const words = milestoneWords(mark, zone);
  const item: Selection = `milestone:${primary.id}`;
  return (
    <button aria-label={words} aria-pressed={isSelected} className={`tl-pin ${color}`} data-pin="" data-select={item} style={place.point(time)} title={words} type="button">
      <svg aria-hidden="true" className="size-3" viewBox="0 0 12 12">{shape}</svg>
      {items.length === 1 ? null : <span className="font-mono text-2xs font-semibold text-ink">{items.length}</span>}
    </button>
  );
}

/** The lines behind every row: the ticks, the time after now, Now, and where the pointer is. */
export function GridLayer({ zone, panel }: { zone: Zone; panel: RefObject<HTMLElement | null> }) {
  const { window } = useMoment();
  const place = usePlace();
  const ticks = useMemo(() => ticksIn(window, offsetIn(zone)), [window, zone]);
  return (
    <div aria-hidden="true" className="tl-grid tl-layer">
      <div className="tl-layer-column">
        {ticks.map(({ time }) => <i key={time} className="tl-grid-line" style={place.point(time)} />)}
        <i className="tl-future" />
        <i className="tl-now-line" />
        <span className="tl-drag" />
        <Crosshair panel={panel} zone={zone} />
      </div>
    </div>
  );
}

/** Closer to the end of the window than this, as a part of it, the pointer's time stands before its line. */
const ROOM_FOR_TIME = 0.12;

/** How much of the rows the head covers after scrolling, so that the pointer's time can stand below it. */
function hiddenBy(panel: HTMLElement): number {
  const [head, rows] = [panel.querySelector(".tl-head"), panel.querySelector("[data-rows]")].map((part) => part?.getBoundingClientRect());
  return head === undefined || rows === undefined ? 0 : Math.max(0, head.bottom - rows.top);
}

/** Follows the pointer over the rows and says its time. It takes no presses, so a row below it can be pressed. */
function Crosshair({ zone, panel }: { zone: Zone; panel: RefObject<HTMLElement | null> }) {
  const momentNow = useMomentNow();
  const place = usePlace();
  const [pointer, setPointer] = useState<{ time: number; top: number } | null>(null);
  useEffect(() => {
    const root = panel.current;
    if (root === null) return undefined;
    const stop = new AbortController();
    root.addEventListener("pointermove", ({ clientX, target, pointerType }) => {
      const column = columnOf(root);
      const isOver = column !== null && clientX >= column.left && clientX <= column.right && target instanceof Element && target.closest("[data-rows]") !== null;
      setPointer(isOver && pointerType !== "touch" ? { time: timeUnder(clientX, column, momentNow()), top: hiddenBy(root) } : null);
    }, { signal: stop.signal });
    root.addEventListener("pointerleave", () => { setPointer(null); }, { signal: stop.signal });
    return () => { stop.abort(); };
  }, [panel, momentNow]);
  if (pointer === null) return null;
  const { time, top } = pointer;
  const { from, to } = momentNow().window;
  return <i className="tl-cross" data-side={time > to - (to - from) * ROOM_FOR_TIME ? "end" : "start"} style={place.point(time)}><b style={{ marginTop: `${String(top)}px` }}>{clock(time, zone, true)}</b></i>;
}
