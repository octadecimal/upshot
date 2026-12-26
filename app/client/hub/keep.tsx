import { useState } from "react";

import type { HubActivityItem } from "../../shared/hub.ts";
import { Button, Dialog } from "../ui/index.ts";
import { shownZone } from "../zone/index.ts";
import { archiveChoice, ArchivedChip, BringBack } from "./archive.tsx";
import { CHOICE_WORDS, type KeptHandle, neighbourStop } from "./keep-model.ts";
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

/** One task or session that names no plan or slice of the commit. It suggests none. */
export function ActivityRow({ item, kept }: { item: HubActivityItem; kept: KeptHandle }) {
  const row = workRow(item.id);
  return (
    <li className="relative rounded-xl transition-colors hover:bg-hover" data-activity={item.id} data-hub-row={row}>
      <span aria-hidden="true" className={MARK_PLACE}>
        <i className="block h-1 w-2.75 rounded-xs bg-dim ring-[3px] ring-bg" />
      </span>
      <div className={FACE}>
        <span className={`${TAG} text-sub`}>Recent activity</span>
        {/* It opens nothing, and `J` and `K` can still stop at it. */}
        <span className="min-w-0 rounded text-sm font-medium break-words text-ink" data-hub-stop tabIndex={-1}>{item.title}</span>
        <span className={CHIP}>{item.role}</span>
        <span className="ml-auto min-w-0 text-xs break-words text-sub">
          {item.notFound === null ? "No plan recorded" : <>Plan not found: <span className="font-mono">{item.notFound}</span></>}
          <button aria-label={`Keep ${item.title} as a one-off`} className={`ml-3 text-ink ${QUIET_LINK}`} type="button" onClick={() => { keep(kept, item, row); }}>Keep</button>
        </span>
        <ResultLine kept={kept} row={row} />
      </div>
      <RowMenu choices={[{ id: `keep:${item.id}`, label: "Keep as one-off", choose: () => { keep(kept, item, row); } }]} name={item.title} />
    </li>
  );
}

/** Work that the person kept. It links to T3 Code when its record has the address, and otherwise links nowhere. */
export function OneOffRow({ oneOff, kept, byArea }: { oneOff: OneOff; kept: KeptHandle; byArea: boolean }) {
  const { item, held: [activity] } = oneOff;
  const row = workRow(item.id);
  const what = { item: item.id };
  const isArchived = kept.archived.has(row);
  return (
    <li className="relative rounded-xl transition-colors hover:bg-hover" data-hub-row={row} data-oneoff={item.id}>
      <span aria-hidden="true" className={MARK_PLACE}>
        <span className="rounded-sm bg-bg p-[3px]"><OneOffMark byArea={byArea} /></span>
      </span>
      <div className={FACE}>
        <span className={`${TAG} ${byArea ? "text-sub" : "text-silver"}`}>One-off</span>
        <span className="min-w-0 rounded text-sm font-medium break-words text-ink" data-hub-stop tabIndex={-1}>{item.title}</span>
        <span className={CHIP}>{item.type}</span>
        {isArchived ? <ArchivedChip /> : null}
        <span className="ml-auto min-w-0 text-xs break-words text-sub">
          {isArchived ? null : activity === undefined || activity.notFound === null ? "No plan" : <>Plan not found: <span className="font-mono">{activity.notFound}</span></>}
          {item.link === null ? null : (
            <a aria-label={`Open in T3 Code: ${item.title}`} className={`ml-3 text-ink ${QUIET_LINK}`} href={item.link} rel="noreferrer" target="_blank">
              Open in T3 Code <span aria-hidden="true">↗</span>
            </a>
          )}
          {isArchived ? <BringBack className="ml-3" kept={kept} title={item.title} what={what} /> : null}
        </span>
        <ResultLine kept={kept} row={row} />
      </div>
      {isArchived ? null : <OneOffMenu after={[archiveChoice(kept, what, item.title)]} kept={kept} name={item.title} oneOffs={[oneOff]} row={row} />}
    </li>
  );
}

/** The menu of a thread's row that stands for activity or for one-offs. It keeps the activity, not the thread. */
export function ThreadMenu({ thread, name, work, kept }: { thread: string; name: string; work: ThreadWork; kept: KeptHandle }) {
  const row = threadRow(thread);
  const several = work.activity.length + work.oneOffs.length > 1;
  const hints = !several ? [] : menuHints([
    ...work.activity.map(({ title, role, startedAt }) => ({ title, type: role, startedAt })),
    ...work.oneOffs.map(({ item }) => item),
  ], shownZone());
  const keeps = work.activity.map((item, index): RowChoice => (
    { id: `keep:${item.id}`, label: "Keep as one-off", hint: hints[index], choose: () => { keep(kept, item, row); } }));
  return <OneOffMenu before={keeps} hints={hints.slice(keeps.length)} kept={kept} name={name} oneOffs={work.oneOffs} row={row} />;
}

/**
 * A one-off goes back to recent activity while its session record exists. After that it can be removed, which asks first.
 * Both delete only the Hub's record of it. Where some session record could not be read, it cannot be removed.
 */
function OneOffMenu({ before = [], after = [], oneOffs, name, row, kept, hints = [] }: {
  before?: readonly RowChoice[];
  after?: readonly RowChoice[];
  oneOffs: readonly OneOff[];
  name: string;
  row: string;
  kept: KeptHandle;
  hints?: readonly string[];
}) {
  const [removing, setRemoving] = useState<OneOff["item"] | null>(null);
  const choices = oneOffs.flatMap(({ item, held: [activity] }, index): RowChoice[] => {
    const hint = hints[index];
    if (activity !== undefined) {
      return [{
        id: `back:${item.id}`, label: "Back to recent activity", hint,
        choose: () => { kept.choose({ action: "forget", id: item.id, from: activity.id, title: item.title, row, words: CHOICE_WORDS.back }); },
      }];
    }
    return kept.canRemove ? [{ id: `remove:${item.id}`, label: "Remove\u2026", hint, choose: () => { setRemoving(item); } }] : [];
  });
  return (
    <>
      <RowMenu choices={[...before, ...choices, ...after]} name={name} />
      {removing === null || !kept.canRemove ? null : (
        <Dialog
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => { setRemoving(null); }}>Cancel</Button>
              <Button
                tone="danger"
                onClick={() => {
                  setRemoving(null);
                  kept.choose({ action: "forget", id: removing.id, isRemoval: true, title: removing.title, row, next: neighbourStop(row) });
                }}
              >
                Remove
              </Button>
            </div>
          )}
          title="Remove this one-off?"
          onClose={() => { setRemoving(null); }}
        >
          <p className="font-medium wrap-anywhere">{removing.title}</p>
          <p className="mt-2 text-sub">This deletes only the Hub&apos;s record of it. With no session record, it then leaves the Hub for good. Nothing in T3 Code changes.</p>
        </Dialog>
      )}
    </>
  );
}

/**
 * What the last choice on a row did, with its Undo, or that it was not saved. On a thread's row it names the item, which is
 * not the thread. With `isPlace` it takes the place of a row that left the view, and the keys stop at it.
 */
export function ResultLine({ kept, row, named = false, isPlace = false, className = "" }: { kept: KeptHandle; row: string; named?: boolean; isPlace?: boolean; className?: string }) {
  const line = kept.lines.get(row);
  if (line === undefined) return null;
  const { title } = line.kind === "done" ? line.undo : line.retry;
  const stop = { "data-hub-line": true, "data-hub-stop": isPlace ? true : undefined };
  return (
    <p className={`flex basis-full flex-wrap items-baseline gap-x-2.5 ${isPlace ? "text-compact" : "text-xs"} text-sub ${className}`}>
      {named ? <span className="font-medium wrap-anywhere text-ink">{title}</span> : null}
      {line.kind === "done" ? (
        <>
          <span className="min-w-0 wrap-anywhere">{isPlace ? <><b className="font-medium text-ink">{title}</b> · </> : null}{line.words}</span>
          <button {...stop} aria-label={`Undo for ${title}`} className={`text-ink ${QUIET_LINK}`} type="button" onClick={() => { kept.undo(row); }}>Undo</button>
        </>
      ) : (
        <>
          <span className="min-w-0 wrap-anywhere">{isPlace ? <><b className="font-medium text-ink">{title}</b> · </> : null}<span className="text-rose">{line.words}</span></span>
          <button {...stop} aria-label={`Try again for ${title}`} className={`text-ink ${QUIET_LINK}`} type="button" onClick={() => { kept.choose(line.retry); }}>Try again</button>
        </>
      )}
    </p>
  );
}
