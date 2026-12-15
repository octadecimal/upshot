# Project setup and operational pin

Use this contract for `upshot-init`, an accepted first-plan offer, and
`upshot-update`. Read the caller's instructions, tracked files, supported shells,
active pull-request CI, and existing commands before choosing a change. Do not
treat a documentation example, link, unused value, installation version, or CI
setting alone as an operational source. Trace both the contributor validation
command and active PR CI through their launchers to every tracked source that
actually supplies the canonical Upshot package revision. Two independent
literals are two sources even if identical; two callers of the same tracked
source are one. Report each location and resolved value. Unclear execution
paths or inaccessible sources are ambiguous, not evidence of one source.

A usable pin resolves to `github:octadecimal/upshot#<sha>` with a full
40-digit hexadecimal commit. For setup, preserve an agreed full SHA. If
operational sources disagree, or use moving refs, use an explicit user target
or ask which revision to keep before writing. Do not silently select the
newest. Before running a retained or selected SHA, fetch canonical Upshot
`main` into an isolated temporary Git repository and prove the commit is an
ancestor of that fetched ref. Merely resolving the SHA from the upstream URL
is insufficient: a fork commit may resolve there. If proof or access fails,
stop before invoking the pin and report the blocker.

## Adoption and repair

An explicit adoption request is opt-in; do not ask again. The planning offer
is also opt-in once accepted. Require an actual planning subject before any
write; ask for one if missing. Planning owns the first plan and its PR. The
index, first real plan, tracked launcher, contributor instructions, and PR CI
check land together. Never manufacture a placeholder plan. If an existing
`docs/plans.md` is unrelated or its role is uncertain, ask before touching it;
preserve it on a negative answer. Preserve existing plans during repair.

Prefer a suitable existing tracked launcher; otherwise prefer a root package
script where the project already uses a package manifest. Inspect names before
adding a script or CI workflow and resolve collisions without overwriting
unrelated content. Do not add a package manifest to an unrelated stack without
agreement. Choose an alternative compatible with its supported shells. Have
contributor instructions and the applicable PR CI call the same tracked
launcher, which owns the sole pin. Use the documented Node/npm requirements
for that CI step. Preserve unrelated jobs, triggers, and existing required
check names; ask when applicable CI or launcher conventions cannot be inferred.

Check the real plans with the verified shared command before publishing. If
plans are missing or validation fails during repair, report the problem; do not
rewrite plans or add a broken check. If a valid index and real plans already
pass with one shared pin used by contributors and CI, report current without
a branch or PR. Inspect open work and reuse an owned equivalent repair PR when
appropriate; preserve conflicting or unowned work. Follow ordinary repository
delivery authority and limits. Do not modify local plugin installations.
