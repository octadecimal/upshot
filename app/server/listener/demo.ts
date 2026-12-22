import type { FastifyInstance } from "fastify";

import { demoChecks, receiverDemoHistory, receiverDemoHistorySources, receiverDemoWorkspace, type ReceiverDemo } from "../../demo/index.ts";
import { CHECKS_PATH, checkSelection, summarizeChecks } from "../../shared/checks.ts";
import { type DetailCopy, PLAN_DETAIL_PATH, detailSelection } from "../../shared/plan-detail.ts";
import { QUESTION_ACTIONS, QUESTION_COVERAGE, WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { TICKET_NAME } from "../../shared/sign-in.ts";
import { HISTORY_DETAILS, HISTORY_PATH, historySelection } from "../../shared/timeline-history.ts";
import { openEvents } from "../events/index.ts";
import { addRoutes, type AreaContext, noBody, Problem, route } from "../http/index.ts";
import { projectDetailPlans } from "../machines/index.ts";
import type { PcSessions, Session } from "../sessions/index.ts";

const LOSS_DELAY = 3_000;

/** The receiver demo has only viewer and process-control routes. No pairing store or device listener is opened. */
export function addReceiverDemo(server: FastifyInstance, scenario: ReceiverDemo, context: AreaContext & {
  sessions: PcSessions; run: string; build: string;
}): void {
  const events = openEvents(context);
  let offline = false;
  let loss: NodeJS.Timeout | undefined;
  context.stop.add("streams", () => { clearTimeout(loss); });
  server.get("/demo", { config: { access: "page" } }, async (_request, reply) =>
    reply.redirect(`/#${TICKET_NAME}=${context.sessions.createTicket()}`));
  server.addHook("preHandler", (request, _reply, done) => {
    if (offline && (request.routeOptions.url === CHECKS_PATH || request.routeOptions.url === WORKSPACE_PATH || request.routeOptions.url === HISTORY_PATH
      || request.routeOptions.url === PLAN_DETAIL_PATH || request.routeOptions.url === "/api/events")) {
      done(new Problem(503, "receiver-unreachable", "The demo receiver is unreachable."));
    } else {
      done();
    }
  });
  function checkedHistory(session: Session) {
    if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
    return receiverDemoHistory(scenario, context.data.now());
  }
  function demoDetail(session: Session): DetailCopy | null {
    if (!session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
    if (scenario !== "restore-seven" && scenario !== "restore-twenty") return null;
    const now = context.data.now();
    const section = context.data.sections.list(session.audience).find(({ data }) => "state" in data && data.state === "available");
    if (!section || !("state" in section.data) || section.data.state !== "available") return null;
    const plans = projectDetailPlans(section.data);
    return typeof plans === "string" ? null : { now, plans, project: { project: section.data.id, readAt: now,
      source: "Desktop", revision: "0b34d94a-fb76-4e1c-92c4-662568a28c16", expiresAt: now + 60_000, coverage: "current", refresh: "ok" } };
  }
  addRoutes(server, [...events.routes, route({
    method: "GET", path: PLAN_DETAIL_PATH, body: noBody, handle: ({ session }) => {
      const copy = demoDetail(session);
      return { now: context.data.now(), projects: copy ? [copy.project] : [] };
    },
  }), route({
    method: "POST", path: PLAN_DETAIL_PATH, body: detailSelection, handle: ({ session, body }) => {
      const copy = demoDetail(session);
      return copy?.project.project === body.project && copy.project.revision === body.revision ? copy : null;
    },
  }), route({
    method: "GET", path: CHECKS_PATH, body: noBody, handle: ({ session }) => {
      if (!session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
      const now = context.data.now();
      return context.data.sections.list(session.audience).flatMap(({ data }) => {
        if (!("summary" in data)) return [];
        return (data.summary?.plans ?? []).flatMap(plan => plan.slices.flatMap(slice => {
          const ref = plan.key + "/" + slice.id;
          const view = demoChecks(data.id, ref, now);
          return view ? [summarizeChecks({ project: data.id, ref }, view)] : [];
        }));
      });
    },
  }), route({
    method: "POST", path: CHECKS_PATH, body: checkSelection, handle: ({ body, session }) => {
      if (!session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
      return demoChecks(body.project, body.ref, context.data.now());
    },
  }), route({
    method: "GET", path: WORKSPACE_PATH, body: noBody,
    handle: ({ session, request, reply }) => {
      if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
      reply.header("Vary", "Accept");
      if (scenario === "lost") {
        loss ??= setTimeout(() => {
          offline = true;
          events.disconnect();
        }, LOSS_DELAY).unref();
      }
      const actions = request.headers.accept === QUESTION_ACTIONS;
      return receiverDemoWorkspace(scenario, context.data.now(), actions || request.headers.accept === QUESTION_COVERAGE, actions);
    },
  }), route({
    method: "GET", path: HISTORY_PATH, body: noBody,
    handle: ({ session, request }) => {
      const copy = checkedHistory(session);
      const sources = request.headers.accept === HISTORY_DETAILS ? receiverDemoHistorySources(scenario, copy) : undefined;
      return { now: context.data.now(), scopes: copy ? [copy.scope] : [], sources };
    },
  }), route({
    method: "POST", path: HISTORY_PATH, body: historySelection,
    handle: ({ session, body }) => {
      const copy = checkedHistory(session);
      return copy?.scope.scope === body.scope && copy.scope.revision === body.revision ? copy : null;
    },
  })]);
}
