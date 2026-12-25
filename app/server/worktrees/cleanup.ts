import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, rmdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import { openOwnershipLedger } from "../routing/index.ts";
import { candidateId, check, directory, identify, observations, reliable, store, type Apply, type Evidence, type Journal } from "./journal.ts";
import { inspect } from "./manifest.ts";
import { local, metadata, same, Scan } from "./paths.ts";
import { leftovers, readTracked, saveTracked } from "./tracked.ts";
import { clean, GitNotStarted, isolated, live, merged, registry, remains, removeCheckout } from "./verify.ts";

type Store = NonNullable<ReturnType<typeof store>>;

/** How long a look at a few records may take. A person waits for it, also on a busy computer. */
const LOOK_LIMIT = 30_000;

function verifyOwner(common: string, input: Evidence, data?: Journal) {
  const ownership = join(common, "upshot", "ownership");
  const task = join(ownership, createHash("sha256").update(input.task).digest("hex"));
  const scan = new Scan(100_000, LOOK_LIMIT);
  if (metadata(ownership)) directory(ownership, scan);
  if (metadata(task)) directory(task, scan);
  check(input.route !== null || !metadata(task), "Reconcile the recorded assignment first.");
  if (input.route) {
    const identity = scan.gitFile(join(ownership, "identity"));
    check(identity && identity.isFile() && metadata(task), "Missing ownership history.");
    check(identity.size === 36n, "Unexpected size of the ownership identity file.");
    for (const name of scan.children(task)) {
      const stat = scan.gitFile(join(task, name));
      check(stat && stat.isFile() && stat.size <= 1024n * 1024n, "Invalid ownership history.");
    }
    const record = openOwnershipLedger(common, { create: false }).read(input.task);
    check(record?.state === "active" && record.kind === "work" && record.token === input.route.token &&
      record.attempt === input.route.attempt && record.owner === input.owner && record.grant.source === input.authority &&
      record.revision.commit === input.head && record.revision.branch === input.branch && record.revision.dirty === null,
    "Reconcile the active assignment, revision and authority first.");
    const recorded = record.revision.pr;
    if (recorded && "pr" in input) {
      check(recorded.id === input.pr && recorded.head === input.pushedHead, "The assignment records pull request " +
        recorded.id + " at " + recorded.head + ", not " + input.pr + " at " + input.pushedHead + ". Reconcile them first.");
    }
  }
  if (!data) return;
  check(data.task === input.task && data.authority === input.authority && data.tree === input.tree &&
    data.id === input.id && data.branch === input.branch && !!data.route === !!input.route, "Run binding changed.");
  if (data.owner === input.owner) {
    check(data.attempt === input.attempt && isDeepStrictEqual(data.process, input.process) &&
      data.route?.attempt === input.route?.attempt && !("previous" in input), "Stale attempt.");
    data.route = input.route;
    return;
  }
  check(input.action === "apply" && input.previous && input.attempt !== data.attempt, "Missing successor evidence.");
  const prior = input.previous;
  check(prior.owner === data.owner && prior.attempt === data.attempt && isDeepStrictEqual(prior.route, data.route) &&
    isDeepStrictEqual(data.process, prior.process), "Outgoing attempt changed.");
  if (data.route) {
    check(prior.state === "reconciled" && input.route?.attempt === data.route.attempt && input.route.token !== data.route.token,
      "Reconcile routed ownership first.");
  } else {
    check(prior.state === "session-exited" || (prior.state === "process-terminated" && prior.process), "Confirm owner and child exit.");
  }
  data.owner = input.owner;
  data.attempt = input.attempt;
  data.route = input.route;
  if (input.process) data.process = input.process;
  else delete data.process;
}

/** Report disk and registration independently, even if Git stopped mid-removal. */
function remaining(repo: string, home: string, data: Journal, input: Apply) {
  const paths = new Set([data.tree, data.location, ...input.checked.filter(path => dirname(path) === dirname(data.tree))]);
  const details = [];
  for (const path of paths) {
    const entries = [];
    try {
      const scan = new Scan(100, 1000);
      check(directory(dirname(path), scan, true) === data.parent, "Changed parent.");
      if (!metadata(path)) {
        details.push({ path, absent: true });
        continue;
      }
      check(directory(path, scan, true) === data.checkout, "Reused.");
      for (const name of scan.children(path)) entries.push(name);
      details.push({ path, entries });
    } catch {
      details.push({ path, entries, incomplete: true });
    }
  }
  try {
    return { details, git: registry(repo, home).rows.filter(row => paths.has(row.path) || row.branchRef === data.branch) };
  } catch {
    return { details, git: "Registration could not be verified." };
  }
}

/** A missing path means a finished removal only when the checkout was not renamed beside it. */
function moved(data: Journal) {
  const parent = dirname(data.tree);
  const found: string[] = [];
  try {
    const scan = new Scan(100_000, 30_000);
    const device = metadata(parent)?.dev;
    for (const name of scan.children(parent)) {
      const path = join(parent, name);
      const stat = metadata(path);
      check(stat && stat.dev === device && !scan.mounted(path), "Unreadable or mounted: " + path);
      if (!stat.isDirectory() || !data.checkout.startsWith([stat.dev, stat.ino, ""].join("/"))) continue;
      reliable(path, stat);
      if (identify(stat) === data.checkout) found.push(path);
    }
    check(found.length < 2, "More than one folder has its identity: " + found.join(", "));
    return found[0];
  } catch (error) {
    throw new Error("Cannot rule out that the checkout moved within its folder. " + (error instanceof Error ? error.message : ""), { cause: error });
  }
}

/** Observations expire by the clock, or by how long this command has run. A clock set back extends neither. */
function observed({ observedAt }: Evidence) {
  const start = performance.now();
  const taken = Date.now() - observedAt;
  return () => {
    const age = Date.now() - observedAt;
    return Math.min(taken, age) >= 0 && Math.max(age, taken + performance.now() - start) <= 300_000;
  };
}
type Current = ReturnType<typeof observed>;

function fresh(current: Current) {
  check(current(), "Refresh local, host and process observations.");
}

function apply(repo: string, home: string, input: Apply, data: Journal, journal: Store, target: string, current: Current) {
  const full = input.action === "apply";
  const { tree } = data;
  const state = registry(repo, home);
  const path = input.checked.at(-1) ?? "";
  check(path && input.checked[0] === tree && (input.checked.length === 1 || path !== tree) &&
    dirname(path) === dirname(tree) && candidateId(state.primary, path) === target, "Check both original and current paths.");
  check(data.release?.pushedHead === input.head && data.head === input.head && data.release.pr === input.pr &&
    data.phase !== "open" && data.phase !== "sealed", "Expected a completed release for this PR and revision.");
  check(full || (repo === state.primary && path === tree && ["released", "outputs", "empty"].includes(data.phase)),
    "Output-only cleanup requires the primary checkout and original owner.");
  if (path !== tree) check(directory(dirname(tree), state.scan) === data.parent, "Parent or repository changed.");
  // A remnant can be renamed again. It counts only when the last recorded path is gone.
  check(data.location === tree || data.location === path || (metadata(path) && !metadata(data.location)),
    "Recovery location changed. The last recorded path is " + data.location + ".");
  const registered = state.rows.some(row => same(row.path, path));
  const retry = data.phase === "removing" || data.phase === "outputs";
  const empty = data.phase === "empty" || data.phase === "finishing";
  const file = journal.manifest(data.run);
  const receipt = journal.receipt(data, "checked");
  const tracked = journal.receipt(data, "tracked");
  // Only a Git removal that began explains a checkout or registration that is not whole.
  let begun = full && (data.phase === "removing" || data.phase === "finishing") ? readTracked(tracked) : null;
  function recheck() {
    const now = registry(repo, home);
    check(directory(journal.common, now.scan) === data.common && directory(dirname(tree), now.scan) === data.parent,
      "Parent or repository changed.");
    isolated(path, now, home);
    if (registered) {
      check(tree === path && (begun ? remains : live)(now, tree, data.branch, data.head) === data.admin, "Registration changed.");
    } else {
      check(full && !now.rows.some(row => same(row.path, tree) || same(row.path, path) || row.branchRef === data.branch)
        && (tree === path || !metadata(tree)), "Registration or original path reused.");
    }
    merged(repo, input);
    verifyOwner(journal.common, input);
    fresh(current);
    if (metadata(path)) check(directory(path, now.scan) === data.checkout, "Checkout identity changed.");
  }
  if (path !== tree && !metadata(path) && metadata(tree)) {
    check(moved(data) !== tree, "The checkout is back at its original path. Give only " + tree + " in checked, and use ID " + data.id + ".");
  }
  recheck();
  const retire = () => {
    for (const name of [file, receipt.path, tracked.path]) if (metadata(name)) unlinkSync(name);
  };
  const finish = (removed: boolean) => {
    check(!metadata(path) && !metadata(tree) && !registry(repo, home).rows.some(row => same(row.path, path) || same(row.path, tree)),
      "Checkout or registration remains.");
    // What this call removed on fresh observations is a fact. Any other completion also records who claims it.
    if (!removed) fresh(current);
    data.phase = "done";
    data.seal = null;
    journal.save(data);
    retire();
  };
  if (!metadata(path)) {
    check((!registered || begun) && full && (data.phase === "removing" || data.phase === "finishing" || data.phase === "done") && path === data.location,
      "Missing checkout without matching removal intent.");
    const aside = moved(data);
    if (aside) {
      check(!registered, "The checkout moved to " + aside + ", but Git still has it at " + tree + ". Rename it back and repeat.");
      throw new Error("The checkout moved to " + aside + ". Give the original path and that one in checked, and use ID " + candidateId(state.primary, aside) + ".");
    }
    if (registered) {
      fresh(current);
      removeCheckout(repo, tree);
    }
    finish(registered);
    return { phase: data.phase };
  }
  check(data.phase !== "done", "Completed checkout path reused.");
  // When Git removed nothing, verify the whole checkout as before its first try.
  const isWhole = begun ? leftovers(data, path, begun) === begun.size : false;
  if (isWhole && registered) begun = null;
  const left = begun;
  if (!left) clean(data, path, registered, empty);
  const pass = empty || left ? null : inspect(data, path, file, false, retry, receipt);
  let unfinished = pass?.entries ? pass : null;
  try {
    fresh(current);
    recheck();
    if (left) leftovers(data, path, left);
    else clean(data, path, registered, empty);
    fresh(current);
    data.location = path;
    data.phase = full ? (empty ? "finishing" : "removing") : (empty ? "empty" : "outputs");
    journal.save(data);
    pass?.remove(() => { fresh(current); });
    if (left) leftovers(data, path, left, () => { fresh(current); });
    unfinished = null;
    recheck();
    const entries = left ? null : clean(data, path, registered, true);
    fresh(current);
    if (!full) {
      data.phase = "empty";
      data.seal = null;
      journal.save(data);
      retire();
    } else {
      if (registered && entries) {
        saveTracked(tracked, entries, () => { fresh(current); });
        // Nothing may come between the list and Git: the list says that Git began.
        try {
          removeCheckout(repo, tree);
        } catch (error) {
          if (error instanceof GitNotStarted) unlinkSync(tracked.path);
          throw error;
        }
      } else {
        check(directory(path, new Scan(100, LOOK_LIMIT)) === data.checkout, "Remnant changed.");
        rmdirSync(path);
        if (registered) removeCheckout(repo, tree);
      }
      finish(true);
    }
    return { phase: data.phase, bytes: pass?.bytes ?? 0, files: pass?.files ?? 0, entries: pass?.entries ?? 0 };
  } catch (error) {
    if (!unfinished || current()) throw error;
    // Reading the files can take longer than observations last. Keep that work, never the observations.
    const kept = unfinished.keep(receipt);
    throw new Error((error instanceof Error ? error.message : "Verification failed.") + kept, { cause: error });
  } finally {
    pass?.close();
  }
}

function record(repo: string, home: string, journal: Store, input: Exclude<Evidence, Apply>, current: Current) {
  const state = registry(repo, home);
  const { tree, branch, head } = input;
  isolated(tree, state, home);
  const parent = directory(dirname(tree), state.scan);
  const checkout = directory(tree, state.scan);
  const admin = live(state, tree, branch, head);
  if (input.action === "begin") {
    verifyOwner(journal.common, input);
    for (const { run } of journal.runs()) {
      const previous = journal.read(run);
      check(previous.phase === "done" || previous.checkout !== checkout, "Checkout already has a run.");
    }
    const outputs = input.disposable.map(name => {
      const path = join(tree, name);
      check(!metadata(path), "Pre-existing output: " + path);
      return { name, path };
    });
    fresh(current);
    const roots = outputs.map(({ name, path }) => {
      mkdirSync(path, { mode: 0o700 });
      return { name, identity: directory(path, state.scan) };
    });
    const run = randomUUID();
    journal.save({ id: input.id, tree, branch, head, task: input.task, authority: input.authority,
      owner: input.owner, attempt: input.attempt, route: input.route, process: input.process,
      version: 1, run, common: journal.identity, parent, checkout, admin, roots,
      phase: "open", release: null, seal: null, location: tree });
    return { run, phase: "open" };
  }
  const data = journal.read(input.run);
  verifyOwner(journal.common, input, data);
  check(parent === data.parent && checkout === data.checkout && admin === data.admin, "Run directory changed.");
  fresh(current);
  data.head = head;
  const file = journal.manifest(data.run);
  if (input.action === "release") {
    check(data.phase === "sealed" && head === input.pushedHead && metadata(file), "Seal and confirm the last push first.");
    data.release = { pushedHead: head, pr: input.pr };
    data.phase = "released";
    journal.save(data);
    return { run: data.run, phase: data.phase };
  }
  const capture = input.action === "seal";
  check(data.phase === (capture ? "open" : "sealed"), "Unexpected seal state.");
  if (capture) {
    data.phase = "capturing";
    journal.save(data);
  }
  const pass = inspect(data, tree, file, capture, false);
  try {
    data.phase = capture ? "sealed" : "open";
    data.seal = capture ? pass.seal : null;
    journal.save(data);
    return { run: data.run, phase: data.phase, bytes: pass.bytes, files: pass.files, entries: pass.entries };
  } finally {
    pass.close();
  }
}

export function cleanup(root: string, userHome: string, action: string, target: string | undefined, raw: unknown) {
  const input = observations.parse(raw);
  const repo = local.parse(root);
  const home = local.parse(userHome);
  const current = observed(input);
  const { primary, scan } = registry(repo, home);
  check(input.action === action && input.id === candidateId(primary, input.tree) && !same(repo, input.tree), "Wrong candidate or operation.");
  fresh(current);
  // A run without reliable identities could never be applied. Say so before creating its records or outputs.
  if (input.action === "begin") for (const path of [dirname(input.tree), input.tree]) directory(path, scan);
  const journal = store(primary, scan, input.action === "begin");
  check(journal, "Missing cleanup journal.");
  const unlock = journal.lock();
  try {
    fresh(current);
    if (input.action !== "apply" && input.action !== "outputs") return record(repo, home, journal, input, current);
    check(target, "Expected one candidate.");
    const data = journal.read(input.run);
    try {
      verifyOwner(journal.common, input, data);
      return apply(repo, home, input, data, journal, target, current);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Verification failed.";
      throw new Error(reason + " Inspect " + JSON.stringify(remaining(repo, home, data, input)));
    }
  } finally {
    unlock();
  }
}
