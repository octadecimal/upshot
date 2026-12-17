#!/usr/bin/env node
// Run from the repository root.
import { runSliceBrowser } from "./dashboard/slice-browser.mjs";
import { runDashboard } from "./dashboard/cli.mjs";
import { run } from "./plans/cli.mjs";

const [, , ...args] = process.argv;
const learning = args[0] === "learning"
  ? (await import("./routing/learning-cli.mjs")).runLearning(args.slice(1))
  : null;
const result = learning ?? (args[0] === "dashboard"
  ? (args[1] === "slices" ? runSliceBrowser(args.slice(2)) : await runDashboard(args.slice(1)))
  : run(args));
if (result.stdout !== "") console.log(result.stdout);
if (result.stderr !== "") console.error(result.stderr);
process.exitCode = result.code;
