import { z } from "zod";

import { reviewAnswer } from "../../server/review-answer/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";

async function stdin() {
  if (process.stdin.isTTY) throw new Error("Expected JSON on standard input.");
  let text = "";
  for await (const part of process.stdin.setEncoding("utf8")) {
    text += String(part);
    if (text.length > 65536) throw new Error("Input too large.");
  }
  return text;
}

export const reviewAnswerCommand: Command = async ([action, ...extra], { home, input }) => {
  if (extra.length || (action !== "check" && action !== "save" && action !== "forget")) {
    return failed("Pipe a review scope to upshot review-answer check, save or forget.", 2);
  }
  try {
    const raw: unknown = JSON.parse(input ?? await stdin());
    return succeeded(reviewAnswer(home, action, raw));
  } catch (error) {
    if (error instanceof z.ZodError && error.issues.some(issue => issue.code === "too_small" && issue.origin === "array")) {
      return failed("Review providers and material must both be nonempty.", 2);
    }
    if (action === "check") return succeeded("ask");
    return failed("Review answer unchanged. Check the scope, primary checkout and private home folder.", 2);
  }
};
