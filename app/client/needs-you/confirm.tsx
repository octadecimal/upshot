import { useRef, useState } from "react";
import { z } from "zod";

import { closeRequestSchema, dismissRequestSchema, type Question, type Reply } from "../../shared/inbox.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useIsConnected } from "../data/index.ts";
import { Button, Dialog, type SaveState, SaveStatus } from "../ui/index.ts";
import { agentName, HERE } from "./parts.tsx";
import type { Post } from "./send.ts";

export const post: Post = (name, schema, body) => ask("POST", `/api/inbox/${name}`, schema, body);

/** Whether no answer came. Nobody knows then whether the request was carried out. */
export function isLost(error: unknown): boolean {
  return !(error instanceof ConnectionProblem && error.reason === "refused");
}

/** What became of a request that failed, for the person. */
export function reasonOf(error: unknown): string {
  return error instanceof ConnectionProblem && !isLost(error) ? error.message : `No answer from ${HERE.server}, so this may not be saved. You can do it again.`;
}

interface ConfirmProps {
  title: string;
  children: string;
  /** What the button says that does it, and what the one says that does not. */
  action: string;
  keep: string;
  run: () => Promise<unknown>;
  onClose: () => void;
}

function Confirm({ title, children, action, keep, run, onClose }: ConfirmProps) {
  const isConnected = useIsConnected();
  const isRunning = useRef(false);
  const [save, setSave] = useState<SaveState>({ state: "idle" });
  const confirm = async () => {
    if (isRunning.current) return;
    isRunning.current = true;
    setSave({ state: "saving" });
    try {
      await run();
      onClose();
    } catch (error) {
      setSave({ state: "failed", reason: reasonOf(error) });
    }
    isRunning.current = false;
  };
  return (
    <Dialog
      footer={(
        <>
          <Button onClick={onClose}>{keep}</Button>
          <Button disabled={!isConnected} pending={save.state === "saving"} tone="danger" onClick={() => { void confirm(); }}>{action}</Button>
        </>
      )}
      title={title}
      onClose={onClose}
    >
      <p className="text-sub phone:text-[0.9375rem]">{children}</p>
      {isConnected ? <SaveStatus save={save} /> : <p className="mt-2 text-amber">This needs {HERE.server}, which does not answer now.</p>}
    </Dialog>
  );
}

/** Asks before a question is dropped, for example when its agent is gone. */
export function ConfirmDismiss({ question, hasWaitingReply, onClose }: { question: Question; hasWaitingReply: boolean; onClose: () => void }) {
  return (
    <Confirm
      action="Dismiss" keep="Keep it" title="Dismiss this question?"
      run={() => post("dismiss", z.object({}), dismissRequestSchema.parse({ questionId: question.id }))}
      onClose={onClose}
    >
      {`It goes away on every device. ${agentName(question.provider)} gets no answer, and sees that you dismissed the question when it next looks.${hasWaitingReply ? " Your waiting reply is not used." : ""}`}
    </Confirm>
  );
}

/** Asks before a pickup without a result is given up. */
export function ConfirmClose({ reply, onClose }: { reply: Reply; onClose: () => void }) {
  return (
    <Confirm
      action="Close it" keep="Keep waiting" title="Close this without a result?"
      run={() => post("close", z.object({}), closeRequestSchema.parse({ id: reply.id }))}
      onClose={onClose}
    >
      {`${agentName(reply.pickedUpBy ?? "other")} took it and never said what it did. It may still have used it. If it reports a result later, it sees that you closed this.`}
    </Confirm>
  );
}
