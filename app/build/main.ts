import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { build as buildClient } from "vite";

import { describeBuild } from "../shared/build-info.ts";
import { licenseFile, PackageCollector } from "./licenses.ts";
import { writeManifest } from "./manifest.ts";
import { buildNode } from "./node.ts";
import { buildServiceWorker } from "./service-worker.ts";

const APP = join(import.meta.dirname, "..");

/** Fails when a folder holds something other than an earlier build, so that the build never deletes it. */
function checkReplaceable(folder: string): void {
  if (existsSync(folder) && readdirSync(folder).length > 0 && !existsSync(join(folder, "build.json"))) {
    throw new Error(`${folder} holds files that are not a build. Nothing was changed.`);
  }
}

const { values } = parseArgs({ options: { dist: { type: "boolean", default: false }, out: { type: "string" } } });
const out = values.dist ? join(APP, "..", "dist") : resolve(values.out ?? join(APP, ".build"));
checkReplaceable(out);
// A build that fails leaves the earlier one as it was.
const partial = join(APP, ".build-partial");
rmSync(partial, { recursive: true, force: true });
const collector = new PackageCollector();
await buildNode(partial, [collector.plugin()]);
await buildClient({
  configFile: join(import.meta.dirname, "client.config.ts"),
  logLevel: "warn",
  plugins: [collector.clientPlugin()],
  build: { outDir: join(partial, "client"), emptyOutDir: false },
});
await buildServiceWorker(partial, [collector.plugin()]);
writeFileSync(join(partial, "THIRD-PARTY-LICENSES.txt"), licenseFile(collector.packages(join(APP, "node_modules"))));
const info = writeManifest(partial);
rmSync(out, { recursive: true, force: true });
cpSync(partial, out, { recursive: true });
rmSync(partial, { recursive: true });
console.log(`${describeBuild(info)}\n${out}`);
