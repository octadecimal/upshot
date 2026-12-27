# Changelog

All notable changes to Upshot are documented in this file.

## [5.4.0] - 2026-12-27

### Added

- **Several projects in one repository (#461, #463, #465).** A repository can list its projects in its planning index, and the dashboard shows each one as an entry of its own. A repository that lists none looks and works as before.
  - **List (#461).** Add a `## Projects` section to the planning index. `plans check` checks it.
  - **Views (#463).** The project picker and All projects group a repository's entries. Each has its own Plan, List, Board, Graph, Timeline, Running and Needs you views, and work that fits none is under **Not in a project**.
  - **Hub (#465).** Each project has its own Hub on the PC. The whole repository's Hub shows every project and is where you start threads.
- **The PC dashboard over Tailscale (#467).** Forward the dashboard's port with Tailscale Serve and open it from another device on your private tailnet. You still sign in, public Funnel requests are refused, and Upshot doesn't set up the forwarding for you.

### Fixed

- **Sharing approvals that ended by themselves (#470).** An approval to share a project with another machine now ends only when someone ends it, when the project is removed or no longer matches, or when Git clearly reports a missing, different or second address. A failed or unclear Git reading pauses sharing, which resumes by itself after a good one. The dashboard's log records why each approval ended, without names or addresses.

### Known limits

- **Approvals that are already gone (#470).** The update doesn't bring back an approval that ended earlier. Approve the project again in Settings → Machines.
- **Projects on a phone (#463, #465).** Phone-width views and a paired phone's Hub show the whole repository.
- **Relays that rewrite addresses (#467).** A relay that replaces the browser's address headers weakens the check for requests from other pages. Forward with Tailscale Serve directly.

### Maintenance

- **Checks (#464).** The Windows unit tests run in four parts.
- **Release instructions.** A maintainer can say once which dashboard servers every final release updates.
- **Plan records (#468).** Recorded the first three slices of repository projects.

## [5.3.1] - 2026-12-26

### Fixed

- **Dashboard freezes while sharing (#460).** On a PC that shares projects with another machine, the dashboard no longer stops answering for seconds at a time while it checks each project's Git address. It keeps its last reading for up to 60 seconds and renews it in the background. A changed address in a project's own Git settings, a moved folder or a new registration still stops the next send.

### Known limits

- **Git addresses set outside the project (#460).** A change in your global Git settings, or in a file that a project's settings include, can take up to 60 seconds to be noticed.

### Maintenance

- **Plan records (#458, #459).** Planned separate projects in one repository.

## [5.3.0] - 2026-12-26

### Added

- **Keep, attach and archive Hub items (#449, #452, #454, #453, #455).** The Hub can keep, attach and tidy up work that has no plan.
  - **Keep (#449, #452).** **Keep** turns recent activity into a one-off that stays after its session record is gone.
  - **Attach (#453).** **Attach to a plan…** links a one-off to its plan, and the plan's row lists what is attached to it. You can move it, detach it or undo.
  - **Suggested plan (#455).** A one-off can ask **Part of this plan?** and say why, from its branch or pull request. Choose **Attach**, **Keep as one-off** or **Not this plan**.
  - **Archive (#454).** **Archive** puts a plan or a one-off out of the way without deleting anything, and **Bring back** returns it.
- **The Hub on a phone (#448, #451).** On a paired phone, each project under Plans links to its Hub, which you can read there. T3 threads and kept items show only on the PC.
- **Hub keyboard shortcuts (#442).** `J` and `K` move, `Enter` opens, `Esc` closes, `/` goes to the filters and `N` goes to the box. The letter keys can be turned off.
- **Move a project (#444).** `upshot dashboard move <project> <new folder>` keeps a project's records when its folder was moved or renamed, and the Hub says when a registered folder is missing.
- **Sessions in `hub status` (#446).** It lists each plan's sessions, everything that waits for you in one list, and how many slices run.
- **A limit on slices at once (#450).** `upshot hub limit` sets how many slices all builds on a computer run together, 3 by default. `upshot hub status` shows who holds a slot and which builds wait.
- **Antigravity refresh (#447).** An Upshot refresh also updates an installed Antigravity copy, from the checkout that Codex or Claude Code registers or a folder that you name.

### Changed

- **Antigravity in T3 Code (#439).** Manual setup steps let its sessions discover an installed Upshot. A session no longer takes the default `~/.gemini` copy for the active one without proof.
- **Removing a project (#449).** `upshot dashboard remove` also deletes the Hub's records of that project, with the dashboard running or stopped.
- **`measure` (#445).** It now says that token use is unknown.

### Fixed

- **Cleanup of replaced files (#437).** Worktree cleanup refuses a file or folder that something else replaced after its check. On Windows it also refuses a junction that names a volume instead of a drive letter. Until now, cleanup could delete the files behind such a junction.

### Known limits

- **Older copies after a move (#444).** After `dashboard move`, Upshot 5.2.0 or older on the same PC stops reading every project until it is updated.
- **The dashboard's data file (#449, #453).** Once 5.3.0 has opened it, an older Upshot on the same PC leaves it as it is and asks you to update.

### Maintenance

- **Planning and build records (#436, #440, #441, #445, #456).** Recorded what 5.0 met of its targets and settled the open Hub and 5.0 slices.
- **Website and tests (#438, #443).** The site shows the 5.2 dashboard and the Hub, and a flaky Hub test no longer depends on server deadlines.

## [5.2.0] - 2026-12-25

### Added

- **Work with T3 threads from the Hub (#424, #428, #429, #430, #433).** The Hub has a switch for T3 actions, off at first. It needs the T3 Code desktop app on Windows and works only on this PC's own page.
  - **Read (#424).** The timeline also shows the project's T3 threads. Open one to read its last six messages.
  - **Start (#428).** Type an idea, a fix or a question in the box above the timeline and press Enter to start one thread.
  - **Reply (#429).** Write below an opened thread to reply, or to answer the one question that waits.
  - **Find and recover (#430).** The box points to plans and threads you already have. A start that "may have started" offers **Look for it in T3 Code** and **Start another anyway**.
  - **Build and approve (#433).** An open plan's slices offer **Build this slice**. An opened thread with an open pull request offers **Tested, merge**. A code in the message lets the thread check that you pressed it, with `dashboard hub-sent`.

### Changed

- **Cleanup of large checkouts (#427, #431).** `worktrees sweep --apply` no longer stops Git after three seconds while it removes a checkout. When reading the files takes longer than five minutes, it saves its checks. In both cases, repeat the command with fresh observations to finish.
- **Stricter cleanup (#427).** Cleanup refuses when the assignment ledger names another pull request or head, and on a file system that reports no creation time. A sweep names each path that it could not inspect and still lists the leftovers elsewhere. The [cleanup guide](docs/worktree-cleanup.md) explains each refusal.

### Fixed

- **T3 read failures (#425).** Projects no longer show "T3 read failed" because a coordinator waits on workers, or because a busy PC takes more than four seconds to list a long thread history.
- **Hub readings (#432).** A slice that names its own active plan as its replacement no longer makes other plans' links unclear. **Relied on by** marks replaced plans, and the count of open plans says "at least" when a slice could not be read.

### Maintenance

- **Planning and build records (#423, #426, #434).** Planned the Hub's thread actions and recorded the slices that this release builds.

## [5.1.0] - 2026-12-24

### Added

- **Hub view in the PC Dashboard (#395, #396, #397, #398, #399, #400, #410, #412, #413).** A new Hub tab shows a project's plans in one timeline: their waves of slices, what relies on them, what replaced or retired them, recent work with no recorded plan, a filter for plans still open and color by area. Phones and private receivers do not receive it.
- **Plan registry and intake (#403).** The planning index can declare areas, and plans can name an area and the plan they follow. Planning shows an area's open work and asks whether to add to it.
- **Plan lineage statements (#413).** Plans accept `Replaced by`, `Retired` and `Affects` header lines.
- **Keeping behavior in replacements (#404).** A plan that replaces something members use records its behavior and what is kept, changed or dropped.
- **Build planning commands (#407).** `build plan` shows which slices can run together and `build prompt` drafts a slice's assignment.
- **Routing preferences and `route` (#405).** Preferences can hold rules for each role, quota floors, quota pace and credit deadlines. `route <role>` shows the resulting order. Update every Upshot copy before adding the new fields.
- **Remembered review answers (#409).** Upshot remembers the plan and build review choice for each project.
- **`hub status` (#421).** One command lists every plan by area with its goal, dates and open slices.

### Changed

- **A merged plan authorizes its build (#417).** No separate status pull request records it. A build claims a slice by creating its branch on the remote, slice pull requests leave the plan file alone, and the build's Finish pull request writes their summaries. A plan also proposes which slices merge on green, and merging the plan accepts that. Check the proposals before you merge a plan.
- **Review depends on risk (#414).** In a build where you accepted independent review, a contributor-only slice with no named risk gets none, a slice members see gets one and a slice with a risk gets two. A risky slice waits for you when a required review did not run. Plans accept `Risk` and `Touches`; older pinned commands reject them, so update a project's pin first. `plans stale` and `plans touches` are new.
- **Plan states come from Git (#408).** Status and dates come from the default branch's history, a pushed branch shows a slice as in progress (#417), and a reverted delivery is shown as such.
- **Review before full CI, and grouped testing (#406).** A slice's review finishes on the draft, and several slices that need testing share one checklist and preview.
- **Shorter guidance (#418, #419).** A build coordinator reads about half as much. Routing guidance is two pages instead of eight.

### Known limit

- **Planning index below the repository root (#408).** Plan history is read only when `docs/plans.md` is at the root of a full Git repository. In a subfolder, a shallow clone or a folder with no Git history, slices show as `unconfirmed` and none is ready to start.

### Maintenance

- **Planning and build records (#401, #402, #411, #415, #416, #420).** Recorded the remaining Upshot 5.0 and Hub view builds, the start of the `hub status` slice and a proposed Hub follow-up.

## [5.0.0] - 2026-12-23

### Added

- **Offline CI baseline (#377).** Contributors can run `node app/cli/entry.ts measure` from a development checkout to measure CI runs and slice outcomes from exported GitHub data.

### Changed

- **Parallel validation (#378).** Validation jobs run side by side. Both required checks now cover the full run, including the `npx` and receiver systemd jobs.
- **Fast checks on drafts (#385).** Draft pull requests run lint, type checks and unit tests. Marking a pull request ready starts full CI under the required check names.
- **Direct slice merges (#391).** The host must match the full commit SHA cleared for merge. A new push requires fresh clearance. Direct slice merges no longer use native auto-merge.

### Maintenance

- **Planning and build records (#375, #376, #388, #389, #390, #392, #393).** Recorded the Upshot 5.0 CI build, the Hub proposal, and the slices selected for the Hub build.

## [4.5.0] - 2026-12-22

### Added

- **Shared plan details (#364, #370).** Browse approved slice summaries, dependencies, readiness and merge policy in the shared Dashboard. The inspector shows the source and distinguishes current details from saved copies.
- **GitHub checks and subagents (#361, #367, #370).** See verified running subagents and current-head GitHub checks for linked slice pull requests. A private receiver with GitHub access can refresh checks while the source PC sleeps. With previously approved plan sharing, compatible sources automatically share check results and links with paired viewers. To opt out before upgrading, turn off **Share plan details** for the project under **Settings → Machines** on the source PC. See [GitHub checks for a slice](docs/work-dashboard.md#github-checks-for-a-slice).
- **Companion blockers and catch-up (#366, #372).** See confirmed requests to test, decide or approve at the top of Running and Needs you, with who needs to act and where to respond. Catch up on recent shared changes and open permitted plan and check details from the phone.
- **Optional Companion alerts (#371).** Enable alerts per paired device from Companion's Receiver screen and optionally set quiet hours. Alerts use the browser's push service and cover newly confirmed blockers.

### Changed

- **Dashboard layout (#362, #363, #370).** Restored the compact header and Timeline, List and Board layouts, dependency Graph, and plan inspector across local and shared views.

### Fixed

- **Receiver refresh and coverage (#360, #365, #368).** Keep other projects moving when a grant stalls and recover from transient verification timeouts. Show question coverage separately from activity, keep verified work visible during partial reads, and explain gaps by project and source.
- **Chat decision recovery (#359).** The owning session can reconcile a confirmed chat decision with the exact revision of an open Dashboard question after resuming.

### Maintenance

- **Build and plan closeout (#355, #356, #357, #358, #369, #373).** Recorded and closed the receiver reliability and Dashboard restoration builds.

## [4.4.0] - 2026-12-22

### Added

- **Shared Dashboard and Retriever (#348, #349, #352).** Use the desktop Timeline for verified live work and waits, check source freshness and coverage in Retriever, and browse shared Board, List and Plan layouts with a slice inspector. Needs you and Quota show approved snapshots.
- **Private Timeline history (#347, #350, #351).** Browse up to 72 hours of recorded work alongside live work, filter by reporting source, and inspect coverage and gaps. Source owners can opt out of sharing Timeline history in Machines settings.
- **Companion phone layout (#345).** Use compact Running and Needs you cards and bottom navigation on phones. Companion retains its separate private shortcut.

### Fixed

- **Verified live activity (#346).** Keep verified jobs visible during partial reads and oversized reports, and disclose incomplete live coverage.

### Maintenance

- **Planning and CI (#342, #343, #344, #353).** Record and close the One Dashboard build. Skip installed runtime tests for docs-only pull requests.
- **Guarded receiver rollback (#352).** Preserve current revocations. If a prior build cannot read newer permission records, keep access blocked until a compatible build or the documented offline reset can use the current revocations. See the [receiver runbook](docs/receiver-systemd.md#withdraw-roll-back-or-remove).

## [4.3.1] - 2026-12-21

### Fixed

- **T3 monitor waits (#339).** A wait confirmed by both sides to be monitoring only no longer counts as a failed T3 activity poll.
- **Shared Plans (#340).** Share plans with valid letter slice IDs and preserve their original case.

## [4.3.0] - 2026-12-21

### Added

- **Private receiver dashboard and companion (#329, #333, #334, #336).** Browse the full read-only dashboard, see current work and waits in Timeline, or open the compact companion on a phone or desktop. The receiver root now opens Plans. Existing Running bookmarks at `/running` still work.
- **Private HTTPS shortcuts (#322).** Optionally redirect browsers to the receiver dashboard or companion.
- **Receiver coverage and snapshots (#325, #327, #330, #331, #332, #335).** Distinguish live reports from separately approved last-known plan, outstanding question and quota snapshots. The receiver shows their source and age and applies the approved scope and retention.
- **Synthetic receiver demo (#328).** Explore receiver views and coverage states with invented data.
- **Dashboard rollout procedure (#326).** Maintainers can opt in to an ordered rollout of a published release to existing dashboard servers.

### Fixed

- **T3 session coverage (#321).** Show sessions from worktrees beyond the dashboard's display cap.

### Documentation

- **Planning and closeout (#317, #318, #319, #320, #323, #324, #337).** Record T3 coverage, receiver and rollout work and close out the receiver plan.

## [4.2.1] - 2026-12-20

### Fixed

- **Feasibility evidence (#307).** Carry recommendations and open choices from brainstorming into planning and review. Compare replacements against the validated default and verify functionality, design fidelity and product quality separately.

### Documentation

- **End-to-end test selection (#314).** Choose local browser journeys based on the change and preserve full CI coverage.

## [4.2.0] - 2026-12-20

### Added

- **Cross-machine activity (#302, #303, #304, #306).** Combine live work on paired machines, manage sharing in Machines settings, and revoke access when needed.
- **Private receiver hosting and plan summaries (#305, #309, #311).** Host combined activity on a private VPS, opt in to sharing plan summaries, and manage viewers and plan sources.
- **Private receiver setup with systemd (#308).** Install the receiver as a socket-activated service under a dedicated account. The [setup and rollback guide](docs/receiver-systemd.md) documents the isolated Linux acceptance checks, including a cold boot of the same guest.
- **Live activity and Timeline queues (#295, #296).** Follow independent local T3 sessions and distinguish queued slices from verified running work.
- **Shared slice pull requests (#310).** Repositories can opt into one pull request for eligible slices that need to be verified and reverted together. Each slice keeps its own acceptance checks and approval requirements.

### Fixed

- **Dashboard freshness (#294, #300).** Explain gaps in Running and read upstream plans when local plan files are absent.

### Documentation

- **Build and plan records (#297, #298, #299, #301, #313).** Record the Timeline queue and activity freshness, and mark all eight cross-machine activity slices complete.

## [4.1.0] - 2026-12-20

### Added

- **Verified local worktree cleanup (#283, #285).** The bundled command now records disposable build output, applies cleanup to one verified worktree, and supports recovery after interrupted removals. Delivery and settlement use the cleanup workflow. Upshot 4.0.0 shipped only dry-run inventory. If Git removal times out or leaves a partially deleted checkout, inspect the checkout and its Git registration manually before retrying. See [Local worktree cleanup](docs/worktree-cleanup.md).

### Fixed

- **Dashboard header (#289).** Restore the Upshot logo.

### Documentation

- **Plan updates (#286, #287, #288, #290, #291, #292).** Record the completion of the worktree cleanup plan and proposed follow-ups, plan and start work on continuous T3 activity and clearer Running messages, and plan and start work on separate Timeline queue and build states.

## [4.0.0] - 2026-12-20

### Breaking changes

- **The live dashboard replaces the 3.x preview (#271).** Run `upshot dashboard` to open the app or `upshot dashboard serve` to print a one-use sign-in link. Bookmark the new page after signing in. In scripts, drop `next`, replace `snapshot --stage` with `serve`, and use `--demo` for sample data. The snapshot command and standalone slice browser remain available. See [Moving from the old page](docs/work-dashboard.md#moving-from-the-old-page).
- **Upgrade and rollback.** Existing projects, work observations, capacity records, and preferences carry forward. To return to 3.5.0, turn off phone access while the 4.0 server is running if you enabled it, disable start at login if enabled, then stop 4.0 and install the v3.5.0 tag from a separate checkout. Keep your dashboard data. Questions, phone pairings, and quota reader settings stay in the 4.0 database for a later upgrade. Follow [Return to 3.5](docs/install.md#return-to-35).

### Added

- **Local app and live updates (#248, #251, #256).** The dashboard runs as a local web app with browser sign-in and shows when its connection goes stale.
- **Project views and Timeline (#257, #259, #263).** Browse projects in Overview, List, Board, and Graph. Inspect work on the desktop Timeline and use the Timeline on a phone.
- **Timeline detail (#216, #221, #225, #226, #227, #233, #239).** Added the version badge, plan and slice milestones, phase bars, zoom and concurrent work, color controls and bottleneck badges, collapsible ad-hoc work, and running bars that extend to Now.
- **Questions and plan feedback (#254, #258, #260, #272).** Route agent questions to the dashboard, answer them from the app or inbox commands, follow what happened to replies, and comment on plans.
- **Running work, quota, and settings (#255, #261, #262).** View active work, enable local provider quota readers, and manage dashboard preferences and insights.
- **Windows startup and phone pairing (#253, #265).** Opt in to start at Windows login and pair a phone over private Tailscale Serve.
- **Activity hooks and publishing (#222, #223, #224, #228, #229).** Added single-line dashboard publishing, active-plugin launcher and build-drift checks, a shared hook contract, and opt-in native activity hooks for Antigravity and Codex.
- **Agent handoffs and routing (#235, #241, #242, #252).** Start slices at the routine tier, reserve the costliest planner, resolve thread tools once per host, use stage-based titles, hand long brainstorms to a planning thread, and verify the thread before recording a build pick.
- **Release and worktree tools (#274, #282).** The release workflow supports betas. Worktree inventory reports local Git worktrees and removal remnants without writing to disk or removing anything.

### Changed

- **Dashboard build and TypeScript (#246, #249, #276, #279).** Added the committed dashboard build, typed data contracts, and demo data, and moved the plan, routing, and dashboard libraries to TypeScript.
- **CI and test reliability (#247, #250).** Removed runner-speed assumptions from settle and idle tests, eliminated duplicate pull request runs, and shortened docs-only checks.

### Fixed

- **Antigravity quota reads (#264).** Accept the provider's actual quota response format.

### Documentation

- **Dashboard plans (#217, #218, #230, #231, #237, #244, #245, #280).** Recorded Timeline v2, Timeline and shell redesign, and the 4.0 dashboard plan, including progress, follow-up, and completion.
- **Hook and provider plans (#219, #220, #232, #234).** Tracked activity hook and dashboard publishing reliability, and planned Antigravity plugin reliability.
- **Thread stages and routing defaults (#236, #240, #243, #268, #273, #275, #278).** Tracked thread-title stages and routing defaults, and documented how to recommend independent review and record review consent at the build pick.
- **Worktree cleanup plans (#266, #267, #269, #270, #277, #281).** Documented preview shutdown, task preview release, Rust build-output choices, and progress on safe worktree cleanup.

## [3.5.0] - 2026-12-18

### Added

- **Portable skill and file handoff resolution (`plugin-freshness/1`, #213).** Updated handoff rules in [references/threads.md](references/threads.md#skills-in-a-handoff) and provider guides (`references/providers/claude-code.md`, `references/providers/codex.md`, `references/providers/antigravity.md`) so handoffs name skills and Upshot files neutrally without embedding versioned plugin cache paths, and receivers resolve and corroborate their own active plugin root; added scenarios `SH1`–`SH6` and package test coverage.
- **Guidance freshness preflight before build handoff and startup (`plugin-freshness/2`, #212).** Added [references/guidance-preflight.md](references/guidance-preflight.md) and wired `upshot-plan` and `upshot-build` to check the session's active installation once per run against the latest published release tag, refresh confirmed stale guidance from a verified local source without pulling unreleased commits, reread session guidance from the verified root, and honor `no update` opt-out; updated `docs/install.md`, `PRIVACY.md`, `tests/scenarios.md`, and `tests/test_package.py`.
- **Automatic post-publication installation refresh in `upshot-release` (`plugin-freshness/3`, #211).** Updated `.agents/skills/upshot-release/SKILL.md` so confirmed `octadecimal/upshot` release publications automatically refresh existing Upshot installations on the publishing machine and every reachable linked T3 environment discovered via `t3_environment_links` with per-target commit verification and outcome reporting (`current`, `refreshed`, `skipped`, `blocked`, `failed`); added scenarios `RU1`–`RU9` and updated `PRIVACY.md`.

### Changed

- **Plugin freshness plan completion (#214).** Marked [docs/plans/plugin-freshness.md](docs/plans/plugin-freshness.md) complete and promoted the Slice 1 handoff rule into Decisions.

## [3.4.1] - 2026-12-18

### Changed

- **Plugin freshness plan (#208).** Added [docs/plans/plugin-freshness.md](docs/plans/plugin-freshness.md) to the planning index (`docs/plans.md`) and noted its supersession of installation-refresh propagation in [docs/plans/upshot-release.md](docs/plans/upshot-release.md).

## [3.4.0] - 2026-12-18

### Added

- **Ad-hoc session observation schema, write locking, and snapshot deduplication (`ad-hoc-activity/1`, #201).** Added `kind: "session"` support (`source: "t3" | "claude-hook"`), SHA-256 `sessionKey`/`worktreeKey` correlation digests, per-record timestamps, monotonic `sequence` ordering (`compareAttempts`), private exclusive `<run-id>.lock` write serialization, 200-entry bounded retention for session-only run files, `linkedWorktreeKey()` in `tools/dashboard/registry.mjs`, `--worktree PATH` on `upshot dashboard publish`, overlay/API parity, 3-tier deduplication precedence in `tools/dashboard/snapshot.mjs`, and strict incomplete-coverage preservation.
- **Unbound T3 thread discovery and explicit `dashboard t3-publish` (`ad-hoc-activity/2`, #202).** Extended `tools/dashboard/t3-reconciliation.mjs` with `{ includeUnbound: true }` transient overlay discovery (keeping default `reconcileT3Observations()` bound-only and read-only) and explicit `upshot dashboard t3-publish FILE` (`publishT3Sessions()`) persisting sanitized sessions under a deterministic per-project run file using strictly safe synthesized branch/worktree labels (never raw thread titles, paths, or prompts).
- **Opt-in Claude Code lifecycle activity hook and `dashboard hooks` CLI (`ad-hoc-activity/3`, #203).** Added default-off, fast-exit `scripts/claude-activity-hook.cjs` (`UserPromptSubmit`, `Stop`, `SessionEnd`), `tools/dashboard/hooks-config.mjs`, `upshot dashboard hooks status|enable|disable`, `UPSHOT_CLAUDE_ACTIVITY_HOOK` override precedence, `.claude-plugin/plugin.json` wiring, and five-path Codex ZIP exclusion updates in `docs/install.md` and `tests/test_package.py`.
- **Passive read-only Git worktree inventory (`ad-hoc-activity/4`, #200).** Added `tools/dashboard/worktrees.mjs` (`inspectProjectWorktrees()`) and fail-closed filter enumeration (`resolveDisabledFilterConfigArgs()`) in `tools/dashboard/plan-source.mjs` to attach display-safe `project.worktrees` and `project.sources.worktrees` (capped at 32 linked worktrees, excluding primary/bare checkouts, UNC paths, and unrelated repos) without altering `activeCount.verified`.
- **Command Center UI for ad-hoc sessions and passive worktrees (`ad-hoc-activity/5`, #204).** Rendered distinct violet `Session` pills, badges, and `T3` / `Claude Code` source labels across Telemetry, Timeline, and Task Inspector with stable opaque `task.id` selection across multi-turn refreshes, hidden-sessions notices under plan filters, muted Overview worktree chips, and a collapsible Linked Worktrees drawer in Project view under strict zero-DOM-sink guards.

### Changed

- **Ad-hoc activity plan and website polish (#198, #199, #205, #206).** Completed [docs/plans/ad-hoc-activity.md](docs/plans/ad-hoc-activity.md), promoted three plan rules from merged slices into Decisions, and spanned the install card across full content width on `site/index.html`.

## [3.3.0] - 2026-12-17

### Added

- **Built with Upshot badges and documentation (#196).** Added four self-contained SVG badge styles under `assets/badges/` (`built-with-upshot-pill.svg`, `built-with-upshot-split.svg`, `built-with-upshot-card.svg`, `built-with-upshot-light.svg`), documented copyable Markdown/HTML/CSS snippets in [docs/badges.md](docs/badges.md), linked Badges from `README.md` and `site/index.html`, published `assets/badges/*.svg` via `.github/workflows/pages.yml`, and added badge validation in `tests/test_package.py`.

### Changed

- **Release skill tag-fetch hardening (#195).** Updated `.agents/skills/upshot-release/SKILL.md` to require fetching remote tags (`git fetch <remote> <branch> --tags`) and verifying host releases before classifying a release range.

## [3.2.0] - 2026-12-17

### Added

- **Command Center work dashboard (`dashboard-redesign/3`, #164).** Rebuilt the browser dashboard shell with a sticky top header, project and plan switchers, live segmented provider capacity meters with reserve markers and unknown-capacity hatching, compact coverage/source status popover pill, All-projects overview, visibility-aware auto-refresh (`Off / 30s / 60s / 5m`, default `60s`), dynamic single-link asset staging, and a frozen Shell C panel host contract under a strict zero-`'unsafe-inline'` CSP.
- **Persistent normalized provider capacity and enriched snapshots (`dashboard-redesign/1`, #162).** Added `tools/dashboard/capacity-store.mjs` (`~/.upshot-dashboard/capacity/` with deterministic `provider` + SHA-256(`scope`) keying, 7-day auto-pruning, 1h–7d stale retention, and `mergeCapacityEvidence` deduplication), `tools/dashboard/ui-prefs.mjs`, `dashboard capacity save|list|clear` CLI commands, `--synthetic` and opt-in `--insights` snapshot flags, display-safe `subscription`/`rationale`/`learning` retention in `tools/dashboard/observations.mjs`, and `buildDashboardInsights`.
- **Authenticated loopback dashboard API (`dashboard-redesign/2`, #163).** Added the dashboard API and loopback server enforcement in `skills/upshot-plan/scripts/server.cjs` exposing `GET /api/snapshot`, `POST /api/settings`, `POST /api/learning`, and `POST /api/capacity` gated by session cookie, server-derived loopback `Host`/`Origin`, `Sec-Fetch-Site`, per-session `X-Upshot-CSRF`, strict CSP, `expectedRevision` `409` conflict detection, monotonic read-only flooring, and atomic private writes to personal local files only.
- **Plan-isolated List, Board, and Graph with docked inspector (`dashboard-redesign/4`, #166).** Upgraded the slice browser with per-plan progress bars, `Open only` defaults with `Include merged`, quick search, independently scrollable viewport-capped Board lanes with collapsible `Merged` grouping, plan-scoped Graph with transitive upstream/downstream dependency highlighting, docked sticky right-rail inspection, and preserved standalone `upshot dashboard slices` compatibility.
- **Interactive Timeline view (`dashboard-redesign/5`, #165).** Upgraded the timeline with `30m · 2h · 6h · 24h · All` (30-day cap and untimed fallback) range selection, `Local / UTC` formatting, active-first pinning with collapsible history, plan filtering via `task.sliceRef`, minimum visible bar clamping, focus/scroll preservation, and one-click slice jumps.
- **Routing & Learning Insights and validated Settings editor (`dashboard-redesign/6`, #167).** Added two panels surfacing 95% Wilson CI learning bars, merged routing policy stack with live timed-override expiry countdowns, curated model profiles, raw-JSON personal routing edits preserving unmanaged keys, learning toggles/forget/reset controls, per-pool manual capacity readings, and UI preferences.
- **Dashboard freshness and worktree resolution (`dashboard-freshness/1`, `dashboard-freshness/3`, #171, #172, #173, #174, #178).** Added fresh default-branch plan reading from local Git refs (`tools/dashboard/snapshot.mjs`), worktree project resolution, and complete build observation publishing.
- **Automated plan and build workflow (`automated-plan-build/1`–`4`, #176, #179, #181, #183, #192, #193).** Added whole-plan auto-scheduling and worktree subagent defaults (`upshot-build`), fresh-context planner, local-first adversary review and triage, Plan PR watch, merge safety valve, and post-merge auto-build handoff (`upshot-plan`).
- **Static website and Pages workflow (#175, #180, #186, #188).** Added the `site/` static website (`upshot-plugin.com`) and `.github/workflows/pages.yml` GitHub Pages deployment workflow.
- **Repo-local `upshot-release` skill (`upshot-release/1`, #184, #185, #189, #191).** Added the four-gate release skill and placed it at `.agents/skills/upshot-release/SKILL.md` to preserve the shipped 16-skill catalog.

### Changed

- **Dashboard redesign plan and docs (#160, #161, #168).** Added and completed [docs/plans/dashboard-redesign.md](docs/plans/dashboard-redesign.md), updated `PRIVACY.md`, `docs/work-dashboard.md`, `references/routed-assignments.md`, and `tests/scenarios.md` (`WD9`–`WD11`).
- **Gemini 4 Neon planner promotion (#182).** Promoted Gemini 4 Neon to the planner role in `tools/routing/profiles.mjs`.
- **README screenshots and website link (#187).** Updated `README.md` dashboard screenshots and added the website link.

### Fixed

- **Mobile dashboard responsiveness and inspector sheet (#170).** Improved mobile layout responsiveness and inspector sheet behavior in the dashboard.
- **Duplicate slice view switcher (#194).** Hid the duplicate slice view switcher in the Command Center shell.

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

[4.2.0]: https://github.com/octadecimal/upshot/compare/v4.1.0...v4.2.0
[4.1.0]: https://github.com/octadecimal/upshot/compare/v4.0.0...v4.1.0
[4.0.0]: https://github.com/octadecimal/upshot/compare/v3.5.0...v4.0.0
[3.5.0]: https://github.com/octadecimal/upshot/compare/v3.4.1...v3.5.0
[3.4.1]: https://github.com/octadecimal/upshot/compare/v3.4.0...v3.4.1
[3.4.0]: https://github.com/octadecimal/upshot/compare/08da6a53738b82378d1e496ef9694f0af0130fa6...v3.4.0
[3.3.0]: https://github.com/octadecimal/upshot/compare/ab8b27680facdcb1e03bffb11f8153986707a925...v3.3.0
[3.2.0]: https://github.com/octadecimal/upshot/compare/v3.1.1...ab8b27680facdcb1e03bffb11f8153986707a925
[3.1.1]: https://github.com/octadecimal/upshot/compare/v3.1.0...v3.1.1
[3.1.0]: https://github.com/octadecimal/upshot/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/octadecimal/upshot/compare/v2.0.0...v3.0.0
[2.0.0]: https://github.com/octadecimal/upshot/releases/tag/v2.0.0
