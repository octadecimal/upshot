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

10. Every feature section gets a static example. The full-width dependency
    diagram in study 09 supersedes the small illustration in Decision 2.
    Retain a compact stacked layout for phones. Keep commands and reference
    information selectable.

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

- **Status:** merged in #118
- **Merge:** on green

The centered tagline and teal section icons frame four illustrated examples.
Readers can compare export proposals and layouts, follow model assignments
and see how much weekly capacity remains above a reserve.

Rules:

- Keep the tagline selectable and decorative icons out of heading fragments.
- Give each example a readable phone layout, equivalent alt text and a
  full-size link. Keep the Lobe Icons license with the provider marks.

### Slice 3: Illustrate the remaining features

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

Mockup: [Parallel build on desktop and phone](mockups/readme-3/3.html)

**Changes for members** Follow the same export example from concurrent work
through testing, review, preview and transfer. Each feature has a visual
example with an accessible text equivalent.

Restore the four numbered nodes, navy panel, mint starting steps and amber
joins of the original diagram. Replace the two 440px variants. Match the
illustrations in #118, with a separate narrow layout and full-size links.
Use locally stored static examples, with synthetic data and no private links.

- Show the failing 10 versus 24 assertion, fix and two passing scopes.
- Illustrate a reviewer discovering the four-row last page and a browser
  journey comparing the downloaded IDs to those four visible rows.
- Show a pre-merge preview with changing counts and the default after reopen.
- Show a checkpoint at revision 3 and the next test on the same PR, with
  ownership verified before resuming. Show parallel threads and checks for
  optional T3 Code integration without implying a real run.
- Keep the existing examples and dashboard. Include useful examples alongside
  setup and skill discovery where they help. Preserve selectable commands,
  lists, requirements, links, license text, heading anchors and disclosures.

**Verify** Check light and dark rendering on desktop and phone, alt text,
image links, accurate examples, feature coverage and the 300-line limit.
Update README regression tests and run the contributor checks.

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
