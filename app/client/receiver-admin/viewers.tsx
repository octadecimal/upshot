import { useEffect, useState } from "react";
import type { z } from "zod";

import type { ReceiverViewerAction, receiverViewerResult, receiverViewers } from "../../shared/receiver-admin.ts";
import { Button } from "../ui/index.ts";
import type { Confirm } from "./machines.tsx";

interface Props {
  data: z.infer<typeof receiverViewers>;
  request: (body: ReceiverViewerAction) => Promise<z.infer<typeof receiverViewerResult>>;
  busy: boolean;
  shown: boolean;
  confirm: (choice: Confirm) => void;
  onOutcome: (outcome: { kind: "success" | "error"; text: string }) => void;
}

export function Viewers({ data, busy, shown, request, confirm, onOutcome }: Props) {
  return <section className="grid max-w-[51.25rem] gap-3 border-t border-edge pt-4" aria-labelledby="receiver-viewers">
    <h2 id="receiver-viewers" tabIndex={-1} className="text-xl font-semibold">Paired viewers</h2>
    <p className="text-sub">Viewers can see the combined activity and available plan summaries. Pair each browser on the private viewer address.</p>
    {data.address ? <p className="wrap-anywhere text-mint">{data.address}</p> : <p className="text-amber">Private viewer access is unavailable.</p>}
    {shown ? <ViewerCode {...{ data, busy, request, onOutcome }} /> : null}
    {data.viewers.length ? <ul aria-label="Paired browsers" className="grid gap-3">{data.viewers.map(viewer =>
      <li key={viewer.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge p-3">
        <div className="min-w-0 wrap-anywhere"><p className="font-semibold"><bdi>{viewer.name}</bdi></p>
          <p className="text-sub">{viewer.seenAt ? "Last seen " + new Date(viewer.seenAt).toLocaleString() : "No recorded contact"}</p></div>
        <Button tone="danger" disabled={busy} onClick={() => {
          confirm({ title: `Remove viewer ${viewer.name}`, label: "Remove viewer", danger: true,
            body: <p>This browser loses access immediately and needs a fresh viewer code. Sender grants and plan sources stay active.</p>,
            work: async () => {
              await request({ action: "viewer-revoke", id: viewer.id });
              return "Viewer removed.";
            } });
        }}>Remove viewer</Button>
      </li>)}</ul> : <p className="text-sub">No browsers are paired.</p>}
  </section>;
}

function ViewerCode({ data, busy, request, onOutcome }: Pick<Props, "data" | "busy" | "request" | "onOutcome">) {
  const [issued, setIssued] = useState<{ code: string; revision: number; expiresAt: number } | null>(null);
  const visible = issued?.revision === data.revision;
  useEffect(() => {
    if (!issued) return;
    const timer = window.setTimeout(() => { setIssued(null); }, Math.max(0, issued.expiresAt - Date.now()));
    return () => { window.clearTimeout(timer); };
  }, [issued]);
  return <div className="grid justify-items-start gap-2">
    {visible ? <output aria-label="One-time viewer code" className="select-all font-mono text-xl text-mint">{issued.code}</output> : null}
    {data.expiresAt ? <p className="text-sub">{visible ? "This code works once within two minutes." : "A viewer code is active."}</p> : null}
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || (!data.address && data.expiresAt === null)} onClick={() => {
        const action = data.expiresAt === null ? "viewer-code" : "viewer-cancel";
        setIssued(null);
        void request({ action, revision: data.revision }).then(result => {
          if (result.code && result.revision !== undefined && result.expiresAt !== undefined) {
            setIssued({ code: result.code, revision: result.revision, expiresAt: result.expiresAt });
          }
          onOutcome({ kind: "success", text: action === "viewer-code" ? "Viewer code issued." : "Viewer code cancelled." });
        }).catch(() => { onOutcome({ kind: "error", text: "The receiver did not confirm the code change. Review its current status." }); });
      }}>{data.expiresAt === null ? "Generate viewer code" : "Cancel viewer code"}</Button>
      {visible ? <Button onClick={() => { setIssued(null); }}>Hide viewer code</Button> : null}
    </div>
  </div>;
}
