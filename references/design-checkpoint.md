# Design checkpoint

Keep a short exchange in chat. For a longer discussion, or when the user asks
to capture it, use the [delivery checkpoint](delivery-checkpoint.md) to let a
fresh planner continue from the current decision.

## Save the discussion

Use the existing checkpoint under `<git-common-dir>/upshot/`. Outside Git,
use a durable task directory agreed with the user, when writes are permitted.
If writes are excluded, give a copyable brief in chat and say which evidence
will survive the reset. Keep the record local under the current authority.
Omit transcripts, credentials and keyed preview links. Save at meaningful
decisions and corrections, on request, and before reset or handoff.

- In the checkpoint, record the active area and revision, the exact open
  question and what each option means and unlocks. Include the recommendation
  or tentative default, any other open choices, effects on other areas and the
  next action. Record the current authority and its source before asking.
- Record accepted behavior in words with its rationale, exceptions, how it was
  checked, and the user's approval source and date. Give decisions stable
  identifiers. For longer work, put the details in focused area notes and link
  them from the checkpoint. Keep each decision in one place and link to it
  from dependent notes.
- Distinguish the current release boundary, the first useful end-to-end
  milestone, the minimum compatibility needed for future work, and explicitly
  deferred ideas. A discussion order is insufficient evidence of a dependency.
- For visual work, link an index from the checkpoint. Give each study a stable
  ID and revision, a unique title, a portable relative path, a status, a
  decision link and any actual check results. Use the exact approved revision
  when referring to accepted evidence. Possible statuses include draft,
  pending approval, approved, rejected and superseded.

## Resume and hand off

If a routed assignment owns the work, reconcile its
[ownership](ownership-recovery.md) before resuming. Bind the claim to the
study or decision ID and revision from this checkpoint. Confirm authority
in its original channel and preserve the pending question verbatim.

1. Read the checkpoint and linked evidence. Reconcile it with the user's latest
   words, including changes to scope and permission. Resolve references by
   study ID and revision. An ambiguous label, stale approval or missing file
   calls for checking the available evidence. If a consequential gap remains,
   ask a focused question. Treat a newer draft as exploratory even when its
   file is the newest one available.
2. Apply corrections to the canonical decision, affected notes, study index
   and any brief being reused. Preserve unrelated approvals and identify the
   earlier decision or revision that was superseded. If the user corrected
   the intent but has yet to review a revised study, record the corrected
   behavior and the pending study approval separately. Follow the correction
   even when an older study still carries approval.
3. When returning to an open question, briefly tell the user which prior choice
   applies, why it was made and which revision it superseded. Quote the pending
   question as recorded, with the recommendation and next action. If the user
   already answered it, act on the answer once. Carry forward the recorded
   authority, including limits on writes, publication and implementation.
4. For a handoff into formal planning, assemble a structured **Planner Handoff
   Brief** containing:
   - **Goal:** the agreed outcome, release boundary, and first useful milestone.
   - **Confirmed decisions with dates:** each accepted decision with its approval
     source, date, rationale, exceptions, and any superseded revision.
   - **Recommendations, when present:** each material recommendation with its
     rationale. For feasibility evidence from brainstorming or a dedicated study,
     carry a durable pointer to the trial or observation and the baseline,
     conditions, results and limits needed to judge it.
   - **Rejected alternatives and why:** options considered and set aside with the
     deciding tradeoffs, so the fresh planner does not relitigate them.
   - **Discovered files and evidence:** relevant repository paths, observed
     behavior, checks run, and approved studies by stable ID and revision.
   - **Constraints:** active work in flight, open pull requests, compatibility
     boundaries, and current authority (including limits on writes, publication,
     or implementation).
   - **Open questions:** what remains unresolved, the tentative default if any,
     what depends on the answer, and when it must be settled. Record deferred
     ideas and future compatibility where they affect a decision.
   A brief-only request ends with the brief. Name any skill it calls for as
   [skills in a handoff](threads.md#skills-in-a-handoff) says. The brief can
   also be the first prompt of a planning thread, as
   [handing brainstorming to a planning thread](threads.md#handing-brainstorming-to-a-planning-thread)
   says. Always
   omit credentials, raw brainstorming transcripts, and keyed preview links from every brief. When
   the user asks for formal planning, pass this Planner Handoff Brief to
   [Plan](../skills/upshot-plan/SKILL.md) (which hands it to a fresh-context
   frontier planner subagent) and apply whatever authority the user gave for
   that step. Whenever the selected frontier planner runs on a different
   provider than the brainstorming session, also withhold private notes and
   provider-restricted brainstorming material outside the user's cross-provider
   consent from the Planner Handoff Brief (or keep the planner on a provider
   covered by that consent), and instruct the planner never to copy
   credentials, private notes, or provider-restricted material outside consent
   into the draft plan or index edit.
5. Keep the internal **Planner Handoff Brief** strictly distinct from the
   sanitized, consent-scoped **Adversary Review Brief** sent to an independent
   provider when the user opts into
   [cross-provider plan review](cross-provider-review.md). The Adversary Review
   Brief carries only material within the review's consent scope, including
   the goal, relevant constraints and confirmed decisions, the local draft plan
   snapshot and index edit, and any material feasibility recommendations,
   supporting evidence and open choices. Summarize the evidence and unresolved
   choices so the reviewer can identify omissions from the draft itself.
   Credentials are excluded from every brief, and private notes, raw brainstorming transcripts,
   and any provider-restricted brainstorming material outside the user's
   cross-provider consent are excluded from the Adversary Review Brief, from
   any cross-provider Planner Handoff Brief, and from the reviewed local draft
   snapshot itself so nothing leaks across providers.

## Worked example

These are example entries for a synthetic catalog at a reset boundary. Study
paths are relative to the example index. The HTML files are trial inputs.

**Checkpoint** — Export is active. The user requested local design exploration
only. Link the Navigation and Export notes and the study index. Ask “Should
incomplete rows block export or just warn?” Recommend “warn”. Block stops export
until rows are complete. Warn identifies incomplete rows and still exports.
Either answer settles the rule so the local design brief can be finished.

**Navigation note** — Both widths use one grouped list. The competing paths
in A made destinations hard to predict. The user said “I like B. Move on to
Export” and accepted `nav@2` on December 15, 2026. The same day, “Actually,
remove the toggle” corrected the intent. The user accepted `nav@3` with the
toggle removed. It supersedes `nav@2`.

**Export note** — “C now, foundation for D” on December 15, 2026. C exports
fixed columns. Keep stable column identifiers so a future custom column editor
can refer to them. The editor is deferred. The incomplete-row rule is open in
the checkpoint. The first useful milestone exports complete sample rows with
the agreed columns and verifies the resulting file.

| Study | Title | Relative path | Status | Decision and checks |
|:---|:---|:---|:---|:---|
| `nav@2` | Grouped navigation with toggle | `nav-2.html` | Superseded | Navigation note. Grouped list and toggle inspected. |
| `nav@3` | Grouped navigation without toggle | `nav-3.html` | Approved | Navigation note. Grouped list at both widths and toggle removal inspected. |
| `nav@4` | Split navigation experiment | `nav-4.html` | Draft | No decision or check recorded. |

On resumption, inspect `nav@3` and continue at the Export question. If the
user answers “Block incomplete rows” and authorizes only a formal plan PR,
close the question and include the blocking rule once in that plan. The plan
keeps the grouped list, fixed columns and stable identifiers. The toggle and
editor stay out of scope. The earlier navigation discussion establishes no
dependency for Export. The permission to publish the plan stops there.
