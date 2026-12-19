import { existsSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { run as Run } from "../../cli/index.ts";
import type { LoginEntry } from "../../server/login/index.ts";
import { windowsLoginEntry } from "../../server/login/windows.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { isThrownAway } from "./thrown-away.ts";

// Runs a built command whose login entry is a file in the test's home folder. The real one belongs to the person.
const [, , folder = "", ...args] = process.argv;
const file = join(homedir(), "login-entry.json");
const standIn: LoginEntry = {
  unavailable: null,
  look: () => Promise.resolve(existsSync(file) ? "on" : "off"),
  findProgram: () => Promise.resolve(process.execPath),
  add: (program, script) => { writeFileSync(file, JSON.stringify({ program, script })); return Promise.resolve(); },
  remove: () => { rmSync(file, { force: true }); return Promise.resolve(); },
};
/** The real entry of Windows, for a home folder that is not the account's. Only a machine that is thrown away may have it. */
function realEntry(): LoginEntry {
  if (!isThrownAway()) throw new Error("This test changes the real login settings, so it runs only on the Windows CI machine.");
  return windowsLoginEntry(openPrivateFolder(homedir(), { create: true }), homedir(), homedir());
}
const login = process.env["UPSHOT_TEST_LOGIN"] === "windows" ? realEntry() : standIn;
const loaded: unknown = await import(pathToFileURL(join(folder, "command.mjs")).href);
if (!isCommand(loaded)) throw new Error("The build has no command.");
const { stdout, stderr, code } = await loaded.run(args, { login });
process.stdout.write(stdout);
process.stderr.write(stderr);
process.exitCode = code;

function isCommand(module: unknown): module is { run: typeof Run } {
  return typeof module === "object" && module !== null && "run" in module && typeof module.run === "function";
}
