import assert from "node:assert/strict";
import { test } from "node:test";

import { noLog } from "../../server/log/index.ts";
import { openPlanText } from "../../server/plan-text/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { planDocumentSchema, type PlanVersion } from "../../shared/plan.ts";
import { problemSchema } from "../../shared/sign-in.ts";
import { startDemoServer } from "./demo-server.ts";
import { build, newHome, stopAtEnd } from "./fixtures.ts";

const demo = await startDemoServer({ home: newHome(), folder: build });
stopAtEnd(demo);
const host = new URL(demo.address).host;

function signIn(): string {
  const token = demo.sessions.trade(demo.sessions.createTicket());
  assert.ok(token !== null);
  return token;
}
const token = signIn();

function projectWith(plan: string): { id: string; versions: PlanVersion[] } {
  for (const { data } of demo.data.sections.list("pc")) {
    if (!("planVersions" in data)) continue;
    const versions = data.planVersions.filter((version) => version.plan === plan);
    if (versions.length > 0) return { id: data.id, versions };
  }
  throw new Error(`The demo has no plan ${plan}.`);
}
const { id: atlas, versions } = projectWith("sync.md");
const worktree = versions.map(({ source }) => source).find((source) => source.kind === "worktree")?.id ?? "";

async function ask(query: Readonly<Record<string, string>> | string, authorization = `Bearer ${token}`) {
  const response = await demo.server.inject({
    method: "GET", url: `/api/plan-text?${new URLSearchParams(query).toString()}`, headers: { host, origin: demo.address, ...(authorization === "" ? {} : { authorization }) },
  });
  return { status: response.statusCode, text: response.body, code: problemSchema.safeParse(response.json()).data?.error.code };
}

test("a signed-in page gets the whole text of the version that it names", async () => {
  const own = await ask({ project: atlas, plan: "sync.md" });
  assert.equal(own.status, 200);
  assert.deepEqual(planDocumentSchema.parse(JSON.parse(own.text)), demo.data.plan(atlas, "sync.md", { kind: "default" }));
  const other = planDocumentSchema.parse(JSON.parse((await ask({ project: atlas, plan: "sync.md", worktree })).text));
  assert.deepEqual([other.source.kind, other.hash], ["worktree", versions.find(({ source }) => source.kind === "worktree")?.hash]);
  assert.notEqual(other.hash, versions[0]?.hash);
});

test("nobody reads a plan without a session that is open", async () => {
  const ended = signIn();
  const session = demo.sessions.find(ended);
  assert.ok(typeof session === "object");
  session.signOut();
  for (const authorization of ["", "Bearer ", `Bearer ${"a".repeat(43)}`, `Upshot-Command ${token}`, `Bearer ${ended}`]) {
    const { status, text } = await ask({ project: atlas, plan: "sync.md" }, authorization);
    assert.equal(status, 401, authorization);
    assert.doesNotMatch(text, /sync|conflict/i);
  }
  assert.equal((await ask({ project: atlas, plan: "sync.md", token }, "")).status, 401, "a token in the address");
});

test("the PC and a phone may read plans, and only with a session", () => {
  const { routes } = openPlanText({ data: demo.data, log: noLog, stop: new CleanStop(), now: demo.data.now, process: { home: "", built: "", launched: false, stop: () => undefined } });
  assert.deepEqual(routes.map(({ method, path, audience, access }) => [method, path, audience, access]), [["GET", "/api/plan-text", "pc-and-phone", "session"]]);
});

test("a project that was removed is unknown at once, although its last data is still there", async () => {
  const { isRegistered } = demo.data;
  try {
    demo.data.isRegistered = () => false;
    assert.ok(demo.data.plan(atlas, "sync.md", { kind: "default" }) !== null);
    const removed = await ask({ project: atlas, plan: "sync.md" });
    const unknown = await ask({ project: "0".repeat(64), plan: "sync.md" });
    assert.deepEqual([removed.status, removed.code], [404, "plan-gone"]);
    assert.deepEqual(removed, unknown, "the answer does not tell the two apart");
  } finally {
    demo.data.isRegistered = isRegistered;
  }
});

test("a plan or a version that is not there is refused in words for the person", async () => {
  for (const query of [{ project: atlas, plan: "absent.md" }, { project: atlas, plan: "sync.md", worktree: "0".repeat(64) }, { project: projectWith("hooks.md").id, plan: "hooks.md" }]) {
    const { status, code } = await ask(query);
    assert.deepEqual([status, code], [404, "plan-gone"], JSON.stringify(query));
  }
});

test("only a project, a plan's file name and a worktree's ID can be asked for", async () => {
  const plan = "sync.md";
  const wrong = [
    "", { project: atlas }, { plan }, { project: "atlas", plan }, { project: atlas, plan: "../../secret.md" }, { project: atlas, plan: "..\\secret.md" }, { project: atlas, plan: "secret.txt" },
    { project: atlas, plan, worktree: "C:/code/atlas" }, { project: atlas, plan, path: "C:/code" }, `project=${atlas}&plan=${plan}&plan=carts.md`,
  ];
  for (const query of wrong) assert.deepEqual([(await ask(query)).status, (await ask(query)).code], [400, "invalid-request"], JSON.stringify(query));
});

test("what the server holds beside a plan's contract stays on the server", async () => {
  const { plan } = demo.data;
  try {
    demo.data.plan = (...of) => {
      const document = plan(...of);
      return document === null ? null : { ...document, folder: "C:/Users/someone/atlas" };
    };
    const { status, text } = await ask({ project: atlas, plan: "sync.md" });
    assert.equal(status, 200);
    assert.doesNotMatch(text, /someone/);
  } finally {
    demo.data.plan = plan;
  }
});
