import { useState } from "react";

import { describeReaderProblem, type EnableReader, type ReaderSettings, readerSettingsSchema } from "../../shared/quota.ts";
import { ask } from "../connection/index.ts";
import { type Answer, useAnswer, useIsDemo, useNow, useQuota } from "../data/index.ts";
import { Answered } from "../frame/index.ts";
import { Choice, clockTime, Field, ProviderMark, providerName } from "../ui/index.ts";
import { Outcome, Part, Switch } from "./parts.tsx";
import { ReadingSettings } from "./readings.tsx";
import { useSending } from "./sending.ts";

type Reader = ReaderSettings["readers"][number];

export function ProviderSettings() {
  // What a reader does changes the section, and with it what the settings say about the reader.
  const answer = useAnswer("/api/quota/readers", readerSettingsSchema, useQuota()?.revision ?? 0);
  const isDemo = useIsDemo();
  return (
    <>
      <Part
        about="Upshot can ask each provider's own program on this PC how much of your subscription is left. It reads no password or token, and it never uses the model for it."
        title="Read the quota"
      >
        {isDemo ? <p className="text-sub">The demo reads no provider. Its quota is invented, so no reader can be turned on here.</p> : null}
        <Answered answer={answer} title="The provider settings">
          {({ readers }) => <ul className="divide-y divide-hair rounded-xl border border-edge">{readers.map((reader) => <ProviderReader key={reader.provider} answer={answer} reader={reader} />)}</ul>}
        </Answered>
      </Part>
      <ReadingSettings />
    </>
  );
}

function ProviderReader({ reader, answer }: { reader: Reader; answer: Answer<ReaderSettings> }) {
  const { provider, state, problem, scope, scopes, credits } = reader;
  const sending = useSending();
  const [picked, setPicked] = useState<string | null>(null);
  const isDemo = useIsDemo();
  const name = providerName(provider);
  // With several subscriptions, only the person knows which one this PC is signed in to.
  const chosen = picked ?? scope ?? (scopes.length === 1 ? scopes[0] : undefined) ?? "";
  const enable = (changes: Pick<EnableReader, "canSpendCredits">, done: string) => sending.run("change", async () => {
    answer.accept(await ask("POST", "/api/quota/enable", readerSettingsSchema, { provider, ...(chosen === "" ? {} : { scope: chosen }), ...changes }));
    return done;
  });
  const disable = () => sending.run("change", async () => {
    answer.accept(await ask("POST", "/api/quota/disable", readerSettingsSchema, { provider }));
    return `${name}'s quota is no longer read, and its last reading is gone.`;
  });
  return (
    <li className="flex flex-col gap-2 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ProviderMark provider={provider} />
        <h4 className="min-w-0 flex-1 font-semibold">{name}</h4>
        <Switch
          disabled={isDemo} isOn={state === "on"} label={`Read the quota of ${name}`} pending={sending.isBusy}
          onChange={(on) => { void (on ? enable({}, `${name}'s quota is read from now on.`) : disable()); }}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-x-4">
        <LastResult reader={reader} />
        <Outcome sending={sending} />
      </div>
      {problem === null ? null : <p className="text-amber">{describeReaderProblem({ ...reader, problem })}</p>}
      {scopes.length > 1 && state !== "on" ? (
        <Field hint="Readings of several subscriptions are stored. Choose the one that this PC is signed in to, then turn the reader on." label="Subscription">
          {(control) => (
            <select {...control} value={chosen} onChange={({ target }) => { setPicked(target.value); }}>
              {chosen === "" ? <option value="">Choose one</option> : null}
              {scopes.map((one) => <option key={one} value={one}>{one}</option>)}
            </select>
          )}
        </Field>
      ) : null}
      {provider === "claude" && state === "on" ? <CreditsQuestion reader={reader} onAnswer={(canSpendCredits) => { void enable({ canSpendCredits }, "Your answer is saved."); }} /> : null}
      {provider === "claude" || credits === null || state === "off" ? null : <p className="text-sub">Credits are {credits.canSpend ? "on" : "off"}, as its settings say.</p>}
    </li>
  );
}

function LastResult({ reader: { state, scope, readAt, triedAt } }: { reader: Reader }) {
  const now = useNow();
  if (state === "off") return <p className="text-sub">Upshot does not read it.</p>;
  const read = readAt === null ? "Nothing was read yet." : `Last read ${clockTime(Date.parse(readAt), now)}.`;
  const tried = triedAt === null || triedAt === readAt ? "" : ` Last tried ${clockTime(Date.parse(triedAt), now)}.`;
  return <p className="text-sub">{state === "stopped" ? "It turned itself off. " : null}{scope === null ? null : <>Subscription <code className="font-mono">{scope}</code>. </>}{read}{tried}</p>;
}

/** Only the person knows this about their Claude account, so the page never says more than what they answered. */
function CreditsQuestion({ reader: { credits, scope }, onAnswer }: { reader: Reader; onAnswer: (canSpend: boolean) => void }) {
  const now = useNow();
  const isOld = credits !== null && Date.parse(credits.until) <= now;
  const isAhead = credits !== null && Date.parse(credits.at) > now;
  const counted = isOld || isAhead ? null : credits;
  const question = "Does your account spend usage credits once a limit is reached?";
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-edge bg-bg px-3 py-2.5">
      <p className="font-semibold">{question}</p>
      <Choice
        label={question} value={counted === null ? "open" : counted.canSpend ? "yes" : "no"}
        options={[{ value: "no", label: "No" }, { value: "yes", label: "Yes" }, ...(counted === null ? [{ value: "open", label: "Not answered" }] as const : [])]}
        onChange={(value) => { if (value !== "open") onAnswer(value === "yes"); }}
      />
      <p className="text-xs text-dim">
        Claude Code does not tell Upshot. Your answer counts for 30 days, and only for the subscription <code className="font-mono">{scope ?? "default"}</code>.{" "}
        {counted === null ? null : `You answered ${clockTime(Date.parse(counted.at), now)}, and it counts until ${clockTime(Date.parse(counted.until), now)}.`}
        {isOld ? "Your last answer is too old to count. " : null}
        {isAhead ? "Your last answer has a time that this PC's clock has not reached, so it does not count. " : null}
        {counted === null ? "Until you answer, a used-up limit holds work, because what it would cost is not known." : null}
      </p>
    </div>
  );
}
