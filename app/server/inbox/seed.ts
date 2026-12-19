import { randomUUID } from "node:crypto";

import type { InboxSection } from "../../shared/inbox.ts";
import type { Database } from "../database/index.ts";
import { addQuestion, addReadPlan, addReply } from "./records.ts";

/** Puts invented items in a new database, so that a demo answers and refuses as the real inbox does. No key opens them. */
export function seedInbox(database: Database, { questions, replies, readPlans }: InboxSection): void {
  database.write("inbox", (sql) => {
    const session = randomUUID();
    sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES (?, 'demo', 'other', ?)").run(session, new Date(0).toISOString());
    for (const question of questions) addQuestion(sql, question, session);
    for (const reply of replies) addReply(sql, reply, reply.pickedUpAt === null ? null : session);
    for (const read of readPlans) addReadPlan(sql, read);
  });
}
