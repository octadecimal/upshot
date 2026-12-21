import { randomUUID } from "node:crypto";

import type { z } from "zod";

import { SUMMARY_CONSENT, SUMMARY_LIFETIME, type SummaryView } from "../../shared/plan-summary.ts";
import { activeSummaryGrant, type Grant, type MachineStore, ownedSummaryGrant, peerId, type ReceiverProject, requireRevision, type State, summaryEligible } from "./state.ts";
import { summaryRevision } from "./summary-source.ts";
import { sameProject, type request } from "./wire.ts";

type SummaryRequest = Extract<z.infer<typeof request>, { action: "summary-check" | "summary-update" }>;
const MAX_SKEW = 5_000;
const off: SummaryView = { coverage: "off", source: null, lastRead: null, expiresAt: null, plans: [] };

interface Sample {
  generation: string;
  readAt: number;
  lastRead: number | null;
  deadline: number;
  deadlineTick: number;
  plans: SummaryView["plans"] | null;
  stale: boolean;
}

export class PlanSummaries {
  readonly #samples = new Map<string, Sample>();
  readonly #store: MachineStore;
  readonly #now: () => number;
  readonly #tick: () => number;

  constructor(store: MachineStore, now: () => number, tick: () => number) {
    this.#store = store;
    this.#now = now;
    this.#tick = tick;
  }

  clear(): void { this.#samples.clear(); }

  select(id: string, grantId: string | null, previous: string | null, expected?: string): void {
    this.#store.change(state => {
      requireRevision(state, expected);
      const project = state.receiverProjects?.find(one => one.id === id);
      if (!project) throw new Error("Choose a project on the private receiver.");
      if ((project.summarySource?.generation ?? null) !== previous) throw new Error("The plan source changed. Review the current selection.");
      if (grantId === null) {
        delete project.summarySource;
        return;
      }
      if (project.summarySource?.grant === grantId && activeSummaryGrant(state, project)) throw new Error("This grant is already the plan source.");
      const grant = state.grants.find(one => one.id === grantId);
      if (!summaryEligible(state, project, grant) || grant.summaryPermission?.consentVersion !== SUMMARY_CONSENT) {
        throw new Error("Choose an active project grant with current plan summary consent on its PC.");
      }
      project.summarySource = { grant: grantId, generation: randomUUID(), consentVersion: SUMMARY_CONSENT, permissionRevision: grant.summaryPermission.revision };
    });
    this.#samples.delete(id);
  }

  apply(state: State, grant: Grant, message: SummaryRequest, version: number | null) {
    if (version !== 1) return { status: "update-required" } as const;
    if (grant.approval !== message.approval || !sameProject(grant.sender, message.project) || !sameProject(grant.receiver, message.receiver)) {
      return { status: "consent-required" } as const;
    }
    const project = state.receiverProjects?.find(one => sameProject(one, grant.receiver) && one.senders.includes(peerId(grant.peer)));
    if (!project) return { status: "project-unavailable" } as const;
    if (message.action === "summary-check") {
      const current = grant.summaryPermission;
      const { permission } = message;
      if (permission.revision > (current?.revision ?? 0)) grant.summaryPermission = permission;
      const saved = grant.summaryPermission;
      if (!permission.enabled && saved?.enabled === false && saved.revision === permission.revision) {
        return { status: "summary-withdrawn", revision: permission.revision } as const;
      }
      if (permission.revision !== saved?.revision || !saved.enabled || saved.consentVersion !== SUMMARY_CONSENT
          || permission.consentVersion !== SUMMARY_CONSENT) return { status: "consent-required" } as const;
      const source = project.summarySource;
      if (source?.grant === grant.id && source.consentVersion !== SUMMARY_CONSENT) return { status: "consent-required" } as const;
      const generation = activeSummaryGrant(state, project)?.id === grant.id ? source?.generation ?? null : null;
      return { status: "summary-selection", generation } as const;
    }
    const source = project.summarySource;
    if (source?.generation !== message.generation || source.permissionRevision !== message.permissionRevision
        || activeSummaryGrant(state, project)?.id !== grant.id) {
      return { status: "summary-selection", generation: null } as const;
    }
    const { snapshot, sentAt } = message;
    const now = this.#now();
    const last = this.#samples.get(project.id);
    const prior = last?.generation === source.generation ? last : undefined;
    if (Math.abs(sentAt - now) > MAX_SKEW || snapshot.readAt > sentAt
        || snapshot.readAt > now + MAX_SKEW || snapshot.readAt <= now - SUMMARY_LIFETIME
        || snapshot.readAt <= (prior?.readAt ?? -1)
        || (snapshot.coverage === "available" && snapshot.revision !== summaryRevision(snapshot.plans))) {
      return { status: "summary-unavailable" } as const;
    }
    const available = snapshot.coverage === "available";
    const deadline = Math.min(snapshot.readAt, now) + SUMMARY_LIFETIME;
    this.#samples.set(project.id, {
      generation: source.generation, readAt: snapshot.readAt,
      lastRead: available ? snapshot.readAt : prior?.lastRead ?? null,
      deadline, deadlineTick: this.#tick() + deadline - now,
      plans: available ? snapshot.plans : null, stale: false,
    });
    return { status: "accepted" } as const;
  }

  prune(state: State): void {
    for (const [id, sample] of this.#samples) {
      const project = state.receiverProjects?.find(one => one.id === id);
      if (project?.summarySource?.generation !== sample.generation || !activeSummaryGrant(state, project)) this.#samples.delete(id);
    }
  }

  view(state: State, project: ReceiverProject): SummaryView {
    const grant = ownedSummaryGrant(state, project);
    const source = state.peers.find(peer => peer.key === grant?.peer)?.label;
    if (!source) return off;
    if (!activeSummaryGrant(state, project)) return { ...off, source, coverage: "consent-required" };
    const sample = this.#samples.get(project.id);
    if (!sample || sample.generation !== project.summarySource?.generation) {
      return { ...off, source, coverage: "unavailable" };
    }
    const now = this.#now();
    const expiry = Math.min(sample.deadline, Math.floor(now + sample.deadlineTick - this.#tick()));
    if (expiry <= now) {
      sample.stale = true;
      sample.plans = null;
    }
    return {
      coverage: sample.plans !== null ? "available" : sample.stale ? "stale" : "unavailable",
      // Failed reads expire too. A source that has sent no read has no expiry.
      source, lastRead: sample.lastRead, expiresAt: sample.stale ? null : expiry, plans: sample.plans ?? [],
    };
  }
}
