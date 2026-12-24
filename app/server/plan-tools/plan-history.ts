import { z } from "zod";
import { runGitText } from "../programs/index.ts";
import { namedRef, parsePlans, sliceFields, type PlanSlice } from "./plan-status.ts";

const INDEX = "docs/plans.md";
const PLAN_PATH = /^docs\/plans\/([a-z0-9][a-z0-9-]*\.md)$/;
const OID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const commitFields = z.tuple([
  z.string().regex(OID),
  z.string().transform((parents) => parents === "" ? [] : parents.split(" ")).pipe(z.array(z.string().regex(OID))),
  z.iso.datetime({ offset: true }).transform((date) => new Date(date).toISOString()),
  z.string(),
]);
type ReadGit = (args: readonly string[]) => string;

export interface SliceDelivery {
  commit: string;
  pr: number | "unknown";
  mergedAt: string;
  revertedBy: string | null;
}
export interface PlanChangeDates {
  firstChangedAt: string;
  lastChangedAt: string;
}
interface Revert { commit: string; position: number }
interface Delivery extends SliceDelivery { position: number; revert: Revert | undefined }
interface Commit { oid: string; parents: string[]; date: string; message: string; order: number }
interface PathChange { path: string; deleted: boolean }
export interface DefaultPlanHistory {
  tip: string;
  dates: ReadonlyMap<string, PlanChangeDates>;
  hasPlan(name: string): boolean;
  slice(slice: PlanSlice): { deliveries: SliceDelivery[]; revert: string | null };
}

function defaultTip(read: ReadGit) {
  const refs = read([
    "for-each-ref", "--format=%(refname)%00%(objectname)%00%(objecttype)%00%(symref)",
    "refs/remotes/origin/HEAD", "refs/remotes/origin/main", "refs/remotes/origin/master",
    "refs/heads/main", "refs/heads/master",
  ]);
  const commits = new Map<string, string>();
  for (const line of refs.trimEnd().split("\n")) {
    const [ref, oid, type, symbolic] = line.split("\0");
    if (ref === undefined || oid === undefined || type !== "commit" || !OID.test(oid)) continue;
    if (ref === "refs/remotes/origin/HEAD" && /^refs\/remotes\/origin\/(?!HEAD$)\S+$/.test(symbolic ?? "")) return oid;
    commits.set(ref, oid);
  }
  const remote = [commits.get("refs/remotes/origin/main"), commits.get("refs/remotes/origin/master")];
  if (remote.some(Boolean)) return exactlyOne(remote);
  return read(["remote"]).trim() === "" ? exactlyOne([commits.get("refs/heads/main"), commits.get("refs/heads/master")]) : null;
}

function exactlyOne(values: (string | undefined)[]) {
  const present = values.filter((value) => value !== undefined);
  return present.length === 1 ? present[0] ?? null : null;
}

function readCommits(read: ReadGit, tip: string) {
  const fields = read(["log", "--topo-order", "--no-notes", "--no-show-signature", "--format=%H%x00%P%x00%cI%x00%B", "-z", tip, "--"]).split("\0");
  fields.pop();
  const commits = new Map<string, Commit>();
  for (let index = 0; index < fields.length; index += 4) {
    const [oid, parents, date, message] = commitFields.parse(fields.slice(index, index + 4));
    commits.set(oid, { oid, parents, date, message, order: index / 4 });
  }
  return commits;
}

function readChanges(read: ReadGit, tip: string) {
  const fields = read([
    "log", "--root", "--first-parent", "--full-history", "--diff-merges=first-parent", "--no-renames",
    "--no-color", "--no-follow", "--no-ext-diff", "--no-textconv", "--no-notes", "--no-show-signature",
    "--format=%x00%H", "--name-status", "-z", tip, "--", INDEX, "docs/plans/",
  ]).split("\0");
  const changes = new Map<string, PathChange[]>();
  let current: PathChange[] | undefined;
  for (let index = 0; index < fields.length - 1; index += 1) {
    const field = fields[index];
    if (field === "") {
      const oid = z.string().regex(OID).parse(fields[++index]);
      current = [];
      changes.set(oid, current);
    } else {
      const status = z.enum(["A", "D", "M", "T"]).parse(field?.trim());
      const path = z.string().min(1).parse(fields[++index]);
      if (path === INDEX || PLAN_PATH.test(path)) current?.push({ path, deleted: status === "D" });
    }
  }
  return changes;
}

function pullRequest(message: string) {
  const subject = message.split("\n", 1)[0] ?? "";
  const token = /^Merge pull request #(\d+)\b/.exec(subject)?.[1] ?? / \(#(\d+)\)$/.exec(subject)?.[1];
  const number = Number(token);
  return Number.isSafeInteger(number) && number > 0 ? number : "unknown";
}

function integrate(commits: Map<string, Commit>, tip: string) {
  const at = (oid: string) => {
    const commit = commits.get(oid);
    if (commit === undefined) throw new Error("Incomplete default branch history");
    return commit;
  };
  const firstParents: Commit[] = [];
  for (let oid: string | undefined = tip; oid !== undefined;) {
    const commit = at(oid);
    firstParents.push(commit);
    oid = commit.parents[0];
  }

  const seen = new Set<string>();
  return firstParents.reverse().map((commit) => {
    // Walk each side commit once, when it first becomes reachable from the default branch.
    const side: Commit[] = [];
    const pending = commit.parents.slice(1);
    while (pending.length > 0) {
      const oid = pending.pop();
      if (oid === undefined || seen.has(oid)) continue;
      const member = at(oid);
      seen.add(oid);
      side.push(member);
      pending.push(...member.parents);
    }
    seen.add(commit.oid);
    return { commit, members: [commit, ...side.sort((a, b) => a.order - b.order)] };
  });
}

const REVERT = /^This reverts commit ([0-9a-f]{40}|[0-9a-f]{64})(?:\.|, reversing)\s*$/m;

function latestRevert(entries: readonly Delivery[], before = Infinity) {
  let latest: Revert | undefined;
  for (const { revert } of entries) {
    if (revert && revert.position < before && (latest === undefined || revert.position > latest.position)) latest = revert;
  }
  return latest;
}

function readReverts(integrations: ReturnType<typeof integrate>) {
  const reverts = new Map<string, Revert>();
  const located = new Map(integrations.flatMap(({ members }, position) => members.map((member) => [member.oid, { member, position }])));
  for (let position = integrations.length - 1; position >= 0; position -= 1) {
    const integration = integrations[position];
    if (integration === undefined) continue;
    for (const member of integration.members) {
      const target = REVERT.exec(member.message)?.[1];
      const location = target === undefined ? undefined : located.get(target);
      if (target === undefined || location === undefined || location.position > position || location.member.order <= member.order ||
          reverts.has(member.oid) || reverts.has(target)) continue;
      reverts.set(target, { commit: integration.commit.oid, position });
    }
  }
  return reverts;
}

function collectHistory(read: ReadGit, tip: string): DefaultPlanHistory {
  const integrations = integrate(readCommits(read, tip), tip);
  const changes = readChanges(read, tip);
  const reverts = readReverts(integrations);
  const deliveries = new Map<string, Delivery[]>();
  const revertedPrs = new Map<number, Revert>();
  const dates = new Map<string, PlanChangeDates>();
  const versions = new Map<string, string>();
  const parsedPlans = new Map<string, PlanSlice[]>();

  function planAtVersion(name: string) {
    const path = "docs/plans/" + name;
    const version = versions.get(path);
    if (version === undefined) return [];
    const index = versions.get(INDEX);
    const key = name + ":" + version + ":" + (index ?? "");
    const cached = parsedPlans.get(key);
    if (cached !== undefined) return cached;
    const options = index === undefined ? undefined : { fields: sliceFields(read(["show", index + ":" + INDEX])).fields };
    const [plan] = parsePlans([{ name, text: read(["show", version + ":" + path]) }], options);
    const slices = plan?.slices ?? [];
    parsedPlans.set(key, slices);
    return slices;
  }

  const earliestRevertByPlan = new Map<string, number>();
  const resolvedReverts = new Map<string, { revert: Revert; slice: PlanSlice }>();
  for (const [position, { commit, members }] of integrations.entries()) {
    const pr = pullRequest(commit.message);
    const mergeRevert = reverts.get(commit.oid);
    if (pr !== "unknown" && mergeRevert) revertedPrs.set(pr, mergeRevert);
    const claimed = new Map<string, Delivery>();
    for (const member of members) {
      if (REVERT.test(member.message)) continue;
      for (const match of member.message.matchAll(/^Slice(?:-part)?: ([^\s]+)[ \t]*$/gm)) {
        const ref = match[1] ?? "";
        const parts = namedRef(ref);
        if (parts === undefined) continue;
        const slice = planAtVersion(parts.plan + ".md").find((candidate) => candidate.ref === ref);
        if (slice?.state !== "authorized" && slice?.state !== "in progress") continue;
        const earlierRevert = latestRevert(deliveries.get(ref) ?? [], position);
        if (earlierRevert && resolvedReverts.get(ref)?.revert !== earlierRevert) continue;
        const revert = mergeRevert ?? reverts.get(member.oid);
        if (revert) {
          const name = parts.plan + ".md";
          earliestRevertByPlan.set(name, Math.min(earliestRevertByPlan.get(name) ?? Infinity, revert.position));
        }
        const previous = claimed.get(ref);
        if (previous === undefined || (!previous.revert && revert)) {
          claimed.set(ref, { commit: commit.oid, pr, mergedAt: commit.date, revertedBy: revert?.commit ?? null, position, revert });
        }
      }
    }
    for (const [ref, delivery] of claimed) {
      const entries = deliveries.get(ref) ?? [];
      entries.push(delivery);
      deliveries.set(ref, entries);
    }
    const pathChanges = changes.get(commit.oid) ?? [];
    // Once the plan explicitly picks a different non-merged state after a revert, use that decision.
    const previousPlans = new Map<string, PlanSlice[]>();
    for (const { path } of pathChanges) {
      const name = PLAN_PATH.exec(path)?.[1];
      if (name && (earliestRevertByPlan.get(name) ?? Infinity) < position) {
        previousPlans.set(name, planAtVersion(name));
      }
    }
    for (const { path, deleted } of pathChanges) {
      if (deleted) versions.delete(path);
      else versions.set(path, commit.oid);
      const name = PLAN_PATH.exec(path)?.[1];
      if (name !== undefined) {
        dates.set(name, { firstChangedAt: dates.get(name)?.firstChangedAt ?? commit.date, lastChangedAt: commit.date });
      }
    }
    for (const [name, previous] of previousPlans) {
      for (const slice of planAtVersion(name)) {
        const old = previous.find(({ ref }) => ref === slice.ref);
        const revert = latestRevert(deliveries.get(slice.ref) ?? [], position);
        if (revert && slice.state !== "merged" &&
            (old?.state !== slice.state || old.authorizedOn !== slice.authorizedOn)) {
          resolvedReverts.set(slice.ref, { revert, slice });
        }
      }
    }
  }

  return {
    tip,
    dates,
    hasPlan: (name) => versions.has("docs/plans/" + name),
    slice(slice) {
      const entries = deliveries.get(slice.ref) ?? [];
      const latest = entries.at(-1);
      const reverted = latestRevert(entries);
      const resolved = resolvedReverts.get(slice.ref);
      const resolutionMatches = resolved !== undefined && resolved.revert === reverted &&
        resolved.slice.state === slice.state && resolved.slice.authorizedOn === slice.authorizedOn;
      const legacy = slice.prs.map((pr) => revertedPrs.get(pr)).filter((revert) => revert !== undefined);
      const matchingRevert = [...legacy, ...(reverted && !resolutionMatches ? [reverted] : [])]
        .sort((a, b) => b.position - a.position)[0];
      return {
        deliveries: entries.map(({ commit, pr, mergedAt, revertedBy }) => ({ commit, pr, mergedAt, revertedBy })),
        revert: matchingRevert && matchingRevert.position >= (latest?.position ?? 0) ? matchingRevert.commit : null,
      };
    },
  };
}

/** Reads one complete local default-branch snapshot. Null means the history cannot authorize a start. */
export function readDefaultPlanHistory(root: string, knownTip?: string): DefaultPlanHistory | null {
  const deadline = Date.now() + 10_000;
  const read: ReadGit = (args) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("Default branch history read timed out");
    return runGitText(root, ["--no-replace-objects", ...args], [], { timeout: remaining, repositoryOnly: true });
  };
  try {
    if (read(["rev-parse", "--is-shallow-repository", "--show-prefix"]).trim() !== "false") return null;
    const tip = knownTip === undefined ? defaultTip(read) : z.string().regex(OID).parse(knownTip);
    return tip === null ? null : collectHistory(read, tip);
  } catch {
    return null;
  }
}
