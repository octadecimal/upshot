# Contributing

Every change goes through a pull request, and [AGENTS.md](../AGENTS.md) has
the repository's rules. Run the checks below before pushing.

## Plan compatibility

Upshot 3.0 must accept every valid Upshot 2.0 planning index and plan
without edits, conversion, new fields or dashboard registration. Preserve
slice references, states, approvals, merge policies, custom fields, gates,
dependencies, readiness and links to approved mockups.

Before releasing 3.0, run the plan tests under [Validate](#validate) against
the release candidate. The 2.0 compatibility cases must pass on the original
inputs. Check that `plans check` accepts them and that `plans status --json`
and `plans ready --all --json` preserve the results from the `v2.0.0` tag.
All three commands must leave the files untouched. A regression blocks the
release. Fix the reader and add a reproducing case. Keep the original
fixture and its 2.0 expectations intact.

## Validate

Validation uses the Node.js and Python under
[Requirements](../README.md#requirements), and development-only PyYAML:

```text
python tests/out_of_box.py
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
python tests/baseline_lines.py check
node --test tests/preview-companion.test.cjs tests/preview-server-edges.test.cjs
node --test tests/claude-session-start.test.cjs tests/claude-activity-hook.test.cjs tests/antigravity-activity-hook.test.cjs tests/codex-activity-hook.test.cjs
node --test tests/work-dashboard.test.mjs tests/plan-history.test.mjs tests/slice-view.test.mjs tests/timeline-view.test.mjs tests/insights-settings.test.mjs
node --test tests/plan-status.test.mjs tests/plan-query.test.mjs tests/plan-config.test.mjs tests/plans-cli.test.mjs tests/plan-format.test.mjs
node --test tests/sample-repo.test.mjs
(cd tests/fixtures/sample-repo && node --test)
node tools/upshot.mjs plans check
```

The last four cover [the plan tools](adopting.md#the-plan-tools) in `tools/plans/`.
`tests/fixtures/sample-repo/` is a small sample repository with two plans.
`tests/sample-repo.test.mjs` compares the tools' output on it with
`tests/fixtures/sample-repo-expected/`; regenerate those files after a
deliberate change with
`UPSHOT_UPDATE_EXPECTED=1 node --test tests/sample-repo.test.mjs` and review
the diff. The next line runs the sample's own tests, and the last one checks
this repository's own plans; run it from the repository root.

`python tests/out_of_box.py` runs every helper with a search path that holds
only Node.js, Python, and Git, and prints each program that path reaches. It
also reads each helper's source and fails one that imports a package, or that
names a program to start other than itself, Git, or, in the preview, the
system's browser opener. A file added to `skills/*/scripts/`, `scripts/`, or
`tools/` fails it until the run covers that file. The `test` jobs pass
`--strict`, which also needs exactly the lowest supported versions and a
Python install that holds no package, so they run it before `pip install`.
When Python starts a program on Windows, the system folders are searched
whatever the search path holds, so there the source check is what stops a
Python helper from starting a system program.

`python tests/baseline_lines.py check` hashes every line of 30 characters or
more in every tracked file and fails, with the path and line number, when a
hash is in `tests/baseline-line-hashes.txt`. That file holds hashes only, and
the check fetches nothing. The check has a short list of exact lines it
allows, each with its reason. Reword any other line it reports.

`tests/test_package.py` also fails when a shipped file names a project that
uses Upshot or a skill name from before 2.0, when versions differ across the
plugin manifests and `package.json`, and when the skill count or version that
the README or the [install guide](install.md) states drifts from them. It fails
the plugin's earlier name, in any letter case, in the text or the path of any
tracked file. Four things are exempt: `docs/plans/`, the row of `docs/plans.md`
that links the 2.0 plan, that plan's own name in a link or a slice reference,
and the file [docs/renamed-in-2.0.md](renamed-in-2.0.md).

The same file keeps the README an overview. It fails a README of more than 300
lines: move text to a page under `docs/`, or raise the number in a reviewed
pull request. It holds a table of every heading the README had before it was
shortened, beside the file and heading that now hold that section, and fails
when one is missing or when the README does not link the page. It checks every
link in the README and in each page directly under `docs/`, anchor included,
and the two diagram files under `assets/`, which hold no script and no
external reference.

GitHub Actions runs those checks on Ubuntu and Windows for pushes and pull requests.
They validate the complete skill catalogue, metadata, local references, and runnable
preview/execution helpers.
They do not run paid model calls or prove agent behavior. The repeatable manual
[behavior scenarios](../tests/scenarios.md) cover planning ownership, routing,
authorization, CI freshness, the human testing boundary, and the plan workflow:
planning, slice delivery, routing, and builds. Use the
[regression trial kit](../tests/behavioral-regressions.md) for repeatable agent trials
with recorded tool evidence and explicit simulation limits.

`requirements-test.txt` pins PyYAML for the package tests and nothing else.
Only the `test` jobs and a contributor install it. The plugin never does, and
no helper imports it.

The source check also fails a helper that reaches a network. No helper loads
an HTTPS or socket module, and none names `fetch`, `WebSocket`, or
`getBuiltinModule`. `node:http` is loaded only by the two preview scripts: the
server listens and makes no request, and the launcher holds one request call,
to a loopback address or the address the preview was told to bind, which it
refuses to take from the session's server record. The browser helper opens one
WebSocket, to the page's own address. `HELPERS` in
`tests/out_of_box.py` states each of those allowances, and a second request
call fails the check. It reads source, so it holds the modules and the call
sites, not every address a later edit could compute.

[PRIVACY.md](../PRIVACY.md) says what the plugin runs, writes, and reaches. A
pull request that changes a hook, a helper, a server, or what a skill reaches
changes that page too, and its "Last changed" date. `tests/test_package.py`
holds the Codex manifest to the addresses of that page and of
[TERMS.md](../TERMS.md) on `main`, and holds both files at the repository's
root. It also builds [the ZIP for OpenAI's
directory](install.md#for-openais-directory) with the command the install
guide prints, and fails when the ZIP holds the Claude manifest, root `hooks.json`,
any hook script, or anything else that declares a hook, an app, or an MCP server, when
a file the Codex manifest names is missing, when a Markdown file in it links a
path that was left out, or when its file list differs from the tracked files
without the excluded paths. No ZIP file is tracked.

The `npx` job in the same workflow runs
[the pinned command](adopting.md#3-the-pinned-command-and-ci) on a copy of the
sample repository outside the checkout, with no install step and no npm cache.

When modifying the skills, also use the Codex plugin-creator and skill-creator
validators if available. Run behavior trials for changed decisions, inspect their
actual actions, and correct demonstrated failures rather than accumulating rules.
