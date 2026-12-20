import { type DemoPlan, type DemoSlice, type DemoTask, merged, task } from "./describe.ts";

/* The plans of the Timeline study, at 00:48. */

const TITLES = ["Schema and migration scaffolding", "Read path and cache keys", "Write path with idempotent retries", "Settings surface and defaults", "Empty and error states", "Audit events and admin view"];

/** The first slices of a plan, each merged about three and a half hours after the one before. */
function earlier(count: number, offset: number): DemoSlice[] {
  return Array.from({ length: count }, (_, index) => {
    const title = TITLES[(index + offset / 7) % TITLES.length] ?? "";
    return merged(title, 180 + index + offset, -(150 + offset + (count - 1 - index) * 205), 110);
  });
}

const active = (title: string, from: number, tasks: DemoTask[], more: Partial<DemoSlice> = {}): DemoSlice => ({ title, state: "active", from, tasks, ...more });
const waiting = (title: string, dependsOn: number[]): DemoSlice => ({ title, state: "authorized", dependsOn });
const goal = (text: string) => `## Goal\n\n${text}`;

export const TIMELINE_PLANS: DemoPlan[] = [
  {
    name: "checkout", title: "Saved carts & express checkout", state: "active", body: goal("People can save a cart and pay in two taps."),
    slices: [...earlier(6, 0), active("Wallet tokenization fallback and retry ledger", -99, [task("Opus 5.5", "claude", "Implementation", -99)], { reports: [[-109, "queued"]] })],
  },
  {
    name: "media", title: "Media library uploads & theme kit", state: "active", body: goal("Projects share images and one theme."),
    slices: [
      ...earlier(1, 35),
      active("Content-addressed asset store and upload endpoints", -111, [task("Opus 5.5", "claude", "Planning", -111, -99), task("Opus 5.5", "claude", "Implementation", -99)], {
        dependsOn: [1],
        text: "Saved projects get content-addressed asset storage with authenticated upload, list, fetch and delete routes, strict quota, and reference-in-use enforcement.",
      }),
      active("Theme kit token editor with live preview", -64, [task("Sol", "codex", "Implementation", -64, -14), task("Sonnet 5.5", "claude", "Review", -14)]),
      active("Asset propagation across duplicate and template flows", -50, [task("Gemini 3", "antigravity", "Implementation", -50, -22)], { dependsOn: [2], reports: [[-22, "ci"]] }),
      active("Admin storage telemetry dashboard", -20, [], { reports: [[-20, "queued"]] }),
      active("Bulk import from archive", -20, []),
    ],
  },
  {
    name: "playtest", title: "Playtest harness & drop animations", state: "active", body: goal("A recorded playtest shows whether a drop still feels right."),
    slices: [
      active("Cascade drop animation timing verifier", -14, [task("Sol", "codex", "Implementation", -10)]),
      active("Recorded playtest replays in CI", -9, [task("Gemini 3", "antigravity", "Implementation", -9)]),
      waiting("Flake triage report", [2]),
    ],
  },
  {
    name: "engine", title: "Parallel engine execution and fast-path acceleration", state: "active", body: goal("Discovery uses every core without a different result."),
    slices: [
      { ...merged("Work-stealing scheduler behind a feature flag", 212, -21, 129), tasks: [task("Opus 5.5", "claude", "Implementation", -150, -52)] },
      active("Fast-screened discovery with checkpoint restore", -99, [
        task("Opus 5.5", "claude", "Implementation", -99, 0, { title: "Discovery screen and checkpoint restore" }),
        task("Gemini 3", "antigravity", "Implementation", -41, 0, { title: "Discovery replay tests" }),
      ], { dependsOn: [1] }),
      active("Optimizer evolution with chunked holdout confirmation", -99, [task("Opus 5.5", "claude", "Implementation", -99)], { dependsOn: [1] }),
      active("Bounded compute pool and worker telemetry", -6, [task("Opus 5.5", "claude", "Planning", -6)]),
    ],
  },
  {
    name: "sound", title: "Global sound & studio preferences", state: "active", body: goal("Sound settings follow a person between projects."),
    slices: [...earlier(3, 70), active("Per-device volume profiles and mute persistence", -99, [task("Sol", "codex", "Implementation", -99, -31), task("Opus 5.5", "claude", "Review", -31)])],
  },
];

/** Sessions that belong to no plan. All of them ended. */
export const SESSIONS: DemoTask[] = ([[-27, -24], [-12, -11], [-83, -71], [-200, -170], [-410, -380], [-700, -640]] as const)
  .map(([from, to]) => task("Sonnet 5.5", "claude", "Session", from, to, { title: "Ad-hoc session" }));
