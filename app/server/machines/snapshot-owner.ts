import { z } from "zod";

import { snapshotOwnerAction } from "../../shared/snapshot-consent.ts";
import { noBody, Problem, route } from "../http/index.ts";
import type { Session } from "../sessions/index.ts";
import type { SnapshotApprovals } from "./snapshot-approvals.ts";
import { SharingConflict, SharingUnavailable } from "./state.ts";

export function snapshotOwnerRoutes(path: `/api/${string}`, approvals: SnapshotApprovals, authorize?: (session: Session) => void, changed?: () => void) {
  function execute<Result>(session: Session, work: () => Result) {
    authorize?.(session);
    try { return work(); }
    catch (error) {
      if (error instanceof SharingConflict) throw new Problem(409, "snapshot-settings-changed", "Snapshot settings changed or the peer is unavailable. Review the latest settings.");
      if (error instanceof SharingUnavailable) throw new Problem(503, "snapshot-settings-unreadable", error.message);
      const message = error instanceof Error && !(error instanceof z.ZodError) && !("code" in error)
        ? error.message : "The snapshot change was refused. Review the current settings.";
      throw new Problem(409, "snapshot-change-refused", message);
    }
  }
  return [
    route({ method: "GET", path, body: noBody, handle: ({ session }) => execute(session, () => approvals.settings()) }),
    route({ method: "POST", path, body: snapshotOwnerAction, handle: ({ body, session }) => execute(session, () => {
      approvals.change(body);
      changed?.();
      return {};
    }) }),
  ];
}
