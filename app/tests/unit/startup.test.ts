import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { EXIT_CODES, readEnding } from "../../server/ending/index.ts";
import type { RunningServer } from "../../server/index.ts";
import { changeState, readState } from "../../server/installed/index.ts";
import { readRecord } from "../../server/instance/index.ts";
import { type LoginEntry, LoginRefused, readStartup } from "../../server/login/index.ts";
import { pythonPrograms, windowsLoginEntry } from "../../server/login/windows.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { runServer } from "../../server/programs/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { startupSchema } from "../../shared/startup.ts";
import { build, newHome, start } from "./fixtures.ts";

// What the launcher and the login script need from a build besides the page.
writeFileSync(join(build, "launcher.mjs"), "// the launcher\n");
writeFileSync(join(build, "login.pyw"), "# the login script\n");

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
