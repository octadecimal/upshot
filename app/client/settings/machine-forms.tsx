import { useEffect, useRef, useState } from "react";

import { machineCode, machineConsent, machineConsentVersion, machineLabel, type MachineAnswer, type MachineGrant, type MachinePeer, type MachineSettings } from "../../shared/machines.ts";
import { ConnectionProblem } from "../connection/index.ts";
import { Button, Dialog } from "../ui/index.ts";
import type { MachineRequest } from "./machines.tsx";
import { Outcome, Part } from "./parts.tsx";
import { type Sending, useSending } from "./sending.ts";

const field = "min-h-11 w-full rounded-lg border border-control bg-bg px-3 text-ink";

type Invite = Extract<Parameters<MachineRequest>[0], { action: "invite" | "cancel" }>;
export function MachineCodeCard({ data, request, nameLabel = "This PC’s name", connected }: {
  data: Pick<MachineSettings, "label" | "invitation" | "canHost" | "revision">;
  request: (body: Invite) => Promise<MachineAnswer>;
  nameLabel?: string;
  connected?: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  const sending = useSending();
  const [name, setName] = useState(data.label ?? "");
  const [shown, setShown] = useState<Extract<MachineAnswer, { kind: "invitation" }> | null>(null);
  const [expired, setExpired] = useState(false);
  const invite = data.invitation && data.invitation.expiresAt > now ? data.invitation : null;
  const code = shown?.invitation.id === invite?.id ? shown : null;
  if (shown && code === null) {
    if (shown.invitation.expiresAt <= now) setExpired(true);
    setShown(null);
  }
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => {
      setNow(Date.now());
      setShown(null);
      setExpired(true);
    }, Math.max(0, shown.invitation.expiresAt - Date.now()));
    const clock = window.setInterval(() => { setNow(Date.now()); }, 1000);
    return () => { window.clearTimeout(timer); window.clearInterval(clock); };
  }, [shown]);
  return <div className="grid gap-3 rounded-xl border border-edge bg-bg p-4">
    <p className="text-sub">Share the code privately with the sender. It works once within two minutes.</p>
    {!invite ? <label className="grid max-w-72 gap-1">
      {nameLabel}
      <input className={field} value={name} onChange={event => { setName(event.currentTarget.value); }} maxLength={64} />
    </label> : null}
    {code ? <>
      <output aria-label="One-time machine code" className="block select-all wrap-anywhere font-mono text-mint">{code.code}</output>
      <p className="text-sub">Expires in {String(Math.ceil((code.invitation.expiresAt - now) / 1000))} seconds</p>
    </> : invite ? <p className="text-sub">A code is active. Cancel it to issue another.</p> : null}
    {expired ? <p role="status" className="text-amber">The machine code expired. Generate a new one.</p> : null}
    <div className="flex flex-wrap gap-2">
      {invite ? <Button pending={sending.isBusy} onClick={() => {
        setShown(null);
        void sending.run("cancel", async () => {
          await request({ action: "cancel", invitation: invite.id });
          return "Code cancelled.";
        });
      }}>Cancel machine code</Button> : <Button tone="primary" pending={sending.isBusy} disabled={!data.canHost || !machineLabel.safeParse(name).success}
        onClick={() => {
          void sending.run("invite", async () => {
            setExpired(false);
            const answer = await request({ action: "invite", label: name, revision: data.revision });
            if (answer.kind === "invitation") {
              setNow(Date.now());
              setShown(answer);
            }
            return "Machine code issued.";
          });
        }}>Generate machine code</Button>}
      {code ? <Button onClick={() => { setShown(null); }}>Hide code</Button> : null}
    </div>
    <Outcome sending={sending} {...(connected === undefined ? {} : { connected })} />
  </div>;
}

export function MachinePairCard({ data, request, onPaired }: { data: MachineSettings; request: MachineRequest; onPaired: (identity: string, message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const stagedCode = useRef("");
  const expiry = useRef<number>(undefined);
  const [name, setName] = useState(data.label ?? "");
  const [valid, setValid] = useState(false);
  const [identity, setIdentity] = useState<(Extract<MachineAnswer, { kind: "identity" }> & { revision: string }) | null>(null);
  const [expired, setExpired] = useState(false);
  const sending = useSending();
  const staged = useRef(0);
  const clear = () => {
    staged.current += 1;
    stagedCode.current = "";
    window.clearTimeout(expiry.current);
    expiry.current = undefined;
    if (input.current) input.current.value = "";
    setValid(false);
    setIdentity(null);
  };
  const focusInput = () => { window.requestAnimationFrame(() => { input.current?.focus(); }); };
  const close = () => { clear(); focusInput(); };
  useEffect(() => () => { window.clearTimeout(expiry.current); }, []);
  const pair = () => {
    if (!identity) return;
    const body = { action: "pair", code: stagedCode.current, identity: identity.identity, label: name, revision: identity.revision } as const;
    clear();
    void sending.run("pair", async () => {
      try {
        await request(body);
        onPaired(body.identity, "Machine paired. Choose the projects to share.");
        return "";
      } catch (error) {
        focusInput();
        if (error instanceof ConnectionProblem && (error.reason === "unreachable" || error.reason === "unreadable")) {
          throw new ConnectionProblem("refused", "machine-pairing-unconfirmed",
            "The dashboard did not confirm pairing. Check both PCs before retrying. Enter a fresh code for another attempt.");
        }
        throw error;
      }
    });
  };
  return <Part title="Pair with the receiver" sending={sending}>
    <p className="text-sub">Generate a machine code on the receiver and enter it here.</p>
    <div className="grid max-w-80 gap-3">
      <label className="grid gap-1">This PC’s name<input className={field} value={name} maxLength={64}
        onChange={event => { setName(event.currentTarget.value); }} /></label>
      <label className="grid gap-1">Machine code<input ref={input} className={field} type="password" autoComplete="off"
        autoCapitalize="none" spellCheck={false} maxLength={1024} onChange={event => {
          setExpired(false);
          setValid(machineCode.safeParse(event.currentTarget.value.trim()).success);
          expiry.current ??= window.setTimeout(() => { clear(); setExpired(true); }, 120_000);
        }} /></label>
    </div>
    {expired ? <p role="status" className="text-amber">The code was cleared. Request a fresh one on the receiver.</p> : null}
    <div><Button tone="primary" pending={sending.isBusy} disabled={!machineLabel.safeParse(name).success || !valid}
      onClick={() => {
        stagedCode.current = input.current?.value.trim() ?? "";
        if (input.current) input.current.value = "";
        setValid(false);
        const attempt = ++staged.current;
        void sending.run("inspect", async () => {
          try {
            const info = await request({ action: "inspect-code", code: stagedCode.current });
            if (info.kind === "identity" && attempt === staged.current) setIdentity({ ...info, revision: data.revision });
            return "";
          } catch (error) {
            clear();
            throw error;
          }
        });
      }}>Review pairing</Button></div>
    {identity ? <Dialog title="Confirm machine identities" onClose={close} footer={<>
      <Button onClick={close}>Cancel</Button>
      <Button tone="primary" onClick={pair}>Identities match · Pair</Button>
    </>}>
      <div className="grid gap-2 wrap-anywhere">
        <p>Compare each identity with Settings → Machines on that PC or in the receiver admin page.</p>
        <p className="text-sub">Receiver {identity.origin}</p>
        <code>{identity.identity}</code>
        <p className="text-sub">This PC <bdi>{name}</bdi></p>
        <code>{data.identity}</code>
      </div>
    </Dialog> : null}
  </Part>;
}

type ProjectTarget = { peer: MachinePeer; grant?: never } | { grant: MachineGrant; peer?: never };

export function ProjectApproval({ data, request, disabled, peer, grant, onSaved, saving }: {
  data: MachineSettings; request: MachineRequest; disabled: boolean; onSaved: () => void; saving: Sending;
} & ProjectTarget) {
  const sending = useSending();
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState("");
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const name = peer ? "Share a project" : "Review project approval";
  const chosen = data.projects.find(one => one.id === project);
  const close = () => {
    setOpen(false);
    setProject("");
    setFingerprint(null);
    sending.forget();
  };
  const match = grant === undefined || fingerprint === grant.fingerprint;
  return <>
    <Button disabled={disabled} pending={sending.isBusy} onClick={() => { setOpen(true); }}>{name}</Button>
    {open ? <Dialog title={name} onClose={close} footer={<>
      <Button onClick={close}>Cancel</Button>
      {fingerprint === null ? <Button tone="primary" disabled={!chosen || disabled} pending={sending.isBusy} onClick={() => {
        void sending.run("review", async () => {
          const answer = await request({ action: "inspect-project", project });
          if (answer.kind === "project") setFingerprint(answer.fingerprint);
          return "";
        });
      }}>Review disclosure</Button> : <Button tone="primary" pending={saving.isBusy} disabled={!match || disabled} onClick={() => {
        const choice = { project, fingerprint, revision: data.revision, consentVersion: machineConsentVersion } as const;
        void saving.run("approve", async () => {
          await request(peer ? { action: "offer", receiver: peer.id, ...choice } : { action: "approve", grant: grant.id, ...choice });
          close();
          onSaved();
          return "Project approval saved.";
        });
      }}>{peer ? "Request sharing" : "Approve project"}</Button>}
    </>}>
      <div className="grid gap-3 wrap-anywhere">
        {data.projects.length > 0 ? <label className="grid gap-1">Registered project
          <select value={project} className={field} disabled={sending.isBusy} onChange={event => {
            setProject(event.currentTarget.value);
            setFingerprint(null);
            sending.forget();
          }}>
            <option value="">Choose a project</option>
            {data.projects.map(({ id, name: projectName }) => <option key={id} value={id}>{projectName}</option>)}
          </select>
        </label> : <p>Register a project on this PC before granting access.</p>}
        {fingerprint !== null ? <>
          <p>{machineConsent}</p>
          {peer ? <p>The project starts sharing after <bdi>{peer.label}</bdi> approves it on the receiver.</p> : null}
          <p className="text-sub">This PC’s origin fingerprint <code>{fingerprint}</code></p>
          {!match ? <p role="alert" className="text-amber">The fingerprints differ. Choose the corresponding repository or check the registered origins on both PCs. Sender fingerprint <code>{grant.fingerprint}</code></p> : null}
        </> : null}
        <Outcome sending={sending} />
      </div>
    </Dialog> : null}
  </>;
}
