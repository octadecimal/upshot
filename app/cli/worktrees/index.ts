import { parseArgs } from "node:util";

import { z } from "zod";

import { inventory } from "../../server/worktrees/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";

const usage = "Use upshot worktrees capabilities or upshot worktrees sweep [--repo CHECKOUT] [--parent WORKTREE_PARENT]... with absolute local paths.";
const options = z.strictObject({ repo: z.string().optional(), parent: z.array(z.string()).max(16).default([]) });

export const worktreesCommand: Command = ([operation, ...args], { home }) => {
  if (operation === "capabilities" && !args.length) return Promise.resolve(succeeded(JSON.stringify({ operations: ["sweep"], dryRun: true })));
  if (operation !== "sweep") return Promise.resolve(failed(usage, 2));
  let values;
  try {
    values = options.parse(parseArgs({ args, options: { repo: { type: "string" }, parent: { type: "string", multiple: true } } }).values);
  } catch {
    return Promise.resolve(failed(usage, 2));
  }
  try {
    const result = inventory(values.repo ?? process.cwd(), values.parent, home);
    return Promise.resolve(succeeded(JSON.stringify(result, null, 2)));
  } catch {
    return Promise.resolve(failed("Cannot verify the complete local worktree list. Check Git metadata, access, scan limits and repository-specific parents. " + usage));
  }
};
