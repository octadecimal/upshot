import type { z } from "zod";

import type { AvailableProject, Task } from "../project.ts";
import type { providerSchema } from "../values.ts";

export type Provider = z.infer<typeof providerSchema>;
export type TimelineProject = Omit<AvailableProject, "tasks"> & { tasks: Task[] };

/** A stretch of time. What still goes on ends at `Infinity`, so that nothing changes while time passes. */
export interface Span {
  from: number;
  to: number;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function timeOf(text: string | null | undefined): number | null {
  return text === null || text === undefined ? null : Date.parse(text);
}

export function isSession(task: Pick<Task, "role">): boolean {
  return task.role === "Session";
}

/** Whether the task runs now, as far as anyone can verify. */
export function isRunning(task: Pick<Task, "active" | "evidence" | "state">): boolean {
  return task.state === "started" && task.active && task.evidence === "current";
}

/**
 * When the task worked. One that did not say when it ended is known up to its last report, and
 * one that nothing verifies is not known to have worked at all.
 */
export function spanOf(task: Task): Span | null {
  if (task.state === "reserved" || task.state === "pending") return null;
  const from = timeOf(task.startedAt);
  if (from === null) return null;
  const open = isRunning(task) ? Infinity : task.evidence === "unverified" ? null : timeOf(task.reportedAt);
  const to = timeOf(task.endedAt) ?? open;
  return to === null || to < from ? null : { from, to };
}

/** One attempt contributes at most one concurrent worker, even through a live handoff. */
export function workSpansOf(task: Task): Span[] {
  const live = spanOf(task);
  if (!task.recorded) return live ? [live] : [];
  return uniteSpans([...task.recorded.work, ...(live ? [live] : [])]);
}

export function uniteSpans(spans: readonly Span[]): Span[] {
  const joined: Span[] = [];
  for (const span of spans.toSorted((a, b) => a.from - b.from)) {
    const last = joined.at(-1);
    if (last && span.from <= last.to) last.to = Math.max(last.to, span.to);
    else joined.push({ ...span });
  }
  return joined;
}

/** The part of a span before `end`, or nothing when it starts later. */
export function before(span: Span, end: number): Span | null {
  return span.from >= end ? null : { from: span.from, to: Math.min(span.to, end) };
}

/** The task that said something last. One that does not say when comes after every other. */
export function lastNote(tasks: readonly Task[]): Task | null {
  const said = tasks.filter(({ note }) => note !== null);
  const when = ({ noteAt }: Task) => timeOf(noteAt) ?? -Infinity;
  return said.reduce<Task | null>((last, task) => last === null || when(task) > when(last) ? task : last, null);
}

const PROVIDERS: readonly (readonly [Provider, RegExp])[] = [
  ["codex", /\b(?:codex|openai|chatgpt|astra|terra|luna|sol)\b|gpt[-_ ]?\d/i],
  ["claude", /\b(?:claude|anthropic|opus|sonnet|haiku|fable)\b/i],
  ["antigravity", /\b(?:antigravity|gemini|google|neon|hydrogen|carbon)\b/i],
];

/** Whose agent did the work, from the first of these fields that names one. */
export function providerOf({ poolIds, harness, subscription, model, source }: Pick<Task, "poolIds" | "harness" | "subscription" | "model" | "source">): Provider {
  for (const text of [...poolIds, harness, subscription, model, source]) {
    const found = PROVIDERS.find(([, pattern]) => text !== null && pattern.test(text));
    if (found !== undefined) return found[0];
  }
  return "other";
}

/** A model's name for people: `anthropic:claude-opus-5-5-20260501` becomes `Claude Opus 5.5`. */
export function modelName(raw: string): string {
  const name = raw.trim().replace(/^(?:openai|anthropic|google|codex|claude|antigravity):/i, "");
  if (!/[-_]/.test(name)) return name === name.toLowerCase() ? capitalized(name) : name;
  return name
    .replace(/[-_]\d{8}$/, "")
    .replace(/(?<=\b\d+)[-_](?=\d+(?:[-_]|$))/g, ".")
    .replace(/^gpt[-_](?=\d)/i, "GPT:")
    .split(/[-_]+/)
    .map(capitalized)
    .join(" ")
    .replace(/^GPT:/, "GPT-");
}

function capitalized(word: string): string {
  return word === "gpt" ? "GPT" : word.charAt(0).toUpperCase() + word.slice(1);
}
