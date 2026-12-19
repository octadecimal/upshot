import type { QuotaPool } from "../../shared/quota.ts";
import { useNow, useQuota } from "../data/index.ts";
import { Meter, ProviderMark, providerName } from "../ui/index.ts";
import { OldReadings, StaleTag } from "./notes.tsx";
import { amount, fullPoolName, isShare, limitOf, quotaByProvider } from "./pools.ts";
import { ReaderNote } from "./reader.tsx";
import { bindingNote } from "./words.ts";

/** So many pools have room for a meter beside each number. With more of them, and on a narrower page, the meters go below the numbers. */
const MOST_SIDE_BY_SIDE = 3;

/** The desktop's bar: what is left of each pool, at the limit that binds. Each provider's mark is there once. */
export function CapacityMeters() {
  const quota = useQuota();
  const providers = (quota === null ? [] : quotaByProvider(quota.data)).filter(({ pools }) => pools.length > 0);
  const isTight = providers.flatMap(({ pools }) => pools).length > MOST_SIDE_BY_SIDE;
  if (providers.length === 0) return <span className="text-dim">No quota readings</span>;
  return (
    <>
      <span className="sr-only">Capacity left:</span>
      {providers.map(({ provider, pools }, index) => (
        <span key={provider} className={`inline-flex items-center gap-1.5 compact:gap-1 ${index === 0 ? "" : "border-l border-edge pl-2 compact:pl-1.5"}`}>
          <span aria-hidden="true" className="inline-flex"><ProviderMark provider={provider} /></span>
          {pools.map((pool) => <PoolMeter key={pool.id} isTight={isTight} pool={pool} />)}
        </span>
      ))}
    </>
  );
}

function PoolMeter({ pool, isTight }: { pool: QuotaPool; isTight: boolean }) {
  const { state, left, window } = limitOf(pool);
  const isCertain = state === "available" || state === "empty";
  const text = left === null ? "–" : amount(left, window);
  return (
    <span className={`inline-flex gap-1.25 ${isTight ? "flex-col-reverse gap-y-0.75" : "items-center compact:flex-col-reverse compact:items-stretch compact:gap-y-0.75"}`}>
      <span className="sr-only">{`${fullPoolName(pool, providerName(pool.provider))} ${left === null ? "not known" : `${text}${isCertain ? "" : " at its last reading"}`};`}</span>
      {window === null || isShare(window) ? <span aria-hidden="true"><Meter className={isTight ? "w-full" : "w-8.5 compact:w-full compact:min-w-5"} isStale={!isCertain} label="" left={left} /></span> : null}
      <b aria-hidden="true" className={`font-mono text-xs font-semibold ${isTight ? "text-center leading-none" : "compact:text-center compact:leading-none"} ${state === "empty" ? "text-rose" : "text-ink"}`}>{text}{isCertain || left === null ? "" : "?"}</b>
    </span>
  );
}

/** What the desktop's bar opens below its meters: each pool with its limit that binds, and each provider without a reading. */
export function CapacityPanel() {
  const quota = useQuota();
  const providers = quota === null ? [] : quotaByProvider(quota.data);
  if (providers.length === 0) return <p>{quota === null ? "Quota has not arrived yet." : "No limit was read yet."}</p>;
  return (
    <>
      <OldReadings />
      {providers.map(({ provider, pools, reader }) => (
        <section key={provider} aria-label={providerName(provider)} className="flex flex-col gap-1.5">
          {pools.map((pool) => <PanelPool key={pool.id} pool={pool} />)}
          {reader === null ? null : <div className="rounded-lg border border-edge bg-panel px-2 py-1.75 empty:hidden"><ReaderNote hasPools={pools.length > 0} reader={reader} /></div>}
        </section>
      ))}
    </>
  );
}

function PanelPool({ pool }: { pool: QuotaPool }) {
  const now = useNow();
  const { state, left, window } = limitOf(pool);
  const name = providerName(pool.provider);
  return (
    <div className="grid grid-cols-[1fr_5rem_auto] items-center gap-x-2.5 gap-y-1 rounded-lg border border-edge bg-panel px-2 py-1.75">
      <span className="flex min-w-0 items-center gap-1.5 text-ink"><ProviderMark provider={pool.provider} /><span className="min-w-0">{fullPoolName(pool, name, " · ")}</span></span>
      {window === null || isShare(window) ? <Meter className="w-full" isStale={state === "stale" || state === "missing"} label={fullPoolName(pool, name)} left={left} /> : <span />}
      <b className={`min-w-7.5 text-right font-mono text-2xs font-semibold ${state === "empty" ? "text-rose" : "text-ink"}`}>{left === null ? "–" : amount(left, window)}</b>
      <p className="col-span-full text-2xs text-dim">{window?.stale === true ? <StaleTag /> : null}{bindingNote(pool, now)}</p>
    </div>
  );
}
