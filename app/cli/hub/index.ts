import { hubSessions, hubSessionsText, type InboxQuestions } from "../../server/library/index.ts";
import { waitingQuestions } from "../../server/inbox/index.ts";
import { planMap, planMapText } from "../../server/plan-tools/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { type Command, type CommandResult, failed, succeeded } from "../command/index.ts";

const usage = "Usage: upshot hub status [--json]";

/** `upshot hub status`: the plan map of this checkout, with the sessions that this computer recorded for it. */
export function runHubCommand(args: readonly string[], home: string, root = process.cwd(), now = Date.now()): CommandResult {
  const [command, ...rest] = args;
  if (command !== "status" || rest.some((word) => word !== "--json")) return failed(usage, 2);
  try {
    const map = planMap(root);
    if ("error" in map) return failed(map.error, 2);
    const sessions = hubSessions({ home, root, now, inbox: (project) => inboxOf(home, project) });
    if (rest.length > 0) return succeeded(JSON.stringify({ ...map, sessions }, null, 2));
    const names = map.areas.flatMap((group) => group.plans.map((plan) => plan.name));
    return succeeded(planMapText(map, hubSessionsText(sessions, names)));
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

export const hubCommand: Command = (args, { home }) => Promise.resolve(runHubCommand(args, home));
