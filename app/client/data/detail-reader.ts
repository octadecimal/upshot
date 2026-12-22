import type { DetailCopy, DetailIndex, DetailPlans } from "../../shared/plan-detail.ts";
import { ConnectionProblem } from "../connection/index.ts";

const REFRESH = 5_000;

export interface DetailSource {
  index: (signal: AbortSignal) => Promise<DetailIndex>;
  copy: (project: string, revision: string, signal: AbortSignal) => Promise<DetailCopy | null>;
}

export interface HeldPlanDetails {
  status: "available" | "incompatible" | "unavailable";
  index: DetailIndex["projects"];
  copies: Readonly<Record<string, { revision: string; plans: DetailPlans }>>;
  loading?: readonly string[];
}

/** The viewer's one in-memory plan read, shared by all mounted views. */
export class DetailReader {
  readonly #source: DetailSource;
  readonly #show: (data: HeldPlanDetails | null) => void;
  readonly #clock: (server: number, tick: number, wall: number) => number;
  #data: HeldPlanDetails | null = null;
  #read: AbortController | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #users = 0;
  #connected = false;
  #lastIndexAt = 0;

  constructor(source: DetailSource, show: (data: HeldPlanDetails | null) => void,
    clock: (server: number, tick: number, wall: number) => number) {
    this.#source = source;
    this.#show = show;
    this.#clock = clock;
  }

  subscribe() {
    if (++this.#users === 1 && this.#connected) this.#refresh();
    return () => {
      // Tab navigation can remove one consumer and mount another in the same commit.
      if (--this.#users === 0) queueMicrotask(() => { if (!this.#users) this.#clear(); });
    };
  }

  connect(connected: boolean) {
    this.#connected = connected;
    if (!connected) {
      this.#lastIndexAt = 0;
      this.#clear();
    }
    else if (this.#users) this.#refresh();
  }

  notice(index: DetailIndex) {
    if (this.#connected && this.#users && index.now >= this.#lastIndexAt) this.#refresh(index);
  }

  expire(now: number) {
    const data = this.#data;
    if (!data) return;
    const expired = new Set(data.index.filter(row => row.expiresAt !== null && row.expiresAt <= now).map(row => row.project));
    if (!expired.size) return;
    this.#publish({ ...data, index: data.index.map(row => expired.has(row.project)
      ? { ...row, revision: null, expiresAt: null, readAt: null, coverage: "unavailable" } : row),
      copies: Object.fromEntries(Object.entries(data.copies).filter(([project]) => !expired.has(project))),
      loading: [...new Set([...data.loading ?? [], ...expired])] });
    // A current read may still be available to this viewer as retained data.
    // Ask immediately and use only the revision the receiver permits now.
    if (this.#connected && this.#users) this.#refresh();
  }

  #publish(data: HeldPlanDetails | null) {
    this.#data = data;
    this.#show(data);
  }

  #clear() {
    clearTimeout(this.#timer);
    this.#read?.abort();
    if (this.#data) this.#publish(null);
  }

  #refresh(notice?: DetailIndex) {
    clearTimeout(this.#timer);
    this.#read?.abort();
    const controller = this.#read = new AbortController();
    void this.#load(controller.signal, notice).finally(() => {
      if (!controller.signal.aborted) this.#timer = setTimeout(() => { this.#refresh(); }, REFRESH);
    });
  }

  async #load(signal: AbortSignal, notice?: DetailIndex) {
    const active = () => !signal.aborted;
    const tick = performance.now(), wall = Date.now();
    let index: DetailIndex;
    try {
      index = notice ?? await this.#source.index(signal);
    } catch (error) {
      if (active()) {
        const previous = this.#data;
        if (previous && error instanceof ConnectionProblem && error.reason === "unreachable") {
          this.#publish({ ...previous, loading: [], status: "unavailable" });
        } else this.#publish({ index: [], copies: {},
          status: error instanceof ConnectionProblem && error.code === "not-found" ? "incompatible" : "unavailable" });
      }
      return;
    }
    if (!active() || index.now < this.#lastIndexAt) return;
    this.#lastIndexAt = index.now;
    const now = this.#clock(index.now, tick, wall);
    const copies: Record<string, { revision: string; plans: DetailPlans }> = {};
    const valid = index.projects.filter(row => row.revision !== null && row.expiresAt !== null && row.expiresAt > now);
    for (const row of valid) {
      const old = this.#data?.copies[row.project];
      if (!old) continue;
      if (old.revision === row.revision) copies[row.project] = old;
    }
    const data = { index: index.projects.map(row => row.expiresAt !== null && row.expiresAt <= now
      ? { ...row, revision: null, expiresAt: null, readAt: null, coverage: "unavailable" as const } : row),
      copies, loading: valid.filter(row => !copies[row.project]).map(row => row.project), status: "available" as const };
    this.#publish(data);
    for (const row of valid) {
      if (copies[row.project] || row.revision === null) continue;
      const started = performance.now(), asked = Date.now();
      const answer = await this.#source.copy(row.project, row.revision, signal).catch(() => null);
      if (!active()) return;
      const latest = this.#data;
      if (!latest) continue;
      const loading = latest.loading?.filter(project => project !== row.project) ?? [];
      const selected = answer?.project;
      const matches = answer && selected?.project === row.project && selected.revision === row.revision && selected.source === row.source
        && selected.coverage !== "unavailable" && selected.expiresAt !== null && selected.expiresAt > this.#clock(answer.now, started, asked);
      if (!matches) {
        this.#publish({ ...latest, loading });
        continue;
      }
      // A POST may land after a renewal (or the current copy became retained).
      this.#publish({ ...latest, loading, index: latest.index.map(entry => entry.project === row.project ? selected : entry),
        copies: { ...latest.copies, [row.project]: { revision: row.revision, plans: answer.plans } } });
    }
  }
}
