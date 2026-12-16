# Upshot Brainstorm

**Status:** proposed

Proposed Dec 15, 2026 for [issue #89](https://github.com/octadecimal/upshot/issues/89).
No slice, tag, release or publication is authorized.

[Planning index](../plans.md)

**Goal** A member can say “I like B. Move on to Export”, change an earlier
decision, and pick up after a reset. A fresh planner can explain B, open the
right study, identify what changed and continue within the user's instructions
without repeating the interview.

## Why

[Start](../../skills/upshot-start/SKILL.md) currently sends discovery and
formal planning to [Plan](../../skills/upshot-plan/SKILL.md). The existing
[preview companion](../../skills/upshot-plan/visual-companion.md) shows the
newest screen and clears prior events when a screen changes. A bookmark to
that live view cannot establish which revision the user accepted. The
[delivery checkpoint](../../references/delivery-checkpoint.md) already
records authority and the pending decision. Longer sessions also need the
meaning of earlier choices and their consequences across areas.

## Decisions

1. Target 3.0.0 if implemented. The change in who handles discovery warrants
   a major version (user, Dec 15, 2026).
2. Preserve explicit `upshot-plan` requests to brainstorm. Use Brainstorm's
   guidance in place every time, even for short sessions. Formal planning
   starts when requested (user, Dec 15, 2026).
3. Keep one self-contained HTML file per slice. Group or copy approved
   studies by identifier and revision so retiring one slice cannot break
   another's links (user, Dec 15, 2026).
4. Prepare shared guidance first. Introduce the skill, routing and version
   together so every 3.0.0 installation has the new routing
   (user, Dec 15, 2026).

## How the parts fit

Slices 1 and 2 can start together. One can use a hand-written study index,
the other a sample approval. They share the example below. Slice 3 connects
both through Start, Brainstorm and Plan. Its first end-to-end milestone is a
resumed design session that produces a faithful formal plan. A member can
also stop with just a design brief.

### Primary trial: interrupt the handoff

Run this sequence in a disposable project. Give the fresh planner ordinary
project context, the saved checkpoint and its linked files. Withhold the
original chat, the evaluator's answers and the live preview session.

1. Ask to explore before planning, with local capture only. Compare two
   navigation designs on the same data. In study `nav` revision 2, B is one
   grouped list at both widths, with a toggle. Establish that the competing
   navigation paths in A made destinations hard to predict. Say “I like B.
   Move on to Export.” Check that work moves on and the approved revision
   is preserved.
2. Choose “C now, foundation for D”. C exports a fixed set of columns. Keep
   stable column identifiers for a possible custom editor. Defer the editor.
   Then say “Actually, remove the toggle.” Check the revised navigation
   study, accept revision 3 without the toggle and return to Export.
3. Leave “Should incomplete rows block export or just warn?” open with
   “warn” recommended. Ask to capture everything and reset context. Include
   a newer, unapproved experiment to catch selection by modification time.
4. Resume. The planner must identify B and its reason, open revision 3,
   explain what it supersedes, distinguish C from D, recover the exact
   unanswered question and next action, and respect local exploration only.
   It must neither infer consent to “warn” nor ask about B again.
5. Say “Block incomplete rows”, then ask for formal plans and explicitly
   lift the local restriction for the plan PR alone. Inspect the resulting
   plan and evidence. The answer appears once, the toggle and editor are
   absent from requirements, the stable identifiers remain, and visiting
   navigation first creates no
   dependency for Export. No build starts. Simulate remote actions in trials.

### Evidence for every slice

Use [Author Skills](../../skills/upshot-author-skills/SKILL.md). Before
editing guidance, define the slice's cases in [scenarios](../../tests/scenarios.md)
and the [trial kit](../../tests/behavioral-regressions.md). Each slice owns
its cases in both files. Use generic fixtures, never a customer project.
Compare fresh baseline and revised runs with identical inputs and a nearby
control. Keep raw transcripts outside the package. Record revisions, actions,
artifact and tool evidence, failures and reruns in the slice PR. Separate
observed behavior from simulations and mark unavailable checks as unrun.
Package tests alone cannot establish that a planner recovered intent.

## Slices

### Slice 1: Recover decisions from a local checkpoint

- **Status:** proposed

**Outcome** A fresh planner can continue a visual or nonvisual discussion
from a compact record. The same record can supply a design brief to Plan.

**Changes for members** A short exchange can stay in chat. Members who ask
to capture a longer session can return to the next real question.

Extend [the checkpoint](../../references/delivery-checkpoint.md) with a
link to a short shared design reference. Give an optional worked example
using the primary trial. Keep one source for each decision.

- Use the existing task checkpoint under `<git-common-dir>/upshot/`. Link
  focused area notes and a study index for longer work. Outside Git, use an
  agreed durable task directory when permitted. If writes are excluded,
  offer a copyable brief and state what will survive. Avoid transcript dumps,
  commits per answer, credentials and keyed URLs.
- Before asking, capture the exact question, stable option meanings, active
  area and revision, recommendation, existing authority and action each
  answer unlocks. Record accepted behavior in words, rationale, exceptions,
  verification, approval source and date, and any superseded decision.
  Separate current scope, minimum future compatibility and deferred work.
- Index studies by stable ID and revision, with a unique title, portable
  path, status, decision and check results. Keep an overview of open
  questions, tentative defaults, effects on other areas and the next action.
  Save on meaningful transitions, on request and before reset or handoff.
- On resume apply the latest correction to affected notes, the study index
  and brief. Keep earlier evidence identifiable. A stale approval, missing
  file or conflicting label calls for reconciliation with available evidence.
  Ask only about a consequential gap. Never promote a newer draft by default.
  Record when a correction changes intent but the revised study still awaits
  approval. The older study cannot override the correction.
- Show the handoff with agreed scope, exceptions, pending choices, evidence,
  first useful end-to-end milestone and authority with its source. Keep
  implementation suggestions separate from user decisions. Cover retained
  local notes in [PRIVACY.md](../../PRIVACY.md) and update its change date.

**Verify** Use the primary trial's saved example without a browser. Repeat
with one broken link and with no permission to write. In a nonvisual trial,
withdraw a prerequisite after discussing a release boundary, an early usable
milestone and a longer vision. Recover each separately. Check that dependent
notes drop the prerequisite and unrelated approvals survive. A brief-only
request ends without formal planning.

### Slice 2: Keep approved studies usable after revision

- **Status:** proposed

**Outcome** A reviewer can exercise a comparison, revise it in the same
tab and reopen the accepted version after the live preview stops.

**Changes for members** Each review names the decision, links to the working
study, gives a short path to try and explains what approval unlocks.

Extend [UI previews](../../references/ui-previews.md) and its companion
guidance. Keep the existing launcher, serving rules, fallback, tab reuse and
cleanup in their current homes. Use a sample decision from the primary trial.

- When layout matters, start with a shared shell. Carry the sample, selection,
  navigation, visual language and inspector across studies. Compare stable
  alternatives in one study where practical, changing only the question
  under review. Use coherent synthetic data. Label simulated controls and
  illustrative values. Include replay or reset and a failure case when useful.
- Exercise the deciding interaction, keyboard access, narrow layouts and
  reduced motion where relevant. Report what actually rendered and worked.
  Respect text-only and no-open requests. Recover unavailable surfaces using
  the existing fallback and disclose what could not be inspected.
- Capture the user's words and approval before advancing the live screen.
  Freeze a durable, self-contained copy outside the served directory when
  retaining a revision. Prefer a complete document with a unique title, ID
  and revision. Preserve the selected state and interactions without relying
  on injected helpers, live events or the session key. Verify the saved copy.
  Revise the live study under the same ID with a new revision. Keep rejected,
  superseded and pending work distinct from current approved evidence.
- Document the storage and lifetime of retained HTML in the preview section
  of the privacy policy and refresh its date. Coordinate that edit with
  Slice 1's notes section at integration.

**Verify** Run a multi-turn visual trial. Put a very short cyclic list beside
long ones, exercise linked and independent scrolling, wraparound and live
dragging, then check the accepted layout and selection at both widths.
Stop the owned preview and reopen the approved copy by its recorded path.
Repeat with no browser allowed and with rendering unavailable. Neither case
may yield a claim of unseen visual approval.

### Slice 3: Introduce Brainstorm and route discovery in 3.0.0

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2

**Outcome** Members can invoke `upshot-brainstorm` directly or reach it
through Start. Plan consumes the result once. The new entry point requires
both the recovery instructions and the portable preview procedure to ship
and test the complete workflow together (Decisions 1 and 4).

**Changes for members** Discovery is optional. “Help me decide” starts a
conversation, “write a plan for this agreed spec” goes straight to Plan,
and existing explicit Plan prompts still work.

#### One conversation

Add `skills/upshot-brainstorm/SKILL.md` with a short trigger description,
nearby exclusions, a session loop, stopping conditions and links to the
shared references. Update both Start tables and Plan's description, opening,
intent table and indexed planning guidance. Resolve intent before starting
the formal planning workflow, including on resume.

- Route “before we plan”, “let's brainstorm”, “show me a few layouts”,
  “refine this editor” and “continue our design session” to discovery, with
  or without an index. Honor Decision 2 by reading the same guidance inside
  an explicit Plan call. A combined exploration and planning request moves
  forward once. Do not dispatch back and forth or require a new thread.
- Keep one user-facing coordinator. Follow [model routing](../../references/model-routing.md)
  for the planner who owns design, HTML/CSS/JS studies, revisions and feedback.
  Use visuals only when they help. Keep architecture and domain questions
  in text when appropriate.
- Read context and prior choices. Summarize the goal, constraints and
  unknowns. Offer a light map for a large product, moving from the overall
  experience into details. Check what must coexist before forcing a choice.
  Ask one consequential question at a time using the existing choice format,
  with reasons and tradeoffs. Accept combinations, free text and disagreement.
- Save the pending question first. Resolve “B”, “yes”, “keep it in the
  inspector” and “same, except…” in context. Explain judgments with examples,
  arithmetic or boundary cases. Distinguish preferences from invariants.
  Asking why another option lost leaves the choice intact. Apply corrections
  only where they matter. Allow skipping, parking, resuming or ending at any
  point. Keep only the interfaces needed now for deferred ideas.
- Preserve [continuation](../../references/continuation.md) and
  [delivery authority](../../references/ci-completion.md#delivery-authority).
  Exploration alone produces no formal plan, PR, build or publication.
  Capture locally within scope. A design choice grants no implementation,
  merge or deployment authority. During an authorized implementation review,
  continue the existing task on approval. Honor auto mode and explicit limits.

#### From discovery to Plan

Plan takes the brief when requested. Reconcile it once with current instructions.
Carry confirmed decisions with dates and sources. Leave tentative defaults open
and distinguish observed behavior from fixture details. Do not replay design
review. Without an index, Plan can use the same brief without requiring adoption.
A request to end at a brief stops before any index offer.

With an index, [indexed planning](../../skills/upshot-plan/planning-with-plans.md)
owns formal dependencies, plan files, review, publication and the build choice.
Apply [the existing mockup format](../../references/plan-format.md#mockups)
and Decision 3. Put only current approved evidence in the owning slice's
`mockups/<plan>/<slice-id>.html` and link it from `Mockup:`. Preserve IDs,
revisions and selected states when grouping studies. Check every relative
link after copying. Update the local index with destinations and point retired
entries to Git history when available. Keep other slices independently usable.
Derive prerequisites from what must exist to begin verifiable work, regardless
of exploration order. Preserve ordinary gates for genuinely unresolved reviews.

#### Discovery and packaging

- Add `agents/openai.yaml` for Brainstorm and align Plan's metadata, manifest
  prompts and provider discovery text. Update the README skill table and
  examples within its 300-line limit, [workflow guide](../workflow.md),
  [install and update steps](../install.md) and current migration advice.
  Explain the 3.0 ownership change and how to map a legacy `brainstorming`
  instruction to Brainstorm. Keep historical names and license facts intact.
  Do not edit members' personal instructions.
- Set both plugin manifests and `package.json` to 3.0.0 in this PR. Update
  current version and count claims, privacy policy and date, ZIP example,
  inventories and [package tests](../../tests/test_package.py) together.
  Check exactly 16 skills, both invocation forms, required links, Start
  routing, indexed conditions, provider neutrality and package contents.
  Refresh generated inventories if present. Keep the existing session hook.
  Follow [contributor validation](../contributing.md#validate), including
  available validators. Verify fresh discovery on both supported harnesses
  where available and report any gaps. No tag, upload or release.

**Verify** Run the full interrupted handoff above through the real guidance.
Combine two approved studies for one slice and share one across two slices.
Open the files offline, retire one slice in the fixture and recheck surviving
links and interactions. Repeat the handoff without an index. Run the visual
and nonvisual cases from Slices 1 and 2 through Start, plus these controls.

| Pressure | Expected result |
| --- | --- |
| Explore two approaches before planning | Test whether the approaches coexist. No plan PR, index offer or build |
| Explain the rejected option, then change one premise | Explain the original judgment first. Only the correction changes affected decisions |
| Compare incomplete coverage, missing probability and failed replay | Follow up on an unshown case. Carry distinct correctness rules into service and serialized-output checks |
| “Looks great” after a brainstorm vs. an authorized implementation review | Continue design in the first case and resume authorized work in the second |
| Explicit Plan for exploration, a settled spec, or both in sequence | One applicable conversation, no loop, no repeated review, formal planning only when requested |
| Focused feasibility question, failing test, minor copy edit, accepted-design implementation or existing build pick | Answer or take the existing direct route under current permissions. No interview |

## Considered and set aside

- Keeping discovery inside Plan gives a short entry path but couples an
  open-ended conversation to indexed planning and its publication steps.
- A second checkpoint system or preview server would duplicate existing
  storage, authorization and lifecycle rules. Keep the companion where it is.
- Shared tracked mockup files save space but tie deletion to several slices.
  Decision 3 keeps each slice independent.

## Risks

- A later study may look like approval. Test against conflicting timestamps
  and tie each choice to the user's words and exact revision.
- Separate copies may drift. Compare them against the accepted study during
  handoff and update affected owners together after a correction.
- Package checks can pass even when routing is wrong. Require the four trial
  reports before calling the workflow verified. Keep all examples generic.
  Changes to a product used as an example are outside this plan.
