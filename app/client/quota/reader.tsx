import { describeReaderProblem, type QuotaReader, type ReaderProvider } from "../../shared/quota.ts";
import { useIsDemo, useNow } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { longDuration, providerName } from "../ui/index.ts";

/** Why a provider has no new reading, and how to get one. While all is well there is nothing to say. */
export function ReaderNote({ reader, hasPools }: { reader: QuotaReader; hasPools: boolean }) {
  const { provider, state, problem, triedAt } = reader;
  const now = useNow();
  if (state === "on" && problem === null) return hasPools ? null : <p>The background check is on and has read nothing yet.</p>;
  if (state === "off") return <p>Upshot does not check {providerName(provider)}&apos;s limits. <HowToTurnOn provider={provider} /></p>;
  return (
    <p>
      <span className="text-amber">{problem === null ? "The reader turned itself off." : describeReaderProblem({ ...reader, problem })}</span>{" "}
      {state === "stopped" ? <HowToTurnOn again provider={provider} /> : null}
      {state === "on" && triedAt !== null ? `Last tried ${longDuration(now - Date.parse(triedAt))} ago. Upshot tries again by itself.` : null}
    </p>
  );
}

/** Only this PC can turn a reader on, because that lets Upshot start the provider's program here. */
function HowToTurnOn({ provider, again = false }: { provider: ReaderProvider; again?: boolean }) {
  const isDemo = useIsDemo();
  const goal = again ? "turn it on again" : "turn it on";
  if (PAGE.isPhoneListener) return `Only your PC can ${goal}.`;
  return (
    <>
      {isDemo ? "The demo checks no provider. On your own dashboard" : "On this PC"}, run{" "}
      <code className="font-mono text-ink select-all">{`upshot dashboard next quota enable ${provider}`}</code> to {goal}.
    </>
  );
}
