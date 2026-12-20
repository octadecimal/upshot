import { z } from "zod";

import type { PrivateFolder } from "../private-folder/index.ts";

const FILE = "server.json";
export const RECEIVER_FILE = "private-receiver.json";

/** Its presence reserves this private home for the receiver, including when its contents are unreadable. */
export function receiverConfigured(folder: PrivateFolder): boolean {
  return folder.read(RECEIVER_FILE) !== null;
}

export { EXIT_CODES } from "../ending/index.ts";

const recordSchema = z.object({
  /** Kept after a stop, so that the dashboard's address stays the same. */
  port: z.int().min(1).max(65535),
  run: z.object({ id: z.string(), pid: z.int().positive(), control: z.string() }).nullable(),
});

/** A damaged record still marks a home that was already used by a dashboard. */
export function hasServerRecord(folder: PrivateFolder): boolean {
  return folder.read(FILE) !== null;
}

/** Where the last server listened, and what a command needs to reach the one that runs now. */
export type ServerRecord = z.infer<typeof recordSchema>;

/** The record, or null when there is none or it is damaged: the next start then writes a new one. */
export function readRecord(folder: PrivateFolder): ServerRecord | null {
  const text = folder.read(FILE);
  if (text === null) return null;
  try {
    return recordSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

export function writeRecord(folder: PrivateFolder, record: ServerRecord): void {
  folder.write(FILE, `${JSON.stringify(record)}\n`);
}

export { takeLock } from "../lock/index.ts";
