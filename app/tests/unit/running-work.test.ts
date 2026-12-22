import assert from "node:assert/strict";
import { test } from "node:test";

import { providerOfWork, runningSubagents, runningWork, type Work } from "../../client/running/tasks.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import { expireProjectActivity, type AvailableProject, type ProjectSection, type Task } from "../../shared/project.ts";
import { readDemo } from "./demo-server.ts";
import { newHome } from "./fixtures.ts";

const sections = await readDemo(newHome());
const inbox = sections.find((section) => section.name === "inbox")?.data;
assert.ok(inbox);
const projects = sections.flatMap((section): ProjectSection[] => "state" in section.data ? [section.data] : []);

function look(options: { projects?: ProjectSection[]; inbox?: InboxSection | null; projectId?: string | null } = {}) {
  return runningWork({ listed: projects, projects, inbox: inbox ?? null, projectId: null, ...options });
}

const refs = (work: readonly Work[]) => work.map(({ slice, title }) => slice?.ref ?? title);

/** The demo's projects with other tasks in one of them. */
function withTasks(name: string, change: (tasks: Task[]) => Task[], more: Partial<AvailableProject> = {}): ProjectSection[] {
  return projects.map((project) => project.name === name && project.state === "available" ? { ...project, tasks: change(project.tasks), ...more } : project);
}

test("quiet tasks, running ones and those that wait are told apart, each in its order", () => {
  const { quiet, running, waiting, unconfirmed, gaps } = look();
  assert.deepEqual([refs(quiet), refs(running)], [["search/2"], ["keys/2", "sync/4", "sync/2"]]);
  assert.deepEqual(waiting.map(({ slice, wait, isRunning }) => [slice?.ref, wait?.on, isRunning]), [
    ["media/2", "you", true], ["search/3", "you", false], ["sync/3", "you", true], ["onboard/1", "agent", true], ["carts/5", "chat", false],
  ]);
  assert.deepEqual([unconfirmed, gaps], [0, []]);
});

test("the tasks that run are as many as the overview counts", () => {
  const { quiet, running, waiting } = look();
  const overview = sections.find((section) => section.name === "overview");
  assert.equal([...quiet, ...running, ...waiting].filter(({ isRunning }) => isRunning).length, overview?.data.activeCount.verified);
});

test("a subagent total needs current evidence for every project in scope", () => {
  const atlas: ProjectSection = { id: "atlas", name: "Atlas", state: "unavailable", reason: "no-answer",
    subagents: { coverage: "complete", verified: 2, expiresAt: 200, deadlines: [200, 300] } };
  const relay = { id: "relay", subagents: { coverage: "complete", verified: 0, expiresAt: 300 } } as const;
  const other = { id: "other", subagents: { coverage: "partial", verified: 0, expiresAt: 300 } } as const;
  assert.deepEqual(runningSubagents([atlas, relay], [atlas, relay], new Set()), { coverage: "complete", verified: 2 });
  assert.deepEqual(runningSubagents([atlas, relay], [atlas], new Set()), { coverage: "partial", verified: 2 });
  assert.deepEqual(runningSubagents([atlas, relay], [atlas, relay], new Set(["atlas"])), { coverage: "unknown", verified: 0 });
  assert.deepEqual(runningSubagents([atlas], [expireProjectActivity(atlas, 200)], new Set()), { coverage: "partial", verified: 1 });
  assert.deepEqual(runningSubagents([atlas], [expireProjectActivity(atlas, 300)], new Set()), { coverage: "unknown", verified: 0 });
  assert.deepEqual(runningSubagents([other], [other], new Set()), { coverage: "unknown", verified: 0 });
  assert.deepEqual(runningSubagents([relay], [atlas, relay], new Set()), { coverage: "complete", verified: 0 });
});

test("a slice that waits shows its last task, also when that one ended", () => {
  const cutover = look().waiting.find(({ slice }) => slice?.ref === "search/3");
  assert.deepEqual([cutover?.task?.role, cutover?.task?.state, cutover?.project.name], ["Planning", "completed", "Grove"]);
});

test("several tasks that run for one slice go by their own titles", () => {
  const shared = withTasks("Atlas", (tasks) => tasks.flatMap((task) => task.sliceRef === "sync/4" && task.active ? [task, { ...task, id: "another", title: "Check the badges" }] : [task]));
  const own = projects.flatMap((project) => project.state === "available" ? project.tasks : []).find((task) => task.sliceRef === "sync/4" && task.active)?.title;
  assert.deepEqual(look({ projects: shared }).running.filter(({ slice }) => slice?.ref === "sync/4").map(({ title }) => title).sort(), ["Check the badges", own].sort());
});

test("a task that waits for an answer is not called quiet", () => {
  const silent = withTasks("Atlas", (tasks) => tasks.map((task) => task.sliceRef === "sync/3" && task.active ? { ...task, quietSince: task.reportedAt } : task));
  assert.ok(!refs(look({ projects: silent }).quiet).includes("sync/3"));
  assert.ok(refs(look({ projects: silent, inbox: null }).quiet).includes("sync/3"), "without its question it is quiet");
});

test("a question that its agent read, or whose slice merged, holds nothing up", () => {
  const answered = { ...inbox, questions: inbox.questions.map((question) => ({ ...question, state: "answered" as const })) };
  assert.deepEqual(look({ inbox: answered }).waiting, []);
  const merged = projects.map((project) => project.state === "available" ? { ...project, slices: project.slices.map((slice) => slice.ref === "carts/5" ? { ...slice, state: "merged" as const } : slice) } : project);
  assert.ok(!refs(look({ projects: merged }).waiting).includes("carts/5"));
});

test("with several questions on one slice, the one that the person can answer counts", () => {
  const [first] = inbox.questions.filter(({ sliceRef }) => sliceRef === "sync/3");
  assert.ok(first);
  const chat = { ...first, id: "00000000-0000-4000-8000-100000000099", answerIn: "chat" as const, askedAt: "2026-12-19T10:00:00.000Z" };
  for (const questions of [[...inbox.questions, chat], [chat, ...inbox.questions]]) {
    assert.equal(look({ inbox: { ...inbox, questions } }).waiting.find(({ slice }) => slice?.ref === "sync/3")?.wait?.question.id, first.id);
  }
});

test("a task without a recent report is only counted, and a project that is not read completely is named", () => {
  const old = withTasks("Relay", (tasks) => tasks.map((task) => ({ ...task, evidence: "stale" as const })), { activeCount: { coverage: "incomplete", verified: 0 } });
  const [atlas, grove, relay] = old;
  assert.ok(atlas && grove && relay);
  const unread: ProjectSection = { id: grove.id, name: grove.name, state: "unavailable", reason: "no-answer" };
  const { running, unconfirmed, gaps } = look({ projects: [atlas, unread, relay] });
  assert.ok(!refs(running).includes("keys/2"));
  assert.equal(unconfirmed, 1);
  assert.deepEqual(gaps.map(({ name, sources }) => [name, sources?.assignments ?? null]), [["Grove", null], ["Relay", "available"]]);
  assert.deepEqual(look({ projects: [atlas, relay] }).gaps.map(({ name }) => name), ["Grove", "Relay"], "a section that did not arrive");
});

test("one project shows only its own work and gaps", () => {
  const relay = projects.find(({ name }) => name === "Relay")?.id ?? "";
  const { quiet, running, waiting, gaps } = look({ projectId: relay, projects: projects.filter(({ name }) => name === "Relay") });
  assert.deepEqual([refs(quiet), refs(running), refs(waiting), gaps], [[], ["keys/2"], [], []]);
});

test("a task goes by the same provider as on the Timeline, and a slice without one by its question", () => {
  const [task] = look().running.map((one) => one.task);
  assert.ok(task);
  const of = (more: Partial<Task>) => providerOfWork({ task: { ...task, poolIds: [], harness: null, subscription: null, model: null, source: null, ...more }, wait: null });
  assert.deepEqual([of({ model: "claude-opus-5-5" }), of({ poolIds: ["codex-chatgpt:home:weekly"] }), of({ source: "antigravity-hook" }), of({})], ["claude", "codex", "antigravity", "other"]);
  const [waits] = look().waiting;
  assert.equal(providerOfWork({ task: null, wait: waits?.wait ?? null }), "codex");
});
