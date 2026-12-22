import { type ReactNode, useState } from "react";
import { Link } from "react-router";

import { type Connection, tryAgain, useConnection, useLastContact, useNow, useRefusal, useServer } from "../data/index.ts";
import { loadNewVersion, PAGE } from "../page/index.ts";
import { endSignIn, OpenCommand } from "../sign-in/index.tsx";
import { Button, clockTime, Icon, LiveDot, Notice, Popover, Sheet, shortDuration } from "../ui/index.ts";
import { useSheet } from "./links.ts";

/** The name of each connection on its button. A wide page has its own words for some, and a very wide one has room for more. The last three have a screen of their own. */
const NAMES: Readonly<Record<Connection, { name: string; wide?: string; more?: string }>> = {
  live: { name: "Live" },
  demo: { name: "Demo" },
  updated: { name: "Updated", more: "reload the page" },
  connecting: { name: "Connecting" },
  reconnecting: { name: "Reconnecting" },
  unreachable: { name: "Offline", wide: "Paused", more: "no answer" },
  unverified: { name: "Identity unverified" },
  "different-server": { name: "Different server" },
  "sign-in-needed": { name: "Signed out" },
  "signed-out": { name: "Signed out" },
};

/** Whether the person has to know about it. Only then does the connection take color. */
function isTrouble(connection: Connection): boolean {
  return connection === "unreachable" || connection === "updated";
}

const bar = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border px-2.25 text-xs compact:px-1.5";
const calm = "border-transparent text-sub hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
const amber = "border-amber/40 bg-amber/12 text-amber";

/** What the connection is, in the desktop's bar. */
export function ConnectionButton() {
  const connection = useConnection();
  const { name, wide = name, more } = NAMES[connection];
  return (
    <Popover
      button={<><Dot connection={connection} /><span className="sr-only">Connection:</span> {wide}{more === undefined ? null : <span className="sr-only 2xl:not-sr-only">· {more}</span>}</>}
      buttonClass={`${bar} ${isTrouble(connection) ? `${amber} hover:bg-amber/20` : calm}`}
      label="Connection"
    >
      <h2 className="label">Connection</h2>
      <ConnectionText />
    </Popover>
  );
}

/** The same at the top of each phone tab. It opens a sheet. */
export function ConnectionLink() {
  const connection = useConnection();
  const { link, state } = useSheet(SHEET);
  return (
    <Link className="inline-flex min-h-11 flex-none items-center" state={state} to={link}>
      <span className={`inline-flex min-h-8 items-center gap-1.75 whitespace-nowrap rounded-full border px-3 text-compact font-semibold ${isTrouble(connection) ? amber : "border-edge bg-surface text-sub"}`}>
        <Dot connection={connection} /><span className="sr-only">Connection:</span> {NAMES[connection].name}
      </span>
    </Link>
  );
}

function Dot({ connection }: { connection: Connection }) {
  if (isTrouble(connection)) return <span aria-hidden="true" className="size-1.75 flex-none rounded-xs bg-amber" />;
  return <LiveDot isLive={connection === "live" || connection === "demo"} />;
}

const SHEET = "connection";

/** Says on every phone screen that what it shows is old, or that the page is. */
export function ConnectionBanner() {
  const connection = useConnection();
  const server = useServerName();
  const from = useDataFrom();
  const { link, state } = useSheet(SHEET);
  if (!isTrouble(connection)) return null;
  return (
    <Link className="flex min-h-11 items-center gap-2.5 border-b border-amber/40 bg-amber/12 px-4 py-2 text-sm" state={state} to={link}>
      <Icon className="size-5 text-amber" name={connection === "updated" ? "retry" : "offline"} />
      <span className="min-w-0 flex-1">
        {connection === "updated"
          ? <><b className="text-amber">Upshot was updated.</b> Reload this page to use it.</>
          : <><b className="text-amber">Can&apos;t reach {server}.</b>{from === null ? null : ` Showing what it sent at ${from}.`}</>}
      </span>
      <span className="rounded-lg border border-amber/40 px-2.5 py-1.5 font-semibold text-amber">Details</span>
    </Link>
  );
}

/** Tells a screen reader when the connection is lost and when it is back. */
export function ConnectionStatus() {
  const connection = useConnection();
  const server = useServerName();
  const [hadTrouble, setHadTrouble] = useState(false);
  if (connection === "unreachable" && !hadTrouble) setHadTrouble(true);
  let text = "";
  if (connection === "unreachable") text = PAGE.isReceiver ? `Can't reach ${server}.` : `Can't reach ${server}. The page shows the last data.`;
  else if (connection === "updated") text = "Upshot was updated. Reload this page to use it.";
  else if (hadTrouble && (connection === "live" || connection === "demo")) text = "Connected again.";
  return <p className="sr-only" role="status">{text}</p>;
}

export function ConnectionSheet() {
  const { isOpen, close } = useSheet(SHEET);
  return isOpen ? <Sheet title="Connection" onClose={close}><ConnectionText /></Sheet> : null;
}

function ConnectionText() {
  const connection = useConnection();
  const [isLeaving, setLeaving] = useState(false);
  const leave = () => {
    setLeaving(true);
    void endSignIn();
  };
  return (
    <div className="flex flex-col items-start gap-2.5 text-sub phone:text-[0.9375rem]">
      <State connection={connection} />
      <BuildLine />
      <Button className="phone:w-full" pending={isLeaving} onClick={leave}>Sign out</Button>
    </div>
  );
}

function State({ connection }: { connection: Connection }): ReactNode {
  const from = useDataFrom();
  const server = useServerName();
  switch (connection) {
    case "demo": return <p>These projects are invented, and their clock stands still. Your own projects are not in here.</p>;
    case "live": return <p>Updates arrive as they happen.{from === null ? null : ` Last contact at ${from}.`}</p>;
    case "updated": return <Updated />;
    case "unreachable": return <Unreachable />;
    case "connecting":
    case "reconnecting":
    case "unverified":
    case "different-server":
    case "sign-in-needed":
    case "signed-out":
      return <p>Connecting to {server}.{from === null ? null : ` Everything shown is from ${from}.`}</p>;
  }
}

function Unreachable() {
  const server = useServerName();
  const refusal = useRefusal();
  const contact = useLastContact();
  const now = useNow();
  const [attempt, setAttempt] = useState<"none" | "pending" | "failed">("none");
  const retry = async () => {
    setAttempt("pending");
    await tryAgain();
    // While the server answers, this is not drawn any more.
    setAttempt("failed");
  };
  return (
    <>
      <Notice icon="offline" title={`Can't reach ${server}`}>
        {refusal ?? (contact === null ? "It did not answer yet." : `Last contact at ${clockTime(contact, now)}, ${shortDuration(now - contact)} ago. Everything shown is from then.`)}
      </Notice>
      {PAGE.isPhoneListener
        ? <p>Your PC may be asleep, switched off, or off the private network. Nothing is lost: replies and comments you already sent are saved on the PC.</p>
        : <p>It may have stopped. Run <OpenCommand /> on this PC to start it again. Nothing is lost: replies and comments you already sent are saved.</p>}
      <p>Until it is back you can read, but you can&apos;t send. A draft stays {PAGE.isPhoneListener ? "on this phone" : "in this browser"}.</p>
      <Button className="phone:w-full" pending={attempt === "pending"} onClick={() => { void retry(); }}><Icon name="retry" />Try again</Button>
      <p className="text-amber empty:hidden" role="status">{attempt === "failed" ? "Tried again just now. Still no answer." : null}</p>
    </>
  );
}

function Updated() {
  const [isLoading, setLoading] = useState(false);
  const reload = () => {
    setLoading(true);
    void loadNewVersion();
  };
  return (
    <>
      <Notice icon="retry" title="Upshot was updated">This page is from another version than its server. Reload it to use the server&apos;s version. Drafts stay.</Notice>
      <Button className="phone:w-full" pending={isLoading} tone="primary" onClick={reload}>Reload the page</Button>
    </>
  );
}

function BuildLine() {
  const server = useServer();
  return server === null ? null : <p className="text-dim">{`Version ${server.data.version}, build ${server.data.build}`}</p>;
}

/** What the page talks to, in the words of somebody who holds a phone or who sits at the PC. */
function useServerName(): string {
  return PAGE.isPhoneListener ? "your PC" : "the dashboard's server";
}

/** The time that everything on the page is from. */
function useDataFrom(): string | null {
  const contact = useLastContact();
  const now = useNow();
  return contact === null ? null : clockTime(contact, now);
}
