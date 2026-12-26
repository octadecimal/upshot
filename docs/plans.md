# Planning index

Read this index first, then only the plans relevant to the task and their
explicit dependencies. Rules for writing plans and recording status live in
[AGENTS.md](../AGENTS.md). This index only routes: it carries no status.

## Areas

- Plan workflow
- Routing
- Install and release
- Dashboard
- Several machines

## Plan workflow

| Document | Read when |
| --- | --- |
| [Waypoint 2.0](plans/waypoint-2.md) | Working on plans and slices as a repo format, the plan tools, the planning index that turns the plan workflow on and declares slice fields, the build skill, the skills' names, the rename to Upshot, the README and the pages under `docs/` that it links, or what ships in 2.0.0 |
| [Adoption guide](plans/adoption-guide.md) | Working on `docs/adopting.md`: how a repository adopts the plan workflow, links to Upshot, and runs the pinned command |
| [Upshot init](plans/upshot-init.md) | Setting up the plan workflow or repairing its pinned command and CI integration |
| [Thread titles](plans/thread-titles.md) | Naming planning, build, batch, and slice threads so related work is recognizable |
| [Thread title stages](plans/thread-title-stages.md) | Titling threads by stage (`Brainstorm:`, then `Plan:`), the one host thread-tools table in `references/threads.md` that every harness on T3 Code uses, finding deferred thread tools by exact name before treating a capability as absent, and handing a long brainstorm's formal planning to a new `Plan:` thread before the brainstorm thread settles |
| [Build slice table](plans/build-slice-table.md) | Showing the full menu and accepting a pick when Build starts without named slices |
| [Planning dependencies and review fallback](plans/planning-and-review.md) | Identifying which slices can start together and continuing an approved Claude review when Fable is unavailable |
| [Automated plan and build workflow](plans/automated-plan-build.md) | Automating the brainstorm-to-frontier-plan handoff, local-first cross-provider adversary review and planner triage, Plan PR merge watch and auto-build launch, whole-plan wave scheduling, worktree subagent slice defaults, and promoting Gemini 4 Neon to the planner role |
| [Worktree cleanup](plans/worktree-cleanup.md) | Stopping task previews after merge, recovering interrupted worktree removals, and managing Rust build output across worktrees |
| [Upshot 5.0](plans/upshot-5.md) | Making builds faster and cheaper: parallel CI and exact-commit merges, the hub that registers plans, orders builds and limits running work, slice states read from Git, a thinner build coordinator, review by risk, simpler routing and fewer stops for the person |

## Routing

| Document | Read when |
| --- | --- |
| [Upshot 3.0](plans/upshot-routing.md) | Brainstorm, approved studies, Plan handoff, provider routing, Antigravity, learning, recovery and the read-only dashboard |
| [Routing evidence](plans/routing-evidence.md) | Feeding capacity, cost, curated profiles, stored preferences and learning into the routing selector, and routing ordinary delegation across providers |
| [Host-aware routing](plans/host-aware-routing.md) | Distinguishing which host serves a model, mapping host-specific quota pools and demand rates, blocking undocumented host-model pairs by default, and reserving fallback routes for independent reviews |
| [Routing defaults](plans/routing-defaults.md) | Comparing Sol and Terra for routine Codex work, choosing the default from trial results, and recommending optional cross-provider review during builds |

## Install and release

| Document | Read when |
| --- | --- |
| [Upshot update](plans/upshot-update.md) | Refreshing a local Upshot installation and updating the commit a repository pins for the Upshot command |
| [Upshot Release Skill](plans/upshot-release.md) | Using `upshot-release` for SemVer classification, website and docs updates, merge and publication approvals, plugin refresh, dashboard server rollout and downstream updates |
| [Plugin freshness](plans/plugin-freshness.md) | Resolving skills in handoffs, checking installed guidance before Plan hands off and Build starts, and refreshing local and linked installations after publication |
| [Antigravity plugin reliability](plans/antigravity-plugin-reliability.md) | Splitting `upshot-build` under Antigravity's 24,000-byte skill body budget with a CI guard, adding verified Antigravity plugin refresh across `upshot-update`, `guidance-preflight`, and `upshot-release`, and documenting T3 Code Antigravity ACP `--gemini-dir` isolation, `config/plugins.json` bridging, and linked-worktree `.git` pointer safeguards |
| [Upshot 3.0 README](plans/readme-3.md) | Writing the GitHub overview, feature examples, dashboard images, skill catalog and installation paths |

## Dashboard

| Document | Read when |
| --- | --- |
| [Work dashboard repair](plans/work-dashboard-repair.md) | Integrating the project slice browser and supplying verified assignment and capacity evidence |
| [Dashboard redesign](plans/dashboard-redesign.md) | Redesigning the work dashboard into a Command Center layout with plan-isolated slice views, interactive timeline, routing and learning insights, persistent normalized provider capacity, and an authenticated loopback settings API |
| [Dashboard freshness and build observations](plans/dashboard-freshness.md) | Reading fresh default-branch plans from local Git refs when a registered checkout lags behind, surfacing checkout staleness in the dashboard UI, resolving registered projects from linked worktrees, and publishing observations for inline build slices and cross-provider reviews |
| [Ad-hoc activity visibility in the work dashboard](plans/ad-hoc-activity.md) | Surfacing ad-hoc non-Upshot work across registered repositories via unbound T3 threads, opt-in Claude Code lifecycle hooks, passive read-only Git worktree inventory, and Command Center UI rendering |
| [Silent activity hooks and dashboard publishing reliability](plans/dashboard-hooks-reliability.md) | Opt-in silent turn-lifecycle hooks across Claude Code, Antigravity, and Codex under a unified `dashboard hooks` CLI, single-line `dashboard publish` and coordinator wiring, repo-pinned `plans` vs active-plugin `dashboard` CLI separation, and active-plugin dashboard launch with version-drift detection |
| [Timeline v2](plans/timeline-v2.md) | Upgrading the Command Center Timeline tab with merged plan/slice coloring, collapsible `Plan -> Slice -> Session/Task` hierarchy, multi-segment slice bars, `Color by` switching, milestone pins, concurrency sparkline, drag-to-zoom, live `Now` line, and Git-derived lifecycle timestamps |
| [Timeline and shell redesign](plans/timeline-redesign.md) | Redesigning the work dashboard's Timeline encoding, rows, header and inspector cards, folding the telemetry strip and view tabs into one top bar, and adding close, hide and overview states to the inspector rail (study `tl-redesign`, revision 2) |
| [Upshot 4.0 dashboard](plans/dashboard-4.md) | Building the always-on local dashboard app for PC and paired phone: its TypeScript toolchain and built files in `dist/`, server, sign-in and security model, live updates, quota collection, questions and replies, plan comments, Timeline, start at login, phone access, the 3.x cutover, and moving `tools/` to TypeScript |
| [Timeline queue](plans/timeline-queue.md) | Distinguishing queued slices from work running now, reporting explicit waits, and measuring queue and build time on desktop and phone |
| [Activity freshness](plans/activity-freshness.md) | Keeping independent T3 sessions current and explaining gaps in Running |
| [T3 activity beyond the worktree display limit](plans/t3-worktree-coverage.md) | Verifying active T3 checkouts beyond the first 32 linked worktrees for local and shared Running |
| [One Dashboard with the Retriever module](plans/one-dashboard.md) | Using the desktop Dashboard on every host, integrating shared work and Settings, and showing verified jobs and up to 72 hours of Timeline history |
| [Restore Dashboard and enrich Companion](plans/dashboard-restore.md) | Restoring compact desktop views and real dependency graphs, showing CI and subagents on both devices, and adding optional phone alerts for work blocked on you in Companion |
| [Hub view](plans/hub-view.md) | Building the Dashboard's Hub page for one project: its timeline of plans and one-offs, slices in waves, plan start dates, which slices count as open, evidence that a plan was replaced or is relied on, keeping one-offs, and T3 thread actions from the page |
| [Projects in one repository](plans/repository-projects.md) | Showing several projects of one repository as entries of their own in the Dashboard: the planning index's `## Projects` list, what belongs to which project, their counts, Hubs and links, and the T3 threads of their folders |

## Several machines

| Document | Read when |
| --- | --- |
| [Cross-machine activity](plans/cross-machine-activity.md) | Combining desktop and laptop work, identifying machines on plans and slices, managing pairing, project grants, plan sources and hosting in Settings → Machines, or preparing a shared Linux VPS for a private receiver |
| [Receiver dashboard and companion](plans/receiver-dashboard-companion.md) | Opening the full dashboard and Timeline or the read-only companion through private HTTPS shortcuts, and distinguishing live work from last-known plans, questions and quota when PCs stop reporting |
| [Receiver reliability](plans/receiver-reliability.md) | Diagnosing slow activity, missing questions, interrupted verification and stale chat decisions |
