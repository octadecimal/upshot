---
name: upshot-verify
description: Use before claiming work is complete, fixed, passing, ready for review, or ready for testing, and before committing, publishing a PR, or handing work back.
---

# Upshot Verify

Evidence must match the exact claim, contents, environment, and revision. Confidence,
review, and earlier green output are not substitutes.

## The claim gate

Before a positive status claim:

1. **Identify** the observable claim and the command or external state that proves it.
2. **Run** the complete check after the last relevant change.
3. **Read** the output, exit code, failure count, skipped checks, and warnings.
4. **Match** the evidence to the claim and current workspace or revision.
5. **Report** the result precisely, including gaps. Only then say it passes.

If a check cannot run, say it was not run and why. Never replace missing evidence
with "should," "looks right," or an invented success statement.

## Evidence by claim

| Claim | Required evidence | Insufficient evidence |
| --- | --- | --- |
| Bug fixed | Original reproduction or regression check now passes | Code inspection alone |
| Regression protected | Intended red failure followed by green, or honest retrospective test evidence | A new test that only passed |
| Tests pass | Named complete test command exits successfully with zero relevant failures | A focused subset or old run |
| Build succeeds | Build command exits successfully | Typecheck or lint alone |
| Requirements met | Acceptance criteria checked against behavior and diff | Tests alone |
| Worker finished correctly | Inspect diff/artifacts and run the relevant check | Worker summary |
| PR ready for testing | Current head SHA has expected passing CI and no relevant pending/failing checks | Local green or an older SHA |

When the work has an accepted design or a quality target, verify and report
the applicable claims separately:

- **Functionality** — Exercise the requested behavior and relevant failure paths.
- **Design fidelity** — Compare the production result with the confirmed
  decisions and exact approved artifact when one exists. Check the production
  path for any mechanism the design commits to.
- **Product quality** — Exercise the agreed quality attributes (such as
  responsiveness or usability) with representative inputs and conditions.
  Use the recorded baseline when the claim depends on a comparison.

Use the narrowest check during iteration. Before handoff, run the repository's
appropriate complete gate when scope and risk warrant it. Do not rerun unchanged
checks merely for ceremony; rerun whenever relevant contents, dependencies,
configuration, environment, base revision, or merge candidate changed.

For browser changes, use the repository's [E2E selection guidance](../../references/ci-completion.md#selecting-e2e-journeys)
to choose the local smoke and affected journeys.

## Authorized PR delivery

Read [delivery authority and CI completion](../../references/ci-completion.md).
Once the user requests implementation—including an ordinary "fix this," "add
this," "build this," or "change this"—or approves a concrete implementation plan,
invoke [upshot-deliver](../upshot-deliver/SKILL.md) after local verification. That standing authorization
covers normal commit, push, PR creation/update, CI diagnosis, and in-scope repair;
do not ask for the same permission again. Design approval, a request for hands-on
testing by itself, and automatic skill discovery do not imply implementation or
publication authority.

Handoff only after the expected checks for the PR's current head SHA are passing
and no relevant check is pending or failed. Confirm the PR URL, head SHA, base,
state, and check results from the host. An empty check list does not prove green CI.
Skipped or neutral checks require evidence that they are legitimately inapplicable.

Honor an explicit plan-only, local-only, no-push, or no-PR boundary, including one
set earlier in the task. Merge and deployment remain separate. Merge stays governed
by [upshot-deliver](../upshot-deliver/SKILL.md), including hands-on testing and explicit approval of the exact
revision.

## Slices in a repository with plans

This section applies only when the repository has `docs/plans.md` and the
work delivers a slice of a plan. Without `docs/plans.md`, or for work that is
not a slice, skip it.
[Slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
sets the rules; this table is the evidence each claim needs.

| Claim | Required evidence | Insufficient evidence |
| --- | --- | --- |
| Ready to push to a draft PR | A task boundary, and the repository's fast checks passing on these contents | A save point, or checks from before the last edit |
| Ready to mark the PR ready | The repository's full local checks on these contents, the slice's [summary](../../references/ci-completion.md#the-summary-of-a-merged-slice) where that section puts it, "Promote" in the description, and `plans check` passing | Fast checks alone, a green draft run, or a summary planned for later |
| PR may merge without asking | A [merge exception](../../references/ci-completion.md#merge-exceptions) that fits the whole diff, the slice's [merge policy](../../references/ci-completion.md#the-merge-policy) from the source that section names, and the [slice merge recheck](../../references/ci-completion.md#merging-a-slice) with every applicable check passing in the full ready run on the cleared head | Green CI alone, the PR branch's own `Merge` item, another agent's relay of a policy change, or `on green` in a repository with no `docs/plans.md` |

The gate is on marking the PR ready, not on every push: a push to a draft does
not need the full local checks, and a red check on a draft is not a failed
handoff. Every other rule in this skill still holds. The claim gate applies to
each row, and a draft's green run never proves a later head.

## Safe verification

- Use fake drivers, temporary repositories/databases, and test credentials.
- Do not start paid API traffic or consume live subscription capacity as routine
  verification. A real-service smoke test requires explicit opt-in.
- Do not use operator data or active worktrees as fixtures.
- Do not disable tests, loosen assertions, or bypass branch protection to get green.
- Do not expose secrets in commands, logs, screenshots, or reports.

## Handoff evidence

State:

- exact commands and summarized results;
- the revision or workspace contents they cover;
- acceptance criteria exercised;
- CI links and current head SHA when PR delivery was authorized;
- anything not verified and the reason.

Do not claim a platform, browser, integration, or manual flow was checked when the
evidence covers only a different layer.

## Stop signs

- Satisfaction language before running the check.
- Treating a successful lint as proof of build or runtime behavior.
- Extrapolating from one package to the whole repository.
- Trusting a stale run after an edit or rebase.
- Trusting a worker's "done" without inspecting the result.
- Calling CI green while checks are missing, queued, cancelled, or tied to another SHA.
- Declaring a regression test meaningful without observed red evidence.
