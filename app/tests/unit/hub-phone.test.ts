import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setImmediate as turn } from "node:timers/promises";

import { readProject } from "../../server/builder/index.ts";
import { openDataCore } from "../../server/data/index.ts";
import { Pairing } from "../../server/devices/index.ts";
import { Identity } from "../../server/identity/index.ts";
import { openRegistry, publishObservation, publishT3Sessions, t3SessionKey } from "../../server/library/index.ts";
import { createServer, routesOf } from "../../server/listener/index.ts";
import { noLog } from "../../server/log/index.ts";
import { T3Unavailable } from "../../server/programs/index.ts";
import { SAMPLE_FRESH_MS } from "../../server/protocol/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { consent, type T3Cli } from "../../server/t3-sync/index.ts";
import { hubThreadsSchema, THREADS_PATH } from "../../shared/hub-threads.ts";
import { type PhoneHubSection, phoneHubSectionSchema } from "../../shared/hub.ts";
import { isHubSection, isPhoneHubSection, type Section, type StreamEvent, streamEventSchema } from "../../shared/sections.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { BUILD_INFO, build } from "./fixtures.ts";
import { commit, git, temporaryFolder } from "./git-fixture.ts";
import { openStream } from "./stream-fixture.ts";

const HOUR = 60 * 60_000;
const parent = temporaryFolder();
let count = 0;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

const INDEX = `# Plans

## Areas

- Search

## Search

| Document | Read when |
| --- | --- |
| [Sync](plans/sync.md) | Always |
| [Old](plans/old.md) | Never |
| [Gone](plans/gone.md) | Never |
`;
const SYNC = `# Offline sync

**Status:** active
**Area:** Search
**Follows:** [Old](old.md)
**Affects:** Search, Serach

## Slices

### Slice 1: First

- **Status:** merged in #7
- **Merge:** on green

The summary of the first slice.

### Slice 2: Second

- **Status:** authorized on Dec 20, 2026
- **Depends on:** Slice 1
- **Gates:** The owner decides
- **Merge:** after testing

**Outcome** The second slice ships.
`;
const OLD = `# Polling

**Status:** superseded
**Area:** Search
**Replaced by:** [Sync](sync.md#slice-1-first)

## Slices

### Slice 1: Poll

- **Status:** superseded by [Slice 1](sync.md#slice-1-first)

**Outcome** Nothing polls.
`;

const GONE = `# Fax

**Status:** complete
**Area:** Search
**Retired:** Its page was removed.
`;

/** A thread of the invented T3. Nothing of it may reach a phone's Hub. */
interface Thread { [field: string]: unknown; title: string; threadId: string; latestRunId: string; projectId: string; worktreePath: string | null }
const THREAD: Thread = {
  threadId: "private-thread", projectId: "private-project", title: "A private thread title", status: "running",
  latestRunId: "private-run", activeRunId: "private-run", worktreePath: null, pendingBackgroundTasks: [],
  waitingForInput: false, createdAt: "2026-12-20T10:00:00.000Z", updatedAt: "2026-12-20T11:00:00.000Z", link: "https://app.t3.codes/a/this-pc/private-thread",
};
const T3_KEY = t3SessionKey(THREAD.threadId);

/** A registered repository whose `main` has three plans, and a way to report work in it. */
function fixture() {
  count += 1;
  const home = join(parent, String(count));
  mkdirSync(home);
  const root = join(home, "atlas");
  git(home, "init", "-q", "-b", "main", root);
  commit(root, { "docs/plans.md": INDEX, "docs/plans/sync.md": SYNC, "docs/plans/old.md": OLD, "docs/plans/gone.md": GONE });
  const registry = openRegistry(home);
  const registration = registry.register(root, "Atlas");
  const { id } = registration;
  const now = Date.now();
  const report = (assignments: Record<string, unknown>[]) =>
    publishObservation(registry, { version: 1, projectId: id, runId: randomUUID(), observedAt: now, assignments }, now);
  return { home, root, registry, registration, id, now, report };
}

const task = (id: string, more: Record<string, unknown> = {}) => ({ id, attemptId: `${id}-1`, state: "completed", ...more });
const hook = (id: string, name: string, more: Record<string, unknown> = {}) =>
  task(id, { kind: "session", source: "claude-hook", sessionKey: hash(name), ...more });
const titlesOf = (hub: PhoneHubSection) => hub.status === "available" ? hub.activity.items.map(({ title }) => title).sort() : [];

interface Device {
  events: StreamEvent[];
  text: () => string;
  until: (fits: (section: Section) => boolean) => Promise<void>;
  closed: Promise<void>;
  /** What the phone holds of its Hub: the last section it got. */
  hub: () => PhoneHubSection;
  hubs: () => Section[];
}

/**
 * The real data core with the PC's listener and a phone's beside it, as the server opens them. T3 is invented, and it has one
 * running thread.
 */
async function site(t: TestContext, { home, id }: Pick<ReturnType<typeof fixture>, "home" | "id">, thread = THREAD) {
  const cli: T3Cli = (command) => "list" in command || "show" in command
    ? Promise.resolve({ environmentId: "this-pc", output: JSON.stringify("list" in command ? [thread] : { thread, messages: [] }) })
    : Promise.reject(new Error("Nothing starts or is sent here."));
  const core = openDataCore({ home, ...BUILD_INFO, workerFile: join(import.meta.dirname, "fake-worker.ts"), cli,
    watchFolders: () => ({ follow: () => undefined, close: () => undefined }) });
  const stop = new CleanStop();
  stop.add("database", core.close);
  const parts = { data: core, stop, now: core.now, log: noLog, identity: new Identity(), sessions: new PcSessions(), run: randomUUID(), folder: build, t3: cli,
    process: { home, built: build, launched: false, stop: () => undefined } };
  const pc = createServer(parts);
  const address = await pc.listen({ host: "127.0.0.1", port: 0 });
  const [origin, owner] = ["https://pc.example.ts.net:8443", "person@example.test"];
  const paired = new Pairing(core.database, core.now, () => undefined);
  const phone = createServer({ ...parts, listener: "phone", phone: { owner, origin, paired, routes: routesOf(parts, () => null, BUILD_INFO), ready: () => true, observe: () => undefined } });
  const port = Number(new URL(await phone.listen({ host: "127.0.0.1", port: 0 })).port);
  t.after(async () => {
    phone.server.closeAllConnections();
    await phone.close();
    await stop.run(pc);
  });
  await core.refresh();

  const headers = { host: new URL(origin).host, origin, "tailscale-user-login": owner };
  const pair = async () => {
    const answer = await phone.inject({ method: "POST", url: "/api/pair", headers, payload: { code: paired.issue(), name: "Phone" } });
    return { ...headers, authorization: `Bearer ${signInSchema.parse(answer.json()).token}` };
  };
  const follow = async (as: Record<string, string>): Promise<Device> => {
    const events: StreamEvent[] = [];
    const looks = new Set<() => void>();
    const closed = Promise.withResolvers<undefined>();
    let text = "";
    let read = 0;
    const until = (fits: (event: StreamEvent) => boolean) => new Promise<void>((resolve, reject) => {
      const look = () => {
        if (!events.some(fits)) return;
        looks.delete(look);
        resolve();
      };
      looks.add(look);
      look();
      void closed.promise.then(() => { reject(new Error("The stream ended first.")); });
    });
    const asked = request({ host: "127.0.0.1", port, path: "/api/events", headers: as }, (response) => {
      assert.equal(response.statusCode, 200);
      response.setEncoding("utf8");
      response.on("data", (part: string) => {
        text += part;
        for (let end = text.indexOf("\n\n", read); end !== -1; end = text.indexOf("\n\n", read)) {
          events.push(streamEventSchema.parse(JSON.parse(text.slice(read, end).replace(/^data: /, ""))));
          read = end + 2;
        }
        for (const look of looks) look();
      });
      response.on("close", () => { closed.resolve(undefined); });
    });
    asked.on("error", () => { closed.resolve(undefined); });
    asked.end();
    await until(({ event }) => event === "ready");
    const hubs = () => events.flatMap((event) => event.event === "section" && isPhoneHubSection(event.section) ? [event.section] : []);
    return {
      events, hubs, text: () => text, closed: closed.promise,
      until: (fits) => until((event) => event.event === "section" && fits(event.section)),
      hub: () => {
        const last = hubs().at(-1);
        assert.ok(last !== undefined && isPhoneHubSection(last));
        return last.data;
      },
    };
  };
  let marks = 1000;
  /** Resolves when the phone has everything that was sent until now. */
  const caughtUp = async (device: Device) => {
    marks += 1;
    const verified = marks;
    core.sections.set({ name: "overview", data: { projects: [], activeCount: { coverage: "complete", verified } } });
    await device.until((section) => section.name === "overview" && section.data.activeCount.verified === verified);
  };
  const pcHub = () => {
    const section = core.sections.get(`hub:${id}`);
    assert.ok(section !== undefined && isHubSection(section) && section.data.status === "available");
    return section.data;
  };
  return { core, address, parts, phone, paired, headers, pair, follow, caughtUp, pcHub };
}

/** Nothing in it comes from T3 or tells which session did something, not even the part of a hash that an ID holds. */
function assertNothingFromT3(text: string, sessions: readonly string[]): void {
  for (const secret of [THREAD.title, THREAD.threadId, THREAD.latestRunId, THREAD.projectId, "T3 session", "T3 · ", "t3-"]) assert.ok(!text.includes(secret), secret);
  for (const session of sessions) assert.ok(!text.includes(session.slice(0, 16)), `the hash ${session}`);
}

test("a phone gets the Hub's plans, each fact by its name", async (t) => {
  const one = fixture();
  const { pair, follow } = await site(t, one);
  const device = await follow(await pair());
  const hub = device.hub();
  assert.ok(hub.status === "available");
  assert.ok(hub.plans.every(({ firstSeenAt }) => firstSeenAt !== null));
  const target = { plan: "sync.md", slice: "sync/1" };
  assert.deepEqual({ ...hub, plans: hub.plans.map((plan) => ({ ...plan, firstSeenAt: null })) }, {
    id: one.id, name: "Atlas", status: "available", branch: "main", commit: git(one.root, "rev-parse", "HEAD").trim(), noPlans: false, history: "available",
    plans: [
      { name: "gone.md", title: "Fax", state: "complete", firstSeenAt: null, unreadableSlices: 0, area: "Search", retired: "Its page was removed." },
      { name: "old.md", title: "Polling", state: "superseded", firstSeenAt: null, unreadableSlices: 0, area: "Search", replacedBy: { text: "[Sync](sync.md#slice-1-first)", targets: [target] } },
      { name: "sync.md", title: "Offline sync", state: "active", firstSeenAt: null, unreadableSlices: 0, area: "Search", follows: "old.md", affects: { areas: ["Search"], unknown: ["Serach"] } },
    ],
    slices: [
      { id: "1", ref: "old/1", plan: "old.md", title: "Poll", state: "superseded", merge: null, gates: null, dependsOn: [], prs: [] },
      { id: "1", ref: "sync/1", plan: "sync.md", title: "First", state: "merged", merge: "on green", gates: null, dependsOn: [], prs: [{ number: 7, url: null }] },
      { id: "2", ref: "sync/2", plan: "sync.md", title: "Second", state: "authorized", merge: "after testing", gates: "The owner decides", dependsOn: [{ text: "Slice 1", resolved: true, target: "sync/1" }], prs: [] },
    ],
    areas: ["Search"],
    replacements: [{ slice: "old/1", text: "[Slice 1](sync.md#slice-1-first)", targets: [target] }],
    activity: { olderMayBeMissing: true, items: [] },
  });
});

test("a field that nobody chose for phones makes the section invalid", () => {
  const { home, registration } = fixture();
  const { hub, phoneHub: { section } } = readProject({ home, registration, now: Date.now(), fresh: true, known: [] });
  assert.ok(section.status === "available" && phoneHubSectionSchema.safeParse(section).success);
  assert.equal(phoneHubSectionSchema.safeParse(hub).success, false, "the PC's section never passes for a phone's");
  const [plan, slice] = [section.plans[0], section.slices[0]];
  const item = { title: "Loose", role: "Session", startedAt: null, notFound: null };
  assert.ok(phoneHubSectionSchema.safeParse({ ...section, activity: { ...section.activity, items: [item] } }).success);
  for (const changed of [
    { ...section, threads: 3 },
    { ...section, plans: [{ ...plan, startedAt: null }] },
    { ...section, slices: [{ ...slice, summary: "" }] },
    { ...section, activity: { ...section.activity, items: [{ ...item, sessions: [hash("a")] }] } },
    { ...section, activity: { ...section.activity, items: [{ ...item, id: "one" }] } },
    { ...section, activity: { ...section.activity, leftOut: 2 } },
    { ...section, activity: { ...section.activity, olderMayBeMissing: false } },
  ]) assert.equal(phoneHubSectionSchema.safeParse(changed).success, false, JSON.stringify(changed).slice(-120));
});

test("a phone's activity has no item with a record from T3, and only titles that its project section carries", async (t) => {
  const one = fixture();
  const { now } = one;
  one.report([
    task("loose", { title: "Loose work", startedAt: now - HOUR }),
    task("missing", { title: "Plan the offline mode", kind: "plan", planKey: "offline-mode" }),
    task("untitled", { kind: "review" }),
    task("bound", { title: "Bound to a run of T3", t3AttemptId: `t3-${"a".repeat(24)}` }),
    task("retried", { title: "Retried outside T3", attemptId: "retried-1", t3AttemptId: `t3-${"b".repeat(24)}` }),
    task("retried", { title: "Retried outside T3", attemptId: "retried-2" }),
    hook("claude-one", "hook alone", { title: "Claude alone", startedAt: now - 2 * HOUR }),
    hook("claude-both", "both", { title: "Seen by both" }),
    task("t3-both", { kind: "session", source: "t3", title: "T3 · both", sessionKey: hash("both") }),
    task("t3-only", { kind: "session", source: "t3", title: "T3 · only", sessionKey: T3_KEY }),
    task("done", { title: "Done in a T3 session", sessionKey: hash("does a task") }),
    task("t3-does", { kind: "session", source: "t3", title: "T3 · does", sessionKey: hash("does a task") }),
    // One slice of this name is missing on `main`, and the checkout below has it. The phone's project section shows the slice's title then.
    task("elsewhere", { title: "Words that only the PC has", sliceRef: "sync/9" }),
  ]);
  writeFileSync(join(one.root, "docs", "plans", "sync.md"), `${SYNC}\n### Slice 9: Ninth\n\n- **Status:** proposed\n\n**Outcome** Later.\n`);
  const { pair, follow, pcHub } = await site(t, one);
  const device = await follow(await pair());

  assert.deepEqual((pcHub().activity?.items ?? []).map(({ title }) => title).sort(), [
    "Bound to a run of T3", "Claude alone", "Done in a T3 session", "Loose work", "Plan the offline mode", "Retried outside T3",
    "T3 · both", "T3 · only", "Untitled review", "Words that only the PC has",
  ], "the PC has them all");
  const hub = device.hub();
  assert.ok(hub.status === "available");
  assert.deepEqual(new Map(hub.activity.items.map(({ title, ...item }) => [title, item])), new Map([
    ["Loose work", { role: "Implementation", startedAt: new Date(now - HOUR).toISOString(), notFound: null }],
    ["Plan the offline mode", { role: "Planning", startedAt: null, notFound: "offline-mode" }],
    ["Claude alone", { role: "Session", startedAt: new Date(now - 2 * HOUR).toISOString(), notFound: null }],
  ]));
  assertNothingFromT3(JSON.stringify(hub), ["hook alone", "both", "does a task"].map(hash).concat(T3_KEY));
  assert.ok(!device.events.some((event) => event.event === "section" && isHubSection(event.section)), "the PC's section goes to no phone");
});

test("work is left out when a record from T3 shares its ID or its session, wherever that record is", () => {
  const { home, registration, now, report } = fixture();
  const bound = { t3AttemptId: `t3-${"d".repeat(24)}` };
  report([
    task("loose", { title: "Loose work" }),
    task("bound", { title: "Bound", sessionKey: hash("shared"), ...bound }),
    task("beside", { title: "In the session of a bound task", sessionKey: hash("shared") }),
    task("same", { title: "Bound under a session's ID", t3AttemptId: `t3-${"e".repeat(24)}` }),
    task("same", { attemptId: "same-2", kind: "session", source: "claude-hook", sessionKey: hash("same"), title: "Session under a bound task's ID" }),
    hook("moved", "first", { title: "Session with two keys" }),
    hook("moved", "second", { attemptId: "moved-2", title: "Session with two keys" }),
    task("t3-first", { kind: "session", source: "t3", title: "T3 · first", sessionKey: hash("first") }),
  ]);
  const { hub, phoneHub } = readProject({ home, registration, now, fresh: true, known: [] });
  assert.ok(hub.status === "available");
  assert.deepEqual(hub.activity?.items.map(({ title }) => title).sort(), [
    "Bound", "In the session of a bound task", "Loose work", "Session under a bound task's ID", "Session with two keys", "T3 · first",
  ], "the PC keeps each apart");
  assert.deepEqual(phoneHub.activity.map(({ item }) => item.title), ["Loose work"]);
});

test("two sessions with one title are not one, so a hidden one does not pass under the other's name", async (t) => {
  const one = fixture();
  const linked = join(one.home, "linked");
  git(one.root, "worktree", "add", "-q", "-b", "topic", linked);
  one.report([
    hook("claude-main", "main", { title: "Claude session", startedAt: one.now - HOUR }),
    // The phone's project section leaves this one out while a task works in the same checkout.
    hook("claude-topic", "topic", { title: "Claude session", worktreeKey: hash(linked), startedAt: one.now - 2 * HOUR }),
    task("agent", { title: "Work in the checkout", state: "started", worktreeKey: hash(linked) }),
  ]);
  const { pair, follow, pcHub } = await site(t, one);
  const device = await follow(await pair());
  assert.equal(pcHub().activity?.items.length, 3);
  assert.deepEqual(titlesOf(device.hub()), ["Claude session", "Work in the checkout"]);
});

test("after each kind of change a phone gets its own section, and a change that only T3 made sends none", async (t) => {
  const one = fixture();
  one.report([hook("claude-one", "one", { title: "Claude one" }), hook("claude-two", "two", { title: "Claude two" })]);
  const { core, pair, follow, caughtUp, pcHub } = await site(t, one);
  const device = await follow(await pair());
  assert.deepEqual(titlesOf(device.hub()), ["Claude one", "Claude two"]);
  let sent = device.hubs().length;
  const changed = async (what: string, times: number) => {
    await core.refresh();
    await caughtUp(device);
    assert.equal(device.hubs().length, sent + times, what);
    sent += times;
  };

  await changed("nothing", 0);
  one.report([task("t3-new", { kind: "session", source: "t3", title: "T3 · new", sessionKey: T3_KEY }), task("bound", { title: "A bound task", t3AttemptId: `t3-${"c".repeat(24)}` })]);
  await changed("work that only T3 knows", 0);
  assert.equal(pcHub().activity?.items.length, 4);
  one.report([task("loose", { title: "Loose work" })]);
  await changed("a new task", 1);
  assert.deepEqual(titlesOf(device.hub()), ["Claude one", "Claude two", "Loose work"]);
  one.report([task("t3-two", { kind: "session", source: "t3", title: "T3 · two", sessionKey: hash("two") })]);
  await changed("T3 recorded a session that a hook had recorded", 1);
  assert.deepEqual(titlesOf(device.hub()), ["Claude one", "Loose work"]);
  commit(one.root, { "docs/plans/sync.md": SYNC.replace("authorized on Dec 20, 2026", "in progress") });
  await changed("a new commit", 1);
  const hub = device.hub();
  assert.ok(hub.status === "available");
  assert.equal(hub.commit, git(one.root, "rev-parse", "HEAD").trim());
  assert.equal(hub.slices.find(({ ref }) => ref === "sync/2")?.state, "in progress");
  commit(one.root, { "docs/plans/sync.md": SYNC.replace("Offline sync", "Sync without a network").replace("authorized on Dec 20, 2026", "superseded by [Slice 1](#slice-1-first)") });
  await changed("a replaced slice", 1);
  const replaced = device.hub();
  assert.ok(replaced.status === "available");
  assert.deepEqual(replaced.replacements.map(({ slice }) => slice).sort(), ["old/1", "sync/2"]);

  const everything = JSON.stringify(device.hubs());
  assertNothingFromT3(everything, ["one", "two"].map(hash).concat(T3_KEY));
  assert.ok(!everything.includes("A bound task"));
});

test("a phone's Hub is the same with T3 sync and the T3 switch on and off", async (t) => {
  const one = fixture();
  const linked = join(one.home, "linked");
  git(one.root, "worktree", "add", "-q", "-b", "topic", linked);
  one.report([
    hook("claude-one", "one", { title: "Claude one" }),
    hook("claude-topic", "topic", { title: "Claude in the checkout", worktreeKey: hash(linked) }),
  ]);
  const { core, address, parts, pair, follow, caughtUp } = await site(t, one, { ...THREAD, worktreePath: linked });
  const device = await follow(await pair());
  assert.deepEqual(titlesOf(device.hub()), ["Claude in the checkout", "Claude one"]);

  // The switch: the PC reads the threads, and the phone hears nothing of it.
  const before = device.events.length;
  const token = parts.sessions.trade(parts.sessions.createTicket());
  assert.ok(token !== null);
  const ask = (url: string, isOn?: boolean) => fetch(`${address}${THREADS_PATH}${url}`, {
    headers: { origin: address, authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(isOn === undefined ? {} : { method: "PUT", body: JSON.stringify({ isOn }) }),
  });
  assert.equal((await ask("/switch", true)).status, 200);
  const threads = hubThreadsSchema.parse(await (await ask(`?project=${one.id}`)).json());
  assert.ok(threads.state === "read");
  assert.deepEqual(threads.threads.map(({ title, key }) => [title, key]), [[THREAD.title, T3_KEY]]);
  await core.refresh();
  assert.equal((await ask("/switch", false)).status, 200);
  await core.refresh();
  await caughtUp(device);
  assert.deepEqual(device.events.slice(before).flatMap((event) => event.event === "section" && event.section.name.includes("hub:") ? [event.section.name] : []), []);

  // Sync: while T3's session stands for the checkout in the project section, the hook's session is in neither.
  consent(one.home, true);
  core.sync?.status();
  await device.until((section) => section.name === `project:${one.id}` && "tasks" in section.data && section.data.tasks?.some(({ source }) => source === "t3") === true);
  await caughtUp(device);
  assert.deepEqual(titlesOf(device.hub()), ["Claude one"]);
  consent(one.home, false);
  core.sync?.status();
  await caughtUp(device);
  assert.deepEqual(titlesOf(device.hub()), ["Claude in the checkout", "Claude one"]);

  assertNothingFromT3(JSON.stringify(device.hubs()), ["one", "topic"].map(hash).concat(T3_KEY));
  for (const secret of [THREAD.title, THREAD.threadId, THREAD.latestRunId]) assert.ok(!device.text().includes(secret), "no section has it");
});

test("a phone's Hub follows its project section when T3's session there runs out of time", async (t) => {
  const { home, root, id, now, report } = fixture();
  const linked = join(home, "linked");
  git(root, "worktree", "add", "-q", "-b", "topic", linked);
  t.mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now });
  report([hook("claude-one", "one", { title: "Claude one", worktreeKey: hash(linked) })]);
  let isOpen = true;
  const thread = { ...THREAD, worktreePath: linked };
  const cli: T3Cli = (command) => isOpen
    ? Promise.resolve({ environmentId: "this-pc", output: JSON.stringify("list" in command ? [thread] : { thread, messages: [] }) })
    : Promise.reject(new T3Unavailable("closed"));
  const core = openDataCore({ home, ...BUILD_INFO, workerFile: join(import.meta.dirname, "fake-worker.ts"), cli,
    watchFolders: () => ({ follow: () => undefined, close: () => undefined }) });
  t.after(core.close);
  const titles = () => {
    const section = core.sections.get(`phone-hub:${id}`);
    return section !== undefined && isPhoneHubSection(section) ? titlesOf(section.data) : null;
  };
  await core.refresh();
  assert.deepEqual(titles(), ["Claude one"]);
  consent(home, true);
  core.sync?.status();
  const limit = performance.now() + 15_000;
  while (titles()?.length !== 0) {
    assert.ok(performance.now() < limit, "T3's session stands for the checkout");
    await turn();
  }
  isOpen = false;
  t.mock.timers.tick(SAMPLE_FRESH_MS + 1);
  assert.deepEqual(titles(), ["Claude one"], "at the same moment as in the project section");
});

test("what T3's own report stored stays out", () => {
  const { home, root, registry, registration, now } = fixture();
  const at = new Date(now - 1000).toISOString();
  publishT3Sessions(registry, {
    version: 1, bindings: [], projects: [{ id: THREAD.projectId, workspaceRoot: root }],
    reads: [{ thread: { ...THREAD, worktreePath: root }, checkedAt: now, recentRuns: [{ runId: THREAD.latestRunId, status: "running", requestedAt: at, startedAt: at, completedAt: null }] }],
  }, now);
  const { hub, phoneHub } = readProject({ home, registration, now, fresh: true, known: [] });
  assert.ok(hub.status === "available");
  assert.deepEqual(hub.activity?.items.map(({ sessions }) => sessions), [[T3_KEY]]);
  assert.deepEqual(phoneHub.activity, []);
});

test("a phone gets nothing more once its pairing ends or it signs out, and cannot come back", async (t) => {
  const one = fixture();
  const { core, phone, paired, pair, follow, caughtUp } = await site(t, one);
  for (const end of [
    () => { for (const { id } of paired.list()) paired.remove(id); return Promise.resolve(); },
    async (as: Record<string, string>) => { assert.equal((await phone.inject({ method: "POST", url: "/api/sign-out", headers: as, payload: {} })).statusCode, 200); },
  ]) {
    const as = await pair();
    const device = await follow(as);
    await caughtUp(device);
    const got = device.text();
    await end(as);
    await device.closed;
    one.report([task(randomUUID(), { title: "Work after the end" })]);
    await core.refresh();
    assert.equal(device.text(), got);
    assert.equal((await phone.inject({ method: "GET", url: "/api/events", headers: as })).statusCode, 401);
  }
});

for (const [what, spoil, reason] of [
  ["has no default branch", (root: string) => { git(root, "branch", "-m", "trunk"); }, "no-default-branch"],
  ["has a broken registration", (_: string, file: string) => { writeFileSync(file, "{}"); }, "invalid-data"],
] as const) test(`one failed look after a project ${what} is one change, whatever T3 or the next looks do`, async (t) => {
  const one = fixture();
  spoil(one.root, join(one.home, ".upshot-dashboard", "projects", `${one.id}.json`));
  const { core, pair, follow, caughtUp } = await site(t, one, { ...THREAD, worktreePath: one.root });
  const device = await follow(await pair());
  const reasons = () => device.hubs().map((section) => isPhoneHubSection(section) && section.data.status === "unavailable" ? section.data.reason : null);
  assert.deepEqual(reasons(), [reason]);
  writeFileSync(join(one.home, "behavior"), `${one.id} fail`);
  await core.refresh();
  await core.refresh();
  // T3 finds the running thread, and then it is gone.
  for (const isOn of [true, false]) {
    const asked = readFileSync(join(one.home, "asked"), "utf8").length;
    consent(one.home, isOn);
    core.sync?.status();
    const limit = performance.now() + 15_000;
    while (reason === "no-default-branch" && readFileSync(join(one.home, "asked"), "utf8").length === asked) {
      assert.ok(performance.now() < limit, "T3's change leads to a look");
      await turn();
    }
    await core.refresh();
  }
  await caughtUp(device);
  assert.deepEqual(reasons(), [reason, "no-answer"]);
});

test("a PC page gets no phone section, and one that cannot be read again says since when", async (t) => {
  const one = fixture();
  one.report([task("loose", { title: "Loose work" })]);
  const { core, address, parts, pair, follow, caughtUp } = await site(t, one);
  const token = parts.sessions.trade(parts.sessions.createTicket());
  assert.ok(token !== null);
  const page = await openStream(address, token);
  await page.until(({ event }) => event === "ready");
  const device = await follow(await pair());
  const name = `phone-hub:${one.id}` as const;

  writeFileSync(join(one.home, "behavior"), `${one.id} fail`);
  await core.refresh();
  await caughtUp(device);
  assert.equal(device.hubs().at(-1)?.stale?.reason, "error");
  assert.deepEqual(titlesOf(device.hub()), ["Loose work"]);
  writeFileSync(join(one.home, "behavior"), "");
  one.report([task("next", { title: "Next work" })]);
  const sent = device.hubs().length;
  await core.refresh();
  await caughtUp(device);
  assert.equal(device.hubs().length, sent + 1);
  assert.equal(device.hubs().at(-1)?.stale, null);
  assert.deepEqual(titlesOf(device.hub()), ["Loose work", "Next work"]);

  assert.ok(!page.events.some((event) => event.event === "section" && isPhoneHubSection(event.section)));
  page.leave();
  one.registry.remove(one.id);
  await core.refresh();
  assert.equal(core.sections.get(name), undefined);
});
