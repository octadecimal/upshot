import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { delimiter, dirname, extname, isAbsolute, join } from "node:path";

/** A program that can start without a shell, and the file that changes when the program does. */
export interface FoundProgram {
  command: [program: string, ...args: string[]];
  file: string;
}
export interface MissingProgram {
  problem: "not-installed" | "unsupported-install";
}

const ENDINGS = [".com", ".exe", ".bat", ".cmd"];
/** The last line of the file that npm writes: the script, or the program, beside it. */
const NPM_TARGET = /"%(?:dp0%|~dp0)\\([^"%]+)"\s+%\*\s*$/;
const NPM_ARGUMENTS = /"%_prog%"\s+[^"\s]/;

/**
 * Finds a program on the search path. Windows can start a `.cmd` file only through a shell, which changes some
 * arguments, so this looks for what is behind the one that npm writes. The first folder that has the name
 * decides, as it does in a shell.
 */
export function findProgram(name: string, path: string | undefined, platform: NodeJS.Platform = process.platform): FoundProgram | MissingProgram {
  for (const folder of (path ?? "").split(delimiter).map((part) => part.replace(/^"(.*)"$/, "$1")).filter(isAbsolute)) {
    if (platform !== "win32") {
      const file = join(folder, name);
      if (mayRun(file)) return { command: [file], file };
      continue;
    }
    const ending = ENDINGS.find((one) => isFile(join(folder, name + one)));
    if (ending === undefined) continue;
    const file = join(folder, name + ending);
    if (ending === ".com" || ending === ".exe") return { command: [file], file };
    return (ending === ".cmd" ? behind(file) : null) ?? { problem: "unsupported-install" };
  }
  return { problem: "not-installed" };
}

function behind(shim: string): FoundProgram | null {
  const text = readFileSync(shim, "utf8");
  const [, target] = NPM_TARGET.exec(text) ?? [];
  if (target === undefined || NPM_ARGUMENTS.test(text)) return null;
  const file = join(dirname(shim), ...target.split("\\"));
  if (!isFile(file)) return null;
  if (extname(file) === ".exe") return { command: [file], file };
  return [".js", ".cjs", ".mjs"].includes(extname(file)) ? { command: [process.execPath, file], file } : null;
}

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() === true;
}

function mayRun(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return isFile(path);
  } catch {
    return false;
  }
}
