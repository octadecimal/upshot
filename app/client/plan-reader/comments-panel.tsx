import { useEffect, useRef } from "react";

import type { Block } from "../../shared/plan.ts";
import { Button, IconButton, Sheet } from "../ui/index.ts";
import { CommentForm, placeOf } from "./comment-form.tsx";
import { CommentItem, Quote } from "./comment-item.tsx";
import { paragraphId, wordsOf } from "./outline.ts";
import { drafts } from "./use-drafts.ts";
import { blockOf, commentsAt, type View } from "./view.ts";

/** The comments beside the text: those on the open paragraph, or else all of them. */
export function CommentsRail({ view }: { view: View }) {
  const block = blockOf(view, view.selection.open);
  return (
    <aside aria-label="Comments" className="sticky top-3 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-2 overflow-y-auto rounded-xl border border-edge bg-surface p-3.5">
      {block === null || isTitle(view, block) ? <AllInRail view={view} /> : <ThreadInRail key={paragraphId(block.paragraph)} block={block} view={view} />}
    </aside>
  );
}

function AllInRail({ view }: { view: View }) {
  return (
    <>
      <h2 className="text-sm font-bold">{allTitle(view)}</h2>
      <AllComments view={view} />
      <WholeForm view={view} />
    </>
  );
}

function ThreadInRail({ block, view }: { block: Block; view: View }) {
  const panel = useRef<HTMLDivElement>(null);
  const hasComments = commentsAt(view, paragraphId(block.paragraph)).length > 0;
  const start = useRef(hasComments ? "h2" : "textarea");
  useEffect(() => { panel.current?.querySelector<HTMLElement>(start.current)?.focus({ preventScroll: true }); }, []);
  return (
    <div
      ref={panel}
      className="flex flex-col gap-2"
      onKeyDown={(event) => { if (event.key === "Escape") view.selection.close(); }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-sub outline-none" tabIndex={-1}>{threadTitle(block)}</h2>
        <IconButton icon="close" label="Close these comments" onClick={view.selection.close} />
      </div>
      <Thread block={block} view={view} />
      <ThreadForm block={block} view={view} />
    </div>
  );
}

/** The same where there is no room beside the text. */
export function CommentsSheet({ view }: { view: View }) {
  const { open, close } = view.selection;
  if (open === null) return null;
  const block = blockOf(view, open);
  // Text that changed while its comments were open takes its thread with it. All comments then show what became of it.
  if (block === null || isTitle(view, block)) return <Sheet footer={<WholeForm view={view} />} title={allTitle(view)} onClose={close}><AllComments view={view} /></Sheet>;
  return <Sheet key={open} footer={<ThreadForm block={block} view={view} />} title={threadTitle(block)} onClose={close}><Thread block={block} view={view} /></Sheet>;
}

function isTitle({ outline }: View, block: Block): boolean {
  return block === outline.title;
}

function threadTitle({ type }: Block): string {
  return `Comments on this ${type === "heading" ? "section" : type === "table" || type === "code" ? type : "paragraph"}`;
}

function allTitle({ comments }: View): string {
  return comments.length === 0 ? "Comments on this plan" : `Comments on this plan · ${String(comments.length)}`;
}

function Thread({ block, view }: { block: Block; view: View }) {
  const id = paragraphId(block.paragraph);
  const comments = commentsAt(view, id);
  return (
    <>
      <p className="line-clamp-4 border-l-2 border-mint pl-2.5 text-sub phone:text-[0.9375rem]">{wordsOf(block)}</p>
      {comments.length === 0 ? <p className="text-sub">No comments yet.</p> : (
        <ul className="flex flex-col">
          {comments.map((comment) => (
            <CommentItem key={comment.id} about={paragraphId(comment.target.paragraph) === id ? null : <Quote comment={comment} view={view} />} comment={comment} view={view} />
          ))}
        </ul>
      )}
    </>
  );
}

function ThreadForm({ block, view }: { block: Block; view: View }) {
  const place = placeOf(view, paragraphId(block.paragraph));
  return place === null ? null : <CommentForm place={place} view={view} />;
}

function WholeForm({ view }: { view: View }) {
  const place = placeOf(view, null);
  return place === null ? null : <CommentForm place={place} view={view} />;
}

/** Every comment in the order of the text, after the drafts that lost their paragraph. */
function AllComments({ view }: { view: View }) {
  const inText = view.outline.ids;
  const lost = view.drafts.filter(({ paragraph, worktree }) => !inText.has(paragraph) || worktree !== view.address.worktree);
  const placed = [...inText.keys()].flatMap((id) => commentsAt(view, id).map((comment) => ({ id, comment })));
  return (
    <>
      {lost.length === 0 ? null : (
        <section aria-label="Not sent" className="flex flex-col gap-3 rounded-lg border border-amber/40 bg-amber/8 p-2.5">
          <p>The text that you wrote this about changed before you sent it. You can send it about the whole plan.</p>
          {lost.map((draft) => (
            <div key={draft.id} className="flex flex-col items-start gap-2">
              <CommentForm place={draft} view={view} />
              <Button onClick={() => { drafts.delete(draft, draft.id); }}>Delete this draft</Button>
            </div>
          ))}
        </section>
      )}
      {placed.length === 0 ? <p className="text-sub">Nobody commented yet.</p> : (
        <ul className="flex flex-col">
          {placed.map(({ id, comment }) => (
            <CommentItem key={comment.id} about={view.placed.whole.includes(comment) && comment.outdatedBecause === undefined ? <p className="text-xs text-dim">On the whole plan</p> : <Quote comment={comment} linkTo={id} view={view} />} comment={comment} view={view} />
          ))}
        </ul>
      )}
    </>
  );
}
