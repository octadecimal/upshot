import { isAbsolute } from "node:path";

import { z } from "zod";

export const reviewKey = z.strictObject({
  root: z.string().min(1).max(4096).refine(path => isAbsolute(path) && !/^[\\/]{2}/.test(path)),
  kind: z.enum(["plan", "build"]),
});
export const buildMaterial = z.enum(["plan", "diff", "instructions", "pull-request", "artifact", "findings"]);
export const planMaterial = z.enum(["draft", "index", "brief", "approach", "evidence"]);
export const reviewScope = reviewKey.extend({
  project: z.string().max(512).regex(/^[\w.-]+(?:\/[\w.-]+){3,}$/),
  visibility: z.enum(["public", "private", "internal"]),
  providers: z.array(z.string().max(128).regex(/^[\w.-]+$/)).min(1).max(32),
  material: z.array(z.union([planMaterial, buildMaterial])).min(1).max(10),
  limits: z.string().min(1).max(1024).refine(value => value.trim() === value && !/\p{Cc}/u.test(value)),
  // Which slices a build review covers. A plan offer has none.
  coverage: z.literal("by-risk").optional(),
});

/** Accept network URLs and Git's scp syntax only. Keep credentials out of hashes and prompts. */
export function reviewDestination(value: string): string | undefined {
  if (/[\s\\\p{Cc}]/u.test(value)) return;
  const address = value.split(/[?#]/, 1)[0] ?? "";
  if (!address.includes("://")) {
    if (!/^(?:[\w.-]+@)?[\w.-]{2,}:[^:@]+$/.test(address) || /^(?:https?|ssh|git|file):/i.test(address)) return;
    return address.replace(/^[^@]+@/, "");
  }
  const match = /^(https?|ssh|git):\/\/(?:[^/@]*@)?([\w.-]+(?::\d+)?\/.+)$/.exec(address);
  if (!match?.[1] || !match[2] || !URL.canParse(address)) return;
  return `${match[1]}://${match[2]}`;
}
