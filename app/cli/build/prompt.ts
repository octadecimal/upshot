import { z } from "zod";

import { checkPlanDocs, confirmedMerges, parsePlans, planTitle, sliceFields, statusSlices, type DefaultPlanHistory, type PlanDocument } from "../../server/plan-tools/index.ts";
import { buildMaterial, reviewDestination, reviewScope } from "../../server/review-scope/index.ts";

import type { BuildOrder } from "./order-schema.ts";

const text = z.string().trim().min(1).optional();
const line = z.string().trim().min(1).max(1024).regex(/^[^\p{Cc}]+$/u);
const review = z.strictObject({
  source: z.union([z.literal("remembered"), z.strictObject({ thread: text, message: text })]),
  primaryCheckout: reviewScope.shape.root,
  pushDestination: z.string().refine(value => reviewDestination(value) === value, "Supply a credential-free push destination."),
  project: reviewScope.shape.project,
  visibility: reviewScope.shape.visibility,
  providers: z.array(reviewScope.shape.providers.element).max(32),
  material: z.array(buildMaterial),
  limits: reviewScope.shape.limits,
  capacity: line,
}).partial();
const reviewLevel = z.strictObject({ level: z.enum(["none", "one", "two"]), reason: line });
export const promptContextSchema = z.strictObject({
  authority: text,
  coordinator: text,
  repositoryRules: text,
  priorSliceRules: text,
  limits: text,
  pullRequest: z.url({ protocol: /^https$/ }).optional(),
  branchOnly: z.literal(true).optional(),
  drafts: z.boolean().optional(),
  // Set for a slice that runs in its own thread instead of as a worktree subagent.
  thread: z.strictObject({ title: line }).optional(),
  // Set only when the user asked, in their own words, for this slice to merge itself.
  handedMerge: z.strictObject({ date: line, words: line }).optional(),
  review: z.union([z.literal("none"), review]).optional(),
  levels: z.record(z.string(), reviewLevel).optional(),
}).refine(({ pullRequest, branchOnly }) => pullRequest === undefined || branchOnly === undefined,
  "Choose a pull request or a branch-only resume.")
  .refine(({ handedMerge, thread }) => handedMerge === undefined || thread !== undefined,
    "A handed-over merge needs a slice thread that can read the coordinator.");

export const staleOrder = "The saved order is stale. Regenerate the order from the current plan.";

const preparation = [
  "Use upshot-start and upshot-deliver. You are the branch's only Git owner. Edit and test the assigned slices yourself.",
  "Delegate only a review step named below or a planner for a material replan, and read a routing page only to do that.",
  "Read references/ci-completion.md at #delivery-authority, from #observe-the-current-revision through #completion-evidence, plus #slice-delivery-in-a-repository-with-plans.",
  "Follow references/delivery-checkpoint.md#record-and-finish-worktree-cleanup before setup.",
  "For slices with Touches, run the repository's plans touches command before the handoff and report each warning.",
];

type Context = z.infer<typeof promptContextSchema>;

/** Who merges and who talks to the user: exactly one sentence for each. */
function handoff({ thread, handedMerge }: Context, policies: readonly string[]): string[] {
  // A shared pull request with any slice that needs testing waits for that testing.
  const policy = policies.every((merge) => merge === "on green")
    ? "Its policy is `on green`. Recheck that policy before you merge, and stop if it has changed."
    : "Its policy is `after testing`. Report at readiness. After CI passes, the coordinator tests this PR with the user on its own and sends you their answer with the head they approved. Read their words in the coordinator's thread yourself, and merge only that head. A later push needs a new approval.";
  return [
    "Report once at readiness, or earlier if blocked or an owner decision is needed. Give the PR URL, full cleared head SHA, check results, cleanup handoff, Promote, Changes for members, and two to four testing actions with expected results.",
    handedMerge === undefined ? "The coordinator checks the diff and merges under this slice's policy."
      : `The coordinator hands you the merge of this pull request. The user asked for this on ${handedMerge.date}: "${handedMerge.words}". Apply references/ci-completion.md#merging-a-slice and its live recheck before using the repository's merge command. ${policy} Then report the merge commit to the coordinator.`,
    "Use the ready handoff above and own any CI fixes. Replace the handoff when a repair changes the head.",
    thread === undefined ? "The coordinator talks to the user. A worktree subagent never asks the user directly."
      : `You run as a slice thread titled "${thread.title}". Answer the user when they write to you, and ask them nothing about merging.`,
  ];
}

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
  const confirmed = confirmedMerges(Object.entries(order.confirmed ?? {}).map(([ref, commit]) => `${ref}@${commit}`));
  const rows = statusSlices(plans, undefined, { dependencyTargets: true, history, confirmed }) ?? [];
  const byRef = new Map(rows.map((row) => [row.slice.ref, row]));
  // A pending prerequisite can become blocked without changing the selected slice's saved dependency fields.
  const required = new Set(order.slices.filter(({ disposition }) => disposition !== "excluded").map(({ ref }) => ref));
  for (const ref of required) {
    const current = byRef.get(ref);
    if (current === undefined) continue;
    if (current.historyBlocker !== null) throw new Error(`${staleOrder} ${ref}: ${current.historyBlocker}.`);
    const saved = order.slices.find((row) => row.ref === ref);
    if (saved !== undefined && JSON.stringify(current.slice.touches ?? null) !== JSON.stringify(saved.planTouches)) {
      throw new Error(`${staleOrder} ${ref}: its Touches changed.`);
    }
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
      (evidence.state === "in progress") !== (row.disposition === "running") ||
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
    if (value !== undefined && value !== "") return value;
    gaps.push(label);
    return `[Fill in ${label}]`;
  };
  if (context.handedMerge !== undefined) {
    // A predecessor that merged since the order was saved no longer holds the merge.
    const ahead = order.mergeOrder.find(({ before, after }) =>
      selected.has(after) && !selected.has(before) && byRef.get(before)?.evidence.state !== "merged");
    if (ahead !== undefined) {
      throw new Error(`${ahead.before} is ahead of ${ahead.after} in the merge order (${ahead.reason}), so that merge cannot be handed over.`);
    }
  }
  const branch = first.ref.replace("/", "-");
  const assignment = context.pullRequest !== undefined ? `Resume branch ${branch} and pull request ${context.pullRequest}.`
    : context.branchOnly ? `Resume branch ${branch}.`
    // A running slice may have no branch yet, so the owner looks before it starts one.
    : `Use the isolated worktree on branch ${branch}. When origin already has it, as the coordinator's claim or with earlier work, start from it and keep what it holds. Otherwise create it from the freshly fetched default branch.`;
  const levels = new Map(Object.entries(context.levels ?? {}));
  const other = [...levels.keys()].find((ref) => !selected.has(ref));
  if (other !== undefined) throw new Error(`The context gives a review level for ${other}, which is not in this prompt.`);
  for (const { ref } of chosen) {
    const risk = byRef.get(ref)?.slice.risk;
    const given = levels.get(ref);
    if (risk !== undefined && given !== undefined && given.level !== "two") {
      throw new Error(`${ref} has a risk (${risk.join(", ")}), so its review level is two, not ${given.level}.`);
    }
  }
  const planLabel = planTitle(document.text) ?? document.name;
  const draft = context.pullRequest !== undefined ? "Continue the existing pull request."
    : context.drafts === false ? "Follow the draft opt-out procedure in references/ci-completion.md#without-draft-pull-requests."
    : "If the repository uses drafts, open a draft at the first meaningful commit.";
  const decision = context.review;
  const steps: string[] = [];
  const beforeLevels = gaps.length;
  for (const { ref } of chosen) {
    const given = levels.get(ref);
    if (given !== undefined) steps.push(`${ref} review level — ${given.level}, because ${given.reason}`);
    else if (decision !== "none") steps.push(supplied(`review level and reason for ${ref}`, undefined));
  }
  const unreviewed = chosen.filter(({ ref }) => levels.get(ref)?.level === "none").map(({ ref }) => ref);
  if (decision === "none" || unreviewed.length === chosen.length) steps.push("No review. Send nothing to a reviewer.");
  else if (decision === undefined) steps.push(supplied("review decision", undefined));
  else {
    if (unreviewed.length > 0) {
      const covered = chosen.filter(({ ref }) => !unreviewed.includes(ref)).map(({ ref }) => ref);
      steps.push(`The review steps cover ${covered.join(", ")}. ${unreviewed.join(", ")} ${unreviewed.length === 1 ? "is at level none and gets" : "are at level none and get"} no review of ${unreviewed.length === 1 ? "its" : "their"} own.`);
    }
    const source = decision.source === "remembered" ? "remembered build answer"
      : decision.source === undefined ? supplied("consent source", undefined)
      : `thread ${supplied("source thread", decision.source.thread)}, message ${supplied("source message", decision.source.message)}`;
    steps.push(
      `Review source — ${source}. This prompt grants no consent.`,
      `Primary checkout — ${supplied("primary checkout", decision.primaryCheckout)}`,
      `Push destination — ${supplied("push destination", decision.pushDestination)}`,
      `Host project and ID — ${supplied("host project and ID", decision.project)}`,
      `Visibility — ${supplied("visibility", decision.visibility)}`,
      `Providers — ${supplied("review providers", decision.providers?.join(", "))}`,
      `Material — ${supplied("review material", decision.material?.join(", "))}`,
      `Review limits — ${supplied("review limits", decision.limits)}`,
      ...(decision.capacity === undefined ? [] : [`Review capacity — ${decision.capacity}`]),
      'Follow "Before each send" in references/cross-provider-review.md. If you cannot confirm consent, send nothing and use coordinator fallback.',
    );
    if (gaps.length === beforeLevels) steps.push(
      "Follow review-during-a-build.md in the upshot-build references. Arrange independent review of the locally verified draft head or, for an opt-out, review the finished candidate diff and full SHA before opening the PR.",
      "Set up late review delivery to the coordinator. If you cannot request review or ensure delivery, use coordinator fallback with the verified head and draft URL when available.",
      "Fix and recheck the reviewed head. Include review evidence in the handoff.",
      ...(context.drafts === false ? [] : ["After review clears the head, mark the draft ready once where drafts are used."]),
      ...chosen.filter(({ ref }) => levels.get(ref)?.level === "two").map(({ ref }) =>
        `${ref} needs both reviews in review-during-a-build.md, and it waits for the owner if a required one does not run.`),
    );
  }
  const others = order.slices.filter(({ disposition, ref }) => disposition !== "excluded" && !selected.has(ref)).map(({ ref }) => ref);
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
    ...(others.length === 0 ? [] : [`Other work in this build — ${others.join(", ")}.`]),
    "",
    "Merge order and paths",
    ...(orderLines.length === 0 ? ["- No incoming predecessors in this order."] : orderLines),
    ...overlaps,
    "Rebase only for a host-reported conflict or required code. Reuse the earlier slice's relevant interfaces and rules.",
    "",
    ...preparation,
    draft,
    ...steps,
    ...handoff(context, chosen.map(({ merge }) => merge)),
    ...(chosen.length === 1 ? [] : ["Deliver one PR and one head with evidence for each slice."]),
  ].join("\n");
  return { complete: gaps.length === 0, gaps, prompt };
}
