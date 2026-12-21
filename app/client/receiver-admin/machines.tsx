import { type ReactNode, useState } from "react";

import { machineConsent, machineConsentVersion, machineLabel } from "../../shared/machines.ts";
import { SUMMARY_CONSENT, summaryDisclosure } from "../../shared/plan-summary.ts";
import { type ReceiverMachineAction, type ReceiverMachines, type receiverMachineResult } from "../../shared/receiver-admin.ts";
import { hashSchema } from "../../shared/values.ts";
import { activity, grants, MachineCodeCard, Part } from "../settings/index.tsx";
import { Button } from "../ui/index.ts";
import type { z } from "zod";

export const field = "min-h-11 w-full rounded-lg border border-control bg-bg px-3 text-ink";
export interface Confirm {
  title: string; label: string; body: ReactNode; danger?: boolean; work: () => Promise<string>;
}
type Request = (body: ReceiverMachineAction) => Promise<z.infer<typeof receiverMachineResult>>;
interface Controls { busy: boolean; confirm: (choice: Confirm) => void; request: Request }
type Peer = ReceiverMachines["peers"][number];
type Project = ReceiverMachines["projects"][number];
const time = (at: number) => new Date(at).toLocaleString();
const summaryState = {
  off: "Off", available: "Current", stale: "Expired", unavailable: "Waiting for a successful source read",
  "consent-required": "Fresh consent required",
} satisfies Record<Project["summary"]["coverage"], string>;
const senderHealth = { waiting: "Waiting for authenticated contact", connected: "Connected", offline: "Offline", removed: "Removed" };

export function Machines({ data, shown, viewViewers, ...controls }: Controls & { data: ReceiverMachines; shown: boolean; viewViewers: () => void }) {
  const { access, revision } = data;
  const activePeers = data.peers.filter(peer => !peer.revoked);
  return <section aria-labelledby="receiver-machines" className="grid gap-5">
    <h2 id="receiver-machines" className="text-xl font-semibold">Machines</h2>
    <div className="grid gap-1">
      <p className="font-semibold">Private VPS receiver {data.label ? <bdi>· {data.label}</bdi> : null}</p>
      <code className="wrap-anywhere text-xs text-sub">{data.identity}</code>
      <p className="text-sub">{access.address ?? (access.enabled ? "Private access paused" : "Private access is off")}</p>
      {access.problem ? <p className="text-amber">{access.problem}</p> : null}
      {access.cleanup ? <p className="text-amber">{access.cleanup}</p> : null}
      <details className="text-sub">
        <summary className="cursor-pointer font-semibold text-ink">Switch hosts or roll back</summary>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Remove the old receiver on each sender in Settings → Machines. Check there for any offline removal still pending.</li>
          <li>Pair each sender here with a fresh code. Select the expected senders, approve each grant and choose a plan source again if needed.</li>
          <li>Pair viewers separately. On the old host, manually remove paired browsers and check for a remaining Serve rule.</li>
          <li>To switch back, repeat the process on the old host. A desktop host reads its own checkout.</li>
        </ol>
      </details>
    </div>
    <Part title="Pair a sender" about={access.address ? undefined : "Verify private access from the receiver terminal before generating codes."}>
      {shown ? <MachineCodeCard data={{ label: data.label, invitation: data.invitation, revision, canHost: Boolean(access.address) && !controls.busy }}
        nameLabel="Receiver name" connected request={async body => {
          const answer = await controls.request(body.action === "cancel" ? { action: "invite-cancel", invitation: body.invitation } : body);
          return answer.code && answer.invitation ? { kind: "invitation", code: answer.code, invitation: answer.invitation } : { kind: "ok" };
        }} /> : null}
    </Part>
    <Part title="Senders">
      {data.peers.length ? data.peers.map(peer => <SenderCard key={peer.id} {...{ peer, data, viewViewers, ...controls }} />) : <p className="text-sub">No senders have paired.</p>}
    </Part>
    <Part title="Receiver projects">
      {data.projects.length ? data.projects.map(project => <ProjectCard key={project.id} {...{ project, data, ...controls }} />) : <p className="text-sub">No receiver projects.</p>}
      {activePeers.length ? <ProjectForm peers={data.peers} {...{ revision, ...controls }} /> : <p className="text-sub">Pair a sender before adding a project.</p>}
    </Part>
  </section>;
}

function SenderCard({ peer, data, busy, confirm, request, viewViewers }: Controls & { peer: Peer; data: ReceiverMachines; viewViewers: () => void }) {
  const revoke = (id: string, name: string, affected: string[], projectNames: string[]) => {
    const title = `Remove ${name}`;
    confirm({ title, label: "Remove sharing", danger: true, body: <>
      <p>Sharing stops on this receiver. The sender is notified on contact.</p>
      {projectNames.length ? <NameList title="Affected project grants" names={projectNames} /> : null}
      {affected.length ? <NameList title="Plan summaries that will be cleared" names={affected} /> : null}
      <p>Paired browsers retain access. Remove them separately in <a className="text-mint underline" href="#receiver-viewers"
        onClick={event => { event.preventDefault(); viewViewers(); }}>Paired viewers</a>.</p>
    </>, work: async () => {
      await request({ action: "revoke", id, revision: data.revision });
      return "Sharing removed on this receiver. Notification is sent on contact.";
    } });
  };
  const summaryNames = (ids: string[]) => data.projects.filter(project => project.source && ids.includes(project.source.grant)).map(project => project.label);
  const active = peer.grants.filter(grant => grant.state !== "revoked");
  return <article className="grid gap-3 rounded-xl border border-edge bg-bg p-4 wrap-anywhere">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h4 className="font-semibold"><bdi>{peer.label}</bdi></h4>
        <code className="text-xs text-sub">{peer.id}</code>
        <p className="text-sub">{peer.notify ? "Removed here · notification pending" : senderHealth[peer.health]}</p>
        {peer.lastContact !== null ? <p className="text-sub">Last authenticated contact {time(peer.lastContact)}</p> : null}
      </div>
      {!peer.revoked ? <Button tone="danger" disabled={busy} onClick={() => {
        revoke(peer.id, peer.label, summaryNames(active.map(grant => grant.id)), active.map(grant => grant.project ?? "Pending project " + grant.fingerprint.slice(0, 8)));
      }}>Remove sender</Button> : null}
    </div>
    {peer.grants.map(grant => {
      const matching = data.projects.find(project => project.fingerprint === grant.fingerprint && project.senders.includes(peer.id));
      const pending = grant.state === "approve-here" || grant.state === "renew-approval";
      return <div key={grant.id} className="grid gap-2 border-t border-edge pt-3">
        <p className="font-semibold"><bdi>{grant.project ?? matching?.label ?? "Pending project"}</bdi></p>
        <p className="text-sub">{grant.notify ? "Removed here · notification pending" : pending ? "Receiver approval required" : grants[grant.state]}
          {grant.state === "approved" ? ` · ${activity[grant.activity]}` : ""}</p>
        <p className="text-xs text-sub">Origin fingerprint <code>{grant.fingerprint}</code></p>
        {grant.state === "approved" ? <p className="text-sub">{grant.summaryConsent
          ? "Sender consented to plan summaries" : "Sender has not granted current plan summary consent"}</p> : null}
        {pending && !matching ? <p className="text-amber">Add a receiver project with this fingerprint and include this sender.</p> : null}
        {grant.state !== "revoked" && !peer.revoked ? <div className="flex flex-wrap gap-2">
          {pending && matching ? <Button disabled={busy} onClick={() => {
            confirm({
              title: `Approve ${matching.label}`, label: "Approve activity",
              body: <><p>Sender <bdi>{peer.label}</bdi></p><code className="wrap-anywhere">{peer.id}</code>
                <p>Project <bdi>{matching.label}</bdi></p><code className="wrap-anywhere">{grant.fingerprint}</code><p>{machineConsent}</p></>,
              work: async () => {
                await request({ action: "approve", grant: grant.id, project: matching.id, fingerprint: grant.fingerprint,
                  consentVersion: machineConsentVersion, revision: data.revision });
                return "Project activity approved.";
              },
            });
          }}>Review project approval</Button> : null}
          <Button tone="danger" disabled={busy} onClick={() => { revoke(grant.id, grant.project ?? "pending grant", summaryNames([grant.id]), []); }}>Revoke project grant</Button>
        </div> : null}
      </div>;
    })}
  </article>;
}

function NameList({ title, names }: { title: string; names: string[] }) {
  return <div><p className="font-semibold">{title}</p><ul className="list-disc pl-5">{names.map((name, index) => <li key={name + String(index)}><bdi>{name}</bdi></li>)}</ul></div>;
}

function ProjectCard({ project, data, busy, confirm, request }: Controls & { project: Project; data: ReceiverMachines }) {
  const { revision, peers } = data;
  const eligible = peers.flatMap(peer => peer.grants.filter(grant => project.eligible.includes(grant.id)).map(grant => ({ grant: grant.id, from: peer })));
  const [choose, setChoose] = useState("");
  const selected = eligible.find(option => option.grant === choose);
  const previous = project.source?.generation ?? null;
  const from = project.summary.source;
  const title = `Plan summaries for ${project.label}`;
  return <article className="grid gap-3 rounded-xl border border-edge bg-bg p-4 wrap-anywhere">
    <div>
      <h4 className="font-semibold"><bdi>{project.label}</bdi></h4>
      <p className="text-xs text-sub">Origin fingerprint <code>{project.fingerprint}</code></p>
    </div>
    <div className="grid gap-2 border-y border-edge py-3">
      <p className="font-semibold">Plan summary</p>
      <p className="text-sub">{summaryState[project.summary.coverage]}{from ? <> · <bdi>{from}</bdi></> : null}
        {project.summary.lastRead !== null ? ` · last successful read ${time(project.summary.lastRead)}` : ""}</p>
      {eligible.length === 0 ? <p className="text-sub">No approved sender with current summary consent. Activity can continue without a plan source.</p> : <>
        <label className="grid max-w-xs gap-1">Plan source for {project.label}
          <select className={field} value={selected ? choose : ""} onChange={event => { setChoose(event.currentTarget.value); }}>
            <option value="">Choose a sender</option>
            {eligible.map(option => <option key={option.grant} value={option.grant}>{option.from.label} · {option.from.id.slice(0, 8)}</option>)}
          </select>
        </label>
        <div><Button disabled={busy || !selected || (project.source?.grant === selected.grant && project.summary.coverage !== "consent-required")} onClick={() => {
          if (!selected) return;
          confirm({
            title, label: "Confirm plan source",
            body: <><p>Source <bdi>{selected.from.label}</bdi> · project <bdi>{project.label}</bdi></p>
              <code className="wrap-anywhere">{selected.from.id}</code>
              <p>{summaryDisclosure}</p>{previous ? <p>The previous summary is cleared immediately.</p> : null}</>,
            work: async () => {
              await request({ action: "summary-select", project: project.id, grant: selected.grant, previous, consentVersion: SUMMARY_CONSENT, revision });
              setChoose("");
              return "Plan source saved. Waiting for a fresh summary.";
            },
          });
        }}>Review plan source</Button></div>
      </>}
      {previous ? <div><Button tone="danger" disabled={busy} onClick={() => {
        confirm({ title, label: "Turn off summaries", danger: true, body: <p>Clear this project’s summary and source. Activity sharing continues.</p>,
          work: async () => {
            await request({ action: "summary-revoke", project: project.id, previous, revision });
            return "Plan summaries turned off.";
          } });
      }}>Turn off plan summaries</Button></div> : null}
    </div>
    <details>
      <summary className="cursor-pointer font-semibold">Expected senders</summary>
      <ProjectForm {...{ project, revision, request, confirm, busy, peers }} />
    </details>
    <div><Button tone="danger" disabled={busy} onClick={() => {
      confirm({ title: `Remove ${project.label}`, label: "Remove project", danger: true,
        body: <p>This removes the project and its grants from the receiver. {previous ? "The selected plan source and its summary will be cleared. " : ""}
          Senders are notified on contact. Adding it again requires fresh grants.</p>,
        work: async () => { await request({ action: "project-remove", id: project.id, revision }); return "Receiver project removed."; },
      });
    }}>Remove receiver project</Button></div>
  </article>;
}

function ProjectForm({ project, peers, revision, confirm, request, busy }: Controls & { project?: Project; peers: Peer[]; revision: string }) {
  const [label, setLabel] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [draft, setDraft] = useState<{ original: string[]; selected: string[] } | null>(null);
  const expected = project?.senders ?? [];
  const senders = draft?.selected ?? expected;
  const active = peers.filter(peer => !peer.revoked);
  const selected = active.filter(peer => senders.includes(peer.id));
  const chosen = selected.map(peer => peer.id);
  const unavailable = [...new Set([...expected, ...senders])].filter(id => !active.some(peer => peer.id === id));
  const conflict = draft !== null && !sameSenders(draft.original, expected);
  const canSave = !conflict && chosen.length > 0 && (project
    ? !sameSenders(chosen, expected)
    : machineLabel.safeParse(label).success && hashSchema.safeParse(fingerprint).success);
  const title = project ? `Update expected senders for ${project.label}` : "Add receiver project";
  return <form className="mt-3 grid max-w-lg gap-3" onSubmit={event => {
    event.preventDefault();
    if (!canSave || busy) return;
    const removedSource = project?.source && peers.find(peer => peer.grants.some(grant => grant.id === project.source?.grant));
    confirm({ title, label: "Save project", body: <>
      <NameList title="Expected senders" names={selected.map(peer => peer.label)} />
      {project ? <p>Removing a sender from this project revokes its project grants. {removedSource && !chosen.includes(removedSource.id) ? "Its plan summary will be cleared." : ""}</p>
        : <p><bdi>{label}</bdi> · origin fingerprint <code>{fingerprint}</code></p>}
    </>, work: async () => {
      await request(project ? { action: "project-expect", id: project.id, senders: chosen, revision }
        : { action: "project-add", label, fingerprint, senders: chosen, revision });
      setDraft(null);
      setLabel("");
      setFingerprint("");
      return "Receiver project saved.";
    } });
  }}>
    {!project ? <>
      <label className="grid gap-1">Project name<input className={field} maxLength={64} value={label}
        onChange={event => { setLabel(event.currentTarget.value); }} /></label>
      <label className="grid gap-1">Origin fingerprint<input className={field} maxLength={64} value={fingerprint}
        onChange={event => { setFingerprint(event.currentTarget.value.trim()); }} /></label>
    </> : null}
    <fieldset className="grid gap-2">
      <legend className="font-semibold">Choose expected senders</legend>
      {active.length ? active.map(peer => <label className="flex items-center gap-2" key={peer.id}>
        <input type="checkbox" checked={senders.includes(peer.id)} onChange={event => {
          const selected = event.currentTarget.checked ? [...senders, peer.id] : senders.filter(id => id !== peer.id);
          setDraft({ original: draft?.original ?? expected, selected });
        }} /> <bdi>{peer.label}</bdi><span className="text-sub">{peer.id.slice(0, 8)}</span>
      </label>) : <p className="text-sub">No active senders.</p>}
      {unavailable.length ? <div className="text-sub">
        <NameList title="Unavailable senders" names={unavailable.map(id => {
          const peer = peers.find(one => one.id === id);
          return peer ? `${peer.label} · removed` : `${id} · missing`;
        })} />
        <p>Saving the active selection drops these senders from this project.</p>
      </div> : null}
    </fieldset>
    {conflict ? <div className="grid justify-items-start gap-2">
      <p role="alert" className="text-amber">Expected senders changed. Review the current selection before saving.</p>
      <Button onClick={() => { setDraft(null); }}>Use current expected senders</Button>
    </div> : null}
    <div><Button type="submit" disabled={!canSave || busy}>{title}</Button></div>
  </form>;
}

function sameSenders(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every(id => right.includes(id));
}
