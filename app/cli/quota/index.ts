import { parseArgs } from "node:util";

import { z } from "zod";

import { openDatabase } from "../../server/database/index.ts";
import { noLog } from "../../server/log/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { Quota } from "../../server/quota/index.ts";
import { describeReaderProblem, READER_PROVIDERS, type ReaderProvider, readerProviderSchema, type ReaderSettings, scopeSchema } from "../../shared/quota.ts";
import { type Command, type CommandResult, failed, succeeded } from "../command/index.ts";

const SECOND = 1000;
const USAGE = `Usage: upshot quota status
       upshot quota enable <codex|claude|antigravity> [--scope <name>] [--credits <on|off>]
       upshot quota disable <codex|claude|antigravity>
       upshot quota read [--max-age <seconds>] [--route <provider>:<model>]...

\`upshot dashboard next quota\` takes the same words. \`--credits\` is for Claude only. \`--max-age\` is at most 3600, and 600
without it. \`read\` prints JSON for the routing selector.`;
const NAMES: Readonly<Record<ReaderProvider, string>> = { codex: "Codex", claude: "Claude", antigravity: "Antigravity" };
const WINDOWS: Readonly<Record<string, string>> = { five_hour: "session", "300 min": "session", seven_day: "week", "10080 min": "week", weekly: "week" };
const CREDITS_QUESTION = `Does your account spend usage credits once a limit is reached? Claude Code does not tell Upshot. Until you say it, a used-up
limit holds work because its cost is unknown. Your answer counts for 30 days:
  upshot quota enable claude --credits off
  upshot quota enable claude --credits on`;

const none = z.object({});
const providerOnly = z.tuple([readerProviderSchema]);
const enableSchema = z.strictObject({ scope: scopeSchema.optional(), credits: z.enum(["on", "off"]).optional() });
const routeSchema = z.string().regex(/^[a-z]+:\S+$/).transform((text) => ({ provider: text.slice(0, text.indexOf(":")), model: text.slice(text.indexOf(":") + 1) }))
  .pipe(z.object({ provider: readerProviderSchema, model: z.string() }));
const readSchema = z.strictObject({ "max-age": z.string().regex(/^\d{1,4}$/).transform(Number).pipe(z.number().max(3600)).default(600), route: z.array(routeSchema).default([]) });

/** `upshot quota` and `upshot dashboard next quota`. */
export const quotaCommand: Command = async (args, { home }) => {
  const [word, positionals, values] = split(args);
  switch (word) {
    case undefined:
    case "status":
      return isValid(none.strict(), values) && positionals.length === 0 ? withQuota(home, false, status) : failed(USAGE, 2);
    case "enable": {
      const { data: [provider] = [] } = providerOnly.safeParse(positionals);
      const { data: options } = enableSchema.safeParse(values);
      if (provider === undefined || options === undefined || (options.credits !== undefined && provider !== "claude")) return failed(USAGE, 2);
      return withQuota(home, true, (quota) => enable(quota, provider, options));
    }
    case "disable": {
      const { data: [provider] = [] } = providerOnly.safeParse(positionals);
      if (provider === undefined || !isValid(none.strict(), values)) return failed(USAGE, 2);
      return withQuota(home, true, (quota) => {
        quota.disable(provider);
        return succeeded(`${NAMES[provider]}'s quota is no longer read, and its last reading is gone.`);
      });
    }
    case "read": {
      const { data: options } = readSchema.safeParse(values);
      return options === undefined || positionals.length > 0 ? failed(USAGE, 2) : withQuota(home, false, (quota) => read(quota, options));
    }
    default: return failed(USAGE, 2);
  }
};

/** The first word, the other words, and the options. An option that no command has makes the options invalid. */
function split(args: readonly string[]): [word: string | undefined, positionals: string[], values: object | null] {
  try {
    const { values, positionals: [word, ...others] } = parseArgs({
      args: [...args], allowPositionals: true,
      options: { scope: { type: "string" }, credits: { type: "string" }, "max-age": { type: "string" }, route: { type: "string", multiple: true } },
    });
    return [word, others, { ...values }];
  } catch {
    return ["", [], null];
  }
}

function isValid(schema: z.ZodType, value: unknown): boolean {
  return schema.safeParse(value).success;
}

/** Opens the app's data for one command. Looking at it creates nothing. */
async function withQuota(home: string, create: boolean, work: (quota: Quota) => CommandResult | Promise<CommandResult>): Promise<CommandResult> {
  const folder = openPrivateFolder(home, { create });
  const database = folder === null ? null : openDatabase(folder.path);
  try {
    return await work(new Quota({ database, home, env: process.env, now: Date.now, log: noLog }));
  } finally {
    database?.close();
  }
}

async function enable(quota: Quota, provider: ReaderProvider, { scope, credits }: z.infer<typeof enableSchema>): Promise<CommandResult> {
  const chosen = quota.enable({ provider, ...(scope === undefined ? {} : { scope }), ...(credits === undefined ? {} : { canSpendCredits: credits === "on" }) });
  if ("choices" in chosen) {
    return failed(`Readings of several ${NAMES[provider]} subscriptions are stored: ${chosen.choices.join(", ")}.\nSay which one this PC is signed in to with --scope <name>.`);
  }
  await quota.readNow(provider, 0);
  const reader = readerOf(quota, provider);
  const about = describe(quota, reader);
  if (reader.state !== "on") return failed(about);
  const isAsked = provider === "claude" && (reader.credits === null || whyNotCounted(reader.credits) !== null);
  return succeeded(isAsked ? `${about}\n\n${CREDITS_QUESTION}` : about);
}

function status(quota: Quota): CommandResult {
  const { readers } = quota.settings();
  const hint = "Turn one on with `upshot dashboard next quota enable <provider>`. Upshot then asks that provider's own program for its limits.";
  return succeeded([...readers.map((reader) => describe(quota, reader)), ...(readers.some(({ state }) => state === "on") ? [] : [hint])].join("\n"));
}

type Reader = ReaderSettings["readers"][number];

function readerOf(quota: Quota, provider: ReaderProvider): Reader {
  const reader = quota.settings().readers.find((one) => one.provider === provider);
  if (reader === undefined) throw new Error(`There is no reader for ${provider}.`);
  return reader;
}

function describe(quota: Quota, reader: Reader): string {
  const { provider, state, scope, problem, readAt, credits } = reader;
  const { pools, observations } = quota.evidence();
  const lines = state === "off" ? [] : pools.filter(({ id }) => id.split(":")[1] === scope && ownerOf(id) === provider).map(({ id, name, windows }) => {
    const left = windows.map((window) => {
      const remaining = observations.find((one) => one.poolId === id && one.window === window)?.remaining;
      return `${WINDOWS[window] ?? window} ${remaining === undefined ? "unknown" : `${String(Math.round(remaining))}% left`}`;
    });
    return `${name ?? id}: ${left.join(", ")}`;
  });
  if (credits !== null && state !== "off") lines.push(describeCredits(provider, credits));
  const reason = problem === null ? [] : [describeReaderProblem({ ...reader, problem })];
  const on = `on, for the subscription \`${scope ?? ""}\`. ${readAt === null ? "Nothing was read yet." : `Last read ${ago(readAt)}.`}`;
  const title = `${NAMES[provider]}: ${state === "on" ? on : state === "off" ? "off" : "turned itself off."}`;
  return [title, ...[...reason, ...lines].map((line) => `  ${line}`)].join("\n");
}

function describeCredits(provider: ReaderProvider, { canSpend, at, until }: NonNullable<Reader["credits"]>): string {
  const source = provider === "claude" ? `as you said on ${at.slice(0, 10)}` : "as its settings say";
  const reason = whyNotCounted({ at, until });
  return `Credits: ${canSpend ? "on" : "off"}, ${source}${reason === null ? "" : `, which ${reason}`}`;
}

function whyNotCounted({ at, until }: Pick<NonNullable<Reader["credits"]>, "at" | "until">): string | null {
  if (Date.parse(until) <= Date.now()) return "is too long ago to count";
  return Date.parse(at) > Date.now() ? "this PC's clock has not reached, so it does not count" : null;
}

/** Which provider's reader a pool belongs to, by the start of its ID. */
function ownerOf(id: string): ReaderProvider | null {
  if (id.startsWith("codex-chatgpt:")) return "codex";
  if (id.startsWith("claude-subscription:")) return "claude";
  return id.startsWith("antigravity:") ? "antigravity" : null;
}

function ago(time: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(time)) / (60 * SECOND)));
  return minutes === 0 ? "just now" : `${String(minutes)} min ago`;
}

async function read(quota: Quota, { "max-age": maxAge, route: routes }: z.infer<typeof readSchema>): Promise<CommandResult> {
  await Promise.all(READER_PROVIDERS.map((provider) => quota.readNow(provider, maxAge * SECOND)));
  const evidence = quota.evidence();
  return succeeded(JSON.stringify({
    version: 1, ...evidence, routes: routes.map((route) => quota.route(route, evidence)),
    readers: quota.settings().readers.map(({ provider, state, problem, needs, readAt }) => ({ provider, state, problem, needs, readAt })),
  }, null, 2));
}
