# Guidance preflight

[Plan](../skills/upshot-plan/planning-with-plans.md#6-hand-off-to-a-build) runs
this before it hands off a build, and [Build](../skills/upshot-build/SKILL.md)
before it records a pick or launches work. It finds installed files that are
older than the latest release, and session instructions that are older than
the installed files. Each caller checks for itself. What a sender says about
its own version is not evidence here.

## What it may change

The preflight authorizes one thing: the installation refresh in
[Update](../skills/upshot-update/SKILL.md#refresh-existing-installations), for
the Upshot installation that this session's harness loads, and only once that
installation is confirmed stale. Never run the combined mode, read or edit a
project's pin, enroll a provider, or clear a cache.

- Skip it for a read-only inquiry, such as which slices are ready.
- Under an explicit no-update, read-only or `check-only` limit, do only the
  steps that write nothing, fetches included. Refresh is then unavailable:
  follow [when proof or refresh is unavailable](#when-proof-or-refresh-is-unavailable).
- A no-push or no-PR limit covers publication. It does not stop a refresh.

## 1. Resolve the release once

From a neutral directory, read the latest published release of
`octadecimal/upshot` from its host. `gh release view --repo octadecimal/upshot
--json tagName,isDraft,isPrerelease` returns it, and so does the host's
"latest release" API. Require one release that is neither a draft nor a
prerelease. Then peel its tag:

```text
git ls-remote https://github.com/octadecimal/upshot.git "refs/tags/<tag>" "refs/tags/<tag>^{}"
```

The `^{}` line names the commit of an annotated tag. Without that line, the
tag's own line names it. Require a full SHA that the host, or Git after a
fetch, confirms is a commit.

Record the tag and SHA in the run's
[delivery checkpoint](delivery-checkpoint.md). This is the run's only lookup.
Retries, added slices and resumes reuse the snapshot, even after a newer
release, and check the local evidence again. A run that began without this
check resolves the release at its first one. A lookup that fails is the run's
result too. Never fall back to `main`, a draft, or a tag with no published
release. Update's own target for an ordinary request stays as it is.

## 2. Compare the effective installation

Find the installation through the provider's own records, as its guide says:
[claude-code.md](providers/claude-code.md#find-the-effective-installation),
[codex.md](providers/codex.md#find-the-effective-installation) or
[antigravity.md](providers/antigravity.md#refresh-an-installed-plugin). It must
be the session's active plugin root, which the same guide says how to find. A
different or unresolved root, such as a project's own installation, leaves this
one unproven. Apply Update's checks of identity, user scope, cleanliness, ancestry and the complete
artifact. Compare file contents as the source's checkout would store them, so
that a line-ending conversion is not a mismatch.

| Evidence | Result |
| --- | --- |
| The complete artifact matches the release commit | Current. Change nothing |
| It matches a later commit that is proven to be on canonical `main` | Newer. Change nothing |
| It matches an ancestor of the release commit, or has an older version and other content | Stale |
| It has the release's version, other content, and no match among later canonical commits | Stale |
| Anything else, including unknown expected files and a later commit that is not on canonical `main` | Unproven |

Unreleased commits on `main` never make an installation stale. Any fetch here
only proves ancestry. It never changes the target.

- **Stale**, with a source that passes every Update check and is not past the
  release commit: go to step 3.
- **Current or newer:** go to step 4.
- **Otherwise:** warn and go on, as below.

### When proof or refresh is unavailable

Warn the user in one line with the reason, record `unknown` and that reason,
and leave the installation alone. The preflight ends here and the work goes
on. This is the result for:

- a lookup that is offline, refused or ambiguous;
- provider records that are missing, partial, malformed or contradictory;
- a marketplace that is remote only, or a scope other than the user's;
- a source that is dirty, divergent, or not proven canonical;
- a stale copy whose source is already past the release commit;
- a provider whose guide has no verified refresh procedure;
- a limit that forbids the refresh.

## 3. Refresh a stale installation

Refresh against the recorded commit, with Update's checks immediately before
and after each write. Then verify the complete artifact again. The provider
guide has the refresh ([claude-code.md](providers/claude-code.md#refresh-an-installed-plugin),
[codex.md](providers/codex.md#refresh-an-installed-plugin)).

The provider copies whatever its source holds, so run its refresh only while
the source is at exactly the recorded commit. A source already there is not
moved. A source at a later commit would install unreleased guidance: never roll
it back and never copy from it. A copy that is still stale then has no safe
refresh, so [warn and go on](#when-proof-or-refresh-is-unavailable).

**Another run moved the shared source.** Check its identity, cleanliness,
ancestry and the effective artifact again. Never roll it back.

- The artifact now matches the release commit or a later canonical commit:
  accept it, and do not refresh again.
- The source is at the release commit and this provider's copy is still stale:
  refresh the copy.
- The source is past the release commit and the copy is still stale, or a safe
  refresh is no longer possible for another reason:
  [warn and go on](#when-proof-or-refresh-is-unavailable).

**The refresh failed.** When the installation is still confirmed stale and its
source is still refreshable, hold only the affected action: Plan's handoff, or
Build's recording and launches. Say what failed, and that a retry or an
`upshot-update local-only` request can repair it. Running slices and other
work continue. When staleness can no longer be confirmed, warn and go on
instead.

## 4. Reread what this session loaded

Compare the content this session loaded with the verified files. Start from
[the guidance in use](delivery-checkpoint.md#identify-the-guidance-in-use), but
do not stop at the version or the path: another run can refresh the files in
place, and both stay the same. Read these files again, together, from the
verified active root when this preflight refreshed them, when any loaded text
differs from them, or when you cannot establish that it is equal:

- the calling skill and the pages it has used;
- every other Upshot skill and reference this session relies on.

Read the files themselves. Invoking the skill again can return the text that
was already loaded, and a reference read on demand can be newer than the skill
that linked it. A successful command or one reread reference proves no reload.
Record the root, the release and the files read.

Stay in this session. Keep its checkpoint, its threads and its place in the
work, and never replace a coordinator to reload it. Then go on under the text
just read. Before Plan sends or launches anything, it repeats its
[ownership and duplicate checks](../skills/upshot-plan/planning-with-plans.md#6-hand-off-to-a-build).
Before Build launches anything, it
[looks for existing work](../skills/upshot-build/SKILL.md#3-find-existing-work)
again.
