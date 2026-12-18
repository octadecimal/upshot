---
name: upshot-release
description: Use when the user asks to prepare, cut, or publish a versioned release of a repository, or to follow up a release that was just published.
---

# Upshot Release

A release moves through four gates. Each gate needs its own approval, and
approval of one never carries to the next:

1. **Classify and audit**, read-only. A request to release authorizes this.
2. **Prepare the release pull request.** It starts when the user confirms the
   version and the website scope from step 1.
3. **Merge, then publish.** The merge needs the user's review or testing and
   explicit approval of the verified head. Tagging and publishing need a
   second, separate authorization.
4. **Propagate**, only when it applies, only after publication, and only to
   the targets the user selects.

A release pull request never merges on green. It is not a slice pull request,
a merge policy of `on green` does not apply to it, and no
[merge exception](../../../references/ci-completion.md#merge-exceptions) covers
it. Green CI, a merged pull request, or an earlier release's approval never
authorizes a tag, a published release, a deployment, or a change in another
repository. Honor explicit local-only, no-push, and no-PR limits throughout.

```mermaid
flowchart TD
    ask(Release requested) --> fetch[Fetch the default branch and record its SHA]
    fetch --> range{Any changes since the last release tag?}
    range -- no --> nothing(((Report: nothing to release)))
    range -- yes --> classify[Classify the changes and audit versioned files, docs, and the website]
    classify --> confirm{Did the user confirm the version and website scope?}
    confirm -- no --> hold{{STOP: do not edit or branch}}
    confirm -- yes --> moved{Did the default branch move past the recorded SHA?}
    moved -- yes --> fetch
    moved -- no --> pr[Open the release PR and get its head green]
    pr --> merge{Did the user approve merging this exact head?}
    merge -- no --> waitmerge{{STOP: do not merge}}
    merge -- yes --> merged[Merge and record the merge commit]
    merged --> publish{Did the user authorize tagging and publishing?}
    publish -- no --> nopublish{{STOP: do not tag or publish}}
    publish -- yes --> existing{Does a tag or release for this version already exist?}
    existing -- yes --> report{{STOP: report it, overwrite nothing}}
    existing -- no --> release[Tag the merge commit and publish the release]
    release --> applies{Does post-release propagation apply here?}
    applies -- no --> done(((Report the release)))
    applies -- yes --> offer[Offer the targets and act only on the selected ones]
    offer --> done
```

## Learn the repository's release contract

Read the repository's own guidance before proposing anything: `AGENTS.md`,
`CONTRIBUTING.md`, `docs/contributing.md`, and any release page they link.
From it and from the tracked files, find:

- **The version files.** Search the tracked files for the current version
  string. Keep each hit that states the package's own version, such as a
  manifest, `package.json`, an install guide, a test's expected version, or a
  website badge. Leave a hit that only happens to match, such as a dependency
  or a dated changelog entry.
- **The changelog** and the format of its existing entries.
- **The release branch name**, the merge method, and the tag format. Without
  guidance, use `release-<version>`, the repository's usual merge method, and
  `v<version>`.
- **The validation suite** that the repository asks for before a push.
- **Release assets** and the exact command that builds each one.
- **The website and docs**: the folders that publish them, and the workflow
  that deploys them, with the event that triggers it.

When the repository names none of these and no version can be found, ask
for the missing piece instead of guessing.

## 1. Classify and audit

Work only from a freshly fetched default branch and tags (`git fetch <remote> <branch> --tags`),
and verify existing releases on the host so tag/release lookups never rely on stale local refs.
Record the fetched default branch SHA as the release base, and use that one SHA for the change range,
the classification, and the branch. The range is `<last tag>..<release base>`,
where the last tag is the newest release tag reachable from the base.

- **No release tag.** This is an initial release. Propose the version the
  manifests already state, or `1.0.0` when the repository's guidance asks for
  it, and confirm it with the user.
- **Empty range.** There is nothing to release. Report it and stop.
- **A prerelease.** When the last tag or the request is a prerelease, offer
  the next prerelease of the same version and promotion to the final version,
  and let the user choose.

Classify each change from its commit message, its merged pull request, and the
plan or slice it delivered, when there is one:

| The change | Bump |
| --- | --- |
| Removes or changes behavior, a file, a command, or a setting that users rely on, or is marked `!` or `BREAKING CHANGE` | major |
| Adds a capability, a command, a skill, or an option without breaking one | minor |
| Fixes a defect, or changes docs, tests, or internals only | patch |

The release takes the highest bump in the range: major over minor over patch.
Under `0.y.z`, follow the repository's stated policy for breaking changes, and
ask when it states none. A change whose class the evidence does not settle is
ambiguous: list it with the evidence and let the user decide. Never round it
down to keep the release small.

Then audit what the release must update. List each version file that still
states the old version. In the docs and the website, look for a stale version
badge, a count or list of skills, commands, or features that the range
changed, an install command that changed, and a screenshot or feature
description that no longer matches. Read the deploy workflow: when merging a
website change to the default branch deploys the site, say so, because the
site then updates at merge, before and regardless of publication.

Present one summary and ask one question:

- the release base SHA, the last tag, and the range;
- each change with its class and evidence, the ambiguous ones marked;
- the proposed version;
- the version files to bump;
- each website or docs fix proposed for the release pull request, and any
  drift it cannot fix, such as a screenshot that needs capturing.

Ask the user to confirm or change the version and the website scope. Edit
nothing and create no branch until they answer. Record the pending question
and what its answer unlocks in the
[delivery checkpoint](../../../references/delivery-checkpoint.md).

## 2. Prepare the release pull request

Fetch the default branch again before branching. When it moved past the
recorded base, the classification is stale: return to step 1 for the new
range and confirm again. Never branch from a newer head with the old
classification, and never branch from the old base when the release is meant
to include newer work.

Look for an existing release branch or pull request for this version. Reuse
one only when its whole diff is this release on the recorded base. Otherwise
report it and stop.

From the recorded base, on the release branch:

1. Bump every version file found in the audit.
2. Add the changelog entry in the repository's format, with the version, the
   date, and each change grouped by kind with its pull request.
3. Apply the confirmed website and docs fixes in this same pull request. Do
   not defer them to a later one.
4. Run the repository's validation suite and fix what fails within the
   release's scope.

Commit with the repository's conventions, push, and open the pull request.
Its description lists the classification, the changelog entry, each website
change, and, when merging deploys the site, that it does. Own the CI loop as
[CI completion](../../../references/ci-completion.md) describes until every
expected check passes on the current head.

Then hand off for review: the pull request, its head SHA, the check results,
the changelog entry, the website changes and when they deploy, and a short
checklist. Ask for review or testing and approval to merge this head. Stop
here.

## 3. Merge, then publish

**Merge.** Merge only after the user approves the verified current head. When
the head changed after their approval, ask again. Recheck the checks and
mergeability, merge with the repository's method, and confirm the host
reports the pull request merged. Record the merge commit SHA. Merging is not
publishing: report the merge and ask for the publication authorization.

**Publish.** Ask once, listing each action that the authorization covers:

- tag `v<version>`, or the repository's format, on the merge commit;
- build each release asset with the repository's command;
- create the release on the host with the changelog entry as its notes and
  the assets attached;
- remove the temporary asset files afterwards.

Do only what the user authorizes. Before tagging, confirm that the merge
commit holds the version bump and the changelog entry. A release built from
another commit is not this release.

When a tag or a release for this version already exists, stop and report what
exists: the tag's commit, the release's state, and its assets. Never move or
delete a tag, overwrite an asset, or edit a published release without the
user's instruction for that exact repair. When the user declines publication,
leave the merged pull request in place and report what remains unpublished.

## 4. Propagate, when it applies

Propagation applies when other installations or repositories consume this
release, for example local installations of a plugin or package, the same
installations on linked machines, or downstream repositories that pin it. When
none exist, skip this step.

After the host reports the release published, offer the targets as a list and
ask which to update. Each scope needs its own authorization: a local refresh,
a refresh on each linked machine, and each downstream repository. Use each
target's own update mechanism. For Upshot itself, that is
[upshot-update](../../../skills/upshot-update/SKILL.md). A downstream repository's change
follows that repository's own pull request and merge rules, and release
authority never stands in for them.

Act only on the selected targets. Report each one as updated, failed, or not
selected. When a selected target fails, report it and continue with the
others that remain selected.

## Report

At each stop, report the release base SHA, the version, the pull request and
its head, the check results, the merge commit, the tag, the release URL, and
each propagation target, each with its state: done, pending, declined, or not
applicable. Name the decision that the next step waits on.
