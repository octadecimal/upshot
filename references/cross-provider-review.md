# Cross-provider review

Upshot can ask an independent model provider to help with a plan or review
slices during a build. The help is opt-in, it is offered at two set points,
and it never blocks a build.

Use the [assignment selector](routed-assignments.md#review-scope) to produce
an ordered eligible set from all live dispatch routes. Provider guides supply
curated profiles and supported tool settings in their "Other provider" tables.
Check the model provider of
each route against the authors in scope, including a worker through another
harness. Give the exact reviewer model and provider when known.

## Check that the other provider can be reached

Before asking either question below, preview the read-only review route under
the current requirements and limits. Offer it when a live route confirms an
independent model provider, required capabilities and dispatch support. For
Build, check eligible reviews for the picked member-visible slices. If only
some can be routed, state the expected coverage. Use the
[T3 catalog guidance](model-routing.md#t3-code-model-discovery) when it applies
to an incomplete list. Preview sends no brief and grants no launch authority.

**When reachability is unavailable or unconfirmed:**

- Do not ask the question. Carry on as if the answer were "none".
- Say so once, in one line, with what you checked, for example "Cross-provider
  review was not offered because no supported independent route was confirmed."
  If a filtered or shortened list leaves the check unresolved and
  the host limits further lookup, report that reachability was unconfirmed.
  Do not raise it again in that run.
- Do not install a tool, add credentials, change billing or model settings, or
  shell out to another product to make it reachable.
- Do not run a model from your own provider in its place and call that
  cross-provider. A same-provider review is an ordinary
  [code review](../skills/upshot-review/SKILL.md) and is not counted
  here.
- If the user asked for a cross-provider review by name, explain why it could
  not be started, show what you checked, and ask how they want to continue.
  Never report a review that did not happen.

If no approved independent route remains reachable partway through, what happens
depends on what was waiting for it:

- **In a build,** record the remaining reviews as "not run" with the reason.
  Nothing waits for it to return.
- **In planning,** the handoff waits for the review the user chose, so do not
  drop it silently. Tell the user the review cannot run, show what you
  checked, and ask whether to go on without it. If they say yes, record it as
  "not run" with the reason.

## Replacement after a rejection

Use the ordered eligible set and the original approval's replacement scope.
Apply the original model and provider restrictions, limits, and any
provider-specific replacement rule. An approval scoped to a provider stays
with that provider. A pinned model stays binding. A run whose approval
explicitly covers more than one independent provider can use those routes
when they meet the original constraints. An approved review counts once.

If the preferred model is confirmed absent or listed but ineligible under
the applicable constraints, select the eligible replacement directly. After
opt-in, announce that choice once with the reason; never announce a switch
before the user has chosen review. If a launch receives a terminal, model-specific availability or quota
rejection before any substantive reviewer output, attempt the eligible
replacement at most once. This includes a task that returns an ID and then
fails on its first turn. An ID, startup status, or empty output alone is not
substantive review output. Preserve the exact approved read-only brief, inputs,
revision, reporting destination, and constraints. Record the model id that
actually ran and count the review once.

Persist the confirmed preferred-model rejection, notice state, applicable
constraints, and each review and attempt in the run record. A build run
includes later added picks. On resume reconcile that record with live task
state before dispatching; do not forget a rejection or repeat a notice.
Apply the [dashboard publication procedure](routed-assignments.md#publish-dashboard-observations)
at these transitions and on verified wait checks. Use the separate attempt IDs
for the rejected route and its replacement.
Remember a confirmed preferred-model rejection for the rest of this approved
review run. Later reviews in that run go directly to an eligible replacement
while the same constraints hold. Give one progress update for the run naming
the replacement and the reason for switching; record each review's actual
model and outcome. A new run starts with fresh evidence and no inherited
rejection. Never widen a pin, provider restriction, cost ceiling, or host limit.

A later review may briefly wait for an earlier preferred-model startup to
settle, to avoid another launch before a possible rejection is known. Slice
launches and merges do not wait. If another attempt was already running when
rejection became known, do not cancel or duplicate it: process its own outcome.
Only a qualifying terminal rejection without substantive output permits its one
replacement attempt. Record attempts separately from the single review result.

Authentication or provider-wide failures, ambiguous timeouts, and failures
after substantive review output are not evidence for a replacement. If the
replacement is ineligible, absent, unconfirmed, or its launch fails, report
the actual blocker and do not loop or retry another model. Follow the existing
unavailable procedure above: planning asks whether to continue without the
chosen review; a build records the review as not run and continues. The same
applies when the preferred failure does not qualify for replacement.

## At planning start: three choices

Ask once, as soon as the subject is clear, as one multi-choice question. It is
not asked again at the handoff. The choices are:

| Choice | Use for | What happens |
| --- | --- | --- |
| Review the draft | The default | An independent provider reviews the written plan before the handoff question, and the handoff waits for that review |
| No cross-provider help | Small or routine plans | Nothing more |
| An independent approach, then a review | Large or architectural plans | Before any draft exists, the selected independent provider answers the same brief by itself. Then it reviews the draft as above |

Mark one choice as recommended and put it first: "Review the draft", or the
independent approach when the plan is large or architectural. "No
cross-provider help" is always offered and never the recommendation, because
only the user knows when a plan is too small to be worth a second opinion.

**The independent approach.** Send the selected provider the user's request, the
constraints, and the documents to read. Do not send your own approach or any
draft, because a reviewer that has seen a draft tends to accept its framing.
Ask for its approach, the risks, and what it would build and test. Put each
real difference between its answer and yours to the user as a framing question,
and record the answers as decisions in the plan.

**The draft review.** The reviewer reads the plan and reports findings under
[the same limits](#what-a-reviewer-may-report). A plan review may hold the
handoff, because nothing is being built yet. Weigh the findings, fix the real
ones, and only then ask the handoff question.

## During a build

**One question for the whole run.** At the build pick, when the pick holds a
slice members will see, the coordinator asks once whether those slices get a
cross-provider review. Slices only contributors see are not offered it by
default. A pick handed off from a planning thread still gets the question. A
pick added to a running build keeps that run's answer. When the run has no
answer yet, because no earlier pick held such a slice, the question is asked
then, once.

**How a review runs:**

- It starts when the slice's draft pull request opens or when it is marked
  ready, as a selected independent task that runs beside the slice.
- **It is read-only.** The reviewer edits no file, makes no commit or push, and
  posts nothing on the pull request. It reads the plan, the repository's own
  instructions, and the diff.
- **It reports to the coordinator**, never to the slice thread or the user, so
  the slice hears [one voice](threads.md#one-voice).
- **It never blocks.** No slice waits for a review. `Merge: on green` is not
  held, the user's testing is not held, and a merge order does not change. A
  review that fails, times out, or has not answered is recorded as "not run"
  or "late", and the build goes on. What can hold a merge is a real finding
  already in hand: it is a fix the slice owes, like any other the coordinator
  sends back.

**What the coordinator does with a finding** depends on whether the slice has
merged when the finding can be delivered, not on when it arrived:

- **Not yet merged:** weigh it. Send each real finding to the slice as a fix
  to make, in one message from the coordinator. If the slice thread is asking
  the user something, hold the message as the one-voice rule says. A fix that
  changes behavior the user already tested needs new testing and approval of
  the new revision.
- **A held finding:** before you deliver it, check the slice's merge state
  again. The user may have approved and the slice may have merged while you
  held it. If it has merged, treat the finding as below.
- **Already merged:** check that the finding is still true of the default
  branch. If it is, it becomes a proposed follow-up slice in the plan. It is
  `proposed`, so nothing builds it until the user picks it.

## The reviewer's brief

The reviewer starts with no history, so its brief stands alone. Give it:

1. The slice reference, the plan's path, and the pull request or the diff. For
   a plan review, the plan's path and the request it answers.
2. Where the slice's original text is. The push that marks a pull request
   ready replaces that text with a summary, so name it exactly: the slice's
   section on the default branch, or at the commit before the summary push.
3. That the task is read-only, and that it reports only to you.
4. For a slice, before it reads the diff or the pull request's body: "From the
   slice's original text alone, what would you build, and what would you
   test?"
5. To compare its reading with the implementer's stated reading, which is the
   implementation plan in the pull request's body, and then with the diff.
6. For a draft pull request, that work not yet done is unfinished, not a
   disagreement. It reports a difference only where the implementation plan or
   the finished part of the diff shows a different reading.
7. The three kinds of finding it may report and the source rule below, with
   the report form.

Do not send your own opinion of the work or the answer you expect.

## What a reviewer may report

Three kinds of finding, and nothing else:

| Kind | What it is |
| --- | --- |
| Ambiguity | The slice's text can be read two ways. The reviewer says what it would have built and tested, and where that differs from the implementer's stated reading, the diff, or the draft |
| Adversarial case | An input, state, or sequence that the work handles wrongly or does not test |
| Boundary breach | The work crosses a boundary the project sets for itself, such as data isolation, consent, or authorization |

**Every finding cites its source**: the plan section, numbered decision, slice
text, or rule in the repository's own instructions that the work fails, quoted
with its path and heading. A reviewer cannot add a requirement. A finding with
no source, or one whose source does not say what the finding claims, is not a
finding: drop it, or keep it as a question when it shows the plan is silent on
something that matters.

Style preferences, refactors, extra features, and "consider also" suggestions
are out of bounds, however reasonable they sound.

Each finding has this form:

```text
Kind: ambiguity | adversarial case | boundary breach
Source: <path and heading or decision number>, "<the words it relies on>"
Where: <file and line in the diff, or the plan section>
Problem: <what goes wrong, in one or two sentences>
Check: <the test or observation that would show it>
```

## Weighing findings

The coordinator weighs every finding as
[upshot-review](../skills/upshot-review/SKILL.md#acting-on-a-review) describes. A
reviewer's report is evidence to check, not a verdict. A finding is **real**
when all three hold:

1. The source exists and says what the finding claims.
2. The problem is true of the current head: you saw it in the diff, or the
   check it names fails.
3. Fixing it is inside the slice's scope, or inside the plan for a plan
   review.

Otherwise it is **not real**, and you record why in a few words: no source,
misread source, already handled, or out of scope. Do not agree with a finding
to be agreeable, and do not send a slice a finding you have not checked.

Some findings are not yours to settle. One that turns on a product decision or
a security or privacy tradeoff the plan does not cover goes to the user as a
question. It counts as real only once the user's answer makes it so.

## Counts to report

Keep the review only if it earns its place, so every run that used one reports
its counts. A build puts them in its run report, and a planning thread puts
them beside the handoff question and in the plan pull request's body.

| Count | Meaning |
| --- | --- |
| Findings | Every finding the reviewer reported, before weighing |
| Real | Findings that passed the three tests above |
| Fixed before merge | Real findings fixed in the pull request before it merged. For a plan review, fixed before the handoff question |
| Follow-ups | Real findings not fixed before the merge that became proposed slices, whenever they arrived |

Report each number even when it is zero. Report "not run" separately from zero,
with the reason, and count a slice whose review never answered as not run. Name
the reviewing model by the id that ran. For an independent approach, also
report how many framing questions it raised.
