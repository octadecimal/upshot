import { useId, useState } from "react";

import {
  narrowerAudience, SNAPSHOT_DISCLOSURE, snapshotDestination, snapshotDisclosures, type SnapshotOwnerAction, type SnapshotOwnerSettings,
} from "../../shared/snapshot-consent.ts";
import { hashSchema } from "../../shared/values.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./overlay.tsx";

type RecordView = SnapshotOwnerSettings["records"][number];
interface Review { action: SnapshotOwnerAction; description: string; viewers?: SnapshotOwnerSettings["eligibleViewers"]; pool?: string }
const labels = {
  pending: "Pending approval", "confirmation-required": "Confirm audience on the source PC", active: "Active",
  incompatible: "Update required", "withdrawal-pending": "Withdrawal pending", off: "Off",
} satisfies Record<RecordView["state"], string>;
const field = "min-h-11 rounded-md border border-control bg-bg px-2 text-ink";

export function SnapshotOwner({ data, disabled, write }: {
  data: SnapshotOwnerSettings; disabled: boolean; write: (body: SnapshotOwnerAction) => Promise<void>;
}) {
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const heading = useId();
  const blocked = disabled || busy;
  const readonly = data.compatibility !== "ready" || blocked;
  const reviewFields = { revision: data.revision, disclosureVersion: SNAPSHOT_DISCLOSURE } as const;
  return <section aria-labelledby={heading} className="grid gap-3 border-t border-edge pt-4">
    <h3 className="font-semibold" id={heading}>Snapshot sharing</h3>
    <p className="text-sub">Each feed starts off. The source offers it, the receiver chooses paired browsers, and the source confirms the audience.
      Removing a browser from an approved audience takes effect without a new manual confirmation. Pairing alone grants no snapshot access.</p>
    {data.destination ? <p className="wrap-anywhere">Destination <bdi>{data.destination.name}</bdi> · <code>{data.destination.origin}</code></p> : null}
    <ul className="grid gap-2">
      {Object.values(snapshotDisclosures).map(feed => <li key={feed.name}>
        <strong>{feed.name}</strong><div className="text-sub">{feed.fields}. {feed.retention}.</div>
      </li>)}
    </ul>
    <p className="text-sub">Withdrawal stops sharing for that permission. An offline peer receives the withdrawal on contact.</p>
    {data.side === "send" ? <>
      {readonly ? <p className="text-sub">{data.compatibility === "incompatible" ? "Update the paired receiver to share snapshots."
        : "Snapshot offers are unavailable until a compatible receiver connects."}</p> : null}
      {data.projects.map(project => <div className="flex flex-wrap items-center gap-2" key={project.grant}>
        <bdi>{project.name}</bdi>
        {(["plans", "questions"] as const).map(feed => <Button key={feed} disabled={readonly || (feed === "plans" && !project.plans)} onClick={() => {
          setReview({ action: { action: "offer-project", ...reviewFields, feed, grant: project.grant },
            description: `Offer ${snapshotDisclosures[feed].name.toLowerCase()} for ${project.name} to ${data.destination?.name ?? "the receiver"}.` });
        }}>{feed === "plans" ? "Offer saved plans" : "Offer open questions"}</Button>)}
      </div>)}
      <QuotaOffer choices={data.quotaChoices ?? []} disabled={readonly} submit={({ pool, window, label }) => {
        setReview({ action: { action: "offer-quota", ...reviewFields, pool, window },
          description: `Offer quota for ${label} to ${data.destination?.name ?? "the receiver"}.` });
      }} />
    </> : <>
      <p className="text-sub">Select eligible browsers by name and identifier. Each quota allowance and window has one approved source.</p>
      <BrowserList viewers={data.eligibleViewers} heading="Eligible browsers" />
      {!data.records.length ? <p className="text-sub">Waiting for a compatible source to offer a feed.</p> : null}
    </>}
    {data.records.filter(row => row.state !== "off").map(row => <article className="grid gap-2 rounded-lg border border-edge p-3 wrap-anywhere" key={row.offer.id}>
      <p><strong>{snapshotDisclosures[row.offer.target.feed].name}</strong> · {labels[row.state]}</p>
      {row.capacity ? <p className="text-sub">The receiver is at capacity. Free a sharing slot to send this snapshot.</p> : null}
      {row.questionOverflow ? <p className="text-sub">{row.questionOverflow === "question-limit"
        ? "This project has more than 32 open questions. No updated copy was sent."
        : "The open questions exceed the 24 KiB snapshot limit. No updated copy was sent."}</p> : null}
      <p className="text-sub">{data.side === "send" ? "Destination" : "Source"} <bdi>{row.peer}</bdi> · <bdi>{row.source}</bdi></p>
      {row.selection ? <BrowserList viewers={row.selection.viewers} heading="Selected audience" /> : null}
      {row.state !== "withdrawal-pending" ? <div><Button tone="danger" disabled={blocked} onClick={() => {
        const effect = data.side === "receive" ? "The receiver clears its snapshot immediately." : "The receiver clears its snapshot when it receives the withdrawal.";
        setReview({ action: { action: "withdraw", id: row.offer.id, revision: data.revision },
          description: `Withdraw ${snapshotDisclosures[row.offer.target.feed].name.toLowerCase()} for ${row.peer}. ${effect}` });
      }}>Withdraw approval</Button></div> : null}
      {row.state === "confirmation-required" && row.selection ? <div><Button disabled={readonly} onClick={() => {
        if (!row.selection) return;
        setReview({ action: { action: "confirm", ...reviewFields, id: row.offer.id, generation: row.selection.scope.generation },
          description: `Confirm ${snapshotDisclosures[row.offer.target.feed].name.toLowerCase()} for the selected browsers at ${row.peer}.`,
          viewers: row.selection.viewers, ...(row.selection.scope.feed === "quota" ? { pool: row.selection.scope.pool } : {}) });
      }}>Confirm audience</Button></div> : null}
      {data.side === "receive" && row.compatibility === "ready" && row.state !== "incompatible" && row.state !== "withdrawal-pending"
        ? <SelectAudience key={data.revision} row={row} data={data} disabled={blocked} review={setReview} /> : null}
    </article>)}
    <p role="status" className="text-sm text-sub">{status}</p>
    {review ? <Dialog title="Review snapshot permission" onClose={() => { setReview(null); }} footer={<>
      <Button onClick={() => { setReview(null); }}>Cancel</Button>
      <Button tone={review.action.action === "withdraw" ? "danger" : "primary"} disabled={blocked || review.action.revision !== data.revision} onClick={() => {
        setReview(null);
        setBusy(true);
        setStatus("Saving snapshot permission…");
        void write(review.action).then(() => { setStatus("Snapshot permission saved."); }, (error: unknown) => {
          setStatus(error instanceof Error ? error.message : "Review the current settings before trying again.");
        }).finally(() => { setBusy(false); });
      }}>{review.action.action === "withdraw" ? "Withdraw permission" : "Save permission"}</Button>
    </>}>
      <p className="wrap-anywhere">{review.description}</p>
      {review.pool ? <p className="wrap-anywhere">Receiver allowance <code>{review.pool}</code></p> : null}
      {review.viewers ? <BrowserList viewers={review.viewers} heading="Selected audience" /> : null}
      {review.action.revision !== data.revision ? <p role="alert">Settings changed. Close this review and start again.</p> : null}
    </Dialog> : null}
  </section>;
}

function BrowserList({ viewers, heading }: { viewers: SnapshotOwnerSettings["eligibleViewers"]; heading: string }) {
  return <div className="text-sub"><p>{heading}</p>{viewers.length ? <ul>
    {viewers.map(viewer => <li key={viewer.id}><bdi>{viewer.name}</bdi> · <code title={viewer.id}>{viewer.id.slice(0, 12)}</code></li>)}
  </ul> : <p>No paired browsers available.</p>}</div>;
}

type QuotaChoice = NonNullable<SnapshotOwnerSettings["quotaChoices"]>[number];
function QuotaOffer({ choices, disabled, submit }: { choices: QuotaChoice[]; disabled: boolean; submit: (choice: QuotaChoice) => void }) {
  const [pool, setPool] = useState("");
  const choice = choices.find(row => row.pool === pool);
  return <form className="grid max-w-lg gap-2" onSubmit={event => { event.preventDefault(); if (choice && !disabled) submit(choice); }}>
    <label className="grid gap-1">Source quota window<select className={field} disabled={disabled || !choices.length} value={choice?.pool ?? ""}
      onChange={event => { setPool(event.currentTarget.value); }}>
      <option value="">Choose a window</option>
      {choices.map(row => <option key={row.pool} value={row.pool}>{row.label}</option>)}
    </select></label>
    {!choices.length ? <p className="text-sub">Quota offers require an enabled reader with an observed window.</p> : null}
    <div><Button type="submit" disabled={disabled || !choice}>Offer quota window</Button></div>
  </form>;
}

function SelectAudience({ row, data, disabled, review }: { row: RecordView; data: SnapshotOwnerSettings; disabled: boolean; review: (value: Review) => void }) {
  const selected = row.selection?.scope;
  const target = row.offer.target;
  const allowancesId = useId();
  const allowances = target.feed === "quota" ? data.records.flatMap(other => {
    const scope = other.selection?.scope;
    return scope?.feed === "quota" && scope.window === target.window ? [{ id: scope.pool, source: other.peer }] : [];
  }) : [];
  const [ids, setIds] = useState(() => row.selection?.viewers.map(viewer => viewer.id) ?? []);
  const [pool, setPool] = useState(() => selected?.feed === "quota" ? selected.pool : target.feed === "quota" ? target.pool : "");
  const viewers = data.eligibleViewers.filter(viewer => ids.includes(viewer.id));
  const previousViewers = row.selection?.viewers.map(viewer => viewer.id) ?? [];
  const nextViewers = viewers.map(viewer => viewer.id);
  const sameDestination = target.feed !== "quota" || (selected?.feed === "quota" && selected.pool === pool);
  const unchanged = sameDestination && previousViewers.length === nextViewers.length && nextViewers.every(id => previousViewers.includes(id));
  const valid = !unchanged && viewers.length > 0 && (target.feed !== "quota" || hashSchema.safeParse(pool).success);
  return <form className="grid gap-2" onSubmit={event => {
    event.preventDefault();
    if (!valid || disabled) return;
    const destination = snapshotDestination(target.feed === "quota" ? { ...target, pool } : target);
    const previous = data.records.find(other => other.selection && snapshotDestination(other.selection.scope) === destination);
    const narrowing = row.state === "active" && sameDestination && narrowerAudience(previousViewers, nextViewers);
    const confirmation = narrowing ? "The remaining browsers keep their approval." : "The source owner must confirm the new selection.";
    review({ action: { action: "select", id: row.offer.id, revision: data.revision, disclosureVersion: SNAPSHOT_DISCLOSURE,
      viewers: nextViewers, previous: previous?.selection?.scope.generation ?? null, ...(target.feed === "quota" ? { pool } : {}) },
    description: `Select ${row.peer} for these browsers. ${confirmation}${previous && previous !== row ? " The previous source and its reading will be removed." : ""}`,
    viewers, ...(target.feed === "quota" ? { pool } : {}) });
  }}>
    {target.feed === "quota" ? <label className="grid max-w-lg gap-1">Receiver allowance ID<input className={field} maxLength={64}
      list={allowancesId} disabled={disabled} value={pool} onChange={event => { setPool(event.currentTarget.value.trim()); }} />
      <datalist id={allowancesId}>{allowances.map(allowance => <option key={allowance.id} value={allowance.id}>{allowance.source}</option>)}</datalist>
    </label> : null}
    <fieldset disabled={disabled} className="grid gap-1">
      <legend className="font-semibold">Choose browsers</legend>
      {data.eligibleViewers.map(viewer => <label className="flex min-h-11 items-center gap-2" key={viewer.id}>
        <input type="checkbox" checked={ids.includes(viewer.id)} onChange={event => {
          setIds(event.currentTarget.checked ? [...ids, viewer.id] : ids.filter(id => id !== viewer.id));
        }} /><bdi>{viewer.name}</bdi> <code title={viewer.id}>{viewer.id.slice(0, 12)}</code>
      </label>)}
    </fieldset>
    <div><Button type="submit" disabled={!valid || disabled}>Review selection</Button></div>
  </form>;
}
