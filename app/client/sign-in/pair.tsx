import { useState } from "react";

import { ConnectionProblem, pairPhone } from "../connection/index.ts";
import { startLive } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { Button, Field, Icon } from "../ui/index.ts";

const PC_STEPS = [
  <>On your PC, open Upshot and go to <b className="text-ink">Settings, Devices</b>.</>,
  <>Choose <b className="text-ink">Pair a device</b>. A code appears.</>,
  <>Enter it here. It works once and lasts 2 minutes.</>,
];

const RECEIVER_STEPS = [
  <>Ask the receiver operator to issue a browser code from the private terminal.</>,
  <>Enter the code here within 2 minutes. Each code pairs one browser.</>,
];

/** An unpaired browser has no session yet. Never put a code or name in navigation or storage. */
export function PairPhone() {
  const [code, setCode] = useState("");
  const [name, setName] = useState(PAGE.isReceiver ? "" : "My phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pair = async () => {
    if (busy) return;
    if (code.length !== 6) { setError(PAGE.isReceiver ? "Enter all six characters from the private terminal." : "Enter all six characters shown on the PC."); return; }
    setBusy(true);
    setError("");
    try {
      await pairPhone(code, name.trim() || (PAGE.isReceiver ? "Browser" : "My phone"));
      startLive();
    } catch (problem) {
      if (problem instanceof ConnectionProblem && problem.reason === "refused") {
        const newCode = PAGE.isReceiver ? "Ask the receiver operator for a new code." : "Ask for a new code on your PC.";
        setError(problem.code === "not-found" ? "That code expired or was used. " + newCode : problem.message);
      } else {
        setError(PAGE.isReceiver ? "Can’t reach the receiver. Check Tailscale and try again." : "Can’t reach your PC. Check Tailscale and try again.");
      }
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6 text-[0.9375rem]">
      <div className="flex items-center gap-2 text-lg font-bold tracking-tight text-sub"><Icon name="computer" />Upshot</div>
      <h1 className="text-[1.6875rem] leading-tight font-bold tracking-tight">{PAGE.isReceiver ? "Pair with the private receiver" : "Pair with your PC"}</h1>
      <ol className="grid gap-2.5 text-sub">
        {(PAGE.isReceiver ? RECEIVER_STEPS : PC_STEPS).map((step, index) => (
          <li key={index} className="flex items-start gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-edge-strong font-mono text-xs font-semibold text-ink">{index + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <form className="flex flex-1 flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void pair(); }}>
        <Field label="Pairing code">
          {(control) => (
            <input {...control} className={control.className + " h-16 bg-surface! text-center font-mono text-2xl! font-bold tracking-[0.3em]"}
              value={code} autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
              placeholder="· · · · · ·" onChange={(event) => { setCode(event.target.value.toUpperCase().replaceAll(/\s/g, "").slice(0, 6)); }} />
          )}
        </Field>
        {error ? <p className="text-sm text-rose" role="alert">{error}</p> : null}
        <Field label={PAGE.isReceiver ? "Name for this browser" : "Name for this phone"}>
          {(control) => <input {...control} maxLength={60} autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); }} />}
        </Field>
        <p className="text-compact text-sub">{PAGE.isReceiver ? "This browser can view shared activity over your private network." : "Pairing works on your private network only. This phone can read, comment and answer. Devices, providers and settings stay on the PC, where you can remove this phone at any time."}</p>
        <p className="text-compact text-sub">To install Upshot, choose Share in Safari on iPhone or open the Chrome menu on Android. Choose Add to Home Screen.</p>
        <Button type="submit" tone="primary" className="mt-auto min-h-12" pending={busy}>Pair</Button>
      </form>
    </main>
  );
}
