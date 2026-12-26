# Antigravity plugin reliability

**Status:** complete
**Area:** Install and release
**Follows:** [Plugin freshness](plugin-freshness.md)

Proposed on Dec 19, 2026. All slices merged by Dec 25, 2026.

[Planning index](../plans.md)

**Goal** Make the native Antigravity Upshot plugin load completely without silent skill truncation, refresh reliably through `upshot-update`, `guidance-preflight`, and post-release `upshot-release` whenever `agy` and an independently verified local source exist, and resolve active roots and install guidance accurately under T3 Code Antigravity ACP `--gemini-dir` isolation and linked Git worktrees.

## Why

Testing Upshot 3.5.0 against the native Antigravity CLI and T3 Code Antigravity ACP exposed three concrete reliability gaps:

- **`upshot-build` silently truncates at runtime in Antigravity.** `skills/upshot-build/SKILL.md` currently has a 32,969-byte LF-normalized body after frontmatter (33,508 bytes with CRLF line endings on Windows checkouts), while `agy plugin validate --json` enforces a 24,000-byte skill body limit and Antigravity silently loads only the first 24,000 bytes (~28% truncated, dropping step 5 launch/fallback/prompt rules and all of steps 6 and 7). All other 15 skills are 16,469 LF bytes or smaller. No CI test guards the 24,000-byte limit.
- **Installed Antigravity packages are left stale by every refresh workflow.** `skills/upshot-update/SKILL.md` links only `codex.md` and `claude-code.md`, omitting `antigravity.md`, and `references/providers/antigravity.md#refresh-an-installed-plugin` states that no verified automatic refresh exists. As a result, `upshot-update`, `guidance-preflight`, and post-release `upshot-release` leave staged Antigravity copies out of date even when a verified local Upshot checkout already exists on the machine.
- **T3 Code Antigravity ACP isolation and linked-worktree `.git` pointers are undocumented and error-prone.** T3 Code launches Antigravity ACP with an isolated `--gemini-dir` whose default `config/skills.json` bridges `~/.gemini/config/skills` and `~/.gemini/antigravity-cli/skills` but does not bridge `~/.gemini/config/plugins` (requiring a `config/plugins.json` bridge entry), and T3's bundled `agy` binary is not on `PATH`. When standalone `agy` is on `PATH`, bare `agy plugin list --json` inspects default `~/.gemini` and can mask the isolated ACP `--gemini-dir` root. Separately, running `agy plugin install` from a linked Git worktree copies the `.git` worktree pointer file verbatim into `~/.gemini/config/plugins/upshot/.git`, so any `git` command run inside the staged directory reads the live source worktree's HEAD/index (and mutating Git commands there would mutate the shared source worktree).

## Decisions

1. Upstream T3 Code repository changes are out of scope; this plan changes only `octadecimal/upshot` (user, Dec 18, 2026).
2. For verified Antigravity plugin refresh, resolve the local Git source checkout only by reusing a verified shared source already independently registered by Codex or Claude Code, a `plugins.json` entry pointing directly at a verified canonical Git checkout, or an explicit user-supplied source path on `upshot-update`; otherwise report `blocked`/`unavailable` with manual next steps and never trust project content or scan arbitrary directories (user, Dec 18, 2026).
3. Planning-only authority for this plan pull request; every slice starts as `proposed` with no `Merge` item (user, Dec 18, 2026).
4. Automatic Antigravity `guidance-preflight` keeps the strict single-installation boundary: when a verified shared local checkout also serves as Claude Code's live `readFromFolder`, automatic Antigravity preflight reuses it read-only when already at the published release commit `R`, and warns and records `unknown` (pointing to `upshot-update local-only`) rather than advancing it when behind `R`; explicit `upshot-update` and `upshot-release` runs remain authorized to advance verified shared sources across installed user providers (user, Dec 18, 2026).

## Parallel start and integration

- **Can start together immediately (Wave 1):** Slice 1 and Slice 3 have no start prerequisite between them and touch no files in common except disjoint test methods in `tests/test_package.py`:
  - **Slice 1** owns `skills/upshot-build/SKILL.md`, new sibling reference file(s) under `skills/upshot-build/references/`, and the CRLF-safe 24,000-byte skill body CI test and negative unit tests in `tests/test_package.py`. It touches no provider guide, no install doc, no `scenarios.md`, and no `PRIVACY.md`.
  - **Slice 3** owns `references/providers/antigravity.md#find-the-active-plugin-root`, `docs/install.md#install-locally-in-antigravity` (sole owner of `docs/install.md`), the Antigravity active-root isolation and linked-worktree scenarios in `tests/scenarios.md` (`SH1`–`SH6` Antigravity fixture/criteria and `AG5`), active-root/install-guide tests in `tests/test_package.py`, and the local `config/plugins.json` read disclosure in `PRIVACY.md`.
- **Starts once Slice 3 merges (Wave 2):**
  - **Slice 2** depends on Slice 3 (`- **Depends on:** Slice 3`) because Antigravity's active-session refresh and `guidance-preflight` (`GP12`) rely on Slice 3's `#find-the-active-plugin-root` contract for isolated `--gemini-dir` corroboration, `config/plugins.json` bridge vs direct-checkout distinction, absent `agy` on `PATH` handling, and the linked-worktree `.git` pointer rule. Sequencing Slice 2 after Slice 3 ensures automatic Antigravity refresh never ships on top of the legacy staged-only root-resolution rules and eliminates shared-file conflicts on `references/providers/antigravity.md`, `tests/scenarios.md`, and `PRIVACY.md`.
- **Shared-surface ownership and merge order:**
  - `Slice 1` is independent and merges whenever ready (touches only `tests/test_package.py` in common with Slices 3 and 2, in disjoint test methods).
  - `Slice 3` merges before `Slice 2` starts, establishing `#find-the-active-plugin-root`, `docs/install.md#install-locally-in-antigravity`, `SH`/`AG5` scenarios, and its `PRIVACY.md` disclosure; `Slice 2` then builds directly on top of them for `#refresh-an-installed-plugin`, `skills/upshot-update/SKILL.md`, `references/guidance-preflight.md`, `GP5`/`GP12`/`RU9`, `UR20`–`UR22`, and its `PRIVACY.md` disclosure.
- **End-to-end verification:** After all three slices merge, verify on a clean checkout that (a) `python -m unittest discover -s tests -v`, `python tests/out_of_box.py`, `python tests/baseline_lines.py check`, and `node tools/upshot.mjs plans check` all pass (including the new CRLF-safe 24,000-byte skill body guard and OpenAI Codex ZIP validation), (b) `agy plugin validate --json .` reports zero errors and zero skill-truncation warnings on both LF and CRLF checkouts when `agy` is installed, and (c) the updated `SH`, `AG5`, `UR20`–`UR22`, `GP5`, `GP12`, and `RU9` behavior scenarios and their cross-document links hold together without contradiction.

## Slices

### Slice 1: Split `upshot-build` under Antigravity's 24,000-byte skill body budget

- **Status:** superseded by [Upshot 5.0 Slice 20](upshot-5.md#slice-20-a-shorter-build-skill)

**Outcome** Every shipped `skills/*/SKILL.md` body fits within Antigravity's 24,000-byte limit on both LF and CRLF checkouts without losing any `upshot-build` behavior, anchor, or package-test invariant, and `tests/test_package.py` enforces the worst-case CRLF byte budget deterministically in CI.

**Changes for members** Antigravity loads the complete `upshot-build` skill instead of silently truncating its last ~28% at runtime; detailed step-1 and step-5 procedures load on demand from sibling reference files under `skills/upshot-build/references/`.

The slice covers:

- Extracting the bulky detailed procedures out of `## 1. Choose the slices` (11,341 LF bytes) and `## 5. Launch each slice` (7,330 LF bytes) in `skills/upshot-build/SKILL.md` into focused sibling reference files under `skills/upshot-build/references/` (such as `choose-slices.md` and `launch-slices.md`, matching the existing `monitor-slices.md` and `finish-build.md` pattern used by steps 6 and 7), while keeping concise step summaries, critical boundaries, and direct links in `skills/upshot-build/SKILL.md`.
- Targeting a `skills/upshot-build/SKILL.md` body comfortably below the 24,000-byte ceiling (at most 20,000 UTF-8 bytes even after CRLF expansion) to leave generous headroom for future edits on both Ubuntu (LF) and Windows (CRLF).
- Preserving every existing heading and anchor in `skills/upshot-build/SKILL.md` (`#1-choose-the-slices`, `#2-record-authority-and-merge-the-status-pull-request`, `#3-find-existing-work`, `#4-plan-the-merge-order`, `#5-launch-each-slice`, `#6-monitor-check-and-merge`, `#recheck-immediately-before-every-merge`, `#7-finish-report-and-settle`) and every existing `tests/test_package.py` invariant: `](../../references/guidance-preflight.md` present both before `## 1. Choose the slices` and between `## 2.` and `## 3.` (`test_plan_and_build_share_one_guidance_preflight`), `threads.md#skills-in-a-handoff)` present in `SKILL.md` (`HANDOFF_PAGES`), and `**With plans only.**` naming `` `docs/plans.md` `` (`test_each_plan_condition_names_the_planning_index`).
- Updating relative Markdown links in the extracted `skills/upshot-build/references/*.md` files (`../../../references/...`, `../../upshot-*/...`, `../SKILL.md#...`) so every link and anchor resolves inside the plugin, stays provider-neutral (`test_shared_text_is_provider_neutral`), contains no plugin cache paths, never restates merge exceptions, and passes the OpenAI Codex ZIP check.
- Adding a helper and CI test in `tests/test_package.py` asserting that every shipped `skills/<skill>/SKILL.md` body (after the closing frontmatter delimiter `\n---\n`, first normalizing `\r\n` to `\n` and then measuring the CRLF-expanded UTF-8 byte length `body_lf.replace("\n", "\r\n").encode("utf-8")`) is `<= 24,000` bytes—producing identical results on Ubuntu and Windows while guaranteeing that CRLF line-ending expansion on Windows can never silently push a skill past 24,000 bytes.
- Adding a negative unit test proving the check passes at exactly 24,000 CRLF bytes, fails on a 23,900-byte LF body with 200 newlines (24,100 CRLF bytes), fails on multi-byte UTF-8 characters whose byte count exceeds 24,000 while character count stays below 24,000, and produces identical counts for equivalent LF and CRLF inputs.

**Verify** Run `python -m unittest discover -s tests -v`, `python tests/out_of_box.py`, `python tests/baseline_lines.py check`, and `node tools/upshot.mjs plans check`. Confirm the new negative tests cover the 24,000-byte boundary, CRLF expansion overflow, and multi-byte UTF-8 overflow, confirm `skills/upshot-build/SKILL.md` is `<= 20,000` CRLF UTF-8 bytes, and run `agy plugin validate --json .` when `agy` is available to confirm zero errors and zero skill-truncation warnings (AG1). Walk one build pick and one launch-fallback case from `tests/scenarios.md` against the split `upshot-build` files to confirm zero behavioral regressions.

### Slice 2: Verified Antigravity plugin refresh across `upshot-update`, `guidance-preflight`, and `upshot-release`

- **Status:** merged in #447
- **Depends on:** Slice 3
- **Merge:** after testing

`upshot-update`, the guidance preflight and the refresh after a release can now find an installed Antigravity copy, refresh it from an independently verified local source, and compare every installed file with the target commit. An absent Antigravity is skipped. An installation that cannot be proven safe is left alone and reported. The rules are in `references/providers/antigravity.md#refresh-an-installed-plugin`. A package test, scenarios GP5, GP12 and RU9, trials UR20 to UR22 and the privacy page cover them.

Rules:

- An Antigravity installation is refreshed only when `agy` is on `PATH`, all evidence leads to one package, and that package is the enabled staged copy or a Git checkout that the user's own `config/plugins.json` names directly. In an Antigravity session it must also be the active root. Anything else is `blocked`, or `unknown` in the preflight.
- A staged copy's source is the path that the user gives in their own `upshot-update` request, or else the one checkout that Codex or Claude Code registers. A project, a handoff, a brief, a folder search and the staged `.git` never name a source. The preflight takes no path from anyone.
- The Antigravity preflight never moves a checkout that Claude Code loads in place, or may load. It uses that checkout only when it is already at the release commit.
- A folder under a `config/plugins/` directory, or one that the list shows, is never a direct checkout. When a source's `.git` is a file, its `gitdir:` target must lead back to it before any Git command runs there. Otherwise it is `blocked`.
- In a session without its own `--gemini-dir`, the user's `~/.gemini/config/plugins.json` can also confirm the active root, together with the loaded skill's folder.
- A list or a user `config/plugins.json` that fails or cannot be parsed makes Antigravity `blocked`, not absent.
- A direct checkout is verified where it is. `agy plugin install` never runs for it.
- `agy plugin install` copies untracked and ignored files too, so they are listed before it runs. A nested repository stops it, because its files are not listed. Every tracked file must then match, and Git never runs inside the copy.

### Slice 3: T3 Code Antigravity ACP isolation, active-root corroboration, and install guidance

- **Status:** merged in #439
- **Merge:** after testing

The Antigravity provider guide now resolves the active plugin root for a session with its own `--gemini-dir`, such as a T3 Code ACP session, and for a machine where `agy` is not on `PATH`. The install guide shows the manual `config/plugins.json` bridge T3 Code sessions need and warns against running Git in the staged copy. Behavior scenarios (SH1 to SH6, new AG5), two package tests and the privacy page cover the change.

Rules:

- The Antigravity active root is the package that holds the loaded Upshot skill's folder, only when it is outside the session's project, its manifest names `upshot`, and a source other than the project confirms it: the enabled `agy plugin list --json` entry with that path, or, in a session with its own `--gemini-dir`, that folder's `config/plugins/upshot` or `config/plugins.json`. The same test holds without `agy`.
- Otherwise it is unresolved, also when no loaded skill folder shows. A project's configuration file never confirms a root.
- Never run `git` inside `~/.gemini/config/plugins/upshot/`.

## Considered and set aside

- **Fixing upstream T3 Code `config/plugins.json` generation:** Excluded because T3 Code is a separate repository outside authorization (Decision 1).
- **Scanning a conventional directory (such as `~/plugins/upshot`) or trusting project content to locate an Antigravity refresh source:** Rejected because it violates `upshot-update`'s strict independent-registration and canonical-identity security boundary (Decision 2).
- **Requiring an explicit user-supplied source path on every Antigravity refresh:** Rejected because it would prevent `guidance-preflight` and multi-provider `upshot-update local-only` / `upshot-release` runs from refreshing Antigravity even when Codex or Claude Code already registers a verified shared source (Decision 2).

## Risks

- **CRLF vs LF byte-count delta on Windows checkouts:** `agy plugin validate --json` measures on-disk bytes on Windows where CRLF adds 1 byte per line. Mitigated in Slice 1 by enforcing the CRLF-expanded UTF-8 byte length `<= 24,000` deterministically in CI across both Ubuntu and Windows (with negative tests proving a 23,900-byte LF / 24,100-byte CRLF body fails) and keeping `skills/upshot-build/SKILL.md` at `<= 20,000` CRLF bytes.
- **Single-installation preflight boundary with shared Claude Code `readFromFolder` checkouts:** Under Decision 4, when a shared checkout serving Claude Code's live `readFromFolder` is still behind release `R`, automatic Antigravity `guidance-preflight` intentionally leaves it unadvanced and warns `unknown` rather than mutating Claude Code's live installation. Mitigated in Slice 2 by pointing the warning directly to `upshot-update local-only` (which refreshes both providers cleanly) and still reusing the shared checkout read-only as soon as it is already at `R` (or advancing non-`readFromFolder` shared sources such as Codex's staged-cache source).
- **Breaking existing package-test invariants during `upshot-build` splitting:** `tests/test_package.py` inspects exact section boundaries in `skills/upshot-build/SKILL.md` (`test_plan_and_build_share_one_guidance_preflight`, `HANDOFF_PAGES`, `test_each_plan_condition_names_the_planning_index`) and validates every relative link and anchor. Mitigated in Slice 1 by retaining every top-level heading and required link inside `SKILL.md` and running `python -m unittest discover -s tests -v`.
- **Provider-neutrality or Codex-ZIP lint regressions:** `skills/upshot-update/SKILL.md` and `references/guidance-preflight.md` sit inside `NEUTRAL_SCOPE` (forbidding provider-specific terms outside allowlisted provider filenames), and `docs/install.md` must never add relative links to Codex-ZIP-excluded hook files (`hooks.json`, `scripts/*-activity-hook.cjs`). Mitigated by keeping all provider-specific commands inside `references/providers/antigravity.md`, keeping `upshot-update` and `guidance-preflight` wording provider-neutral, and verifying with `tests/test_package.py`.
- **Ambiguous dual-provider sources or unverified Antigravity packaging exclusions:** A machine with Codex and Claude Code pointing at two distinct Upshot checkouts could otherwise refresh from the wrong source, and future `agy` versions could change staged metadata files. Mitigated in Slice 2 by failing closed (`blocked`/ambiguous) when multiple verified registrations resolve to different checkouts without explicit user disambiguation, and requiring full expected-membership hashing with only documented, proven packaging exclusions (excluding `.git` metadata).
- **Silent anchor drift in `tests/` Markdown docs:** `tests/test_package.py` checks anchors under `skills/`, `references/`, `README.md`, and `docs/`, not `tests/`. Mitigated in Slice 2 by explicitly updating both incoming links in `tests/scenarios.md` (lines 1479 and 1488) when extending `Installed refresh trials (UR1 to UR22)` and verifying all cross-links between `tests/scenarios.md` and `tests/behavioral-regressions.md`.
