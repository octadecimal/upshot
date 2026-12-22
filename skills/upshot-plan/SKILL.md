---
name: upshot-plan
description: Use when the user wants a formal plan for new work, an agreed design, or a revision to an existing plan. In a repository with plans, prepares the plan pull request and build handoff.
---

# Upshot Plan

Turn the user's goal into verified work. The planner owns planning; one coordinator
owns integration. Follow the repository's instructions and permissions. This
skill explicitly permits bounded subagent delegation and model selection.

If you are already a dispatched worker, perform only your assigned task. Do not
restart this workflow, create another planner, or broaden your authority.

If you talk directly with the member, run `upshot inbox ask` for each question
before you ask it in chat, and `upshot inbox take` when you continue. Reconcile
[open chat decisions](../../references/dashboard-inbox.md#reconcile-chat-decisions)
after an answer, on resume, and before a handoff, cancellation or finish.
The first ask reports when the dashboard is unavailable. Read the
[dashboard inbox guidance](../../references/dashboard-inbox.md)
before your first question.

## Resolve intent first

Resolve the user's current intent on entry and on resume, before any formal
planning step. If they explicitly invoked Plan to brainstorm, compare options
or continue a design discussion, read and apply
[Brainstorm](../upshot-brainstorm/SKILL.md) in place, even for a short exchange.
Keep one conversation and reuse the planner. A focused feasibility request can
end with findings. Exploration and brief-only requests end at their requested
boundary without starting index adoption or formal plan review.

When the request includes formal planning, continue once after the requested
exploration, or go straight to planning from a settled spec. Reconcile an
existing [Planner Handoff Brief](../../references/design-checkpoint.md#resume-and-hand-off)
once against current instructions and the user's latest words. Carry confirmed
decisions with dates and sources, rejected alternatives, discovered files and
evidence, constraints, and open questions, marking tentative defaults as open
and distinguishing observed behavior from synthetic fixture details. Reuse
confirmed approvals at their recorded revision. Revisit only affected choices
or unresolved gates. Use the same brief with or without a planning index.

**Name the thread.** When formal planning starts in this thread, rename it
`Plan: <subject>`, as [thread titles](../../references/threads.md#titles)
describe, when the live tool schema has that capability. Plan invoked only to
explore uses the `Brainstorm: <subject>` title and renames when formal
planning begins in this thread. Align the title as the plan becomes known.
Without the capability, skip the rename and say nothing about it. A dispatched worker or planner child never renames a thread.

A brainstorm that moved into formal planning after a long conversation hands
planning to a new thread, as
[handing brainstorming to a planning thread](../../references/threads.md#handing-brainstorming-to-a-planning-thread)
says. A thread launched that way starts here, at formal planning.

**With plans.** A repository that has `docs/plans.md`, the planning index,
keeps its plans as checked files and builds them slice by slice. Check for the
file once, at the start. When it exists and this work will write or change a
plan, read [planning in a repository with plans](planning-with-plans.md) now
and follow it. A subject that no plan or slice covers yet still counts: the
plan pull request adds it. Sections 1 and 2 still apply, except that section
2's handoff to upshot-task-plan for executable tasks does not: that page replaces
it, and sections 3 and 4, for that work. An explicit request to adopt Upshot
plans, including one carried from `upshot-init`, also takes this path with
adoption already approved. Without an index or opt-in, follow this skill as
written, including [the offer below](#offer-a-planning-index), even when the
repository keeps Markdown plans somewhere else.

Before setup in a linked planning checkout, follow
[worktree cleanup setup](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).

### Offer a planning index

In a repository without `docs/plans.md`, offer once to start one, and only
for work that would use it:

- **When.** Section 2 has set the depth, and the work is architectural, or
  section 2 decomposed it into ordered slices that take more than one pull
  request. Never offer for a spike or for bounded work, however many pull
  requests the bounded work is delivered in, and never under a
  brainstorm-only or explore-only limit.
- **How.** One multi-choice question, with the recommended choice first:
  start a planning index and write this work as its first plan, or carry on
  without one. Say yes adds the index, first plan, shared tracked launcher,
  contributor instructions, and PR CI check in one plan pull request.
- **On yes.** Follow [project setup](../../references/project-setup.md) and
  [planning in a repository with plans](planning-with-plans.md). The answer
  is opt-in; do not ask again. Planning owns the first plan and its PR.
  Nothing is written before the answer.
- **On no,** or with no answer: carry on with this skill as written, create
  no `docs/plans.md`, and do not ask again in this thread.

A `docs/plans.md` that already exists is never this offer's to replace. When
it does not look like a planning index, ask what
[the plan format](../../references/plan-format.md#when-the-plan-workflow-applies)
says to ask.

## 1. Establish mode and planning ownership

Read [model routing](../../references/model-routing.md) before any edit or dispatch.
For **formal plan authoring**, always spawn a fresh-context frontier planner
subagent (`planner` role, `high` effort, `history: none`) inside this thread
using the structured
[Planner Handoff Brief](../../references/design-checkpoint.md#resume-and-hand-off)
— even when the coordinator already runs on a frontier planner model — so
formal drafting runs without brainstorming transcript baggage. Prefer eligible
quality-2 frontier planner routes across reachable providers (within the user's
preferences, pins, and limits) before falling back to any provider-scoped or
single-provider quality-1 planner fallback, and disclose any fallback used.
Always omit credentials from every brief; whenever the selected frontier
planner runs on a different provider than the brainstorming session, also
withhold private notes and provider-restricted brainstorming material outside
consent from the Planner Handoff Brief (or keep the planner on a provider
covered by consent), and instruct the planner not to copy restricted material
into the draft plan. Degrade to inline plan authoring only when subagent
dispatch is absent from the
live tool schema, disclosing the missing capability; temporarily full slots
require waiting or reusing an eligible slot, not inline drafting.

For **interactive visual previews and short in-chat exploration**, retain
existing ownership: a coordinator running on the planner model may handle short
exploration and author interactive previews directly, while a coordinator not
running on the planner model automatically dispatches and reuses a planner
child (read-only except scoped write access to task-owned preview files).

Relay user answers, evidence, material plan changes, integrated results, and
cross-provider adversary review findings back to that same planner subagent
(via continuation where supported, or a fresh planner follow-up carrying the
local plan snapshot and findings when continuation is unsupported). A planner
child performs its own assigned planning or preview work, returns questions and
triage decisions to the coordinator, never owns Git mutations (commits, pushes,
or pull requests), and never starts a second planner.

**CLI boundary and dashboard observations.** Run repo-scoped `plans` commands
(`plans check`, `plans status`, `plans ready`) through the repository's pinned
command in `AGENTS.md`. Always run machine-local `dashboard` commands
(`resolve`, `publish`, `t3-publish`, `hooks`, `snapshot`, etc.) through the
active installed plugin's `tools/upshot.mjs`. For formal planning in a
registered repository, resolve once at planning start (`dashboard resolve`),
skip quietly when unregistered or ambiguous, and publish frontier planner
authoring (`--kind plan`) and opted-in cross-provider plan adversary reviews
(`--kind review`) under the planning coordinator's `runId` using single-line
[dashboard publish](../../references/routed-assignments.md#publish-dashboard-observations)—never
publishing prompts, credentials, private notes, or raw filesystem paths.

Use the user's latest intent:

| Intent | Behavior |
| --- | --- |
| Explore, or capture a design brief | Apply Brainstorm in place and stop at the requested boundary. |
| Explore, then write a plan | Carry the decisions into formal planning once the exploration is ready. |
| Plan an agreed spec, or explicitly plan only | Write the plan under applicable publication limits. Plan-only excludes implementation. |
| Collaborative execution (default) | Present a concrete plan. Ask once only if implementation has not already been requested or approved; then deliver through a green PR. |
| Auto, proceed autonomously, or work through to a green PR | State the plan and proceed within the authorized scope; do not request the same approval again. |

Take the go-ahead to implement in chat. Post a chat-only inbox marker.
Read [delivery authority and CI completion](../../references/ci-completion.md). An
explicit plan-only, local-only, no-push, or no-PR request overrides the green-PR
default and remains in force unless the user changes it. A normal "yes" or "go
ahead" to the concrete implementation plan authorizes implementation and green-PR
delivery. Approval of a design or mockup alone does not. Skill discovery grants no
authority by itself. Ask about a material unresolved design choice when needed,
but do not turn planning into a second implementation or publication gate. Neither
mode grants merge or deployment approval.

Distinguish a needed design review from an execution handoff. Label a human review
clearly and state what approval will unlock. When the user approves that checkpoint
inside an already-authorized implementation task, acknowledge in commentary and
perform the next action in the same turn. Do not finish with a recap or "next is
implementing" when that work is authorized and unblocked. Preserve explicit
brainstorm-only, design-only, and plan-only limits.

## 2. Understand and plan proportionally

Inspect relevant code, callers, tests, project guidance, and CI definitions before
choosing a solution. Use the repository's required navigation tools. Reuse existing
behavior. Use the [shared choice format](../../references/design-questions.md)
for material questions. For clear requests, propose a short plan. For real
ambiguity, compare plausible approaches and recommend one. Avoid compulsory specs,
ceremonial questions, or unrelated refactors.

Choose the depth explicitly: a **spike** answers a feasibility question with
clearly disposable artifacts; **bounded** work changes an existing understood
flow with a short in-chat design; **architectural** work introduces or changes
component boundaries and needs a durable design and executable plan. Upgrade
the depth when evidence exposes hidden complexity, preserving existing authority
unless the intended outcome changes. Decompose independent subsystems into testable slices before designing all of
them in detail. For plans, distinguish prerequisites to start from the order
of integration, as [planning with plans](planning-with-plans.md#3-writing-the-plan) describes.

When feasibility evidence informs the plan, carry it forward from brainstorming,
informal trials or dedicated studies. Record whether the plan adopts, defers
or rejects each material recommendation and why, with its supporting evidence.
For adopted recommendations, state the mechanism, what it must achieve and how
the work will check it. Capture unresolved choices with the affected work and
when each needs an answer. Use the plan's existing prose and acceptance
criteria. Label the planner's proposed treatment as provisional until confirmed
under the existing planning workflow. Reserve numbered Decisions for
user-confirmed choices in plans that have that section. A short plan can
capture these in a few lines.
Keep the rationale and evidence usable from the plan. A T3 thread reference
can supplement the local checkpoint with discussion context. Keep private
thread references out of shared plan files and pull requests.

For architectural work, compare two or three plausible approaches, then describe
architecture, components, data flow, errors, boundaries, and verification. Keep
the design in the task checkpoint directory unless it is an explicit repository
deliverable. Keep scratch specs out of commits by default. For multi-turn capture
or a fresh-planner handoff, use the [design checkpoint](../../references/design-checkpoint.md).
Self-review for completeness, contradictions, ambiguity, scope, and unrequested features using the
[spec review checklist](spec-document-reviewer-prompt.md). Compare with the
Planner Handoff Brief or the design checkpoint when there is no brief. Use
independent review where the risk warrants it and include relevant, permitted
source recommendations, evidence and unresolved choices when present.
Refine the concrete proposal before its one approval;
auto mode does not introduce a spec approval gate. Then use
[upshot-task-plan](../upshot-task-plan/SKILL.md) for executable tasks.

For visual decisions about layout, navigation, hierarchy, or interaction, use
[UI mockup previews](../../references/ui-previews.md) at the point they help the
user decide. Visual design, layout, interaction, mockup authoring, revision, and
interpretation of visual feedback are planner work even when the preview uses HTML,
CSS, or JavaScript. A coordinator running on the planner model may author it
directly; a coordinator not running on the planner model reuses its
planner/designer with the scoped preview-file authority above. Cheaper workers may do bounded lookup or mechanical checks, not original
design or feedback interpretation. A requested preview is part of brainstorming,
not production implementation. Keep conceptual questions in chat. In auto mode,
choose a justified visual direction and continue; do not invent a new approval gate
for every mockup. Use a browser preview when inline rendering support on the user's
device is unknown, open its first desktop view automatically unless the user says
not to, and reuse the same tab for revisions. An advertised visualization skill is
not proof of display support, while missing browser automation is not proof that no
OS browser can open. Recover failed embeds to an automatically opened preview or,
when opening truly is unavailable, a verified browser/file link before asking for
visual feedback. Report opening and visual inspection only when actually observed.

Present:

- Outcome, scope, exclusions, and observable acceptance criteria.
- Chosen approach, significant assumptions, and unresolved decisions.
- For UI work, the current preview revision and the user's selected direction,
  distinguishing visual preferences from implementation authorization.
- Tasks, dependencies, file ownership, selected worker model and effort, and a
  short routing rationale.
- TDD checks, integration verification, expected CI checks, and delivery target.

In auto mode, choose reasonable defaults for reversible implementation details.
Ask for missing information only when it blocks safe progress or materially changes
the authorized outcome; continue independent work while awaiting the answer.

## 3. Execute and integrate

Use an isolated worktree according to repository policy. The coordinator owns
staging, commits, pushes, PR updates, and CI decisions. Give each worker a bounded
task, relevant evidence, file ownership, dependencies, acceptance checks, and
instructions to return changed paths, commands/results, and unresolved risks.
Workers edit only their assigned files and do not commit, push, or spawn more
workers.

Dispatch or reuse a cheaper capable edit-only worker for every routine code or
test task under the routing guide and its exceptions, including production implementation of an
accepted visual design. One worker owns the full RED/GREEN cycle for a coupled
task; serialize dependencies without moving their edits to the coordinator.

Use [worktree setup](../upshot-worktrees/SKILL.md) for isolation,
and [upshot-tasks](../upshot-tasks/SKILL.md) to carry out the tasks or to
resume a plan. That skill chooses how the tasks are run.

Parallelize only independent work with nonoverlapping ownership. Serialize shared
files and integrate dependencies before dependent tasks start. Do useful local
work while workers run; do not duplicate their investigation.

For behavior changes, observe a focused test fail for the intended missing behavior
before implementing the smallest passing change; refactor with tests green. Existing
regression tests can supply the red step when their failure is observed. Keep red
and green command/result evidence. For behavior-preserving refactors, establish
coverage before edits. For prose and metadata, use relevant validation rather than
manufacturing behavioral tests. Follow stricter project requirements.
Use [TDD](../upshot-tdd/SKILL.md) for its full red/green discipline
and [upshot-debug](../upshot-debug/SKILL.md) for unknown failures.

Inspect worker output and run integration checks. Use independent review when
cross-component behavior, security, persistence, concurrency, or other material
risk warrants it. Review against the request and acceptance criteria, including
test adequacy. Fix concrete findings; do not add ritual review rounds.

## 4. Finish or resume

Apply the [continuation check](../../references/continuation.md) before ending the
turn. An approved review, finished plan, or worker result leads to the next
authorized task; ask only consequential questions and preserve pending decisions
in the checkpoint so short replies still resolve them after compaction.

For approved implementation, invoke [Upshot Deliver](../upshot-deliver/SKILL.md)
and continue through green-PR delivery without another routine permission prompt.
An explicit plan-only, local-only, no-push, or no-PR request keeps its stated
boundary.

For work spanning multiple tasks or turns, maintain the
[delivery checkpoint](../../references/delivery-checkpoint.md), including runtime
ownership, data source, URL, and served revision when applicable. Keep it out of
commits and reconcile live evidence on resume. Update it before handing off.
