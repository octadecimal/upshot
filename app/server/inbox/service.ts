import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { z } from "zod";
import { ACTION_LIMIT, ACTION_SAVED_MS, type actionHandoff, type ActionRequest, type TransferReceipt } from "../../shared/human-action.ts";

import { CLOSED_BY_PERSON, type EditRequest, hasNoResult, type InboxSection, type Question, type ReadRequest, type Reply, type SendRequest } from "../../shared/inbox.ts";
import type { Paragraph, PlanSource } from "../../shared/plan.ts";
import { WORKSPACE_QUESTION_LIMIT } from "../../shared/receiver-workspace.ts";
import { providerSchema } from "../../shared/values.ts";
import type { Database } from "../database/index.ts";
import { addQuestion, addReadPlan, addReply, type HeldQuestion, type HeldReply, questionsIn, readPlansIn, repliesIn, saveQuestion, saveReply } from "./records.ts";
import { Refused, storageRefusal } from "./refused.ts";

const MOST_OPEN_QUESTIONS = 200;
const KEPT_FOR = 30 * 24 * 60 * 60_000;
const AGENTS: Readonly<Record<Question["provider"], string>> = { claude: "Claude", codex: "Codex", antigravity: "Antigravity", other: "An agent" };

/** One session of an agent, known by its key. */
export interface AgentSession {
  id: string;
  provider: Question["provider"];
}
type QuestionText = Pick<Question, "text" | "detail" | "options" | "allowText">;
export type NewQuestion = QuestionText & Pick<Question, "projectId" | "plan" | "sliceRef" | "answerIn"> & {
  actionRequest?: ActionRequest | undefined;
  handoff?: z.infer<typeof actionHandoff> | undefined;
};
/** The new words of a question. What is left out stays as it was. */
export type Revision = { [Field in keyof QuestionText]?: QuestionText[Field] | undefined } & {
  reason: string | null;
  actionRequest?: ActionRequest | undefined;
};

/** The plan that an agent has in its folder, and what became of a comment in the version that it was written on. */
export interface PlanCopy {
  projectId: string;
  plan: string;
  has: (paragraph: Paragraph) => boolean;
  /** `there` when the comment still holds, and `unknown` when its version cannot be read now. */
  fateOf: (target: CommentTarget) => "there" | "unknown" | Lost;
}
export interface Taken {
  replies: { reply: Reply; question: Question }[];
  comments: Reply[];
  /** Questions that the person dismissed since this session last looked. */
  dismissed: Question[];
}

type Target<Kind extends Reply["target"]["kind"]> = Extract<Reply["target"], { kind: Kind }>;
export type CommentTarget = Target<"paragraph">;
/** Why a comment cannot be used any more. */
export type Lost = "paragraph-changed" | "version-gone";
/** What to do with a waiting comment: leave it, outdate it, or move it to the version with this source. */
export type Fate = "stays" | Lost | PlanSource;
type PlaceOf = (target: Omit<CommentTarget, "excerpt">) => Pick<CommentTarget, "source" | "excerpt"> | Lost;

/**
 * The rules of questions, replies, comments and read marks. The commands and the server's routes both use this, so
 * neither needs the other to run. Each check and its change are one transaction, which is what decides every race.
 */
export class Inbox {
  readonly #database: Database;
  readonly #now: () => number;

  constructor(database: Database, now: () => number) {
    this.#database = database;
    this.#now = now;
  }

  // ---- What an agent does

  /** Saves a new session with the hash of its key. The key itself is only in the session's own file. */
  addSession({ id, provider }: AgentSession, key: string): void {
    this.#write((sql) => sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES (?, ?, ?, ?)").run(id, hashOf(key), provider, this.#time()));
  }

  findSession(key: string): AgentSession | null {
    const row = this.#read((sql) => sql.prepare("SELECT id, provider FROM inbox_sessions WHERE key_hash = ?").get(hashOf(key)));
    return row === undefined ? null : z.object({ id: z.string(), provider: providerSchema }).parse(row);
  }

  ask(session: AgentSession, asked: NewQuestion): Question {
    return this.#write((sql) => {
      if (questionsIn(sql, "WHERE project = ? AND state = 'open'", asked.projectId).length >= MOST_OPEN_QUESTIONS) {
        throw new Refused("not-allowed", "too-many-questions", `This project has ${String(MOST_OPEN_QUESTIONS)} open questions already. Withdraw some first.`);
      }
      const { actionRequest, handoff, ...fields } = asked;
      const askedAt = this.#time();
      if (handoff && (!actionRequest || handoff.epoch < 2 || handoff.askedAt > askedAt ||
          questionsIn(sql, "WHERE project = ? AND record ->> '$.action.identity.handle' = ?", asked.projectId, handoff.handle)
            .some(({ question }) => {
              const action = question.action;
              return action !== undefined && (action.identity.epoch > handoff.epoch ||
                (action.identity.epoch === handoff.epoch && (question.state === "open" || action.adoption === handoff.offer)));
            }))) {
        throw new Refused("conflict", "question-changed", "This action handoff is invalid or already adopted.");
      }
      const question: Question = { ...fields, id: randomUUID(), provider: session.provider, revision: handoff?.revision ?? 1,
        previous: null, askedAt, state: "open", ...(actionRequest && { action: {
          request: actionRequest, identity: { handle: handoff?.handle ?? randomUUID(), epoch: handoff?.epoch ?? 1, askedAt: handoff?.askedAt ?? askedAt },
          ...(handoff && { adoption: handoff.offer }),
        } }) };
      addQuestion(sql, question, session.id);
      return question;
    });
  }

  /** Changes an open question. A waiting reply to the words before it is then outdated. */
  revise(session: AgentSession, id: string, { reason, actionRequest, ...changes }: Revision, revisionExpected?: number): Question {
    return this.#write((sql) => {
      const question = this.#ownOpenQuestion(sql, session, id, revisionExpected);
      const { text, detail, options, allowText } = question;
      const next = {
        text: changes.text ?? text, detail: changes.detail === undefined ? detail : changes.detail, options: changes.options ?? options, allowText: changes.allowText ?? allowText,
      };
      const request = actionRequest ?? question.action?.request;
      if (JSON.stringify(next) === JSON.stringify({ text, detail, options, allowText }) &&
          JSON.stringify(request) === JSON.stringify(question.action?.request)) return question;
      const revised: Question = { ...question, ...next, revision: question.revision + 1,
        previous: { text, reason, changedAt: this.#time() }, ...(request && { action: {
          ...question.action, request, identity: question.action?.identity ?? { handle: randomUUID(), epoch: 1, askedAt: this.#time() },
        } }) };
      checkAnswerable(revised);
      saveQuestion(sql, revised);
      this.#outdateReply(sql, id, "question-changed");
      return revised;
    });
  }

  /** Drops an open question, and tells the person why a waiting reply was not used. */
  withdraw(session: AgentSession, id: string, because: "withdrawn" | "answered-in-chat", revisionExpected?: number): Question {
    return this.#write((sql) => {
      const withdrawn = this.#closed(this.#ownOpenQuestion(sql, session, id, revisionExpected), "withdrawn");
      if (withdrawn.action && because === "answered-in-chat") withdrawn.action.event = "answered";
      saveQuestion(sql, withdrawn);
      this.#outdateReply(sql, id, because);
      return withdrawn;
    });
  }

  handoff(session: AgentSession, id: string, revision: number, transfer: string | null) {
    return this.#write(sql => {
      const held = this.#heldQuestion(sql, id);
      const { question } = held;
      const action = question.action;
      if (held.session !== session.id || question.revision !== revision || !action || action.identity.epoch >= 0xffff ||
          awaitingAdoption(action) || question.state !== "open" || repliesIn(sql, "WHERE question = ? AND state = 'waiting'", id).length > 0) {
        throw new Refused("conflict", "question-changed", "Only the owner of an open, unanswered action can hand it off.");
      }
      const offer = action.offer && (action.transfer === transfer || transfer === null) ? action.offer : randomUUID();
      if (action.transfer !== transfer) saveQuestion(sql, { ...question, action: { ...action, transfer, offer } });
      return { ...action.identity, epoch: action.identity.epoch + 1, revision, offer };
    });
  }

  recordTransfers(projectId: string, receipts: readonly TransferReceipt[]) {
    if (receipts.length === 0) return;
    this.#changeIfAny(sql => {
      const changes: Question[] = [];
      for (const receipt of receipts) {
        const rows = questionsIn(sql, "WHERE project = ? AND state = 'open' AND record ->> '$.action.identity.handle' = ?", projectId, receipt.handle);
        for (const { question } of rows) {
          const action = question.action;
          if (action?.identity.epoch !== receipt.epoch || question.revision !== receipt.revision) continue;
          if (receipt.result === "adopted") {
            if (awaitingAdoption(action) && action.adoption === receipt.offer) {
              action.adopted = true;
              changes.push(question);
            }
            continue;
          }
          if (action.transfer === undefined) continue;
          if (receipt.result === "moved" || (receipt.target === action.transfer && receipt.offer === action.offer)) {
            delete action.transfer;
            delete action.offer;
            changes.push(receipt.result === "moved" ? this.#closed(question, "withdrawn") : question);
          }
        }
      }
      return changes.length ? changes : null;
    }, (sql, changes) => {
      for (const question of changes) saveQuestion(sql, question);
    });
  }

  acknowledgeAction(session: AgentSession, id: string, revision: number, event: "picked-up" | "resumed") {
    this.#write(sql => {
      const held = this.#heldQuestion(sql, id);
      const { question } = held;
      const action = question.action;
      if (held.session !== session.id || question.revision !== revision || !action ||
          (event === "picked-up" && action.event !== "answered" && action.event !== "picked-up") ||
          (event === "resumed" && action.event !== "picked-up" && action.event !== "resumed")) {
        throw new Refused("conflict", "question-changed", "Record pickup of the matching answer before recording continuation.");
      }
      saveQuestion(sql, { ...question, action: { ...action, event } });
    });
  }

  /** Open chat markers this session can reconcile, oldest first. */
  openChatMarkers(session: AgentSession): Question[] {
    return this.#read((sql) => questionsIn(sql,
      "WHERE session = ? AND state = 'open' AND record ->> '$.answerIn' = 'chat' ORDER BY record ->> '$.askedAt', id", session.id)
      .map(({ question }) => question));
  }

  /**
   * Picks up the waiting replies to this session's questions and, given a plan, the waiting comments on it whose
   * paragraph is still in their own version and in the agent's copy. Each is handed out once, to one session.
   */
  take(session: AgentSession, copy: PlanCopy | null): Taken {
    const taken = this.#changeIfAny((sql) => {
      const replies = repliesIn(sql, "WHERE state = 'waiting' AND question IN (SELECT id FROM inbox_questions WHERE session = ?)", session.id);
      const dismissed = questionsIn(sql, "WHERE session = ? AND state = 'dismissed' AND told = 0", session.id).map(({ question }) => question);
      const comments = copy === null ? [] : waitingComments(sql, copy.projectId, copy.plan).map((comment) => ({ ...comment, fate: copy.fateOf(comment.target) }));
      const lost = comments.flatMap(({ reply, fate }) => fate === "there" || fate === "unknown" ? [] : [{ reply, fate }]);
      const matching = comments.filter(({ target, fate }) => fate === "there" && copy?.has(target.paragraph));
      return replies.length + dismissed.length + lost.length + matching.length === 0 ? null : { replies, dismissed, lost, matching };
    }, (sql, { replies, dismissed, lost, matching }): Taken => {
      const pickUp = (reply: Reply): Reply => {
        const picked: Reply = { ...reply, state: "picked-up", pickedUpAt: this.#time(), pickedUpBy: session.provider };
        saveReply(sql, picked, session.id);
        return picked;
      };
      for (const { reply, fate } of lost) this.#outdate(sql, reply, fate);
      const tell = sql.prepare("UPDATE inbox_questions SET told = 1 WHERE id = ?");
      for (const { id } of dismissed) tell.run(id);
      return {
        dismissed,
        comments: matching.map(({ reply }) => pickUp(reply)),
        replies: replies.flatMap(({ reply }) => {
          const [held] = reply.target.kind === "question" ? questionsIn(sql, "WHERE id = ?", reply.target.questionId) : [];
          if (held === undefined) return [];
          const question = this.#closed(held.question, "answered");
          if (question.action) question.action.event = "picked-up";
          saveQuestion(sql, question);
          return [{ reply: pickUp(reply), question }];
        }),
      };
    });
    return taken ?? { replies: [], comments: [], dismissed: [] };
  }

  /** The versions that a plan's waiting comments were written on. `take` needs to know what became of them. */
  sourcesOfComments(projectId: string, plan: string): PlanSource[] {
    return this.#read((sql) => waitingComments(sql, projectId, plan)).map(({ target }) => target.source);
  }

  /** Whether a reply in the dashboard may still come for this session. */
  hasOpenQuestion(session: AgentSession): boolean {
    return this.#read((sql) => questionsIn(sql, "WHERE session = ? AND state = 'open'", session.id)).some(({ question }) => question.answerIn === "dashboard");
  }

  /** Marks what this session took as done, with what came of it. */
  finish(session: AgentSession, id: string, result: string): Reply {
    return this.#write((sql) => {
      const { reply, takenBy } = this.#heldReply(sql, id);
      if (takenBy !== session.id) throw new Refused("not-allowed", "wrong-key", "This session did not take that, so it cannot finish it.");
      if (reply.state !== "picked-up") {
        throw new Refused("conflict", "finished", reply.result === CLOSED_BY_PERSON
          ? "The person closed this, because it had no result for more than two hours. Nothing was changed."
          : "This is already finished. Nothing was changed.");
      }
      const done: Reply = { ...reply, state: "done", doneAt: this.#time(), result };
      saveReply(sql, done, takenBy);
      return done;
    });
  }

  // ---- What the person does

  /** Saves a reply or a comment. `placeOf` looks a comment's paragraph up in the plan as it is now. */
  send({ id, target, body }: SendRequest, from: Reply["from"], placeOf: PlaceOf): Reply {
    return this.#write((sql) => {
      const [saved] = repliesIn(sql, "WHERE id = ?", id);
      if (saved !== undefined) {
        if (isSameTarget(saved.reply.target, target)) return saved.reply;
        throw new Refused("conflict", "edited", "Something else was saved under this ID.");
      }
      const reply: Reply = withLabel({
        id, target: target.kind === "question" ? this.#openTarget(sql, target, body) : commentTarget(target, body, placeOf), body, version: 1, state: "waiting", from, delivery: "checkpoint",
        sentAt: this.#time(), pickedUpAt: null, pickedUpBy: null, doneAt: null, outdatedAt: null, result: null,
      }, this.#optionsOf(sql, target));
      addReply(sql, reply);
      return reply;
    });
  }

  /** Gives a waiting reply or comment new words. The same edit may be sent again. */
  edit({ id, version, body }: EditRequest, from: Reply["from"]): Reply {
    return this.#write((sql) => {
      const { reply, takenBy } = this.#heldReply(sql, id);
      if (reply.version > version && JSON.stringify(reply.body) === JSON.stringify(body)) return reply;
      switch (reply.state) {
        case "picked-up": throw new Refused("conflict", "picked-up", `${AGENTS[reply.pickedUpBy ?? "other"]} already picked this up. Your text was not sent.`);
        case "done": throw new Refused("conflict", "finished", "This is already finished. Your text was not sent.");
        case "outdated": throw new Refused("conflict", "outdated", "This is outdated, because what it was about changed. Your text was not sent.");
        case "waiting":
      }
      if (reply.version !== version) throw new Refused("conflict", "edited", "This was edited somewhere else. Your text was not sent.");
      if (reply.target.kind === "question") checkBody(this.#heldQuestion(sql, reply.target.questionId).question, body);
      else checkComment(body);
      const edited = withLabel({ ...reply, body, from, version: version + 1 }, this.#optionsOf(sql, reply.target));
      saveReply(sql, edited, takenBy);
      return edited;
    });
  }

  /** Gives up on something that an agent took and never finished. */
  close(id: string): void {
    this.#write((sql) => {
      const { reply, takenBy } = this.#heldReply(sql, id);
      if (reply.result === CLOSED_BY_PERSON) return;
      if (reply.state === "done") throw new Refused("conflict", "finished", "The agent finished this a moment ago.");
      if (!hasNoResult(reply, this.#now())) throw new Refused("conflict", "too-early", "You can close this once an agent has had it for two hours without a result.");
      saveReply(sql, { ...reply, state: "done", doneAt: this.#time(), result: CLOSED_BY_PERSON }, takenBy);
    });
  }

  /** Drops an open question for the person. Its agent is told once. */
  dismiss(questionId: string): void {
    this.#write((sql) => {
      const { question } = this.#heldQuestion(sql, questionId);
      if (question.state === "dismissed") return;
      if (question.state !== "open") throw new Refused("conflict", "question-closed", question.state === "answered" ? "The agent already picked up your reply." : "The agent already withdrew this question.");
      if (question.action) {
        delete question.action.transfer;
        delete question.action.offer;
      }
      saveQuestion(sql, this.#closed(question, "dismissed"));
      this.#outdateReply(sql, questionId, "dismissed");
    });
  }

  markRead(read: ReadRequest): void {
    this.#write((sql) => { addReadPlan(sql, { ...read, readAt: this.#time() }); });
  }

  openQuestionsFor(projectId: string): Question[] {
    return this.#read(sql => questionsIn(sql,
      `WHERE project = ? AND state = 'open' AND (record ->> '$.action.adoption' IS NULL OR record ->> '$.action.adopted' = 1)
      ORDER BY record ->> '$.askedAt', id LIMIT ${String(WORKSPACE_QUESTION_LIMIT + 1)}`, projectId)
      .map(({ question }) => question));
  }

  actionsFor(projectId: string, since: string) {
    const recent = new Date(this.#now() - ACTION_SAVED_MS).toISOString();
    return this.#read(sql => questionsIn(sql, `AS q WHERE project = ? AND record ->> '$.action.identity.askedAt' >= ?
      AND (state = 'open' OR record ->> '$.closedAt' >= ?)
      AND NOT EXISTS (SELECT 1 FROM inbox_questions AS newer WHERE newer.project = q.project
        AND newer.record ->> '$.action.identity.handle' = q.record ->> '$.action.identity.handle'
        AND (newer.record ->> '$.action.identity.epoch' > q.record ->> '$.action.identity.epoch'
          OR (newer.record ->> '$.action.identity.epoch' = q.record ->> '$.action.identity.epoch' AND newer.rowid > q.rowid)))
      ORDER BY state <> 'open', COALESCE(record ->> '$.closedAt', record ->> '$.askedAt') DESC, id LIMIT ${String(2 * ACTION_LIMIT + 1)}`, projectId, since, recent).flatMap(({ question }) => {
      if (!question.action) return [];
      const waiting = question.state === "open" && repliesIn(sql, "WHERE question = ? AND state = 'waiting'", question.id)
        .some(({ reply }) => reply.target.kind === "question" && reply.target.revision === question.revision);
      return [{ question, state: question.action.event ?? (waiting ? "answered" as const : question.state) }];
    }));
  }

  /** Everything that the screens show, oldest first. */
  section(): InboxSection {
    return this.#read((sql) => ({
      questions: questionsIn(sql, "ORDER BY record ->> '$.askedAt', id").map(({ question }) => question),
      replies: repliesIn(sql, "ORDER BY record ->> '$.sentAt', rowid").map(({ reply }) => reply),
      readPlans: readPlansIn(sql),
    }));
  }

  // ---- What keeps it right over time

  /** Applies what became of each waiting comment's paragraph. */
  settleComments(fateOf: (target: CommentTarget) => Fate): void {
    this.#changeIfAny((sql) => {
      const fates = waitingComments(sql).map(({ reply, target }) => ({ reply, target, fate: fateOf(target) })).filter(({ fate }) => fate !== "stays");
      return fates.length === 0 ? null : fates;
    }, (sql, fates) => {
      for (const { reply, target, fate } of fates) {
        if (typeof fate === "object") saveReply(sql, { ...reply, target: { ...target, source: fate } }, null);
        else if (fate !== "stays") this.#outdate(sql, reply, fate);
      }
    });
  }

  /** Forgets everything of the projects that are no longer registered. */
  forgetProjects(isRegistered: (projectId: string) => boolean): void {
    this.#changeIfAny((sql) => {
      const rows = sql.prepare("SELECT project FROM inbox_questions UNION SELECT project FROM inbox_replies WHERE project IS NOT NULL UNION SELECT project FROM inbox_read_plans").all();
      const gone = z.array(z.object({ project: z.string() })).parse(rows).filter(({ project }) => !isRegistered(project));
      return gone.length === 0 ? null : gone;
    }, (sql, gone) => {
      for (const { project } of gone) {
        sql.prepare("DELETE FROM inbox_replies WHERE project = ?1 OR question IN (SELECT id FROM inbox_questions WHERE project = ?1)").run(project);
        sql.prepare("DELETE FROM inbox_questions WHERE project = ?").run(project);
        sql.prepare("DELETE FROM inbox_read_plans WHERE project = ?").run(project);
      }
    });
  }

  /** Forgets what ended more than 30 days ago, and a read mark of that age unless the plan still has that text. */
  prune(isCurrent: (read: ReadRequest) => boolean): void {
    const limit = this.#limit();
    this.#changeIfAny((sql) => {
      const replies = repliesIn(sql, "WHERE state IN ('done', 'outdated')").map(({ reply }) => reply).filter(({ doneAt, outdatedAt }) => (doneAt ?? outdatedAt ?? limit) < limit);
      const questions = questionsIn(sql, "WHERE state <> 'open'").map(({ question }) => question).filter(({ id, closedAt = limit }) => (
        closedAt < limit && repliesIn(sql, "WHERE question = ?", id).every(({ reply }) => replies.some((one) => one.id === reply.id))
      ));
      const reads = readPlansIn(sql).filter((read) => read.readAt < limit && !isCurrent(read));
      return replies.length + questions.length + reads.length === 0 ? null : { replies, questions, reads };
    }, (sql, { replies, questions, reads }) => {
      for (const { id } of replies) sql.prepare("DELETE FROM inbox_replies WHERE id = ?").run(id);
      for (const { id } of questions) sql.prepare("DELETE FROM inbox_questions WHERE id = ?").run(id);
      for (const { projectId, plan, hash } of reads) sql.prepare("DELETE FROM inbox_read_plans WHERE project = ? AND plan = ? AND hash = ?").run(projectId, plan, hash);
    });
  }

  /** Forgets the sessions that began more than 30 days ago and have nothing left here, and returns their IDs. */
  forgetOldSessions(): string[] {
    return this.#changeIfAny((sql) => {
      const rows = sql.prepare(`SELECT id FROM inbox_sessions WHERE started_at < ?
        AND id NOT IN (SELECT session FROM inbox_questions) AND id NOT IN (SELECT taken_by FROM inbox_replies WHERE taken_by IS NOT NULL)`).all(this.#limit());
      const ids = z.array(z.object({ id: z.string() })).parse(rows).map(({ id }) => id);
      return ids.length === 0 ? null : ids;
    }, (sql, ids) => {
      for (const id of ids) sql.prepare("DELETE FROM inbox_sessions WHERE id = ?").run(id);
      return ids;
    }) ?? [];
  }

  // ---- Shared parts

  #heldQuestion(sql: DatabaseSync, id: string): HeldQuestion {
    const [held] = questionsIn(sql, "WHERE id = ?", id);
    if (held === undefined) throw new Refused("not-found", "not-found", "There is no such question. Its project may have been removed, or it ended more than 30 days ago.");
    return held;
  }

  #heldReply(sql: DatabaseSync, id: string): HeldReply {
    const [held] = repliesIn(sql, "WHERE id = ?", id);
    if (held === undefined) throw new Refused("not-found", "not-found", "There is no such reply or comment. Its project may have been removed, or it ended more than 30 days ago.");
    return held;
  }

  #optionsOf(sql: DatabaseSync, target: SendRequest["target"] | Reply["target"]): Question["options"] {
    return target.kind === "question" ? this.#heldQuestion(sql, target.questionId).question.options : [];
  }

  #ownOpenQuestion(sql: DatabaseSync, { id: own }: AgentSession, id: string, revisionExpected: number | undefined): Question {
    const { question, session } = this.#heldQuestion(sql, id);
    if (session !== own) throw new Refused("not-allowed", "wrong-key", "Another session asked this question.");
    switch (question.state) {
      case "open":
        if (question.action?.transfer !== undefined) {
          throw new Refused("conflict", "question-changed", "Wait for the transfer or its cancellation before changing this action.");
        }
        if (revisionExpected !== undefined && question.revision !== revisionExpected) {
          throw new Refused("conflict", "question-changed", "The question changed. Confirm its current revision before you revise or withdraw it.");
        }
        return question;
      case "answered": throw new Refused("conflict", "picked-up", "The reply to this question was already picked up. Finish that instead.");
      case "withdrawn": throw new Refused("conflict", "question-closed", "This question is already withdrawn.");
      case "dismissed": throw new Refused("conflict", "question-closed", "The person dismissed this question.");
    }
  }

  /** Checks that a reply can go to its question now. */
  #openTarget(sql: DatabaseSync, target: Extract<SendRequest["target"], { kind: "question" }>, body: Reply["body"]): Target<"question"> {
    const { question } = this.#heldQuestion(sql, target.questionId);
    if (question.answerIn === "chat") throw new Refused("not-allowed", "chat-only", "Answer this question in the agent's chat.");
    if (question.state !== "open") throw new Refused("conflict", "question-closed", "This question is no longer open.");
    if (question.action && (question.action.transfer !== undefined || awaitingAdoption(question.action))) {
      throw new Refused("conflict", "question-changed", "Wait for the action transfer or its cancellation before replying.");
    }
    if (question.revision !== target.revision) throw new Refused("conflict", "question-changed", "The question changed. Read it again before you reply.");
    if (repliesIn(sql, "WHERE question = ? AND state = 'waiting'", question.id).length > 0) {
      throw new Refused("conflict", "already-replied", "A reply to this question already waits. Edit that one.");
    }
    checkBody(question, body);
    return target;
  }

  #closed(question: Question, state: Exclude<Question["state"], "open">): Question {
    return { ...question, state, closedAt: this.#time() };
  }

  #outdateReply(sql: DatabaseSync, questionId: string, because: NonNullable<Reply["outdatedBecause"]>): void {
    for (const { reply } of repliesIn(sql, "WHERE question = ? AND state = 'waiting'", questionId)) this.#outdate(sql, reply, because);
  }

  #outdate(sql: DatabaseSync, reply: Reply, because: NonNullable<Reply["outdatedBecause"]>): void {
    saveReply(sql, { ...reply, state: "outdated", outdatedAt: this.#time(), outdatedBecause: because }, null);
  }

  /** Looks without a lock first, because each write wakes everyone who watches. What it finds is looked up again inside the change. */
  #changeIfAny<Found, Result>(find: (sql: DatabaseSync) => Found | null, change: (sql: DatabaseSync, found: Found) => Result): Result | null {
    if (this.#read(find) === null) return null;
    return this.#write((sql) => {
      const found = find(sql);
      return found === null ? null : change(sql, found);
    });
  }

  #read<Result>(query: (sql: DatabaseSync) => Result): Result {
    return orRefused(() => this.#database.read(query));
  }

  #write<Result>(change: (sql: DatabaseSync) => Result): Result {
    return orRefused(() => this.#database.write("inbox", change));
  }

  #time(): string {
    return new Date(this.#now()).toISOString();
  }

  #limit(): string {
    return new Date(this.#now() - KEPT_FOR).toISOString();
  }
}

function awaitingAdoption(action: NonNullable<Question["action"]>) {
  return action.adoption !== undefined && !action.adopted;
}

function waitingComments(sql: DatabaseSync, ...place: [] | [projectId: string, plan: string]): { reply: Reply; target: CommentTarget }[] {
  const rows = place.length === 0 ? repliesIn(sql, "WHERE state = 'waiting' AND plan IS NOT NULL") : repliesIn(sql, "WHERE project = ? AND plan = ? AND state = 'waiting' ORDER BY rowid", ...place);
  return rows.flatMap(({ reply }) => reply.target.kind === "paragraph" ? [{ reply, target: reply.target }] : []);
}

function commentTarget(target: Omit<CommentTarget, "excerpt">, body: Reply["body"], placeOf: PlaceOf): CommentTarget {
  checkComment(body);
  const place = placeOf(target);
  if (place === "paragraph-changed") throw new Refused("conflict", place, "This paragraph changed. Read it again before you comment.");
  if (place === "version-gone") throw new Refused("conflict", place, "This version of the plan is gone. Open the plan again.");
  return { ...target, ...place };
}

/** Refuses a question that takes neither an option nor a note, unless its answer comes in the agent's chat. */
export function checkAnswerable({ answerIn, allowText, options }: Pick<Question, "answerIn" | "allowText" | "options">): void {
  if (answerIn === "dashboard" && !allowText && options.length === 0) {
    throw new Refused("invalid", "wrong-call", "options: give some, or allow text. Otherwise nobody can answer.");
  }
}

function checkComment({ option }: Reply["body"]): void {
  if (option !== null) throw new Refused("invalid", "invalid-body", "A comment has no options to choose from.");
}

function checkBody({ options, allowText }: Question, { option, note }: Reply["body"]): void {
  if (option !== null && !options.some(({ id }) => id === option)) throw new Refused("invalid", "invalid-body", "Choose one of the question's own options.");
  if (note !== null && !allowText) throw new Refused("invalid", "invalid-body", "This question takes one of its options and no note.");
}

/** Keeps what the chosen option says now with the reply, because a revision may give its ID to another option. */
function withLabel(reply: Reply, options: Question["options"]): Reply {
  const labeled = { ...reply };
  const chosen = options.find(({ id }) => id === reply.body.option);
  if (chosen === undefined) delete labeled.optionLabel;
  else labeled.optionLabel = chosen.label;
  return labeled;
}

function isSameTarget(saved: Reply["target"], sent: SendRequest["target"]): boolean {
  if (saved.kind === "question") return sent.kind === "question" && sent.questionId === saved.questionId && sent.revision === saved.revision;
  return sent.kind === "paragraph" && sent.projectId === saved.projectId && sent.plan === saved.plan && JSON.stringify(sent.paragraph) === JSON.stringify(saved.paragraph);
}

/** Runs a transaction, and says in plain words when the PC could not do it. Nothing was changed then. */
function orRefused<Result>(work: () => Result): Result {
  try {
    return work();
  } catch (error) {
    throw storageRefusal(error) ?? error;
  }
}

function hashOf(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}
