import { HISTORY_AGE, type HistoryEvent } from "../../shared/timeline-history.ts";
import { SAMPLE_FRESH_MS, type Sample } from "../protocol/index.ts";

export type SampleSpan = Extract<HistoryEvent, ["sample", ...unknown[]]>;
export interface SampleEvidence {
  sample: Sample;
  spans: SampleSpan[];
  continuous: boolean;
}

const MAX_GROUPS = 1024;
const MAX_SPANS = 32;

/** Holds only the original clocks of locally verified observations. */
export class HistorySamples {
  readonly #groups = new Map<string, SampleEvidence>();
  #lostGroups = 0;
  #lostEvents = 0;
  #lastLoss = 0;
  #uncheckedAt: number | undefined;

  observe(samples: readonly Sample[], now: number, missing: boolean): void {
    this.#prune(now);
    // Earlier unrecorded activity cannot be recovered on first enable or after a restart.
    if (missing || this.#uncheckedAt === undefined) this.#uncheckedAt = now;
    const present = new Set<string>();
    for (const sample of samples) {
      const { attemptId, sessionKey, checkout, observedAt, state, executionEnvironment, crossEnvironmentParent } = sample;
      if (observedAt > now || now - observedAt >= SAMPLE_FRESH_MS) continue;
      const key = JSON.stringify([attemptId, sessionKey, checkout, executionEnvironment, crossEnvironmentParent]);
      present.add(key);
      const prior = this.#groups.get(key);
      const last = prior?.spans.at(-1);
      if (last && observedAt <= last[2]) continue;
      const group = prior ?? { sample, spans: [], continuous: false };
      if (prior?.continuous && last?.[3] === state && observedAt - last[2] < SAMPLE_FRESH_MS) last[2] = observedAt;
      else group.spans.push(["sample", observedAt, observedAt, state]);
      group.continuous = !missing;
      group.sample = sample;
      const removed = group.spans.length > MAX_SPANS ? group.spans.shift() : undefined;
      if (removed) this.#omit(0, 1, removed[2]);
      this.#groups.set(key, group);
    }
    for (const [key, group] of this.#groups) if (!present.has(key) || missing) group.continuous = false;
    if (this.#groups.size > MAX_GROUPS) {
      const oldest = [...this.#groups].sort(([, a], [, b]) => a.sample.observedAt - b.sample.observedAt);
      for (const [key, group] of oldest.slice(0, this.#groups.size - MAX_GROUPS)) {
        this.#omit(1, group.spans.length, group.sample.observedAt);
        this.#groups.delete(key);
      }
    }
  }

  #omit(groups: number, events: number, at: number): void {
    this.#lostGroups += groups;
    this.#lostEvents += events;
    this.#lastLoss = Math.max(this.#lastLoss, at);
  }

  #prune(now: number): void {
    const cutoff = now - HISTORY_AGE;
    for (const [key, group] of this.#groups) {
      group.spans = group.spans.filter(span => span[2] > cutoff);
      if (!group.spans.length) this.#groups.delete(key);
    }
    if (this.#lastLoss <= cutoff) this.#lostGroups = this.#lostEvents = this.#lastLoss = 0;
  }

  read(now: number) {
    this.#prune(now);
    return { samples: [...this.#groups.values()].map(row => ({ ...row,
      spans: row.spans.map(([kind, first, last, state]): SampleSpan => [kind, first, last, state]) })),
      missing: Number(this.#uncheckedAt !== undefined && now - this.#uncheckedAt < HISTORY_AGE),
      omittedGroups: this.#lostGroups, omittedEvents: this.#lostEvents };
  }
}
