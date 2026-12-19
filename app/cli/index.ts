import { readBuildInfo } from "../server/build-info/index.ts";
import { describeBuild } from "../shared/build-info.ts";

export interface CommandResult {
  stdout: string;
  stderr: string;
  code: number;
}

/** Runs a command that `tools/upshot.mjs` hands over, given every argument after `upshot`. */
export function run(args: readonly string[], folder: string = import.meta.dirname): CommandResult {
  const info = readBuildInfo(folder);
  const [command, subcommand, ...rest] = args;
  if (command === "dashboard" && subcommand === "next" && rest.length === 1 && rest[0] === "--version") {
    return { stdout: describeBuild(info), stderr: "", code: 0 };
  }
  return { stdout: "", stderr: `${describeBuild(info)} does not have \`upshot ${args.join(" ")}\`.`, code: 2 };
}
