import { z } from "zod";

import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { hashSchema } from "../../shared/values.ts";
import { type AreaContext, Problem, routeWithoutSession } from "../http/index.ts";
import type { Identity } from "../identity/index.ts";
import { Inbox } from "../inbox/index.ts";
import { ReaderStore } from "../quota/index.ts";
import { ActionFeed } from "./action-feed.ts";
import { ownerRoutes } from "./owner.ts";
import { Receiver } from "./receiver.ts";
import { Sender } from "./sender.ts";
import { SnapshotApprovals } from "./snapshot-approvals.ts";
import { HistoryFeed } from "./history-feed.ts";
import { quotaWindows, SnapshotFeeds } from "./snapshot-feeds.ts";
import { MachineStore, peerId } from "./state.ts";
import { readSummary } from "./summary-source.ts";
import { contact, type Transport } from "./transport.ts";
import { envelope, label, opening, origin, paths, REPORT_CONSENT, selection } from "./wire.ts";

export { Checks } from "./checks.ts";
export { GitHub, type Send as GitHubSend } from "./github.ts";
export { Receiver, Sender, MachineStore, peerId };
export { type HistoryRead } from "./history.ts";
export { type HistoryPublishStatus } from "./sender.ts";
export { activityHealth } from "./sender.ts";
export { publishQuotaWindow, type QuotaWindowSelection } from "./quota-source.ts";
export { publishOpenQuestions } from "./open-questions.ts";
export { reportAge, REPORT_CLOCK_TOLERANCE } from "./receiver.ts";
export { activeSummaryGrant, type ReceiverProject, resetOutstanding, revisionOf, SharingConflict, SharingUnavailable, type State, summaryEligible, summarySource } from "./state.ts";
export { SummaryEndpointUnavailable, type Transport } from "./transport.ts";
export { type SnapshotApproval, type SnapshotAuthority } from "./workspace.ts";
export { SnapshotApprovals } from "./snapshot-approvals.ts";
export { snapshotOwnerRoutes } from "./snapshot-owner.ts";
export { originFingerprint, projectFingerprint, registeredProject } from "./projects.ts";
export { consent, invitation, label, paths, REPORT_CONSENT } from "./wire.ts";

const project = z.string().min(1).max(4096);
const revokeId = z.union([hashSchema, z.uuid()]);
export const admin = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("status") }),
  z.strictObject({ action: z.literal("invite"), label }),
  z.strictObject({ action: z.literal("pair"), code: z.string().regex(/^[\w-]{1,1024}$/), label }),
  z.strictObject({ action: z.literal("offer"), receiver: hashSchema, project, fingerprint: hashSchema, consentVersion: z.literal(REPORT_CONSENT) }),
  z.strictObject({ action: z.literal("approve"), grant: z.uuid(), project, consentVersion: z.literal(REPORT_CONSENT) }),
  z.strictObject({ action: z.literal("revoke"), id: revokeId }),
  z.strictObject({ action: z.literal("summary-enable"), grant: z.uuid(), consentVersion: z.literal(SUMMARY_CONSENT) }),
  z.strictObject({ action: z.literal("summary-revoke"), grant: z.uuid() }),
]);

export const sharingStatus = z.strictObject({
  identity: hashSchema.nullable(),
  label: label.nullable(),
  peers: z.array(z.strictObject({
    id: hashSchema, label, role: z.enum(["send", "receive"]), origin, revoked: z.boolean(), notify: z.boolean(),
    contact: z.number().nullable().optional(), problem: z.string().optional(),
    grants: z.array(z.strictObject({
      id: z.uuid(), sender: selection, receiver: selection.nullable(), revoked: z.boolean(), notify: z.boolean(),
      status: z.string().optional(),
      summaryConsent: z.boolean().optional(), summaryStatus: z.string().optional(),
    })),
  })),
});

export const adminResult = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ok") }),
  z.strictObject({ kind: z.literal("status"), state: sharingStatus }),
  z.strictObject({ kind: z.literal("invitation"), code: z.string(), identity: hashSchema }),
  z.strictObject({ kind: z.literal("offer"), grant: z.uuid() }),
  z.strictObject({ kind: z.literal("error"), message: z.string() }),
]);

export function openMachines(context: AreaContext & { identity: Identity; transport?: Transport }, address: () => string | null) {
  const { now, identity, stop, data, log } = context;
  const store = new MachineStore(data.home, log);
  if (data.isDemo) {
    const receiver = new Receiver(store, identity, Date.now);
    const sender = new Sender(store, identity, () => Promise.reject(new Error("Demo networking is disabled.")), Date.now);
    const localRoutes = ownerRoutes({ store, receiver, sender, identity: peerId(identity.publicKey),
      online: () => "https://demo.example.ts.net:8443", now: Date.now, demo: true });
    return { localRoutes, senderRoutes: [] };
  }
  const receiver = new Receiver(store, identity, now, undefined, undefined, undefined, undefined, undefined, log);
  const readers = new ReaderStore(data.database);
  const approvals = new SnapshotApprovals(store, "send", {
    now, compatibility: peer => sender.workspaceCompatibility(peer.relationship),
    capacity: id => sender.workspaceAtCapacity(id),
    questionOverflow: generation => feeds.questionOverflow(generation),
    quotaChoices: () => quotaWindows(readers).map(({ pool, window, label }) => ({ pool, window, label })),
  });
  const sender: Sender = new Sender(store, identity, context.transport ?? contact, now, undefined, data.activityReport,
    id => readSummary(data.home, id, now), approvals, log);
  const inbox = new Inbox(data.database, now);
  const feeds: SnapshotFeeds = new SnapshotFeeds({ store, approvals, sender, readers, inbox, now });
  const actions = new ActionFeed({ store, authority: approvals, sender, inbox, now });
  const history = data.history && new HistoryFeed(sender, data.history);
  const unwatchInbox = data.database.watch("inbox", () => { feeds.changed("questions"); actions.changed(); });
  const unwatchQuota = data.database.watch("quota", () => {
    try { approvals.retireMissingQuota(); } catch { /* The next tick retries; export still checks the live binding. */ }
    feeds.changed("quota");
  });
  data.followMachines?.({ receiver, sender });
  sender.start();
  feeds.start();
  actions.start();
  history?.start();
  const receiverStop = new AbortController();
  let receiverRefresh: Promise<void> | undefined;
  const refresh = setInterval(() => {
    if (receiverStop.signal.aborted || receiverRefresh) return;
    receiverRefresh = (async () => {
      try {
        await receiver.refreshProjects(receiverStop.signal);
        if (!receiverStop.signal.aborted) receiver.refresh();
      } catch { /* Unsafe state is inaccessible to all senders. */ }
      finally { receiverRefresh = undefined; }
    })();
  }, 15_000).unref();
  stop.add("streams", () => {
    receiverStop.abort();
    clearInterval(refresh);
    unwatchInbox();
    unwatchQuota();
    return Promise.allSettled([receiverRefresh, history?.close(), feeds.close(), actions.close(), sender.close()]);
  });
  function verifiedAddress() {
    const result = origin.safeParse(address());
    return result.success ? result.data : null;
  }
  function online() {
    const verified = verifiedAddress();
    if (verified === null) throw new Error("Turn on verified, owner-only phone access before using this PC as a machine receiver.");
    return verified;
  }
  const senderRoutes = machineSenderRoutes(receiver, online);
  const localRoutes = [routeWithoutSession({
    method: "POST", path: "/api/command/machines", access: "command", body: admin,
    async handle({ body }): Promise<z.infer<typeof adminResult>> {
      try {
        switch (body.action) {
          case "invite":
            if (sender.pairing) throw new Error("A machine pairing is already in progress.");
            return { kind: "invitation", code: receiver.invite(online(), body.label), identity: peerId(identity.publicKey) };
          case "pair":
            if (receiver.invitation()) throw new Error("Cancel the receiver code on this PC before pairing as a sender.");
            await sender.pair(body.code, body.label);
            break;
          case "offer": return { kind: "offer", grant: sender.offer(body.receiver, body.project, body.fingerprint) };
          case "approve": receiver.approve(body.grant, body.project); break;
          case "revoke": sender.revoke(body.id); receiver.refresh(); history?.changed(); break;
          case "summary-enable": sender.summaryConsent(body.grant, true); break;
          case "summary-revoke": sender.summaryConsent(body.grant, false); break;
          case "status": {
            receiver.refresh();
            const status = store.status();
            const saved = store.read();
            const peers = status.peers.map(peer => {
              const key = saved.peers.find(one => peerId(one.key) === peer.id)?.key;
              const outbound = sender.contact(peer.id);
              return {
                ...peer, contact: peer.role === "send" ? outbound?.at ?? null : (key ? receiver.seen(key) : null),
                problem: outbound?.status === "pairing required" ? "Pinned identity could not be verified. Check the receiver and pair again if its identity changed." : outbound?.status === "offline" ? "Receiver offline" : undefined,
                grants: peer.grants.map(grant => {
                  const contact = sender.contact(grant.id);
                  const status = contact?.status === "consent-required" ? "renew project approval"
                    : receiver.needsUpdate(grant.id) || contact?.status === "update-required" ? "update required"
                    : receiver.paused(grant.id) || contact?.status === "project-unavailable" ? "project unavailable" : undefined;
                  return { ...grant, status, summaryStatus: sender.summaryStatus(grant.id) ?? grant.summaryStatus };
                }),
              };
            });
            return { kind: "status", state: { ...status, identity: peerId(identity.publicKey), peers } };
          }
        }
        return { kind: "ok" };
      } catch (error) {
        return { kind: "error", message: error instanceof Error && !(error instanceof z.ZodError) ? error.message : "Machine sharing refused the requested change." };
      }
    },
  })];
  localRoutes.push(...ownerRoutes({ store, receiver, sender, identity: peerId(identity.publicKey), online: verifiedAddress, now, demo: false,
    approvals, snapshotChanged: () => { feeds.changed(); history?.changed(); } }));
  return { localRoutes, senderRoutes, receiver, sender };
}

/** Shared by the desktop listener and the receive-only host. */
export function machineSenderRoutes(receiver: Receiver, online: () => string, changed?: () => void, workspace = false) {
  async function authenticated<Result>(execute: (address: string) => Promise<Result>, after?: () => void): Promise<Result> {
    try { return await execute(online()); }
    catch { throw new Problem(403, "machine-refused", "This machine request could not be authenticated or its scope was refused."); }
    finally { after?.(); }
  }
  return [
    routeWithoutSession({
      method: "POST", path: paths.hello, audience: "machine-sender", access: "machine-proof", body: opening,
      handle: ({ body }) => authenticated(origin => receiver.start(origin, body)),
    }),
    routeWithoutSession({
      method: "POST", path: paths.exchange, audience: "machine-sender", access: "machine-proof", body: envelope,
      handle: ({ body }) => authenticated(origin => receiver.exchange(origin, body), changed),
    }),
    routeWithoutSession({
      method: "POST", path: paths.summaryHello, audience: "machine-sender", access: "machine-proof", body: opening,
      handle: ({ body }) => authenticated(origin => receiver.start(origin, body, true)),
    }),
    routeWithoutSession({
      method: "POST", path: paths.summaryExchange, audience: "machine-sender", access: "machine-proof", body: envelope,
      handle: ({ body }) => authenticated(origin => receiver.exchange(origin, body, true), changed),
    }),
    ...workspace ? [
      routeWithoutSession({
        method: "POST", path: paths.workspaceHello, audience: "machine-sender", access: "machine-proof", body: opening,
        handle: ({ body }) => authenticated(origin => receiver.start(origin, body, "workspace")),
      }),
      routeWithoutSession({
        method: "POST", path: paths.workspaceExchange, audience: "machine-sender", access: "machine-proof", body: envelope,
        handle: ({ body }) => authenticated(origin => receiver.exchange(origin, body, "workspace"), changed),
      }),
    ] : [],
  ];
}
export { projectDetailPlans } from "./detail-source.ts";
