import { z } from "zod";
import { planNameSchema } from "../../shared/values.ts";
import { runGitBuffer, runGitText, type GitOptions } from "../programs/index.ts";
import { parsePlans, sliceFields, type PlanSlice } from "./plan-status.ts";

const INDEX = "docs/plans.md";
const PLAN_DIR = "docs/plans/";
const OID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const MAX_BLOBS = 2000;
const MAX_BLOB_BYTES = 1024 * 1024;
const MAX_BLOB_BATCH = 16 * MAX_BLOB_BYTES;
const HISTORY_CACHE_SIZE = 8;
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
  partial?: true;
}
export interface PlanChangeDates {
  firstChangedAt: string;
  lastChangedAt: string;
}
interface Revert { commit: string; position: number }
interface Delivery extends SliceDelivery { position: number; revert: Revert | undefined }
interface Commit { oid: string; parents: string[]; date: string; message: string; order: number }
interface PathChange { path: string; before: string; blob: string | null; renamed: boolean }
interface PlanVersion { id: number; name: string; blob: string; commit: string; dates: PlanChangeDates }
/** A branch of `origin`, as last fetched. */
export interface SliceBranch {
  name: string;
  lastCommitAt: string;
}
export interface DefaultPlanHistory {
  tip: string;
  dates: ReadonlyMap<string, PlanChangeDates>;
  issue(name: string): string | null;
  slice(slice: PlanSlice): { deliveries: SliceDelivery[]; delivered: boolean; revert: string | null };
  /** The pushed `<plan>-<id>` branch, also behind a prefix. It shows that work has started, never that it is open to start. */
  branch(slice: PlanSlice): SliceBranch | null;
}

function defaultBranch(read: ReadGit) {
  const refs = read([
    "for-each-ref", "--format=%(refname)%00%(objectname)%00%(objecttype)%00%(symref)",
    "refs/remotes/origin/HEAD", "refs/remotes/origin/main", "refs/remotes/origin/master",
    "refs/heads/main", "refs/heads/master",
  ]);
  const commits = new Map<string, string>();
  for (const line of refs.split(/\r?\n/)) {
    const [ref, oid, type, symbolic] = line.split("\0");
    if (ref === undefined || oid === undefined || type !== "commit" || !OID.test(oid)) continue;
    if (ref === "refs/remotes/origin/HEAD") {
      return symbolic && /^refs\/remotes\/origin\/(?!HEAD$)\S+$/.test(symbolic)
        ? { tip: oid, branch: symbolic.slice("refs/remotes/".length) }
        : null;
    }
    commits.set(ref, oid);
  }
  // A dangling symbolic ref is omitted by for-each-ref. Only an absent HEAD allows a fallback.
  try {
    if (read(["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]).trim() !== "") return null;
  } catch (error) {
    if (!(error instanceof Error && "status" in error && error.status === 1)) throw error;
  }
  const remote = candidates("refs/remotes/", ["origin/main", "origin/master"]);
  if (remote.length > 0) return remote.length === 1 ? remote[0] ?? null : null;
  if (read(["remote"]).trim() !== "" ||
      read(["for-each-ref", "--count=1", "--format=%(refname)", "refs/remotes"]).trim() !== "") return null;
  const local = candidates("refs/heads/", ["main", "master"]);
  return local.length === 1 ? local[0] ?? null : null;

  function candidates(prefix: string, branches: string[]) {
    return branches.flatMap((branch) => {
      const tip = commits.get(prefix + branch);
      return tip === undefined ? [] : [{ tip, branch }];
    });
  }
}

/** Resolve the same local default branch for a checkout, Hub and shared plan feeds. */
export function resolveDeliveryDefaultBranch(root: string, options: GitOptions = {}) {
  try {
    return defaultBranch((args) => runGitText(root, ["--no-replace-objects", ...args], [], { ...options, repositoryOnly: true }));
  } catch {
    return null;
  }
}

const branchFields = z.tuple([
  z.string().min(1),
  z.iso.datetime({ offset: true }).transform((date) => new Date(date).toISOString()),
  z.string(),
]);

function remoteBranches(read: ReadGit): SliceBranch[] {
  const prefix = "refs/remotes/origin/";
  const refs = read(["for-each-ref", "--format=%(refname)%00%(committerdate:iso-strict)%00%(symref)", prefix]);
  return refs.split(/\r?\n/).filter((line) => line !== "").flatMap((line) => {
    const [ref, lastCommitAt, symbolic] = branchFields.parse(line.split("\0"));
    return symbolic === "" ? [{ name: ref.slice(prefix.length), lastCommitAt }] : [];
  });
}

function sliceBranch(branches: readonly SliceBranch[], slice: PlanSlice) {
  const own = slice.ref.replace("/", "-");
  return branches.find(({ name }) => name === own) ?? branches.find(({ name }) => name.endsWith("/" + own)) ?? null;
}

function planName(path: string) {
  return path.startsWith(PLAN_DIR) ? planNameSchema.safeParse(path.slice(PLAN_DIR.length)).data : undefined;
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
    "log", "--root", "--first-parent", "--full-history", "--diff-merges=first-parent", "--find-renames",
    "--no-color", "--no-follow", "--no-ext-diff", "--no-textconv", "--no-notes", "--no-show-signature",
    "--format=%x00%H", "--raw", "--no-abbrev", "-z", tip, "--", INDEX, PLAN_DIR,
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
      const match = /^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([ADMTR])\d*$/.exec(field?.trim() ?? "");
      if (!match || !current) throw new Error("Invalid plan path history");
      const before = z.string().min(1).parse(fields[++index]);
      const renamed = match[5] === "R";
      const path = renamed ? z.string().min(1).parse(fields[++index]) : before;
      if (!planName(path) && !planName(before) && path !== INDEX && before !== INDEX) continue;
      // Modes 120000 and 160000 hold pointers rather than plan text.
      const blob = /^100(?:644|755)$/.test(match[2] ?? "") ? z.string().regex(OID).parse(match[4]) : null;
      if (blob !== null || /^100(?:644|755)$/.test(match[1] ?? "")) current.push({ path, before, blob, renamed });
    }
  }
  return changes;
}

function pullRequest(message: string): SliceDelivery["pr"] {
  const subject = message.split(/\r?\n/, 1)[0] ?? "";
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

const REVERT = /^This reverts commit ([0-9a-f]{40}|[0-9a-f]{64})(?:\.|, reversing(?: changes made to [0-9a-f]{40,64}\.)?)[ \t]*$/gm;
const HOST_REVERT = /^Reverts ([\w.-]+\/[\w.-]+)#(\d+)\.?[ \t]*$/gmi;
const FIELD = /^([A-Za-z][A-Za-z0-9-]*):[ \t]+(.+?)[ \t]*$/;

function outsideFences(message: string) {
  let fence: string | undefined;
  return message.replace(/\r\n/g, "\n").split("\n").map((line) => {
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    const run = marker?.[1];
    if (fence !== undefined) {
      if (run?.startsWith(fence) && !marker?.[2]?.trim()) fence = undefined;
      return "\u0001";
    }
    if (run !== undefined) {
      fence = run;
      return "\u0001";
    }
    return line;
  }).join("\n");
}

function claims(body: string) {
  return body.replace(/^(?:[ \t]*\n)+/, "").split(/\n(?:[ \t]*\n)+/).flatMap((paragraph) => {
    const fields = paragraph.trimEnd().split("\n").map((line) => FIELD.exec(line));
    if (fields.some((field) => field === null)) return [];
    return fields.flatMap((field) => {
      const label = field?.[1];
      const ref = /^([^/]+)\/([0-9]+[a-z]?|[A-Z][a-z]?)$/.exec(field?.[2] ?? "");
      if ((label !== "Slice" && label !== "Slice-part") || ref === null) return [];
      const slug = ref[1];
      const id = ref[2];
      if (slug === undefined || id === undefined) return [];
      const name = planNameSchema.safeParse(slug + ".md").data;
      return name === undefined ? [] : [{ name, id, partial: label === "Slice-part" }];
    });
  });
}

function readMessages(commits: Map<string, Commit>, integrations: ReturnType<typeof integrate>) {
  const messages = new Map<string, {
    claims: ReturnType<typeof claims>;
    gitReverts: string[];
    hostReverts: { repository: string; pr: number }[];
  }>();
  const merged = new Map(integrations.filter(({ members }) => members.length > 1)
    .map(({ commit, members }) => [commit.oid, members.map(({ oid }) => oid)]));
  const key = ({ name, id }: { name: string; id: string }) => name + "/" + id;
  // Visit ancestors first so a revert can distinguish copied trailers from its own delivery.
  for (const commit of [...commits.values()].reverse()) {
    const body = outsideFences(commit.message);
    const gitReverts = [...body.matchAll(REVERT)].flatMap(([, target]) => target === undefined ? [] : [target]);
    const hostRefs = [...body.matchAll(HOST_REVERT)];
    const hostReverts = hostRefs.flatMap(([, repository, rawPr]) => {
      const pr = Number(rawPr);
      return repository !== undefined && Number.isSafeInteger(pr) && pr > 0
        ? [{ repository: repository.toLowerCase(), pr }] : [];
    });
    const copied = new Set(gitReverts.flatMap((target) => (merged.get(target) ?? [target])
      .flatMap((oid) => (messages.get(oid)?.claims ?? []).map(key))));
    const revertOnly = hostRefs.length > 0 || (gitReverts.length > 0 && commit.message.startsWith('Revert "'));
    messages.set(commit.oid, { claims: revertOnly ? [] : claims(body).filter((claim) => !copied.has(key(claim))), gitReverts, hostReverts });
  }
  return messages;
}

function repositoryName(read: ReadGit) {
  try {
    const url = read(["remote", "get-url", "origin"]).trim();
    return /^(?:(?:https?:\/\/|ssh:\/\/(?:[^/@]+@)?)github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i
      .exec(url)?.[1]?.toLowerCase();
  } catch {
    return undefined;
  }
}

function readReverts(integrations: ReturnType<typeof integrate>, messages: ReturnType<typeof readMessages>, repo: string | undefined) {
  const commits = new Map<string, Revert>();
  const prs = new Map<number, Revert>();
  const located = new Map(integrations.flatMap(({ members }, position) => members.map((member) => [member.oid, { member, position }])));
  const byPr = Map.groupBy(integrations, ({ commit }) => pullRequest(commit.message));
  for (let position = integrations.length - 1; position >= 0; position -= 1) {
    const integration = integrations[position];
    if (integration === undefined || commits.has(integration.commit.oid)) continue;
    const revert = { commit: integration.commit.oid, position };
    for (const member of integration.members) {
      if (commits.has(member.oid)) continue;
      const message = messages.get(member.oid);
      for (const target of message?.gitReverts ?? []) mark(target);
      for (const { repository, pr } of message?.hostReverts ?? []) {
        if (repository !== repo) continue;
        if (!prs.has(pr)) prs.set(pr, revert);
        for (const candidate of byPr.get(pr) ?? []) mark(candidate.commit.oid);
      }

      function mark(target: string | undefined) {
        const location = target === undefined ? undefined : located.get(target);
        if (target !== undefined && location !== undefined && location.position <= position &&
            location.member.order > member.order && !commits.has(target)) commits.set(target, revert);
      }
    }
  }
  return { commits, prs };
}

function batchBlobs(readBuffer: (args: readonly string[], input: Buffer) => Buffer, ids: Set<string>) {
  if (ids.size === 0) return new Map<string, string>();
  if (ids.size > MAX_BLOBS) throw new Error("Too many historical plan blobs");
  const output = readBuffer(["cat-file", "--batch"], Buffer.from([...ids].join("\n") + "\n"));
  const blobs = new Map<string, string>();
  let offset = 0;
  for (const oid of ids) {
    const newline = output.indexOf(10, offset);
    if (newline < 0) throw new Error("Incomplete plan blob batch");
    const header = /^([0-9a-f]+) blob (\d+)$/.exec(output.toString("ascii", offset, newline));
    const size = Number(header?.[2]);
    const end = newline + 1 + size;
    if (header?.[1] !== oid || !Number.isSafeInteger(size) || size < 0 || size > MAX_BLOB_BYTES || output[end] !== 10) {
      throw new Error("Unreadable or oversized historical plan blob");
    }
    blobs.set(oid, output.toString("utf8", newline + 1, end));
    offset = end + 1;
  }
  if (offset !== output.length) throw new Error("Unexpected plan blob batch data");
  return blobs;
}

function latestRevert(entries: readonly Delivery[], before: number, after: number) {
  let latest: Revert | undefined;
  for (const { position, revert } of entries) {
    if (position <= after) continue;
    if (revert && revert.position < before && (latest === undefined || revert.position > latest.position)) latest = revert;
  }
  return latest;
}

function sliceKey(version: PlanVersion, id: string) {
  return String(version.id) + "/" + id;
}

function collectHistory(
  read: ReadGit, tip: string, repo: string | undefined, readBuffer: (args: readonly string[], input: Buffer) => Buffer,
) {
  const commits = readCommits(read, tip);
  const integrations = integrate(commits, tip);
  const changes = readChanges(read, tip);
  const messages = readMessages(commits, integrations);
  const reverts = readReverts(integrations, messages, repo);
  const plans = new Map<string, PlanVersion>();
  const identities = new Map<string, PlanVersion>();
  const candidateBlobs = new Set<string>();
  const earliestReverts = new Map<number, number>();
  let nextPlanId = 0;
  let index: string | null = null;

  const steps = integrations.map(({ commit, members }) => {
    const pr = pullRequest(commit.message);
    const mergeRevert = reverts.commits.get(commit.oid);
    if (pr !== "unknown" && mergeRevert && !reverts.prs.has(pr)) reverts.prs.set(pr, mergeRevert);
    const optionsBlob = index;
    const candidates = members.flatMap((member) => (messages.get(member.oid)?.claims ?? []).flatMap(({ name, id, partial }) => {
      const version = plans.get(name);
      if (version === undefined) return [];
      const revert = mergeRevert ?? reverts.commits.get(member.oid);
      if (revert) {
        earliestReverts.set(version.id, Math.min(earliestReverts.get(version.id) ?? Infinity, revert.position));
      }
      candidateBlobs.add(version.blob);
      if (optionsBlob !== null) candidateBlobs.add(optionsBlob);
      return [{ version, id, partial, revert }];
    }));

    const updated: { old: PlanVersion; next: PlanVersion }[] = [];
    for (const change of changes.get(commit.oid) ?? []) {
      if (change.path === INDEX) index = change.blob;
      const before = planName(change.before);
      const name = planName(change.path);
      const old = before === undefined ? undefined : plans.get(before);
      const previous = before === undefined ? undefined : identities.get(before);
      if (before !== undefined && (change.renamed || change.blob === null)) plans.delete(before);
      if (before !== undefined && change.renamed) identities.delete(before);
      if (name === undefined || change.blob === null) continue;
      const next: PlanVersion = {
        id: previous?.id ?? nextPlanId++,
        name,
        blob: change.blob,
        commit: commit.oid,
        dates: { firstChangedAt: previous?.dates.firstChangedAt ?? commit.date, lastChangedAt: commit.date },
      };
      identities.set(name, next);
      plans.set(name, next);
      if (old !== undefined) updated.push({ old, next });
    }
    return { commit, pr, candidates, updated, beforeIndex: optionsBlob, afterIndex: index };
  });

  let firstPrRevert = Infinity;
  for (const { position } of reverts.prs.values()) firstPrRevert = Math.min(firstPrRevert, position);
  const mayResolve = (planId: number, position: number) =>
    Math.min(earliestReverts.get(planId) ?? Infinity, firstPrRevert) < position;
  for (const [position, step] of steps.entries()) {
    for (const { old, next } of step.updated) {
      if (!mayResolve(old.id, position)) continue;
      candidateBlobs.add(old.blob);
      candidateBlobs.add(next.blob);
      if (step.beforeIndex !== null) candidateBlobs.add(step.beforeIndex);
      if (step.afterIndex !== null) candidateBlobs.add(step.afterIndex);
    }
  }
  const blobs = batchBlobs(readBuffer, candidateBlobs);
  const parsed = new Map<string, Map<string, PlanSlice>>();
  const declared = new Map<string, ReturnType<typeof sliceFields>["fields"]>();
  function slicesAt(version: PlanVersion, optionsBlob: string | null) {
    const key = version.blob + ":" + (optionsBlob ?? "");
    const existing = parsed.get(key);
    if (existing !== undefined) return existing;
    let fields = optionsBlob === null ? undefined : declared.get(optionsBlob);
    if (optionsBlob !== null && fields === undefined) {
      fields = sliceFields(blobs.get(optionsBlob) ?? "").fields;
      declared.set(optionsBlob, fields);
    }
    const [plan] = parsePlans([{ name: version.name, text: blobs.get(version.blob) ?? "" }], fields === undefined ? undefined : { fields });
    const slices = new Map(plan?.slices.map((slice) => [slice.id, slice]));
    parsed.set(key, slices);
    return slices;
  }

  const deliveries = new Map<string, Delivery[]>();
  const resolutions = new Map<string, number>();
  function latestFullDelivery(key: string, entries: readonly Delivery[]) {
    const after = resolutions.get(key) ?? -1;
    return entries.findLast(({ partial, position }) => !partial && position > after);
  }

  function effectiveRevert(key: string, entries: readonly Delivery[], prs: readonly number[], before = Infinity) {
    const after = resolutions.get(key) ?? -1;
    const full = latestFullDelivery(key, entries);
    let latest = full === undefined ? undefined : latestRevert(entries, before, after);
    for (const pr of prs) {
      if (full === undefined && entries.some((entry) => entry.partial && entry.pr === pr)) continue;
      const revert = reverts.prs.get(pr);
      if (revert && revert.position < before && (latest === undefined || revert.position > latest.position)) latest = revert;
    }
    return latest && latest.position >= (full?.position ?? 0) &&
      latest.position > after ? latest : undefined;
  }

  for (const [position, step] of steps.entries()) {
    const claimed = new Map<string, { key: string; delivery: Delivery }>();
    for (const { version, id, partial, revert } of step.candidates) {
      const slice = slicesAt(version, step.beforeIndex).get(id);
      if (slice?.state !== "authorized" && slice?.state !== "in progress") continue;
      const key = sliceKey(version, id);
      if (effectiveRevert(key, deliveries.get(key) ?? [], [], position)) continue;
      const claimKey = partial ? key + "/part" : key;
      const previous = claimed.get(claimKey);
      if (previous === undefined || (!previous.delivery.revert && revert)) {
        claimed.set(claimKey, {
          key, delivery: {
            commit: step.commit.oid, pr: step.pr, mergedAt: step.commit.date, revertedBy: revert?.commit ?? null,
            position, revert, ...(partial ? { partial: true } : {}),
          },
        });
      }
    }
    for (const { key, delivery } of claimed.values()) {
      const entries = deliveries.get(key) ?? [];
      entries.push(delivery);
      deliveries.set(key, entries);
    }
    for (const { old, next } of step.updated) {
      if (!mayResolve(old.id, position)) continue;
      const previous = slicesAt(old, step.beforeIndex);
      for (const slice of slicesAt(next, step.afterIndex).values()) {
        const earlier = previous.get(slice.id);
        if (slice.state === "merged" || (earlier?.state === slice.state && earlier.authorizedOn === slice.authorizedOn)) continue;
        const key = sliceKey(next, slice.id);
        if (effectiveRevert(key, deliveries.get(key) ?? [], earlier?.prs ?? [], position)) resolutions.set(key, position);
      }
    }
  }

  return {
    tip,
    plans,
    dates: new Map([...plans].map(([name, version]) => [name, version.dates])),
    parents: new Map([...commits].map(([oid, commit]) => [oid, commit.parents])),
    slice: (slice: PlanSlice) => {
      const name = slice.ref.slice(0, slice.ref.lastIndexOf("/")) + ".md";
      const plan = plans.get(name);
      const key = plan === undefined ? "" : sliceKey(plan, slice.id);
      const entries = deliveries.get(key) ?? [];
      return {
        deliveries: entries.map(({ commit, pr, mergedAt, revertedBy, partial }): SliceDelivery =>
          ({ commit, pr, mergedAt, revertedBy, ...(partial ? { partial } : {}) })),
        delivered: latestFullDelivery(key, entries)?.revertedBy === null,
        revert: effectiveRevert(key, entries, slice.prs)?.commit ?? null,
      };
    },
  };
}

const cache = new Map<string, ReturnType<typeof collectHistory>>();

function sharedAncestors(read: ReadGit, source: string, tip: string, parents: ReadonlyMap<string, string[]>) {
  const found = new Set<string>();
  let pending: string[];
  try {
    pending = read(["merge-base", "--all", source, tip]).trim().split(/\s+/).filter((oid) => OID.test(oid));
  } catch {
    return found;
  }
  while (pending.length > 0) {
    const oid = pending.pop();
    if (oid === undefined || found.has(oid)) continue;
    found.add(oid);
    pending.push(...parents.get(oid) ?? []);
  }
  return found;
}

/** Read the default branch and compare its latest plan changes against the commit supplying the files. */
export function readDefaultPlanHistory(root: string, sourceCommit?: string): DefaultPlanHistory | null {
  const deadline = Date.now() + 10_000;
  const options = (): GitOptions => {
    const timeout = deadline - Date.now();
    if (timeout <= 0) throw new Error("Default branch history read timed out");
    return { timeout, repositoryOnly: true };
  };
  const read: ReadGit = (args) => runGitText(root, ["--no-replace-objects", ...args], [], options());
  try {
    if (read(["rev-parse", "--is-shallow-repository", "--show-prefix"]).trim() !== "false") return null;
    const branch = defaultBranch(read);
    if (branch === null) return null;
    const { tip } = branch;
    const repo = repositoryName(read);
    const key = JSON.stringify([root, tip, repo]);
    const data = cache.get(key) ?? collectHistory(read, tip, repo, (args, input) =>
      runGitBuffer(root, ["--no-replace-objects", ...args], input, [], { ...options(), maxBuffer: MAX_BLOB_BATCH }));
    cache.delete(key);
    cache.set(key, data);
    for (const oldest of cache.keys()) {
      if (cache.size <= HISTORY_CACHE_SIZE) break;
      cache.delete(oldest);
    }
    const { plans, parents, dates, slice } = data;
    const source = sourceCommit ?? read(["rev-parse", "--verify", "HEAD^{commit}"]).trim();
    if (!OID.test(source)) return null;
    const ancestors = source === tip ? null : sharedAncestors(read, source, tip, parents);
    // Branches move without the default branch, so they are read on every call.
    const branches = remoteBranches(read);
    return {
      tip,
      dates,
      slice,
      branch: (of) => sliceBranch(branches, of),
      issue(name) {
        const version = plans.get(name);
        if (version === undefined) return "plan is absent from the default branch";
        if (ancestors !== null && !ancestors.has(version.commit)) return "checkout lacks the latest default-branch change to this plan";
        return null;
      },
    };
  } catch {
    return null;
  }
}
