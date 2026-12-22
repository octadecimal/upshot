import type { ReactNode } from "react";

import type { Range } from "../../shared/timeline/index.ts";
import { useIsConnected } from "../data/index.ts";
import { Choice, IconButton, iconButtonClass, LiveDot } from "../ui/index.ts";
import type { LegendEntry } from "./legend.ts";
import { useMoving } from "./moving.tsx";
import type { ViewChoice } from "./view.ts";
import { windowWords, type Zone } from "./words.ts";

const RANGES = [{ value: "30m", label: "30m" }, { value: "2h", label: "2h" }, { value: "6h", label: "6h" }, { value: "24h", label: "24h" }] as const satisfies readonly { value: Range; label: string }[];
const ZONES = [{ value: "local", label: "Local" }, { value: "utc", label: "UTC" }] as const;
const LAYOUTS = [{ value: "plans", label: "By plan" }, { value: "flat", label: "Flat" }] as const;
const COLORS = [{ value: "status", label: "Status" }, { value: "model", label: "Model" }, { value: "plan", label: "Plan" }] as const;

export interface ToolbarProps {
  view: ViewChoice;
  onChange: (changes: Partial<ViewChoice>) => void;
  onPan: (direction: -1 | 1) => void;
  /** How many merged slices there are, or `null` in a project without plans. */
  merged: number | null;
  legend: readonly LegendEntry[];
  /** Why the window is not what its range says. */
  notice: string | null;
  hasInspector: boolean;
  sharedRanges?: "with-72h" | "recent" | undefined;
  onInspector: (isShown: boolean) => void;
}

/** What decides about time stands on the left, and what decides about the rows on the right. */
export function Toolbar({ view, onChange, onPan, merged, legend, notice, hasInspector, onInspector, sharedRanges }: ToolbarProps) {
  const { range, custom, zone, layout, color, showsMerged } = view;
  const isLive = custom === null;
  const ranges = sharedRanges === "recent" ? RANGES : [...RANGES, sharedRanges === "with-72h"
    ? { value: "72h" as const, label: "72h" } : { value: "all" as const, label: "All" }];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-2">
        <Choice label="Range of time" options={ranges} value={range} onChange={(value) => { onChange({ range: value, custom: null }); }} />
        <div className="flex items-center gap-0.5">
          <IconButton icon="back" label="Earlier" onClick={() => { onPan(-1); }} />
          <Readout zone={zone} />
          {/* It keeps the focus when it reaches now, where it can do nothing more. */}
          <IconButton aria-disabled={isLive} className="aria-disabled:opacity-40" icon="forward" label="Later" onClick={() => { if (!isLive) onPan(1); }} />
        </div>
        <Choice label="Time zone" options={ZONES} value={zone} onChange={(value) => { onChange({ zone: value }); }} />
        <LivePill isLive={isLive} onPress={() => { onChange({ custom: null }); }} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {merged === null ? null : <Choice label="Order" options={LAYOUTS} value={layout} onChange={(value) => { onChange({ layout: value }); }} />}
          {merged === null ? null : <MergedToggle isPressed={showsMerged} onPress={() => { onChange({ showsMerged: !showsMerged }); }}>{merged}</MergedToggle>}
          <button
            aria-label="Inspector"
            aria-pressed={hasInspector}
            className={`${iconButtonClass} border border-edge aria-pressed:border-mint/30 aria-pressed:bg-mint/10 aria-pressed:text-mint`}
            title={hasInspector ? "Hide the inspector" : "Show the inspector"}
            type="button"
            onClick={() => { onInspector(!hasInspector); }}
          >
            <svg aria-hidden="true" className="size-4 fill-none stroke-current stroke-[1.6]" viewBox="0 0 16 16"><rect height="11" rx="2" width="12" x="2" y="2.5" /><path d="M10 2.5v11" /></svg>
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 pb-2 text-2xs text-sub">
        <span aria-hidden="true" className="label">Color</span>
        <Choice label="Color" options={merged === null ? COLORS.slice(0, 2) : COLORS} value={color} onChange={(value) => { onChange({ color: value }); }} />
        <Legend entries={legend} />
      </div>
      {notice === null ? null : <p className="px-3 pb-2 text-2xs text-sub">{notice}</p>}
    </>
  );
}

export function Legend({ entries }: { entries: readonly LegendEntry[] }) {
  return (
    <ul aria-label="Legend" className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
      {entries.map(({ name, color, look }) => (
        <li key={`${look} ${name}`} className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="tl-swatch" data-look={look} style={{ "--c": color }} />
          <span className="max-w-44 truncate">{name}</span>
        </li>
      ))}
    </ul>
  );
}

/** Shows or hides what merged. `children` says how much that is. */
export function MergedToggle({ isPressed, onPress, children }: { isPressed: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button
      aria-pressed={isPressed}
      className="group inline-flex min-h-7.5 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-sub hover:border-edge-strong hover:text-ink
        aria-pressed:border-merged/40 aria-pressed:bg-merged/12 aria-pressed:text-merged phone:min-h-12 phone:rounded-xl phone:bg-surface phone:text-sm phone:font-medium"
      type="button"
      onClick={onPress}
    >
      <span aria-hidden="true" className="size-2 flex-none rotate-45 rounded-[1.5px] border-[1.5px] border-merged group-aria-pressed:bg-merged" />
      Merged <span className="font-mono text-2xs font-semibold phone:text-xs">{children}</span>
    </button>
  );
}

function Readout({ zone }: { zone: Zone }) {
  const words = useMoving(({ window, now }) => windowWords(window, now, zone));
  const isLive = useMoving(({ window }) => window.isLive);
  return (
    <>
      <span className="px-1 font-mono text-xs" data-readout="">{words}</span>
      {/* Only a window that the person chose is read aloud. A live one changes by itself. */}
      <span className="sr-only" role="status">{isLive ? "" : words}</span>
    </>
  );
}

function LivePill({ isLive, onPress }: { isLive: boolean; onPress: () => void }) {
  const isConnected = useIsConnected();
  const tone = !isConnected ? "border-edge bg-panel text-sub" : isLive ? "border-mint/30 bg-mint/10 text-mint" : "border-edge text-sub hover:text-ink";
  return (
    <button
      aria-pressed={isLive}
      className={`inline-flex min-h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${tone}`}
      title={isConnected ? "Follow now" : "The bars stopped at the last update"}
      type="button"
      onClick={onPress}
    >
      <LiveDot isLive={isLive && isConnected} />
      {isConnected ? "Live" : "Paused"}
    </button>
  );
}

/** The two buttons that open and close every row. */
export function OpenAll({ onOpen, children }: { onOpen: (isOpen: boolean) => void; children: ReactNode }) {
  const look = "inline-grid size-5.5 place-items-center rounded-md text-sub hover:bg-hover hover:text-ink";
  return (
    <>
      <span className="label">{children}</span>
      <button aria-label="Open all rows" className={look} title="Open all rows" type="button" onClick={() => { onOpen(true); }}>
        <svg aria-hidden="true" className="size-3.5 fill-none stroke-current stroke-[1.6]" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 14 14"><path d="M4 5.5 7 2.5l3 3M4 8.5l3 3 3-3" /></svg>
      </button>
      <button aria-label="Close all rows" className={look} title="Close all rows" type="button" onClick={() => { onOpen(false); }}>
        <svg aria-hidden="true" className="size-3.5 fill-none stroke-current stroke-[1.6]" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 14 14"><path d="M4 2.5l3 3 3-3M4 11.5l3-3 3 3" /></svg>
      </button>
    </>
  );
}
