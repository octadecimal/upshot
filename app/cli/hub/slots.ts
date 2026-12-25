// The words of `upshot hub limit` and `upshot hub slot`. Each answer says what to do next, because a build's
// coordinator reads the answer and not a page.
import { parseArgs } from "node:util";

import { z } from "zod";

import { openRegistry } from "../../server/library/index.ts";
import {
  MOST_SLOTS, projectLabel, readSlots, releaseSlot, setLimit, sliceSchema, type Slot, SLOT_MS, type Slots, takeSlot, threadSchema, type Wait,
} from "../../server/slots/index.ts";
import { type CommandResult, failed, succeeded } from "../command/index.ts";

export const SLOT_USAGE = [
  "       upshot hub limit [n]",
  "       upshot hub slot take <plan>/<id> --run <id> [--thread <id>]",
  "       upshot hub slot release <plan>/<id> --run <id>",
].join("\n");
const RUN = "--run is the build's run UUID. A build without one makes one and keeps it.";

const minute = (at: number) => `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
const projectOf = ({ project }: { project: string | null }) => project ?? "an unregistered project";
const slotLine = (slot: Slot) => `  ${slot.slice} of ${projectOf(slot)}, since ${minute(slot.since)}, last refreshed ${minute(slot.seen)}, run ${slot.run}`;
const count = ({ held, limit }: Slots) => `${String(held.length)} of ${String(limit)} taken on this computer`;
const endedLine = (slot: Slot) =>
  `The slot of ${slot.slice} (${projectOf(slot)}, run ${slot.run}) ended at ${minute(slot.seen + SLOT_MS)}, because nobody refreshed it for four hours. If that slice still works, one more slice runs than this count says.`;

/** The builds that wait, each once with every slice that it waits for. */
const builds = (waits: readonly Wait[]) => [...Map.groupBy(waits, (wait) => wait.run).values()];

function toldLines({ held, limit, waits }: Slots, run: string | null): string[] {
  if (waits.length === 0) return ["No build waits for a slot."];
  const free = held.length < limit;
  return [
    free ? "These builds wait. Tell each one now that a slot is free, where this host can send to its thread:"
      : "These builds wait. No slot is free yet, so send them nothing:",
    ...builds(waits).map((own) => {
      const [first] = own;
      if (first === undefined) return "";
      const slices = own.map((wait) => wait.slice).join(", ");
      const asked = `asked ${minute(Math.max(...own.map((wait) => wait.asked)))}`;
      if (first.run === run) return `  this build, for ${slices}, ${asked}${free ? ". Take the slot yourself" : ""}`;
      const where = first.thread === null ? "It gave no thread, and asks again on its next turn"
        : `Thread ${first.thread}: "A slot is free. Run upshot hub slot take ${first.slice} --run ${first.run} --thread ${first.thread}"`;
      return `  ${projectOf(first)}, for ${slices}, ${asked}. ${where}`;
    }),
  ];
}

/** The lines that `hub status` adds. */
export function slotStatusLines(slots: Slots): string[] {
  return [
    `Slots: ${count(slots)}.`,
    ...slots.held.map(slotLine),
    ...slots.ended.map((slot) => `  ${endedLine(slot)}`),
    ...builds(slots.waits).map((own) => `  waiting: ${own[0] === undefined ? "" : projectOf(own[0])}, for ${own.map((wait) => wait.slice).join(", ")}, asked ${minute(Math.max(...own.map((wait) => wait.asked)))}`),
  ];
}

/** The project that holds this folder, by its registered name. What cannot be found is any other project. */
function projectAt(home: string, root: string): string | null {
  try {
    const { project } = openRegistry(home).resolve(root);
    return project === null ? null : projectLabel(project.name);
  } catch {
    return null;
  }
}

export async function runSlotCommand(args: readonly string[], home: string, root = process.cwd(), clock: () => number = Date.now): Promise<CommandResult> {
  try {
    return args[0] === "limit" ? await limitCommand(args.slice(1), home, clock) : await slotCommand(args.slice(1), home, root, clock);
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error), 2);
  }
}

const usage = (why: string) => failed(`${why}\nUsage:\n${SLOT_USAGE}`, 2);

async function limitCommand(args: readonly string[], home: string, clock: () => number): Promise<CommandResult> {
  const [given] = args;
  if (given === undefined) {
    const slots = readSlots(home, clock());
    return succeeded([
      `At most ${String(slots.limit)} slices run at once on this computer, for all its projects together. Change it with upshot hub limit <n>.`,
      `${count(slots)}.`,
      ...slots.ended.map(endedLine),
    ].join("\n"));
  }
  const limit = z.string().regex(/^[1-9]\d?$/).transform(Number).pipe(z.int().max(MOST_SLOTS)).safeParse(given).data;
  if (limit === undefined || args.length > 1) return usage(`The limit is a whole number from 1 to ${String(MOST_SLOTS)}.`);
  const { slots } = await setLimit(home, limit, clock);
  return succeeded([
    `At most ${String(limit)} slices now run at once on this computer, for all its projects together. Other computers have a limit of their own.`,
    `${count(slots)}.${slots.held.length > limit ? " Nothing that runs is stopped. No new slot is given until fewer than the limit are taken." : ""}`,
    ...slots.ended.map(endedLine),
    ...(slots.waits.length === 0 ? [] : toldLines(slots, null)),
  ].join("\n"));
}

async function slotCommand(args: readonly string[], home: string, root: string, clock: () => number): Promise<CommandResult> {
  const [verb, ...rest] = args;
  if (verb !== "take" && verb !== "release") return usage("Say take or release.");
  let parsed;
  try {
    parsed = parseArgs({ args: [...rest], options: { run: { type: "string" }, thread: { type: "string" } }, allowPositionals: true });
  } catch (error) {
    return usage(error instanceof Error ? error.message : String(error));
  }
  const { positionals, values } = parsed;
  const slice = sliceSchema.safeParse(positionals[0]).data;
  if (slice === undefined || positionals.length > 1) return usage("Name one slice as <plan>/<id>.");
  const run = z.uuid().transform((id) => id.toLowerCase()).safeParse(values.run).data;
  if (run === undefined) return usage(RUN);
  if (verb === "release") {
    if (values.thread !== undefined) return usage("release takes no --thread.");
    return released(await releaseSlot(home, { run, slice }, clock), run, slice);
  }
  const thread = threadSchema.optional().safeParse(values.thread);
  if (!thread.success) return usage("--thread is a thread's id, without spaces.");
  return taken(await takeSlot(home, { run, slice, project: projectAt(home, root) }, thread.data ?? null, clock), run, slice);
}

function released({ outcome, slots }: Awaited<ReturnType<typeof releaseSlot>>, run: string, slice: string): CommandResult {
  const said = {
    released: `The slot of ${slice} is given back.`,
    ended: `The slot of ${slice} had ended already, because nobody refreshed it for four hours. It is no longer listed.`,
    none: `Run ${run} holds no slot for ${slice}, so none is given back.`,
  }[outcome];
  return succeeded([
    `${said} ${count(slots)}.`,
    ...(outcome === "none" ? slots.held.map(slotLine) : []),
    ...slots.ended.map(endedLine),
    ...toldLines(slots, run),
  ].join("\n"));
}

function taken({ outcome, ended, slots }: Awaited<ReturnType<typeof takeSlot>>, run: string, slice: string): CommandResult {
  const others = slots.ended.filter((slot) => slot.run !== run || slot.slice !== slice).map(endedLine);
  const over = slots.held.length > slots.limit ? " That is more than the limit, which stops only new slots." : "";
  if (outcome !== "refused") {
    return succeeded([
      `The slot of ${slice} is ${outcome}. ${count(slots)}.${over}`,
      ...(ended === null ? [] : [`Its earlier slot ended at ${minute(ended.seen + SLOT_MS)}, because nobody refreshed it for four hours.`]),
      ...others,
      `${outcome === "taken" ? "Now claim and start the slice, or send it back to work. " : ""}Run this again when you hear from the slice, at least every four hours. When it does not start, its checks are green, or it stops or waits for anything else, run upshot hub slot release ${slice} --run ${run}.`,
    ].join("\n"));
  }
  const own = slots.waits.find((wait) => wait.run === run && wait.slice === slice);
  return {
    code: 1,
    stderr: "",
    stdout: [
      `No slot is free for ${slice}. ${count(slots)}:${over}`,
      ...slots.held.map(slotLine),
      ...others,
      ...(ended === null ? [`This build now waits. Do not claim or start ${slice}, and do not send it back to work.`]
        : [`The slot of ${slice} ended at ${minute(ended.seen + SLOT_MS)}, because nobody refreshed it for four hours. If ${slice} still works, let it go on: one more slice then runs than the limit. If it stopped, do not send it back to work. This build now waits.`]),
      `Every release names this build until ${slice} takes a slot, or until ${minute((own?.asked ?? 0) + SLOT_MS)}.${own?.thread == null ? " It gave no --thread, so no message can reach it." : ""}`,
      "Ask again when a message says that a slot is free, and on your next turn. Do not poll. Go on with work that needs no slot.",
      `If the slice is dropped, run upshot hub slot release ${slice} --run ${run}.`,
    ].join("\n"),
  };
}
