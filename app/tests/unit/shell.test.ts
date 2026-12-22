import assert from "node:assert/strict";
import fs from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { receiverQuestions } from "../../client/data/receiver.ts";
import { linkTo, PHONE } from "../../client/frame/links.ts";
import { bindingSnapshot, questionBadge, reportIsRecent } from "../../client/shell/receiver-telemetry.ts";
import { receiverDemoWorkspace } from "../../demo/index.ts";
import { needsYou, type NeedsYou } from "../../shared/attention.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { bindingWindow } from "../../shared/quota.ts";
import { SNAPSHOT_SKEW, type SavedSnapshot, type WorkspaceView, withoutActionCopies } from "../../shared/receiver-workspace.ts";
import { readDemo } from "./demo-server.ts";
import { newHome } from "./fixtures.ts";

const demos = new Map(await Promise.all((["busy", "quiet", "empty"] as const).map(async (scenario) => [scenario, await readDemo(newHome(), scenario)] as const)));

function parts(scenario: "busy" | "quiet" | "empty"): { inbox: InboxSection; projects: ProjectSection[] } {
  const sections = demos.get(scenario) ?? [];
  const inbox = sections.find((section) => section.name === "inbox");
  assert.ok(inbox);
  return { inbox: inbox.data, projects: sections.flatMap((section) => "state" in section.data ? [section.data] : []) };
}

const titles = ({ questions, plans, chat, count }: NeedsYou) => ({
  questions: questions.map(({ sliceRef }) => sliceRef), plans: plans.map(({ plan }) => plan), chat: chat.map(({ sliceRef }) => sliceRef), count,
});

test("questions and unread proposed plans need the person, and what waits in chat is never counted", () => {
  const { inbox, projects } = parts("busy");
  assert.deepEqual(titles(needsYou(inbox, projects)), {
    // onboard/1 has a reply that waits for its agent, and media/2 changed after its reply.
    questions: ["sync/3", "media/2", "search/3"], plans: ["hooks.md"], chat: ["carts/5"], count: 4,
  });
});

test("a project's filter keeps only what that project needs", () => {
  const { inbox, projects } = parts("busy");
  const counts = projects.map(({ id, name }) => [name, needsYou(inbox, projects, id).count]);
  assert.deepEqual(counts, [["Atlas", 2], ["Grove", 1], ["Relay", 1]]);
});

test("nothing needs the person on a quiet day, or without projects", () => {
  for (const scenario of ["quiet", "empty"] as const) {
    const { inbox, projects } = parts(scenario);
    assert.equal(needsYou(inbox, projects).count, 0, scenario);
  }
});

test("a proposed plan that changed after it was read needs the person again", () => {
  const { inbox, projects } = parts("quiet");
  const [read] = inbox.readPlans;
  assert.ok(read);
  const earlier = { ...inbox, readPlans: [{ ...read, hash: "0".repeat(64) }] };
  assert.deepEqual(needsYou(earlier, projects).plans.map(({ plan }) => plan), [read.plan]);
});

test("the limit that binds a pool is the emptiest one with a reading", () => {
  const quota = demos.get("busy")?.find((section) => section.name === "quota");
  assert.ok(quota);
  const binding = quota.data.pools.map((pool) => [pool.id, bindingWindow(pool)?.window, bindingWindow(pool)?.remaining]);
  assert.deepEqual(binding, [
    ["claude", "weekly", 41], ["claude-opus", "weekly", 12], ["codex", "weekly", 64], ["antigravity-a", "weekly", 0], ["antigravity-b", "session", 55],
  ]);
});

test("a partial question report cannot show a false all-clear", () => {
  const now = 3_600_000;
  const report = {
    kind: "questions", project: "atlas", source: "Desktop", lastRead: now,
    expiresAt: now + 60_000, refresh: "ok", questions: [],
  } satisfies SavedSnapshot;
  const atlas = { id: "atlas" };
  const scope = [atlas, { id: "relay" }];
  const desk = { project: "atlas", source: "Desktop", status: "empty" } as const;
  assert.equal(questionBadge([report], scope, now).text, "–");
  assert.equal(questionBadge([report, { ...report, project: "relay" }], scope, now).text, "–");
  assert.equal(questionBadge([report, { ...report, project: "relay" }], scope, now, [desk, { ...desk, project: "relay" }]).text, "0");
  assert.equal(questionBadge([{ ...report, lastRead: now + SNAPSHOT_SKEW }], [atlas], now, [desk]).text, "0");
  assert.equal(questionBadge([{ ...report, lastRead: now + SNAPSHOT_SKEW + 1 }], [atlas], now, [desk]).text, "–");
  const open = { ...report, questions: [{ id: "decision", text: "Choose", deadline: null }] };
  assert.equal(questionBadge([open], scope, now).text, "1+");
  assert.equal(questionBadge([open, open], scope, now).text, "1+");
  assert.equal(questionBadge([{ ...open, lastRead: now - 61_000 }], scope, now).text, "1?");
  assert.equal(questionBadge([{ ...open, expiresAt: now }], scope, now).text, "–");
});

test("the question badge checks every authorized source within the project selection", () => {
  const now = 3_600_000;
  const empty = {
    kind: "questions", project: "atlas", source: "Desktop", lastRead: now,
    expiresAt: now + 60_000, refresh: "ok", questions: [],
  } satisfies SavedSnapshot;
  const desk = { project: "atlas", source: "Desktop", status: "empty" } as const;
  const missing = { project: "atlas", source: "Laptop", status: "missing" } as const;
  const other = { project: "relay", source: "Laptop", status: "expired" } as const;
  const atlas = [{ id: "atlas" }];
  assert.equal(questionBadge([empty], atlas, now, [desk, missing]).text, "–");
  assert.equal(questionBadge([empty], atlas, now, [desk, other]).text, "0");
  const open = { ...empty, questions: [{ id: "recent", text: "Choose", deadline: null }] };
  const retained = { ...empty, source: "Laptop", refresh: "unknown" as const,
    questions: [{ id: "earlier", text: "Earlier question", deadline: null }] };
  assert.equal(questionBadge([open, retained], atlas, now, [
    { ...desk, status: "available" }, { ...missing, status: "failed" },
  ]).text, "2?");
});

test("shared question coverage ages a retained empty report and keeps known positives after a failed refresh", () => {
  const { projects } = parts("busy");
  const [atlas, grove] = projects;
  assert.ok(atlas && grove);
  const now = 36_000_000;
  const report = { kind: "questions", project: atlas.id, source: "Desktop", lastRead: now,
    expiresAt: now + 86_400_000, refresh: "ok", questions: [] } satisfies SavedSnapshot;
  const fresh = { ...report, project: grove.id, source: "Laptop", lastRead: now + 60_000 };
  const workspace: WorkspaceView = {
    now, availability: { plans: "off", questions: "last-known", quota: "off" }, snapshots: [report, fresh],
    questionSources: [report, fresh].map(({ project, source }) => ({ project, source, status: "empty" })),
  };
  assert.equal(receiverQuestions(workspace, projects, atlas.id, now + 59_999).coverage, "complete");
  const aged = receiverQuestions(workspace, projects, null, now + 60_000);
  assert.equal(aged.coverage, "incomplete");
  assert.equal(aged.count, 0);
  assert.deepEqual(aged.issues.map(({ source, status, retained }) => [source, status, retained]), [["Desktop", "stale", true]]);
  assert.equal(receiverQuestions(workspace, projects, grove.id, now + 60_000).coverage, "complete");
  const failed = { ...report, refresh: "unknown" as const };
  const retained = { ...workspace, snapshots: [failed] };
  assert.equal(receiverQuestions(retained, projects, atlas.id, now).coverage, "incomplete");
  const positives = { ...retained, snapshots: [{ ...failed, questions: [{ id: atlas.id, text: "Earlier question", deadline: null }] }] };
  const known = receiverQuestions(positives, projects, atlas.id, now);
  assert.equal(known.coverage, "incomplete");
  assert.equal(known.count, 1);
});

test("a lapsed action is still visible when the legacy question report has just refreshed", () => {
  const now = Date.UTC(2026, 11, 19, 18, 30);
  const fixture = receiverDemoWorkspace("actions", now, true, true);
  const action = fixture.actions?.[0];
  assert.ok(action);
  const reports = withoutActionCopies(fixture).filter(row => row.kind === "questions").filter(row => row.project === action.project);
  const projects = [{ id: action.project }];
  assert.equal(questionBadge(reports, projects, now, fixture.questionSources, [action]).text, "1");
  assert.equal(questionBadge(reports, projects, now, fixture.questionSources, [{ ...action, confirmedUntil: now }]).text, "1?");
});

test("a lower quota survives as a dated reading until it expires", () => {
  const now = 7_200_000;
  const current = {
    kind: "quota", source: "Desktop", pool: "default", window: "session", lastRead: now,
    expiresAt: now + 1000, refresh: "ok", reading: { provider: "codex", remainingPercent: 72, resetAt: null },
  } satisfies SavedSnapshot;
  const older = { ...current, window: "weekly", lastRead: now - 3_600_001, reading: { ...current.reading, remainingPercent: 12 } };
  assert.equal(bindingSnapshot([current, older], now), older);
  assert.equal(reportIsRecent(older, now), false);
  assert.equal(reportIsRecent(current, now), true);
  assert.equal(reportIsRecent({ ...current, refresh: "unknown" }, now), false);
  assert.equal(bindingSnapshot([current, { ...older, expiresAt: now }], now), current);
});

test("a link holds the project, plan and slice, and leaves out what is not set", () => {
  assert.equal(linkTo("/plans", { project: null }), "/plans");
  const link = new URL(linkTo("/slice", { project: "ab", slice: "sync/3" }), "http://127.0.0.1");
  assert.equal(link.pathname, "/slice");
  assert.deepEqual([...link.searchParams], [["project", "ab"], ["slice", "sync/3"]]);
});

const styles = fs.readFileSync(join(import.meta.dirname, "..", "..", "client", "styles.css"), "utf8");

test("the styles and the code agree on what a phone is", () => {
  // Once for the `phone` variant, and once for the text size of the page.
  assert.deepEqual(styles.match(/@media .*max-width: 700px.*(?= \{)/g), [`@media ${PHONE}`, `@media ${PHONE}`]);
});

/** A solid color of the theme as three numbers from 0 to 1. */
function color(name: string): number[] {
  const hex = new RegExp(`--color-${name}: #([0-9a-f]{6});`).exec(styles)?.[1];
  assert.ok(hex, `${name} is a solid color`);
  return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
}

/** The contrast ratio of WCAG 2. */
function contrast(one: string, other: string): number {
  const [light = 0, dark = 0] = [one, other].map((name) => {
    const [red = 0, green = 0, blue = 0] = color(name).map((part) => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const BACKGROUNDS = ["bg", "surface", "panel", "elev"];
const TEXTS = ["ink", "sub", "dim", "mint", "amber", "sky", "violet", "rose", "merged"];

test("every text color reaches 4.5 to 1 on every background, and every control's edge 3 to 1", () => {
  const measured = (names: readonly string[], least: number) => names.flatMap((name) => BACKGROUNDS.flatMap((background) => {
    const ratio = contrast(name, background);
    return ratio < least ? [`${name} on ${background}: ${ratio.toFixed(2)}`] : [];
  }));
  assert.deepEqual([...measured(TEXTS, 4.5), ...measured(["control"], 3)], []);
  for (const fill of ["mint", "amber", "rose", "ink"]) assert.ok(contrast("on-fill", fill) >= 4.5, fill);
});
