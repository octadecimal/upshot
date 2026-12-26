import { createHash } from "node:crypto";

import { openRegistry, originParts } from "../library/index.ts";
import type { Selection } from "./wire.ts";

/** Raw origin, so a local SSH alias or Git URL rewrite cannot silently approve another repository. */
export function originFingerprint(value: string): string {
  const parsed = originParts(value);
  if (!parsed) throw mismatch();
  const { host, repository } = parsed;
  return createHash("sha256").update(host + "/" + repository).digest("hex");
}

function mismatch() {
  return new Error("Use matching standard SSH or HTTPS origin URLs. Aliases, forks and changed repository names need fresh approval.");
}

export function registeredProject(home: string, input: string, approve = false): Selection {
  try {
    const { id, generation, url } = openRegistry(home).sharingProject(input, approve);
    if (!generation) throw new Error("The registration has no generation.");
    return { id, generation, fingerprint: originFingerprint(url) };
  } catch {
    // Git and URL errors can contain local paths or credentials.
    throw new Error("Choose a registered repository with one standard SSH or HTTPS fetch URL for origin. Check the registration and origin on this PC.");
  }
}

export function projectFingerprint(home: string, input: string): string {
  try { return originFingerprint(openRegistry(home).sharingProject(input).url); }
  catch { throw mismatch(); }
}

export type ProjectHealth = "current" | "changed" | "unavailable";

export function checkProject(home: string, saved: Selection): ProjectHealth {
  let url: string | null;
  try { url = openRegistry(home).checkSharing(saved.id, saved.generation); }
  catch { return "unavailable"; }
  if (url === null) return "changed";
  try { return originFingerprint(url) === saved.fingerprint ? "current" : "changed"; }
  catch { return "changed"; }
}

export async function refreshProject(home: string, saved: Selection): Promise<void> {
  try { await openRegistry(home).refreshSharing(saved.id, saved.generation); }
  catch { /* The synchronous guard still decides whether sharing can proceed. */ }
}

export async function checkActionProject(home: string, saved: Selection): Promise<boolean> {
  try {
    const url = await openRegistry(home).inspectSharingAsync(saved.id, saved.generation);
    return url !== null && originFingerprint(url) === saved.fingerprint;
  } catch { return false; }
}
