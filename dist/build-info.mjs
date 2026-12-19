import { i as string, n as object, r as record, t as boolean } from "./zod.mjs";
import fs from "node:fs";
import { join } from "node:path";

// shared/build-info.ts
const sha256 = string().regex(/^[0-9a-f]{64}$/);
const buildInfoSchema = object({
	build: string().regex(/^[0-9a-f]{12}$/),
	version: string().min(1),
	ready: boolean(),
	source: sha256,
	files: record(string(), sha256)
});
function describeBuild(info) {
	const preview = info.ready ? "" : ", a preview";
	return `Upshot dashboard ${info.version} (build ${info.build}${preview})`;
}

// server/build-info/index.ts
function readBuildInfo(folder) {
	const record = JSON.parse(fs.readFileSync(join(folder, "build.json"), "utf8"));
	return buildInfoSchema.parse(record);
}

export { describeBuild as n, readBuildInfo as t };