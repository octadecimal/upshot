import type { FastifyInstance } from "fastify";

import { demoChecks, demoCheckSummaries, receiverDemoHistory, receiverDemoHistorySources, receiverDemoWorkspace, type ReceiverDemo } from "../../demo/index.ts";
import { CHECKS_PATH, checkSelection } from "../../shared/checks.ts";
import { COMPANION_CHANGES, type ChangePage, changeRead } from "../../shared/companion-changes.ts";
import { type DetailCopy, PLAN_DETAIL_PATH, detailSelection } from "../../shared/plan-detail.ts";
import { QUESTION_ACTIONS, QUESTION_COVERAGE, WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { isProjectSection } from "../../shared/sections.ts";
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
      || request.routeOptions.url === PLAN_DETAIL_PATH || request.routeOptions.url === COMPANION_CHANGES || request.routeOptions.url === "/api/events")) {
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
    if (scenario !== "restore-seven" && scenario !== "restore-twenty" && scenario !== "companion") return null;
    const now = context.data.now();
    const section = context.data.sections.list(session.audience).find((row) => isProjectSection(row) && row.data.state === "available");
    if (!section || !isProjectSection(section) || section.data.state !== "available") return null;
    const plans = projectDetailPlans(section.data);
    return typeof plans === "string" ? null : { now, plans, project: { project: section.data.id, readAt: now,
      source: "Desktop", revision: "0b34d94a-fb76-4e1c-92c4-662568a28c16", expiresAt: now + 60_000, coverage: "current", refresh: "ok" } };
  }
  const positions = ["cf7d6c80-7510-45c5-8abc-78290c2154f1", "cf7d6c80-7510-45c5-8abc-78290c2154f2"] as const;
  const visits = new Map<string, number>();
  addRoutes(server, [...events.routes, route({
    method: "POST", path: COMPANION_CHANGES, body: changeRead, handle: ({ session, body }): ChangePage | null => {
      if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
      if (scenario !== "companion") return null;
      const section = context.data.sections.list(session.audience).find(row => row.name === "project:" + body.project);
      if (!section || !isProjectSection(section) || section.data.state !== "available") return null;
      const project = section.data;
      const key = session.deviceId + "/" + body.project;
      const visitsBefore = visits.get(key) ?? 0;
      if (visits.size < 64 || visits.has(key)) visits.set(key, visitsBefore + 1);
      const sample = project.name === "Atlas" && body.cursor === positions[0] && visitsBefore > 0;
      const at = context.data.now();
      return { cursor: body.cursor === null ? positions[0] : sample ? positions[1] : body.cursor,
        gap: body.cursor !== null && !positions.some(position => position === body.cursor), partial: false, more: false,
        rows: sample ? [{ kind: "checks", ref: "offline-maps/Aa", state: "passed", at },
          { kind: "slice", ref: "offline-maps/7", from: "proposed", to: "authorized", at }] : [] };
    },
  }), route({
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
      return demoCheckSummaries(context.data.sections.list(session.audience), context.data.now());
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
