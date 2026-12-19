import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

import { type Database, openDatabase } from "../../server/database/index.ts";
import { type AgentSession, Inbox, type NewQuestion, type PlanCopy, Refused } from "../../server/inbox/index.ts";
import type { Question, Reply, SendRequest } from "../../shared/inbox.ts";
import type { Paragraph, PlanSource } from "../../shared/plan.ts";

export const ATLAS = "a".repeat(64);
export const GROVE = "b".repeat(64);
export const PC: Reply["from"] = { kind: "pc" };
export const DEFAULT: PlanSource = { kind: "default" };
export const START = Date.UTC(2026, 11, 19, 12);
export const HOUR = 60 * 60_000;
export const DAY = 24 * HOUR;

const parent = mkdtempSync(join(tmpdir(), "upshot-inbox-"));
const opened: Database[] = [];
const closers: (() => Promise<unknown>)[] = [];
let folders = 0;
after(async () => {
  await Promise.all(closers.map((close) => close()));
  for (const database of opened) database.close();
  rmSync(parent, { recursive: true, force: true, maxRetries: 5 });
});

/** A folder with a database of its own. */
export function inboxFolder(): string {
  folders += 1;
  const folder = join(parent, String(folders));
  mkdirSync(folder);
  return folder;
}

/** Closes what else has a file of these folders open, before they are removed. */
export function closeAtEnd(close: () => Promise<unknown>): void {
  closers.push(close);
}

/** An inbox with a clock that the test moves. */
export function openInboxIn(folder = inboxFolder(), start = START) {
  const clock = { now: start };
  const database = openDatabase(folder);
  opened.push(database);
  const inbox = new Inbox(database, () => clock.now);
  return {
    inbox,
    database,
    clock,
    folder,
    session: (provider: AgentSession["provider"] = "claude"): AgentSession => {
      const session = { id: randomUUID(), provider };
      inbox.addSession(session, `key of ${session.id}`);
      return session;
    },
  };
}
export type OpenInbox = ReturnType<typeof openInboxIn>;

export const QUESTION: NewQuestion = {
  projectId: ATLAS, plan: "sync.md", sliceRef: "sync/3", text: "Which change wins?", detail: "The plan does not say.",
  options: [{ id: "a", label: "Keep the edit", effect: null, suggested: true }, { id: "b", label: "Keep the delete", effect: null, suggested: false }],
  allowText: true, answerIn: "dashboard",
};

export function replyTo(question: Question, body: SendRequest["body"] = { option: "a", note: null }): SendRequest {
  return { id: randomUUID(), target: { kind: "question", questionId: question.id, revision: question.revision }, body };
}

/** A paragraph that is known by its text alone. */
export function paragraph(text: string, copy = 0): Paragraph {
  return { headings: ["Goal"], heading: 0, hash: createHash("sha256").update(text).digest("hex"), copy };
}

export function commentOn(text: string, source: PlanSource = DEFAULT, copy = 0): SendRequest {
  return { id: randomUUID(), target: { kind: "paragraph", projectId: ATLAS, plan: "sync.md", source, paragraph: paragraph(text, copy) }, body: { option: null, note: `About ${text}` } };
}

/** The plan of an agent's folder with these paragraphs. Nothing is known about the versions unless the test says so. */
export function copyWith(texts: readonly string[], versions: readonly { source: PlanSource; texts: readonly string[] }[] = []): PlanCopy {
  const holds = (own: readonly string[]) => (wanted: Paragraph) => own.some((text, index) => {
    const one = paragraph(text, own.slice(0, index).filter((before) => before === text).length);
    return one.hash === wanted.hash && one.copy === wanted.copy;
  });
  return { projectId: ATLAS, plan: "sync.md", has: holds(texts), versions: versions.map(({ source, texts: own }) => ({ source, has: holds(own) })) };
}

/** What a comment's target becomes when it is where the page says. */
export const inPlace = ({ source }: { source: PlanSource }) => ({ source, excerpt: "The start of it" });

export function refusal(kind: Refused["kind"], code: Refused["code"]): (error: unknown) => boolean {
  return (error) => {
    if (error instanceof Refused && error.kind === kind && error.code === code) return true;
    throw error;
  };
}
