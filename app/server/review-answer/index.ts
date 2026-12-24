import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

import { z } from "zod";

import { takeLock } from "../lock/index.ts";
import { openReviewFolder, removeFile } from "../private-folder/index.ts";
import { gitRegistrationRoot, runGitText } from "../programs/index.ts";

const key = z.strictObject({
  root: z.string().min(1).max(4096).refine(path => isAbsolute(path) && !/^[\\/]{2}/.test(path)),
  kind: z.enum(["plan", "build"]),
});
const scope = key.extend({
  project: z.string().max(512).regex(/^[\w.-]+(?:\/[\w.-]+){3,}$/),
  visibility: z.enum(["public", "private", "internal"]),
  providers: z.array(z.string().max(128).regex(/^[\w.-]+$/)).min(1).max(32),
  material: z.array(z.enum([
    "draft", "index", "brief", "approach", "plan", "diff", "instructions", "pull-request", "artifact", "evidence", "findings",
  ])).min(1).max(10),
  limits: z.string().min(1).max(1024).refine(value => value.trim() === value && !/\p{Cc}/u.test(value)),
});
const save = scope.extend({ answer: z.enum(["review", "skip", "approach", "ask-each-time"]) });

function digest(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

/** Include effective URL rewrites and every push destination. No URL leaves this function. */
function remoteFingerprint(path: string) {
  const lines = z.array(z.string().min(1).regex(/^[^\p{Cc}\uFFFD]+$/u)).min(1).max(64);
  function remote(...args: string[]) {
    const output = runGitText(path, ["remote", ...args], [], { maxBuffer: 64 * 1024 });
    return lines.parse(output.replace(/\r?\n$/, "").split(/\r?\n/));
  }
  return digest(JSON.stringify(remote().sort().map(name => [
    name, remote("get-url", "--all", "--", name), remote("get-url", "--push", "--all", "--", name),
  ])));
}

function record(choice: object) {
  return JSON.stringify({ ...choice, checksum: digest(JSON.stringify(choice)) }) + "\n";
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
  if (!folder) return request === null ? "forgotten" : "ask";
  const release = action === "check" ? undefined : takeLock(folder, "reviews.lock");
  if (release === null) throw new Error("Another writer is changing review answers.");
  try {
    if (request === null) {
      removeFile(folder.file(name));
      return "forgotten";
    }
    const { project, visibility, providers, material, limits, answer } = request;
    const allowed = kind === "plan" ? ["draft", "index", "brief", "approach", "evidence"]
      : ["plan", "diff", "instructions", "pull-request", "artifact", "findings"];
    if (material.some(item => !allowed.includes(item)) || new Set(material).size !== material.length || new Set(providers).size !== providers.length) {
      throw new Error("Ambiguous scope.");
    }
    const file = lstatSync(folder.file(name), { throwIfNoEntry: false });
    if (file && file.size > 64 * 1024) throw new Error("Oversized review answer.");
    const stored = folder.read(name);
    const checkout = [path, String(git.dev), String(git.ino), String(git.birthtimeNs)];
    const identity = { version: 1, checkout, project, kind };
    // Asking every time grants nothing and survives changes to the proposed offer.
    const alwaysAsk = record({ ...identity, answer: "ask-each-time" });
    if (answer === "ask-each-time") {
      folder.write(name, alwaysAsk);
      return "saved";
    }
    if (stored === alwaysAsk) {
      if (answer !== null) throw new Error("Clear ask-each-time before changing it.");
      return "ask-each-time";
    }
    const answers = ["review", "skip"];
    if (kind === "plan" && material.includes("approach")) answers.push("approach");
    const offer = { ...identity, remotes: remoteFingerprint(path), visibility, providers: providers.sort(), material: material.sort(), limits };
    if (answer !== null) {
      if (!answers.includes(answer)) throw new Error("Choice outside offer.");
      folder.write(name, record({ ...offer, answer }));
      return "saved";
    }
    // Even a parseable edit (a flipped decision, duplicate key or truncated limit) must ask again.
    return answers.find(choice => record({ ...offer, answer: choice }) === stored) ?? "ask";
  } finally {
    release?.();
  }
}
