import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { run } from "../../cli/index.ts";
import { buildDemo } from "../../demo/index.ts";
import { readPlanSet } from "../../server/builder/index.ts";
import { createDemoHome, isDemoHome, removeDemoHome } from "../../server/demo-home/index.ts";
import { readPlan } from "../../server/plans/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { build, newHome, start } from "./fixtures.ts";
import { authorize, openStream } from "./stream-fixture.ts";

const demo = (home: string, ...args: string[]) => run(["dashboard", "--demo", ...args], { folder: build, home });

/** Notes a demo home in a person's folder, as the command does when it makes one. */
function remember(home: string, demoHome: string): void {
  openPrivateFolder(home, { create: true }).write("demo-home", demoHome);
}

test("only a home that was made for the demo counts as one, and only that is ever deleted", async () => {
  const home = createDemoHome();
  assert.ok(isDemoHome(home));
  const unmarked = join(realpathSync.native(tmpdir()), `upshot-demo-unmarked-${String(process.pid)}`);
  mkdirSync(unmarked);
  const elsewhere = join(newHome(), "upshot-demo-1");
  mkdirSync(elsewhere);
  openPrivateFolder(elsewhere, { create: true }).write("demo", "");
  const person = newHome();
  openPrivateFolder(person, { create: true }).write("demo", "");
  for (const other of [unmarked, elsewhere, person]) {
    assert.ok(!isDemoHome(other), other);
    await removeDemoHome(other);
    assert.ok(existsSync(other), other);
  }
  await removeDemoHome(home);
  assert.ok(!existsSync(home));
  await removeDemoHome(home);
  openPrivateFolder(unmarked, { create: true }).write("demo", "");
  await removeDemoHome(unmarked);
  assert.ok(!existsSync(unmarked));
});

test("a server in the demo's home streams the invented data, with its own clock, and takes the home with it", async () => {
  const [home, person] = [createDemoHome(), newHome()];
  remember(person, home);
  const { address, stopped } = await start({ home });
  assert.ok((await demo(person, "status")).stdout.includes(address));
  const { stdout } = await demo(person, "--no-open");
  assert.ok(stdout.includes(address), "the command uses the demo that runs");

  const ticket = /#ticket=([\w-]{43})$/.exec(stdout)?.[1];
  const signedIn = await fetch(`${address}/api/sign-in`, { method: "POST", headers: { origin: address, "content-type": "application/json" }, body: JSON.stringify({ ticket }) });
  const { token } = signInSchema.parse(await signedIn.json());
  const turnOn = await fetch(`${address}/api/startup`, { method: "PUT", headers: { ...authorize(address, token), "content-type": "application/json" }, body: JSON.stringify({ login: "on" }) });
  assert.equal(turnOn.status, 409, "the demo never starts at login");
  assert.ok(!existsSync(join(home, ".upshot-dashboard", "app", "versions")));
  const stream = await openStream(address, token);
  const hello = await stream.until(({ event }) => event === "hello");
  assert.ok(hello.event === "hello");
  assert.deepEqual([hello.isDemo, hello.now], [true, "2026-12-19T14:32:00.000Z"]);
  await stream.until(({ event }) => event === "ready");
  const sent = stream.events.flatMap((event) => event.event === "section" && event.section.name === "inbox" ? [event.section.data] : []).at(-1);
  // With the real clock, what ended is old one day and deleted, and the demo loses its inbox.
  const [invented] = buildDemo("busy", { content: readPlan, set: readPlanSet }).sections.flatMap((one) => one.name === "inbox" ? [one.data] : []);
  assert.ok(sent !== undefined && invented !== undefined);
  assert.deepEqual([sent.questions.length, sent.replies.length], [invented.questions.length, invented.replies.length]);

  assert.deepEqual(await demo(person, "stop"), { stdout: "The demo's server stopped, and its data is deleted.", stderr: "", code: 0 });
  await stopped;
  assert.ok(!existsSync(home));
});

test("without a demo, status and stop say so and create nothing, and the person's own server is not touched", async () => {
  const empty = newHome();
  for (const command of ["status", "stop"]) {
    assert.deepEqual(await demo(empty, command), { stdout: "The demo's server is not running.", stderr: "", code: 0 });
  }
  assert.ok(!existsSync(join(empty, ".upshot-dashboard")));

  const person = newHome();
  const { address } = await start({ home: person });
  remember(person, person);
  assert.equal((await demo(person, "stop")).stdout, "The demo's server is not running.");
  assert.ok((await run(["dashboard", "status"], { folder: build, home: person })).stdout.includes(address));
});

test("stop deletes what a demo whose server was killed left behind", async () => {
  const [home, person] = [createDemoHome(), newHome()];
  remember(person, home);
  assert.equal((await demo(person, "stop")).stdout, "The demo's server is not running.");
  assert.ok(!existsSync(home));
});

test("the demo has no other commands", async () => {
  assert.equal((await demo(newHome(), "sign-out")).code, 2);
  assert.equal((await demo(newHome(), "stop", "now")).code, 2);
});

test("a demo's home in a path with letters outside the code page goes, and one that is in use is an error that the process survives", async (t) => {
  const temporary = join(newHome(), "Zoë 日本");
  mkdirSync(temporary);
  const before = { TEMP: process.env["TEMP"], TMP: process.env["TMP"], TMPDIR: process.env["TMPDIR"] };
  t.after(() => { for (const [name, value] of Object.entries(before)) if (value === undefined) Reflect.deleteProperty(process.env, name); else process.env[name] = value; });
  for (const name of Object.keys(before)) process.env[name] = temporary;
  const home = createDemoHome();
  assert.ok(home.startsWith(realpathSync.native(temporary)));
  if (process.platform === "win32") {
    // Windows keeps a folder that a process stands in.
    const standing = spawn(process.execPath, ["-e", "process.stdout.write('in'); process.stdin.resume();"], { cwd: home, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    await once(standing.stdout, "data");
    await assert.rejects(async () => { await removeDemoHome(home); }, { code: "EBUSY" });
    standing.stdin.end();
    await once(standing, "close");
  }
  await removeDemoHome(home);
  assert.ok(!existsSync(home));
});

test("the synthetic alias gives the demo command and stays separate from the person's dashboard", async () => {
  const home = newHome();
  const invented = createDemoHome();
  remember(home, invented);
  await start({ home: invented });
  const result = await run(["dashboard", "serve", "--synthetic", "--no-open"], { folder: build, home });
  try {
    assert.equal(result.code, 0);
    assert.match(result.stderr, /--demo/);
    assert.match((await demo(home, "status")).stdout, /runs at/);
    assert.match((await run(["dashboard", "status"], { folder: build, home })).stdout, /not running/);
  } finally {
    await demo(home, "stop");
  }
});
