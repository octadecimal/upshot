import { isInside, type Phase, type SliceNode, type Span } from "../../shared/timeline/index.ts";
import { type ColorMode, PHASE_COLORS, PROVIDER_COLORS, UNKNOWN_COLOR } from "./colors.ts";
import { duration, phaseWord } from "./words.ts";

/** The shape of a bar, so that its color is never alone: stripes wait, an outline has no recorded task, and a low bar failed. */
export type Look = "solid" | "tinted" | "hatched" | "outlined" | "low";
export type Cap = "live" | "quiet" | null;

export interface Piece extends Span {
  phase: Phase;
  look: Look;
  color: string;
  cap: Cap;
  isFirst: boolean;
  isLast: boolean;
  /** When its phase began, which is earlier than `from` after a change of the model. */
  since: number;
}

/** The bars of a slice. By model, a phase has one for each provider that worked on it. */
export function piecesOf({ slice, segments }: Pick<SliceNode, "slice" | "segments">, mode: ColorMode, planColor: string): Piece[] {
  const isTinted = slice.state === "merged" && mode === "status";
  return segments.flatMap((segment, index): Piece[] => {
    const { phase, from, to } = segment;
    const isLast = index === segments.length - 1;
    const cap = !segment.isGrowing ? null : segment.isQuiet ? "quiet" : "live";
    const piece: Piece = { phase, from, to, since: from, cap, isFirst: index === 0, isLast, look: lookOf(phase, isTinted), color: PHASE_COLORS[phase] };
    if (phase === "waiting" || phase === "failed") return [piece];
    if (isTinted) return [{ ...piece, color: PHASE_COLORS.merged }];
    if (mode === "plan") return [{ ...piece, color: planColor }];
    if (mode === "status" || phase === "merged") return [piece];
    if (phase === "in-progress") return [{ ...piece, color: UNKNOWN_COLOR }];
    const parts: Piece[] = [];
    for (const run of segment.runs) {
      const color = PROVIDER_COLORS[run.provider];
      const last = parts.at(-1);
      if (last?.color === color) last.to = run.to;
      else parts.push({ ...piece, from: run.from, to: run.to, color });
    }
    return parts.map((part, place) => {
      const isEnd = place === parts.length - 1;
      return { ...part, isFirst: piece.isFirst && place === 0, isLast: isLast && isEnd, cap: isEnd ? cap : null };
    });
  });
}

/** The shape of a phase. Nobody works in a wait, and of some work no task is recorded. */
export function lookOf(phase: Phase, isTinted: boolean): Look {
  if (phase === "waiting") return "hatched";
  if (phase === "failed") return "low";
  if (phase === "in-progress") return "outlined";
  return isTinted || phase === "merged" ? "tinted" : "solid";
}

/** At which ends the window cuts a bar off, as words for a style. A bar that the window does not show is `outside`. */
export function cutOf(span: Span, window: Span, at: number): string {
  if (!isInside(span, window, at)) return "outside";
  return [...span.from < window.from ? ["start"] : [], ...Math.min(span.to, at) > window.to ? ["end"] : []].join(" ");
}

/** How wide a lane is: beside the names, or a phone's. */
export type Room = "wide" | "narrow";
/** The least part of the window that a bar needs for its words: the last bar, for its time alone, and another one. */
const ROOM_FOR = { wide: { last: 0.09, time: 0.09, phase: 0.12 }, narrow: { last: 0.42, time: 0.14, phase: 0.32 } } as const satisfies Record<Room, object>;

/** The words inside a bar, or nothing where they have no room. */
export function labelOf({ slice, segments }: Pick<SliceNode, "slice" | "segments">, { phase, from, to, since, isLast }: Piece, window: Span, at: number, room: Room = "wide"): string {
  const share = (Math.min(to, at, window.to) - Math.max(from, window.from)) / (window.to - window.from);
  const needed = ROOM_FOR[room];
  if (!isLast) return share < needed.phase ? "" : phaseWord(phase, null);
  if (share < needed.time) return "";
  const isWhole = share >= needed.last;
  if (slice.state === "merged") return isWhole ? `Merged${slice.mergePr === null ? "" : ` · PR #${String(slice.mergePr)}`}` : "";
  const took = duration(Math.min(to, at) - since);
  return isWhole ? `${phaseWord(phase, segments.at(-1)?.waitsFor ?? null)} · ${took}` : took;
}
