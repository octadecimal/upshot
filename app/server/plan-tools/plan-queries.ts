// Read-only queries over docs/plans: every slice's status, and which authorized slices are ready to start.
import { parseArgs } from "node:util";
import { checkPlanDocs, namedRef, namedSlice, parsePlans, slicesWithoutSummary, type PlanDocument, type PlanInfo, type PlanOptions, type PlanSlice } from "./plan-status.ts";
import type { DefaultPlanHistory, SliceBranch, SliceDelivery } from "./plan-history.ts";
import { checkTouches, touchesText } from "./plan-touches.ts";

export interface ResolvedDependency { text: string; resolved: boolean; target?: string | null }
interface SliceEvidence {
  state: PlanSlice["state"] | "merged, unconfirmed" | "reverted";
  source: "file" | "git" | "unconfirmed";
  deliveries: SliceDelivery[];
  revertedBy: string | null;
  branch?: SliceBranch;
  firstChangedAt: string | null;
  lastChangedAt: string | null;
  unconfirmedReason?: string;
}
interface QueryRow {
  plan: string;
  slice: PlanSlice;
  evidence: SliceEvidence;
  dependsOn: ResolvedDependency[];
  historyBlocker: string | null;
  ready: boolean;
  reasons: string[];
}

const LINK = /\[[^\]]*\]\(([^)]*)\)/;
const OPEN_STATES = ["proposed", "authorized", "in progress"];
const STALE_AFTER_MS = 14 * 24 * 60 * 60 * 1000;
export const USAGE = [
  "Usage:",
  "  upshot plans check",
  "  upshot plans status [plan | plan/id] [--merged <plan/id>@<commit>]... [--json]",
  "  upshot plans ready [--all] [--merged <plan/id>@<commit>]... [--json]",
  "  upshot plans stale [--json]",
  "  upshot plans touches <plan/id>... [--base <ref>] [--json]",
].join("\n");

function dependencyTarget(item: string, plan: PlanInfo, plans: readonly PlanInfo[]) {
  const id = namedSlice(item);
  if (id !== undefined) return plan.slices.find((slice) => slice.id === id);
  const ref = namedRef(item);
  if (ref !== undefined) {
    const owner = plans.find((candidate) => candidate.name === `${ref.plan}.md`);
    if (owner !== undefined) return owner.slices.find((slice) => slice.id === ref.id);
  }
  const target = LINK.exec(item)?.[1];
  if (target === undefined) return undefined;
  const [file = "", anchor] = target.split("#");
  if (anchor === undefined || anchor === "" || file.includes("://")) return undefined;
  const name = file.replace(/^\.\//, "");
  const owner = name === "" ? plan : plans.find((candidate) => candidate.name === name);
  return owner?.slices.find((slice) => slice.anchor === anchor);
}

/** Deliveries the caller confirmed on the host: each slice reference with the full merge commit. */
export type ConfirmedMerges = ReadonlyMap<string, string>;
const CONFIRMED = /^([a-z0-9][a-z0-9-]*\/(?:\d+[a-z]?|[A-Z][a-z]?))@([0-9a-f]{40}|[0-9a-f]{64})$/;

/** Reads `<plan>/<id>@<full commit>` values. Anything else, or two commits for one slice, is an error. */
export function confirmedMerges(values: readonly string[]): ConfirmedMerges {
  const found = new Map<string, string>();
  for (const value of values) {
    const [, ref, commit] = CONFIRMED.exec(value) ?? [];
    if (ref === undefined || commit === undefined) throw new Error(`--merged takes <plan>/<id>@<full commit SHA>, not ${value || "nothing"}.`);
    if ((found.get(ref) ?? commit) !== commit) throw new Error(`--merged names two commits for ${ref}.`);
    found.set(ref, commit);
  }
  return found;
}

function standingDelivery(deliveries: readonly SliceDelivery[]) {
  const last = deliveries.findLast(({ partial }) => !partial);
  return last?.revertedBy === null ? last : undefined;
}

function evidenceFor(
  plan: PlanInfo, slice: PlanSlice, history: DefaultPlanHistory | null | undefined, confirmed: string | undefined,
): SliceEvidence {
  const historyEvidence = history?.slice(slice);
  const issue = history?.issue(plan.name) ?? null;
  const dates = history?.dates.get(plan.name);
  const deliveries = historyEvidence?.deliveries ?? [];
  const revertedBy = issue === null ? historyEvidence?.revert ?? null : null;
  const wasDelivered = historyEvidence?.delivered === true && OPEN_STATES.includes(slice.state);
  const open = issue === null && revertedBy === null && !wasDelivered;
  const branch = open && (slice.state === "authorized" || slice.state === "in progress") ? history?.branch(slice) ?? null : null;
  // The caller's word counts only for the last full delivery, while it stands, whatever the plan says.
  const named = confirmed !== undefined && issue === null && revertedBy === null &&
    historyEvidence?.delivered === true && standingDelivery(deliveries)?.commit === confirmed;
  const unrecorded = wasDelivered ? named ? "merged" : "merged, unconfirmed" : null;
  const state = issue !== null ? slice.state : revertedBy !== null ? "reverted" : unrecorded ?? (branch === null ? slice.state : "in progress");
  if (confirmed !== undefined && !(named && state === "merged")) {
    throw new Error(`--merged ${slice.ref}@${confirmed}: ${issue ?? (history ? "default branch history shows no delivery by that commit that still stands" : "default branch history unavailable")}.`);
  }
  return {
    state,
    source: state !== slice.state ? "git" : issue !== null || history === null ? "unconfirmed" : "file",
    deliveries,
    revertedBy,
    ...(branch === null ? {} : { branch }),
    firstChangedAt: dates?.firstChangedAt ?? null,
    lastChangedAt: dates?.lastChangedAt ?? null,
    ...(issue === null ? {} : { unconfirmedReason: issue }),
  };
}

function rows(
  plans: readonly PlanInfo[], dependencyTargets = false, history?: DefaultPlanHistory | null, confirmed: ConfirmedMerges = new Map(),
): QueryRow[] {
  const slices = plans.flatMap((plan) => plan.slices.map((slice) => ({
    plan, slice, evidence: evidenceFor(plan, slice, history, confirmed.get(slice.ref)),
  })));
  const evidenceByRef = new Map(slices.map(({ slice, evidence }) => [slice.ref, evidence]));
  const unknown = [...confirmed.keys()].find((ref) => !evidenceByRef.has(ref));
  if (unknown !== undefined) throw new Error(`Unknown slice: ${unknown}.`);
  return slices.map(({ plan, slice, evidence }) => {
    const dependsOn = slice.dependsOn.map((text) => {
      const target = dependencyTarget(text, plan, plans);
      const targetEvidence = target === undefined ? undefined : evidenceByRef.get(target.ref);
      return {
        text,
        resolved: targetEvidence?.state === "merged" && targetEvidence.source !== "unconfirmed",
        ...(dependencyTargets ? { target: target?.ref ?? null } : {}),
      };
    });
    const historyBlocker = evidence.source === "unconfirmed"
      ? evidence.unconfirmedReason ?? "default branch history unavailable"
      : evidence.state === "reverted" || evidence.state === "merged, unconfirmed" ? evidence.state : null;
    const reasons = [
      ...(historyBlocker === null ? [] : [historyBlocker]),
      ...(slice.gates === null ? [] : [`gates: ${slice.gates}`]),
      ...dependsOn.filter((item) => !item.resolved).map((item) => `waits on: ${item.text}`),
    ];
    return { plan: plan.name, slice, evidence, dependsOn, historyBlocker, ready: evidence.state === "authorized" && reasons.length === 0, reasons };
  });
}

/** Every slice, in file order, only one plan's (by file name, with or without .md), or only the slice with a given ref. Undefined for an unknown plan or ref. */
export function statusSlices(
  plans: readonly PlanInfo[], plan?: string, { dependencyTargets = false, history, confirmed }: {
    dependencyTargets?: boolean; history?: DefaultPlanHistory | null; confirmed?: ConfirmedMerges;
  } = {},
) {
  if (plan === undefined) return rows(plans, dependencyTargets, history, confirmed);
  if (plan.includes("/")) {
    const found = rows(plans, dependencyTargets, history, confirmed).filter((row) => row.slice.ref === plan);
    return found.length === 0 ? undefined : found;
  }
  const name = plan.endsWith(".md") ? plan : `${plan}.md`;
  // Dependencies resolve against every plan, so filter the rows rather than the plans.
  return plans.some((candidate) => candidate.name === name)
    ? rows(plans, dependencyTargets, history, confirmed).filter((row) => row.plan === name)
    : undefined;
}

/** Ready slices, or with `all`, every authorized slice with the reasons it is not ready. */
export function readySlices(plans: readonly PlanInfo[], all: boolean, history?: DefaultPlanHistory | null, confirmed?: ConfirmedMerges) {
  return rows(plans, false, history, confirmed).filter((row) => row.evidence.state === "authorized" && (all || row.ready));
}

/**
 * Proposed slices in plans unchanged for 14 days, and merged slices with no summary. A plan whose
 * history is unknown or unconfirmed lists nothing and is named as unchecked.
 */
function staleSlices(
  plans: readonly PlanInfo[], documents: readonly PlanDocument[], history: DefaultPlanHistory | null, now = Date.now(),
) {
  const unchecked: { plan: string; reason: string }[] = [];
  const slices = plans.flatMap((plan) => {
    const issue = history === null ? "default branch history unavailable" : history.issue(plan.name);
    if (issue !== null) {
      unchecked.push({ plan: plan.name, reason: issue });
      return [];
    }
    if (plan.state === "superseded") return [];
    const unsummarized = slicesWithoutSummary(documents.find(({ name }) => name === plan.name)?.text ?? "", plan.slices);
    return (statusSlices(plans, plan.name, { history }) ?? []).flatMap(({ slice, evidence }) => {
      const { state, lastChangedAt } = evidence;
      const reason = state === "proposed" && lastChangedAt !== null && now - Date.parse(lastChangedAt) >= STALE_AFTER_MS
        ? "unchanged" as const
        : (state === "merged" || state === "merged, unconfirmed") && unsummarized.has(slice.id) ? "no summary" as const : null;
      if (reason === null) return [];
      return [{
        ref: slice.ref, plan: plan.name, id: slice.id, heading: slice.heading,
        path: `docs/plans/${plan.name}`, line: slice.line, state, lastChangedAt, reason,
      }];
    });
  });
  return { version: 1, slices, unchecked };
}

function staleText({ slices, unchecked }: ReturnType<typeof staleSlices>) {
  const lines = slices.map((slice) => slice.reason === "unchanged"
    ? `${slice.ref}  proposed, plan unchanged since ${slice.lastChangedAt?.slice(0, 10) ?? ""}`
    : `${slice.ref}  merged, but its summary was never written`);
  if (lines.length === 0) lines.push(unchecked.length === 0 ? "No stale slices." : "Nothing listed.");
  const skipped = [...Map.groupBy(unchecked, ({ reason }) => reason)]
    .map(([reason, found]) => `Not checked, ${reason}: ${found.map(({ plan }) => plan).join(", ")}`);
  return [...lines, ...skipped].join("\n");
}

function stateText({ slice, evidence }: QueryRow) {
  switch (evidence.state) {
    case "authorized":
      return `authorized on ${slice.authorizedOn ?? ""}`;
    case "merged": {
      // A delivery that only history records names its pull request there, when it can.
      const pr = standingDelivery(evidence.deliveries)?.pr;
      const prs = slice.prs.length > 0 ? slice.prs : typeof pr === "number" ? [pr] : [];
      return prs.length > 0 ? `merged in #${prs.join(", #")}` : "merged";
    }
    case "proposed":
    case "in progress":
    case "not kept":
    case "superseded":
    case "merged, unconfirmed":
    case "reverted":
      return evidence.state;
  }
}

function textLine(row: QueryRow) {
  const { slice } = row;
  const waits = OPEN_STATES.includes(row.evidence.state) ? row.dependsOn.filter((item) => !item.resolved).map((item) => item.text) : [];
  return [
    slice.ref,
    stateText(row) + (row.evidence.source === "unconfirmed" ? ", unconfirmed" : ""),
    ...(row.evidence.unconfirmedReason === undefined ? [] : [row.evidence.unconfirmedReason]),
    ...(row.evidence.branch === undefined ? [] : [`branch: ${row.evidence.branch.name}, last commit ${row.evidence.branch.lastCommitAt.slice(0, 10)}`]),
    ...(slice.merge === null ? [] : [`merge: ${slice.merge}`]),
    ...(slice.gates === null ? [] : [`gates: ${slice.gates}`]),
    ...(slice.risk === undefined ? [] : [`risk: ${slice.risk.join(", ")}`]),
    ...(waits.length === 0 ? [] : [`waits on: ${waits.join(", ")}`]),
  ].join("  ");
}

function jsonRow(row: QueryRow, withReadiness: boolean, withHistory: boolean) {
  const { slice } = row;
  return {
    plan: row.plan,
    id: slice.id,
    ref: slice.ref,
    heading: slice.heading,
    anchor: slice.anchor,
    path: `docs/plans/${row.plan}`,
    line: slice.line,
    state: row.evidence.state,
    authorizedOn: slice.authorizedOn,
    prs: slice.prs,
    dependsOn: row.dependsOn,
    gates: slice.gates,
    fields: slice.fields,
    merge: slice.merge,
    ...(slice.risk === undefined ? {} : { risk: slice.risk }),
    ...(slice.touches === undefined ? {} : { touches: slice.touches }),
    ...(withHistory ? row.evidence : {}),
    ...(withReadiness ? { ready: row.ready, reasons: row.reasons } : {}),
  };
}

export const usage = (message: string) => ({ code: 2, stdout: "", stderr: `${message}\n${USAGE}` });

function touchesQuery(args: readonly string[], plans: readonly PlanInfo[], root: string) {
  const { values, positionals } = parseArgs({
    args: [...args], allowPositionals: true, options: { json: { type: "boolean" }, base: { type: "string" } },
  });
  if (positionals.length === 0) return usage("Name at least one slice.");
  const report = checkTouches(root, plans, positionals, values.base);
  return { code: 0, stdout: values.json ? JSON.stringify(report, null, 2) : touchesText(report), stderr: "" };
}

/** Runs `touches` over plans that pass the check. What it cannot read is exit code 2, never a clean answer. */
export function runTouches(
  args: readonly string[], indexText: string, plans: readonly PlanDocument[], options: PlanOptions, root: string,
) {
  if (checkPlanDocs(indexText, plans, options).problems.length > 0) return unchecked();
  try {
    return touchesQuery(args, parsePlans(plans, options), root);
  } catch (error) {
    return usage(error instanceof Error ? error.message : String(error));
  }
}

const unchecked = () => ({ code: 1, stdout: "", stderr: "The plans do not pass the status check. Run upshot plans check first." });

/** Runs a `status`, `ready` or `stale` query over the plan files and returns what to print. `options` are the extra slice fields. */
export function runQuery(
  args: readonly string[], indexText: string, plans: readonly PlanDocument[], options?: PlanOptions,
  readHistory?: () => DefaultPlanHistory | null,
) {
  const merged: string[] = [];
  const rest: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (arg === "--merged") merged.push(args[++index] ?? "");
    else if (arg.startsWith("--merged=")) merged.push(arg.slice("--merged=".length));
    else rest.push(arg);
  }
  const flags = rest.filter((arg) => arg.startsWith("--"));
  const words = rest.filter((arg) => !arg.startsWith("--"));
  const [command, plan, ...extra] = words;
  if (command !== "status" && command !== "ready" && command !== "stale") return usage(command === undefined ? "Missing command." : `Unknown command: ${command}.`);
  const allowed = command === "ready" ? ["--json", "--all"] : ["--json"];
  const unknown = flags.find((flag) => !allowed.includes(flag));
  if (unknown !== undefined || (command === "stale" && merged.length > 0)) return usage(`Unknown option for ${command}: ${unknown ?? "--merged"}.`);
  if (extra.length > 0 || (command !== "status" && plan !== undefined)) return usage("Too many arguments.");

  if (checkPlanDocs(indexText, plans, options).problems.length > 0) {
    return unchecked();
  }
  const infos = parsePlans(plans, options);
  const history = readHistory?.();
  const json = flags.includes("--json");
  if (command === "stale") {
    const report = staleSlices(infos, plans, history ?? null);
    return { code: 0, stdout: json ? JSON.stringify(report, null, 2) : staleText(report), stderr: "" };
  }
  let found: QueryRow[] | undefined;
  try {
    const confirmed = confirmedMerges(merged);
    found = command === "status"
      ? statusSlices(infos, plan, { confirmed, ...(history === undefined ? {} : { history }) })
      : readySlices(infos, flags.includes("--all"), history, confirmed);
  } catch (error) {
    return usage(error instanceof Error ? error.message : String(error));
  }
  if (found === undefined) return usage(`Unknown ${plan?.includes("/") === true ? "slice" : "plan"}: ${plan ?? ""}.`);
  const stdout = json
    ? JSON.stringify(
        found.map((row) => jsonRow(row, command === "ready", history !== undefined)),
        null,
        2,
      )
    : found.length === 0
      ? "No slices are ready."
      : found.map(textLine).join("\n");
  return { code: 0, stdout, stderr: "" };
}
