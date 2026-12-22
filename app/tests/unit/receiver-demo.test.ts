import assert from "node:assert/strict";
import { test } from "node:test";

import { run } from "../../cli/index.ts";
import { RECEIVER_DEMOS, receiverDemoWorkspace } from "../../demo/index.ts";
import { createDemoHome } from "../../server/demo-home/index.ts";
import { isCurrentMemberBlocker } from "../../shared/human-action.ts";
import { QUESTION_ACTIONS, QUESTION_COVERAGE, WORKSPACE_PATH, workspaceView, workspaceViewerView } from "../../shared/receiver-workspace.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { HISTORY_PATH, historyIndex } from "../../shared/timeline-history.ts";
import { build, newHome, start } from "./fixtures.ts";
import { authorize, openStream } from "./stream-fixture.ts";

test("receiver scenario selection is restricted to the demo command", async () => {
  const context = { home: newHome(), folder: build };
  assert.equal((await run(["dashboard", "serve", "--receiver=live"], context)).code, 2);
  assert.equal((await run(["dashboard", "serve", "--demo", "--receiver=invalid"], context)).code, 2);
  assert.equal((await run(["dashboard", "--demo", "--receiver=live", "status"], context)).code, 0);
});

for (const example of RECEIVER_DEMOS) {
  test(`the ${example} receiver demo uses the viewer workspace and activity stream`, { timeout: 15_000 }, async (t) => {
    const listener = await start({ home: createDemoHome(example) });
    t.after(listener.stop);
    const { address } = listener;
    const entry = await fetch(address + "/demo", { redirect: "manual" });
    assert.equal(entry.status, 302);
    const ticket = entry.headers.get("location")?.split("#ticket=")[1];
    assert.ok(ticket);
    const signedIn = await fetch(address + "/api/sign-in", {
      method: "POST", headers: { origin: address, "content-type": "application/json" }, body: JSON.stringify({ ticket }),
    });
    const { token } = signInSchema.parse(await signedIn.json());
    const headers = authorize(address, token);
    const denied = await fetch(address + WORKSPACE_PATH, { headers: { origin: address } });
    assert.equal(denied.status, 401);
    const stream = await openStream(address, token);
    t.after(() => { stream.leave(); });
    const hello = await stream.until(event => event.event === "hello");
    assert.ok(hello.event === "hello" && hello.isDemo);
    assert.equal(hello.now, example === "phone" ? "2026-12-19T14:32:00.000Z" : "2026-12-19T18:30:00.000Z");
    await stream.until(event => event.event === "ready");
    const overview = stream.events.find(event => event.event === "section" && event.section.name === "overview");
    assert.ok(overview?.event === "section" && overview.section.name === "overview");
    const phone = example === "phone";
    const live = example === "live" || example === "lost" || example === "actions" || example === "companion";
    const actions = example === "actions" || example === "companion";
    const restore = example === "restore-seven" || example === "restore-twenty";
    assert.equal(overview.section.data.activeCount.verified, phone || live ? 4 : restore ? 1 : 0);
    assert.deepEqual(overview.section.data.projects.map(project => project.name), phone ? ["Atlas", "Grove", "Relay"]
      : example === "off" ? [] : restore ? ["Atlas"] : ["Atlas", "Mosaic"]);
    if (restore) {
      const project = stream.events.find(event => event.event === "section" && event.section.name.startsWith("project:"));
      assert.ok(project?.event === "section" && "state" in project.section.data && project.section.data.state === "available");
      assert.equal(project.section.data.slices.length, example === "restore-seven" ? 7 : 20);
      assert.equal(project.section.data.planVersions.length, 0);
    }
    const projects = stream.events.flatMap(event => event.event === "section" && "sharing" in event.section.data ? [event.section.data] : []);
    for (const project of projects) {
      assert.ok(project.sharing);
      assert.equal(project.sharing.activityCoverage, phone || live ? "complete" : "unknown");
      assert.deepEqual(project.sharing.sources.map(source => source.name),
        phone ? [project.name === "Grove" ? "Laptop" : "Desktop"] : ["Desktop", "Laptop"]);
    }
    assert.ok(!stream.events.some(event => event.event === "section" && ["devices", "inbox", "quota"].includes(event.section.name)));
    const response = await fetch(address + WORKSPACE_PATH, {
      headers: actions ? { ...headers, accept: QUESTION_ACTIONS } : headers,
    });
    assert.equal(response.status, 200);
    const workspace = workspaceViewerView.parse(await response.json());
    assert.equal(workspace.now, Date.parse(hello.now));
    if (actions) {
      const legacy = await fetch(address + WORKSPACE_PATH, { headers });
      assert.ok(workspaceView.safeParse(await legacy.json()).success);
      const coverage = await fetch(address + WORKSPACE_PATH, { headers: { ...headers, accept: QUESTION_COVERAGE } });
      const covered = workspaceViewerView.parse(await coverage.json());
      assert.equal(covered.actions, undefined);
      assert.equal(covered.questionSources?.length, 2);
      assert.deepEqual(workspace.actions?.map(action => action.state), ["open", "answered"]);
      assert.equal(workspace.actions.filter(action => isCurrentMemberBlocker(action, workspace.now)).length, 1);
    }
    const questions = workspace.snapshots.find(row => row.kind === "questions");
    const absent = example === "off" || example === "sleep-expired" || restore;
    const history = await fetch(address + HISTORY_PATH, { headers });
    assert.equal(history.headers.get("cache-control"), "no-store");
    assert.equal(historyIndex.parse(await history.json()).scopes.length, absent || phone ? 0 : 1);
    assert.equal(questions?.questions.length, absent ? undefined : phone ? 2 : example === "sleep-empty" ? 0 : 1);
    assert.equal(workspace.availability.questions, example === "off" ? "off" : absent ? "unknown" : "last-known");
    assert.equal(workspace.snapshots.filter(row => row.kind === "plans").length, example === "off" || phone || restore ? 0 : 2);
    assert.equal(workspace.snapshots.filter(row => row.kind === "quota").length, example === "off" || phone || restore ? 0 : 3);
    const mutation = await fetch(address + "/api/pair", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: "{}" });
    assert.equal(mutation.status, 404);
    if (example === "lost") {
      await stream.closed;
      assert.equal((await fetch(address + WORKSPACE_PATH, { headers })).status, 503);
      assert.equal((await fetch(address + HISTORY_PATH, { headers })).status, 503);
      assert.equal((await fetch(address + "/api/events", { headers })).status, 503);
    }
  });
}

test("receiver fixtures expire by feed and preserve the question deadline", () => {
  const { now, snapshots } = receiverDemoWorkspace("sleep", Date.UTC(2026, 11, 19, 18, 30));
  const hour = 3_600_000;
  for (const row of snapshots) {
    const deadline = row.lastRead + (row.kind === "plans" ? 72 : 24) * hour;
    assert.equal(row.expiresAt, row.kind === "quota" ? Math.min(deadline, row.reading.resetAt ?? Infinity) : deadline);
  }
  const later = receiverDemoWorkspace("sleep", now + hour);
  const question = later.snapshots.find(row => row.kind === "questions");
  assert.deepEqual(question?.questions, []);
  assert.equal(later.availability.questions, "last-known");
});
