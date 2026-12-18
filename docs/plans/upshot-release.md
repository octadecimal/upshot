# Upshot Release Skill

**Status:** complete

Proposed on Dec 17, 2026 from the release workflow brainstorm and [Release: Upshot 3.1.1](t3-thread://v2/34b2d9f5-3197-4e91-afbb-44098aba0058/mcp:f1e2197c-9569-40af-b3fd-a231730e1733). Built in #189, then moved to repo-local `.agents/skills/upshot-release/SKILL.md` (restoring the shipped 16-skill catalog).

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
