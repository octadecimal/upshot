import { useRef, useState } from "react";
import { z } from "zod";

import type { ReadRequest } from "../../shared/inbox.ts";
import type { PlanDocument } from "../../shared/plan.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useIsConnected } from "../data/index.ts";
import { Button, Icon } from "../ui/index.ts";

/** At the end of a proposed plan. The plan then no longer needs the person, on any of their devices, until its text changes. */
export function ReadMark({ document: { projectId, plan, hash }, isRead }: { document: PlanDocument; isRead: boolean }) {
  const isConnected = useIsConnected();
  const [progress, setProgress] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const isDone = isRead || progress === "sent";
  const mark = async () => {
    setProgress("sending");
    setProblem(null);
    const request: ReadRequest = { projectId, plan, hash };
    try {
      await ask("POST", "/api/inbox/read", z.object({}), request);
      // The button goes, and the keyboard stays here.
      status.current?.focus({ preventScroll: true });
      setProgress("sent");
    } catch (error) {
      setProgress("idle");
      setProblem(error instanceof ConnectionProblem && error.reason === "refused" ? error.message : "This was not saved, or the answer was lost. Try again.");
    }
  };
  return (
    <section aria-label="The end of the plan" className="mt-8 flex flex-col items-start gap-2 border-t border-edge pt-5">
      <p ref={status} className="flex items-center gap-1.5 outline-none phone:text-base" role="status" tabIndex={-1}>
        {isDone ? <><Icon className="size-4 text-mint" name="check" />You marked this plan as read. The go-ahead to build stays in chat.</> : "You reached the end of this plan."}
      </p>
      {isDone ? null : <Button disabled={!isConnected} pending={progress === "sending"} tone="primary" onClick={() => { void mark(); }}>Mark as read</Button>}
      {isConnected || isDone ? null : <p className="text-sub">You can mark it once the connection is back.</p>}
      {problem === null ? null : <p className="text-rose" role="alert">{problem}</p>}
    </section>
  );
}
