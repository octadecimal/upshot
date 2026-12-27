import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { useCheckRefs } from "../checks/index.tsx";
import { dependencyArea } from "../../shared/project-entry.ts";
import { projectIn } from "../../shared/repository-projects.ts";
import { areaName, useProjectArea } from "../frame/index.ts";
import type { Slice } from "../../shared/project.ts";
import { isVerifiedChild, useActivityNow } from "../data/index.ts";
import { Button, EmptyState, Icon, Notice } from "../ui/index.ts";
import { SliceBadges } from "./evidence.tsx";
import { type DependencyGraph, dependencyChain, dependencyGraph, type Edge, nextInGraph } from "./graph.ts";
import { plural, StatusTag } from "./marks.tsx";
import { List } from "./list.tsx";
import { SliceLink, useChange, useSelectedSlice } from "./place.tsx";
import { filterSlices, planProgress, searchOf, slicesOf } from "./slices.ts";
import { type View, Workspace } from "./workspace.tsx";

/** Which slices wait on which. */
export function GraphScreen() {
  return <Workspace shownIn={shownInGraph} title="Graph">{view => view.hasPlanDetails ? <Graph {...view} /> : <>
    {view.detailLoading ? null : <Notice icon="document" level={2} title="Dependency edges are unavailable">Read the dependency graph on the source PC.</Notice>}
    <List {...view} />
  </>}</Workspace>;
}

function shownInGraph(view: View): Slice[] {
  if (!view.hasPlanDetails) return filterSlices(view.project, view).slices;
  const { columns, independent } = dependencyGraph(view.project, view);
  const refs = new Set([...columns.flat(), ...independent]);
  return slicesOf(view.project, view.plan).filter(({ ref }) => refs.has(ref));
}

/** How a slice stands to the one that the person chose, or to the search. */
type Relation = "chosen" | "before" | "after" | "match" | "apart" | null;

function Graph(view: View) {
  const { project, plan, showsMerged, query } = view;
  const chosen = useSelectedSlice();
  const change = useChange();
  const graph = dependencyGraph(project, view);
  const { columns, independent, edges, hiddenPlans } = graph;
  const slices = new Map(project.slices.map((slice) => [slice.ref, slice]));
  const refs = [...columns.flat(), ...independent];
  const repository = view.repository ?? project;
  const cycles = repository.projects?.length
    ? dependencyGraph(repository, { plan: null, showsMerged: true }).cycles.filter(cycle => cycle.some(ref => refs.includes(ref)))
    : graph.cycles;
  if (refs.length === 0) {
    return (
      <EmptyState action={<Button onClick={() => { change({ show: "merged" }); }}>Include merged</Button>} icon="check" title="No plan is under way">
        Every plan of this project is finished.
      </EmptyState>
    );
  }
  const isSearching = query.trim() !== "";
  const found = new Set(project.slices.filter(searchOf(project, query)).map(({ ref }) => ref));
  const matches = refs.filter((ref) => found.has(ref)).length;
  // A chosen slice without a link has no chain, so nothing steps back for it.
  const chain = chosen !== null && columns.some((column) => column.includes(chosen)) ? dependencyChain(edges, chosen) : null;
  const relationOf = (ref: string): Relation => {
    if (ref === chosen) return "chosen";
    if (isSearching && found.has(ref)) return "match";
    if (chain !== null) return chain.before.has(ref) ? "before" : chain.after.has(ref) ? "after" : "apart";
    return isSearching ? "apart" : null;
  };
  const nodeOf = (ref: string) => slices.get(ref);
  const progress = plan === null ? undefined : planProgress(project).find(({ name }) => name === plan);
  const scope = progress?.title ?? plan ?? (showsMerged ? "All plans" : "All open plans");
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-edge bg-surface p-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="flex-1 text-sub" role="status">
          <b className="text-ink">{scope}</b>
          {progress === undefined ? null : ` · ${String(progress.merged)}/${String(progress.total)} merged`}
          {hiddenPlans === 0 ? null : ` · ${plural(hiddenPlans, "finished plan")} hidden`}
          {isSearching ? ` · ${matches === 0 ? "No slice matches" : plural(matches, "match", "matches")}` : null}
        </p>
        <Legend />
      </div>
      {cycles.length === 0 ? null : (
        <Notice icon="warning" level={2} title="Some slices wait on each other">
          {`None of them can start until one link is removed: ${cycles.map((cycle) => cycle.join(", ")).join("; ")}.`}
        </Notice>
      )}
      {columns.length === 0 ? null : <Columns graph={graph} nodeOf={nodeOf} relationOf={relationOf} view={view} />}
      {independent.length === 0 ? null : (
        <div>
          <h2 className="label mb-2">{columns.length === 0 ? "No slice here waits on another" : "Slices without a link"}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            {independent.map((ref) => {
              const slice = nodeOf(ref);
              return slice === undefined ? null : <Node key={ref} external={graph.external.get(ref)} relation={relationOf(ref)} slice={slice} view={view} />;
            })}
          </div>
        </div>
      )}
      <InWords graph={graph} nodeOf={nodeOf} project={repository} />
    </section>
  );
}

function Legend() {
  return (
    <p className="flex items-center gap-4 text-xs text-sub">
      {([["Merged", "stroke-mint", undefined], ["Still waiting", "stroke-amber", "4 3"]] as const).map(([name, color, dashes]) => (
        <span key={name} className="inline-flex items-center gap-1.5">
          <svg aria-hidden="true" className={`h-2 w-6 stroke-[1.5] ${color}`} viewBox="0 0 24 8"><path d="M0 4h24" strokeDasharray={dashes} /></svg>{name}
        </span>
      ))}
    </p>
  );
}

/* The graph's measures, in rem, so that it grows with the text. */
const WIDTH = 12.25;
const HEIGHT = 5.625;
const WAIT_HEIGHT = 7.75;
const GAP_X = 3;
const GAP_Y = 0.625;

interface ColumnsProps {
  graph: DependencyGraph;
  view: View;
  nodeOf: (ref: string) => Slice | undefined;
  relationOf: (ref: string) => Relation;
}

/** The linked slices. One Tab press reaches them, and the arrow keys then move between them. */
function Columns({ graph, view, nodeOf, relationOf }: ColumnsProps) {
  const { columns, edges, external } = graph;
  const checks = useCheckRefs(view.project.id);
  const now = useActivityNow();
  const childRefs = new Set(view.project.tasks.filter(task => isVerifiedChild(task, now)).map(task => task.sliceRef));
  const rowHeights: number[] = [];
  for (const column of columns) column.forEach((ref, row) => {
    if (checks.has(ref) || childRefs.has(ref) || external.has(ref)) rowHeights[row] = WAIT_HEIGHT;
    else rowHeights[row] ??= HEIGHT;
  });
  const chosen = useSelectedSlice();
  const refs = columns.flat();
  const [last, setLast] = useState<string | null>(null);
  const keys = useId();
  const entry = [last, chosen].find((ref) => ref !== null && refs.includes(ref)) ?? refs[0];
  const area = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [laidOutRows, setLaidOutRows] = useState<readonly number[]>([]);
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    const measure = () => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const heights = getComputedStyle(element).gridTemplateRows.split(" ").map(track => Number.parseFloat(track) / rem);
      if (!heights.every(Number.isFinite)) return;
      setLaidOutRows(previous => heights.length === previous.length && heights.every((height, row) => height === previous[row]) ? previous : heights);
    };
    measure();
    // Two rows can change height while the outside of the grid stays the same size.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const cell of element.children) if (cell instanceof HTMLElement) observer.observe(cell);
    return () => { observer.disconnect(); };
  }, [columns]);
  useEffect(() => {
    if (chosen !== null && area.current !== null) nodeIn(area.current, chosen)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [chosen]);
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const ref = event.target instanceof HTMLElement ? event.target.dataset["slice"] : undefined;
    if (ref === undefined || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = nextInGraph(graph, ref, event.key);
    // An arrow key at an edge must not scroll the page away from the graph.
    if (next !== null || event.key.startsWith("Arrow")) event.preventDefault();
    const node = next === null ? undefined : nodeIn(event.currentTarget, next);
    // A browser's own scroll to the focus can stop while a part is still outside.
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  return (
    <div ref={area} className="max-h-[70dvh] overflow-auto overscroll-x-contain p-1" onKeyDown={move}>
      <p className="sr-only" id={keys}>Left goes to what a slice waits for, and Right to what waits for it. Up and Down stay in the column. Enter shows the slice.</p>
      <div
        ref={grid}
        aria-describedby={keys}
        aria-label="Dependency graph"
        className="relative grid w-max"
        role="group"
        style={{
          gridTemplateColumns: `repeat(${String(columns.length)}, ${String(WIDTH)}rem)`,
          gridTemplateRows: rowHeights.map(height => `minmax(${String(height)}rem, auto)`).join(" "),
          gap: `${String(GAP_Y)}rem ${String(GAP_X)}rem`,
          paddingRight: `${String(GAP_X)}rem`,
        }}
      >
        <Links columns={columns} edges={edges} rowHeights={laidOutRows.length === rowHeights.length ? laidOutRows : rowHeights} relationOf={relationOf} />
        {columns.flatMap((column, x) => column.map((ref, y) => {
          const slice = nodeOf(ref);
          return slice === undefined ? null : (
            <div key={ref} className="flex" style={{ gridArea: `${String(y + 1)} / ${String(x + 1)}` }}>
              <Node external={external.get(ref)} relation={relationOf(ref)} slice={slice} tabIndex={ref === entry ? 0 : -1} view={view} onFocus={() => { setLast(ref); }} />
            </div>
          );
        }))}
      </div>
    </div>
  );
}

function nodeIn(area: HTMLElement, ref: string): HTMLElement | undefined {
  return [...area.querySelectorAll<HTMLElement>("[data-slice]")].find((node) => node.dataset["slice"] === ref);
}

/** The links as lines. The list of words below the graph says the same. */
function Links({ columns, edges, rowHeights, relationOf }: {
  columns: readonly string[][]; edges: readonly Edge[]; rowHeights: readonly number[]; relationOf: ColumnsProps["relationOf"];
}) {
  let top = 0;
  const centers: number[] = [];
  for (const height of rowHeights) {
    centers.push(top + height / 2);
    top += height + GAP_Y;
  }
  const places = new Map(columns.flatMap((column, x) => column.map((ref, y) => [ref, { x: x * (WIDTH + GAP_X), y: centers[y] ?? 0 }] as const)));
  const width = columns.length * (WIDTH + GAP_X);
  const height = top - GAP_Y;
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0" style={{ width: `${String(width)}rem`, height: `${String(height)}rem` }} viewBox={`0 0 ${String(width)} ${String(height)}`}>
      {edges.map(({ from, to, merged }) => {
        const [start, end] = [places.get(from), places.get(to)];
        if (start === undefined || end === undefined) return null;
        const isApart = relationOf(from) === "apart" || relationOf(to) === "apart";
        const color = isApart ? "stroke-edge-strong text-edge-strong" : merged ? "stroke-mint text-mint" : "stroke-amber text-amber";
        return (
          <g key={`${from} ${to}`} className={color} data-edge={`${from} ${to}`}>
            <path d={curve(start, end)} fill="none" strokeDasharray={merged ? undefined : "0.35 0.25"} strokeWidth={isApart ? 0.07 : 0.12} />
            <path d={tip(start, end)} fill="currentColor" stroke="none" />
          </g>
        );
      })}
    </svg>
  );
}

interface Place { x: number; y: number }

function curve(start: Place, end: Place): string {
  const x = start.x + WIDTH;
  const y = endY(start, end);
  // Slices that wait on each other share a column, so their line leaves and comes back on the same side.
  const isAhead = end.x > start.x;
  const last = isAhead ? end.x - 0.5 : end.x + WIDTH + 0.5;
  const bends = isAhead ? [(x + end.x) / 2, (x + end.x) / 2] : [x + GAP_X * 0.7, end.x + WIDTH + GAP_X * 0.7];
  return `M${[x, start.y].join(" ")}C${[bends[0], start.y, bends[1], y, last, y].join(" ")}`;
}

function tip(start: Place, end: Place): string {
  const y = endY(start, end);
  return end.x > start.x ? `M${[end.x - 0.05, y].join(" ")}l-0.55 -0.3v0.6z` : `M${[end.x + WIDTH + 0.05, y].join(" ")}l0.55 -0.3v0.6z`;
}

/** A line to the slice itself ends a little lower than it starts. */
function endY(start: Place, end: Place): number {
  return start.x === end.x && start.y === end.y ? end.y + 1.25 : end.y;
}

const RELATIONS: Readonly<Record<NonNullable<Relation>, { look: string; words: string | null }>> = {
  chosen: { look: "border-mint bg-mint/8", words: "Chosen" },
  before: { look: "border-merged/60 bg-panel", words: "Comes before the chosen slice" },
  after: { look: "border-amber/60 bg-panel", words: "Waits for the chosen slice" },
  match: { look: "border-sky bg-panel", words: "Matches the search" },
  apart: { look: "border-hair bg-surface text-dim", words: null },
};

interface NodeProps {
  slice: Slice;
  view: View;
  relation: Relation;
  external: readonly { ref: string; merged: boolean }[] | undefined;
  tabIndex?: number;
  onFocus?: () => void;
}

function Node({ slice, view, relation, external = [], tabIndex = 0, onFocus }: NodeProps) {
  const area = useProjectArea();
  const repository = view.repository ?? view.project;
  const own = projectIn(repository, { sliceRef: slice.ref });
  const { look, words } = relation === null ? { look: "border-edge bg-panel", words: null } : RELATIONS[relation];
  return (
    <SliceLink
      className={`relative flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg border px-2.5 py-2 hover:border-edge-strong ${look}`}
      slice={slice.ref}
      tabIndex={tabIndex}
      title={slice.title}
      onFocus={() => { onFocus?.(); }}
    >
      <span className="shrink-0 truncate font-mono text-xs text-dim">{slice.ref}{area === null && repository.projects?.length ? ` · ${areaName(own ?? "")}` : ""}</span>{" "}
      <span className="line-clamp-2 shrink-0 text-compact/[1.25] font-semibold wrap-anywhere">{slice.title}</span>{" "}
      <span className="mt-auto flex flex-wrap items-center gap-1">
        <StatusTag project={view.project} slice={slice} knowsReadiness={view.knowsReadiness} />
        <SliceBadges project={view.project} slice={slice.ref} />
      </span>
      {external.length === 0 ? null : (
        <span className="truncate text-2xs text-sub">
          {" "}Also waits for {external.map(({ ref, merged }) => {
            const other = projectIn(repository, { sliceRef: ref });
            return `${ref}${repository.projects?.length && own !== other ? ` · ${areaName(other ?? "")}` : ""} (${merged ? "merged" : "waiting"})`;
          }).join(", ")}
        </span>
      )}
      {words === null ? null : <span className="sr-only">. {words}</span>}
    </SliceLink>
  );
}

/** The same as the graph, as a list. */
function InWords({ graph: { columns, independent, edges, external }, nodeOf, project }: { graph: DependencyGraph; nodeOf: ColumnsProps["nodeOf"]; project: View["project"] }) {
  const before = Map.groupBy(edges, ({ to }) => to);
  return (
    <details className="rounded-lg border border-edge">
      <summary className="px-3 py-2 font-semibold phone:min-h-11"><Icon className="mr-1.5 inline size-3.5 text-dim" name="list" />Dependencies in words</summary>
      <ul className="divide-y divide-hair border-t border-hair px-3">
        {[...columns.flat(), ...independent].map((ref) => {
          const all = [...(before.get(ref) ?? []).map(({ from, merged }) => ({ ref: from, merged })), ...external.get(ref) ?? []];
          return (
            <li key={ref} className="py-1.5">
              <SliceLink className="font-semibold underline decoration-edge-strong underline-offset-2 hover:decoration-current phone:inline-flex phone:min-h-11 phone:items-center" slice={ref}>{ref} {nodeOf(ref)?.title}</SliceLink>{" "}
              <span className="text-sub">{all.length === 0 ? "waits for nothing." : `waits for ${all.map((one) => {
                const area = dependencyArea(project, ref, one.ref);
                return `${one.ref}${area === null ? "" : ` in ${area}`} (${one.merged ? "merged" : "not merged yet"})`;
              }).join(", ")}.`}</span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
