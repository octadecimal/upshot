import { createHash } from "node:crypto";
import { Readable } from "node:stream";

import { receiverHeartbeat, receiverSessionPath, receiverTicketPath } from "../../shared/receiver-admin.ts";
import { SESSION_ENDED, signInRequestSchema } from "../../shared/sign-in.ts";
import { emptyBody, noBody, Problem, route, routeWithoutSession } from "../http/index.ts";
import { type Identity, randomText } from "../identity/index.ts";
import type { Session } from "../sessions/index.ts";

const TICKET_LIFE = 30_000;
const SESSION_LIFE = 600_000;
const CONNECT_LIFE = 10_000;
const MINUTE = 60_000;
const digest = (value: string) => createHash("sha256").update(value).digest("base64url");

function limit(tick: () => number, maximum: number) {
  const attempts: number[] = [];
  return () => {
    const now = tick();
    while (attempts.length && (attempts[0] ?? now) + MINUTE <= now) attempts.shift();
    if (attempts.length >= maximum) return false;
    attempts.push(now);
    return true;
  };
}

function ended() {
  return new Problem(401, SESSION_ENDED, "The receiver admin session ended. Check the SSH forward and issue a fresh ticket.");
}

/** One owner session for this run. The original HTTP stream must stay connected. */
export function receiverAdminSession(run: string, identity: Identity, tick: () => number) {
  let pending: { hash: string; expires: number } | null = null;
  let active: { hash: string; session: Session; stream: Readable | null; connectBy: number } | null = null;
  const issue = limit(tick, 3);
  const exchange = limit(tick, 8);
  const throttle = () => new Problem(429, "receiver-admin-rate", "Too many ticket attempts. Wait one minute and try again.");
  const routes = [
    routeWithoutSession({
      method: "POST", path: "/api/command/receiver-admin-ticket", access: "command", body: emptyBody,
      handle: () => {
        if (!issue()) throw throttle();
        const ticket = randomText();
        pending = { hash: digest(ticket), expires: tick() + TICKET_LIFE };
        return { ticket };
      },
    }),
    routeWithoutSession({
      method: "POST", path: receiverTicketPath, access: "open", body: signInRequestSchema,
      handle: ({ body }) => {
        if (!exchange()) throw throttle();
        if (pending?.hash !== digest(body.ticket) || pending.expires <= tick()) {
          throw new Problem(401, "receiver-ticket-refused", "This receiver admin ticket is invalid, expired or used. Issue a fresh ticket.");
        }
        pending = null;
        active?.session.signOut();
        const token = randomText();
        const expires = tick() + SESSION_LIFE;
        const listeners = new Set<() => void>();
        const session: Session = {
          audience: "pc",
          device: null,
          isOpen: () => active?.session === session && expires > tick(),
          mayWrite: limit(tick, 120),
          signOut: () => {
            if (active?.session !== session) return;
            active = null;
            for (const listener of listeners) listener();
            listeners.clear();
          },
          onEnd: listener => {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
          },
        };
        active = { hash: digest(token), session, stream: null, connectBy: tick() + CONNECT_LIFE };
        return { token, publicKey: identity.publicKey, run };
      },
    }),
    route({
      method: "GET", path: receiverSessionPath, body: noBody,
      handle: ({ reply, session }) => {
        if (active?.session !== session || active.stream || active.connectBy <= tick()) throw ended();
        const stream = new Readable({ read: () => undefined });
        active.stream = stream;
        const beat = () => {
          if (!session.isOpen() || !stream.push("alive\n")) session.signOut();
        };
        const timer = setInterval(beat, receiverHeartbeat).unref();
        const unlisten = session.onEnd(() => { stream.push(null); });
        reply.raw.once("close", () => {
          clearInterval(timer);
          unlisten();
          session.signOut();
          stream.destroy();
        });
        beat();
        return reply.type("text/plain; charset=utf-8").send(stream);
      },
    }),
    route({
      method: "POST", path: "/api/sign-out", body: emptyBody,
      handle: ({ session }) => { session.signOut(); return {}; },
    }),
  ];
  return {
    routes,
    find(token: string) {
      if (active?.hash !== digest(token)) return SESSION_ENDED;
      if (!active.session.isOpen() || (!active.stream && active.connectBy <= tick())) {
        active.session.signOut();
        return SESSION_ENDED;
      }
      return active.session;
    },
    requireConnected(session: Session) {
      if (active?.session !== session || !active.stream || !session.isOpen()) throw ended();
    },
    close: () => { pending = null; active?.session.signOut(); },
  };
}
