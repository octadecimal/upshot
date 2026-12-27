import assert from "node:assert/strict";
import { test } from "node:test";

import { readPlanSet } from "../../server/builder/index.ts";
import { readPlan } from "../../server/plans/index.ts";
import { buildDemo } from "../../demo/index.ts";
import { needsYou } from "../../shared/attention.ts";
import { areaForPlan, listedArea, narrowInbox, narrowProject } from "../../shared/project-entry.ts";
import { overviewOf } from "../../shared/project.ts";
import { isProjectSection } from "../../shared/sections.ts";

test("the entries partition plans, versions, worktrees, questions and verified work", () => {
  const sections = buildDemo("combined", { content: readPlan, set: readPlanSet }).sections;
  const repository = sections.filter(isProjectSection).find(({ data }) => data.name === "Lantern")?.data;
  const inbox = sections.find(section => section.name === "inbox")?.data;
  assert.ok(repository?.state === "available" && inbox !== undefined);
  assert.strictEqual(narrowProject(repository, null), repository);
  assert.strictEqual(narrowProject(repository, "Renamed"), repository);
  assert.equal(listedArea(repository, ""), true);
  assert.equal(listedArea(repository, "Renamed"), false);
  assert.equal(areaForPlan(repository, null, "shared-parts/3"), "Shared");
  assert.equal(areaForPlan(repository, "quarry-export.md", null), "Quarry");
  assert.equal(areaForPlan(repository, "repository-scripts.md", null), "");
  assert.equal(areaForPlan(repository, "missing.md", null), undefined);

  const example = inbox.questions[0];
  assert.ok(example);
  const questions = { ...inbox, questions: [
    { ...example, id: "beacon", projectId: repository.id, state: "open" as const, answerIn: "dashboard" as const, plan: "beacon-map-layers.md", sliceRef: "beacon-map-layers/4" },
    { ...example, id: "unplaced", projectId: repository.id, state: "open" as const, answerIn: "dashboard" as const, plan: null, sliceRef: null },
  ] };
  const areas = [...repository.projects ?? [], ""];
  const parts = areas.map(area => narrowProject(repository, area));
  for (const field of ["plans", "planVersions", "slices", "tasks", "worktrees"] as const) {
    assert.equal(parts.reduce((sum, part) => sum + part[field].length, 0), repository[field].length, field);
  }
  for (const field of ["completed", "total", "inProgress"] as const) {
    assert.equal(parts.reduce((sum, part) => sum + (part.progress?.[field] ?? 0), 0), repository.progress?.[field], field);
  }
  assert.equal(parts.reduce((sum, part) => sum + part.activeCount.verified, 0), overviewOf([repository]).activeCount.verified);
  assert.equal(areas.reduce((sum, area) => sum + needsYou(narrowInbox(questions, repository, area), [narrowProject(repository, area)]).count, 0),
    needsYou(questions, [repository], repository.id).count);
  assert.deepEqual(narrowProject(repository, "Beacon").activeCount, { coverage: "incomplete", verified: 1 });
  assert.deepEqual(narrowProject(repository, "Quarry").activeCount, { coverage: "incomplete", verified: 0 });
  const placed = { ...repository, tasks: repository.tasks.filter(task => task.sliceRef !== null) };
  assert.deepEqual(narrowProject(placed, "Shared").activeCount, { coverage: "complete", verified: 0 });
  const incomplete = { ...placed, activeCount: { ...placed.activeCount, coverage: "incomplete" as const } };
  assert.deepEqual(narrowProject(incomplete, "Shared").activeCount, { coverage: "incomplete", verified: 0 });
});
