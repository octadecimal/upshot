import assert from "node:assert/strict";
import { test } from "node:test";

import { DetailReader, type HeldPlanDetails } from "../../client/data/detail-reader.ts";
import { receiverPlanRows, reconcilePlan } from "../../client/data/plan-selection.ts";
import { detailPlans, type DetailCopy, type DetailEntry } from "../../shared/plan-detail.ts";
import { aProject } from "./timeline-fixture.ts";

const project = aProject({});
const revision = "62c151a4-3e6a-4c5c-a043-c6e3d8442a55";
const first = { id: "Aa", state: "in progress" as const, title: { text: "Cache the route", quality: "full" },
  summary: { text: "Keep the route … nearby", quality: "partial" }, merge: null, gated: false, ready: false, waits: 0 };
const detail = detailPlans.parse([
  { key: "maps", state: "active", title: { text: "Offline maps", quality: "full" }, slices: [{ ...first, targets: [[1, true]] }] },
  { key: "trails", state: "active", title: { text: "Trail records", quality: "full" },
    slices: [{ ...first, title: { text: "Save the trail", quality: "full" }, state: "merged", targets: [] }] },
]);
const keys = detail.map(({ key, state, slices }) => ({ key, state, slices: slices.map(({ id, state }) => ({ id, state })) }));
const entry: DetailEntry = {
  project: project.id, source: "Desktop", revision, coverage: "current", readAt: 10, expiresAt: 70, refresh: "ok",
};
const legacy = {
  project, source: "Desktop", plans: keys, saved: false, label: "Current summary",
  status: "available", readAt: 20, refresh: "ok",
} satisfies Parameters<typeof reconcilePlan>[0];
const held = (index: DetailEntry[]): HeldPlanDetails => ({ index, status: "available", copies: { [project.id]: { revision, plans: detail } } });

test("selects one ordered revision and preserves cross-plan edges and partial excerpts", () => {
  const selected = reconcilePlan({ ...legacy, plans: [...keys].reverse() }, held([entry]));
  assert.equal(selected.detail, detail);
  assert.equal(selected.readAt, 10);
  assert.equal(selected.plans.at(0)?.key, "maps");
  const rows = receiverPlanRows(selected);
  assert.equal(rows.plans[0]?.title, "Offline maps");
  const firstSlice = rows.slices.at(0);
  assert.ok(firstSlice);
  assert.equal(firstSlice.summary, "Keep the route … nearby");
  assert.deepEqual(firstSlice.dependsOn, [{ text: "trails/Aa", target: "trails/Aa", resolved: true }]);
  assert.equal(rows.slices[1]?.ref, "trails/Aa");
});

test("keeps complete snapshots separate when keys, states, freshness or exact authorization change", () => {
  const changed = keys.map(plan => ({ ...plan, slices: [] }));
  const contrary = { ...legacy, plans: changed };
  assert.equal(reconcilePlan(contrary, held([entry])).plans, changed);
  assert.equal(reconcilePlan({ ...contrary, readAt: 8 }, held([entry])).plans, detail);
  const retained = { ...entry, coverage: "last-known" as const };
  assert.equal(reconcilePlan(legacy, held([retained])).plans, keys);
  assert.equal(reconcilePlan({ ...contrary, saved: true }, held([entry])).plans, detail);
  assert.equal(reconcilePlan(legacy, held([])).detail, null);
  assert.equal(reconcilePlan(legacy, held([{ ...entry, revision: "changed" }])).detail, null);
});

test("an in-flight copy cannot restore withdrawn details, and renewal reuses only the same token", async () => {
  const flush = () => new Promise<void>(resolve => setImmediate(resolve));
  const first = Promise.withResolvers<DetailCopy | null>();
  let read = 0;
  const shown: { value: HeldPlanDetails | null } = { value: null };
  const reader = new DetailReader({
    index: () => Promise.resolve({ now: 10, projects: [entry] }),
    copy: () => ++read === 1 ? first.promise : Promise.resolve({ now: 30, project: entry, plans: detail }),
  }, data => { shown.value = data; }, stamp => stamp);
  const release = reader.subscribe();
  try {
    reader.connect(true);
    await flush();
    assert.equal(read, 1);
    reader.notice({ now: 20, projects: [] });
    first.resolve({ now: 11, project: entry, plans: detail });
    await flush();
    assert.deepEqual(shown.value?.copies, {});
    reader.notice({ now: 30, projects: [entry] });
    await flush();
    assert.equal(read, 2);
    const renewed = { ...entry, readAt: 40, expiresAt: 100 };
    reader.notice({ now: 40, projects: [renewed] });
    await flush();
    assert.equal(read, 2);
    assert.equal(shown.value.index[0]?.expiresAt, 100);
    reader.expire(70);
    assert.equal(shown.value.copies[project.id]?.revision, revision);
    reader.expire(100);
    assert.deepEqual(shown.value.copies, {});
  } finally {
    reader.connect(false);
    release();
  }
});
