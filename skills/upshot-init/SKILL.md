---
name: upshot-init
description: Use when adopting Upshot plans with a first plan or repairing a project's existing pinned integration.
---

# Upshot Init

Use for an explicit request to adopt plans or repair an existing project
integration. Adoption is already opted in. Read and follow
[project setup](../../references/project-setup.md), including its operational
pin discovery, ancestry proof, collision and no-op rules. Ask for a real
planning subject before writing if one was not provided. For adoption, invoke
[upshot-plan](../upshot-plan/SKILL.md) to own the first plan and its pull
request; carry the opt-in forward without a second offer. The index, first
plan, shared tracked launcher, contributor instructions, and CI check belong
in that same PR. For repair, preserve existing plans, validate the shared
command and deliver under the repository's ordinary authority. Report
validation failures or missing plans without introducing a broken check.
Do not refresh or install plugins.
