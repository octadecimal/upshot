---
name: upshot-release
description: Use when the user asks to prepare, cut, publish, promote, or follow up an Upshot release or beta, including a dashboard rollout.
---

# Upshot Release

A release moves through four gates. Each gate needs its own approval, and
approval of one never carries to the next. The last gate has one exception,
stated there:

1. **Classify and audit**, read-only. A request to release authorizes this.
2. **Prepare the release pull request.** It starts when the user confirms the
   version and the website scope from step 1.
3. **Merge, then publish.** The merge needs the user's review or testing and
   explicit approval of the verified head. Tagging and publishing need a
   second, separate authorization.
4. **Follow up**, only after the host confirms the publication. Publishing
   Upshot also authorizes refreshing its existing installations on this
   machine and on every reachable linked machine, because the Publish prompt
   says so. That refresh asks nothing more. Updating dashboard servers
   requires explicit selection of the server roles and actions, for this
   release or by a [standing selection](references/dashboard-rollout.md#standing-selection).
   A change in
   a downstream repository still needs its own approval.

A release pull request never merges on green. It is not a slice pull request,
a merge policy of `on green` does not apply to it, and no
[merge exception](../../../references/ci-completion.md#merge-exceptions) covers
it. Green CI, a merged pull request, or an earlier release's approval never
authorizes a tag, a published release, an installation refresh, a deployment,
or a change in another repository. Honor check-only, local-only, no-push
and no-PR limits throughout.

```mermaid
flowchart TD
    ask(Release requested) --> fetch[Fetch the default branch and record its SHA]
    fetch --> scope[Resolve the release request and select its ranges]
    scope --> range{Any changes in the changelog range?}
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
    release --> confirmed{Does the publication pass the host checks?}
    followup(Follow-up or retry of a published release) --> confirmed
    confirmed -- no --> norefresh{{STOP: report the host state}}
    confirmed -- yes --> rollout{Canonical Latest final with selected servers in scope?}
    rollout -- yes --> server[Verify rollout authority and follow the ordered server procedure]
    rollout -- no --> upshot{Does this Upshot release qualify for refresh?}
    server --> upshot
    upshot -- yes --> local[Refresh the existing installations on this machine]
    local --> linked{Is remote work allowed?}
    linked -- yes --> remote[Refresh each reachable linked machine once and record its outcome]
    linked -- no --> skipremote[Record linked machines as skipped]
    upshot -- no --> downstream{Are downstream updates in scope for this release?}
    remote --> downstream
    skipremote --> downstream
    downstream -- no --> done(((Report the release and every target)))
    downstream -- yes --> offer[Offer them and change only the ones the user approves]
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
Record the fetched default branch SHA as the release base. Use it for the
ranges, the classification, and the branch. Find the newest release tag and
the newest final release tag reachable from that base. Classify changes since
the last final tag. For the changelog, start at the last release tag for a
beta and at the last final tag for a final release.

- **No release tag.** This is an initial release. Propose the version the
  manifests already state, or `1.0.0` when the repository's guidance asks for
  it, and confirm it with the user.
- **Empty changelog range.** There is nothing to release. Report it and stop
  after resolving any beta or promotion choice below.

Classify each change from its commit message, its merged pull request, and the
plan or slice it delivered, when there is one:

| The change | Bump |
| --- | --- |
| Removes or changes behavior, a file, a command, or a setting that users rely on, or is marked `!` or `BREAKING CHANGE` | major |
| Adds a capability, a command, a skill, or an option without breaking one | minor |
| Fixes a defect, or changes docs, tests, or internals only | patch |

Use the highest bump in the classification range, subject to the beta rules
below. A major bump outranks a minor bump, which outranks a patch.
Under `0.y.z`, follow the repository's stated policy for breaking changes, and
ask when it states none. A change whose class the evidence does not settle is
ambiguous: list it with the evidence and let the user decide. Never round it
down to keep the release small.

### Beta periods

Cut betas from the default branch through the usual release pull request.
Use `X.Y.Z-beta.N` and tag it `vX.Y.Z-beta.N`, comparing `N` as a number.
Use this sequence all the way to the final release, with no separate beta
branch, release candidate stage, or CI version bump.

- **Start.** "Cut a beta" or a request such as "release 4.0.0-beta.1" asks
  for a beta. When there is no beta in progress, use the bump since the last
  final release to propose the target, starting at `beta.1`.
- **Continue.** A prerelease as the newest release tag means a beta is in
  progress. "Cut a beta" raises `N` for the same target, even after a
  breaking change. If the target was a patch or minor and the changes since
  the last final need a higher bump, propose that higher target at `beta.1`.
- **Choose or promote.** "Promote" or a request for the target's final
  version, such as "release 4.0.0", asks for promotion. When a beta is in
  progress, a bare "cut a release" means offer the next beta and promotion
  and wait for the user's choice. Otherwise it asks for a final release.
  A promotion can proceed with the default branch at the last beta tag.
  Consolidate the beta changes into one final entry and keep the beta
  entries. A promotion pull request changes only version files, the
  changelog, website, docs, and rebuilt `dist/`. If other changes landed
  since the last beta, list them in the step 1 summary and let the user
  choose another beta or include those changes in the final release. If
  including them requires a higher bump, explain why and propose the higher
  target. Include those changes only at the higher target.
- **Fix the previous final line.** For an urgent fix while the default
  branch holds a beta, stop and propose a branch from the last final tag
  for the user to approve. Say how the fix will get back to the default
  branch and explain the [refresh exception](#refresh-existing-upshot-installations).

### Audit and confirm

List the version files that need a bump. In the docs and website, look for a
stale version badge, a skill, command, or feature list or count affected by
the release, a changed install command, or an outdated screenshot or feature
description. Read the deploy workflow. If merging a website change to the
default branch deploys the site, say that the site updates at merge, before
publication. During a beta, keep the website badge and install version text
on the host's Latest final version and keep commands that follow the default
branch as written. Bump all other version files to the full beta version.
Update the badge and install version text in the final release pull request.

Present one summary and ask one question:

- the release base SHA, both tags, and the classification and changelog ranges;
- each change with its class and evidence, the ambiguous ones marked;
- the proposed version;
- the version files to bump;
- each website or docs fix proposed for the release pull request, and any
  drift it cannot fix, such as a screenshot that needs capturing. For a beta,
  say that new installs from the default branch get the beta.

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

1. Bump the version files listed for this release. Then run
   `npm ci --ignore-scripts` and `npm run build -- --dist` in `app/`. Include
   the rebuilt `dist/` in the release.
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
  the assets attached. Say whether it will be a prerelease, leaving the
  host's current Latest release in place, or a final release that becomes
  Latest.
  Use `gh release create ... --prerelease` for a beta and
  `gh release create ... --latest` for a final release;
- remove the temporary asset files afterwards;
- for Upshot releases that qualify for refresh, once the host confirms the
  publication, refresh existing installations on this machine and on every
  reachable linked machine, without a second prompt. Say when this installs
  a beta and name any limit that narrows the refresh.

For a canonical Upshot final intended as Latest, offer the Windows canary
then second Windows machine, and a distinct private VPS deployment choice.
Name the probes, restarts, withdrawal and restoration of receiver access,
exact receiver version option and compatible recovery scope. A Windows
restart can end a local browser session without unpairing a device. Carry
the user's limits into the choices and [record the selection](references/dashboard-rollout.md#authority-and-limits).
A bare “publish” selects no servers, unless the operator has a
[standing selection](references/dashboard-rollout.md#standing-selection). With
one, name its servers and effects in the prompt as included, and don't offer
them as a choice again.

The prompt also says that changes to downstream repositories are not included
and, when in scope, will be asked about separately. Do only what the user
authorizes. Before tagging, confirm that the merge commit holds the
version bump and the changelog entry. Build the release from that commit.

When a tag or a release for this version already exists, stop and report what
exists: the tag's commit, the release's state, and its assets. Never move or
delete a tag, overwrite an asset, or edit a published release without the
user's instruction for that exact repair. Just before publishing a beta,
record the host's Latest tag using the query in step 4. When the user
declines publication, leave the merged pull request in place and report what
remains unpublished.

## 4. Follow up the published release

### Confirm the publication

Ask the host, not the publish command's output. Continue only when the host
reports the release for this version as published, not a draft, and its tag,
peeled to a commit, is the recorded merge commit:

```text
gh release view <tag> --repo <owner>/<repo> --json url,tagName,isDraft,isPrerelease,publishedAt
git ls-remote <canonical remote> "refs/tags/<tag>" "refs/tags/<tag>^{}"
```

An annotated tag's commit is on the `^{}` line. Check that `isPrerelease`
matches the version. Read the host's Latest release with
`gh release view --repo <owner>/<repo> --json tagName,isPrerelease`.
After a final release, require Latest to be this tag. After a beta, require
Latest to match the tag recorded before publication. On a beta follow-up or
retry without that record, require Latest to be a final release. For any
mismatch or missing publication, report what the host shows and stop before
refresh. If a recorded server update is pending, use the
[superseded update handoff](references/dashboard-rollout.md#recover-resume-and-report)
without resuming rollout.

A request to follow up or retry a release that is already published starts
here. Without a recorded merge commit, take it from the merged release pull
request on the host, never from the tag being checked. Never tag or publish
again.

### Roll out to existing dashboard servers

For a canonical Upshot final with a rollout request or recorded selection,
follow the [operator rollout procedure](references/dashboard-rollout.md).
It repeats the host checks on every attempt, verifies scope and trust
before target operations, and pins server packages to the release merge
commit. A rollout stop holds later servers. After successful host checks,
continue eligible installation refresh on machines verified outside the
selected Windows roles.

### Refresh existing Upshot installations

This part applies only when the published repository is the canonical
`octadecimal/upshot`. The Publish authorization covers it, so do not ask
again. It refreshes installations that exist. It never installs Upshot where
it is absent, and never edits a project, a pin, or global instructions.

For a hotfix published from the previous final line, skip the refresh and
report why. Upshot-update targets `main`, so it would install from `main`
instead of installing the hotfix.

The user's limits still win. Under `local-only`, refresh this machine and
record the linked machines as skipped for that reason, without discovering or
contacting them. `no-push` and `no-PR` carry into every brief. A limit that
rules out the refresh itself, such as `check-only` or a request to leave
installations alone, stops it here.

Defer refresh on selected or possibly selected Windows servers until the
ordered checks conclude and the server is verified. Opening the dashboard
can install the caller's plugin build.
Use the [rollout refresh procedure](references/dashboard-rollout.md#coordinate-installation-refresh)
to recheck the affected servers and resume after an interruption.

**This machine.** Run [upshot-update](../../../skills/upshot-update/SKILL.md)
in its `local-only` mode, from a neutral directory, with the
[target check](#check-the-commit-on-each-target).

**Linked machines.** The remote targets are independent of the local result
and of each other: continue after any failure.

1. Call `t3_environment_links`. When the tool is missing or fails, report
   that discovery was unavailable. That is not an empty list, which means no
   linked machines.
2. Keep one entry for each environment ID, the reachable one when its links
   differ, and drop the local ID, which `t3_environment_read` without an
   argument returns. If the local ID is unknown, hold the remote targets as
   blocked. Skip an expired or unreachable link and record which it was.
   Never relink one.
3. Apply rollout refresh deferral before project or capability lookup.
   For each eligible environment, call `t3_project_list` and
   `orchestrator_capabilities` with its `environmentId`, and read every page
   the project search needs. IDs from this machine or another target are not
   evidence.
4. Choose an active project whose repository identity is the canonical
   Upshot repository. Without one, use a project already known to be neutral,
   because its record or the user says so. A matching name proves neither. The
   project only hosts the child. Never create one.
5. Choose one child provider and model that can run a child task there, under
   [the routing policy](../../../references/model-routing.md#route-one-assignment)
   and the user's access limits.
6. When the project, provider, or model cannot be verified, or access is
   denied, record the target as blocked and name what is missing. Never guess
   an ID or fall back to another machine's.
7. Send one `delegate_task` with that machine's `target.environmentId`,
   `target.projectId`, `target.providerInstanceId`, and `target.model`. An
   accepted dispatch is pending until the child reports its result.

The brief holds only this, with no local paths, credentials, or conversation:

- the version, the tag, the release URL, and the expected commit;
- the text that [skills in a handoff](../../../references/threads.md#skills-in-a-handoff)
  asks a sender to carry, so the receiver uses its own copy of the skill;
- run the receiver's own `upshot-update` in `local-only` mode, from a neutral
  directory, for every existing installation on that machine, with the target
  check below;
- edit no project, pin, or global instructions, install nothing new, and keep
  the limits that apply;
- finish on that machine: no linked-environment discovery, no delegation;
- return one outcome for each provider with its reason and verified commit,
  without personal paths, account details, or credentials. Report `blocked`
  when the skill or a verified installation-only procedure is missing.

### Check the commit on each target

Each target resolves its own canonical snapshot and reads its own provider
records, as upshot-update describes. Before any write, it proves that the
snapshot is the expected commit or a descendant of it. If it cannot, it
changes nothing and reports `failed`. A source already newer than the snapshot
is never moved back: it is `current` only when it contains the expected commit
and the installed content is verified at that newer commit, and `blocked`
otherwise.

### Record each outcome

Record one outcome for each provider on each reached machine, or one for a
machine that was not reached, in the
[delivery checkpoint](../../../references/delivery-checkpoint.md). A finished
command or an accepted dispatch proves none of them.

| Outcome | Meaning |
| --- | --- |
| current | The installed content was already verified at the target |
| refreshed | It was updated, then verified |
| skipped | It was left out on purpose: no installation, an expired or unreachable link, or a limit |
| blocked | A safe refresh could not start: an unverified project, provider, or model, denied access, an unsafe source, or no verified installation-only procedure |
| failed | The refresh was tried and failed, or its result could not be verified |

Keep the reason with every skipped, blocked, or failed outcome, and the
verified commit with every current or refreshed one. A pending dispatch has no
outcome yet. Wait for its report, and never send a second one while the first
may still be running.

On a retry, confirm the publication again, rediscover the links, and act only
on targets without a current or refreshed outcome for this release. Do not
publish again or repeat a target that succeeded.

### Offer downstream repository changes

For a beta, skip downstream offers unless the user asks. List the
repositories that pin or consume a release in scope and ask which to update.
Each repository needs its own authorization, uses its own update mechanism,
and follows its own pull request and merge rules. Neither the Publish
authorization nor a refreshed installation stands in for that. Act only on
the selected repositories, and continue with the others when one fails. When none exist,
skip this part.

## Report

At each stop, report the release base SHA, the version, the pull request and
its head, the check results, the merge commit, the tag, and the release URL,
each with its state: done, pending, declined, or not applicable. After a
publication, add each installation target by machine and provider, with its
[outcome](#record-each-outcome), reason, and verified commit, or `pending`.
Say whether linked-machine discovery was empty, unavailable, or skipped. List
dashboard server outcomes by role under the
[rollout reporting rules](references/dashboard-rollout.md#recover-resume-and-report).
List downstream repositories apart from installations. Name the decision
that the next step waits on.
