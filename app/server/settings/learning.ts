import { z } from "zod";

import { openLearningStore } from "../library/index.ts";

const countSchema = z.number();

/** One finished task, in the form of the 3.x library. */
export interface Outcome {
  projectId: string;
  taskId: string;
  role: string;
  taskClass: string;
  difficulty: string;
  modelRevision: string;
  result: "accepted" | "rejected" | "infrastructure-failure";
  attempts: number;
  rework: number;
}

/** The store of local results in `~/.upshot-learning/`, which agents fill through the 3.x library. */
export class LearningSettings {
  readonly #home: string;

  constructor(home: string) {
    this.#home = home;
  }

  setEnabled(enabled: boolean): void {
    openLearningStore(this.#home).setEnabled(enabled);
  }

  /** Deletes the results of one project, and says how many there were. */
  forget(project: string): number {
    return countSchema.parse(openLearningStore(this.#home).forgetProject(project));
  }

  /** Deletes every result. Whether it records stays as it was. */
  reset(): number {
    return countSchema.parse(openLearningStore(this.#home).reset());
  }

  /** Turns it on and records these results, for the demo. */
  fill(outcomes: readonly Outcome[]): void {
    const store = openLearningStore(this.#home);
    store.setEnabled(true);
    for (const outcome of outcomes) store.record(outcome);
  }
}
