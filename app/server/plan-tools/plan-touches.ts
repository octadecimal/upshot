// `upshot plans touches`: warns about changed files outside the Touches of the slices being built.
import { z } from "zod";

import { matchesPathPattern } from "../../shared/path-patterns.ts";
import { runGitText } from "../programs/index.ts";
import { resolveDeliveryDefaultBranch } from "./plan-history.ts";
import type { PlanInfo } from "./plan-status.ts";

const oid = z.string().trim().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/);

// Only these settings cross from the user's and system's Git config: none of them runs a program.
const CHECKOUT_SETTINGS = [
  ["core.autocrlf", "bool-or-str", /^(?:true|false|input)$/],
  ["core.eol", undefined, /^(?:lf|crlf|native)$/],
  ["core.excludesFile", "path", /^[^\p{Cc}]+$/u],
] as const;

/** `-c` options for the settings that say which files a checkout counts as changed. */
function checkoutSettings(root: string) {
  return CHECKOUT_SETTINGS.flatMap(([name, type, allowed]) => {
    let value: string;
    try {
      value = runGitText(root, ["config", ...(type === undefined ? [] : [`--type=${type}`]), "--get", name]).replace(/\r?\n$/, "");
    } catch (error) {
      // Exit status 1 means the setting is not set.
      if (error instanceof Error && "status" in error && error.status === 1) return [];
      throw error;
    }
    return allowed.test(value) ? ["-c", `${name}=${value}`] : [];
  });
}

/**
 * The files that differ from where this checkout left `base`, committed or not, with both paths of
 * a rename. `base` defaults to the local default branch.
 */
function changedPaths(root: string, base: string | undefined) {
  const config = checkoutSettings(root);
  const read = (...args: string[]) => runGitText(root, ["--no-replace-objects", ...args], config, { repositoryOnly: true });
  if (read("rev-parse", "--show-prefix").trim() !== "") throw new Error("Run this from the repository root.");
  const tip = base === undefined
    ? resolveDeliveryDefaultBranch(root)?.tip
    : oid.parse(read("rev-parse", "--verify", "--end-of-options", `${base}^{commit}`));
  if (tip === undefined) throw new Error("No default branch was found. Name one with --base.");
  const from = oid.parse(read("merge-base", tip, "HEAD"));
  const fields = read("diff", "--name-status", "-z", "--find-renames", "--no-ext-diff", "--no-textconv", from, "--").split("\0");
  const paths = new Set(read("ls-files", "--others", "--exclude-standard", "-z").split("\0"));
  for (let index = 0; index < fields.length - 1;) {
    const sides = /^[RC]/.test(fields[index] ?? "") ? 2 : 1;
    for (const path of fields.slice(index + 1, index + 1 + sides)) paths.add(path);
    index += 1 + sides;
  }
  paths.delete("");
  return { from, paths: [...paths].sort() };
}

/**
 * Compares the changed files with the Touches of `refs` together. A slice with no built-in Touches
 * leaves the answer unknown, so nothing is reported as inside or outside. Each slice's own plan file
 * and mockups are always expected.
 */
export function checkTouches(root: string, plans: readonly PlanInfo[], refs: readonly string[], base: string | undefined) {
  const slices = refs.map((ref) => {
    const slice = plans.flatMap((plan) => plan.slices).find((candidate) => candidate.ref === ref);
    if (slice === undefined) throw new Error(`Unknown slice: ${ref}.`);
    return slice;
  });
  const { from, paths } = changedPaths(root, base);
  const missing = slices.filter((slice) => slice.touches === undefined).map((slice) => slice.ref);
  const expected = refs.flatMap((ref) => {
    const plan = ref.slice(0, ref.indexOf("/"));
    return [`docs/plans/${plan}.md`, `docs/plans/mockups/${plan}/`];
  }).concat(slices.flatMap((slice) => slice.touches ?? []));
  const outside = missing.length > 0 ? [] : paths.filter((path) => !expected.some((pattern) => matchesPathPattern(pattern, path)));
  return { version: 1, refs: [...refs], base: from, checked: missing.length === 0, missing, changed: paths.length, outside };
}

export function touchesText({ refs, checked, missing, changed, outside }: ReturnType<typeof checkTouches>) {
  const names = refs.join(", ");
  if (!checked) {
    return `Not checked: ${missing.join(", ")} has no Touches, so what the work may change is unknown.`;
  }
  if (outside.length > 0) return outside.map((path) => `warning: ${path} is outside the Touches of ${names}`).join("\n");
  return `No changed file is outside the Touches of ${names} (${String(changed)} changed).`;
}
