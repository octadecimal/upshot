/** What the server wrote into the page: which build and listener it came from. Nothing is known on the development page. */
const listener = fact("upshot-listener");
export const PAGE = {
  build: fact("upshot-build"), isPhoneListener: listener === "phone" || listener === "receiver",
  supportsTailnet: listener === "pc" || listener === "receiver-demo",
  isReceiver: listener === "receiver" || listener === "receiver-demo", isReceiverAdmin: listener === "receiver-admin", isReceiverDemo: listener === "receiver-demo",
};

const WORKER = "/sw.js";

export async function unsubscribeAlerts(): Promise<void> {
  if (!PAGE.isReceiver || PAGE.isReceiverDemo || !("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration(WORKER);
    await (await registration?.pushManager.getSubscription())?.unsubscribe();
  } catch {
    // Local sign-out must still clear the session when the browser cannot contact its push service.
  }
}

/** A new version has to fetch its files first. A phone on a slow network then keeps the page that it has. */
const LONGEST_UPDATE = 10_000;

function fact(name: string): string | null {
  if (typeof document === "undefined") return null;
  const text = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? "";
  return text === "" || text.startsWith("{{") ? null : text;
}

/** Lets the app open while the PC is away. Only the page that the device listener gives has a service worker. */
export function installWorker(): void {
  if (!PAGE.isPhoneListener || !("serviceWorker" in navigator)) return;
  // Without it the app still works, and only does not open while the PC is away.
  navigator.serviceWorker.register(WORKER, { updateViaCache: "none" }).catch(() => undefined);
}

/** Loads the page that fits the server. The service worker gets the new files first, or the old page would come back. */
export async function loadNewVersion(): Promise<void> {
  if (PAGE.isPhoneListener && "serviceWorker" in navigator) {
    await Promise.race([updateWorker().catch(() => undefined), new Promise((resolve) => { setTimeout(resolve, LONGEST_UPDATE); })]);
  }
  location.reload();
}

async function updateWorker(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration(WORKER);
  await registration?.update();
  const worker = registration?.installing ?? registration?.waiting;
  if (worker === undefined || worker === null) return;
  await new Promise<void>((resolve) => {
    const look = () => { if (worker.state === "activated" || worker.state === "redundant") resolve(); };
    worker.addEventListener("statechange", look);
    look();
  });
}
