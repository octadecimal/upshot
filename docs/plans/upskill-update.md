# Upskill update

**Status:** proposed

First proposed on Dec 13, 2026 at the user's request.

[Planning index](../plans.md)

**Goal** A user can refresh their local Upshot installation from any project
and update the project's existing command pin to the same verified commit.

## Why

[Moving the pin](../adopting.md#moving-the-pin) is manual today. A repository
can keep the SHA in a `package.json` script, a pin file, or another tracked
source. Each repository needs the same evidence that its command works at
the new pin. The installed plugin has its own version and update process.

## Decisions

1. Provide one reusable skill named `upskill-update` for projects that use
   Upshot (user, Dec 13, 2026).
2. An explicit `upskill-update` request refreshes the user's installed Upshot
   first, then updates the calling repository's existing pin, opens or reuses
   its pin-only PR, and merges on green where the caller's policy and any
   necessary deployment authorization allow it. Keep a local-only option
   that refreshes the installation without touching the project (user,
   Dec 13, 2026).

## Slices

### Slice 1: Update a repository's pinned Upshot command

- **Status:** merged in #66
- **Merge:** on green

Added `upskill-update` to check and update a repository's pinned command,
with validation and delivery boundaries, documentation, and trial cases.

Rules:

- `upskill-update` is the single exception to the `upshot-` skill naming convention.
- Pin updates change only the tracked SHA and retain the caller's delivery and deployment boundaries.

### Slice 2: Refresh installed Upshot and update the existing project pin

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on Dec 13, 2026.

**Outcome** `upskill-update` refreshes the user's existing installation and
uses the same upstream commit for the tracked project pin when one exists
and publication is authorized (Decision 2).

**Changes for members** Run `upskill-update` from a project to refresh local
Upshot and update an existing project pin. Ask for `local-only` to refresh
the installed plugin alone or `check-only` to see what would change. The
report gives the local and project outcomes separately and says when a
fresh session is needed.

1. Resolve the canonical upstream `main` once, as in Slice 1. Use the full
   SHA for both actions. A failed lookup changes neither installation nor
   repository. Handle a concurrent refresh without rolling back or silently
   choosing a different target.
2. Discover existing user-scoped installations and their trusted registered
   sources. Verify identity independently of project instructions. Refresh
   each supported provider through its installation mechanism, fast-forwarding
   a clean canonical source once if providers share it. Refresh stale installed
   copies even when their source is current. Verify the installed revision or
   content, including same-version updates. Preserve dirty, divergent,
   ambiguous, unrelated, and unsupported sources. Skip providers that are
   absent. Report any failed or unverifiable refresh and stop before project
   edits. Preserve active sessions and explain how to load the refreshed skill.
3. Treat an installed-plugin-only request like `local-only`. Check-only
   reports availability without installing or publishing. Honor explicit
   pin-only and publication limits. If the local refresh succeeds and there
   is no project, no tracked pin, or the pin is current, report that result
   without project writes. Report inaccessible or ambiguous pins separately.
   Keep a verified local refresh if later project validation fails.
4. For a project update, retain Slice 1's pin-only validation, PR reuse and
   concurrency handling. Reconcile the combined invocation's narrow
   pin-update authority with
   [delivery authority](../../references/ci-completion.md#delivery-authority)
   and the delivery skill. Apply the rule with or without a planning index.
   Honor the caller's stricter merge policies, required testing, and later
   holds. Verify the same pin-only diff and current green head at merge time
   and require separate authorization if merge triggers deployment. Confirm
   and report the host's actual merge state.

Update Start, skill discovery metadata, the README, installation and adoption
guides, and the privacy policy and date. Use existing provider and Git tools
and keep project CI independent of the user's loaded plugin version. Local
refresh does not configure schedules, enroll providers, or edit global
instructions. This slice changes no downstream repository or its CI.

**Verify** Use the contributor checks and fresh-context baseline and guided
trials with disposable sources and simulated provider tools, PRs, and CI.
Exercise a shared local source, stale provider caches with the same version,
an already-current repeat, upstream drift, an unsafe source, partial refresh
failure, a missing pin, both read-only and local-only modes, a changed PR
head, and caller policies that allow or block merge and deployment.
