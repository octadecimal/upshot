import { createHash } from "node:crypto";

import { openRegistry } from "../library/index.ts";
import type { Selection } from "./wire.ts";

/** Raw origin, so a local SSH alias or Git URL rewrite cannot silently approve another repository. */
export function originFingerprint(value: string): string {
  const scp = /^(?:[^@/:\\\s]+@)?([a-z0-9.-]+):([^/\\\s][^\\\s]*)$/i.exec(value);
  let host: string;
  let path: string;
  if (scp?.[1] && scp[2] && !value.includes("://")) {
    host = scp[1];
    path = scp[2];
  } else {
    const match = /^(https|ssh):\/\/([^/\\\s]+)\/([^\\\s]+)$/i.exec(value);
    if (!match?.[1] || !match[2] || !match[3]) throw mismatch();
    const url = new URL(value);
    if ((url.port && !(url.protocol === "ssh:" && url.port === "22")) || url.search || url.hash) throw mismatch();
    host = url.hostname;
    // Use the original path, since URL would normalize dot segments.
    path = match[3];
  }
  const repo = path.replace(/\.git$/, "");
  if (!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(host) ||
      !/^[\w.-]+(?:\/[\w.-]+)+$/.test(repo) || repo.split("/").some(part => part === "." || part === "..")) throw mismatch();
  return createHash("sha256").update(host.toLowerCase() + "/" + repo).digest("hex");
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
  try { url = openRegistry(home).inspectSharing(saved.id, saved.generation); }
  catch { return "unavailable"; }
  if (url === null) return "changed";
  try { return originFingerprint(url) === saved.fingerprint ? "current" : "changed"; }
  catch { return "changed"; }
}

export async function checkActionProject(home: string, saved: Selection): Promise<boolean> {
  try {
    const url = await openRegistry(home).inspectSharingAsync(saved.id, saved.generation);
    return url !== null && originFingerprint(url) === saved.fingerprint;
  } catch { return false; }
}
