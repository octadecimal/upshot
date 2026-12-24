# Upshot init

**Status:** complete
**Area:** Plan workflow
**Follows:** [Adoption guide](adoption-guide.md)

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

- **Status:** merged in #85
- **Merge:** on green

Added [`upshot-init`](../../skills/upshot-init/SKILL.md) and the shared
[project setup guidance](../../references/project-setup.md). The skill
adopts Upshot with the first real plan or repairs its shared command and CI
integration. Updated planning, pin updates, and the packaged skill catalog.

Rules:

- Explicit adoption passes opt-in to planning. The first real plan, index,
  tracked launcher, contributor instructions, and CI check land together.
- Setup and update trace operational callers to pin sources. A pin must
  be reachable from canonical Upshot main before it is written,
  published, or run.
- Repair preserves existing plans and unrelated workflows. A healthy
  integration needs no PR. Split pins lead update to suggest an explicit
  init request while preserving any completed local refresh.
