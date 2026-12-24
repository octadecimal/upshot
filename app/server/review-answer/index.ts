import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

import { z } from "zod";

import { openReviewFolder, removeFile } from "../private-folder/index.ts";
import { gitRegistrationRoot } from "../programs/index.ts";

const key = z.strictObject({
  root: z.string().min(1).max(4096).refine(path => isAbsolute(path) && !/^[\\/]{2}/.test(path)),
  kind: z.enum(["plan", "build"]),
});
const scope = key.extend({
  project: z.string().max(512).regex(/^[\w.-]+(?:\/[\w.-]+){3,}$/),
  visibility: z.enum(["public", "private", "internal"]),
  providers: z.array(z.string().max(128).regex(/^[\w.-]+$/)).min(1).max(32),
  material: z.array(z.enum([
    "draft", "index", "brief", "approach", "plan", "diff", "instructions", "pull-request", "artifact", "evidence",
  ])).min(1).max(10),
  limits: z.string().min(1).max(1024).refine(value => value.trim() === value && !/\p{Cc}/u.test(value)),
});
const save = scope.extend({ answer: z.enum(["review", "skip", "approach", "ask-each-time"]) });

function digest(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function outsideRepository(home: string) {
  for (let dir = realpathSync.native(home); ; dir = dirname(dir)) {
    if (lstatSync(join(dir, ".git"), { throwIfNoEntry: false })) throw new Error("Home in a checkout.");
    if (dirname(dir) === dir) return;
  }
}

/** The caller verifies the host identity and visibility live. A path alone cannot identify a project. */
export function reviewAnswer(home: string, action: "check" | "save" | "forget", data: unknown): string {
  const request = action === "forget" ? null : action === "save" ? save.parse(data) : { ...scope.parse(data), answer: null };
  const { root, kind } = request ?? key.parse(data);
  const path = realpathSync.native(root);
  const git = lstatSync(join(path, ".git"), { bigint: true });
  if (!git.isDirectory() || realpathSync.native(gitRegistrationRoot(path).trimEnd()) !== path) {
    throw new Error("Expected the primary checkout.");
  }
  const name = digest(path) + "." + kind + ".json";
  outsideRepository(home);
  const folder = openReviewFolder(home, action === "save");
  if (folder && lstatSync(folder.file(".git"), { throwIfNoEntry: false })) throw new Error("Storage in a checkout.");
  if (request === null) {
    if (folder) removeFile(folder.file(name));
    return "forgotten";
  }
  if (!folder) return "ask";

  const { project, visibility, providers, material, limits } = request;
  const allowed = kind === "plan" ? ["draft", "index", "brief", "approach", "evidence"] : ["plan", "diff", "instructions", "pull-request", "artifact"];
  if (material.some(item => !allowed.includes(item)) || new Set(material).size !== material.length || new Set(providers).size !== providers.length) {
    throw new Error("Ambiguous scope.");
  }
  const answers = ["review", "skip", "ask-each-time"];
  if (kind === "plan" && material.includes("approach")) answers.push("approach");
  const checkout = [path, String(git.dev), String(git.ino), String(git.birthtimeNs)];
  const offered = { project, visibility, kind, providers: providers.sort(), material: material.sort(), limits };

  // Compare the entire file against the few possible answers. Even a parseable edit
  // (including a flipped decision, duplicate key or truncated limit) must ask again.
  function record(answer: string) {
    const choice = { version: 1, checkout, ...offered, answer };
    return JSON.stringify({ ...choice, checksum: digest(JSON.stringify(choice)) }) + "\n";
  }
  if (request.answer !== null) {
    const { answer } = request;
    if (!answers.includes(answer)) throw new Error("Choice outside offer.");
    folder.write(name, record(answer));
    return "saved";
  }
  const file = lstatSync(folder.file(name), { throwIfNoEntry: false });
  if (!file || file.size > 64 * 1024) return "ask";
  const stored = folder.read(name);
  return answers.find(answer => record(answer) === stored) ?? "ask";
}
