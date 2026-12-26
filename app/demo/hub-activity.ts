import type { HubActivity, HubActivityItem, PhoneHubActivityItem } from "../shared/hub.ts";

const HOUR = 60 * 60 * 1000;

// The hashes of sessions that are invented threads of Harbor. A test keeps them in step with the invented T3.
const WRONG_DATE = "52b470116e07f159cfd4f051017d1143605d1deacbab169caad2a9a7e6608812";
const TWO_COPIES = "90a65997a74bd35aec2aa971d72926ced45277b9ce3bf1ff2d08ff994b216375";
const WEEKLY_DIGEST = "19acc09587c42c25a55383f1705d2fcfe5a0be8a88edc5155627b7b9f3435206";
// Hashes of sessions that no invented thread has, as after a thread is deleted.
const COLD_DISK = "c0".repeat(32);
const STATUS_PAGE = "5a".repeat(32);

/**
 * Invented work without a recorded plan, for Harbor's Hub. With T3 actions on, the cold starts are one listed thread, whose row
 * stands for them, and the review ran in two, so it keeps its own row.
 */
export function harborActivity(now: number): HubActivity {
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  return {
    partial: false,
    items: [
      { id: "harbor-review", title: "Review the telemetry export proposal", role: "Review", startedAt: at(3), notFound: null, sessions: [TWO_COPIES, WEEKLY_DIGEST] },
      { id: "harbor-session", title: "Look into slow cold starts", role: "Session", startedAt: at(30), notFound: null, sessions: [WRONG_DATE], branches: ["platform-migration-6"] },
      { id: "harbor-draft", title: "Draft the offline mode plan", role: "Planning", startedAt: at(96), notFound: "offline-mode" },
      { id: "harbor-notes", title: "Tidy the release notes", role: "Implementation", startedAt: null, notFound: null },
    ],
  };
}

/**
 * The recent work that the demo's phone gets for Harbor. A phone gets nothing that T3 recorded, so none of these is one of
 * the invented threads.
 */
export function harborPhoneActivity(now: number): PhoneHubActivityItem[] {
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  return [
    { title: "Review the offline cache rules", role: "Review", startedAt: at(3), notFound: null },
    { title: "Sketch the retry screen", role: "Session", startedAt: at(30), notFound: null },
    ...harborActivity(now).items.filter(({ sessions }) => sessions === undefined)
      .map(({ title, role, startedAt, notFound }) => ({ title, role, startedAt, notFound })),
  ];
}

/**
 * Invented work that a person kept, whose session records are gone. One is attached to a plan. The other has no recorded start, an
 * address in T3 Code, and a plan that is no longer there under its name.
 */
export function harborKept(now: number): { activity: HubActivityItem; link: string | null; plan: string }[] {
  return [
    {
      activity: {
        id: "harbor-disk", title: "Measure cache warm-up on a cold disk", role: "Session", notFound: null, sessions: [COLD_DISK],
        startedAt: new Date(now - 72 * HOUR).toISOString(),
      },
      link: null,
      plan: "broken-slice.md",
    },
    {
      activity: { id: "harbor-status", title: "Sketch a quieter status page", role: "Implementation", startedAt: null, notFound: null, sessions: [STATUS_PAGE] },
      link: "https://app.t3.codes/demo/invented-environment/status-page",
      plan: "quiet-status.md",
    },
  ];
}
