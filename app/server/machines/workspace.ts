import {
  currentSnapshots, type QuestionSource, type SavedSnapshot, SNAPSHOT_BYTES, SNAPSHOT_SCOPES, SNAPSHOT_SKEW,
  type SnapshotPublication, snapshotDeadline, snapshotPublication, type SnapshotScope, snapshotScope, snapshotViewKey, type WorkspaceView,
} from "../../shared/receiver-workspace.ts";
import { SNAPSHOT_DISCLOSURE, snapshotDestination } from "../../shared/snapshot-consent.ts";
import { liveBinding, livePeer } from "./snapshot-records.ts";
import type { State } from "./state.ts";

export interface SnapshotApproval {
  readonly scope: SnapshotScope;
  readonly viewers: ReadonlySet<string>;
  readonly readAfter: number;
}

/** Both ends look up the current approval. The wire message supplies no authority. */
export interface SnapshotAuthority {
  lookup: (peer: string, scope: SnapshotScope) => SnapshotApproval | undefined;
  /** A narrowed audience can keep its existing copy until a fresh read or its original deadline. */
  retained?: (peer: string, scope: SnapshotScope) => SnapshotApproval | undefined;
  forViewer?: (viewer: string) => readonly { peer: string; scope: SnapshotScope }[];
}

export function approvedSnapshot(lookup: SnapshotAuthority | undefined, peer: string, scope: SnapshotScope) {
  const requested = snapshotScope.safeParse(scope);
  return requested.success ? checkedApproval(lookup?.lookup(peer, requested.data), requested.data) : undefined;
}

/** Retained approvals may only narrow access to a copy that was already admitted. */
export function visibleSnapshot(authority: SnapshotAuthority | undefined, peer: string, scope: SnapshotScope) {
  return approvedSnapshot(authority, peer, scope) ?? checkedApproval(authority?.retained?.(peer, scope), scope);
}

function checkedApproval(approval: SnapshotApproval | undefined, scope: SnapshotScope) {
  const requested = snapshotScope.safeParse(scope);
  if (!requested.success) return undefined;
  const checked = snapshotScope.safeParse(approval?.scope);
  return approval && approval.viewers.size > 0 && checked.success
    && JSON.stringify(checked.data) === JSON.stringify(requested.data) ? approval : undefined;
}

export function checkedPublication(input: unknown): SnapshotPublication | undefined {
  const parsed = snapshotPublication.safeParse(input);
  if (parsed.success && Buffer.byteLength(JSON.stringify(parsed.data)) <= SNAPSHOT_BYTES) return parsed.data;
  return undefined;
}

interface Entry {
  peer: string;
  scope: SnapshotScope;
  observed: number;
  copy: SavedSnapshot | null;
  viewers: ReadonlySet<string>;
  status: "missing" | "failed" | "expired" | "available";
  renewal?: SnapshotScope;
}
export type LiveSnapshotSource = (peer: string, scope: SnapshotScope) => string | undefined;
export type WorkspaceAdmission = "accepted" | "workspace-denied" | "workspace-capacity";

function keyOf(peer: string, scope: SnapshotScope) {
  return JSON.stringify([peer, scope.relationship, snapshotDestination(scope)]);
}

export class ReceiverWorkspace {
  readonly #entries = new Map<string, Entry>();
  readonly #started: number;
  #clock: { wall: number; tick: number };
  readonly #wall: () => number;
  readonly #tick: () => number;
  readonly #authority: SnapshotAuthority | undefined;

  constructor(wall: () => number, tick: () => number, authority?: SnapshotAuthority) {
    this.#wall = wall;
    this.#tick = tick;
    this.#authority = authority;
    this.#started = wall();
    this.#clock = { wall: this.#started, tick: tick() };
  }

  #now() {
    const tick = this.#tick();
    const wall = Math.max(this.#wall(), this.#clock.wall + Math.max(0, tick - this.#clock.tick));
    this.#clock = { wall, tick };
    return Math.floor(wall);
  }

  clear(): void {
    for (const entry of this.#entries.values()) {
      entry.copy = null;
      entry.status = "missing";
      delete entry.renewal;
    }
  }

  occupied(state: State): ReadonlySet<string> {
    const occupied = new Set(this.#entries.keys());
    for (const row of state.snapshots?.rows ?? []) {
      if (row.retired || row.offer.disclosureVersion !== SNAPSHOT_DISCLOSURE
        || livePeer(state, row)?.role !== "receive" || !liveBinding(state, row, row.selection?.scope)) continue;
      occupied.add(row.selection ? keyOf(row.peer, row.selection.scope) : row.offer.id);
    }
    return occupied;
  }

  prune(source: LiveSnapshotSource, authority = this.#authority): void {
    const now = this.#now();
    for (const [key, entry] of this.#entries) {
      if (!source(entry.peer, entry.scope) || !visibleSnapshot(authority, entry.peer, entry.scope)) this.#entries.delete(key);
      else if (entry.copy && entry.copy.expiresAt <= now) {
        entry.copy = null;
        entry.status = "expired";
        delete entry.renewal;
      }
    }
  }

  accept(peer: string, input: unknown, source: LiveSnapshotSource, historySlots = 0, state?: State, authority = this.#authority): WorkspaceAdmission {
    this.prune(source, authority);
    const message = checkedPublication(input);
    if (!message) return "workspace-denied";
    const { scope, sentAt, result } = message;
    const label = source(peer, scope);
    const approval = approvedSnapshot(authority, peer, scope);
    if (!label || !approval) return "workspace-denied";
    const received = this.#wall();
    const now = this.#now();
    if (Math.abs(received - sentAt) > SNAPSHOT_SKEW || result.readAt < Math.max(this.#started, approval.readAfter) || result.readAt > sentAt) return "workspace-denied";
    const key = keyOf(peer, scope);
    const previous = this.#entries.get(key);
    if (previous && result.readAt <= previous.observed) return "workspace-denied";
    const occupied = state ? this.occupied(state) : this.#entries;
    if (!occupied.has(key) && occupied.size + historySlots >= SNAPSHOT_SCOPES) return "workspace-capacity";
    const sameGeneration = previous?.scope.generation === scope.generation;
    const viewers = sameGeneration ? previous.viewers : new Set(approval.viewers);
    if (result.kind === "failed") {
      if (previous && !sameGeneration) {
        if (scope.feed !== "questions") return "workspace-denied";
        if (previous.copy) {
          // Narrowing preserves the original audience check and expiry for the copy.
          this.#entries.set(key, { ...previous, observed: result.readAt, renewal: scope });
          return "accepted";
        }
      }
      const copy = previous?.copy ? { ...previous.copy, refresh: "unknown" as const } : null;
      this.#entries.set(key, { peer, scope, observed: result.readAt, copy, viewers, status: "failed" });
      return "accepted";
    }
    const expiresAt = snapshotDeadline(result, sentAt, received);
    if (expiresAt <= now) return "workspace-denied";
    const dates = { source: label, lastRead: result.readAt, expiresAt, refresh: "ok" as const };
    let copy: SavedSnapshot;
    if (scope.feed === "plans" && result.kind === "plans") copy = { ...dates, kind: "plans", project: scope.project, plans: result.plans };
    else if (scope.feed === "questions" && result.kind === "questions") {
      // Preserve the original question deadline, capped by the sender's remaining time.
      const questions = result.questions.map(question => ({ ...question,
        deadline: question.deadline === null ? null : question.deadline + Math.min(0, received - sentAt),
      })).filter(question => question.deadline === null || question.deadline > now);
      copy = { ...dates, kind: "questions", project: scope.project, questions };
    } else if (scope.feed === "quota" && result.kind === "quota") {
      copy = { ...dates, kind: "quota", pool: scope.pool, window: scope.window, reading: result.reading };
    } else return "workspace-denied";
    this.#entries.set(key, { peer, scope, observed: result.readAt, copy, viewers, status: "available" });
    return "accepted";
  }

  view(viewer: string | undefined, source: LiveSnapshotSource, authority = this.#authority, details = false): WorkspaceView {
    this.prune(source, authority);
    return this.#view(viewer, this.#now(), source, authority, details).view;
  }

  views(viewers: readonly string[], source: LiveSnapshotSource, authority = this.#authority) {
    const now = this.#now();
    this.prune(source, authority);
    return new Map(viewers.map(viewer => {
      const { view, questionRevision, questionCopies } = this.#view(viewer, now, source, authority, true);
      return [viewer, { ...view, questionRevision, questionCopies }];
    }));
  }

  #view(viewer: string | undefined, now: number, source: LiveSnapshotSource, authority: SnapshotAuthority | undefined, details: boolean) {
    const availability: WorkspaceView["availability"] = { plans: "off", questions: "off", quota: "off" };
    const sources = new Map<string, { row: QuestionSource; generation: string }>();
    const copies = new Map<string, string[]>();
    const rows: SavedSnapshot[] = [];
    if (viewer !== undefined) {
      for (const { peer, scope } of authority?.forViewer?.(viewer) ?? []) {
        if (!approvedSnapshot(authority, peer, scope)?.viewers.has(viewer)) continue;
        const label = source(peer, scope);
        if (!label) continue;
        availability[scope.feed] = "unknown";
        if (details && scope.feed === "questions") sources.set(keyOf(peer, scope), {
          row: { source: label, project: scope.project, status: "missing" }, generation: scope.generation,
        });
      }
      for (const [key, entry] of this.#entries) {
        const { peer, scope, copy, viewers, renewal } = entry;
        if (!viewers.has(viewer)) continue;
        const label = source(peer, scope);
        if (!label) continue;
        const approval = approvedSnapshot(authority, peer, scope);
        if (!(approval ?? checkedApproval(authority?.retained?.(peer, scope), scope))?.viewers.has(viewer)) continue;
        if (availability[scope.feed] === "off") availability[scope.feed] = "unknown";
        const failedRenewal = details && renewal !== undefined && approvedSnapshot(authority, peer, renewal)?.viewers.has(viewer);
        const [snapshot] = copy ? currentSnapshots([{ ...copy, source: label }], now) : [];
        if (snapshot) rows.push(failedRenewal ? { ...snapshot, refresh: "unknown" } : snapshot);
        if (details && scope.feed === "questions") {
          if (snapshot?.kind === "questions") {
            const copyKey = snapshotViewKey(snapshot);
            const generations = copies.get(copyKey) ?? [];
            generations.push(scope.generation);
            copies.set(copyKey, generations);
          }
          const status = copy && !snapshot ? "expired" : failedRenewal ? "failed"
            : entry.status === "expired" || approval ? entry.status : "missing";
          sources.set(key, { row: { source: label, project: scope.project,
            status: status === "available" && snapshot?.kind === "questions" && snapshot.questions.length === 0 ? "empty" : status },
          generation: sources.get(key)?.generation ?? scope.generation });
        }
      }
    }
    for (const row of rows) availability[row.kind] = "last-known";
    const questionSources = [...sources.values()];
    const questionCopies = [...copies].sort(([left], [right]) => left.localeCompare(right))
      .map(([key, generations]) => [key, generations.sort().join(",")] as const);
    return { view: { now, availability, snapshots: rows, ...(details && { questionSources: questionSources.map(({ row }) => row) }) },
      questionRevision: JSON.stringify(questionSources), questionCopies };
  }
}
