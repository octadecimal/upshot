import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { basename } from "node:path";

import { randomText } from "../../server/identity/index.ts";
import { type AgentSession, type Inbox, Refused } from "../../server/inbox/index.ts";
import type { PrivateFolder } from "../../server/private-folder/index.ts";

export interface KeptSession extends AgentSession {
  /** The path of the file that holds the key. The key itself is never printed. */
  file: string;
}

const FILE = /^inbox-[0-9a-f-]{36}\.key$/;

/** Starts a session. Its file is there before the database knows it, so a crash cannot leave a session without a key. */
export function startSession(inbox: Inbox, folder: PrivateFolder, provider: AgentSession["provider"]): KeptSession {
  const session = { id: randomUUID(), provider };
  const name = nameOf(session.id);
  const key = randomText();
  folder.write(name, `${key}\n`);
  try {
    inbox.addSession(session, key);
  } catch (error) {
    rmSync(folder.file(name), { force: true });
    throw error;
  }
  return { ...session, file: printable(folder.file(name)) };
}

/** Finds the session of a key file. Only the file's name counts, so nothing outside the private folder is ever read. */
export function resumeSession(inbox: Inbox, folder: PrivateFolder, path: string): KeptSession {
  const name = basename(path);
  const key = FILE.test(name) ? folder.read(name)?.trim() : undefined;
  const session = key === undefined ? null : inbox.findSession(key);
  if (session === null) {
    throw new Refused("not-allowed", "wrong-key", "That is not the key file of a session here, or it is lost. Ask again without --key to start a new session. The person can dismiss what the old one asked.");
  }
  return { ...session, file: printable(folder.file(name)) };
}

/** Removes sessions that have been over for a while, with their files. */
export function forgetOldSessions(inbox: Inbox, folder: PrivateFolder): void {
  for (const id of inbox.forgetOldSessions()) rmSync(folder.file(nameOf(id)), { force: true });
}

function nameOf(id: string): string {
  return `inbox-${id}.key`;
}

/** With slashes, because a shell may read a backslash as something else. Windows takes both. */
function printable(path: string): string {
  return process.platform === "win32" ? path.replaceAll("\\", "/") : path;
}
