import fs from "node:fs";
import { userInfo } from "node:os";
import { dirname, join } from "node:path";

import { type PrivateFolder, removeFile } from "../private-folder/index.ts";
import { runPython, runRegistryTool } from "../programs/index.ts";
import { tryEach } from "../steps/index.ts";
import { joined, type LoginEntry, LoginRefused } from "./entry.ts";

const NAME = "Upshot dashboard";
const EXPLORER = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
const RUN = `${EXPLORER}\\Run`;
/** Where Windows keeps that the person turned an entry off. The first byte of the value is odd then. */
const APPROVED = `${EXPLORER}\\Explorer\\StartupApproved\\Run`;
/** Windows reads no longer command line from the `Run` key. */
const LONGEST_LINE = 260;
/** A path with its drive, or one on another computer. Any other would depend on where a program starts. */
const FULL_PATH = /^(?:[a-z]:[\\/]|\\\\)/i;

/** What reaches the settings of Windows. A test gives its own, so that it can never change the real ones. */
export interface WindowsTools {
  readonly registry: typeof runRegistryTool;
  readonly python: typeof runPython;
  /** The folder of this person's Start menu. */
  readonly startMenu: () => string;
}
const REAL_TOOLS: WindowsTools = { registry: runRegistryTool, python: runPython, startMenu };

/**
 * The entry in this person's `Run` key, which needs no administrator, and a shortcut in their Start menu.
 * Both belong to the Windows account, whatever the home folder is. So a command that runs with another home
 * folder, as every test does, cannot see or change them.
 */
export function windowsLoginEntry(folder: PrivateFolder, home: string, accountHome: string = userInfo().homedir, tools: WindowsTools = REAL_TOOLS): LoginEntry {
  const registry = (...args: string[]) => tools.registry(args, folder.emptyFolder());
  const shortcut = () => join(tools.startMenu(), `${NAME}.lnk`);
  const has = async (key: string) => {
    const { code } = await registry("query", key, "/v", NAME);
    if (code === null) throw new LoginRefused("Windows did not say whether the dashboard starts at login. Try again.");
    return code === 0;
  };
  const removeValue = async (key: string, refusal: string) => {
    if (await has(key) && (await registry("delete", key, "/v", NAME, "/f")).code !== 0) throw new LoginRefused(refusal);
  };
  const removeSwitch = () => removeValue(APPROVED, "Windows did not clear its own switch for the dashboard's login entry.");
  const removeShortcut = () => {
    const file = shortcut();
    try {
      removeFile(file);
    } catch {
      throw new LoginRefused(`Windows did not delete "${NAME}" from your Start menu. Delete it there.`);
    }
  };
  const removeEach = () => tryEach(
    () => removeValue(RUN, "Windows did not remove the dashboard's login entry. Turn it off under Settings > Apps > Startup."),
    removeSwitch,
    removeShortcut,
  );
  return {
    unavailable: isSameFolder(home, accountHome) ? null : "other-home",
    async look() {
      if (!await has(RUN)) return "off";
      const { printed } = await registry("query", APPROVED, "/v", NAME);
      const [, first = "00"] = /REG_BINARY\s+([0-9A-Fa-f]{2})/.exec(printed) ?? [];
      return Number.parseInt(first, 16) % 2 === 1 ? "blocked" : "on";
    },
    async findProgram() {
      for (const program of pythonPrograms(process.env["PATH"] ?? "")) {
        const { code } = await tools.python(program, ["-c", "import sys; sys.exit(sys.version_info < (3, 12))"], folder.emptyFolder());
        if (code === 0) return program;
      }
      throw new LoginRefused("Starting at login needs Python 3.12 or later, with its pythonw.exe, on your search path. Nothing was changed.");
    },
    async add(program, script) {
      const line = `"${program}" -I "${script}"`;
      if (line.length > LONGEST_LINE) throw new LoginRefused("The path to your home folder or to Python is too long for a Windows login entry.");
      const [failure] = await tryEach(async () => {
        const menu = await tools.python(program, [script, "--shortcut", shortcut(), "Opens the Upshot dashboard in your browser"], folder.emptyFolder());
        if (menu.code !== 0) throw new LoginRefused("Windows did not accept the Start menu entry.");
        // The person asks for the entry now, so an earlier "off" in Windows' own settings is over.
        await removeSwitch();
        if ((await registry("add", RUN, "/v", NAME, "/t", "REG_SZ", "/d", line, "/f")).code !== 0) throw new LoginRefused("Windows did not accept the login entry.");
      });
      if (failure !== undefined) throw joined([failure, ...await removeEach()]);
    },
    async remove() {
      const failures = await removeEach();
      if (failures.length > 0) throw joined(failures);
    },
  };
}

function startMenu(): string {
  const roaming = process.env["APPDATA"];
  if (roaming === undefined) throw new LoginRefused("Windows does not say where your Start menu is (APPDATA is not set).");
  return join(roaming, "Microsoft", "Windows", "Start Menu", "Programs");
}

function isSameFolder(one: string, other: string): boolean {
  try {
    return fs.realpathSync.native(one).toLowerCase() === fs.realpathSync.native(other).toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Each `pythonw.exe` on the search path, apart from those in a virtual environment, which a project can delete.
 * Windows allows quotes around a folder, which may then hold a semicolon.
 */
export function pythonPrograms(path: string): string[] {
  return (path.match(/(?:"[^"]*"?|[^;"])+/g) ?? [])
    .map((folder) => folder.replaceAll('"', ""))
    .filter((folder) => FULL_PATH.test(folder) && !fs.existsSync(join(dirname(folder), "pyvenv.cfg")))
    .map((folder) => join(folder, "pythonw.exe"))
    .filter((program) => fs.lstatSync(program, { throwIfNoEntry: false }) !== undefined);
}
