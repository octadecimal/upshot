import { parseArgs } from "node:util";

import { z } from "zod";

import { cleanup, inventory } from "../../server/worktrees/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";

const usage = "Use upshot worktrees capabilities, record begin|seal|reopen|release, or sweep [--parent WORKTREE_PARENT]... | [--apply ID [--outputs-only]]. Use --repo CHECKOUT with absolute local paths.";
const options = z.strictObject({
  repo: z.string().optional(), parent: z.array(z.string()).max(16).default([]),
  apply: z.string().regex(/^[a-f0-9]{64}$/).optional(), "outputs-only": z.boolean().optional(),
});

async function stdin() {
  if (process.stdin.isTTY) throw new Error("Pipe fresh observations on standard input.");
  let text = "";
  for await (const part of process.stdin.setEncoding("utf8")) {
    text += String(part);
    if (text.length > 65536) throw new Error("Oversized observations.");
  }
  return text;
}

export const worktreesCommand: Command = async ([operation, ...args], { home, input }) => {
  if (operation === "capabilities" && !args.length) {
    return succeeded(JSON.stringify({ operations: ["sweep", "record"], dryRun: true, apply: true, outputsOnly: true, version: 1 }));
  }
  if (operation !== "sweep" && operation !== "record") return failed(usage, 2);
  const record = operation === "record" ? args.shift() : undefined;
  if (operation === "record" && !["begin", "seal", "reopen", "release"].includes(record ?? "")) return failed(usage, 2);
  let values;
  try {
    const { tokens, values: parsed } = parseArgs({ args, tokens: true, options: {
      repo: { type: "string" }, parent: { type: "string", multiple: true }, apply: { type: "string" }, "outputs-only": { type: "boolean" },
    } });
    const single = tokens.filter(token => token.kind === "option" && token.name !== "parent").map(token => token.rawName);
    if (new Set(single).size !== single.length) return failed(usage, 2);
    values = options.parse(parsed);
  } catch {
    return failed(usage, 2);
  }
  const root = values.repo ?? process.cwd();
  if (values["outputs-only"] && !values.apply) return failed(usage, 2);
  if (record || values.apply) {
    if (values.parent.length || (record && values.apply)) return failed(usage, 2);
    const action = record ?? (values["outputs-only"] ? "outputs" : "apply");
    try {
      const raw: unknown = JSON.parse(input ?? await stdin());
      return succeeded(JSON.stringify(cleanup(root, home, action, values.apply, raw)));
    } catch (error) {
      const reason = error instanceof Error && !(error instanceof z.ZodError || error instanceof SyntaxError)
        ? error.message : "Invalid observations or journal.";
      return failed("Cleanup incomplete. " + reason);
    }
  }
  try {
    return succeeded(JSON.stringify(inventory(root, values.parent, home), null, 2));
  } catch {
    return failed("Cannot verify the complete local worktree list. Check Git metadata, access, scan limits and repository-specific parents. " + usage);
  }
};
