import { createHash } from "node:crypto";
import fs from "node:fs";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import type { BuildInfo } from "../../shared/build-info.ts";
import type { Audience } from "../../shared/sections.ts";

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".png", "image/png"],
  [".webmanifest", "application/manifest+json"],
]);
const CLIENT = "client/";
const INDEX = `${CLIENT}index.html`;
/** The app's service worker, which keeps its own files in the browser. */
const WORKER = `${CLIENT}sw.js`;

type SendPage = (request: FastifyRequest, reply: FastifyReply) => FastifyReply;

/**
 * Serves the client files that `build.json` lists. They are read once, at start, so that a host which then
 * deletes or replaces the plugin folder cannot give an open page files from two builds.
 * The page and the service worker learn here which build and listener they come from, and which files there are.
 * Only the device listener has the service worker, so on this PC no page works while its server is away.
 * Returns what sends the page itself, for an address that only the client knows.
 */
export function addPages(server: FastifyInstance, folder: string, info: BuildInfo, listener: Audience | "receiver" | "receiver-admin" | "receiver-demo"): SendPage {
  const worker = listener === "phone" || listener === "receiver";
  const names = Object.keys(info.files).filter((name) => name.startsWith(CLIENT) && (name !== WORKER || worker));
  const facts = { build: info.build, listener, files: names.filter((name) => name !== WORKER).map(addressOf).join(" ") };
  const senders = new Map(names.map((name) => {
    const content = readChecked(join(folder, name), info.files[name]);
    return [name, sender(name, name === INDEX || name === WORKER ? fillIn(content, facts) : content)];
  }));
  for (const [name, send] of senders) {
    server.get(addressOf(name), { config: { access: "page" } }, async (request, reply) => send(request, reply));
  }
  const index = senders.get(INDEX);
  if (index === undefined) throw new Error("The build has no page.");
  return index;
}

function addressOf(name: string): string {
  return name === INDEX ? "/" : `/${name.slice(CLIENT.length)}`;
}

function readChecked(file: string, hash: string | undefined): Buffer {
  const content = fs.readFileSync(file);
  if (hashOf(content) !== hash) throw new Error("A built file does not match its hash.");
  return content;
}

function hashOf(content: Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

/** Puts each fact in the place that a file keeps for it, such as `{{build}}`. */
function fillIn(content: Buffer, facts: Readonly<Record<string, string>>): Buffer {
  return Buffer.from(Object.entries(facts).reduce((text, [name, fact]) => text.replaceAll(`{{${name}}}`, fact), content.toString("utf8")));
}

function sender(file: string, content: Buffer): SendPage {
  const hash = hashOf(content);
  const compressed = gzipSync(content);
  const type = CONTENT_TYPES.get(extname(file)) ?? "application/octet-stream";
  return (request, reply) => {
    // The browser asks again each time, so that a new build shows at once.
    reply.headers({ "cache-control": "no-cache", etag: `"${hash}"`, vary: "accept-encoding" }).type(type);
    if (request.headers["if-none-match"] === `"${hash}"`) return reply.code(304).send();
    const takesGzip = /\bgzip\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))/.test(String(request.headers["accept-encoding"]));
    return takesGzip ? reply.header("content-encoding", "gzip").send(compressed) : reply.send(content);
  };
}
