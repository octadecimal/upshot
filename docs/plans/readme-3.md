# Upshot 3.0 README

**Status:** proposed

Proposed Dec 15, 2026 after approval of README study 09. The user picked
Slice 1 for implementation after this plan merges. Build records the pick.

[Planning index](../plans.md)

**Goal** A developer can scan the opening screen, see a real project view,
understand how Upshot builds and checks a change, and find setup for their
host without reading a manual.

## Why

The existing overview leads with delivery on two hosts. Its first diagram
explains the workflow before readers see the product. A developer has to
read deeper to discover parallel builds, test-first fixes and independent
review. The approved study puts the dashboard first and follows one small
feature from design through browser testing.

## Decisions

The user confirmed these choices on Dec 15, 2026.

1. Write as an engineer explaining a tool to another engineer. Use concrete
   examples, descriptive headings and the existing navy, cream and amber icon.
2. Lead with the project dashboard. Mention that Upshot built Upshot, link
   the actual plan and PRs, and keep the dependency illustration small.
3. Keep the logo left-aligned. Center the six short navigation links,
   including TDD and Skills, and let them wrap cleanly on phones.
4. Keep the feature-rich overview and collapse technical explanations,
   host-specific installation steps and the grouped skill catalog.
5. Show test-driven development, debugging, independent review, browser
   tests that simulate user actions, CI repair and hands-on verification.
6. Give T3 Code a short optional integration paragraph near the bottom.
   Omit its screenshot and the separate Antigravity trial account.
7. Use study 09 as the approved design, including its review corrections.
   Translate it to GitHub's supported presentation.
8. Land the README independently, even before the rest of 3.0. Use final
   3.0 wording in the present tense, without preview labels. This decision
   covers the README only. It does not authorize publishing the plugin.

## How the parts fit

One slice can start immediately once picked. The text, visuals, navigation
and package assertions form one reviewable page. The approved fixture and
the existing project and slice views supply the evidence for the design.
There is no dependency on the running [3.0 build](upshot-routing.md).
Its Slice 16 owns skill discovery, the package version and actual release
inventory. Leave its plan section and implementation untouched.

## Slices

### Slice 1: Publish the dashboard-first GitHub overview

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

Mockup: [Approved README study 09](mockups/readme-3/1.html)

**Outcome** The default branch shows the 3.0 README as soon as this slice
merges. The page works in GitHub Markdown without scripts or custom CSS.

**Changes for members** Readers see how a change progresses, can expand
details as needed and can jump from the opening to any installation path.

### Opening and visual assets

- Follow decisions 1–3 and 7. Remove the mockup's study label and browser
  controls. Keep the icon, name, 3.0 label, three-host description and
  short explanation of starting with a single bug. Use centered in-page
  links for Get started, Parallel builds, TDD, Model selection, Skills and
  Documentation. Preserve full section titles below. Prefer GitHub's natural
  wrapping over fixed spaces or an overflowing table.
- Use the existing project dashboard and Board captures with synthetic
  data, or recapture the same states if the views change. Show the fallback
  reviewer in Atlas and the authorized but blocked Share links slice.
  Identify sample data and state what each image demonstrates. Provide
  descriptive alt text, legible full-size images and stable relative paths.
  Keep private usage, host paths, session keys and real conversations out.
- Link the real 16-slice plan and its PR history. Nine slices could start
  independently. Do not claim nine ran simultaneously. Use one simple
  four-node diagram for the CSV example. Two parallel tasks join before
  the browser test. Preserve accessible light and dark presentation.

### One feature from question to delivery

- Keep the study's section order and visible headings (decisions 4–5).
  Compare independent answers about exporting all matches or one page.
  Show two layouts with the same data and the requested revision. Explain
  how the approved study survives a handoff. Illustrate the interaction
  with static panels and captions, never instructions to click an image.
- Explain Markdown plans, the 2.0 compatibility guarantee, isolated
  worktrees, prerequisites and one PR per slice. Put the runnable readiness
  query and pinned CI validation example in expandable details.
- Trace the 24-row bug to pagination. Show the failing assertion, a minimal
  scope-aware fix and a refactor with both choices green. Have independent
  review identify the four-row last page. The E2E example must exercise
  the UI and compare downloaded IDs to visible rows, catching an omitted
  scope argument even when the writer passes unit tests. Label examples
  as illustrative. Keep the human checklist about usability and defaults.
- Explain repair of ordinary CI failures, a working preview when available,
  docs-only walkthroughs and concrete blockers. Distinguish plan-only,
  local-only, after-testing and explicitly approved on-green work. Keep
  deployment separate.

### Routing, recovery and setup

- Explain single-provider use before multi-provider delegation. Give a
  reason for each example assignment. Distinguish host, model and pool.
  Cover inspectable opt-in local learning and its sample and confidence
  rules, known versus missing capacity, reservations, fallback permissions
  and cost limits. Check these claims against the current routing references.
- Show checkpoint recovery, ownership checks, private history and explicit
  transfer. Include a dashboard registration prompt, chat access and
  read-only List, Board and Graph navigation. Follow decision 6.
- Position the noncommercial license near installation. Include working
  Claude Code, Codex and Antigravity instructions from the [install guide](../install.md),
  the marketplace entry, personal instructions, fresh-session check and
  safe first prompt. Keep requirements in one place. Preserve the existing
  license, MIT history, privacy, terms, update and contributor links.

### GitHub and package compatibility

- Keep the README within 300 lines. Use ordinary headings, relative links,
  images, code fences, Markdown tables and native details with summaries.
  Keep existing inbound anchors working or update their callers together.
  Preserve the section homes, skill links, icon, diagram accessibility and
  ZIP contents checked by [package tests](../../tests/test_package.py).
  If a layout assertion must change, test its equivalent reader-visible
  contract. Keep reference material in linked docs.
- Decision 8 allows the 3.0 overview to precede the package. Check the
  actual base at implementation time. If it still has 15 skills, validate
  the 16-entry README against the existing names plus exactly
  `upshot-brainstorm`. Use plain code for that entry until a tracked target
  exists. Keep the install guide, installed inventory and manifest checks
  exact for the real package. Scope any transitional assertion to that
  precise combination. Reject any other missing skill, extra name, duplicate
  or broken link. Do not change a version, add a stub skill or claim a tag
  exists to satisfy a test.
- When 3.0 is present, require the full linked catalog to match the installed
  skills exactly. Exercise this path with a fixture if the package is still
  at 2.0. Record the catalog link and version-sensitive checks for the
  running integration owner so its packaging update keeps this design.
  If integration lands first, omit the transition entirely.

**Verify** Run [contributor validation](../contributing.md#validate). Check
the rendered README on the PR branch at desktop and phone widths in light
and dark themes. Compare with study 09, open every disclosure, follow all
six navigation targets and inspect images at full size. Confirm the opening
can be understood without expanding anything. Check all 16 skill names once
across the four groups, the page length, internal links and historical
anchors. Test both valid inventories and deliberate count and link errors.
Verify commands against the matching host documentation. Report which
commands were exercised and any version gap in the PR walkthrough. Never
change a personal configuration to verify a documentation example.

## Considered and set aside

- A full dependency graph in the opening obscured the first example.
- An interactive HTML README would lose its scripts on GitHub. Keep the
  approved HTML as design evidence and ship durable images and disclosures.

## Risks

- Before the package catches up, readers following the 3.0 page can install
  an older skill set. Keep that discrepancy visible in the PR handoff and
  verify the final inventory when integration lands.
- The concurrent integration also touches README and package tests. Check
  for overlapping changes before the ready push and retain both sets of
  behavior. Do not replace a newer install command with the mockup's text.
