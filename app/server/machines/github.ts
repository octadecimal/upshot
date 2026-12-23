import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { get } from "node:https";
import { isAbsolute } from "node:path";

import { z } from "zod";

import { type Job, type Observation, observation, type Pull, pull } from "../../shared/checks.ts";

const sha = observation.shape.head;
const number = z.int().positive();
const timestamp = z.iso.datetime({ offset: true }).transform(value => Date.parse(value));
const request = z.object({
  number, state: z.enum(["open", "closed"]), base: z.object({ repo: z.object({ full_name: z.string() }) }),
  head: z.object({ sha }),
});
const check = z.object({
  id: number, name: z.string(), app: z.object({ id: number }).nullable(), head_sha: sha,
  check_suite: z.object({ id: number }).nullish(),
  status: z.string(), conclusion: z.string().nullable(), started_at: timestamp.nullable(), completed_at: timestamp.nullable(),
});
const status = z.object({ id: number, context: z.string(), state: z.string(), updated_at: timestamp });
const count = z.int().nonnegative();
const runs = z.object({ total_count: count, check_runs: z.array(check).max(100) });
const statuses = z.object({ sha, total_count: count, statuses: z.array(status).max(100) });

export function hostToken(env = process.env) {
  let token = [env["GH_TOKEN"], env["GITHUB_TOKEN"]].find(Boolean);
  const file = env["UPSHOT_GITHUB_TOKEN_FILE"];
  if (file) {
    if (!isAbsolute(file)) return;
    const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = fstatSync(fd);
      if (!info.isFile() || info.size > 512) return;
      if (process.platform !== "win32" && (info.mode & 0o077)) {
        // systemd grants the unit user read access via an ACL, reflected in the group mask.
        const directory = "/run/credentials/upshot-receiver.service";
        if (process.platform !== "linux" || env["CREDENTIALS_DIRECTORY"] !== directory || file !== directory + "/github"
          || info.uid !== 0 || info.gid !== 0 || (info.mode & 0o777) !== 0o440) return;
      }
      token = readFileSync(fd, "utf8").trim();
    } finally { closeSync(fd); }
  }
  return token && /^[\w.-]{1,512}$/.test(token) ? token : undefined;
}

function label(value: string) {
  return Array.from(value.replace(/[\p{C}<>]/gu, " ").replace(/(?:github_pat_|gh[pousr]_)\S+|\S{40,}/gi, "…")
    .replace(/\s+/g, " ").trim()).slice(0, 60).join("") || "Unnamed check";
}

function outcome(state: string | null): Job["outcome"] {
  switch (state) {
    case "pending": case "in_progress": case "waiting": case "requested": case "queued": return "pending";
    case "success": return "passed";
    case "failure": case "error": case "timed_out": case "action_required": case "startup_failure": return "failed";
    case "cancelled": case "skipped": return state;
    case null: default: return "unknown";
  }
}

interface Reply { status: number; headers: Record<string, string | string[] | undefined>; data?: unknown }
export type Send = (path: string, token: string | undefined, signal: AbortSignal) => Promise<Reply>;

const endpoint = new URL("https://api.github.com/");

// HTTPS GET does not follow redirects. Neither an error response nor an API link becomes a new target.
const sendRequest: Send = (path, token, signal) => new Promise((resolve, reject) => {
  const call = get({
    hostname: endpoint.hostname, path, signal, rejectUnauthorized: true,
    headers: { Accept: "application/vnd.github+json", "User-Agent": "Upshot-Dashboard",
      ...(token && { Authorization: "Bearer " + token }) },
  }, response => {
    const { statusCode: status = 0, headers } = response;
    response.on("error", reject);
    if (status !== 200) {
      response.destroy();
      resolve({ status, headers });
      return;
    }
    let bytes = 0;
    const chunks: Buffer[] = [];
    response.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > 4_194_304) response.destroy(new Error("Response too large"));
      else chunks.push(chunk);
    });
    response.on("end", () => {
      try { resolve({ status, headers, data: JSON.parse(Buffer.concat(chunks).toString()) }); }
      catch { reject(new Error("Unreadable response")); }
    });
  });
  call.on("error", reject);
});

export type Reading = Observation | "closed" | "changed" | "denied" | "unavailable";
class Denied extends Error {}

/** One reader per host. No caller- or response-provided URL is followed. */
export class GitHub {
  readonly #fetch: Send;
  readonly #token: () => string | undefined;
  readonly #now: () => number;
  readonly #private = new Set<string>();
  #until = 0;
  #interval = 90_000;

  constructor(now: () => number, send = sendRequest, token: () => string | undefined = hostToken) {
    this.#fetch = send;
    this.#now = now;
    this.#token = () => {
      try { return token(); } catch { return undefined; }
    };
  }

  get until() { return this.#until; }
  get interval() { return this.#interval; }

  async read(input: Pull, live: () => boolean, stop: AbortSignal, seenHead?: (head: string) => void): Promise<Reading> {
    const signal = AbortSignal.any([stop, AbortSignal.timeout(15_000)]);
    try {
      const { repository, number } = pull.parse(input);
      const get = async (path: string) => {
        let secret = this.#private.has(repository) ? this.#token() : undefined;
        for (;;) {
          if (!live() || signal.aborted || this.#until > this.#now()) throw new Error("Stopped");
          const response = await this.#fetch("/repos/" + repository + path, secret, signal);
          const header = (name: string) => {
            const value = response.headers[name];
            return typeof value === "string" ? value : undefined;
          };
          const remaining = Number(header("x-ratelimit-remaining") ?? -1);
          const reset = Number(header("x-ratelimit-reset")) * 1000;
          const retry = header("retry-after");
          const now = this.#now();
          if (remaining > 0 && reset > now) this.#interval = Math.max(5_000, Math.ceil((reset - now) * 4 / remaining));
          if (remaining === 0) this.#until = Math.max(this.#until, reset || now + 60_000);
          if (retry) this.#until = Math.max(this.#until, (Number(retry) * 1000 + now) || Date.parse(retry) || now + 60_000);
          if (response.status === 200) return response.data;
          if (response.status === 429 || (response.status === 403 && (retry || remaining === 0))) {
            this.#until = Math.max(this.#until, now + 60_000);
            throw new Error("Rate limited");
          }
          if (response.status !== 401 && response.status !== 403 && response.status !== 404) throw new Error("Unavailable");
          if (secret || retry || !(secret = this.#token())) throw new Denied();
          if (this.#private.size >= 512) this.#private.clear();
          this.#private.add(repository);
        }
      };
      const head = async () => {
        const pr = request.parse(await get("/pulls/" + String(number)));
        if (pr.number !== number || pr.base.repo.full_name.toLowerCase() !== repository.toLowerCase()) throw new Denied();
        return pr.state === "open" ? pr.head.sha : null;
      };
      const first = await head();
      if (!first) return "closed";
      signal.throwIfAborted();
      if (!live()) return "unavailable";
      seenHead?.(first);
      const jobs = new Map<string, Job>();
      let incomplete = false;
      const add = (key: string, next: Job) => {
        if ((jobs.get(key)?.id ?? 0) < next.id) jobs.set(key, next);
      };
      for (const kind of ["check", "status"] as const) {
        let seen = 0;
        let total: number | undefined;
        const ids = new Set<number>();
        for (let page = 1; page <= 5; page++) {
          const suffix = kind === "check" ? "check-runs?filter=all" : "status";
          const data = await get("/commits/" + first + "/" + suffix + (kind === "check" ? "&" : "?") + "per_page=100&page=" + String(page));
          const parsed = kind === "check" ? runs.parse(data) : statuses.parse(data);
          if (total !== undefined && total !== parsed.total_count) incomplete = true;
          total = parsed.total_count;
          if ("check_runs" in parsed) {
            for (const row of parsed.check_runs) {
              if (row.head_sha !== first) return "changed";
              ids.add(row.id);
              const { started_at: start, completed_at: end } = row;
              const group = row.app && row.check_suite ? [row.app.id, row.check_suite.id, row.name] : [row.id];
              add(JSON.stringify(group), {
                kind, id: row.id, name: label(row.name), at: end ?? start,
                duration: start !== null && end !== null && end >= start ? end - start : null,
                outcome: outcome(row.status === "completed" ? row.conclusion : row.status),
              });
            }
            seen += parsed.check_runs.length;
            if (!parsed.check_runs.length) break;
          } else {
            if (parsed.sha !== first) return "changed";
            for (const row of parsed.statuses) {
              ids.add(row.id);
              add("context:" + row.context.toLowerCase(), { kind, id: row.id, name: label(row.context),
                at: row.updated_at, duration: null, outcome: outcome(row.state) });
            }
            seen += parsed.statuses.length;
            if (!parsed.statuses.length) break;
          }
          if (seen >= total) break;
        }
        if (ids.size !== total || seen !== total) incomplete = true;
      }
      const last = await head();
      if (!last) return "closed";
      signal.throwIfAborted();
      if (!live()) return "unavailable";
      if (last !== first) return "changed";
      return observation.parse({ head: last, readAt: this.#now(), jobs: [...jobs.values()].slice(0, 500),
        incomplete: incomplete || jobs.size > 500 });
    } catch (error) { return error instanceof Denied ? "denied" : "unavailable"; }
  }
}
