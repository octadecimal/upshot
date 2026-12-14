# Upskill update

**Status:** proposed

Proposed on Dec 13, 2026 at the user's request. No slice is authorized.

[Planning index](../plans.md)

**Goal** A repository can ask Upshot to update its pinned command and see
exactly which commit its validation will use.

## Why

[Moving the pin](../adopting.md#moving-the-pin) is manual today. A repository
can keep the SHA in a `package.json` script, a pin file, or another tracked
source. Each repository needs the same evidence that its command works at
the new pin. The installed plugin has its own version and update process.

## Decisions

1. Provide one reusable skill named `upskill-update` for projects that use
   Upshot (user, Dec 13, 2026).

## Slices

### Slice 1: Update a repository's pinned Upshot command

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 13, 2026.

**Outcome** `upskill-update` checks the calling repository's pin and, when an
update is needed and authorized, delivers one PR that changes only the SHA
(Decision 1).

**Changes for members** Ask `upskill-update` to check or update the
repository's pin. The reply identifies the pin, the current and target SHAs,
and the PR and validation evidence when applicable.

Ship `skills/upskill-update/SKILL.md` and its `agents/openai.yaml`, and route
pin maintenance requests from [Start](../../skills/upshot-start/SKILL.md).
Make the requested name a single exception to the [`upshot-` naming
convention](waypoint-2.md#decisions). Use existing Git and PR tools through
the skill's instructions. This slice adds no helper, CLI command, or config
format.

1. Read the caller's guidance and trace its declared validation command to
   [one tracked pin](../adopting.md#where-to-keep-the-pin) on its freshly
   fetched default branch. For example, `npm run upshot -- plans check` may use
   `github:octadecimal/upshot#<full SHA>` from `scripts.upshot`. A pin file
   or another tracked source can work when the declared command uses it.
   Ignore examples, documentation links, and the installed plugin's version.
   Report a missing, malformed, ambiguous, or settings-only pin, or a
   command that cannot be tied to that pin, before editing anything.
2. Query the canonical `https://github.com/octadecimal/upshot.git` for
   the exact `refs/heads/main` ref. Require one full 40-digit hexadecimal
   SHA and use that snapshot for the run. Stop if the lookup fails or is
   ambiguous. When the caller already uses that SHA, report it without
   creating a branch, commit, or PR. A check-only request reports the two
   SHAs and whether an update is available, with no edits.
3. Inspect open update PRs against the caller's base by their actual diffs.
   Reuse a single matching pin-only PR for the target SHA when the skill has
   authority to continue its branch. Link stale, conflicting, multiple,
   or unowned updates for review and stop. Recheck before publication. If a
   competing push or PR creation is reported, refresh and reuse or report
   the existing work instead of pushing over it or opening another PR.
4. On an isolated branch from the caller's current base, change only the
   SHA. Verify the whole diff, then run the declared command through the
   updated pin and the caller's required local checks. Verify the diff
   again before publishing. If validation fails or requires another edit,
   report the failure and leave the old pin in use. Honor the caller's
   local-only and publication limits.
5. Follow [delivery authority](../../references/ci-completion.md#delivery-authority)
   and [current revision evidence](../../references/ci-completion.md#observe-the-current-revision).
   Record the source and target SHAs, validation command and result, PR
   URL and current head, and CI outcome. Merge on green only with explicit
   authority for this pin update under the calling repository's rules.
   Without it, wait for the required testing and approval of the revision.
   Check that the authorized pin-only diff and green head still match at
   merge time. A merge that triggers deployment also requires separate
   deployment authorization. The build slice's merge policy applies only
   to the Upshot PR that delivers the skill.

Update the README catalog, installation counts, adoption guide, and
[privacy policy](../../PRIVACY.md) and its date. Document the upstream
lookup and calls to the repository's host. The skill maintains the caller's
tracked command pin. Installed plugins, global settings, and releases have
their own workflows. Building the slice changes only Upshot.

**Verify** Extend the exact package catalog and README matcher for the
single new skill name, and run [contributor validation](../contributing.md#validate).
Add [behavior scenarios](../../tests/scenarios.md) and [repeatable
trials](../../tests/behavioral-regressions.md) before authoring the skill.
Use disposable repos and simulated remotes and CI. Compare baseline and
guided decisions, diffs, and stop points for a script and a pin file,
a repeat after merge, missing or ambiguous input, failed lookup or validation,
existing or competing PRs, and a changed PR head. Exercise publication
limits and merge authority with and without a deployment trigger. Include
an installed-plugin update request as a control that leaves the pin alone.
