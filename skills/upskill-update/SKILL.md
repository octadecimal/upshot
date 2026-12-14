---
name: upskill-update
description: Use when checking or updating a repository's pinned Upshot command.
---

# Upskill Update

Maintain the calling repository's tracked command pin. Installed plugins,
global settings, and releases have separate update workflows; an installed
plugin update request does not authorize changing a repository pin.

## Identify the pin and target

Read the caller's guidance and declared validation command. Fetch its default
branch and inspect that snapshot. Trace the command through scripts and files
to exactly one tracked source of its Upshot Git SHA. Resolve the command,
regardless of where it stores the SHA: it must use exactly
`github:octadecimal/upshot#<40 hex digits>`. A package script or a pin file
read by the command can qualify. Reject short SHAs, refs, malformed values,
and noncanonical repositories. Ignore examples, documentation links, and
installed plugin versions. If the pin is missing, malformed,
ambiguous, settings-only, or cannot be tied to the command, explain the
evidence and stop before editing.

Query `git ls-remote https://github.com/octadecimal/upshot.git refs/heads/main`.
Require exactly one line naming that exact ref and one full 40-digit
hexadecimal SHA. Stop on a failed, missing, malformed, or ambiguous lookup;
do not substitute a cached ref. Record this target snapshot for the run.
Report the tracked pin file and key or precise location, the current SHA,
and the target SHA in every result, including no-op and check-only results.
Compare valid hexadecimal SHAs case-insensitively. If they match, report that the pin is
current and stop without a branch, commit, or PR. A check-only request also
stops here, reporting whether an update is available without editing.

## Reconcile existing work

Inspect open update PRs against the caller's base by their actual complete
diffs and heads, not titles alone. Reuse a single matching PR only if its
whole diff changes just this pin from the current SHA to the target and you
have authority to continue its branch. Link stale, conflicting, multiple, or
unowned update PRs and stop for review. Recheck for competing updates just
before publication. If a push or creation reports a competing change,
refresh the branch and PR evidence; reuse an eligible match or report the
existing work. Never overwrite it or create a duplicate.

## Update and deliver

Honor the request's authority and local-only or publication limits. On an
isolated branch from the fetched current base, change only the pin SHA to the
recorded target. Inspect the entire diff to confirm only those bytes changed.
Run the caller's declared validation command through the updated pin and its
required local checks. Inspect the entire diff again before publishing. If
validation fails or needs another edit, report the failure and leave the old
pin in use; do not publish the unvalidated change. Preserve the isolated work
for inspection without changing the caller's base.

Follow [delivery authority](../../references/ci-completion.md#delivery-authority)
and [current revision evidence](../../references/ci-completion.md#observe-the-current-revision).
Record source and target SHAs, the validation command and result, PR URL and
current head, and CI outcome when applicable. Merge on green only with explicit
merge authority for this pin update under the caller's rules; otherwise wait
for the required testing and approval of the revision. Before merging, verify
that the authorized pin-only diff and the green head still match. A merge that
triggers deployment also requires separate deployment authorization. A merge
policy for the PR that shipped this skill grants no authority in the caller.
