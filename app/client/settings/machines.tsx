import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";

import { type MachineAction, machineAnswer, type MachineAnswer, type MachineGrant, type MachinePeer, type MachineSettings, machineSettings, machineSettingsPath } from "../../shared/machines.ts";
import { DETAIL_SETTINGS_PATH, detailSettings } from "../../shared/plan-detail.ts";
import { SUMMARY_CONSENT, summaryDisclosure } from "../../shared/plan-summary.ts";
import { sourceConsentPath, snapshotOwnerSettings } from "../../shared/snapshot-consent.ts";
import { HISTORY_SETTINGS_PATH, historySettings } from "../../shared/timeline-history.ts";
import { ask } from "../connection/index.ts";
import { useAnswer, useIsConnected, useNow } from "../data/index.ts";
import { Answered, linkTo } from "../frame/index.ts";
import { Button, clockTime, Notice, SnapshotOwner } from "../ui/index.ts";
import { z } from "zod";
import { MachineCodeCard, MachinePairCard, ProjectApproval } from "./machine-forms.tsx";
import { AskedFirst, Part, Switch } from "./parts.tsx";
import { useSending, type Sending } from "./sending.ts";

const modes = {
  standalone: "Standalone",
  host: "Host on this desktop",
  send: "Send to a receiver",
} satisfies Record<MachineSettings["mode"], string>;
const health = {
  "first-contact": "First contact pending", "since-restart": "Awaiting contact since restart", connected: "Connected", retrying: "Retrying connection", offline: "Offline",
  "lost-trust": "Lost trust", "update-required": "Update required", revoked: "Removed",
} satisfies Record<MachinePeer["health"], string>;
export const grants = {
  "awaiting-contact": "Waiting to send the request",
  "approve-here": "Approve on this PC",
  "receiver-approval": "Waiting for approval on the receiver",
  approved: "Approved on both machines",
  "renew-approval": "Renew project approval",
  "project-unavailable": "Project unavailable",
  "update-required": "Update required",
  revoked: "Removed",
} satisfies Record<MachineGrant["state"], string>;
export const activity = {
  "awaiting-report": "Waiting for a fresh activity report", idle: "Idle", active: "Activity reported",
  "read-incomplete": "Activity read incomplete",
} satisfies Record<MachineGrant["activity"], string>;
const devices = linkTo("/settings", { section: "devices" });

export type MachineRequest = (body: MachineAction) => Promise<MachineAnswer>;

export function MachinesSettings() {
  const answer = useAnswer(machineSettingsPath, machineSettings, 0);
  const { reload } = answer;
  const connected = useIsConnected();
  const sending = useSending();
  const writing = useRef(false);
  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => { if (!writing.current && !document.hidden) void reload(); }, 5_000);
    return () => { window.clearInterval(timer); };
  }, [connected, reload]);
  const request: MachineRequest = async body => {
    writing.current = true;
    try { return await ask("POST", machineSettingsPath, machineAnswer, body); }
    finally {
      try { await reload(); }
      finally { writing.current = false; }
    }
  };
  if (answer.problem?.code === "machine-sharing-unreadable") {
    return <Notice icon="warning" title="Machine sharing needs attention">{answer.problem.message}</Notice>;
  }
  return <>
    <Answered answer={answer} title="Machine sharing">
      {data => <MachineSettingsForm data={data} disabled={!connected || answer.problem !== null} request={request} sending={sending} />}
    </Answered>
    <SourceSnapshots connected={connected} />
  </>;
}

function SourceSnapshots({ connected }: { connected: boolean }) {
  const answer = useAnswer(sourceConsentPath, snapshotOwnerSettings, 0);
  const { reload } = answer;
  useEffect(() => {
    if (!connected) return;
    const refresh = window.setInterval(() => { if (!document.hidden) void reload(); }, 5_000);
    return () => { window.clearInterval(refresh); };
  }, [connected, reload]);
  return <Answered answer={answer} title="Snapshot sharing">
    {data => <SnapshotOwner data={data} disabled={!connected || answer.problem !== null} write={async body => {
      try { await ask("POST", sourceConsentPath, z.strictObject({}), body); }
      finally { await reload(); }
    }} />}
  </Answered>;
}

function MachineSettingsForm({ data, request, sending, disabled }: {
  data: MachineSettings; request: MachineRequest; sending: Sending; disabled: boolean;
}) {
  const [visible, setVisible] = useState(() => !document.hidden);
  const [pairingStatus, setPairingStatus] = useState<{ identity: string; message: string } | null>(null);
  const [focus, setFocus] = useState<{ section: "host" | "mode" | "receiver" } | null>(null);
  const modeHeading = useRef<HTMLHeadingElement>(null);
  const hostHeading = useRef<HTMLHeadingElement>(null);
  const receiverHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (!focus) return;
    // The peer card and its modal may unmount during the same commit as the refreshed settings.
    const target = focus.section === "host" ? hostHeading.current
      : focus.section === "receiver" ? receiverHeading.current : modeHeading.current;
    (target ?? modeHeading.current)?.focus();
  }, [focus]);
  const focusHost = () => { setFocus({ section: "host" }); };
  const focusReceiver = () => { setFocus({ section: "receiver" }); };
  const receiverRemoved = () => { setPairingStatus(null); setFocus({ section: "mode" }); };
  useEffect(() => {
    const visibility = () => { flushSync(() => { setVisible(!document.hidden); }); };
    const leaving = () => { flushSync(() => { setVisible(false); }); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("pageshow", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("pageshow", visibility);
    };
  }, []);
  const busy = disabled || sending.isBusy;
  return <>
    <Part title="Sharing mode" sending={sending} headingRef={modeHeading}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Sharing mode">
        {Object.entries(modes).map(([id, label]) => {
          const mode = id === "host" || id === "send" ? id : "standalone";
          return <Button key={id} aria-pressed={data.mode === mode} tone={data.mode === mode ? "primary" : "secondary"}
            disabled={busy} onClick={() => {
              if (data.mode === mode) return;
              setPairingStatus(null);
              void sending.run("mode", async () => {
                await request({ action: "mode", mode, revision: data.revision });
                return "Sharing mode saved.";
              });
            }}>{label}</Button>;
        })}
      </div>
      <p className="text-sub">This PC’s identity {data.label ? <bdi> · {data.label}</bdi> : null}</p>
      <code className="wrap-anywhere text-xs">{data.identity}</code>
      {data.otherPendingRemovals ? <p className="text-sub">Other removals are saved locally and will be sent on contact.</p> : null}
      {data.demo ? <p className="text-sub">Demo codes use a sample address. Pairing requires two local installations.</p> : null}
      <p role="status" className="text-sm text-mint">{pairingStatus?.identity === data.receiver?.id && data.receiver?.health !== "revoked"
        ? pairingStatus?.message : null}</p>
      <details className="text-sub">
        <summary className="cursor-pointer font-semibold text-ink">Switch hosts or return to the old host</summary>
        <ol className="list-decimal space-y-1 pl-5">
          <li>On each sender, remove its current receiver. Offline removals stay pending on that PC until contact.</li>
          <li>Choose desktop hosting or a private VPS. Pair with the new receiver, compare identities and approve each project again. A desktop uses its own checkout.</li>
          <li>Pair browsers separately on the new host. Remove their old access in Devices or in the VPS admin page when the previous host is reachable.</li>
          <li>To switch back, repeat these steps with fresh codes and approvals.</li>
        </ol>
      </details>
    </Part>
    {data.mode === "host" ? <>
      <Part title="Pair a computer">
        <p className="text-sub">Hosting uses private phone access. Set it up under <Link className="text-mint underline" to={devices}>Devices</Link>.</p>
        {visible && !disabled ? <MachineCodeCard data={data} request={request} /> : null}
      </Part>
      <Part title="Paired computers" headingRef={hostHeading}>
        {data.peers.length === 0 ? <p className="text-sub">No computers are paired.</p> : data.peers.map(peer =>
          <PeerCard key={peer.id + data.revision} {...{ peer, data, request, sending, disabled: busy }} focusPeers={focusHost} />)}
      </Part>
    </> : null}
    {data.mode === "send" && (!data.receiver || data.receiver.health === "revoked") && visible && !disabled
      ? <MachinePairCard data={data} request={request} onPaired={(identity, message) => { setPairingStatus({ identity, message }); focusReceiver(); }} /> : null}
    {data.receiver ? <Part title="Receiver" headingRef={receiverHeading}>
      <PeerCard key={data.receiver.id + data.revision} peer={data.receiver} {...{ data, request, sending, disabled: busy }}
        focusPeers={focusReceiver} onRemoved={receiverRemoved} />
      {data.receiver.health !== "revoked" && data.receiver.grants.some(grant => grant.state !== "revoked")
        ? <>
          <SenderDetails grants={data.receiver.grants} disabled={disabled} />
          <SenderHistory grants={data.receiver.grants} disabled={disabled} />
        </> : null}
    </Part> : null}
  </>;
}

function SenderDetails({ grants, disabled }: { grants: MachineGrant[]; disabled: boolean }) {
  const answer = useAnswer(DETAIL_SETTINGS_PATH, detailSettings, 0);
  const { reload } = answer;
  const sending = useSending();
  useEffect(() => {
    if (disabled || sending.isBusy) return;
    const timer = window.setInterval(() => { if (!document.hidden) void reload(); }, 5_000);
    return () => { window.clearInterval(timer); };
  }, [disabled, reload, sending.isBusy]);
  return <Answered answer={answer} title="Plan details">
    {data => data.projects.length ? <Part title="Plan details" sending={sending}>
      <p className="text-sub">When this PC is the selected plan source, all paired viewers can read titles, outcomes,
        dependencies, readiness, gate presence and merge policies for one minute. Excerpts may reveal sensitive information.
        Approved saved-plan viewers can see the last copy for up to 72 hours. Turning this off keeps summaries and
        withdraws details on contact. Offline copies expire at their original deadlines.</p>
      <p className="text-sub">This also shares linked GitHub pull requests and checks. The receiver can refresh
        while this PC sleeps. Paired viewers at publication can see the repository, number, job names and results
        until access ends or 24 hours pass without confirmation that the request is open.</p>
      {data.projects.map(({ grant, enabled, status }) => {
        const project = grants.find(one => one.id === grant);
        if (!project) return null;
        const name = project.project ?? "Shared project";
        return <div key={grant} className="flex flex-wrap items-center gap-2">
          <bdi>{name}</bdi>
          <Switch label={`Share plan details for ${name}`} isOn={enabled}
            pending={sending.outcome.kind === "busy" && sending.outcome.what === grant}
            disabled={disabled || sending.isBusy || answer.problem !== null} onChange={next => {
              void sending.run(grant, async () => {
                try { await ask("POST", DETAIL_SETTINGS_PATH, z.strictObject({}), { grant, enabled: next, revision: data.revision }); }
                finally { await reload(); }
                return next ? "Plan details enabled for approved sharing." : "Plan details turned off on this PC.";
              });
            }} />
          <span className="text-sub">{!enabled && status === "incompatible" ? "Off locally · no compatible receiver connected"
            : !enabled && status !== "off" ? "Off locally · withdrawal pending"
            : !project.summary?.allowed ? "Plan summaries off" : detailStatus[status]}</span>
        </div>;
      })}
    </Part> : null}
  </Answered>;
}

const detailStatus = {
  waiting: "Waiting for plan source selection", off: "Off", pending: "Withdrawal pending",
  current: "Last refresh sent", delayed: "Refresh delayed", failed: "Read failed", capacity: "Receiver at capacity",
  "too-large": "Plan details exceed the size limit", incompatible: "Waiting for a compatible receiver",
};

function SenderHistory({ grants, disabled }: { grants: MachineGrant[]; disabled: boolean }) {
  const answer = useAnswer(HISTORY_SETTINGS_PATH, historySettings, 0);
  const { reload } = answer;
  const sending = useSending();
  useEffect(() => {
    if (disabled || sending.isBusy) return;
    const timer = window.setInterval(() => { if (!document.hidden) void reload(); }, 5_000);
    return () => { window.clearInterval(timer); };
  }, [disabled, reload, sending.isBusy]);
  return <Answered answer={answer} title="Timeline history">
    {data => data.projects.length > 0 ? <Part title="Timeline history" sending={sending}>
      {data.compatibility === "incompatible" ? <p className="text-sub">Update the receiver to share Timeline history.</p> : null}
      <p className="text-sub">Share up to 72 hours of recorded work, including plan and slice titles. An offline receiver clears its copy when it receives the change or when it expires.</p>
      {data.projects.map(({ grant, enabled, capacity }) => {
        const project = grants.find(one => one.id === grant);
        if (!project) return null;
        return <div key={grant} className="flex flex-wrap items-center gap-2">
          <bdi>{project.project ?? "Shared project"}</bdi>
          <Switch label={`Share Timeline history for ${project.project ?? "shared project"}`} isOn={enabled}
            pending={sending.outcome.kind === "busy" && sending.outcome.what === grant}
            disabled={disabled || sending.isBusy || answer.problem !== null} onChange={next => {
              void sending.run(grant, async () => {
                try { await ask("POST", HISTORY_SETTINGS_PATH, z.strictObject({}), { grant, enabled: next, revision: data.revision }); }
                finally { await reload(); }
                return next ? "Timeline history turned on." : "Timeline history turned off on this PC.";
              });
            }} />
          {capacity ? <span className="text-sub">The receiver is at capacity.</span> : null}
        </div>;
      })}
    </Part> : null}
  </Answered>;
}

function PeerCard({ peer, data, request, sending, disabled, focusPeers, onRemoved = focusPeers }: {
  peer: MachinePeer; data: MachineSettings; request: MachineRequest; sending: Sending; disabled: boolean;
  focusPeers: () => void; onRemoved?: () => void;
}) {
  const now = useNow();
  const outbound = peer.destination !== null;
  const canRemove = peer.health !== "revoked";
  const revoke = (id: string) => async () => {
    await request({ action: "revoke", id, revision: data.revision });
    if (id === peer.id) onRemoved();
    else focusPeers();
    return "Removed locally. The other machine is notified on contact.";
  };
  const viewers = outbound
    ? "Paired browsers keep their access. Remove them in Devices on a desktop receiver or in Paired viewers on the VPS admin page."
    : <>Paired browsers keep their access. Manage them separately under <Link className="text-mint underline" to={devices}>Devices</Link>.</>;
  const affected = peer.grants.filter(grant => grant.state !== "revoked");

  return <article className="grid gap-3 rounded-xl border border-edge bg-bg p-4 wrap-anywhere">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h4 className="font-semibold"><bdi>{peer.label}</bdi></h4>
        {peer.destination ? <p className="text-sub">{peer.destination}</p> : null}
        <code className="text-xs text-sub">{peer.id}</code>
        <p>{peer.notify ? "Removed locally · notification pending" : health[peer.health]}</p>
        {peer.lastContact === null ? null : <p className="text-sub">Last authenticated contact {clockTime(peer.lastContact, now)}</p>}
        {peer.health === "lost-trust" ? <p className="text-sub">Check the receiver’s identity on that PC. Remove the old relationship before pairing again.</p> : null}
      </div>
      {canRemove ? <AskedFirst name={`Remove ${peer.label}`} confirm="Remove machine" sending={sending} disabled={disabled} work={revoke(peer.id)}
        question={<div className="grid gap-2">
          <p>Activity sharing stops on this PC. The other machine is notified on contact.</p>
          {affected.length ? <ul aria-label="Affected projects" className="list-disc pl-5">{affected.map(grant =>
            <li key={grant.id}>{grant.project ?? "Pending project " + grant.fingerprint.slice(0, 8)}
              {grant.summary?.allowed ? " · includes plan summary consent" : ""}</li>)}</ul> : <p>No project grants will be removed.</p>}
          <p>{viewers}</p>
        </div>} /> : null}
    </div>
    {peer.grants.map(grant => <div key={grant.id} className="grid gap-2 border-t border-edge pt-3">
      <p className="font-semibold"><bdi>{grant.project ?? "Pending project"}</bdi></p>
      <p className="text-sub">{grant.notify ? "Removed locally · notification pending"
        : grant.state === "renew-approval" ? (outbound ? "Revoke this grant and request sharing again" : "Renew approval on this PC") : grants[grant.state]}
        {grant.state === "approved" ? " · " + activity[grant.activity] : null}</p>
      <p className="text-xs text-sub">Origin fingerprint <code>{grant.fingerprint}</code></p>
      {outbound && grant.summary ? <SenderSummary grant={grant} revision={data.revision} request={request}
        sending={sending} disabled={disabled || data.demo} onSaved={focusPeers}
        canEnable={grant.state === "approved" && !["offline", "lost-trust", "retrying", "update-required"].includes(peer.health)} /> : null}
      {grant.state !== "revoked" && canRemove ? <div className="flex flex-wrap gap-2">
        {!outbound && (grant.state === "approve-here" || grant.state === "renew-approval") && !data.demo
          ? <ProjectApproval data={data} grant={grant} request={request} disabled={disabled} onSaved={focusPeers} saving={sending} /> : null}
        <AskedFirst name={`Revoke ${grant.project ?? "pending project"}`} confirm="Revoke project" sending={sending} disabled={disabled} work={revoke(grant.id)}
          question={<div className="grid gap-2">
            <p>Stop sharing {grant.project ?? `the pending project with fingerprint ${grant.fingerprint}`} with <bdi>{peer.label}</bdi>. The other machine is notified on contact.</p>
            {grant.summary?.allowed ? <p>This also stops sending this project’s optional plan summary.</p> : null}
            <p>{viewers}</p>
          </div>} />
      </div> : null}
    </div>)}
    {outbound && canRemove && !data.demo ? <div><ProjectApproval data={data} peer={peer} request={request} disabled={disabled} onSaved={focusPeers} saving={sending} /></div> : null}
  </article>;
}

const summaryStates = {
  off: "Off", "awaiting-selection": "Consent saved · waiting for this receiver to select this PC",
  selected: "This PC is selected", offline: "Receiver offline · current selection unknown",
  "update-required": "The receiver needs an update", "consent-required": "Fresh consent required",
  "grant-inactive": "Project approval required", "project-unavailable": "Local project unavailable",
  "summary-unsupported": "This receiver uses its own checkout", "summary-unavailable": "Last summary read unavailable",
  "withdrawal-pending": "Withdrawn locally · receiver acknowledgement pending",
} as const;

function SenderSummary({ grant, revision, request, sending, disabled, canEnable, onSaved }: {
  grant: MachineGrant; revision: string; request: MachineRequest; sending: Sending; disabled: boolean; canEnable: boolean; onSaved: () => void;
}) {
  const summary = grant.summary;
  if (!summary) return null;
  const change = (enabled: boolean) => async () => {
    await request(enabled ? { action: "summary-enable", grant: grant.id, revision, consentVersion: SUMMARY_CONSENT }
      : { action: "summary-revoke", grant: grant.id, revision });
    onSaved();
    return enabled ? "Plan summary consent saved on this PC." : "Plan summary consent withdrawn on this PC.";
  };
  const allow = summary.allowed ? "Renew plan summary consent" : "Allow plan summaries";
  return <div className="grid gap-2">
    <p className="text-sub">Plan summaries · {summaryStates[summary.status]}</p>
    <div className="flex flex-wrap gap-2">
      {summary.allowed ? <AskedFirst name="Withdraw plan summary consent" confirm="Withdraw consent" disabled={disabled}
        sending={sending} question="This PC stops sending summaries for this grant now. The receiver may display the latest summary until it expires or receives the withdrawal."
        work={change(false)} /> : null}
      {!summary.allowed || summary.status === "consent-required" ? <AskedFirst name={allow} confirm={allow}
        disabled={disabled || !canEnable} sending={sending} question={summaryDisclosure} work={change(true)} /> : null}
    </div>
  </div>;
}
