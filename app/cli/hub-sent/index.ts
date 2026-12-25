import { readRegistrations } from "../../server/builder/index.ts";
import { DatabaseRefused, LeftOpen } from "../../server/database/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { type Sent, sentWith } from "../../server/t3-threads/index.ts";
import { type Command, type CommandResult, failed } from "../command/index.ts";

const USAGE = "Use upshot dashboard hub-sent CODE [--json].";

/**
 * `upshot dashboard hub-sent CODE` prints what the Hub recorded when it added that code to a message. It only looks: it never
 * creates, migrates or upgrades the database. "no record" and a database that cannot be read both end with a failure, because
 * neither shows that a person pressed anything.
 */
export const hubSentCommand: Command = (args, { home }) => {
  const [code, ...rest] = args.filter((word) => word !== "--json");
  if (code === undefined || code.startsWith("-") || rest.length > 0) return Promise.resolve(failed(USAGE, 2));
  return Promise.resolve(answer(home, code, args.includes("--json")));
};

function answer(home: string, code: string, asJson: boolean): CommandResult {
  let sent: Sent | null;
  try {
    const folder = openPrivateFolder(home, { create: false });
    sent = folder === null ? null : sentWith(folder.path, code, Date.now(), (project) => {
      // A record of a project that was removed counts for nothing. Only the registrations say so while no server has run since.
      const known = readRegistrations(home).find(({ id }) => id === project);
      if (known?.path === null) throw new Error("The registration cannot be read.");
      return known !== undefined;
    });
  } catch (error) {
    const why = error instanceof DatabaseRefused && error.reason === "newer" ? "A newer version of Upshot wrote the Hub's records"
      : error instanceof LeftOpen ? "The Hub's records were not closed. Starting the Dashboard once fixes that. Until then they cannot be read"
        : "The Hub's records cannot be read";
    return failed(`${why}, so this code shows nothing. Ask the person.`);
  }
  if (sent === null) return { stdout: asJson ? JSON.stringify({ record: null }) : "no record", stderr: "", code: 1 };
  if (asJson) return { stdout: JSON.stringify({ record: sent }, null, 2), stderr: "", code: 0 };
  const subject = sent.action === "build" ? [`slice: ${sent.slice}`, `folder: ${sent.folder ?? "not recorded"}`] : [`pull request: ${sent.pullRequest}`];
  const lines = [
    `action: ${sent.action}`, ...subject, `repository: ${sent.repository ?? "not recorded"}`, `pressed: ${sent.pressedAt}`,
    `thread: ${sent.thread ?? "not known yet"}`,
  ];
  return { stdout: lines.join("\n"), stderr: "", code: 0 };
}
