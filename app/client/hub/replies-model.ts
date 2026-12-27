import { useHookstate } from "@hookstate/core";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

import type { HubThread, ThreadMessages, ThreadPull } from "../../shared/hub-threads.ts";
import { type Answer, onForget, useServer } from "../data/index.ts";
import { type ReplyBox, ReplyBoxes, type ReplyState, rowsWith } from "./reply-box.ts";
import type { ReplyMark } from "./reply-words.ts";
import type { ThreadsHandle } from "./threads-model.ts";

const projects = new Map<string, ReplyBoxes>();
// The next person who signs in on this page gets none of it, in whatever tab this one signed out. A restart of the server keeps it.
onForget(() => { for (const boxes of projects.values()) boxes.forget(); });

/** The boxes of a project in this page. They outlive the Hub's screen, so that looking at another one loses no text. */
function replyBoxesOf(project: string): ReplyBoxes {
  const boxes = projects.get(project) ?? new ReplyBoxes(project);
  projects.set(project, boxes);
  return boxes;
}

export interface RepliesHandle {
  boxes: ReplyBoxes;
  /** The threads that stay under every filter. The one without a mark is open, and had one. */
  marks: ReadonlyMap<string, ReplyMark | null>;
  /** The listed threads, and after them the marked ones that T3's list does not have now. */
  rows: readonly HubThread[];
  threadArea?: ((key: string) => string) | undefined;
}

/** What a person writes to a project's threads. The list is read again after each reply, because the thread works then. */
export function useReplies(project: string, { list, isStale, reload }: ThreadsHandle): RepliesHandle {
  const boxes = replyBoxesOf(project);
  const marked = useHookstate(boxes.marked).get({ noproxy: true });
  const ended = useHookstate(boxes.ended).get();
  const known = useRef(ended);
  useEffect(() => {
    if (known.current === ended) return;
    known.current = ended;
    reload();
  }, [ended, reload]);
  // An opened thread looks at its row again for each new object, so these are new only when something changed.
  return useMemo(() => ({
    boxes, marks: new Map(marked.map(({ thread, mark }) => [thread.key, mark])), rows: rowsWith(marked, list, isStale),
  }), [boxes, marked, list, isStale]);
}

export interface ReplyHandle {
  box: ReplyBox;
  state: ReplyState;
  press: () => void;
  /** Sends "Tested, merge" for one of the thread's pull requests. */
  approve: (pull: ThreadPull) => void;
}

/** The box of an opened thread. After each reply the thread is read again, and what the page then shows says whether its question still waits. */
export function useReply(boxes: ReplyBoxes, thread: HubThread, { data, reload }: Answer<ThreadMessages>): ReplyHandle {
  const box = boxes.of(thread);
  const state = useHookstate(box.state).get({ noproxy: true });
  const run = useServer()?.data.runId ?? "";
  const { ended } = state;
  // What the page showed when the last press had ended. The question asked then outdates every earlier one, so whatever the page shows
  // after this was asked for after that press. The effect runs with the drawing, before an older read could still come between.
  const before = useRef<{ ended: number; data: ThreadMessages | null }>({ ended: 0, data: null });
  useLayoutEffect(() => {
    if (before.current.ended !== ended) {
      before.current = { ended, data };
      if (ended > 0) void reload();
    } else if (data !== before.current.data) box.reread(ended, data);
  }, [box, ended, data, reload]);
  useEffect(() => {
    box.open();
    return () => { box.leave(); };
  }, [box]);
  return { box, state, press: () => { void box.press(data, run); }, approve: (pull) => { void box.approve(pull, data, run); } };
}
