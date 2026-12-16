# Upshot 3.0 README

**Status:** active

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
9. On Dec 15, the user requested a centered tagline and static illustrations
   faithful to study 09 for the four feature tables. Keep installation commands
   and reference material selectable. Use recognizable provider icons where
   they help identify a model or harness.

## How the parts fit

One slice can start immediately once picked. The text, visuals, navigation
and package assertions form one reviewable page. The approved fixture and
the existing project and slice views supply the evidence for the design.
There is no dependency on the running [3.0 build](upshot-routing.md).
Its Slice 16 owns skill discovery, the package version and actual release
inventory. Leave its plan section and implementation untouched.

## Slices

### Slice 1: Publish the dashboard-first GitHub overview

- **Status:** merged in #112
- **Merge:** on green

The GitHub README starts with the project dashboard and follows a CSV
export from design through browser testing and delivery. It includes
synthetic project and Board captures, collapsible setup for all three
hosts, and the grouped 3.0 skill catalog.

Rules:

- Keep the dashboard-first README within 300 lines and preserve its
  installation, requirements, documentation, and historical anchors.
- Keep the four-group catalog linked and in sync with the installed skills.

### Slice 2: Restore the illustrated feature examples

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

Mockup: [Study 09, illustrated adaptation](mockups/readme-3/2.html)

**Changes for members** The tagline sits centered beneath the heading. Readers
can see the competing export proposals, compare two layouts, trace each task
to its assigned model and understand the remaining subscription allowance.

Apply Decisions 1, 4, 7 and 9. Preserve the separate heading work in #115.
Center the bold tagline as text. Replace only the four feature tables with
locally stored static artwork. Use the original navy panels, amber labels,
mint highlights, typography and spacing. Keep the two opinions and their
decision together, show the toolbar and dialog with the same 24 matches,
and distinguish reserved, usable, exhausted and unknown capacity. Adapt the
assignment table into rows with a small icon, task, model, harness and reason.
Use a small teal line icon before each main section heading. Keep the title
and subheadings plain. Preserve heading text and existing fragment links.
Use Lobe Icons for provider marks, with visible names and license attribution.

Keep all commands, navigation, installation steps, skill links and technical
disclosures as text. Give each illustration equivalent alt text and a link
to the full-size image. Use theme variants where useful. Preserve accurate
current examples, including the 20 percentage points reserved out of 31.

**Verify** Inspect the rendered README in light and dark themes on desktop
and phone. Check wrapping, contrast, labels and counts at reading size,
full-size links and accessible equivalents. Verify the existing anchors,
setup commands, 16 skill links and 300-line limit. Update README regression
tests and run the contributor checks.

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
