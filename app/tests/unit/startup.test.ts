import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";

import { startupCommand } from "../../cli/startup/index.ts";
import { EXIT_CODES, readEnding } from "../../server/ending/index.ts";
import type { RunningServer } from "../../server/index.ts";
import { changeState, copyFolder, installBuild, readState, removeInstalled } from "../../server/installed/index.ts";
import { readRecord } from "../../server/instance/index.ts";
import { type LoginEntry, LoginRefused, readStartup, turnOn } from "../../server/login/index.ts";
import { pythonPrograms, windowsLoginEntry, type WindowsTools } from "../../server/login/windows.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { runPython, runServer, type ToolResult } from "../../server/programs/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { startupSchema } from "../../shared/startup.ts";
import { build, BUILD_INFO, legacyRecord, newHome, start } from "./fixtures.ts";
import { openStream } from "./stream-fixture.ts";

// What the launcher and the login script need from a build besides the page.
const PARTS = { "launcher.mjs": "// the launcher\n", "login.pyw": "# the login script\n" };
for (const [name, text] of Object.entries(PARTS)) writeFileSync(join(build, name), text);
const hashes = Object.fromEntries(Object.entries(PARTS).map(([name, text]) => [name, createHash("sha256").update(text).digest("hex")]));
writeFileSync(join(build, "build.json"), JSON.stringify({ ...BUILD_INFO, files: { ...BUILD_INFO.files, ...hashes } }));
const NO_FORCE = { replace: false, retry: false };
const programs = { node: process.execPath, python: process.execPath };

/** A login entry that changes nothing on this system. */
function fakeEntry(): LoginEntry & { added: string[]; state: "on" | "off" | "blocked" } {
  const entry: ReturnType<typeof fakeEntry> = {
    unavailable: null, added: [], state: "off",
    look: () => Promise.resolve(entry.state),
    findProgram: () => Promise.resolve(process.execPath),
    add: (_program, script) => { entry.state = "on"; entry.added.push(script); return Promise.resolve(); },
    remove: () => { entry.state = "off"; return Promise.resolve(); },
  };
  return entry;
}

async function asker({ server, address }: RunningServer, home: string) {
  const control = readRecord(openPrivateFolder(home, { create: true }))?.run?.control ?? "";
  const headers = { host: new URL(address).host, origin: address };
  const ticket = await server.inject({ method: "POST", url: "/api/command/ticket", headers: { ...headers, authorization: `Upshot-Command ${control}` }, payload: {} });
  const { token } = signInSchema.parse((await server.inject({ method: "POST", url: "/api/sign-in", headers, payload: ticket.json() })).json());
  return {
    token,
    page: (method: "GET" | "PUT", payload?: object) => server.inject({ method, url: "/api/startup", headers: { ...headers, authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}) }),
    command: (url: string) => server.inject({ method: "POST", url, headers: { ...headers, authorization: `Upshot-Command ${control}` }, payload: {} }),
    stranger: (url: string) => server.inject({ method: "POST", url, headers: { ...headers, authorization: `Bearer ${token}` }, payload: {} }),
  };
}

test("the Settings page turns starting at login on and off, and the copy goes when the server stops", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const running = await start({ home, login });
  const { page } = await asker(running, home);
  const own = openPrivateFolder(home, { create: true });
  const before = startupSchema.parse((await page("GET")).json());
  assert.deepEqual([before.login, before.installed, before.restarts], ["off", null, false]);
  const on = startupSchema.parse((await page("PUT", { login: "on" })).json());
  assert.deepEqual([on.login, on.installed?.build, on.restarts], ["on", "0123456789ab", false]);
  assert.deepEqual(login.added, [own.file("login.pyw")]);
  const off = startupSchema.parse((await page("PUT", { login: "off" })).json());
  assert.deepEqual([off.login, off.installed?.build], ["off", "0123456789ab"]);
  await running.stop();
  assert.deepEqual([existsSync(own.file("versions")), existsSync(own.file("startup.json"))], [false, false]);
});

test("a command that turns the entry on again keeps the copy that the page gave up", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const running = await start({ home, login });
  const { page } = await asker(running, home);
  await page("PUT", { login: "on" });
  await page("PUT", { login: "off" });
  login.state = "on";
  await running.stop();
  assert.notEqual(readState(openPrivateFolder(home, { create: true })).current, null);
});

test("a home folder that is not the Windows account's cannot have an entry", async () => {
  const home = newHome();
  const { page } = await asker(await start({ home }), home);
  const answer = startupSchema.parse((await page("GET")).json());
  assert.equal(answer.unavailable, process.platform === "win32" ? "other-home" : "unsupported");
  assert.equal((await page("PUT", { login: "on" })).statusCode, 409);
  assert.equal(windowsLoginEntry(openPrivateFolder(home, { create: true }), home).unavailable, "other-home");
});

test("a refusal tells the page what to do, and no path on this PC", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const { page } = await asker(await start({ home, login }), home);
  login.add = () => Promise.reject(new Error(`EPERM: operation not permitted, open '${home}'`));
  const broken = await page("PUT", { login: "on" });
  assert.equal(broken.statusCode, 500);
  assert.doesNotMatch(broken.body, /EPERM|home/);
  login.add = () => Promise.reject(new LoginRefused("Windows did not accept the login entry."));
  const refused = await page("PUT", { login: "on" });
  assert.deepEqual([refused.statusCode, refused.json()], [409, { error: { code: "startup-refused", message: "Windows did not accept the login entry." } }]);
  login.remove = () => Promise.reject(new LoginRefused("Windows did not remove it."));
  assert.equal((await page("PUT", { login: "off" })).statusCode, 409);
  assert.equal(readState(openPrivateFolder(home, { create: true })).current, null);
});

test("the page learns why starting at login cannot work", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const { page } = await asker(await start({ home, login }), home);
  const own = openPrivateFolder(home, { create: true });
  await page("PUT", { login: "on" });
  const look = async () => { const { login: state, problem } = await readStartup(own, login, true); return [state, problem]; };
  assert.deepEqual(await look(), ["on", null]);
  await changeState(own, (state) => ({ ...state, node: join(home, "gone.exe") }));
  assert.deepEqual(await look(), ["broken", "node-missing"]);
  await changeState(own, (state) => ({ ...state, python: join(home, "gone.exe") }));
  assert.deepEqual(await look(), ["broken", "python-missing"]);
  login.state = "blocked";
  assert.deepEqual((await look())[0], "blocked");
  own.write("startup.json", "{");
  login.state = "on";
  assert.deepEqual(await look(), ["broken", "files-missing"]);
});

test("a hand-over finishes a write first, and only a command may ask for it", async () => {
  const home = newHome();
  const written = Promise.withResolvers<undefined>();
  const stop = new CleanStop();
  stop.add("writes", () => written.promise);
  const running = await start({ home, stop });
  const { command, stranger } = await asker(running, home);
  assert.equal((await stranger("/api/command/hand-over")).statusCode, 401);
  assert.equal((await command("/api/command/hand-over")).statusCode, 200);
  let code: number | undefined;
  void running.stopped.then((ended) => { code = ended; });
  // The next server cannot start while the write goes on.
  await assert.rejects(start({ home }), /holds the lock/);
  assert.equal(code, undefined);
  written.resolve(undefined);
  assert.equal(await running.stopped, EXIT_CODES.handedOver);
});

test("a server that announced its end and stays is ended, and is no crash", async () => {
  const home = newHome();
  const module = join(home, "stuck.mjs");
  writeFileSync(module, 'process.stdout.write("ending 7 stopped\\n"); setInterval(() => {}, 1000);');
  assert.deepEqual(await runServer(module, { folder: home, home }), { code: EXIT_CODES.handedOver, reason: "stopped" });
});

test("a server that ends without a word is known by its exit code", async () => {
  const home = newHome();
  const module = join(home, "short.mjs");
  writeFileSync(module, "process.exit(9);");
  assert.deepEqual(await runServer(module, { folder: home, home }), { code: 9, reason: "exit-9" });
  assert.equal(readEnding("ending 7\nending x y\n"), null);
});

test("Python is taken from the search path, but not from a project's own environment", { skip: process.platform !== "win32" }, () => {
  const home = newHome();
  const [installed, project] = [join(home, "Python"), join(home, "project", "Scripts")];
  for (const folder of [installed, project]) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "pythonw.exe"), "");
  }
  writeFileSync(join(home, "project", "pyvenv.cfg"), "");
  assert.deepEqual(pythonPrograms(["", project, join(home, "nothing"), installed].join(";")), [join(installed, "pythonw.exe")]);
});

test("only full paths on the search path count, with or without quotes", { skip: process.platform !== "win32" }, () => {
  const home = newHome();
  const folder = join(home, "Python; 3");
  mkdirSync(folder);
  writeFileSync(join(folder, "pythonw.exe"), "");
  const before = process.cwd();
  process.chdir(folder);
  try {
    assert.deepEqual(pythonPrograms(`.;;"";..\\Python;${folder.slice(2)};${folder.slice(0, 2)};"${folder}"`), [join(folder, "pythonw.exe")]);
  } finally {
    process.chdir(before);
  }
});

test("what the page turned off is removed at the next clean stop, also after a crash", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const own = openPrivateFolder(home, { create: true });
  // What a server leaves that crashed after the page turned the entry off.
  await installBuild(own, build, NO_FORCE, programs);
  await (await start({ home, login })).stop();
  assert.deepEqual([existsSync(own.file("versions")), existsSync(own.file("startup.json"))], [false, false]);
  for (const state of ["on", "blocked"] as const) {
    login.state = state;
    await installBuild(own, build, NO_FORCE, programs);
    await (await start({ home, login })).stop();
    assert.notEqual(readState(own).current, null, state);
  }
});

test("a stop does not look at the login entry of another home folder", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const own = openPrivateFolder(home, { create: true });
  await installBuild(own, build, NO_FORCE, programs);
  await (await start({ home, login: { ...login, unavailable: "other-home", look: () => Promise.reject(new Error("It looked.")) } })).stop();
  assert.notEqual(readState(own).current, null);
});

test("a copy that a stopping server removed while the entry was added is installed again", async () => {
  const [own, login] = [openPrivateFolder(newHome(), { create: true }), fakeEntry()];
  login.add = async () => { await removeInstalled(own); login.state = "on"; };
  await turnOn(own, login, build, NO_FORCE);
  assert.notEqual(readState(own).current, null);
});

test("turning it off goes on after a step that failed, and says which one", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const own = openPrivateFolder(home, { create: true });
  await turnOn(own, login, build, NO_FORCE);
  const running = await start({ home, login });
  login.remove = () => Promise.reject(new LoginRefused("Windows did not remove the entry."));
  const result = await startupCommand(["disable"], { home, folder: build, login });
  assert.equal(result?.code, 1);
  assert.match(result.stderr, /Windows did not remove the entry\./);
  assert.match(result.stderr, /server stopped/);
  assert.equal(await running.stopped, EXIT_CODES.stopped);
  assert.deepEqual([readState(own).current, readState(own).wanted, existsSync(own.file("versions"))], [null, false, false]);
});

/** Stands in for the registry, Python and the Start menu of Windows. `fails` says which call Windows refuses. */
function fakeWindows(home: string, fails: (call: string) => boolean) {
  const values = new Set<string>();
  const shortcut = join(home, "Upshot dashboard.lnk");
  const answer = (call: string, change: () => boolean): Promise<ToolResult> => {
    return Promise.resolve({ code: !fails(call) && change() ? 0 : 1, printed: "" });
  };
  const tools: WindowsTools = {
    startMenu: () => home,
    python: () => answer("shortcut", () => { writeFileSync(shortcut, ""); return true; }),
    registry: ([verb = "", key = ""]) => {
      const name = key.split("\\").slice(-2).join("\\");
      return answer(`${verb} ${name}`, () => (verb === "add" ? values.add(name).has(name) : verb === "delete" ? values.delete(name) : values.has(name)));
    },
  };
  const entry = windowsLoginEntry(openPrivateFolder(home, { create: true }), home, home, tools);
  return { entry, values, hasShortcut: () => existsSync(shortcut) };
}
const [RUN, APPROVED] = ["CurrentVersion\\Run", "StartupApproved\\Run"];

test("removing the login entry tries every step, and says everything that failed", async () => {
  let refused: string[] = [];
  const home = newHome();
  const { entry, values, hasShortcut } = fakeWindows(home, (call) => refused.includes(call));
  await entry.add("C:\\pythonw.exe", "login.pyw");
  values.add(APPROVED);
  refused = [`delete ${RUN}`];
  await assert.rejects(entry.remove(), (error) => error instanceof LoginRefused && error.message.includes("login entry"));
  assert.deepEqual([[...values], hasShortcut()], [[RUN], false]);

  values.add(APPROVED);
  refused = [`delete ${RUN}`, `delete ${APPROVED}`];
  mkdirSync(join(home, "Upshot dashboard.lnk"));
  await assert.rejects(entry.remove(), (error) => error instanceof LoginRefused && error.message.split("\n").length === 3 && !error.message.includes(home));
});

test("an entry that could not be added is undone in every step, and the first reason stays", async () => {
  const { entry, values, hasShortcut } = fakeWindows(newHome(), (call) => call.startsWith("delete") || call === `add ${RUN}`);
  values.add(RUN);
  await assert.rejects(entry.add("C:\\pythonw.exe", "login.pyw"), /^[^]*did not accept the login entry[^]*did not remove/);
  assert.equal(hasShortcut(), false);
});

test("a registry that does not answer is no sign that the entry is gone", async () => {
  const home = newHome();
  const silent: WindowsTools = { startMenu: () => home, registry: () => Promise.resolve({ code: null, printed: "" }), python: () => Promise.resolve({ code: null, printed: "" }) };
  const entry = windowsLoginEntry(openPrivateFolder(home, { create: true }), home, home, silent);
  await assert.rejects(entry.look(), LoginRefused);
  await assert.rejects(entry.remove(), LoginRefused);
});

/** The login script in an app folder whose launcher only leaves a file. */
function scriptFolder() {
  const app = join(newHome(), ".upshot-dashboard", "app");
  const name = "4.0.0-0123456789ab";
  mkdirSync(app, { recursive: true });
  writeFileSync(join(app, "login.pyw"), readFileSync(new URL("../../server/login/login.pyw", import.meta.url)));
  writeFileSync(join(app, "launcher.mjs"), 'import fs from "node:fs"; fs.writeFileSync(new URL("started", import.meta.url), process.cwd());');
  writeFileSync(join(app, "startup.json"), JSON.stringify({ current: name, node: process.execPath }));
  return { app, name };
}
const [python = ""] = process.platform === "win32" ? pythonPrograms(process.env["PATH"] ?? "") : [];

test("the login script starts the launcher also when its empty folder is gone", { skip: process.platform !== "win32" }, async (context) => {
  const { app } = scriptFolder();
  assert.equal((await runPython(python, [join(app, "login.pyw")], app)).code, 0);
  await context.waitFor(() => { assert.equal(readFileSync(join(app, "started"), "utf8"), join(app, "empty")); }, { timeout: 10_000 });
});

test("the Start menu entry runs nothing from behind a link", { skip: process.platform !== "win32" }, async () => {
  // The part that shows a message is left out, so no window opens.
  const open = "import os, runpy, sys; print(runpy.run_path(sys.argv[1])['node'](os.path.join('versions', '{current}', 'open.mjs'), wait=True).stdout)";
  for (const linked of ["none", "versions", "copy"]) {
    const { app, name } = scriptFolder();
    const theirs = join(newHome(), "theirs");
    mkdirSync(join(theirs, name), { recursive: true });
    for (const folder of [theirs, join(theirs, name)]) writeFileSync(join(folder, "open.mjs"), 'console.log("it ran");');
    mkdirSync(join(app, "empty"));
    if (linked === "versions") symlinkSync(theirs, join(app, "versions"), "junction");
    else {
      mkdirSync(join(app, "versions"));
      if (linked === "copy") symlinkSync(join(theirs, name), join(app, "versions", name), "junction");
      else {
        mkdirSync(join(app, "versions", name));
        writeFileSync(join(app, "versions", name, "open.mjs"), 'console.log("it ran");');
      }
    }
    const { printed } = await runPython(python, ["-c", open, join(app, "login.pyw")], app);
    assert.equal(printed.includes("it ran"), linked === "none", linked);
  }
});

test("a later version's reason and a missing copy reach the page in words that it knows", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  const own = openPrivateFolder(home, { create: true });
  await turnOn(own, login, build, NO_FORCE);
  await changeState(own, (state) => ({ ...state, ended: { at: 1, reason: "a-later-reason" } }));
  assert.deepEqual(startupSchema.parse(await readStartup(own, login, false)).ended?.reason, "unknown");
  const copy = copyFolder(own, readState(own).current ?? "none");
  await removeInstalled(own);
  await turnOn(own, login, build, NO_FORCE);
  rmSync(copy, { recursive: true });
  assert.equal((await readStartup(own, login, false)).problem, "files-missing");
});

test("a hand-over ends the open pages' streams before it looks at what starts at login", async () => {
  const [home, login] = [newHome(), fakeEntry()];
  await turnOn(openPrivateFolder(home, { create: true }), login, build, NO_FORCE);
  const stop = new CleanStop();
  const running = await start({ home, login, launched: true, stop });
  const { token, command } = await asker(running, home);
  const stream = await openStream(running.address, token);
  await stream.until(({ event }) => event === "ready");
  const order: string[] = [];
  // The reader learns of the end a moment later, so this stage waits for it. When nothing ends the stream here, its time runs out.
  stop.add("streams", async () => { await stream.closed; order.push("stream"); });
  // The provider readers end in this stage.
  stop.add("writes", () => { order.push("writes"); });
  login.look = () => { order.push("login"); return Promise.resolve("on"); };
  assert.equal((await command("/api/command/hand-over")).statusCode, 200);
  assert.equal(await running.stopped, EXIT_CODES.handedOver);
  assert.deepEqual(order, ["stream", "writes", "login"]);
});

test("startup enable changes nothing when 3.x refuses the stop", async () => {
  const home = newHome();
  const login = fakeEntry();
  const old = createServer((_request, response) => { response.writeHead(403).end(); }).listen(0, "127.0.0.1");
  await once(old, "listening");
  try {
    const address = old.address();
    assert.ok(address !== null && typeof address !== "string");
    legacyRecord(home, address.port);
    const result = await startupCommand(["enable"], { home, folder: build, login });
    assert.equal(result?.code, 1);
    assert.match(result.stderr, /3.x/);
    assert.deepEqual(login.added, []);
    assert.equal(login.state, "off");
    assert.ok(!existsSync(join(home, ".upshot-dashboard", "app")));
  } finally {
    old.close();
  }
});
