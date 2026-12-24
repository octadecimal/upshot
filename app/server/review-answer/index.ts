import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";

import { z } from "zod";

import { takeLock } from "../lock/index.ts";
import { openReviewFolder, removeFile } from "../private-folder/index.ts";
import { gitRegistrationRoot, runGitText } from "../programs/index.ts";
import { buildMaterial, planMaterial, reviewDestination, reviewKey, reviewScope } from "../review-scope/index.ts";

const save = reviewScope.extend({ answer: z.enum(["review", "skip", "approach", "ask-each-time"]) });
const savedSets = z.object({ providers: reviewScope.shape.providers, material: reviewScope.shape.material });

function digest(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

/** Include effective URL rewrites and every push destination. */
function remoteFingerprint(path: string) {
  const lines = z.array(z.string().min(1).regex(/^[^\p{Cc}\uFFFD]+$/u)).min(1).max(64);
  function remote(...args: string[]) {
    const output = runGitText(path, ["remote", ...args], [], { maxBuffer: 64 * 1024 });
    return lines.parse(output.replace(/\r?\n$/, "").split(/\r?\n/));
  }
  function destination(value: string) {
    const safe = reviewDestination(value);
    if (!safe) throw new Error("Unrecognized remote.");
    return safe;
  }
  return digest(JSON.stringify(remote().sort().map(name => [
    name, remote("get-url", "--all", "--", name).map(destination),
    remote("get-url", "--push", "--all", "--", name).map(destination),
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
  const request = action === "forget" ? null : action === "save" ? save.parse(data) : { ...reviewScope.parse(data), answer: null };
  const { root, kind } = request ?? reviewKey.parse(data);
  const path = realpathSync.native(root);
  const git = lstatSync(join(path, ".git"), { bigint: true });
  if (!git.isDirectory() || realpathSync.native(gitRegistrationRoot(path).trimEnd()) !== path) {
    throw new Error("Expected the primary checkout.");
  }
  const name = digest(path) + "." + kind + ".json";
  const remotes = request === null ? undefined : remoteFingerprint(path);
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
    const { project, visibility, providers, material, limits, coverage, answer } = request;
    const allowed = kind === "plan" ? planMaterial : buildMaterial;
    if (material.some(item => !allowed.safeParse(item).success) || new Set(material).size !== material.length || new Set(providers).size !== providers.length || (coverage === undefined) !== (kind === "plan")) {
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
    const offer = { ...identity, remotes, visibility, providers: providers.sort(), material: material.sort(), limits, ...(coverage && { coverage }) };
    if (answer !== null) {
      if (answer === "approach" && !material.includes("approach")) throw new Error("Choice outside offer.");
      folder.write(name, record({ ...offer, answer }));
      return "saved";
    }
    // Even a parseable edit (a flipped decision, duplicate key or truncated limit) must ask again.
    if (!stored) return "ask";
    const parsed = savedSets.safeParse(JSON.parse(stored));
    if (!parsed.success) return "ask";
    const saved = parsed.data;
    if (!providers.every(id => saved.providers.includes(id)) || !material.every(item => saved.material.includes(item))) return "ask";
    const original = { ...offer, providers: saved.providers.sort(), material: saved.material.sort() };
    // A refusal saved before build offers named their coverage still sends nothing.
    const uncovered = Object.fromEntries(Object.entries(original).filter(([key]) => key !== "coverage"));
    if ([original, uncovered].some(shape => record({ ...shape, answer: "skip" }) === stored)) return "skip";
    if (!material.includes("approach") && record({ ...original, answer: "review" }) === stored) return "review";
    if (kind === "plan" && saved.material.includes("approach") && record({ ...original, answer: "approach" }) === stored) return "approach";
    return "ask";
  } finally {
    release?.();
  }
}
