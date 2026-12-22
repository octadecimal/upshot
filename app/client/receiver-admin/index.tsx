import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "react-router";
import { z } from "zod";

import { type ReceiverMachineAction, receiverMachineResult, receiverMachines, receiverMachinesPath, type ReceiverViewerAction, receiverViewerResult, receiverViewers, receiverViewersPath } from "../../shared/receiver-admin.ts";
import { randomTextSchema } from "../../shared/sign-in.ts";
import { receiverConsentPath, snapshotOwnerSettings } from "../../shared/snapshot-consent.ts";
import { ConnectionProblem, enterReceiverAdmin, type ReceiverAdminConnection } from "../connection/index.ts";
import { SettingsLayout } from "../settings/index.tsx";
import { Button, Dialog, SnapshotOwner } from "../ui/index.ts";
import { Machines, type Confirm, field } from "./machines.tsx";
import { Viewers } from "./viewers.tsx";

export function ReceiverAdmin() {
  const [active, setActive] = useState<ReceiverAdminConnection | null>(null);
  const [status, setStatus] = useState("");
  const [opening, setOpening] = useState(false);
  const attempt = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const leave = () => {
      const current = attempt.current;
      attempt.current = null;
      current?.abort();
      flushSync(() => {
        setActive(null);
        setOpening(false);
        setStatus("The admin session ended. Issue a fresh ticket to sign in.");
      });
      if (input.current) input.current.value = "";
    };
    window.addEventListener("pagehide", leave);
    return () => { window.removeEventListener("pagehide", leave); };
  }, []);

  async function signIn(ticket: string) {
    if (attempt.current) return;
    if (!randomTextSchema.safeParse(ticket).success) {
      setStatus("Enter the ticket from the private receiver terminal.");
      input.current?.focus();
      return;
    }
    const leave = new AbortController();
    attempt.current = leave;
    setOpening(true);
    setStatus("");
    try {
      const { connection, lost } = await enterReceiverAdmin(ticket, leave);
      if (attempt.current !== leave) return;
      setActive(connection);
      window.requestAnimationFrame(() => { heading.current?.focus(); });
      void lost.then(() => {
        if (attempt.current !== leave) return;
        attempt.current = null;
        setActive(null);
        setStatus("The admin session ended. Check the SSH forward and issue a fresh ticket.");
        window.requestAnimationFrame(() => { input.current?.focus(); });
      });
    } catch (error) {
      if (attempt.current !== leave) return;
      attempt.current = null;
      setStatus(error instanceof ConnectionProblem && error.reason === "refused"
        ? error.message : "The receiver could not be verified. Check the SSH forward, then issue a fresh ticket.");
      window.requestAnimationFrame(() => { input.current?.focus(); });
    } finally { setOpening(false); }
  }

  async function signOut(connection: ReceiverAdminConnection) {
    const current = attempt.current;
    attempt.current = null;
    setActive(null);
    setStatus("Signed out of receiver administration.");
    window.requestAnimationFrame(() => { input.current?.focus(); });
    try { await connection.signOut(); }
    catch { /* The page and its stream are closed locally. */ }
    finally { current?.abort(); }
  }

  return <main className="grid gap-5 px-3.5 py-3 text-ink">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold">{active ? "Settings" : "Private receiver administration"}</h1>
      {active ? <Button onClick={() => { void signOut(active); }}>Sign out</Button> : null}
    </header>
    {active ? <AdminSettings connection={active} /> : <>
      <p className="max-w-prose text-sub">Use a fresh private browser window only after verifying the SSH host key and the exclusive loopback bind.
        Run <code>upshot dashboard receiver admin-ticket</code> in the receiver’s private terminal and enter the ticket within 30 seconds.</p>
      <form className="grid max-w-sm justify-items-start gap-3" onSubmit={event => {
        event.preventDefault();
        const ticket = input.current?.value.trim() ?? "";
        if (input.current) input.current.value = "";
        void signIn(ticket);
      }}>
        <label className="grid w-full gap-1">Receiver admin ticket
          <input ref={input} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={43}
            disabled={opening} className={field} />
        </label>
        <Button type="submit" tone="primary" pending={opening}>Sign in</Button>
      </form>
      <p role="status" className="min-h-5 text-amber">{status}</p>
    </>}
  </main>;
}

function AdminSettings({ connection }: { connection: ReceiverAdminConnection }) {
  const [search, setSearch] = useSearchParams();
  const open = search.get("section") === "devices" ? "devices" : "machines";
  const [data, setData] = useState<{ machines: z.infer<typeof receiverMachines>; viewers: z.infer<typeof receiverViewers>;
    snapshots: z.infer<typeof snapshotOwnerSettings> } | null>(null);
  const [outcome, setOutcome] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [refreshProblem, setRefreshProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<Confirm | null>(null);
  const [shown, setShown] = useState(!document.hidden);
  const writing = useRef(false);
  const sequence = useRef(0);
  const result = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<"result" | "viewers" | null>(null);
  useLayoutEffect(() => {
    const target = pendingFocus.current === "result" ? result.current
      : pendingFocus.current === "viewers" && open === "devices" ? document.getElementById("receiver-viewers") : null;
    if (target === null) return;
    pendingFocus.current = null;
    target.focus();
  });
  const load = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const [machines, viewers, snapshots] = await Promise.all([
        connection.ask("GET", receiverMachinesPath, receiverMachines),
        connection.ask("GET", receiverViewersPath, receiverViewers),
        connection.ask("GET", receiverConsentPath, snapshotOwnerSettings),
      ]);
      if (sequence.current === current) {
        setData({ machines, viewers, snapshots });
        setRefreshProblem("");
      }
    } catch (error) {
      if (sequence.current === current) setRefreshProblem(error instanceof ConnectionProblem && error.reason === "refused"
        ? error.message : "The receiver settings could not be refreshed.");
    }
  }, [connection]);

  useEffect(() => {
    const refresh = () => { if (!writing.current && !document.hidden) void load(); };
    refresh();
    const timer = window.setInterval(refresh, 5_000);
    const visibility = () => { flushSync(() => { setShown(!document.hidden); }); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      sequence.current += 1;
    };
  }, [load]);

  const change = async <Result,>(send: () => Promise<Result>): Promise<Result> => {
    if (writing.current) throw new ConnectionProblem("refused", "busy", "Wait for the current change to finish.");
    if (refreshProblem) throw new ConnectionProblem("refused", "settings-unavailable", "Wait for the receiver settings to refresh.");
    writing.current = true;
    sequence.current += 1;
    setBusy(true);
    try { return await send(); }
    finally {
      try { await load(); }
      finally { setBusy(false); writing.current = false; }
    }
  };
  const machine = (body: ReceiverMachineAction) => change(() => connection.ask("POST", receiverMachinesPath, receiverMachineResult, body));
  const viewer = (body: ReceiverViewerAction) => change(() => connection.ask("POST", receiverViewersPath, receiverViewerResult, body));
  const confirm = (choice: Confirm) => { setOutcome(null); setQuestion(choice); };
  const apply = async (choice: Confirm) => {
    setQuestion(null);
    let next: { kind: "success" | "error"; text: string };
    try { next = { kind: "success", text: await choice.work() }; }
    catch (error) { next = { kind: "error", text: messageOf(error) }; }
    pendingFocus.current = "result";
    setOutcome(next);
  };
  const blocked = busy || Boolean(refreshProblem);

  return <>
    <div ref={result} tabIndex={-1} className="text-sm">
      <p role="status" className="text-mint">{outcome?.kind === "success" ? outcome.text : !data && !refreshProblem ? "Loading receiver settings…" : ""}</p>
      {outcome?.kind === "error" ? <p role="alert" className="text-amber">{outcome.text}</p> : null}
      {refreshProblem ? <p role="alert" className="text-amber">{refreshProblem} Editing resumes after settings refresh.</p> : null}
    </div>
    <SettingsLayout open={open} address={section => `?section=${section}`} sections={[
      { id: "devices", name: "Devices", lead: "Pair viewers and manage their access to shared snapshots.",
        content: data && <>
          <Viewers data={data.viewers} request={viewer} busy={blocked} confirm={confirm} shown={shown && open === "devices"} onOutcome={setOutcome} />
          <SnapshotOwner data={data.snapshots} disabled={blocked || !shown || open !== "devices"} write={async body => {
            await change(() => connection.ask("POST", receiverConsentPath, z.strictObject({}), body));
          }} />
        </> },
      { id: "machines", name: "Machines", lead: "Retriever module · Verified host owner",
        content: data && <Machines data={data.machines} request={machine} busy={blocked} confirm={confirm} shown={shown && open === "machines"} viewViewers={() => {
          setQuestion(null);
          pendingFocus.current = "viewers";
          setSearch({ section: "devices" });
        }} /> },
    ]} />
    {question ? <Dialog title={question.title} onClose={() => { setQuestion(null); }} footer={<>
      <Button onClick={() => { setQuestion(null); }}>Cancel</Button>
      <Button tone={question.danger ? "danger" : "primary"} disabled={blocked} onClick={() => { void apply(question); }}>{question.label}</Button>
    </>}>{question.body}</Dialog> : null}
  </>;
}

function messageOf(error: unknown) {
  return error instanceof ConnectionProblem && error.reason === "refused"
    ? error.message : "The receiver did not confirm the result. Check the saved settings before retrying.";
}
