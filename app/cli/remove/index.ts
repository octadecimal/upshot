import { parseArgs } from "node:util";

import { changeExisting, DatabaseRefused, InUse } from "../../server/database/index.ts";
import { forgetItems } from "../../server/hub-items/index.ts";
import { openRegistry } from "../../server/library/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { forgetCodes, forgetStarts } from "../../server/t3-threads/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";

const USAGE = "Usage: upshot dashboard remove ID_OR_ROOT";
const AREAS = ["hub-items", "hub-starts", "hub-codes"];

/**
 * Removes a project's registration, and first what the Hub kept of it, so that nothing comes back when the project is registered
 * again. It needs no server, and a running one sees both.
 */
export const removeCommand: Command = (args, { home }) => {
  let isForgotten = false;
  const forget = (project: string) => {
    const folder = openPrivateFolder(home, { create: false });
    if (folder !== null) {
      changeExisting(folder.path, AREAS, (looked) => {
        for (const forgetOf of [forgetItems, forgetStarts, forgetCodes]) forgetOf(looked, project);
      });
    }
    isForgotten = true;
  };
  try {
    const { positionals: [project, ...more] } = parseArgs({ args: [...args], allowPositionals: true, options: {} });
    if (project === undefined || more.length > 0) throw new Error("Invalid dashboard command.");
    return Promise.resolve(succeeded(JSON.stringify(openRegistry(home).remove(project, forget), null, 2)));
  } catch (error) {
    return Promise.resolve(failed(`${reasonOf(error, isForgotten)}\n${USAGE}`, 2));
  }
};

function reasonOf(error: unknown, isForgotten: boolean): string {
  if (error instanceof InUse) return "Another program is using the dashboard's data, so nothing was removed. Try again.";
  if (error instanceof DatabaseRefused) {
    return `${error.message} It can hold records of this project, so nothing was removed.${error.reason === "newer" ? " Update this Upshot, then try again." : ""}`;
  }
  if (isForgotten) return "What the Hub kept of this project is deleted, but its registration could not be removed. Run the same command again.";
  if (error instanceof Error) return "code" in error && !String(error.code).startsWith("ERR_PARSE_ARGS") ? "Could not read or update local dashboard files." : error.message;
  return String(error);
}
