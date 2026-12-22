import { Link } from "react-router";

import { snapshotViewKey } from "../../shared/receiver-workspace.ts";
import { useNow, useReceiverWorkspace } from "../data/index.ts";
import { linkTo } from "../frame/index.ts";
import { clockTime, Meter, Popover, ProviderMark, providerName, SnapshotReadAt } from "../ui/index.ts";

/** Shared readings are bounded by the receiver's existing viewer permissions and expiry. */
export function ReceiverCapacity({ project }: { project: string | null }) {
  const workspace = useReceiverWorkspace();
  const now = useNow();
  const rows = workspace?.snapshots.filter(row => row.kind === "quota") ?? [];
  const providers = [...new Set(rows.map(row => row.reading.provider))];
  return <Popover label="Capacity" buttonClass="inline-flex min-h-7.5 items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-xs text-sub hover:bg-hover aria-expanded:bg-hover"
    button={providers.length === 0 ? <span>Quota <b>–</b><span className="sr-only"> · No shared quota readings</span></span> : <>
      <span className="sr-only">Shared capacity left:</span>
      {providers.map(provider => {
        const readings = rows.filter(row => row.reading.provider === provider);
        const fresh = readings.filter(row => row.refresh === "ok");
        const reading = (fresh.length ? fresh : readings).toSorted((a, b) => a.reading.remainingPercent - b.reading.remainingPercent)[0];
        if (reading === undefined) return null;
        const percent = reading.reading.remainingPercent;
        const stale = reading.refresh === "unknown";
        return <span key={provider} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="inline-flex"><ProviderMark provider={provider} /></span>
          <span aria-hidden="true" className="grid gap-0.5">
            <b className="font-mono leading-none">{percent}%{stale ? "?" : ""}</b>
            <Meter className="w-full" isStale={stale} label="" left={percent} />
          </span>
          <span className="sr-only">{providerName(provider)} {percent}%{stale ? " at its last reading" : ""}.</span>
        </span>;
      })}
    </>}>
    <h2 className="label">Shared capacity left</h2>
    {rows.length === 0 ? <p>{workspace?.availability.quota === "off" ? "Quota sharing is off for this viewer." : "No permitted, unexpired quota reading is available."}</p> : null}
    {rows.map(row => <div key={snapshotViewKey(row)} className="rounded-lg border border-edge bg-panel px-2 py-1.5">
      <p className="flex items-center gap-1.5 text-ink"><ProviderMark provider={row.reading.provider} />{providerName(row.reading.provider)} · {row.window}
        <b className="ml-auto font-mono">{row.reading.remainingPercent}%</b></p>
      <SnapshotReadAt row={row} />
      <p>{row.reading.resetAt === null ? "Reset unknown" : `Resets ${clockTime(row.reading.resetAt, now)}`}</p>
    </div>)}
    <Link className="rounded-lg px-2 py-1.5 hover:bg-hover hover:text-ink" to={linkTo("/quota", { project })}>Open Quota</Link>
  </Popover>;
}
