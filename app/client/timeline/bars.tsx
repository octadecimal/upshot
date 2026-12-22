import type { CSSProperties } from "react";

import type { Task } from "../../shared/project.ts";
import { isInside, isRunning, isSession, phaseOf, previewLanes, type SliceNode, type Span, uniteSpans, workSpansOf } from "../../shared/timeline/index.ts";
import { type ColorMode, PHASE_COLORS, taskColor, UNKNOWN_COLOR } from "./colors.ts";
import { useMoving, usePlace } from "./moving.tsx";
import { cutOf, labelOf, type Piece, piecesOf, type Room } from "./pieces.ts";
import { hintOf } from "./words.ts";

/* What the lanes of the chart draw. It is all hidden from a screen reader, for which each row has the same in words. */

interface Colors {
  mode: ColorMode;
  planColor: string;
}

/** A slice's bars with its merge, or a few words where there is nothing to draw. */
export function SliceLane({ node, mode, planColor, room = "wide" }: { node: SliceNode; room?: Room } & Colors) {
  return (
    <div aria-hidden="true" className="tl-lane">
      {piecesOf(node, mode, planColor).map((piece) => <Bar key={piece.from} node={node} piece={piece} room={room} />)}
      {node.mergedAt === null ? null : <Diamond time={node.mergedAt} />}
      <LaneHint node={node} />
    </div>
  );
}

function Bar({ piece, node = null, room = "wide", size = null, lane }: { piece: Piece; node?: SliceNode | null; room?: Room; size?: "thin" | "mini" | null; lane?: CSSProperties }) {
  const { span } = usePlace();
  const cut = useMoving(({ window, at }) => cutOf(piece, window, at));
  if (cut === "outside") return null;
  // A bar that goes on after the window does not end at its edge, so its cap is not there either.
  const cap = cut.includes("end") ? null : piece.cap;
  return (
    <i
      className={`tl-bar tl-${piece.look} ${size === null ? "" : `tl-${size}`}`}
      data-cap={cap}
      data-cut={cut}
      data-ends={`${piece.isFirst ? "first" : ""} ${piece.isLast ? "last" : ""}`}
      data-phase={piece.phase}
      style={{ "--c": piece.color, ...span(piece), ...lane }}
    >
      {node === null ? null : <BarLabel node={node} piece={piece} room={room} />}
    </i>
  );
}

function BarLabel({ node, piece, room }: { node: SliceNode; piece: Piece; room: Room }) {
  const label = useMoving(({ window, at }) => labelOf(node, piece, window, at, room));
  return label === "" ? null : <b>{label}</b>;
}

function Diamond({ time }: { time: number }) {
  const { point } = usePlace();
  const isShown = useMoving(({ window }) => time >= window.from && time <= window.to);
  return isShown ? <i className="tl-diamond" style={point(time)} /> : null;
}

function LaneHint({ node }: { node: SliceNode }) {
  const side = useMoving(({ window, at }) => hintOf(node, window, at)?.side ?? null);
  const text = useMoving(({ window, at }) => hintOf(node, window, at)?.text ?? null);
  return side === null ? null : <span className="tl-hint" data-unknown={node.stage === "unknown"} data-side={side}>{text}</span>;
}

/** A closed plan: a thin lane for each slice that is active or merged in the window. */
export function PlanPreview({ slices, completedAt, mode, planColor }: { slices: readonly SliceNode[]; completedAt: number | null } & Colors) {
  // As text, so that a tick draws the lanes again only when others belong in the window.
  const refs = useMoving(({ window, at }) => previewLanes(slices, window, at).lanes.map(({ slice }) => slice.ref).join(" "));
  const lanes = refs.split(" ").flatMap((ref) => slices.find(({ slice }) => slice.ref === ref) ?? []);
  return (
    <div aria-hidden="true" className="tl-lane">
      {lanes.map((node, index) => piecesOf(node, mode, planColor).map((piece) => (
        <Bar key={`${node.slice.ref} ${String(piece.from)}`} lane={{ "--lane": index - (lanes.length - 1) / 2 }} piece={piece} size="mini" />
      )))}
      {completedAt === null ? null : <Diamond time={completedAt} />}
      {lanes.length === 0 && completedAt === null ? <span className="tl-hint" data-side="start">No activity in this window</span> : null}
    </div>
  );
}

/** An open plan: a hairline from the first to the last moment of the slices below it. */
export function PlanLine({ slices, completedAt, live = false }: { slices: readonly SliceNode[]; completedAt: number | null; live?: boolean }) {
  const segments = slices.flatMap((node) => node.segments);
  const spans = live ? uniteSpans(segments)
    : [{ from: Math.min(...segments.map(({ from }) => from)), to: Math.max(...segments.map(({ to }) => to)) }];
  return (
    <div aria-hidden="true" className="tl-lane">
      {spans.map(span => <Hairline key={span.from} span={span} />)}
      {completedAt === null ? null : <Diamond time={completedAt} />}
    </div>
  );
}

function Hairline({ span }: { span: Span }) {
  const { span: place } = usePlace();
  const isShown = useMoving(({ window, at }) => isInside(span, window, at));
  return isShown ? <i className="tl-bar tl-hairline" style={place(span)} /> : null;
}

/** One task as a thin bar. */
export function TaskLane({ task, mode, planColor }: { task: Task } & Colors) {
  const phase = phaseOf(task);
  const cap = !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
  const work = workSpansOf(task);
  return (
    <div aria-hidden="true" className="tl-lane">
      {work.map(span => <Bar key={span.from} piece={{ ...span, phase, cap: span.to === Infinity ? cap : null,
        color: taskColor(task, mode, planColor), look: phase === "failed" ? "low" : "solid", isFirst: true, isLast: true, since: span.from }} size="thin" />)}
      {task.recorded?.waits.map(wait => <Bar key={`wait-${String(wait.from)}`} size="thin" piece={{
        ...wait, phase: wait.state === "queued" ? "queued" : "waiting", cap: null,
        color: wait.state === "queued" ? PHASE_COLORS.queued : PHASE_COLORS.waiting,
        look: wait.state === "queued" ? "dashed" : "hatched", isFirst: true, isLast: true, since: wait.from,
      }} />)}
      {task.recorded?.points.filter(time => !work.some(span => span.from <= time && time <= span.to))
        .map(time => <Observation key={time} time={time} />)}
    </div>
  );
}

function Observation({ time }: { time: number }) {
  const { point } = usePlace();
  const isShown = useMoving(({ window, at }) => time >= window.from && time <= Math.min(window.to, at));
  return isShown ? <i className="tl-observation" style={point(time)} /> : null;
}

/** Sessions and tasks outside the plans, as small blocks in one lane. A task is lower than a session. */
export function BlipLane({ tasks, mode }: { tasks: readonly Task[]; mode: ColorMode }) {
  return <div aria-hidden="true" className="tl-lane">{tasks.map((task) => <Blip key={task.id} mode={mode} task={task} />)}</div>;
}

function Blip({ task, mode }: { task: Task; mode: ColorMode }) {
  return workSpansOf(task).map(span => <WorkBlip key={span.from} task={task} mode={mode} span={span} />);
}

function WorkBlip({ task, mode, span }: { task: Task; mode: ColorMode; span: { from: number; to: number } }) {
  const { span: place } = usePlace();
  const isShown = useMoving(({ window, at }) => isInside(span, window, at));
  if (!isShown) return null;
  const cap = span.to !== Infinity || !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
  return <i className="tl-bar tl-blip" data-cap={cap} data-kind={isSession(task) ? "session" : "task"} style={{ "--c": taskColor(task, mode, UNKNOWN_COLOR), ...place(span) }} />;
}

export function WaitLane({ from }: { from: number }) {
  return <div aria-hidden="true" className="tl-lane">
    <Bar piece={{ from, to: Infinity, phase: "waiting", cap: null, color: "var(--color-amber)", look: "hatched", isFirst: true, isLast: true, since: from }} size="thin" />
  </div>;
}
