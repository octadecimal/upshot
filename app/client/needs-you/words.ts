import type { Question } from "../../shared/inbox.ts";
import type { ProjectSection } from "../../shared/project.ts";

const AGENTS = ["claude", "codex", "antigravity"];

/** Whether the agent that asked is running, as far as reports tell. Without a current report nobody knows. */
export type Presence = "running" | "idle" | "unknown";

export function agentPresence({ sliceRef, provider }: Question, project: ProjectSection | undefined): Presence {
  if (sliceRef === null || project?.state !== "available") return "unknown";
  const tasks = project.tasks.filter((task) => task.sliceRef === sliceRef && isOf(task.harness, provider));
  if (tasks.some(({ active, evidence }) => active && evidence === "current")) return "running";
  return tasks.length > 0 && tasks.every(({ active }) => !active) ? "idle" : "unknown";
}

/** A harness is a name that an agent chose, such as `claude-code`. One that names no known agent may be anybody's. */
function isOf(harness: string | null, provider: Question["provider"]): boolean {
  const named = AGENTS.find((agent) => harness?.toLowerCase().startsWith(agent));
  return named === undefined || named === provider;
}

/** Questions first, then those that changed. In each, an agent that may be waiting comes before an idle one, and the oldest first. */
export function inOrder(questions: readonly Question[], projects: readonly ProjectSection[]): Question[] {
  const rank = (question: Question) => (question.previous === null ? 0 : 2) + (agentPresence(question, projects.find(({ id }) => id === question.projectId)) === "idle" ? 1 : 0);
  return questions.toSorted((a, b) => rank(a) - rank(b) || Date.parse(askedAt(a)) - Date.parse(askedAt(b)));
}

/** When the question got the words that it has now. */
export function askedAt({ previous, askedAt: first }: Question): string {
  return previous?.changedAt ?? first;
}

/** The text in three parts: what was there before, what is new, and what was there before again. */
export function changedWords(before: string, after: string): [start: string, changed: string, end: string] {
  const [old, now] = [before, after].map((text) => text.match(/[\p{L}\p{N}]+|\s+|./gsu) ?? []);
  if (old === undefined || now === undefined) return ["", after, ""];
  const shorter = Math.min(old.length, now.length);
  let start = 0;
  while (start < shorter && old[start] === now[start]) start += 1;
  let end = 0;
  while (end < shorter - start && old.at(-1 - end) === now.at(-1 - end)) end += 1;
  return [now.slice(0, start).join(""), now.slice(start, now.length - end).join(""), now.slice(now.length - end).join("")];
}
