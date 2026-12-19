import type { ReactNode } from "react";
import type { z } from "zod";

import { describeBuild } from "../../shared/build-info.ts";
import { type Startup, type startupChangeSchema, startupSchema } from "../../shared/startup.ts";
import { ask } from "../connection/index.ts";
import { useAnswer, useNow } from "../data/index.ts";
import { Answered } from "../frame/index.ts";
import { Button, clockTime, Notice } from "../ui/index.ts";
import { Line, Outcome, Part, Switch } from "./parts.tsx";
import { useSending } from "./sending.ts";
import { ENDS, LOGIN, PROBLEMS, UNAVAILABLE } from "./startup-words.ts";

const PATH = "/api/startup";

export function StartupSettings() {
  // Only a login or a change here makes it another one, and a page asks again after each reconnect.
  const answer = useAnswer(PATH, startupSchema, 0);
  const sending = useSending();
  const change = (login: z.infer<typeof startupChangeSchema>["login"]) => {
    void sending.run("change", async () => {
      answer.accept(await ask("PUT", PATH, startupSchema, { login }));
      return login === "on" ? "The dashboard starts at your next login." : "The dashboard does not start at login any more. This server goes on until it stops.";
    });
  };
  return (
    <Answered answer={answer} title="The startup settings">
      {(startup) => (
        <>
          <Part title="Start at login">
            {startup.unavailable === null
              ? <><LoginSwitch change={change} pending={sending.isBusy} startup={startup} /><Outcome sending={sending} /></>
              : <p className="text-sub">{UNAVAILABLE[startup.unavailable]}</p>}
          </Part>
          <Status startup={startup} />
        </>
      )}
    </Answered>
  );
}

function LoginSwitch({ startup: { login, problem }, change, pending }: { startup: Startup; change: (login: "on" | "off") => void; pending: boolean }) {
  return (
    <>
      <Line about="The server starts when you log in to this PC, without a window, and starts again after a crash." name="Start the dashboard at login">
        <Switch isOn={login === "on" || login === "broken"} label="Start the dashboard at login" pending={pending} onChange={(on) => { change(on ? "on" : "off"); }} />
      </Line>
      {login === "on" || login === "off" ? null : (
        <Notice icon="warning" title={login === "blocked" ? "Windows does not start it" : "It cannot start"}>{LOGIN[login]} {problem === null ? null : PROBLEMS[problem]}</Notice>
      )}
      {login === "broken" ? <div><Button pending={pending} onClick={() => { change("on"); }}>Repair it</Button></div> : null}
    </>
  );
}

function Status({ startup: { installed, restarts, lastCrash, failedBuilds, ended } }: { startup: Startup }) {
  const now = useNow();
  const at = (time: string) => clockTime(Date.parse(time), now);
  return (
    <Part title="Status">
      <dl className="grid gap-x-4 gap-y-2.5 min-[480px]:grid-cols-[9rem_minmax(0,1fr)]">
        <Row name="Starts at login">{installed === null ? "Nothing is installed for it." : describeBuild({ ...installed, ready: true })}</Row>
        <Row name="This server">{restarts ? "It starts again after a crash." : "It was started by hand, so it does not start again after a crash."}</Row>
        <Row name="Last crash">{lastCrash === null ? "None is known." : <>{at(lastCrash.at)}, build {lastCrash.build}, <code className="font-mono">{lastCrash.reason}</code></>}</Row>
        {failedBuilds.length === 0 ? null : <Row name="Not started again">{`These builds kept crashing: ${failedBuilds.join(", ")}.`}</Row>}
        {ended === null ? null : <Row name="Gave up">{`${at(ended.at)}. ${ENDS[ended.reason]}`}</Row>}
      </dl>
    </Part>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="contents max-[479px]:block">
      <dt className="text-sub">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
