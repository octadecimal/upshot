import { createHash } from "node:crypto";

import { z } from "zod";

import { type ChangeFact, type ChangeLane, changeRef } from "../../shared/companion-changes.ts";
import { ACTION_BYTES, ACTION_FRESH_MS, ACTION_LIMIT, ACTION_MAX_AGE_MS, ACTION_SAVED_MS, actionState, type TransferReceipt } from "../../shared/human-action.ts";
import { type ActionCopy, type ActionObservation, type ActionPublication, type ActionReceipt, type ReportedAction, questionScope, SNAPSHOT_SCOPES,
  SNAPSHOT_SKEW, type WorkspaceView } from "../../shared/receiver-workspace.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { actionDigest } from "./action-feed.ts";
import { approvedSnapshot, type LiveSnapshotSource, type SnapshotAuthority } from "./workspace.ts";

type Scope = ActionObservation["scope"];
type Full = Extract<ActionObservation["result"], { kind: "full" }>;
const FILE = "human-action-ownership.json";
const MAX_FENCES = 8_192;
const fenceSchema = z.strictObject({
  key: z.string(), owner: z.string(), epoch: z.int().positive(), revision: z.int().positive(), askedAt: z.int(),
  state: actionState, readAt: z.int(), content: z.string(), adoption: z.uuid().optional(),
  pending: z.strictObject({ owner: z.string(), offer: z.uuid() }).optional(),
});
const fencesSchema = z.array(fenceSchema).max(MAX_FENCES);
type Fence = z.infer<typeof fenceSchema>;
type Targets = (scope: Scope, relationship: string) => string | undefined;
interface Evidence {
  peer: string;
  scope: Scope;
  readAt: number;
  confirmedUntil: number;
  expiresAt: number;
  full: Full | undefined;
  shown: readonly ReportedAction[];
  retained: readonly { row: ReportedAction; expiresAt: number }[];
  gap: boolean;
}

const identityOf = (scope: Scope, handle: string) => JSON.stringify([scope.project, scope.receiverGeneration, handle]);
const keyOf = (peer: string, scope: Scope) => JSON.stringify([peer, questionScope.parse(scope)]);

function retainMissing(prior: Evidence | undefined, full: Full, now: number) {
  if (!prior) return [];
  const present = new Set(full.rows.map(row => row.handle));
  const previouslyKnown = prior.shown.map(row => ({ row, expiresAt: prior.expiresAt }));
  return [...previouslyKnown, ...prior.retained].filter(({ row, expiresAt }) => !present.has(row.handle)
    && expiresAt > now && (row.state === "open" || row.state === "answered")).slice(0, ACTION_LIMIT);
}

function contentOf(row: ReportedAction) {
  return createHash("sha256").update(JSON.stringify([row.text, row.request, row.replyIn])).digest("hex");
}

function follows(before: Fence, after: ReportedAction) {
  if (before.state === after.state) return true;
  switch (before.state) {
    case "open": return true;
    case "answered": return after.state === "picked-up" || after.state === "resumed" || after.state === "withdrawn" || after.state === "dismissed";
    case "picked-up": return after.state === "resumed";
    case "dismissed": case "resumed": case "withdrawn": return false;
  }
}

function transferResult({ handle, epoch, revision, transfer, offer }: ReportedAction, result: TransferReceipt["result"]): TransferReceipt {
  return { handle, epoch, revision, result, ...(transfer !== undefined && { target: transfer }), ...(offer && { offer }) };
}

/** A receipt identifies an exact inbox observation. Only its owning grant can change or renew it. */
export class ActionEvidence {
  readonly #home: string;
  readonly #now: () => number;
  readonly #tick: () => number;
  readonly #started: number;
  readonly #evidence = new Map<string, Evidence>();
  #fences: Map<string, Fence> | undefined;
  #clock: { wall: number; tick: number };

  constructor(home: string, now: () => number, tick: () => number) {
    this.#home = home;
    this.#now = now;
    this.#tick = tick;
    this.#started = now();
    this.#clock = { wall: this.#started, tick: tick() };
  }

  #time() {
    const tick = this.#tick();
    this.#clock = { tick, wall: Math.floor(Math.max(this.#now(), this.#clock.wall + Math.max(0, tick - this.#clock.tick))) };
    return this.#clock.wall;
  }

  clear() { this.#evidence.clear(); }

  prune(source: LiveSnapshotSource, authority: SnapshotAuthority | undefined) {
    const now = this.#time();
    for (const [key, row] of this.#evidence) {
      if (!source(row.peer, row.scope) || !approvedSnapshot(authority, row.peer, row.scope) || row.expiresAt <= now) this.#evidence.delete(key);
    }
  }

  accept(peer: string, relationship: string, message: ActionPublication, source: LiveSnapshotSource,
    authority: SnapshotAuthority | undefined, target: Targets) {
    const received = this.#now();
    const now = this.#time();
    if (Buffer.byteLength(JSON.stringify(message)) > ACTION_BYTES || Math.abs(received - message.sentAt) > SNAPSHOT_SKEW ||
        message.observations.some(({ scope }) => scope.relationship !== relationship)) return "workspace-denied";
    this.prune(source, authority);
    const folder = openPrivateFolder(this.#home, { create: true });
    if (!this.#fences) {
      const saved = folder.read(FILE);
      this.#fences = new Map(saved === null ? [] : fencesSchema.parse(JSON.parse(saved)).map(row => [row.key, row]));
    }
    const fences = new Map(this.#fences);
    for (const [key, fence] of fences) if (fence.askedAt + ACTION_MAX_AGE_MS <= now) fences.delete(key);
    const next = new Map(this.#evidence);
    const receipts: ActionReceipt[] = [];
    let transferBudget = 64;
    for (const { scope, readAt, result } of message.observations) {
      const receipt: ActionReceipt = { generation: scope.generation, result: "denied" };
      receipts.push(receipt);
      const approval = approvedSnapshot(authority, peer, scope);
      const key = keyOf(peer, scope);
      const prior = next.get(key);
      const mapped = readAt + Math.min(0, received - message.sentAt);
      if (!source(peer, scope) || !approval || readAt < Math.max(approval.readAfter, this.#started)
          || readAt <= (prior?.readAt ?? -1) || mapped + ACTION_FRESH_MS <= now ||
          (!prior && next.size >= SNAPSHOT_SCOPES)) {
        continue;
      }
      const dates = { peer, scope, readAt, confirmedUntil: mapped + ACTION_FRESH_MS, expiresAt: mapped + ACTION_SAVED_MS };
      const full = result.kind === "full" ? result : result.kind === "renew" && prior?.full && actionDigest(prior.full) === result.digest
        ? prior.full : undefined;
      if (!full) {
        next.set(key, { ...dates, full: prior?.full, shown: prior?.shown ?? [], retained: prior?.retained ?? [],
          confirmedUntil: 0, expiresAt: prior?.expiresAt ?? dates.expiresAt, gap: true });
        receipt.result = result.kind === "renew" ? "copy-missing" : "accepted";
        continue;
      }
      if (new Set(full.rows.map(row => row.handle)).size !== full.rows.length) continue;
      const shown: ReportedAction[] = [];
      let gap = full.gap;
      receipt.result = "accepted";
      for (const row of full.rows) {
        const outcome = this.#record(fences, peer, scope, row, readAt, now, target);
        if (outcome === "staged") continue;
        if (outcome === false) {
          gap = true;
          receipt.result = "denied";
          continue;
        }
        if (outcome === true || outcome.result !== "moved") shown.push(row);
        if (outcome !== true && transferBudget > 0) {
          (receipt.transfers ??= []).push(outcome);
          transferBudget--;
        }
      }
      next.set(key, { ...dates, full, shown, gap, retained: gap ? retainMissing(prior, { ...full, rows: shown }, now) : [] });
    }
    if (JSON.stringify([...fences.values()]) !== JSON.stringify([...this.#fences.values()])) {
      folder.write(FILE, JSON.stringify([...fences.values()]));
    }
    this.#fences = fences;
    this.#evidence.clear();
    for (const [key, data] of next) this.#evidence.set(key, data);
    return receipts;
  }

  #record(fences: Map<string, Fence>, owner: string, scope: Scope, row: ReportedAction, readAt: number, now: number, target: Targets): boolean | "staged" | TransferReceipt {
    const key = identityOf(scope, row.handle);
    const before = fences.get(key);
    const askedAt = Date.parse(row.askedAt);
    const content = contentOf(row);
    if (askedAt > readAt || askedAt + ACTION_MAX_AGE_MS <= now) return false;
    if (!before && row.epoch !== 1) return "staged";
    if (!before && fences.size >= MAX_FENCES) return false;
    if (before) {
      if (before.askedAt !== askedAt) return false;
      if (row.epoch < before.epoch) return transferResult(row, "moved");
      if (row.epoch > before.epoch && (row.epoch !== before.epoch + 1 || row.state !== "open" ||
          before.pending?.owner !== owner || before.pending.offer !== row.adoption)) return "staged";
      if ((row.epoch === before.epoch && (before.owner !== owner || before.adoption !== row.adoption)) ||
          row.revision < before.revision || readAt < before.readAt) return false;
      if (row.revision === before.revision && (content !== before.content || !follows(before, row))) return false;
      if (row.revision > before.revision && before.state !== "open" && before.state !== "answered") return false;
    }
    const base = { key, owner, askedAt, content, revision: row.revision, epoch: row.epoch, state: row.state, readAt,
      ...(row.adoption && { adoption: row.adoption }) };
    const destination = row.transfer && row.epoch < 0xffff ? target(scope, row.transfer) : undefined;
    const pending = destination && destination !== owner && row.offer ? { owner: destination, offer: row.offer } : undefined;
    if (before?.revision !== row.revision || before.state !== row.state || before.epoch !== row.epoch ||
        before.pending?.owner !== pending?.owner || before.pending?.offer !== pending?.offer) {
      fences.set(key, { ...base, ...(pending && { pending }) });
    }
    if (row.transfer !== undefined && pending === undefined) return transferResult(row, "cancelled");
    if (row.state === "open" && row.adoption && !row.adopted && row.transfer === undefined) return {
      ...transferResult(row, "adopted"), offer: row.adoption,
    };
    return true;
  }

  view(viewer: string | undefined, base: WorkspaceView, source: LiveSnapshotSource, authority: SnapshotAuthority | undefined): WorkspaceView {
    if (viewer === undefined) return base;
    const now = this.#time();
    const actions = new Map<string, ActionCopy>();
    const aliases = new Set<string>();
    const gaps = new Set<string>();
    for (const { peer, scope, full, shown, retained, gap, confirmedUntil, expiresAt } of this.#evidence.values()) {
      const label = source(peer, scope);
      if (!label || expiresAt <= now || !approvedSnapshot(authority, peer, scope)?.viewers.has(viewer)) continue;
      if (gap || confirmedUntil <= now) gaps.add(scope.project);
      for (const row of full?.rows ?? []) {
        const fence = this.#fences?.get(identityOf(scope, row.handle));
        if (fence?.askedAt === Date.parse(row.askedAt) && fence.epoch > row.epoch) aliases.add(row.legacyId);
      }
      const confirmed = shown.map(row => ({ row, confirmedUntil, expiresAt }));
      for (const { row, confirmedUntil, expiresAt } of [...confirmed, ...retained.map(row => ({ ...row, confirmedUntil: 0 }))]) {
        const key = identityOf(scope, row.handle);
        const fence = this.#fences?.get(key);
        if (fence?.owner !== peer || fence.epoch !== row.epoch || fence.revision !== row.revision ||
            fence.state !== row.state) continue;
        aliases.add(row.legacyId);
        if ((actions.get(key)?.confirmedUntil ?? -1) >= confirmedUntil) continue;
        actions.set(key, { id: row.handle, revision: row.revision, request: row.request, state: row.state, text: row.text,
          legacyId: row.legacyId, replyIn: row.replyIn, source: label, askedAt: Date.parse(row.askedAt),
          confirmedUntil, expiresAt: Math.min(expiresAt, fence.askedAt + ACTION_MAX_AGE_MS), project: scope.project });
      }
    }
    if (!actions.size && !gaps.size && !aliases.size) return base;
    return { ...base, now, actions: [...actions.values()].filter(row => row.expiresAt > now),
      ...(aliases.size > 0 && { actionAliases: [...aliases] }),
      ...(gaps.size > 0 && { actionGaps: [...gaps] }) };
  }

  changeLanes(viewer: string, source: LiveSnapshotSource, authority: SnapshotAuthority | undefined): ChangeLane[] {
    const now = this.#time();
    return (authority?.forViewer?.(viewer) ?? []).flatMap(({ peer, scope }) => {
      if (scope.feed !== "questions" || !source(peer, scope) || !approvedSnapshot(authority, peer, scope)?.viewers.has(viewer)) return [];
      const key = keyOf(peer, scope);
      const evidence = this.#evidence.get(key);
      const fresh = evidence !== undefined && evidence.confirmedUntil > now && evidence.expiresAt > now;
      const facts = fresh ? evidence.shown.flatMap<ChangeFact>(row => {
        const fence = this.#fences?.get(identityOf(scope, row.handle));
        if (fence?.owner !== peer || fence.epoch !== row.epoch || fence.revision !== row.revision || fence.state !== row.state) return [];
        const state = row.state === "open" ? "request" : row.state === "withdrawn" || row.state === "dismissed" ? "ended" : row.state;
        const ref = changeRef.safeParse(row.request.slices[0]);
        return [{ kind: "action", action: row.handle, revision: row.revision, state, ref: ref.success ? ref.data : null,
          askedAt: fence.askedAt, at: Math.min(now, evidence.readAt) }];
      }) : [];
      return [{ scope: createHash("sha256").update(key).digest("hex"), project: scope.project, complete: fresh && !evidence.gap, facts }];
    });
  }
}
