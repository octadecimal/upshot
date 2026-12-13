#!/usr/bin/env node
// Usage: waypoint plans <check | status | ready>, from the repository root.
import { run } from "../tools/plans/cli.mjs";

const result = run(process.argv.slice(2));
if (result.stdout !== "") console.log(result.stdout);
if (result.stderr !== "") console.error(result.stderr);
process.exitCode = result.code;
