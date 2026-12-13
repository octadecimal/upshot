// The `waypoint plans` command: reads docs/plans.md and docs/plans/*.md under a repository root and
// runs `check`, `status`, or `ready`. Exit codes: 0 success, 1 the plans have problems, 2 usage or
// an unreadable plans folder.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkPlanDocs } from "./plan-status.mjs";
import { runQuery, usage } from "./plan-queries.mjs";

const COMMANDS = ["check", "status", "ready"];

/** Extra slice fields. The seam for per-repo configuration: pass `{ fields: { <name>: { pattern } } }`. */
const NO_OPTIONS = { fields: {} };

function loadPlans(root) {
  const dir = join(root, "docs", "plans");
  const index = join(root, "docs", "plans.md");
  if (!existsSync(dir) || !existsSync(index)) {
    return { error: "No plans found: expected docs/plans.md and a docs/plans/ folder under the current directory. Run this from the repository root." };
  }
  const names = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort();
  return { indexText: readFileSync(index, "utf8"), plans: names.map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") })) };
}

/** Runs `waypoint <args>` from `root` and returns the exit code and what to print. */
export function run(args, root = process.cwd(), options = NO_OPTIONS) {
  const [group, command, ...rest] = args;
  if (group !== "plans") return usage(group === undefined ? "Missing command." : `Unknown command: ${group}.`);
  if (!COMMANDS.includes(command ?? "")) return usage(command === undefined ? "Missing plans command." : `Unknown plans command: ${command}.`);
  if (command === "check" && rest.length > 0) return usage("check takes no arguments.");

  const loaded = loadPlans(root);
  if (loaded.error !== undefined) return { code: 2, stdout: "", stderr: loaded.error };
  if (command !== "check") return runQuery([command, ...rest], loaded.indexText, loaded.plans, options);

  const result = checkPlanDocs(loaded.indexText, loaded.plans, options);
  if (result.problems.length > 0) {
    return { code: 1, stdout: "", stderr: `${result.problems.join("\n")}\n${result.problems.length} plan problem(s).` };
  }
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return { code: 0, stdout: `Plan check passed: ${count(result.plans, "plan")}, ${count(result.slices, "slice")}.`, stderr: "" };
}
