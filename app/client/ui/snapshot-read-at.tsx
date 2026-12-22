import type { SavedSnapshot } from "../../shared/receiver-workspace.ts";
import { useNow } from "../data/index.ts";
import { clockTime } from "./time.ts";

export function SnapshotReadAt({ row }: { row: SavedSnapshot }) {
  const now = useNow();
  return <p className="text-compact text-sub wrap-anywhere">Last known · <bdi>{row.source}</bdi> · Read {clockTime(row.lastRead, now)}{row.refresh === "unknown" ? " · Refresh unknown" : null}</p>;
}
