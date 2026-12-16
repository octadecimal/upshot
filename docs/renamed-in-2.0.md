# Renamed in 2.0

**Coming from 1.x.** The plugin has a new name, every skill has a new name,
and two pairs of skills are now one skill each. This page lists the names and
the steps for moving an install, and the old names no longer work. Nothing
else needs migrating. You will notice that `upshot-plan` asks design questions
as multi-choice prompts, names its thread `Plan: <subject>` when the harness
allows, and offers once to start a planning index for architectural or
multi-slice work.

Upshot was called Waypoint until 2.0.0, its first release. The rename covers
the repository, the plugin id, the skills, the command, the environment
variables, and the state folders. Nothing was ever released under the old
names, so there is no alias and no redirect: the old plugin id, the old skill
names, and the old command stop working.

| Kind | Before | In 2.0 |
| --- | --- | --- |
| Repository | `octadecimal/waypoint` | `octadecimal/upshot` |
| Plugin id in Claude Code | `waypoint@waypoint` | `upshot@upshot` |
| Plugin id in a personal Codex marketplace | `waypoint@personal` | `upshot@personal` |
| Skill in Claude Code | `waypoint:<name>` | `upshot:<name>` |
| Command | `waypoint plans check`, `bin/waypoint.mjs` | `upshot plans check`, `tools/upshot.mjs` |
| Pinned command | `github:octadecimal/waypoint#<sha>` | `github:octadecimal/upshot#<sha>` |
| Environment variables | `WAYPOINT_…` | `UPSHOT_…` |
| Task workspaces | `.waypoint/sdd/`, later `.waypoint/tasks/` | `.upshot/tasks/` |
| Checkpoints | `<git-common-dir>/waypoint/` | `<git-common-dir>/upshot/` |
| Suggested checkout | `~/plugins/waypoint` | `~/plugins/upshot` |

## Move an install

An installed copy cannot update across the rename, because the new marketplace
holds no plugin with the old name. Remove the old plugin and add the new one.
First stop any running mockup preview, and let a thread that is partway
through a task plan finish with the skills it loaded.

Follow the steps in this order. Claude Code and Codex often load one local
checkout, so nothing is added from it until it has moved and holds the new
revision.

**1. Remove the old plugin from both.**

```text
claude plugin uninstall waypoint@waypoint
claude plugin marketplace remove waypoint
codex plugin remove waypoint@personal
```

Codex also lists a plugin from the repository's Claude marketplace file when
that marketplace was added to it. If `codex plugin list` shows
`waypoint@waypoint`, remove that plugin and its marketplace as well.

**2. Move and update the local checkout.** Move it from `~/plugins/waypoint`
to `~/plugins/upshot`: with `git worktree move` when it is a linked worktree,
or by renaming the folder of a plain clone. Set its `origin` to
`https://github.com/octadecimal/upshot.git`, fetch, and check out the revision
to load. Then, in `~/.agents/plugins/marketplace.json`, the personal
marketplace from [Install locally in Codex](install.md#install-locally-in-codex), change
the entry to `"name": "upshot"` with the path `./plugins/upshot`.

**3. Add the new plugin to both.**

```text
claude plugin marketplace add ~/plugins/upshot
claude plugin install upshot@upshot
codex plugin add upshot@personal
```

Claude Code needs no checkout: `claude plugin marketplace add
octadecimal/upshot` takes the marketplace from GitHub, and step 2 is then for
Codex alone.

Then, in both:

1. Change your personal instructions, and any repository's `AGENTS.md` that
   names a skill, to the new names. The entry skill is `upshot:upshot-start`,
   as [Personal instructions](../README.md#make-it-your-default) shows. Codex has no
   session hook, so it starts from those instructions alone.
2. Change a pinned command to name `octadecimal/upshot`, and a variable that
   starts `WAYPOINT_` to start `UPSHOT_`.
3. Start a new thread and verify the skills against the
   [current installation guide](install.md#existing-installations-and-artifacts).

State is not migrated. Nothing reads, moves, or deletes a `.waypoint/` folder
or a checkpoint under `<git-common-dir>/waypoint/`. They ignore themselves in
Git, so delete them whenever no thread uses them.

## Skill names

The rename merged two pairs of skills, leaving 13. The init and update skills
were added later.

| Before 2.0 | In 2.0 |
| --- | --- |
| `using-waypoint` | `upshot-start` |
| `waypoint-plan` | `upshot-plan` |
| `waypoint-build` | `upshot-build` |
| `waypoint-complete` | `upshot-deliver` |
| `writing-plans` | `upshot-task-plan` |
| `executing-plans` and `subagent-driven-development` | `upshot-tasks` |
| `dispatching-parallel-agents` | `upshot-parallel` |
| `systematic-debugging` | `upshot-debug` |
| `test-driven-development` | `upshot-tdd` |
| `requesting-code-review` and `receiving-code-review` | `upshot-review` |
| `using-git-worktrees` | `upshot-worktrees` |
| `verification-before-completion` | `upshot-verify` |
| `writing-skills` | `upshot-author-skills` |
