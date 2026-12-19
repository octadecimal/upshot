import { useNow, useQuota } from "../data/index.ts";
import { clockTime } from "../ui/index.ts";

/** On a reading that is too old to trust. */
export function StaleTag() {
  return <span className="mr-1.5 rounded border border-amber/45 px-1 font-mono text-2xs font-semibold text-amber uppercase">Stale</span>;
}

/** Says from when the readings are, while the server cannot load newer ones. */
export function OldReadings() {
  const stale = useQuota()?.stale ?? null;
  const now = useNow();
  if (stale === null) return null;
  return <p className="text-sub"><b className="text-amber">Old data:</b> the readings could not be loaded again. They are as of {clockTime(Date.parse(stale.since), now)}.</p>;
}
