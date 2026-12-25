---
name: upshot-brainstorm
description: Use when the user wants to explore options, compare layouts, refine a design, or resume a design discussion before formal planning.
---

# Upshot Brainstorm

Help the user make the next consequential design decision. Keep one
user-facing coordinator and one planner for the conversation. Read
[model routing](../../references/model-routing.md) to select or reuse the
planner who owns design, studies and revisions, including HTML, CSS and
JavaScript, and interpretation of feedback. A dispatched planner does only
its assigned work and returns to the coordinator.

Use this guidance in the current conversation, including when the user
explicitly invoked Plan to explore. A settled spec with a request for a plan
goes directly to [Plan](../upshot-plan/SKILL.md). Answer a focused feasibility
question directly. A failing test, bounded edit, accepted-design implementation
or build pick follows its [existing route](../upshot-start/SKILL.md).

**Name the thread.** Once the subject is clear, before the first design
question, rename this thread `Brainstorm: <subject>`, as
[thread titles](../../references/threads.md#titles) describe, when the live
tool schema has that capability. Change it to `Plan: <subject>` only when
formal planning starts in this thread, and never rename a `Plan:`, `Build:`,
`Batch:`, or `Slice` thread back. Without the capability, skip the rename and
say nothing about it.

If you talk directly with the member, run `upshot inbox ask` for each question
before you ask it in chat, and `upshot inbox take` when you continue. Reconcile
[open chat decisions](../../references/dashboard-inbox.md#reconcile-chat-decisions)
after an answer, on resume, and before a handoff, cancellation or finish.
The first ask reports when the dashboard is unavailable. Read the
[dashboard inbox guidance](../../references/dashboard-inbox.md)
before your first question.

In a registered project,
[say what this session does](../../docs/work-dashboard.md#session-records) with
`--kind brainstorm`: `waiting --for answer` while a question is open,
`working` otherwise, and `--end` when the exploration stops or hands off.

## Work through the choices

1. Read relevant context, prior choices and constraints. For a large product,
   sketch a light map from the overall experience to individual areas. State
   the goal and the consequential unknowns. Check whether proposed approaches
   can coexist before asking the user to choose between them.
2. Save the pending question and current authority before asking. Follow the
   [design checkpoint](../../references/design-checkpoint.md) for local capture,
   decisions and approval evidence. Ask one consequential question at a time. Use the
   [shared choice format](../../references/design-questions.md) when there are
   distinct options. Recommend one and explain the tradeoff. Accept combinations,
   free-text answers, disagreement, skipping or parking a choice. Use examples,
   arithmetic or boundary cases to explain the consequences. Distinguish
   preferences from rules the system must uphold.
   Brainstorming can itself produce feasibility evidence through a prototype,
   comparison or informal trial. When that evidence informs a choice, record
   what was tried, the actual baseline, conditions, results and limits. Keep
   confirmed decisions, recommendations, rejected alternatives and unresolved
   questions distinct as the discussion proceeds.
3. Keep architecture and domain choices in text when that suffices. Use
   [UI mockup previews](../../references/ui-previews.md) when seeing the
   alternatives helps. Record approval and retain the exact
   [accepted study](../upshot-plan/visual-companion.md#retain-an-approved-study)
   before advancing. If an unshown case could change the decision, follow up
   before treating it as settled.
4. For a substantial decision, use the
   [collaborative brainstorming guidance](../../references/collaborative-brainstorming.md)
   for independent briefs within agreed provider and usage limits, an attributed
   synthesis and a named follow-up on request. Give quick or solo requests
   a direct answer. Preserve separate authority for formal review.
5. Resolve short replies against the saved question
   and revision. Explaining why an option lost leaves the choice intact. Apply
   a correction to the affected decisions and studies, preserve unrelated
   approvals, and retain only the interfaces needed now for deferred work.

## Resume or stop

On resume, recover the approved study and its reason, the exact pending
question and the next action. Follow the checkpoint's ownership recovery
instructions when a routed assignment owns the work. A newer draft or a
tentative recommendation leaves the recorded approval and open question intact.

Exploration can end in chat or local notes within the user's limits. A request
for a brief ends at the brief. Start formal planning only when requested,
including when a combined request already asks for exploration followed by a
plan. When exploration moves into formal planning, produce a structured
**Planner Handoff Brief** as the
[design checkpoint](../../references/design-checkpoint.md#resume-and-hand-off)
defines — carrying the goal, confirmed decisions with dates and sources,
rejected alternatives and why, discovered files and evidence, constraints
(including active work in flight), and open questions — so a fresh-context
frontier planner subagent can draft the plan without brainstorming transcript
baggage. Always omit credentials from every brief; whenever the selected
frontier planner runs on a different provider than the brainstorming session,
also withhold private notes and provider-restricted brainstorming material
outside consent from the Planner Handoff Brief (or keep the planner on a
provider covered by consent) and instruct the planner never to copy restricted
material into the draft plan. Keep that internal Planner Handoff Brief separate
from any sanitized, consent-scoped **Adversary Review Brief** shared with an
independent provider during opted-in plan review, so private notes,
credentials, raw transcripts, and provider-restricted brainstorming material
outside consent never leak across providers. When Plan is already active,
continue there after discovery without
restarting it or replaying a design review. After a long brainstorm, hand
formal planning to a new `Plan: <subject>` thread and settle, as
[handing brainstorming to a planning thread](../../references/threads.md#handing-brainstorming-to-a-planning-thread)
says.

Exploration alone grants no authority for a plan PR, index adoption, build,
implementation, merge or deployment. Preserve auto mode and explicit limits.
When a design review is a checkpoint in already-authorized implementation,
record approval and continue the existing task under
[continuation](../../references/continuation.md) and
[delivery authority](../../references/ci-completion.md#delivery-authority).
