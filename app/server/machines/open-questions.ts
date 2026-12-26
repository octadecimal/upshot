import { createHash } from "node:crypto";

import { ACTION_LIMIT, ACTION_MAX_AGE_MS } from "../../shared/human-action.ts";
import type { Question } from "../../shared/inbox.ts";
import {
  SNAPSHOT_BYTES, snapshotPublication, type SnapshotPublication, type SnapshotScope, WORKSPACE_QUESTION_LIMIT, WORKSPACE_QUESTION_TEXT_LIMIT, WORKSPACE_VERSION,
  workspaceQuestion, type ActionObservation, reportedAction,
} from "../../shared/receiver-workspace.ts";
import type { QuestionOverflow } from "../../shared/snapshot-consent.ts";
import type { Inbox } from "../inbox/index.ts";
import { checkProject, refreshProject } from "./projects.ts";
import type { Sender } from "./sender.ts";
import type { MachineStore } from "./state.ts";
import { REPORT_CONSENT } from "./wire.ts";
import { approvedSnapshot, type SnapshotAuthority } from "./workspace.ts";

type QuestionScope = Extract<SnapshotScope, { feed: "questions" }>;
interface QuestionSource {
  store: MachineStore;
  authority?: SnapshotAuthority;
  inbox: Pick<Inbox, "openQuestionsFor">;
  now: () => number;
  diagnose?: (problem: QuestionOverflow | undefined) => void;
}

/** Reads one approved local inbox and sends a complete replacement on the shared queue. */
export function publishOpenQuestions(scope: QuestionScope, source: QuestionSource & { sender: Pick<Sender, "publishWorkspaceFrom"> },
  signal?: AbortSignal): Promise<boolean> {
  return source.sender.publishWorkspaceFrom(async reading => {
    const grant = source.store.read().grants.find(one => one.id === scope.grant && !one.revoked);
    if (grant) await refreshProject(source.store.home, grant.sender);
    if (!reading.aborted) return readPublication(scope, source);
    return undefined;
  }, signal);
}

function readPublication(scope: QuestionScope, { store, authority, inbox, now, diagnose }: QuestionSource): SnapshotPublication | undefined {
  if (!authority) return undefined;
  const state = store.read();
  const peer = state.peers.find(one => one.role === "send" && !one.revoked && one.relationship === scope.relationship);
  const approval = peer && approvedSnapshot(authority, peer.key, scope);
  const grant = peer && state.grants.find(one => one.id === scope.grant && one.peer === peer.key && !one.revoked
    && one.approval && one.consentVersion === REPORT_CONSENT && one.sender.generation === scope.senderGeneration
    && one.receiver?.id === scope.project && one.receiver.generation === scope.receiverGeneration);
  if (!approval || !grant || checkProject(store.home, grant.sender) !== "current") return undefined;
  const started = now();
  if (started < approval.readAfter) return undefined;

  let result: SnapshotPublication["result"] = { kind: "failed", readAt: started };
  let problem: QuestionOverflow | undefined;
  try {
    const rows = inbox.openQuestionsFor(grant.sender.id);
    const readAt = now();
    if (readAt < started) return undefined;
    result = { kind: "failed", readAt };
    const inScope = rows.every(row => row.projectId === grant.sender.id && row.state === "open" && Date.parse(row.askedAt) <= readAt);
    if (inScope && rows.length > WORKSPACE_QUESTION_LIMIT) problem = "question-limit";
    else if (inScope) result = { kind: "questions", readAt, questions: rows.map(row => projectQuestion(scope, row)) };
  } catch {
    // Report a failed read without exposing diagnostics or replacing an earlier successful copy.
  }
  const message = { action: "workspace-update", version: WORKSPACE_VERSION, scope, sentAt: now(), result } as const;
  const parsed = snapshotPublication.safeParse(message);
  if (parsed.success && Buffer.byteLength(JSON.stringify(parsed.data)) > SNAPSHOT_BYTES) problem = "byte-limit";
  diagnose?.(problem);
  return parsed.success && problem === undefined ? parsed.data : { ...message, result: { kind: "failed", readAt: result.readAt } };
}

export function readActions(scope: QuestionScope, source: Omit<QuestionSource, "inbox"> & { inbox: Pick<Inbox, "actionsFor"> }): ActionObservation {
  const started = source.now();
  const state = source.store.read();
  const peer = state.peers.find(row => row.role === "send" && !row.revoked && row.relationship === scope.relationship);
  const approval = peer && approvedSnapshot(source.authority, peer.key, scope);
  const grant = peer && state.grants.find(row => row.id === scope.grant && row.peer === peer.key && !row.revoked
    && row.approval && row.consentVersion === REPORT_CONSENT && row.sender.generation === scope.senderGeneration
    && row.receiver?.id === scope.project && row.receiver.generation === scope.receiverGeneration);
  if (!approval || !grant || started < approval.readAfter) {
    return { scope, readAt: started, result: { kind: "failed" } };
  }
  try {
    const rows = source.inbox.actionsFor(grant.sender.id, new Date(started - ACTION_MAX_AGE_MS).toISOString());
    const readAt = source.now();
    const full = rows.flatMap(({ question, state }) => {
      if (!question.action) return [];
      const { id: legacyId, text } = projectQuestion(scope, question);
      const { identity, request, transfer, offer, adoption, adopted } = question.action;
      const parsed = reportedAction.safeParse({
        ...identity, revision: question.revision, request, state, legacyId, text, replyIn: question.answerIn,
        ...(transfer !== undefined && { transfer, offer }), ...(adoption && { adoption }), ...(adopted && { adopted }),
      });
      return parsed.success ? [parsed.data] : [];
    });
    if (readAt >= started) {
      const open = full.filter(row => row.state === "open" && row.transfer === undefined);
      const changes = full.filter(row => row.state !== "open" || row.transfer !== undefined);
      const reserved = Math.min(8, changes.length);
      const active = open.slice(0, ACTION_LIMIT - reserved);
      const selected = [...active, ...changes.slice(0, ACTION_LIMIT - active.length)];
      return { scope, readAt, result: { kind: "full", rows: selected, gap: selected.length !== rows.length } };
    }
  } catch {
    // A failed read cannot renew any action.
  }
  return { scope, readAt: started, result: { kind: "failed" } };
}

function projectQuestion(scope: QuestionScope, row: Question) {
  // A revision keeps its identity. A different grant, source relationship or approval gets a new one.
  const id = createHash("sha256").update(JSON.stringify([scope.relationship, scope.grant, scope.generation, row.id])).digest("hex");
  const plan = workspaceQuestion.shape.plan.safeParse(row.plan?.slice(0, -3)).data;
  const slice = plan && row.sliceRef?.startsWith(plan + "/")
    ? workspaceQuestion.shape.slice.safeParse(row.sliceRef.slice(plan.length + 1)).data : undefined;
  const text = row.text.replace(/\p{Bidi_Control}/gu, "").trim();
  const detail = row.detail?.replace(/\p{Bidi_Control}/gu, "").trim().slice(0, WORKSPACE_QUESTION_TEXT_LIMIT).toWellFormed();
  return {
    id, text, askedAt: Date.parse(row.askedAt), revision: row.revision, deadline: null,
    ...(detail ? { detail } : {}), ...(plan === undefined ? {} : { plan }), ...(slice === undefined ? {} : { slice }),
  };
}
