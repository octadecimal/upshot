import { stdin, stderr } from "node:process";

import { z } from "zod";

import { SUMMARY_CONSENT, summaryDisclosure } from "../../shared/plan-summary.ts";
import { receiverConfigured } from "../../server/instance/index.ts";
import { readIdentity } from "../../server/identity/index.ts";
import { admin, adminResult, consent, invitation, MachineStore, peerId, projectFingerprint, REPORT_CONSENT, sharingStatus } from "../../server/machines/index.ts";
import { SnapshotApprovals } from "../../server/machines/index.ts";
import { snapshotDisclosures } from "../../shared/snapshot-consent.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { type Command, type CommandContext, failed, succeeded } from "../command/index.ts";
import { findServer } from "../server/index.ts";

async function send(home: string, command: z.infer<typeof admin>) {
  const found = await findServer(home);
  if (found.state !== "running") throw new Error("Open the local dashboard before pairing machines or approving projects.");
  const result = await found.server.tell("/api/command/machines", adminResult, command);
  if (result.kind === "error") throw new Error(result.message);
  return result;
}

async function current(home: string): Promise<z.infer<typeof sharingStatus>> {
  const found = await findServer(home);
  if (found.state === "running") {
    const result = await found.server.tell("/api/command/machines", adminResult, { action: "status" });
    if (result.kind === "error") throw new Error(result.message);
    if (result.kind === "status") return result.state;
  }
  const folder = openPrivateFolder(home, { create: false });
  const identity = folder ? readIdentity(folder) : null;
  return { ...new MachineStore(home).status(), identity: identity ? peerId(identity.publicKey) : null };
}

function show({ identity, label, peers }: z.infer<typeof sharingStatus>, relationships: ReadonlyMap<string, string>): string {
  const lines = [identity ? "Local machine identity: " + identity : "The local dashboard has no installation identity."];
  if (label) lines.push("Local machine: " + label);
  if (!peers.some(peer => !peer.revoked)) lines.push("Machine sharing is off.");
  for (const peer of peers) {
    lines.push([peer.label, peer.id, peer.origin, peer.revoked ? (peer.notify ? "revoked, notification pending" : "revoked")
      : [peer.role, peer.problem, peer.contact == null ? "no verified contact" : "last contact " + new Date(peer.contact).toISOString()].filter(Boolean).join(", ")].join(" | "));
    const relationship = relationships.get(peer.id);
    if (!peer.revoked && relationship !== undefined) lines.push("  Relationship " + relationship);
    for (const grant of peer.grants) {
      const state = grant.revoked ? (grant.notify ? "revoked, notification pending" : "revoked")
        : grant.status ?? (grant.receiver ? "approved | receiver project " + grant.receiver.id : "pending approval");
      const summary = grant.summaryStatus ?? (grant.summaryConsent ? "awaiting contact" : "off");
      lines.push("  " + [grant.id, state, "fingerprint " + grant.sender.fingerprint, "plan summaries " + summary].join(" | "));
    }
  }
  return lines.join("\n");
}

/** Raw TTY input avoids echo and command history. It does not accept pipes, arguments or control sequences. */
function prompt(message: string, max: number): Promise<string> {
  if (!stdin.isTTY || !stderr.isTTY) throw new Error("Use a private interactive terminal for machine pairing and approval.");
  stderr.write(message);
  return new Promise((resolve, reject) => {
    let input = "";
    const wasRaw = stdin.isRaw;
    const wasPaused = stdin.isPaused();
    const finish = (error?: Error) => {
      stdin.off("data", read);
      stdin.off("end", end);
      stdin.off("error", end);
      stdin.setRawMode(wasRaw);
      if (wasPaused) stdin.pause();
      stderr.write("\n");
      if (error) reject(error);
      else resolve(input);
    };
    const end = () => { finish(new Error("The private prompt closed.")); };
    const read = (data: Buffer) => {
      for (const byte of data) {
        if (byte === 3 || byte === 4 || byte === 27) { finish(new Error("Machine prompt cancelled.")); return; }
        if (byte === 13 || byte === 10) { finish(); return; }
        if (byte === 8 || byte === 127) input = input.slice(0, -1);
        else if (byte >= 33 && byte <= 126 && input.length < max) input += String.fromCharCode(byte);
        else { finish(new Error("The private prompt refused that input.")); return; }
      }
    };
    stdin.setRawMode(true);
    stdin.on("data", read);
    stdin.once("end", end);
    stdin.once("error", end);
    stdin.resume();
  });
}

export async function confirmMachineChange(message: string) {
  if (await prompt(message + "\nType yes to confirm: ", 3) !== "yes") throw new Error("Machine sharing change cancelled.");
}

export const machinesCommand: Command = (args, context) => configure(args, context);

export function snapshotCommand(approvals: SnapshotApprovals, args: readonly string[]) {
  const [action, id] = args;
  if (action === "snapshot-list" && args.length === 1) {
    return succeeded(approvals.terminalState().records.map(row =>
      `${row.id} | ${snapshotDisclosures[row.feed].name} | ${row.peer} | ${row.state}`).join("\n") || "Snapshot sharing is off.");
  }
  if (action !== "snapshot-withdraw") return undefined;
  if (args.length !== 2 || !z.uuid().safeParse(id).success || !id) return failed("Use snapshot-list to find an approval ID, then snapshot-withdraw ID.", 2);
  approvals.change({ action: "withdraw", id, revision: approvals.terminalState().revision });
  return succeeded("Snapshot permission withdrawn locally. Its peer will be notified on contact when negotiation is available.");
}

async function configure(args: readonly string[], { home }: CommandContext) {
  const folder = openPrivateFolder(home, { create: false });
  if (folder && receiverConfigured(folder)) return failed("Use dashboard receiver to administer this private receiver.");
  const [action, first, second] = args;
  const snapshots = snapshotCommand(new SnapshotApprovals(new MachineStore(home), "send"), args);
  if (snapshots) return snapshots;
  if (args.length === 1 && action === "status") {
    const state = await current(home);
    const relationships = new Map(new MachineStore(home).read().peers.filter(peer => !peer.revoked)
      .map(peer => [peerId(peer.key), peer.relationship]));
    return succeeded(show(state, relationships));
  }
  if (args.length === 2 && first && action === "fingerprint") return succeeded(projectFingerprint(home, first));
  if (args.length === 2 && first && action === "invite") {
    if (!stdin.isTTY || !process.stdout.isTTY) return failed("Generate the invitation in a private interactive terminal.");
    const result = await send(home, admin.parse({ action, label: first }));
    if (result.kind !== "invitation") return failed("The receiver did not issue an invitation.");
    return succeeded("Compare the receiver identity on both PCs before pairing.\n" + result.identity +
      "\nTransfer this invitation privately to the sender's hidden prompt within two minutes.\n" + result.code);
  }
  if (args.length === 2 && first && action === "pair") {
    const code = await prompt("Paste the private machine invitation and press Enter: ", 1024);
    const parsed = invitation.safeParse(decode(code));
    if (!parsed.success) return failed("The invitation is invalid. Generate a fresh one on the receiver.");
    const { origin, key } = parsed.data;
    const local = await current(home);
    await confirmMachineChange("Receiver: " + origin + "\nReceiver identity: " + peerId(key) + "\nSender identity: " + (local.identity ?? "unknown"));
    await send(home, admin.parse({ action, code, label: first }));
    return succeeded("Machine paired. Approve each project on both PCs before any activity can be sent.");
  }
  if (args.length === 2 && first && action === "offer") {
    const { peers } = await current(home);
    const receiver = peers.find(peer => peer.role === "send" && !peer.revoked);
    if (!receiver) return failed("Pair this PC with a receiver first.");
    const fingerprint = projectFingerprint(home, first);
    await confirmMachineChange(consent + "\nDestination: " + receiver.label + " at " + receiver.origin + "\nProject fingerprint: " + fingerprint);
    const result = await send(home, admin.parse({ action, receiver: receiver.id, project: first, fingerprint, consentVersion: REPORT_CONSENT }));
    return result.kind === "offer" ? succeeded("Waiting for receiver approval of grant " + result.grant + ".") : failed("The project offer was refused.");
  }
  if (args.length === 3 && first && second && action === "approve") {
    const { peers } = await current(home);
    const sender = peers.find(peer => peer.role === "receive" && !peer.revoked && peer.grants.some(grant => grant.id === first && !grant.revoked));
    const grant = sender?.grants.find(grant => grant.id === first);
    if (!sender || !grant) return failed("Choose a pending grant from machine sharing status.");
    const fingerprint = projectFingerprint(home, second);
    if (fingerprint !== grant.sender.fingerprint) return failed("The origin fingerprints differ. Check both origin URLs and request fresh approval.");
    await confirmMachineChange(consent + "\nSender: " + sender.label + "\nSender identity: " + sender.id + "\nMatching project fingerprint: " + fingerprint);
    await send(home, admin.parse({ action, grant: first, project: second, consentVersion: REPORT_CONSENT }));
    return succeeded("Project grant approved.");
  }
  if (args.length === 2 && first && action === "revoke") {
    const parsed = admin.parse({ action, id: first });
    new MachineStore(home).revoke(first);
    const found = await findServer(home).catch(() => null);
    if (found?.state === "running") await found.server.tell("/api/command/machines", adminResult, parsed).catch(() => null);
    return succeeded("Revoked locally. The pinned peer will be notified on contact.");
  }
  if (args.length === 2 && first && action === "summary-enable") {
    const receiver = (await current(home)).peers.find(peer => peer.role === "send" && !peer.revoked);
    const grant = receiver?.grants.find(one => one.id === first && !one.revoked && one.receiver);
    if (!receiver || !grant) return failed("Choose an approved grant on this source PC.");
    await confirmMachineChange(summaryDisclosure + "\nDestination: " + receiver.label + " at " + receiver.origin
      + "\nReceiver identity: " + receiver.id + "\nProject fingerprint: " + grant.sender.fingerprint);
    await send(home, admin.parse({ action, grant: first, consentVersion: SUMMARY_CONSENT }));
    return succeeded("Plan summary consent saved. Select this source on the private receiver.");
  }
  if (args.length === 2 && first && action === "summary-revoke") {
    const parsed = admin.parse({ action, grant: first });
    new MachineStore(home).summaryConsent(first, false);
    const found = await findServer(home).catch(() => null);
    if (found?.state === "running") await found.server.tell("/api/command/machines", adminResult, parsed).catch(() => null);
    return succeeded("Plan summary permission revoked locally. The receiver will be notified on contact.");
  }
  if (action === "reset" && first === "--confirm" && args.length === 2) {
    new MachineStore(home).reset();
    return succeeded("Identity and registration generations rotated. Pair machines and devices again, and revoke this PC's old identity on its peers.");
  }
  return failed("Use upshot dashboard machines status, fingerprint PROJECT, invite NAME, pair NAME, offer PROJECT, approve GRANT PROJECT, revoke ID, summary-enable GRANT, summary-revoke GRANT or reset --confirm.", 2);
}

function decode(code: string): unknown {
  try { return JSON.parse(Buffer.from(code, "base64url").toString("utf8")); }
  catch { return null; }
}
