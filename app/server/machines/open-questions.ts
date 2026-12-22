import { createHash } from "node:crypto";

import type { Question } from "../../shared/inbox.ts";
import {
  SNAPSHOT_BYTES, snapshotPublication, type SnapshotPublication, type SnapshotScope, WORKSPACE_QUESTION_LIMIT, WORKSPACE_QUESTION_TEXT_LIMIT, WORKSPACE_VERSION,
  workspaceQuestion,
} from "../../shared/receiver-workspace.ts";
import type { QuestionOverflow } from "../../shared/snapshot-consent.ts";
import type { Inbox } from "../inbox/index.ts";
import { checkProject } from "./projects.ts";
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
  return source.sender.publishWorkspaceFrom(() => readPublication(scope, source), signal);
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
