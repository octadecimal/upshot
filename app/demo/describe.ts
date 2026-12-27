import type { SliceReport, Task } from "../shared/project.ts";

/** Minutes after the demo's clock. Everything that happened has a negative one. */
export type Minutes = number;
export type Provider = "claude" | "codex" | "antigravity";

export interface DemoTask {
  model: string;
  provider: Provider;
  role: Task["role"];
  from: Minutes;
  /** 0 while it runs. */
  to: Minutes;
  title?: string;
  /** Its last checkpoint. Without one, a running task reported a minute ago. */
  said?: readonly [at: Minutes, note: string];
  /** It has been silent for much longer than usual. */
  quiet?: boolean;
  rationale?: string;
}

export interface DemoSlice {
  id?: string;
  title: string;
  state: "merged" | "active" | "authorized" | "proposed";
  /** When work on it began, and when it merged. */
  from?: Minutes;
  to?: Minutes;
  pr?: number;
  tasks?: readonly DemoTask[];
  reports?: readonly [Minutes, SliceReport["state"]][];
  dependsOn?: readonly (number | string)[];
  merge?: "on green" | "after testing";
  text?: string;
  done?: readonly string[];
}

export interface DemoPlan {
  /** The name of its file, without `.md`. */
  name: string;
  title: string;
  state: "active" | "proposed";
  /** The area of its header. */
  area?: string;
  /** The Markdown between the status and the slices. */
  body: string;
  slices: readonly DemoSlice[];
}

export function task(model: string, provider: Provider, role: Task["role"], from: Minutes, to: Minutes = 0, more: Partial<DemoTask> = {}): DemoTask {
  return { model, provider, role, from, to, ...more };
}

/** A slice that one implementation and one review finished. */
export function merged(title: string, pr: number, to: Minutes, length = 70): DemoSlice {
  return { title, state: "merged", pr, from: to - length, to, tasks: [task("Sol", "codex", "Implementation", to - length, to - 22)] };
}

/** A plan's file, in the format that Upshot writes. */
export function planText({ title, state, area, body, slices }: DemoPlan): string {
  return [`# ${title}`, `**Status:** ${state}${area === undefined ? "" : `\n**Area:** ${area}`}`, body.trim(), "## Slices", ...slices.flatMap(sliceText)].join("\n\n") + "\n";
}

function sliceText(slice: DemoSlice, index: number): string[] {
  const { title, merge, dependsOn = [], text = `${title}.`, done = [] } = slice;
  const fields = [
    `- **Status:** ${statusOf(slice)}`,
    ...(merge === undefined ? [] : [`- **Merge:** ${merge}`]),
    ...(dependsOn.length === 0 ? [] : [`- **Depends on:** ${dependsOn.map((id) => typeof id === "string" && id.includes("/") ? id : `Slice ${String(id)}`).join(", ")}`]),
  ];
  return [
    `### Slice ${slice.id ?? String(index + 1)}: ${title}`, fields.join("\n"), text,
    ...(done.length === 0 ? [] : ["#### Done when", done.map((item) => `- ${item}`).join("\n")]),
  ];
}

function statusOf({ state, pr = 0 }: DemoSlice): string {
  return { merged: `merged in #${String(pr)}`, active: "in progress", authorized: "authorized on Dec 17, 2026", proposed: "proposed" }[state];
}

/** With areas, each plan's row is under its area's heading, and one without an area is under the last. */
export function indexText(plans: readonly DemoPlan[], projects: readonly { name: string; folder?: string | undefined }[] = []): string {
  const table = (rows: readonly DemoPlan[]) => ["| Plan | Read it when working on |", "| --- | --- |", ...rows.map(({ name, title }) => `| [${title}](plans/${name}.md) | ${title} |`)].join("\n");
  if (projects.length === 0) return ["# Plans", table(plans)].join("\n\n") + "\n";
  const names = projects.map(({ name }) => name);
  return [
    "# Plans",
    "## Areas", names.map((name) => `- ${name}`).join("\n"),
    ...names.flatMap((name) => [`## ${name}`, table(plans.filter(({ area }) => (area ?? names.at(-1)) === name))]),
    "## Projects", projects.map(({ name, folder }) => folder === undefined ? `- **${name}**` : `- **${name}:** \`${folder}\``).join("\n"),
  ].join("\n\n") + "\n";
}