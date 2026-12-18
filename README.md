<h1 align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/readme/upshot-dark.png"><img src="assets/readme/upshot-light.png" width="219" alt="Upshot 3.0"></picture></h1>

<p align="center"><a href="https://www.upshot-plugin.com">www.upshot-plugin.com</a></p>

<p align="center"><strong>Plan, build, and review software with Claude Code, Codex, and Antigravity.</strong></p>

Upshot is a plugin for coding agents. Compare designs, split a feature into pull requests, and run independent work in parallel. For behavior changes, the same worker writes the failing test and implements the fix. You can start with a single bug without adopting the full planning workflow.

<p align="center"><a href="#get-started">Get started</a> · <a href="#build-in-parallel">Parallel builds</a> · <a href="#test-driven-development">TDD</a> · <a href="#choose-models-automatically">Model selection</a> · <a href="#all-17-skills">Skills</a> · <a href="#documentation">Documentation</a></p>

[![Atlas Command Center dashboard showing active tasks in the telemetry strip, segmented Codex, Claude, and Google AI capacity gauges, an interactive Timeline, and the sticky Routing inspector where Astra took over empty-state review from Fable](assets/readme/atlas-project.png)](assets/readme/atlas-project.png)

*Command Center dashboard with sample data. Gemini builds CSV export and tests Search filters while Astra reviews Empty states after Fable reached its limit.*

We used Upshot to plan and coordinate its own 3.0 build. Of the 16 slices in the [plan](docs/plans/upshot-routing.md), nine could start independently. Follow the [dashboard PR](https://github.com/octadecimal/upshot/pull/106) and the [merged PR history](https://github.com/octadecimal/upshot/pulls?q=is%3Apr+is%3Amerged).
<a name="how-it-works"></a>

## <img src="assets/readme/icons/ideas.svg" width="32" alt="">Brainstorm with multiple models

Ask for independent approaches before contributors compare their answers. Upshot brings the disagreements back to you. You can invite a contributor to explain a tradeoff.

> Should CSV export include every matching row or just the current page? Get a second opinion before we plan it.

<a href="assets/readme/opinions.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/opinions-phone.png"><img src="assets/readme/opinions.png" width="850" alt="Gemini would export every match regardless of page size. Claude would show the count and offer a choice because large exports take time. Default to all matches and offer the current page."></picture></a>

**Decision.** Default to all matches and offer the current page as a second option.
<details><summary>How do independent answers work?</summary>

For a quick question, stay with one planner. For a harder decision, ask a second model to challenge the approach. In a roundtable, contributors receive independent briefs before comparing answers, and you can direct a follow-up to one contributor.
</details>
<a name="preview-ui-designs"></a>

## <img src="assets/readme/icons/layouts.svg" width="32" alt="">Compare interactive mockups

Try the same data in two layouts, then save the approved revision with the reason you chose it. These static examples show the two states of a study.

<a href="assets/readme/layouts.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/layouts-phone.png"><img src="assets/readme/layouts.png" width="850" alt="A toolbar menu offers all 24 matches or this page. The dialog offers all matches (24) or this page (10) and shows Export 24 rows."></picture></a>

> Keep the button from A. When I click it, open B with the row count visible.
<details><summary>What survives a new session?</summary>

You can stop with a design brief. The checkpoint keeps the study ID, approved revision, rationale, and open questions. When you ask for a plan, Upshot carries forward the accepted revision. Later experiments stay separate. When several slices use a study, each gets a portable copy. See [design previews](docs/workflow.md#preview-ui-designs).
</details>
<a name="plans-slices-and-builds"></a>

## <img src="assets/readme/icons/branch.svg" width="32" alt="">Build in parallel

Each slice gets its own pull request and each worker gets an isolated Git worktree. The CSV writer and export dialog can start together. Connecting them waits for both to merge.

<a href="assets/readme/csv-parallel.svg"><picture><source media="(max-width: 680px)" srcset="assets/readme/csv-parallel-phone.svg"><img src="assets/readme/csv-parallel.svg" width="850" alt="CSV writer and Export dialog run in parallel, then both feed Connect export, followed by Browser test."></picture></a>

Plans are Markdown files in your repository. Merged plans auto-schedule ungated slices in waves, or you can ask what is ready and pick slices manually. Upshot accepts existing 2.0 plans without migration.
<details><summary>How does Upshot decide what can start?</summary>

An authorized slice is ready when its dependencies have merged and its gates, such as a pending design decision, are cleared. In an Upshot checkout, list ready and waiting slices.
```sh
node tools/upshot.mjs plans ready --all
```

In a project with the [pinned command](docs/adopting.md#3-the-pinned-command-and-ci), validate plans in CI.
```sh
npm run upshot -- plans check
```
</details>

## <img src="assets/readme/icons/test.svg" width="32" alt="">Test-driven development
The export dialog says 24 rows, but the CSV contains the 10 rows on screen. The worker reproduces the bug and traces it to the exporter reading paginated rows.

<a href="assets/readme/tdd.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/tdd-phone.png"><img src="assets/readme/tdd.png" width="850" alt="Expected 24, received 10. Select page rows only for page scope. After refactoring, both tests pass with 24 matches and 10 page rows."></picture></a>

1. **Red.** `assert.equal(exportRows(results).length, 24)` fails with “Expected 24, received 10.”
2. **Green.** Replace `return results.page` with `return scope === "page" ? results.page : results.matches`. The default exports all matches and the explicit page option still works.
3. **Refactor.** Extract the selection logic. Rerun both cases and verify that all matches exports 24 rows and the current page exports 10.
<details><summary>How do you know the test catches the bug?</summary>

In this illustrative test, the export must run and fail on the wrong row count. An import or fixture failure leaves the bug untested. The same worker checks the failure, makes the smallest fix, and reruns the test.
</details>
<details><summary>How does debugging differ from a refactor?</summary>

Reproduce a bug on the smallest reliable input and trace the first incorrect value. Here, check the matches, pagination, and then the CSV writer. For a behavior-preserving refactor, start with a passing characterization test and keep it green.
</details>

## <img src="assets/readme/icons/review.svg" width="32" alt="">Get an independent review

Ask another provider's model to review a plan or PR. Upshot checks the findings against the agreed behavior and the code.

> What happens if I export from the last page?

<a href="assets/readme/review.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/review-phone.png"><img src="assets/readme/review.png" width="850" alt="Pages one and two have ten rows each. The reviewer checks that page three exports its four rows, IDs 21–24, instead of IDs 1–10."></picture></a>

With 24 matches and a page size of 10, the last page has four rows. A first-page test misses an exporter that always returns the first ten.
<details><summary>What happens when reviewers disagree?</summary>

Verify each finding against the requirement, implementation, and a reproducible case. You decide questions that depend on product behavior. See [cross-provider review](references/cross-provider-review.md).
</details>

## <img src="assets/readme/icons/browser.svg" width="32" alt="">Test the full flow in a browser

A unit test can prove the writer handles four rows. A browser test catches a missing connection when the dialog shows **This page** but the button omits `scope` and exports all 24.

<a href="assets/readme/browser.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/browser-phone.png"><img src="assets/readme/browser.png" width="850" alt="On page three choose This page and export four rows. The downloaded IDs 21, 22, 23, 24 match the visible IDs."></picture></a>

1. **Arrange.** Load 24 matches, 10 per page.
2. **Interact.** Navigate to page three, open Export, choose **This page**, and download the CSV.
3. **Assert.** Parse the downloaded file and compare its four IDs with the IDs in the visible rows.
<details><summary>What runs locally and in CI?</summary>

For this illustrative end-to-end test, run the affected browser journey locally and leave the full suite to CI. Assert on the downloaded data as well as the UI.
</details>
<a name="stay-in-control"></a>

## <img src="assets/readme/icons/try.svg" width="32" alt="">Try the change before merging

Upshot opens the pull request, investigates failed checks, and repairs ordinary CI failures. When the app can run locally, Upshot starts a working preview and gives you a short checklist.

<a href="assets/readme/preview.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/preview-phone.png"><img src="assets/readme/preview.png" width="850" alt="Open Export with 24 rows, choose This page for 4 rows, then cancel and reopen to restore all 24."></picture></a>

1. Open Export. Check that you can tell which rows the file will contain before downloading.
2. Switch between the options. Check that the button label reflects the new count.
3. Cancel and reopen Export. Confirm that it defaults to all matches.

“Brainstorm only” keeps exploration within your limits. “Plan only” leaves implementation for later. “Keep it local” prevents a push. Merge after testing and approval, or explicitly approve selected slices to merge [on green](references/ci-completion.md#the-merge-policy). Deployment is a separate decision.
<details><summary>What if CI fails or the preview cannot start?</summary>

Upshot identifies the failing job, reproduces the issue where possible, and verifies the fix on the current revision. If startup is blocked, you get the specific cause. Docs-only changes get a file walkthrough.
</details>

## <img src="assets/readme/icons/models.svg" width="32" alt="">Choose models automatically

Use Upshot with one coding agent. If your host supports delegation, Upshot can also route work across providers using available tools, your preferences, and each task's requirements.

<a href="assets/readme/assignments.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/assignments-phone.png"><img src="assets/readme/assignments.png" width="850" alt="Astra via Codex designs the export dialog by preference. Gemini via Antigravity tests and builds the CSV writer to reserve Codex for design. Sonnet via Claude Code reviews independently."></picture></a>

The host provides tools, the model does the work, and the pool is the allowance a route draws from. Ask why a model was chosen. See [model routing](references/model-routing.md).
<details><summary>What does Upshot learn locally?</summary>

If you opt in, Upshot can use outcomes from similar tasks. Each candidate needs at least ten comparable accepted or rejected tasks. Upshot favors a model on that evidence only when its 95% confidence interval for acceptance lies entirely above every alternative's. You can inspect, correct, or delete records stored locally outside the repository.
</details>

## <img src="assets/readme/icons/usage.svg" width="32" alt="">Manage subscription usage

> Reserve 20% of Codex for me this week. Keep Claude available for reviews.

Upshot uses readings your host exposes or dated figures you provide. It tracks shared pools, model-specific limits, and reset times.

<a href="assets/readme/capacity.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/capacity-phone.png"><img src="assets/readme/capacity.png" width="850" alt="Codex has 31% left with 20 percentage points reserved and 11 percentage points usable. Claude Fable has 0% left. Google AI has no reading."></picture></a>
<details><summary>What happens when a model hits a limit?</summary>

Upshot can use an approved fallback and keep independent work moving. A pinned assignment waits when its model is unavailable. With an included-usage-only limit, work waits if the cost cannot be verified. Paid usage requires permission. See [capacity and reservations](references/routing-capacity.md).
</details>

## <img src="assets/readme/icons/resume.svg" width="32" alt="">Resume with another provider

<a href="assets/readme/resume.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/resume-phone.png"><img src="assets/readme/resume.png" width="850" alt="PR #42 saves dialog revision 3 with all matches selected and both counts passing. Verify the prior writer stopped, branch, PR and permissions match, then test page three on the same PR."></picture></a>

Save a private local checkpoint before switching sessions. For the CSV example, it records dialog revision 3, all matches as the default, and passing tests for the full export and first page. The next coordinator can add the four-row case on the same branch and PR. You can explicitly transfer a handoff to another machine.
<details><summary>How does a handoff avoid duplicate work?</summary>

The incoming coordinator checks that the prior owner has stopped before starting another writer. It reconciles the checkpoint with the working tree, open pull requests, previous decisions, and original permissions. Approval stays tied to its original scope.
</details>

## <img src="assets/readme/icons/activity.svg" width="32" alt="">See what’s happening

> Register this repository and show me the dashboard.

Ask in chat which projects need attention, or inspect Overview, List, Board, Graph, Timeline, Insights, and Settings in the local dashboard. Only projects you register appear in the global view, tracked repository files stay read-only, and code or plan changes happen in chat. See [more dashboard views](docs/work-dashboard.md#dashboard-views).

[![Atlas Command Center Board showing slices grouped by status with a docked inspector on Share links, which is authorized and waiting for Saved views to merge.](assets/readme/atlas-board.png)](assets/readme/atlas-board.png)

*Board view with sample plans. Saved views is authorized and ready, while Share links waits on Saved views in the docked inspector.*

[![Atlas Command Center Insights panel showing local learning 95% Wilson confidence intervals, effective routing policy stack with timed override, and curated model profiles.](assets/readme/atlas-insights.png)](assets/readme/atlas-insights.png)

*Insights panel with sample data. Local learning tracks first-pass acceptance with 95% Wilson intervals beside the merged routing policy and curated model profiles.*
<a name="install"></a>

## <img src="assets/readme/icons/start.svg" width="32" alt="">Get started

<a href="assets/readme/setup.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/setup-phone.png"><img src="assets/readme/setup.png" width="850" alt="Install in one host and ask which skills are available in a fresh session. Look for upshot-start and upshot-brainstorm."></picture></a>

Choose one host. Check the [requirements](#requirements) and the [PolyForm Noncommercial license](#license) before installing.
<a name="claude-code"></a>
<details><summary>Claude Code</summary>

```sh
claude plugin marketplace add octadecimal/upshot
claude plugin install upshot@upshot
```
</details>
<a name="codex"></a>
<details><summary>Codex</summary>

```sh
git clone https://github.com/octadecimal/upshot.git ~/plugins/upshot
```

Add the entry to the `plugins` array in `~/.agents/plugins/marketplace.json`, preserving existing entries. For a new marketplace, see [local Codex setup](docs/install.md#install-locally-in-codex).
```json
{
  "name": "upshot",
  "source": { "source": "local", "path": "./plugins/upshot" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
  "category": "Productivity"
}
```

Use your marketplace's name if it differs from `personal`.
```sh
codex plugin add upshot@personal
```
</details>
<details><summary>Antigravity CLI</summary>

```sh
git clone https://github.com/octadecimal/upshot.git ~/plugins/upshot
cd ~/plugins/upshot
agy plugin validate .
agy plugin install .
agy plugin list --json
```

See [how to check the installation](docs/install.md#install-locally-in-antigravity).
</details>
<a name="make-it-your-default"></a>

### Make Upshot your default in Claude Code or Codex
<details><summary>Personal instructions</summary>

Append this to `~/.claude/CLAUDE.md` or `~/.codex/AGENTS.md`. Keep your existing instructions.
```text
For development work, use upshot:upshot-start to select relevant
skills. Preserve prior decisions and plan-only, local-only, and auto
execution boundaries.
I request the subagent delegation and model selection that Upshot's routing calls for.
```
</details>
<a name="try-it"></a>

### Try it in a new session

Start a fresh session and check for the [17 Upshot skills](#all-17-skills), including `upshot-start` and `upshot-brainstorm`. In Antigravity CLI, use `/upshot-start` to choose a workflow or `/upshot-brainstorm` to explore a design.

> Read this repository and help me brainstorm a small improvement. Show me two options. Don’t change any files.

<a name="the-skills"></a>

## <img src="assets/readme/icons/skills.svg" width="32" alt="">All 17 skills

<a href="assets/readme/skills.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/skills-phone.png"><img src="assets/readme/skills.png" width="850" alt="Use upshot-brainstorm to choose rows, upshot-tdd to reproduce missing rows and upshot-review to check the last page."></picture></a>

Describe what you want, or name a skill directly. Use `upshot:upshot-plan` in Claude Code or `$upshot-plan` in Codex. See [invocation examples](docs/workflow.md#use-natural-prompts).
<details><summary>Explore and plan · 4</summary>

- [`upshot-start`](skills/upshot-start/SKILL.md) — Choose the workflow for a request.
- [`upshot-brainstorm`](skills/upshot-brainstorm/SKILL.md) — Explore alternatives and preserve design decisions.
- [`upshot-plan`](skills/upshot-plan/SKILL.md) — Turn agreed requirements into a reviewable plan.
- [`upshot-task-plan`](skills/upshot-task-plan/SKILL.md) — Break an accepted design into executable tasks.
</details>
<details><summary>Build and coordinate · 4</summary>

- [`upshot-build`](skills/upshot-build/SKILL.md) — Coordinate selected slices through their pull requests.
- [`upshot-tasks`](skills/upshot-tasks/SKILL.md) — Execute an ordered task plan.
- [`upshot-parallel`](skills/upshot-parallel/SKILL.md) — Run independent tasks concurrently.
- [`upshot-worktrees`](skills/upshot-worktrees/SKILL.md) — Isolate changes in Git worktrees.
</details>
<details><summary>Test and deliver · 6</summary>

- [`upshot-tdd`](skills/upshot-tdd/SKILL.md) — Write a failing test before changing behavior.
- [`upshot-debug`](skills/upshot-debug/SKILL.md) — Reproduce a failure and trace its cause.
- [`upshot-review`](skills/upshot-review/SKILL.md) — Request independent review and verify findings.
- [`upshot-verify`](skills/upshot-verify/SKILL.md) — Check claims against current evidence.
- [`upshot-deliver`](skills/upshot-deliver/SKILL.md) — Follow a change through CI, testing, and merge approval.
- [`upshot-release`](skills/upshot-release/SKILL.md) — Classify, prepare, and publish a versioned release.
</details>
<details><summary>Set up and extend · 3</summary>

- [`upshot-init`](skills/upshot-init/SKILL.md) — Set up indexed plans or repair the integration.
- [`upshot-update`](skills/upshot-update/SKILL.md) — Refresh an installation and update a repository pin.
- [`upshot-author-skills`](skills/upshot-author-skills/SKILL.md) — Write and test additional skills.
</details>

## <img src="assets/readme/icons/integration.svg" width="32" alt="">T3 Code integration

With optional [T3 Code](https://t3.codes), you can assign work across providers, coordinate builds in a dedicated thread with isolated worktree subagents, follow PRs and CI, preview mockups inline, and request independent reviews.

<a href="assets/readme/threads.png"><picture><source media="(max-width: 680px)" srcset="assets/readme/threads-phone.png"><img src="assets/readme/threads.png" width="850" alt="Example parallel threads and checks. CSV writer PR #41 passed its tests while export dialog PR #42 is still running tests."></picture></a>

## <img src="assets/readme/icons/requirements.svg" width="32" alt="">Requirements
Node.js 24+, Python 3.12+, and Git for repository work. Runtime helpers use standard libraries. For previews, use Chrome or Edge 123+, Firefox 120+, or Safari 17.5+. GitHub delivery needs an authenticated GitHub tool or `gh`.
<a name="what-it-runs-on-your-machine"></a>

## <img src="assets/readme/icons/docs.svg" width="32" alt="">Documentation

[Install and update](docs/install.md) · [Workflow](docs/workflow.md) · [Adopt plans](docs/adopting.md) · [Plan format](references/plan-format.md) · [Dashboard](docs/work-dashboard.md) · [Privacy](PRIVACY.md) · [Contributing](docs/contributing.md) · [Renamed in 2.0](docs/renamed-in-2.0.md)
## <img src="assets/readme/icons/license.svg" width="32" alt="">License
Upshot uses the [PolyForm Noncommercial License 1.0.0](LICENSE). Copies received under MIT, including tagged release v2.0.0, retain their rights. See [NOTICE](NOTICE), [LICENSE-MIT](LICENSE-MIT), and [terms](TERMS.md). Commercial licensing enquiries can go to the [public issue tracker](https://github.com/octadecimal/upshot/issues).

Provider marks from [Lobe Icons](https://github.com/lobehub/lobe-icons) are used under the [MIT license](assets/readme/Lobe-Icons-LICENSE.txt).
