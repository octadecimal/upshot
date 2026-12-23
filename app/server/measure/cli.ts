import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { measureBaseline, parseDateBound } from "./analyze.ts";
import { formatMeasureText } from "./format.ts";
import { parseExportedJobs, parseExportedPrs, parseExportedRuns, type JobsByRunKey } from "./schema.ts";

export interface MeasureCliResult {
  code: number;
  stdout: string;
  stderr: string;
}

export const MEASURE_USAGE = [
  "Usage:",
  "  node app/cli/entry.ts measure <export-dir> [--from <date>] [--to <date>] [--json]",
  "  node app/cli/entry.ts measure --prs <file> --runs <file> [--jobs <file>] [--from <date>] [--to <date>] [--json]",
].join("\n");

function usageError(message: string): MeasureCliResult {
  return { code: 2, stdout: "", stderr: `${message}\n${MEASURE_USAGE}` };
}

/** Reads a JSON file exported by `gh`, tolerating UTF-8 BOM and Windows PowerShell UTF-16LE BOM. */
function readJsonFile(path: string): unknown {
  const bytes = readFileSync(path);
  let text: string;
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = bytes.subarray(2).toString("utf16le");
  } else if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    text = bytes.subarray(3).toString("utf8");
  } else {
    text = bytes.toString("utf8");
  }
  const parsed: unknown = JSON.parse(text);
  return parsed;
}

interface ParsedArgs {
  dir: string | null;
  prsPath: string | null;
  runsPath: string | null;
  jobsPath: string | null;
  from: string | null;
  to: string | null;
  json: boolean;
}

function parseMeasureArgs(args: readonly string[]): { ok: true; value: ParsedArgs } | { ok: false; error: string } {
  let dir: string | null = null;
  let prsPath: string | null = null;
  let runsPath: string | null = null;
  let jobsPath: string | null = null;
  let from: string | null = null;
  let to: string | null = null;
  let json = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === undefined) continue;
    if (arg === "--json") {
      json = true;
    } else if (arg === "--help" || arg === "-h") {
      return { ok: false, error: "Measure baseline metrics from exported GitHub JSON." };
    } else if (arg === "--prs" || arg === "--runs" || arg === "--jobs" || arg === "--from" || arg === "--to") {
      const value = args[i + 1];
      if (value === undefined || value.startsWith("--")) return { ok: false, error: `Missing value for ${arg}.` };
      i += 1;
      if (arg === "--prs") prsPath = value;
      else if (arg === "--runs") runsPath = value;
      else if (arg === "--jobs") jobsPath = value;
      else if (arg === "--from") from = value;
      else to = value;
    } else if (arg.startsWith("-")) {
      return { ok: false, error: `Unknown option: ${arg}.` };
    } else if (dir === null) {
      dir = arg;
    } else {
      return { ok: false, error: `Unexpected argument: ${arg}.` };
    }
  }

  if (dir === null && prsPath === null && runsPath === null) {
    return { ok: false, error: "Provide an export directory or --prs and --runs files." };
  }
  return { ok: true, value: { dir, prsPath, runsPath, jobsPath, from, to, json } };
}

/** Runs `node app/cli/entry.ts measure ...` completely offline. */
export function run(args: readonly string[], cwd = process.cwd()): MeasureCliResult {
  const rest = args[0] === "measure" ? args.slice(1) : args;
  const parsed = parseMeasureArgs(rest);
  if (!parsed.ok) return usageError(parsed.error);

  const { dir, from, to, json } = parsed.value;
  if (from !== null) {
    try {
      parseDateBound(from, "from");
    } catch (error) {
      return usageError(error instanceof Error ? error.message : String(error));
    }
  }
  if (to !== null) {
    try {
      parseDateBound(to, "to");
    } catch (error) {
      return usageError(error instanceof Error ? error.message : String(error));
    }
  }

  const baseDir = dir !== null ? resolve(cwd, dir) : null;
  const prsFile = parsed.value.prsPath !== null
    ? resolve(cwd, parsed.value.prsPath)
    : baseDir !== null
      ? join(baseDir, "prs.json")
      : null;
  const runsFile = parsed.value.runsPath !== null
    ? resolve(cwd, parsed.value.runsPath)
    : baseDir !== null
      ? join(baseDir, "runs.json")
      : null;
  const explicitJobs = parsed.value.jobsPath !== null;
  const jobsFile = parsed.value.jobsPath !== null
    ? resolve(cwd, parsed.value.jobsPath)
    : baseDir !== null
      ? join(baseDir, "jobs.json")
      : null;

  if (prsFile === null || !existsSync(prsFile)) {
    return { code: 2, stdout: "", stderr: `Missing pull requests export: ${prsFile ?? "(none)"}.` };
  }
  if (runsFile === null || !existsSync(runsFile)) {
    return { code: 2, stdout: "", stderr: `Missing workflow runs export: ${runsFile ?? "(none)"}.` };
  }
  if (explicitJobs && jobsFile !== null && !existsSync(jobsFile)) {
    return { code: 2, stdout: "", stderr: `Missing jobs export: ${jobsFile}.` };
  }

  try {
    const prs = parseExportedPrs(readJsonFile(prsFile));
    const runs = parseExportedRuns(readJsonFile(runsFile));
    let jobsByRun: JobsByRunKey = new Map();
    if (jobsFile !== null && existsSync(jobsFile)) {
      jobsByRun = parseExportedJobs(readJsonFile(jobsFile));
    }
    const report = measureBaseline(prs, runs, jobsByRun, { from, to });
    const stdout = json ? JSON.stringify(report, null, 2) : formatMeasureText(report);
    return { code: 0, stdout, stderr: "" };
  } catch (error) {
    return { code: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
  }
}
