import { EXIT_CODES, type Ending } from "../ending/index.ts";
import { buildOf, type EndReason, hasFailed, type StartupState } from "../installed/index.ts";

/** A build that crashes this often within this time is given up. */
const MOST_CRASHES = 5;
const CRASH_WINDOW = 10 * 60 * 1000;
const FIRST_PAUSE = 1000;
/** How often the launcher looks again while another server holds the lock, such as one that is still stopping. */
const MOST_REFUSALS = 60;

/** What a server says that no other start and no other build can cure. */
const DATA_REASONS = new Map<number | null, EndReason>([
  [EXIT_CODES.newer, "data-newer"],
  [EXIT_CODES.unreadable, "data-unreadable"],
  [EXIT_CODES.unsafe, "data-unsafe"],
]);

export interface Surroundings {
  /** The installed state, as it is now. */
  readonly read: () => StartupState;
  readonly change: (change: (state: StartupState) => StartupState) => Promise<StartupState>;
  /** Whether a copy's files are whole. */
  readonly isIntact: (copy: string) => boolean;
  /** Runs the server of a copy until it ends. */
  readonly run: (copy: string) => Promise<Ending>;
  readonly pause: (length: number) => Promise<unknown>;
  readonly now: () => number;
  readonly log: (event: string, details?: { code?: string; count?: number }) => void;
}

/**
 * Keeps the current copy's server running until the person stops it, or until nothing is left to start. It
 * decides from the installed state before every start, so a command changes what runs by changing that state.
 */
export async function keepRunning({ read, change, isIntact, run, pause, now, log }: Surroundings): Promise<void> {
  let crashes: number[] = [];
  let crashing: string | null = null;
  let refusals = 0;

  /** Records why nothing runs any more. False means that a command chose another copy or a stop meanwhile. */
  const hasGivenUp = async (copy: string, reason: EndReason) => {
    const ended = { at: now(), reason };
    const state = await change((before) => (before.current === copy && before.wanted ? { ...before, ended } : before));
    if (state.ended !== ended) return false;
    log("gave-up", { code: reason });
    return true;
  };

  for (;;) {
    const { wanted, current } = read();
    if (!wanted || current === null) return;
    const problem = problemOf(read(), current, isIntact);
    if (problem !== null) {
      const { current: next } = await change((state) => goBack(state, current, isIntact));
      if (next !== current) {
        log("went-back", { code: problem });
        continue;
      }
      if (await hasGivenUp(current, problem)) return;
      continue;
    }

    log("starting");
    const { code, reason } = await run(current);
    if (code === EXIT_CODES.stopped) return;
    if (code === EXIT_CODES.handedOver) continue;
    if (code === EXIT_CODES.alreadyRunning) {
      refusals += 1;
      if (refusals < MOST_REFUSALS) {
        await pause(FIRST_PAUSE);
        continue;
      }
      if (await hasGivenUp(current, "other-server")) return;
      refusals = 0;
      continue;
    }

    refusals = 0;
    const at = now();
    const build = buildOf(current).build;
    crashes = [...(crashing === current ? crashes : []), at].filter((crash) => crash > at - CRASH_WINDOW);
    crashing = current;
    const crash = { at, build, reason };
    log("server-crashed", { code: reason, count: crashes.length });
    await change((state) => (state.current === null ? state : { ...state, lastCrash: crash }));
    if (crashes.length < MOST_CRASHES) {
      await pause(FIRST_PAUSE * 2 ** (crashes.length - 1));
      continue;
    }
    const dataReason = DATA_REASONS.get(code);
    if (dataReason !== undefined) {
      if (await hasGivenUp(current, dataReason)) return;
      continue;
    }
    crashes = [];
    log("build-failed", { code: reason });
    await change((state) => (hasFailed(state, build) ? state : { ...state, failed: [...state.failed, crash] }));
  }
}

/** Why a copy must not start, or null when it may. */
function problemOf(state: StartupState, copy: string, isIntact: (copy: string) => boolean): "crashed" | "damaged" | null {
  if (hasFailed(state, buildOf(copy).build)) return "crashed";
  return isIntact(copy) ? null : "damaged";
}

/** Points to the previous copy, once, unless a command chose another one meanwhile or that copy cannot start either. */
function goBack(state: StartupState, from: string, isIntact: (copy: string) => boolean): StartupState {
  const { current, previous } = state;
  if (current !== from || previous === null || problemOf(state, previous, isIntact) !== null) return state;
  return { ...state, current: previous, previous: null };
}
