import { hubSessions, hubSessionsText, type InboxQuestions } from "../../server/library/index.ts";
import { waitingQuestions } from "../../server/inbox/index.ts";
import { planMap, planMapText } from "../../server/plan-tools/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { readSlots, type Slots } from "../../server/slots/index.ts";
import { type Command, type CommandResult, failed, succeeded } from "../command/index.ts";
import { runSlotCommand, SLOT_USAGE, slotStatusLines } from "./slots.ts";

const usage = `Usage: upshot hub status [--json]\n${SLOT_USAGE}`;

/** `upshot hub status`: the plan map of this checkout, with its recorded sessions and the slots of this computer. */
export function runHubCommand(args: readonly string[], home: string, root = process.cwd(), now = Date.now()): CommandResult {
  const [command, ...rest] = args;
  if (command !== "status" || rest.some((word) => word !== "--json")) return failed(usage, 2);
  try {
    const map = planMap(root);
    if ("error" in map) return failed(map.error, 2);
    const sessions = hubSessions({ home, root, now, inbox: (project) => inboxOf(home, project) });
    const slots = slotsOf(home, now);
    if (rest.length > 0) return succeeded(JSON.stringify({ ...map, sessions, slots: slotsJson(slots) }, null, 2));
    const names = map.areas.flatMap((group) => group.plans.map((plan) => plan.name));
    const extra = hubSessionsText(sessions, names);
    const slotLines = slots instanceof Error ? ["Slots: unknown.", ...slots.message.split("\n").map((line) => `  ${line}`)] : slotStatusLines(slots);
    return succeeded(planMapText(map, { ...extra, before: [...extra.before, ...slotLines] }));
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error), 2);
  }
}

function inboxOf(home: string, project: string): InboxQuestions {
  try {
    const folder = openPrivateFolder(home, { create: false });
    const questions = folder === null ? null : waitingQuestions(folder.path, project);
    return questions === null ? { state: "missing", questions: [] } : { state: "read", questions };
  } catch {
    return { state: "unreadable", questions: [] };
  }
}

function slotsOf(home: string, now: number): Slots | Error {
  try {
    return readSlots(home, now);
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

/** Without the threads: they are for the build that gives a slot back. */
const slotsJson = (slots: Slots | Error) => slots instanceof Error ? { unknown: slots.message }
  : { limit: slots.limit, held: slots.held.map(slotJson), ended: slots.ended.map(slotJson),
    waits: slots.waits.map(({ slice, run, project, asked }) => ({ slice, run, project, asked: new Date(asked).toISOString() })) };
const slotJson = ({ slice, run, project, since, seen }: Slots["held"][number]) =>
  ({ slice, run, project, since: new Date(since).toISOString(), lastSeen: new Date(seen).toISOString() });

export const hubCommand: Command = (args, { home }) =>
  args[0] === "slot" || args[0] === "limit" ? runSlotCommand(args, home) : Promise.resolve(runHubCommand(args, home));
