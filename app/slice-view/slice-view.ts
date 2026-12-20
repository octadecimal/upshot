interface Dependency {
  target: string | null;
  text: string;
  resolved: boolean;
}

interface Edge {
  from: string;
  to: string;
  resolved: boolean;
}

interface ExternalDependency {
  target: string;
  plan: string;
  planTitle: string;
  title: string;
  resolved: boolean;
}

interface Slice {
  ref: string;
  plan: string;
  title: string;
  summary: string;
  state: string;
  ready: boolean;
  prs: { number: number; url: string | null }[];
  dependsOn: Dependency[];
  authorizedOn?: string | undefined;
  gates?: string | undefined;
  merge?: string | undefined;
  planUrl?: string | undefined;
  path?: string | undefined;
  anchor?: string | undefined;
}

interface Position { x: number; y: number }
type EdgeNode = [Edge, SVGGElement];
type FocusInfo =
  | { kind: "search"; start: number | null; end: number | null }
  | { kind: "status-chip" | "scope-chip" | "mode-btn"; key: string }
  | { kind: "slice-node"; ref: string; view: string }
  | { kind: "insp-link"; ref: string; section: string }
  | { kind: "plan-select" | "search-clear" | "merged-banner" | "insp-title" };
interface UiState {
  laneScroll: Map<string, number>;
  graphScroll: { left: number; top: number } | null;
  focus: FocusInfo | null;
}

interface ViewOptions {
  document?: Document;
  planFilter?: string;
  openOnly?: boolean;
  inspectorEl?: HTMLElement;
  onSelect?: (ref: string) => void;
}

interface FilterOptions {
  planFilter?: string;
  openOnly?: boolean;
  statusFilter?: string;
  query?: string;
  mergedExpanded?: boolean;
}

type Attributes = Record<string, string | number | boolean | null | undefined>;
type PlanProgress = ReturnType<typeof computePlanProgress>['plans'][number];
type GraphState = ReturnType<typeof buildScopedGraph>;
type FilteredSlices = ReturnType<typeof filterSlices>;

function object(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object') return undefined;
  return Object.fromEntries(Object.entries(value));
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function nonempty(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function strings(value: unknown): string[] {
  return array(value).filter(value => typeof value === 'string');
}

const SLICE_STATES: readonly (readonly [string, string])[] = [
  ["in progress", "In progress"],
  ["authorized", "Authorized"],
  ["proposed", "Proposed"],
  ["merged", "Merged"],
  ["not kept", "Not kept"],
  ["superseded", "Superseded"],
];

const STATE_LABELS = new Map(SLICE_STATES);
const ARCHIVED_STATES = new Set(["not kept", "superseded"]);
const VALID_VIEWS = new Set(["list", "board", "graph"]);

/** Normalize a slices snapshot defensively so partial fixtures never throw. */
export function normalizeSliceSnapshot(value: unknown) {
  const snapshot = object(value);
  const planMap = new Map<string, { name: string; title: string }>();
  for (const input of array(snapshot?.['plans'])) {
    const plan = object(input);
    const name = string(plan?.['name']);
    if (plan && name !== undefined) planMap.set(name, { name, title: nonempty(plan['title']) ?? name });
  }

  const slices: Slice[] = [];
  for (const input of array(snapshot?.['slices'])) {
    const slice = object(input);
    const ref = string(slice?.['ref']);
    if (!slice || ref === undefined) continue;
    const plan = nonempty(slice['plan']) ?? 'default';
    if (!planMap.has(plan)) planMap.set(plan, { name: plan, title: plan });
    const prs = array(slice['prs']).flatMap(input => {
      const pr = object(input);
      const number = pr?.['number'];
      return typeof number === 'number' ? [{ number, url: string(pr?.['url']) ?? null }] : [];
    });
    const dependsOn = array(slice['dependsOn']).flatMap(input => {
      const dependency = object(input);
      return dependency ? [{
        target: string(dependency['target']) ?? null,
        text: string(dependency['text']) ?? '',
        resolved: Boolean(dependency['resolved']),
      }] : [];
    });
    slices.push({
      ...slice,
      ref,
      plan,
      title: nonempty(slice['title']) ?? ref,
      summary: string(slice['summary']) ?? '',
      state: string(slice['state']) ?? 'proposed',
      ready: Boolean(slice['ready']),
      prs,
      dependsOn,
      authorizedOn: string(slice['authorizedOn']),
      gates: string(slice['gates']),
      merge: string(slice['merge']),
      planUrl: string(slice['planUrl']),
      path: string(slice['path']),
      anchor: string(slice['anchor']),
    });
  }

  const rawGraph = object(snapshot?.['graph']);
  const edges = array(rawGraph?.['edges']).flatMap(input => {
    const edge = object(input);
    const from = string(edge?.['from']);
    const to = string(edge?.['to']);
    return from && to ? [{ from, to, resolved: Boolean(edge?.['resolved']) }] : [];
  });
  const graph = {
    columns: array(rawGraph?.['columns']).map(strings),
    independent: strings(rawGraph?.['independent']),
    edges,
    cycles: array(rawGraph?.['cycles']).map(strings),
  };
  return {
    project: string(snapshot?.['project']) ?? '',
    plans: [...planMap.values()],
    slices,
    problems: array(snapshot?.['problems']).map(problem => String(problem)),
    graph,
  };
}

/** Return the Study 02 badge descriptor for a slice. */
export function describeSliceTag(slice: Pick<Slice, "state" | "ready">) {
  if (slice.state === "in progress") return { label: "In progress", toneClass: "t-prog" };
  if (slice.state === "merged") return { label: "Merged", toneClass: "t-merg" };
  if (slice.state === "authorized") {
    return slice.ready
      ? { label: "Ready", toneClass: "t-auth" }
      : { label: "Blocked", toneClass: "t-blk" };
  }
  if (slice.state === "not kept") return { label: "Not kept", toneClass: "t-prop" };
  if (slice.state === "superseded") return { label: "Superseded", toneClass: "t-prop" };
  return { label: "Proposed", toneClass: "t-prop" };
}

/** Compute per-plan progress bars and summary labels from a slices snapshot. */
export function computePlanProgress(snapshot: unknown) {
  const normalized = normalizeSliceSnapshot(snapshot);
  const byPlan = new Map(normalized.plans.map((plan) => [plan.name, {
    id: plan.name,
    name: plan.name,
    title: plan.title,
    total: 0,
    merged: 0,
    inProgress: 0,
    authorized: 0,
    ready: 0,
    blocked: 0,
    proposed: 0,
    archived: 0,
    open: 0,
  }]));

  for (const slice of normalized.slices) {
    const entry = byPlan.get(slice.plan);
    if (!entry) continue;
    entry.total += 1;
    if (slice.state === "merged") {
      entry.merged += 1;
    } else {
      entry.open += 1;
      if (slice.state === "in progress") entry.inProgress += 1;
      else if (slice.state === "authorized") {
        entry.authorized += 1;
        if (slice.ready) entry.ready += 1;
        else entry.blocked += 1;
      } else if (slice.state === "proposed") entry.proposed += 1;
      else if (ARCHIVED_STATES.has(slice.state)) entry.archived += 1;
    }
  }

  const plans = [...byPlan.values()].map((entry) => {
    const pct = entry.total > 0 ? Math.round((entry.merged / entry.total) * 100) : 0;
    return {
      ...entry,
      pct,
      optionLabel: entry.title + " (" + String(entry.merged) + "/" + String(entry.total) + " merged)",
    };
  });

  const total = plans.reduce((sum, plan) => sum + plan.total, 0);
  const merged = plans.reduce((sum, plan) => sum + plan.merged, 0);
  const inProgress = plans.reduce((sum, plan) => sum + plan.inProgress, 0);
  const blocked = plans.reduce((sum, plan) => sum + plan.blocked, 0);
  const open = plans.reduce((sum, plan) => sum + plan.open, 0);
  const openPlans = plans.filter((plan) => plan.open > 0).length;
  const pct = total > 0 ? Math.round((merged / total) * 100) : 0;
  const allOptionLabel = openPlans > 0
    ? "All plans (" + String(openPlans) + " open)"
    : "All plans (" + String(plans.length) + ")";

  return {
    plans,
    byPlan: new Map(plans.map((plan) => [plan.name, plan])),
    summary: {
      totalPlans: plans.length,
      openPlans,
      total,
      merged,
      inProgress,
      blocked,
      open,
      pct,
      allOptionLabel,
    },
  };
}

/** Check whether a slice matches a quick-search query across ref, title, summary, and plan title. */
export function matchesSliceQuery(slice: Slice, query: unknown, planTitle = "") {
  const trimmed = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!trimmed) return true;
  const haystack = [slice.ref, slice.title, slice.summary, planTitle].join(" ").toLowerCase();
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

function matchesStatusFilter(slice: Slice, statusFilter: string) {
  if (!statusFilter || statusFilter === "all") return true;
  if (statusFilter === "blocked") return slice.state === "authorized" && !slice.ready;
  return slice.state === statusFilter;
}

/** Filter slices by plan, Open-only toggle, status chip, and quick search. */
export function filterSlices(snapshot: unknown, {
  planFilter = "all",
  openOnly = true,
  statusFilter = "all",
  query = "",
}: FilterOptions = {}) {
  const normalized = normalizeSliceSnapshot(snapshot);
  const planTitles = new Map(normalized.plans.map((plan) => [plan.name, plan.title]));
  const activePlan = planFilter && planFilter !== "all" && planTitles.has(planFilter) ? planFilter : "all";

  const planScoped = activePlan === "all"
    ? normalized.slices
    : normalized.slices.filter((slice) => slice.plan === activePlan);

  const scopeSlices = openOnly
    ? planScoped.filter((slice) => slice.state !== "merged")
    : planScoped;

  const queryMatchedScope = scopeSlices.filter((slice) => matchesSliceQuery(slice, query, planTitles.get(slice.plan)));
  const mergedInPlan = planScoped.filter((slice) => slice.state === "merged");
  const mergedMatches = mergedInPlan.filter((slice) => matchesSliceQuery(slice, query, planTitles.get(slice.plan)));

  const effectiveStatus = openOnly && statusFilter === "merged" ? "all" : (statusFilter || "all");
  const slices = queryMatchedScope.filter((slice) => matchesStatusFilter(slice, effectiveStatus));

  const counts: Record<string, number> & { all: number; blocked: number } = {
    all: queryMatchedScope.length,
    "in progress": 0,
    authorized: 0,
    blocked: 0,
    proposed: 0,
    merged: 0,
    "not kept": 0,
    superseded: 0,
  };
  for (const slice of queryMatchedScope) {
    if (Object.hasOwn(counts, slice.state)) counts[slice.state] = (counts[slice.state] ?? 0) + 1;
    if (slice.state === "authorized" && !slice.ready) counts.blocked += 1;
  }

  const chips = [{ key: "all", label: "All", count: counts.all }];
  const orderedChips: readonly (readonly [string, string])[] = [
    ["in progress", "In progress"],
    ["authorized", "Authorized"],
    ["blocked", "Blocked"],
    ["proposed", "Proposed"],
    ["merged", "Merged"],
    ["not kept", "Not kept"],
    ["superseded", "Superseded"],
  ];
  for (const [key, label] of orderedChips) {
    if (key === "merged" && openOnly) continue;
    const count = counts[key] ?? 0;
    if (count > 0 || key === effectiveStatus) {
      chips.push({ key, label, count });
    }
  }

  return {
    planFilter: activePlan,
    openOnly: openOnly,
    statusFilter: effectiveStatus,
    query: typeof query === "string" ? query : "",
    planScoped,
    scopeSlices,
    slices,
    mergedCount: mergedInPlan.length,
    mergedMatches,
    counts,
    chips,
  };
}

/** Group slices into Study 02 Board lanes with collapsible Merged lane and non-empty archived grouping. */
export function groupBoardLanes(snapshot: unknown, {
  planFilter = "all",
  openOnly = true,
  query = "",
  mergedExpanded,
}: FilterOptions = {}) {
  const normalized = normalizeSliceSnapshot(snapshot);
  const planTitles = new Map(normalized.plans.map((plan) => [plan.name, plan.title]));
  const activePlan = planFilter && planFilter !== "all" && planTitles.has(planFilter) ? planFilter : "all";

  const planScoped = activePlan === "all"
    ? normalized.slices
    : normalized.slices.filter((slice) => slice.plan === activePlan);

  const queryMatched = planScoped.filter((slice) => matchesSliceQuery(slice, query, planTitles.get(slice.plan)));

  const inProgress = [];
  const authorized = [];
  const proposed = [];
  const notKept = [];
  const superseded = [];
  const merged = [];

  for (const slice of queryMatched) {
    if (slice.state === "in progress") inProgress.push(slice);
    else if (slice.state === "authorized") authorized.push(slice);
    else if (slice.state === "proposed") proposed.push(slice);
    else if (slice.state === "not kept") notKept.push(slice);
    else if (slice.state === "superseded") superseded.push(slice);
    else if (slice.state === "merged") merged.push(slice);
  }

  const lanes = [
    { id: "in progress", label: "In progress", tone: "mint", slices: inProgress },
    { id: "authorized", label: "Authorized", tone: "violet", slices: authorized },
    { id: "proposed", label: "Proposed", tone: "sub", slices: proposed },
  ];

  const archivedSlices = [...notKept, ...superseded];
  if (archivedSlices.length > 0) {
    const label = notKept.length > 0 && superseded.length > 0
      ? "Not kept / Superseded"
      : notKept.length > 0 ? "Not kept" : "Superseded";
    lanes.push({ id: "archived", label, tone: "dim", slices: archivedSlices });
  }

  const totalMergedInPlan = planScoped.filter((slice) => slice.state === "merged").length;
  const expanded = typeof mergedExpanded === "boolean" ? mergedExpanded : !openOnly;

  return {
    planFilter: activePlan,
    lanes,
    merged: {
      count: merged.length,
      totalInPlan: totalMergedInPlan,
      expanded,
      slices: merged,
    },
  };
}

function finishOrder(refs: string[], adjacency: Map<string, Set<string>>) {
  const seen = new Set();
  const ordered = [];
  for (const start of refs) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack: [string, SetIterator<string>][] = [[start, (adjacency.get(start) ?? new Set<string>()).values()]];
    while (stack.length) {
      const frame = stack.at(-1);
      if (!frame) break;
      const [ref, next] = frame;
      const step = next.next();
      if (step.done) {
        ordered.push(ref);
        stack.pop();
      } else if (!seen.has(step.value)) {
        seen.add(step.value);
        stack.push([step.value, (adjacency.get(step.value) ?? new Set<string>()).values()]);
      }
    }
  }
  return ordered;
}

/** Build a plan-scoped dependency graph with cross-plan external dependency badges and SCC-safe columns. */
export function buildScopedGraph(snapshot: unknown, {
  planFilter = "all",
  openOnly = true,
}: FilterOptions = {}) {
  const normalized = normalizeSliceSnapshot(snapshot);
  const progress = computePlanProgress(normalized);
  const byRef = new Map(normalized.slices.map((slice) => [slice.ref, slice]));
  const planTitles = new Map(normalized.plans.map((plan) => [plan.name, plan.title]));
  const activePlan = planFilter && planFilter !== "all" && planTitles.has(planFilter) ? planFilter : "all";

  let scopedSlices: Slice[] = [];
  let scopeLabel = "";
  let hiddenCompletedPlans = 0;

  if (activePlan !== "all") {
    scopedSlices = normalized.slices.filter((slice) => slice.plan === activePlan);
    const planMeta = progress.byPlan.get(activePlan);
    scopeLabel = planMeta ? planMeta.optionLabel : activePlan;
  } else if (openOnly) {
    const activePlanIds = new Set(progress.plans.filter((plan) => plan.open > 0).map((plan) => plan.name));
    hiddenCompletedPlans = progress.plans.length - activePlanIds.size;
    scopedSlices = normalized.slices.filter((slice) => activePlanIds.has(slice.plan));
    scopeLabel = activePlanIds.size > 0
      ? "All active plans (" + String(activePlanIds.size) + " open)"
      : "No active plans";
  } else {
    scopedSlices = normalized.slices;
    scopeLabel = progress.summary.allOptionLabel;
  }

  const refs = scopedSlices.map((slice) => slice.ref);
  const scopedSet = new Set(refs);
  const forward = new Map(refs.map((ref) => [ref, new Set<string>()]));
  const reverse = new Map(refs.map((ref) => [ref, new Set<string>()]));
  const edges: Edge[] = [];
  const externalDepsByRef = new Map<string, ExternalDependency[]>();

  for (const slice of scopedSlices) {
    const external = [];
    for (const dep of slice.dependsOn) {
      if (!dep.target) continue;
      if (scopedSet.has(dep.target)) {
        if (!reverse.get(slice.ref)?.has(dep.target)) {
          forward.get(dep.target)?.add(slice.ref);
          reverse.get(slice.ref)?.add(dep.target);
          edges.push({ from: dep.target, to: slice.ref, resolved: dep.resolved });
        }
      } else {
        const targetSlice = byRef.get(dep.target);
        external.push({
          target: dep.target,
          plan: targetSlice?.plan ?? dep.target.split("/")[0] ?? "",
          planTitle: targetSlice ? (nonempty(planTitles.get(targetSlice.plan)) ?? targetSlice.plan) : "",
          title: targetSlice?.title ?? "",
          resolved: dep.resolved,
        });
      }
    }
    if (external.length > 0) externalDepsByRef.set(slice.ref, external);
  }

  // Collapse cycles via Kosaraju SCC so depth assignment always terminates cleanly.
  const owner = new Map<string, number>();
  const components: { members: string[]; depth: number }[] = [];
  for (const ref of finishOrder(refs, forward).reverse()) {
    if (owner.has(ref)) continue;
    const members = [ref];
    const index = components.length;
    components.push({ members, depth: 0 });
    owner.set(ref, index);
    for (const member of members) {
      for (const prior of reverse.get(member) ?? []) {
        if (owner.has(prior)) continue;
        owner.set(prior, index);
        members.push(prior);
      }
    }
  }

  const cycles = [];
  for (const [index, { members, depth }] of components.entries()) {
    if (members.length > 1 || members.some(member => forward.get(member)?.has(member))) cycles.push(members);
    for (const ref of members) {
      for (const next of forward.get(ref) ?? []) {
        const target = owner.get(next);
        const component = target === undefined ? undefined : components[target];
        if (component && target !== index) component.depth = Math.max(component.depth, depth + 1);
      }
    }
  }

  const columns: string[][] = [];
  const independent = [];
  const connected = new Set();
  for (const slice of scopedSlices) {
    const ref = slice.ref;
    if (reverse.get(ref)?.size === 0 && forward.get(ref)?.size === 0) {
      independent.push(ref);
    } else {
      connected.add(ref);
      const index = owner.get(ref);
      const depth = index === undefined ? undefined : components[index]?.depth;
      if (depth === undefined) continue;
      columns[depth] ??= [];
      columns[depth].push(ref);
    }
  }

  return {
    planFilter: activePlan,
    openOnly: openOnly,
    scopeLabel,
    hiddenCompletedPlans,
    slices: scopedSlices,
    scopedSet,
    connected,
    columns,
    independent,
    edges,
    cycles,
    externalDepsByRef,
  };
}

/** Compute full transitive upstream and downstream dependency chains for a selected slice. */
export function computeDependencyChain(edges: readonly Edge[], selectedRef: string | null) {
  const upstream = new Set();
  const downstream = new Set();
  const upstreamEdges = new Set();
  const downstreamEdges = new Set();

  if (!selectedRef) {
    return {
      selected: null,
      upstream,
      downstream,
      chain: new Set(),
      edges: new Set(),
      upstreamEdges,
      downstreamEdges,
    };
  }

  const incoming = new Map<string, Edge[]>();
  const outgoing = new Map<string, Edge[]>();
  for (const edge of edges) {
    if (!edge.from || !edge.to) continue;
    if (!incoming.has(edge.to)) incoming.set(edge.to, []);
    incoming.get(edge.to)?.push(edge);
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from)?.push(edge);
  }

  const upVisited = new Set([selectedRef]);
  const upQueue = [selectedRef];
  while (upQueue.length) {
    const current = upQueue.shift();
    for (const edge of (current === undefined ? [] : incoming.get(current)) ?? []) {
      upstreamEdges.add(edge.from + "->" + edge.to);
      if (!upVisited.has(edge.from)) {
        upVisited.add(edge.from);
        upstream.add(edge.from);
        upQueue.push(edge.from);
      }
    }
  }

  const downVisited = new Set([selectedRef]);
  const downQueue = [selectedRef];
  while (downQueue.length) {
    const current = downQueue.shift();
    for (const edge of (current === undefined ? [] : outgoing.get(current)) ?? []) {
      downstreamEdges.add(edge.from + "->" + edge.to);
      if (!downVisited.has(edge.to)) {
        downVisited.add(edge.to);
        downstream.add(edge.to);
        downQueue.push(edge.to);
      }
    }
  }

  const chain = new Set([selectedRef, ...upstream, ...downstream]);
  const chainEdges = new Set([...upstreamEdges, ...downstreamEdges]);
  return {
    selected: selectedRef,
    upstream,
    downstream,
    chain,
    edges: chainEdges,
    upstreamEdges,
    downstreamEdges,
  };
}

function normalizeViewMode(mode: unknown) {
  if (typeof mode !== "string") return null;
  const lower = mode.trim().toLowerCase();
  return VALID_VIEWS.has(lower) ? lower : null;
}

function isNarrowViewport() {
  return typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(max-width: 820px)").matches;
}

/** Mount the Study 02 plan-isolated List, Board, and Graph slice explorer. */
export function mountSliceView(root: HTMLElement, initialSnapshot: unknown, initialOptions: ViewOptions = {}) {
  const doc = initialOptions.document ?? root.ownerDocument;
  let currentOptions = { ...initialOptions };
  let snapshot = normalizeSliceSnapshot(initialSnapshot);

  let byRef = new Map<string, Slice>();
  let planNames = new Map<string, string>();
  let dependents = new Map<string, Edge[]>();
  let cycleByRef = new Map<string, string[]>();
  let planProgress = computePlanProgress(snapshot);

  function reindexSnapshot(nextSnap: unknown) {
    snapshot = normalizeSliceSnapshot(nextSnap);
    byRef = new Map(snapshot.slices.map((slice) => [slice.ref, slice]));
    planNames = new Map(snapshot.plans.map(({ name, title }) => [name, title]));
    dependents = new Map(snapshot.slices.map(({ ref }) => [ref, []]));
    for (const slice of snapshot.slices) {
      for (const dep of slice.dependsOn) {
        if (!dep.target || !dependents.has(dep.target)) continue;
        const list = dependents.get(dep.target);
        if (list && !list.some((edge) => edge.to === slice.ref)) {
          list.push({ from: dep.target, to: slice.ref, resolved: dep.resolved });
        }
      }
    }
    cycleByRef = new Map(
      snapshot.graph.cycles.flatMap((cycle) => cycle.map((ref) => [ref, cycle])),
    );
    planProgress = computePlanProgress(snapshot);
  }

  reindexSnapshot(initialSnapshot);

  let lastOptionOpenOnly = typeof currentOptions.openOnly === "boolean" ? currentOptions.openOnly : undefined;

  let view = "list";
  let planFilter = typeof currentOptions.planFilter === "string" ? (currentOptions.planFilter || "all") : "all";
  let openOnly = lastOptionOpenOnly ?? true;
  let boardMergedExpanded = !openOnly;
  let statusFilter = "all";
  let searchQuery = "";
  let selected: string | null = null;
  let standaloneSheetOpen = false;

  let sliceNodes = new Map<string, HTMLElement>();
  let graphState: GraphState | null = null;
  let edgeNodes: EdgeNode[] = [];
  let restoreToken = 0;
  let pendingRafId: number | null = null;

  function isPlanControlled() {
    return typeof currentOptions.planFilter === "string";
  }

  function isOpenOnlyControlled() {
    return typeof currentOptions.openOnly === "boolean";
  }

  function cancelPendingRestore() {
    restoreToken += 1;
    if (pendingRafId !== null && typeof globalThis.cancelAnimationFrame === "function") {
      globalThis.cancelAnimationFrame(pendingRafId);
      pendingRafId = null;
    }
  }

  function pickDefaultSelection() {
    const filtered = filterSlices(snapshot, { planFilter, openOnly, statusFilter, query: searchQuery });
    const pool = filtered.slices.length ? filtered.slices
      : filtered.planScoped.length ? filtered.planScoped
        : snapshot.slices;
    const candidate = pool.find((slice) => slice.state === "in progress")
      ?? pool.find((slice) => slice.state === "authorized" && !slice.ready)
      ?? pool.find((slice) => slice.state === "authorized")
      ?? pool[0];
    return candidate?.ref ?? null;
  }

  selected = pickDefaultSelection();

  function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, attributes: Attributes = {}, text?: string) {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (value === undefined || value === null || name.toLowerCase() === "style") continue;
      node.setAttribute(name, String(value));
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgShape<Tag extends keyof SVGElementTagNameMap>(tag: Tag, attributes: Attributes = {}) {
    const node = doc.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (value === undefined || value === null || name.toLowerCase() === "style") continue;
      node.setAttribute(name, String(value));
    }
    return node;
  }

  function button(text: string | undefined, attributes: Attributes, action?: (event: MouseEvent) => void) {
    const node = make("button", { type: "button", ...attributes }, text);
    if (action) node.addEventListener("click", action);
    return node;
  }

  function externalLink(value: string, label: string) {
    try {
      const url = new URL(value);
      if (url.origin !== "https://github.com" || url.username || url.password) return label;
      return make("a", { href: url.href, target: "_blank", rel: "noopener noreferrer" }, label);
    } catch {
      return label;
    }
  }

  function countWord(number: number, word: string) {
    return String(number) + " " + word + (number === 1 ? "" : "s");
  }

  function createTagNode(slice: Slice) {
    const { label, toneClass } = describeSliceTag(slice);
    return make("span", { class: "tag " + toneClass }, label);
  }

  // Persistent DOM skeleton so in-place update() preserves search focus and scroll.
  root.classList.add("upshot-slices");
  root.addEventListener("pointerdown", cancelPendingRestore);
  root.addEventListener("keydown", (event) => {
    cancelPendingRestore();
    if (event.key === "Escape" && standaloneSheetOpen && !currentOptions.inspectorEl) {
      closeStandaloneSheet();
    }
  });

  const header = make("header", { class: "header" });
  const headerTitle = make("div", { class: "header-title" });
  const heading = make("h2", {}, "Slices");
  const counts = make("p", { class: "dim" });
  headerTitle.append(heading, counts);

  const headerControls = make("div", { class: "header-controls" });
  const planWrap = make("div", { class: "sel-wrap slice-plan-wrap" });
  const planLabel = make("label", { for: "slice-plan-sel" }, "Plan");
  const planSelect = make("select", { id: "slice-plan-sel", "aria-label": "Filter by plan" });
  planSelect.addEventListener("change", () => {
    const nextPlan = planSelect.value || "all";
    planFilter = nextPlan;
    standaloneSheetOpen = false;
    renderAll();
  });
  planWrap.append(planLabel, planSelect);

  const modes = make("div", { class: "seg views", role: "group", "aria-label": "Slice view" });
  const views: readonly (readonly [string, string])[] = [["list", "List"], ["board", "Board"], ["graph", "Graph"]];
  for (const [modeKey, modeLabel] of views) {
    modes.append(button(modeLabel, { "data-mode": modeKey }, () => {
      if (view === modeKey) return;
      view = modeKey;
      standaloneSheetOpen = false;
      renderAll();
    }));
  }

  const standaloneScope = make("div", { class: "chips slice-scope-chips", role: "group", "aria-label": "Slice scope" });
  const scopeOpenBtn = button("Open only", { class: "chip", "data-scope": "open" }, () => {
    if (openOnly) return;
    openOnly = true;
    boardMergedExpanded = false;
    if (statusFilter === "merged") statusFilter = "all";
    renderAll();
  });
  const scopeAllBtn = button("Include merged", { class: "chip", "data-scope": "all" }, () => {
    if (!openOnly) return;
    openOnly = false;
    boardMergedExpanded = true;
    renderAll();
  });
  standaloneScope.append(scopeOpenBtn, scopeAllBtn);
  headerControls.append(planWrap, modes, standaloneScope);
  header.append(headerTitle, headerControls);

  const notices = make("div", { class: "slice-notices" });

  // Persistent compact toolbar (status chips + quick search).
  const toolbar = make("div", { class: "slice-toolbar" });
  const statusChipsEl = make("div", { class: "chips slice-status-chips", role: "group", "aria-label": "Filter by status" });
  const searchWrap = make("div", { class: "slice-search-wrap" });
  const searchInput = make("input", {
    type: "search",
    class: "slice-search",
    placeholder: "Search ref, title, or summary…",
    "aria-label": "Search slices",
    autocapitalize: "none",
    autocorrect: "off",
    spellcheck: "false",
    enterkeyhint: "search",
  });
  const searchClearBtn = button("×", {
    class: "slice-search-clear",
    "aria-label": "Clear search",
    title: "Clear search",
  }, () => {
    if (!searchQuery) return;
    searchQuery = "";
    searchInput.value = "";
    syncSearchClear();
    renderWorkspace({ preserveFocus: false });
    focusNoScroll(searchInput);
  });
  searchClearBtn.hidden = true;

  function syncSearchClear() {
    searchClearBtn.hidden = !searchQuery;
  }

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    syncSearchClear();
    renderWorkspace();
  });
  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && searchQuery) {
      searchQuery = "";
      searchInput.value = "";
      syncSearchClear();
      renderWorkspace();
    }
  });
  searchWrap.append(searchInput, searchClearBtn);
  toolbar.append(statusChipsEl, searchWrap);

  const layout = make("div", { class: "slice-layout" });
  const mainSurface = make("div", { class: "slice-surface" });
  const workspace = make("div", { class: "slice-workspace" });
  mainSurface.append(toolbar, workspace);

  const standaloneBackdrop = make("div", {
    class: "slice-sheet-backdrop",
    "aria-hidden": "true",
  });
  const standaloneSheet = make("div", { class: "slice-inspector-sheet" });
  const standaloneSheetHandle = make("span", { class: "slice-sheet-handle", "aria-hidden": "true" });
  const standaloneSheetTitle = make("span", { class: "slice-sheet-title" }, "Slice details");
  const standaloneCloseBtn = button("Close ×", {
    class: "slice-sheet-close",
    "aria-label": "Close slice details",
  }, () => closeStandaloneSheet());
  const standaloneSheetRow = make("div", { class: "slice-sheet-bar-row" });
  standaloneSheetRow.append(standaloneSheetTitle, standaloneCloseBtn);
  const standaloneSheetBar = make("div", { class: "slice-sheet-bar" });
  standaloneSheetBar.append(standaloneSheetHandle, standaloneSheetRow);

  const standaloneInspector = make("aside", {
    class: "inspector slice-inspector",
    "aria-label": "Selected slice details",
  });
  standaloneInspector.addEventListener("pointerdown", cancelPendingRestore);
  standaloneInspector.addEventListener("keydown", cancelPendingRestore);
  standaloneSheet.append(standaloneSheetBar, standaloneInspector);
  standaloneBackdrop.addEventListener("click", () => closeStandaloneSheet());

  function syncStandaloneSheet() {
    const open = standaloneSheetOpen && !currentOptions.inspectorEl;
    standaloneSheet.classList.toggle("mobile-inspector-open", open);
    standaloneBackdrop.classList.toggle("mobile-inspector-open", open);
  }

  function openStandaloneSheet() {
    if (currentOptions.inspectorEl) return;
    standaloneSheetOpen = true;
    standaloneInspector.scrollTop = 0;
    syncStandaloneSheet();
  }

  function closeStandaloneSheet() {
    if (!standaloneSheetOpen) return;
    standaloneSheetOpen = false;
    syncStandaloneSheet();
  }

  layout.append(mainSurface);
  root.replaceChildren(header, notices, layout);

  function getInspectorTarget() {
    return currentOptions.inspectorEl ?? standaloneInspector;
  }

  function syncLayoutChrome() {
    const externalInspector = Boolean(currentOptions.inspectorEl);
    layout.classList.toggle("slice-split", !externalInspector);
    if (externalInspector) {
      standaloneSheetOpen = false;
      if (standaloneBackdrop.parentNode === layout) standaloneBackdrop.remove();
      if (standaloneSheet.parentNode === layout) standaloneSheet.remove();
    } else {
      if (standaloneBackdrop.parentNode !== layout) layout.append(standaloneBackdrop);
      if (standaloneSheet.parentNode !== layout) layout.append(standaloneSheet);
    }
    syncStandaloneSheet();

    const controlledPlan = isPlanControlled();
    planWrap.hidden = controlledPlan || planProgress.plans.length === 0;
    const controlledOpenOnly = isOpenOnlyControlled();
    standaloneScope.hidden = controlledOpenOnly;
  }

  function renderHeader() {
    counts.textContent = [
      countWord(planProgress.summary.totalPlans, "plan"),
      countWord(planProgress.summary.total, "slice"),
      String(planProgress.summary.inProgress) + " in progress",
      String(planProgress.summary.blocked) + " blocked",
    ].join(" · ");

    planSelect.replaceChildren();
    const allOpt = make("option", { value: "all" }, planProgress.summary.allOptionLabel);
    if (planFilter === "all") allOpt.selected = true;
    planSelect.append(allOpt);
    for (const plan of planProgress.plans) {
      const opt = make("option", { value: plan.name }, plan.optionLabel);
      if (plan.name === planFilter) opt.selected = true;
      planSelect.append(opt);
    }
    planSelect.value = planFilter;

    for (const control of modes.children) {
      control.setAttribute("aria-pressed", String(control.getAttribute("data-mode") === view));
    }
    scopeOpenBtn.setAttribute("aria-pressed", String(openOnly));
    scopeAllBtn.setAttribute("aria-pressed", String(!openOnly));
  }

  function renderNotices() {
    notices.replaceChildren();
    if (!snapshot.problems.length) return;
    const notice = make("details", { class: "panel notice" });
    const list = make("ul", { class: "notice-list" });
    for (const problem of snapshot.problems) {
      list.append(make("li", {}, problem));
    }
    notice.append(make("summary", {}, countWord(snapshot.problems.length, "plan issue")), list);
    notices.append(notice);
  }

  function renderStatusChips(filtered: FilteredSlices) {
    statusChipsEl.replaceChildren();
    if (view !== "list") {
      statusChipsEl.hidden = true;
      return;
    }
    statusChipsEl.hidden = false;
    for (const chip of filtered.chips) {
      const node = button(chip.label + " " + String(chip.count), {
        class: "chip",
        "data-filter": chip.key,
        "aria-pressed": String(filtered.statusFilter === chip.key),
      }, () => {
        if (statusFilter === chip.key) return;
        statusFilter = chip.key;
        renderWorkspace();
      });
      statusChipsEl.append(node);
    }
  }

  function focusNoScroll(node: Element | null | undefined) {
    const focus: unknown = node && 'focus' in node ? node.focus : undefined;
    if (typeof focus !== 'function') return;
    try {
      Reflect.apply(focus, node, [{ preventScroll: true }]);
    } catch {
      Reflect.apply(focus, node, []);
    }
  }

  function focusInspector() {
    cancelPendingRestore();
    focusNoScroll(getInspectorTarget().querySelector(".insp-title"));
  }

  function selectInternal(ref: string, { jump = false, notify = false, fromInspector = false } = {}) {
    const slice = byRef.get(ref);
    if (!slice) return false;
    const planControlled = isPlanControlled();
    const openOnlyControlled = isOpenOnlyControlled();
    const canRevealMerged = !openOnlyControlled || (!fromInspector && jump);
    const canSwitchPlan = !planControlled;
    let needsRender = false;

    if (slice.state === "merged") {
      if (openOnly && canRevealMerged) {
        openOnly = false;
        needsRender = true;
      }
      if (!boardMergedExpanded && (!openOnly || canRevealMerged)) {
        boardMergedExpanded = true;
        needsRender = true;
      }
    }
    if (planFilter !== "all" && slice.plan !== planFilter && canSwitchPlan) {
      planFilter = slice.plan;
      needsRender = true;
    }
    const hiddenByControlledFilter = (planFilter !== "all" && slice.plan !== planFilter)
      || (openOnly && slice.state === "merged");
    if (!hiddenByControlledFilter) {
      if (statusFilter !== "all" && !matchesStatusFilter(slice, statusFilter)) {
        statusFilter = "all";
        needsRender = true;
      }
      if (searchQuery && !matchesSliceQuery(slice, searchQuery, planNames.get(slice.plan))) {
        searchQuery = "";
        searchInput.value = "";
        syncSearchClear();
        needsRender = true;
      }
    }

    selected = ref;
    if (needsRender) {
      renderAll({ preserveFocus: !jump });
    } else {
      applySelectionHighlights();
      renderInspector();
    }
    if (notify && typeof currentOptions.onSelect === "function") {
      currentOptions.onSelect(ref);
    }
    if (notify && !currentOptions.inspectorEl) {
      openStandaloneSheet();
    }
    if (jump) focusInspector();
    return true;
  }

  function renderPlanHeader(planMeta: PlanProgress) {
    const hdr = make("div", { class: "plan-hdr" });
    hdr.append(make("strong", {}, planMeta.title));

    const prog = make("span", { class: "plan-prog" });
    prog.append(make("span", {}, String(planMeta.merged) + "/" + String(planMeta.total) + " merged"));
    if (planMeta.inProgress > 0) {
      prog.append(make("span", { class: "plan-prog-active" }, "· " + String(planMeta.inProgress) + " in progress"));
    }
    const bar = make("span", { class: "prog-bar", "aria-hidden": "true" });
    const fill = make("i");
    fill.style.setProperty("--w", String(planMeta.pct) + "%");
    bar.append(fill);
    prog.append(bar);
    hdr.append(prog);
    return hdr;
  }

  function renderSliceRow(slice: Slice) {
    const node = button(undefined, {
      class: "slice-row",
      "data-ref": slice.ref,
      "data-slice": slice.ref,
      "data-state": slice.state,
      "aria-pressed": String(slice.ref === selected),
      title: slice.title,
    }, () => selectInternal(slice.ref, { jump: isNarrowViewport(), notify: true }));

    const textCol = make("span", { class: "slice-row-main" });
    textCol.append(
      make("span", { class: "ref" }, slice.ref),
      make("span", { class: "stitle" }, slice.title),
    );
    node.append(textCol, createTagNode(slice));
    sliceNodes.set(slice.ref, node);
    return node;
  }

  function renderBoardCard(slice: Slice, showTag = false) {
    const node = button(undefined, {
      class: "card",
      "data-ref": slice.ref,
      "data-slice": slice.ref,
      "data-state": slice.state,
      "aria-pressed": String(slice.ref === selected),
      title: slice.title,
    }, () => selectInternal(slice.ref, { jump: isNarrowViewport(), notify: true }));

    node.append(
      make("span", { class: "ref" }, slice.ref),
      make("span", { class: "stitle" }, slice.title),
    );
    if (showTag || slice.state === "authorized" || ARCHIVED_STATES.has(slice.state)) {
      const tagRow = make("div", { class: "card-tags" });
      tagRow.append(createTagNode(slice));
      node.append(tagRow);
    }
    sliceNodes.set(slice.ref, node);
    return node;
  }

  function renderListView(filtered: FilteredSlices) {
    const container = make("div", { class: "list-view" });
    const grouped = new Map<string, Slice[]>();
    for (const slice of filtered.slices) {
      if (!grouped.has(slice.plan)) grouped.set(slice.plan, []);
      grouped.get(slice.plan)?.push(slice);
    }

    for (const planMeta of planProgress.plans) {
      const list = grouped.get(planMeta.name);
      if (!list?.length) continue;
      const group = make("section", { class: "plan-group" });
      group.append(renderPlanHeader(planMeta));
      for (const slice of list) group.append(renderSliceRow(slice));
      container.append(group);
    }

    if (!filtered.slices.length) {
      const empty = make("div", { class: "slice-empty", role: "status" });
      if (openOnly && filtered.mergedCount > 0 && !searchQuery) {
        empty.append(
          make("p", { class: "dim" }, "All " + String(filtered.mergedCount) + " slices in this view are merged."),
        );
        if (isOpenOnlyControlled()) {
          empty.append(make("p", { class: "dim" }, "Switch to Include merged above to view them."));
        } else {
          empty.append(button("Include merged (" + String(filtered.mergedCount) + ")", { class: "slice-action-btn" }, () => {
            openOnly = false;
            boardMergedExpanded = true;
            renderAll();
          }));
        }
      } else {
        empty.append(make("p", { class: "dim" }, "No slices match this filter."));
      }
      container.append(empty);
    }

    return container;
  }

  function renderBoardView() {
    const model = groupBoardLanes(snapshot, {
      planFilter,
      openOnly,
      query: searchQuery,
      mergedExpanded: boardMergedExpanded,
    });
    const wrap = make("div", { class: "board-view" });
    const board = make("div", {
      class: model.lanes.length > 3 ? "board has-archived" : "board",
    });

    for (const lane of model.lanes) {
      const section = make("section", { class: "lane", "data-lane": lane.id, "data-tone": lane.tone });
      const headerRow = make("div", { class: "lane-h" });
      headerRow.append(
        make("span", { class: "lane-title" }, lane.label),
        make("span", { class: "lane-count" }, String(lane.slices.length)),
      );
      const list = make("div", { class: "lane-list", "data-lane": lane.id });
      if (lane.slices.length) {
        for (const slice of lane.slices) list.append(renderBoardCard(slice));
      } else {
        list.append(make("span", { class: "lane-empty" }, "None"));
      }
      section.append(headerRow, list);
      board.append(section);
    }
    wrap.append(board);

    if (model.merged.totalInPlan > 0) {
      const bannerCount = searchQuery
        ? String(model.merged.count) + "/" + String(model.merged.totalInPlan)
        : String(model.merged.count);
      const bannerText = model.merged.expanded
        ? "Merged (" + bannerCount + ")"
        : "Merged (" + bannerCount + ") collapsed — keeps lanes & sticky inspector crisp";
      const toggleText = model.merged.expanded ? "Hide merged ▾" : "Show merged ▸";
      const banner = button(undefined, {
        class: "merged-banner",
        "aria-expanded": String(model.merged.expanded),
        "data-toggle-merged": "1",
      }, () => {
        boardMergedExpanded = !boardMergedExpanded;
        renderWorkspace();
      });
      banner.append(
        make("span", {}, bannerText),
        make("span", { class: "merged-toggle" }, toggleText),
      );
      wrap.append(banner);

      if (model.merged.expanded) {
        const mergedSection = make("section", {
          class: "lane merged-lane",
          "data-lane": "merged",
          "data-tone": "sky",
        });
        const mergedList = make("div", { class: "lane-list merged-grid", "data-lane": "merged" });
        if (model.merged.slices.length) {
          for (const slice of model.merged.slices) mergedList.append(renderBoardCard(slice, true));
        } else {
          mergedList.append(make("span", { class: "lane-empty" }, "No merged slices match this search."));
        }
        mergedSection.append(mergedList);
        wrap.append(mergedSection);
      }
    }

    return wrap;
  }

  function renderGraphNode(slice: Slice, externalDeps: ExternalDependency[] | undefined, isSearchMatch: boolean) {
    const classes = ["g-node"];
    if (slice.state === "merged") classes.push("merged");
    if (isSearchMatch) classes.push("search-match");
    const node = button(undefined, {
      class: classes.join(" "),
      "data-ref": slice.ref,
      "data-slice": slice.ref,
      "data-state": slice.state,
      "aria-pressed": String(slice.ref === selected),
      title: slice.title,
    }, () => selectInternal(slice.ref, { jump: isNarrowViewport(), notify: true }));

    node.append(
      make("span", { class: "ref" }, slice.ref),
      make("span", { class: "stitle" }, slice.title),
    );
    const metaRow = make("div", { class: "g-node-meta" });
    metaRow.append(createTagNode(slice));
    if (externalDeps?.length) {
      for (const ext of externalDeps) {
        const badge = make("span", {
          class: "ext-badge " + (ext.resolved ? "ext-resolved" : "ext-waiting"),
          title: "External prerequisite: " + ext.target + (ext.resolved ? " (Merged)" : " (Waiting)"),
        }, "↗ " + ext.target);
        metaRow.append(badge);
      }
    }
    node.append(metaRow);
    sliceNodes.set(slice.ref, node);
    return node;
  }

  function drawGraphEdges(image: SVGSVGElement, edges: Edge[], positions: Map<string, Position>, width: number, height: number) {
    for (const edge of edges) {
      const source = positions.get(edge.from);
      const target = positions.get(edge.to);
      if (!source || !target) continue;
      const start = source.x + width;
      const y = source.y + height / 2;
      const ahead = target.x > source.x;
      const end = ahead ? target.x : target.x + width;
      const targetY = target.y + height / 2;
      const bend = ahead ? (start + end) / 2 : start + 30;
      const endY = edge.from === edge.to ? targetY + 20 : targetY;
      const tip = ahead ? end - 8 : end + 8;
      const group = svgShape("g", {
        class: edge.resolved ? "edge" : "edge waiting",
        "data-edge": edge.from + "->" + edge.to,
      });
      group.append(
        svgShape("path", {
          d: `M${String(start)} ${String(y)} C${String(bend)} ${String(y)} ${String(bend)} ${String(endY)} ${String(tip)} ${String(endY)}`,
        }),
        svgShape("polygon", {
          points: `${String(end)},${String(endY)} ${String(tip)},${String(endY - 5)} ${String(tip)},${String(endY + 5)}`,
        }),
      );
      image.append(group);
      edgeNodes.push([edge, group]);
    }
  }

  function renderGraphView() {
    graphState = buildScopedGraph(snapshot, { planFilter, openOnly });
    const wrap = make("div", { class: "graph-wrap" });

    const bar = make("div", { class: "graph-bar" });
    const scopeEl = make("span", { class: "graph-scope" }, "Scoped to: ");
    scopeEl.append(make("strong", {}, graphState.scopeLabel));
    if (graphState.hiddenCompletedPlans > 0) {
      scopeEl.append(make("span", { class: "graph-note" },
        " · " + countWord(graphState.hiddenCompletedPlans, "completed plan") + " hidden"));
    }

    const legend = make("span", { class: "graph-legend" });
    const mergedLeg = make("span", { class: "graph-legend-item" });
    mergedLeg.append(make("i", { class: "graph-leg-line", "aria-hidden": "true" }), "Merged prereq");
    const waitLeg = make("span", { class: "graph-legend-item" });
    waitLeg.append(make("i", { class: "graph-leg-line dash", "aria-hidden": "true" }), "Waiting");
    legend.append(mergedLeg, waitLeg);
    bar.append(scopeEl, legend);
    wrap.append(bar);

    if (!graphState.slices.length) {
      const empty = make("div", { class: "slice-empty", role: "status" });
      if (openOnly && snapshot.slices.length > 0) {
        empty.append(
          make("p", { class: "dim" }, "No active plans to graph in Open-only mode."),
        );
        if (isOpenOnlyControlled()) {
          empty.append(make("p", { class: "dim" }, "Switch to Include merged above to view completed plans."));
        } else {
          empty.append(button("Include merged plans", { class: "slice-action-btn" }, () => {
            openOnly = false;
            boardMergedExpanded = true;
            renderAll();
          }));
        }
      } else {
        empty.append(make("p", { class: "dim" }, "No slices in this plan scope."));
      }
      wrap.append(empty);
      return wrap;
    }

    const hasQuery = Boolean(searchQuery.trim());
    const matchingRefs = new Set(
      graphState.slices
        .filter((slice) => matchesSliceQuery(slice, searchQuery, planNames.get(slice.plan)))
        .map((slice) => slice.ref),
    );
    if (hasQuery) {
      scopeEl.append(make("span", { class: "graph-note" },
        " · " + (matchingRefs.size ? countWord(matchingRefs.size, "match").replace("matchs", "matches") : "No matches")));
    }

    if (graphState.columns.length) {
      const hasExternal = graphState.externalDepsByRef.size > 0;
      const width = 196;
      const height = hasExternal ? 104 : 90;
      const gapX = 52;
      const gapY = 12;
      const viewport = make("div", {
        class: "viewport",
        tabindex: "0",
        role: "region",
        "aria-label": "Dependency graph",
      });
      const chart = make("div", { class: "graph" });
      const positions = new Map<string, Position>();
      const rows = Math.max(...graphState.columns.map((col) => col.length));
      chart.style.gridTemplateColumns = "repeat(" + String(graphState.columns.length) + ", " + String(width) + "px)";
      chart.style.gridAutoRows = String(height) + "px";
      chart.style.gap = String(gapY) + "px " + String(gapX) + "px";
      chart.style.paddingRight = String(gapX / 2) + "px";

      const image = svgShape("svg", {
        class: "graph-svg",
        width: graphState.columns.length * (width + gapX) - gapX / 2,
        height: rows * (height + gapY) - gapY,
        "aria-hidden": "true",
      });
      chart.append(image);

      graphState.columns.forEach((column, colIdx) => {
        column.forEach((ref, rowIdx) => {
          const slice = byRef.get(ref);
          if (!slice) return;
          const node = renderGraphNode(
            slice,
            graphState?.externalDepsByRef.get(ref),
            hasQuery && matchingRefs.has(ref),
          );
          positions.set(ref, { x: colIdx * (width + gapX), y: rowIdx * (height + gapY) });
          node.style.gridArea = String(rowIdx + 1) + " / " + String(colIdx + 1);
          node.style.height = String(height) + "px";
          chart.append(node);
        });
      });

      drawGraphEdges(image, graphState.edges, positions, width, height);
      viewport.append(chart);
      wrap.append(viewport);
    }

    if (graphState.independent.length) {
      const indHeading = make("h3", { class: "graph-foot" },
        graphState.columns.length ? "Independent slices" : "Slices in scope (no intra-plan dependencies)");
      const grid = make("div", { class: "independent" });
      for (const ref of graphState.independent) {
        const slice = byRef.get(ref);
        if (!slice) continue;
        grid.append(renderGraphNode(
          slice,
          graphState.externalDepsByRef.get(ref),
          hasQuery && matchingRefs.has(ref),
        ));
      }
      wrap.append(indHeading, grid);
    }

    return wrap;
  }

  function applySelectionHighlights() {
    for (const [ref, node] of sliceNodes) {
      node.setAttribute("aria-pressed", String(ref === selected));
    }

    if (view !== "graph" || !graphState) return;
    const hasConnectedSelection = Boolean(selected && graphState.connected.has(selected));
    const hasQuery = Boolean(searchQuery.trim());
    const chain = hasConnectedSelection
      ? computeDependencyChain(graphState.edges, selected)
      : null;

    for (const [ref, node] of sliceNodes) {
      if (chain) {
        const inChain = chain.chain.has(ref);
        node.classList.toggle("chain-upstream", chain.upstream.has(ref));
        node.classList.toggle("chain-downstream", chain.downstream.has(ref));
        node.classList.toggle("dimmed", !inChain);
      } else {
        node.classList.remove("chain-upstream", "chain-downstream");
        if (hasQuery) {
          node.classList.toggle("dimmed", !node.classList.contains("search-match"));
        } else {
          node.classList.remove("dimmed");
        }
      }
    }

    for (const [edge, group] of edgeNodes) {
      const key = edge.from + "->" + edge.to;
      if (chain) {
        const related = chain.edges.has(key);
        group.classList.toggle("related", related);
        group.classList.toggle("dimmed", !related);
      } else {
        group.classList.remove("related", "dimmed");
      }
    }
  }

  function addFact(facts: HTMLElement, label: string, value: string | Node | null) {
    const row = make("div", { class: "fact-row" });
    const dt = make("dt", {}, label);
    const dd = make("dd");
    if (value !== null) dd.append(value);
    row.append(dt, dd);
    facts.append(row);
  }

  function renderFactList<T>(values: readonly T[], renderItem: (item: HTMLElement, value: T) => void) {
    if (!values.length) return make("span", { class: "fact-none" }, "None");
    const list = make("ul", { class: "fact-list" });
    for (const value of values) {
      const item = make("li", { class: "fact-item" });
      renderItem(item, value);
      list.append(item);
    }
    return list;
  }

  function refButton(ref: string, currentPlan: string, section = "") {
    const target = byRef.get(ref);
    const label = target ? ref + " · " + target.title : ref;
    const node = button(label, {
      class: "insp-link",
      "data-insp-ref": ref,
      "data-insp-section": section || undefined,
    }, () => selectInternal(ref, { jump: true, notify: true, fromInspector: true }));
    if (target && currentPlan && target.plan !== currentPlan) {
      node.setAttribute("data-cross-plan", target.plan);
    }
    return node;
  }

  function renderInspector() {
    const target = getInspectorTarget();
    const slice = selected ? byRef.get(selected) : null;
    if (!slice) {
      const emptyHead = make("div", { class: "insp-head" });
      emptyHead.append(
        make("span", {}, "Slice"),
        make("span", { class: "sticky-tag" }, "Sticky"),
      );
      target.replaceChildren(
        emptyHead,
        make("p", { class: "insp-desc" }, "No slices available in this project."),
      );
      return;
    }

    const wrapper = make("div", { class: "slice-insp", "data-state": slice.state });

    const head = make("div", { class: "insp-head" });
    head.append(
      make("span", {}, slice.ref),
      make("span", { class: "sticky-tag" }, "Sticky"),
    );

    const titleNode = make("h4", { class: "insp-title", tabindex: "-1" }, slice.title);

    const planTitle = nonempty(planNames.get(slice.plan)) ?? slice.plan;
    const statusRow = make("div", { class: "slice-insp-meta" });
    statusRow.append(
      createTagNode(slice),
      make("span", { class: "slice-insp-plan" }, planTitle),
    );

    wrapper.append(head, titleNode, statusRow);

    const hiddenByPlan = planFilter !== "all" && slice.plan !== planFilter;
    const hiddenByOpenOnly = openOnly && slice.state === "merged" && (
      view === "list"
      || (view === "board" && !boardMergedExpanded)
      || (view === "graph" && (!graphState?.scopedSet.has(slice.ref)))
    );
    let filterNote = "";
    if (hiddenByPlan && hiddenByOpenOnly) {
      filterNote = "In plan " + planTitle + " and hidden by current Open only filter (switch Plan and scope filters to view in list/board/graph)";
    } else if (hiddenByPlan) {
      filterNote = "In plan " + planTitle + " (switch Plan filter to view in list/board/graph)";
    } else if (hiddenByOpenOnly) {
      filterNote = "Hidden by current Open only filter";
    }
    if (filterNote) {
      wrapper.append(make("p", { class: "slice-insp-note", role: "status" }, filterNote));
    }

    if (slice.summary) {
      wrapper.append(make("p", { class: "insp-desc" }, slice.summary));
    }

    const facts = make("dl", { class: "facts slice-facts" });
    addFact(facts, "Status", STATE_LABELS.get(slice.state) ?? slice.state);
    if (slice.state === "authorized") {
      addFact(
        facts,
        "Readiness",
        make("span", { class: slice.ready ? "ready" : "waiting" }, slice.ready ? "Ready to build" : "Blocked"),
      );
    }
    if (slice.authorizedOn) addFact(facts, "Authorized", slice.authorizedOn);
    if (slice.gates) addFact(facts, "Gates", slice.gates);
    if (slice.merge) addFact(facts, "Merge", slice.merge);

    const planValue = slice.planUrl
      ? externalLink(slice.planUrl, "Open plan section")
      : (slice.path ? slice.path + (slice.anchor ? "#" + slice.anchor : "") : slice.plan);
    addFact(facts, "Plan", planValue);

    if (slice.prs.length) {
      addFact(facts, "Delivered in", renderFactList(slice.prs, (item, pr) => {
        const label = "PR #" + String(pr.number);
        item.append(pr.url ? externalLink(pr.url, label) : label);
      }));
    }

    if (cycleByRef.has(slice.ref)) {
      addFact(facts, "Cycle", renderFactList(cycleByRef.get(slice.ref) ?? [], (item, ref) => {
        item.append(refButton(ref, slice.plan, "cycle"));
      }));
    }

    addFact(facts, "Depends on", renderFactList(slice.dependsOn, (item, dependency) => {
      if (!dependency.target) {
        item.append(
          make("span", {}, dependency.text || "Unresolved"),
          make("span", { class: "fact-status waiting" }, "Unresolved"),
        );
      } else {
        item.append(
          refButton(dependency.target, slice.plan, "depends"),
          make("span", { class: "fact-status " + (dependency.resolved ? "ready" : "waiting") },
            dependency.resolved ? "Merged" : "Waiting"),
        );
      }
    }));

    const depsOut = dependents.get(slice.ref) ?? [];
    addFact(facts, "Dependents", renderFactList(depsOut, (item, edge) => {
      item.append(refButton(edge.to, slice.plan, "dependents"));
    }));

    wrapper.append(facts);
    target.replaceChildren(wrapper);
  }

  function isNodeInside(container: Node | null | undefined, target: Node | null | undefined) {
    if (!container || !target) return false;
    if (typeof container.contains === "function") return container.contains(target);
    let cursor: Node | null = target;
    while (cursor) {
      if (cursor === container) return true;
      cursor = cursor.parentNode;
    }
    return false;
  }

  function canRestoreFocus() {
    const active = doc.activeElement;
    if (!active) return true;
    if (active === doc.body || active === doc.documentElement) return true;
    return isNodeInside(root, active) || isNodeInside(getInspectorTarget(), active);
  }

  function captureFocus(): FocusInfo | null {
    const active = doc.activeElement;
    if (!active) return null;
    const inspTarget = getInspectorTarget();
    const inRoot = isNodeInside(root, active);
    const inInspector = isNodeInside(inspTarget, active);
    if (!inRoot && !inInspector) return null;

    if (active === searchInput) {
      return {
        kind: "search",
        start: Number.isInteger(searchInput.selectionStart) ? searchInput.selectionStart : null,
        end: Number.isInteger(searchInput.selectionEnd) ? searchInput.selectionEnd : null,
      };
    }
    if (active === planSelect) return { kind: "plan-select" };
    if (active === searchClearBtn) return { kind: "search-clear" };

    const filterKey = active.getAttribute("data-filter");
    if (filterKey) return { kind: "status-chip", key: filterKey };
    const scopeKey = active.getAttribute("data-scope");
    if (scopeKey) return { kind: "scope-chip", key: scopeKey };
    const modeKey = active.getAttribute("data-mode");
    if (modeKey) return { kind: "mode-btn", key: modeKey };
    if (active.getAttribute("data-toggle-merged")) return { kind: "merged-banner" };

    const ref = active.getAttribute("data-ref");
    if (ref) return { kind: "slice-node", ref, view };

    if (inInspector) {
      const inspRef = active.getAttribute("data-insp-ref");
      if (inspRef) {
        return {
          kind: "insp-link",
          ref: inspRef,
          section: active.getAttribute("data-insp-section") ?? "",
        };
      }
      if (active.classList.contains("insp-title")) return { kind: "insp-title" };
    }
    return null;
  }

  function captureUiState(preserveFocus = true) {
    const laneScroll = new Map<string, number>();
    for (const laneList of workspace.querySelectorAll(".lane-list")) {
      const id = laneList.getAttribute("data-lane");
      if (id) laneScroll.set(id, laneList.scrollTop || 0);
    }
    const viewport = workspace.querySelector(".viewport");
    const graphScroll = viewport
      ? { left: viewport.scrollLeft || 0, top: viewport.scrollTop || 0 }
      : null;
    return {
      laneScroll,
      graphScroll,
      focus: preserveFocus ? captureFocus() : null,
    };
  }

  function restoreScrollPositions({ laneScroll, graphScroll }: UiState) {
    if (laneScroll.size) {
      for (const laneList of workspace.querySelectorAll(".lane-list")) {
        const id = laneList.getAttribute("data-lane");
        if (id && laneScroll.has(id)) laneList.scrollTop = laneScroll.get(id) ?? 0;
      }
    }
    if (graphScroll) {
      const viewport = workspace.querySelector(".viewport");
      if (viewport) {
        viewport.scrollLeft = graphScroll.left;
        viewport.scrollTop = graphScroll.top;
      }
    }
  }

  function findFocusTarget(focusInfo: FocusInfo | null) {
    if (!focusInfo) return null;
    if (focusInfo.kind === "search") return searchInput;
    if (focusInfo.kind === "plan-select") return planWrap.hidden ? null : planSelect;
    if (focusInfo.kind === "search-clear") return searchClearBtn.hidden ? null : searchClearBtn;
    if (focusInfo.kind === "status-chip") {
      return [...statusChipsEl.children].find((node) => node.getAttribute("data-filter") === focusInfo.key) ?? null;
    }
    if (focusInfo.kind === "scope-chip") {
      return standaloneScope.hidden
        ? null
        : ([...standaloneScope.children].find((node) => node.getAttribute("data-scope") === focusInfo.key) ?? null);
    }
    if (focusInfo.kind === "mode-btn") {
      return [...modes.children].find((node) => node.getAttribute("data-mode") === focusInfo.key) ?? null;
    }
    if (focusInfo.kind === "merged-banner") {
      return workspace.querySelector(".merged-banner") ?? null;
    }
    if (focusInfo.kind === "slice-node") {
      return focusInfo.view === view ? (sliceNodes.get(focusInfo.ref) ?? null) : null;
    }
    const inspTarget = getInspectorTarget();
    if (focusInfo.kind === "insp-link") {
      const links = [...inspTarget.querySelectorAll(".insp-link")];
      return links.find((node) => (
        node.getAttribute("data-insp-ref") === focusInfo.ref
        && (!focusInfo.section || node.getAttribute("data-insp-section") === focusInfo.section)
      )) ?? links.find((node) => node.getAttribute("data-insp-ref") === focusInfo.ref) ?? null;
    }
    return inspTarget.querySelector(".insp-title");
  }

  function restoreFocus(focusInfo: FocusInfo | null) {
    if (!focusInfo || !canRestoreFocus()) return;
    const target = findFocusTarget(focusInfo);
    if (!target) return;
    focusNoScroll(target);
    if (
      focusInfo.kind === "search"
      && target === searchInput
      && typeof searchInput.setSelectionRange === "function"
      && focusInfo.start !== null
      && focusInfo.end !== null
    ) {
      try {
        searchInput.setSelectionRange(focusInfo.start, focusInfo.end);
      } catch {
        // Ignore selection range errors on non-selectable inputs.
      }
    }
  }

  function applyRestoredState(saved: UiState) {
    restoreScrollPositions(saved);
    restoreFocus(saved.focus);
  }

  function scheduleDeferredRestore(saved: UiState) {
    cancelPendingRestore();
    const token = restoreToken;
    const hasScroll = (saved.graphScroll !== null && (saved.graphScroll.left > 0 || saved.graphScroll.top > 0))
      || [...saved.laneScroll.values()].some((value) => value > 0);
    if (!saved.focus && !hasScroll) return;

    const run = () => {
      if (token !== restoreToken || !root.isConnected) return;
      applyRestoredState(saved);
    };

    if (typeof globalThis.queueMicrotask === "function") {
      globalThis.queueMicrotask(run);
    } else {
      void Promise.resolve().then(run);
    }

    if (typeof globalThis.requestAnimationFrame === "function") {
      pendingRafId = globalThis.requestAnimationFrame(() => {
        pendingRafId = null;
        run();
      });
    }
  }

  function renderWorkspace({ saved, preserveFocus = true }: { saved?: UiState; preserveFocus?: boolean } = {}) {
    const uiState = saved ?? captureUiState(preserveFocus);
    sliceNodes = new Map();
    edgeNodes = [];
    graphState = null;

    if (!snapshot.slices.length) {
      statusChipsEl.replaceChildren();
      statusChipsEl.hidden = true;
      workspace.replaceChildren(make("p", { class: "panel dim", role: "status" }, "No slices in this project."));
      renderInspector();
      applyRestoredState(uiState);
      scheduleDeferredRestore(uiState);
      return;
    }

    const filtered = filterSlices(snapshot, {
      planFilter,
      openOnly,
      statusFilter,
      query: searchQuery,
    });
    renderStatusChips(filtered);

    if (!selected || !byRef.has(selected)) {
      selected = pickDefaultSelection();
    }

    let surface;
    if (view === "board") surface = renderBoardView();
    else if (view === "graph") surface = renderGraphView();
    else surface = renderListView(filtered);

    workspace.replaceChildren(surface);
    applySelectionHighlights();
    renderInspector();
    applyRestoredState(uiState);
    scheduleDeferredRestore(uiState);
  }

  function renderAll({ preserveFocus = true } = {}) {
    const saved = captureUiState(preserveFocus);
    syncLayoutChrome();
    renderHeader();
    renderNotices();
    renderWorkspace({ saved, preserveFocus });
  }

  function update(nextSnapshot?: unknown, nextOptions?: ViewOptions) {
    if (nextOptions && typeof nextOptions === "object") {
      currentOptions = { ...currentOptions, ...nextOptions };
      if (typeof nextOptions.planFilter === "string") {
        planFilter = nextOptions.planFilter || "all";
      }
      if (typeof nextOptions.openOnly === "boolean") {
        const openOnlyChanged = nextOptions.openOnly !== lastOptionOpenOnly;
        openOnly = nextOptions.openOnly;
        lastOptionOpenOnly = nextOptions.openOnly;
        if (openOnlyChanged) {
          boardMergedExpanded = !openOnly;
        }
        if (openOnly && statusFilter === "merged") statusFilter = "all";
      }
    }

    if (nextSnapshot !== undefined) {
      reindexSnapshot(nextSnapshot);
    }

    if (planFilter !== "all" && !planNames.has(planFilter)) {
      planFilter = "all";
    }
    if (selected && !byRef.has(selected)) {
      selected = pickDefaultSelection();
    }

    renderAll();
  }

  function setView(mode: unknown) {
    const next = normalizeViewMode(mode);
    if (!next || next === view) return false;
    view = next;
    renderAll();
    return true;
  }

  function select(ref: string, jump = false) {
    return selectInternal(ref, { jump, notify: false, fromInspector: false });
  }

  renderAll();

  return {
    update,
    select,
    setView,
    renderInspector,
  };
}
