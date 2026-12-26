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

/** Machine sharing, login, and plan-source handling used by the server and command. */
const MACHINES = {
  name: "machines",
  test: /[\\/]server[\\/](?:(?:machines|receiver|devices|login)[\\/]|library[\\/]plan-(?:history|source)\.ts$)/,
  priority: 100,
  includeDependenciesRecursively: false,
};

/** What asks the local T3 Code, for the activity sync and for the Hub's threads, and the Hub's kept and archived items. */
const T3 = {
  name: "t3",
  test: /[\\/]server[\\/](?:t3-(?:sync|threads)|hub-items)[\\/]/,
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
const SLICE_VIEW_CODE = "__UPSHOT_STANDALONE_SLICE_VIEW_CODE__";
const standaloneSliceView: Plugin = {
  name: "upshot-standalone-slice-view",
  load: {
    filter: { id: /[\\/]server[\\/]library[\\/]slice-view-code\.ts$/ },
    handler: () => `export const sliceViewCode = "${SLICE_VIEW_CODE}";`,
  },
  // Keep the embedded program a quoted string after the surrounding module is compacted.
  renderChunk(code) {
    const marker = /(["'`])__UPSHOT_STANDALONE_SLICE_VIEW_CODE__\1/;
    if (!marker.test(code)) return;
    const source = readFileSync(join(APP, "slice-view", "slice-view.ts"), "utf8").replaceAll("\r\n", "\n");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext },
    });
    return code.replace(marker, () => JSON.stringify(outputText));
  },
};

const FOR_NODE = { cwd: APP, platform: "node", tsconfig: false } as const;
const OUTPUT = { format: "esm", minify: false, comments: false, entryFileNames: "[name].mjs" } as const;

/** Keep the largest server chunks within the package's per-file budgets. */
const compactServerChunks: Plugin = {
  name: "upshot-compact-server-chunks",
  renderChunk(code, { fileName }) {
    if (!["builder.mjs", "library.mjs", "listener.mjs", "machines.mjs"].includes(fileName)) return;
    const result = minifySync(fileName, code, {
      module: true,
      compress: false,
      mangle: fileName === "machines.mjs" || fileName === "library.mjs" ? { keepNames: true } : false,
      codegen: { removeWhitespace: true },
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
    return null;
  },
};

const programLink: Plugin = {
  name: "upshot-program-link",
  resolveId(source) {
    return source.startsWith(".") && source.endsWith("/programs/index.ts")
      ? { id: "./programs.mjs", external: true }
      : null;
  },
};

/** Builds the command, the server and the worker as modules that import only each other and Node.js. */
export async function buildNode(out: string, plugins: Plugin[]): Promise<void> {
  // Both entry points import the same program runner with stable named exports.
  await build({
    ...FOR_NODE,
    input: { programs: "server/programs/index.ts" },
    plugins: [builtIns, ...plugins],
    output: { dir: out, ...OUTPUT, codeSplitting: false },
  });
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
    plugins: [builtIns, programLink, noLogTransports, compactServerChunks, standaloneSliceView, ...plugins],
    output: {
      dir: out,
      ...OUTPUT,
      chunkFileNames: "[name].mjs",
      codeSplitting: {
        groups: [LIBRARY, MACHINES, T3, ...groupByPackage({
          zod: ["zod"],
          // Two small groups in one file, because the package may hold only 40. It comes before `ajv`, which would take in `fast-uri`.
          "pino-uri": ["fast-uri", "pino", "sonic-boom", "pino-std-serializers", "safe-stable-stringify", "@pinojs/redact"],
          ajv: ["ajv"],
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
    plugins: [builtIns, commandLinks, programLink, ...plugins],
    output: {
      dir: out, ...OUTPUT, codeSplitting: false,
      // Keep the standalone command inside the package's per-file limit.
      minify: { compress: false, mangle: { keepNames: true }, codegen: { removeWhitespace: true } },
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
