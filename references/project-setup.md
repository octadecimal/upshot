# Project setup and operational pin

Use this contract for `upshot-init`, an accepted first-plan offer, and
`upshot-update`. Read the caller's instructions, tracked files, supported shells,
active pull-request CI, and existing commands before choosing a change. Do not
treat a documentation example, link, unused value, installation version, or CI
setting alone as an operational source. Trace the contributor validation
command and any active PR CI invocation through their launchers to every
tracked source that actually supplies the Upshot package revision.
Independent literals count separately even if identical. A tracked source
can serve several callers. Report each location and resolved value. If an
execution path or source cannot be verified, resolve it before writing.

A usable pin resolves to `github:octadecimal/upshot#<sha>` with a full
40-digit hexadecimal commit. For setup, preserve an agreed full SHA. If
operational sources disagree or contain a moving or incomplete ref, use an
explicit user target or ask which revision to keep before writing. When
there is no operational pin and no user target, record the full SHA of the
canonical Upshot `main` fetched for setup and use it. Before writing,
publishing, or running a retained or selected SHA, fetch `main` from
`https://github.com/octadecimal/upshot.git` into an isolated temporary Git
repository. Use `git merge-base --is-ancestor` against that fetched ref, with
enough history to prove reachability. GitHub may also resolve fork commits
from the upstream URL. Stop and report if access or proof fails.

## Adoption and repair

An explicit adoption request is opt-in; do not ask again. The planning offer
is also opt-in once accepted. Require an actual planning subject before any
write; ask for one if missing. Planning owns the first plan and its PR. The
index, first real plan, tracked launcher, contributor instructions, and PR CI
check land together. Never manufacture a placeholder plan. If an existing
`docs/plans.md` is unrelated or its role is uncertain, ask before writing.
Until the user confirms its role, preserve it and stop setup. Preserve
existing plans during repair.

Prefer a suitable existing tracked launcher; otherwise prefer a root package
script where the project already uses a package manifest. Inspect names before
adding a script or CI workflow and resolve collisions without overwriting
unrelated content. Do not add a package manifest to an unrelated stack without
agreement. Choose an alternative compatible with its supported shells. Have
contributor instructions and the applicable PR CI call the same tracked
launcher, which owns the sole pin. Follow the adoption guide's
[CI example](../docs/adopting.md#in-ci) for Node/npm and when to run the check.
When configuring PR CI for a repository with plans, recommend
[fast checks on a draft](ci-completion.md#fast-checks-on-a-draft): finish
review, fixes, and the affected journeys on the draft, then mark it ready once.
Preserve unrelated jobs, triggers, and existing required
check names; ask when applicable CI or launcher conventions cannot be inferred.

Check the real plans with the verified shared command before publishing. If
plans are missing or validation fails during repair, report the problem and
leave the existing integration in use. If a valid index and real plans already
pass with one shared pin used by contributors and CI, report current without
a branch or PR. Inspect open work and reuse an owned equivalent repair PR when
appropriate; preserve conflicting or unowned work. Follow ordinary repository
delivery authority and limits. Do not modify local plugin installations.
