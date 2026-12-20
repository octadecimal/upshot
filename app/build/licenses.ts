import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import type { Plugin } from "rolldown";
import type { Plugin as VitePlugin } from "vite";
import { z } from "zod";

import { IMPLICIT_PACKAGES, MIT_TERMS_FROM, MIT_WITHOUT_TEXT, REVIEWED_PACKAGES } from "./packages.ts";

const packageSchema = z.object({
  name: z.string().optional(),
  version: z.string().optional(),
  license: z.string().optional(),
});
const LICENSE_FILE = /^(?:licen[cs]e|copying)(?:[.-].*)?$/i;
const LEGAL_COMMENT = /\/\*(?:!|[^*]|\*(?!\/))*?\*\//g;
/** Tailwind writes a comment that starts like this above its output. None of its files holds it. */
const TAILWIND_BANNER = "/*! tailwindcss v";
const IS_LEGAL = /^\/\*!|@license|@preserve|\(c\)|copyright/i;

export interface BundledPackage {
  name: string;
  version: string;
  license: string;
  text: string;
  comments: readonly string[];
}

/** The folder of the installed package that holds a file, or null for a file of our own. */
export function packageFolder(file: string): string | null {
  if (!/[\\/]node_modules[\\/]/.test(file)) return null;
  for (let folder = dirname(file); dirname(folder) !== folder; folder = dirname(folder)) {
    const manifest = join(folder, "package.json");
    // A folder inside a package can have a package.json that only sets its module type.
    if (existsSync(manifest) && readManifest(manifest).version !== undefined) return folder;
  }
  return null;
}

function readManifest(file: string): z.infer<typeof packageSchema> {
  const manifest: unknown = JSON.parse(readFileSync(file, "utf8"));
  return packageSchema.parse(manifest);
}

/** Reads one package's license, and fails when the package or its license was not reviewed. */
export function readPackage(
  folder: string,
  files: Iterable<string> = [],
  reviewed: ReadonlyMap<string, string> = REVIEWED_PACKAGES,
): BundledPackage {
  const { name, version, license } = readManifest(join(folder, "package.json"));
  if (name === undefined || version === undefined) throw new Error(`${folder}: package.json has no name or version`);
  if (license === undefined) throw new Error(`${name}: package.json states no license`);
  const expected = reviewed.get(name);
  if (expected === undefined) throw new Error(`${name} (${license}) is not in build/packages.ts`);
  if (expected !== license) throw new Error(`${name}: was reviewed under ${expected}, and is now ${license}`);
  const comments = inSlashOrder(files).flatMap((file) => legalComments(readFileSync(file, "utf8")));
  return { name, version, license, text: licenseText(folder) ?? mitText(folder, name, license), comments };
}

/** Sorts paths as if each used forward slashes, so that the order is the same on every system. */
export function inSlashOrder(files: Iterable<string>): string[] {
  return [...files].sort((a, b) => compare(a.replaceAll("\\", "/"), b.replaceAll("\\", "/")));
}

function licenseText(folder: string): string | null {
  const file = readdirSync(folder).sort().find((entry) => LICENSE_FILE.test(entry));
  return file === undefined ? null : tidy(readFileSync(join(folder, file), "utf8"));
}

function mitText(folder: string, name: string, license: string): string {
  const copyright = MIT_WITHOUT_TEXT.get(name);
  if (copyright === undefined || license !== "MIT") throw new Error(`${name}: has no license file`);
  const terms = /^Permission is hereby granted[^]*/m.exec(licenseText(join(folder, "..", MIT_TERMS_FROM)) ?? "");
  if (terms === null) throw new Error(`${MIT_TERMS_FROM}: its license file does not hold the MIT terms`);
  return `${copyright}\n\n${terms[0]}`;
}

export function legalComments(source: string): string[] {
  return (source.match(LEGAL_COMMENT) ?? []).filter((comment) => IS_LEGAL.test(comment)).map(tidy);
}

function tidy(text: string): string {
  return text.replace(/\r\n?/g, "\n").split("\n").map((line) => line.trimEnd()).join("\n").trim();
}

/** Collects the packages that end up in the output, and fails on an import that no built file provides. */
export class PackageCollector {
  readonly #files = new Map<string, Set<string>>();
  readonly #styles = new Set<string>();
  readonly #styleComments: string[] = [];

  plugin() {
    return {
      name: "upshot-packages",
      generateBundle: (options, bundle) => {
        for (const output of Object.values(bundle)) {
          if (output.type !== "chunk") {
            output.source = this.#moveComments(output.source);
            continue;
          }
          for (const specifier of [...output.imports, ...output.dynamicImports]) {
            const builtEarlier = options.dir !== undefined && /^\.\/[\w-]+\.mjs$/.test(specifier)
              && existsSync(join(options.dir, specifier));
            if (!specifier.startsWith("node:") && !(specifier in bundle) && !builtEarlier) {
              throw new Error(`${output.fileName}: imports ${specifier}, which is not built in`);
            }
          }
          for (const id of output.moduleIds) this.add(id);
        }
      },
    } satisfies Plugin;
  }

  /**
   * The same for the client. Tailwind and Vite merge a style sheet or font that another style sheet names
   * into the output. It is a module of no chunk, and they tell the bundler only that they read the file.
   */
  clientPlugin(): VitePlugin {
    return {
      ...this.plugin(),
      configResolved: (config) => {
        for (const plugin of config.plugins) recordFilesRead(plugin, (file) => this.add(file));
      },
    };
  }

  /** Takes the license comments out of a style sheet. */
  #moveComments(source: string | Uint8Array): string | Uint8Array {
    if (typeof source !== "string") return source;
    this.#styleComments.push(...legalComments(source));
    return source.replace(LEGAL_COMMENT, (comment) => (IS_LEGAL.test(comment) ? "" : comment)).trimStart();
  }

  add(id: string): void {
    const file = resolve(id.replace(/[?#].*$/, "").replace(/^\0/, ""));
    if (!existsSync(file)) return;
    if (file.endsWith(".css")) this.#styles.add(file);
    const folder = packageFolder(file);
    if (folder !== null) this.#files.set(folder, (this.#files.get(folder) ?? new Set()).add(file));
  }

  packages(modules: string, reviewed: ReadonlyMap<string, string> = REVIEWED_PACKAGES): BundledPackage[] {
    for (const name of IMPLICIT_PACKAGES) {
      const folder = join(modules, name);
      if (!this.#files.has(folder)) this.#files.set(folder, new Set());
    }
    const problems = [...this.#styles].flatMap(pluginProblems);
    const packages: BundledPackage[] = [];
    for (const [folder, files] of this.#files) {
      try {
        packages.push(readPackage(folder, files, reviewed));
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      }
    }
    const known = new Set([...packages.flatMap(({ comments }) => comments), ...this.#ownComments()].map(oneLine));
    for (const comment of this.#styleComments.filter((entry) => !known.has(oneLine(entry)))) {
      const tailwind = comment.startsWith(TAILWIND_BANNER) ? packages.find(({ name }) => name === "tailwindcss") : undefined;
      if (tailwind === undefined) problems.push(`no file that was read holds this license comment: ${comment}`);
      else tailwind.comments = [...tailwind.comments, comment];
    }
    if (problems.length > 0) throw new Error(`Packages that may not be bundled:\n  ${problems.sort().join("\n  ")}`);
    return packages.sort((a, b) => compare(`${a.name}@${a.version}`, `${b.name}@${b.version}`));
  }

  #ownComments(): string[] {
    const own = [...this.#styles].filter((file) => packageFolder(file) === null);
    return own.flatMap((file) => legalComments(readFileSync(file, "utf8")));
  }
}

function oneLine(comment: string): string {
  return comment.replace(/\s+/g, " ");
}

/** Tailwind loads a plugin or a configuration from a package without telling the bundler which files it read. */
function pluginProblems(style: string): string[] {
  const found = readFileSync(style, "utf8").matchAll(/@(?:plugin|config)\s+(["'])(?!\.)(.+?)\1/g);
  return [...found].map(([, , name = ""]) => `${basename(style)}: loads the Tailwind plugin ${name} from a package, whose files the build cannot see`);
}

/** Passes on each file that a plugin says its transform read, which a bundle does not list. */
function recordFilesRead(plugin: VitePlugin, record: (file: string) => void): void {
  const hook = plugin.transform;
  if (hook === undefined) return;
  const handler = typeof hook === "function" ? hook : hook.handler;
  const recording: typeof handler = function (...args) {
    const addWatchFile = this.addWatchFile.bind(this);
    this.addWatchFile = (file) => {
      record(file);
      addWatchFile(file);
    };
    return handler.apply(this, args);
  };
  plugin.transform = typeof hook === "function" ? recording : { ...hook, handler: recording };
}

function compare(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** The text of THIRD-PARTY-LICENSES.txt. */
export function licenseFile(packages: readonly BundledPackage[]): string {
  const sections = packages.map(({ name, version, license, text, comments }) => {
    const unique = [...new Set(comments)];
    const moved = unique.length > 0 ? `\n\nComments moved from its files:\n\n${unique.join("\n\n")}` : "";
    return `${name} ${version} (${license})\n\n${text}${moved}`;
  });
  const rule = "-".repeat(80);
  return [
    "The built files in this folder contain code from the packages below, under these licenses.",
    ...sections,
  ].join(`\n\n${rule}\n\n`) + "\n";
}
