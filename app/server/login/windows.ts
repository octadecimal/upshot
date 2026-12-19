import fs from "node:fs";
import { userInfo } from "node:os";
import { delimiter, dirname, join } from "node:path";

import type { PrivateFolder } from "../private-folder/index.ts";
import { runPython, runRegistryTool } from "../programs/index.ts";
import { type LoginEntry, LoginRefused } from "./entry.ts";

const NAME = "Upshot dashboard";
const EXPLORER = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
const RUN = `${EXPLORER}\\Run`;
/** Where Windows keeps that the person turned an entry off. The first byte of the value is odd then. */
const APPROVED = `${EXPLORER}\\Explorer\\StartupApproved\\Run`;
/** Windows reads no longer command line from the `Run` key. */
const LONGEST_LINE = 260;

/**
 * The entry in this person's `Run` key, which needs no administrator, and a shortcut in their Start menu.
 * Both belong to the Windows account, whatever the home folder is. So a command that runs with another home
 * folder, as every test does, cannot see or change them.
 */
export function windowsLoginEntry(folder: PrivateFolder, home: string, accountHome: string = userInfo().homedir): LoginEntry {
  const registry = (...args: string[]) => runRegistryTool(args, folder.emptyFolder());
  const shortcut = () => join(startMenu(), `${NAME}.lnk`);
  const has = async (key: string) => (await registry("query", key, "/v", NAME)).code === 0;
  const removeValue = async (key: string) => {
    if (await has(key) && (await registry("delete", key, "/v", NAME, "/f")).code !== 0) {
      throw new LoginRefused("Windows did not remove the dashboard's login entry. Turn it off under Settings > Apps > Startup.");
    }
  };
  const remove = async () => {
    await removeValue(RUN);
    await removeValue(APPROVED);
    fs.rmSync(shortcut(), { force: true });
  };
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
        const { code } = await runPython(program, ["-c", "import sys; sys.exit(sys.version_info < (3, 12))"], folder.emptyFolder());
        if (code === 0) return program;
      }
      throw new LoginRefused("Starting at login needs Python 3.12 or later, with its pythonw.exe, on your search path. Nothing was changed.");
    },
    async add(program, script) {
      const line = `"${program}" -I "${script}"`;
      if (line.length > LONGEST_LINE) throw new LoginRefused("The path to your home folder or to Python is too long for a Windows login entry.");
      try {
        const menu = await runPython(program, [script, "--shortcut", shortcut(), "Opens the Upshot dashboard in your browser"], folder.emptyFolder());
        if (menu.code !== 0) throw new LoginRefused("Windows did not accept the Start menu entry.");
        // The person asks for the entry now, so an earlier "off" in Windows' own settings is over.
        await removeValue(APPROVED);
        if ((await registry("add", RUN, "/v", NAME, "/t", "REG_SZ", "/d", line, "/f")).code !== 0) throw new LoginRefused("Windows did not accept the login entry.");
      } catch (error) {
        await remove();
        throw error;
      }
    },
    remove,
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

/** Each `pythonw.exe` on the search path, apart from those in a virtual environment, which a project can delete. */
export function pythonPrograms(path: string): string[] {
  return path.split(delimiter)
    .filter((folder) => folder !== "" && !fs.existsSync(join(dirname(folder), "pyvenv.cfg")))
    .map((folder) => join(folder, "pythonw.exe"))
    .filter((program) => fs.lstatSync(program, { throwIfNoEntry: false }) !== undefined);
}
