# Waypoint 2.0

**Status:** complete
**Area:** Plan workflow

Proposed on Dec 13, 2026, from the design record in
[issue #6](https://github.com/octadecimal/waypoint/issues/6) and the pilot in
[folkstead/folkstead](https://github.com/folkstead/folkstead). On Dec 13, 2026,
the user picked Slices 1 to 9 for a build, and all nine merged that day (#9 to
#17). Slices 10 to 12 merged in a second build (#21, #20, #22).

Slices 13 to 21 were added while that second build ran, each through its own
plan pull request, and the same build merged them by Dec 14, 2026:

| Slices | Why they were added | Merged in | Design |
| --- | --- | --- | --- |
| 13 to 15 | The user retired 1.x and its `waypoint.json` switch | #25, #26, #29 | [Retiring the 1.x gate](#retiring-the-1x-gate) |
| 16 and 17 | The user renamed and merged the skills and had the code adapted from Superpowers rewritten | #30, #33 | [Skill names and rewritten code](#skill-names-and-rewritten-code) |
| 18 | The user renamed Waypoint to Upshot | #36 | [The rename to Upshot](#the-rename-to-upshot) |
| 19 | The plugin works out of the box with Node.js, Python, and Git | #37 | [Works out of the box](#works-out-of-the-box) |
| 20 | A README that is easier to read and follow | #40 | [A README a newcomer can follow](#a-readme-a-newcomer-can-follow) |
| 21 | What OpenAI's plugin directory asks for | #43 | [Ready for the plugin directories](#ready-for-the-plugin-directories) |

Slices 22 and 23 were proposed on Dec 14, 2026, and a third build merged
them that day:

| Slice | Why it was added | Merged in | Design |
| --- | --- | --- | --- |
| 22 | A follow-up the build of Slice 21 found: the preview launcher sent its key to whatever host the session's record named | #54 | [Ready for the plugin directories](#ready-for-the-plugin-directories) |
| 23 | The CI guidance that Folkstead's merge queue showed was missing (issues #46 to #49, Decision 66) | #55 | [CI evidence with a merge queue](#ci-evidence-with-a-merge-queue) |

All 23 slices are merged. The repository was renamed `octadecimal/upshot` on
Dec 13, 2026, after Slice 18 merged. Version 2.0.0 is not tagged, released,
or submitted to a plugin directory: each of those is the user's own step
(Decisions 30, 39, 41, and 44).

[Planning index](../plans.md)

**Goal** A project can keep its plans as checked Markdown in its own repo, pick
slices to build, and have Waypoint run them through to merged pull requests,
with one copy of the tools and skills that the pilot now keeps for itself.

## Why

Folkstead is the only project that has used this workflow, and the user expects
no second one. Its copy works, but it lives in the wrong place:

| What Folkstead keeps today | Size | Problem |
| --- | --- | --- |
| `tools/plan-status.ts`, `plan-queries.ts`, two entry scripts, two spec files | about 1,030 lines | A second project would copy them, and fixes would not travel |
| `.agents/skills/folkstead-build/SKILL.md` | 289 lines | General coordination rules mixed with pnpm, Drizzle, and parity rows |
| Workflow rules in `AGENTS.md` (lines 12, 13, 19, 20, 22–24, 64) | 8 long paragraphs | The same rules Waypoint's skills should carry |

Waypoint itself is at `0.2.0` in both manifests. "1.x" in this plan means the
workflow on `main` today, and the last slice prepares `2.0.0`.

No other work is in flight here. On Dec 13, 2026, the repository had no open
pull request, every remote branch belonged to a merged PR (#1 to #5), and both
worktrees under `.worktrees/` were clean.

## Decisions

1. **Issue #6 is binding as it stood on Dec 13, 2026**, with later comments
   overriding earlier ones. This plan does not restate or reopen it. In short:
   one file per plan; bold field lists; slice references `<plan>/<id>`; each
   slice PR summarizes its own slice; a `Merge` field; "Changes for members";
   mockups in `docs/plans/mockups/<plan>/`; picking a slice for a build
   authorizes it; no combined "As built" section; threads for slices members
   will see and subagents for small slices only contributors see; T3 Code first
   with a fallback; the plan tools ship with Waypoint; one handoff question
   from plan to build; runs chain by notification; cross-provider review is
   opt-in and never blocks a build; the Finish PR merges on green, the
   coordinator settles itself, and an investigation does not hold the merge
   order.
2. **Machine-read settings live in a root `waypoint.json`** (user, Dec 13,
   2026). It holds the branch prefix and any extra slice fields. Commands and
   project rules stay as prose in the repo's `AGENTS.md`. Waypoint's parser
   knows no field that only one project uses. Replaced by Decision 17, once
   Slice 13 merges.
3. **Repos and CI call the tools with `npx` at a pinned commit** (user, Dec 13,
   2026): `npx --yes github:octadecimal/waypoint#<commit> plans check`. One
   pin serves package scripts, agents, and CI, and it runs before a repo
   installs its dependencies. Once Slice 18 merges and the repository is
   renamed, the command names `octadecimal/upshot` (Decision 26).
4. **A slice run as a subagent owns its own Git and PR actions** (user, Dec 13,
   2026), as the pilot's build runs did. The build coordinator checks the diff,
   watches the PR, and merges it. The 1.x rule "only the coordinator commits"
   becomes "each branch has one Git owner: whoever runs the slice". Edit-only
   workers under a slice still never commit.
5. **The pinned `npx` command needs npm 11 or later** (user, Dec 13, 2026,
   from Slice 4). Node 24 bundles it. On Node 22's bundled npm 10, a full-SHA
   Git pin fails with `GitFetcher requires an Arborist constructor to pack a
   tarball`. The command in Decision 3 is unchanged, and the tools themselves
   run on Node 22 and later.
6. **A skill applies a plan rule only under one condition: the repo's root
   holds a `waypoint.json`** (from Slice 6). The rule sits in a paragraph
   marked "With plans", or in a section that opens with that condition, and
   each says that without the file nothing changes. Replaced by Decisions 15
   and 16, once Slice 14 merges.
7. **The merge exceptions and the merge policy are each stated once** (from
   Slice 6), in `references/ci-completion.md` under "Merge exceptions" and
   "The merge policy". Other skills link there, and a package test fails
   wording that restates them elsewhere.
8. **Shared references and skills name capabilities, and the provider files
   name tools and models** (from Slice 7). A new provider-specific capability
   adds a key to both provider files and to `tests/test_package.py` in the
   same pull request.
9. **In a repo with plans, a request to plan authorizes writing the plan and
   opening its pull request** with no separate approval (user, Dec 13, 2026,
   from Slice 8). "Plan only" means nothing gets built: the plan pull request
   still opens, and the handoff offers merging it or leaving it open, with no
   build choices. Brainstorm-only, local-only, no-push, and no-PR limits stop
   before any push.
10. **A plan pull request merges only on the user's own answer to the handoff
    question**, for the head that question named (from Slice 8). It is not a
    merge exception.
11. **A build is running only when its coordinator's thread is alive** (from
    Slice 8). A slice `in progress`, a build branch, and an open pull request
    are leads, not proof.
12. **A pick may hold a slice together with the slices it depends on** (user,
    Dec 13, 2026, from Slice 9). The build launches each slice only after its
    dependencies have merged. A gate, a free-text dependency, or an unmerged
    dependency outside the run is still refused.
13. **The build coordinator, not the slice, brings each slice to the user and
    merges it**, in the merge order (from Slice 9). A launch prompt hands the
    merge to a slice only when the user asked for that in their own words.
14. **A follow-up slice, or a decision the user has not confirmed, never goes
    in a Finish pull request** (from Slice 9). It goes in a separate docs-only
    pull request that waits for approval.
15. **There is no 1.x mode** (user, Dec 13, 2026). Every repository gets the
    same, latest skills, and no file chooses a version. The user is the only
    known user of Waypoint and sees no reason to keep 1.x. This replaces
    Decision 6 and the first item of "Compatibility with 1.x".
16. **The plan workflow applies when the repository has `docs/plans.md`**
    (user, Dec 13, 2026). In a repository without it, the skills do ordinary
    branch-and-PR work, and `waypoint-plan` offers to start a planning index
    but does not require one.
17. **Extra slice fields are declared in `docs/plans.md`**, in a "Slice
    fields" section that the plan tools read (user, Dec 13, 2026). With the
    switch and the fields both gone from it, `waypoint.json` is removed. This
    replaces what is left of Decision 2.
18. **Work that is not a slice keeps "verify, then push"** (user, Dec 13,
    2026). It is checked locally, pushed once, and then opened as a pull
    request. Only a slice opens a draft pull request at its first commit.
19. **The removal ships in 2.0.0** (user, Dec 13, 2026). 2.0.0 is not tagged or
    published until Slices 13 to 15 have merged, so no released version has a
    `waypoint.json` switch. Extended by Decision 25: the hold also covers
    Slices 16 and 17.
20. **The removal is planned as new slices that follow Slice 12** (user,
    Dec 13, 2026). Slice 12 stays as it is and keeps the switch.
21. **The skills get new names, and every skill keeps the `waypoint-`
    prefix** (user, Dec 14, 2026). Thirteen of the 15 names change;
    `waypoint-plan` and `waypoint-build` already have their new names. The
    names are in the table under
    [Skill names and rewritten code](#skill-names-and-rewritten-code). The
    prefix stays because Codex mentions a skill by its bare name, `$name`,
    with no plugin namespace, so a name such as `plan` or `review` could
    clash with another plugin's skill. Once Slice 18 merges, the prefix is
    `upshot-` (Decision 28).
22. **Two pairs of skills are merged** (user, Dec 14, 2026):
    `executing-plans` with `subagent-driven-development`, and
    `requesting-code-review` with `receiving-code-review`. Waypoint then has
    13 skills.
23. **The renames and merges are Slice 16, and the rewrite is Slice 17**
    (user, Dec 14, 2026). Each is its own pull request. Slice 16 follows
    Slice 15, and Slice 17 follows Slice 16.
24. **The code adapted from Superpowers is rewritten, and the notice is
    deleted** (user, Dec 14, 2026). Each adapted file is rewritten from a
    written description of its behavior, without reading the original. A
    check then confirms that no line of 30 characters or more matches
    Superpowers 6.3.0 (commit `b36e0829`) or its latest release, and
    `licenses/superpowers-MIT.txt` is deleted. The user retests the mockup
    preview by hand. After Slice 17, nothing in Waypoint mentions
    Superpowers. This replaces the user's earlier decision of Dec 13, 2026,
    "Remove all but one notice", which was recorded only in the prompts of
    Slices 14 and 15 and kept that file.
25. **2.0.0 is not tagged or published until Slices 16 and 17 have merged**
    (user, Dec 14, 2026). This extends Decision 19, so no released version
    has the old skill names or the adapted code.
    [The rename to Upshot](#the-rename-to-upshot) proposes holding the tag
    for Slice 18 too. Extended by Decision 39: the hold also covers
    Slice 20.
26. **Waypoint is renamed Upshot, everywhere** (user, Dec 14, 2026): "a full
    brand rename/update, including repo name, references, icons, branding --
    everything". The repository becomes `octadecimal/upshot`.
27. **The rename is the final slice, Slice 18, and it renames the skills
    too** (user, Dec 14, 2026). Slices 16 and 17 go ahead unchanged with
    `waypoint-*` names, so the second rename of the skills only swaps the
    prefix.
28. **Every skill keeps a prefix, which becomes `upshot-`** (user, Dec 14,
    2026): `upshot-start`, `upshot-plan`, `upshot-build`, and so on. The
    reason is Decision 21's: Codex mentions a skill by its bare name. In
    Claude Code a skill is called `upshot:upshot-plan`.
29. **No domain is part of the rename** (user, Dec 14, 2026). The GitHub URL
    is the homepage. A domain is the user's own later purchase.
30. **Upshot is registered in the Claude and Codex plugin directories as one
    of the last steps, before Folkstead moves to it** (user, Dec 14, 2026).
    Registering is not a slice. See
    [After Slice 18](#after-slice-18).
31. **The plugin works out of the box, including visualization** (user,
    Dec 14, 2026): "I want this plugin to work out of the box, including
    visualization".
32. **A member can be expected to have Node.js and Python installed**
    (user, Dec 14, 2026): "I'm okay with expecting a user to have Node and
    Python installed, I think that's reasonable?" The user named no
    version, and did not speak of Git or `gh`.
    [Works out of the box](#works-out-of-the-box) proposes those.
33. **This is a new slice, Slice 19, after Slice 18** (user, Dec 14, 2026).
    Slices 17 and 18 go ahead unchanged.
34. **The README is written for a newcomer, who understands before
    installing** (user, Dec 14, 2026): "Newcomer, understand first". The
    order is what Upshot is and why to use it, how it works, the plan
    workflow, the skills, and staying in control, then the requirements,
    the install, and the first thing to try, then where the details live,
    then the license.
35. **The README is an overview of about 200 to 250 lines, and reference
    material moves to `docs/`** (user, Dec 14, 2026). Every section that
    moves goes whole and is linked from the README, so nothing is lost.
36. **"Renamed in 2.0" moves to `docs/renamed-in-2.0.md`** (user, Dec 14,
    2026). The README links it in a line that does not hold the old name,
    so the README never holds it. Once Slice 20 merges, that file takes the
    place of the README section in the old-name check's exemptions and in
    the `AGENTS.md` rule that Slice 18 wrote.
37. **The README carries one flow diagram and keeps the mockup-preview
    screenshot** (user, Dec 14, 2026): "Diagram and the screenshot". The
    diagram sits under "How it works" and is an SVG image in `assets/`, in
    a light and a dark version, so that it also shows where Mermaid is not
    drawn.
38. **The README mockup, revision 1, is the approved design** (user,
    Dec 14, 2026): "Approve this design". Revision 2 adds only what
    Decision 40 asks for. Revision 3 corrects four statements that the
    draft review found untrue to the rules, and changes no section. It is
    saved as `mockups/waypoint-2/20.html`. Slice 20's ready push removed the
    file, as the delivery rules say, and it is in history at
    [commit e9e8304](https://github.com/octadecimal/upshot/blob/e9e8304d8e0c18959e05715fc72254db16e11483/docs/plans/mockups/waypoint-2/20.html).
39. **2.0.0 is not tagged or published until Slice 20 has merged** (user,
    Dec 14, 2026): "Yes, hold the tag for Slice 20". This extends
    Decisions 19 and 25 and the holds for Slices 18 and 19. The plugin
    directories point at the README, and a tagged commit is what is
    submitted to them.
    [Ready for the plugin directories](#ready-for-the-plugin-directories)
    proposes holding the tag for Slice 21 too.
40. **The README says that a model from the other provider can review a
    plan adversarially** (user, Dec 14, 2026): "I feel like supporting
    multi-modal adversarial plan reviews is worth mentioning too". The
    plan reads "multi-modal" as more than one model, which is the
    cross-provider review of Slices 7 and 10. It is named under "Why use
    it" and in "Plans, slices, and builds", and
    `references/cross-provider-review.md` is a row of "Documentation".
41. **What OpenAI's directory asks for is done in a new slice, Slice 21,
    after Slice 20 and before the tag** (user, Dec 14, 2026): "New Slice 21
    (Recommended)". The user chose it over folding the work into Slice 20
    and over shipping it in a 2.0.1 after the tag. The chosen option read:
    "A small slice after Slice 20, before the tag. It adds PRIVACY.md and
    TERMS.md, sets privacyPolicyURL and termsOfServiceURL in the Codex
    manifest, and changes the README's packaging steps to build a Codex ZIP
    without the hook. Merges after testing."
42. **The privacy policy says that no data is collected, and the terms are
    the MIT license** (user, Dec 14, 2026): "No data collected
    (Recommended)". The chosen option read: "Upshot collects and sends
    nothing. It runs locally, uses git and gh with your own credentials,
    and its preview server binds to loopback. The terms are the MIT
    license. Both are plain Markdown files in the repo."
    [Ready for the plugin directories](#ready-for-the-plugin-directories)
    holds each statement to what the code does.
43. **`tests/baseline-line-hashes.txt` stays one file** (user, Dec 14,
    2026): "Leave it as it is (Recommended)". It is over the 256 KiB that
    Claude's checklist holds for a reviewer. A reviewer reads the
    submission in any case, because the same checklist holds a file that is
    not a shell script when a hook runs it, and the SessionStart hook runs
    a Node script. This settles the item that Slice 18 left for the user.
44. **Claude's directory waits for Anthropic's answer on publisher
    verification, and Slice 21 does only what OpenAI's directory needs**
    (user, Dec 14, 2026): "For now, I'd rather just wait to see if
    Anthropic approves my verification before jumping through any hoops to
    get it submitted to the Claude marketplace. The Codex marketplace is
    sufficient for now." The user said it after a trial validation in
    Claude's portal refused the package as it stands. Of Decision 30's two
    submissions, OpenAI's goes first, and Claude's waits for that answer
    and for a plan of its own.
    [Ready for the plugin directories](#ready-for-the-plugin-directories)
    records what the portal found.
45. **A request to build slices goes to the build skill, even for one
    slice** (Slice 11, #20; confirmed by the user, Dec 13, 2026). A session
    enters slice delivery directly only for a slice it owns: a build
    launched it, or the user asked that session to deliver the slice
    itself. The skill is `upshot-build` since Slice 18.
46. **A cross-provider review that has not answered holds nothing in a
    build, and a real finding in hand is a fix the slice owes** (Slice 10,
    #21; confirmed by the user, Dec 13, 2026). No head that lacks the fix
    merges.
47. **A follow-up found during a build goes in one follow-ups pull request**
    (Slice 10, #21; confirmed by the user, Dec 13, 2026). Its branch is
    `plan-<plan>-follow-ups`, and it merges only on the user's answer to a
    question that names its head.
48. **A build's report is never held for a late review, but the coordinator
    does not settle while a review it started is still running** (Slice 10,
    #21; confirmed by the user, Dec 13, 2026).
49. **Branches are named exactly, with no prefix, and there is no
    `branchPrefix` setting** (Slice 12, #22; user, Dec 13, 2026: "Exact
    names, no prefix"). This replaces the `branchPrefix` part of Decision 2.
    A launcher passes the exact name to the host. A branch that already
    exists stands, and work is identified by its pull request's
    `Slice: <ref>` line, not by a branch name.
50. **The plugin is MIT licensed, copyright (c) 2026 Dylan Heyes** (Slice
    12, #22; user, Dec 13, 2026).
51. **A manifest gets only the fields its provider documents** (Slice 12,
    #22; confirmed by the user, Dec 13, 2026). Each field is checked against
    the provider's current documentation when it is added.
52. **The plan workflow's one condition is `docs/plans.md`, and nothing
    shipped names what 2.0 retired** (Slice 14, #26; confirmed by the user,
    Dec 14, 2026). The condition is stated once, in
    `references/plan-format.md` under "When the plan workflow applies", and
    `RETIRED_NAMES` in `tests/test_package.py` holds the second rule. The
    third rule that pull request flagged, that shipped files do not mention
    Superpowers apart from one notice, is replaced by Decision 24, which
    removed the notice.
53. **There are 13 skills, and no shipped file holds an earlier skill
    name** (Slice 16, #30; confirmed by the user, Dec 14, 2026).
    `OLD_SKILL_NAMES` in `tests/test_package.py` holds it.
54. **The tasks skill chooses its way of working in one place, and the
    review skill has two parts in one file** (Slice 16, #30; confirmed by
    the user, Dec 14, 2026). A resumed task plan keeps its way, and a
    no-commit limit covers the handover. A review that nobody asked for
    enters at the second part.
55. **A trial fixture holds only the defect its case is about, and its
    requirements determine the expected fix** (Slice 16, #30; confirmed by
    the user, Dec 14, 2026).
56. **A line the baseline check reports is reworded, not added to the
    allowed list** (Slice 17, #33; confirmed by the user, Dec 14, 2026). An
    addition to the list needs its reason beside it and the user's review.
    The rule is in `AGENTS.md`.
57. **Nobody creates a repository under the earlier name, and no tracked
    file holds that name outside the four exemptions** (Slice 18, #36;
    confirmed by the user, Dec 14, 2026). The plan-name exemption covers six
    written forms in a file's text and never a path. Both rules are in
    `AGENTS.md`, and Decision 36 moved the fourth exemption to
    `docs/renamed-in-2.0.md`.
58. **A pinned command always has the form
    `github:octadecimal/upshot#<sha>`** (Slice 18, #36; confirmed by the
    user, Dec 14, 2026).
59. **The lowest supported versions are Node.js 24 and Python 3.12** (Slice
    19, #37; user, Dec 14, 2026: "Node.js 24 (Recommended)"). They are
    stated once, in the README's "Requirements" section. Other documents
    link it and state no version.
60. **A skill's diagram is a Mermaid block, and nothing in the plugin draws
    one** (Slice 19, #37; user, Dec 14, 2026: "Mermaid in Markdown
    (Recommended)"). No tracked file outside `docs/plans/` names Graphviz or
    holds a `dot` fenced block.
61. **Every helper is in the out-of-the-box run** (Slice 19, #37; confirmed
    by the user, Dec 14, 2026). A file added under `skills/*/scripts/`,
    `scripts/`, or `tools/` is added to `HELPERS` in `tests/out_of_box.py`.
    A helper imports only the standard library or `node:` built-ins, and
    starts only itself, Git, or, in the preview, the browser opener. The
    rule is in `AGENTS.md`.
62. **The README is an overview of at most 300 lines, and reference
    material lives in pages under `docs/` that it links** (Slice 20, #40;
    confirmed by the user, Dec 14, 2026). The rule is in `AGENTS.md`.
63. **A pull request that changes a hook, a helper, a server, or what a
    skill reaches changes `PRIVACY.md` and its "Last changed" date in the
    same pull request** (Slice 21, #43; confirmed by the user, Dec 14,
    2026). The rule is in `AGENTS.md`.
64. **The Claude manifest gets no privacy, terms, or `network` field, and
    nothing else is done for Claude's directory, until that work has a plan
    of its own** (Slice 21, #43; confirmed by the user, Dec 14, 2026). This
    follows Decision 44.
65. **No ZIP file is tracked** (Slice 21, #43; confirmed by the user,
    Dec 14, 2026). The ZIP for OpenAI's directory is built with the one
    command in `docs/install.md`.
66. **Issues #46 to #49 are fixed before 2.0.0 is tagged** (user, Dec 14,
    2026, in the thread "Upshot 2.0", asked whether to tag v2.0.0 at
    `4977ddc` now or fix them first: "Fix #46–#49 first"). Slice 23 fixes
    them. This extends the hold of Decisions 19, 25, and 39 to Slice 23.
    The tag and the release are still the user's own step, after it
    merges. Issues #50 and #51 do not hold the tag.
67. **A skipped required check counts as passed only behind a named
    aggregate check, or when the workflow plainly skips it for this
    change** (user, Dec 14, 2026, in the thread "Plan: merge-queue CI
    guidance": "Aggregate check, else read the workflow (Recommended)").
    The option read: "If the repo's AGENTS.md names an aggregate check and
    it passed on the head, skips behind it count. Otherwise a skip counts
    only when the workflow's filter or `if:` plainly matches this change,
    with the reason recorded. Anything unclear is not a pass." GitHub
    treating a skipped required check as satisfied is not evidence by
    itself.
68. **The rules for CI runs, skipped required checks, and merge queues live
    only in `references/ci-completion.md`** (Slice 23, #55), under "Which
    run counts", "Skipped required checks", and "Merging through a merge
    queue". Skills and docs link those anchors and restate nothing. The rule
    is in `AGENTS.md`.
69. **A helper that sends a preview's key takes the addresses it may send to
    only from its own invocation** (Slice 22, #54): its flags or its
    environment, never a file in the session folder. It checks every request
    against them in one place, before the request call.
70. **A check on a value from an untrusted file hands on the exact value it
    checked, in canonical form, never the file's own text** (Slice 22, #54).
    Building the refusal message never throws on what the file holds.
71. **A test that names a host off the machine stubs the request call, and
    the browser opener where one applies** (Slice 22, #54), so it contacts
    no other machine even on a branch without the check under test. The rule
    is in `AGENTS.md`.

## What is general and what belongs to a repo

Every rule in Folkstead's `AGENTS.md` and its build and work-complete skills
goes to one of three places.

| Rule in the pilot | Goes to |
| --- | --- |
| Plan and slice format, states, `Merge`, `Depends on`, `Gates`, references, never renumbering | Waypoint |
| Slice PR edits only its section, sets `merged in #N`, summarizes itself, flags "Promote" | Waypoint |
| "Changes for members" callout, mockup location, planning index that only routes | Waypoint |
| Authorization only by `authorized` or `in progress`; the build pick authorizes | Waypoint |
| The three merge-on-green exceptions; merge otherwise needs testing and approval | Waypoint |
| Draft PR at the first commit; gate marking ready, not every push; rebase only when needed | Waypoint |
| Thread titles; branch shapes `plan-<subject>`, `<plan>-<id>`, `build-<plan>` | Waypoint |
| Choosing slices, the status PR, merge order, launching, monitoring, adding mid-run, Finish | Waypoint |
| Handoff question, chaining by notification, settling threads, cross-provider review | Waypoint |
| Reconciling a plan after a tested merge (from `folkstead-work-complete`) | Waypoint, inside `waypoint-complete` |
| Running `folkstead-work-complete` counts as "tested, merge" for one revision, and its prompt for the next thread | Repo, as a thin skill over `waypoint-complete` |
| The `dh/` branch prefix | `waypoint.json` |
| The `Parity` field and its row-id pattern | `waypoint.json` |
| `pnpm` and Nx commands, which checks are fast, journey names, the preview stack | Repo `AGENTS.md` |
| Merge queue command and branch protection | Repo `AGENTS.md` |
| Hotspots (contract unions, the demo seed, Drizzle migrations) and `pnpm db:renumber` | Repo `AGENTS.md` |
| Strict TypeScript, community scoping, the tests a slice needs | Repo `AGENTS.md` |
| Virtue Crew as a reference, updating parity rows, preferring slices that close them | Repo `AGENTS.md` |
| Deployment, hosting, and license rules | Repo `AGENTS.md` |
| Draft pull requests running only the fast CI job | Repo's CI workflow |
| `folkstead-serve`, `folkstead-stop`, and where repo-local skills live | Repo |

The default branch is read from the remote, never configured or assumed.
Waypoint ships no repo-local skills, so it takes no position on
`.agents/skills/` versus `.claude/skills/`.

## Proposed design

### Per-repo config

A root `waypoint.json`. Its presence turns on the plan workflow for the repo.
Every key is optional, and an unknown key is an error.

```json
{
  "branchPrefix": "dh/",
  "sliceFields": {
    "Parity": { "pattern": "^[A-Z]{1,2}\\d+$" }
  }
}
```

| Key | Default | Read by |
| --- | --- | --- |
| `branchPrefix` | `""` | Skills, when naming planning, slice, and build branches |
| `sliceFields` | `{}` | `plans check`, which accepts each named field as a list, split the way `Depends on` is (commas and "and"), whose items match `pattern` |

Paths are fixed, not configured: `docs/plans/`, `docs/plans.md`, and
`docs/plans/mockups/<plan>/<slice-id>.html`. The file is JSON because the
tools have no dependencies and Node parses it without one.

### Plan format

The pilot's format, unchanged except for `Parity`:

- A plan has `**Status:**` under its title: `proposed`, `active`, `complete`,
  or `superseded`.
- A slice heading starts with `Slice <id>`. Its section starts with a field
  list: `Status` first, then optional `Merge`, `Depends on`, `Gates`, and any
  field `waypoint.json` names.
- Slice states are `proposed`, `authorized on <date>`, `in progress`,
  `merged in #N`, `not kept`, and `superseded by <link>`.
- "Members" means the people who use what the repo ships. For this repo, they
  are the people who use the plugin.

### Plan tools

- **Language.** Plain JavaScript modules with no dependencies, tested with
  `node --test`, on Node 22 and later. Waypoint has no TypeScript toolchain,
  and the pilot's files use only type annotations that strip away.
- **Entry point.** One command, `waypoint plans <check | status | ready>`, in
  `bin/waypoint.mjs`, declared as the `bin` of a new root `package.json`. That
  is what lets `npx` run it from a Git commit.
- **Behavior kept from the pilot.** Exit codes 0, 1, and 2; problems reported
  as `path:line`; `--json`; `ready --all`; free-text dependencies stay
  unresolved; fenced code is ignored.
- **One output change.** `--json` reports extra fields under
  `fields: { "<name>": [...] }` in place of the `parity` key.
- **Waypoint's own CI** runs the tool tests and `plans check` on this repo's
  plans before `pip install`, on Ubuntu and Windows.

### Skills

| Skill or reference | Change |
| --- | --- |
| `references/plan-format.md` (new) | The format and the template, for skills to link |
| `references/threads.md` (new) | Thread titles, launching, messaging, settling, the one-voice rule, and the fallback when thread tools are absent |
| `references/cross-provider-review.md` (new) | The three choices at planning start, the review during a build, and the counts to report. Provider files say which model is "the other provider" |
| `waypoint-plan` | In a repo with `waypoint.json`: name the thread, ask the cross-provider question, check in-flight work, write the plan, open the plan PR, ask the handoff question, verify after merge, launch or join a build, settle. Multi-choice questions by default everywhere |
| `waypoint-build` (new) | The pilot's coordinator, with repo specifics read from `AGENTS.md` |
| `waypoint-complete`, `references/ci-completion.md`, `verification-before-completion` | Draft PRs early, the ready gate, the merge exceptions, the self-summary, the callout, and plan reconciliation after a tested merge |
| `references/model-routing.md`, `subagent-driven-development`, `using-git-worktrees` | One Git owner per branch (Decision 4) |
| `using-waypoint`, `writing-plans`, `executing-plans` | Route to the new skill. `writing-plans` expands one slice into private tasks, and the implementation plan lives in the PR body |

**How a slice runs.** The type decides first: a thread for a slice members
will see or one that needs a preview or the user's testing, and a subagent in
its own worktree for a small slice only contributors see whose policy is
`on green`. **Without T3 Code,** every slice runs as a subagent, or one after
another in the coordinator's own session when subagents are missing too. The
skill tells the user which it used.
Cross-provider help needs a way to reach the other provider, so the question
is asked only when one exists.

**Choices this plan makes where issue #6 is silent.** Merging this plan
approves them:

- Draft PRs at the first commit apply to slice PRs in repos that have a
  `waypoint.json`. A repo opts out in its `AGENTS.md`. Work in other repos
  keeps the 1.x push rule.
- The checker does not warn about plan size or unsummarized slices. The pilot
  never built that.

### Compatibility with 1.x

- **No `waypoint.json`:** every 1.x skill behaves as it does today. A project
  that never adds the file needs no change.
- **To adopt 2.0:** add `waypoint.json`, `docs/plans.md`, a first plan, the
  repo's commands in `AGENTS.md`, and one CI step that runs `plans check` at a
  pinned commit. There is no migration command.
- **Changed for everyone:** `waypoint-plan` asks multi-choice questions by
  default and names its thread `Plan: <subject>` when the harness allows.

### Bootstrapping

This repo has no build skill until Slice 9 merges, so the slices are built in
two stages.

1. **Slices 1 to 9, under 1.x.** A `Build: Waypoint 2.0` thread follows this
   procedure by hand, using the rules in [AGENTS.md](../../AGENTS.md):
   1. Merge one docs-only PR that marks the picked slices `in progress` with
      each slice's `Merge` policy and the date.
   2. Run each slice in its own thread on branch `dh/waypoint-2-<id>`, with the
      1.x `waypoint-plan` and `waypoint-complete` skills, one PR per slice, in
      the order `Depends on` gives.
   3. Each slice PR sets its own `Status` and summarizes its own section.
   4. Finish with one docs-only PR when a rule was flagged "Promote", a slice
      still `in progress` was dropped and needs resetting, or the plan's own
      status changed.
2. **Slices 10 to 12, with `waypoint-build`.** After Slices 1 to 9 have all
   merged, the installed plugin is updated to that commit and a new thread
   confirms it loaded the new skills. The skill's first run picks Slices 10
   and 11. Slice 12 may join that pick or a later one: under Decision 12 it
   launches only after both have merged.

### Downstream: moving Folkstead to 2.0

A Folkstead plan, not a slice here. It deletes Folkstead's copy of the tools
and its build skill, adds `waypoint.json`, pins a Waypoint commit, and cuts the
general rules from its `AGENTS.md`. Its work-complete skill stays, reduced to
what is Folkstead's own: running it is the user's "tested, merge" for one
revision. `waypoint-complete` does the rest and keeps asking for explicit
approval in every other repo.

**Acceptance:** Folkstead's CI passes with no change to its plans, and an
ordinary build run goes from pick to merged slices under `waypoint-build`.

### Retiring the 1.x gate

Added on Dec 13, 2026, for Slices 13 to 15. Where this section and an earlier
one disagree, this one holds once its slices merge. It replaces
"Per-repo config" and the first two items of "Compatibility with 1.x".

**What changes**

| Today | After Slices 13 to 15 |
| --- | --- |
| A root `waypoint.json` turns the plan workflow on | The repository having `docs/plans.md` does (Decision 16) |
| Without the file, a skill "behaves as 1.x" | There is one behavior. A "With plans" paragraph applies or does not, and nothing names 1.x (Decision 15) |
| `sliceFields` in `waypoint.json` | A "Slice fields" section in `docs/plans.md` (Decision 17) |
| `waypoint.json` exists in this repo and the fixture | No such file, no reader for it, and no mention in a shipped file |
| To adopt: add `waypoint.json`, the index, a plan, commands, a CI step | The same list without `waypoint.json` |

**What stays** The "With plans" paragraphs and sections, each rule's one
home, the merge exceptions, and what a slice is. The index alone turns on
planning with plans and builds: a request to plan opens a plan pull request,
and a request to build goes to `waypoint-build`, whether or not a slice
exists yet. The slice delivery rules need both the index and work that is a
slice. Work that is not a slice, in any repository, is delivered as it is
today (Decision 18).

**Choices this section makes that the user has not confirmed.** Merging the
plan pull request approves them:

- **The "Slice fields" section.** A level-two heading `## Slice fields` in
  `docs/plans.md`, followed by a list with one item per field, written like a
  slice's own field list. The pattern is optional and sits in a code span:

  ```markdown
  ## Slice fields

  - **Parity:** `^[A-Z]{1,2}\d+$`
  - **Tier**
  ```

  A list is used, not a table, because a pattern may hold `|`. The rules for
  a name and a pattern are the ones `waypoint.json` has today. A mistake in
  the section is a `check` problem reported as `docs/plans.md:<line>`, with
  exit code 1, like any other problem in the index.
- **A leftover `waypoint.json` is ignored**, with no warning. A plan that
  still uses a field the index does not declare fails `check` with the
  message it has today, which names the field.
- **When `waypoint-plan` offers to start an index.** In a repository without
  `docs/plans.md`, it asks once, as one multi-choice question, and only when
  the work is architectural or splits into more than one pull request. It
  does not ask for a spike or for bounded work. On yes, the plan pull request
  adds `docs/plans.md` and the first plan, and planning with plans applies
  from there. On no, it carries on as written and does not ask again in that
  thread.
- **`waypoint-build` without `docs/plans.md`** says in one line that the
  repository keeps no plans and that `waypoint-plan` can start them, and
  stops, as it does today without `waypoint.json`.
- **A `docs/plans.md` that is not this format.** The file's presence is the
  only condition for reading it. `plans check` cannot tell: it passes on any
  index when `docs/plans/` holds no plan. So before a skill first writes to a
  `docs/plans.md` that links no plan as `plans/<plan>.md`, it shows the user
  the file and asks whether it is the planning index. It also asks when
  `plans check` fails on the index.
- **Slice 15 edits Slice 12's README and adoption guide**, after Slice 12 has
  merged. It does not edit Slice 12's section of this plan.

**Folkstead** then needs no config file to move to 2.0: it already has
`docs/plans.md`, and it adds a "Slice fields" section that declares `Parity`.

### Skill names and rewritten code

Added on Dec 14, 2026, for Slices 16 and 17. The user's answers are in the
thread "Waypoint 2.0" and are dated in UTC.

**Why** Eleven of the 15 skills have the names they had in Superpowers, and
six files still hold lines adapted from it. On Dec 14, 2026, every tracked
file was compared with Superpowers 6.3.0 and 7.1.0, line by line, with
surrounding space trimmed and lines under 30 characters ignored. 171 lines
matched:

| Where | Matching lines |
| --- | --- |
| `skills/waypoint-plan/scripts/`: `server.cjs` 36, `helper.js` 31, `frame-template.html` 4, `start-server.cjs` 3 | 74 |
| `skills/waypoint-plan/spec-document-reviewer-prompt.md` | 22 |
| `skills/writing-skills/scripts/render_graphs.mjs` | 7 |
| `licenses/superpowers-MIT.txt`, which Slice 17 deletes | 15 |
| `LICENSE`: the standard MIT text, which Waypoint's own license needs | 14 |
| 30 other files, one or two lines each, and seven in `tests/preview-companion.test.cjs` | 39 |

Most of the last row is lines any author writes the same way, such as
`import assert from "node:assert/strict";`. The rest are three `name:` lines
that Slice 16 renames and a few headings and example lines.

**The names** (Decisions 21 and 22). The user chose the 15 new names from a
table of unprefixed names. They were then shown the 13 prefixed names as a
list and chose to keep the prefix on all of them. This table is that list:

| Today | After Slice 16 |
| --- | --- |
| `using-waypoint` | `waypoint-start` |
| `waypoint-plan` | `waypoint-plan` |
| `waypoint-build` | `waypoint-build` |
| `waypoint-complete` | `waypoint-deliver` |
| `writing-plans` | `waypoint-task-plan` |
| `executing-plans` and `subagent-driven-development` | `waypoint-tasks` |
| `dispatching-parallel-agents` | `waypoint-parallel` |
| `systematic-debugging` | `waypoint-debug` |
| `test-driven-development` | `waypoint-tdd` |
| `requesting-code-review` and `receiving-code-review` | `waypoint-review` |
| `using-git-worktrees` | `waypoint-worktrees` |
| `verification-before-completion` | `waypoint-verify` |
| `writing-skills` | `waypoint-author-skills` |

In Claude Code a skill is called `waypoint:waypoint-plan`, and in Codex
`$waypoint-plan`.

**What `waypoint-tasks` keeps.** It carries out a task plan in one of two
ways, and it drops no rule from either source.

| Way | From | Keeps |
| --- | --- | --- |
| In order | `executing-plans` | The plan checked against the checkout, one edit-only worker for each task, the coordinator's check of each diff and its evidence, review at natural boundaries, and the checkpoint file |
| With fresh workers and review | `subagent-driven-development` | The workspace and ledger, the cross-task scan, task briefs, a fresh worker for each task, the staged review package, the task review gate, the fix loop of at most five rounds, the commit for each accepted task, the planner's review of the whole branch, and the three helper scripts and three prompts |

- The skill chooses by the rule the two skills state today. Independent
  tasks that justify a review of each task run with fresh workers and
  review. Tightly coupled or sequential tasks, a session with little room to
  run workers, and a plan that forbids commits run in order. The user can
  name either way.
- Mode and authority, the worktree, model routing, replanning by the
  planner, continuation, and the handover to `waypoint-deliver` are stated
  once, not once in each skill.
- "Executing one slice" stays, with its rules for recovering a slice from
  its pull request's description.

**What `waypoint-review` keeps.** It has two parts, and it drops no rule from
either source.

| Part | From | Keeps |
| --- | --- | --- |
| Asking for a review | `requesting-code-review` | When a review is expected, the fixed base and head, the reviewer's package and prompt, the read-only reviewer, the choice of reviewer model, and the rule that approval covers only the reviewed revision and grants no authority |
| Acting on a review | `receiving-code-review` | Checking each finding against the code before any edit, asking only about a real ambiguity, the order of fixes, a failing test before a behavior fix, one edit-only worker for each set of fixes, pushing back with evidence, and replying in the original thread |

- Review that nobody asked for, such as a person's comments on a pull
  request, enters at the second part.
- How each severity of finding is handled is stated once, in the second
  part. `requesting-code-review` states it a second time today.

**Choices this section makes that the user has not confirmed.** Merging the
plan pull request approves them:

- **The old names stop working.** There is no alias and no stub skill, and
  no skill or reference routes an old name to a new one. 2.0.0 is the
  release that breaks them. A package test fails an old name in any file
  under `skills/`, `references/`, `scripts/`, or `tests/`. The README and
  `docs/adopting.md` are outside that test, and they hold the one table of
  old names and new ones that Slice 16 adds for readers.
- **`waypoint-tasks` keeps its second way in a page of its own** inside the
  skill, so `SKILL.md` holds the shared rules, the choice, and the first
  way.
- **The helper names that abbreviate the old skill name change too.**
  `sdd_workspace.py` becomes `task_workspace.py`, the workspace moves from
  `.waypoint/sdd/` to `.waypoint/tasks/`, and `tests/test_sdd_helpers.py` is
  renamed. An existing `.waypoint/sdd/` workspace is not migrated: a thread
  that is partway through a plan finishes with the skill it loaded.
- **How the rewrite stays independent.** One agent reads Waypoint's current
  files and writes, for each, what it does: its inputs, outputs, flags,
  messages, files, errors, and safety rules, in prose with no code. The old
  files are then deleted from the branch. A fresh worker that has read
  neither the old files nor Superpowers writes each new file from that
  description and the existing tests. The description goes in the pull
  request, not in a shipped file.
- **What the rewritten files must still do.** The names, flags, and messages
  that `visual-companion.md`, `references/ui-previews.md`, and
  `tests/preview-companion.test.cjs` rely on stay. A file's name may stay.
- **The baseline is committed as hashes, and the check fetches nothing.**
  A file under `tests/` holds one shortened SHA-256 hash for each distinct
  line of 30 characters or more in Superpowers 6.3.0 (commit
  `b36e0829c6d0140e93cfef2ca599b1b07d4a7797`) and in its latest release on
  the day Slice 17 is built (7.1.0 on Dec 14, 2026: commit
  `522986dabe61efd8bee711a6ffe30df679cf6195`). That is about 22,500 hashes.
  A line counts when it has 30 characters or more after the space at its
  ends is trimmed. Its runs of space are collapsed only after that, before
  it is hashed. A hash is not the line, so the file holds none of
  the text and names nothing. The check hashes every line of every tracked
  file the same way and fails on a match, with the path and line number. It
  runs in the required `test` jobs on both systems, with no network.
- **Where the baseline comes from.** The repository is
  `github.com/obra/superpowers`. The latest release is the one GitHub marks
  as latest on the day Slice 17 is built, and the slice's summary records
  both commits. Whoever builds the slice clones it outside this repository.
- **When the baseline cannot be fetched.** Only the command that writes the
  hash file needs Superpowers, and it is given the path of a local clone and
  the two full commit ids. It reads each file from Git at that commit, never
  from the working tree, so a local edit cannot change the result. When the
  clone or a commit is missing, the command fails and writes nothing: a
  committed file stays as it was, and with no committed file yet the check
  fails, so Slice 17 cannot be marked ready without the baseline. The check
  itself never needs a fetch, so it cannot be skipped.
- **A later Superpowers release is not tracked.** The check guards against
  adapted lines that are left over, and those can only come from a version
  that existed when the code was adapted.
- **Lines the check allows.** A short list in the check holds exact lines
  that any author writes the same way: an import, a language idiom, and the
  standard MIT sentences in `LICENSE`. Every other match is reworded, not
  allowed. Slice 17's pull request lists each allowed line for the user to
  read, and a later addition gives its reason beside it. This list narrows
  Decision 24's "no line": without it, Waypoint's own MIT license and
  ordinary imports would fail the check.
- **A file with three or more matching lines that the list does not allow**
  is rewritten from a description by a fresh worker, like the six named
  files. A file with one or two has those lines reworded where they stand.
- **"Nothing in Waypoint mentions Superpowers"** means every tracked file
  outside `docs/plans/`. This plan and Git history keep the record, and a
  package test fails the name anywhere else, with the name built from
  pieces as Slice 3's check builds its names.

### The rename to Upshot

Added on Dec 14, 2026, for Slice 18. The user's words are in the threads
"Check: Waypoint in OpenAI plugin dashboard" and "Waypoint 2.0", and are
dated in UTC.

**Why** Waypoint has never been released or submitted to a plugin directory.
It shows in Codex only through the user's own local marketplace. On Dec 14,
2026, the Codex catalog already held an unrelated plugin named `waypoint`.
"upshot" had no match in that catalog's cache of about 23,000 plugins or in
Claude Code's directory cache of about 4,800 entries, and no agent or
developer-workflow tool on GitHub used it. Renaming before the first release
costs only the user's own installs.

**The names** (Decision 26). Slice 18 renames by this table. It lists kinds
of name, not files: Slices 16 and 17 still move and add files, so whoever
builds Slice 18 takes a fresh inventory on `main` first.

| Kind | Before Slice 18 | After |
| --- | --- | --- |
| Display name | Waypoint | Upshot |
| Repository | `octadecimal/waypoint` | `octadecimal/upshot` |
| Plugin name, in both manifests | `waypoint` | `upshot` |
| Claude marketplace and plugin id | `waypoint@waypoint` | `upshot@upshot` |
| Codex plugin id in a personal marketplace | `waypoint@personal` | `upshot@personal` |
| Skill prefix and Claude Code namespace | `waypoint-`, `waypoint:` | `upshot-`, `upshot:` |
| Package name and command | `waypoint`, `waypoint plans check` | `upshot`, `upshot plans check` |
| Environment variables | `WAYPOINT_…` | `UPSHOT_…` |
| The preview's browser global and storage key | `window.waypointPreview`, `waypoint-preview-…` | `window.upshotPreview`, `upshot-preview-…` |
| State in a repository that uses the plugin | `.waypoint/`, `<git-common-dir>/waypoint/` | `.upshot/`, `<git-common-dir>/upshot/` |
| Paths the docs suggest | `~/plugins/waypoint`, `.waypoint-pin` | `~/plugins/upshot`, `.upshot-pin` |
| Version | 2.0.0 | 2.0.0, released as Upshot 2.0.0 |

**The skills** (Decisions 27 and 28). The 13 skills that Slice 16 leaves
keep their second word:

| After Slice 16 | After Slice 18 |
| --- | --- |
| `waypoint-start` | `upshot-start` |
| `waypoint-plan` | `upshot-plan` |
| `waypoint-build` | `upshot-build` |
| `waypoint-deliver` | `upshot-deliver` |
| `waypoint-task-plan` | `upshot-task-plan` |
| `waypoint-tasks` | `upshot-tasks` |
| `waypoint-parallel` | `upshot-parallel` |
| `waypoint-debug` | `upshot-debug` |
| `waypoint-tdd` | `upshot-tdd` |
| `waypoint-review` | `upshot-review` |
| `waypoint-worktrees` | `upshot-worktrees` |
| `waypoint-verify` | `upshot-verify` |
| `waypoint-author-skills` | `upshot-author-skills` |

In Claude Code a skill is called `upshot:upshot-plan`, and in Codex
`$upshot-plan`.

**Choices this section makes that the user has not confirmed.** Merging the
plan pull request approves them:

- **2.0.0 is not tagged or published until Slice 18 has merged and the
  repository is renamed.** This extends Decisions 19 and 25. The user called
  the rename "our final slice" and wants the plugin registered afterwards,
  and a tag before Slice 18 would release 2.0.0 under the old name.
- **Who renames the repository, and when.** Renaming is a GitHub setting,
  not a commit. It happens after Slice 18's pull request has merged, never
  before. The build coordinator asks the user one question at that moment.
  On yes, the user renames it in the repository's settings, or the
  coordinator runs `gh repo rename upshot` when the answer says so. The
  repository's description is updated in the same step. An earlier approval,
  including the approval to merge Slice 18, does not cover it.
- **What Slice 18's pull request already holds**, so that the tree is right
  the moment the repository is renamed: every URL, badge, clone command,
  marketplace command, and pinned command names `octadecimal/upshot`. The
  workflow's own pinned command takes the repository from
  `${{ github.repository }}`, so the `npx` checks pass on the pull request
  before the rename and on `main` after it. Between the merge and the
  rename, the README's links and badge point at a repository that does not
  exist yet. Nothing is released in that window.
- **What is checked after the rename**, by the build coordinator, and
  reported to the user:
  - `git ls-remote https://github.com/octadecimal/upshot main` answers, and
    the old URL redirects to it;
  - branch protection, the two required checks, and auto-merge are as
    `AGENTS.md` describes them;
  - a workflow run on the renamed repository passes all four checks: the
    build's Finish pull request is the first;
  - in a copy of the sample repository outside any checkout, as the `npx`
    job makes one, the pinned command with the new name passes `plans
    check` at the merged commit. An empty directory would not do: `plans
    check` exits 2 there whatever npm resolved;
  - the same command with the old name is tried once in that copy, and
    whether npm resolved the package is recorded, because nothing documents
    whether npm follows the redirect;
  - the README's badge and links resolve, and the marketplace add command
    for Claude Code finds the plugin `upshot`.
- **Where GitHub's redirect falls short.** After a rename, GitHub redirects
  web and Git requests for the old name. That is not relied on:
  - *Pinned commands.* `npx --yes github:octadecimal/waypoint#<sha>` may or
    may not follow the redirect, and the check above records which. On
    Dec 14, 2026, the command is in this repository's workflow, the README,
    and the adoption guide, and no other repository pins it: Folkstead has
    not moved to 2.0. Every pin written from now on names the new
    repository.
  - *Marketplace commands.* A redirected clone still finds a marketplace
    named `upshot` that holds no plugin named `waypoint`, so an installed
    `waypoint@waypoint` cannot update. It is removed and `upshot@upshot`
    is installed.
  - *The old name, reused.* The redirect ends for good when the owner
    creates a repository named `octadecimal/waypoint`. Nobody creates one.
    Slice 18 writes that rule into this repository's `AGENTS.md`, worded
    without the old name, with a link to this section. The link holds this
    plan's file name, which the check below allows.
- **What keeps the old name.**
  - This plan stays `docs/plans/waypoint-2.md`, titled "Waypoint 2.0". Its
    slices stay `waypoint-2/<id>`, so Slice 18 is `waypoint-2/18`, on the
    branch `waypoint-2-18`, in the build branch `build-waypoint-2`. Renaming
    the file would break the `Slice: waypoint-2/<id>` line in every merged
    slice's pull request, and the format says a reference keeps pointing at
    the same slice.
  - Issue #6, merged pull requests, commit messages, and Git history are
    left as they are. Nothing is rewritten.
  - The planning index keeps its one row for this plan, with the plan's
    title and file name.
- **The check that forbids the old name.** A package test fails the old
  name, in any letter case, in the text or the path of any tracked file.
  The name is built from pieces, as Slice 3's check builds its names. It
  exempts exactly four things:
  - everything under `docs/plans/`;
  - the row of `docs/plans.md` that links this plan;
  - this plan's own name, `waypoint-2`, where a tracked file links the plan
    or names one of its slices, as in `waypoint-2.md`, `waypoint-2/18`, and
    `build-waypoint-2`;
  - the text of one section of the README, headed "Renamed in 2.0".

  That section holds the one sentence that says what the plugin was called,
  the steps for moving an install, and the table of old skill names from
  Slice 16, with its new names changed to `upshot-*`. Its heading leaves the
  old name out, so that its anchor, `#renamed-in-20`, can be linked from
  anywhere. The adoption guide links to it and does not repeat it. The
  check replaces Slice 16's check of old skill names where the two overlap.
- **The command leaves `bin/`.** Claude's plugin reference says of that
  folder: "claude.ai and Cowork don't install a plugin that has this
  directory". The entry point becomes `tools/upshot.mjs`, and `package.json`
  names it in `bin` and lists only `tools/` in `files`. The pinned command
  keeps its form, `npx --yes github:octadecimal/upshot#<sha> plans check`,
  and this repository's own command becomes
  `node tools/upshot.mjs plans check`. In Claude Code the bare command is no
  longer on the Bash tool's path. No skill relied on that.
- **State in a working directory is not migrated.** New work uses
  `.upshot/` and `<git-common-dir>/upshot/`. Nothing reads, moves, or
  deletes a `.waypoint/` folder or an old checkpoint. A thread that is
  partway through a task plan finishes with the skill it loaded, as Slice 16
  already rules for `.waypoint/sdd/`. A running mockup preview is stopped
  before the installed plugin is replaced. The old folders ignore
  themselves in Git, so the user can delete them whenever no thread uses
  them.
- **No alias, stub, or redirect for the old plugin or its skills.** The old
  plugin id and the `waypoint-*` names stop working in the commit that
  merges Slice 18. 2.0.0 has not been released, so no release ever had them.
- **The icon.** The "Route W" mark is built from a W, so Upshot gets a new
  mark in the same navy, cream, and amber. On Dec 14, 2026, the user chose
  "Rising U" from four candidates in the planning thread: a U whose right
  arm climbs to the amber dot. The approved mockup is linked from Slice 18.
  The slice draws the final files from it: the source SVG, its 512 by 512
  PNG, and the two one-colour glyphs.
- **Ready for the two directories, and no more.** Slice 18 leaves the
  package meeting what each provider documents on the day it is built, and
  its pull request cites the pages it read. It submits nothing. Read for
  this plan on Dec 14, 2026: `developers.openai.com/codex/plugins/build`,
  `developers.openai.com/plugins/deploy/submission`,
  `code.claude.com/docs/en/plugins-reference`,
  `claude.com/docs/plugins/pre-submission-checklist`, and
  `claude.com/docs/plugins/submit`.
  - *Claude.* `claude plugin validate .` reports no block and no warning,
    and the pull request lists each note that is left. The manifest's
    `name`, `displayName`, `description`, `author`, `version`, `license`,
    `homepage`, and `icon` are set. The checklist's limits hold for every
    tracked file: 512 files or fewer, each file that is not an image under
    256 KiB, and a README of 40 words or more.
  - *Codex.* The required `interface` fields are set within their limits:
    `displayName` and `shortDescription` of at most 30 characters, a square
    `logo` and `composerIcon` of at least 48 by 48, `developerName`,
    `category`, and `capabilities`. The Codex manifest declares no hook, no
    app, and no MCP server, which a skills-only submission requires.
    `websiteURL` is the GitHub URL (Decision 29) and `supportURL` is the
    repository's issues page. The README says how to build the ZIP from a
    tagged commit with `git archive`.
  - A manifest still gets only the fields its provider documents, as
    Slice 12 rules.
- **Open items for the user, which the repository cannot settle.**
  - *A privacy policy and terms of service.* Both directories have a field
    for each. OpenAI's page requires them for a plugin with an MCP server
    and not for a skills-only one, and Anthropic's pages do not require
    them. Upshot has no such pages, so the fields stay unset. If a form
    asks for one, the user decides what to give. Nothing invents a page or
    a URL.
  - *The Claude hook inside the Codex ZIP.* OpenAI refuses a ZIP that holds
    lifecycle hooks. The Codex manifest has none, but the repository also
    holds the Claude manifest, which declares the SessionStart hook. Only
    an upload shows whether OpenAI's scan counts it. If it does, the ZIP is
    built without `.claude-plugin/` and the hook's script, and that is a
    change for the user to approve then.
  - *Slice 17's hash file.* About 22,500 hashes may pass 256 KiB, which
    Anthropic's checklist holds for a reviewer and does not block. Slice 18
    measures the file and reports it. A file over the limit does not stop
    the slice from being marked ready: splitting or shortening it would
    change Slice 17's check, so that waits for the user's decision.
  - *The name, at review.* Anthropic's reviewers hold a name that could be
    taken for a known brand, and other products are called Upshot. The name
    is checked in both directories again just before submitting.

**Existing installs.** Only the user has any. Slice 18 changes none of
these, because they are outside the repository. Its pull request lists them
as steps for the user, or for the "Waypoint 2.0" thread on the user's word:

| Where | Change |
| --- | --- |
| Claude Code | Uninstall `waypoint@waypoint` and remove the marketplace `waypoint`. Add the marketplace again, from a local path or `octadecimal/upshot`, and install `upshot@upshot` |
| Codex | In `~/.agents/plugins/marketplace.json`, the entry becomes `upshot` with the path `./plugins/upshot`. The checkout at `~/plugins/waypoint` moves with `git worktree move` and is then checked out at the revision to load: it sits on an older commit today, and moving it does not change that. Remove `waypoint@personal` and add `upshot@personal` |
| Personal instructions | `~/.codex/AGENTS.md`, which `~/.claude/CLAUDE.md` loads, names the `upshot:` skills, starting with `upshot-start` |
| Local clones | `origin` is set to the new URL. A folder's own name is the user's choice |
| Folkstead | Nothing here. Its move is its own plan (Decision 30) |

The user makes these changes once, when they test Slice 18, with each
marketplace loading the slice's head. After the merge and the repository
rename, only what each marketplace loads changes: the Claude marketplace's
source, and the commit the Codex checkout is on.

#### After Slice 18

The user's order for the last steps (Decision 30), none of which is a slice
or a pull request:

1. The repository is renamed, as below.
2. Upshot 2.0.0 is tagged and released.
3. Upshot is submitted to Anthropic's plugin directory and to OpenAI's.
4. Folkstead moves to Upshot, under its own plan.

Each of the four needs the user's own go-ahead when it is due. A merge, a
green check, and this plan give none of them, and no build does any of them
unasked. Before anything is submitted, the user confirms the exact tagged
commit. The user verifies their own developer identity and accepts each
directory's terms. Whether Folkstead waits for a directory to accept the
plugin, or only for the submission, is the user's call when step 3 is done.

Slice 19 merges before step 2 and does not wait for step 1.
[Works out of the box](#works-out-of-the-box) proposes holding the tag until
it has merged. Slice 20 also merges before step 2 (Decision 39).
[Ready for the plugin directories](#ready-for-the-plugin-directories)
proposes the same for Slice 21, and lists what the user does at step 3.

### Works out of the box

Added on Dec 14, 2026, for Slice 19. The user's words are in the thread
"Waypoint 2.0" and are dated in UTC. Slice 19 follows Slice 18, so this
section uses the names Slice 18 leaves: the plugin is Upshot, its skills are
`upshot-*`, and its command is `tools/upshot.mjs`.

**Why** A member who has Node.js and Python should not have to install
anything else to use the plugin (Decisions 31 and 32). On Dec 14, 2026, on
`main` at commit `f3baf5a`, the helpers that skills tell an agent to run
were these:

| Helper | Runs on | Starts another program |
| --- | --- | --- |
| The mockup preview: four files in the plan skill's `scripts/` | Node.js, no packages | The system's browser opener, only when asked to open a tab. With none, it prints the link |
| The plan tools: the command and three modules in `tools/plans/` | Node.js, no packages | None |
| The Claude SessionStart hook, in the root `scripts/` | Node.js, no packages | None |
| Three task helpers in the tasks skill: the workspace, the task brief, and the review package | Python, standard library only | Git |
| The test-polluter finder in the debug skill | Python, standard library only | The test command its caller gives it |
| The diagram renderer in the skill-authoring skill | Node.js, no packages | Graphviz `dot` |

Four things stand between that and the user's words:

- **Graphviz.** The diagram renderer is the only helper that needs a program
  beyond Node.js, Python, and Git. No skill or reference holds a `dot`
  block, so the renderer and its conventions file serve only diagrams that
  a skill author might draw later.
- **The name `python`.** The skills call the Python helpers as `python`, in
  six places. A stock Ubuntu or macOS has only `python3`, and Windows often
  has only `py`.
- **Nothing proves it.** The `test` jobs run the helpers' tests, but on
  runners that have hundreds of programs installed, and after
  `pip install` has added PyYAML for the package tests. A helper that
  started to need one of them would still pass.
- **The requirements are stated in six places**, in different words: four
  in the README, one in its Validate section, and one in the adoption
  guide. One of them says Graphviz is optional.
- **Node.js 22 is not enough in a repository that keeps plans.** There the
  skills run the repository's pinned `npx` command, which needs npm 11
  (Decision 5). Node.js 22 bundles npm 10, and Node.js 24 bundles npm 11.

**Diagrams, and what "including visualization" covers.** The user asked for
visualization that works out of the box, and answered "I'm not sure; what do
you think is best?" when asked how diagrams should render. That choice is
open, and the plan recommends one. Under either choice, the mockup preview
is the plugin's visualization: it shows a design in the browser, runs on
Node.js alone, and Slice 19 proves that in CI.

| | Mermaid in Markdown (recommended) | A renderer inside the plugin |
| --- | --- | --- |
| How a diagram is written | A `mermaid` block in the skill's Markdown | A block in the skill's Markdown, in the renderer's language |
| What an agent sees | The block's text, which reads as a list of steps and arrows | The same |
| What the user sees on GitHub | The drawing, in a pull request and in the file view | The drawing only if the language is Mermaid |
| What the user sees in an editor | The drawing where the editor's Markdown preview supports Mermaid, in some editors through an extension. Otherwise the text | The same |
| What the user sees in a terminal | The text | The text, and a command that opens the drawing in the mockup preview |
| Does the plugin draw anything | No. Nothing in the plugin draws a diagram | Yes, offline, on any machine with a browser |
| What it adds to the package | Nothing | A third-party renderer file of more than 1 MB, a license notice for it, a new helper, and its tests |

The plan recommends Mermaid, for these reasons:

- No skill holds a diagram today, so a renderer would ship for diagrams
  that do not exist.
- The user reviews skill changes in pull requests on GitHub, which draws
  Mermaid.
- A bundled renderer brings back a third-party notice one slice after
  Slice 17 deletes the last one (Decision 24). Its file would also pass the
  256 KiB that Anthropic's checklist holds for a file that is not an image,
  as [The rename to Upshot](#the-rename-to-upshot) records.
- An agent that needs to show the user a diagram in the browser can still
  draw it as a mockup, by hand, like any other preview.

The cost is plain: under Mermaid, a user who reads a skill outside GitHub
or a Mermaid-aware editor sees the diagram's source, not a drawing.

**The proof in CI.** Slice 19 adds a run that executes every helper with
only Node.js, Python, and Git reachable, and fails when a helper needs
anything else. A hosted runner has many programs installed, so the run does
not trust the runner:

- It runs on exactly the lowest Node.js and Python versions the
  requirement names, on Ubuntu and Windows.
- It runs before any `pip install`. It first lists the packages the Python
  install holds and fails if one is there beyond the installer's own, so a
  helper, and any Python process a helper or a test starts, can import
  only the standard library. No `node_modules` folder exists, and no
  `npm install` runs.
- It starts each helper with a search path that holds only Node.js, Python,
  and Git. On Ubuntu that is a new folder of links to those programs. On
  Windows it is the folders those three installs own, which also hold
  other programs: npm beside Node.js, and tools such as `git-lfs` and
  `gitk` beside Git. The rest of the environment stays, because Windows
  programs need variables such as `SystemRoot`.
- It first lists every program the search path can reach, and fails if one
  is outside an allowed list that names each of them. A program on that
  list that came along with an install is still not one a helper may
  start: the package test below fails that.
- It shows that the search path is really narrow: a lookup of a program the
  runner has, such as `gh`, finds nothing, and a sample helper that starts
  a missing program makes the run fail.
- A package test reads the same kinds of file as the table above and fails
  when a helper is not in the run, so a helper added later cannot skip it.
  It also fails a helper that imports a package outside the standard
  library, or that names a program to start other than these: itself, Git,
  and the system's browser opener in the preview's code that opens a tab.
  A command that a caller passes to a helper as arguments, as the
  test-polluter finder takes its test command, is the caller's and is not
  counted.

What the run does with each helper:

- **The mockup preview** starts, serves a page, records a click, loads a
  revision, and stops, through Slice 17's headless tests. No browser is
  needed for that.
- **The plan tools** run `plans check`, `plans status`, and `plans ready`
  on the sample repository.
- **The SessionStart hook** runs as the Claude manifest calls it and prints
  the start skill.
- **The Python helpers** each run against a temporary Git repository,
  through their existing tests or a call of their own.

**Choices this section makes that the user has not confirmed.** Merging the
plan pull request approves them:

- **Diagrams are written as Mermaid, and the plugin draws none**, as
  recommended above. The renderer, its conventions file, and its tests are
  deleted. The skill-authoring guidance gets a short Mermaid section in
  their place: when a diagram earns its place, which shape means a
  decision, an action, a command, a state, a stop, and an end, and one
  example block. It asks for no theme, styling, or click directive, so that
  a block reads well as text. The user is asked about this choice by name
  at the plan's handoff. If the answer is the bundled renderer, the slice
  is planned again before it is built.
- **2.0.0 is not tagged or published until Slice 19 has merged.** This
  extends Decisions 19 and 25 and the hold for Slice 18, so no released
  version needs Graphviz. The repository rename stays where it is, right
  after Slice 18 merges, on the user's go-ahead. Slice 19 does not wait
  for it: the workflow reads the repository's name, so the slice builds
  under either name, on the branch `waypoint-2-19`. The directory
  submissions and Folkstead's move follow the tag, as before.
- **The requirement is stated once**, in a README section headed
  "Requirements". The install sections and the adoption guide link to it
  and do not repeat it. The adoption guide keeps its own paragraph on the
  pinned command. The section says:
  - *To use the plugin:* Node.js and Python, at the versions below.
    Nothing else is installed for the plugin, and no package is fetched
    from npm or PyPI. The user's words cover Node.js and Python
    (Decision 32). That nothing else is installed is this plan's reading
    of "out of the box" (Decision 31).
  - *Git.* The plugin works in Git repositories, and three helpers call
    it. It is stated, not installed for the plugin: both harnesses already
    rely on it, and it is how the plugin itself is installed.
  - *To see a mockup preview:* a browser from mid-2024 or later. The
    preview's frame uses the CSS `light-dark()` function, which Chrome and
    Edge have from version 123, Firefox from 120, and Safari from 17.5.
    The section says what an older browser shows.
  - *To deliver pull requests on GitHub:* `gh`, signed in, or a GitHub
    tool that the harness provides. Without either, a repository that
    keeps no plans still gets everything before delivery: planning,
    previews, tasks, debugging, review, and local verification. The work
    stops at a local branch, and the skill says so. The plan workflow is
    made of pull requests, so a plan pull request and a build cannot run
    without one of the two.
  - PyYAML is named only under "Validate", for contributors who run this
    repository's tests.
- **The lowest versions are Node.js 24 and Python 3.12.** One number then
  covers everything, the pinned command included, and the statement needs
  no exception. The cost is that Node.js 22 is no longer supported for the
  preview, the hook, and the plan tools, which run on it today. Slice 19
  moves `package.json`, the `test` jobs, and every stated version to 24.
  The alternative keeps Node.js 22 and states the exception: npm 11 or
  later, or Node.js 24, in a repository that keeps plans. The user is
  asked about this choice by name at the plan's handoff. If the answer is
  22, the slice keeps 22 and writes the exception into the section.
- **The skills name the Python launcher the machine has.** Where a skill
  shows a Python command, it says to use `python3`, `python`, or `py -3`,
  whichever starts Python 3.12 or later. The run calls the helpers through
  each of those names that the runner has.
- **The proof runs inside the two required `test` jobs**, before their
  `pip install` step. No check is added, so the pull request still shows
  four checks, as `AGENTS.md` and Slice 18's checks after the rename
  expect.
- **The claim is proved on Ubuntu and Windows only.** The README says so.
  macOS is expected to work and is not in CI.
- **A check keeps Graphviz out.** A package test fails the name, in any
  letter case, and a `dot` block, in any tracked file outside `docs/plans/`.

**The directories.** Slice 19 changes nothing that
[The rename to Upshot](#the-rename-to-upshot) lists for the two plugin
directories. It deletes files, so the count of tracked files falls. It
changes no manifest field, and the Codex manifest still declares no hook,
app, or MCP server. A CI step is not part of the package.
`claude plugin validate .` still reports no block and no warning, and the
slice runs it again to confirm. Slice 19's new files hold no old name, so
Slice 18's check passes on them.

### A README a newcomer can follow

Added on Dec 14, 2026, for Slice 20. The user's words are in the thread
"Plan: a README that is easy to follow" and are dated in UTC. Slice 20
follows Slice 19, so it starts from the README that Slice 19 leaves.

**Why** The README grew one slice at a time: the redesign in Slice 12, the
gate's removal in Slice 15, the renames in Slices 16 and 18, and the
requirements in Slice 19. On Dec 14, 2026, on `main` at commit `c595669`,
it was 742 lines. A reader met a summary table, the six steps, the whole
plan workflow with its tools and fields, the prompts, the limits, model
routing, previews, and an optional MCP server before reaching "Install" at
about line 425. About 100 lines were for people who installed the plugin
under its earlier name, and only the user ever did. The README is what a
plugin directory's reviewers and users land on (Decision 30), so it should
say what Upshot is, why to use it, how to install it, and what to try
first, and link the rest.

**The README's outline.** The approved mockup shows it as GitHub renders
it, in light and dark and at a phone's width (Decision 38). In order
(Decision 34):

| Section | Holds |
| --- | --- |
| Header | The icon, the name, the one-line promise, the CI badge, and a jump bar |
| Opening | What Upshot is, in one paragraph, a "Why use it" list that includes the cross-provider review (Decision 40), and one line with the version and the skill count |
| How it works | The flow diagram, the six steps at a line or two each, and what work with nothing to run gets |
| Preview UI designs | The screenshot with its caption, one example prompt, and one paragraph |
| Plans, slices, and builds | What turns the workflow on, the three words, the steps from a plan to a merge, the two merge policies, the optional second opinion (Decision 40), and how to start |
| The skills | Example prompts, the table of all 13 skills, and how to name a skill in each harness |
| Stay in control | A table of what to say and what happens, and that merging and deploying stay the user's |
| Requirements | Slice 19's section, unchanged |
| Install | Claude Code's two commands, the short path for Codex, the personal instructions, and "Try it": a first prompt and what to expect |
| What it runs on your machine | The hook, the preview server, the helper scripts, and that there is no telemetry |
| Documentation | A table of the pages under `docs/`, the plan format, and the cross-provider review, with what each is for |
| License | As today |

The mockup fixes the order, the sections, what each holds, and the visuals.
Its wording is a draft: the builder may tighten a sentence, and a change to
what the README promises goes to the user first.

**The README promises only what the rules say.** A short form must not say
more than the text it shortens. Four places need care, and the mockup
shows each:

- *Merging.* The README says nothing merges without the user's approval.
  It does not say every merge waits for a hands-on test, because a slice
  marked `on green` merges on an approval given ahead of time. The merge
  exceptions stay stated once, in `references/ci-completion.md`
  (Decision 7), and the README links them.
- *"Brainstorm only" and "plan only"* are two rows of "Stay in control".
  The first stops before any push. The second builds nothing, and in a
  repository with plans its pull request still opens (Decision 9).
- *The Codex install* is three numbered steps in the order they are done:
  clone, register the marketplace entry, add the plugin. No command block
  runs the last before the second.
- *The second opinion* says only what
  `references/cross-provider-review.md` says.

**Where every section goes.** The headings are those of the README on
Dec 14, 2026. "Both" means the README keeps a short form and the section's
full text moves, so the longer wording is not lost.

| Today's section | Goes | Where |
| --- | --- | --- |
| Header, tagline, badge, jump bar | Stays | README, with the jump bar's links renewed |
| Opening paragraphs and the summary table | Stays | README opening and "Why use it". The "Coming from 1.x" cell becomes the last row of "Documentation" |
| How it works | Both | `docs/workflow.md`, with the checkpoint paragraph |
| Plans, slices, and builds: the words, the steps, the merge policy, the slice example, how slices run | Both | `docs/adopting.md` |
| An optional second opinion | Stays | README, in "Plans, slices, and builds" and under "Why use it" (Decision 40). It says only what `references/cross-provider-review.md` says: opt-in, offered once at planning and once at a build, three kinds of finding, and never holding a build |
| The plan tools, The pinned command, The planning index, Slice fields, Branch names, Adopt plans in a repository | Moves | `docs/adopting.md`, joined with what it already says, with no passage twice |
| Use natural prompts, with its entry-point table | Both | `docs/workflow.md` |
| The skills | Stays | README, each skill linked to its file |
| Control how far it goes | Both | `docs/workflow.md` |
| Model routing | Moves | `docs/workflow.md`. The README keeps one line under "Why use it" |
| Preview UI designs | Both | `docs/workflow.md` |
| Optional Chrome DevTools MCP | Moves | `docs/workflow.md` |
| Requirements | Stays | README. It stays the one statement of the requirements, and the new pages link to it |
| Install in Claude Code, Install locally in Codex | Both | `docs/install.md` |
| Personal instructions | Stays | README, under "Make it your default" |
| Existing installations and artifacts | Moves | `docs/install.md` |
| Package for a plugin directory | Both | `docs/install.md`. The README's "What it runs on your machine" is its short form |
| Renamed in 2.0, with Move an install and Skill names | Moves | `docs/renamed-in-2.0.md` (Decision 36) |
| Validate | Moves | `docs/contributing.md`. `AGENTS.md` points there |
| License | Stays | README |

A section that Slice 19 adds, renames, or removes is placed by the same
rule: the builder takes the headings from merged `main` and gives each a
home.

**The diagram.** One picture of the six steps, in two rows of three, with a
mark on the four steps that wait for the user: plan, preview, test, and
merge (Decision 37). It is two files, `assets/how-it-works-light.svg` and
`assets/how-it-works-dark.svg`, chosen with a `<picture>` element, which
GitHub follows for its own theme. Each file holds no script and no
external reference, and the image has alt text that names the steps. The
numbered list under it says the same in words, so a reader who cannot see
the picture, or who sees it small on a phone, loses nothing.

**Nothing is lost.** Three things hold that:

- *A check of the content, run in the slice.* A script takes the README as
  it stood on merged `main` when the slice started and splits it into
  blocks: paragraphs, list items, table rows, and code blocks. It looks for
  each block in the README and the pages under `docs/` as the slice leaves
  them, comparing the words only, so that a link's new target or a new line
  wrap is not a difference. The pull request records the count of blocks
  found, and lists every block that was reworded with the place that now
  says it. No block's content is dropped. The only blocks with no home
  are navigation: the jump bar, and a sentence whose whole purpose was to
  point at a section of the same page. The pull request lists each of
  those, and the user reads the list before the merge. The script needs the old README, which the tree no longer holds after
  the slice, so it is not shipped.
- *A package test that stays.* It holds a table of every heading of the
  old README beside its home: a file and a heading. It fails when a home
  is missing, and when the README does not link a page that is a home.
  A later slice that deletes a moved section then fails the test. This
  test holds headings and links, not wording: the content check above is
  what holds the wording, once, when it moves.
- *The link check.* `test_readme_and_adoption_guide_links_resolve` covers
  every Markdown file directly under `docs/`, so a link that moved with
  its section still resolves, anchor included.

**What else the slice changes, because sections move:**

- **The old-name check.** `OLD_NAME_SECTION` in `tests/test_package.py`
  becomes an exemption for the file `docs/renamed-in-2.0.md`, and the
  README section's exemption goes. There are still four exemptions. The
  test that expects the heading "Renamed in 2.0" once in the README
  expects the file, and a link to it from the README and the adoption
  guide. `AGENTS.md` names the file in its old-name rule and
  `docs/contributing.md` in its Validation section.
- **The version and the skill count.** The README states each once, and
  `test_readme_states_the_version_and_the_skill_count` checks what the
  README and `docs/install.md` state, not a number of mentions.
- **The earlier major version.** The test that allows the README one
  mention of it covers the new pages too, with `docs/renamed-in-2.0.md`
  as the one page that may name it.
- **Slice 19's requirements test** still reads the README's
  "Requirements" section, which does not move.
- **Anchors that other files link** are kept: `#plans-slices-and-builds`
  and `#requirements`.

**Choices this section makes that the user has not confirmed.** Merging the
plan pull request approves them:

- **This is a slice of this plan, not a plan of its own.** The index row
  already covers what ships in 2.0.0, and the tag waits for it
  (Decision 39).
- **Four new pages**, named `docs/workflow.md`, `docs/install.md`,
  `docs/contributing.md`, and `docs/renamed-in-2.0.md`. The adoption guide
  takes the plan reference and gets no new file.
- **The README shows the Codex install as three numbered steps** and
  leaves the marketplace entry's JSON to `docs/install.md`, as the mockup
  shows.
- **A package test fails a README of more than 300 lines**, so the page
  does not grow back one slice at a time. A slice that needs more room
  moves text to `docs/` or raises the number in a reviewed pull request.
- **The diagram's file names and its two-file form**, as above.
- **"Try it" uses a small, real request**, and says what the reader should
  get back: a short plan, a pull request with passing checks, and a
  checklist.

**The directories.** Slice 20 changes no manifest field, no hook, and no
script, and it adds six tracked files, each far under the size limit
[The rename to Upshot](#the-rename-to-upshot) records.
"What it runs on your machine" and the full section in `docs/install.md`
both stay true to what the plugin runs: Slice 18's rule now covers both.
`claude plugin validate .` still reports no block and no warning. Nothing
outside `docs/plans/` mentions Superpowers, before or after.

### Ready for the plugin directories

Added on Dec 14, 2026, for Slice 21. The user's words are in the threads
"Waypoint 2.0" (Decisions 41, 42, and 44) and "Plan: ready for the plugin
directories" (Decision 43), and are dated in UTC. Slice 21 follows
Slice 20, so it is written against the places Slice 20's design names:
packaging is in `docs/install.md`, the checks are in `docs/contributing.md`,
and the README's short form is "What it runs on your machine". Whoever
builds it takes a fresh read of merged `main` first, and uses the headings
and test names found there.

**Why** [The rename to Upshot](#the-rename-to-upshot) left two items open
for the user: a privacy policy and terms, and the Claude hook inside the
Codex ZIP. Both directories' pages were read again on Dec 14, 2026, and
OpenAI's settle both against the package as it stands:

| Page | What it says | What follows |
| --- | --- | --- |
| OpenAI, `developers.openai.com/plugins/plugin-guidelines`, "4.1. Privacy policy" | "Plugin submissions must include a clear, published privacy policy explaining, at minimum," then "the categories of personal data collected, the purposes of use, the categories of recipients," and "data retention timelines, and any controls offered to your users." | Upshot publishes a privacy policy that answers those five points |
| The same page, "Which guidelines apply" | "All plugins must meet the applicable quality, safety, privacy, commerce, developer verification, and listing requirements." | 4.1 is read as covering a skills-only plugin |
| OpenAI, `developers.openai.com/plugins/deploy/submission`, "Listing metadata" | `privacyPolicyURL`: "HTTPS privacy policy, at most 1024 characters." `termsOfServiceURL`: "HTTPS terms of service, at most 1024 characters." Both rows say "Required for MCP review", and "Skills-only metadata validation doesn't require all four URLs." | The fields are how the policy reaches the listing. The upload does not demand them of a skills-only plugin, and the slice sets both |
| The same page, "Check metadata" | "Public URLs must be accessible and identify the same publisher as the submission." | The URLs are on `github.com/octadecimal/upshot`, the publisher's own repository, and are checked after the merge |
| The plugin guidelines, "2.2. Support contact details" | "You must provide customer support contact details where end users can reach you for help." | `supportURL` is already the repository's issues page |
| OpenAI, `developers.openai.com/plugins/build/plugins`, "Bundled MCP servers and lifecycle hooks" | "Plugins containing lifecycle hooks aren't eligible for the public plugin directory." | The Codex ZIP holds no hook |
| The submission page, "Automatically provide submission and review information" | "Plugin ZIP packages containing app references (`apps` / `.app.json`) or lifecycle hooks cannot currently be submitted." and "Remove lifecycle hooks before public directory submission." | The same |
| The build page, "Plugin structure" | "OpenAI also accepts legacy and Claude-compatible manifests, but new packages should use this format." | OpenAI may read the Claude manifest, which declares the SessionStart hook. No page says whether it counts, so the ZIP leaves that manifest out |
| The plugin guidelines, "2.1. Verification" | "All plugin submissions must come from verified individuals or organizations." | The user's own step, below |
| Claude, `code.claude.com/docs/en/plugins-reference`, "Directory listing fields" | "Anthropic's directory reads the `icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, and `termsOfServiceUrl` fields from `plugin.json` for your plugin's listing" | The Claude manifest could link the same two pages. None is required: "`name` is the only required key." It is left as it is (Decision 44) |
| Claude, `claude.com/docs/plugins/pre-submission-checklist`, "Prepare for the security scan" | "Describe in the README everything the plugin runs, sends, or fetches." | Slice 20's "What it runs on your machine" does this, and the privacy policy must agree with it |
| The same page, "Files in the plugin folder" and "Read a validation result" | "Keep every file that isn't an image or font under 256 KiB", result "Held for a reviewer". "A hold isn't a rejection." | Decision 43 |
| The same page, "Choices a reviewer always checks" | "the validator follows only plain shell scripts. When a hook, an MCP or LSP server command... runs a non-shell file from the plugin... that file is held." | Claude's reviewers read the Node hook script whatever else the slice does |

Slice 18 recorded that OpenAI "requires them for a plugin with an MCP
server and not for a skills-only one". That is true of the two URL fields
and not of the policy itself, which 4.1 asks of every submission.

**What the privacy policy may say.** Decision 42 fixes its message. Each
statement was checked on `main` at commit `e9e8304`, and three of the
statements in the chosen option's description need a qualifier to be true:

| Statement | What the code does | What `PRIVACY.md` says |
| --- | --- | --- |
| "Upshot collects and sends nothing" | No helper has a server to send to. The only outbound request in the helpers is `start-server.cjs` asking its own preview server, on the machine, for its status | The developer receives nothing: there is no Upshot server, account, telemetry, or analytics |
| "It runs locally" | The hook, the preview, and the helper scripts run on the member's machine. The skills are instructions to an agent, and the agent's harness sends the conversation to its model provider | Upshot's own code runs locally. The harness that runs it, Claude Code or Codex, handles the conversation under its provider's own terms, and Upshot adds nothing to that |
| "uses git and gh with your own credentials" | True of what the skills direct. Two more things reach a network on the member's behalf: a repository that keeps plans runs the pinned `npx` command, which downloads the plan tools from GitHub, and a cross-provider review sends the plan or the diff to the other provider's model through the host's tools | Names all three: Git and `gh` against the member's own hosts, the pinned command's download from GitHub, and the cross-provider review. That review is opt-in. It is asked once for a plan and once for a build, and a build's answer covers every slice of that build, including one added later |
| "its preview server binds to loopback" | It binds `127.0.0.1` by default. `--host` or `UPSHOT_PREVIEW_HOST` binds another address, which `visual-companion.md` allows only through a route the operator approves. Every request needs the session's random key | The preview listens on the loopback address unless the operator chooses another, and every request needs the session's random key. The key is in the session's link, in the session folder's `state/`, and in the browser's session storage and a cookie for that page |
| The preview "writes only inside its task folder" (the build's wording) | It writes under the session folder it is given: the screens in `content/`, and the port, key, server record, lock, and click events in `state/` | The same, and that the click events are deleted when the next screen is shown, and the rest stays in that folder until the member deletes it |
| Contact is through GitHub issues | `supportURL` is the issues page | The same, with a line that an issue is public, so it should hold no personal data |

`PRIVACY.md` answers 4.1's five points by name: the categories of personal
data collected (none), the purposes of use (none), the recipients (none on
the developer's side, and the three above on the member's own accounts),
retention (the developer keeps nothing; the files Upshot writes stay on
the member's machine until the member deletes them: by default in
`.upshot/`, `<git-common-dir>/upshot/`, and a preview's session folder,
and wherever else a helper is told to write, since the task brief and the
review package take an output path), and the controls a member has
(deleting those files, starting a preview only when a skill is asked to,
and declining the cross-provider review). It carries the date it last
changed. It says nothing the code does not do, and a later slice that
changes a hook, a helper, a server, or what a skill reaches changes the
page in the same pull request: Slice 18's rule for the packaging section
is extended to it.

**The terms.** `TERMS.md` says that Upshot is free software under the MIT
license, links `LICENSE`, and says that there is no service, account, or
fee, and that support is through the issues page. It does not copy the
license's sentences: Slice 17's check allows those in `LICENSE` only. Each
directory's own terms govern its listing, and the page says so in a line.

**The manifests.**

- *Codex.* `interface.privacyPolicyURL` is
  `https://github.com/octadecimal/upshot/blob/main/PRIVACY.md` and
  `interface.termsOfServiceURL` is the same with `TERMS.md` (Decision 41).
  They name `main`, not a tag, so a correction to either page reaches the
  listing without a release.
- *Claude.* The Claude manifest is not changed (Decision 44). It still
  names neither page, and the test still holds that.
- `test_manifests_name_the_plugin_and_its_repository` today fails a
  manifest that names either page. For the Codex manifest it is changed to
  hold the exact URLs,
  and a test holds that each URL's file is tracked at the repository's
  root. Neither URL answers until the slice has merged, so no test fetches
  one: the build coordinator opens both after the merge and reports it.

**The Codex ZIP.** One `git archive` of the tag served both directories
until now. Claude takes the public repository at a branch or tag and never
a ZIP, so the ZIP is for OpenAI only, and it is built to OpenAI's rules:

- It is the tagged tree without three paths: `.claude-plugin/`, which holds
  the manifest that declares the hook and the Claude marketplace file;
  `scripts/claude-session-start.cjs`, the hook's script; and
  `tests/claude-session-start.test.cjs`, which tests only that script.
- It is built with one command that `docs/install.md` gives, of the form
  `git archive --format=zip --output=upshot-codex-2.0.0.zip <tag> -- .
  ':!.claude-plugin' ':!scripts/claude-session-start.cjs'
  ':!tests/claude-session-start.test.cjs'`. The builder confirms the exact
  spelling on Ubuntu and Windows.
- `.codex-plugin/plugin.json` stays the one Codex manifest, at that path.
  The ZIP has no root `plugin.json`.
- Everything else in the tree stays in the ZIP, because skills and
  references link into it: the skill-authoring skill links
  `tests/behavioral-regressions.md`, and the plan format links the parser
  in `tools/`. `docs/install.md` says plainly that the remaining tests are
  for contributors and expect the whole repository. Two of them, the
  package tests and the out-of-the-box run, read the Claude manifest and
  list the hook's script as a helper, so they do not pass from the ZIP and
  are not meant to.
- A package test builds the ZIP from the tracked files of the checkout,
  with the command as `docs/install.md` prints it, and fails when:
  - the ZIP holds `.claude-plugin/`, the hook's script, a `hooks/` folder,
    a `hooks.json`, an `.app.json`, a `mcp.json`, or a root `plugin.json`;
  - `.codex-plugin/plugin.json` is missing, declares `hooks`, `apps`,
    `mcpServers`, or `extensions`, or names a skill folder or an icon that
    the ZIP does not hold;
  - a Markdown file in the ZIP links one of the three paths left out;
  - `PRIVACY.md`, `TERMS.md`, `LICENSE`, or `README.md` is missing;
  - the ZIP's list of files differs from the tracked files without the
    three paths, in either direction, so a command that leaves out more
    fails too.

  It runs in the two required `test` jobs with the other package tests, so
  no check is added. The test reads the ZIP with Python's standard library.
- No ZIP is tracked. `.gitignore` gets `*.zip`, and the limits test fails a
  tracked one: Claude's checklist holds a `.zip` for a reviewer.

**The packaging section**, in `docs/install.md`, gets one part for each
directory. Claude's part keeps what the section says today: the public
repository at the tag, checked with `claude plugin validate <path>`. It
promises no listing there. Codex's part is the ZIP above. The sentence "The plugin has no privacy policy or
terms of service page, so those fields are unset." is replaced by one that
names the two pages and the fields that link them. "What it runs on your
machine" in the README links `PRIVACY.md`, and "License" links `TERMS.md`,
inside the 300-line limit. Slice 20 left the README at 298 lines, so the
two links go into sentences that are already there. The link check covers the two new pages.

**What settles the items earlier slices left open.**

| Item | Left open by | Now |
| --- | --- | --- |
| A privacy policy and terms of service | Slice 18 | Decisions 41 and 42 |
| The Claude hook inside the Codex ZIP | Slice 18 | Left out of the ZIP, with the manifest that declares it (Decision 41) |
| The hash file over 256 KiB | Slices 17 and 18 | Decision 43. Git stores it as 300,365 bytes. The 323,470 that Slice 18 recorded is a Windows checkout, where each line ends in two bytes |
| `requirements-test.txt` | The directory check of Dec 14, 2026 | Stays. Claude's checklist says to remove "`requirements.txt`" from a plugin that installs Python packages. This file has another name, pins `PyYAML==6.0.3`, and is installed only by the `test` jobs and by a contributor. `docs/contributing.md` says so. If the portal flags it, that is a hold to answer, not a block |
| `network.hosts` in the Claude manifest | Slice 18's pull request | Not set. It waits with the rest of the work for Claude's directory (Decision 44) |
| The ZIP's form: a root `plugin.json` or `.codex-plugin/plugin.json` | Slice 18's pull request | `.codex-plugin/plugin.json`. OpenAI's pages say "Existing `.codex-plugin/plugin.json` files remain supported as a compatibility fallback" and "Choose the layout that matches your package". A root `plugin.json` would be a third manifest to keep equal, in a folder that Claude's directory also reads as a plugin |
| Whether the manifest's icon counts under Anthropic's image rule | Slice 18's pull request | The rule is "Don't refer to bundled images or fonts from commands, hooks, or scripts, or write their paths in backticks or a code block", result "Held for a reviewer". The plugin reference tells a manifest to "Set `icon` to the path of an image file inside the plugin", so the `icon` field is the documented use. Tests and docs also write the icon's path in backticks, and the portal's trial refused those, as the note below records. Nothing changes here (Decision 44) |

**What the user does, and no slice or build does.** None of these is
authorized by this plan, a merge, or a green check:

- *OpenAI identity verification.* OpenAI's page says to "Complete
  individual or business verification in organization settings to publish
  under your name or a company name." When first checked on Dec 14, 2026,
  the user's organization showed neither as done, and the "Waypoint 2.0"
  thread later reported it done. The user confirms it at submission.
- *A trial upload to OpenAI, before the tag.* This is recommended, and it
  is the user's to run or to ask for. OpenAI's dashboard validates an
  uploaded ZIP as a draft, which can show a block that no local check
  does, while a fix still fits in 2.0.0. It runs on a ZIP built from
  merged `main`, where the two manifest URLs answer.
- *The tag, the release, and the submission to OpenAI*, each on the
  user's own go-ahead, as [After Slice 18](#after-slice-18) says.
- *Everything for Claude's directory* (Decision 44): the verification
  request, any later submission, its data-handling and compliance steps
  with the contact email, and the tracked tag, `v2.0.0`.

**Claude's directory, for later.** This is a record, and Slice 21 acts on
none of it (Decision 44). On Dec 14, 2026, with the user's go-ahead, the
"Waypoint 2.0" thread ran the trial validation in Claude's developer
portal on `main` at commit `e9e8304`. Nothing was submitted. The portal
runs checks that `claude plugin validate` does not, and that command
passes. It reported 3 blocks, 11 findings it would refuse, and 6
warnings. The thread's report of them, which this plan has not checked
against the portal itself:

- *It accepts scripts, hooks, and files outside an allowed list "only
  from Verified organizations".* The three blocks are of this kind: the
  SessionStart hook, files such as `AGENTS.md`, the helper scripts, and
  `requirements-test.txt`, and the `bin` field of `package.json`. The
  user's request for that status is open as case CASE-947FACBD, with no
  stated timeline.
- *It would refuse, verified or not:* paths of bundled images written
  where code could run them, as in this plan and `tests/test_package.py`;
  four files that "may use a credential from the user's machine", among
  them the preview server's URL built from a variable host and two test
  files; the hash file, for its size; and the hook's Node script, which
  the validator could not follow.
- *Warnings:* text that reads as a download-and-run instruction, in the
  README, the preview server, and a review prompt; the icon's place,
  which it expects at `.claude-plugin/icon.png`; and the hook, which it
  expects as a command with separate arguments.
- *Its own advice:* "If your repository needs other files, or holds other
  plugins, put the plugin in a subfolder and submit that folder."

Most of what it would refuse is in `tests/` and `docs/`, outside the
plugin itself. If the status is granted, that work is planned then, as its
own slice or plan, starting from a fresh run of the portal's validation.
The portal's rules differ from the checklist page quoted above, which
calls an oversized file and the hook's script holds, so the portal is
what to go by.

**Choices this section makes that the user has not confirmed.** Merging
the plan pull request approves them:

- **2.0.0 is not tagged or published until Slice 21 has merged.** This
  extends Decisions 19, 25, and 39 and the holds for Slices 18 and 19.
  Decision 41 puts the slice "before the tag", and a tag before it would
  release a package that OpenAI's directory refuses. The user is asked to
  confirm the hold by name at the plan's handoff.
- **`PRIVACY.md` names the hosts the skills reach.** The helpers reach no
  host. The skills direct the agent to GitHub through `git`, `gh`, and
  the pinned command. The builder confirms the hosts from a run of each,
  the pull request records how, and the page names them. A member's
  other Git host cannot be listed, and the page says so.
- **A test holds that no helper reaches a network.** Slice 19's source
  check already limits what a helper imports and starts. It gains a rule:
  a helper names no HTTPS or socket module and no `fetch`, and `node:http`
  appears only in the two preview scripts. There, the server only
  listens, and the one outbound request, in `start-server.cjs`, goes to
  the host in the session's own server record: the check fails a second
  request call, and a test holds that a record naming a host that is not
  a loopback address or the address the server was told to bind is
  refused. The builder confirms what that code does today and writes the
  test to it. The check reads source, so it holds the modules and the
  call sites and not every address a later edit could compute: the
  inventory in the pull request is read by a person, as Slice 19's is.
- **The ZIP leaves out three paths and keeps the rest**, as above. The
  option not taken is a ZIP of only the manifest, `skills/`,
  `references/`, and `assets/`, which is smaller and breaks the two links
  named above.
- **The file names `PRIVACY.md` and `TERMS.md`, at the repository's
  root**, as Decision 41's option names them, and the ZIP's name,
  `upshot-codex-<version>.zip`.
- **`requirements-test.txt` stays**, and the ZIP keeps the Codex manifest
  where it is, as the table above says.

**The directories.** Slice 21 adds two tracked files, each far under the
size limit, and one test. It changes the Codex manifest, and no hook, no
skill, no reference, and nothing in `.claude-plugin/`. `claude plugin
validate .` reports no block and no warning before and after, and the
slice runs it again to confirm. No new file holds the old name, and no tracked file
outside `docs/plans/` mentions Superpowers. The Codex manifest still
declares no hook, app, or MCP server.

### CI evidence with a merge queue

Added on Dec 14, 2026, for Slice 23. The user's words are in the threads
"Upshot 2.0" (Decision 66) and "Plan: merge-queue CI guidance" (Decision
67), and are dated in UTC.

**Why** Folkstead's build "Folkstead on Upshot" ran `upshot-build` against
a repository that merges through GitHub's merge queue (folkstead/folkstead
#266 to #272, all merged on Dec 14, 2026). Its coordinator handled each
case below correctly, but `references/ci-completion.md` did not tell it
how, so it filed issues #46 to #49. Folkstead's `master` has no classic
branch protection. Its ruleset "Protected integration branches" requires
the checks `CI` and `Production release`, and its `merge_queue` rule sets
the method to `SQUASH` with `ALLGREEN` grouping. Its one workflow,
`.github/workflows/ci.yml`, runs on `pull_request`, `merge_group`, and
`push`, and cancels an older `pull_request` run in the same concurrency
group.

| Issue | What the runs and the host show | What the guidance lacks |
| --- | --- | --- |
| [#46](https://github.com/octadecimal/upshot/issues/46) | `gh pr merge <n> --squash --auto` prints `! The merge strategy for master is set by the merge queue` and succeeds. Before the pull request enters the queue, `autoMergeRequest.mergeMethod` reads `MERGE`; once it is in, `autoMergeRequest` is `null`. `gh` 2.97.0 rejects `gh pr view --json isInMergeQueue` with "Unknown JSON field". GraphQL has `isInMergeQueue` and `mergeQueueEntry { position state }`, and #271's timeline holds `AddedToMergeQueueEvent`, then `RemovedFromMergeQueueEvent` with `reason: merged` | How to read the command's output and the fields, and that only a `MERGED` state proves a merge |
| [#47](https://github.com/octadecimal/upshot/issues/47) | The queue runs the workflow on its own candidate, a `gh-readonly-queue/master/pr-<n>-<sha>` branch. The head's own required checks pass, and the host says so, before that run ends. Every `merge_group` run for #266 to #272 passed, so no pull request was removed for a failure, and the rule rests on GitHub's queue and the removal event's `reason` | What a coordinator does when the queue removes a pull request, and that green checks on the head are neither a merge nor the queue's verdict |
| [#48](https://github.com/octadecimal/upshot/issues/48) | #267's head `14aebdf` has two `pull_request` runs created in the same second: 49213453500 was cancelled and its `CI` job reports failure, and 49213453904 passed. The pull request's check rollup lists both `CI` failure and `CI` success. #269's head `f77579a` has the same pair, 49214863621 cancelled and 49214864149 passed | Which run counts when one head has several |
| [#49](https://github.com/octadecimal/upshot/issues/49) | #269 changes only documentation. In run 49214864149, `Hygiene` and `CI` pass, while `Lint, type check, test, and build`, the browser journeys, `Production release`, and `Deploy Folkstead` are skipped. `Production release` is required. The `CI` job covers Hygiene, the checks, and the journeys: it reads Hygiene's `docs_only` output and fails unless exactly the expected ones were skipped. `Production release` needs `CI` and skips through its own `if:` when `docs_only` is true | When a skipped required check counts as passed |

**Proposed rules.** Slice 23 writes these into
`references/ci-completion.md`, which stays their only home. The skills
link to them and do not restate them. The wording is the builder's; what
each rule decides is below. Merging the plan approves these as proposals,
and Decision 67 is the user's.

- **Which run counts (#48).** A required check can have several runs on
  one head. List every run for that head, with a limit large enough to
  show them all, for example
  `gh run list --commit <sha> --limit 100 --json databaseId,workflowName,event,attempt,status,conclusion,createdAt`.
  The default lists only 20. The run that counts for a check is the
  newest run, at its latest attempt, of the workflow and event that
  produce that check on this head. While that run is queued or running,
  the check has not passed, even when an older run passed; wait for it.
  A run that the workflow's `concurrency` group cancelled counts for
  nothing only when a run of the same workflow and event, created at the
  same time or later, replaced it and finished. Then it is neither a pass
  nor a failure, and it is not sent back to a slice or reported as a
  failure. An older run never stands in for a newer cancelled one, and a
  run for a different event never stands in for this one: a draft run
  that passed does not cover a `ready_for_review` run whose journeys were
  cancelled. If the run that counts failed, the check failed, even when
  an older run passed. If no run replaced a cancelled one, the check has
  not passed: make one bounded rerun, as "Repair with evidence" says. A
  host notice such as "Checks failed" is a reason to read the runs, not a
  verdict.
- **Skipped required checks (#49, Decision 67).** This covers a required
  job whose run started and reports the conclusion `skipped`. A required
  check with no result at all, for example because a workflow-level
  `paths` or `paths-ignore` filter kept its workflow from starting, is
  missing, and a missing check is not a pass. A `neutral` conclusion still
  needs investigation, as it does today. A repository may name one
  required aggregate check in its `AGENTS.md`: a job that passes only
  when the jobs it covers passed or were skipped as expected, such as
  Folkstead's `CI`, which covers Hygiene, the checks, and the journeys.
  When that check passed in the run that counts on the current head, each
  skipped job it covers counts as passed. A skipped job the aggregate does
  not cover, such as Folkstead's `Production release`, which needs `CI`
  and runs after it, is read on its own. Read the job's `if:` and the
  values it tested, and count the skip only when the condition plainly
  matches this change, as `docs_only` did on #269. Record that condition
  and the reason with the completion evidence. Any other skip is not a
  pass: treat it as a failing check and investigate it, and do not ask
  the user to waive it. That the host accepts a skipped required check
  proves nothing by itself.
- **Merging through a merge queue (#46).** A repository merges through a
  queue when its `AGENTS.md` says so, or when the base branch's rules
  include `merge_queue` (`gh api repos/<owner>/<repo>/rules/branches/<base>`).
  There the merge command turns on auto-merge, and the pull request
  enters the queue once it is eligible. The warning that the queue sets
  the merge strategy is expected and is not a failure. The queue's method
  wins over the one the command asked for, so
  `autoMergeRequest.mergeMethod` can name another method, and
  `autoMergeRequest` reads `null` once the pull request is in the queue.
  Neither means the merge was dropped. Read the state with GraphQL,
  because `gh pr view --json` has no queue field:
  `pullRequest { state mergeCommit { oid } isInMergeQueue mergeQueueEntry { position state } autoMergeRequest { mergeMethod } }`.
  `isInMergeQueue` with an entry means queued. Auto-merge on with no
  entry means waiting to enter the queue, and the report says so, not
  "queued".
- **Queued is not merged (#46, #47).** Green required checks on the head,
  and the host's notice that they passed, are not a merge and not the
  queue's verdict. The queue's own run on its candidate decides; compare
  it with the candidate's SHA, not with the head's. Only `state: MERGED`,
  with the merge commit on the base branch, is a merge. Until then the
  slice is unmerged for the merge order, for the slices that depend on
  it, and in every report, which says "queued" or "waiting to enter the
  queue", never "merged".
- **When the queue removes a pull request (#47).** Read the current state
  first. A pull request that is in the queue now, or merged, was not
  removed, whatever an earlier event says, and is not queued again. One
  that is open, out of the queue, and without auto-merge was removed only
  when its timeline holds a `RemovedFromMergeQueueEvent` after its last
  `AddedToMergeQueueEvent`. A pull request that never entered the queue
  was not removed: merge it as usual. For a removal, read the event's
  `reason` and act on it:
  - **Removed by a person,** or for a reason that names no failure:
    treat it as a hold. Do not queue it again. Tell the user, and wait
    for their word.
  - **A failing or timed-out check:** read the queue's run on the
    candidate. A failure the pull request causes goes to the slice's
    owner as a fix, as [one Git
    owner](../../references/ci-completion.md#one-git-owner) says, and a
    fix that changes behavior the user tested needs new testing and
    approval under the slice's policy. A failure that another entry in
    the same group caused, or an infrastructure failure or timeout shown
    by the run, needs no change.
  - **A conflict with the base:** rebase, as "Rebase only when needed"
    allows.
  - **A reason with no run and no conflict to read:** it is not a
    failure to fix. Report it with the reason, and do not queue it
    again.

  For a failing check or a conflict, once it is fixed or needed no
  change, queue it again with the same command, after the recheck that
  comes before every merge. Queue the same head again at most once without a
  change. A second removal for the same reason goes to the user with the
  evidence. Do not rebase only because the base moved.

**Where the skills point.** `upshot-build`'s merge steps ("Then act on the
slice's policy", "Recheck immediately before every merge", "When the slice
owns the merge", and "After each merge") and `upshot-deliver`'s "Merge only
after post-test approval" each gain a link to the merge-queue rules, and
the recheck's "every required check has passed" links to the rules for
runs and skips. Each link stands in a sentence that says when it applies.
`docs/adopting.md`'s table of what `AGENTS.md` says gains the required
aggregate check, when CI has one, and whether the base branch merges
through a queue. Nothing else on that page changes: issues #50 and #51 are
not part of this work.

**Out of scope.** Issues #50 and #51, Slice 22, anything for Claude's
directory, and Folkstead itself, whose `AGENTS.md` already names its
merge command and can name its aggregate check later, in its own pull
request. No hook, helper, or server changes, and no skill reaches a new
host: `gh` already reaches `api.github.com`, which `PRIVACY.md` names, so
that page does not change.

## Slices

### Slice 1: Plan tools in the plugin

- **Status:** merged in #9
- **Merge:** on green

Built `node bin/waypoint.mjs plans <check | status | ready>`, a root
`package.json` with `bin` and version `0.2.0`, and dependency-free ES modules in
`tools/plans/`, tested with `node --test` and run by `validate.yml` before
`pip install` on Ubuntu and Windows. The pilot's cases are ported, except the
`Parity` ones, which Slice 2 picks up as a configured field. `Parity` and every
other unknown field now fail `check`.

Rules:

- The parser and checker are `tools/plans/plan-status.mjs`, the queries are
  `tools/plans/plan-queries.mjs`, and `tools/plans/cli.mjs` reads the fixed
  paths `docs/plans/` and `docs/plans.md`. `bin/waypoint.mjs` only prints what
  `run()` returns. Shipped tool code names no project.
- Exit codes are 0 for success, 1 when the plans have problems or fail the
  check before a query, and 2 for usage errors or missing plan files. Problems
  print as `path:line: message`, and every field-list message shows the
  expected format inline.
- A slice field outside `Status`, `Merge`, `Depends on`, and `Gates` is an
  error unless it is configured. To add a field, pass
  `options.fields = { "<Name>": { pattern } }` to `checkPlanDocs`,
  `parsePlans`, and `runQuery`; `cli.run` takes it as its third argument. Items
  are split like `Depends on` and must match `pattern`. `--json` reports them as
  `fields: { "<Name>": [...] }`, and `{}` when there are none. Nothing reads
  `waypoint.json` yet.
- Plan tool tests live in `tests/plan-*.test.mjs` and `tests/plans-cli.test.mjs`,
  use neutral fixtures, and are listed by name in `validate.yml` and the
  README, so a new test file needs both lists updated.

### Slice 2: Per-repo config

- **Status:** merged in #10
- **Merge:** on green
- **Depends on:** Slice 1

Added `tools/plans/config.mjs`, which reads the optional root `waypoint.json`
(`branchPrefix`, `sliceFields`), and this repo's own `waypoint.json` with
`branchPrefix` only. `cli.run` loads the file and passes `sliceFields` to the
checker and queries as `options.fields`. The pilot's four deferred `Parity`
cases are restored as a configured field. On a shallow checkout of the pilot's
plans with a `Parity` field configured, `check`, `status`, and `ready` matched
the pilot's own tools; the comparison is recorded in the PR.

Rules:

- `waypoint.json` is read only by `tools/plans/config.mjs`. A missing file means
  `branchPrefix: ""` and `sliceFields: {}`. Malformed JSON, an unknown key, a
  value of the wrong type, a bad pattern, or a field named like a built-in
  (`Status`, `Merge`, `Depends on`, `Gates`) exits 2 with
  `waypoint.json: <key> ...` on stderr. A usage error comes first, and a bad
  file comes before a missing plans folder.
- Add a key by extending `KEYS` and the checks in `config.mjs`, with a test per
  error. `branchPrefix` is read by skills, not the tools, which only validate it.
- `cli.run(args, root, options)` loads the file when `options` is omitted. Pass
  `options` to skip the file, as the unit tests do.
- Each configured field is `{ "pattern": "<regular expression>" }`, compiled
  without flags; `pattern` is optional.
- Shipped files name no project. Tests use `Parity`, which the plan allows, and
  `work/` for a branch prefix. This repo's own `dh/` lives only in its root
  `waypoint.json`.

### Slice 3: Sample repo fixture

- **Status:** merged in #11
- **Merge:** on green
- **Depends on:** Slice 2

Added `tests/fixtures/sample-repo/`, a small text utility with native tests, no
Git metadata, an empty `waypoint.json`, an `AGENTS.md` that names `main` and its
own commands, and two linked plans (`text-tidy`, `tidy-cli`). The plans hold
every slice state, a gated slice, a free-text dependency, a `<plan>/<id>` and a
link dependency, both merge policies, a "Changes for members" paragraph, and a
mockup. The tools' output on it is committed under
`tests/fixtures/sample-repo-expected/` and checked by `tests/sample-repo.test.mjs`,
which also shows that a copy with a `Parity` field fails `check`. A package test
fails when a shipped file or path names the pilot, its reference project, or its
branch prefix.

Rules:

- The fixture is the shared test repo for later slices: copy it to a temp
  directory and edit the copy; never run a test that writes into it. It has no
  Git metadata, so tests that need a repository run `git init` in the copy.
- A change to the tools' output or to the fixture's plans needs regenerated
  expectations, in the same PR:
  `WAYPOINT_UPDATE_EXPECTED=1 node --test tests/sample-repo.test.mjs`, then
  review the diff of `tests/fixtures/sample-repo-expected/`. Add a case by
  adding a row to `CASES` in that test.
- Keep the fixture's subject unlike the pilot, its `waypoint.json` empty, and its
  files LF (`.gitattributes` sets `eol=lf` for `tests/fixtures/`). A new fixture
  feature goes in the plans, with an assertion in "holds every state".
- The fixture's own tests (`node --test` in its folder) run in CI. Shipped paths
  (`skills/`, `references/`, `scripts/`, `bin/`, `tools/`, `tests/`) are scanned
  by `test_shipped_files_name_no_project` in `tests/test_package.py`, which
  builds the three names from pieces. Never write a name into that file, in the
  fixture, or in a skill; a branch prefix is matched as `<prefix>/` plus a letter
  or digit, not preceded by a word character, `.`, `-`, `~`, or `/`.

### Slice 4: Pinned entry point for repos and CI

- **Status:** merged in #13
- **Merge:** on green
- **Depends on:** Slice 3

Added `files: ["bin/", "tools/"]` to `package.json`, so a Git install holds only
the tools (with `package.json` and `README.md`, which npm always adds), a new
`npx` job in `validate.yml`, and `docs/adopting.md`, the start of the adoption
guide. The job copies the sample repo outside the checkout and, on Ubuntu and
Windows with Node 24, runs `npx --yes github:octadecimal/waypoint#<head SHA> plans
check` and `plans status` there, with no install step and no npm cache, and
compares `status` with the committed expectation. On Node 22 with its bundled
npm 10, the same command fails on both systems, so the user decided to keep the
command and require npm 11 or later. The PR records the evidence.

Rules:

- The pinned command is `npx --yes github:octadecimal/waypoint#<full 40-character
  SHA> plans check`. It needs npm 11 or later, which Node 24 bundles. On npm 10
  (Node 22) it fails with `GitFetcher requires an Arborist constructor to pack a
  tarball`. The tools themselves run on Node 22 and later. Say both wherever the
  command is documented.
- The `npx` job pins `github.event.pull_request.head.sha || github.sha`, never
  the synthetic merge commit, and has no install step and no `cache:`. Its
  checks are `npx (ubuntu-latest)` and `npx (windows-latest)`. Do not rename or
  fold into the `test` job, whose two checks are required on `main`.
- `package.json` keeps `files` as `bin/` and `tools/`, no dependencies, and no
  `prepare`, `install`, or build script, because a Git install runs them. A
  package test enforces this.
- `docs/adopting.md` is the adoption guide, in the order of "To adopt 2.0".
  Slices that add a step fill in its stub rather than inventing detail.
  Slice 12 links it from the README.

### Slice 5: Plan format reference and template

- **Status:** merged in #12
- **Merge:** on green
- **Depends on:** Slice 2

Added `references/plan-format.md`: the plan and slice format, states, fields,
references, dependencies, gates, the self-summary and "Promote", "Changes for
members", mockups, the index, splitting by scope, `waypoint.json`, a template
with only built-in fields, and a worked example. `tests/plan-format.test.mjs`
fills the template and runs `plans check` on it and on the examples.

Rules:

- Skills link to `references/plan-format.md` for the format instead of
  restating it. Process (who sets a state, when to push) stays in the skills.
- The parser in `tools/plans/` is the source of truth for syntax. A change to
  what `plan-status.mjs`, `plan-queries.mjs`, or `config.mjs` accepts updates
  the reference in the same pull request.
- The reference's Template, Example, planning index, configured-field, and
  `waypoint.json` blocks are tested: `tests/plan-format.test.mjs` finds them by
  their headings, fills `<...>` placeholders (`<a | b>` keeps one choice), and
  requires `plans check` to pass. Renaming those headings updates the test.
- The template carries only `Status`, `Merge`, `Depends on`, and `Gates`.
  Examples that would be live links sit in fenced blocks, so the package link
  check does not resolve them.

### Slice 6: Delivery rules

- **Status:** merged in #14
- **Merge:** after testing
- **Depends on:** Slice 3, Slice 5

Added "Slice delivery in a repository with plans" to
`references/ci-completion.md`: one Git owner per branch, a draft pull request
at the first commit, pushes at task boundaries, the ready gate, the push that
marks ready (summary, mockup removal), rebase only when needed, and the three
merge exceptions. `waypoint-complete` and `verification-before-completion`
apply it in "With plans" paragraphs, `waypoint-complete` reconciles the plan
after a merge, and `model-routing.md`, `subagent-driven-development`, and
`using-git-worktrees` state the one-owner rule. Six scenarios, SD1 to SD6,
ran as trials on copies of the sample repo; the results are in the pull
request.

Rules:

- The delivery rules are written once, in that section of
  `ci-completion.md`. Skills link to it by anchor
  (`#slice-delivery-in-a-repository-with-plans`, `#one-git-owner`,
  `#merge-exceptions`) and say only where a step applies.
  `test_markdown_link_anchors_name_a_heading` fails a link whose anchor names
  no heading, so renaming a heading updates its links.
- The merge exceptions are listed only under "Merge exceptions", and they are
  checked for any pull request in a repo with plans.
  `merge_exception_problems` in `tests/test_package.py` fails a missing or
  repeated entry there, and any other skill or reference that says "only marks
  the slices", "only promotes rules", "records the user's approval", or
  "pull request whose ... on green", or that mentions a merge exception
  without linking that anchor. Describe what a status or Finish pull request
  holds in other words, and link for the authority.
- A skill applies a plan rule only in a paragraph marked "With plans", or a
  section that opens with the same condition: the root holds a
  `waypoint.json` and the work is a slice. Each says that without the file
  nothing changes.
- A slice's merge policy has one definition, "The merge policy" in
  `ci-completion.md` (`#the-merge-policy`): the user's own later words win
  over the `Merge` item on the freshly fetched default branch, in either
  direction, and the pull request's branch is never evidence. The slice's
  pull request records a change in its `Merge` item and quotes the user's
  words. A relay alone changes nothing; it is checked as `threads.md` says.
- A slice a build launched never merges itself, whatever its policy: it stops
  at a green, ready pull request and reports, and the build coordinator
  merges (Decision 4). It merges itself only when no build launched it, or
  when the launch message hands it the merge in so many words.
- A slice that is `authorized on <date>` starts only when `plans ready` lists
  it. An `in progress` slice is resumed.
- With draft pull requests opted out, the pull request opens after the work
  is verified, and one follow-up push carries the summary and `merged in #N`.
  Nothing is handed off or merged before that push is green.
- Every merge report repeats the slice's "Changes for members", whatever the
  policy.
- Plan edits found after a merge go in a separate docs-only pull request that
  needs approval unless its whole diff fits a merge exception. A slice under
  a build reports them to its coordinator instead.
- Repo specifics (commands, fast checks, the merge command, opting out of
  draft pull requests) are read from the repo's `AGENTS.md`, never written
  into a skill.
- Slice delivery scenarios are `SD<n>`, in their own section of
  `tests/scenarios.md`. Their trials use a copy of the sample repo with a bare
  remote and a stand-in host command that records each call, as
  `tests/behavioral-regressions.md` describes. The stand-in is not shipped.

### Slice 7: Threads and the other provider

- **Status:** merged in #15
- **Merge:** after testing
- **Depends on:** Slice 5

Added `references/threads.md` (capabilities, titles, launching, messages,
completion notifications, the one-voice rule, settling, and the fallback order)
and `references/cross-provider-review.md` (the reachability check, the three
choices at planning start, the read-only review during a build, what a reviewer
may report, weighing, and the counts). Both provider files gained a "Thread
tools" and an "Other provider" table. `tests/scenarios.md` has a "Threads and
the other provider" section, and its trials are recorded in the PR.

Rules:

- Skills link to `references/threads.md` and
  `references/cross-provider-review.md` instead of restating them. Both name
  capabilities only. Tool and model names go in the provider files, under the
  keys `thread.rename`, `thread.launch`, `thread.send`, `thread.read`,
  `thread.list`, `thread.settle`, `other.provider`, `other.model`,
  `other.check`, and `other.reach`.
- `tests/test_package.py` requires both provider files to define exactly those
  keys (`THREAD_KEYS`, `OTHER_PROVIDER_KEYS`), and the "Capabilities" table in
  `threads.md` to list the same thread keys. A new capability updates all four
  places in one pull request.
- A skill checks reachability with `other.check` before asking either
  cross-provider question. When the check fails it asks nothing, proceeds as
  "none", and says so in one line. The exception: when the user asked for a
  cross-provider review by name, or a review they chose can no longer run in
  planning, it says the review cannot run and asks how to continue.
- The references say what a prompt, a message, and a reviewer's brief must
  carry. The skill that launches builds the rest: Slice 8 owns the planning
  steps, Slice 9 the slice prompt and the run report, and Slice 10 the review
  step during a build.
- Scenario ids in that section are prefixed `TH-` and `XP-`, so they do not
  collide with the lettered catalog.

### Slice 8: Planning in a repo with plans

- **Status:** merged in #16
- **Merge:** after testing
- **Depends on:** Slice 6, Slice 7

`waypoint-plan` now renames its thread `Plan: <subject>` and asks design
questions as multi-choice prompts in every repo. In a repo with a
`waypoint.json` it follows the new `skills/waypoint-plan/planning-with-plans.md`:
the cross-provider question, the check for work in flight, the plan on a
planning branch, one handoff question at a green plan PR, then merge, verify,
hand the pick to a build, and settle. Six scenarios, PL1 to PL6, ran as trials
on copies of the sample repo; the results are in the pull request.

Rules:

- The procedure for a repo with plans is written once, in
  `planning-with-plans.md`, which opens with the `waypoint.json` condition.
  `SKILL.md` holds one "With plans" paragraph that sends the agent there.
  Without the file, only the thread-title and multi-choice paragraphs differ
  from 1.x.
- A request to plan authorizes writing the plan and opening its pull request,
  with no separate approval (user, Dec 13, 2026). "Plan only" means nothing
  gets built: the plan PR still opens, and the handoff offers merging it or
  leaving it open, with no build choice. Brainstorm-only, explore-only,
  local-only, no-push, and no-PR limits stop before any push.
- The plan PR is the proposal: its new slices are `proposed`, and a `Merge`
  item is written only when the user gave that policy.
- With plans, `waypoint-plan` never hands a plan or a slice to
  `writing-plans` or an executor. The plan PR and the handoff question are
  the only road from planning to built code, and turning a slice into tasks
  belongs to whoever builds it.
- A plan PR merges only on the user's own answer to the handoff question, in
  the planning thread, for the head the question named. It is not a merge
  exception, and a changed head means asking again.
- The handoff's scope is the plans the plan PR adds or changes. "Every slice
  that would be ready" is each `proposed` or already authorized slice there
  with no gate and every dependency merged, and the question names them by
  reference, with a merge policy beside every slice the user can pick.
- Each picked slice is rechecked on a freshly fetched default branch, and in
  open pull requests and threads, immediately before every send or launch.
  Only a slice still as the user picked it is handed over.
- A build is running only when its coordinator's thread is alive. A slice
  `in progress`, a build branch, and an open pull request are leads, not a
  build.
- The planning thread never marks a slice `in progress`, creates a slice
  branch, or builds. The handoff carries the pick by reference, each slice's
  merge policy, the user's answer quoted with the planning thread's title and
  id, the plan's path, PR, and merge commit, and what is not authorized. It
  passes no cross-provider answer.
- A slice that an open pull request marks `in progress` or delivers is in
  progress, whatever the default branch says. Planning never edits the section
  of an in-progress slice, in any plan, and builds on it with `Depends on`.
- `planning-with-plans.md` names `waypoint-build` without a link, because the
  link check needs the file to exist. A later slice may link it.
- The multi-choice paragraph names "the harness's question prompt" as a
  capability with no provider key. Naming its tool adds a key to both
  provider files and `tests/test_package.py`.
- Planning scenarios are `PL<n>`, in their own section of
  `tests/scenarios.md`. Their trials add stand-ins for the thread tools, the
  other provider, and the user to the host stand-in, as
  `tests/behavioral-regressions.md` describes. The stand-ins are not shipped.

### Slice 9: The build skill

- **Status:** merged in #17
- **Merge:** after testing
- **Depends on:** Slice 6, Slice 7

Added `skills/waypoint-build/`, the build coordinator: it chooses slices,
records the pick in a status pull request, finds existing work, sets the merge
order, launches each slice as a thread, a subagent, or in sequence, checks and
merges each pull request, and finishes with a report. Repo specifics are read
from the repo's `AGENTS.md` at run time. Fourteen scenarios, BD1 to BD14, ran
as trials on copies of the sample repo; the results are in the pull request.

Rules:

- The skill applies only when the root holds a `waypoint.json`. Without it,
  the skill says so in one line and stops: no file, branch, or pull request.
- `skills/waypoint-build/SKILL.md` holds the coordinator's seven steps, and
  `skills/waypoint-build/references/slice-prompt.md` holds what a launch
  prompt carries. Both link the references and restate none of them.
- A build refuses a slice that is merged, `not kept`, superseded, gated, or
  that has a free-text dependency, and builds the rest of the pick.
- A pick may hold a slice together with the slices it depends on (the user's
  decision of Dec 13, 2026). A dependency is covered when it has merged or
  this run builds it. The status pull request marks the dependent slice with
  the others, and it launches only after everything it depends on has merged.
  A slice whose unmerged dependency is outside the run is refused, also when
  another build is building that dependency.
- Immediately before every launch the coordinator fetches and confirms that
  the slice is still `in progress`, ungated, and clear of dependencies.
  Immediately before every merge it reads the head, the checks on that head,
  and the merge policy again, and an `after testing` approval counts only for
  the head the question named.
- The status pull request never edits a slice that is already `in progress`.
  A policy change for such a slice is recorded by its owner in the slice's
  own next push.
- A slice is one members will see when members can see or use its result,
  with or without a "Changes for members" callout. That sorting decides the
  cross-provider question and whether a slice runs as a thread.
- The status pull request changes, for each picked slice, only `Status`, the
  `Merge` item, and one sentence, "Picked for a build by the user on <date>."
  The Finish pull request holds promoted rules, the plan's status, and resets
  of picked slices that were not built. A follow-up slice or an unconfirmed
  decision goes in a separate docs-only pull request that waits for approval.
- The coordinator merges, and it brings each slice to the user in the merge
  order: the checklist as text first, then one question. A launch prompt hands
  the merge to a slice only when the user asked for that in their own words
  and no unmerged slice is ahead of it, and only to a thread that can read
  the coordinator's. The prompt always says who merges, with one of the two
  sentences in `slice-prompt.md`, and both require passing checks on the
  current head. For an `after testing` slice that owns its merge, the
  coordinator still asks the user and sends the slice their answer with the
  approved head.
- The coordinator writes slice code only when neither a thread nor a subagent
  can be launched. An owner is replaced only on evidence that it has stopped
  or given up the branch: its run ended, it said so, or the user said so. For
  a failed check left unfixed, the coordinator sends one message and then
  asks the user.
- The skill names the question tool and pull request notifications as
  capabilities of the harness, with a fallback for each, and adds no provider
  key.
- The seams for Slice 10 are in step 1 (a pick that arrives while the build is
  running, and the cross-provider answer recorded with the pick), step 6 (real
  findings delivered before the user's testing), and the report in step 7,
  which stands alone and has a line for the review counts.
- Build scenarios are `BD<n>`, in their own section of `tests/scenarios.md`.
  Their trials use the stand-in that "Build trials" in
  `tests/behavioral-regressions.md` describes, which is not shipped.
- `EXPECTED_SKILLS` and `references/superpowers-parity.md` count 15 skills.
  The README still says 14 in three places, which Slice 12 updates.

### Slice 10: Additions, chaining, and review during a build

- **Status:** merged in #21
- **Merge:** after testing
- **Depends on:** Slice 8, Slice 9

`waypoint-build` now takes a pick that arrives while it runs through six
steps, sends its report to each thread that asked to hear when it finishes,
and, when the run's cross-provider answer is yes, has the other provider
review each slice members will see. A real finding reaches an unmerged slice
as a fix, and after the merge it becomes a `proposed` slice in a follow-ups
pull request that waits for the user. Five scenarios, BD15 to BD19, ran as
trials on copies of the sample repo; the results are in the pull request.

Rules:

- The detail lives in two pages under `skills/waypoint-build/references/`:
  `adding-slices.md` and `review-during-a-build.md`. `SKILL.md` links each at
  its seam and keeps seven steps. The shared references keep the rules, and
  these pages say when the coordinator does each thing.
- A new pick is only the user's own words in the coordinator's session, or a
  planning handoff checked as `threads.md` says. A slice thread, a reviewer,
  and a follow-up never add a slice. A pick that arrives after the report
  starts a new run.
- A slice whose reference does not resolve on the default branch cannot be
  added, because its plan's pull request has not merged. The coordinator never
  merges a plan pull request.
- Each pick has its own status pull request, one at a time on the
  coordinator's branch. While an earlier one is still open, the new pick is
  recorded and its status pull request waits. No slice launches before its own
  pick's status pull request has merged.
- The cross-provider answer belongs to the run. It is asked once. When no
  earlier pick held a slice members will see, the first pick that holds one
  asks it.
- A review that has not answered holds nothing: no launch, merge, question,
  or report. A real finding in hand is a fix the slice owes, and no head that
  lacks it merges.
- What decides a finding's path is whether the slice has merged when the
  finding can be delivered. After the merge, only a real finding that is still
  true on the default branch becomes a follow-up. It is never sent to the
  slice as a fix, and the run never builds it. A question for the user goes to
  the user first.
- The follow-ups pull request is a separate docs-only pull request on
  `<branchPrefix>plan-<plan>-follow-ups`. It merges only on the user's answer
  to a question that names its head, and any later push needs a new question.
- The report is never held for a review. Settling is: the coordinator does
  not settle while a review it started is running, a notification is held, or
  the follow-ups pull request waits for the user.
- A request to be notified is not a pick and changes nothing in the run. The
  report goes to each waiting thread once, after the coordinator has confirmed
  the merges, and the coordinator does not read that thread afterwards.
- These scenarios are BD15 to BD19, in their own section of
  `tests/scenarios.md`. Their trials add owners that report a draft and then a
  ready pull request, scripted arrivals between the two, and a defect that is
  really in the code, as `tests/behavioral-regressions.md` describes.

### Slice 11: Routing and the other skills

- **Status:** merged in #20
- **Merge:** after testing
- **Depends on:** Slice 8, Slice 9

`using-waypoint` gained a "With plans" paragraph whose rows send planning to
`waypoint-plan`, a request to build to `waypoint-build`, one owned slice to
slice delivery, and format questions to the plan format. `writing-plans` and
`executing-plans` now handle one slice for its owner, with the implementation
plan in the pull request's description, and the delivery checkpoint has a
`Slice / merge policy` line. Five scenarios, RT1 to RT5, ran as trials on
copies of the sample repo; the results are in the pull request.

Rules:

- A request to build slices goes to `waypoint-build`, even for one slice. A
  session enters slice delivery directly only for a slice it owns: a build
  launched it, or the user asked that session to deliver the slice itself,
  without a build.
- A launch prompt names only `using-waypoint` and `waypoint-complete`, so a
  slice's owner finds `writing-plans`, `executing-plans`, and the delivery
  checkpoint through the delivery row of the "With plans" table in
  `using-waypoint`. Keep those three links in that row.
- Only the slice branch's one Git owner turns a slice into tasks, one slice
  at a time ("One slice into private tasks" in `writing-plans`). A planning
  thread never does, and a build coordinator does only in its last fallback.
  The slice is the spec, and its `Status` is the approval: no task approval
  is asked.
- The task file is private, at the path `writing-plans` gives under the Git
  common directory, and is never committed. No task, step, or progress is
  written into a plan in `docs/plans/`.
- The implementation plan lives in the pull request's description: the
  approach, the files, and one line per task with its check, updated at each
  task boundary. A session that resumes a slice without the task file
  recovers its tasks from there ("Executing one slice" in `executing-plans`).
  With draft pull requests opted out, progress stays in the private file
  until the pull request opens.
- A request to execute a plan in `docs/plans/`, or several of its slices, is
  a build: `executing-plans` executes only the one slice its session owns.
- The checkpoint's `Slice / merge policy` line records the reference, the
  policy, where and when it was read, and who merges. It is a note, never
  authority: both are read again on a freshly fetched default branch on
  resume.
- In `using-waypoint`, `writing-plans`, `executing-plans`, and
  `delivery-checkpoint.md`, a paragraph that names `waypoint.json` starts
  with "**With plans", is a table row, or sits in a section that opens "This
  section applies only when". `unconditioned_plan_rules` in
  `tests/test_package.py` fails any other. It sees only paragraphs that name
  the file, so a plan rule that does not name it still needs a reader's
  check.
- `planning-with-plans.md` links `waypoint-build`, and a package test keeps
  the link.
- Routing scenarios are `RT<n>`, in their own section of
  `tests/scenarios.md`. Their trials tell the agent that it has read the
  entry skill and nothing else, as "Routing trials" in
  `tests/behavioral-regressions.md` describes, and RT4 and RT5 use a stand-in
  for the host and the coordinator, which is not shipped.

### Slice 12: Release-ready 2.0.0

- **Status:** merged in #22
- **Merge:** after testing
- **Depends on:** Slice 4, Slice 10, Slice 11

Both manifests and `package.json` report version `2.0.0`, the README is
rewritten around plans, slices, and builds, and `docs/adopting.md` is filled
in. At the user's request the slice also added a plugin icon, the MIT license,
and exact branch names with no `branchPrefix` key. Slices 13 to 15 follow
before 2.0.0 is tagged or published; the trial's record is in the pull
request.

Rules:

- The version lives in `.codex-plugin/plugin.json`,
  `.claude-plugin/plugin.json`, and `package.json`. Package tests hold the
  three equal and hold the README to that version and to the skill count, so
  change all of them together.
- `waypoint.json` has no `branchPrefix` key. The `REMOVED` map in
  `tools/plans/config.mjs` makes every `plans` command exit 2 for a removed
  key, with a message that says to remove it. Add a key there when one is
  retired, so an old file gets a reason and not "unknown key".
- Branches are named exactly `plan-<subject>`, `<plan>-<id>`, `build-<plan>`
  or `build-batch`, and `plan-<plan>-follow-ups`, with no prefix. A launcher
  passes the exact name to the host and never leaves the name to the host to
  get a prefix. "Branch names" in `references/plan-format.md` is the one
  place that states this; other files link to it.
- A branch that already exists stands, whatever it is called. Work is
  identified by the `Slice: <ref>` line of its pull request and by its
  thread's title, and a branch name is only a lead, so a search for existing
  work accepts a prefixed name.
- The `thread.launch` row of each provider file says how the host treats a
  passed branch name. Shared references name the capability only.
- `assets/icon.svg` is the icon's source. `assets/icon.png` is its 512 by 512
  raster, and the two glyph files are one-colour versions for Codex's
  composer. Regenerate the PNG whenever the SVG changes. A manifest gets only
  the icon and license fields its provider documents: package tests check the
  paths, sizes, and Codex's length limits.
- Waypoint is MIT licensed, copyright (c) 2026 Dylan Heyes: `LICENSE`, the
  `license` field of the three manifests, and the README's License section.
  `licenses/superpowers-MIT.txt` is the upstream notice and stays as it is.
- Nothing is published by a merge. `claude plugin validate .` warns that
  Claude's directory refuses a plugin with files in `bin/`, which the pinned
  command runs from, so a directory submission needs that settled first.
- The stand-in for the host and the harness that the trial used is not
  shipped. A trial runs on a copy of the sample repository, with each
  thread's launch message given to a fresh agent as its first input.

### Slice 13: Slice fields in the planning index

- **Status:** merged in #25
- **Merge:** after testing
- **Depends on:** Slice 12

The plan tools read a repository's extra slice fields from a "Slice fields"
section of `docs/plans.md`, and nothing in `tools/` reads `waypoint.json`.
`tools/plans/config.mjs` is removed. On the pilot's plans, with `Parity`
declared in the index, `check`, `status`, and `ready` match what Slice 2
recorded; the comparison is in the pull request.

Rules:

- Extra slice fields are declared only in the index, under a level-two
  heading written exactly `## Slice fields`: one list item per field,
  `- **Name**` or `- **Name:** ` then a pattern in one code span.
  "Slice fields" in `references/plan-format.md` is the one place that states
  the format.
- `sliceFields(indexText, path)` in `tools/plans/plan-status.mjs` reads the
  section and returns `{ fields, problems }`. `cli.run` passes `fields` to
  the checker and the queries as `options.fields` when its caller gives no
  options. `--json` output is unchanged.
- A mistake in the section is an index problem: `indexProblems` reports it as
  `docs/plans.md:<line>` with the expected format, `check` exits 1, and
  `status` and `ready` refuse to answer. A field whose pattern is wrong still
  counts as declared, so its slices are not reported too. A new mistake gets a
  reason in `declaredField` or `sliceFields`, a test in
  `tests/plan-config.test.mjs`, and a place in the reference's list.
- The tools read no settings file. A `waypoint.json` is ignored with no
  warning, whatever it holds, so exit code 2 means only a usage error or
  missing plan files. Slice 2's rules about `config.mjs` and Slice 12's
  `REMOVED` map no longer apply.
- A field may have any name a field list can write, including `__proto__`.
  Field maps are filled with `setKey`, never by plain assignment, and read
  with `Object.hasOwn`.
- A fenced block closes only at a fence of its opening fence's character, at
  least as long, with nothing after it. This holds for plans and the index.
- The reference's "Slice fields" and "Declared fields" blocks are tested by
  heading in `tests/plan-format.test.mjs`. The sample repo's own index
  declares no field: tests add the section to a copy.
- Left for Slice 14: both `waypoint.json` files, the sentences in the
  reference, the README, and `docs/adopting.md` that call the file the
  switch, and the tests that still name it (`plans-cli.test.mjs` and
  `sample-repo.test.mjs`, which show that the tools ignore it).

### Slice 14: One workflow, switched by the planning index

- **Status:** merged in #26
- **Merge:** after testing
- **Depends on:** Slice 12, Slice 13

Every skill and reference applies its plan rules when the repository has
`docs/plans.md` and the work is a slice, and both `waypoint.json` files are
deleted. `waypoint-plan` offers once to start a planning index, and
`waypoint-build` says one line and stops without one. At the user's request
the slice also removed every mention of Superpowers from the shipped files and
deleted the migration map. The trials of the changed and new scenarios are
recorded in the pull request.

Rules:

- The plan workflow applies when the repository has `docs/plans.md`, and on
  nothing else. "When the plan workflow applies" in
  `references/plan-format.md` is the one place that states this; skills name
  the file and link there.
- In each skill or reference, the first "With plans" paragraph and every
  paragraph that opens "This section applies only when" or "This page applies
  only when" names `docs/plans.md`. Later "With plans" paragraphs in the same
  file rely on the first. `plan_condition_problems` in
  `tests/test_package.py` checks this.
- Without the index a skill says only that the paragraph or section does not
  apply. Work that is not a slice is verified, pushed once, and then opened as
  a pull request, in every repository.
- No shipped file and no manifest names `waypoint.json`, 1.x, or Superpowers.
  `RETIRED_NAMES` in `tests/test_package.py` holds the patterns, built from
  pieces so that the test file passes its own check. Add a pattern there when
  something else is retired.
- `licenses/superpowers-MIT.txt` is the one notice that stays. Nothing links
  to it from a shipped file. Its first line names the files that still hold
  code adapted from Superpowers 6.3.0, and a package test fails when a named
  file is missing: change that line when one of those files is rewritten or
  removed.
- Only `waypoint-plan` offers to start an index: once in a thread, as one
  multi-choice question, for work that is architectural or that it decomposed
  into more than one pull request. It never offers for a spike or for bounded
  work, however many pull requests the bounded work takes.
- Before a skill first writes to a `docs/plans.md` that links no plan as
  `plans/<plan>.md`, and when `plans check` reports a problem in the index
  itself, it shows the user the file or the problem and asks whether it is
  the planning index. On no, it leaves the file alone and works as in a
  repository without one for the rest of the thread.
- Scenarios PL7 to PL12 cover the offer and the index that is not one. In a
  planning trial the stand-in user scripts four questions: the cross-provider
  question, the offer, whether a file is the planning index, and the handoff.
- Left for Slice 15: the README, which still links the deleted
  `references/superpowers-parity.md` and the notice and still describes
  `waypoint.json`; `docs/adopting.md`; and this plan's row in the index. The
  package test of the license no longer needs the README to link the notice.

### Slice 15: 2.0.0 without the gate

- **Status:** merged in #29
- **Merge:** after testing
- **Depends on:** Slice 14

The README and `docs/adopting.md` describe one workflow that the planning
index turns on, with no settings file, and the planning index row says so too.
At the user's request neither file mentions Superpowers any more. The version
stays `2.0.0`, nothing is tagged or published, and the full trial from a
planning request to a merged slice is recorded in the pull request.

Rules:

- Package tests hold every link, image, and anchor in the README and
  `docs/adopting.md` to a file and heading that exist
  (`test_readme_and_adoption_guide_links_resolve`). Renaming a heading in
  either file, or in a file they link, means updating the links in the same
  pull request.
- The README and the guide name neither the retired settings file nor
  Superpowers, and a package test fails either name. The README has one note
  for people coming from 1.x, in its opening table, and the test allows that
  one mention and no other.
- Adopting plans is three steps, numbered in the guide's headings: the index
  with a first plan, the repository's commands in `AGENTS.md`, and one CI step
  at a pinned commit. The README links the third by its anchor.
- "Where a new index gets the `plans` command" in `docs/adopting.md` is the
  one place that says a repository runs the tools from `octadecimal/waypoint`
  at a pinned commit until its own `AGENTS.md` names a command. No skill says
  this yet.
- `plans check` needs `docs/plans.md` and a `docs/plans/` folder: with an
  empty folder it passes, and with no folder or no index it exits 2. A
  checkout has no folder before the first plan, so the guide adds the CI step
  with the first plan.
- The README still requires the phrase "all 15 ... skills" three times and
  lists the skills by today's names in "The skills". Slice 16 changes the
  count and that table together with `EXPECTED_SKILLS`.
- `licenses/superpowers-MIT.txt` is still in the repository, with no link to
  it. Slice 17 deletes it.
- A trial's stand-in user must match a merge answer only to a question that
  names a full head SHA while a ready pull request is open. A looser match
  answered a design question with "Tested, merge." in this slice's trial.

### Slice 16: Skill names and merges

- **Status:** merged in #30
- **Merge:** after testing
- **Depends on:** Slice 15

Waypoint has 13 skills, named as the table in
[Skill names and rewritten code](#skill-names-and-rewritten-code) gives, and
the old names no longer work. `waypoint-tasks` carries out a task plan in
order or with fresh workers and review, and `waypoint-review` covers asking
for a review and acting on one. The helpers, the SessionStart hook, the
package tests, the scenarios, and the README follow the names. The trials of
the routing scenarios and of six new scenarios are recorded in the pull
request.

Rules:

- `EXPECTED_SKILLS` in `tests/test_package.py` holds the 13 names, and the
  README states the count three times. Change both together.
- No shipped file, manifest, or `.gitattributes` line holds an old skill name,
  `sdd_workspace`, or `.waypoint/sdd`. `OLD_SKILL_NAMES` in
  `tests/test_package.py` holds the patterns, built from pieces. There is no
  alias. "Skill names before 2.0" in the README is the one table of old and
  new names, and nothing else maps one to the other.
- A skill's title is its name in title case, such as `# Waypoint Start`, and
  the display name in its `agents/openai.yaml` matches. A default prompt
  names the skill as `$name`. `waypoint-start` has no default prompt, as the
  entry skill had none before.
- The SessionStart hook loads `skills/waypoint-start/SKILL.md`, and its test
  expects the heading `# Waypoint Start`.
- `skills/waypoint-tasks/SKILL.md` holds the rules for both ways, the choice,
  the first way, the handover, and "Executing one slice".
  `skills/waypoint-tasks/fresh-workers.md` holds the second way and links
  back for every shared rule. The three helper scripts and three prompts
  beside it belong to the second way only. A rule that both ways share goes
  in "Rules for both ways" and nowhere else.
- "Choose the way" in `waypoint-tasks` is the one place that chooses. Other
  skills hand the tasks over and do not restate it. A resumed plan continues
  in the way it was being run, and a plan that forbids commits runs in order
  and ends with its changes uncommitted.
- `skills/waypoint-review/SKILL.md` is one file with two parts, "Asking for a
  review" and "Acting on a review". Review that nobody asked for enters at
  the second part, and "How each severity is handled" there is the one
  statement of it. Link a part by its anchor.
- The task workspace helper is `task_workspace.py`, and it writes under
  `.waypoint/tasks/`. An existing `.waypoint/sdd/` workspace is not migrated.
- Scenarios TK1 to TK3 and RV1 to RV3 cover the two merged skills, with a
  stand-in that records each dispatch. A trial fixture holds only the defect
  its case is about, and its requirements determine the fix.
- For Slice 17: the six adapted files are `helper.js`, `server.cjs`,
  `start-server.cjs`, and `frame-template.html` in
  `skills/waypoint-plan/scripts/`,
  `skills/waypoint-plan/spec-document-reviewer-prompt.md`, and
  `skills/waypoint-author-skills/scripts/render_graphs.mjs`. Only the last
  path changed, and the first line of `licenses/superpowers-MIT.txt` names it.

### Slice 17: Rewritten code and no notice

- **Status:** merged in #33
- **Merge:** after testing
- **Depends on:** Slice 16

The six adapted files are new code, each written by a fresh worker from a
prose description of its behavior, and the mockup preview behaves as before.
`python tests/baseline_lines.py check` fails any tracked line of 30
characters or more whose hash is in `tests/baseline-line-hashes.txt`, the
`licenses/` folder is gone, and no tracked file outside `docs/plans/` names
Superpowers. The baseline is Superpowers 6.3.0 (commit
`b36e0829c6d0140e93cfef2ca599b1b07d4a7797`) and 7.1.0 (commit
`522986dabe61efd8bee711a6ffe30df679cf6195`), 23,105 hashes. The pull request
holds the six descriptions, every allowed line, and which agent did which
part.

Rules:

- The check runs in the `test` jobs and in the README's "Validate" section,
  and it fetches nothing. A line it reports is reworded where it stands. A
  file with three or more reported lines is written again by a fresh worker
  from a description, without the old file in the checkout.
- `ALLOWED_LINES` in `tests/baseline_lines.py` holds six exact lines, each
  with its reason, and a test caps the list at ten. The fourteen MIT
  sentences are allowed in `LICENSE` only. A test fails an allowed line that
  the baseline does not hold, so a stale entry cannot stay.
- A line is compared after its ends are trimmed and its runs of space are
  collapsed, for the allowed lists as for the hashes.
- The check reads text as UTF-8, or as UTF-16 when the file starts with that
  byte-order mark, and drops a leading mark. It reads a tracked file that is
  missing from the working tree from Git's index, so none is skipped.
- `python tests/baseline_lines.py write <clone> <commit> <commit>` writes the
  hash file. It needs two different full commit ids and a local clone, reads
  from Git's objects, and writes nothing when it refuses. No workflow file
  and no shipped file names the baseline project.
- `test_no_tracked_file_outside_the_plans_names_the_earlier_plugin` in
  `tests/test_package.py` fails the name in the path or text of any tracked
  file outside `docs/plans/`. Build the name from pieces in a test.
- The preview's names, flags, messages, and state files are the ones
  `visual-companion.md` and `tests/preview-companion.test.cjs` rely on.
  `frame-template.html` sets its colors with the CSS `light-dark()` function,
  which needs a browser released since mid-2024.
- `tests/preview-server-edges.test.cjs` and the renderer tests in
  `tests/test_quality_helpers.py` hold behaviors a review found missing from
  the first rewrite: a configured port is used as given and a port out of
  range fails the start, a screen written several times is reported once
  after the last write, a graph's name is a file name only when it is made of
  word characters, and a failed render exits 1. Two renderer tests need
  Graphviz or, off Windows, use a stand-in script.
- Five prompt pages lost the word "Template" from their titles, and the task
  plan's header is `# Implementation Plan: [Feature Name]`.

### Slice 18: The rename to Upshot

- **Status:** merged in #36
- **Merge:** after testing
- **Depends on:** Slice 17

The plugin, its package, its command, its 13 skills, and its icon are Upshot,
at version 2.0.0, with no alias for any old name, and the tree is right for
`octadecimal/upshot`. No tracked file or path holds the old name outside the
four exemptions, and a package test keeps it so. The pull request holds the
inventory, the directory pages that were read, the open items, the steps for
existing installs, and the checks that follow the repository rename.

Rules:

- `old_name_hits` in `tests/test_package.py` fails the old name, in any
  letter case, in the text or path of every tracked file. It exempts
  `docs/plans/`, the index row whose first cell links this plan, the text of
  the README section "Renamed in 2.0", and, in a file's text, this plan's
  name in six forms only: `waypoint-2.md`, `waypoint-2/<n>`, `waypoint-2-<n>`,
  `build-waypoint-2`, `plan-waypoint-2-follow-ups`, and `mockups/waypoint-2/`.
  The bare plan name is not exempt, and no path outside `docs/plans/` is
  exempt in any form. Build the old name from pieces in a test.
- "Renamed in 2.0" in the README is the one place outside the plans that
  says what the plugin was called, how to move an install, and which skill
  had which name. Link it by `#renamed-in-20` and repeat none of it. Its
  heading never holds the old name.
- `OLD_SKILL_NAME_PIECES` holds the 12 old skill and script names that do not
  contain the plugin's old name. The other check covers the rest.
- The command is `tools/upshot.mjs`, and `package.json` lists only `tools/`
  in `files`. There is no `bin/` folder, and a test fails one: claude.ai does
  not install a plugin that has it.
- The workflow's pinned command reads the repository from
  `${{ github.repository }}`. No workflow file names the repository.
- Every documented pinned command has the form
  `npx --yes github:octadecimal/upshot#<sha>`. `npx upshot` alone would run
  an unrelated package from the npm registry.
- A skill is `upshot-<word>`, titled `# Upshot <Word>`, called
  `upshot:upshot-<word>` in Claude Code and `$upshot-<word>` in Codex. The
  hook loads `skills/upshot-start/SKILL.md`.
- State lives in `.upshot/` and `<git-common-dir>/upshot/`, the preview's
  variables start `UPSHOT_PREVIEW_`, and its global is `window.upshotPreview`.
  Nothing reads or moves a folder with the old name.
- `assets/icon.svg` is the Rising U and the source of `assets/icon.png`,
  which is that file rendered at 512 by 512 with a transparent background.
  The two glyph files are the one-colour mark. Render the PNG again whenever
  the SVG changes.
- The Claude manifest sets `displayName` and `homepage`, and the Codex
  manifest sets `websiteURL` and `supportURL`. No manifest names a privacy
  policy or terms page, because none exists, and the Codex manifest declares
  no hook, app, or MCP server. `test_manifests_name_the_plugin_and_its_repository`
  holds all of it.
- `test_tracked_files_fit_the_directory_limits` holds Anthropic's limits and
  names `tests/baseline-line-hashes.txt` as the one file over 256 KiB, at
  323,470 bytes. Splitting it waits for the user's decision.
- "Package for a plugin directory" in the README says what the plugin runs
  and reaches. Keep it true when a hook, a script, or a server changes.
- Nobody creates a repository named `octadecimal/waypoint`: `AGENTS.md`
  holds the rule. This plan keeps its file name and its slice references.

### Slice 19: Works out of the box

- **Status:** merged in #37
- **Merge:** after testing
- **Depends on:** Slice 18

Every helper runs with only Node.js 24, Python 3.12, and Git, and
`python tests/out_of_box.py --strict` proves it in both `test` jobs before
`pip install`. The diagram renderer, its conventions file, and its tests are
deleted, and a skill's diagram is a Mermaid block. The README states the
requirements once, under "Requirements". The pull request holds the inventory
of helpers, the three failed proof runs, and the skill-authoring trial.

Rules:

- A file added under `skills/*/scripts/`, `scripts/`, or `tools/` is added to
  `HELPERS` in `tests/out_of_box.py`, with the step that runs it. The run and
  `tests/test_out_of_box.py` fail until it is. Listing is not enough: each
  step fails a Node.js helper that no process of that step loaded, a browser
  file whose text the running preview does not serve, and a Python helper
  with no call written for it.
- A helper imports only Python's standard library, or `node:` built-ins and
  relative files. It starts only itself, Git, or, in the two preview scripts,
  the system's browser opener. The check reads source, so write a started
  program as a list that begins `"git"` or `sys.executable` in Python, and
  load `node:child_process` by plain names in braces in JavaScript, with
  no `exec`, no `execSync`, and no `shell` option. No helper calls
  `os.system` or its relatives, `shutil.which`, or `executable=`.
  `find_test_polluter.py` alone may run a command, and only one built from
  its own arguments.
- The lowest versions are Node.js 24 and Python 3.12. They are stated in the
  README's "Requirements" section, `package.json`, both jobs of the workflow,
  and `LOWEST_NODE` and `LOWEST_PYTHON` in `tests/out_of_box.py`, and a
  package test fails when they differ. Every other document links
  `README.md#requirements` and states no version. PyYAML is named only under
  "Validate".
- The run uses `--strict` only in CI: exact lowest versions, and no Python
  package but pip. It stays before `pip install`. The Windows runner's Python
  comes with pipx, so a workflow step removes every package first.
- On Windows the narrow search path is the three installs' folders, and
  `ALLOWED_WINDOWS` in `tests/out_of_box.py` names each program they may
  hold. A program a runner adds there fails the run until it is named.
  When Python starts a program, Windows also searches its system folders
  whatever the search path holds, so there the source check is what stops a
  Python helper from starting a system program.
- The Windows runner's `py` launcher starts another Python install, so the
  run skips it. `python3` and `python` are run on both systems.
- No tracked file outside `docs/plans/` names Graphviz, in any letter case,
  or holds a `dot` fenced block: `diagram_program_hits` in
  `tests/test_package.py` fails both. Build the name from pieces in a test.
- A skill's diagram is a `mermaid` block with the shapes in the "Diagrams"
  section of the skill-authoring guidance, with no theme, style, or click
  line. Nothing in the plugin draws a diagram.
- A skill writes a Python command with `python3` and says to use `python3`,
  `python`, or `py -3`, whichever starts Python 3.12 or later.
- The `test` jobs set `fail-fast: false`, so each system reports its own
  result.

### Slice 20: A README a newcomer can follow

- **Status:** merged in #40
- **Merge:** after testing
- **Depends on:** Slice 19

The README is an overview of 298 lines in the approved order, with a flow
diagram in a light and a dark file. Every section that left it is whole in
`docs/workflow.md`, `docs/install.md`, `docs/contributing.md`,
`docs/renamed-in-2.0.md`, or the adoption guide, and package tests hold each
section's home, the README's length, and the links of every page directly
under `docs/`. The pull request holds the content check's counts, the reworded
blocks, the one block with no home, and the three failed runs.

Rules:

- The README is at most 300 lines: `README_LINE_LIMIT` in
  `tests/test_package.py`. A section that needs more room moves to a page
  under `docs/`, or the number is raised in a reviewed pull request.
- `README_SECTION_HOMES` holds every heading of the earlier README beside the
  file and the heading that now hold that section. A pull request that renames
  or removes a home changes the table too, and the README links every page
  that is a home.
- The README never holds the plugin's earlier name. `docs/renamed-in-2.0.md`
  is the one file outside the plans that does: the whole file is the fourth
  exemption of `old_name_hits`, and it is the one page that may name the
  earlier major version, once. Link the file and repeat none of it.
- The README states the version and the skill count once, as "Version 2.0.0
  has 13 skills". It and `docs/install.md` state only the current ones.
- "Requirements" stays in the README as the one statement of the
  requirements. A page under `docs/` links `../README.md#requirements`. Other
  files link `#plans-slices-and-builds` and `#requirements`, so those two
  headings keep their names.
- The checks to run are under "Validate" in `docs/contributing.md`, which
  `AGENTS.md` points to. PyYAML is named only there.
- The diagram is `assets/how-it-works-light.svg` and
  `assets/how-it-works-dark.svg`, alike but for color, with no script, style,
  or reference. The README shows them in a `<picture>` element, and the
  numbered list under it says the same in words. Change the two files and the
  list together.
- "What it runs on your machine" in the README and "Package for a plugin
  directory" in `docs/install.md` both say what the plugin runs. Keep both
  true when a hook, a script, or a server changes.
- A short form in the README says no more than the text it shortens. The
  merge step links the merge exceptions, and the second opinion says only
  what `references/cross-provider-review.md` says.
- `test_readme_and_adoption_guide_links_resolve` checks every link, anchor
  included, in the README and in each Markdown page directly under `docs/`.

### Slice 21: Ready for the plugin directories

- **Status:** merged in #43
- **Merge:** after testing
- **Depends on:** Slice 20

The repository holds `PRIVACY.md` and `TERMS.md`, the Codex manifest links
both on `main`, and the README links both in 298 lines. `docs/install.md` has
one packaging part for each directory, with one command that builds a ZIP for
OpenAI's directory without the hook, its test, and `.claude-plugin/`. A
package test builds that ZIP and checks what it holds, and the source check
fails a helper that reaches a network. Nothing was done for Claude's directory
(Decision 44), and no skill, reference, hook, or helper changed. The pull
request holds the pages that were read, the three failed runs, how the hosts
were confirmed, and the steps that are the user's.

Rules:

- `PRIVACY.md` says what the plugin runs, writes, and reaches, and answers the
  five points of OpenAI's guideline 4.1 by name. A pull request that changes a
  hook, a helper, a server, or what a skill reaches changes that page and its
  "Last changed" date, with "What it runs on your machine" in the README and
  "Package for a plugin directory" in `docs/install.md`.
- The hosts `PRIVACY.md` names come from a run of each command, not from
  memory. The pinned command reaches `codeload.github.com`, and npm itself
  reaches `registry.npmjs.org`. Run the command again before changing them.
- `TERMS.md` links `LICENSE` and copies none of its sentences: the baseline
  check allows those in `LICENSE` only.
- The Codex manifest sets `interface.privacyPolicyURL` and
  `interface.termsOfServiceURL` to the two pages under `/blob/main/`. The
  Claude manifest names neither and has no `network` key.
  `test_manifests_name_the_plugin_and_its_repository` holds both, and
  `test_each_page_a_manifest_links_is_tracked_at_the_root` holds the files.
- `PRIVACY.md` says when a preview starts, where its key is kept, and which
  files in the session folder last, each as the code has it. The preview's
  one control the skills document is an instruction not to open a browser.
- The ZIP for OpenAI's directory is built by the one line of
  `docs/install.md` that starts `git archive`, which the package test reads
  and runs. It is named `upshot-codex-<version>.zip` and leaves out the three
  paths in `CODEX_ZIP_LEFT_OUT`. A new file that only Claude Code uses goes in
  that command and that constant together, or the test fails.
- `codex_zip_problems` fails a ZIP that holds anything of the Claude package,
  a `hooks` folder, a hook, app, or MCP file, or a root `plugin.json`; whose
  Codex manifest is missing, declares one of those, or names a skill folder or
  an icon the ZIP lacks; whose Markdown links a path left out; that lacks
  `PRIVACY.md`, `TERMS.md`, `LICENSE`, or `README.md`; or whose file list is
  not the tracked files without the three paths.
- No ZIP is tracked: `.gitignore` lists `*.zip`, and the limits test fails
  one.
- No helper loads an HTTPS or socket module, and none names `fetch`,
  `WebSocket`, or `getBuiltinModule`. `HELPERS` in
  `tests/out_of_box.py` states the only allowances: `http_requests` is the
  exact number of `http.request` calls a file that loads `node:http` makes,
  0 for the preview server and 1 for its launcher, and `page_socket` allows
  the browser helper one WebSocket to the page's own address.
- The launcher sends its status and stop requests, each with the session's
  key, to the host in the session's `state/server-info`, with a wildcard
  address read as loopback, and to `127.0.0.1` when the record names none. It
  does not check the record or what answers there.
  `tests/preview-server-edges.test.cjs` holds that, and `PRIVACY.md` says it.
  Refusing a record would be a change to the helper.
- `overview_pages()` holds `PRIVACY.md` and `TERMS.md`, so the link check and
  the retired-name check cover them.
- The tag, the release, the trial upload, and the submission to OpenAI are
  the user's own steps, and everything for Claude's directory waits
  (Decision 44).

### Slice 22: The preview launcher refuses a record it did not write

- **Status:** merged in #54
- **Merge:** after testing
- **Depends on:** Slice 21

`start-server.cjs` checks the session's server record before every request.
It reads the address a preview was told to bind, and the link host it was told
to use, only from its own `--host` and `--url-host`, or from
`UPSHOT_PREVIEW_HOST` and `UPSHOT_PREVIEW_URL_HOST`. `status` and `stop`
already parsed both flags and now use them. A record whose host, or whose
link's host, is neither loopback nor one of those is refused by `start`,
`status`, and `stop` alike, with nothing sent and no browser opened. The
Codex review of the draft found that the link was sent to the browser opener
unchecked, and that path is covered too. A second review, of the ready head,
found four gaps, closed before the merge: the request went to the record's
text rather than the host checked, an empty flag fell back to the
environment, a record value that is not text broke the refusal, and one test
could reach another machine on a launcher without the check. `PRIVACY.md`, `docs/contributing.md`,
and `visual-companion.md` say so. The pull request holds the proposal, the
failing runs before the change, and the smoke runs of a preview on the
default address, on `127.0.0.2`, on `::1`, and on a non-loopback `--host`.

Rules:

- The launcher sends a preview's key only when the record's host, after a
  missing host is read as `127.0.0.1` and a wildcard as its loopback
  address, is loopback (`localhost`, `127.0.0.0/8`, or `::1`) or the address
  it was told to bind, and the record's link names loopback, that address, or
  the link host it was told to use. A host is only letters, digits, `.`,
  `_`, `-`, and `:`, with optional brackets, and anything else, such as a
  path, a port, or credentials, is refused. Hosts are compared in their
  canonical URL form, so `[::1]` and `127.1` count, and the request goes to
  that canonical form, never to the record's text.
- The told addresses come only from the invocation: `--host`, else
  `UPSHOT_PREVIEW_HOST`, and `--url-host`, else `UPSHOT_PREVIEW_URL_HOST`.
  Never from the record, or from any other file in the session folder. A
  flag that is given replaces its variable even when empty, as it does for
  the server the launcher starts, and an empty value tells no address.
- The check is `checkRecord` in `requestServer`, before its one
  `http.request` call, so every request passes it. `runningServer` rethrows
  the refusal instead of reading it as not running.
- A refusal prints one line, `{"status":"refused","session_dir","record",
  "field","host","error"}`, and exits 1. `field` is `host` or `url`, and the
  message names the record and gives the flag to pass. `host` is always
  text: a record value that is not text is written as JSON, so a refusal
  never fails on what the record holds. `start` takes no lock
  and starts no server, and a refused `stop` says that the preview keeps
  running until the process that started it ends or it is idle for its
  timeout.
- Tests that name a host off the machine stub `http.request` and the
  browser opener, so none contacts another machine, also on a launcher
  without the check.

### Slice 23: CI evidence with a merge queue

- **Status:** merged in #55
- **Merge:** after testing
- **Depends on:** Slice 21

`references/ci-completion.md` now says which of several runs on one head
counts, when a skipped required check counts as passed (Decision 67), and how
to merge through a merge queue: reading the queue's state, "queued is not
merged", and what to do when the queue removes a pull request. The two skills
link those sections, `docs/adopting.md` adds the aggregate check and the merge
queue to what `AGENTS.md` says, and `tests/scenarios.md` adds CE1 to CE10.
Scenario C already agreed with Decision 67 and is unchanged. Fixes issues #46
to #49.

Rules:

- The rules for runs, skips, and merge queues live only in
  `references/ci-completion.md`, under "Which run counts", "Skipped required
  checks", and "Merging through a merge queue". Skills and docs link those
  anchors and restate nothing.
- The run that counts for a check is the newest run, at its latest attempt,
  of the workflow and event that produce it on the head. Ties on `createdAt`
  go to the higher `databaseId`. `gh run list --commit` takes the full SHA
  and needs a `--limit` above its default of 20.
- A cancelled run counts for nothing only when a newer run of the same
  workflow and event replaced it and finished. Otherwise it is not a pass.
- A skipped required job counts as passed only behind the aggregate check
  that `AGENTS.md` names, passed in the run that counts, or when its `if:`
  plainly matches the change, with the reason recorded. A required check
  with no run is missing, not skipped.
- In a repository with a merge queue, only `state: MERGED`, with the merge
  commit on the base branch, is a merge. The state is read with the GraphQL
  query in the reference, because `gh pr view --json` has no queue field.
- A removal is read from the current state first, then from the timeline's
  last `RemovedFromMergeQueueEvent` and its `reason`. The same head is queued
  again at most once without a change, and any removal after that goes to
  the user with the evidence.

## Considered and set aside

- **Config only in `AGENTS.md`, with `Parity` built into the parser.** It adds
  no file, but leaves one project's field in Waypoint's code.
- **A launcher file each repo commits**, which downloads and verifies the
  tools. It works offline after first use, but Waypoint would own download,
  cache, and integrity code. It is the fallback if Slice 4 fails.
- **A GitHub Action for CI and the installed plugin locally.** The two
  versions could differ, and package scripts cannot find the plugin.
- **The build coordinator committing for subagent slices.** It keeps the 1.x
  rule, but fills the coordinator's context and differs from the pilot.
- **Keeping the tools in TypeScript.** Waypoint would need a toolchain for
  about 500 lines.
- **Not built, because the pilot does not use them:** the `show` query, a
  layered index, size and unsummarized-slice warnings, a migration or scaffold
  command, configurable paths or states, a draft-PR config key, a fresh
  coordinator for each wave, and CI workflow templates.

- **Keeping an optional `waypoint.json` for slice fields only** (Dec 13,
  2026). It would leave a file whose presence once meant a version, for one
  setting that sits better beside the plans it governs.
- **The plan workflow in every repository**, with the first plan creating the
  index. Small repositories and small work would get plan pull requests they
  do not need.
- **A draft pull request at the first commit for all work.** One delivery
  flow, but more pushes and CI runs for ordinary work (Decision 18).
- **Folding the removal into Slice 12.** One pull request would change the
  tools, most skills, the tests, the README, the icon, and the version
  (Decision 20).

- **Names with no prefix**, such as `plan` and `review` (Dec 14, 2026).
  They read well in Claude Code, which adds the plugin's name, but in Codex
  a bare `$review` can clash with another plugin's skill (Decision 21).
- **Folding the renames into Slice 14, or the rewrite into Slice 16.** Each
  pull request would be larger to review, and the mockup preview could not
  be tested by itself (Decision 23).
- **Keeping one notice and the adapted code.** It was the earlier decision,
  and it leaves a license file and about 100 adapted lines (Decision 24).
- **Fetching Superpowers when the check runs.** It would compare against
  each new release, but a required check would depend on the network, and a
  workflow file would have to name the project.
- **Aliases for the old skill names.** They would keep old instructions
  working, and keep the old names in every list of skills.

- **The new skill names in Slice 16, or the whole rename there** (Dec 14,
  2026). One rename fewer, but Slice 16 was already being built, and it
  would ship skills named Upshot inside a plugin still called Waypoint
  (Decision 27).
- **`upshot:plan`, with no prefix.** It reads better in Claude Code and can
  clash in Codex, as before (Decision 28).
- **A domain for the homepage.** It is the user's own purchase and can be
  added later without a slice (Decision 29).
- **Renaming this plan's file to match.** Every merged slice's pull request
  names `waypoint-2/<id>`, and so do the branches and thread titles of this
  build. The plan is nearly complete and is left as it is.
- **Renaming the repository before Slice 18 merges.** The redirect would
  keep the old tree working, but the repository would carry the new name
  while it held a plugin called Waypoint, and it could not be undone
  cleanly if the slice stalled.
- **A stub plugin or aliases under the old name.** Nothing was ever
  released under it, so there is no one to carry over.
- **Moving old state folders to the new names.** A thread that is partway
  through its work would lose its place, and the folders are disposable.
- **Keeping the command in `bin/`.** It keeps the path that Slice 1 chose,
  and it keeps Upshot out of claude.ai, which Decision 30 rules out.

- **Drawing diagrams in the mockup preview with a bundled renderer**
  (Dec 14, 2026). The plugin would draw a diagram itself, offline. It
  brings back a third-party notice and a file of more than 1 MB, for
  diagrams that no skill holds. It stays the alternative if the user
  prefers it at the handoff.
- **A layout engine written for the plugin.** No notice, but new code to
  place boxes and arrows, for the same absent diagrams.
- **Keeping Graphviz and offering to install it.** It is a third thing to
  install, which Decision 32 rules out.
- **Node.js only, with the Python helpers ported.** The user accepted
  Python as a requirement (Decision 32), so the port buys nothing.
- **Putting this in Slice 17 or Slice 18.** Slice 17 was ready for testing,
  and Slice 18 is already one large pull request (Decision 33).
- **A container for the proof.** An image with only Node.js and Python
  would show the same on Ubuntu, but hosted Windows runners cannot run one,
  and the claim covers both systems.
- **A separate CI job for the proof.** Its result would not be a required
  check unless branch protection changed, and a fifth check would not match
  what `AGENTS.md` describes.
- **One page, with the reference folded in `<details>` blocks.** Nothing
  would move, but the page would stay about 700 lines, and a directory
  page that does not draw `<details>` would show all of it (Decision 35).
- **A README of about 100 lines**, with how it works and the skill table in
  `docs/` too. A reviewer would have to click through to learn what the
  plugin does (Decision 35).
- **"Renamed in 2.0" kept in the README**, last or folded. No rule would
  change, but the old name would stay on the page a directory's reviewers
  read (Decision 36).
- **The diagram as a Mermaid block.** It needs no image file, but outside
  GitHub a reader sees its source (Decision 37). Slice 19's choice of
  Mermaid is for diagrams in skills, which are read on GitHub.
- **Install first, before how it works.** The user chose to explain first
  (Decision 34).
- **A copy of the old README kept as a test fixture**, so the content
  check could run for good. It would hold the old name outside the
  exemptions, and it would check a file that no longer changes.

- **Folding the directory work into Slice 20, or shipping it in a 2.0.1**
  (Dec 14, 2026). Slice 20 was already being built, and a 2.0.1 would tag
  a 2.0.0 that OpenAI's directory refuses (Decision 41).
- **Policy and terms that the user writes**, with placeholder files until
  then. The user chose the plain statement that nothing is collected
  (Decision 42).
- **Leaving the hook out with `export-ignore` in `.gitattributes`.** One
  plain `git archive` would then build the Codex ZIP, but GitHub's own
  archives honor the attribute too, and Claude's directory reads the
  repository "as GitHub archives it". It would lose the Claude manifest.
- **A script that builds the ZIP.** A file under `tools/` or `scripts/`
  is a helper under Slice 19's rules and would ship to every member, for
  a step only the publisher takes.
- **A ZIP of only the manifest, the skills, the references, and the
  assets.** Smaller, but a skill and a reference link files outside those
  folders.
- **A root `plugin.json` in the ZIP**, the layout OpenAI prefers for new
  packages. It is a third manifest, and the existing one is still
  supported.
- **Policy and terms URLs that name the tag.** The listing would show the
  text as released, and a correction would need a release.
- **Splitting the hash file in two.** It removes one of two known holds
  and changes Slice 17's check, and a reviewer reads the submission
  either way (Decision 43).
- **Moving the plugin into a subfolder now**, with the icon, the hook,
  and the flagged wording changed for Claude's portal. It is the portal's
  own advice, and it is spent work if Anthropic declines the verification
  request (Decision 44).
- **Linking the two pages and declaring `network.hosts` in the Claude
  manifest.** Both are for Claude's listing, which waits (Decision 44).
- **Removing `requirements-test.txt` by parsing front matter without
  PyYAML.** The tests would need nothing installed, but the slice would
  rewrite test code for a flag that no page says the file draws.

## Risks

- **A repository that already has a `docs/plans.md` of another kind** now
  counts as one with plans. `plans check` does not always fail on it, so a
  skill asks before it first writes to an index that links no plan. Slice 14
  has a scenario for it.
- **2.0.0 tagged after Slice 12 and before Slice 15** would ship the switch.
  Decision 19 forbids the tag until Slice 15 merges, and a tag always needs
  the user's own authorization.
- **Slices 13 to 15 are written against Slice 12 as its pull request stood on
  Dec 13, 2026.** Whoever builds them reads the merged Slice 12 first.

- **A thread keeps the skill names it loaded.** After Slice 16 merges and
  the installed plugin is updated, a launch prompt names the new skills, and
  before that it names the old ones. Whoever launches a thread checks which
  version is installed and names the skills that version has.
- **A merged skill could lose a rule.** Slice 16's pull request lists each
  section of the four source skills beside where it went, and the new
  scenarios cover both ways of running tasks and both parts of a review.
- **The rewritten preview could behave differently.** Its tests are kept and
  must pass unchanged in what they assert, and the user retests it by hand
  before Slice 17 merges.
- **A worker could reproduce a line it has seen before.** The check runs on
  the rewritten files, so a reproduced line fails the pull request.
- **Slices 16 and 17 are written against `main` as it stood before Slices 14
  and 15 merged.** Whoever builds them reads both merged slices first.

- **Between the merge and the repository rename, the README's links and
  badge are broken.** The window is as short as the user's answer, nothing
  is released in it, and the workflow does not depend on the name.
- **A pin on the old repository name may stop working.** None exists
  outside this repository, the check after the rename records what npm
  does, and nobody creates a repository with the old name.
- **`npx upshot`, with no `github:` prefix, would run an unrelated package
  from the npm registry.** The package is never published there, and every
  documented command gives the full `github:octadecimal/upshot#<sha>` form.
- **A running thread keeps the names it loaded.** After Slice 18 merges,
  this build's own threads still hold `waypoint-*` skills and the old
  command. They read the command from a freshly fetched `AGENTS.md`, and a
  launch prompt names the skills the installed version has.
- **Slice 18 is written before Slices 16 and 17 have merged.** It names
  kinds of name, not files, and whoever builds it takes a fresh inventory
  first.
- **A directory's rules can change before the submission.** The slice meets
  them as documented on the day it is built, and the name and the rules are
  checked again just before submitting.

- **A narrow search path is not a clean machine.** A helper could reach a
  program by its full path, or read a file that only a runner has. The
  package test that reads what each helper starts covers the first, and the
  inventory in Slice 19's pull request is read by a person.
- **Slice 19 deletes a file that Slice 17 rewrote.** The renderer's rewrite
  is spent work of about 90 lines. Slice 17 is not changed for it, because
  it was ready for the user's testing when Slice 19 was decided.
- **Slice 19 is written before Slices 17 and 18 have merged.** It names
  kinds of file, not paths, and whoever builds it takes a fresh inventory
  first.
- **Slice 19's pull request may be the first workflow run in the renamed
  repository**, or the last in the old one, since it does not wait for the
  rename. Slice 18's checks after the rename expect the first run of the
  build's Finish pull request. Whichever pull request runs first serves.
- **Only the lowest versions are tested.** A later Node.js or Python could
  drop something a helper uses. The helpers use only long-standing parts of
  each standard library.
- **Mermaid's syntax is not checked.** No parser ships, so a broken block
  is caught when someone looks at it on GitHub, in the pull request that
  adds it.

- **Slice 20 is written before Slice 19 has merged.** Slice 19 changes the
  README's requirements and the lines that name Graphviz. Whoever builds
  Slice 20 reads merged `main` first and places every heading it finds.
- **A moved section could be reworded on the way.** The content check
  compares block by block, and the pull request lists every block that
  differs.
- **A link from outside to an old README anchor** lands at the top of the
  page, not at the section. Nothing is released yet, only the user's own
  notes can hold such a link, and the six anchors that stay are listed in
  Slice 20.
- **The diagram's text is small on a phone.** GitHub opens an image when
  it is tapped, and the numbered list under it says the same.
- **The diagram could drift from the six steps.** It is two files to keep
  in step with the list. The user's test before the merge compares them,
  and a later change to the steps changes all three in one pull request.
- **A directory may show the README without GitHub's rendering.** The
  README uses only what it uses today, plus one `<picture>` element, whose
  fallback is an ordinary image.

- **Stale installed guidance.** A thread keeps the skills it loaded. Stage 2 of
  the bootstrap confirms the loaded version before it starts.
- **Authority drift.** The merge exceptions will be stated in several skills.
  Slice 6 puts them in `ci-completion.md` once, and the others link to it.
- **A slice PR's own `merged in #N` line** is true only after it merges.
  Skills read plan state from a freshly fetched default branch.
- **`npx` from a Git commit** needs the network on a cold cache. Slice 4 tests
  it before anything depends on it.
- **Branch protection on `main`** was added on Dec 13, 2026, after this plan
  merged. It requires only the two `test` checks, so merge on green still
  relies on the agent observing every check, as `AGENTS.md` says.

- **A directory's own validation can refuse what no local check sees.**
  OpenAI's pages do not say how a hook is detected or whether the scan
  reads files outside the skills, and Claude's portal refused a tree that
  `claude plugin validate` passes. The tag waits for Slice 21, and the
  user can upload a draft built from merged `main` before it.
- **2.0.0 is tagged in a layout that Claude's directory refuses.** If the
  verification is granted, the work for that directory may move files and
  so change install paths in a later release. The user chose to wait
  (Decision 44).
- **A privacy policy can go stale.** A later change to a hook, a helper,
  or what a skill reaches could make it untrue. The source check fails a
  helper that reaches a network, and the rule in `docs/contributing.md`
  ties the page to what it describes.
- **The manifest URLs do not answer until Slice 21 merges**, and they
  would break if the repository were renamed or the files moved. A test
  holds that each file is tracked at the root, and the build coordinator
  opens both URLs after the merge.
- **Slice 21 is written before Slice 20 has merged.** It names Slice 20's
  places as that slice's design names them, and whoever builds it takes a
  fresh read of merged `main` first.
- **A directory's rules can change before the submission**, as before.
  The slice reads the pages again when it is built, and the user checks
  them once more just before submitting.
