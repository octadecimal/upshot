import { useState } from "react";

import { ConnectionProblem } from "../connection/index.ts";

/** What became of the last press in one part of the settings. */
export type Outcome = { kind: "none" } | { kind: "busy"; what: string } | { kind: "done" | "failed"; text: string };

export interface Sending {
  outcome: Outcome;
  isBusy: boolean;
  /** Does one thing at a time. `what` names it, and the work gives the words for its success. */
  run: (what: string, work: () => Promise<string>) => Promise<void>;
  /** Forgets the last outcome, once the person changes something. */
  forget: () => void;
}

export function useSending(): Sending {
  const [outcome, setOutcome] = useState<Outcome>({ kind: "none" });
  const isBusy = outcome.kind === "busy";
  return {
    outcome, isBusy,
    run: async (what, work) => {
      if (isBusy) return;
      setOutcome({ kind: "busy", what });
      try {
        setOutcome({ kind: "done", text: await work() });
      } catch (error) {
        setOutcome({ kind: "failed", text: failureText(error) });
      }
    },
    forget: () => { setOutcome((now) => now.kind === "busy" ? now : { kind: "none" }); },
  };
}

/** A refusal has the server's own words. Without an answer nobody knows whether the change arrived. */
export function failureText(error: unknown): string {
  if (!(error instanceof ConnectionProblem)) throw error;
  switch (error.reason) {
    case "refused": return error.message;
    case "unreachable": return "Your PC did not answer, so this may or may not have arrived. What you entered is still here.";
    case "unreadable": return "The answer is in a form that this page does not know. Reload the page to see what is saved.";
    case "unverified":
    case "different-server":
    case "sign-in-needed":
    case "signed-out": return "This was not sent. What you entered is still here.";
  }
}
