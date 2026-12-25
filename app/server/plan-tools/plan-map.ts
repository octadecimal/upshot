// `upshot hub status`: every plan once, by the index's areas, in the order the plans follow each other.
// It reads the plan files of this checkout, as `plans status` does, and takes states and dates from the
// same default-branch history. It only reads. The sessions beside it are in `server/library/hub-sessions.ts`.
import { stripVTControlCharacters } from "node:util";
import { runGitText } from "../programs/index.ts";
import { loadPlans } from "./cli.ts";
import { readDefaultPlanHistory, resolveDeliveryDefaultBranch } from "./plan-history.ts";
import { statusSlices } from "./plan-queries.ts";
import { checkPlanDocs, declaredAreas, parsePlans, planGoal, planTitle, sliceFields, type PlanInfo } from "./plan-status.ts";

const NOTE = "Sessions are the ones recorded on this computer. Sessions elsewhere are not shown.";
const OPEN = ["proposed", "authorized", "in progress", "merged, unconfirmed", "reverted"];
/** How much of a goal the text output shows. JSON has all of it. */
const GOAL_WIDTH = 110;

interface OpenSlice { id: string; ref: string; title: string; state: string; source: "file" | "git" | "unconfirmed" }
interface MappedPlan {
  name: string;
  path: string;
  title: string;
  /** The plan's status line, `unknown` without a usable one, or `unreadable` without its text. */
  state: string;
  area: string | null;
  follows: string | null;
  followsProblem: "missing" | "cycle" | null;
  goal: string | null;
  firstChangedAt: string | null;
  lastChangedAt: string | null;
  /** Why the default branch could not confirm this plan's states, or null. */
  unconfirmed: string | null;
  openSlices: OpenSlice[];
  unreadableSlices: number;
}
interface PlanSource {
  /** The branch whose checked-out files were read, or null for a detached HEAD or no repository. */
  branch: string | null;
  commit: string | null;
  /** The default branch that states and dates come from, or null without that history. */
  historyFrom: string | null;
  /** Commits of the default branch, as last fetched, that the checkout lacks. Null means unknown, never zero. */
  behind: number | null;
  behindUnknown: string | null;
}
export interface PlanMap {
  version: 1;
  note: string;
  source: PlanSource;
  /** How many problems `plans check` reports. */
  problems: number;
  /** A null area holds the plans that name none, or every plan where the index declares no areas. */
  areas: { area: string | null; declared: boolean; plans: MappedPlan[] }[];
}

function readSource(root: string, hasHistory: boolean, runGit: typeof runGitText): PlanSource {
  const git = (...args: string[]) => {
    try {
      return runGit(root, ["--no-replace-objects", ...args], [], { repositoryOnly: true }).trim();
    } catch {
      return null;
    }
  };
  const commit = git("rev-parse", "--verify", "HEAD^{commit}");
  const branch = git("symbolic-ref", "--quiet", "--short", "HEAD");
  const target = resolveDeliveryDefaultBranch(root);
  const source = { branch, commit, historyFrom: hasHistory ? target?.branch ?? null : null };
  const unknown = (behindUnknown: string) => ({ ...source, behind: null, behindUnknown });
  if (commit === null) return unknown("this is not a Git checkout with a commit");
  const shallow = git("rev-parse", "--is-shallow-repository");
  if (shallow !== "false") return unknown(shallow === "true" ? "this is a shallow clone" : "Git could not tell whether this is a shallow clone");
  const remotes = git("remote");
  if (remotes === null) return unknown("Git could not list the remotes");
  if (remotes === "") return unknown("there is no remote");
  if (!target?.branch.startsWith("origin/")) return unknown("origin's default branch was never fetched or is unclear");
  // Without history the output names no default branch, so a count would be against nothing.
  if (!hasHistory) return unknown("the default branch history cannot be read");
  const count = git("rev-list", "--count", `HEAD..${target.tip}`);
  return count !== null && /^\d+$/.test(count)
    ? { ...source, behind: Number(count), behindUnknown: null }
    : unknown("Git could not compare the branches");
}

/**
 * Every name once. A plan outside a loop comes after the one it follows. Plans that lead back to none
 * start first, then each loop at its first name in `sorted`.
 */
function followOrder(sorted: readonly string[], follows: ReadonlyMap<string, string>) {
  const followers = Map.groupBy(sorted.filter((name) => follows.has(name)), (name) => follows.get(name) ?? "");
  const order: string[] = [];
  const seen = new Set<string>();
  const roots = sorted.filter((name) => !sorted.includes(follows.get(name) ?? ""));
  for (const start of [...roots, ...sorted.filter((name) => inCycle(name, follows))]) {
    const pending = [start];
    while (pending.length > 0) {
      const name = pending.pop();
      if (name === undefined || seen.has(name)) continue;
      seen.add(name);
      order.push(name);
      pending.push(...(followers.get(name) ?? []).toReversed());
    }
  }
  return order;
}

function inCycle(name: string, follows: ReadonlyMap<string, string>) {
  const seen = new Set<string>();
  for (let next = follows.get(name); next !== undefined && !seen.has(next); next = follows.get(next)) {
    if (next === name) return true;
    seen.add(next);
  }
  return false;
}

export function planMap(root: string, runGit = runGitText): PlanMap | { error: string } {
  const unreadable: string[] = [];
  const loaded = loadPlans(root, unreadable);
  if (loaded.error !== undefined) return { error: loaded.error };
  const options = { fields: sliceFields(loaded.indexText).fields };
  const infos = parsePlans(loaded.plans, options);
  const history = readDefaultPlanHistory(root);
  const rows = Map.groupBy(statusSlices(infos, undefined, { history }) ?? [], (row) => row.plan);
  const texts = new Map(loaded.plans.map(({ name, text }) => [name, text]));
  const byName = new Map<string, PlanInfo>(infos.map((info) => [info.name, info]));
  const names = [...byName.keys(), ...unreadable];
  const follows = new Map(infos.flatMap((info) => info.follows === undefined ? [] : [[info.name, info.follows] as const]));
  // Plans with no known date go last.
  const started = (name: string) => history?.dates.get(name)?.firstChangedAt ?? "~";
  const sorted = names.toSorted((a, b) => started(a).localeCompare(started(b)) || a.localeCompare(b));
  const declared = declaredAreas(loaded.indexText);

  const mapped = followOrder(sorted, follows).map((name): MappedPlan => {
    const info = byName.get(name);
    const text = texts.get(name) ?? "";
    const before = follows.get(name);
    const dates = history?.dates.get(name);
    return {
      name,
      path: `docs/plans/${name}`,
      title: planTitle(text) ?? name,
      state: info === undefined ? "unreadable" : info.state ?? "unknown",
      area: info?.area ?? null,
      follows: before ?? null,
      followsProblem: before === undefined ? null : !names.includes(before) ? "missing" : inCycle(name, follows) ? "cycle" : null,
      goal: planGoal(text) ?? null,
      firstChangedAt: dates?.firstChangedAt ?? null,
      lastChangedAt: dates?.lastChangedAt ?? null,
      unconfirmed: history === null ? "default branch history unavailable" : history.issue(name),
      openSlices: (rows.get(name) ?? []).filter((row) => OPEN.includes(row.evidence.state)).map(({ slice, evidence }) => ({
        id: slice.id,
        ref: slice.ref,
        title: slice.heading.replace(/^(?:Slice \S+|\d+[a-z]?\.)(?:\s*[:—–-])?\s*/, "") || slice.heading,
        state: evidence.state,
        source: evidence.source,
      })),
      unreadableSlices: info?.unreadableSlices ?? 0,
    };
  });

  // Where the index declares no areas, an Area line means nothing.
  const areaOf = (plan: MappedPlan) => declared.length === 0 ? null : plan.area;
  const undeclared = mapped.map(areaOf).filter((area): area is string => area !== null && !declared.includes(area));
  const areas = [...declared, ...new Set(undeclared.toSorted()), null].map((area) => ({
    area,
    declared: area !== null && declared.includes(area),
    plans: mapped.filter((plan) => areaOf(plan) === area),
  })).filter((group) => group.plans.length > 0);

  return {
    version: 1,
    note: NOTE,
    source: readSource(root, history !== null, runGit),
    problems: checkPlanDocs(loaded.indexText, loaded.plans, options).problems.length + unreadable.length,
    areas,
  };
}

/** A line without the terminal codes and control characters that text from a file could carry. */
const printable = (line: string) => stripVTControlCharacters(line).replaceAll("\t", " ").replace(/\p{Cc}/gu, "");

const count = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? "" : "s"}`;

function sourceText({ branch, commit, historyFrom, behind, behindUnknown }: PlanSource) {
  const from = branch !== null ? `branch ${branch}`
    : commit !== null ? `detached HEAD at ${commit.slice(0, 8)}` : "no branch";
  const lag = behind === null
    ? `how far behind is unknown: ${behindUnknown ?? ""}`
    : `${count(behind, "commit")} behind ${historyFrom ?? "the default branch"} as last fetched`;
  return [`Read: the plan files here, ${from}, ${lag}.`, `Dates and merges: ${historyFrom ?? "unknown"}.`];
}

function short(goal: string) {
  if (goal.length <= GOAL_WIDTH) return goal;
  const cut = goal.slice(0, GOAL_WIDTH);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : GOAL_WIDTH)}…`;
}

/** What `hub status` adds to the plans: lines before the areas, under each plan and after them. */
export interface PlanMapExtra {
  before: readonly string[];
  plan: (name: string) => readonly string[];
  after: readonly string[];
}

const NOTHING_MORE: PlanMapExtra = { before: [], plan: () => [], after: [] };

function planText(plan: MappedPlan, extra: PlanMapExtra) {
  const heading = `  ${plan.title === plan.name ? plan.name : `${plan.title} (${plan.name})`}  ${plan.state}`;
  if (plan.state === "unreadable") return [heading, ...extra.plan(plan.name)];
  const dates = plan.firstChangedAt === null || plan.lastChangedAt === null
    ? "dates unknown"
    : `first changed ${plan.firstChangedAt.slice(0, 10)}, last changed ${plan.lastChangedAt.slice(0, 10)}`;
  const problem = plan.followsProblem === "missing" ? ", which is not a plan here" : plan.followsProblem === "cycle" ? ", in a loop" : "";
  const slices = [
    ...plan.openSlices.map((slice) => `    ${slice.id}  ${slice.state}${slice.source === "unconfirmed" ? ", unconfirmed" : ""}  ${slice.title}`),
    ...(plan.unreadableSlices === 0 ? [] : [`    ${count(plan.unreadableSlices, "slice")} cannot be read`]),
  ];
  return [
    heading,
    `    ${dates}${plan.unconfirmed === null ? "" : `; unconfirmed: ${plan.unconfirmed}`}`,
    ...(plan.follows === null ? [] : [`    follows ${plan.follows}${problem}`]),
    `    ${plan.goal === null ? "no goal line" : `goal: ${short(plan.goal)}`}`,
    ...(slices.length === 0 ? ["    no open slices"] : slices),
    ...extra.plan(plan.name),
  ];
}

export function planMapText(map: PlanMap, extra: PlanMapExtra = NOTHING_MORE) {
  const grouped = map.areas.some((group) => group.area !== null);
  return [
    map.note,
    ...sourceText(map.source),
    ...(map.problems === 0 ? [] : [`${count(map.problems, "plan problem")}. Run upshot plans check.`]),
    ...extra.before,
    ...map.areas.flatMap((group) => [
      "",
      ...(!grouped ? [] : [group.area === null ? "No area" : `${group.area}${group.declared ? "" : " (not declared in the index)"}`]),
      ...group.plans.flatMap((plan) => planText(plan, extra)),
    ]),
    ...(map.areas.length === 0 ? ["", "No plans."] : []),
    ...extra.after,
  ].map(printable).join("\n");
}
