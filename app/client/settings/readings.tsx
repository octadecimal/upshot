import { useState } from "react";

import { type Allowance, allowanceSchema, LIMITS, type Readings, readingsSchema } from "../../shared/settings.ts";
import { ask } from "../connection/index.ts";
import { type Answer, useAnswer, useIsConnected, useIsDemo, useNow, useSettingsVersion } from "../data/index.ts";
import { Answered } from "../frame/index.ts";
import { Button, Choice, clockTime, Field, Notice, ProviderMark, providerName } from "../ui/index.ts";
import { AskedFirst, Outcome, Part } from "./parts.tsx";
import { allowanceOf, allowancesOf, readingOf, type ReadingProblem, type Typed } from "./reading-form.ts";
import { type Sending, useSending } from "./sending.ts";

const PATH = "/api/settings/readings";
type Reading = Readings["readings"][number];

/** Readings in files, which a person types here or a command saves. They count beside what the readers take. */
export function ReadingSettings() {
  const answer = useAnswer(PATH, readingsSchema, useSettingsVersion());
  const isDemo = useIsDemo();
  return (
    <Answered answer={answer} title="The stored readings">
      {(data) => (
        <>
          <Part about="What you read in a provider's own page, for a provider that Upshot does not read." title="Type a reading">
            {isDemo ? <Notice icon="computer" title="The demo's quota is invented">What you type is stored, and the quota on the other pages stays as it is.</Notice> : null}
            <ReadingForm answer={answer} readings={data.readings} />
          </Part>
          <Part about="Readings that you typed or that a command saved. What Upshot read by itself is not among them." title="Stored readings">
            <StoredReadings answer={answer} data={data} />
          </Part>
        </>
      )}
    </Answered>
  );
}

const FIRST: Readonly<Record<Allowance["provider"], Allowance>> = {
  codex: { provider: "codex", scope: "", limit: "codex" },
  claude: { provider: "claude", scope: "" },
  antigravity: { provider: "antigravity", scope: "", group: "gemini" },
};
const PROVIDERS = allowanceSchema.options.map(({ shape }) => shape.provider.value).map((value) => ({ value, label: providerName(value) }));
const NEW = "new";

function ReadingForm({ answer, readings }: { answer: Answer<Readings>; readings: Readings["readings"] }) {
  const [picked, setPicked] = useState(NEW);
  const [own, setOwn] = useState<Allowance>(FIRST.codex);
  const [typed, setTyped] = useState<Typed>({});
  const [problem, setProblem] = useState<ReadingProblem | null>(null);
  const isConnected = useIsConnected();
  const sending = useSending();
  const now = useNow();
  const known = allowancesOf(readings);
  const chosen = known.find(({ id }) => id === picked)?.allowance ?? null;
  const allowance = chosen ?? own;
  const changed = () => {
    setProblem(null);
    sending.forget();
  };
  const save = () => {
    const read = readingOf(allowance, typed, now);
    if ("problem" in read) {
      setProblem(read);
      return;
    }
    void sending.run("save", async () => {
      answer.accept(await ask("POST", PATH, readingsSchema, read.reading));
      setTyped({});
      return "Saved. A limit that you left empty has no reading now.";
    });
  };
  const errorOf = (field: string) => problem?.field === field ? problem.problem : null;
  return (
    <form
      noValidate className="flex flex-col gap-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {known.length === 0 ? null : (
        <Field label="Allowance">
          {(control) => (
            <select
              {...control} value={chosen === null ? NEW : picked}
              onChange={({ target }) => {
                setPicked(target.value);
                setTyped({});
                changed();
              }}
            >
              <option value={NEW}>Another one</option>
              {known.map(({ id }) => <option key={id} value={id}>{id}</option>)}
            </select>
          )}
        </Field>
      )}
      {chosen !== null ? null : (
        <NewAllowance
          allowance={own} errorOf={errorOf}
          onChange={(next) => {
            setOwn(next);
            // Each provider has limits of its own.
            if (next.provider !== own.provider) setTyped({});
            changed();
          }}
        />
      )}
      <div className="grid gap-3 min-[560px]:grid-cols-2">
        {LIMITS[allowance.provider].map(({ window, name }) => {
          const { left, reset } = typed[window] ?? { left: "", reset: "" };
          const change = (changes: Partial<Typed[string]>) => {
            setTyped({ ...typed, [window]: { left, reset, ...changes } });
            changed();
          };
          return (
            <fieldset key={window} className="flex min-w-0 flex-col gap-3 rounded-lg border border-edge px-3 pt-1 pb-3">
              <legend className="px-1 font-semibold">{name}</legend>
              <Field error={errorOf(`left ${window}`)} label="Percent left">
                {(control) => <input {...control} autoComplete="off" inputMode="decimal" type="text" value={left} onChange={({ target }) => { change({ left: target.value }); }} />}
              </Field>
              <Field error={errorOf(`reset ${window}`)} hint="For example +4h, or 2026-12-19T18:00Z. You can leave it empty." label="Resets">
                {(control) => <input {...control} autoComplete="off" type="text" value={reset} onChange={({ target }) => { change({ reset: target.value }); }} />}
              </Field>
            </fieldset>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!isConnected} pending={sending.isBusy} tone="primary" type="submit">Save the reading</Button>
        {problem?.field === null ? <p className="text-xs text-rose" role="alert">{problem.problem}</p> : <Outcome sending={sending} />}
      </div>
    </form>
  );
}

function NewAllowance({ allowance, errorOf, onChange }: { allowance: Allowance; errorOf: (field: string) => string | null; onChange: (allowance: Allowance) => void }) {
  const { provider, scope } = allowance;
  return (
    <>
      <div className="flex"><Choice label="Provider" options={PROVIDERS} value={provider} onChange={(next) => { onChange({ ...FIRST[next], scope }); }} /></div>
      <div className="grid gap-3 min-[560px]:grid-cols-2">
        <Field error={errorOf("scope")} hint="A name of your own for it, such as default." label="Subscription">
          {(control) => <input {...control} autoComplete="off" spellCheck={false} type="text" value={scope} onChange={({ target }) => { onChange({ ...allowance, scope: target.value.trim() }); }} />}
        </Field>
        {allowance.provider === "codex" ? (
          <Field error={errorOf("limit")} hint="The limit's name, which is usually codex." label="Codex limit">
            {(control) => <input {...control} autoComplete="off" spellCheck={false} type="text" value={allowance.limit} onChange={({ target }) => { onChange({ ...allowance, limit: target.value.trim() }); }} />}
          </Field>
        ) : null}
        {allowance.provider === "antigravity" ? (
          <div className="flex flex-col items-start gap-1.5">
            <p className="font-semibold text-sub">Models</p>
            <Choice label="Models" options={[{ value: "gemini", label: "Gemini" }, { value: "claude_gpt", label: "Claude and GPT" }]} value={allowance.group} onChange={(group) => { onChange({ ...allowance, group }); }} />
          </div>
        ) : null}
      </div>
    </>
  );
}

type Remove = (body: { all: true } | Pick<Reading, "source" | "scope">, done: string) => Promise<string>;

function StoredReadings({ answer, data: { readings, problem } }: { answer: Answer<Readings>; data: Readings }) {
  const sending = useSending();
  const remove: Remove = async (body, done) => {
    answer.accept(await ask("POST", `${PATH}/remove`, readingsSchema, body));
    return done;
  };
  return (
    <>
      {problem === null ? null : <Notice icon="warning" title="The stored readings could not be read">{problem}</Notice>}
      {readings.length === 0 && problem === null ? <p className="text-sub">None are stored.</p> : null}
      {readings.length === 0 ? null : (
        <ul className="divide-y divide-hair rounded-xl border border-edge">
          {readings.map((reading) => <StoredReading key={`${reading.source} ${reading.scope}`} reading={reading} remove={remove} sending={sending} />)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <AskedFirst
          confirm="Remove all" disabled={readings.length === 0 && problem === null} name="Remove all readings" sending={sending}
          question="This removes every stored reading, also those that a command saved. What the readers took by themselves stays."
          work={() => remove({ all: true }, "Every stored reading is gone.")}
        />
        <Outcome sending={sending} />
      </div>
    </>
  );
}

function StoredReading({ reading: { source, scope, observedAt, isStale, pools }, remove, sending }: { reading: Reading; remove: Remove; sending: Sending }) {
  const now = useNow();
  const isConnected = useIsConnected();
  const name = pools.map(({ id }) => id).join(", ");
  const key = `remove ${source} ${scope}`;
  const work = () => remove({ source, scope }, `The reading of ${name} is gone.`);
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 px-3.5 py-3">
      <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-2">
        {pools.map(({ id, provider, name: own, windows }) => (
          <div key={id}>
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 font-semibold"><ProviderMark provider={provider} /><span className="min-w-0">{own ?? id}</span>{own === null ? null : <span className="font-mono text-xs font-normal text-dim">{id}</span>}</p>
            <ul className="mt-0.5 text-sub">
              {windows.map(({ window, remaining, resetAt }) => <li key={window}>{windowName(id, window)}: {Math.round(remaining)}% left{resetText(resetAt, now)}</li>)}
            </ul>
          </div>
        ))}
        <p className={`text-xs ${isStale ? "text-amber" : "text-dim"}`}>{source === "manual" ? "Typed" : "Saved by a command"} {clockTime(Date.parse(observedAt), now)}.{isStale ? " It is too old to count." : null}</p>
      </div>
      {source === "manual" ? (
        <Button aria-label={`Remove the reading of ${name}`} disabled={!isConnected} pending={sending.outcome.kind === "busy" && sending.outcome.what === key} onClick={() => { void sending.run(key, work); }}>Remove</Button>
      ) : (
        <AskedFirst
          confirm="Remove it" name="Remove a saved reading" sending={sending} work={work}
          question={`This removes what a command saved for the subscription “${scope}” (${name}), and the readings that you typed for the same subscription.`}
        />
      )}
    </li>
  );
}

function resetText(resetAt: string | null, now: number): string {
  if (resetAt === null) return "";
  const time = Date.parse(resetAt);
  return time <= now ? ", and it has reset since" : `, resets ${clockTime(time, now)}`;
}

/** The limit's name, or its ID when the provider has no such limit here. */
function windowName(id: string, window: string): string {
  const allowance = allowanceOf(id);
  return (allowance === null ? undefined : LIMITS[allowance.provider].find((one) => one.window === window)?.name) ?? window;
}
