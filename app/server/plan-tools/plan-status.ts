// Format check for docs/plans: each plan's status line, each slice's field list, no slice tables,
// and a planning index with exactly one row per plan file.
//
// Extra slice fields come in through `options.fields`, a map of field name to `{ pattern? }`.
// Each is a list of items, split the way `Depends on` is, and each item must match `pattern` when
// one is given. `Risk` and `Touches` are built in and optional, and a project's own field of either
// name takes its place. A repository declares them in the "Slice fields" section of its planning index:
// `sliceFields` reads that section from the index's text, and the caller passes its `fields` in as
// `options.fields`. This module reads no file.

import { pathPatternSchema } from "../../shared/path-patterns.ts";

export interface PlanDocument { name: string; text: string }
interface ExtraField { pattern?: RegExp }
export interface PlanOptions { fields?: Record<string, ExtraField> }
type SliceState = "proposed" | "authorized" | "in progress" | "merged" | "not kept" | "superseded";
type MergePolicy = "on green" | "after testing";
/** `replacedBy` is the text after `superseded by`, only on a superseded slice. */
interface StateInfo { state: SliceState; authorizedOn: string | null; prs: number[]; replacedBy?: string }
interface SliceFields {
  dependsOn: string[]; gates: string | null; fields: Record<string, string[]>; merge: MergePolicy | null;
  /** Absent means unknown, never "no risk". */
  risk?: string[];
  /** Absent means unknown, never "no overlap". */
  touches?: string[];
}
type SliceStatus = ({ ok: true } & StateInfo & SliceFields) | { ok: false; reason: string };
interface SlicePosition { id: string; line: number; dependsOn: string[] }
export type PlanSlice = SlicePosition & StateInfo & SliceFields & { ref: string; heading: string; anchor: string };
interface PlanRegistryFields { area?: string; follows?: string }
/** The header's `Replaced by`, `Retired` and `Affects` lines, each only when it fits the plan's state. */
interface PlanStatements { replacedBy?: string; retired?: string; affects?: string[] }
export interface PlanInfo extends PlanRegistryFields, PlanStatements { name: string; state: string | null; slices: PlanSlice[]; unreadableSlices: number }
type DeclaredField = { name: string; field: ExtraField; reason?: string } | { name?: never; reason: string };

const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const PLAN_EXPECTED = "Expected a line **Status:** <proposed | active | complete | superseded>.";
const PLAN_STATUS = /^\*\*Status:\*\* (proposed|active|complete|superseded)$/;
const STATE = new RegExp(
  `^(?:proposed|authorized on (?:${MONTHS}) \\d{1,2}, \\d{4}|in progress|merged in #\\d+(?:(?:, and |, | and )#\\d+)*|not kept)$`,
);
const FIELD = /^- \*\*([^*:]+):\*\* ?(.*)$/;
const LIST_ITEM = /^(?:[-*+]|\d+\.)\s/;
/** The fields every plan may use after Status. */
const BASE_FIELDS = ["Merge", "Depends on", "Gates"];
/** Built in too, except where the planning index declares the name for the project's own use. */
const OPTIONAL_FIELDS = ["Risk", "Touches"];
const RISKS = ["security", "data", "migration", "concurrency", "shared protocol"];
const LINK = /\[[^\]]*\]\(([^)]*)\)/g;
const MASK = "\u0001";

/** The names of the configured extra fields. */
const extraNames = (options?: PlanOptions) => Object.keys(options?.fields ?? {});

const builtInOptional = (options?: PlanOptions) => OPTIONAL_FIELDS.filter((name) => !extraNames(options).includes(name));

/** "A, B, and C" for three or more items, "A and B" for two. */
function joinNames(names: readonly string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")}, and ${String(names[names.length - 1])}`;
}

/** Every field name a slice may carry, Status first. */
const allFieldNames = (options?: PlanOptions) => ["Status", ...BASE_FIELDS, ...builtInOptional(options), ...extraNames(options)];

/** The format a slice's field list must have, shown inline in every field-list problem. */
function expectedFormat(options?: PlanOptions) {
  const optional = [`- **Merge:** <on green | after testing>`, "- **Depends on:** …", "- **Gates:** …", ...[...builtInOptional(options), ...extraNames(options)].map((name) => `- **${name}:** …`)];
  const list = `${optional.slice(0, -1).join(", ")}, and ${String(optional[optional.length - 1])}`;
  return `Expected a field list directly under the heading: - **Status:** <proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by …>, then optional ${list} items, one per line.`;
}

/** The GitHub-style anchor for a heading: lowercase, only letters, digits, spaces, hyphens, and underscores, spaces as hyphens. */
export function headingAnchor(heading: string) {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
}

/** The id a `Depends on: Slice <id>` item names, or undefined for any other item. */
export function namedSlice(item: string) {
  return /^Slice (\S+)$/.exec(item)?.[1]?.replace(/[:.,;—–-]+$/, "");
}

/**
 * The lines with fenced code blocks emptied, so line numbers still match the file. A block closes
 * only at a fence of its opening fence's character, at least as long, with nothing after it but
 * spaces, so a fence with an info string inside a block, such as ~~~markdown, does not close it.
 */
function withoutFences(lines: string[]) {
  let fence: string | undefined;
  return lines.map((line) => {
    if (fence === undefined) {
      fence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
      return fence === undefined ? line : "";
    }
    const closing = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
    if (closing !== undefined && closing.startsWith(fence.charAt(0)) && closing.length >= fence.length) fence = undefined;
    return "";
  });
}

export function planTitle(text: string): string | undefined {
  for (const line of withoutFences(text.split(/\r?\n/))) {
    const title = /^#[ \t]+(.+)$/.exec(line)?.[1]?.trim();
    if (title) return title;
  }
  return undefined;
}

/** The `**Goal**` paragraph above the first section, on one line and with links as their text. */
export function planGoal(text: string): string | undefined {
  const lines = withoutFences(text.split(/\r?\n/));
  const section = lines.findIndex((line) => line.startsWith("## "));
  const header = section < 0 ? lines : lines.slice(0, section);
  const start = header.findIndex((line) => /^\*\*Goal:?\*\*/.test(line));
  if (start < 0) return undefined;
  const rest = header.slice(start);
  const end = rest.findIndex((line) => line.trim() === "" || line.startsWith("#"));
  const goal = rest.slice(0, end < 0 ? rest.length : end).join(" ")
    .replace(/^\*\*Goal:?\*\*:?/, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return goal === "" ? undefined : goal;
}

/** Sets `name` on `object` as an ordinary key. Plain assignment would not for `__proto__`, which changes the prototype instead. */
function setKey<T>(object: Record<string, T>, name: string, value: T) {
  Object.defineProperty(object, name, { value, enumerable: true, writable: true, configurable: true });
}

const SLICE_ID = /^(?:\d+[a-z]?|[A-Z][a-z]?)$/;
const BARE_REF = /^([a-z0-9][a-z0-9-]*)\/(\S+)$/;

/** The plan and slice id a bare `<plan>/<id>` dependency item names, or undefined for any other item. */
export function namedRef(item: string) {
  const match = BARE_REF.exec(item);
  return match === null ? undefined : { plan: match[1] ?? "", id: match[2] ?? "" };
}

/** The slice id a heading starts with (`Slice <id>` or `<n>.`), or undefined when it has no valid one. */
function sliceId(heading: string) {
  const token = /^Slice (\S+)/.exec(heading)?.[1];
  const id = token !== undefined ? token.replace(/[:.,;—–-]+$/, "") : /^(\d+[a-z]?)\.\s/.exec(heading)?.[1];
  return id !== undefined && SLICE_ID.test(id) ? id : undefined;
}

export function splitList(value: string) {
  const links: string[] = [];
  const masked = value.replace(LINK, (link) => {
    links.push(link);
    return `${MASK}${String(links.length - 1)}${MASK}`;
  });
  return masked
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/)
    .map((item) => item.replace(new RegExp(`${MASK}(\\d+)${MASK}`, "g"), (_, n: string) => links[Number(n)] ?? "").trim())
    .filter((item) => item !== "");
}

function stateOf(text: string): StateInfo {
  if (text.startsWith("authorized on ")) return { state: "authorized", authorizedOn: text.slice("authorized on ".length), prs: [] };
  if (text.startsWith("merged in ")) return { state: "merged", authorizedOn: null, prs: Array.from(text.matchAll(/#(\d+)/g), (match) => Number(match[1])) };
  if (text === "in progress" || text === "not kept") return { state: text, authorizedOn: null, prs: [] };
  return { state: "proposed", authorizedOn: null, prs: [] };
}

function parseSliceStatus(block: string[], options?: PlanOptions): SliceStatus {
  const fieldNames = allFieldNames(options);
  const names = joinNames(fieldNames);
  const items = [];
  for (const line of block) {
    const field = FIELD.exec(line);
    if (field !== null) {
      items.push({ name: field[1] ?? "", value: (field[2] ?? "").trim() });
    } else if (/^\s+\S/.test(line) && items.length > 0) {
      const last = items[items.length - 1];
      if (last !== undefined) last.value = `${last.value} ${line.trim()}`.trim();
    } else if (line.startsWith("- ")) {
      return { ok: false, reason: `"${line.trim()}" is not a field; fields are ${names}, written as - **Name:** value` };
    } else {
      return { ok: false, reason: `"${line.trim()}" directly follows the field list; leave a blank line after the list` };
    }
  }
  const status = items[0];
  if (status?.name !== "Status") return { ok: false, reason: "Status must be the first item" };
  let info: StateInfo;
  if (STATE.test(status.value)) {
    info = stateOf(status.value);
  } else if (status.value.startsWith("superseded by ")) {
    const replacedBy = status.value.slice("superseded by ".length).trim();
    if (replacedBy === "") return { ok: false, reason: "superseded by names nothing" };
    info = { state: "superseded", authorizedOn: null, prs: [], replacedBy };
  } else if (status.value.startsWith("merged")) {
    return { ok: false, reason: "a merged slice must name its PR, as merged in #N, with no trailing period" };
  } else {
    return { ok: false, reason: "the state is not one of the allowed states, or has a trailing period" };
  }
  const seen = new Set();
  let dependsOn: string[] = [];
  let gates: string | null = null;
  let merge: MergePolicy | null = null;
  const fields: Record<string, string[]> = {};
  const builtIn: Pick<SliceFields, "risk" | "touches"> = {};
  for (const { name, value } of items.slice(1)) {
    if (!fieldNames.slice(1).includes(name)) return { ok: false, reason: `${name} is not a field; fields are ${names}` };
    if (seen.has(name)) return { ok: false, reason: `${name} is given more than once` };
    seen.add(name);
    if (value === "") return { ok: false, reason: `${name} is empty` };
    if (name === "Depends on") dependsOn = splitList(value);
    else if (name === "Gates") gates = value;
    else if (name === "Merge") {
      if (value !== "on green" && value !== "after testing") return { ok: false, reason: `Merge must be "on green" or "after testing", not "${value}"` };
      merge = value;
    } else if (name === "Risk" && builtInOptional(options).includes(name)) {
      const risks = [...new Set(splitList(value))];
      if (risks.length === 0 || !risks.every((risk) => RISKS.includes(risk))) {
        return { ok: false, reason: `Risk items must be ${RISKS.slice(0, -1).join(", ")} or ${String(RISKS.at(-1))}, not ${value}` };
      }
      builtIn.risk = risks;
    } else if (name === "Touches" && builtInOptional(options).includes(name)) {
      // A code span keeps Markdown from reading ** as bold.
      const patterns = splitList(value).map((item) => /^`(.+)`$/.exec(item)?.[1] ?? item);
      if (patterns.length === 0 || !patterns.every((pattern) => !pattern.includes("`") && pathPatternSchema.safeParse(pattern).success)) {
        return { ok: false, reason: `Touches items must be repository-relative path patterns using /, * or **, not ${value}` };
      }
      builtIn.touches = [...new Set(patterns)];
    } else {
      const items = splitList(value);
      const pattern = Object.hasOwn(options?.fields ?? {}, name) ? options?.fields?.[name]?.pattern : undefined;
      const bad = pattern === undefined ? [] : items.filter((item) => !pattern.test(item));
      if (bad.length > 0) return { ok: false, reason: `${name} items must match ${String(pattern)}, not ${bad.join(", ")}` };
      setKey(fields, name, items);
    }
  }
  return { ok: true, ...info, dependsOn, gates, fields, merge, ...builtIn };
}

function dependencyProblems(path: string, slice: SlicePosition, ids: ReadonlySet<string>, planNames: ReadonlySet<string>) {
  const found: string[] = [];
  const where = `${path}:${String(slice.line)}: Slice "${slice.id}"`;
  for (const item of slice.dependsOn) {
    const id = namedSlice(item);
    if (id !== undefined) {
      if (!ids.has(id)) found.push(`${where} depends on Slice ${id}, which is not a slice of this plan.`);
      continue;
    }
    for (const link of item.matchAll(LINK)) {
      const file = (link[1] ?? "").split("#")[0]?.replace(/^\.\//, "") ?? "";
      if (file === "" || file.includes("://")) continue;
      if (!planNames.has(file)) found.push(`${where} depends on ${file}, which is not a file in docs/plans/.`);
    }
  }
  return found;
}

function tableProblems(path: string, lines: string[]) {
  const found: string[] = [];
  lines.forEach((line, index) => {
    const next = lines[index + 1] ?? "";
    if (!line.trimStart().startsWith("|") || !/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(next)) return;
    const cells = line.split("|").map((cell) => cell.trim().toLowerCase());
    if (cells.includes("status")) {
      found.push(`${path}:${String(index + 1)}: Plans no longer carry slice tables. Remove this Status table; status lives in each slice's Status item.`);
    }
  });
  return found;
}

/**
 * The ids of the slices whose section has no `Rules:` lead-in, which every summary ends with.
 * A section ends at the next heading of its own level or higher.
 */
export function slicesWithoutSummary(text: string, slices: readonly PlanSlice[]) {
  const lines = withoutFences(text.split(/\r?\n/));
  return new Set(slices.filter((slice) => {
    const heading = lines.findLastIndex((line, at) => at < slice.line && /^#{2,3}\s/.test(line));
    const level = lines[heading]?.indexOf(" ") ?? 3;
    let end = slice.line;
    while (end < lines.length && !new RegExp(`^#{1,${String(level)}}\\s`).test(lines[end] ?? "")) end += 1;
    return !lines.slice(slice.line, end).some((line) => /^(?:\*\*)?Rules:/.test(line));
  }).map((slice) => slice.id));
}

/**
 * Things to look at in plans that are otherwise valid. They never fail the check. An index without
 * declared areas keeps the legacy checks, so it gets none.
 */
function planWarnings(infos: readonly PlanInfo[], areas: ReadonlySet<string>) {
  const found: string[] = [];
  if (areas.size === 0) return found;
  const open = (slice: PlanSlice) => slice.state === "proposed" || slice.state === "authorized" || slice.state === "in progress";
  const current = infos.filter((plan) => plan.state !== "superseded");
  for (const area of areas) {
    const names = current.filter((plan) => plan.area === area && plan.slices.some(open)).map((plan) => plan.name);
    if (names.length > 2) {
      found.push(`docs/plans.md: Area "${area}" has ${String(names.length)} plans with open slices: ${names.join(", ")}.`);
    }
  }
  for (const plan of current) {
    // A slice that cannot be read may be open, so such a plan is not called finished.
    if (plan.state !== "complete" && plan.unreadableSlices === 0 && plan.slices.length > 0 && !plan.slices.some(open)) {
      found.push(`docs/plans/${plan.name}: Every slice is merged, not kept or superseded, but the plan is not complete.`);
    }
  }
  return found;
}

/** Problems in one plan file. `planNames` are the file names in docs/plans/. */
export function planProblems(path: string, text: string, planNames: ReadonlySet<string>, options?: PlanOptions) {
  return inspectPlan(path, text, planNames, options).problems;
}

function planRegistryFields(lines: string[], statusAt: number, path: string) {
  const fields: PlanRegistryFields = {};
  const problems: string[] = [];
  const seen = new Set<string>();
  const statements = new Map<string, { line: number; value: string }>();
  const statementProblems: string[] = [];
  const firstSection = lines.findIndex((row) => row.startsWith("## "));
  let inHeader = false;
  let followsAt = 0;
  for (const [index, row] of lines.entries()) {
    if (index === statusAt) {
      inHeader = true;
      continue;
    }
    const field = /^\*\*(Area|Follows|Replaced by|Retired|Affects):\*\*(.*)$/.exec(row);
    if (field === null) {
      inHeader = false;
      continue;
    }
    const line = index + 1;
    const where = `${path}:${String(line)}`;
    const name = field[1] ?? "";
    const value = (field[2] ?? "").trim();
    if (name !== "Area" && name !== "Follows") {
      // In a section such a line is prose, so older plans keep passing.
      if (!inHeader && firstSection >= 0 && index > firstSection) continue;
      if (!inHeader) statementProblems.push(`${where}: Put ${name} directly below Status, with the other header lines.`);
      else if (statements.has(name)) statementProblems.push(`${where}: ${name} is given more than once.`);
      else if (value === "") statementProblems.push(`${where}: Give ${name} a value.`);
      else statements.set(name, { line, value });
      continue;
    }
    if (inHeader && statements.size > 0) statementProblems.push(`${where}: Put ${name} before Replaced by, Retired and Affects.`);
    if (!inHeader) {
      problems.push(`${where}: Put ${name} directly below Status, with Area before Follows.`);
    } else if (seen.has(name)) {
      problems.push(`${where}: ${name} is given more than once.`);
    } else if (name === "Area") {
      if (seen.has("Follows") || value === "") {
        problems.push(`${where}: Give Area a name and put it before Follows.`);
      } else fields.area = value;
    } else {
      const target = /^\[[^\]]+\]\(([^/\\\s()#]+\.md)\)$/.exec(value)?.[1];
      if (target === undefined) {
        problems.push(`${where}: Follows must be one link to a file in docs/plans/, such as [Search](search.md).`);
      } else {
        fields.follows = target;
        followsAt = line;
      }
    }
    seen.add(name);
  }
  return { fields, problems, followsAt, statements, statementProblems };
}

function inspectPlan(path: string, text: string, planNames: ReadonlySet<string>, options?: PlanOptions) {
  const expected = expectedFormat(options);
  const lines = withoutFences(text.split(/\r?\n/));
  const problems: string[] = [];

  const h1 = lines.findIndex((line) => line.startsWith("# "));
  const header = lines.slice(h1 + 1, h1 + 11);
  const statusLine = h1 < 0 ? undefined : header.find((line) => line.startsWith("**Status:**"));
  const statusAt = statusLine === undefined ? -1 : h1 + 1 + header.indexOf(statusLine);
  const registry = planRegistryFields(lines, statusAt, path);
  const planState = statusLine === undefined ? undefined : PLAN_STATUS.exec(statusLine.trimEnd())?.[1];
  if (statusLine === undefined || planState === undefined) {
    const old = h1 < 0 ? undefined : header.find((line) => line.startsWith("Status:"));
    const shown = statusLine ?? old;
    const at = shown === undefined ? Math.max(h1, 0) : h1 + 1 + header.indexOf(shown);
    const lead = old !== undefined && statusLine === undefined ? "The plan uses the old Status line." : "The plan needs a status line within 10 lines of its heading.";
    problems.push(`${path}:${String(at + 1)}: ${lead} ${PLAN_EXPECTED} Put any explanation in its own paragraph after a blank line.`);
  }

  const slices: SlicePosition[] = [];
  const model: PlanSlice[] = [];
  let unreadableSlices = 0;
  const anchors = new Map<string, number>();
  const idLines = new Map<string, number>();
  const planName = path.replace(/^.*\//, "");
  lines.forEach((line, index) => {
    const heading = /^#{2,3}\s+(.+?)\s*$/.exec(line)?.[1];
    if (heading === undefined) return;
    const start = lines.findIndex((candidate, at) => at > index && candidate.trim() !== "");
    const first = lines[start];
    const named = /^Slice \S+/.test(heading) || /^\d+[a-z]?\.\s/.test(heading);
    if (first?.startsWith("Status:") === true) {
      const oldId = sliceId(heading) ?? heading;
      slices.push({ id: oldId, line: start + 1, dependsOn: [] });
      unreadableSlices += 1;
      problems.push(`${path}:${String(start + 1)}: Slice "${oldId}" uses the old Status line. ${expected}`);
      return;
    }
    if (first?.startsWith("- **Status:**") !== true) {
      if (named) {
        unreadableSlices += 1;
        problems.push(`${path}:${String(index + 1)}: Slice "${sliceId(heading) ?? heading}" has no field list with a Status item directly under its heading. ${expected}`);
      }
      return;
    }
    const id = sliceId(heading);
    if (id === undefined) {
      unreadableSlices += 1;
      problems.push(
        `${path}:${String(start + 1)}: Slice "${heading}" needs an id: start its heading with "Slice <n>" (or "<n>."), using the next unused number or a letter suffix such as 3a. Slices are never renumbered.`,
      );
      return;
    }
    const earlier = idLines.get(id);
    if (earlier !== undefined) {
      problems.push(`${path}:${String(start + 1)}: Slice id "${id}" is already used by the slice at line ${String(earlier)}. Slice ids must be unique within a plan; use the next unused number or a letter suffix such as 3a.`);
    } else {
      idLines.set(id, start + 1);
    }
    let end = start;
    while (end < lines.length && (lines[end] ?? "").trim() !== "" && !/^#{1,6}\s/.test(lines[end] ?? "")) end += 1;
    const block = lines.slice(start, end).map((row) => row.trimEnd());
    const after = lines.slice(end).find((candidate) => candidate.trim() !== "");
    const listProblem = after !== undefined && LIST_ITEM.test(after) && (lines[end] ?? "").trim() === "";
    const parsed: SliceStatus = listProblem
      ? { ok: false, reason: "a list follows the field list, and Markdown would render them as one list; add a lead-in sentence or prose between them" }
      : parseSliceStatus(block, options);
    if (parsed.ok) {
      slices.push({ id, line: start + 1, dependsOn: parsed.dependsOn });
      const base = headingAnchor(heading);
      const seen = anchors.get(base) ?? 0;
      anchors.set(base, seen + 1);
      model.push({
        id,
        ref: `${planName.replace(/\.md$/, "")}/${id}`,
        heading,
        anchor: seen === 0 ? base : `${base}-${String(seen)}`,
        line: start + 1,
        state: parsed.state,
        authorizedOn: parsed.authorizedOn,
        prs: parsed.prs,
        dependsOn: parsed.dependsOn,
        gates: parsed.gates,
        fields: parsed.fields,
        merge: parsed.merge,
        ...parsed.risk ? { risk: parsed.risk } : {},
        ...parsed.touches ? { touches: parsed.touches } : {},
        ...parsed.replacedBy ? { replacedBy: parsed.replacedBy } : {},
      });
    } else {
      slices.push({ id, line: start + 1, dependsOn: [] });
      unreadableSlices += 1;
      problems.push(`${path}:${String(start + 1)}: Slice "${id}" has a malformed field list: ${parsed.reason}. ${expected}`);
    }
  });

  const ids = new Set(slices.map((slice) => slice.id));
  for (const slice of slices) problems.push(...dependencyProblems(path, slice, ids, planNames));
  problems.push(...tableProblems(path, lines));
  problems.push(...registry.statementProblems);
  const stated = (name: string, state?: string) => {
    const found = registry.statements.get(name);
    if (found === undefined || state === undefined || state === planState) return found?.value;
    problems.push(`${path}:${String(found.line)}: ${name} belongs only on a ${state} plan.`);
    return undefined;
  };
  const replacedBy = stated("Replaced by", "superseded");
  const retired = stated("Retired", "complete");
  let affects = stated("Affects")?.split(",").map((area) => area.trim());
  if (affects?.includes("")) {
    problems.push(`${path}:${String(registry.statements.get("Affects")?.line)}: Affects holds an empty name; put one comma between two area names.`);
    affects = undefined;
  }
  const info: PlanInfo = {
    name: planName, state: planState ?? null, ...registry.fields, slices: model, unreadableSlices,
    ...(replacedBy && { replacedBy }), ...(retired && { retired }), ...(affects && { affects }),
  };
  return { problems, slices: slices.length, info, registry, statusAt };
}

/** The structured slices of each plan. Slices with a malformed Status line are left out; run the check first. */
export function parsePlans(plans: readonly PlanDocument[], options?: PlanOptions): PlanInfo[] {
  const names = new Set(plans.map((plan) => plan.name));
  return plans.map((plan) => inspectPlan(`docs/plans/${plan.name}`, plan.text, names, options).info);
}

const LINK_ITEM = /^\[[^\]]*\]\(([^)\s]*)\)$/;
const LABELLED_ITEM = /^\[[^\]]+\]\(/;

interface Successor { plan: string; slice: string | null }
/** One plan's `Replaced by` line. With a problem it names no target, and only its text is known. */
export interface PlanSuccessors { plan: string; text: string; targets: Successor[]; problem?: "unresolved" | "loop" }

/** The plan or slice that one item of a replacement names. */
function successorOf(item: string, plan: PlanInfo, plans: ReadonlyMap<string, PlanInfo>): Successor | null {
  const own = namedSlice(item);
  if (own !== undefined) return slicesWhere(plan, (slice) => slice.id === own);
  const ref = namedRef(item);
  if (ref !== undefined) return slicesWhere(plans.get(`${ref.plan}.md`), (slice) => slice.id === ref.id);
  const destination = LINK_ITEM.exec(item)?.[1];
  if (destination === undefined) return null;
  const hash = destination.indexOf("#");
  const file = (hash < 0 ? destination : destination.slice(0, hash)).replace(/^\.\//, "");
  const named = file === "" && hash >= 0 ? plan : plans.get(file);
  if (hash < 0) return named === undefined ? null : { plan: named.name, slice: null };
  const anchor = destination.slice(hash + 1);
  return slicesWhere(named, (slice) => slice.anchor === anchor);
}

/** The one slice of a plan that matches. A plan that is missing, or ids used twice, name none. */
function slicesWhere(plan: PlanInfo | undefined, matches: (slice: PlanSlice) => boolean): Successor | null {
  const [slice, more] = plan?.slices.filter(matches) ?? [];
  return plan === undefined || slice === undefined || more !== undefined ? null : { plan: plan.name, slice: slice.ref };
}

function hasMovedOn({ state, slices, unreadableSlices }: PlanInfo) {
  if (state === "superseded") return true;
  return slices.length > 0 && unreadableSlices === 0 && slices.every((slice) => slice.state === "not kept" || slice.state === "superseded");
}

/**
 * What each `Replaced by` line and each superseded slice names, resolved together so that one graph finds
 * the loops. A slice leads to its targets, and a header line to what it names. A plan leads on to where its
 * slices went only when it is superseded or nothing was built from it. A target that is part of a loop or
 * leads into one, or that sends work to another plan that does, is no answer. A line loops when what it names
 * leads back to its plan or to one of that plan's slices.
 */
export function planReplacements(plans: readonly PlanInfo[]) {
  const byName = new Map(plans.map((plan) => [plan.name, plan]));
  const resolve = (text: string, plan: PlanInfo, valid: (item: string, target: Successor) => boolean) => {
    const items = splitList(text);
    const targets = items.flatMap((item) => {
      const target = successorOf(item, plan, byName);
      return target !== null && valid(item, target) ? [target] : [];
    });
    return targets.length === items.length ? targets : [];
  };
  const headers = plans.flatMap((plan) => plan.replacedBy === undefined ? [] : [{
    plan: plan.name,
    text: plan.replacedBy,
    targets: resolve(plan.replacedBy, plan, (item, target) => LABELLED_ITEM.test(item) && target.plan !== plan.name),
  }]);
  const slices = plans.flatMap((plan) => plan.slices.flatMap((slice) => slice.replacedBy === undefined ? [] : [
    { slice: slice.ref, plan: plan.name, text: slice.replacedBy, targets: resolve(slice.replacedBy, plan, () => true) },
  ]));

  const next = new Map<string, string[]>();
  const lead = (from: string, to: string) => {
    const list = next.get(from);
    if (list === undefined) next.set(from, [to]);
    else list.push(to);
  };
  const movedOn = new Set(plans.filter(hasMovedOn).map((plan) => plan.name));
  for (const { slice, plan, targets } of slices) {
    for (const target of targets) {
      // A slice that names its own plan loops on itself, so a plan that still stands is not drawn into the loop.
      const node = target.slice ?? (target.plan === plan ? slice : target.plan);
      lead(slice, node);
      if (target.slice !== null && target.plan !== plan) lead(slice, target.plan);
      if (movedOn.has(plan)) {
        lead(plan, node);
        if (target.slice !== null && target.plan !== plan) lead(plan, target.plan);
      }
    }
  }
  const nodesOf = (targets: readonly Successor[]) => targets.flatMap((target) => target.slice === null ? [target.plan] : [target.slice, target.plan]);
  for (const { plan, targets } of headers) for (const node of nodesOf(targets)) lead(plan, node);

  const reached = (starts: readonly string[]) => {
    const seen = new Set<string>();
    const queue = [...starts];
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (seen.has(node)) continue;
      seen.add(node);
      queue.push(...next.get(node) ?? []);
    }
    return seen;
  };
  const looping = new Set([...next.keys()].filter((start) => reached(next.get(start) ?? []).has(start)));
  // What is in a loop or leads into one, however many steps away.
  const astray = new Set([...next.keys()].filter((start) => [...reached([start])].some((node) => looping.has(node))));
  return {
    headers: headers.map(({ plan, text, targets }): PlanSuccessors => {
      if (targets.length === 0) return { plan, text, targets, problem: "unresolved" };
      const own = `${plan.replace(/\.md$/, "")}/`;
      const back = [...reached(nodesOf(targets))].some((node) => node === plan || node.startsWith(own));
      if (back) return { plan, text, targets: [], problem: "loop" };
      return { plan, text, targets: nodesOf(targets).some((node) => astray.has(node)) ? [] : targets };
    }),
    slices: slices.map(({ slice, text, targets }) => ({
      slice,
      text,
      // A slice leads to all it names, so it is astray when any of that is.
      targets: astray.has(slice) ? [] : targets,
    })),
  };
}

function statementProblems(inspected: ReturnType<typeof inspectPlan>[], areas: ReadonlySet<string>) {
  const found: string[] = [];
  const where = new Map(inspected.map(({ info, registry }) =>
    [info.name, (name: string) => `docs/plans/${info.name}:${String(registry.statements.get(name)?.line)}`]));
  for (const { plan, problem } of planReplacements(inspected.map(({ info }) => info)).headers) {
    if (problem === undefined) continue;
    const reason = problem === "loop"
      ? "Replaced by leads back to this plan."
      : "Replaced by must hold only links, each to another plan or one of its slices.";
    found.push(`${String(where.get(plan)?.("Replaced by"))}: ${reason}`);
  }
  for (const { info } of inspected) {
    for (const area of info.affects ?? []) {
      if (!areas.has(area)) found.push(`${String(where.get(info.name)?.("Affects"))}: Affects names "${area}", which the index does not declare under ## Areas.`);
    }
  }
  return found;
}

const FIELDS_EXPECTED =
  "Expected a level-two heading ## Slice fields, then one list item per field: - **Name**, or - **Name:** `pattern` when every item of the field must match a regular expression.";

/** The text of a value that is exactly one Markdown code span, or undefined for anything else. */
function codeSpan(value: string) {
  const ticks = /^`+/.exec(value)?.[0];
  if (ticks === undefined || value.length <= ticks.length * 2 || !value.endsWith(ticks)) return undefined;
  const inner = value.slice(ticks.length, -ticks.length);
  if (inner.startsWith("`") || inner.endsWith("`")) return undefined;
  if ((inner.match(/`+/g) ?? []).some((run) => run.length === ticks.length)) return undefined;
  // As in Markdown, one space on each side is not part of the span, unless the span is only spaces.
  return inner.trim() !== "" && inner.startsWith(" ") && inner.endsWith(" ") ? inner.slice(1, -1) : inner;
}

/**
 * One list item of the "Slice fields" section. Returns `{ name, field, reason }`: `reason` is set when
 * the item is wrong, and `name` is set whenever the item names a field, so a wrong pattern still
 * declares its field and the slices that use it are not reported as well.
 */
function declaredField(line: string): DeclaredField {
  const item = /^- \*\*([^*]*)\*\*(.*)$/.exec(line);
  if (item === null) return { reason: `"${line.trim()}" does not declare a field.` };
  const colon = (item[1] ?? "").endsWith(":");
  const name = colon ? (item[1] ?? "").slice(0, -1) : (item[1] ?? "");
  const rest = (item[2] ?? "").trim();
  if (name === "" || name !== name.trim() || name.includes(":")) {
    return { reason: `"${name}" is not a usable field name; a name cannot be empty, start or end with a space, or hold * or :.` };
  }
  if (name === "Status" || BASE_FIELDS.includes(name)) {
    return { reason: `${name} is already a built-in field (${["Status", ...BASE_FIELDS].join(", ")}); declare only extra fields.` };
  }
  if (!colon) {
    if (rest === "") return { name, field: {} };
    return { name, field: {}, reason: `${name} is followed by text; a pattern goes after a colon inside the bold name, as - **${name}:** \`pattern\`.` };
  }
  if (rest === "") return { name, field: {}, reason: `${name} has a colon but no pattern; write - **${name}** for a field without one.` };
  const source = codeSpan(rest);
  if (source === undefined) return { name, field: {}, reason: `The pattern of ${name} must be one code span with nothing after it, such as \`^T\\d+$\`.` };
  try {
    return { name, field: { pattern: new RegExp(source) } };
  } catch (error) {
    return { name, field: {}, reason: `The pattern of ${name} is not a valid regular expression: ${source} (${error instanceof Error ? error.message : String(error)}).` };
  }
}

/**
 * The extra slice fields a planning index declares in its "Slice fields" section, as the `fields` of
 * the checker's options, with the section's problems. An index without the section declares none.
 * A pattern is compiled with no flags. Fenced code is ignored, and the section ends at the next heading.
 */
export function sliceFields(indexText: string, path = "docs/plans.md") {
  const fields: Record<string, ExtraField> = {};
  const problems: string[] = [];
  const report = (index: number, reason: string): void => { problems.push(`${path}:${String(index + 1)}: ${reason} ${FIELDS_EXPECTED}`); };
  let inside = false;
  let first: number | undefined;
  withoutFences(indexText.split(/\r?\n/)).forEach((raw, index) => {
    const line = raw.trimEnd();
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading !== null) {
      inside = (heading[2] ?? "").toLowerCase() === "slice fields";
      if (!inside) return;
      if (line !== "## Slice fields") report(index, `The heading "${line}" must be written exactly as ## Slice fields.`);
      else if (first !== undefined) report(index, `The Slice fields section is already given at line ${String(first)}; keep one.`);
      else first = index + 1;
      return;
    }
    if (!inside || !/^\s*(?:[-*+]|\d+\.)\s/.test(line)) return;
    const declared = declaredField(line);
    if (declared.reason !== undefined) report(index, declared.reason);
    if (declared.name === undefined) return;
    if (Object.hasOwn(fields, declared.name)) {
      if (declared.reason === undefined) report(index, `${declared.name} is declared more than once; keep one item.`);
      return;
    }
    setKey(fields, declared.name, declared.field);
  });
  return { fields, problems };
}

function planIndexRows(lines: readonly string[]) {
  const rows = new Map<string, { line: number; heading: string }[]>();
  let heading = "";
  lines.forEach((line, index) => {
    const section = /^(#{1,2})\s+(.+?)\s*$/.exec(line);
    if (section !== null) heading = section[1] === "##" ? section[2] ?? "" : "";
    if (!line.trimStart().startsWith("|")) return;
    const linked = new Set(Array.from(line.matchAll(/\]\(plans\/([^)#\s]+\.md)(?:#[^)]*)?\)/g), (match) => match[1] ?? ""));
    for (const name of linked) rows.set(name, [...(rows.get(name) ?? []), { line: index + 1, heading }]);
  });
  return rows;
}

function indexAreas(lines: readonly string[], path: string) {
  const areas = new Set<string>();
  const problems: string[] = [];
  let start = 0;
  let inAreas = false;
  lines.forEach((line, index) => {
    if (line.trimEnd() === "## Areas") {
      if (start !== 0) problems.push(`${path}:${String(index + 1)}: Keep one Areas section.`);
      else start = index + 1;
      inAreas = true;
    } else if (/^#{1,6}\s/.test(line)) {
      inAreas = false;
    } else if (inAreas && line.trim() !== "") {
      const area = /^- (\S.*?)\s*$/.exec(line)?.[1];
      if (area === undefined || area === "Areas" || area === "Slice fields") {
        problems.push(`${path}:${String(index + 1)}: Declare each area as a list item, as - Search. Use a unique name that is not a reserved heading.`);
      } else if (areas.has(area)) {
        problems.push(`${path}:${String(index + 1)}: Area "${area}" is declared more than once.`);
      } else areas.add(area);
    }
  });
  if (start > 0 && areas.size === 0) problems.push(`${path}:${String(start)}: Declare at least one area in ## Areas.`);
  return { areas, problems, declared: start > 0 };
}

/** The areas the index declares, in its priority order. */
export function declaredAreas(indexText: string) {
  return [...indexAreas(withoutFences(indexText.split(/\r?\n/)), "").areas];
}

const BOLD_ITEM = /^\s*(?:[-*+]|\d+\.)\s+(?:\*\*|__)\S/;
const PROJECT_ITEM = /^- \*\*((?:(?!\*\*).)+?)(?::\*\* +`([^`]*)`|\*\*)$/;
const PROJECT_FOLDERS = /^- \*\*(?:(?!\*\*).)+:\*\* +`[^`]*`(?:(?: +and +| *, *(?:and +)?| +)`[^`]*`)+$/;

/**
 * The `## Projects` section beside `## Areas`: the areas that are products of their own, in order, each with the folder
 * where T3 Code has it. It is read only where an item starts with a bold name, so that the heading keeps any other meaning.
 * With any problem there is no list.
 */
function indexProjects(lines: readonly string[], path: string, areas: ReadonlySet<string>) {
  const projects: { name: string; folder?: string }[] = [];
  const problems: string[] = [];
  const report = (index: number, problem: string) => { problems.push(`${path}:${String(index + 1)}: ${problem}`); };
  let seen = false;
  let inside = false;
  let read = false;
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line)) inside = line.trimEnd() === "## Projects";
    else if (inside && BOLD_ITEM.test(line)) read = true;
  }
  if (!read || areas.size === 0 || areas.has("Projects")) return { projects, problems };

  let open = false;
  inside = false;
  lines.forEach((line, index) => {
    if (/^#{1,6}\s/.test(line)) {
      inside = false;
      if (line.trimEnd() !== "## Projects") return;
      if (seen) report(index, "Keep one Projects section.");
      else inside = true;
      seen = true;
      open = false;
      return;
    }
    if (!inside) return;
    const text = line.trimEnd();
    if (text === "") {
      open = false;
      return;
    }
    const isItem = LIST_ITEM.test(text);
    // Prose may stand around the list. An indented line, or one right under an item, belongs to an item.
    if (!isItem && !open && !/^\s/.test(text)) return;
    open = true;
    const [, name, folder] = PROJECT_ITEM.exec(text) ?? [];
    if (name === undefined || name.endsWith(":")) {
      report(index, PROJECT_FOLDERS.test(text) ? "Name one folder for a project." : "List each project as - **Name:** `folder`, or - **Name** without a folder.");
      return;
    }
    if (name === "Not in a project") report(index, `"${name}" is not a project's name.`);
    else if (!areas.has(name)) report(index, `Project "${name}" is not an area that ## Areas declares.`);
    if (projects.some((project) => project.name === name)) report(index, `Project "${name}" is listed more than once.`);
    if (folder !== undefined && (/[\\:]/.test(folder) || folder.split("/").some((part) => part === "" || part === "." || part === ".."))) {
      report(index, "Name the folder from the repository's top, with / between the names, and without \\, : or a part that is empty, . or ...");
    } else if (folder !== undefined) {
      // Some file systems take two names that differ only in case for one folder.
      const own = `${folder.toLowerCase()}/`;
      const other = projects.find((project) => {
        if (project.folder === undefined) return false;
        const taken = `${project.folder.toLowerCase()}/`;
        return own.startsWith(taken) || taken.startsWith(own);
      });
      if (other) report(index, `The folder of "${name}" is the folder of "${other.name}", or one is inside the other.`);
    }
    projects.push(folder === undefined ? { name } : { name, folder });
  });
  return { projects: problems.length === 0 ? projects : [], problems };
}

/** The projects that the index lists, in its order. None when it lists none, or when the list has a problem. */
export function declaredProjects(indexText: string) {
  const lines = withoutFences(indexText.split(/\r?\n/));
  return indexProjects(lines, "", indexAreas(lines, "").areas).projects;
}

/** Problems in the planning index: one table row per plan file, no row without a file, and well-formed declarations. */
export function indexProblems(path: string, text: string, planNames: ReadonlySet<string>) {
  const lines = withoutFences(text.split(/\r?\n/));
  return checkIndex(path, text, planNames, planIndexRows(lines), indexAreas(lines, path));
}

function checkIndex(path: string, text: string, planNames: ReadonlySet<string>, rows: ReturnType<typeof planIndexRows>, registry: ReturnType<typeof indexAreas>) {
  const found: string[] = [];
  for (const [name, at] of rows) {
    if (!planNames.has(name)) found.push(`${path}:${String(at[0]?.line)}: The row links plans/${name}, which does not exist.`);
    for (const { line } of at.slice(1)) found.push(`${path}:${String(line)}: plans/${name} appears in more than one row; keep exactly one.`);
    for (const { line, heading } of at) {
      if (registry.declared && !registry.areas.has(heading)) {
        found.push(`${path}:${String(line)}: Put the row for plans/${name} under a declared area heading.`);
      }
    }
  }
  for (const name of [...planNames].sort()) {
    if (!rows.has(name)) found.push(`${path}:1: plans/${name} has no row in the planning index. Add one so agents can find it.`);
  }
  found.push(...sliceFields(text, path).problems, ...registry.problems, ...indexProjects(withoutFences(text.split(/\r?\n/)), path, registry.areas).problems);
  return found;
}

function registryProblems(inspected: ReturnType<typeof inspectPlan>[], rows: ReturnType<typeof planIndexRows>) {
  const found: string[] = [];
  const predecessors = new Map<string, string>();
  const names = new Set(inspected.map(({ info }) => info.name));
  for (const { info: { name, area, follows }, registry, statusAt } of inspected) {
    found.push(...registry.problems);
    const row = rows.get(name)?.[0];
    if (area === undefined && registry.problems.length === 0) {
      found.push(`docs/plans/${name}:${String(Math.max(1, statusAt + 1))}: Add an Area below Status.`);
    } else if (area !== undefined && row !== undefined && area !== row.heading) {
      found.push(`docs/plans.md:${String(row.line)}: plans/${name} is under "${row.heading}" but declares Area "${area}".`);
    }
    if (follows === undefined) continue;
    const location = `docs/plans/${name}:${String(registry.followsAt)}`;
    if (follows === name) found.push(`${location}: Follows links to this same plan.`);
    else if (!names.has(follows)) found.push(`${location}: Follows links to ${follows}, which does not exist.`);
    else predecessors.set(name, follows);
  }

  const checked = new Set<string>();
  for (const name of predecessors.keys()) {
    const chain = new Map<string, number>();
    let next: string | undefined = name;
    while (next !== undefined && !checked.has(next)) {
      checked.add(next);
      chain.set(next, chain.size);
      next = predecessors.get(next);
    }
    if (next === undefined) continue;
    const start = chain.get(next);
    if (start !== undefined) {
      const cycle = [...chain.keys()].slice(start).concat(next).join(" -> ");
      found.push(`docs/plans/${next}: Follows forms a cycle: ${cycle}.`);
    }
  }
  return found;
}

/** Checks the index and every plan file. */
export function checkPlanDocs(indexText: string, plans: readonly PlanDocument[], options?: PlanOptions) {
  const names = new Set(plans.map((plan) => plan.name));
  const path = "docs/plans.md";
  const lines = withoutFences(indexText.split(/\r?\n/));
  const registry = indexAreas(lines, path);
  const rows = planIndexRows(lines);
  const problems = checkIndex(path, indexText, names, rows, registry);
  let slices = 0;
  const inspected = plans.map((plan) => inspectPlan(`docs/plans/${plan.name}`, plan.text, names, options));
  if (registry.areas.size > 0) problems.push(...registryProblems(inspected, rows));
  problems.push(...statementProblems(inspected, registry.areas));
  const refs = new Set(inspected.flatMap((result) => result.info.slices.map((slice) => slice.ref)));
  for (const result of inspected) {
    problems.push(...result.problems);
    slices += result.slices;
    for (const slice of result.info.slices) {
      for (const item of slice.dependsOn) {
        const ref = namedRef(item);
        if (ref !== undefined && names.has(`${ref.plan}.md`) && !refs.has(item)) {
          problems.push(`docs/plans/${result.info.name}:${String(slice.line)}: Slice "${slice.id}" depends on ${item}, which is not a slice of ${ref.plan}.md.`);
        }
      }
    }
  }
  const warnings = planWarnings(inspected.map(({ info }) => info), registry.areas);
  return { problems, warnings, plans: plans.length, slices };
}
