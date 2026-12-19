import { join } from "node:path";

import { build, type Plugin } from "rolldown";

const APP = join(import.meta.dirname, "..");

/** Builds the service worker as one classic script, which every browser takes. It imports nothing at run time. */
export async function buildServiceWorker(out: string, plugins: Plugin[]): Promise<void> {
  await build({
    cwd: APP,
    input: "client/service-worker/index.ts",
    platform: "browser",
    tsconfig: false,
    plugins,
    output: { file: join(out, "client", "sw.js"), format: "iife", minify: false, comments: false },
  });
}
