import type { FastifyInstance } from "fastify";

import { receiverDemoWorkspace, type ReceiverDemo } from "../../demo/index.ts";
import { WORKSPACE_PATH } from "../../shared/receiver-workspace.ts";
import { TICKET_NAME } from "../../shared/sign-in.ts";
import { openEvents } from "../events/index.ts";
import { addRoutes, type AreaContext, noBody, Problem, route } from "../http/index.ts";
import type { PcSessions } from "../sessions/index.ts";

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
    if (offline && (request.routeOptions.url === WORKSPACE_PATH || request.routeOptions.url === "/api/events")) {
      done(new Problem(503, "receiver-unreachable", "The demo receiver is unreachable."));
    } else {
      done();
    }
  });
  addRoutes(server, [...events.routes, route({
    method: "GET", path: WORKSPACE_PATH, body: noBody,
    handle: ({ session }) => {
      if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
      if (scenario === "lost") {
        loss ??= setTimeout(() => {
          offline = true;
          events.disconnect();
        }, LOSS_DELAY).unref();
      }
      return receiverDemoWorkspace(scenario, context.data.now());
    },
  })]);
}
