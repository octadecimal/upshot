import { type ReactNode, useState } from "react";
import { Link } from "react-router";

import { CLOSED_BY_PERSON, hasNoResult } from "../../shared/inbox.ts";
import { useNow } from "../data/index.ts";
import { Button, clockTime, ProviderMark, providerName, ReplyMark, shortDuration } from "../ui/index.ts";
import type { Comment } from "./comments.ts";
import { CommentForm } from "./comment-form.tsx";
import { drafts } from "./use-drafts.ts";
import type { View } from "./view.ts";

/** One comment with what became of it. Its words are text, whatever is in them. */
export function CommentItem({ comment, view, about }: { comment: Comment; view: View; about: ReactNode }) {
  const now = useNow();
  const place = { ...view.address, paragraph: comment.id };
  // Words that were changed and not saved are still here after a reload.
  const [isEditing, setEditing] = useState(() => drafts.find(place) !== null);
  const { body, from, pickedUpBy, result, sentAt, state } = comment;
  return (
    <li className="flex flex-col gap-1.5 border-b border-edge py-3 last:border-b-0">
      {about}
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <p className="min-w-0"><b>You</b>{from.kind === "device" ? <span className="text-sub"> on <bdi>{from.name}</bdi></span> : null} <time className="text-dim" dateTime={sentAt}>{clockTime(Date.parse(sentAt), now)}</time></p>
        <ReplyMark state={state} />
      </div>
      {isEditing ? null : <p className="whitespace-pre-wrap phone:text-base">{body.note}</p>}
      <p className="text-xs text-sub phone:text-compact">{stateText(comment, now)}</p>
      {result === null || result === CLOSED_BY_PERSON ? null : (
        <div className="ml-3.5 rounded-lg border border-edge bg-bg px-2.5 py-2">
          <p className="flex items-center gap-1.5 font-semibold"><ProviderMark provider={pickedUpBy ?? "other"} />{providerName(pickedUpBy ?? "other")}</p>
          <p className="mt-0.5 phone:text-[0.9375rem]">{result}</p>
        </div>
      )}
      {isEditing
        ? <CommentForm comment={comment} place={place} view={view} onCancel={() => { setEditing(false); }} onSent={() => { setEditing(false); }} />
        : state === "waiting" ? <Button className="self-start" onClick={() => { setEditing(true); }}>Edit</Button> : null}
    </li>
  );
}

function stateText(comment: Comment, now: number): string {
  const { state, pickedUpAt, pickedUpBy, doneAt, outdatedBecause, result } = comment;
  const ago = (time: string | null) => time === null ? "" : ` ${shortDuration(Math.max(0, now - Date.parse(time)))} ago`;
  switch (state) {
    case "waiting": return "Saved. An agent reads it when it next checks for comments. Until then you can edit it.";
    case "picked-up": return hasNoResult(comment, now)
      ? `${providerName(pickedUpBy ?? "other")} picked it up${ago(pickedUpAt)} and has not said what it did.`
      : `${providerName(pickedUpBy ?? "other")} picked it up${ago(pickedUpAt)}.`;
    case "done": return result === CLOSED_BY_PERSON ? `${CLOSED_BY_PERSON}${ago(doneAt)}. No agent said what it did.` : `Finished${ago(doneAt)}.`;
    case "outdated": return outdatedBecause === "version-gone"
      ? "The version of the plan that this was on is gone. No agent read it."
      : "The text changed before an agent read this.";
  }
}

/** The words that a comment is about. */
export function Quote({ comment, view, linkTo = null }: { comment: Comment; view: View; linkTo?: string | null }) {
  const { excerpt } = comment.target;
  const text = excerpt === "" ? "A part of the plan without words" : excerpt;
  const isGone = comment.state === "outdated" && comment.outdatedBecause !== "version-gone";
  return (
    <div className="border-l-2 border-amber pl-2.5 text-sub">
      {isGone ? <p className="text-xs text-dim">The text was</p> : null}
      <p className="line-clamp-4 phone:text-[0.9375rem]">{linkTo === null ? text : <Link {...view.selection.linkTo(linkTo)} className="hover:text-ink hover:underline">{text}</Link>}</p>
    </div>
  );
}
