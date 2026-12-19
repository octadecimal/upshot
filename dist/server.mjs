import { o as __toESM } from "./rolldown-runtime.mjs";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { t as require_fastify } from "./fastify.mjs";
import { t as readBuildInfo } from "./build-info.mjs";

// server/index.ts
var import_fastify = /* @__PURE__ */ __toESM(require_fastify(), 1);
const CONTENT_TYPES = /* @__PURE__ */ new Map([
	[".css", "text/css; charset=utf-8"],
	[".html", "text/html; charset=utf-8"],
	[".js", "text/javascript; charset=utf-8"]
]);
const CLIENT = "client/";
function createServer(folder = import.meta.dirname) {
	const info = readBuildInfo(folder);
	const server = (0, import_fastify.default)({ logger: false });
	server.addHook("onRequest", async (_request, reply) => {
		reply.header("content-security-policy", "default-src 'self'; base-uri 'none'; frame-ancestors 'none'");
		reply.header("x-content-type-options", "nosniff");
	});
	server.get("/api/build", () => ({
		build: info.build,
		version: info.version,
		ready: info.ready
	}));
	for (const name of Object.keys(info.files).filter((file) => file.startsWith(CLIENT))) {
		const route = name === `${CLIENT}index.html` ? "/" : `/${name.slice(7)}`;
		const type = CONTENT_TYPES.get(extname(name)) ?? "application/octet-stream";
		server.get(route, async (_request, reply) => reply.type(type).send(await readFile(join(folder, name))));
	}
	return server;
}

export { createServer };