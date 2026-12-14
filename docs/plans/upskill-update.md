# Upskill update

**Status:** complete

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
3. The explicit combined invocation's merge authority applies to an eligible
   pin-only PR. Follow [delivery authority](../../references/ci-completion.md#delivery-authority)
   for caller policy, testing, later holds, and separate deployment authority
   (PR #71).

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

- **Status:** merged in #71
- **Depends on:** Slice 1
- **Merge:** on green

Refreshed existing verified installations and the calling project's existing
pin against one upstream snapshot, with read-only and installation-only modes.

Rules:

- The explicit combined update grants narrow pin-only merge authority, subject to caller policy, testing, holds, and separate deployment authorization.
- An installed refresh must verify the provider, source, and complete artifact before project discovery or edits.
