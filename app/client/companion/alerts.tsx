import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { z } from "zod";

import { ALERT_PATH, type alertChange, type AlertSettings, alertSettings, alertTarget, quietHours, subscription } from "../../shared/alerts.ts";
import { isCurrentMemberBlocker } from "../../shared/human-action.ts";
import { ask } from "../connection/index.ts";
import { useReceiverWorkspace } from "../data/index.ts";
import { PAGE, unsubscribeAlerts } from "../page/index.ts";
import { Button } from "../ui/index.ts";

const denied = "Notifications are blocked. Allow them in browser settings before enabling alerts.";
const unavailable = "Alerts are unavailable in this browser. Try a supported browser or install Companion on your home screen.";
const problem = "Could not update alerts. Check your connection and try again.";
const supported = () => location.protocol === "https:" && "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;

async function manager() {
  return (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager;
}

function save(change: z.infer<typeof alertChange>) {
  return ask("POST", ALERT_PATH, alertSettings, change, undefined, "optional");
}

async function enable(settings: AlertSettings) {
  if (Notification.permission === "denied" || await Notification.requestPermission() !== "granted") return null;
  const push = await manager();
  if (!push) throw new Error();
  const key = Uint8Array.from(atob(settings.publicKey.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
  const previous = await push.getSubscription();
  if (previous) {
    const priorKey = new Uint8Array(previous.options.applicationServerKey ?? new ArrayBuffer(0));
    if (settings.status === "expired" || priorKey.length !== key.length || priorKey.some((byte, i) => byte !== key[i])) {
      await previous.unsubscribe();
    }
  }
  const current = await push.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const parsed = subscription.safeParse(current.toJSON());
  if (!parsed.success) {
    await current.unsubscribe();
    throw new Error(unavailable);
  }
  return save({ action: "enable", subscription: parsed.data });
}

async function disable() {
  const saved = await save({ action: "disable" });
  await unsubscribeAlerts();
  return saved;
}

function useAlerts() {
  const [settings, setSettings] = useState<AlertSettings>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void ask("GET", ALERT_PATH, alertSettings, undefined, controller.signal, "optional").then(async saved => {
      const active = supported() && saved.status === "enabled" ? await (await manager())?.getSubscription() : null;
      if (controller.signal.aborted) return;
      if (saved.status === "enabled" && (!active || (active.expirationTime ?? Infinity) <= Date.now())) {
        setSettings({ ...saved, status: "expired" });
      } else setSettings(saved);
    }).catch(() => { if (!controller.signal.aborted) setMessage("Could not check alerts. Reopen Receiver to retry."); });
    return () => { controller.abort(); };
  }, []);

  function run(work: () => Promise<AlertSettings | null>) {
    if (pending) return;
    setPending(true);
    setMessage("");
    void work().then(result => {
      if (result) {
        setSettings(result);
        setMessage(result.status === "enabled" ? "Alert settings saved." : "Alerts disabled.");
      } else setMessage("Permission was not granted. Alerts are off.");
    }).catch((error: unknown) => { setMessage(error instanceof Error && error.message === unavailable ? unavailable : problem); })
      .finally(() => { setPending(false); });
  }
  return { settings, message, pending, run, setMessage };
}

export function AlertSettingsCard() {
  if (PAGE.isReceiverDemo) return null;
  return <DeviceAlerts />;
}

function DeviceAlerts() {
  const { settings, message, pending, run, setMessage } = useAlerts();
  const enabled = settings?.status === "enabled";
  const blocked = !supported() ? unavailable : Notification.permission === "denied" ? denied : null;
  return <section className="comp-card comp-pad flex flex-col gap-3" aria-label="Blocker alerts">
    <h2>Blocker alerts · {settings ? enabled ? "On" : settings.status === "expired" ? "Expired" : "Off" : "Checking"}</h2>
    <p>Get alerts on this device for new blockers. Existing requests stay in Needs you. Your browser’s external push service delivers a generic alert.
      Work details stay private. Delivery can be late or missed. Sent alerts cannot reliably be recalled.</p>
    {blocked ? <p>{blocked}</p> : null}
    {settings?.status === "expired" ? <p>Enable alerts again to renew this subscription.</p> : null}
    {settings && !enabled && !blocked ? <Button tone="primary" pending={pending} onClick={() => { run(() => enable(settings)); }}>Enable alerts</Button> : null}
    {settings && settings.status !== "off" ? <Button pending={pending} onClick={() => { run(disable); }}>Disable alerts</Button> : null}
    {settings && enabled ? <form className="flex flex-col gap-2" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const parsed = quietHours.safeParse(Object.fromEntries(fields));
      if (!parsed.success) { setMessage("Choose different start and end times and a valid time zone."); return; }
      run(() => save({ action: "quiet", quiet: parsed.data }));
    }}>
      <details open={settings.quiet !== null}>
        <summary className="cursor-pointer py-3">Quiet hours · {settings.quiet ? "On" : "Off"}</summary>
        <div className="flex flex-col gap-2">
          <label>From <input className="min-h-11" type="time" name="start" required defaultValue={settings.quiet?.start ?? "22:00"} /></label>
          <label>Until <input className="min-h-11" type="time" name="end" required defaultValue={settings.quiet?.end ?? "07:00"} /></label>
          <label>Time zone <select className="min-h-11 max-w-full bg-panel" name="zone"
            defaultValue={settings.quiet?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}>
            {[...new Set([settings.quiet?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, "UTC", ...Intl.supportedValuesOf("timeZone")])]
              .map(zone => <option key={zone}>{zone}</option>)}
          </select></label>
          <Button type="submit" pending={pending}>Save quiet hours</Button>
          {settings.quiet ? <Button pending={pending} onClick={() => { run(() => save({ action: "quiet", quiet: null })); }}>Turn off quiet hours</Button> : null}
        </div>
      </details>
    </form> : <p>Quiet hours are optional and off by default.</p>}
    <p role="status">{message}</p>
  </section>;
}

export function AlertLink({ connected }: { connected: boolean }) {
  const [search] = useSearchParams();
  const ref = search.get("alert");
  if (!ref || PAGE.isReceiverDemo) return null;
  return connected ? <Target key={ref} token={ref} /> : <p role="status">Offline or disconnected. Reconnect to check this alert.</p>;
}

function Target({ token }: { token: string }) {
  const workspace = useReceiverWorkspace();
  const [target, setTarget] = useState<z.infer<typeof alertTarget> | "failed">();
  useEffect(() => {
    const controller = new AbortController();
    void ask("POST", ALERT_PATH, alertTarget, { action: "resolve", ref: token }, controller.signal, "optional")
      .then(result => { if (!controller.signal.aborted) setTarget(result); })
      .catch(() => { if (!controller.signal.aborted) setTarget("failed"); });
    return () => { controller.abort(); };
  }, [token, workspace]);
  if (target === "failed") return <p role="status">Could not check this alert. Check your connection. Companion will retry.</p>;
  const row = workspace?.actions?.find(row => row.id === target?.id && row.project === target.project);
  const resolved = target?.state === "resolved" || (row && row.revision === target?.revision && row.state !== "open");
  const current = target?.state === "open" && row && isCurrentMemberBlocker(row, workspace?.now ?? Infinity);
  return <section className="comp-card comp-pad mb-3 wrap-anywhere" role="status">
    {target === undefined ? "Checking this alert…" : resolved ? "This request has been resolved."
      : target && !workspace?.actions ? "Checking this alert…"
      : row?.request.actor !== "member" || !row.request.blocks ? "This request is unavailable."
      : row.revision !== target?.revision ? "Checking this alert…"
      : <><h2>{current ? "Blocked on you" : "Open at last report"} · {row.text}</h2>
        {current ? null : <p>The source may be offline. This request is unconfirmed.</p>}
        <p>{row.request.reason}</p><p>Revision <bdi>{row.request.revision}</bdi></p>
        <p>Respond in the {row.replyIn === "chat" ? "original chat" : "Dashboard inbox"} on <bdi>{row.source}</bdi>.</p></>}
  </section>;
}
