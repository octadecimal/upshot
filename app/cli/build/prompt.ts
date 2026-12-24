import { z } from "zod";

import { parsePlans, sliceFields, type PlanDocument } from "../../server/plan-tools/index.ts";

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
}).refine(({ pullRequest, branchOnly }) => pullRequest === undefined || branchOnly === undefined,
  "Choose a pull request or a branch-only resume.");

const delivery = [
  "Use upshot-start and upshot-deliver. You are the branch's only Git owner. Edit and test the assigned slices yourself.",
  "Read references/model-routing.md#required-implementation-routing and references/ci-completion.md from #observe-the-current-revision through #completion-evidence, plus #slice-delivery-in-a-repository-with-plans.",
  "Follow references/delivery-checkpoint.md#record-and-finish-worktree-cleanup before setup.",
  "Open a draft at the first meaningful commit. Gather your independent review on the draft, apply its findings, and mark the pull request ready once after fixes and local checks.",
  "Report the PR URL, full head SHA, check results, cleanup handoff, Promote list, Changes for members, and two to four testing actions with expected results.",
  "The coordinator owns the merge and talks to the user. Report a blocker or decision to the coordinator.",
];

export function renderPrompt(
  order: BuildOrder, refs: readonly string[], context: z.infer<typeof promptContextSchema>,
  index: string, documents: readonly PlanDocument[],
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
  if (chosen.length > 1 && chosen.some(({ dependsOn }) => dependsOn.some(({ resolved }) => !resolved))) {
    throw new Error("A shared pull request requires every dependency of every member to have merged.");
  }
  const document = documents.find(({ name }) => name === `${owner}.md`);
  const plan = document === undefined ? undefined : parsePlans([document], { fields: sliceFields(index).fields })[0];
  if (plan === undefined || chosen.some((row) =>
    row.path !== `docs/plans/${plan.name}` || !plan.slices.some((slice) =>
      slice.ref === row.ref && slice.id === row.id && slice.anchor === row.anchor && slice.heading === row.heading &&
      slice.gates === null && (slice.merge ?? "after testing") === row.merge))) {
    throw new Error("The local plan no longer matches the order's eligible slices. Regenerate the order from the current plan.");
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
  const planLabel = /^#\s+(.+)$/m.exec(document?.text ?? "")?.[1]?.trim() ?? plan.name;
  const other = order.slices.filter(({ disposition, ref }) => disposition !== "excluded" && !selected.has(ref)).map(({ ref }) => ref);
  const orderLines = order.mergeOrder.filter(({ before, after }) => selected.has(after) && !selected.has(before))
    .map(({ before, after, reason }) => `- ${before} before ${after} (${reason}).`);
  const overlaps = order.overlaps.filter(({ first, second }) => selected.has(first) || selected.has(second)).flatMap((pair) => {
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
    ...delivery,
  ].join("\n");
  return { complete: gaps.length === 0, gaps, prompt };
}
