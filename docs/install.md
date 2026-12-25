# Install guide

The [README](../README.md#install) has the short path. This page has the full
steps for each harness, what to do with an existing install, and how the
plugin is packaged for a plugin directory.

| Harness | Start at |
| --- | --- |
| Claude Code | [Install in Claude Code](#install-in-claude-code) |
| Codex | [Install locally in Codex](#install-locally-in-codex) |
| Antigravity CLI | [Install locally in Antigravity](#install-locally-in-antigravity) |

First check the [requirements](../README.md#requirements). All three harnesses
share 16 skills, with the model mapping in
[Model routing](workflow.md#model-routing). Claude Code and Codex setup includes
[personal instructions](#personal-instructions).

## Install in Claude Code

The plugin id is `upshot@upshot` (marketplace `upshot`, defined in
`.claude-plugin/marketplace.json`). Add the marketplace from a local clone or from
GitHub, then install:

```text
claude plugin marketplace add <path-or-octadecimal/upshot>
claude plugin install upshot@upshot
```

Start a fresh session and verify all 16 `upshot:` skills appear, including
`upshot:upshot-brainstorm`. Then add the
[personal instruction text](#personal-instructions) to `~/.claude/CLAUDE.md`,
preserving any existing content.

The Claude plugin declares two Node scripts in `scripts/`: an always-on
SessionStart hook that loads `upshot-start` at session start, and an opt-in
activity hook (`UserPromptSubmit`, `Stop`, `SessionEnd`) that stays disabled by
default with negligible overhead and can be turned on with
`node <plugin-root>/tools/upshot.mjs dashboard hooks enable --harness claude`
(or `node <plugin-root>/tools/upshot.mjs dashboard hooks enable` to enable all
installed activity hooks) for live ad-hoc session visibility in registered
repositories. Codex declares no hook. Neither hook needs anything beyond the
[requirements](../README.md#requirements).

Start a new session; existing sessions retain already-loaded instructions. Validate
a local copy with `claude plugin validate <path>`.

## Install locally in Codex

This public repository can be cloned without authentication.
The plugin uses Codex's existing tools and account;
its Codex manifest declares no MCP server, session hooks, or paid API integration.
[Requirements](../README.md#requirements) lists what the plugin needs on your machine.
Subagent model selection requires a Codex session that exposes it.

The standard personal-marketplace layout is:

```text
~/plugins/upshot/                 # this repository or its worktree
~/.agents/plugins/marketplace.json        # personal catalog, outside this repo
```

Clone the repository into that plugin directory if it is not already present:

```text
git clone https://github.com/octadecimal/upshot.git ~/plugins/upshot
```

A fresh clone uses the default `main` branch. Do not clone over an existing
checkout or worktree.

Register the following entry in the `plugins` array of the personal marketplace,
preserving existing entries and metadata:

```json
{
  "name": "upshot",
  "source": { "source": "local", "path": "./plugins/upshot" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
  "category": "Productivity"
}
```

For a new personal marketplace, use top-level `name: "personal"`,
`interface: {"displayName": "Personal"}`, and the `plugins` array. Install with:

```text
codex plugin add upshot@personal
```

Use the existing marketplace name if yours differs. Codex discovers the standard
personal marketplace automatically. The source repository is a plugin, not a
standalone marketplace, so do not pass its GitHub URL to `plugin marketplace add`.

After source updates, follow Codex's plugin cache/reinstall procedure and start a
new thread. Editing the source does not prove an existing thread loaded it.

From a local source checkout (not the hooks-stripped OpenAI directory ZIP), you
can optionally enable silent Codex turn-lifecycle activity tracking for the
[work dashboard](work-dashboard.md#opt-in-codex-activity-hook):

```text
node <plugin-root>/tools/upshot.mjs dashboard hooks enable --harness codex
```

That writes Upshot's opt-in `UserPromptSubmit`, `Stop`, `Interrupt`, and
`SessionEnd` entries into user-global `~/.codex/hooks.json` without disturbing
unrelated user hooks or `.codex-plugin/plugin.json`. Approve the registered
hook once via `/hooks` in Codex (and re-approve after plugin refreshes that
change `<plugin-root>`) and confirm `[features] hooks` is not disabled. Before
uninstalling Upshot or deleting a local plugin copy, remove Upshot's managed
entries cleanly with:

```text
node <plugin-root>/tools/upshot.mjs dashboard hooks disable --harness codex
```

## Install locally in Antigravity

Install from a clean, complete Upshot checkout at the version you want. Keep
the repository layout so the skills can resolve bundled references and tools.
Run these commands from the checkout with the Antigravity CLI on your path:

```text
agy plugin validate .
agy plugin install .
agy plugin list --json
```

Check that `upshot` is enabled, its version matches the checkout, and the complete
skill list includes `upshot-start` and `upshot-brainstorm`. Antigravity stages a copy in
`~/.gemini/config/plugins/upshot/`. To update, run `agy plugin install .` from
the newer checkout and check the displayed version again. This replaces the
installed Upshot copy. To remove it, use `agy plugin uninstall upshot`.

The staged copy may hold the checkout's `.git`. In a linked worktree that is a
file that points back to the source repository, so never run `git` inside
`~/.gemini/config/plugins/upshot/`: it could read the source worktree's HEAD and
index, and change them.

The native manifest is `.antigravity-plugin/plugin.json`. It uses the same
root `skills/`, references and tools as the other packages. The package includes
a plugin-root `hooks.json` declaring an opt-in activity hook (`PreInvocation`,
`Stop`) backed by `scripts/antigravity-activity-hook.cjs` that stays disabled by
default with a fast-exit gate (`{}\n` stdout, zero Git calls, zero writes) until
enabled through
`node <plugin-root>/tools/upshot.mjs dashboard hooks enable --harness antigravity`
(or bare `enable` to turn on all installed activity hooks) or
`UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK=1`. The package declares no startup hook,
custom agents, MCP servers, or plugin rules. The validator reports the
repository's root `AGENTS.md` as ignored for plugin rules.

Start a fresh signed-in CLI conversation. Enter `/upshot-start` to select a
workflow or `/upshot-brainstorm` to explore a design. The CLI's permissions
govern commands and file access. Run `agy plugin validate --json .` when
updating to check discovery and the 24,000-byte skill body limit. Desktop App,
IDE and native subagent behavior need separate verification.
See [Antigravity plugins](https://antigravity.google/docs/plugins/) and
[custom subagents](https://antigravity.google/docs/subagents/).

### T3 Code Antigravity ACP

T3 Code starts Antigravity ACP with its own `--gemini-dir` folder. It carries
your skills over to it, but not `~/.gemini/config/plugins`, so an installed
Upshot is not discovered there until you add a bridge. This describes what was
checked with T3 Code 0.1.16 and 0.1.17 on December 25, 2026. Another version may
differ.

1. Install Upshot with the commands above. They need `agy` on your `PATH`, or
   its full path: a copy that T3 Code manages for itself is not on `PATH`.
2. Find the `--gemini-dir` folder. T3 Code keeps it under
   `userdata/providers/antigravity/` in its data folder, usually `~/.t3`, and a
   running `agy acp` process shows it on its command line.
3. In that folder, create `config/plugins.json`, or add the entry to the
   `entries` it already has:

   ```json
   {
     "entries": [{ "path": "~/.gemini/config/plugins" }]
   }
   ```

   An absolute path to that folder works too.

4. Start a new Antigravity session in T3 Code and check that `/upshot-start`
   resolves.

The entry exposes every plugin in that folder to these sessions.
`agy plugin list --json` always reads the default `~/.gemini/config/plugins`,
takes no folder and ignores `config/plugins.json`, so it never shows what an
isolated session loaded.

## Return to 3.5

Do this before uninstalling the current plugin. Use `node <plugin-root>/tools/upshot.mjs`
for `upshot` below. Keep your home folder and the data in it.

1. If you enabled phone access, keep the server running. Run
   `upshot dashboard phone off`, review the proposed change and run
   `upshot dashboard phone off --confirm <local-port>` with the local port it shows.
   A failure can mean phones are already disconnected but the Tailscale Serve
   rule still needs removal. Restore Tailscale under the same login and check
   `upshot dashboard phone status`. Wait for cleanup or verify and remove only
   the matching rule before continuing.
2. On Windows, if enabled, run `upshot dashboard startup disable`. Then run
   `upshot dashboard stop` and check `upshot dashboard status`.
3. Get a separate copy with
   `git clone --branch v3.5.0 --single-branch https://github.com/octadecimal/upshot.git upshot-35`.
   Keep your current checkout intact. Use the absolute path of this new clone.
   - **Claude Code.** Uninstall `upshot@upshot` and remove its marketplace.
     Run `claude plugin marketplace add <path-to-upshot-35>` then
     `claude plugin install upshot@upshot`.
   - **Codex.** Remove the installed plugin, point just the Upshot entry in
     your [personal catalog](#install-locally-in-codex) to the new clone
     (for example `./plugins/upshot-35` under your home), then run
     `codex plugin add upshot@personal` with your marketplace name.
   - **Antigravity.** Uninstall the current Upshot plugin, then run
     `agy plugin install .` from the new clone.
4. Start a fresh session. Check `upshot dashboard list` and `upshot dashboard snapshot`
   using that installation. The old plugin reads the same registrations, work,
   capacity and preferences. To open its page, ask that session for the dashboard.
   The tagged plugin stages a snapshot and starts its own preview. New questions,
   device pairings and reader settings stay in the app database for a later upgrade.

## Personal instructions

Add the text under [Make it your default](../README.md#make-it-your-default)
to your personal instructions, `~/.codex/AGENTS.md` for Codex and
`~/.claude/CLAUDE.md` for Claude Code, preserving any existing content. The
text is the same in both.

Start a new thread and verify all 16 Upshot skills are available. Use
`$upshot-brainstorm` for direct invocation in Codex. Existing
threads retain already-loaded instructions. If another workflow plugin with
overlapping skills is installed, remove it through its harness's own plugin
command, so that one set of gates runs. Do not manually remove plugin-cache
files.

## Existing installations and artifacts

Ask [`upshot-update`](../skills/upshot-update/SKILL.md) to refresh supported
existing user installations and the calling project's existing pin together.
Ask for `local-only` to refresh without inspecting the project, or `check-only`
to report availability without writes. A pin-only request skips refresh.
Remote-only installations are unsupported by this refresh; the skill reports
them and leaves them unchanged.

Plan and Build run a [check of their own](../references/guidance-preflight.md)
before a build starts. It compares this session's installation with the latest
release and refreshes it when it is confirmed stale and safe to refresh.
Otherwise it warns and the build goes on. Say `no update` to keep it read-only.

After updating or reinstalling the plugin yourself, verify all 16 skills
through fresh skill discovery, then start a new thread; existing threads retain their loaded
instructions. An install from before 2.0.0 is not updated: it is replaced, as
[Renamed in 2.0](renamed-in-2.0.md) describes.

In 3.0, use [Brainstorm](../skills/upshot-brainstorm/SKILL.md) for discovery.
Map an older instruction to use the `brainstorming` skill to Brainstorm, and
use [Plan](../skills/upshot-plan/SKILL.md) for a formal plan. Existing explicit
Plan prompts to brainstorm still work in the same conversation. Upshot 2.0
plans, mockups and dependencies work without a migration. See
[plan compatibility](contributing.md#plan-compatibility).

Use `git worktree move` for a linked marketplace source. If moving the primary
checkout, run `git worktree repair` from its new location and verify every linked
worktree. Update the Git remote to the repository URL above.

New checkpoints use `<git-common-dir>/upshot/`, and new execution artifacts use
`.upshot/tasks/`. Both folders ignore themselves in Git. Preserve existing
checkpoints, preview sessions, and artifact directories at their recorded
locations when resuming earlier work. Do not rewrite historical logs, Git
history, or old plugin caches. Keep caches needed by running previews intact
when retiring a previous copy of the plugin.

## Package for a plugin directory

Nothing here submits the plugin anywhere. Each directory takes the plugin in
its own form, and both forms come from one tagged commit. The manifests are
`.claude-plugin/plugin.json` for Claude Code and `.codex-plugin/plugin.json`
for Codex, and each holds only the fields its provider documents.

The plugin has a [privacy policy](../PRIVACY.md) and
[terms of service](../TERMS.md), both at the repository's root. The Codex
manifest links them in `interface.privacyPolicyURL` and
`interface.termsOfServiceURL`, at their addresses on `main`, so a correction
to either page reaches a listing without a release. The Claude manifest names
neither page.

### For Claude's directory

Claude's directory takes the public repository at a branch or a tag, and never
a ZIP file. Check a copy with `claude plugin validate <path>`. That command
runs only part of what the directory checks, so a pass there promises no
listing.

### For OpenAI's directory

OpenAI's directory takes a ZIP file, and it refuses one that holds a lifecycle
hook. Build the ZIP from the tag, at the repository's root:

```text
git archive --format=zip --output=upshot-codex-5.2.0.zip <tag> -- . ':!app' ':!.claude-plugin' ':!hooks.json' ':!scripts/claude-session-start.cjs' ':!scripts/claude-activity-hook.cjs' ':!scripts/antigravity-activity-hook.cjs' ':!scripts/activity-hook-core.cjs' ':!scripts/codex-activity-hook.cjs'
```

Type it as one line in PowerShell or a POSIX shell. `cmd.exe` does not read
single quotes, so use one of those two.

- `git archive` packs only tracked files, so the ZIP holds no cache, worktree,
  or local state. With no `--prefix`, `.codex-plugin/plugin.json` sits where
  Codex looks for it, and the ZIP has no `plugin.json` at its root.
- The command leaves out twelve paths: `app/`, the TypeScript source of the
  built files in `dist/`, which are readable and run without it;
  `.claude-plugin/`, which holds the
  manifest that declares the Claude hooks and the Claude marketplace file;
  plugin-root `hooks.json`, which declares the Antigravity opt-in activity hook;
  the Claude, Antigravity, and Codex hook scripts and shared hook runtime helper; and
  the tests of those scripts. The ZIP then holds no hook and nothing that
  declares one.
- Everything else stays, because skills and references link into the rest of
  the tree.
- The tests that stay in the ZIP are for contributors and expect the whole
  repository. The package tests and the out-of-the-box run read the Claude
  manifest and root `hooks.json`, so they do not pass from the ZIP and are not
  meant to.

No ZIP is tracked: `.gitignore` lists `*.zip`. A package test builds this ZIP
with the command above and fails when it holds a hook, lacks a file the Codex
manifest names, or differs from the tracked files without those twelve paths.

What the plugin runs, for a directory's review:

- **Lifecycle hooks, excluded from the Codex ZIP.** In Claude Code, an always-on
  `SessionStart` hook reads `skills/upshot-start/SKILL.md` from the plugin's own
  folder and prints it as context, and an opt-in activity hook
  (`UserPromptSubmit`, `Stop`, `SessionEnd`) stays off by default until enabled
  through `upshot dashboard hooks enable` or `UPSHOT_CLAUDE_ACTIVITY_HOOK=1`.
  In Antigravity, plugin-root `hooks.json` registers an opt-in activity hook
  (`PreInvocation`, `Stop`) that stays off by default until enabled through
  `upshot dashboard hooks enable` or `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK=1`.
  Local source checkouts also include an opt-in Codex activity hook script
  (`scripts/codex-activity-hook.cjs`, excluded from OpenAI's directory ZIP) that
  remains off and unregistered until a member explicitly runs
  `upshot dashboard hooks enable --harness codex` (or bare `enable` when
  `~/.codex` already exists) and approves it in Codex via `/hooks`. When
  enabled, each activity hook inspects local read-only Git metadata for
  registered repositories and publishes sanitized local session observations.
  No hook reaches a network. The Codex manifest declares no hook, app, or MCP
  server, and the Codex ZIP excludes every hook definition and script.
- **The dashboard** runs the bundled command and local server on request. It
  reads registered projects and stores personal data under your home. It can
  open a browser. Optional features run provider commands, start the dashboard
  at Windows sign-in or use Tailscale Serve for paired devices. See
  [the live dashboard](../PRIVACY.md#the-live-dashboard).
  After upgrading, linked slice pull requests trigger GitHub reads. Existing
  approved plan sources can share private repository and check names.
  Review [sharing and the opt-out](work-dashboard.md#github-checks-for-a-slice)
  before upgrading both ends.
  A private receiver can serve the read-only dashboard, Timeline and a
  companion view for desktop and phone. Sharing last-known plans, outstanding
  questions or quota requires separate approval. See
  [receiver setup](receiver-systemd.md) and
  [receiver coverage and snapshots](work-dashboard.md#coverage-and-last-known-data-on-the-private-receiver).
- **The mockup preview**, only when a skill starts it. A Node server, on the
  loopback address by default, serves one task-owned folder and records clicks to a file
  in it. It sends nothing elsewhere.
- **Helper scripts** in `skills/*/scripts/` and the plan tools in `tools/`,
  which read and write files in the working directory. Three of them call Git,
  one runs the test command it is given, and the preview opens a browser tab
  with the system's opener when asked. None starts any other program, and a
  check fails one that does.

The plugin has no telemetry and bundles no credentials. Its skills direct the
agent to use Git and the host's own tools, such as `gh`, with your account.
The [privacy policy](../PRIVACY.md) lists what reaches a network. Keep it true
in the same pull request that changes a hook, a helper, a server, or what a
skill reaches.
