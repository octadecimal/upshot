import { createHash, timingSafeEqual } from "node:crypto";

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { isTailnetAddress, SERVER_STOPPING, SESSION_ENDED, SIGNED_OUT } from "../../shared/sign-in.ts";
import { codeOf, type Log } from "../log/index.ts";
import type { PcSessions } from "../sessions/index.ts";
import { Problem } from "./problem.ts";

export interface Checks {
  /** The one address this listener answers to, such as `http://127.0.0.1:4000`, or null before it listens. */
  address: () => string | null;
  /** Only the PC listener accepts private HTTPS forwarding. */
  tailnet?: boolean;
  phone?: {
    owner: string;
    paired: { readonly state: { kind: string } };
    ready: () => boolean;
    observe: (marker: string | undefined, host: string | undefined, login: string | undefined) => void;
  };
  sessions: Pick<PcSessions, "find">;
  /** Whether a stop began. From then on the server takes no new work. */
  stopping: () => boolean;
  /** The key that a command reads from the private folder. */
  control: string;
  /** Sends the app's page, for an address that only the client knows. */
  sendPage: (request: FastifyRequest, reply: FastifyReply) => FastifyReply;
  log: Log;
}

/** The app loads only its own files, runs no inline code, and can be in no frame. */
const CONTENT_POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'",
  "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join("; ");
const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "content-security-policy": CONTENT_POLICY,
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};
const READS = new Set(["GET", "HEAD"]);
/** Proxy headers that must never accompany a local command. */
const FORWARDED = /^(?:tailscale-|x-forwarded-|forwarded$|x-real-ip$|via$)/;

export function hasForwardedHeaders({ headers }: FastifyRequest): boolean {
  return Object.keys(headers).some(name => FORWARDED.test(name));
}

/** Puts every check of this listener in one layer that runs before any route, also before an unknown one. */
export function addChecks(server: FastifyInstance, checks: Checks): void {
  server.decorateRequest("session", null);
  server.removeContentTypeParser("text/plain");
  server.addHook("onRequest", async (request, reply) => {
    reply.headers(SECURITY_HEADERS);
    const address = checks.address();
    const { phone } = checks;
    const login = request.headers["tailscale-user-login"];
    const marker = request.headers["x-upshot-check"];
    if (phone && request.url === "/api/proof") phone.observe(typeof marker === "string" ? marker : undefined, request.headers.host, typeof login === "string" ? login : undefined);
    const origin = requestOrigin(request, address, checks.tailnet);
    if (origin === null) return reply.code(421).send();
    if (phone) {
      if (!phone.owner || login !== phone.owner || request.headers["tailscale-funnel-request"] !== undefined) return reply.code(403).send();
      if (!phone.ready() && request.url !== "/api/proof") return reply.code(503).send();
    } else {
      const command = request.routeOptions.config.access === "command";
      if (request.headers["tailscale-funnel-request"] !== undefined || (command && origin !== address) ||
          ((!checks.tailnet || command) && hasForwardedHeaders(request))) throw forwardedRequest();
    }
    checkOrigin(request, origin);
    if (checks.stopping()) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Open the dashboard again in a moment.");
    if (phone && request.routeOptions.url === "/api/pair" && phone.paired.state.kind !== "active") return reply.code(404).send();
    if (!READS.has(request.method) && !isJson(request)) throw new Problem(415, "json-only", "This server accepts only JSON.");
    if (!isPage(request)) checkAccess(request, checks);
    return undefined;
  });
  server.setNotFoundHandler((request, reply) => {
    if (isPage(request)) return checks.sendPage(request, reply);
    throw new Problem(404, "not-found", "This server has nothing at that address.");
  });
  server.setErrorHandler((error, _request, reply) => sendProblem(reply, error, checks.log));
}

/** The host determines the origin to check. A forwarded header never selects it. */
function requestOrigin(request: FastifyRequest, address: string | null, tailnet = false): string | null {
  if (address === null || !request.raw.url?.startsWith("/")) return null;
  if (request.raw.rawHeaders.filter((value, index) => index % 2 === 0 && value.toLowerCase() === "host").length > 1) return null;
  const { host } = request.headers;
  if (`${address.startsWith("https://") ? "https" : "http"}://${host ?? ""}` === address) return address;
  const candidate = `https://${host ?? ""}`;
  return tailnet && request.headers["x-forwarded-proto"] === "https" && isTailnetAddress(candidate, address) ? candidate : null;
}

/** Answers an address that cannot be read. Fastify refuses one before any check can run. */
export function refuseUnreadable(error: unknown, request: FastifyRequest, reply: FastifyReply, { address, log, tailnet }: Pick<Checks, "address" | "log" | "tailnet">): void {
  if (requestOrigin(request, address(), tailnet) === null) reply.code(421).headers(SECURITY_HEADERS).send();
  else sendProblem(reply, tailnet && request.headers["tailscale-funnel-request"] !== undefined ? forwardedRequest() : error, log);
}

/** Answers an error. One that this app did not write itself gets a general message, and its code goes to the log. */
function sendProblem(reply: FastifyReply, error: unknown, log: Log): FastifyReply {
  const problem = error instanceof Problem ? error : frameworkProblem(error);
  if (problem.status >= 500 && problem.code !== SERVER_STOPPING) log("request-failed", { code: codeOf(error) });
  return reply.code(problem.status).headers(SECURITY_HEADERS).send({ error: { code: problem.code, message: problem.message } });
}

function frameworkProblem(error: unknown): Problem {
  const status = error instanceof Error && "statusCode" in error ? error.statusCode : 500;
  if (status === 413) return new Problem(413, "too-large", "The request is larger than this server accepts.");
  if (status === 415) return new Problem(415, "json-only", "This server accepts only JSON.");
  if (typeof status === "number" && status >= 400 && status < 500) {
    return new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
  }
  return new Problem(500, "internal", "Something went wrong in the dashboard's server. Try again.");
}

/**
 * Refuses what another site sent. A browser names the page's site in `Origin` on every write, and
 * in `Sec-Fetch-Site` on every request. Upshot's commands send their own `Origin`.
 */
function checkOrigin(request: FastifyRequest, address: string): void {
  const { headers } = request;
  const { origin, "sec-fetch-site": site } = headers;
  const fromAnotherOrigin = origin !== undefined && origin !== address;
  const fromAnotherSite = site !== undefined && site !== "same-origin" && site !== "none";
  // The page itself holds no data, so a person may follow a link to it. A frame or a script is refused.
  const allowed = isPage(request)
    ? !fromAnotherOrigin && (!fromAnotherSite || isNavigation(request))
    : !fromAnotherOrigin && !fromAnotherSite && (origin === address || (READS.has(request.method) && site === "same-origin"));
  if (!allowed) throw new Problem(403, "cross-site", "Only the dashboard's own page may ask this.");
}

function forwardedRequest(): Problem {
  return new Problem(403, "forwarded", "This address does not accept forwarded requests.");
}

/** One of the app's own files, or an address that only the client knows, such as a plan that was linked to. */
function isPage(request: FastifyRequest): boolean {
  if (request.is404) return isNavigation(request) && !/^\/api(?:[/?]|$)/.test(request.url);
  return request.routeOptions.config.access === "page";
}

function isNavigation({ method, headers }: FastifyRequest): boolean {
  return method === "GET" && headers["sec-fetch-mode"] === "navigate" && headers["sec-fetch-dest"] === "document";
}

function isJson(request: FastifyRequest): boolean {
  return /^application\/json\s*(?:;|$)/i.test(request.headers["content-type"] ?? "");
}

/** A route that does not state its access, or does not exist, needs a session. */
function checkAccess(request: FastifyRequest, { sessions, control, phone }: Checks): void {
  const access = request.is404 ? "session" : request.routeOptions.config.access ?? "session";
  if (access === "open") return;
  if (access === "machine-proof") {
    if (!phone || request.headers.authorization !== undefined || request.headers["sec-fetch-site"] !== undefined ||
        request.url !== request.routeOptions.url) throw new Problem(403, "machine-proof-needed", "Use a paired machine's private channel.");
    return;
  }
  const [, scheme, secret = ""] = /^(Bearer|Upshot-Command) ([\w-]{43})$/.exec(request.headers.authorization ?? "") ?? [];
  if (access === "command") {
    if (scheme !== "Upshot-Command" || !isSame(secret, control)) throw signInNeeded();
    return;
  }
  if (scheme !== "Bearer") throw signInNeeded();
  const session = sessions.find(secret);
  if (session === SIGNED_OUT) throw new Problem(401, SIGNED_OUT, "You signed out of the dashboard.");
  if (session === SESSION_ENDED) throw new Problem(401, SESSION_ENDED, "This sign-in has ended. Open the dashboard again.");
  if (!READS.has(request.method) && !session.mayWrite()) {
    throw new Problem(429, "too-many-writes", "That was a lot at once. Wait a minute, then try again.");
  }
  request.session = session;
}

function signInNeeded(): Problem {
  return new Problem(401, "sign-in-needed", "This needs a sign-in. Open the dashboard again.");
}

function isSame(a: string, b: string): boolean {
  const [left, right] = [a, b].map((text) => createHash("sha256").update(text).digest());
  return left !== undefined && right !== undefined && timingSafeEqual(left, right);
}
