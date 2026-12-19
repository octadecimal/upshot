import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

import Fastify, { type FastifyInstance } from "fastify";

import { readBuildInfo } from "./build-info/index.ts";

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
]);
const CLIENT = "client/";

/**
 * The server for the proof page. It serves only files that `build.json` lists, and no command
 * starts it: sign-in and the request checks come before one may.
 */
export function createServer(folder: string = import.meta.dirname): FastifyInstance {
  const info = readBuildInfo(folder);
  const server = Fastify({ logger: false });
  server.addHook("onRequest", async (_request, reply) => {
    reply.header("content-security-policy", "default-src 'self'; base-uri 'none'; frame-ancestors 'none'");
    reply.header("x-content-type-options", "nosniff");
  });
  server.get("/api/build", () => ({ build: info.build, version: info.version, ready: info.ready }));
  for (const name of Object.keys(info.files).filter((file) => file.startsWith(CLIENT))) {
    const route = name === `${CLIENT}index.html` ? "/" : `/${name.slice(CLIENT.length)}`;
    const type = CONTENT_TYPES.get(extname(name)) ?? "application/octet-stream";
    server.get(route, async (_request, reply) => reply.type(type).send(await readFile(join(folder, name))));
  }
  return server;
}
