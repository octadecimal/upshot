# Changelog

All notable changes to Upshot are documented in this file.

## [3.1.1] - 2026-12-16

### Changed

- **Host-aware curated profiles (`host-aware-routing/1`, #157).** Scoped curated routing profiles in `tools/routing/profiles.mjs` by `host` (`claude-code`, `codex`, `antigravity`) so cross-hosted models without a host-matching profile stay unprofiled instead of automatically taking unbounded planner or difficult work. Added `host` as a shared filter field in `tools/routing/preferences.mjs` and `tools/routing/selector.mjs`.
- **Antigravity quota groups (`host-aware-routing/2`, #156).** Distinguished Antigravity's separate `Gemini Models` (`gemini`) and `Claude and GPT models` (`claude_gpt`) quota pools in `tools/routing/antigravity-evidence.mjs` so capacity questions ask only for the quota group with routes held on unverified capacity or cost.
- **Host-aware routing plan and docs (#154, #155, #158).** Added the [host-aware routing plan](docs/plans/host-aware-routing.md), updated `PRIVACY.md` and `tests/scenarios.md` (`CD6`), and recorded slices 1 and 2 as merged.

## [3.1.0] - 2026-12-16

### Added

- **Allowance and cost evidence (#135, #141).** Routing turns Codex, Claude, and Antigravity capacity and cost readings into selector evidence and stops choosing routes once an included allowance is exhausted.
- **Ask before spending credits (#149).** When an included window is exhausted and only paid credits remain, routing holds the route and asks for one-task, one-session permission while keeping `allowMetered` disabled by default.
- **Stored routing preferences (#139).** Added personal preferences (`~/.upshot-routing/preferences.json`) and optional project constraints (`.upshot-routing.json`) loaded across routed skills.
- **Curated provider profiles and Neon routing (#138, #142, #143).** Shipped curated routing profiles for every provider, added Gemini 4 Neon profiles for routine and difficult work, and recorded Antigravity follow-up and cancellation trials.
- **Ordinary delegation routing (#144).** Routed TDD, Tasks, Parallel, Debug, and Deliver worker selection through the routing selector.
- **Local learning controls (#134, #140).** Added `upshot learning on | off | inspect | reset | forget <project-id>` controls, outcome recording, and equal ranking when history lacks a preferred model revision.
- **Slot-budget parallel launches (#150).** Allowed launches without demand estimates to count only against the run's slot budget.

### Fixed

- **Work dashboard reconciliation (#125, #127, #128, #129, #130).** Integrated project slice views, persisted assignment observations, reconciled verified T3 assignments, reported coverage, and showed Codex quota in dashboard refreshes.
- **Illustrated README (#115, #118, #124).** Added static desktop and phone feature examples and centered wordmark formatting.

## [3.0.0] - 2026-12-15

### Added

- **Dedicated `upshot-brainstorm` skill (#107, #111).** Separated collaborative brainstorming, multi-model opinions, and UI preview exploration from formal planning.
- **Setup and update skills (#66, #71, #74, #85).** Added `upshot-init` for indexed plan setup/repair and `upshot-update` for refreshing local installs and project pins, bringing the catalog to 16 skills.
- **Read-only work dashboard (#93, #101, #106).** Added global and per-project status snapshots with List, Board, and Graph slice views.
- **Cross-provider routing and Antigravity packaging (#94, #95, #98, #102, #103, #105).** Added eligible model discovery, capacity estimation, assignment explanation, opt-in local learning, independent review routing, and the Antigravity manifest.
- **Resumption and portable handoffs (#96, #97, #100, #108).** Preserved approved preview revisions, recovered design checkpoints, exported curated handoffs, and verified assignment ownership across harnesses.
- **Thread naming, dependencies, and compatibility (#70, #79, #80, #82, #104).** Added concise plan/build/slice thread titles, start-prerequisite planning, Opus review continuation fallback, and Upshot 2.0 plan compatibility tests.

### Changed

- **Dashboard-first README (#112).** Reorganized `README.md` around the visual workflow overview with detailed guides under `docs/`.
- **License (#87).** Adopted the [PolyForm Noncommercial License 1.0.0](LICENSE) for 3.0.0 onward; copies received under MIT, including `v2.0.0`, retain their [MIT license](LICENSE-MIT) rights (see [NOTICE](NOTICE)).

## [2.0.0] - 2026-12-13

### Changed

- **Renamed to Upshot (#36).** First release under the Upshot name; replaced the earlier plugin and 1.x naming without aliases or migration (see [docs/renamed-in-2.0.md](docs/renamed-in-2.0.md)).
- **13 `upshot-*` skills (#30).** Renamed every skill with the `upshot-` prefix and merged the task-execution and code-review pairs into `upshot-tasks` and `upshot-review`.
- **Indexed plans and slice builds (#9, #12, #14, #16, #17, #20, #21, #25, #26).** Switched the plan workflow on via `docs/plans.md`, documented the slice format in [references/plan-format.md](references/plan-format.md), and coordinated slice PRs and Finish PRs with `upshot-build`.
- **Zero-install plan CLI (#9, #13).** Added `tools/upshot.mjs` (`plans check|status|ready`) runnable via pinned `npx github:octadecimal/upshot#<sha>`.
- **Out-of-the-box validation and packaging (#37, #40, #43, #54, #55).** Restricted runtime helpers to Node.js, Python, and Git standard libraries, moved diagrams to Mermaid, hardened preview launcher ownership checks, documented CI and merge-queue completion rules, added plugin directory packaging, and published `README.md`, `docs/`, `PRIVACY.md`, and `TERMS.md`.

[3.1.1]: https://github.com/octadecimal/upshot/compare/v3.1.0...v3.1.1
[3.1.0]: https://github.com/octadecimal/upshot/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/octadecimal/upshot/compare/v2.0.0...v3.0.0
[2.0.0]: https://github.com/octadecimal/upshot/releases/tag/v2.0.0
