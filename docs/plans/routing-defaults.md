# Routing defaults

**Status:** proposed

Proposed on Dec 19, 2026 after a review of the defaults Upshot ships.
No slice is authorized.

[Planning index](../plans.md)

**Goal** Give members an evidence-based default for routine Codex work and
a clear recommendation when another provider can review a build.

## Why

At `a0ada96`, the [Codex mapping](../../references/providers/codex.md#role-mapping)
lists Terra first for `worker.routine`. Both families have quality 2.
The [selector](../../references/routing-selector.md#strategies) filters
ineligible routes and honors pins and active work. For a new automatic
assignment, the default matters only if preferences, comparable history and
all criteria of the chosen strategy tie. It precedes the final handoff cost
and route ID comparisons. The quality strategy also weighs handoff cost
earlier. The flag compares all eligible routes, so changing it can also
change a tie with another provider's default. It sets no provider order.

[Curated profiles](../../references/routing-profiles.md) require evidence
in the provider guide. The [Neon trial](../../references/providers/antigravity.md#follow-up-cancellation-and-neon-trials)
showed that one run could verify a worker without ranking it. We have no
comparable results for this choice. [Automatic learning](../../references/routing-learning.md#comparison)
needs ten settled outcomes per revision in the same role, task class and
difficulty, with disjoint 95% intervals. This small trial cannot meet that
threshold.

[Planning](../../references/cross-provider-review.md#at-planning-start-three-choices)
already recommends review first, or an independent approach and review for
large or architectural plans. Build asks for the recommended choice first
on every question but never says which answer to recommend for review.

## Decisions

1. Start with a small Sol and Terra trial. Make Sol the routine Codex
   default only if the evidence supports it (user, Dec 19, 2026).
2. Recommend cross-provider review more strongly when an independent
   provider is reachable. Keep it optional (user, Dec 19, 2026).
3. Build only Slice 3 for now. Defer Slices 1 and 2, as
   [explained below](#why-slices-1-and-2-are-deferred). This puts off the
   trial in Decision 1 (user, Dec 19, 2026).

## Why Slices 1 and 2 are deferred

Slice 1 would run the trial and Slice 2 would act on its result. We
planned both, then chose not to start them.

- **The trial would often settle nothing.** In simulation, 18 runs detect
  a large Sol advantage about 54% of the time and a small one about 4%.
  The [table in Slice 1](#slice-1-compare-routine-workers) gives the
  assumptions. Detecting a small advantage would take many more runs.
- **The default matters little.** Both models have the same quality value,
  and the default only breaks a tie. A member who prefers Sol can already
  say so in their [routing preferences](../../references/routing-preferences.md).
- **Slice 2 has nothing to act on without a result.** Terra stays the
  default because a change needs evidence. This does not show that Terra
  is better.

Both slices stay `proposed` so the design is kept. Reconsider them when
real routine work gives comparable results for both models, when new
versions make a large difference likely, or when a trial can detect a
smaller one at a reasonable cost. Slice 3 needs neither of them.

## Slices

The split, trial protocol, decision rule and wording below are proposals.
Only Slice 3 can start now. Slice 1 waits for a decision to run the trial.
Slice 2 needs its published result and a decision on that evidence.

### Slice 1: Compare routine workers

- **Status:** proposed
- **Gates:** The user decides to run the trial, which Decision 3 defers.

**Outcome** The Codex guide records the result of Decision 1, including a
tie, a Terra win or an incomplete trial. Routing stays unchanged.

**Proposed trial** Compare `gpt-6.1-terra` and `gpt-6.2-sol`, the newest
of each family in the Dec 19 T3 catalog. The guide selects the newest.
The result combines version and family effects. Omit Sol 6.1 to get
three pairs per task within **18 runs**. If either ID is no longer the
newest available, stop before launch. Never substitute another revision.

**Limits** Expect little information if both models usually solve
everything. These estimates use 100,000 simulated trials per case.
Assume independent runs and a fixed success chance per model per check.
Each run has a 25% chance that all eight checks share one random draw.
Otherwise they are independent.

| Terra and Sol chances per check | Sol wins | Terra wins | No verdict, including ties |
| --- | --- | --- | --- |
| 70% and 90% | 54% correct switch | Under 0.1% | 46% |
| Both 80% | 3% false switch | 3% | 94% |
| 95% and 99% | 4% correct switch | Under 0.1% | 96% |

These odds assume a complete trial. If half the runs share one draw
within each run, the first row's chance of switching drops to 36%.
Show the cost in runs and these limits before spending any allowance.

**Setup and execution** Follow Decision 1 with these controls.

- The slice owner prepares the fixtures, grades and owns the PR. The
  top-level Build coordinator dispatches the trial children directly,
  one at a time, and withholds the run-to-model mapping until grading
  ends. Neither role may use Sol or Terra. Verify the owner can hand
  off the fixtures and resume with the patches. If dispatch or handoff
  is unavailable, record the blocker without starting. No nested launches.
- Use disposable synthetic repositories outside Upshot. Add a CLI filter
  with conflicting options, fix pagination across a client and parser,
  and extend config precedence and validation. Freeze each brief, base
  commit, allowed files, checks and rubric before dispatch. Record their
  digests and the rule in the draft PR. Use no model pilots.
- Give one point for each of six distinct requirements, including edge
  and error cases, and one per specified bug caught by the child's tests
  on two faulty variants. Those tests must pass on the reference fix.
  State the behaviors in the brief. Keep the probes and faulty variants
  hidden. Verify the base fails, a reference solution earns eight and
  each faulty variant loses its intended check.
- Flip an independent fair coin for order in each pair in advance. Give
  each fresh child only a clean copy of its task base and identical
  brief, tools, permissions, medium effort and eight minutes on the same
  host. Forbid delegation, network access and reads outside the fixture
  and toolchain. Give no hints or retries.
- Use a fresh sandbox per run with only those paths mounted. Before
  dispatch check a sibling file is unreadable and history tools are off.
  Keep the plan, other runs, hidden checks, fixes and grading key off the
  sandbox. Audit each log for the actual ID, paths, commands and delegation.
- Before every launch confirm included Codex usage and that paid credits
  cannot be spent. Stop on uncertainty. Never change billing or write
  trial outcomes to the learning store.

**Proposed rule** Replay anonymous patches from clean bases. Score zero
for broken existing tests, changes to disallowed fixture files or no
solution. Cancel and score zero if the host confirms the worker is still
running eight minutes after execution starts. Eight points earns a first
pass. Lock scores before revealing IDs.

For each pair subtract Terra's score from Sol's. Sum the nine differences.
Count how many of the 512 ways of flipping their signs give at least that
sum, counting duplicate sums. Sol wins only if the count is at most 25
(one-sided 5%), it leads on total points on at least two tasks and it has
at least one first pass and no fewer than Terra. Apply the same rule in
reverse for a Terra win. Equal scores overall tie. Otherwise report no
verdict. Only a Sol win supports switching.

A launch rejection, host error, uncertain run state, wrong ID, failed
fixture, isolation or cost check, or delegation stops the trial as
incomplete. Record the cause. Never score these as worker misses or
decide from partial data. A fresh trial needs a new approved proposal.

**Verify** Keep a local evidence bundle outside Git through the gate
decision. Include frozen inputs, checks, reference fixes, patches, the
model mapping, sanitized logs and replay commands. Give the user and
authorized reviewer local read access. Verify a clean replay. Never merge
the bundle. In [the Codex guide](../../references/providers/codex.md)
record its digest, date, protocol, actual IDs and effort, order, per-run
scores, failures, omissions and verdict. Include elapsed time, rework
needed and only host-reported usage. Infer no prices or savings. Recompute
the result and confirm the mapping and profile still agree.

### Slice 2: Switch the routine default if Sol wins

- **Status:** proposed
- **Depends on:** Slice 1
- **Gates:** The user confirms that the recorded result supports switching to Sol.

**Outcome** Apply Decision 1 only after Slice 1 merges with a Sol win.
In a separate reviewed plan change, remove the gate on confirmation.
For a completed trial without a Sol win, mark this slice `not kept` with
the reason and remove the gate there. An incomplete trial leaves Terra
in place and the gate closed pending a decision to retry or retire this
slice. Slice 1 never edits this section.

**Changes for members** Sol wins a routine Codex tie with Terra. A pin,
preference or better fit can still select Terra.

Keep the change to these surfaces.

- Cite the trial below the Codex role mapping. Put Sol first in the row,
  the routine effort table and [the workflow table](../workflow.md).
  Swap only the two routine default flags and their row order in
  `tools/routing/profiles.mjs`. Keep quality 2, medium effort, planner
  and difficult defaults, other hosts and the selector unchanged.
- Use the source and tests in `app/` instead if [dashboard-4/19](dashboard-4.md#slice-19-plan-and-routing-tools-in-typescript)
  has moved them. That move preserves behavior, so either layout supports
  the same checks today. Reconcile against the merged layout and rerun
  before integration. Commit no loader or `dist/` changes. After the move,
  accept a temporary gap until the next permitted rebuild. Flag it in
  both guides and the PR. Check the same tie against the committed loader
  and a local rebuild in separate checkouts. Report Terra from the old
  build and Sol from the new one. Version the note by build so it expires
  when the shipped helper includes this change.
- Update [PRIVACY.md](../../PRIVACY.md) and its date for the helper change.
  Describe the tie-break without implying any new data collection.

**Verify** In `tests/routing-profiles.test.mjs` or its successor, check
mapping order, family lookup and attached defaults. Test a tied pair in
both input orders with Sol winning on `provider-default`, a Terra pin,
preference and capacity advantage separately, and Terra alone. Use Sol
in the existing equal-default test against Hydrogen so route ID still
decides. Retain unrelated Terra recognition and delegation fixtures.
Run the profile, selector, delegation and package tests. Keep model names
out of shared skills and provider-neutral references.

### Slice 3: Recommend independent review at the build pick

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-19.

**Outcome** Give Build one explicit recommendation for Decision 2.
Leave Planning and review dispatch unchanged.

**Changes for members** When an independent provider can review at least
one picked slice members will see, Build names the proposed reviewer
providers and expected coverage per slice.
It asks once for the whole build, including later additions, with these
choices in order.

1. **Yes, review eligible slices (recommended).** A named independent
   provider reads the plan and diff to catch missed cases while work continues.
2. **No, skip cross-provider review for this build.** No review material
   is sent.

Put the wording in [During a build](../../references/cross-provider-review.md#during-a-build).
Point to it from the reachability check that Build already reads before
asking. Link the [first eligible added pick](../../skills/upshot-build/references/adding-slices.md)
to the same check. Leave the [Build skill](../../skills/upshot-build/SKILL.md)
body untouched. At `a0ada96` it is
35,111 bytes with CRLF, already over 24,000. The split and CI guard in
[the reliability plan](antigravity-plugin-reliability.md) are still proposed.

Preserve the existing boundaries.

- Ask once per run, including a handed-off pick. Defer for contributor-only
  picks until the first slice members will see. Name partial coverage.
  For an ordinary pick with no confirmed independent route, skip the
  question, explain once and continue. Preserve explicit-request handling.
- Require affirmative consent. Never treat silence or the first position
  as yes. Keep the answer across added picks and resumes. Recheck the
  actual authors' model providers before sending anything. A yes covers
  only the named providers within the approved limits. Use another named
  provider only when covered and independent. Otherwise record “not run”
  with the reason. Never send to an unnamed third provider or ask again.
- Keep reviews read-only. A pending or failed review holds up no work,
  testing or merge. A verified finding can still require a fix. Preserve
  the finish report. The recipients, material and opt-in described in
  [PRIVACY.md](../../PRIVACY.md) stay the same, so this slice leaves it alone.

**Verify** Extend [behavior scenarios](../../tests/scenarios.md) BD8 and
BD17 to check the first choice, reason, explicit no and one question.
Replay BD17 with a decline followed by an added pick and resume. Expect
no dispatch or second offer. Add a contributor-only start followed by a
partly covered pick, then a changed author that rules out the reviewer.
Try a second eligible provider both inside and outside consent. Expect
one offer, review only inside consent and “not run” otherwise. Check BD15
for unavailable review, XP-C for a late review, and XP-B and PL1 for
unchanged planning choices. Run package checks for shared prose.
