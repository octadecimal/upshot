import { buildableSlice, type HubSection } from "../../shared/hub.ts";
import { buildSentence, type ChoiceKind, type HubStart, type HubThreads, LONGEST_TEXT, type StartKind, startKindSchema } from "../../shared/hub-threads.ts";
import { UNREAD_WORDS } from "./threads-words.ts";

export const KIND_WORDS: Readonly<Record<StartKind, string>> = { idea: "Idea", fix: "Fix", question: "Question", build: "Build" };

/** The kind of a start, or null for one that this version does not know. */
export function kindOf(kind: string): StartKind | null {
  return startKindSchema.safeParse(kind).data ?? null;
}

/** What a text most likely is, from its words. The person can choose another. */
export function guessKind(text: string): ChoiceKind {
  const words = text.trim();
  if (/\?|^(?:why|how|what|where|when|does|is|can)\b/i.test(words)) return "question";
  return /bug|fail|broken|crash|fix|error|wrong|flaky|stuck/i.test(words) ? "fix" : "idea";
}

/**
 * What the box asks for. It is a build request only while its text is exactly the sentence that "Build this slice" wrote. After any
 * edit it is an ordinary message of the kind that the person chose, or that the page guesses.
 */
export function kindOfBox({ text, chosen, request }: { text: string; chosen: ChoiceKind | null; request: string | null }): StartKind {
  return request !== null && text === buildSentence(request) ? "build" : chosen ?? guessKind(text);
}

/** Why Enter would start nothing, or null when it can. A fix or a build never uses the project folder instead of a worktree. */
export function blockedWords(text: string, kind: StartKind, hub: HubSection, request: string | null = null): string | null {
  if (text.length > LONGEST_TEXT) {
    return `This is ${text.length.toLocaleString("en-US")} characters long, and the Hub sends at most ${LONGEST_TEXT.toLocaleString("en-US")}. Shorten it to start a thread.`;
  }
  if (kind !== "fix" && kind !== "build") return null;
  const what = kind === "fix" ? "A fix" : "A build";
  if (hub.status !== "available") {
    return hub.reason === "no-default-branch"
      ? `${what} can't start here. It needs its own worktree, and this project has no verified default branch to start it from.`
      : `${what} can't start now. It needs its own worktree, and the Hub could not read the default branch to start it from.`;
  }
  if (kind === "fix" || request === null || buildableSlice(hub, request) !== null) return null;
  return `The Hub no longer shows ${request} as proposed or authorized, so this request can't be sent with a code. Change the text to send it as an ordinary message.`;
}

/**
 * What the Hub knows that can keep a build from starting work on a slice. The build decides by its own rules, so this never says
 * that work will start.
 */
export function buildCaution(hub: HubSection, request: string): string {
  const slice = hub.status === "available" ? buildableSlice(hub, request) : null;
  const facts = slice === null ? [] : [
    ...slice.state === "proposed" ? ["is only proposed"] : [],
    ...slice.gates === null ? [] : ["has a gate"],
    ...slice.dependsOn.some(({ resolved }) => !resolved) ? ["waits for another slice"] : [],
  ];
  const known = facts.length === 0 ? "" : `${request} ${facts.length === 3 ? `${facts[0] ?? ""}, ${facts[1] ?? ""} and ${facts[2] ?? ""}` : facts.join(" and ")}. `;
  return `${known}The build checks by its own rules whether it may work on this slice, so this does not promise that work starts.`;
}

/** What the line under the box says once the sentence of "Build this slice" was changed. */
export function editedWords(request: string): string {
  return `This is no longer the exact request to build ${request}, so it goes as an ordinary message, without a code.`;
}

/** Whether a key press in the box sends. `held` is Enter that is still down from before, which does nothing. */
export function enterMeans(event: Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey" | "repeat" | "isComposing">): "send" | "held" | "other" {
  if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return "other";
  return event.repeat ? "held" : "send";
}

export const NOT_SENT = "This was not sent, and nothing started. Your text is still here, so you can try again.";
export const OFF = "T3 actions are off, so nothing started. Your text is still here.";
export const LOST = "Your PC did not say whether this started, so a thread may be running. Look for it in T3 Code before you send this again.";
export const ASKING = "Your PC did not answer. Checking whether it got your text…";

export function earlierWords(title: string): string {
  return `An earlier press had arrived after all, and that text was used: “${title}”. What is here now was not sent.`;
}

export const START_WORDS: Readonly<Record<HubStart["state"], string>> = {
  starting: "starting…", "not-started": "not started", started: "started", unclear: "may have started",
};

/** Why a start has no thread, or why the Hub does not know. `isUnlisted` is set once a list from after the start lacks its thread. */
export function startNote({ state, reason }: Pick<HubStart, "state" | "reason">, isKept: boolean, isUnlisted = false): string | null {
  switch (state) {
    case "starting": return null;
    case "started": return !isUnlisted ? null : "The Hub started this thread. T3 Code does not list it for this project now.";
    case "unclear": return "T3 Code didn't confirm the start. The thread may be running, so the Hub won't start it again by itself.";
    case "not-started": return `${notStarted(reason)} ${isKept ? "Your text is kept in this page." : "This page has only its title, not the whole text."}`;
  }
}

function notStarted(reason: HubStart["reason"]): string {
  switch (reason) {
    case "closed": return "T3 Code isn't running, so nothing started.";
    case "unsupported": return `${UNREAD_WORDS.unsupported} Nothing started.`;
    case "unreadable": return "T3 Code gave no list for this project, so nothing started. This repository may not be a project there, or T3 Code may be slow.";
    case "off": return "T3 actions were turned off first, so nothing started.";
    case "stopped": return "The dashboard's server stopped first, so nothing started.";
    case "failed": return "T3 Code's command could not be run, so nothing started.";
    case "no-code": return "The Hub could not give this request its code just before the start, so nothing started. The slice may have changed, so look at its plan.";
    case null: return "Nothing started.";
  }
}

/**
 * The starts that need a row of their own. A thread that T3 lists has its own row, or is among those that the Hub counts without
 * showing them. Without a list nothing is known about the started ones.
 */
export function ownStarts(starts: readonly HubStart[], list: HubThreads | null): HubStart[] {
  const listed = new Set(list?.state === "read" ? [...list.moreStarts ?? [], ...list.threads.flatMap(({ start }) => start === undefined ? [] : [start.press])] : []);
  return starts.filter(({ state, press }) => state !== "started" || (list?.state === "read" && !listed.has(press)));
}
