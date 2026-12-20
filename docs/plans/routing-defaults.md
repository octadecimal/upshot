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

## Slices

The split, trial protocol, decision rule and wording below are proposals.
Slices 1 and 3 can start together. Slice 2 needs the published result
from Slice 1 and a decision on that evidence.

### Slice 1: Compare routine workers

- **Status:** proposed

**Outcome** The Codex guide records the result of Decision 1, including a
tie, a Terra win or an incomplete trial. Routing stays unchanged.

Freeze this protocol before the first run.

- Use the Dec 19 T3 catalog IDs `gpt-6.1-terra`, `gpt-6.1-sol` and
  `gpt-6.2-sol`. The first two hold the version constant. The first and
  last compare the newest versions the guide would select that day.
  Profiles apply to a family, so check both comparisons separately.
- Use three synthetic tasks in disposable repositories outside Upshot.
  Add a CLI filter with tests, fix pagination across a client and parser,
  and extend a config loader with validation and tests. Freeze each brief,
  base commit, allowed files and hidden checks. Verify the checks reject
  the base and accept a reference fix. Never merge the fixtures or patches.
- Run each task twice per ID, **18 runs** total. Assign the six possible
  model orders once each to the six task repetitions in advance. Run in
  sequence on the same host. Give each fresh child a clean copy of the
  task's base, the same brief, tools and permissions, medium effort and
  eight minutes. Isolate it from prior runs, hidden checks and reference
  fixes. Give no hints, follow-ups or retries.
- Before each launch verify the exact route, isolation and included Codex
  usage. Stop if any check fails or paid credits could be used.
  Never change billing, substitute a model or write trial outcomes to the
  learning store.
- Grade anonymous patches before revealing IDs where possible. A first
  pass requires the existing suite, hidden checks and file scope to pass
  on an independent rerun. Count a bad patch, no solution or a worker
  timeout as a miss. Record what needs rework and elapsed time for
  every run. Include usage only if reported by the host. These measures
  cannot break a tie.
  Infer no prices or savings.

**Proposed rule** Compare each Sol revision with the same six Terra runs.
A revision wins a comparison if it has more first passes on at least two
distinct tasks and fewer on none, counting each task out of two. Only two
Sol wins support switching. Two Terra wins favor Terra. Equal totals for
all three are a tie. Every other result is inconclusive. A host failure,
wrong ID, broken fixture or interrupted trial makes the whole comparison
inconclusive. Keep Terra unless both Sol revisions win.

**Verify** Record the date, protocol, actual IDs and effort, fixture
revisions, run order, per-run scores, measurements, failures and omissions
in [the Codex guide](../../references/providers/codex.md). Recompute the
verdict from that table. Explain the limits of six runs per revision and
avoid generalizing to untested versions or other work. Check the profile
table and mapping still agree.

### Slice 2: Switch the routine default if Sol wins

- **Status:** proposed
- **Depends on:** Slice 1
- **Gates:** The user confirms that the recorded result supports switching to Sol.

**Outcome** Apply Decision 1 only after Slice 1 merges and both Sol
revisions win. In a separate reviewed plan change, remove the gate on
confirmation. If the result fails the rule, mark this slice `not kept`
with the reason and remove the gate there. Slice 1 never edits this section.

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
  verify from source and a local build. The next permitted rebuild ships it.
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

- **Status:** proposed

**Outcome** Give Build one explicit recommendation for Decision 2.
Leave Planning and review dispatch unchanged.

**Changes for members** When an independent provider can review at least
one picked slice members will see, Build names the provider and coverage.
It asks once for the whole build, including later additions, with these
choices in order.

1. **Yes, review eligible slices (recommended).** Another provider reads
   the plan and diff to catch missed cases while the build continues.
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
  actual authors' model providers before sending anything. A different
  host alone cannot establish independence.
- Keep reviews read-only. A pending or failed review holds up no work,
  testing or merge. A verified finding can still require a fix. Preserve
  the finish report. The recipients, material and opt-in described in
  [PRIVACY.md](../../PRIVACY.md) stay the same, so this slice leaves it alone.

**Verify** Extend [behavior scenarios](../../tests/scenarios.md) BD8 and
BD17 to check the first choice, reason, explicit no and one question.
Replay BD17 with a decline followed by an added pick and resume. Expect
no dispatch or second offer. Add a contributor-only start followed by a
partly covered pick, then a changed author that rules out the reviewer.
Expect one scoped offer and no same-provider substitution. Check BD15
for unavailable review, XP-C for a late review, and XP-B and PL1 for
unchanged planning choices. Run package checks for shared prose.
