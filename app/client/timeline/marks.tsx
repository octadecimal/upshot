import type { SliceNode, SliceStage } from "../../shared/timeline/index.ts";
import { StageMark } from "../ui/index.ts";
import { PHASE_COLORS, UNKNOWN_COLOR } from "./colors.ts";
import { stageWord } from "./words.ts";

export const STAGE_COLORS: Readonly<Record<SliceStage, string>> = { ...PHASE_COLORS, unknown: UNKNOWN_COLOR, "not-started": UNKNOWN_COLOR, closed: UNKNOWN_COLOR };

/** A small square for each slice in the plan's order. It fills as the slice advances, so its color is not alone. */
export function Pips({ slices }: { slices: readonly SliceNode[] }) {
  return (
    <span aria-hidden="true" className="flex flex-wrap justify-end gap-[2.5px]">
      {slices.map((node) => <i key={node.slice.ref} className="tl-pip" data-stage={node.stage} style={{ "--c": STAGE_COLORS[node.stage] }} title={`${node.slice.id}: ${stageWord(node)}`} />)}
    </span>
  );
}

/** A circle that fills as the slice advances. The word at the end of the row says the same. */
export function Ring({ stage }: { stage: SliceStage }) {
  const isShared = stage !== "failed" && stage !== "closed";
  return (
    <span aria-hidden="true" className="inline-flex flex-none" data-ring={stage} style={{ "--c": STAGE_COLORS[stage] }}>
      {isShared ? <StageMark stage={stage} /> : <i className="size-3.25 rounded-full border-[1.5px]" style={{ borderColor: STAGE_COLORS[stage] }} />}
    </span>
  );
}
