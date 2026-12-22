import type { Section, StreamEvent } from "../../shared/sections.ts";
import { currentSnapshots, snapshotViewKey, type WorkspaceView } from "../../shared/receiver-workspace.ts";
import { currentHistory, type HistoryCopy, historyEvidenceDeadline, type HistoryIndex } from "../../shared/timeline-history.ts";
import { ConnectionProblem, type Reason } from "../connection/index.ts";
import { DetailReader, type DetailSource } from "./detail-reader.ts";
import { isKept, type SavedData } from "./saved.ts";
import { clear, currentData, currentSections, replaceAll, replaceOne, show, type StreamState } from "./store.ts";

const SECOND = 1000;
/** The server sends a heartbeat every 15 seconds. This long without any event means that it is gone. */
const SILENCE = 40 * SECOND;
/** A stream that was heard within this time is left alone when somebody looks at the page again. */
const FRESH = 20 * SECOND;
const LONGEST_PAUSE = 30 * SECOND;
/** A browser allows few connections to one server, so a tab that nobody looks at gives its stream back. */
const HIDDEN_FOR = 60 * SECOND;
const CLOCK_STEP = 10 * SECOND;
const SAVE_AFTER = 5 * SECOND;
const SAVE_AGAIN = 60 * SECOND;
const WORKSPACE_REFRESH = 5 * SECOND;

/** States that only the person can end, by signing in again. */
const RESTING: ReadonlySet<StreamState> = new Set(["sign-in-needed", "signed-out"]);

export interface Source {
  /** Opens the stream. It throws a `ConnectionProblem`, and ends when the server closes it or `leaving` is aborted. */
  events: (leaving: AbortSignal) => AsyncIterable<StreamEvent>;
  /** The build that this page came from, or null when it is not known. */
  build: string | null;
  saved: SavedData;
  workspace?: (signal: AbortSignal) => Promise<WorkspaceView>;
  details?: DetailSource;
  history?: {
    index: (signal: AbortSignal) => Promise<HistoryIndex>;
    copy: (scope: string, revision: string, signal: AbortSignal) => Promise<HistoryCopy | null>;
  };
}

/** Keeps the page's one copy of the server's data current, and knows what to say when it cannot. */
export class LiveData {
  readonly #source: Source;
  /** The stream that is open or being opened. */
  #attempt: AbortController | null = null;
  /** Settles what `connect` gave once the attempt is live or lost. */
  #answered: (value: undefined) => void = () => undefined;
  #answer: Promise<undefined> = Promise.resolve(undefined);
  #failures = 0;
  #isAsleep = false;
  /** The last revision of each section on this connection, also of one that is gone, because it may come back. */
  #revisions = new Map<string, number>();
  /** By this device's clock: when the attempt last gave a sign, when the server was last heard, and when the copy was written. */
  #signAt = 0;
  #heardAt: number | null = null;
  #savedAt = 0;
  /** How far the server's clock is ahead of this one, or the moment at which the demo's clock stands. */
  #ahead = 0;
  #clockAnchor = { server: 0, tick: 0 };
  #expiry: Timer;
  #standsAt: number | null = null;
  #clock: Timer;
  #retry: Timer;
  #silence: Timer;
  #hiding: Timer;
  #saving: Timer;
  #workspacePoll: Timer;
  #workspaceRead: AbortController | undefined;
  #questionCoverageReported = false;
  #workspaceClock = { server: 0, tick: 0, wall: 0 };
  #receiverTime = 0;
  #historyProject: string | null | undefined;
  #historyPoll: Timer;
  #historyRead: AbortController | undefined;
  readonly #details: DetailReader | undefined;

  constructor(source: Source) {
    this.#source = source;
    if (source.details) this.#details = new DetailReader(source.details, planDetails => {
      show({ planDetails });
      this.#scheduleExpiry();
    }, (server, tick, wall) => {
      this.#advanceWorkspaceClock(server, tick, wall);
      return this.#workspaceNow();
    });
  }

  watchPlanDetails(): (() => void) | undefined { return this.#details?.subscribe(); }

  reconnectForPlanDetails() {
    if (currentData().stream !== "live") return;
    this.#turn("reconnecting");
    void this.#open();
  }

  /** Shows what this browser kept, then opens the stream. */
  start(): void {
    const copy = this.#source.saved.read(Date.now());
    if (copy !== null) {
      const { heardAt, contactAt, isDemo, sections } = copy;
      this.#heardAt = heardAt;
      this.#setClock(contactAt, heardAt, isDemo);
      show({ contactAt, isDemo });
      replaceAll(sections);
    }
    this.#tick();
    void this.connect();
  }

  /** Opens the stream now, unless it is open. The promise ends when it is live, or when the attempt failed. */
  connect(): Promise<void> {
    return this.#attempt === null ? this.#open() : this.#answer;
  }

  /** Only Timeline opts into history reads. A null project requests every visible project. */
  setHistoryProject(project: string | null | undefined): void {
    if (!this.#source.history || project === this.#historyProject) return;
    this.#stopHistory();
    this.#historyProject = project;
    if (this.#attempt && project !== undefined) void this.#readHistory(this.#attempt);
  }

  #stopHistory(): void {
    clearTimeout(this.#historyPoll);
    this.#historyRead?.abort();
    if (currentData().history.length || currentData().historySources !== null) show({ history: [], historySources: null });
  }

  /** Takes over what another request found out about the server. */
  report(reason: Reason): void {
    if (reason === "sign-in-needed" || reason === "signed-out") {
      if (!RESTING.has(currentData().stream)) this.#lose(reason);
    } else if (reason !== "refused" && currentData().stream === "live") {
      this.#turn(reason);
      void this.#open();
    }
  }

  /** Says whether somebody can see the page. */
  setVisible(isVisible: boolean): void {
    clearTimeout(this.#hiding);
    if (isVisible) {
      this.#isAsleep = false;
      this.#look();
    } else {
      // A phone may end a hidden page at any time, so this is the last sure moment to save.
      this.#save();
      this.#hiding = setTimeout(() => { this.#sleep(); }, HIDDEN_FOR);
    }
  }

  /** The network returned. */
  wake(): void {
    if (!this.#isAsleep) this.#look();
  }

  /** Ends the stream and deletes the data, here and in the browser's storage. */
  forget(): void {
    this.#close();
    clearInterval(this.#clock);
    clearTimeout(this.#expiry);
    clearTimeout(this.#hiding);
    clearTimeout(this.#saving);
    this.#clock = this.#saving = undefined;
    this.#failures = 0;
    this.#heardAt = null;
    clear("signed-out");
    this.#source.saved.delete();
  }

  #open(): Promise<void> {
    this.#close();
    const attempt = new AbortController();
    this.#attempt = attempt;
    ({ promise: this.#answer, resolve: this.#answered } = Promise.withResolvers<undefined>());
    if (RESTING.has(currentData().stream)) show({ stream: "connecting" });
    this.#clock ??= setInterval(() => { this.#tick(); }, CLOCK_STEP);
    this.#expectMore();
    void this.#read(attempt);
    return this.#answer;
  }

  #close(): void {
    const attempt = this.#attempt;
    this.#attempt = null;
    clearTimeout(this.#retry);
    clearTimeout(this.#silence);
    clearTimeout(this.#workspacePoll);
    this.#workspaceRead?.abort();
    this.#stopHistory();
    this.#details?.connect(false);
    attempt?.abort();
    this.#answered(undefined);
  }

  async #read(attempt: AbortController): Promise<void> {
    let problem = new ConnectionProblem("unreachable");
    try {
      const first: Section[] = [];
      let hello: Extract<StreamEvent, { event: "hello" }> | null = null;
      for await (const event of this.#source.events(attempt.signal)) {
        if (this.#attempt !== attempt) return;
        this.#hear();
        if (event.event === "hello") {
          hello = event;
          this.#revisions = new Map();
          this.#setClock(Date.parse(event.now), Date.now(), event.isDemo);
        } else if (event.event === "section") {
          if (!this.#isNext(event.section)) break;
          if (currentData().stream === "live") this.#change(event.section);
          else first.push(event.section);
        } else if (event.event === "ready" && hello !== null) {
          this.#goLive(first, hello.isDemo, hello.build);
        } else if (event.event === "heartbeat") {
          this.#failures = 0;
          if (Date.now() - this.#savedAt >= SAVE_AGAIN) this.#save();
        } else if (event.event === "plan-detail") {
          this.#details?.notice(event.index);
        } else if (event.event === "workspace" && this.#source.workspace && currentData().stream === "live") {
          const workspace = currentData().workspace;
          if (workspace) {
            const { questionSources, ...held } = workspace;
            const visible = new Set(event.visible);
            const questionKeysVerified = event.questionCoverageUnchanged !== undefined || !this.#questionCoverageReported;
            const snapshots = held.snapshots.filter(row => visible.has(snapshotViewKey(row)) && (row.kind !== "questions" || questionKeysVerified));
            const coverage = event.questionCoverageUnchanged ? questionSources : undefined;
            const next = { ...held, snapshots, ...(coverage === undefined ? {} : { questionSources: coverage }) };
            delete next.actions;
            delete next.actionAliases;
            delete next.actionGaps;
            show({ workspace: this.#expireWorkspace(next) });
          }
          void this.#readWorkspace(attempt, this.#source.workspace);
        }
      }
    } catch (error) {
      if (error instanceof ConnectionProblem) problem = error;
    }
    if (this.#attempt === attempt) this.#lose(problem.reason, problem);
  }

  /** Whether nothing was missed since this section's last change. */
  #isNext({ name, revision }: Section): boolean {
    const known = this.#revisions.get(name);
    this.#revisions.set(name, revision);
    return known === undefined || revision === known + 1;
  }

  #goLive(sections: readonly Section[], isDemo: boolean, build: string): void {
    replaceAll(sections);
    show({ stream: "live", isDemo, isUpdated: this.#source.build !== null && build !== this.#source.build, refusal: null, contactAt: this.#now(), now: this.#now(), activityNow: this.#activityNow() });
    this.#scheduleExpiry();
    this.#saveSoon();
    const attempt = this.#attempt;
    if (attempt && this.#source.workspace) void this.#readWorkspace(attempt, this.#source.workspace);
    if (attempt) void this.#readHistory(attempt);
    this.#details?.connect(true);
    this.#answered(undefined);
  }

  async #readHistory(attempt: AbortController): Promise<void> {
    const read = this.#source.history;
    const project = this.#historyProject;
    if (!read || project === undefined || this.#attempt !== attempt || currentData().stream !== "live") return;
    const controller = this.#historyRead = new AbortController();
    const active = () => this.#attempt === attempt && !controller.signal.aborted && currentData().stream === "live";
    try {
      let missed: Map<string, string> | null = null;
      for (let pass = 0; pass < 2; pass++) {
        const tick = performance.now(), wall = Date.now();
        const answer = await read.index(controller.signal);
        if (!active()) return;
        this.#advanceWorkspaceClock(answer.now, tick, wall);
        const now = this.#workspaceNow();
        const historySources = (answer.sources ?? []).filter(row => project === null || row.project === project);
        const unavailable = new Set(historySources.filter(row => row.state !== "available").map(row => row.scope));
        const scopes = answer.scopes.filter(scope => scope.expiresAt > now && !unavailable.has(scope.scope)
          && (project === null || scope.project === project));
        const prior = new Map(currentData().history.map(copy => [copy.scope.scope, copy]));
        const kept: HistoryCopy[] = [];
        const pending: HistoryCopy[] = [];
        const changed: HistoryIndex["scopes"] = [];
        for (const scope of scopes) {
          const old = prior.get(scope.scope);
          if (old?.scope.project === scope.project && old.scope.revision === scope.revision) {
            kept.push({ now, scope, records: currentHistory(old.records, now, scope.evidenceOffset) });
            continue;
          }
          if (missed) {
            const missedRevision = missed.get(scope.scope);
            // The catch-up index only needs a changed revision for a missed or still-visible scope.
            if (missedRevision === scope.revision || (missedRevision === undefined && old === undefined)) continue;
          }
          if (old?.scope.project === scope.project && old.scope.expiresAt > now && scope.coverage.earliest !== null) {
            pending.push({ ...old, records: currentHistory(old.records, now, scope.evidenceOffset) });
          }
          changed.push(scope);
        }
        show({ history: [...kept, ...pending], historySources });
        this.#scheduleExpiry();
        if (changed.length === 0) break;

        const fetched = await Promise.all(changed.map(async scope => {
          const copy = await read.copy(scope.scope, scope.revision, controller.signal).catch(() => undefined);
          return { scope, copy };
        }));
        if (!active()) return;
        const retry = new Map<string, string>();
        for (const { scope, copy } of fetched) {
          if (copy === null && pass === 0) retry.set(scope.scope, scope.revision);
          if (copy?.scope.scope === scope.scope && copy.scope.revision === scope.revision && copy.scope.project === scope.project) kept.push(copy);
        }
        const latest = this.#workspaceNow();
        const history = [...kept, ...pending.filter(copy => retry.has(copy.scope.scope))].flatMap(copy => copy.scope.expiresAt > latest
          ? [{ ...copy, records: currentHistory(copy.records, latest, copy.scope.evidenceOffset) }] : []);
        show({ history });
        this.#scheduleExpiry();
        if (retry.size === 0) break;
        // A successful null can be a revision change between the index and copy read. Recheck once.
        missed = retry;
      }
    } catch {
      if (active()) show({ history: [], historySources: null });
    }
    if (active()) this.#historyPoll = setTimeout(() => { void this.#readHistory(attempt); }, WORKSPACE_REFRESH);
  }

  #advanceWorkspaceClock(server: number, tick: number, wall: number): void {
    const elapsed = Math.max(performance.now() - tick, Date.now() - wall);
    this.#workspaceClock = { server: Math.max(server, this.#workspaceNow() - elapsed), tick, wall };
  }

  async #readWorkspace(attempt: AbortController, read: NonNullable<Source["workspace"]>): Promise<void> {
    if (this.#attempt !== attempt || currentData().stream !== "live") return;
    clearTimeout(this.#workspacePoll);
    this.#workspaceRead?.abort();
    const controller = this.#workspaceRead = new AbortController();
    const active = () => this.#attempt === attempt && !controller.signal.aborted && currentData().stream === "live";
    const tick = performance.now();
    const wall = Date.now();
    try {
      const answer = await read(controller.signal);
      if (!active()) return;
      this.#advanceWorkspaceClock(answer.now, tick, wall);
      this.#questionCoverageReported = answer.questionSources !== undefined;
      const workspace = this.#expireWorkspace(answer);
      show({ workspace, activityNow: this.#activityNow() });
      this.#scheduleExpiry();
    } catch (error) {
      if (!active()) return;
      const held = currentData().workspace;
      // A timeout cannot extend a copy's deadline. The live stream supplies question scope changes.
      const workspace = error instanceof ConnectionProblem && error.reason === "unreachable" && this.#questionCoverageReported && held
        ? this.#expireWorkspace({ ...held, snapshots: held.snapshots.flatMap(row => row.kind === "questions" ? [{ ...row, refresh: "unknown" as const }] : []) })
        : null;
      show({ workspace });
    }
    this.#workspacePoll = setTimeout(() => { void this.#readWorkspace(attempt, read); }, WORKSPACE_REFRESH);
  }

  #workspaceNow(): number {
    if (this.#standsAt !== null) return this.#standsAt;
    const { server, tick, wall } = this.#workspaceClock;
    if (server === 0) return this.#activityNow();
    this.#receiverTime = Math.max(this.#activityNow(), server + Math.max(performance.now() - tick, Date.now() - wall));
    return this.#receiverTime;
  }

  #expireWorkspace(workspace: WorkspaceView): WorkspaceView {
    const now = this.#workspaceNow();
    const snapshots = currentSnapshots(workspace.snapshots, now);
    const availability = { ...workspace.availability };
    for (const feed of ["plans", "questions", "quota"] as const) {
      if (availability[feed] === "last-known" && !snapshots.some(row => row.kind === feed)) availability[feed] = "unknown";
    }
    const questionSources = workspace.questionSources?.map(row => {
      const copy = workspace.snapshots.find(snapshot => snapshot.kind === "questions" && snapshot.project === row.project && snapshot.source === row.source);
      if (copy?.kind !== "questions") return row;
      if (copy.expiresAt <= now) return { ...row, status: "expired" as const };
      return row.status === "available" && copy.questions.every(question => question.deadline !== null && question.deadline <= now)
        ? { ...row, status: "empty" as const } : row;
    });
    return { ...workspace, availability, snapshots, ...(questionSources === undefined ? {} : { questionSources }),
      ...(workspace.actions && { now, actions: workspace.actions.filter(row => row.expiresAt > now) }) };
  }

  #change(section: Section): void {
    replaceOne(section);
    this.#scheduleExpiry();
    this.#saveSoon();
  }

  #hear(): void {
    this.#heardAt = Date.now();
    this.#expectMore();
    if (currentData().stream === "live") show({ contactAt: this.#now() });
  }

  #expectMore(): void {
    this.#signAt = Date.now();
    clearTimeout(this.#silence);
    this.#silence = setTimeout(() => {
      this.#turn("unreachable");
      this.#lose("unreachable");
    }, SILENCE);
  }

  /** Says that the page is not live any more, and keeps what it has before another tab or a reload needs it. */
  #turn(stream: StreamState, refusal: string | null = null): void {
    this.#save();
    if (this.#source.workspace) {
      this.#heardAt = null;
      this.#workspaceClock = { server: 0, tick: 0, wall: 0 };
      this.#questionCoverageReported = false;
      replaceAll([]);
      show({ workspace: null, contactAt: null });
    }
    show({ stream, refusal });
  }

  /** The stream is gone. Says so, and plans the next attempt. */
  #lose(reason: Reason, { message }: { message?: string } = {}): void {
    const wasLive = currentData().stream === "live";
    this.#close();
    if (reason === "signed-out") {
      this.forget();
      return;
    }
    if (wasLive && reason === "unreachable") {
      // A server that closes the stream may well take a new one, so the first attempt is at once.
      this.#turn("reconnecting");
    } else {
      this.#turn(reason === "refused" ? "unreachable" : reason, reason === "refused" ? message ?? null : null);
      this.#failures = Math.max(this.#failures, 1);
    }
    if (reason === "sign-in-needed" || this.#isAsleep) return;
    const pause = this.#failures === 0 ? 0 : Math.min(LONGEST_PAUSE, SECOND * 2 ** (this.#failures - 1));
    this.#failures += 1;
    if (pause === 0) void this.#open();
    else this.#retry = setTimeout(() => { void this.#open(); }, pause);
  }

  /** Somebody looks at the page, or the network is back: an old stream may be dead without a sign, and a pause is over. */
  #look(): void {
    this.#tick();
    if (RESTING.has(currentData().stream)) return;
    if (!this.#source.workspace && this.#attempt !== null && Date.now() - this.#signAt < FRESH) return;
    if (currentData().stream === "live") this.#turn("reconnecting");
    this.#failures = 0;
    void this.#open();
  }

  #sleep(): void {
    this.#isAsleep = true;
    if (currentData().stream === "live") this.#turn("reconnecting");
    this.#close();
  }

  #setClock(serverTime: number, at: number, isDemo: boolean): void {
    this.#ahead = serverTime - at;
    this.#clockAnchor = { server: serverTime, tick: performance.now() };
    this.#standsAt = isDemo ? serverTime : null;
  }

  #now(): number {
    return this.#standsAt ?? Date.now() + this.#ahead;
  }

  #activityNow(): number {
    if (this.#standsAt !== null) return this.#standsAt;
    const { server, tick } = this.#clockAnchor;
    const now = Math.max(this.#now(), Math.floor(server + performance.now() - tick));
    // Before the first receiver clock sample, the browser's wall clock cannot set deadlines.
    if (!this.#source.workspace || server === 0) return now;
    this.#receiverTime = Math.max(this.#receiverTime, now);
    return Math.floor(this.#receiverTime);
  }

  #scheduleExpiry(): void {
    clearTimeout(this.#expiry);
    if (this.#standsAt !== null) return;
    const now = this.#activityNow();
    let next = Infinity;
    for (const { data } of currentSections()) {
      if ("summary" in data && data.summary?.expiresAt != null && data.summary.expiresAt > now) {
        next = Math.min(next, data.summary.expiresAt);
      }
      if ("subagents" in data && data.subagents) {
        const { expiresAt, deadlines = [] } = data.subagents;
        if (expiresAt !== null && expiresAt > now) next = Math.min(next, expiresAt);
        for (const at of deadlines) if (at > now) next = Math.min(next, at);
      }
      for (const row of "tasks" in data ? data.tasks ?? [] : []) {
        if (row.verifiedChildUntil !== undefined && row.verifiedChildUntil > now) next = Math.min(next, row.verifiedChildUntil);
        if (row.machineExpiresAt !== undefined && row.machineExpiresAt > now) next = Math.min(next, row.machineExpiresAt);
      }
      if (!("sharing" in data) || !data.sharing) continue;
      const { waits, sources, receiver } = data.sharing;
      for (const value of [...waits, ...sources, ...data.tasks ?? [], ...receiver ? [receiver] : []]) {
        if (value.expiresAt !== undefined && value.expiresAt > now) next = Math.min(next, value.expiresAt);
      }
    }
    const workspaceNow = this.#workspaceNow();
    for (const row of currentData().workspace?.actions ?? []) {
      if (row.expiresAt > workspaceNow) next = Math.min(next, now + row.expiresAt - workspaceNow);
      if (row.confirmedUntil > workspaceNow) next = Math.min(next, now + row.confirmedUntil - workspaceNow);
    }
    for (const { expiresAt } of currentData().planDetails?.index ?? []) {
      if (expiresAt !== null) next = Math.min(next, now + Math.max(0, expiresAt - workspaceNow));
    }
    for (const snapshot of currentData().workspace?.snapshots ?? []) {
      next = Math.min(next, now + Math.max(0, snapshot.expiresAt - workspaceNow));
      if (snapshot.kind === "questions") {
        for (const { deadline } of snapshot.questions) {
          if (deadline !== null) next = Math.min(next, now + Math.max(0, deadline - workspaceNow));
        }
      }
    }
    for (const copy of currentData().history) next = Math.min(next, now + Math.max(0, historyEvidenceDeadline(copy) - workspaceNow));
    if (Number.isFinite(next)) this.#expiry = setTimeout(() => { this.#tick(); }, Math.max(1, next - now));
  }

  /** Lets ages grow, and lets go of data that is a day old. */
  #tick(): void {
    show({ now: this.#now(), activityNow: this.#activityNow() });
    this.#details?.expire(this.#workspaceNow());
    const workspace = currentData().workspace;
    if (workspace?.snapshots.length || workspace?.actions?.length) {
      const now = this.#workspaceNow();
      if (workspace.actions?.some(row => row.expiresAt <= now || (row.confirmedUntil <= now && row.confirmedUntil > workspace.now)) ||
        workspace.snapshots.some(row => row.expiresAt <= now || (row.kind === "questions"
          && row.questions.some(question => question.deadline !== null && question.deadline <= now)))) {
        show({ workspace: this.#expireWorkspace(workspace) });
      }
    }
    const history = currentData().history;
    if (history.length) {
      const now = this.#workspaceNow();
      if (history.some(copy => historyEvidenceDeadline(copy) <= now)) {
        const remaining = history.flatMap(copy => copy.scope.expiresAt > now
          ? [{ ...copy, records: currentHistory(copy.records, now, copy.scope.evidenceOffset) }] : []);
        const visible = new Set(remaining.filter(copy => copy.records.groups.length > 0).map(copy => copy.scope.scope));
        const agedOut = new Set(history.filter(copy => copy.records.groups.length > 0 || copy.scope.expiresAt <= now)
          .filter(copy => !visible.has(copy.scope.scope)).map(copy => copy.scope.scope));
        const historySources = currentData().historySources?.map(row => row.scope && agedOut.has(row.scope) ? { ...row, state: "expired" as const } : row) ?? null;
        show({ history: remaining, historySources });
      }
    }
    this.#scheduleExpiry();
    if (currentData().stream === "live" || this.#heardAt === null || isKept(this.#heardAt, Date.now())) return;
    this.#heardAt = null;
    replaceAll([]);
    this.#source.saved.delete();
  }

  #saveSoon(): void {
    if (this.#source.workspace) return;
    this.#saving ??= setTimeout(() => { this.#save(); }, SAVE_AFTER);
  }

  #save(): void {
    clearTimeout(this.#saving);
    this.#saving = undefined;
    if (this.#source.workspace) return;
    const { stream, isDemo, contactAt } = currentData();
    const sections = currentSections();
    // A server that just started has no overview yet. The copy from before is worth more.
    if (stream !== "live" || this.#heardAt === null || contactAt === null || !sections.some(({ name }) => name === "overview")) return;
    this.#savedAt = Date.now();
    this.#source.saved.write({ heardAt: this.#heardAt, contactAt, isDemo, sections });
  }
}

type Timer = ReturnType<typeof setTimeout> | undefined;
