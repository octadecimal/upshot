import { parseArgs } from "node:util";

import { changeExisting, DatabaseRefused, InUse, LeftOpen } from "../../server/database/index.ts";
import { forgetItems } from "../../server/hub-items/index.ts";
import { openRegistry } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { forgetCodes, forgetStarts } from "../../server/t3-threads/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";

const USAGE = "Usage: upshot dashboard remove ID_OR_ROOT";
const LEFT_BEHIND = "The project's registration is removed, but Hub records that were written during the removal could not be deleted."
  + " They may come back if you register it again. The dashboard deletes them when it next looks, so start it first if it is stopped.";
const AREAS = ["hub-items", "hub-starts", "hub-codes"];

/**
 * Removes a project's registration, and first what the Hub kept of it, so that nothing comes back when the project is registered
 * again. It needs no server, and a running one sees both.
 */
export const removeCommand: Command = (args, { home }) => {
  // It is called before the registration goes and after it.
  const calls = { begun: 0, done: 0 };
  const forget = (project: string) => {
    calls.begun += 1;
    const folder = openPrivateFolder(home, { create: false });
    if (folder !== null) {
      changeExisting(folder.path, AREAS, (looked) => {
        for (const forgetOf of [forgetItems, forgetStarts, forgetCodes]) forgetOf(looked, project);
      });
    }
    calls.done += 1;
  };
  try {
    const { positionals: [project, ...more] } = parseArgs({ args: [...args], allowPositionals: true, options: {} });
    if (project === undefined || more.length > 0) throw new Error("Invalid dashboard command.");
    return Promise.resolve(succeeded(JSON.stringify(openRegistry(home).remove(project, forget), null, 2)));
  } catch (error) {
    if (calls.begun === 2 && calls.done === 1) return Promise.resolve(failed(LEFT_BEHIND));
    return Promise.resolve(failed(`${reasonOf(error, calls.done > 0)}\n${USAGE}`, 2));
  }
};

function reasonOf(error: unknown, isForgotten: boolean): string {
  if (error instanceof InUse) return "Another program is using the dashboard's data, so nothing was removed. Try again.";
  if (error instanceof DatabaseRefused) {
    const help = error instanceof LeftOpen ? " Start the dashboard once, then try again." : error.reason === "newer" ? " Update this Upshot, then try again." : "";
    return `${error.message} It can hold records of this project, so nothing was removed.${help}`;
  }
  if (isForgotten) return "What the Hub kept of this project is deleted, but its registration could not be removed. Run the same command again.";
  if (error instanceof Error) return "code" in error && !String(error.code).startsWith("ERR_PARSE_ARGS") ? "Could not read or update local dashboard files." : error.message;
  return String(error);
}
