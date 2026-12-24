import { z } from "zod";

import { checkPlanDocs, parsePlans, planTitle, sliceFields, statusSlices, type DefaultPlanHistory, type PlanDocument } from "../../server/plan-tools/index.ts";

import type { BuildOrder } from "./order-schema.ts";

const text = z.string().trim().min(1).optional();
export const promptContextSchema = z.strictObject({
  authority: text,
  coordinator: text,
  repositoryRules: text,
  priorSliceRules: text,
  limits: text,
  pullRequest: z.url({ protocol: /^https$/ }).optional(),
  branchOnly: z.literal(true).optional(),
  drafts: z.boolean().optional(),
}).refine(({ pullRequest, branchOnly }) => pullRequest === undefined || branchOnly === undefined,
  "Choose a pull request or a branch-only resume.");

export const staleOrder = "The saved order is stale. Regenerate the order from the current plan.";

const preparation = [
  "Use upshot-start and upshot-deliver. You are the branch's only Git owner. Edit and test the assigned slices yourself.",
  "Read references/model-routing.md#required-implementation-routing and references/ci-completion.md from #observe-the-current-revision through #completion-evidence, plus #slice-delivery-in-a-repository-with-plans.",
  "Follow references/delivery-checkpoint.md#record-and-finish-worktree-cleanup before setup.",
];

const handoff = [
  "Report once at readiness, or earlier if blocked or an owner decision is needed. Give the PR URL, full cleared head SHA, review evidence, check results, cleanup handoff, Promote, Changes for members, and two to four testing actions with expected results.",
  "The coordinator checks the diff and merges under this slice's policy.",
  "Use the ready handoff above and own any CI fixes. Replace the handoff when a repair changes the head.",
  "The coordinator talks to the user. A worktree subagent never asks the user directly.",
];

export function renderPrompt(
  order: BuildOrder, refs: readonly string[], context: z.infer<typeof promptContextSchema>,
  index: string, documents: readonly PlanDocument[], history: DefaultPlanHistory | null,
) {
  const selected = new Set(refs);
  const chosen = order.slices.filter(({ ref }) => selected.has(ref));
  if (chosen.length !== selected.size || chosen.some(({ disposition }) => disposition === "excluded")) {
    throw new Error("Every prompt slice must be scheduled or running in the supplied order.");
  }
  const first = chosen[0];
  if (first === undefined) throw new Error("Choose at least one slice for the prompt.");
  const owner = first.ref.slice(0, first.ref.indexOf("/"));
  if (chosen.some(({ ref }) => !ref.startsWith(`${owner}/`))) throw new Error("A shared pull request requires one plan.");
  const options = { fields: sliceFields(index).fields };
  if (checkPlanDocs(index, documents, options).problems.length > 0) throw new Error(staleOrder);
  const plans = parsePlans(documents, options);
  const rows = statusSlices(plans, undefined, { dependencyTargets: true, history }) ?? [];
  const byRef = new Map(rows.map((row) => [row.slice.ref, row]));
  // A pending prerequisite can become blocked without changing the selected slice's saved dependency fields.
  const required = new Set(order.slices.filter(({ disposition }) => disposition !== "excluded").map(({ ref }) => ref));
  for (const ref of required) {
    const current = byRef.get(ref);
    if (current === undefined) continue;
    if (current.historyBlocker !== null) throw new Error(`${staleOrder} ${ref}: ${current.historyBlocker}.`);
    for (const dep of current.dependsOn) {
      if (!dep.resolved && typeof dep.target === "string") required.add(dep.target);
    }
  }
  const document = documents.find(({ name }) => name === `${owner}.md`);
  if (document === undefined || chosen.some((row) => {
    const current = byRef.get(row.ref);
    if (current === undefined) return true;
    const { slice, evidence, dependsOn } = current;
    return row.path !== `docs/plans/${document.name}` || slice.id !== row.id || slice.anchor !== row.anchor ||
      slice.heading !== row.heading || slice.gates !== null || evidence.state !== row.state ||
      !["proposed", "authorized", "in progress"].includes(slice.state) ||
      (slice.state === "in progress") !== (row.disposition === "running") ||
      (slice.merge ?? "after testing") !== row.merge || dependsOn.length !== row.dependsOn.length ||
      dependsOn.some((dep, i) => {
        const saved = row.dependsOn[i];
        return saved?.text !== dep.text || saved.target !== (dep.target ?? null) || saved.resolved !== dep.resolved;
      });
  })) throw new Error(staleOrder);
  if (chosen.length > 1 && chosen.some(({ dependsOn }) => dependsOn.some(({ resolved }) => !resolved))) {
    throw new Error("A shared pull request requires every dependency of every member to have merged.");
  }

  const gaps: string[] = [];
  const supplied = (label: string, value: string | undefined) => {
    if (value !== undefined) return value;
    gaps.push(label);
    return `[Fill in ${label}]`;
  };
  const branch = first.ref.replace("/", "-");
  const assignment = context.pullRequest !== undefined ? `Resume branch ${branch} and pull request ${context.pullRequest}.`
    : context.branchOnly ? `Resume branch ${branch}.`
    : chosen.some(({ disposition }) => disposition === "running")
      ? `Resume branch ${branch}. ${supplied("existing pull request or confirmed branch-only resume", undefined)}`
      : `Use the isolated worktree. If needed, create branch ${branch} from the freshly fetched default branch.`;
  const planLabel = planTitle(document.text) ?? document.name;
  const draft = context.drafts === false
    ? context.pullRequest === undefined
      ? "Review the finished candidate diff and full SHA before opening the PR. Follow the draft opt-out procedure in references/ci-completion.md."
      : "Continue the assigned PR and follow the draft opt-out procedure in references/ci-completion.md."
    : context.pullRequest === undefined
      ? "If the repository uses drafts, open a draft at the first meaningful commit. For an opt-out, review the candidate before opening the PR."
      : "Continue the existing pull request.";
  const other = order.slices.filter(({ disposition, ref }) => disposition !== "excluded" && !selected.has(ref)).map(({ ref }) => ref);
  const orderLines = order.mergeOrder.filter(({ before, after }) => selected.has(after) && !selected.has(before))
    .map(({ before, after, reason }) => `- ${before} before ${after} (${reason}).`);
  const overlaps = order.overlaps.filter(({ first, second }) => selected.has(first) !== selected.has(second)).flatMap((pair) => {
    if (pair.status === "unknown") return [`- ${pair.first} and ${pair.second}: overlap unknown.`];
    if (pair.status === "none") return [];
    return [`- ${pair.first} and ${pair.second}: ${pair.paths.map(([a, b]) => `${a} ∩ ${b}`).join(", ")}.`];
  });

  const prompt = [
    `# ${chosen.length === 1 ? "Slice" : "Shared slices"} in ${planLabel}`,
    "", assignment,
    ...chosen.map(({ ref, heading, path, anchor, merge }) => `- ${ref}, ${heading}, ${path}#${anchor}. Merge policy ${merge}.`),
    "",
    `Authority — ${supplied("verified authority", context.authority)}`,
    `Coordinator — ${supplied("coordinator title and id", context.coordinator)}`,
    "",
    "Read AGENTS.md and each named slice's specification, verification steps, and any approved mockup. Read the plan decisions the slices cite.",
    `Repository rules — ${supplied("repository rules", context.repositoryRules)}`,
    `Earlier dependencies' summaries and Rules: — ${supplied("prior slice rules", context.priorSliceRules)}`,
    `Known limits — ${supplied("known limits", context.limits)}`,
    "Shared plan sections, other slices, other repositories, deployment and release require separate authority.",
    ...(other.length === 0 ? [] : [`Other work in this build — ${other.join(", ")}.`]),
    "",
    "Merge order and paths",
    ...(orderLines.length === 0 ? ["- No incoming predecessors in this order."] : orderLines),
    ...overlaps,
    "Rebase only for a host-reported conflict or required code. Reuse the earlier slice's relevant interfaces and rules.",
    "",
    ...preparation,
    draft,
    "Follow review-during-a-build.md in the upshot-build references. Use the approved scope and capacity to review the finished, locally verified draft head or opt-out candidate independently. Fix and recheck the reviewed head.",
    "Set up late review delivery to the coordinator. If you cannot request review or ensure delivery, use coordinator fallback with the verified head and draft URL when available.",
    ...(context.drafts === false ? [] : ["After review clears the head, mark the draft ready once where drafts are used."]),
    ...handoff,
    ...(chosen.length === 1 ? [] : ["Deliver one PR and one head with evidence for each slice."]),
  ].join("\n");
  return { complete: gaps.length === 0, gaps, prompt };
}
