import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useLocation } from "react-router";

import { findVersion, type PlanVersion } from "../../shared/plan.ts";
import type { AvailableProject } from "../../shared/project.ts";
import { waitingOn } from "../../shared/timeline/index.ts";
import { useInbox, useIsConnected, useProject } from "../data/index.ts";
import { Screen, useIsPhone, useParameters, useProjectArea, useProjectLink, useSheet } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { PlanSummaryScreen } from "../plans/index.tsx";
import { Button, buttonClass, EmptyState, ErrorState, Icon, IconButton, iconButtonClass, Loading, Popover, Sheet } from "../ui/index.ts";
import { Parts } from "./blocks.tsx";
import { CommentsRail, CommentsSheet } from "./comments-panel.tsx";
import { type Comment, commentsOn, placeComments } from "./comments.ts";
import { Contents } from "./contents.tsx";
import { nest, paragraphId, wordsOf } from "./outline.ts";
import { PlanHeader, VersionLinks, versionName } from "./plan-header.tsx";
import { ReadMark } from "./read-mark.tsx";
import { ReadingLine } from "./reading-line.tsx";
import { useArrival } from "./use-arrival.ts";
import { type Reading, useDocument } from "./use-document.ts";
import { useDrafts, worktreeOf } from "./use-drafts.ts";
import { ALL, useSelection } from "./use-selection.ts";
import { aimOf, blockOf, firstWords, type View } from "./view.ts";

/** The whole text of one version of a plan, with its comments. */
export function PlanScreen() {
  return PAGE.isReceiver ? <PlanSummaryScreen /> : <LocalPlan />;
}

function LocalPlan() {
  const { project: id, plan: requested, slice, worktree, comment } = useParameters();
  const location = useLocation();
  const project = useProject(id)?.data;
  const inbox = useInbox();
  const area = useProjectArea();
  if (area !== null && requested === null && slice === null) return <PlanSummaryScreen />;
  const noPlan = <Screen title="Plan"><EmptyState icon="document" title="No plan is open">Choose a project, and then one of its plans.</EmptyState></Screen>;
  if (id === null || (requested === null && slice === null)) return noPlan;
  if (project === undefined) return <Screen title="Plan"><Loading>Loading the project</Loading></Screen>;
  if (project.state === "unavailable") {
    return <Screen title="Plan"><ErrorState title={`${project.name} could not be read`}>The dashboard tries again by itself, and nothing was changed.</ErrorState></Screen>;
  }
  const plan = requested ?? project.slices.find(row => row.ref === slice)?.plan;
  if (plan === undefined) return noPlan;
  const versions = project.planVersions.filter((version) => version.plan === plan);
  const isKnown = inbox?.data.replies.some((reply) => reply.id === comment && reply.target.kind === "paragraph" && reply.target.projectId === id && reply.target.plan === plan) ?? false;
  const state: unknown = location.state;
  const defaultOnly = worktree === null && typeof state === "object" && state !== null && "defaultOnly" in state && state.defaultOnly === true;
  // A comment stays readable after its worktree is gone: it is with the first version that is left.
  const matched = findVersion(versions, plan, worktree);
  const version = defaultOnly && matched?.source.kind !== "default"
    ? undefined
    : matched ?? (isKnown ? versions[0] : undefined);
  if (version === undefined) return <Gone project={project} versions={defaultOnly ? [] : versions} />;
  return <Reader key={JSON.stringify([id, plan, worktreeOf(version.source)])} project={project} version={version} versions={versions} />;
}

function Gone({ project, versions }: { project: AvailableProject; versions: readonly PlanVersion[] }) {
  const linkTo = useProjectLink();
  const all = <Link className={buttonClass()} to={linkTo("/plans", { project: project.id })}>All plans of {project.name}</Link>;
  return (
    <Screen place={project.name} title="Plan">
      {versions.length === 0
        ? <EmptyState action={all} icon="document" title="This plan is not here">It may have another name now, or its branch is gone.</EmptyState>
        : <EmptyState action={<VersionLinks current={null} projectId={project.id} versions={versions} />} icon="document" title="This version is gone">Its worktree was removed, or it has the same text as the default branch now. These versions are left:</EmptyState>}
    </Screen>
  );
}

const NO_REPLIES: Comment[] = [];

function Reader({ project, version, versions }: { project: AvailableProject; version: PlanVersion; versions: readonly PlanVersion[] }) {
  const article = useRef<HTMLElement>(null);
  const isPhone = useIsPhone();
  const hasRail = useHasRoom(RAIL) && !isPhone;
  const inbox = useInbox()?.data;
  const { hash } = useLocation();
  const { slice, comment: commentId } = useParameters();
  const link = useProjectLink();
  const address = { projectId: project.id, plan: version.plan, worktree: worktreeOf(version.source) };
  const reading = useDocument(address, version.hash, article);
  const outline = reading.held?.outline ?? null;
  const place = { projectId: project.id, plan: version.plan, source: version.source };
  const comments = commentsOn(inbox?.replies ?? NO_REPLIES, place, versions);
  const placed = outline === null ? null : placeComments(comments, outline);
  const fromComment = outline === null || placed === null ? null : placeOfComment(commentId, placed, outline.title === null ? ALL : paragraphId(outline.title.paragraph));
  const selection = useSelection(hasRail, fromComment);
  const drafts = useDrafts(place, versions, comments);
  const [tapped, setTapped] = useState<string | null>(null);
  const questions = new Map((outline?.document.slices ?? []).flatMap((slice) => {
    const wait = waitingOn(inbox ?? null, project.id, slice);
    return wait === null ? [] : [[slice.ref, wait] as const];
  }));
  const view: View | null = outline === null || placed === null ? null : {
    project, address, link, source: version.source, outline, comments, placed, drafts, questions, selection, tapped,
    changed: reading.held?.changed ?? null, tap: isPhone ? setTapped : null,
  };
  useArrival(view !== null, aimOf(view, { hash, slice, isComment: fromComment !== null }));
  useFocusAfterClosing(selection.open);

  const screen = { title: version.title, place: `${project.name} · ${version.source.kind === "default" ? "Plan" : versionName(version.source)}` };
  if (view === null || reading.held === null) return <Screen {...screen}><NoText reading={reading} versions={versions} /></Screen>;
  const isRead = inbox?.readPlans.some((read) => read.projectId === project.id && read.plan === version.plan && read.hash === reading.held?.document.hash) ?? false;
  const text = (
    <article ref={article}>
      <PlanHeader isRead={isRead} versions={versions} view={view} />
      <Changes reading={reading} />
      <div className="mt-3 text-[0.9375rem]/[1.65] text-ink/92 phone:text-[1.0625rem]/[1.6]"><Parts parts={nest(view.outline.shown)} view={view} /></div>
      {reading.held.document.state === "proposed" ? <ReadMark key={reading.held.document.hash} document={reading.held.document} isRead={isRead} /> : null}
    </article>
  );
  if (isPhone) {
    return (
      <Screen {...screen} actions={<PhoneActions view={view} />} bottom={<PhoneBar view={view} onClear={() => { setTapped(null); }} />}>
        {text}
        <ContentsSheet view={view} />
        <CommentsSheet view={view} />
      </Screen>
    );
  }
  return (
    <Screen {...screen}>
      <div className={`grid items-start gap-3.5 ${hasRail ? "grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[14.375rem_minmax(0,1fr)_21.5rem]" : "grid-cols-1"}`}>
        {hasRail ? (
          <nav aria-label="Contents" className="sticky top-3 hidden max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border border-edge bg-surface p-2 xl:block">
            <h2 className="label px-2 py-1.5">Contents</h2>
            <Contents view={view} />
          </nav>
        ) : null}
        <div className="rounded-xl border border-edge bg-surface pt-5 pr-13 pb-10 pl-7">
          <div className="mx-auto max-w-176">
            <div className={`-mb-6 flex justify-end gap-1.5 ${hasRail ? "xl:hidden" : ""}`}>
              {hasRail ? null : <Link {...selection.linkTo(ALL)} className={toolbar}><Icon name="message" />Comments{comments.length === 0 ? "" : ` · ${String(comments.length)}`}</Link>}
              <Popover button={<><Icon name="list" />Contents</>} buttonClass={toolbar} label="Contents"><nav aria-label="Contents"><Contents view={view} /></nav></Popover>
            </div>
            {text}
          </div>
        </div>
        {hasRail ? <CommentsRail view={view} /> : null}
      </div>
      {hasRail ? null : <CommentsSheet view={view} />}
    </Screen>
  );
}

const toolbar = "relative z-1 inline-flex min-h-7.5 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-xs text-sub hover:bg-hover hover:text-ink";

/** The ID of the paragraph or heading at which a comment shows, or null for one that is not on this plan. */
function placeOfComment(id: string | null, { beside, near, whole }: ReturnType<typeof placeComments>, title: string): string | null {
  if (whole.some((comment) => comment.id === id)) return title;
  return [...beside, ...near].find(([, comments]) => comments.some((comment) => comment.id === id))?.[0] ?? null;
}

/** What shows while the text is not here. The browser never keeps a plan's text, so a page that was loaded again has none. */
function NoText({ reading: { problem, retry }, versions }: { reading: Reading; versions: readonly PlanVersion[] }): ReactNode {
  const isConnected = useIsConnected();
  if (!isConnected) {
    return (
      <EmptyState icon="offline" title="This plan is not open yet">
        {PAGE.isPhoneListener ? "The text of a plan is not kept on this phone. It opens by itself when your PC answers again." : "The text of a plan is not kept in this browser. It opens by itself when the server answers again."}
      </EmptyState>
    );
  }
  if (problem === null) return <Loading>Loading the plan</Loading>;
  return <ErrorState title="The plan could not be loaded" onRetry={retry}>{problem.message ?? "The answer did not arrive. Nothing was changed."}{versions.length > 1 ? " Another version of it may open." : ""}</ErrorState>;
}

/** Says that the text is another one than a moment ago. It keeps its place in the page, so that the text does not move for it. */
function Changes({ reading: { held, problem, retry, dismissChange } }: { reading: Reading }) {
  const isPhone = useIsPhone();
  const changed = held?.changed ?? null;
  const name = `pointer-events-auto flex items-center gap-2 rounded-xl border bg-elev py-1.5 pr-1.5 pl-3 shadow-2xl ${problem === null ? "border-sky/50" : "border-rose/50"}`;
  return (
    <div className={`pointer-events-none sticky z-5 flex h-0 justify-center ${isPhone ? "top-16" : "top-3"}`} role="status">
      {problem !== null ? (
        <div className={name}><span>The newest text could not be loaded.</span><Button onClick={retry}>Try again</Button></div>
      ) : changed === null ? null : (
        <div className={`${name} h-max`}>
          <span><b className="text-sky">This plan changed.</b> {changed.size === 0 ? "Some of its text is gone." : `${String(changed.size)} ${changed.size === 1 ? "part is" : "parts are"} new and marked.`}</span>
          <IconButton icon="close" label="Hide this and the marks" onClick={dismissChange} />
        </div>
      )}
    </div>
  );
}

function PhoneActions({ view }: { view: View }) {
  const { link, state } = useSheet("contents");
  const count = view.comments.length;
  return (
    <>
      <Link {...view.selection.linkTo(ALL)} aria-label={count === 0 ? "Comments" : `Comments, ${String(count)}`} className={`${iconButtonClass} relative`} data-thread={ALL}>
        <Icon className="size-5.5" name="message" />
        {count === 0 ? null : <span aria-hidden="true" className="absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-mint px-1 font-mono text-2xs font-bold text-on-fill">{count}</span>}
      </Link>
      <Link preventScrollReset aria-label="Contents" className={iconButtonClass} state={state} to={link}><Icon className="size-5.5" name="list" /></Link>
      <ReadingLine />
    </>
  );
}

function ContentsSheet({ view }: { view: View }) {
  const { isOpen, close } = useSheet("contents");
  return isOpen ? <Sheet title="Contents" onClose={close}><Contents replace view={view} /></Sheet> : null;
}

/** What a phone can comment on now: the paragraph that was tapped, or the whole plan. */
function PhoneBar({ view, onClear }: { view: View; onClear: () => void }) {
  const block = blockOf(view, view.tapped);
  if (block === null) {
    const { title } = view.outline;
    return (
      <Link {...view.selection.linkTo(title === null ? ALL : paragraphId(title.paragraph))} className="flex min-h-11 items-center gap-2.5 rounded-full border border-control bg-bg px-4 text-sub">
        <Icon className="size-5" name="message" />Comment on this plan
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <p className="min-w-0 flex-1 truncate text-sm text-sub"><span className="sr-only">Chosen: </span>{firstWords(wordsOf(block))}</p>
      <Link {...view.selection.linkTo(paragraphId(block.paragraph))} className={buttonClass("primary")}><Icon name="message" />Comment</Link>
      <IconButton icon="close" label="Choose nothing" onClick={onClear} />
    </div>
  );
}

/** Comments beside the text leave the keyboard nowhere when they close, so it goes back to the button that opened them. */
function useFocusAfterClosing(open: string | null): void {
  const last = useRef(open);
  useEffect(() => {
    const before = last.current;
    last.current = open;
    if (before === null || open !== null || document.activeElement !== document.body) return;
    document.querySelector<HTMLElement>(`[data-thread="${CSS.escape(before)}"]`)?.focus({ preventScroll: true });
  }, [open]);
}

/** The text with its comments beside it. */
const RAIL = "(min-width: 1041px)";

function useHasRoom(query: string): boolean {
  return useSyncExternalStore((changed) => {
    const media = matchMedia(query);
    media.addEventListener("change", changed);
    return () => { media.removeEventListener("change", changed); };
  }, () => matchMedia(query).matches);
}
