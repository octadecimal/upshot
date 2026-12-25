import assert from "node:assert/strict";
import { afterEach, test, type TestContext } from "node:test";

import { ConnectionProblem, type Reason, signOut } from "../../client/connection/index.ts";
import { LiveData } from "../../client/data/live.ts";
import { SavedData } from "../../client/data/saved.ts";
import { clear, currentData } from "../../client/data/store.ts";
import { type SavedSnapshot, snapshotViewKey, type WorkspaceView } from "../../shared/receiver-workspace.ts";
import type { Section, StreamEvent } from "../../shared/sections.ts";

const START = Date.parse("2026-12-19T12:00:00.000Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;
const RUN = "00000000-0000-4000-8000-000000000001";
const ATLAS = "a1".repeat(32);
const at = new Date(START).toISOString();
const envelope = (revision: number) => ({ revision, changedAt: at, stale: null });

const overview = (revision: number, verified: number, ids: readonly string[] = []): Section => ({
  ...envelope(revision), name: "overview",
  data: {
    projects: ids.map((id) => ({ id, name: id.slice(0, 2), state: "unavailable", progress: null, activeCount: { coverage: "incomplete", verified: 0 } })),
    activeCount: { coverage: "complete", verified },
  },
});
const project = (id: string, revision = 1): Section => ({ ...envelope(revision), name: `project:${id}`, data: { id, name: id.slice(0, 2), state: "unavailable", reason: "no-answer" } });
const phoneHub = (id: string, revision = 1): Section => ({ ...envelope(revision), name: `phone-hub:${id}`, data: { id, name: id.slice(0, 2), status: "unavailable", reason: "no-default-branch" } });
const hub = (id: string, revision = 1): Section => ({ ...envelope(revision), name: `hub:${id}`, data: { id, name: id.slice(0, 2), status: "unavailable", reason: "no-default-branch" } });
const devices: Section = { ...envelope(1), name: "devices", data: { devices: [] } };
const comment: Section = {
  ...envelope(1), name: "inbox",
  data: {
    questions: [], readPlans: [],
    replies: [{
      id: RUN, version: 1, state: "waiting", from: { kind: "pc" }, delivery: "checkpoint", body: { option: null, note: "my comment" }, sentAt: at,
      pickedUpAt: null, pickedUpBy: null, doneAt: null, outdatedAt: null, result: null,
      target: { kind: "paragraph", projectId: ATLAS, plan: "sync.md", source: { kind: "default" }, paragraph: { headings: [], heading: 0, hash: ATLAS, copy: 0 }, excerpt: "words of a plan" },
    }],
  },
};

const hello = (changes: Partial<Extract<StreamEvent, { event: "hello" }>> = {}): StreamEvent => ({ event: "hello", runId: RUN, build: "page", now: new Date().toISOString(), isDemo: false, ...changes });
const set = (sections: readonly Section[], first = hello()): StreamEvent[] => [first, ...sections.map((section) => ({ event: "section" as const, section })), { event: "ready" }];
const heartbeat: StreamEvent = { event: "heartbeat" };

/** One attempt of the page to open its stream, which the test answers. */
class Attempt {
  readonly leaving: AbortSignal;
  readonly #answers: (StreamEvent | null | Error)[] = [];
  #wake: () => void = () => undefined;

  constructor(leaving: AbortSignal) {
    this.leaving = leaving;
    leaving.addEventListener("abort", () => { this.fail("unreachable"); });
  }

  send(...events: StreamEvent[]): void {
    this.#give(...events);
  }

  end(): void {
    this.#give(null);
  }

  fail(reason: Reason, message?: string): void {
    this.#give(new ConnectionProblem(reason, reason, message));
  }

  async* read(): AsyncGenerator<StreamEvent> {
    for (;;) {
      const next = this.#answers.shift();
      if (next === null) return;
      if (next instanceof Error) throw next;
      if (next === undefined) await new Promise<void>((resolve) => { this.#wake = resolve; });
      else yield next;
    }
  }

  #give(...answers: (StreamEvent | null | Error)[]): void {
    this.#answers.push(...answers);
    this.#wake();
  }
}

class Memory {
  readonly kept = new Map<string, string>();
  isFull = false;

  getItem(name: string): string | null {
    return this.kept.get(name) ?? null;
  }

  setItem(name: string, text: string): void {
    if (this.isFull) throw new Error("QuotaExceededError");
    this.kept.set(name, text);
  }

  removeItem(name: string): void {
    this.kept.delete(name);
  }
}

const KEY = "upshot.last-data";
const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  clear("connecting");
});

interface PageOptions {
  memory?: Memory;
  isSignedIn?: () => boolean;
  workspace?: () => Promise<WorkspaceView>;
}

/** A page whose clock and server are the test's. Every promise settles before the next step. */
function openPage(context: TestContext, options?: PageOptions) {
  context.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: START });
  return newPage(context, options);
}

function newPage(context: TestContext, { memory = new Memory(), isSignedIn = () => true, workspace }: PageOptions = {}) {
  const attempts: Attempt[] = [];
  const live = new LiveData({
    build: "page",
    saved: new SavedData(memory, isSignedIn, workspace !== undefined),
    ...(workspace === undefined ? {} : { workspace }),
    events: (leaving) => {
      const attempt = new Attempt(leaving);
      attempts.push(attempt);
      return attempt.read();
    },
  });
  stops.push(() => { live.forget(); });
  const settle = async () => { for (let turn = 0; turn < 30; turn += 1) await Promise.resolve(); };
  return {
    live, memory, attempts, settle,
    latest: () => {
      const attempt = attempts.at(-1);
      assert.ok(attempt, "the page opened a stream");
      return attempt;
    },
    pass: async (milliseconds: number) => {
      // In steps, so that a timer which starts another one is kept to its own time.
      for (let left = milliseconds; left > 0; left -= 500) {
        context.mock.timers.tick(Math.min(500, left));
        await settle();
      }
    },
  };
}

type Page = ReturnType<typeof newPage>;
const stream = (): string => currentData().stream;
const running = () => {
  const section = currentData().sections["overview"];
  return section?.name === "overview" ? section.data.activeCount.verified : null;
};

async function goLive(page: Page, sections: readonly Section[] = [overview(1, 1)]): Promise<void> {
  page.latest().send(...set(sections));
  await page.settle();
  assert.equal(stream(), "live");
}

test("a visibility notice clears the last removed feed immediately while an empty successful copy stays visible", async context => {
  const stamp = { source: "Desktop", lastRead: START, expiresAt: START + MINUTE, refresh: "ok" as const };
  const questions = { ...stamp, kind: "questions", project: ATLAS, questions: [] } satisfies SavedSnapshot;
  const quota = { ...stamp, kind: "quota", pool: ATLAS, window: "week",
    reading: { provider: "codex", remainingPercent: 60, resetAt: null } } satisfies SavedSnapshot;
  const initial: WorkspaceView = { now: START, availability: { plans: "off", questions: "last-known", quota: "last-known" }, snapshots: [questions, quota] };
  const pending = Promise.withResolvers<WorkspaceView>();
  const read = context.mock.fn(() => pending.promise);
  read.mock.mockImplementationOnce(() => Promise.resolve(initial));
  const page = openPage(context, { workspace: read });
  page.live.start();
  await goLive(page);
  assert.deepEqual(currentData().workspace, initial);
  page.latest().send({ event: "workspace", visible: [snapshotViewKey(questions)] });
  await page.settle();
  assert.equal(read.mock.callCount(), 2);
  assert.deepEqual(currentData().workspace?.snapshots, [questions]);
  assert.deepEqual(currentData().workspace?.availability, { plans: "off", questions: "last-known", quota: "unknown" });
  pending.resolve({ ...initial, snapshots: [questions], availability: { ...initial.availability, quota: "off" } });
  await page.settle();
  assert.equal(currentData().workspace?.availability.quota, "off");
});

test("a coverage notice rechecks question access even when a replacement keeps the same source label", async context => {
  const questions = { source: "Desktop", lastRead: START, expiresAt: START + MINUTE, refresh: "ok",
    kind: "questions", project: ATLAS, questions: [{ id: ATLAS, text: "Original scope question", deadline: null }] } satisfies SavedSnapshot;
  const other = { ...questions, source: "Laptop", questions: [{ id: ATLAS, text: "Other source question", deadline: null }] };
  const initial: WorkspaceView = {
    now: START, availability: { plans: "off", questions: "last-known", quota: "off" }, snapshots: [questions, other],
    questionSources: [{ project: ATLAS, source: "Desktop", status: "available" }, { project: ATLAS, source: "Laptop", status: "available" }],
  };
  const pending = Promise.withResolvers<WorkspaceView>();
  const read = context.mock.fn(() => pending.promise);
  read.mock.mockImplementationOnce(() => Promise.resolve(initial));
  const page = openPage(context, { workspace: read });
  page.live.start();
  await goLive(page);
  assert.deepEqual(currentData().workspace, initial);
  page.latest().send({ event: "workspace", visible: [snapshotViewKey(other)], questionCoverageUnchanged: false });
  await page.settle();
  assert.deepEqual(currentData().workspace?.snapshots, [other]);
  assert.equal(currentData().workspace?.questionSources, undefined);
  pending.resolve({ ...initial, snapshots: [{ ...questions, questions: [] }],
    questionSources: [{ project: ATLAS, source: "Desktop", status: "empty" }] });
  await page.settle();
  assert.equal(currentData().workspace?.questionSources?.[0]?.status, "empty");
});

test("a quota-only notice keeps authorized questions while a follow-up read is pending or times out", async context => {
  const stamp = { source: "Desktop", lastRead: START, expiresAt: START + 12 * SECOND, refresh: "ok" as const };
  const questions = { ...stamp, kind: "questions", project: ATLAS,
    questions: [{ id: ATLAS, text: "Still authorized", deadline: null }] } satisfies SavedSnapshot;
  const quota = { ...stamp, kind: "quota", pool: ATLAS, window: "week",
    reading: { provider: "codex", remainingPercent: 60, resetAt: null } } satisfies SavedSnapshot;
  const initial: WorkspaceView = {
    now: START, availability: { plans: "off", questions: "last-known", quota: "last-known" }, snapshots: [questions, quota],
    questionSources: [{ project: ATLAS, source: "Desktop", status: "available" }],
  };
  const pending = Promise.withResolvers<WorkspaceView>();
  const read = context.mock.fn(() => pending.promise);
  read.mock.mockImplementationOnce(() => Promise.resolve(initial));
  const page = openPage(context, { workspace: read });
  page.live.start();
  await goLive(page);
  page.latest().send({ event: "workspace", visible: [snapshotViewKey(questions)], questionCoverageUnchanged: true });
  await page.settle();
  assert.deepEqual(currentData().workspace?.snapshots, [questions]);
  assert.deepEqual(currentData().workspace?.questionSources, initial.questionSources);
  pending.reject(new ConnectionProblem("unreachable"));
  await page.settle();
  assert.deepEqual(currentData().workspace?.snapshots, [{ ...questions, refresh: "unknown" }]);
  assert.deepEqual(currentData().workspace?.questionSources, initial.questionSources);
  read.mock.mockImplementation(() => Promise.reject(new ConnectionProblem("unreachable")));
  await page.pass(11 * SECOND);
  assert.equal(currentData().workspace?.snapshots[0]?.expiresAt, stamp.expiresAt);
  await page.pass(SECOND);
  assert.deepEqual(currentData().workspace?.snapshots, []);
  assert.equal(currentData().workspace?.questionSources?.[0]?.status, "expired");
  read.mock.mockImplementation(() => Promise.reject(new ConnectionProblem("refused", "receiver-access")));
  await page.pass(5 * SECOND);
  assert.equal(currentData().workspace, null);
});

test("a workspace report advances activity time before the next display tick", async context => {
  const refresh = Promise.withResolvers<WorkspaceView>();
  const empty: WorkspaceView = { now: START, availability: { plans: "off", questions: "unknown", quota: "off" }, snapshots: [] };
  const read = context.mock.fn(() => refresh.promise);
  read.mock.mockImplementationOnce(() => Promise.resolve(empty));
  const page = openPage(context, { workspace: read });
  page.live.start();
  await goLive(page);

  await page.pass(7 * SECOND);
  const readAt = Date.now();
  const report = { kind: "questions", project: ATLAS, source: "Desktop", questions: [],
    lastRead: readAt, expiresAt: readAt + MINUTE, refresh: "ok" } satisfies SavedSnapshot;
  refresh.resolve({ now: readAt, availability: { ...empty.availability, questions: "last-known" }, snapshots: [report] });
  await page.settle();

  assert.deepEqual(currentData().workspace?.snapshots, [report]);
  assert.equal(currentData().now, START);
  assert.ok(currentData().activityNow >= readAt);
});

test("the page shows a set only when all of it is there, and then each change", async (context) => {
  const page = openPage(context);
  page.live.start();
  page.latest().send(hello(), { event: "section", section: overview(4, 1) });
  await page.settle();
  assert.deepEqual([stream(), running()], ["connecting", null]);
  page.latest().send({ event: "ready" });
  await page.settle();
  assert.deepEqual([stream(), running()], ["live", 1]);
  page.latest().send({ event: "section", section: overview(5, 2) });
  await page.settle();
  assert.equal(running(), 2);
  assert.equal(page.attempts.length, 1);
});

test("a revision that skips makes the page start over from the full set", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(4, 1)]);
  page.latest().send({ event: "section", section: overview(6, 3) });
  await page.settle();
  assert.equal(page.attempts.length, 2, "it asked for everything again, at once");
  assert.ok(page.attempts[0]?.leaving.aborted);
  assert.deepEqual([stream(), running()], ["reconnecting", 1], "what came after the gap is not shown");
  await goLive(page, [overview(6, 3)]);
  assert.equal(running(), 3);
});

test("another run of the server starts its revisions over, and what it does not have is gone", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(9, 1, [ATLAS]), project(ATLAS, 7)]);
  page.latest().end();
  await page.settle();
  page.latest().send(...set([overview(1, 5)], hello({ runId: RUN.replace(/1$/, "2") })));
  await page.settle();
  assert.deepEqual([stream(), running(), Object.keys(currentData().sections)], ["live", 5, ["overview"]]);
  page.latest().send({ event: "section", section: overview(2, 6) });
  await page.settle();
  assert.deepEqual([running(), page.attempts.length], [6, 2]);
});

test("a project that the overview no longer lists is gone, and it may come back", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(1, 1, [ATLAS]), project(ATLAS, 1), hub(ATLAS, 1), phoneHub(ATLAS, 1)]);
  page.latest().send({ event: "section", section: overview(2, 1) });
  await page.settle();
  assert.deepEqual(Object.keys(currentData().sections), ["overview"]);
  page.latest().send({ event: "section", section: project(ATLAS, 2) }, { event: "section", section: hub(ATLAS, 2) }, { event: "section", section: overview(3, 1, [ATLAS]) });
  await page.settle();
  assert.ok(currentData().sections[`project:${ATLAS}`]);
  assert.ok(currentData().sections[`hub:${ATLAS}`]);
  assert.equal(page.attempts.length, 1);
});

test("a server that stops: the data stays, the page says since when, and it asks again with growing pauses", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  await page.pass(10 * SECOND);
  page.latest().send(heartbeat);
  await page.settle();
  await page.pass(5 * SECOND);
  page.latest().end();
  await page.settle();
  assert.equal(stream(), "reconnecting");
  assert.equal(page.attempts.length, 2, "the first attempt is at once");

  const pauses: number[] = [];
  for (let attempt = 2; attempt < 10; attempt += 1) {
    page.latest().fail("unreachable");
    await page.settle();
    assert.equal(stream(), "unreachable");
    const before = Date.now();
    while (page.attempts.length === attempt) await page.pass(500);
    pauses.push((Date.now() - before) / SECOND);
    assert.equal(stream(), "unreachable", "an attempt does not hide that the server is away");
  }
  assert.deepEqual(pauses, [1, 2, 4, 8, 16, 30, 30, 30]);
  assert.equal(running(), 1);
  assert.equal(currentData().contactAt, START + 10 * SECOND);
  assert.ok(currentData().now >= START + 120 * SECOND, "ages go on");

  await goLive(page, [overview(1, 8)]);
  assert.deepEqual([running(), currentData().contactAt], [8, Date.now()]);
});

test("40 seconds without a heartbeat count as no contact, and 39 do not", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  await page.pass(39 * SECOND);
  assert.equal(stream(), "live");
  page.latest().send(heartbeat);
  await page.settle();
  await page.pass(39.5 * SECOND);
  assert.equal(stream(), "live");
  await page.pass(0.5 * SECOND);
  assert.equal(stream(), "unreachable");
  assert.ok(page.attempts[0]?.leaving.aborted);
  assert.equal(currentData().contactAt, START + 39 * SECOND);
  await page.pass(1 * SECOND);
  assert.equal(page.attempts.length, 2);
});

test("a request that failed elsewhere on the page counts too, and the page asks again at once", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  page.live.report("unreachable");
  await page.settle();
  assert.deepEqual([stream(), page.attempts.length], ["unreachable", 2]);
  page.live.report("unreachable");
  await page.settle();
  assert.equal(page.attempts.length, 2, "an attempt is already under way");
  await goLive(page);
});

test("a stream that breaks again and again is not asked for without a pause", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  page.latest().end();
  await page.settle();
  const before = Date.now();
  for (let round = 0; round < 4; round += 1) {
    const attempts = page.attempts.length;
    await goLive(page);
    page.latest().end();
    await page.settle();
    while (page.attempts.length === attempts) await page.pass(500);
  }
  assert.equal(Date.now() - before, 15 * SECOND);
});

test("the page asks at once when it is looked at again or the network returns", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  page.latest().end();
  await page.settle();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    page.latest().fail("unreachable");
    await page.pass(30 * SECOND);
  }
  for (const look of [() => { page.live.setVisible(true); }, () => { page.live.wake(); }]) {
    page.latest().fail("unreachable");
    await page.settle();
    const before = page.attempts.length;
    look();
    await page.settle();
    assert.equal(page.attempts.length, before + 1);
  }
  await goLive(page);
  const before = page.attempts.length;
  page.live.setVisible(true);
  page.live.wake();
  await page.settle();
  assert.equal(page.attempts.length, before, "a stream that was just heard stays open");
});

test("a device that slept finds out at once that its stream is old", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  // No timer runs while a device sleeps. Only the clock goes on.
  context.mock.timers.setTime(START + 10 * MINUTE);
  page.live.setVisible(true);
  await page.settle();
  assert.ok(page.attempts.length >= 2);
  assert.notEqual(stream(), "live");
  await goLive(page, [overview(1, 9)]);
  assert.equal(running(), 9);
});

test("a tab in the background gives its connection back after a minute, and catches up when it is looked at", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  page.live.setVisible(false);
  await page.pass(30 * SECOND);
  page.latest().send(heartbeat);
  await page.pass(29 * SECOND);
  assert.ok(!page.latest().leaving.aborted);
  await page.pass(1 * SECOND);
  assert.ok(page.latest().leaving.aborted);
  await page.pass(5 * MINUTE);
  assert.equal(page.attempts.length, 1, "it does not ask while nobody looks");
  page.live.setVisible(true);
  await page.settle();
  assert.deepEqual([page.attempts.length, stream()], [2, "reconnecting"]);
  await goLive(page);
});

for (const reason of ["sign-in-needed", "signed-out"] as const) {
  test(`a session that ended while it streamed stops the page: ${reason}`, async (context) => {
    const page = openPage(context);
    page.live.start();
    await goLive(page);
    await page.pass(10 * SECOND);
    assert.ok(page.memory.kept.has(KEY));
    page.latest().end();
    await page.settle();
    page.latest().fail(reason);
    await page.settle();
    assert.equal(stream(), reason);
    await page.pass(5 * MINUTE);
    page.live.wake();
    await page.settle();
    assert.equal(page.attempts.length, 2, "it does not ask again by itself");
    assert.deepEqual([running(), page.memory.kept.has(KEY)], reason === "signed-out" ? [null, false] : [1, true]);
    void page.live.connect();
    await goLive(page);
  });
}

test("a page that signed out and is signed in again by another tab has ages that go on", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  page.live.forget();
  await page.pass(MINUTE);
  assert.deepEqual([stream(), running(), page.attempts.length], ["signed-out", null, 1]);
  void page.live.connect();
  await goLive(page);
  const before = currentData().now;
  await page.pass(20 * SECOND);
  assert.ok(currentData().now >= before + 10 * SECOND);
});

test("a different server is named, and the page goes on looking for its own", async (context) => {
  const page = openPage(context);
  page.live.start();
  page.latest().fail("different-server");
  await page.settle();
  assert.equal(stream(), "different-server");
  await page.pass(1 * SECOND);
  await goLive(page);
});

test("a refusal is shown in the server's words", async (context) => {
  const page = openPage(context);
  page.live.start();
  page.latest().fail("refused", "The dashboard is open in too many places.");
  await page.settle();
  assert.deepEqual([stream(), currentData().refusal], ["unreachable", "The dashboard is open in too many places."]);
  await page.pass(1 * SECOND);
  await goLive(page);
  assert.equal(currentData().refusal, null);
});

test("a server from another build is noticed, also when its data cannot be read", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page);
  assert.equal(currentData().isUpdated, false);
  page.latest().end();
  await page.settle();
  page.latest().send(...set([overview(1, 2)], hello({ build: "newer" })));
  await page.settle();
  assert.deepEqual([stream(), currentData().isUpdated, running()], ["live", true, 2]);
  page.latest().fail("unreadable");
  await page.settle();
  assert.deepEqual([stream(), running()], ["unreadable", 2]);
});

test("asking again by hand ends when the answer is known", async (context) => {
  const page = openPage(context);
  page.live.start();
  page.latest().fail("unreachable");
  await page.settle();
  const answers: string[] = [];
  void page.live.connect().then(() => { answers.push(stream()); });
  await page.settle();
  assert.equal(answers.length, 0);
  page.latest().fail("unreachable");
  await page.settle();
  void page.live.connect().then(() => { answers.push(stream()); });
  await goLive(page);
  assert.deepEqual(answers, ["unreachable", "live"]);
});

test("the demo's clock stands still, and another server's clock is taken over", async (context) => {
  const page = openPage(context);
  page.live.start();
  page.latest().send(...set([overview(1, 1)], hello({ now: "2026-12-19T14:32:00.000Z", isDemo: true })));
  await page.settle();
  await page.pass(25 * SECOND);
  assert.deepEqual([currentData().isDemo, currentData().now], [true, Date.parse("2026-12-19T14:32:00.000Z")]);
  page.latest().end();
  await page.settle();
  page.latest().send(...set([overview(1, 1)], hello({ now: new Date(Date.now() + 7 * MINUTE).toISOString() })));
  await page.settle();
  await page.pass(20 * SECOND);
  assert.ok(Math.abs(currentData().now - (Date.now() + 7 * MINUTE)) <= 10 * SECOND);
});

test("the first receiver clock sample governs snapshot expiry when the browser clock is ahead", async (context) => {
  const receiverStart = START - 2 * MINUTE;
  const snapshot: SavedSnapshot = {
    kind: "plans", project: ATLAS, source: "Fixture laptop", plans: [],
    lastRead: receiverStart, expiresAt: receiverStart + 10 * SECOND, refresh: "ok",
  };
  const page = openPage(context, { workspace: () => {
    const now = receiverStart + (Date.now() - START);
    return Promise.resolve({ now, availability: { plans: "last-known", questions: "off", quota: "off" }, snapshots: [snapshot] });
  } });
  page.live.start();
  page.latest().send(...set([overview(1, 1)], hello({ now: new Date(receiverStart).toISOString() })));
  await page.settle();
  assert.deepEqual(currentData().workspace?.snapshots, [snapshot]);
  await page.pass(4 * SECOND);
  assert.deepEqual(currentData().workspace?.snapshots, [snapshot]);
  await page.pass(7 * SECOND);
  assert.deepEqual(currentData().workspace?.snapshots, []);
  assert.equal(currentData().workspace?.availability.plans, "unknown");
});

test("the last data is there when the page opens without its server, with its time, for one day", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(1, 3), devices, hub(ATLAS), phoneHub(ATLAS), comment]);
  await page.pass(5 * SECOND);
  const text = page.memory.kept.get(KEY) ?? "";
  assert.ok(text.includes("my comment"));
  assert.ok(!text.includes("words of a plan"), "no plan text");
  assert.ok(!text.includes("devices"), "only list data");
  assert.ok(!text.includes(`hub:${ATLAS}`), "no hub section saved in browser storage, a phone's own neither");
  for (let beat = 0; beat < 3; beat += 1) {
    await page.pass(15 * SECOND);
    page.latest().send(heartbeat);
    await page.settle();
  }
  page.live.setVisible(false);
  const heardAt = currentData().contactAt;
  assert.equal(heardAt, START + 50 * SECOND);
  clear("connecting");

  context.mock.timers.setTime(Date.now() + DAY - 1);
  const later = newPage(context, { memory: page.memory });
  later.live.start();
  assert.deepEqual([stream(), running(), currentData().contactAt], ["connecting", 3, heardAt]);
  later.latest().fail("unreachable");
  await later.settle();
  assert.deepEqual([stream(), running()], ["unreachable", 3]);
  await later.pass(20 * SECOND);
  assert.deepEqual([running(), page.memory.kept.has(KEY)], [null, false], "the day is over while the page is open");
});

test("a server that goes away right after the page opened leaves the copy too", async (context) => {
  for (const goAway of [(page: Page) => { page.latest().end(); }, (page: Page) => { page.live.report("unreachable"); }]) {
    const page = stops.length === 0 ? openPage(context) : newPage(context);
    page.live.start();
    await goLive(page);
    assert.ok(!page.memory.kept.has(KEY));
    goAway(page);
    await page.settle();
    assert.ok(page.memory.kept.has(KEY));
  }
});

test("a copy that is too old, damaged or of a signed-out person is deleted and not shown", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(1, 3)]);
  await page.pass(5 * SECOND);
  const good = page.memory.kept.get(KEY) ?? "";
  const cases: [string, string, number, boolean][] = [
    ["a day old", good, DAY, true], ["cut off", good.slice(0, -9), 0, true], ["of another form", '{"heardAt":1}', 0, true],
    ["with a broken section", good.replace('"verified":3', '"verified":-3'), 0, true], ["signed out", good, 0, false], ["from the future", good, -2 * DAY, true],
  ];
  const now = Date.now();
  const read = (memory: Memory, later: number, isSignedIn: boolean) => new SavedData(memory, () => isSignedIn).read(now + later);
  assert.equal(read(page.memory, 0, true)?.sections.length, 1);
  for (const [label, text, later, isSignedIn] of cases) {
    const memory = new Memory();
    memory.kept.set(KEY, text);
    assert.equal(read(memory, later, isSignedIn), null, label);
    assert.ok(!memory.kept.has(KEY), label);
  }
});

test("a browser without room keeps no older copy, and a sign-out in another tab is final", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(1, 3)]);
  await page.pass(5 * SECOND);
  assert.ok(page.memory.kept.has(KEY));
  page.memory.isFull = true;
  page.latest().send({ event: "section", section: overview(2, 4) });
  await page.pass(10 * SECOND);
  assert.ok(!page.memory.kept.has(KEY));

  clear("connecting");
  let isSignedIn = true;
  const other = newPage(context, { isSignedIn: () => isSignedIn });
  other.live.start();
  await goLive(other);
  isSignedIn = false;
  await other.pass(10 * SECOND);
  assert.ok(!other.memory.kept.has(KEY));
});

test("a server that has not read its projects yet does not replace the copy", async (context) => {
  const page = openPage(context);
  page.live.start();
  await goLive(page, [overview(1, 3)]);
  await page.pass(5 * SECOND);
  const copy = page.memory.kept.get(KEY);
  assert.ok(copy !== undefined);
  page.latest().end();
  await page.settle();
  await goLive(page, []);
  await page.pass(10 * SECOND);
  assert.equal(page.memory.kept.get(KEY), copy);
});

test("a signed-out tab removes a late cache or draft written from another tab", async (t) => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const events = new EventTarget();
  const fakes = {
    localStorage: storage,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  for (const [key, value] of Object.entries(fakes)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous === undefined) Reflect.deleteProperty(globalThis, key);
      else Object.defineProperty(globalThis, key, previous);
    });
  }
  const write = (key: string, newValue = "late text") => {
    values.set(key, newValue);
    events.dispatchEvent(Object.assign(new Event("storage"), { key, newValue, storageArea: storage }));
  };

  write("upshot.draft");
  assert.equal(values.get("upshot.draft"), "late text", "a session ended by a restart can retain drafts");
  values.clear();
  await signOut();
  write("upshot.last-data");
  write("upshot.draft");
  write("other.preference");
  assert.deepEqual([...values.keys()], ["other.preference"]);

  write("upshot.sign-in", JSON.stringify({ token: "a".repeat(43), publicKey: "b" }));
  write("upshot.draft");
  assert.equal(values.get("upshot.draft"), "late text", "a new sign-in may keep data");
  values.delete("upshot.sign-in");
  write("upshot.draft");
  assert.equal(values.get("upshot.draft"), "late text", "a restart after the new sign-in can retain drafts");
});
