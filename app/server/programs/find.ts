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
const SHIM_START = ["@ECHO off", "GOTO start", ":find_dp0", "SET dp0=%~dp0", "EXIT /b", ":start", "SETLOCAL", "CALL :find_dp0", ""].join("\n");
/**
 * The two files that npm writes, as the text before and after the path of what they start. The first one runs a
 * script with Node.js, and the second one runs a program. Any other word in them could change what they do.
 */
const NODE_SHIM = [`${SHIM_START}
IF EXIST "%dp0%\\node.exe" (
  SET "_prog=%dp0%\\node.exe"
) ELSE (
  SET "_prog=node"
  SET PATHEXT=%PATHEXT:;.JS;=;%
)

endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\`, '" %*\n'] as const;
const PROGRAM_SHIM = [`${SHIM_START}"%dp0%\\`, '"   %*\n'] as const;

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
  const text = readFileSync(shim, "utf8").replaceAll("\r\n", "\n");
  const [script, program] = [NODE_SHIM, PROGRAM_SHIM].map(([before, after]) => {
    const target = text.startsWith(before) && text.endsWith(after) ? text.slice(before.length, -after.length) : "";
    return /^[^"%\n]+$/.test(target) ? join(dirname(shim), ...target.split("\\")) : undefined;
  });
  if (script !== undefined) return isFile(script) ? { command: [process.execPath, script], file: script } : null;
  if (program === undefined || !isFile(program)) return null;
  return [".com", ".exe"].includes(extname(program).toLowerCase()) ? { command: [program], file: program } : null;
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
