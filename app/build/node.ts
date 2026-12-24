import { copyFileSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join } from "node:path";

import { build, type Plugin } from "rolldown";
import { minifySync } from "rolldown/utils";
import ts from "typescript";

import { groupByPackage } from "./groups.ts";

const APP = join(import.meta.dirname, "..");
const BUILT_IN = new Set(builtinModules);

/** The command, server and snapshot worker share these tools. */
const LIBRARY = {
  name: "library",
  test: /[\\/](?:shared[\\/]|server[\\/](?:routing[\\/]|plan-tools[\\/]|library[\\/]slice-view-code\.ts$))/,
  priority: 100,
  includeDependenciesRecursively: false,
};

/** Programs start from a module of their own, which the same test names. */
const PROGRAMS = { name: "programs", test: /[\\/]server[\\/]programs[\\/]/, priority: 100 };

/** Machine sharing, login, and plan-source handling used by the server and command. */
const MACHINES = {
  name: "machines",
  test: /[\\/]server[\\/](?:(?:machines|receiver|devices|login)[\\/]|library[\\/]plan-(?:history|source)\.ts$)/,
  priority: 100,
  includeDependenciesRecursively: false,
};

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

/** The standalone browser has the program in its HTML and needs no asset request. */
const standaloneSliceView: Plugin = {
  name: "upshot-standalone-slice-view",
  load: {
    filter: { id: /[\\/]server[\\/]library[\\/]slice-view-code\.ts$/ },
    handler() {
      const source = readFileSync(join(APP, "slice-view", "slice-view.ts"), "utf8").replaceAll("\r\n", "\n");
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext },
      });
      return `export const sliceViewCode = ${JSON.stringify(outputText)};`;
    },
  },
};

const FOR_NODE = { cwd: APP, platform: "node", tsconfig: false } as const;
const OUTPUT = { format: "esm", minify: false, comments: false, entryFileNames: "[name].mjs" } as const;

/** Keep the largest server chunks within the package's per-file budgets. */
const compactServerChunks: Plugin = {
  name: "upshot-compact-server-chunks",
  renderChunk(code, { fileName }) {
    if (!["builder.mjs", "listener.mjs", "machines.mjs", "library.mjs"].includes(fileName)) return;
    const result = minifySync(fileName, code, {
      module: true,
      compress: false,
      mangle: fileName === "machines.mjs" || fileName === "library.mjs" ? { keepNames: true } : false,
      // Preserve escaped quotes inside the library's embedded slice-browser source.
      codegen: { removeWhitespace: fileName !== "library.mjs" },
    });
    if (result.errors.length > 0) this.error(`Could not compact ${fileName}: ${JSON.stringify(result.errors)}`);
    return result.code;
  },
};

const commandLinks: Plugin = {
  name: "upshot-command-links",
  resolveId(source, importer) {
    const from = importer?.replaceAll("\\", "/");
    if (source === "./index.ts" && from?.endsWith("/cli/entry.ts") === true) {
      return { id: "./cli.mjs", external: true };
    }
    if (source === "../programs/index.ts" && from?.endsWith("/server/plan-tools/plan-history.ts") === true) {
      return { id: "./programs-api.mjs", external: true };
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
      "programs-api": "server/programs/index.ts",
      server: "server/index.ts",
      serve: "server/serve.ts",
      worker: "server/worker.ts",
    },
    transform: { define: { "process.env.NODE_ENV": JSON.stringify("production") } },
    plugins: [builtIns, noLogTransports, standaloneSliceView, compactServerChunks, ...plugins],
    output: {
      dir: out,
      ...OUTPUT,
      chunkFileNames: "[name].mjs",
      codeSplitting: {
        groups: [PROGRAMS, LIBRARY, MACHINES, ...groupByPackage({
          zod: ["zod"],
          uri: ["fast-uri"],
          ajv: ["ajv"],
          pino: ["pino", "sonic-boom", "pino-std-serializers", "safe-stable-stringify", "@pinojs/redact"],
          json: ["fast-json-stringify", "ajv-formats", "json-schema-ref-resolver", "@fastify/merge-json-schemas"],
          routing: ["find-my-way", "semver", "ret", "safe-regex2", "fast-querystring"],
          requests: ["fastify/lib/config-validator.js", "light-my-request", "cookie", "set-cookie-parser", "avvio", "ipaddr.js", "secure-json-parse", "toad-cache"],
          fastify: ["fastify"],
        })],
      },
    },
  });
  // The small plan command has no dependency on the dashboard or the learning store.
  await build({
    ...FOR_NODE,
    input: { command: "cli/entry.ts" },
    plugins: [builtIns, commandLinks, ...plugins],
    output: {
      dir: out, ...OUTPUT, codeSplitting: false,
      // Keep the standalone command inside the package's per-file limit.
      minify: { compress: false, mangle: false, codegen: { removeWhitespace: true } },
    },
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
