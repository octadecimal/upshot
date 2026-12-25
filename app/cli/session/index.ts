import { parseArgs } from "node:util";

import { z } from "zod";

import { openRegistry, SESSION_KINDS, SESSION_WAITS, type SessionReport, writeSession } from "../../server/library/index.ts";
import { type Command, type CommandResult, failed, succeeded } from "../command/index.ts";

const USAGE = [
  "Usage: upshot dashboard session --run UUID --kind brainstorm|plan|build|slice --state working|waiting",
  `         [--for ${SESSION_WAITS.join("|")}] [--plan KEY] [--slice PLAN/ID[,PLAN/ID]] [--branch NAME]`,
  "         [--pull-request NUMBER] [--project ID | --project-path PATH]",
  "       upshot dashboard session --run UUID --end [--project ID | --project-path PATH]",
].join("\n");

const reportSchema = z.object({
  kind: z.enum(SESSION_KINDS),
  state: z.enum(["working", "waiting"]),
  for: z.enum(SESSION_WAITS).optional(),
  plan: z.string().optional(),
  slice: z.string().optional(),
  branch: z.string().optional(),
  "pull-request": z.string().regex(/^[1-9]\d*$/).transform(Number).optional(),
});

const text = { type: "string" } as const;
const OPTIONS = {
  run: text, kind: text, state: text, for: text, plan: text, slice: text, branch: text, "pull-request": text,
  project: text, "project-path": text, end: { type: "boolean" },
} as const;

/** `upshot dashboard session` states what one session is doing. An unregistered project keeps no record. */
export const sessionCommand: Command = async (args, { home }) => {
  try {
    return await record(args, home);
  } catch (error) {
    return failed(`${error instanceof z.ZodError ? "Invalid session record." : error instanceof Error ? error.message : String(error)}\n${USAGE}`, 2);
  }
};

async function record(args: readonly string[], home: string): Promise<CommandResult> {
  const { values } = parseArgs({ args: [...args], options: OPTIONS, allowPositionals: false });
  const { end, project, "project-path": path, run: given, ...said } = values;
  const run = z.uuid().parse(given);
  let report: SessionReport | null = null;
  if (end === true) {
    if (Object.keys(said).length > 0) throw new Error("--end takes no other field.");
  } else {
    const fields = reportSchema.parse(said);
    report = {
      run,
      kind: fields.kind,
      state: fields.state,
      waitsFor: fields.for ?? null,
      plan: fields.plan ?? null,
      slices: fields.slice?.split(",") ?? [],
      branch: fields.branch ?? null,
      pullRequest: fields["pull-request"] ?? null,
    };
  }

  const registry = openRegistry(home);
  let id;
  if (project !== undefined) {
    id = registry.list().find((entry) => entry.id === project)?.id;
    if (id === undefined) throw new Error("Invalid --project: project is not registered.");
  } else {
    const resolved = registry.resolve(path ?? process.cwd());
    if (resolved.ambiguous) throw new Error("Ambiguous dashboard project registration for path; pass --project ID explicitly.");
    if (!resolved.registered || !resolved.project) return succeeded(JSON.stringify({ published: false, skipped: true, reason: "unregistered" }));
    id = resolved.project.id;
  }
  await writeSession(home, id, run, report, Date.now());
  return succeeded(JSON.stringify({ published: true }));
}
