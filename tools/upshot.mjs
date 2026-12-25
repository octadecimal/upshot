#!/usr/bin/env node
// Run from the repository root.
import { existsSync } from "node:fs";

const [, , ...args] = process.argv;
const result = await run(args);
if (result.stdout !== "") console.log(result.stdout);
if (result.stderr !== "") console.error(result.stderr);
process.exitCode = result.code;

/** The commands of the 4.0 dashboard, whose built files are in dist/. */
function isBuilt([command, subcommand]) {
  if (command !== "dashboard") return ["inbox", "quota", "review-answer", "route", "worktrees"].includes(command);
  return subcommand === undefined || subcommand.startsWith("-") ||
    ["serve", "status", "stop", "startup", "sign-out", "phone", "receiver", "machines", "quota", "t3-sync", "hub-sent", "next"].includes(subcommand);
}

async function run(args) {
  if (!existsSync(new URL("../dist/command.mjs", import.meta.url))) {
    return { stdout: "", stderr: "This copy of Upshot has no built files (dist/), which this command needs. Install Upshot again.", code: 1 };
  }
  const [command, subcommand] = args;
  if (command === "build") {
    const { runBuildCommand } = await import("../dist/command.mjs");
    return typeof runBuildCommand === "function" ? runBuildCommand(args.slice(1))
      : { stdout: "", stderr: "This build does not include upshot build. In a source checkout, use node app/cli/entry.ts build.", code: 2 };
  }
  const built = await import("../dist/command.mjs");
  const moved = Array.isArray(built.movedCommands) ? built.movedCommands : [];
  if (moved.some((words) => words.split(" ").every((word, index) => args[index] === word))) return built.run(args);
  if (command === "dashboard" && subcommand === "session") {
    return { stdout: "", stderr: "This build does not include upshot dashboard session. In a source checkout, use node app/cli/entry.ts dashboard session.", code: 2 };
  }
  if (command === "hub") {
    const { runHubCommand } = await import("../dist/command.mjs");
    return typeof runHubCommand === "function" ? runHubCommand(args.slice(1))
      : { stdout: "", stderr: "This build does not include upshot hub. In a source checkout, use node app/cli/entry.ts hub.", code: 2 };
  }
  if (isBuilt(args)) return built.run(args);
  if (command === "learning") return (await import("./routing/learning-cli.mjs")).runLearning(args.slice(1));
  if (command === "dashboard") {
    return subcommand === "slices"
      ? (await import("./dashboard/slice-browser.mjs")).runSliceBrowser(args.slice(2))
      : (await import("./dashboard/cli.mjs")).runDashboard(args.slice(1));
  }
  return (await import("./plans/cli.mjs")).run(args);
}
