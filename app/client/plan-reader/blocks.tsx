import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { Link } from "react-router";

import type { Block } from "../../shared/plan.ts";
import { dependencyArea } from "../../shared/project-entry.ts";
import { useProjectLink, useIsPhone } from "../frame/index.ts";
import { SliceBadges } from "../plans/index.tsx";
import { Icon, StageMark } from "../ui/index.ts";
import type { Comment } from "./comments.ts";
import { Words } from "./inline.tsx";
import { headingElement, type Part, paragraphId, type SliceHeader, wordsOf } from "./outline.ts";
import { commentsAt, dependencyLink, firstWords, paragraphElement, stageOf, type View } from "./view.ts";

/** Deeper lists and quotes than this stay lists and quotes, and take no more of a phone's width. */
const DEEPEST_INDENT = 6;

/** A plan's text as real headings, lists, tables and code, so that a screen reader can move through it. */
export function Parts({ parts, view, level = 1 }: { parts: readonly Part[]; view: View; level?: number }): ReactNode {
  const isFlat = level > DEEPEST_INDENT;
  return parts.map((part, index) => {
    if (part.type === "block") return <BlockRow key={paragraphId(part.block.paragraph)} block={part.block} view={view} />;
    const key = `${part.type} ${firstId(part) ?? String(index)}`;
    if (part.type === "quote") return <blockquote key={key} className={isFlat ? "text-sub" : "my-2 border-l-2 border-edge-strong pl-4 text-sub"}><Parts level={level + 1} parts={part.parts} view={view} /></blockquote>;
    const items = part.items.map(({ block, parts: inside }) => (
      <li key={paragraphId(block.paragraph)} className="marker:text-dim">
        <Row block={block} margin={isFlat ? edge : part.start === null ? bulletEdge : numberEdge} view={view}>
          {block.checked === null ? null : <span className="mr-1.5 inline-block align-[-0.15em]"><Check isDone={block.checked} /></span>}
          <Words nodes={block.text} view={view} />
        </Row>
        {inside.length === 0 ? null : <Parts level={level + 1} parts={inside} view={view} />}
      </li>
    ));
    return part.start === null
      ? <ul key={key} className={isFlat ? "list-inside" : "list-disc pl-5"}>{items}</ul>
      : <ol key={key} className={isFlat ? "list-inside" : "list-decimal pl-7"} start={part.start}>{items}</ol>;
  });
}

function firstId(part: Part): string | null {
  if (part.type === "block") return paragraphId(part.block.paragraph);
  if (part.type === "list") return part.items[0] === undefined ? null : paragraphId(part.items[0].block.paragraph);
  return part.parts[0] === undefined ? null : firstId(part.parts[0]);
}

function Check({ isDone }: { isDone: boolean }) {
  return (
    <span aria-label={isDone ? "Done" : "Not done"} className={`grid size-4 place-items-center rounded border ${isDone ? "border-mint text-mint" : "border-control"}`} role="img">
      {isDone ? <Icon className="size-3" name="check" /> : null}
    </span>
  );
}

const scroller = "overflow-x-auto rounded-lg border border-edge bg-bg";
const code = "w-max min-w-full px-3.5 py-2.5 font-mono text-xs/[1.6] phone:text-compact/[1.6]";

function BlockRow({ block, view }: { block: Exclude<Block, { type: "item" }> | Block; view: View }) {
  switch (block.type) {
    case "heading": {
      const header = view.outline.slices.get(block);
      return header === undefined
        ? <Row block={block} className="mt-5 phone:mt-4" view={view}><Heading block={block} view={view}><Words nodes={block.text} view={view} /></Heading></Row>
        : <SliceCard block={block} header={header} view={view} />;
    }
    case "paragraph":
    case "item": return <Row block={block} view={view}><p><Words nodes={block.text} view={view} /></p></Row>;
    case "code": return (
      <Row block={block} view={view}>
        <div aria-label={block.language === null ? "Code" : `Code, ${block.language}`} className={scroller} role="group" tabIndex={0}><pre className={code}><code>{block.text}</code></pre></div>
      </Row>
    );
    case "html": return (
      <Row block={block} view={view}>
        <p className="label mb-1">HTML, shown as text</p>
        <div aria-label="HTML, shown as text" className={scroller} role="group" tabIndex={0}><pre className={code}><code>{block.text}</code></pre></div>
      </Row>
    );
    case "table": return <Row block={block} view={view}><Table block={block} view={view} /></Row>;
    case "rule": return <hr className="my-6 border-edge" />;
  }
}

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;

function Table({ block: { align, header, rows }, view }: { block: Extract<Block, { type: "table" }>; view: View }) {
  const side = (column: number) => ALIGN[align[column] ?? "left"];
  return (
    <div aria-label="Table" className={scroller} role="group" tabIndex={0}>
      <table className="w-full border-collapse text-compact phone:min-w-max phone:text-[0.9375rem]">
        <thead>
          <tr>{header.map((cell, column) => <th key={column} className={`border-b border-edge-strong px-3 py-2 font-semibold ${side(column)}`} scope="col"><Words nodes={cell} view={view} /></th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, line) => (
            <tr key={line} className="not-last:border-b not-last:border-hair">
              {row.map((cell, column) => <td key={column} className={`max-w-96 px-3 py-2 align-top ${side(column)}`}><Words nodes={cell} view={view} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const HEADINGS = {
  2: "text-[1.0625rem]/[1.35] phone:text-[1.1875rem]/[1.3]",
  3: "text-[0.9375rem]/[1.4] phone:text-base",
  4: "text-sm phone:text-[0.9375rem]",
} as const;

function Heading({ block, view, children, className }: { block: Extract<Block, { type: "heading" }>; view: View; children: ReactNode; className?: string }) {
  const level = view.outline.levels.get(block) ?? 2;
  const props: ComponentProps<"h2"> = {
    id: headingElement(block.anchor), tabIndex: -1, children,
    className: `scroll-mt-4 font-bold tracking-tight text-ink outline-none phone:scroll-mt-32 ${className ?? HEADINGS[level <= 2 ? 2 : level === 3 ? 3 : 4]}`,
  };
  switch (level) {
    case 1:
    case 2: return <h2 {...props} />;
    case 3: return <h3 {...props} />;
    case 4: return <h4 {...props} />;
    case 5: return <h5 {...props} />;
    default: return <h6 {...props} />;
  }
}

/** A slice's heading, with how far it is and what its plan says about building it. */
function SliceCard({ block, header, view }: { block: Extract<Block, { type: "heading" }>; header: SliceHeader; view: View }) {
  const linkTo = useProjectLink();
  const isPhone = useIsPhone();
  const { slice, status } = header;
  const question = view.questions.get(slice.ref);
  const project = view.project.id;
  return (
    <Row block={block} className="mt-6 mb-1" view={view}>
      <div className="flex items-start gap-3 rounded-xl border border-edge bg-bg px-3.5 py-3">
        <span className="mt-4 flex-none"><StageMark stage={stageOf(view, slice)} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-4">
            <Heading block={block} className="min-w-0 flex-1 text-[0.9375rem]/[1.4] phone:text-[1.0625rem]/[1.35]" view={view}><span className="label block">Slice {slice.id} </span>{slice.title}</Heading>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-sub phone:mt-0 phone:w-full phone:text-compact">
              <span>{question?.label ?? status}</span>
              {view.source.kind === "default" && <SliceBadges project={view.project} slice={slice.ref} />}
            </div>
          </div>
          <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs phone:text-compact">
            <div className="flex flex-wrap gap-x-1.5">
              <dt className="text-dim">Depends on</dt>
              {slice.dependsOn.length === 0 ? <dd>Nothing</dd> : slice.dependsOn.map((text) => <dd key={text}><Dependency header={header} text={text} view={view} /></dd>)}
            </div>
            {slice.merge === null ? null : <div className="flex gap-x-1.5"><dt className="text-dim">Merge</dt><dd>{slice.merge === "on green" ? "When checks pass" : "After your test"}</dd></div>}
          </dl>
          {question === undefined && !isPhone ? null : (
            <p className="mt-1.5 flex flex-wrap gap-x-4 text-xs font-semibold phone:mt-1 phone:text-compact">
              {question === undefined ? null : <Link className={`${action} text-amber`} to={linkTo("/question", { project, question: question.id })}><Icon name="inbox" />Open question</Link>}
              {isPhone ? <Link className={`${action} text-mint`} to={linkTo("/slice", { project, slice: slice.ref })}><Icon name="pulse" />Live status of this slice</Link> : null}
            </p>
          )}
        </div>
      </div>
    </Row>
  );
}

const action = "inline-flex items-center gap-1.5 hover:underline phone:min-h-11";

function Dependency({ header, text, view }: { header: SliceHeader; text: string; view: View }) {
  const area = dependencyArea(view.project, header.slice.ref, text);
  const address = dependencyLink(view, header, text);
  if (address === null) return text;
  return <Link className="text-mint hover:underline" preventScrollReset={address.includes("#")} to={address}>{text}{area === null ? "" : ` in ${area}`}</Link>;
}

// Each row reaches into the margins: to the left for its edge, and to the right for its button.
const row = "group relative my-0.5 -mr-11 rounded-lg border-l-2 py-1 pr-11 scroll-mt-4 phone:-mr-4 phone:scroll-mt-32 phone:rounded-none phone:border-l-3 phone:py-1.5 phone:pr-4";
const edge = "-ml-3 pl-2.5 phone:-ml-4 phone:pl-3.25";
// An item reaches over the mark of its list too.
const bulletEdge = "-ml-8 pl-7.5 phone:-ml-9 phone:pl-8.25";
const numberEdge = "-ml-10 pl-9.5 phone:-ml-11 phone:pl-10.25";

/** One block with its comments: a button at its end, or a tap on a phone. */
function Row({ block, view, margin = edge, className = "", children }: { block: Block; view: View; margin?: string; className?: string; children: ReactNode }) {
  const id = paragraphId(block.paragraph);
  const comments = commentsAt(view, id);
  const isDraft = view.drafts.some(({ paragraph }) => paragraph === id);
  const isSelected = view.selection.open === id || view.tapped === id;
  const look = isSelected ? "border-mint bg-mint/10" : comments.length > 0 || isDraft ? "border-amber bg-linear-to-r from-amber/7 to-transparent to-70%" : "border-transparent hover:bg-hair phone:hover:bg-transparent";
  const tap = ({ target }: MouseEvent) => {
    const isControl = target instanceof Element && target.closest("a, button, [tabindex='0']") !== null;
    if (!isControl && getSelection()?.isCollapsed !== false) view.tap?.(id);
  };
  return (
    <div className={`${row} ${margin} ${look} ${className}`} data-paragraph={id} id={paragraphElement(id)} onClick={view.tap === null ? undefined : tap}>
      {children}
      {view.changed?.has(id) === true ? <p className="label mt-1 w-max rounded border border-edge-strong px-1.5 py-0.5 text-sky">Changed</p> : null}
      <CommentLink block={block} comments={comments} isDraft={isDraft} view={view} />
    </div>
  );
}

const STATES = { waiting: "Waiting", "picked-up": "Picked up", outdated: "Outdated", done: "Done" } as const satisfies Record<Comment["state"], string>;

/** What the comments need most: the first of the states above that one of them has. */
function stateOf(comments: readonly Comment[], isDraft: boolean): string | null {
  if (isDraft) return "Not sent";
  const states = new Set(comments.map(({ state }) => state));
  return Object.entries(STATES).find(([state]) => [...states].some((one) => one === state))?.[1] ?? null;
}

function CommentLink({ block, comments, isDraft, view }: { block: Block; comments: readonly Comment[]; isDraft: boolean; view: View }) {
  const id = paragraphId(block.paragraph);
  const state = stateOf(comments, isDraft);
  const isSelected = view.selection.open === id;
  const count = comments.length === 0 ? "Comment" : comments.length === 1 ? "1 comment" : `${String(comments.length)} comments`;
  // Begins with the words that a phone shows, so that a person can say them to press it.
  const name = state === null ? "Comment" : `${count} · ${state}`;
  const isQuiet = state === null;
  const isOver = state === "Done" || state === "Outdated";
  return (
    <Link
      {...view.selection.linkTo(id)}
      aria-current={isSelected ? "true" : undefined}
      aria-label={`${name} on “${firstWords(wordsOf(block))}”`}
      className={`absolute top-1 right-1.5 inline-flex h-7 min-w-8 items-center justify-center gap-1 rounded-md px-1.5 font-mono text-xs font-semibold hover:bg-hover hover:text-ink pointer-coarse:opacity-100
        ${isSelected ? "text-mint" : isQuiet ? "text-dim opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : isOver ? "text-sub" : "text-amber"}
        ${isQuiet ? "phone:sr-only phone:min-w-0 phone:focus-visible:not-sr-only phone:focus-visible:absolute phone:focus-visible:bg-elev phone:focus-visible:p-3" : "phone:relative phone:inset-auto phone:mt-0.5 phone:flex phone:h-11 phone:w-max phone:px-0 phone:font-sans phone:text-compact phone:hover:bg-transparent"}`}
      data-thread={id}
    >
      <span className={`inline-flex items-center gap-1 ${isQuiet ? "" : "phone:min-h-7.5 phone:rounded-full phone:border phone:border-edge-strong phone:bg-bg phone:px-2.5"}`}>
        <Icon name="message" />
        {comments.length === 0 ? null : <span className="phone:hidden">{comments.length}</span>}
        {isQuiet ? null : <span className="hidden phone:inline">{name}</span>}
        {isDraft ? <span className="phone:hidden">…</span> : null}
      </span>
    </Link>
  );
}
