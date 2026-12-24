// The `upshot plans` command: reads docs/plans.md and docs/plans/*.md under a repository root and
// runs `check`, `status`, `ready`, `stale`, or `touches`. Exit codes: 0 success, 1 the plans have problems, 2 usage or
// an unreadable plans folder. Extra slice fields come from the "Slice fields" section of docs/plans.md.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkPlanDocs, sliceFields, type PlanOptions } from "./plan-status.ts";
import { runQuery, runTouches, usage } from "./plan-queries.ts";
import { readDefaultPlanHistory } from "./plan-history.ts";

const COMMANDS = ["check", "status", "ready", "stale", "touches"];

/** Without `unreadable`, a plan file that cannot be read throws. With it, the file's name is added there instead. */
export function loadPlans(root: string, unreadable?: string[]) {
  const dir = join(root, "docs", "plans");
  const index = join(root, "docs", "plans.md");
  if (!existsSync(dir) || !existsSync(index)) {
    return { error: "No plans found: expected docs/plans.md and a docs/plans/ folder under the current directory. Run this from the repository root." };
  }
  const names = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort();
  const read = (name: string) => {
    try {
      return [{ name, text: readFileSync(join(dir, name), "utf8") }];
    } catch (error) {
      if (unreadable === undefined) throw error;
      unreadable.push(name);
      return [];
    }
  };
  return { indexText: readFileSync(index, "utf8"), plans: names.flatMap(read) };
}

/**
 * Runs `upshot <args>` from `root` and returns the exit code and what to print. The extra slice
 * fields come from the "Slice fields" section of `root`'s docs/plans.md (no section means none); pass
 * `options`, as `{ fields: { <name>: { pattern } } }`, to use them instead. A mistake in the section
 * is a check problem either way. Only queries consult local default-branch Git history.
 */
export function run(args: readonly string[], root = process.cwd(), options?: PlanOptions) {
  const [group, command, ...rest] = args;
  if (group !== "plans") return usage(group === undefined ? "Missing command." : `Unknown command: ${group}.`);
  if (command === undefined || !COMMANDS.includes(command)) return usage(command === undefined ? "Missing plans command." : `Unknown plans command: ${command}.`);
  if (command === "check" && rest.length > 0) return usage("check takes no arguments.");

  const loaded = loadPlans(root);
  if (loaded.error !== undefined) return { code: 2, stdout: "", stderr: loaded.error };
  const checker = options ?? { fields: sliceFields(loaded.indexText).fields };
  if (command === "touches") return runTouches(rest, loaded.indexText, loaded.plans, checker, root);
  if (command !== "check") return runQuery([command, ...rest], loaded.indexText, loaded.plans, checker, () => readDefaultPlanHistory(root));

  const result = checkPlanDocs(loaded.indexText, loaded.plans, checker);
  const warnings = result.warnings.map((warning) => `warning: ${warning}`);
  if (result.problems.length > 0) {
    return { code: 1, stdout: "", stderr: [...result.problems, `${String(result.problems.length)} plan problem(s).`, ...warnings].join("\n") };
  }
  const count = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? "" : "s"}`;
  const passed = `Plan check passed: ${count(result.plans, "plan")}, ${count(result.slices, "slice")}.`;
  return { code: 0, stdout: [passed, ...warnings].join("\n"), stderr: "" };
}
