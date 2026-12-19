import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { join } from "node:path";

import { expect } from "@playwright/test";

import { changeState } from "../../server/installed/index.ts";
import { takeLock, waitForLock } from "../../server/lock/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { start } from "./built-server.ts";
import { type Plugin, test } from "./plugins.ts";

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test("the server survives a crash after its plugin folder was deleted, and turning it off leaves nothing @smoke", async ({ machine }) => {
  const plugin = machine.plugin("4.0.0");
  const { code, stdout, stderr } = await machine.next(plugin, "startup", "enable");
  expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
  expect(stdout).toContain(`Starting at login is on. Upshot dashboard 4.0.0 (build ${plugin.build}`);
  expect([machine.hasEntry, machine.state.current]).toEqual([true, plugin.name]);

  const other = machine.plugin("3.9.0");
  rmSync(plugin.folder, { recursive: true });
  const { origin } = await machine.link(other);
  const first = machine.run;
  if (first === null) throw new Error("No server runs.");
  process.kill(first.pid, "SIGKILL");
  await expect.poll(() => machine.run?.id, { timeout: 15_000 }).not.toBe(first.id);
  const again = await machine.link(other);
  expect(again.origin).toBe(origin);
  expect(again.stdout).toContain(`build ${plugin.build}`);
  const page = await fetch(`${origin}/`);
  expect([page.status, await page.text()]).toEqual([200, expect.stringContaining("<div id=")]);
  const status = (await machine.next(other, "startup", "status")).stdout;
  expect(status).toContain("The server runs, and starts again after a crash.");
  expect(status).toMatch(/Last crash: .*SIGKILL|Last crash: .*exit-1/);

  const last = machine.run;
  expect(await machine.next(other, "startup", "disable")).toMatchObject({ code: 0, stderr: "" });
  expect([machine.hasEntry, machine.has("versions"), machine.has("startup.json"), machine.has("launcher.mjs"), machine.has("login.pyw")]).toEqual(Array(5).fill(false));
  await expect.poll(() => isAlive(last?.pid ?? 0)).toBe(false);
  expect((await machine.next(other, "startup", "status")).stdout).toContain("Starting at login is off.");
});

test("a newer plugin takes over at the same address, and an older one only when asked @smoke", async ({ machine }) => {
  const [older, newer] = [machine.plugin("4.0.0"), machine.plugin("4.1.0")];
  await machine.next(older, "startup", "enable");
  const before = await machine.link(older);
  const after = await machine.link(newer);
  expect(after.origin).toBe(before.origin);
  expect(after.stdout).toContain("Upshot dashboard 4.1.0");
  expect(machine.state).toMatchObject({ current: newer.name, previous: older.name, failed: [], lastCrash: null });

  const run = machine.run?.id;
  const refused = await machine.link(older);
  expect(refused.stdout).toContain("Upshot dashboard 4.1.0");
  expect(refused.stdout).toContain("This plugin has the older version 4.0.0. To run that one instead: upshot dashboard next --replace");
  expect((await machine.next(older, "startup", "enable")).stdout).toContain("Upshot dashboard 4.1.0");
  expect(machine.run?.id).toBe(run);
  expect((await machine.link(older, "--replace")).stdout).toContain("Upshot dashboard 4.0.0");
  expect(machine.events).toContain("handed-over");
});

test("the same rules hold when a command started the server by hand", async ({ machine }) => {
  const [older, newer, other] = [machine.plugin("4.0.0"), machine.plugin("4.1.0"), machine.plugin("4.1.0")];
  const before = await machine.link(older);
  const after = await machine.link(newer);
  expect([after.origin, after.stdout]).toEqual([before.origin, expect.stringContaining("Upshot dashboard 4.1.0")]);
  expect((await machine.link(older)).stdout).toContain("Upshot dashboard 4.1.0");
  expect((await machine.link(other)).stdout).toContain(`This plugin has another build of that version, ${other.build}`);
  expect((await machine.link(other, "--replace")).stdout).toContain(`build ${other.build}`);
  expect(machine.has("versions")).toBe(false);
  // Starting at login does not bring an older build back either.
  expect(await machine.next(older, "startup", "enable")).toMatchObject({ code: 1, stderr: expect.stringContaining("Nothing was changed") });
  expect(machine.hasEntry).toBe(false);
  expect((await machine.next(other, "startup", "enable")).code).toBe(0);
  expect((await machine.next(other, "startup", "status")).stdout).toContain("starts again after a crash");
});

test("two updates at once settle on the highest version", async ({ machine }) => {
  const [first, second, third] = [machine.plugin("4.0.0"), machine.plugin("4.1.0"), machine.plugin("4.2.0")];
  await machine.next(first, "startup", "enable");
  await Promise.all([machine.link(second), machine.link(third), machine.link(first)]);
  expect((await machine.link(first)).stdout).toContain("Upshot dashboard 4.2.0");
  expect(machine.state.current).toBe(third.name);
});

test("two updates at once settle on the highest version without the launcher", async ({ machine }) => {
  const [first, second, third] = [machine.plugin("4.0.0"), machine.plugin("4.1.0"), machine.plugin("4.2.0")];
  await machine.link(first);
  await Promise.all([machine.link(second), machine.link(third)]);
  expect((await machine.link(second)).stdout).toContain("Upshot dashboard 4.2.0");
});

test("a build that keeps crashing makes room for the one before, and its plugin does not bring it back", async ({ machine }) => {
  test.setTimeout(120_000);
  const good = machine.plugin("4.0.0");
  const broken = machine.plugin("4.1.0", "process.exit(9);");
  await machine.next(good, "startup", "enable");
  const { stdout } = await machine.link(broken);
  expect(stdout).toContain("Upshot dashboard 4.0.0");
  expect(stdout).toContain(`Version 4.1.0 (build ${broken.build}) kept crashing (exit-9)`);
  expect(machine.state).toMatchObject({ current: good.name, previous: null, failed: [{ build: broken.build }] });

  const run = machine.run?.id;
  const again = await machine.link(broken);
  expect(again.stdout).toContain("To try it once more: upshot dashboard next --retry");
  expect(machine.run?.id).toBe(run);
  expect(machine.events.filter((event) => event === "build-failed")).toHaveLength(1);
  // Turning everything off does not forget it, so the plugin cannot start it by hand either.
  await machine.next(good, "startup", "disable");
  expect(await machine.next(broken, "--no-open")).toMatchObject({ code: 1, stderr: expect.stringContaining("kept crashing (exit-9)") });
  expect(await machine.next(broken, "startup", "enable")).toMatchObject({ code: 1, stderr: expect.stringContaining("Nothing was changed.") });
  expect(machine.hasEntry).toBe(false);
});

test("a stop while the launcher waits to start again ends the launcher", async ({ machine }) => {
  const plugin = machine.plugin("4.0.0");
  await machine.next(plugin, "startup", "enable");
  const starts = () => machine.events.filter((event) => event === "starting").length;
  // The pause after the third crash takes four seconds.
  for (let crash = 1; crash <= 3; crash += 1) {
    await expect.poll(async () => (await machine.next(plugin, "status")).stdout, { timeout: 15_000 }).toContain("as process");
    process.kill(machine.run?.pid ?? 0, "SIGKILL");
    await expect.poll(() => machine.events.filter((event) => event === "server-crashed").length).toBe(crash);
  }
  const before = starts();
  expect((await machine.next(plugin, "stop")).stdout).toBe("The dashboard's server is not running.");
  const release = await waitForLock(openPrivateFolder(machine.home, { create: true }), "launcher.lock", 10_000);
  release?.();
  expect([release === null, starts()]).toEqual([false, before]);
});

test("no other command offers a newer plugin's build @smoke", async ({ machine }) => {
  const [older, newer] = [machine.plugin("4.0.0"), machine.plugin("4.1.0").withTools()];
  await machine.next(older, "startup", "enable");
  const [run, state] = [machine.run?.id, machine.state];
  const project = join(machine.root, "project");
  mkdirSync(project);
  const upshot = (...args: string[]) => start([join(newer.folder, "tools", "upshot.mjs"), ...args], machine.home).done;
  for (const args of [
    ["dashboard", "publish", "--project", project, "--task", "one", "--state", "started"], ["dashboard", "next", "status"], ["dashboard", "next", "quota"],
    ["dashboard", "next", "startup", "status"], ["dashboard", "status"], ["inbox", "take"], ["quota"], ["dashboard", "next", "--version"],
  ]) await upshot(...args);
  expect([machine.run?.id, machine.state]).toEqual([run, state]);
});

test("a launcher that works is not doubled, and nothing follows one that gave up", async ({ machine }) => {
  test.setTimeout(90_000);
  const good = machine.plugin("4.0.0");
  const broken = machine.plugin("4.1.0", 'process.stdout.write("ending 4 newer\\n"); process.exit(4);');
  await machine.next(good, "startup", "enable");
  const crashes = () => machine.events.filter((event) => event === "server-crashed").length;
  const update = machine.next(broken, "--no-open");
  await expect.poll(crashes, { timeout: 20_000 }).toBeGreaterThan(0);
  // As the login entry does. It ends at once, while the first one goes on.
  expect(await start([join(machine.app, "launcher.mjs")], machine.home).done).toMatchObject({ code: 0 });
  expect(crashes()).toBeLessThan(5);

  expect(await update).toMatchObject({ code: 1, stderr: expect.stringContaining("written by a newer version") });
  const own = openPrivateFolder(machine.home, { create: true });
  // Nothing can show that no launcher comes, so this looks for longer than one needs to start.
  for (let look = 0; look < 30; look += 1) {
    const release = takeLock(own, "launcher.lock");
    expect(release, "a launcher is at work").not.toBeNull();
    release?.();
    await pause(100);
  }
  expect([crashes(), machine.events.filter((event) => event === "gave-up").length]).toEqual([5, 1]);
});

test("--retry forgets a failure only when that build starts", async ({ machine }) => {
  const [older, newer] = [machine.plugin("4.0.0"), machine.plugin("4.1.0")];
  const own = openPrivateFolder(machine.home, { create: true });
  const failed = (...plugins: Plugin[]) => changeState(own, (state) => ({ ...state, failed: plugins.map(({ build }) => ({ at: 1, build, reason: "exit-9" })) }));
  const marks = () => machine.state.failed.map(({ build }) => build);
  await machine.link(newer);
  await failed(older, newer);
  const refused = await machine.link(older, "--retry");
  expect(refused.stdout).toContain("Upshot dashboard 4.1.0");
  expect(refused.stdout).toContain("This plugin has the older version 4.0.0.");
  expect(marks()).toEqual([older.build, newer.build]);

  await machine.next(older, "stop");
  expect((await machine.link(older, "--retry")).stdout).toContain("Upshot dashboard 4.0.0");
  expect(marks()).toEqual([newer.build]);
  expect((await machine.link(newer)).stdout).toContain("kept crashing (exit-9)");
  expect((await machine.link(newer, "--retry")).stdout).toContain("Upshot dashboard 4.1.0");
  expect(marks()).toEqual([]);
});

test("the demo makes room for a newer plugin, and has nothing to do with starting at login", async ({ machine }) => {
  const [older, newer] = [machine.plugin("4.0.0"), machine.plugin("4.1.0")];
  await machine.next(older, "startup", "enable");
  const [run, state] = [machine.run?.id, machine.state];
  const demo = (plugin: Plugin, ...args: string[]) => machine.next(plugin, "--demo", ...args);
  try {
    expect((await demo(older, "--no-open")).stdout).toContain("Upshot dashboard 4.0.0");
    const home = readFileSync(join(machine.app, "demo-home"), "utf8");
    expect(await demo(newer, "--no-open")).toMatchObject({ code: 0, stderr: "", stdout: expect.stringContaining("Upshot dashboard 4.1.0") });
    expect((await demo(older, "status")).stdout).toContain("Upshot dashboard 4.1.0");
    expect(readFileSync(join(machine.app, "demo-home"), "utf8")).toBe(home);
    const files = readdirSync(join(home, ".upshot-dashboard", "app"));
    for (const name of ["versions", "startup.json", "launcher.lock", "launcher.mjs", "login.pyw"]) expect(files).not.toContain(name);

    expect((await demo(older, "stop")).stdout).toBe("The demo's server stopped, and its data is deleted.");
    expect(existsSync(home)).toBe(false);
  } finally {
    await demo(older, "stop");
  }
  expect([machine.run?.id, machine.state]).toEqual([run, state]);
});
