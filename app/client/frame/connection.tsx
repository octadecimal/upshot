import { useEffect, useState } from "react";
import { Link } from "react-router";

import { sessionSchema } from "../../shared/sign-in.ts";
import { ask } from "../connection/index.ts";
import { type Connection, useConnection } from "../data/index.ts";
import { endSignIn, reportProblem } from "../sign-in/index.tsx";
import { Button, LiveDot, Popover, Sheet } from "../ui/index.ts";
import { useSheet } from "./links.ts";

const CONNECTIONS: Readonly<Record<Connection, { name: string; text: string }>> = {
  demo: { name: "Demo", text: "These projects are invented. The preview does not show your own projects yet." },
};

/** What the connection is, in the desktop's bar. */
export function ConnectionButton() {
  const { name } = CONNECTIONS[useConnection()];
  return (
    <Popover
      button={<><LiveDot /><span className="sr-only">Connection:</span> {name}</>}
      buttonClass="inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border border-transparent px-2.25 text-xs text-sub compact:px-1.5 hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink"
      label="Connection"
    >
      <h2 className="label">Connection</h2>
      <ConnectionText />
    </Popover>
  );
}

/** The same at the top of each phone tab. It opens a sheet. */
export function ConnectionLink() {
  const { name } = CONNECTIONS[useConnection()];
  const { link, state } = useSheet(SHEET);
  return (
    <Link className="inline-flex min-h-11 flex-none items-center" state={state} to={link}>
      <span className="inline-flex min-h-8 items-center gap-1.75 whitespace-nowrap rounded-full border border-edge bg-surface px-3 text-compact font-semibold text-sub">
        <LiveDot /><span className="sr-only">Connection:</span> {name}
      </span>
    </Link>
  );
}

const SHEET = "connection";

export function ConnectionSheet() {
  const { isOpen, close } = useSheet(SHEET);
  return isOpen ? <Sheet title="Connection" onClose={close}><ConnectionText /></Sheet> : null;
}

function ConnectionText() {
  const { text } = CONNECTIONS[useConnection()];
  const [isLeaving, setLeaving] = useState(false);
  const leave = () => {
    setLeaving(true);
    void endSignIn();
  };
  return (
    <div className="flex flex-col items-start gap-2 text-sub phone:text-[0.9375rem]">
      <p>{text}</p>
      <BuildLine />
      <Button className="mt-1 phone:w-full" pending={isLeaving} onClick={leave}>Sign out</Button>
    </div>
  );
}

/** Asks the server each time that the panel opens, so it also finds out whether the server still answers. */
function BuildLine() {
  const [text, setText] = useState("Reading the version");
  useEffect(() => {
    let isShown = true;
    ask("GET", "/api/session", sessionSchema)
      .then(({ version, build }) => { if (isShown) setText(`Version ${version}, build ${build}`); })
      .catch((error: unknown) => {
        if (isShown && !reportProblem(error)) setText("The version could not be read. Close this and try again.");
      });
    return () => { isShown = false; };
  }, []);
  return <p className="text-dim">{text}</p>;
}
