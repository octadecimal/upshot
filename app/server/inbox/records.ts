import type { DatabaseSync } from "node:sqlite";

import { z } from "zod";

import { type InboxSection, type Question, questionSchema, type Reply, replySchema } from "../../shared/inbox.ts";
import { planReadSchema } from "../../shared/plan.ts";

export interface HeldQuestion {
  question: Question;
  /** The agent session that asked it. */
  session: string;
}
export interface HeldReply {
  reply: Reply;
  /** The agent session that took it. */
  takenBy: string | null;
}

const questionRows = z.array(z.object({ record: z.string(), session: z.string() }));
const replyRows = z.array(z.object({ record: z.string(), taken_by: z.string().nullable() }));

/** `rest` is what follows the table's name, and never holds a value. */
export function questionsIn(sql: DatabaseSync, rest: string, ...values: string[]): HeldQuestion[] {
  const rows = questionRows.parse(sql.prepare(`SELECT record, session FROM inbox_questions ${rest}`).all(...values));
  return rows.map(({ record, session }) => ({ question: questionSchema.parse(JSON.parse(record)), session }));
}

export function repliesIn(sql: DatabaseSync, rest: string, ...values: string[]): HeldReply[] {
  const rows = replyRows.parse(sql.prepare(`SELECT record, taken_by FROM inbox_replies ${rest}`).all(...values));
  return rows.map(({ record, taken_by: takenBy }) => ({ reply: replySchema.parse(JSON.parse(record)), takenBy }));
}

export function addQuestion(sql: DatabaseSync, question: Question, session: string): void {
  sql.prepare("INSERT INTO inbox_questions (id, session, record) VALUES (?, ?, ?)").run(question.id, session, questionText(question));
}

export function saveQuestion(sql: DatabaseSync, question: Question): void {
  sql.prepare("UPDATE inbox_questions SET record = ? WHERE id = ?").run(questionText(question), question.id);
}

export function addReply(sql: DatabaseSync, reply: Reply, takenBy: string | null = null): void {
  sql.prepare("INSERT INTO inbox_replies (id, taken_by, record) VALUES (?, ?, ?)").run(reply.id, takenBy, replyText(reply));
}

export function saveReply(sql: DatabaseSync, reply: Reply, takenBy: string | null): void {
  sql.prepare("UPDATE inbox_replies SET record = ?, taken_by = ? WHERE id = ?").run(replyText(reply), takenBy, reply.id);
}

export function addReadPlan(sql: DatabaseSync, { projectId, plan, hash, readAt }: InboxSection["readPlans"][number]): void {
  sql.prepare("INSERT OR IGNORE INTO inbox_read_plans (project, plan, hash, read_at) VALUES (?, ?, ?, ?)").run(projectId, plan, hash, readAt);
}

export function readPlansIn(sql: DatabaseSync): InboxSection["readPlans"] {
  return z.array(planReadSchema).parse(sql.prepare("SELECT project AS projectId, plan, hash, read_at AS readAt FROM inbox_read_plans ORDER BY read_at, project, plan, hash").all());
}

function questionText(question: Question): string {
  return JSON.stringify(questionSchema.parse(question));
}

function replyText(reply: Reply): string {
  return JSON.stringify(replySchema.parse(reply));
}
