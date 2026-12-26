import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { renameSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { AREAS, type Database, openDatabase } from "../../server/database/index.ts";
import { HubItems } from "../../server/hub-items/index.ts";
import { ITEM_CHANGED, keptAnswerSchema, PLAN_GONE } from "../../shared/hub-items.ts";
import { problemSchema } from "../../shared/sign-in.ts";
import { newHome } from "./fixtures.ts";
import { activity, appFolder, before, countOf, fileOf, inDatabase, itemOf, registered, served, startedAt, withRecords, yes } from "./hub-items-fixture.ts";

/** The database of a build from before attaching, whose items have no plan. */
const beforeAttach = AREAS.map((one) => one.area === "hub-items" ? { ...one, steps: one.steps.slice(0, 1) } : one);
/** Keeps an item as such a build did. */
const keptBefore = (database: Database, project: string, id: string) => {
  database.write("hub-items", (sql) => sql.prepare("INSERT INTO hub_items (project, id, title, type, started_at, sessions) VALUES (?, ?, ?, 'Implementation', ?, '[]')")
    .run(project, id, `Title of ${id}`, startedAt));
};
const versionOf = (home: string) => {
  const sql = new DatabaseSync(fileOf(home), { readOnly: true });
  try {
    return sql.prepare("SELECT version FROM areas WHERE area = 'hub-items'").get()?.["version"];
  } finally {
    sql.close();
  }
};

test("upgrading from attachments preserves the plan and archive, and a refused suggestion survives restart", () => {
  const { home, id } = registered();
  const prior = AREAS.map((one) => one.area === "hub-items" ? { ...one, steps: one.steps.slice(0, 2) } : one);
  inDatabase(home, (_items, database) => {
    keptBefore(database, id, "one");
    keptBefore(database, id, "two");
    database.write("hub-items", (sql) => {
      sql.exec("UPDATE hub_items SET plan = 'sync.md' WHERE id = 'two'");
      sql.prepare("INSERT INTO hub_archived (project, item) VALUES (?, 'two')").run(id);
    });
  }, prior);
  const change = { plan: null, was: null, suggestions: { before: null, after: ["sync.md"] } };
  inDatabase(home, (items, database) => {
    assert.equal(items.list(id).items[0]?.declined, null);
    const other = new HubItems(database);
    assert.equal(items.attach(id, "one", change, yes), "attached");
    assert.equal(other.attach(id, "one", change, yes), "nothing");
    assert.equal(other.forget(id, "one", null), false, "the other window never saw this answer");
    assert.equal(other.attach(id, "one", { ...change, suggestions: { before: null, after: "all" } }, yes), "changed");
    assert.equal(other.attach(id, "one", { ...change, plan: "sync.md", suggestions: { before: null, after: null } }, yes), "changed");
  });
  assert.equal(versionOf(home), 3);
  inDatabase(home, (items, database) => {
    assert.deepEqual(items.list(id), { items: [itemOf("one", { declined: ["sync.md"] }), itemOf("two", { plan: "sync.md" })], archived: [{ item: "two" }] });
    database.write("hub-items", (sql) => sql.exec("UPDATE hub_items SET declined = 'broken' WHERE id = 'one'"));
    assert.equal(items.list(id).items[0]?.declined, null);
    assert.equal(items.attach(id, "one", change, yes), "attached");
  });
});

test("a database from before attaching keeps every item, and each can then be attached", () => {
  const { home, id } = registered();
  inDatabase(home, (_items, database) => {
    for (const item of ["one", "two"]) keptBefore(database, id, item);
    database.write("hub-items", (sql) => sql.prepare("INSERT INTO hub_archived (project, item) VALUES (?, 'two')").run(id));
  }, beforeAttach);
  assert.equal(versionOf(home), 1);
  inDatabase(home, (items) => {
    assert.deepEqual(items.list(id), { items: [itemOf("one"), itemOf("two")], archived: [{ item: "two" }] });
    assert.equal(items.attach(id, "one", { plan: "sync.md", was: null }, yes), "attached");
  });
  assert.equal(versionOf(home), 3);
  inDatabase(home, (items) => { assert.deepEqual(items.list(id).items, [itemOf("one", { plan: "sync.md" }), itemOf("two")]); });
});

test("a program that ends in the middle of the upgrade, or a lock, leaves every item, and the next start upgrades", async () => {
  const { home, id } = registered();
  inDatabase(home, (_items, database) => { keptBefore(database, id, "one"); }, beforeAttach);
  const step = AREAS.find(({ area }) => area === "hub-items")?.steps[1];
  assert.ok(step !== undefined);
  // It ends after the new column is written and before the version is.
  const script = `import { DatabaseSync } from "node:sqlite"; const sql = new DatabaseSync(process.argv[1]); sql.exec("BEGIN IMMEDIATE"); sql.exec(process.argv[2]); console.log("changed"); setInterval(() => {}, 1000);`;
  const other = spawn(process.execPath, ["--input-type=module", "--eval", script, fileOf(home), step], { stdio: ["ignore", "pipe", "ignore"] });
  await once(other.stdout, "data");
  assert.throws(() => openDatabase(appFolder(home)), /cannot be read/, "the other program still holds it");
  const ended = once(other, "exit");
  other.kill("SIGKILL");
  await ended;
  inDatabase(home, (items) => { assert.deepEqual(items.list(id).items, [itemOf("one")]); });
  assert.equal(versionOf(home), 3);
});

test("many programs that upgrade at once keep every item", async () => {
  const { home, id } = registered();
  inDatabase(home, (_items, database) => { keptBefore(database, id, "one"); }, beforeAttach);
  const module = pathToFileURL(join(import.meta.dirname, "../../server/database/index.ts")).href;
  const script = `import { openDatabase } from ${JSON.stringify(module)}; openDatabase(process.argv[1]).close();`;
  const codes = await Promise.all(Array.from({ length: 4 }, async () => {
    const other = spawn(process.execPath, ["--input-type=module", "--eval", script, appFolder(home)], { stdio: "ignore" });
    await once(other, "exit");
    return other.exitCode;
  }));
  assert.deepEqual(codes, [0, 0, 0, 0]);
  inDatabase(home, (items) => { assert.deepEqual(items.list(id).items, [itemOf("one")]); });
});

test("removing a project deletes its items from a database from before attaching, and does not upgrade it", async () => {
  const { home, id, remove } = withRecords(before);
  inDatabase(home, (_items, database) => { keptBefore(database, id, "one"); }, beforeAttach);
  assert.equal((await remove(id)).code, 0);
  assert.deepEqual([countOf(home, "hub_items", id), versionOf(home)], [0, 1]);
});

test("an item is attached, moved, detached and given back, over a restart and a move of the project", async () => {
  const { home, root, registry, id, report, loseSessions } = registered();
  report({ id: "one", title: "Pin a plan" });
  const first = await served(home, id);
  await first.keep("one");
  const plans = async ({ statusCode, body }: { statusCode: number; body: string }, status = 200) => {
    assert.equal(statusCode, status, body);
    return (await first.list()).items.map(({ plan }) => plan);
  };
  assert.deepEqual(await plans(await first.post("attach", { id: "one", plan: "sync.md", was: null })), ["sync.md"]);
  // Only an Undo can name a plan that the Hub does not have, because the item can have been attached to it before.
  assert.deepEqual(await plans(await first.post("attach", { id: "one", plan: "gone.md", was: "sync.md" }), 409), ["sync.md"]);
  assert.deepEqual(await plans(await first.post("attach", { id: "one", plan: "gone.md", was: "sync.md", isUndo: true })), ["gone.md"]);
  assert.deepEqual(await plans(await first.post("attach", { id: "one", plan: "sync.md", was: "gone.md" })), ["sync.md"]);
  assert.deepEqual(await plans(await first.post("attach", { id: "one", plan: null, was: "sync.md" })), [null]);
  assert.deepEqual(await plans(await first.post("attach", { id: "one", plan: "sync.md", was: null, isUndo: true, suggestions: { before: "all", after: null } })), ["sync.md"]);
  // Nothing goes back to recent activity, or is removed, by a page that shows it without its plan.
  assert.deepEqual(await plans(await first.post("forget", { id: "one" }), 409), ["sync.md"]);
  assert.deepEqual(await plans(await first.post("forget", { id: "one", was: "other.md" }), 409), ["sync.md"]);
  loseSessions();
  await first.running.stop();

  renameSync(root, `${root} moved`);
  registry.move(id, `${root} moved`, true);
  const next = await served(home, id);
  assert.deepEqual((await next.list()).items.map(({ title, plan }) => [title, plan]), [["Pin a plan", "sync.md"]]);
  assert.equal((await next.post("forget", { id: "one", was: "sync.md" })).statusCode, 200);
  assert.deepEqual((await next.list()).items, []);
});

test("attaching recent activity keeps it in the same write, and says whether it was kept before", async () => {
  const { home, id, report } = registered();
  report({ id: "one", title: "Pin a plan" }, { id: "two", title: "Read it" });
  const { eventually, post, list } = await served(home, id);
  const kept = (answer: { json: () => unknown }) => keptAnswerSchema.parse(answer.json());
  const first = kept(await eventually("keep", { id: "one", plan: "sync.md" }));
  assert.deepEqual([first.kept, first.did, first.items[0]?.plan], ["one", "kept", "sync.md"]);
  // The same choice in another window, which still shows the activity.
  const again = kept(await post("keep", { id: "one", plan: "sync.md" }));
  assert.deepEqual([again.did, again.items[0]?.plan], ["nothing", "sync.md"]);
  // A window that only keeps it does not take it off its plan.
  assert.equal(kept(await post("keep", { id: "one" })).items[0]?.plan, "sync.md");
  assert.equal((await post("keep", { id: "two", plan: "gone.md" })).statusCode, 409);
  assert.deepEqual((await list()).items.map(({ id: item }) => item), ["one"], "nothing is kept without its plan");
  await post("keep", { id: "two" });
  const later = kept(await post("keep", { id: "two", plan: "sync.md" }));
  assert.deepEqual([later.did, ...later.items.map(({ plan }) => plan)], ["attached", "sync.md", "sync.md"]);
});

test("a window that still shows ended activity attaches the item that another window kept of it", async () => {
  const { home, id, report, loseSessions } = registered();
  report({ id: "one", title: "Pin a plan" });
  const first = await served(home, id);
  await first.keep("one");
  loseSessions();
  await first.running.stop();

  const { eventually, post, list } = await served(home, id);
  const answer = await eventually("keep", { id: "one", plan: "sync.md" });
  assert.equal(answer.statusCode, 200, answer.body);
  const attached = keptAnswerSchema.parse(answer.json());
  assert.deepEqual([attached.kept, attached.did, attached.items[0]?.plan], ["one", "attached", "sync.md"]);
  assert.equal(keptAnswerSchema.parse((await post("keep", { id: "one", plan: "sync.md" })).json()).did, "nothing");
  const codeOf = async (body: object) => problemSchema.parse((await post("keep", body)).json()).error.code;
  assert.equal(await codeOf({ id: "one", plan: "gone.md" }), PLAN_GONE);
  await post("attach", { id: "one", plan: "gone.md", was: "sync.md", isUndo: true });
  assert.equal(await codeOf({ id: "one", plan: "sync.md" }), ITEM_CHANGED, "it is at another plan, so the window reads again");
  assert.equal(await codeOf({ id: "never", plan: "sync.md" }), "activity-gone");
  assert.deepEqual((await list()).items.map(({ plan }) => plan), ["gone.md"]);
});

test("a stored plan that cannot be read shows as none, and the item can still be attached, detached and forgotten", () => {
  inDatabase(newHome(), (items, database) => {
    const spoil = () => { database.write("hub-items", (sql) => sql.prepare("UPDATE hub_items SET plan = ? WHERE project = 'a'").run("no such / plan")); };
    const planOf = () => items.list("a").items[0]?.plan;
    items.keep("a", activity("one"), yes);
    items.keep("b", activity("one"), yes, "y.md");
    spoil();
    assert.equal(planOf(), null);
    assert.equal(items.attach("a", "one", { plan: "x.md", was: "z.md" }, yes), "changed");
    assert.equal(items.attach("a", "one", { plan: "x.md", was: null }, yes), "attached");
    assert.equal(planOf(), "x.md");
    spoil();
    assert.deepEqual(items.keep("a", activity("one"), yes, "x.md"), { id: "one", did: "attached" });
    spoil();
    assert.equal(items.attach("a", "one", { plan: null, was: null }, yes), "nothing");
    spoil();
    assert.equal(items.forget("a", "one", "x.md"), false);
    assert.equal(items.forget("a", "one", null), true);
    assert.deepEqual([items.list("a").items, items.list("b").items[0]?.plan], [[], "y.md"]);
  });
});

test("a choice from a window that shows an earlier state changes nothing, and the same choice twice is one", () => {
  inDatabase(newHome(), (items, database) => {
    const other = new HubItems(database);
    items.keep("a", activity("one"), yes);
    items.keep("b", activity("one"), yes);
    const planOf = (project = "a") => items.list(project).items[0]?.plan;
    assert.equal(items.attach("a", "one", { plan: "x.md", was: null }, yes), "attached");
    assert.equal(other.attach("a", "one", { plan: "x.md", was: null }, yes), "nothing", "the same choice");
    assert.equal(other.attach("a", "one", { plan: "y.md", was: null }, yes), "changed");
    assert.equal(other.attach("a", "one", { plan: null, was: "y.md" }, yes), "changed");
    assert.equal(other.keep("a", activity("one"), yes, "y.md"), "changed");
    assert.equal(other.forget("a", "one", null), false);
    assert.deepEqual([planOf(), planOf("b")], ["x.md", null]);
    assert.equal(items.attach("a", "none", { plan: "x.md", was: null }, yes), "changed");
    assert.equal(items.attach("a", "one", { plan: null, was: "x.md" }, () => false), "gone");
    assert.equal(planOf(), "x.md");
    assert.equal(other.forget("a", "one", "x.md"), true);
    assert.equal(other.forget("a", "one", null), true, "it is gone already");
  });
});

test("an archive blocks a late keep with a plan and the Undo of an attachment", () => {
  inDatabase(newHome(), (items) => {
    items.keep("a", activity("one"), yes);
    items.keep("a", activity("two"), yes, "x.md");
    for (const item of ["one", "two"]) items.archive("a", { item }, yes);
    assert.equal(items.keep("a", activity("one"), yes, "x.md"), "changed");
    assert.equal(items.attach("a", "two", { plan: null, was: "x.md", isUndo: true }, yes), "changed");
    assert.equal(items.attach("a", "two", { plan: "x.md", was: null }, yes), "nothing");
    assert.deepEqual(items.list("a").items.map(({ plan }) => plan), [null, "x.md"]);
  });
});
