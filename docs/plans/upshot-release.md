# Upshot Release Skill

**Status:** complete
**Area:** Install and release
**Follows:** [Upshot update](upshot-update.md)

Proposed on Dec 17, 2026 from the release workflow brainstorm and [Release: Upshot 3.1.1](t3-thread://v2/34b2d9f5-3197-4e91-afbb-44098aba0058/mcp:f1e2197c-9569-40af-b3fd-a231730e1733). Built in #189, then moved to repo-local `.agents/skills/upshot-release/SKILL.md` (restoring the shipped 16-skill catalog).

Slice 2 proposes a dashboard rollout for future releases. This plan grants
no deployment authority.

[Planning index](../plans.md)

**Goal:** Give Upshot a reusable `upshot-release` skill that classifies SemVer bumps from the fetched default branch, audits and updates the website/docs in the release PR, enforces separate merge and publish gates, and offers opt-in post-release propagation where applicable.

## Why

Releases currently rely on ad-hoc instructions across `AGENTS.md`, `docs/contributing.md`, `docs/install.md`, and `CHANGELOG.md`. Two gaps surfaced in recent releases:

1. **SemVer classification & changelog drafting** are repeated manually from `git log` and merged PRs.
2. **Website drift** is easy to miss: [site/index.html](../../site/index.html#L34) carries a hardcoded version badge (`3.2`) and feature/skill sections deployed by [.github/workflows/pages.yml](../../.github/workflows/pages.yml) that are not checked by `tests/test_package.py`.

## Decisions

1. **Portable shipped skill (Dec 17, 2026):** `skills/upshot-release/SKILL.md` is provider-neutral and project-agnostic (per `AGENTS.md` and `skills/upshot-author-skills/SKILL.md`). It discovers repo-specific versioned files, release asset commands, and validation suites by reading `AGENTS.md`, `CONTRIBUTING.md`, `docs/contributing.md`, and searching for the current version string.
2. **Website updates in the release PR (Dec 17, 2026):** When the website audit finds stale version badges, skill lists, install snippets, or feature/screenshot drift, `upshot-release` includes those updates directly in the release PR rather than deferring to a separate PR. Note that merging `site/**` changes to `main` triggers Pages deployment independently of GitHub Release publication.
3. **Post-release propagation offer (Dec 17, 2026):** After a release is published, `upshot-release` offers opt-in post-release propagation when applicable to the repository (e.g., refreshing local/linked-machine installs and updating downstream projects), requiring explicit target selection and separate authorization for each scope.
   **Superseded for installation refresh by [Plugin freshness decision 3](plugin-freshness.md#decisions) (Dec 18, 2026).**
   Downstream repository changes still require separate authorization.
4. **Dashboard updates (Dec 20, 2026).** Use the repository's release skill
   after publication to update the existing Windows canary, then the second
   Windows machine, then the private VPS receiver. Use the published tag
   for updates, verify reconnection and preserve pairings and data. A
   version-only release can leave the healthy receiver running unless the
   operator requests exact version convergence.

## Slices

### 1. Add upshot-release skill and catalog integration

- **Status:** merged in #189
- **Depends on:** none
- **Merge:** on green

Added `skills/upshot-release/SKILL.md`, which runs a release in four gates:
classify and audit, the release pull request, merge then publish, and opt-in
propagation. The catalog now lists 17 skills, and `tests/scenarios.md` holds
release scenarios RL1 to RL7.

Rules:

- Classify and branch from one recorded, freshly fetched default-branch SHA.
  When it moves before branching, classify and confirm again.
- Website and docs fixes go in the release pull request itself.
- A release pull request never merges on green or under a merge exception.
  Tagging and publishing need a second authorization after the merge.
- An existing tag or partial release is reported, never overwritten.
- Propagation acts only on the targets the user selects, each authorized
  separately. **Superseded for installation refresh by [Plugin freshness decision 3](plugin-freshness.md#decisions).**
- A new skill updates the counts in `README.md`, `docs/install.md`,
  `site/index.html`, and `EXPECTED_SKILLS` in `tests/test_package.py`.

### Slice 2: Roll out a published dashboard to existing servers

- **Status:** merged in #326
- **Merge:** on green

The repo-local release skill includes the ordered rollout of a confirmed
Latest final to the Windows canary, second Windows machine and private VPS
receiver. The rollout reference uses the approved operator procedure and
existing runbooks. The maintainer disclosure and synthetic release scenarios
cover the new server actions.

Rules:

- Bind selected server roles, actions and limits to the exact release merge
  commit. Publication alone selects no servers. VPS deployment needs distinct
  consent. Repeat the publication checks before rollout or retry.
- Enforce check-only and local-only before discovery. Verify the external
  operator procedure, checker and approved channels. Use one shared exclusive
  lease for writes. Keep private target and state details in the operator's
  environment.
- Verify the staged package, compatibility, build and live continuity.
  Order server work by verified prerequisites and defer selected Windows
  plugin refresh until selection and server evidence permit it. Treat outside
  drift as a stop.
- Retain a healthy receiver on a metadata-only release unless exact
  convergence was authorized. Verify run identity and fresh sender reports.
  Use guarded cutover with private access withdrawn when a restart is needed.
- Reconcile pending operations before retry. Scope recovery to compatible
  software and preserve current homes, pairings, grants and revocations.
  Hand a superseded pending update to separately authorized operator
  recovery. Block later rollouts while the update is unresolved. Report
  each role's verified outcome or stopping reason.
