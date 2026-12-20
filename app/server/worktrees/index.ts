import { createHash } from "node:crypto";
import { basename, dirname, join } from "node:path";

import { list } from "./git.ts";
import { local, metadata, protectedRoot, same, Scan } from "./paths.ts";

type Registration = ReturnType<typeof list>["rows"][number];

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
      if (!stat.isDirectory() && !stat.isSymbolicLink()) continue;
      outputs.push(output);
      pending.push(output);
    }
    for (let entry = pending.pop(); entry !== undefined; entry = pending.pop()) {
      scan.timeLeft();
      if (scan.crossing(entry, device) || repositoryAt(entry)) {
        issues.add("Skipped link, mount, missing directory or nested repository.");
        continue;
      }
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
  const id = createHash("sha256").update(common + "\0" + path).digest("hex");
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

export function inventory(root: string, parents: string[], home: string, limits = { entries: 100_000, milliseconds: 10_000 }) {
  const scan = new Scan(limits.entries, limits.milliseconds);
  const { primary, rows } = list(local.parse(root), home, scan);
  const paths = new Set(rows.map((row) => row.path));
  const issues: string[] = [];
  const remnants: string[] = [];
  for (const value of parents) {
    const parent = local.parse(value);
    const sibling = rows.some((row) => !row.primary && row.verified && same(dirname(row.path), parent));
    if (protectedRoot(parent, home) || (!sibling && basename(parent) !== basename(primary))) {
      throw new Error("Expected a repository-specific worktree parent.");
    }
    try {
      checkParent(parent, rows, home, scan);
      const device = metadata(parent)?.dev;
      if (device === undefined) throw new Error("Missing parent.");
      for (const name of scan.children(parent)) {
        if (!/^.+\.removing-.+$/s.test(name)) continue;
        const child = join(parent, name);
        if (paths.has(child)) continue;
        if (scan.crossing(child, device)) {
          issues.push("Skipped link, mount or missing sibling.");
          continue;
        }
        if (!metadata(child)?.isDirectory() || repositoryAt(child)) continue;
        if (remnants.length >= 4096) throw new Error("Too many remnants.");
        paths.add(child);
        remnants.push(child);
      }
    } catch {
      issues.push("Parent inspection incomplete. Check access, location and scan limits.");
    }
  }
  const candidates = [
    ...rows.map((row) => candidate(primary, row.path, scan, row)),
    ...remnants.map((path) => candidate(primary, path, scan)),
  ];
  return { dryRun: true, complete: issues.length === 0 && candidates.every((row) => row.complete), issues, candidates };
}
