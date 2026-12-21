# Upshot Release Skill

**Status:** active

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on 2026-12-20.

**Outcome.** The maintainer can include decision 4 in a final release or
resume it separately. Each selected server has a verified result or a
specific reason the rollout stopped.

**Proposed scope.** Update the gates, diagram, retry and report in the
[repository release skill](../../.agents/skills/upshot-release/SKILL.md).
Use the existing operator checker and runbooks. The agent follows the
approved procedure for writes. The checker only reads. No shipped helper,
new installer or change to the private checker is needed. Update the
maintainer disclosure and date in [PRIVACY.md](../../PRIVACY.md).

1. **Apply limits before discovery or probes.** `check-only` permits
   strictly read-only checks, with no lease, staging, refresh or writes.
   Never probe unselected targets without permission. `local-only` forbids
   remote target discovery and contact, even through the checker. Only the
   local canary or a local successor with privately verified same-release
   prerequisite results can advance. Require local lease access for writes
   and trustworthy sender-side evidence of fresh contact for verification.
   Otherwise report unverified and stop. Block procedures that exceed scope.
2. **Record authority.** Only for a canonical final intended as Latest,
   offer the ordered Windows updates and a distinct private VPS deployment
   choice in the Publish prompt. Name the probes, restarts, temporary access
   withdrawal, exact-version option and scope of compatible recovery. A
   Windows restart can end a local browser session without unpairing a device.
   A bare “publish” selects no servers. Record the selected roles and
   require explicit VPS consent. On follow-up, privately verify the
   original approval against the release,
   merge SHA, target mapping, actions and limits. Ask for any missing or
   changed authority. Registration grants none.
3. **Confirm before rollout.** On every attempt repeat the skill's step 4
   host checks. Require the canonical published final still to be Latest
   and its tag to peel to the independently recorded release PR merge
   commit. Stop on mismatch or supersession. Pin server packages to that
   commit, never a plugin snapshot or newer descendant.
4. **Resolve the operator procedure.** Accept only an explicit reference
   from the operator or trusted user-level instructions outside the checkout.
   It names the checker, role mapping, shared coordinator, allowed probes,
   recovery steps and existing authenticated remote channel. Verify the
   procedure and checker are regular files outside checkouts, owned by the
   operator or trusted administrator. Reject links, reparse points and any
   file or parent whose Windows ACL or Unix permissions allow untrusted
   writes or replacement. Never discover scripts in a repository, package
   or command search path. Use only the registered, verified channel for
   remote operations. Missing trust or access blocks rollout only. Send
   only role, tag, merge SHA, expected version and build, verified baseline,
   allowed actions and limits to each target. Keep hostnames, accounts,
   private paths, connection commands, identity IDs, credentials and raw
   data out of tracked guidance, briefs, checkpoints and reports.
5. **Serialize and preflight.** Use one operator-owned exclusive lease at
   the registered coordinator across all releases, callers and targets.
   Acquire atomically before rollout preflight for writes, check ownership
   before every mutation and hold through final verification or recovery.
   Stop on contention, unknown or lost ownership. Never steal a lease.
   Under the lease reconcile pending work against live state before acting.
   Run the read-only preflight against each selected target's verified
   previous release and expected tag. Compare installed and live builds,
   startup, health, identities, pairings, projects, grants and revocations
   privately. Establish mixed-version compatibility and prove both builds
   can read live state through upgrade and rollback. Halt before migrations,
   infrastructure changes or uncertain compatibility. Skip healthy current
   targets. Advance in decision 4 order only after verified prerequisites.
6. **Coordinate plugin refresh.** Opening the dashboard can install the
   caller's plugin build. Defer this skill's
   [plugin refresh](plugin-freshness.md#slice-3-refresh-installations-after-confirmed-publication)
   on selected Windows machines until the ordered server checks conclude.
   Keep the usual `main`, beta and hotfix rules and ordinary timing elsewhere.
   Leave independent schedules alone. Before each advance and again after
   refresh, recheck expected startup, installed and running builds and health.
   Halt and report outside drift without overwriting it. Decision 3 still
   governs downstream changes.
7. **Update Windows.** On each target, extract the exact commit's package
   into fresh isolated operator-owned staging outside checkouts. Verify
   package contents and entry point against the commit, the ready
   `dist/build.json` version and build, and every bundled file's SHA-256.
   As the installed account in its existing home, check
   [startup status](../work-dashboard.md#optional-features). Only when
   enabled, run the staged `tools/upshot.mjs dashboard startup enable`
   with the trusted runtime. Clean up only this temporary staging on exit.
   Verify persistent startup and live version and build against the tag.
   Require unchanged pairing identity and grants and healthy authenticated
   sender contact newer than preflight and the restart.
8. **Handle Windows refusals.** Stop on an older candidate, a different
   build of the same version or a failed build. The launcher may fall back
   automatically to an intact previous copy after crashes or damage. Detect
   and verify that result, then stop. Allow `--replace` only for preauthorized
   recovery to the exact verified compatible previous release. Allow
   `--retry` only for the same failed release after identifying and repairing
   the cause and getting fresh approval. Never force past a data error.
9. **Handle the receiver last.** Match its installed and running baseline
   to a verified published release. Compare shipped runtime files, tools,
   assets, package and build manifests, Node runtime and deployment units
   with the target. For version metadata alone, retain the healthy receiver
   unless exact convergence was requested. Prove unchanged MainPID and start
   time or equivalent run identity, stable receiver and pairing identities,
   private HTTPS health and newer healthy sender reports. Record actual
   version and build and the reason for retention. Uncertain equivalence
   requires a stop or a separately preauthorized compatible exact cutover.
10. **Cut over when needed.** Stage and verify the exact-tag package with
    the existing verified Node runtime. Follow the
    [systemd runbook](../receiver-systemd.md#withdraw-roll-back-or-remove)
    for withdrawal, masking, atomic switch and guarded startup. Preserve the
    units and [access configuration](../work-dashboard.md#run-the-combined-view-on-a-private-vps).
    Before restoring the same approved access verify service identity,
    live version and build, limits and continuity of all preflight state.
    Then verify private HTTPS and fresh authenticated reports from expected
    senders. Use strict all-target `Verify` only when in scope and expecting
    every running build to match.
11. **Recover and resume.** Stop later targets on failure. Roll back only
    affected software within scope, rechecking compatibility and health.
    Preserve current homes and all intervening data, grants and revocations.
    Never restore stale state, reset or re-pair. Keep unsafe access offline.
    Privately checkpoint release and approval references, role, stage,
    installed and live builds, health and reason. Mark operations `pending`
    before dispatch or cutover. Record `current`, `updated`, `retained`,
    `automatic fallback`, `rolled back`, `skipped`, `blocked` or `failed`
    from evidence. Release only a lease still owned after recording the
    stopping point. On retry repeat the gates and resume outstanding work
    only. Never repeat an unresolved cutover or healthy success, retag or
    republish.

**Verify.** Add and run [behavior scenarios](../../tests/scenarios.md)
using synthetic records and call-logging stand-ins only. Cover ordered
success, an early newer `main` plugin and post-refresh drift, failed canary,
refusals, automatic fallback, scoped recovery, stale contact, missing consent,
supersession, spoofed registration, unsafe staging, partial selection and
both limits. Exercise incompatible state or units, retained versus restarted
receiver, concurrent retries and interrupted cutover with a later revocation
surviving rollback. Assert calls, omissions and redacted outcomes. Replay
RU1–RU3, RU6, RU8 and BETA6–BETA7 as controls. Never publish, run the
operator checker, contact live targets or deploy during implementation.
