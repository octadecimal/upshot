import { copyFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join } from "node:path";

import { build, type Plugin } from "rolldown";

import { groupByPackage } from "./groups.ts";

const APP = join(import.meta.dirname, "..");
const BUILT_IN = new Set(builtinModules);

/** The 3.x libraries start Git, so they are in one file of their own, which `tests/built_files.py` names. */
const LIBRARY = {
  name: "library",
  test: /[\\/](?:tools[\\/]dashboard[\\/]|server[\\/](?:routing|plan-tools)[\\/])/,
  priority: 100,
  includeDependenciesRecursively: false,
};

/** Programs start from a module of their own, which the same test names. */
const PROGRAMS = { name: "programs", test: /[\\/]server[\\/]programs[\\/]/, priority: 100 };

/** Gives every built-in module its `node:` name, which is the form the package checks accept. */
const builtIns: Plugin = {
  name: "upshot-built-ins",
  resolveId: {
    order: "pre",
    handler(source) {
      const name = source.replace(/^node:/, "");
      return BUILT_IN.has(name) || source.startsWith("node:") ? { id: `node:${name}`, external: true } : null;
    },
  },
};

/**
 * Pino finds a log transport by its caller's path and starts it from files beside its own source, which
 * a bundle does not have. Without this, the built server would hold code that can only fail.
 */
const noLogTransports: Plugin = {
  name: "upshot-no-log-transports",
  load: {
    filter: { id: /[\\/]node_modules[\\/]pino[\\/]lib[\\/](?:transport|caller)\.js$/ },
    handler: (id) => id.endsWith("caller.js")
      ? "module.exports = () => [];"
      : 'module.exports = () => { throw new Error("Log transports are not part of the built files."); };',
  },
};

const LOADS_RESULTS = "(await import('../routing/learning.mjs')).openLearningStore";

/**
 * The server gives the 3.x library the store of results. The library would load it by itself otherwise, and
 * that load needs a built file of its own, although nothing ever runs it.
 */
const noSecondStore: Plugin = {
  name: "upshot-no-second-store",
  transform: {
    filter: { id: /[\\/]tools[\\/]dashboard[\\/]snapshot\.mjs$/ },
    handler(code) {
      if (!code.includes(LOADS_RESULTS)) throw new Error("tools/dashboard/snapshot.mjs loads the store of results in another way now.");
      return { code: code.replace(LOADS_RESULTS, "null"), map: null };
    },
  },
};

const FOR_NODE = { cwd: APP, platform: "node", tsconfig: false } as const;
const OUTPUT = { format: "esm", minify: false, comments: false, entryFileNames: "[name].mjs" } as const;

const dashboardCommandLink: Plugin = {
  name: "upshot-dashboard-command-link",
  resolveId(source, importer) {
    if (source === "./index.ts" && importer?.replaceAll("\\", "/").endsWith("/cli/entry.ts") === true) {
      return { id: "./cli.mjs", external: true };
    }
    return null;
  },
};

/** Uses the source when an old dashboard module imports a compatibility path. */
const toolSources: Plugin = {
  name: "upshot-tool-sources",
  resolveId(source, importer) {
    if (importer?.replaceAll("\\", "/").includes("/tools/dashboard/") === true
      && /^\.\.\/plans\/(cli|plan-queries|plan-status)\.mjs$/.test(source)) {
      return join(APP, "server", "plan-tools", "index.ts");
    }
    if (importer?.replaceAll("\\", "/").includes("/tools/dashboard/") === true
      && /^\.\.\/routing\/[a-z-]+\.mjs$/.test(source)) {
      return join(APP, "server", "routing", "index.ts");
    }
    return null;
  },
};

/** Builds the command, the server and the worker as modules that import only each other and Node.js. */
export async function buildNode(out: string, plugins: Plugin[]): Promise<void> {
  await build({
    ...FOR_NODE,
    preserveEntrySignatures: "allow-extension",
    input: {
      cli: "cli/index.ts",
      open: "cli/open.ts",
      server: "server/index.ts",
      serve: "server/serve.ts",
      worker: "server/worker.ts",
    },
    transform: { define: { "process.env.NODE_ENV": JSON.stringify("production") } },
    plugins: [builtIns, noLogTransports, noSecondStore, toolSources, ...plugins],
    output: {
      dir: out,
      ...OUTPUT,
      chunkFileNames: "[name].mjs",
      codeSplitting: {
        groups: [PROGRAMS, LIBRARY, ...groupByPackage({
          zod: ["zod"],
          uri: ["fast-uri"],
          ajv: ["ajv"],
          pino: ["pino", "sonic-boom", "pino-std-serializers", "safe-stable-stringify", "@pinojs/redact"],
          json: ["fast-json-stringify", "ajv-formats", "json-schema-ref-resolver", "@fastify/merge-json-schemas"],
          routing: ["find-my-way", "semver", "ret", "safe-regex2", "fast-querystring"],
          requests: ["fastify/lib/config-validator.js", "light-my-request", "cookie", "set-cookie-parser", "avvio", "ipaddr.js", "secure-json-parse", "toad-cache"],
          fastify: ["fastify"],
          marked: ["marked"],
        })],
      },
    },
  });
  // The small plan command has no dependency on the dashboard or the learning store.
  await build({
    ...FOR_NODE,
    input: { command: "cli/entry.ts" },
    plugins: [builtIns, dashboardCommandLink, ...plugins],
    output: { dir: out, ...OUTPUT, codeSplitting: false },
  });
  // The launcher is copied out of the build and stays in place while the builds change, so it is one file.
  await build({
    ...FOR_NODE,
    input: { launcher: "server/launch.ts" },
    plugins: [builtIns, ...plugins],
    output: { dir: out, format: "esm", minify: false, comments: false, entryFileNames: "[name].mjs", codeSplitting: false },
  });
  copyFileSync(join(APP, "server", "login", "login.pyw"), join(out, "login.pyw"));
}
