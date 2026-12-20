#!/usr/bin/env node
// Run from the repository root.
import { existsSync } from "node:fs";
import { runSliceBrowser } from "./dashboard/slice-browser.mjs";
import { runDashboard } from "./dashboard/cli.mjs";
import { run } from "./plans/cli.mjs";

const [, , ...args] = process.argv;
const learning = args[0] === "learning"
  ? (await import("./routing/learning-cli.mjs")).runLearning(args.slice(1))
  : null;
const result = learning ?? (isBuilt(args) ? await runBuilt(args) : args[0] === "dashboard"
  ? (args[1] === "slices" ? runSliceBrowser(args.slice(2)) : await runDashboard(args.slice(1)))
  : run(args));
if (result.stdout !== "") console.log(result.stdout);
if (result.stderr !== "") console.error(result.stderr);
process.exitCode = result.code;

/** The commands of the 4.0 dashboard, whose built files are in dist/. */
function isBuilt([command, subcommand]) {
  if (command !== "dashboard") return command === "inbox" || command === "quota";
  return subcommand === undefined || subcommand.startsWith("-") ||
    ["serve", "status", "stop", "startup", "sign-out", "phone", "quota", "next"].includes(subcommand);
}

async function runBuilt(args) {
  if (!existsSync(new URL("../dist/command.mjs", import.meta.url))) {
    return { stdout: "", stderr: "This copy of Upshot has no built files (dist/), which this command needs. Install Upshot again.", code: 1 };
  }
  return (await import("../dist/command.mjs")).run(args);
}
