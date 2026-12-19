import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import type { Plugin } from "rolldown";
import { z } from "zod";

import { IMPLICIT_PACKAGES, MIT_TERMS_FROM, MIT_WITHOUT_TEXT, REVIEWED_PACKAGES } from "./packages.ts";

const packageSchema = z.object({
  name: z.string().optional(),
  version: z.string().optional(),
  license: z.string().optional(),
});
const LICENSE_FILE = /^(?:licen[cs]e|copying)(?:[.-].*)?$/i;
const LEGAL_COMMENT = /\/\*(?:!|[^*]|\*(?!\/))*?\*\//g;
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
  const comments = [...files].sort().flatMap((file) => legalComments(readFileSync(file, "utf8")));
  return { name, version, license, text: licenseText(folder) ?? mitText(folder, name, license), comments };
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
  readonly #styleComments: string[] = [];

  plugin(): Plugin {
    return {
      name: "upshot-packages",
      generateBundle: (_options, bundle) => {
        for (const output of Object.values(bundle)) {
          if (output.type !== "chunk") {
            output.source = this.#moveComments(output.source);
            continue;
          }
          for (const specifier of [...output.imports, ...output.dynamicImports]) {
            if (!specifier.startsWith("node:") && !(specifier in bundle)) {
              throw new Error(`${output.fileName}: imports ${specifier}, which is not built in`);
            }
          }
          for (const id of output.moduleIds) this.add(id);
        }
      },
    };
  }

  /** Takes the license comments out of a style sheet, which only Tailwind adds. */
  #moveComments(source: string | Uint8Array): string | Uint8Array {
    if (typeof source !== "string") return source;
    this.#styleComments.push(...legalComments(source));
    return source.replace(LEGAL_COMMENT, (comment) => (IS_LEGAL.test(comment) ? "" : comment)).trimStart();
  }

  add(id: string): void {
    // Vite writes ids with forward slashes on Windows and Rolldown does not.
    const file = resolve(id.replace(/[?#].*$/, "").replace(/^\0/, ""));
    const folder = packageFolder(file);
    if (folder === null || !existsSync(file)) return;
    this.#files.set(folder, (this.#files.get(folder) ?? new Set()).add(file));
  }

  packages(modules: string): BundledPackage[] {
    for (const name of IMPLICIT_PACKAGES) {
      const folder = join(modules, name);
      if (!this.#files.has(folder)) this.#files.set(folder, new Set());
    }
    const problems: string[] = [];
    const packages: BundledPackage[] = [];
    for (const [folder, files] of this.#files) {
      try {
        const found = readPackage(folder, files);
        const moved = found.name === "tailwindcss" ? this.#styleComments : [];
        packages.push({ ...found, comments: [...found.comments, ...moved] });
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (problems.length > 0) throw new Error(`Packages that may not be bundled:\n  ${problems.sort().join("\n  ")}`);
    return packages.sort((a, b) => compare(`${a.name}@${a.version}`, `${b.name}@${b.version}`));
  }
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
