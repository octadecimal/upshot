# Upshot init

**Status:** proposed

Proposed on Dec 15, 2026 after a repository update exposed a split pin.

[Planning index](../plans.md)

**Goal** A repository can adopt Upshot plans or repair its existing integration
with one tracked launcher shared by contributors and CI.

## Why

A repository had the same Upshot SHA in its agent instructions and CI.
`upshot-update` refreshed the installed skills and stopped at the two tracked
sources. The repository needed a setup change before a pin-only update could
work. The [adoption guide](../adopting.md) already describes the desired
integration, and `upshot-plan` can offer to start it during planning.

## Decisions

1. Add `upshot-init` for explicit project adoption with a first plan and for
   repair of existing integrations. Reuse adoption from `upshot-plan` after
   opt-in. Keep the setup in skill guidance (user, Dec 15, 2026).
2. Consolidate pins without changing existing plans. When pins disagree, use
   the target the user gave or ask which revision to keep (user, Dec 15, 2026).
3. Review the design adversarially with Opus where appropriate and build all
   slices with the `on green` merge policy (user, Dec 15, 2026).

## Slices

### Slice 1: Adopt and repair an Upshot project integration

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

**Outcome** `upshot-init` sets up the plan workflow in one reviewed change or
repairs the tracked command an existing workflow uses.

**Changes for members** Ask `upshot-init` to set up Upshot plans or fix a split
pin. `upshot-update` can direct you there when its pin-only path cannot proceed.

- Share setup guidance across the new skill, the adoption guide, and the
  accepted first-plan path in `upshot-plan`. Require a real planning subject
  before writing. An explicit request to adopt plans is opt-in. Planning owns
  the first plan and its pull request. Its offer and handoff name the index,
  first plan, tracked launcher, contributor instructions, and CI check that
  land together. Protect an unrelated or ambiguous index.
- Share one operational pin-discovery contract with `upshot-update`. Trace the
  contributor and active CI commands to tracked sources. Count two independent
  literals as two sources even when the values match. Ignore examples, links,
  and unused values. Preserve a single agreed full SHA through consolidation.
  If sources disagree or use a moving ref and the user has supplied no target,
  ask before writing. Verify the SHA to be retained or introduced is reachable
  from canonical Upshot `main` before invoking it.
- Prefer a root package script when it fits. Preserve a suitable existing
  launcher, resolve name collisions before editing, and use an alternative that
  works in the repository's supported shells. Do not add a package manifest to
  an unrelated stack without agreement. Add a check to the applicable PR CI
  using the documented Node/npm requirements. Preserve unrelated jobs, triggers,
  and required check names. Surface CI or launcher conventions that cannot be
  determined from the repository before changing them.
- A repo with a valid index, real plans, one pin and a passing shared command
  already used by contributors and CI needs no branch or PR. Reuse an owned
  equivalent repair PR when appropriate. Report failed validation or missing
  plans during repair without rewriting plans or adding a broken CI check.
- Report missing or split project setup in `upshot-update` and suggest an
  explicit init request. Keep update's existing scope and any completed local
  refresh. Setup leaves local plugin installations alone and follows the
  repository's ordinary delivery authority.
- Update the packaged skill catalogue, authoring metadata, adoption guidance,
  and privacy disclosures. Keep this in the skills and references.

**Verify** Run package and plan checks. Use isolated trials with stubbed host
operations for both adoption entry points, a missing subject, an ambiguous
index, matching and conflicting duplicate pins, a SHA outside canonical main,
an idempotent rerun, the update handoff, and a routine task that leaves plans
inactive. Verify that contributor instructions and CI execute the same tracked
command and that a later pin-only update can identify its single source.
