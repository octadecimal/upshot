import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import type { PlanSource } from "../../shared/plan.ts";
import { loadProjectPlans, openRegistry, runGitText, safePlanSource } from "../library/index.ts";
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
  return { projectId: project.id, project: project.path, top: realpathSync.native(top) };
}

/** Checks that the checkout has the plan, and returns what reads it. That asks Git, so it runs only when there is a comment. */
export function planReader({ projectId, project, top }: Checkout, plan: string): () => PlanCopy {
  const read = () => {
    try {
      if (!safePlanSource(top)) throw new Error("The plans folder leads somewhere else.");
      return { text: readFileSync(join(top, "docs", "plans", plan), "utf8"), index: readFileSync(join(top, "docs", "plans.md"), "utf8") };
    } catch {
      throw new Refused("not-found", "no-plan", "This checkout has no plan with that name in docs/plans/.");
    }
  };
  read();
  const paragraphsOf = (text: string, index: string) => paragraphsIn(readPlan({ name: plan, text }, index).blocks);
  return () => {
    const { text, index } = read();
    const has = paragraphsOf(text, index);
    // The default version can differ from the project's own files, when its checkout is behind.
    const own = loadedPlansSchema.nullable().parse(loadProjectPlans(project).loaded);
    const saved = own?.plans.find(({ name }) => name === plan);
    const versions: { source: PlanSource; has: PlanCopy["has"] }[] = [];
    if (own !== null && saved !== undefined) versions.push({ source: { kind: "default" }, has: paragraphsOf(saved.text, own.indexText) });
    if (top !== project) versions.push({ source: { kind: "worktree", id: createHash("sha256").update(top).digest("hex"), branch: null }, has });
    return { projectId, plan, has, versions };
  };
}
