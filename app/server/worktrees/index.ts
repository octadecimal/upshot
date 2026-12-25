import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import { z } from "zod";

import { list } from "./git.ts";
import { candidateId, directory, store } from "./journal.ts";
export { cleanup } from "./cleanup.ts";
import { key, LimitReached, local, metadata, protectedRoot, same, Scan } from "./paths.ts";

type Registration = ReturnType<typeof list>["rows"][number];

const maximum = { entries: 100_000, milliseconds: 10_000 };
const request = z.object({
  root: local,
  parents: z.array(local).max(16),
  home: local,
  limits: z.strictObject({
    entries: z.int().positive().max(maximum.entries),
    milliseconds: z.int().positive().max(maximum.milliseconds),
  }),
});

function repositoryAt(path: string) {
  return !!metadata(join(path, ".git")) || (!!metadata(join(path, "HEAD")) && !!metadata(join(path, "objects")));
}

function checkParent(parent: string, rows: Registration[], home: string, scan: Scan) {
  if (!scan.directory(parent) || repositoryAt(parent)) throw new Error("Invalid parent.");
  for (let path = dirname(parent); path !== dirname(path); path = dirname(path)) {
    scan.timeLeft();
    if (same(path, home) || rows.some((row) => row.verified && same(row.path, path))) return;
    if (repositoryAt(path)) throw new Error("Parent belongs to another repository.");
  }
}

/** Estimate logical file lengths once per candidate. Shared storage need not be reclaimable. */
function estimate(path: string, scan: Scan) {
  const outputs: string[] = [];
  const issues = new Set<string>();
  const seen = new Set<string>();
  const pending: string[] = [];
  let logicalBytes = 0;
  try {
    scan.timeLeft();
    const device = metadata(path)?.dev;
    if (device === undefined) throw new Error("Missing directory.");
    for (const name of ["target", "node_modules"]) {
      const output = join(path, name);
      if (scan.mounted(output)) {
        issues.add("Skipped mounted output.");
        continue;
      }
      const stat = metadata(output);
      if (!stat) continue;
      if (stat.isSymbolicLink() || stat.dev !== device) {
        issues.add("Skipped linked or mounted output.");
        continue;
      }
      if (!stat.isDirectory()) continue;
      pending.push(output);
    }
    for (let entry = pending.pop(); entry !== undefined; entry = pending.pop()) {
      scan.timeLeft();
      if (scan.crossing(entry, device) || repositoryAt(entry)) {
        issues.add("Skipped link, mount, missing directory or nested repository.");
        continue;
      }
      if (dirname(entry) === path) outputs.push(entry);
      for (const name of scan.children(entry)) {
        const file = join(entry, name);
        if (scan.mounted(file)) {
          issues.add("Skipped mount.");
          continue;
        }
        const stat = metadata(file);
        if (!stat || stat.isSymbolicLink() || stat.dev !== device) {
          issues.add("Skipped link, mount or missing file.");
        } else if (stat.isDirectory()) {
          pending.push(file);
        } else if (stat.isFile()) {
          if (stat.nlink > 1n && stat.ino !== 0n) {
            const id = String(stat.ino);
            if (seen.has(id)) continue;
            seen.add(id);
          }
          const next = logicalBytes + Number(stat.size);
          if (!Number.isSafeInteger(next)) throw new Error("Estimate too large.");
          logicalBytes = next;
        } else issues.add("Skipped special file.");
      }
    }
  } catch {
    issues.add("Estimate truncated by a read error or scan limit.");
  }
  return { outputs, logicalBytes, complete: issues.size === 0, issues: [...issues] };
}

function candidate(common: string, path: string, scan: Scan, git?: Registration) {
  const id = candidateId(common, path);
  const verified = git?.verified === true;
  const state = !git ? "unverified" : git.primary ? "primary" : "registered";
  const size = !git || verified ? estimate(path, scan) : {
    outputs: [], logicalBytes: null, complete: false, issues: ["Missing or mismatched checkout."],
  };
  return {
    id, path, state, git: git ?? null, ...size,
    missingEvidence: [...(verified ? [] : ["repository identity"]), "ownership", "release", "cleanliness", "merge"],
    nextAction: git?.primary ? "Keep the primary checkout."
      : git?.locked ? "Check with the lock owner."
      : verified ? "Verify ownership, release, local changes and merge before cleanup."
      : "Leave in place and verify the original repository and owner.",
  };
}

export function inventory(checkout: string, folders: string[], userHome: string, budget = maximum) {
  const { root, parents, home, limits } = request.parse({ root: checkout, parents: folders, home: userHome, limits: budget });
  const scan = new Scan(limits.entries, limits.milliseconds);
  const { primary, rows } = list(root, home, scan);
  const paths = new Set(rows.map((row) => key(row.path)));
  const issues = new Set<string>();
  const remnants: string[] = [];
  const explicit = [...new Map(parents.map((path) => [key(path), path])).values()];
  for (const parent of explicit) {
    if (protectedRoot(parent, home) || protectedRoot(parent, primary) || protectedRoot(parent, tmpdir())
      || key(basename(parent)) !== key(basename(primary))) {
      throw new Error("Expected a repository-specific worktree parent.");
    }
  }
  /** Name a path that cannot be inspected and go on with the next one. */
  const attempt = (path: string, inspect: () => void) => {
    try {
      inspect();
    } catch (error) {
      if (error instanceof LimitReached) throw error;
      issues.add("Not inspected: " + path + ". Check access, location and identity.");
    }
  };
  const add = (path: string) => {
    if (remnants.length >= 4096) throw new LimitReached("Too many remnants.");
    paths.add(key(path));
    remnants.push(path);
  };
  const recorded = () => {
    const journal = store(primary, scan, false, true);
    if (!journal) return;
    const byParent = new Map<string, Set<string>>();
    for (const { run, path } of journal.runs()) attempt(path, () => {
      const data = journal.read(run);
      if (data.phase === "done") return;
      const parent = dirname(data.tree);
      attempt(parent, () => {
        if (directory(parent, scan, true) !== data.parent) throw new Error("Changed parent.");
        const ids = byParent.get(parent) ?? new Set<string>();
        ids.add(data.checkout);
        byParent.set(parent, ids);
      });
    });
    for (const [parent, ids] of byParent) attempt(parent, () => {
      for (const name of scan.children(parent)) {
        const child = join(parent, name);
        attempt(child, () => {
          if (paths.has(key(child))) return;
          if (scan.mounted(child)) throw new Error("A mount can hide a recorded checkout.");
          if (!metadata(child)?.isDirectory()) return;
          if (!ids.has(directory(child, scan, true))) return;
          if (repositoryAt(child)) throw new Error("A recorded checkout without its registration.");
          add(child);
        });
      }
    });
  };
  const named = (parent: string) => {
    checkParent(parent, rows, home, scan);
    const device = metadata(parent)?.dev;
    if (device === undefined) throw new Error("Missing parent.");
    for (const name of scan.children(parent)) {
      if (!/^.+\.removing-.+$/s.test(name)) continue;
      const child = join(parent, name);
      attempt(child, () => {
        if (paths.has(key(child))) return;
        if (scan.crossing(child, device)) throw new Error("Link, mount or missing sibling.");
        if (metadata(child)?.isDirectory() && !repositoryAt(child)) add(child);
      });
    }
  };
  try {
    attempt(join(primary, ".git", "upshot", "cleanup"), recorded);
    for (const parent of explicit) attempt(parent, () => { named(parent); });
  } catch (error) {
    if (!(error instanceof LimitReached)) throw error;
    issues.add("The search stopped at the shared time, entry or result limit. Later paths were not inspected.");
  }
  const candidates = [
    ...rows.map((row) => candidate(primary, row.path, scan, row)),
    ...remnants.map((path) => candidate(primary, path, scan)),
  ];
  return { dryRun: true, complete: issues.size === 0 && candidates.every((row) => row.complete), issues: [...issues], candidates };
}
