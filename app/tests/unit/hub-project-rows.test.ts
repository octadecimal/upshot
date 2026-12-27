import assert from "node:assert/strict";
import { test } from "node:test";

import type { HubActivityItem } from "../../shared/hub.ts";
import type { HubThread } from "../../shared/hub-threads.ts";
import { type OneOff } from "../../client/hub/keep-work.ts";
import { placeHubRows } from "../../client/hub/project-rows.ts";
import { threadRow, workRow } from "../../client/hub/keep-work.ts";

const time = "2026-12-26T16:00:00.000Z";
const thread: HubThread = { key: "a".repeat(64), title: "A thread", state: "working", startedAt: time, changedAt: time, link: null };
const activity: HubActivityItem = { id: "work", title: "Some work", role: "Session", startedAt: time, notFound: null, project: "Tidewater", sessions: [thread.key] };
const hub = {
  origin: { host: "github.com", repository: "sample/lantern" },
  plans: [
    { name: "maps.md", project: "Beacon" },
    { name: "layers.md", project: "Beacon" },
    { name: "charts.md", project: "Tidewater" },
  ],
  slices: [
    { plan: "maps.md", ref: "maps/1", prs: [{ number: 1, url: null }] },
    { plan: "charts.md", ref: "charts/1", prs: [{ number: 2, url: null }] },
  ],
};
const pull = (number: number, repository = "sample/lantern") => ({ host: "github.com", repository, number, state: "open" as const });

test("each joined part keeps the place of its thread under every filter", () => {
  const withSessions = { ...hub, sessionPlans: [{ session: thread.key, plans: ["maps.md", "layers.md"] }] };
  const places = placeHubRows(withSessions, [], [activity], { state: "read", threads: [thread], more: 0 }, [thread]);
  assert.equal(places.get(threadRow(thread.key)), "Beacon");
  assert.equal(places.get(workRow(activity.id)), "Beacon");
});

test("only pulls in the current repository count, and conflicting pulls name no project", () => {
  for (const [pulls, area] of [
    [[pull(1)], "Beacon"],
    [[pull(1), pull(2)], ""],
    [[pull(1, "sample/other")], ""],
    [[], ""],
  ] as const) {
    const row = { ...thread, pulls: [...pulls] };
    assert.equal(placeHubRows(hub, [], [], { state: "read", threads: [row], more: 0 }, [row]).get(threadRow(thread.key)), area);
  }
});

test("conflicting attachments leave all parts of a row to the next line of evidence", () => {
  const oneOff = (id: string, plan: string): OneOff => ({
    item: { id, plan, title: id, type: "Session", startedAt: time, sessions: [thread.key], link: null, declined: null },
    held: [],
  });
  const list = { state: "read" as const, threads: [thread], more: 0 };
  const a = oneOff("first", "maps.md");
  const b = oneOff("second", "charts.md");
  const withSessions = { ...hub, sessionPlans: [{ session: thread.key, plans: ["charts.md"] }] };
  const places = placeHubRows(withSessions, [a, b], [activity], list, [thread]);
  for (const row of [threadRow(thread.key), workRow(a.item.id), workRow(b.item.id), workRow(activity.id)]) {
    assert.equal(places.get(row), "Tidewater");
  }
  assert.equal(placeHubRows(withSessions, [a], [activity], list, [thread]).get(threadRow(thread.key)), "Beacon");
  assert.equal(placeHubRows(hub, [b], [], { state: "off" }, []).get(workRow(b.item.id)), "Tidewater");
});

const listedThread = { state: "read" as const, threads: [thread], more: 0 };
const attachment = (id: string, plan: string): OneOff => ({
  item: { id, plan, title: id, type: "Session", startedAt: time, sessions: [thread.key], link: null, declined: null }, held: [],
});

test("a known unplaced plan wins over a thread pull, but an unknown name does not", () => {
  const row = { ...thread, pulls: [pull(1)] };
  const withPlan = { ...hub, plans: [...hub.plans, { name: "tools.md" }] };
  const list = { ...listedThread, threads: [row] };
  for (const [plan, expected] of [["tools.md", ""], ["missing.md", "Beacon"]] as const) {
    const withSession = { ...withPlan, sessionPlans: [{ session: row.key, plans: [plan] }] };
    assert.equal(placeHubRows(withSession, [], [], list, [row]).get(threadRow(row.key)), expected);
    assert.equal(placeHubRows(withPlan, [attachment("kept", plan)], [], list, [row]).get(workRow("kept")), expected);
  }
});

test("a precomputed activity label does not break a plan conflict but a checked branch can", () => {
  const facts = { ...hub, slices: hub.slices.map((one) => ({ ...one, ref: one.plan.replace(".md", "/1") })),
    sessionPlans: [{ session: thread.key, plans: ["maps.md", "export.md"] }] };
  const other = new Map([["export.md", "Quarry"]]);
  const record = { ...activity, project: "Quarry", notFound: "export" };
  for (const [branches, expected] of [[[], ""], [["feature/maps-1"], "Beacon"]] as const) {
    const result = placeHubRows(facts, [], [{ ...record, branches: [...branches] }], listedThread, [thread], other);
    assert.equal(result.get(threadRow(thread.key)), expected);
    assert.equal(result.get(workRow(record.id)), expected);
  }
});

test("an archived one-off is placed independently of its thread", () => {
  const oneOffs = [attachment("first", "maps.md"), attachment("second", "charts.md")];
  const result = placeHubRows(hub, oneOffs, [], listedThread, [thread], new Map(), new Set([workRow("second")]));
  assert.equal(result.get(threadRow(thread.key)), "Beacon");
  assert.equal(result.get(workRow("second")), "Tidewater");
});

test("standalone activity always keeps the server's placement across attempts", () => {
  const other = new Map([["export.md", "Quarry"], ["draft.md", "Beacon"]]);
  for (const [notFound, project] of [["missing-plan", "Quarry"], ["draft/1", undefined], ["export/9", "Tidewater"], [null, undefined]] as const) {
    const record = { ...activity, sessions: [], branches: ["charts-1"], notFound, project };
    assert.equal(placeHubRows(hub, [], [record], null, [], other).get(workRow(record.id)), project ?? "");
  }
});

test("the server label of held activity without a session supplies one line of evidence", () => {
  const other = new Map([["export.md", "Quarry"], ["draft.md", "Beacon"]]);
  for (const [notFound, project] of [["missing-plan", "Quarry"], ["draft/1", undefined]] as const) {
    const record = { ...activity, sessions: [], branches: ["charts-1"], notFound, project };
    const kept = { ...attachment("held", "missing.md"), held: [record] };
    const result = placeHubRows(hub, [kept], [], listedThread, [thread], other);
    assert.equal(result.get(threadRow(thread.key)), project ?? "");
    assert.equal(result.get(workRow(kept.item.id)), project ?? "");
  }
});
