# Plan format

This is the format for plans that a repository keeps as Markdown files and
builds slice by slice. Skills link here instead of restating it. It describes
what the files look like and what each part means, not how to plan or build.

The plan tools read this format: `upshot plans check` validates it, and
`upshot plans status`, `upshot plans ready` and
[`upshot plans stale`](#stale-slices-and-warnings) query it. The source of truth
for syntax is `app/server/plan-tools/plan-status.ts`. The
[installed import](../tools/plans/plan-status.mjs) loads the built parser.

## Words

- **Plan:** one Markdown file in `docs/plans/` about one scope of work.
- **Slice:** one section of a plan. A pull request may deliver several slices
  under the [shared delivery rules](ci-completion.md#shared-slice-pull-requests).
- **Reference:** a slice's stable name, `<plan>/<id>`, such as `search/2`.
- **Members:** the people who use what the repository ships. For a library,
  they are its users; for a plugin, the people who install it.
- **Contributors:** the people and agents who work on the repository itself.
  A change only contributors see, such as a refactor or a test fix, has no
  effect on members.

## Files

The paths are fixed. Nothing configures them.

| Path | Holds |
| --- | --- |
| `docs/plans.md` | The planning index: one table row per plan, and the repository's extra [slice fields](#slice-fields) when it has any |
| `docs/plans/<plan>.md` | One plan. Only files directly in `docs/plans/` are plans |
| `docs/plans/mockups/<plan>/<slice-id>.html` | A mockup the user approved for one slice |

A plan's file name is its name in references. Use lowercase letters, digits,
and hyphens, starting with a letter or digit, such as `search.md` or
`billing-v2.md`. Other names still pass `check`, but `<plan>/<id>` references
to them are not recognized.

One plan is one file. A plan never becomes a folder, and a slice never gets
its own file.

The check ignores everything inside fenced code blocks, in plans and in the
index. A block ends at a fence of the same character as its opening fence, at
least as long, with nothing after it, so a fence with an info string inside a
block does not end it.

## When the plan workflow applies

A repository keeps plans when it has `docs/plans.md`. That file's presence is
the only condition: no settings file turns the workflow on or off, and
Markdown plans kept somewhere else do not count, even when they look like
this format. Skills check for the file once, at the start of their work.

- **With `docs/plans.md`:** a request to plan ends in a plan pull request,
  and a request to build goes to the build skill, whether or not a slice
  exists yet. The slice delivery rules apply to work that is a slice.
- **Without it:** a skill skips every paragraph marked "With plans" and every
  section that opens with this condition, and follows the rest of its text.
  An explicit adoption request or accepted offer begins
  [first-plan setup](project-setup.md) in the planning branch. The repository
  enables the workflow when the new index lands.
- **Work that is not a slice** is delivered the same way in every repository:
  verified locally, pushed once, and then opened as a pull request. Only a
  slice opens a draft pull request at its first commit.

**A `docs/plans.md` that may not be an index.** The tools cannot tell an
unrelated file from an index: `check` passes on any `docs/plans.md` while
`docs/plans/` holds no plan. So a skill asks before it trusts the file in two
cases: before it first writes to a `docs/plans.md` that links no plan as
`plans/<plan>.md`, and when `check` reports a problem in the index itself. It
shows the user the file, or the problem, and asks one question: whether this
file is the planning index. Until the user says yes, it writes nothing to the
file and treats nothing in it as a plan. On no, it leaves the file as it is
and works as in a repository without `docs/plans.md`, for the rest of that
thread.

## A plan

A plan starts with a level-one heading, its title. Within the 10 lines after
the title comes the plan's status line, alone on its line:

```markdown
# Search

**Status:** active

Proposed on Dec 1, 2026. Slices 1 and 2 are authorized.
```

The line is exactly `**Status:** <state>`, with nothing after the state, not
even a period. Any explanation goes in its own paragraph after a blank line.

| Plan state | Meaning |
| --- | --- |
| `proposed` | Written for review. Nothing in it is approved |
| `active` | Accepted. Some slices are authorized, being built, or still to come |
| `complete` | Every slice is merged, not kept, or superseded |
| `superseded` | Replaced. A `Replaced by` header line, or the paragraph after the header, links the replacement |

A plan's status describes the whole plan and changes rarely. Slice status
lives only in each slice's field list. A plan holds no table with a `Status`
column; `check` fails one.

When the index declares [areas](#areas), every plan needs an
`**Area:** <name>` line immediately after Status. Use the name of the area
that holds the plan's index row. The check fails if a plan omits Area.
When the plan follows an existing plan, add Follows on the next line. Link
a file directly in `docs/plans/` by its file name.
A predecessor can belong to another area. Leave Follows out for a plan
that starts a chain. Keep a blank line after these fields.

Without declared areas, both fields are optional and the check ignores
them. In a registry Follows is optional, and the check verifies that the
row and Area agree, each Follows names an existing plan, and the links
form no cycle. A Follows link expresses lineage and creates no slice
dependency.

```markdown
**Status:** active
**Area:** Search
**Follows:** [Earlier search plan](search.md)
```

Three more header lines are optional. Each goes with the other header lines
under Status, after Area and Follows, and at most once. `check` fails an Area
or Follows line that comes after one of them. Each states something
about the plan that nothing else in it can show.

| Line | On | Says | `check` fails it when |
| --- | --- | --- | --- |
| `**Replaced by:** <links>` | A `superseded` plan | What took its place | A link has no label or names no other plan and no slice of one, anything but links is listed, or the work leads back to this plan |
| `**Retired:** <reason>` | A `complete` plan | Its result was removed, with no successor | The reason is empty |
| `**Affects:** <areas>` | Any plan | The [areas](#areas) it reaches, separated by commas | A name is empty or not under the index's `## Areas`, or the index declares none |

A `Replaced by` or `Retired` line on a plan in another state fails too. A
`superseded` plan without `Replaced by` still passes. The work leads back when
what a line names leads back to this plan or one of its slices: through other
`Replaced by` lines, through the replaced slices it names, and through the
replaced slices of a plan that is superseded or had nothing built from it. `Area`
is where a plan belongs; `Affects` is how far it reaches. Below the first
level-two heading, a line that starts this way is ordinary text.

```markdown
**Status:** superseded
**Area:** Search
**Replaced by:** [Search index](search-index.md)
**Affects:** Search, Accounts
```

The check reads the header and the slices. These sections are the
usual shape, in this order, and the [template](#template) has them all:

- An opening paragraph: where the plan came from and what is authorized.
- A link to the planning index.
- `**Goal**`: what members or contributors can do when the plan is complete.
- `## Why`: the problem, with evidence.
- `## Decisions`: a numbered list of decisions the user confirmed, each with
  its date. Slices cite them by number instead of restating them. A replaced
  decision stays, marked with what replaced it. There is no separate "As
  built" section: rules stay in each slice's summary, and plan-wide ones are
  promoted here (see [Promote](#promote)). Recipes, such as how to add a
  feature, belong in the repository's engineering or architecture docs.
- `## Slices`: the slices, in order.
- `## Considered and set aside` and `## Risks`, when the plan has any.

## Slices

### Heading and id

A slice is a level-two or level-three heading followed by a field list. The
heading starts with `Slice <id>`, then usually a colon and a short name:

```markdown
### Slice 2: Search box
```

The id is a number with an optional lowercase letter (`2`, `2a`), or a capital
letter with an optional lowercase letter (`A`). A heading of the form `<n>.`,
such as `### 2. Search box`, also works. Ids are unique within a plan.

Any level-two or level-three heading whose first non-blank line is a
`- **Status:**` item is a slice, and `check` fails it when it has no valid id.
A heading that starts with `Slice <id>` or `<n>.` but has no field list also
fails, so other headings in a plan are not numbered that way.

### Field list

The first non-blank line under the heading starts the field list. Each item
is `- **<Name>:** <value>` on its own line:

```markdown
- **Status:** authorized on Dec 2, 2026
- **Merge:** on green
- **Depends on:** Slice 1, search/3
- **Gates:** the shortcut key is chosen
```

- `Status` comes first and is required. The other fields are optional and
  may come in any order: `Merge`, `Depends on`, `Gates`,
  [`Risk` and `Touches`](#risk-and-touches), and any field that the planning
  index declares.
- Each field appears at most once, and no value is empty.
- A long value may wrap onto indented continuation lines.
- Any other line in the list fails `check`, including a list item that is not
  a field.
- The list ends at the first blank line. Prose directly under the last item,
  without a blank line, fails `check`.
- A bullet list must not follow the field list directly, because Markdown
  would render the two as one list. Put a lead-in sentence between them, such
  as "The slice covers:".

### Slice states

The `Status` value is one of these, with nothing after it, not even a period:

| State | Meaning |
| --- | --- |
| `proposed` | Written down, not approved. Not permission to implement |
| `authorized on <Mon D, YYYY>` | The user approved building it, such as `authorized on Dec 2, 2026`. Not started |
| `in progress` | Being built. The queries also show it for an `authorized on` slice whose branch is pushed |
| `merged in #N` | The pull request that delivered it, such as `merged in #41`. Several are written `#41 and #43` or `#41, #43, and #47` |
| `not kept` | Dropped. The section says why in a line or two |
| `superseded by <link>` | Replaced by the linked slice or plan. Any non-empty text passes `check`, but a link is expected |

The date uses a three-letter English month: `Jan`, `Feb`, `Mar`, `Apr`,
`May`, `Jun`, `Jul`, `Aug`, `Sep`, `Oct`, `Nov`, or `Dec`.

Implementation is authorized only for a slice whose state is `authorized on
<date>` or `in progress`. A
[plan pull request writes the first](ci-completion.md#what-a-merged-plan-authorizes),
which becomes true when it merges.

`merged in #N` names the pull request that delivered the slice. A build's
Finish pull request or the slice's own pull request writes it, as
[the summary of a merged slice](ci-completion.md#the-summary-of-a-merged-slice)
says. Read slice states from a freshly fetched default branch.

The queries take `in progress` from a fetched `origin` branch `<plan>-<id>`,
prefixed or not. A branch grants nothing: a `proposed` slice stays `proposed`.
They cannot see pull requests, so a skill also treats an open pull request for the
slice as work in progress.

### Merge

`Merge` is the slice's merge policy:

- `on green`: the pull request merges once its required checks pass on its current
  head.
- `after testing`: it waits for the user's testing and explicit approval.

No other value passes `check`, and without a `Merge` item merging waits for the
user's testing. What the user says with the plan's approval or later
[wins](ci-completion.md#the-merge-policy). A session writing a plan follows
[what a plan proposes](#what-a-plan-proposes).

#### What a plan proposes

A plan proposes the item for each slice it adds or changes, and merging the plan
confirms it:

- `on green`, except in the two cases below.
- `after testing` for the last slice members see in each area of the plan. An
  area here is one part of what members use that the plan changes, such as a
  screen or a command, not the index's [areas](#areas).
- `after testing` for every slice with a [`Risk`](#risk-and-touches). An absent
  `Risk` means unknown, so the planner judges the slice and says so.

An item in an older plan keeps its meaning.

### Depends on

`Depends on` lists what must merge or happen before the slice can start.
Items are separated by commas or by "and": `Slice 1, Slice 2, and search/3`
is three items. Commas inside a Markdown link's text do not split it. Each
item is one of:

| Item | Example | Done when | `check` fails it when |
| --- | --- | --- | --- |
| A slice in this plan | `Slice 2` | That slice is `merged in #N` | The plan has no slice with that id |
| A slice in another plan | `billing/4` | That slice is merged | The plan file exists but has no such slice |
| A link to a slice | See below | The slice whose heading anchor matches is merged | The link names a file that is not a plan in `docs/plans/` |
| Free text | `the hosting move to the new region` | Never. A person confirms it and removes the item | Never |

A link to a slice in the same plan uses only the anchor. A link to another
plan uses that plan's file name, with no folder:

```markdown
- **Depends on:** [Slice 2](#slice-2-search-box), [Slice 4](billing.md#slice-4-invoices)
```

The anchor is the heading in lowercase, with only letters, digits, spaces,
hyphens, and underscores kept, and spaces turned into hyphens.

A reference to a plan file that does not exist is not reported. It is never
done, so the slice waits on it. Check the plan's name.

Because "and" separates items, free text containing "and" becomes two items.
Both wait, so the result is the same, but the status output shows them apart.

A cross-plan dependency can hold work back until another build finishes:
depend on that build's unmerged slices by reference.

### Gates

`Gates` names something that must happen before work starts and that no
dependency expresses, such as a mockup review, a decision, or a separate
authorization. Its value is free text. While a slice has a `Gates` item, it
is never ready. Remove the item, in a reviewed pull request, once the gate
has passed.

### Risk and Touches

Two optional fields say where a slice can go wrong and which files it changes:

```markdown
- **Risk:** security, migration
- **Touches:** `src/search/**`, `tests/search.test.ts`
```

- `Risk` lists one or more of `security`, `data`, `migration`, `concurrency`
  and `shared protocol`. A build
  [reviews a slice by it](../skills/upshot-build/references/review-during-a-build.md#how-much-review).
  An absent `Risk` means unknown, never "no risk": the build coordinator
  judges the slice.
- `Touches` lists [path patterns](build-command.md#path-patterns). Put each in
  a code span, so Markdown does not read `**` as bold. An absent `Touches`
  means unknown, never "no overlap". [`build plan`](build-command.md) orders
  slices by it unless the coordinator's record names paths for the slice.

`upshot plans touches <plan>/<id>... [--base <ref>]` prints a `warning:` for
each changed file outside the `Touches` of the named slices, committed or not,
with both paths of a rename. `base` is the local default branch unless given,
and each slice's own plan file and mockups are always expected. It exits 0
whatever it finds. When a named slice has no `Touches`, it says nothing was
checked. `--json` gives `checked`, `missing`, `changed` and `outside`.

A repository that already [declares](#declared-fields) a field named `Risk`
or `Touches` keeps its own meaning. The built-in field is then absent, and no
command acts on the project's value. A command older than these fields fails
a plan that uses one, so move the repository's pinned command first.

### Ready

`upshot plans ready` lists the slices that can start now: state
`authorized on <date>`, no `Gates` item, and every `Depends on` item done.
`ready --all` also lists the authorized slices that wait, with the reasons.
A slice `in progress` is already started, so `ready` does not list it.

### Delivery history

`plans status` and `plans ready` use the locally available default-branch
history, and the pushed branches of `origin`. A commit claims delivery for a slice authorized before the commit
reached the default branch. Put `Slice: <plan>/<id>` in a message paragraph
made up entirely of `Name: value` lines, outside code fences. A
`Slice-part: <plan>/<id>` line records a partial delivery and preserves the
state in the plan. The query reports a Git-only full claim as `merged, unconfirmed`.
After a full delivery, a later revert of any part of that delivery holds the slice.
Before relying on it, confirm on the host that the commit came from a merged
pull request for that slice's branch. Then pass
`--merged <plan>/<id>@<full merge commit>` to `plans status`, `plans ready` or
`build plan`, once for each such slice. The query counts it as `merged` only
when that commit is the delivery history shows last and nothing reverted it.
Any other value is an error.

A final state in the plan takes precedence until a later Git revert of the
delivery. A `reverted` slice and its dependents wait for the plan to record
what follows. Git's revert references and GitHub's `Reverts owner/repo#N` for
this repository identify the undone delivery. A normal Git revert makes no
claim, and a combined commit's copied trailers do not claim fresh delivery.
A shallow clone, unavailable
history or checkout missing the latest default-branch change to a plan leaves
the file's state visible as unconfirmed and prevents new starts from that
plan. `plans check` needs only the files.

In query JSON, `source` is `file`, `git` or `unconfirmed`. `deliveries` gives
the default-branch commit for each claim, its pull request number or
`"unknown"`, its committer time, and any revert commit. Partial deliveries
include `partial: true`. `firstChangedAt` and `lastChangedAt` are the committer
times of changes to the regular plan file on the default branch, or `null`
when unavailable. A Git-detected rename carries the plan's history forward.

### Stale slices and warnings

`upshot plans stale` lists slices that are likely forgotten:

- a `proposed` slice in a plan whose file has not changed on the default
  branch for 14 days, by the dates of [delivery history](#delivery-history);
- a merged slice whose section has no `Rules:` list, so
  [its summary](#the-summary-a-slice-writes) was never written. This includes
  a delivery that only Git records.

It skips superseded plans. A plan with unknown or unconfirmed history lists
nothing and is named as not checked. The command changes nothing and exits 0
whatever it lists; broken plans exit 1. `--json` gives `slices`, each with its
`reason` (`unchanged` or `no summary`), and `unchecked`.

Where the index declares [areas](#areas), `plans check` also prints `warning:`
lines, which never change its exit code. It warns when an area has more than
two plans with open slices (`proposed`, `authorized` or `in progress`), and
when every slice of a plan is merged, not kept or superseded and the plan is
neither `complete` nor `superseded`. Close or supersede the slices nobody will build, or set the
plan's state, in a reviewed pull request.

### Declared fields

A repository can add its own slice fields by declaring them in its planning
index (see [Slice fields](#slice-fields)). A declared field is written like
the others, and its value is a list split the same way as `Depends on`. When
the field has a pattern, every item must match it:

```markdown
- **Tier:** T1, T2
```

A field that is neither built in nor declared fails `check`, with a message
that names the field. Upshot's own format has no field that only one
project uses.

### The slice's text

Below the field list, after a blank line, comes the slice's text. Until the
slice is built, it usually holds, in this order:

- `Mockup:` with a link to the approved mockup, when there is one.
- `**Outcome**`: the result of this one pull request.
- `**Changes for members**`: only when the slice changes something members
  already see. It says what they will notice. The slice's pull request states
  it at the top of its description, and the merge report repeats it, even
  when the slice merges on green.
- A lead-in such as "The slice covers:" and a list of scope and behavior,
  citing decisions by number.
- `**Verify**`: the checks that prove the outcome.

None of these headings is checked. They are what readers and skills expect.

## References

Every slice has a reference: the plan's file name without `.md`, a slash, and
the slice id, such as `search/2` for `### Slice 2` in `docs/plans/search.md`.
Use the reference to name a slice anywhere outside its plan:

- in messages and prompts
- in a pull request's description, as `Slice: search/2`
- in branch names, as `<plan>-<id>`, such as `search-2` (see
  [branch names](#branch-names))
- in `Depends on` items in other plans
- in queries: `upshot plans status search/2` shows one slice

### Never renumber

A reference must keep pointing at the same slice, so:

- Slices are never renumbered and ids are never reused.
- A new slice takes the next unused number. A slice that belongs between two
  others takes a letter suffix, such as `2a` between `2` and `3`.
- A dropped slice stays, marked `not kept`. A replaced slice stays, marked
  `superseded by` a link to its replacement.

## Branch names

A branch that a skill creates is named for what it is for:

| Branch | Name | Example |
| --- | --- | --- |
| Planning | `plan-<subject>`, the subject in lowercase words joined by hyphens | `plan-search` |
| One slice | `<plan>-<id>` | `search-2` |
| A build coordinator's own pull requests | `build-<plan>`, or `build-batch` when the pick spans several plans | `build-search` |
| Follow-ups that a build found | `plan-<plan>-follow-ups` | `plan-search-follow-ups` |

The names carry no prefix, and nothing adds one: not a skill, and not a
setting in the repository. A prefix such as a person's initials is a personal
setting, and other contributors do not share it, so no file in the
repository holds one. A skill that creates a branch uses the exact name, and a launcher
passes the exact name to the host, as
[launching a thread](threads.md#launching-a-thread) says. This holds in every
host, including one that puts the user's prefix on the branches it names
itself.

**A branch that already exists stands.** A session whose worktree is already
on a branch that its launcher or the host made for it uses that branch,
whatever it is called. It does not rename it or create a second branch beside
it. It brings that branch up to the freshly fetched default branch before its
first commit.

A session adopts a branch only on evidence that the branch was made for this
session's work:

- its launch prompt names the branch;
- the host's record of this thread says the host created the branch with the
  thread's worktree; or
- the branch holds the open pull request for this work, the one whose
  description includes this slice in its leading `Slice: <ref>` lines.

Being on a branch is not evidence. A branch that only happens to sit at the
default branch's commit may be one the user made for other work, and each
branch has one Git owner. With none of the three, the session creates the
branch the table names, from the freshly fetched default branch, and leaves
the other branch as it found it. When the worktree holds changes that are not
its own, it asks the user before it switches.

So a branch's name is a strong lead, not an identifier. A slice's work is
identified by its `Slice: <ref>` entry in the leading lines of its pull
request's description, and by its verified thread record and exact reference. Follow old
and new slice titles, known ids, and branch or pull request leads. A thread id
identifies the same owner after its title changes. Hold a slice while a possible
owner remains unresolved. Look for a branch by the plan and id in its name, with or without a prefix before them: a branch made before this
rule, or named by a host, can carry one.

## The summary a slice writes

When a slice ships, the text below its field list is replaced with:

- one to three sentences on what shipped, and
- the lead-in `Rules:` and a list of the rules later work relies on.

The heading and the field list stay, so links into the slice still work. The
`Status` item says `merged in #N`. The implementation plan and reasoning live
in the pull request's description, and the specification in Git history.
[The summary of a merged slice](ci-completion.md#the-summary-of-a-merged-slice)
says who writes it into the plan, and when.

```markdown
### Slice 1: Title index

- **Status:** merged in #41
- **Merge:** on green

Added a title index that the server rebuilds on every save, and a test that
fails when a page is missing from it.

Rules:

- Read titles through the index, never from the pages table.
- A new page type adds itself to the index in the same pull request.
```

### Promote

A rule in a summary that applies to the whole plan or beyond it, or a
decision the user confirmed while the slice was built, is flagged in the pull
request's description under a heading named "Promote". It lists each such
rule, or says "None". The summary still holds the rule.

A slice's pull request does not edit the plan's Decisions section, because
other slices share it. After a build's slices merge, one pull request moves
the flagged rules into the plan's Decisions section, or into the
repository's engineering docs when they apply beyond the plan.

## Mockups

A mockup the user approved is saved as
`docs/plans/mockups/<plan>/<slice-id>.html`, such as
`docs/plans/mockups/search/2.html`. The slice links it from a `Mockup:` line,
with a path relative to the plan: `mockups/search/2.html`. Whoever writes the
slice's summary into the plan drops the link and deletes the file. Git history
keeps it.

## The planning index

`docs/plans.md` is the one entry point. Agents read it first, then only the
plans the task needs. It only routes: it carries no status, and changes only
when a plan is added, renamed, or removed, when its area or reading guidance
changes, or when an area or [slice field](#slice-fields) is declared.

```markdown
# Planning index

Read this index first, then only the plans the task needs and their
dependencies. This index only routes: it carries no status.

| Document | Read when |
| --- | --- |
| [Search](plans/search.md) | Working on finding pages by title or text |
```

Every plan file has exactly one table row that links it as
`plans/<plan>.md`, and every such link names a file that exists. A link in
the "Read when" column to a plan already linked in another row counts as a
second row and fails `check`.

### Areas

An index can declare an ordered registry under a heading written exactly
`## Areas`. List the area names as `- <name>` in priority order, then
place each area's rows under a level-two heading with that name. Use a
unique name. The headings `Areas` and `Slice fields` are reserved.

```markdown
## Areas

- Search

## Search

| Document | Read when |
| --- | --- |
| [Search](plans/search.md) | Working on finding pages by title or text |
```

Keep the plan in its area's table when it closes. Update the heading and
the plan's Area together if it moves. An index without Areas may still
group its rows under headings.

### Projects in one repository

A repository that holds several products can list them under a heading written
exactly `## Projects`, beside `## Areas`. Each name is a declared area, and a
plan belongs to the project that its `Area` line names. An area that is not
listed is still only an area. The list order is the order in the Dashboard.

```markdown
## Areas

- Beacon
- Shared

## Projects

- **Beacon:** `apps/beacon`
- **Shared**
```

The folder is optional. It says only where T3 Code has that project and
decides nothing about plans. It is relative to the repository's top, uses `/`,
and names one folder.

The section is read only when the index declares areas, none of them is named
`Projects`, and at least one of its list items starts with a bold name.
Otherwise the heading keeps whatever meaning it has. `check` then reports, with
its line, a name that is not a declared area or is listed twice, the name
`Not in a project`, a second section, a list item of another form, more than one
folder, and a folder that is absolute, has `\`, `:` or a part that is empty, `.`
or `..`, or is the same as another project's or inside it. Folders that differ
only in case are the same. With any of these the Dashboard reads no list, and
the repository looks as without one.

The Dashboard reads the list and each plan's project from the default branch as
last fetched, so an edit counts once it is merged and fetched. A plan that is
not there yet takes the `Area` of its first version. No project is ever guessed:
what names none is not in a project.

## Keeping plans small

Plans stay one file each. Two habits keep them small:

- **Summarize.** Each merged slice's text becomes its summary.
- **Split by scope.** A plan with many active slices is really several plans.
  Put new work of a different scope in a new plan with its own index row,
  rather than growing an existing one. A plan still over about 600 lines
  after its merged slices are summarized is a sign to split it.

A slice that moves to another plan gets an id there. Mark the old section
`superseded by` a link to the new one.

Plans whose state is `complete` or `superseded` are left as they are, apart
from a `Replaced by` or `Retired` line that later work calls for.

## Slice fields

A repository whose slices need a field of their own declares it in
`docs/plans.md`, under a level-two heading written exactly `## Slice fields`.
The section holds a list with one item per field, written like a slice's own
field list:

```markdown
## Slice fields

- **Tier:** `^T\d+$`
- **Area**
```

- `- **<Name>**` declares a field whose items may be anything.
- `- **<Name>:** ` followed by a pattern in a code span declares a field
  whose every item must match the pattern.

A pattern is a regular expression, compiled with no flags. Anchor it with `^`
and `$` to match whole items. It is written as it is, with no extra
escaping, and it is one code span with nothing after it. A pattern that holds
a backtick goes in a code span with two backticks on each side and a space
inside each, which Markdown drops. Any text that compiles is a pattern. A
field name
cannot be empty, start or end with a space, contain `*` or `:`, or repeat
`Status`, `Merge`, `Depends on` or `Gates`, and each name is declared once.
Declaring `Risk` or `Touches` [replaces the built-in field](#risk-and-touches).

The section may sit anywhere in the index, once, and ends at the next
heading. Prose around the list is allowed, but every list item in the section
must declare a field. An index without the section declares no fields. A list
is used, not a table, because a pattern may hold `|`.

[Declared fields](#declared-fields) shows how a slice uses one.
`status --json` and `ready --json` report them under `fields`, such as
`"fields": { "Tier": ["T1", "T2"] }`.

A mistake in the section is a `check` problem like any other in the index:
it is reported as `docs/plans.md:<line>` and `check` exits 1, and `status`
and `ready` answer only once it is fixed. The mistakes are a heading at
another level or in other capitals, a second section, a list item that does
not declare a field, an unusable or built-in name, a name declared twice,
text after a name that has no colon, a colon with no pattern, a pattern that
is not one code span, and a pattern that is not a valid regular expression. A
field whose pattern is wrong still counts as declared, so only the index is
reported, not every slice that uses the field.

Nothing else declares a field. The tools read no settings file: a plan that
uses a field fails `check` until the index declares it.

Commands, which checks are fast, and other project rules stay as prose in the
repository's `AGENTS.md`.

## Template

Copy the first block into `docs/plans/<plan>.md` and add the second block as a
row in `docs/plans.md`. Replace each `<...>` placeholder. Where a placeholder
lists choices separated by `|`, keep one. Leave out any field, line, or
section the plan does not need, but keep `Status` first. Repeat the slice
section for each slice, numbering from 1.

```markdown
# <Plan title>

**Status:** proposed
**Area:** <Declared area>
**Follows:** [<Previous plan title>](<previous-plan>.md)

<One or two sentences: where the plan came from and which slices are authorized. No per-slice detail.>

[Planning index](../plans.md)

**Goal** <What members or contributors can do when the plan is complete.>

## Why

<The problem, with evidence: measurements, findings, or requests.>

## Decisions

1. <A decision the user confirmed, with its date. Slices cite decisions by number.>

## Slices

### Slice 1: <Short name>

- **Status:** proposed
- **Merge:** <on green | after testing>
- **Depends on:** <Slice ids in this plan, references to other plans, or a condition>
- **Gates:** <What must happen before work starts, such as a mockup review>
- **Risk:** <security | data | migration | concurrency | shared protocol>
- **Touches:** `src/<plan>/**`

Mockup: [<Short name>](mockups/<plan>/1.html)

**Outcome** <The result of this one pull request.>

**Changes for members** <Only when something members already see changes: what they will notice.>

The slice covers:

- <Scope and behavior. Cite decisions by number instead of restating them.>

**Verify** <The checks that prove the outcome.>

## Considered and set aside

- <An option not taken, and why.>

## Risks

- <A risk, and how the plan handles it.>
```

```markdown
| [<Plan title>](plans/<plan>.md) | <When to read this plan> |
```

## Example

A small plan with a slice in every state. With the index row shown in
[The planning index](#the-planning-index), it passes `upshot plans check`.

```markdown
# Search

**Status:** active

Proposed on Dec 1, 2026. Slices 1 to 2a were authorized on Dec 2, 2026.

[Planning index](../plans.md)

**Goal** Members find any page by typing part of its title or text.

## Decisions

1. Search runs on the server, not in the browser (user, Dec 1, 2026).

## Slices

### Slice 1: Title index

- **Status:** merged in #41
- **Merge:** on green

Added a title index that the server rebuilds on every save.

Rules:

- Read titles through the index, never from the pages table.

### Slice 2: Search box

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1

Mockup: [Search box](mockups/search/2.html)

**Outcome** A search box in the header lists matching pages as members type.

**Changes for members** The header shows a search box where the page menu
was. The menu moves to the account menu.

The slice covers:

- Matching titles through the index (Decision 1).
- Keyboard selection of results.

**Verify** Typing part of a title lists the page, and Enter opens it.

### Slice 2a: Shortcut key

- **Status:** authorized on Dec 2, 2026
- **Merge:** on green
- **Depends on:** Slice 2 and accounts/4
- **Gates:** the shortcut key is chosen

**Outcome** A shortcut key moves focus to the search box.

### Slice 3: Search in page text

- **Status:** proposed
- **Depends on:** Slice 1, the move to the new search host

**Outcome** Results include pages whose text matches, not only their title.

### Slice 4: Fuzzy matching

- **Status:** not kept

Dropped on Dec 5, 2026: exact matching was enough in testing.

### Slice 5: Search history

- **Status:** superseded by [Slice 2a](#slice-2a-shortcut-key)

Replaced by the shortcut key, which testers preferred.
```
