import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { type BuildInfo, buildInfoSchema } from "../shared/build-info.ts";
import { RELEASE } from "./release.ts";

const APP = join(import.meta.dirname, "..");
const MANIFEST = "build.json";

function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** A hash of each file name with its content's hash, in an order that is the same on every system. */
function treeHash(files: Readonly<Record<string, string>>): string {
  return sha256(Object.keys(files).sort().map((name) => `${files[name] ?? ""}  ${name}\n`).join(""));
}

/** Hashes every source file that Git does not ignore, apart from the tests, with LF line endings. */
function sourceHash(): string {
  const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "."], {
    cwd: APP,
    encoding: "utf8",
  });
  const names = listed.split("\0").filter((name) => name !== "" && !name.startsWith("tests/") && existsSync(join(APP, name)));
  return treeHash(Object.fromEntries(
    names.map((name) => [name, sha256(readFileSync(join(APP, name), "utf8").replaceAll("\r\n", "\n"))]),
  ));
}

function version(): string {
  if (!RELEASE.ready) return `4.0.0-preview.${String(RELEASE.previewSlice)}`;
  const manifest: unknown = JSON.parse(readFileSync(join(APP, "..", "package.json"), "utf8"));
  return z.object({ version: z.string() }).parse(manifest).version;
}

/** Writes `build.json` for the files in a folder. The build ID comes from those files, so equal builds share it. */
export function writeManifest(out: string): BuildInfo {
  const names = readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(out.length + 1).replaceAll("\\", "/"))
    .filter((name) => name !== MANIFEST)
    .sort();
  const files = Object.fromEntries(names.map((name) => [name, sha256(readFileSync(join(out, name)))]));
  const info = buildInfoSchema.parse({
    build: treeHash(files).slice(0, 12),
    version: version(),
    ready: RELEASE.ready,
    source: sourceHash(),
    files,
  });
  writeFileSync(join(out, MANIFEST), `${JSON.stringify(info, null, 2)}\n`);
  return info;
}
