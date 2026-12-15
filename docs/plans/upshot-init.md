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

- **Status:** proposed
- **Merge:** on green

**Outcome** `upshot-init` sets up the plan workflow in one reviewed change or
repairs the tracked command an existing workflow uses.

**Changes for members** Ask `upshot-init` to set up Upshot plans or fix a split
pin. `upshot-update` can direct you there when its pin-only path cannot proceed.

- Share one setup procedure between the new skill, the adoption guide, and the
  accepted first-plan path in `upshot-plan`. Planning owns the real first plan
  and its pull request. Add the index, plan, tracked launcher, contributor
  instructions, and CI invocation together. Preserve unrelated Markdown and
  existing CI settings, and clarify an ambiguous index before writing it.
- During repair, trace the contributor and CI commands before editing. Prefer a
  root `package.json` script when it fits. Keep a suitable existing single
  launcher or use a portable repository-native one. Preserve the agreed pin
  through consolidation and verify its full SHA against the canonical source.
  With conflicting pins and no chosen target, stop before project writes.
- Make a working integration a no-op. Route missing or split project setup out
  of `upshot-update` without expanding its edits or merge authority. Use the
  repository's ordinary delivery rules for repair. Setup leaves local plugin
  installations alone.
- Update the packaged skill catalogue, authoring metadata, adoption guidance,
  and privacy disclosures. Keep this in the skills and references.

**Verify** Run the package and plan checks. Exercise first adoption via both
entry points, duplicate and conflicting pins, a healthy no-op, an ambiguous
index, and the update handoff. Verify that contributor instructions and CI
actually invoke the same tracked command and that it validates the real plans.
