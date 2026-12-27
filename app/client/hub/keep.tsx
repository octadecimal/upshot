import { useState } from "react";

import type { HubActivityItem } from "../../shared/hub.ts";
import { Button, Dialog } from "../ui/index.ts";
import { shownZone } from "../zone/index.ts";
import { archiveChoice, ArchivedChip, BringBack } from "./archive.tsx";
import { AttachedTo, attachChoices, AttachField, PlanLink } from "./attach.tsx";
import type { AttachHandle } from "./attach-state.ts";
import { CHOICE_WORDS, choiceOf, isAbout, type KeptHandle, type Line, neighbourStop } from "./keep-model.ts";
import { menuHints, type OneOff, type ThreadWork, threadRow, workRow } from "./keep-work.ts";
import { type RowChoice, RowMenu } from "./row-menu.tsx";
import { QUIET_LINK } from "./start-parts.tsx";

const MARK_PLACE = "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center";
const FACE = "flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl py-2 pr-10.5 pl-2.5";
const CHIP = "inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub";
const TAG = "inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium";

/** A triangle, which no other type has. */
export function OneOffMark({ byArea }: { byArea: boolean }) {
  return <i aria-hidden="true" className={`block size-2.5 [clip-path:polygon(50%_4%,100%_96%,0_96%)] ${byArea ? "bg-sub" : "bg-silver"}`} />;
}

/** Keeps recent activity from the row with `row`. */
function keep(kept: KeptHandle, item: HubActivityItem, row: string): void {
  kept.choose({ action: "keep", id: item.id, title: item.title, row, words: CHOICE_WORDS.keep });
}

/** The look of a row: with its field open, right after a link pointed to it, and otherwise, which is `rest`. */
export function rowLook(attach: AttachHandle, row: string, rest = "hover:bg-hover", suggesting = false): string {
  const look = suggesting || attach.picking?.row === row ? "my-1 bg-hover ring-1 ring-edge-strong"
    : attach.found?.row === row && attach.found.isLit ? "bg-sky/10 ring-1 ring-sky/40" : rest;
  return `relative rounded-xl transition-colors ${look}`;
}

/** One task or session that names no plan or slice of the commit. It suggests none. */
export function ActivityRow({ item, kept, attach, unplaced = false, project }: { item: HubActivityItem; kept: KeptHandle; attach: AttachHandle; unplaced?: boolean; project?: string | undefined }) {
  const row = workRow(item.id);
  const choices = [
    { id: `keep:${item.id}`, label: "Keep as one-off", choose: () => { keep(kept, item, row); } },
    ...attachChoices(attach, kept, { ...item, plan: null }, row),
  ];
  return (
    <li className={rowLook(attach, row)} data-activity={item.id} data-hub-row={row}>
      <span aria-hidden="true" className={MARK_PLACE}>
        <i className="block h-1 w-2.75 rounded-xs bg-dim ring-[3px] ring-bg" />
      </span>
      <div className={FACE}>
        <span className={`${TAG} text-sub`}>Recent activity</span>
        {/* It opens nothing, and `J` and `K` can still stop at it. */}
        <span className="min-w-0 rounded text-sm font-medium break-words text-ink" data-hub-stop tabIndex={-1}>{item.title}</span>
        <span className={CHIP}>{item.role}</span>
        {project === undefined ? null : <span className="text-xs text-sub">{project}</span>}
        <span className="ml-auto min-w-0 text-xs break-words text-sub">
          {item.notFound === null ? unplaced ? "No project in its records or worktree" : "No plan recorded" : <>Plan not found: <span className="font-mono">{item.notFound}</span></>}
          <button aria-label={`Keep ${item.title} as a one-off`} className={`ml-3 text-ink ${QUIET_LINK}`} type="button" onClick={() => { keep(kept, item, row); }}>Keep</button>
        </span>
        <ResultLine kept={kept} row={row} />
      </div>
      <RowMenu choices={choices} name={item.title} />
      <AttachField attach={attach} row={row} />
    </li>
  );
}

/** Work that the person kept. It links to T3 Code when its record has the address, and otherwise links nowhere. */
export function OneOffRow({ oneOff, kept, attach, byArea, unplaced = false, project }: { oneOff: OneOff; kept: KeptHandle; attach: AttachHandle; byArea: boolean; unplaced?: boolean; project?: string | undefined }) {
  const { item, held: [activity] } = oneOff;
  const row = workRow(item.id);
  const line = kept.lines.get(row);
  const what = { item: item.id };
  const isArchived = kept.archived.has(row);
  return (
    <li className={rowLook(attach, row, undefined, oneOff.suggestion !== undefined)} data-hub-row={row} data-oneoff={item.id}>
      <span aria-hidden="true" className={MARK_PLACE}>
        <span className="rounded-sm bg-bg p-[3px]"><OneOffMark byArea={byArea} /></span>
      </span>
      <div className={FACE}>
        <span className={`${TAG} ${byArea ? "text-sub" : "text-silver"}`}>One-off</span>
        <span className="min-w-0 rounded text-sm font-medium break-words text-ink" data-hub-stop tabIndex={-1}>{item.title}</span>
        <span className={CHIP}>{item.type}</span>
        {project === undefined ? null : <span className="text-xs text-sub">{project}</span>}
        {isArchived ? <ArchivedChip /> : null}
        <span className="ml-auto min-w-0 text-xs break-words text-sub">
          {isArchived || item.plan !== null ? null : activity === undefined || activity.notFound === null ? "No plan" : <>Plan not found: <span className="font-mono">{activity.notFound}</span></>}
          {item.link === null ? null : (
            <a aria-label={`Open in T3 Code: ${item.title}`} className={`ml-3 text-ink ${QUIET_LINK}`} href={item.link} rel="noreferrer" target="_blank">
              Open in T3 Code <span aria-hidden="true">↗</span>
            </a>
          )}
          {isArchived ? <BringBack className="ml-3" kept={kept} title={item.title} what={what} /> : null}
        </span>
        {isArchived || line?.kind === "unsaved" ? null : <AttachedLine attach={attach} item={item} kept={kept} row={row} />}
        {unplaced && item.plan === null ? <span className="basis-full text-xs text-sub">No attached plan or other evidence places this one-off.</span> : null}
        {item.plan !== null && line?.kind === "done" ? null : <ResultLine kept={kept} row={row} />}
      </div>
      {isArchived ? null : <OneOffMenu after={[archiveChoice(kept, what, item.title)]} attach={attach} kept={kept} name={item.title} oneOffs={[oneOff]} row={row} />}
      <Suggestion attach={attach} kept={kept} oneOff={oneOff} row={row} />
      <AttachField attach={attach} row={row} />
    </li>
  );
}

/** A question about a kept item. Its Attach takes the same path as choosing a plan in the field. */
function Suggestion({ oneOff: { item, suggestion }, row, attach, kept, named = false }: {
  oneOff: OneOff; row: string; attach: AttachHandle; kept: KeptHandle; named?: boolean;
}) {
  if (suggestion === undefined || attach.picking?.row === row || kept.archived.has(workRow(item.id))) return null;
  const { plan, reasons } = suggestion;
  const { id, title, declined } = item;
  const answer = (after: typeof declined, words: string, to: string | null = null) => {
    kept.choose({ action: "attach", id, title, row, plan: to, was: null, suggestions: { before: declined, after }, words });
  };
  return (
    <section aria-label={`Suggested plan for ${title}`} className="flex flex-col gap-2 px-2.5 pt-0.5 pb-3 text-compact wrap-anywhere text-sub">
      <p>
        {named ? <span className="block font-medium text-ink">{title}</span> : null}
        <span className="block pb-0.5">Part of this plan?</span>
        <PlanLink attach={attach} plan={plan} />
      </p>
      <ul aria-label="Why" className="flex max-w-[84ch] list-disc flex-col gap-0.5 pl-4 marker:text-dim">
        {reasons.map((reason) => "branch" in reason ? (
          <li key={`branch:${reason.branch}`}>It ran on branch <span className="font-mono text-xs">{reason.branch}</span>, which is named after slice {reason.slice} of this plan.</li>
        ) : (
          <li key={`pull:${reason.slice}`}>T3 Code lists pull request #{reason.pull} for this work. Slice {reason.slice} of this plan names it.</li>
        ))}
        <li>Every session record of this project could be read, and none of this work names a plan.</li>
      </ul>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button onClick={() => { answer(declined, `Attached to ${plan.title}.`, plan.name); }}>Attach</Button>
        <Button onClick={() => { answer("all", "Kept as a one-off. The Hub won’t suggest a plan for it."); }}>Keep as one-off</Button>
        <Button tone="quiet" onClick={() => { answer([...(Array.isArray(declined) ? declined : []), plan.name], "The Hub won’t suggest that plan for this again."); }}>
          <span className="text-sub hover:text-ink">Not this plan</span>
        </Button>
      </div>
    </section>
  );
}

/** The menu of a thread's row that stands for activity or for one-offs. It keeps the activity, not the thread. */
export function ThreadMenu({ thread, name, work, kept, attach }: { thread: string; name: string; work: ThreadWork; kept: KeptHandle; attach: AttachHandle }) {
  const row = threadRow(thread);
  const several = work.activity.length + work.oneOffs.length > 1;
  const hints = !several ? [] : menuHints([
    ...work.activity.map(({ title, role, startedAt }) => ({ title, type: role, startedAt })),
    ...work.oneOffs.map(({ item }) => item),
  ], shownZone());
  const keeps = work.activity.flatMap((item, index): RowChoice[] => [
    { id: `keep:${item.id}`, label: "Keep as one-off", hint: hints[index], choose: () => { keep(kept, item, row); } },
    ...attachChoices(attach, kept, { ...item, plan: null }, row, hints[index]),
  ]);
  return <OneOffMenu attach={attach} before={keeps} hints={hints.slice(work.activity.length)} kept={kept} name={name} oneOffs={work.oneOffs} row={row} />;
}

/** What a thread's row says of its one-offs' plans, and what the last choice there did. */
export function ThreadLines({ thread, work, kept, attach }: { thread: string; work: ThreadWork | undefined; kept: KeptHandle; attach: AttachHandle }) {
  const row = threadRow(thread);
  const line = kept.lines.get(row);
  const attached = work?.oneOffs.filter(({ item }) => item.plan !== null) ?? [];
  // The line of an attached item says the same with a link, and has the Undo.
  const isSaid = line?.kind === "done" && attached.some(({ item }) => isAbout(line, item.id));
  return (
    <>
      {work?.oneOffs.map((oneOff) => <Suggestion key={oneOff.item.id} named attach={attach} kept={kept} oneOff={oneOff} row={row} />)}
      {attached.map(({ item }) => <AttachedLine key={item.id} named attach={attach} className="px-2.5 pb-2" item={item} kept={kept} row={row} />)}
      {isSaid ? null : <ResultLine named className="px-2.5 pb-2" kept={kept} row={row} />}
    </>
  );
}

/**
 * A one-off goes back to recent activity while its session record exists. After that it can be removed, which asks first.
 * Both delete only the Hub's record of it. Where some session record could not be read, it cannot be removed. An attached one
 * is detached before it can go back, because that would lose its plan.
 */
function OneOffMenu({ before = [], after = [], oneOffs, name, row, kept, attach, hints = [] }: {
  before?: readonly RowChoice[];
  after?: readonly RowChoice[];
  oneOffs: readonly OneOff[];
  name: string;
  row: string;
  kept: KeptHandle;
  attach: AttachHandle;
  hints?: readonly string[];
}) {
  const [removing, setRemoving] = useState<OneOff["item"] | null>(null);
  const close = () => { setRemoving(null); attach.confirm(null); };
  const choices = oneOffs.flatMap(({ item, held: [activity] }, index): RowChoice[] => {
    const hint = hints[index];
    const plans = attachChoices(attach, kept, item, row, hint);
    if (activity !== undefined) {
      return item.plan !== null ? plans : [...plans, {
        id: `back:${item.id}`, label: "Back to recent activity", hint,
        choose: () => { kept.choose({ action: "forget", id: item.id, declined: item.declined, from: activity.id, title: item.title, row, words: CHOICE_WORDS.back }); },
      }];
    }
    return kept.canRemove ? [...plans, { id: `remove:${item.id}`, label: "Remove\u2026", hint, choose: () => { setRemoving(item); attach.confirm(row); } }] : plans;
  });
  return (
    <>
      <RowMenu choices={[...before, ...choices, ...after]} name={name} />
      {removing === null || attach.confirming !== row ? null : (
        <Dialog
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={close}>Cancel</Button>
              <Button
                tone="danger"
                onClick={() => {
                  close();
                  kept.choose({ action: "forget", id: removing.id, declined: removing.declined, was: removing.plan, isRemoval: true, title: removing.title, row, next: neighbourStop(row) });
                }}
              >
                Remove
              </Button>
            </div>
          )}
          title="Remove this one-off?"
          onClose={close}
        >
          <p className="font-medium wrap-anywhere">{removing.title}</p>
          <p className="mt-2 text-sub">This deletes only the Hub&apos;s record of it. With no session record, it then leaves the Hub for good. Nothing in T3 Code changes.</p>
        </Dialog>
      )}
    </>
  );
}

const LINE = "flex basis-full flex-wrap items-baseline gap-x-2.5 text-xs text-sub";

/** Where an item is attached. It keeps the Undo of the choice that attached it. */
function AttachedLine({ attach, kept, item, row, named = false, className = "" }: {
  attach: AttachHandle; kept: KeptHandle; item: OneOff["item"]; row: string; named?: boolean; className?: string;
}) {
  const line = kept.lines.get(row);
  return item.plan === null ? null : (
    <p className={`${LINE} ${className}`} data-hub-plan={item.plan}>
      {named ? <span className="font-medium wrap-anywhere text-ink">{item.title}</span> : null}
      <AttachedTo attach={attach} name={item.plan} />
      {line?.kind === "done" && isAbout(line, item.id) ? <LineButton kept={kept} line={line} row={row} /> : null}
    </p>
  );
}

function LineButton({ kept, line, row, isStop = false }: { kept: KeptHandle; line: Exclude<Line, { kind: "refused" }>; row: string; isStop?: boolean }) {
  const [words, press] = line.kind === "done" ? ["Undo", () => { kept.undo(row); }] as const : ["Try again", () => { kept.choose(line.retry); }] as const;
  return (
    <button aria-label={`${words} for ${choiceOf(line).title}`} className={`text-ink ${QUIET_LINK}`} data-hub-line data-hub-stop={isStop ? true : undefined} type="button" onClick={press}>
      {words}
    </button>
  );
}

/**
 * What the last choice on a row did, with its Undo, that it was not saved, or why it cannot be. On a thread's row it names the item, which is
 * not the thread. With `isPlace` it takes the place of a row that left the view, and the keys stop at it.
 */
export function ResultLine({ kept, row, named = false, isPlace = false, className = "" }: { kept: KeptHandle; row: string; named?: boolean; isPlace?: boolean; className?: string }) {
  const line = kept.lines.get(row);
  if (line === undefined) return null;
  const { title } = choiceOf(line);
  return (
    <p className={`flex basis-full flex-wrap items-baseline gap-x-2.5 ${isPlace ? "text-compact" : "text-xs"} text-sub ${className}`}>
      {named ? <span className="font-medium wrap-anywhere text-ink">{title}</span> : null}
      <span className="min-w-0 wrap-anywhere">
        {isPlace ? <><b className="font-medium text-ink">{title}</b> · </> : null}
        {line.kind === "done" ? line.words : <span className="text-rose">{line.words}</span>}
      </span>
      {line.kind === "refused" ? null : <LineButton isStop={isPlace} kept={kept} line={line} row={row} />}
    </p>
  );
}
