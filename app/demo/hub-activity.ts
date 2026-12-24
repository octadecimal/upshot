import type { HubActivity } from "../shared/hub.ts";

const HOUR = 60 * 60 * 1000;

/** Invented work without a recorded plan, for Harbor's Hub. */
export function harborActivity(now: number): HubActivity {
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  return {
    partial: false,
    items: [
      { id: "harbor-review", title: "Review the telemetry export proposal", role: "Review", startedAt: at(3), notFound: null },
      { id: "harbor-session", title: "Look into slow cold starts", role: "Session", startedAt: at(30), notFound: null },
      { id: "harbor-draft", title: "Draft the offline mode plan", role: "Planning", startedAt: at(96), notFound: "offline-mode" },
      { id: "harbor-notes", title: "Tidy the release notes", role: "Implementation", startedAt: null, notFound: null },
    ],
  };
}
