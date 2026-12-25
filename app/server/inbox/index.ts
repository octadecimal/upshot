import type { z } from "zod";

import { closeRequestSchema, dismissRequestSchema, editRequestSchema, readRequestSchema, sendRequestSchema } from "../../shared/inbox.ts";
import { type AreaContext, type OpenArea, Problem, type Route, route } from "../http/index.ts";
import { codeOf } from "../log/index.ts";
import type { Session } from "../sessions/index.ts";
import { LivePlans } from "./plans.ts";
import { Refused, type RefusalKind } from "./refused.ts";
import { Inbox } from "./service.ts";

export { type Checkout, findCheckout, planReader } from "./checkout.ts";
export { seedInbox } from "./seed.ts";
export { waitingQuestions } from "./waiting.ts";
export { Refused, type RefusalKind, storageRefusal } from "./refused.ts";
export { type AgentSession, checkAnswerable, Inbox, type NewQuestion, type PlanCopy, type Revision, type Taken } from "./service.ts";

const STATUSES: Readonly<Record<RefusalKind, number>> = { invalid: 400, "not-allowed": 403, "not-found": 404, conflict: 409, unsaved: 503 };
const MINUTE = 60_000;

/** Questions, replies, comments and read marks. */
export const openInbox: OpenArea = ({ data, log, stop, now }) => {
  const inbox = new Inbox(data.database, now);
  const plans = new LivePlans(data, now);
  keepCurrent(inbox, plans, { data, log, stop });
  const sender = ({ device }: Session) => device === null ? { kind: "pc" as const } : { kind: "device" as const, name: device };
  return {
    routes: [
      post("send", sendRequestSchema, (body, session) => inbox.send(body, sender(session), (target) => plans.placeOf(target))),
      post("edit", editRequestSchema, (body, session) => inbox.edit(body, sender(session))),
      post("close", closeRequestSchema, ({ id }) => { inbox.close(id); }),
      post("dismiss", dismissRequestSchema, ({ questionId }) => { inbox.dismiss(questionId); }),
      post("read", readRequestSchema, (body) => {
        if (!plans.isProposed(body)) throw new Refused("conflict", "plan-changed", "The plan changed, or it is no longer proposed. Open it again.");
        inbox.markRead(body);
      }),
    ],
  };
};

/** One request of a page, on the PC or a phone. Its answer is what the rules return, or an empty object. */
function post<Body>(name: string, body: z.ZodType<Body>, act: (body: Body, session: Session) => unknown): Route {
  return route({
    method: "POST", path: `/api/inbox/${name}`, audience: "pc-and-phone", body,
    handle: (input) => {
      try {
        return act(input.body, input.session) ?? {};
      } catch (error) {
        throw error instanceof Refused ? new Problem(STATUSES[error.kind], error.code, error.message) : error;
      }
    },
  });
}

/**
 * Sends the section after each change, also one that a command made, and settles what follows from a change to the
 * projects. Nothing here may throw: whoever changed a section or the database has nothing to do with it.
 */
function keepCurrent(inbox: Inbox, plans: LivePlans, { data, log, stop }: Pick<AreaContext, "data" | "log" | "stop">): void {
  const attempt = (work: () => void) => {
    try {
      work();
    } catch (error) {
      log("inbox-failed", { code: codeOf(error) });
    }
  };
  const publish = () => { attempt(() => { data.sections.set({ name: "inbox", data: inbox.section() }); }); };
  const settle = () => {
    attempt(() => { inbox.forgetProjects((id) => data.isRegistered(id)); });
    attempt(() => { inbox.settleComments((target) => plans.fateOf(target)); });
    attempt(() => { inbox.prune((read) => plans.isCurrent(read)); });
  };
  const closers = [
    data.database.watch("inbox", publish),
    data.sections.watch(({ name }) => { if (name === "overview" || name.startsWith("project:")) settle(); }),
  ];
  const settleAndPublish = () => {
    settle();
    publish();
  };
  settleAndPublish();
  const timer = setInterval(settleAndPublish, MINUTE).unref();
  stop.add("writes", () => {
    clearInterval(timer);
    for (const close of closers) close();
  });
}
