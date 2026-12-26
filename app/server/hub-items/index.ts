import type { z } from "zod";

import type { AvailableHub } from "../../shared/hub.ts";
import {
  archiveRequestSchema, attachRequestSchema, forgetRequestSchema, type HubItems as Kept, ITEM_CHANGED, ITEMS_PATH, itemsQuerySchema,
  keepRequestSchema, type keptAnswerSchema, PLAN_GONE,
} from "../../shared/hub-items.ts";
import { isHubSection } from "../../shared/sections.ts";
import { type Area, type AreaContext, noBody, Problem, queryOf, route } from "../http/index.ts";
import { codeOf } from "../log/index.ts";
import { HubItems } from "./records.ts";

/**
 * What a person kept and archived in the Hub, for this PC's own page only. It works without T3 actions. Nothing of it is
 * logged, not even that something was kept, and no section carries it, so no other device can get it.
 */
export function openHubItems({ data, log }: AreaContext): Area {
  const items = new HubItems(data.database);
  const forgetGone = () => {
    try {
      items.prune((project) => data.isRegistered(project));
    } catch (error) {
      // Another program holds the database, or the system cannot say whether a project is registered. The next look tries again.
      log("hub-items-not-tidied", { code: codeOf(error) });
    }
  };
  forgetGone();
  data.sections.watch(({ name }) => { if (name === "overview") forgetGone(); });

  const gone = () => new Problem(404, "project-gone", "This project is no longer registered.");
  const changed = () => new Problem(409, ITEM_CHANGED, "Another window changed this meanwhile.");

  function listOf(project: string): Kept {
    if (!data.isRegistered(project)) throw gone();
    return items.list(project);
  }

  /** The Hub that the page shows, which has the only activity that can be kept and the only plans that can be archived. */
  function hubOf(project: string): AvailableHub | null {
    const section = data.sections.get(`hub:${project}`);
    return section !== undefined && isHubSection(section) && section.data.status === "available" ? section.data : null;
  }

  function mustHavePlan(project: string, plan: string): void {
    if (hubOf(project)?.plans.some(({ name }) => name === plan) !== true) {
      throw new Problem(409, PLAN_GONE, "The Hub does not have this plan any more, so nothing was attached to it.");
    }
  }

  return {
    routes: [
      route({
        method: "GET", path: ITEMS_PATH, body: noBody,
        handle: ({ request }) => listOf(queryOf(itemsQuerySchema, request.query).project),
      }),
      route({
        method: "POST", path: `${ITEMS_PATH}/keep`, body: keepRequestSchema,
        handle: ({ body: { project, id, plan, restore } }): z.infer<typeof keptAnswerSchema> => {
          const before = listOf(project);
          const activity = hubOf(project)?.activity?.items.find((item) => item.id === id);
          // Another window can have kept it before its session record went.
          const isKept = activity === undefined && before.items.some((item) => item.id === id);
          if (isKept && plan === undefined) return { ...before, kept: id, did: "nothing" };
          if (activity === undefined && !isKept) throw new Problem(409, "activity-gone", "This work is not in the Hub's recent activity any more, so it was not kept.");
          if (plan !== undefined) mustHavePlan(project, plan);
          const isRegistered = () => data.isRegistered(project);
          const did = activity !== undefined ? items.keep(project, activity, isRegistered, plan, restore) : items.attach(project, id, { plan: plan ?? null, was: null }, isRegistered);
          if (did === "gone") throw gone();
          if (did === "changed") throw changed();
          return { ...listOf(project), ...typeof did === "string" ? { kept: id, did } : { kept: did.id, did: did.did } };
        },
      }),
      route({
        method: "POST", path: `${ITEMS_PATH}/forget`, body: forgetRequestSchema,
        handle: ({ body: { project, id, was, declined } }) => {
          listOf(project);
          if (!items.forget(project, id, was, declined)) throw changed();
          return listOf(project);
        },
      }),
      route({
        method: "POST", path: `${ITEMS_PATH}/archive`, body: archiveRequestSchema,
        handle: ({ body: { project, what } }) => {
          listOf(project);
          const isThere = !("plan" in what) || hubOf(project)?.plans.some(({ name }) => name === what.plan) === true;
          const isArchived = isThere && items.archive(project, what, () => data.isRegistered(project));
          if (isArchived === null) throw gone();
          if (!isArchived) throw new Problem(409, "not-in-hub", "The Hub does not have this any more, so it was not archived.");
          return listOf(project);
        },
      }),
      route({
        method: "POST", path: `${ITEMS_PATH}/bring-back`, body: archiveRequestSchema,
        handle: ({ body: { project, what } }) => {
          listOf(project);
          items.bringBack(project, what);
          return listOf(project);
        },
      }),
      route({
        method: "POST", path: `${ITEMS_PATH}/attach`, body: attachRequestSchema,
        handle: ({ body: { project, id, plan, was, suggestions, isUndo = false } }) => {
          listOf(project);
          if (plan !== null && !isUndo) mustHavePlan(project, plan);
          const done = items.attach(project, id, { plan, was, suggestions, isUndo }, () => data.isRegistered(project));
          if (done === "gone") throw gone();
          if (done === "changed") throw changed();
          return { ...listOf(project), changed: done !== "nothing" };
        },
      }),
    ],
  };
}

export { AREA as ITEMS_AREA, forgetItems, HubItems, seedItems } from "./records.ts";
