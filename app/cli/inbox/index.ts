import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { z } from "zod";
import { providerSchema } from "../../shared/values.ts";
import { isRegistered, pathCleaner } from "../../server/builder/index.ts";
import { type Database, openDatabase } from "../../server/database/index.ts";
import { findCheckout, Inbox, planReader, type Taken } from "../../server/inbox/index.ts";
import { openPrivateFolder, type PrivateFolder } from "../../server/private-folder/index.ts";
import type { Command, CommandResult } from "../command/index.ts";
import { done, nothingWaiting, refused, taken } from "./output.ts";
import { forgetOldSessions, type KeptSession, resumeSession, startSession } from "./session.ts";
import { readExpectedRevision, readPlanName, readQuestion, readResult, readRevision, WrongCall } from "./text.ts";

const LONGEST_INPUT = 64 * 1024;
const LONGEST_WAIT = 540;

/** What a command works with, once its options are read. The database closes when the command ends. */
interface Open {
  inbox: Inbox;
  database: Database;
  folder: PrivateFolder;
}
type Work = (open: Open) => CommandResult | Promise<CommandResult>;
type Options = Readonly<Record<string, string | undefined>>;
interface Description {
  /** The options it takes, beside `--folder`. */
  takes: readonly string[];
  /** Reads the options, before anything is opened, and returns what to do. */
  prepare: (options: Options, home: string) => Work | Promise<Work>;
}

/**
 * The inbox commands. They use the same database and the same rules as the server, so they work the same whether or not
 * it runs, and it hears of a change by itself.
 */
const COMMANDS: Readonly<Record<string, Description>> = {
  ask: {
    takes: ["input", "key", "provider"],
    prepare: async (options, home) => {
      const session = sessionFrom(options);
      const input = await readInput(needed(options, "input"));
      const { projectId, project, top } = findCheckout(home, folderOf(options));
      const question = readQuestion(input, pathCleaner([home, project, top]));
      return (open) => {
        const own = session(open);
        const { id, revision } = open.inbox.ask(own, { ...question, projectId });
        return done("asked", { key: own.file, question: { id, revision } });
      };
    },
  },
  revise: {
    takes: ["input", "key", "id", "revision"],
    prepare: async (options, home) => {
      const [key, question] = [needed(options, "key"), needed(options, "id")];
      const revisionExpected = readExpectedRevision(options["revision"]);
      const changes = readRevision(await readInput(needed(options, "input")), cleanerOf(options, home));
      return ({ inbox, folder }) => {
        const { id, revision } = inbox.revise(resumeSession(inbox, folder, key), question, changes, revisionExpected);
        return done("revised", { question: { id, revision } });
      };
    },
  },
  list: {
    takes: ["key"],
    prepare: (options) => {
      const key = needed(options, "key");
      return ({ inbox, folder }) => {
        const own = resumeSession(inbox, folder, key);
        const questions = inbox.openChatMarkers(own).map(({ id, revision, projectId, plan, sliceRef, text, detail, options, allowText, askedAt, action }) => ({
          id, revision, projectId, plan, sliceRef, text, detail, options, allowText, askedAt,
          ...(action && { action: action.request }),
        }));
        return done("listed", { questions });
      };
    },
  },
  take: {
    takes: ["key", "provider", "plan", "wait"],
    prepare: (options, home) => {
      if (options["key"] === undefined && options["plan"] === undefined) throw new WrongCall("Give --key to take replies to your questions, or --plan to take comments.");
      const session = sessionFrom(options);
      const seconds = waitFrom(options["wait"]);
      const plan = options["plan"] === undefined ? null : readPlanName(options["plan"]);
      const checkout = plan === null ? null : findCheckout(home, folderOf(options));
      const readCopy = plan === null || checkout === null ? null : planReader(checkout, plan);
      return (open) => {
        const own = session(open);
        const look = () => {
          const sources = plan === null || checkout === null ? [] : open.inbox.sourcesOfComments(checkout.projectId, plan);
          return open.inbox.take(own, sources.length === 0 ? null : readCopy?.(sources) ?? null);
        };
        return take(open, own, { look, seconds, mayCome: () => plan !== null || open.inbox.hasOpenQuestion(own) });
      };
    },
  },
  finish: {
    takes: ["key", "id", "result"],
    prepare: (options, home) => {
      const [key, id] = [needed(options, "key"), needed(options, "id")];
      const result = readResult(needed(options, "result"), cleanerOf(options, home));
      return ({ inbox, folder }) => done("finished", { id: inbox.finish(resumeSession(inbox, folder, key), id, result).id });
    },
  },
  withdraw: {
    takes: ["key", "id", "revision", "answered-in-chat"],
    prepare: (options) => {
      const [key, question] = [needed(options, "key"), needed(options, "id")];
      const revisionExpected = readExpectedRevision(options["revision"]);
      const because = options["answered-in-chat"] === undefined ? "withdrawn" : "answered-in-chat";
      return ({ inbox, folder }) => {
        const { id, revision } = inbox.withdraw(resumeSession(inbox, folder, key), question, because, revisionExpected);
        return done("withdrawn", { question: { id, revision } });
      };
    },
  },
  handoff: {
    takes: ["key", "id", "revision", "to", "cancel"],
    prepare: options => {
      const key = needed(options, "key");
      const id = needed(options, "id");
      const revision = readExpectedRevision(needed(options, "revision"));
      const cancel = options["cancel"] !== undefined;
      const target = z.uuid().safeParse(options["to"]);
      if (revision === undefined || (cancel ? options["to"] !== undefined : !target.success)) {
        throw new WrongCall("Give the exact revision and either --to with a machine relationship or --cancel.");
      }
      return ({ inbox, folder }) => {
        const handoff = inbox.handoff(resumeSession(inbox, folder, key), id, revision, target.data ?? null);
        return cancel ? done("cancellation-requested", { id, revision }) : done("handoff-requested", { handoff });
      };
    },
  },
  acknowledge: {
    takes: ["key", "id", "revision", "event"],
    prepare: options => {
      const key = needed(options, "key");
      const id = needed(options, "id");
      const revision = readExpectedRevision(needed(options, "revision"));
      const event = needed(options, "event");
      if (revision === undefined || (event !== "picked-up" && event !== "resumed")) throw new WrongCall("Give picked-up or resumed and the exact revision.");
      return ({ inbox, folder }) => {
        inbox.acknowledgeAction(resumeSession(inbox, folder, key), id, revision, event);
        return done("acknowledged", { id, revision, event });
      };
    },
  },
};

/** `upshot inbox`: how an agent in any host asks the person something, and reads what they reply or comment. */
export const inboxCommand: Command = ([name = "", ...args], { home }) => {
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  return command === undefined ? null : run(command, args, home);
};

async function run({ takes, prepare }: Description, args: readonly string[], home: string): Promise<CommandResult> {
  try {
    const work = await prepare(readOptions(args, takes), home);
    const folder = openPrivateFolder(home, { create: true });
    const database = openDatabase(folder.path);
    try {
      const inbox = new Inbox(database, Date.now);
      // The server does the same while it runs. Without it, the commands keep the records right.
      inbox.forgetProjects((id) => isRegistered(home, id));
      inbox.prune(() => true);
      forgetOldSessions(inbox, folder);
      return await work({ inbox, database, folder });
    } finally {
      database.close();
    }
  } catch (error) {
    return refused(error);
  }
}

interface Look {
  look: () => Taken;
  seconds: number;
  /** Whether there is still something to wait for. */
  mayCome: () => boolean;
}

/** Looks now, and then after each change to the inbox until the time is over. It asks nothing of the server. */
async function take({ database }: Open, { file }: KeptSession, { look, seconds, mayCome }: Look): Promise<CommandResult> {
  let wake: () => void = () => undefined;
  const stopWatching = database.watch("inbox", () => { wake(); });
  const { promise: over, resolve: end } = Promise.withResolvers<boolean>();
  const limit = setTimeout(() => { end(true); }, seconds * 1000);
  try {
    for (;;) {
      const { promise: changed, resolve: change } = Promise.withResolvers<boolean>();
      wake = () => { change(false); };
      const found = look();
      if (found.replies.length + found.comments.length + found.dismissed.length > 0) return taken(file, found);
      if (!mayCome()) return nothingWaiting(file, "Nothing is waiting, and no question of this session is open in the dashboard.");
      if (seconds === 0 || await Promise.race([changed, over])) return nothingWaiting(file, "Nothing is waiting yet. The person may still reply or comment.");
    }
  } finally {
    clearTimeout(limit);
    stopWatching();
  }
}

function readOptions(args: readonly string[], takes: readonly string[]): Options {
  try {
    const options = Object.fromEntries([...takes, "folder"].map((name) => [name, { type: name === "answered-in-chat" || name === "cancel" ? "boolean" as const : "string" as const }]));
    const { values } = parseArgs({ args: [...args], options, strict: true, allowPositionals: false });
    return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, String(value)]));
  } catch {
    // The parser's own message quotes what it was given.
    throw new WrongCall("This command does not take one of these options, or an option has no value.");
  }
}

function needed(options: Options, name: string): string {
  const value = options[name];
  if (value === undefined) throw new WrongCall(`--${name} is missing.`);
  return value;
}

/** The session that --key names, or a new one for --provider. */
function sessionFrom(options: Options): (open: Open) => KeptSession {
  const { key, provider: named } = options;
  if (key !== undefined) return ({ inbox, folder }) => resumeSession(inbox, folder, key);
  const { data: provider } = providerSchema.safeParse(named);
  if (provider === undefined) throw new WrongCall(`A new session needs --provider with one of ${providerSchema.options.join(", ")}.`);
  return ({ inbox, folder }) => startSession(inbox, folder, provider);
}

function waitFrom(value = "0"): number {
  const seconds = /^\d{1,3}$/.test(value) ? Number(value) : Number.NaN;
  if (!(seconds <= LONGEST_WAIT)) throw new WrongCall(`--wait takes a number of seconds, at most ${String(LONGEST_WAIT)}.`);
  return seconds;
}

function folderOf(options: Options): string {
  return resolve(options["folder"] ?? ".");
}

function cleanerOf(options: Options, home: string): (text: string) => string {
  return pathCleaner([home, folderOf(options)]);
}

async function readInput(file: string): Promise<string> {
  let input = "";
  try {
    if (file === "-") for await (const part of process.stdin.setEncoding("utf8")) input += String(part);
    else input = await readFile(file, "utf8");
  } catch {
    throw new WrongCall("The file that --input names cannot be read.");
  }
  if (Buffer.byteLength(input) > LONGEST_INPUT) throw new WrongCall("The input is longer than 64 KB.");
  return input;
}
