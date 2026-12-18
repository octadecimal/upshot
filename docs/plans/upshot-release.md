# Upshot Release Skill

**Status:** proposed

Proposed on Dec 17, 2026 from the release workflow brainstorm and [Release: Upshot 3.1.1](t3-thread://v2/34b2d9f5-3197-4e91-afbb-44098aba0058/mcp:f1e2197c-9569-40af-b3fd-a231730e1733). No slice is authorized yet.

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

## Slices

### 1. Add upshot-release skill and catalog integration

- **Status:** in progress
- **Depends on:** none
- **Merge:** on green

Picked for a build by the user on Dec 17, 2026.

**Scope:** Author `skills/upshot-release/SKILL.md`, register the 17th skill across `README.md`, `docs/install.md`, `site/index.html`, `skills/upshot-start/` (if cataloged there), and `tests/test_package.py` (`EXPECTED_SKILLS` only; `EXPECTED_VERSION` stays unchanged), add `site/index.html` to the release checklist in `AGENTS.md`, update `PRIVACY.md` and its "Last changed" date, and add behavior scenarios and evaluation coverage in `tests/scenarios.md`.

Create `skills/upshot-release/SKILL.md` covering four gated phases:

1. **Classify & Audit (on freshly fetched default branch):** Fetch the default branch (e.g., `origin/main`) and inspect `<last-tag>..<fetched-default-branch>` plus merged PRs/plans so classification and branching use the exact same revision. Apply SemVer precedence (`major` > `minor` > `patch`), handle missing tags (initial release), prereleases, empty ranges, and ambiguous changes (confirm with the user). Audit `site/` and `docs/` for version badges, skill counts/lists, install commands, and feature/screenshot drift. Get user confirmation on the target version and website scope before editing.
2. **Prepare Release PR:** Branch `release-<version>` from the recorded fetched default-branch SHA; bump version across discovered manifests, package files, docs, tests, and `site/` in one PR; update `CHANGELOG.md`; run the repository's validation suite; push and watch CI per [CI completion](../../references/ci-completion.md).
3. **Merge & Publish Gates:** Never auto-merge release PRs; require explicit user review/testing approval for the verified PR head before squash-merging. Require separate explicit authorization before tagging `v<version>` on the actual merged release commit, building/attaching release assets, creating the GitHub Release, and cleaning up temporary assets. Handle existing tags or partially published releases by stopping and reporting rather than overwriting.
4. **Post-Release Propagation (conditional, opt-in):** When applicable to the repository, offer post-release propagation only after publication, requiring explicit target selection and separate authorization for local refresh, linked-machine refresh, and downstream repository updates.

**Acceptance criteria:**
- `skills/upshot-release/SKILL.md` passes `tests/test_package.py` (frontmatter, provider neutrality, no project-specific names) and `python tests/baseline_lines.py check`.
- Skill count and catalog entries are updated consistently (`17` skills) across `README.md` (including category counts), `docs/install.md` (both skill-count mentions), `site/index.html`, `skills/upshot-start/` (if listed), and `tests/test_package.py` (`EXPECTED_SKILLS` and fixture/negative cases, leaving `EXPECTED_VERSION` untouched).
- `AGENTS.md` release checklist includes `site/index.html`.
- `PRIVACY.md` and its "Last changed" date reflect any release/propagation reach added by `upshot-release`.
- `tests/scenarios.md` includes scenarios (with behavioral evaluation run per `skills/upshot-author-skills/SKILL.md`) covering SemVer classification, stale revision handling, website drift in the release PR, denied publication, and partial propagation consent.
- All validation commands in `docs/contributing.md#validate` pass.
