import assert from "node:assert/strict";
import { test } from "node:test";

import { readPlanSet } from "../../server/builder/index.ts";
import { readPlan } from "../../server/plans/index.ts";
import { buildDemo } from "../../demo/index.ts";
import { needsYou } from "../../shared/attention.ts";
import { areaForPlan, areaForTimelineItem, listedArea, narrowInbox, narrowProject, unplacedThings } from "../../shared/project-entry.ts";
import { overviewOf } from "../../shared/project.ts";
import { isProjectSection } from "../../shared/sections.ts";

test("the entries partition plans, versions, worktrees, questions and verified work", () => {
  const sections = buildDemo("combined", { content: readPlan, set: readPlanSet }).sections;
  const demo = sections.filter(isProjectSection).find(({ data }) => data.name === "Lantern")?.data;
  const inbox = sections.find(section => section.name === "inbox")?.data;
  assert.ok(demo?.state === "available" && inbox !== undefined);
  const sliceRef = "quarry-export/1";
  const at = "2026-12-19T00:00:00Z";
  const repository = {
    ...demo,
    decision: { title: "Choose a date", detail: null, checklist: [] },
    history: demo.tasks,
    reports: [{ sliceRef, at: Date.parse(at), state: "queued" as const }],
    milestones: [...demo.milestones, ...[sliceRef, "removed/1", null].map((sliceRef) => ({
      kind: "plan-finished" as const, at, plan: null, sliceRef, prNumber: null, label: "Finished",
    }))],
    sharing: { sources: [], receiver: null, localOnly: false,
      waits: [{ id: "quarry-wait", machine: "Test PC", sliceRef, state: "dependency" as const, at: Date.parse(at), expiresAt: Date.parse(at) + 1000 }],
    },
  };
  assert.strictEqual(narrowProject(repository, null), repository);
  assert.strictEqual(narrowProject(repository, "Renamed"), repository);
  assert.equal(listedArea(repository, ""), true);
  assert.equal(listedArea(repository, "Renamed"), false);
  assert.equal(areaForPlan(repository, null, "shared-parts/3"), "Shared");
  assert.equal(areaForPlan(repository, "quarry-export.md", null), "Quarry");
  assert.equal(areaForPlan(repository, null, "quarry-export/1"), "Quarry");
  assert.equal(areaForPlan(repository, "repository-scripts.md", null), "");
  assert.equal(areaForPlan(repository, "missing.md", null), undefined);

  const example = inbox.questions[0];
  assert.ok(example);
  const questions = { ...inbox, questions: [
    { ...example, id: "beacon", projectId: repository.id, state: "open" as const, answerIn: "dashboard" as const, plan: "beacon-map-layers.md", sliceRef: "beacon-map-layers/4" },
    { ...example, id: "unplaced", projectId: repository.id, state: "open" as const, answerIn: "dashboard" as const, plan: null, sliceRef: null },
  ] };
  const sample = inbox.replies[0];
  assert.ok(sample);
  questions.replies = ["beacon", "unplaced"].map(id => ({ ...sample, id, target: { kind: "question", questionId: id, revision: 1 } }));
  assert.equal(areaForTimelineItem(repository, "task:session-1"), "");
  assert.equal(areaForTimelineItem(repository, `milestone:plan-finished ${String(Date.parse(at))} quarry-export/1 `), "Quarry");
  assert.equal(unplacedThings(repository, questions), 7);
  const areas = [...repository.projects ?? [], ""];
  const parts = areas.map(area => narrowProject(repository, area));
  for (const field of ["plans", "planVersions", "slices", "tasks", "worktrees"] as const) {
    assert.equal(parts.reduce((sum, part) => sum + part[field].length, 0), repository[field].length, field);
  }
  assert.equal(parts.reduce((sum, part) => sum + part.milestones.length, 0), repository.milestones.length);
  assert.equal(parts.reduce((sum, part) => sum + (part.reports?.length ?? 0), 0), repository.reports.length);
  assert.equal(parts.reduce((sum, part) => sum + (part.history?.length ?? 0), 0), repository.history.length);
  assert.equal(parts.reduce((sum, part) => sum + (part.sharing?.waits.length ?? 0), 0), repository.sharing.waits.length);
  assert.equal(parts.filter(part => part.decision !== null).length, 1);
  assert.equal(areas.reduce((sum, area) => sum + narrowInbox(questions, repository, area).replies.length, 0), questions.replies.length);
  for (const field of ["completed", "total", "inProgress"] as const) {
    assert.equal(parts.reduce((sum, part) => sum + (part.progress?.[field] ?? 0), 0), repository.progress?.[field], field);
  }
  assert.equal(parts.reduce((sum, part) => sum + part.activeCount.verified, 0), overviewOf([repository]).activeCount.verified);
  assert.equal(areas.reduce((sum, area) => sum + needsYou(narrowInbox(questions, repository, area), [narrowProject(repository, area)]).count, 0),
    needsYou(questions, [repository], repository.id).count);
  assert.deepEqual(narrowProject(repository, "").activeCount, { coverage: "complete", verified: 1 });
  assert.deepEqual(narrowProject(repository, "Beacon").activeCount, { coverage: "incomplete", verified: 1 });
  assert.deepEqual(narrowProject(repository, "Quarry").activeCount, { coverage: "incomplete", verified: 0 });
  const placed = { ...repository, tasks: repository.tasks.filter(task => task.sliceRef !== null) };
  assert.deepEqual(narrowProject(placed, "Shared").activeCount, { coverage: "complete", verified: 0 });
  const incomplete = { ...placed, activeCount: { ...placed.activeCount, coverage: "incomplete" as const } };
  assert.deepEqual(narrowProject(incomplete, "Shared").activeCount, { coverage: "incomplete", verified: 0 });
});
