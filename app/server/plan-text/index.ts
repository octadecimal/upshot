import { planDocumentSchema, planTextQuerySchema } from "../../shared/plan.ts";
import { noBody, type OpenArea, Problem, route } from "../http/index.ts";

/** The whole text of a plan, for a page that opens it. The sections hold only what a list shows. */
export const openPlanText: OpenArea = ({ data }) => ({
  routes: [
    route({
      method: "GET", path: "/api/plan-text", audience: "pc-and-phone", body: noBody,
      handle: ({ request }) => {
        const query = planTextQuerySchema.safeParse(request.query);
        if (!query.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
        const { project, plan, worktree } = query.data;
        // The last scan may still hold a project that was removed a moment ago.
        const document = data.isRegistered(project) ? data.plan(project, plan, worktree === undefined ? { kind: "default" } : { kind: "worktree", id: worktree, branch: null }) : null;
        if (document === null) throw new Problem(404, "plan-gone", "This version of the plan is gone. Its branch may have merged, or its folder was removed.");
        return planDocumentSchema.parse(document);
      },
    }),
  ],
});
