import type { FastifyInstance } from "fastify";

import { demoChecks, receiverDemoHistory, receiverDemoHistorySources, receiverDemoWorkspace, type ReceiverDemo } from "../../demo/index.ts";
import { CHECKS_PATH, checkSelection } from "../../shared/checks.ts";
import { QUESTION_ACTIONS, QUESTION_COVERAGE, WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { TICKET_NAME } from "../../shared/sign-in.ts";
import { HISTORY_DETAILS, HISTORY_PATH, historySelection } from "../../shared/timeline-history.ts";
import { openEvents } from "../events/index.ts";
import { addRoutes, type AreaContext, noBody, Problem, route } from "../http/index.ts";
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
    if (offline && (request.routeOptions.url === CHECKS_PATH || request.routeOptions.url === WORKSPACE_PATH || request.routeOptions.url === HISTORY_PATH || request.routeOptions.url === "/api/events")) {
      done(new Problem(503, "receiver-unreachable", "The demo receiver is unreachable."));
    } else {
      done();
    }
  });
  function checkedHistory(session: Session) {
    if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
    return receiverDemoHistory(scenario, context.data.now());
  }
  addRoutes(server, [...events.routes, route({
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
