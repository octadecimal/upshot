import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import { test } from "./plugins.ts";
import { isThrownAway } from "./thrown-away.ts";

const KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
const NAME = "Upshot dashboard";
const BLOCKED = "030000000000000000000000";

function hasValue(key: string): boolean {
  try {
    execFileSync("reg.exe", ["query", `${KEY}\\${key}`, "/v", NAME], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Starts the login entry as Windows does, and gives each window that showed in the next seconds. */
function signIn(seconds: number, ...args: string[]): string[] {
  const printed = execFileSync("python", [join(import.meta.dirname, "start_login_entry.py"), String(seconds), ...args], { encoding: "utf8" });
  return z.object({ windows: z.array(z.string()) }).parse(JSON.parse(printed)).windows;
}

/** The programs whose command line names a folder. */
function programsIn(folder: string): string[] {
  const script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.ProcessId -ne $PID -and $_.CommandLine.Contains($env:LOOK_FOR) } | ForEach-Object CommandLine";
  return execFileSync("powershell.exe", ["-NoProfile", "-Command", script], { encoding: "utf8", env: { ...process.env, LOOK_FOR: folder } }).split("\r\n").filter((line) => line !== "");
}

test("Windows starts the dashboard at login without a window, and turning it off leaves nothing @smoke", async ({ machine }) => {
  test.skip(!isThrownAway(), "It changes the real login settings, so it runs only on the Windows CI machine.");
  test.setTimeout(180_000);
  machine.variables["UPSHOT_TEST_LOGIN"] = "windows";
  const shortcut = join(process.env["APPDATA"] ?? "", "Microsoft", "Windows", "Start Menu", "Programs", `${NAME}.lnk`);
  const plugin = machine.plugin("4.0.0");
  const status = async () => (await machine.next(plugin, "startup", "status")).stdout;

  expect(signIn(3, "--control"), "a window that shows is seen").not.toEqual([]);
  expect(await status()).toContain("Starting at login is off.");
  expect(await machine.next(plugin, "startup", "enable")).toMatchObject({ code: 0, stderr: "" });
  expect([hasValue("Run"), existsSync(shortcut)]).toEqual([true, true]);
  expect(await status()).toContain("Starting at login is on.");

  await machine.next(plugin, "stop");
  await expect.poll(() => programsIn(machine.home), { timeout: 15_000 }).toEqual([]);
  expect(signIn(8)).toEqual([]);
  expect(await status()).toContain("The server runs, and starts again after a crash.");
  const { origin } = await machine.link(plugin);
  expect((await fetch(`${origin}/`)).status).toBe(200);

  // The Start menu entry opens a page in the default browser, and that page signs in.
  execFileSync("cmd.exe", ["/d", "/c", "start", "", shortcut]);
  await expect.poll(() => machine.events.includes("signed-in"), { timeout: 60_000 }).toBe(true);

  // Windows keeps its own switch beside the entry, and turning it on again here clears that one.
  execFileSync("reg.exe", ["add", `${KEY}\\Explorer\\StartupApproved\\Run`, "/v", NAME, "/t", "REG_BINARY", "/d", BLOCKED, "/f"], { stdio: "ignore" });
  expect(await status()).toContain("turned off in Windows");
  await machine.next(plugin, "startup", "enable");
  expect(await status()).toContain("Starting at login is on.");

  // Without its Node.js, the entry ends in silence, and the status says why.
  await machine.next(plugin, "stop");
  const file = join(machine.app, "startup.json");
  const state = z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(file, "utf8")));
  writeFileSync(file, JSON.stringify({ ...state, node: join(machine.root, "no node.exe") }));
  expect(signIn(3)).toEqual([]);
  expect(await status()).toMatch(/cannot work\.[^]*The Node\.js that runs it is gone\.[^]*The server is not running\./);
  writeFileSync(file, JSON.stringify({ ...state, python: join(machine.root, "no python.exe") }));
  expect(await status()).toContain("The Python that starts it is gone.");

  await machine.next(plugin, "startup", "enable");
  expect(await machine.next(plugin, "startup", "disable")).toMatchObject({ code: 0, stderr: "" });
  expect([hasValue("Run"), hasValue("Explorer\\StartupApproved\\Run"), existsSync(shortcut), machine.has("versions"), machine.has("startup.json")]).toEqual(Array(5).fill(false));
  await expect.poll(() => programsIn(machine.home), { timeout: 15_000 }).toEqual([]);
});
