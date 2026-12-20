import qrcode from "qrcode-generator";
import { useMemo } from "react";
import { z } from "zod";

import { type DevicesSection, phoneStatus } from "../../shared/server.ts";
import { ask } from "../connection/index.ts";
import { useDevices, useIsConnected, useNow } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { Button, clockTime, Icon, Notice } from "../ui/index.ts";
import { AskedFirst, Line, Part } from "./parts.tsx";
import { useSending } from "./sending.ts";

function Address({ address }: { address: string }) {
  const image = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(address);
    qr.make();
    return qr.createDataURL(4);
  }, [address]);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <img width="136" height="136" src={image} alt="QR code for the dashboard address" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-semibold">On your phone, connect to Tailscale</p>
        <p className="mt-1 text-sub">Scan the address or open it in your browser, then enter the code separately.</p>
        <code className="mt-2 block break-all text-mint">{address}</code>
      </div>
    </div>
  );
}

function Access({ phone }: { phone: NonNullable<DevicesSection["phone"]> }) {
  const connected = useIsConnected();
  const sending = useSending();
  const action = phone.enabled ? "off" : "on";
  const confirm = /:(\d+)(?: off)?$/.exec(phone.change ?? "")?.[1];
  const send = (what: "on" | "off" | "status" | "cancel", port?: string) => {
    void sending.run(what, async () => {
      const status = await ask("POST", "/api/devices/access", phoneStatus, { action: what, ...(port ? { confirm: Number(port) } : {}) });
      return what === "cancel" ? "Change cancelled" : status.problem || status.change ? "" : status.online ? "Phone access is on" : "Phone access is off";
    });
  };
  return (
    <Part title="Phone access" sending={sending}>
      <Line name={phone.online ? "On over Tailscale" : phone.enabled ? "Access paused" : "Off"} about="Use only on a PC you trust. Other users of this PC could take its address while Upshot is stopped.">
        <div className="flex flex-wrap gap-2">
          {phone.enabled ? <Button disabled={!connected} pending={sending.isBusy} onClick={() => { send("status"); }}>Check again</Button> : null}
          {!phone.change ? <Button disabled={!connected} pending={sending.isBusy} onClick={() => { send(action); }}>Turn {action} phone access</Button> : null}
        </div>
      </Line>
      {phone.problem ? <p role="alert" className="text-amber wrap-anywhere">{phone.problem}</p> : null}
      {phone.change && confirm ? (
        <div className="grid justify-items-start gap-2 rounded-lg border border-edge bg-bg p-3">
          <p>Upshot will {action === "on" ? "forward one private HTTPS port to the phone listener" : "disconnect phones now and remove this rule only if it still matches"}.</p>
          <code className="break-all">{phone.change}</code>
          {action === "on" ? (
            <>
              <p>If setup is interrupted or another program takes the device port, Upshot will remove its rule with this command.</p>
              <code className="break-all">{phone.change} off</code>
            </>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button tone="primary" disabled={!connected} pending={sending.isBusy} onClick={() => { send(action, confirm); }}>Confirm change</Button>
            <Button disabled={!connected || sending.isBusy} onClick={() => { send("cancel"); }}>Cancel</Button>
          </div>
        </div>
      ) : null}
      {phone.address ? <Address address={phone.address} /> : null}
    </Part>
  );
}

function PairCard({ pairing }: Pick<DevicesSection, "pairing">) {
  const now = useNow();
  const connected = useIsConnected();
  const sending = useSending();
  const active = pairing?.kind === "active" && Date.parse(pairing.expires) > now ? pairing : null;
  const seconds = active ? Math.ceil((Date.parse(active.expires) - now) / 1000) : 0;
  const expired = pairing?.kind === "expired" || (pairing?.kind === "active" && !active);
  const cancelled = pairing?.kind === "cancelled";
  const title = expired ? "The code expired" : cancelled ? "Five wrong attempts cancelled the code" : pairing?.kind === "paired" ? `Paired ${pairing.name}` : "Pair a phone or tablet";
  const work = () => {
    void sending.run("pair", async () => {
      await ask("POST", active ? "/api/devices/cancel" : "/api/devices/code", z.object({}), {});
      return active ? "Code cancelled" : "";
    });
  };
  return (
    <Part title={title} sending={sending}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-edge bg-bg p-4">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-sub">A code works once and lasts 2 minutes. A phone stays paired until you remove it or it goes unused for 30 days.</p>
          {active && connected ? (
            <>
              <output aria-label="One-time code" className="mt-2 block font-mono text-2xl font-semibold tracking-widest text-mint">{active.code.slice(0, 3)} {active.code.slice(3)}</output>
              <p className="text-sub">Expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
            </>
          ) : null}
        </div>
        <Button disabled={!connected} pending={sending.isBusy} tone={active ? "secondary" : "primary"} onClick={work}>
          {active ? "Cancel this code" : expired || cancelled ? "Show a new code" : pairing?.kind === "paired" ? "Pair another device" : "Pair a device"}
        </Button>
      </div>
    </Part>
  );
}

export function DevicesSettings() {
  const section = useDevices();
  const now = useNow();
  const sending = useSending();
  if (PAGE.isPhoneListener) return <p>Manage paired devices on your PC.</p>;
  if (!section?.data.phone) return <Notice icon="computer" title="Waiting for device information">Your PC sends it when connected.</Notice>;
  const { phone, pairing, devices } = section.data;
  return (
    <div className="contents [&_[role=status]_svg]:size-4">
      <Access phone={phone} />
      {phone.online ? <PairCard pairing={pairing} /> : null}
      <Part title={`Paired devices · ${String(devices.length)}`} sending={sending}>
        {devices.length === 0 ? <p className="text-sub">No devices are paired.</p> : null}
        {devices.map(({ id, name, pairedAt, seenAt }) => (
          <div key={id} className="flex flex-wrap items-center gap-3 border-t border-edge py-2 wrap-anywhere">
            <Icon name="computer" />
            <bdi className="min-w-0 flex-1 basis-24 font-semibold">{name}</bdi>
            <span className="text-xs text-sub">Paired {clockTime(Date.parse(pairedAt), now)}</span>
            <span className="text-xs text-sub">{seenAt ? "Last seen " + clockTime(Date.parse(seenAt), now) : "Not seen yet"}</span>
            <AskedFirst name={`Remove ${name}`} confirm="Remove" sending={sending}
              question="It loses access at once and needs a new code to pair again. Replies it already sent are kept."
              work={async () => {
                await ask("POST", "/api/devices/remove", z.object({}), { id });
                return `Removed ${name}. It needs a new code to pair again.`;
              }} />
          </div>
        ))}
      </Part>
    </div>
  );
}
