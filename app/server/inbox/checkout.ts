import { createHash } from "node:crypto";
import fs from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import type { Paragraph, PlanSource } from "../../shared/plan.ts";
import { canonicalPath, loadProjectPlans, openRegistry, parseWorktreePorcelainZ, runGitText, safePlanSource } from "../library/index.ts";
import { loadedPlansSchema, readPlan } from "../plans/index.ts";
import { paragraphsIn } from "./plans.ts";
import { Refused } from "./refused.ts";
import type { PlanCopy } from "./service.ts";

/** The checkout that a command runs in, and the registered project that it belongs to. Finding it asks Git, so the server never does. */
export interface Checkout {
  projectId: string;
  /** The folder of the project's own checkout. */
  project: string;
  /** The top folder of this checkout, which may be a linked worktree. */
  top: string;
}

const resolvedSchema = z.object({ project: z.object({ id: z.string(), path: z.string() }).nullable() });
const GIT = { timeout: 10_000 };

export function findCheckout(home: string, folder: string): Checkout {
  const { project } = resolvedSchema.parse(openRegistry(home).resolve(folder));
  if (project === null) {
    throw new Refused("not-allowed", "not-registered", "This folder belongs to no registered project, or to more than one. Ask in chat, or register it with `upshot dashboard register`.");
  }
  const top = runGitText(folder, ["rev-parse", "--show-toplevel"], [], GIT).replace(/\r?\n$/, "");
  return { projectId: project.id, project: project.path, top: canonicalPath(top) };
}

/** Tells whether one version of the plan has a paragraph. */
type Version = (paragraph: Paragraph) => boolean;

/**
 * Checks that the checkout has the plan, and returns what reads it, with the versions that the waiting comments were
 * written on. That asks Git, so it runs only when there is a comment.
 */
export function planReader({ projectId, project, top }: Checkout, plan: string): (sources: readonly PlanSource[]) => PlanCopy {
  const versionOf = (text: string, index: string): Version => paragraphsIn(readPlan({ name: plan, text }, index).blocks);
  const versionIn = (folder: string): Version | null => {
    const files = readFiles(folder, plan);
    return files === null ? null : versionOf(files.text, files.index);
  };
  const read = () => {
    const version = versionIn(top);
    if (version === null) throw new Refused("not-found", "no-plan", "This checkout has no plan with that name in docs/plans/.");
    return version;
  };
  read();
  return (sources) => {
    const has = read();
    // The default version can differ from the project's own files, when its checkout is behind.
    const loaded = loadedPlansSchema.nullable().parse(loadProjectPlans(project).loaded);
    const saved = loaded?.plans.find(({ name }) => name === plan);
    const inDefault = loaded === null || saved === undefined ? null : versionOf(saved.text, loaded.indexText);
    const own = worktreeId(top);
    const others = new Set(sources.flatMap((source) => source.kind === "worktree" && source.id !== own ? [source.id] : []));
    const { folders, complete } = others.size === 0 ? { folders: new Map<string, string>(), complete: false } : worktreesOf(project);
    const inWorktrees = new Map<string, Version | null>([[own, has], ...[...others].flatMap((id): [string, Version | null][] => {
      const folder = folders.get(id);
      return folder === undefined ? [] : [[id, versionIn(folder)]];
    })]);
    return {
      projectId, plan, has,
      fateOf: ({ source, paragraph }) => {
        // A comment whose worktree is gone belongs to the default version, as it does in the server.
        // One that is there but was not read got its comment a moment ago, so that comment waits for the next look.
        const isGone = source.kind === "worktree" && complete && !folders.has(source.id);
        const version = source.kind === "default" || isGone ? inDefault : inWorktrees.get(source.id) ?? null;
        if (version === null) return "unknown";
        return version(paragraph) ? "there" : isGone ? "version-gone" : "paragraph-changed";
      },
    };
  };
}

/** The plan and the index in a checkout, or null when they cannot be read. */
function readFiles(folder: string, plan: string): { text: string; index: string } | null {
  try {
    if (!safePlanSource(folder)) return null;
    return { text: fs.readFileSync(join(folder, "docs", "plans", plan), "utf8"), index: fs.readFileSync(join(folder, "docs", "plans.md"), "utf8") };
  } catch {
    return null;
  }
}

const listedSchema = z.array(z.object({ path: z.string(), prunable: z.boolean() }));

/** The folders of the repository's worktrees by their IDs. `complete` means that one which is not there is gone. */
function worktreesOf(project: string): { folders: Map<string, string>; complete: boolean } {
  const folders = new Map<string, string>();
  try {
    const listed = listedSchema.parse(parseWorktreePorcelainZ(runGitText(project, ["worktree", "list", "--porcelain", "-z"], [], GIT)));
    let complete = true;
    for (const { path } of listed.filter(({ prunable }) => !prunable)) {
      try {
        const folder = canonicalPath(path);
        folders.set(worktreeId(folder), folder);
      } catch {
        // Such as a locked worktree on a drive that is not connected. Its ID is not known then.
        complete = false;
      }
    }
    return { folders, complete };
  } catch {
    return { folders, complete: false };
  }
}

/** The same ID as in the project's section. */
function worktreeId(folder: string): string {
  return createHash("sha256").update(folder).digest("hex");
}
