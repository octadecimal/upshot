import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { setImmediate as turn } from "node:timers/promises";

import Fastify from "fastify";
import { z } from "zod";

import { type DataCore, openDataCore } from "../../server/data/index.ts";
import { openInbox } from "../../server/inbox/index.ts";
import { addRoutes, Problem, type Route } from "../../server/http/index.ts";
import { noLog } from "../../server/log/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import type { InboxSection, SendRequest } from "../../shared/inbox.ts";
import type { PlanDocument, PlanSource } from "../../shared/plan.ts";
import { commit, git, INDEX, plan, temporaryFolder, write } from "./git-fixture.ts";
import { copyWith, DEFAULT, openInboxIn, QUESTION, replyTo } from "./inbox-fixture.ts";
import { openStore } from "./store-fixture.ts";

const parent = temporaryFolder();
const MINUTE = 60_000;
let homes = 0;

async function until(condition: () => boolean, what: string): Promise<void> {
  const limit = performance.now() + 20_000;
  while (!condition()) {
    assert.ok(performance.now() < limit, `Waited too long until ${what}.`);
    await turn();
  }
}

/** A server's inbox over a registered project, with a clock that only the test moves, and an agent in another connection. */
async function setUp(t: TestContext, before: (home: string, projectId: string) => void = () => undefined) {
  homes += 1;
  const home = join(parent, String(homes));
  const { register } = openStore(home);
  const { id: projectId, root } = register("Atlas");
  before(home, projectId);
  t.mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now: Date.UTC(2026, 11, 19, 14, 32) });
  const data: DataCore = openDataCore({
    home, build: "0123456789ab", version: "4.0.0", workerFile: join(import.meta.dirname, "fake-worker.ts"),
    watchFolders: () => ({ follow: () => undefined, close: () => undefined }),
  });
  const stop = new CleanStop();
  const { routes } = openInbox({ data, log: noLog, stop, now: () => Date.now(), process: { home, built: "", launched: false, stop: () => undefined } });
  t.after(async () => { await data.close(); });
  await data.refresh();
  const agent = openInboxIn(openPrivateFolder(home, { create: true }).path, Date.now());
  return {
    home, projectId, root, data, agent,
    section: (): InboxSection => {
      const section = data.sections.get("inbox");
      assert.ok(section?.name === "inbox");
      return section.data;
    },
    routes,
    post: await listen(routes),
    refresh: () => data.refresh(),
    document: (name: string, source: PlanSource = DEFAULT): PlanDocument => {
      const found = data.plan(projectId, name, source);
      assert.ok(found !== null, name);
      return found;
    },
  };
}
type SetUp = Awaited<ReturnType<typeof setUp>>;

/** Asks a route over a listener that signs everyone in. The journeys send the same through every check. */
async function listen(routes: readonly Route[]) {
  let device: string | null = null;
  const server = Fastify({ logger: false });
  server.decorateRequest("session", null);
  server.addHook("onRequest", (request, _reply, done) => {
    request.session = { audience: device === null ? "pc" : "phone", device, isOpen: () => true, onEnd: () => () => undefined, mayWrite: () => true, signOut: () => undefined };
    done();
  });
  server.setErrorHandler((error, _request, reply) => error instanceof Problem ? reply.code(error.status).send({ code: error.code }) : reply.send(error));
  addRoutes(server, routes);
  await server.ready();
  return async (name: string, payload: object, from: string | null = null) => {
    device = from;
    const response = await server.inject({ method: "POST", url: `/api/inbox/${name}`, payload });
    const body: unknown = response.json();
    return { status: response.statusCode, body, ...problemSchema.safeParse(body).data };
  };
}
const problemSchema = z.object({ code: z.string() });
/** What a refused request gives. */
const refused = (status: number, code: string) => ({ status, body: { code }, code });

/** A comment on the paragraph of a plan that has this text. */
function commentOn({ document, projectId }: SetUp, text: string, source: PlanSource = DEFAULT, copy = 0): SendRequest {
  const found = document("sync.md", source).blocks.filter((block) => block.type === "paragraph" && JSON.stringify(block.text).includes(text))[copy];
  assert.ok(found !== undefined, text);
  return { id: randomUUID(), target: { kind: "paragraph", projectId, plan: "sync.md", source, paragraph: found.paragraph }, body: { option: null, note: `About ${text}` } };
}
const fates = ({ section }: SetUp) => section().replies.map(({ body, state, outdatedBecause, target }) => (
  [body.note, state, outdatedBecause, target.kind === "paragraph" && target.source.kind].filter((part) => part !== undefined).join(" ")
));
const syncPlan = (...paragraphs: string[]) => plan("Offline sync", "active", `## Goal\n\n${paragraphs.join("\n\n")}\n`);

test("the section shows what an agent asked in another process, and a page's reply reaches the agent", async (t) => {
  const { agent, projectId, section, post } = await setUp(t);
  assert.deepEqual(section(), { questions: [], replies: [], readPlans: [] });
  const session = agent.session();
  const question = agent.inbox.ask(session, { ...QUESTION, projectId });
  t.mock.timers.tick(1000);
  assert.deepEqual(section().questions, [question]);

  const request = replyTo(question, { option: "b", note: null });
  const sent = await post("send", request, "Pocket phone");
  assert.deepEqual([sent.status, sent.body], [200, section().replies[0]]);
  assert.deepEqual(section().replies[0]?.from, { kind: "device", name: "Pocket phone" });
  assert.equal((await post("edit", { id: request.id, version: 1, body: { option: "a", note: null } })).status, 200);
  assert.deepEqual([section().replies[0]?.from, section().replies[0]?.version], [{ kind: "pc" }, 2]);
  assert.deepEqual(agent.inbox.take(session, null).replies.map(({ reply }) => reply.body.option), ["a"]);
  t.mock.timers.tick(1000);
  assert.deepEqual([section().questions[0]?.state, section().replies[0]?.state], ["answered", "picked-up"]);
  assert.deepEqual(await post("edit", { id: request.id, version: 2, body: { option: "b", note: null } }), refused(409, "picked-up"));
  t.mock.timers.setTime(Date.now() + 121 * MINUTE);
  assert.equal((await post("close", { id: request.id })).status, 200);
  assert.deepEqual([section().replies[0]?.state, section().replies[0]?.result], ["done", "Closed by you"]);
});

test("a route refuses what the rules refuse, with a status that fits, and is there for phones too", async (t) => {
  const { agent, projectId, post, section, routes } = await setUp(t);
  for (const { path, audience, access } of routes) assert.deepEqual([path, audience, access], [path, "pc-and-phone", "session"]);
  const session = agent.session();
  const inChat = agent.inbox.ask(session, { ...QUESTION, projectId, answerIn: "chat" });
  const question = agent.inbox.ask(session, { ...QUESTION, projectId });
  assert.deepEqual(await post("send", replyTo(inChat)), refused(403, "chat-only"));
  assert.deepEqual(await post("send", replyTo(question, { option: "z", note: null })), refused(400, "invalid-body"));
  assert.deepEqual(await post("dismiss", { questionId: randomUUID() }), refused(404, "not-found"));
  for (const body of [{}, { ...replyTo(question), from: "pc" }, replyTo(question, { option: null, note: null }), replyTo(question, { option: null, note: "x".repeat(4001) }), replyTo(question, { option: null, note: "\u001b[2J" })]) {
    assert.deepEqual(await post("send", body), refused(400, "invalid-request"));
  }
  assert.equal((await post("dismiss", { questionId: question.id })).status, 200);
  assert.deepEqual(section().replies, []);
  assert.equal(section().questions.find(({ id }) => id === question.id)?.state, "dismissed");
});

test("a page that cannot save hears why, and nothing is half saved", async (t) => {
  const { agent, projectId, post, section, home, data } = await setUp(t);
  const question = agent.inbox.ask(agent.session(), { ...QUESTION, projectId });
  data.database.read((sql) => { sql.exec("PRAGMA max_page_count = 1"); });
  const long = { option: null, note: "x".repeat(4000) };
  const statuses = [];
  for (let count = 0; count < 6; count += 1) statuses.push(await post("send", replyTo(agent.inbox.ask(agent.session(), { ...QUESTION, projectId }), long)));
  assert.ok(statuses.some(({ status, code }) => status === 503 && code === "disk-full"), JSON.stringify(statuses));
  data.database.read((sql) => { sql.exec("PRAGMA max_page_count = 100000"); });
  assert.equal((await post("send", replyTo(question, long))).status, 200);
  t.mock.timers.tick(1000);
  assert.equal(section().replies.length, statuses.filter(({ status }) => status === 200).length + 1);

  // Another program keeps the file locked for longer than SQLite waits.
  const other = new DatabaseSync(join(openPrivateFolder(home, { create: true }).path, "dashboard.sqlite"));
  data.database.read((sql) => { sql.exec("PRAGMA busy_timeout = 20"); });
  other.exec("BEGIN IMMEDIATE");
  const busy = await post("dismiss", { questionId: question.id });
  other.close();
  assert.deepEqual(busy, refused(503, "busy"));
  assert.equal((await post("dismiss", { questionId: question.id })).status, 200);
});

test("a comment is outdated as soon as the server sees that its paragraph changed, and only that one", async (t) => {
  const open = await setUp(t);
  const { root, post, refresh, section, agent } = open;
  commit(root, { "docs/plans/sync.md": syncPlan("First part.", "Same.", "Same.", "Last part.") });
  await refresh();
  assert.equal((await post("send", commentOn(open, "First part."))).status, 200);
  assert.equal((await post("send", commentOn(open, "Same.", DEFAULT, 1))).status, 200);
  assert.equal((await post("send", commentOn(open, "Last part."))).status, 200);
  const [first] = section().replies;
  assert.ok(first?.target.kind === "paragraph" && first.target.excerpt === "First part.");
  const old = commentOn(open, "First part.");

  write(root, { "docs/plans/sync.md": syncPlan("First part, again.", "Same.", "Last part.") });
  await refresh();
  assert.deepEqual(fates(open), [
    "About First part. outdated paragraph-changed default", "About Same. outdated paragraph-changed default", "About Last part. waiting default",
  ]);
  assert.deepEqual(await post("send", old), refused(409, "paragraph-changed"));
  t.mock.timers.tick(1000);
  assert.deepEqual(agent.inbox.take(agent.session(), { ...copyWith([]), projectId: open.projectId, has: () => true }).comments.map(({ body }) => body.note), ["About Last part."]);
});

test("when a worktree merged and is gone, its comments move to the default version or are outdated", async (t) => {
  const open = await setUp(t);
  const { root, home, data, projectId, post, refresh } = open;
  const path = join(home, "edit-sync");
  git(root, "worktree", "add", "-q", "-b", "edit-sync", path);
  commit(path, { "docs/plans.md": INDEX, "docs/plans/sync.md": syncPlan("Kept.", "Reworded on the way.") });
  await refresh();
  const project = data.sections.get(`project:${projectId}`)?.data;
  assert.ok(project !== undefined && "planVersions" in project);
  const source = project.planVersions.find((version) => version.source.kind === "worktree")?.source;
  assert.ok(source !== undefined);
  const late = commentOn(open, "Kept.", source);
  for (const text of ["Kept.", "Reworded on the way."]) assert.equal((await post("send", commentOn(open, text, source))).status, 200);

  commit(root, { "docs/plans/sync.md": syncPlan("Kept.", "Reworded at last.") });
  git(root, "worktree", "remove", "--force", path);
  await refresh();
  assert.deepEqual(fates(open), ["About Kept. waiting default", "About Reworded on the way. outdated version-gone worktree"]);
  assert.deepEqual(await post("send", late), refused(409, "version-gone"));
});

test("a version that is missing while its worktree is still there is believed gone only after a while", async (t) => {
  const open = await setUp(t);
  const { root, home, data, projectId, post, refresh } = open;
  const path = join(home, "edit-sync");
  git(root, "worktree", "add", "-q", "-b", "edit-sync", path);
  write(path, { "docs/plans/sync.md": syncPlan("Only here.") });
  await refresh();
  const project = data.sections.get(`project:${projectId}`)?.data;
  assert.ok(project !== undefined && "planVersions" in project);
  const source = project.planVersions.find((version) => version.source.kind === "worktree")?.source;
  assert.ok(source !== undefined);
  await post("send", commentOn(open, "Only here.", source));
  // The folder cannot be read for a moment, as while Git writes a new branch there.
  rmSync(join(path, "docs", "plans.md"));
  await refresh();
  assert.deepEqual(fates(open), ["About Only here. waiting worktree"]);
  t.mock.timers.tick(MINUTE);
  await refresh();
  assert.deepEqual(fates(open), ["About Only here. waiting worktree"]);
  t.mock.timers.tick(MINUTE);
  await refresh();
  await until(() => fates(open)[0]?.includes("outdated") === true, "the comment was outdated");
  assert.deepEqual(fates(open), ["About Only here. outdated version-gone worktree"]);
});

/** Comments on the paragraph "Only here." of a plan that only a worktree has, and returns the worktree's folder. */
async function commentInWorktree(open: SetUp): Promise<string> {
  const { root, home, data, projectId, post, refresh } = open;
  const path = join(home, "first-plan");
  git(root, "worktree", "add", "-q", "-b", "first-plan", path);
  write(path, { "docs/plans.md": INDEX, "docs/plans/sync.md": syncPlan("Only here.") });
  await refresh();
  const project = data.sections.get(`project:${projectId}`)?.data;
  assert.ok(project !== undefined && "planVersions" in project);
  const source = project.planVersions.find((version) => version.source.kind === "worktree")?.source;
  assert.ok(source !== undefined);
  assert.equal((await post("send", commentOn(open, "Only here.", source))).status, 200);
  return path;
}

for (const { name, files } of [
  { name: "an empty plans folder", files: { "docs/plans.md": "# Plans\n", "docs/plans/.gitkeep": "" } },
  { name: "no plans folder", files: { "README.md": "Atlas\n" } },
]) {
  test(`a comment ends with its worktree when the default branch has ${name}`, async (t) => {
    const open = await setUp(t);
    const { root, refresh } = open;
    git(root, "rm", "-rq", "docs");
    commit(root, files);
    const path = await commentInWorktree(open);
    git(root, "worktree", "remove", "--force", path);
    await refresh();
    assert.deepEqual(fates(open), ["About Only here. outdated version-gone worktree"]);
  });
}

test("a comment waits while the default branch's plans cannot be read", async (t) => {
  const open = await setUp(t);
  const { root, refresh } = open;
  const path = await commentInWorktree(open);
  rmSync(join(root, "docs", "plans.md"));
  git(root, "worktree", "remove", "--force", path);
  for (let minute = 0; minute < 3; minute += 1) {
    await refresh();
    assert.deepEqual(fates(open), ["About Only here. waiting worktree"]);
    t.mock.timers.tick(MINUTE);
  }
  write(root, { "docs/plans.md": INDEX });
  await refresh();
  assert.deepEqual(fates(open), ["About Only here. outdated version-gone worktree"]);
});

for (const { name, others } of [{ name: "the only plan", others: {} }, { name: "one of two plans", others: { "docs/plans/carts.md": plan("Carts", "active") } }]) {
  test(`a comment on ${name} of the default branch ends once the plan stays away, and not during a switch of branches`, async (t) => {
    const open = await setUp(t);
    const { root, post, refresh } = open;
    commit(root, { "docs/plans/sync.md": syncPlan("Only plan."), ...others });
    await refresh();
    assert.equal((await post("send", commentOn(open, "Only plan."))).status, 200);
    git(root, "rm", "-q", "docs/plans/sync.md");
    await refresh();
    assert.deepEqual(fates(open), ["About Only plan. waiting default"]);
    git(root, "reset", "-q", "--hard");
    await refresh();
    t.mock.timers.tick(2 * MINUTE);
    await refresh();
    assert.deepEqual(fates(open), ["About Only plan. waiting default"], "it came back");

    git(root, "rm", "-q", "docs/plans/sync.md");
    git(root, "commit", "-q", "-m", "docs: drop the plan");
    await refresh();
    assert.deepEqual(fates(open), ["About Only plan. waiting default"]);
    t.mock.timers.tick(2 * MINUTE);
    await refresh();
    assert.deepEqual(fates(open), ["About Only plan. outdated version-gone default"]);
  });
}

test("only the current text of a proposed plan can be marked as read", async (t) => {
  const { root, projectId, post, refresh, document, section } = await setUp(t);
  const read = () => ({ projectId, plan: "sync.md", hash: document("sync.md").hash });
  assert.deepEqual(await post("read", read()), refused(409, "plan-changed"), "the plan is active");
  commit(root, { "docs/plans/sync.md": plan("Offline sync", "proposed") });
  await refresh();
  const first = read();
  assert.equal((await post("read", first)).status, 200);
  assert.equal((await post("read", first)).status, 200);
  assert.deepEqual(section().readPlans.map(({ hash }) => hash), [first.hash]);
  commit(root, { "docs/plans/sync.md": plan("Offline sync", "proposed", "## Goal\n\nOther text.\n") });
  await refresh();
  assert.deepEqual(await post("read", first), refused(409, "plan-changed"));
});

test("a project that is removed while a question is open takes the question with it", async (t) => {
  const { agent, projectId, home, refresh, section } = await setUp(t);
  const session = agent.session();
  const question = agent.inbox.ask(session, { ...QUESTION, projectId });
  t.mock.timers.tick(1000);
  assert.equal(section().questions.length, 1);
  rmSync(join(home, ".upshot-dashboard", "projects", `${projectId}.json`));
  await refresh();
  assert.deepEqual(section().questions, []);
  assert.throws(() => agent.inbox.withdraw(session, question.id, "withdrawn"), /no such question/);
});

test("what changed while no server ran is right in the section from the start", async (t) => {
  let asked = 0;
  const { section, data } = await setUp(t, (home, projectId) => {
    const { inbox, session } = openInboxIn(openPrivateFolder(home, { create: true }).path, Date.UTC(2026, 11, 19, 14));
    inbox.ask(session(), { ...QUESTION, projectId });
    asked = inbox.section().questions.length;
    rmSync(join(home, ".upshot-dashboard", "projects", `${projectId}.json`));
  });
  assert.equal(asked, 1);
  assert.equal(data.database.read((sql) => sql.prepare("SELECT count(*) AS held FROM inbox_questions").get())?.["held"], 0);
  assert.deepEqual(section().questions, []);
});
