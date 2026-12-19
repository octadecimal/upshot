import { Link } from "react-router";

import { describeReaderProblem, type QuotaReader } from "../../shared/quota.ts";
import { useIsDemo, useNow } from "../data/index.ts";
import { linkTo } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { longDuration, providerName } from "../ui/index.ts";

/** Why a provider has no new reading, and how to get one. While all is well there is nothing to say. */
export function ReaderNote({ reader, hasPools }: { reader: QuotaReader; hasPools: boolean }) {
  const { provider, state, problem, triedAt } = reader;
  const now = useNow();
  if (state === "on" && problem === null) return hasPools ? null : <p>The background check is on and has read nothing yet.</p>;
  if (state === "off") return <p>Upshot does not check {providerName(provider)}&apos;s limits. <HowToTurnOn /></p>;
  return (
    <p>
      <span className="text-amber">{problem === null ? "The reader turned itself off." : describeReaderProblem({ ...reader, problem })}</span>{" "}
      {state === "stopped" ? <HowToTurnOn again /> : null}
      {state === "on" && triedAt !== null ? `Last tried ${longDuration(now - Date.parse(triedAt))} ago. Upshot tries again by itself.` : null}
    </p>
  );
}

/** Only this PC can turn a reader on, because that lets Upshot start the provider's program here. */
function HowToTurnOn({ again = false }: { again?: boolean }) {
  const isDemo = useIsDemo();
  const goal = again ? "turn it on again" : "turn it on";
  if (PAGE.isPhoneListener) return `Only your PC can ${goal}.`;
  return (
    <>
      {isDemo ? "The demo checks no provider. On your own dashboard, you" : "You"} can {goal} in{" "}
      <Link className="font-semibold text-mint underline underline-offset-2" to={linkTo("/settings", { section: "providers" })}>Settings</Link>.
    </>
  );
}
