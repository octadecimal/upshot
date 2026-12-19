import { useState } from "react";
import { Link } from "react-router";
import { z } from "zod";

import { insightsSchema } from "../../shared/insights.ts";
import { type RoutingAnswer, routingAnswerSchema } from "../../shared/settings.ts";
import { ask } from "../connection/index.ts";
import { type Answer, useAnswer, useIsConnected, useNow, useSettingsVersion } from "../data/index.ts";
import { Answered, linkTo } from "../frame/index.ts";
import { Button, Choice, clockTime, Field, Notice, timeLeft } from "../ui/index.ts";
import { useDraft } from "./draft.ts";
import { AskedFirst, Line, Part, SaveBar } from "./parts.tsx";
import { type FormProblem, formOf, type RoutingForm, valuesOf } from "./routing-form.ts";

const PATH = "/api/settings/routing";
const UNSET = "unset";
const STRATEGIES = ["balanced", "quality", "conserve", "utilize", "manual"].map((name) => ({ value: name, label: name }));
const HOUR = 3_600_000;

export function RoutingSettings() {
  const answer = useAnswer(PATH, routingAnswerSchema, useSettingsVersion());
  return (
    <>
      <Answered answer={answer} title="Your routing preferences">{(data) => <RoutingFields answer={answer} data={data} />}</Answered>
      <ProjectFiles />
    </>
  );
}

function RoutingFields({ answer, data }: { answer: Answer<RoutingAnswer>; data: RoutingAnswer }) {
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const isConnected = useIsConnected();
  const draft = useDraft(answer, data, ({ values }) => formOf(values), (form: RoutingForm, revision) => {
    const read = valuesOf(form);
    if ("problem" in read) throw new Error("The form was read before it was sent.");
    return ask("PUT", PATH, routingAnswerSchema, { values: read.values, revision });
  });
  const { form, sending } = draft;
  const edit: typeof draft.edit = (changes) => {
    setProblem(null);
    draft.edit(changes);
  };
  /** Goes on only with a form that can be sent. */
  const whenReadable = (go: () => void) => () => {
    const read = valuesOf(form);
    if ("problem" in read) setProblem(read);
    else go();
  };
  const check = () => {
    const read = valuesOf(form);
    if ("values" in read) {
      void sending.run("check", async () => {
        await ask("POST", `${PATH}/check`, z.object({}), { values: read.values });
        return "These rules are valid. They are not saved yet.";
      });
    }
  };
  const clear = async () => {
    answer.accept(await ask("POST", `${PATH}/clear`, routingAnswerSchema, { revision: data.revision }));
    draft.forget();
    return "Your preferences are gone. The defaults and each project's own rules count now.";
  };
  const errorOf = (field: FormProblem["field"]) => problem?.field === field ? problem.problem : null;
  const rule = (field: FormProblem["field"], label: string, hint: string, isList: boolean) => (
    <Field error={errorOf(field)} hint={hint} label={label}>
      {(control) => {
        const props = { ...control, className: `${control.className} font-mono text-xs`, value: form[field], spellCheck: false, autoComplete: "off" } as const;
        return isList
          ? <textarea {...props} rows={3} onChange={({ target }) => { edit({ [field]: target.value }); }} />
          : <input {...props} type="text" onChange={({ target }) => { edit({ [field]: target.value }); }} />;
      }}
    </Field>
  );
  return (
    <>
      {data.problem === null ? null : <Notice icon="warning" title="Routing does not use your preferences now">{data.problem}</Notice>}
      <Part about={<>These are in <code className="font-mono">~/.upshot-routing/preferences.json</code> and count in every project. A rule names a route by its fields, such as <code className="font-mono">modelProvider=openai, host=codex</code>.</>} title="Your preferences">
        <Strategy label="Strategy" value={form.strategy} onChange={(strategy) => { edit({ strategy }); }} />
        {rule("pin", "Must match", "Only routes that match this one rule are used.", false)}
        {rule("allow", "Allowed", "Only routes that match one of these are used. Write one rule on each line.", true)}
        {rule("prefer", "Preferred", "These are tried first, from top to bottom. Write one rule on each line.", true)}
      </Part>
      <Part title="Use that costs money">
        <Line about="Whether a route may be used when a subscription does not include it." name="Paid use">
          <Choice
            label="Paid use" options={[{ value: UNSET, label: "Not set" }, { value: "yes", label: "Allow" }, { value: "no", label: "Block" }]}
            value={form.allowMetered === null ? UNSET : form.allowMetered ? "yes" : "no"}
            onChange={(chosen) => { edit({ allowMetered: chosen === UNSET ? null : chosen === "yes" }); }}
          />
        </Line>
        <div className="grid gap-3 min-[480px]:grid-cols-[minmax(0,1fr)_9rem]">
          <Field hint="Leave it empty for no limit." label="Highest cost of a task">
            {(control) => <input {...control} inputMode="decimal" type="text" value={form.maxCost} onChange={({ target }) => { edit({ maxCost: target.value }); }} />}
          </Field>
          <Field hint="Three letters" label="Currency">
            {(control) => <input {...control} maxLength={3} type="text" value={form.currency} onChange={({ target }) => { edit({ currency: target.value }); }} />}
          </Field>
        </div>
      </Part>
      <Part about="These go before your other rules until a moment that you choose. Then they count for nothing." title="Timed rules">
        <Strategy label="Timed strategy" value={form.timedStrategy} onChange={(timedStrategy) => { edit({ timedStrategy }); }} />
        {rule("timedPin", "Timed: must match", "One rule.", false)}
        {rule("timedAllow", "Timed: allowed", "One rule on each line.", true)}
        {rule("timedPrefer", "Timed: preferred", "One rule on each line.", true)}
        <Until text={form.expiresAt} onChange={(expiresAt) => { edit({ expiresAt }); }} />
      </Part>
      <SaveBar draft={{ ...draft, save: whenReadable(draft.save), applyMine: whenReadable(draft.applyMine) }}>
        <Button disabled={!isConnected} pending={sending.outcome.kind === "busy" && sending.outcome.what === "check"} onClick={whenReadable(check)}>Check</Button>
        <AskedFirst
          confirm="Clear them" disabled={!data.exists} name="Clear my preferences" sending={sending} work={clear}
          question="This deletes your own preferences file, and with it every rule on this page. Routing then uses its defaults and each project's own rules."
        />
      </SaveBar>
    </>
  );
}

function Strategy({ label, value, onChange }: { label: string; value: string | null; onChange: (value: string | null) => void }) {
  // A strategy of a later version is shown as it is, and stays until another one is chosen.
  const known = value === null || STRATEGIES.some((one) => one.value === value) ? STRATEGIES : [...STRATEGIES, { value, label: value }];
  return (
    <Line name={label}>
      <Choice label={label} options={[{ value: UNSET, label: "Not set" }, ...known]} value={value ?? UNSET} onChange={(chosen) => { onChange(chosen === UNSET ? null : chosen); }} />
    </Line>
  );
}

function Until({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const now = useNow();
  const time = Date.parse(text);
  const left = Number.isNaN(time) ? null : timeLeft(time - now);
  const said = Number.isNaN(time) ? null : left === null ? `This ended ${clockTime(time, now)}.` : `They end ${clockTime(time, now)}, in ${left}.`;
  return (
    <div className="flex flex-col gap-2">
      <Field hint={said ?? "A time with its zone, such as 2026-12-19T18:00Z."} label="They count until">
        {(control) => <input {...control} className={`${control.className} font-mono text-xs`} type="text" value={text} onChange={({ target }) => { onChange(target.value); }} />}
      </Field>
      <div aria-label="Set how long" className="flex flex-wrap gap-2" role="group">
        {([["1 hour", 1], ["6 hours", 6], ["1 day", 24], ["7 days", 168]] as const).map(([name, hours]) => (
          <Button key={name} onClick={() => { onChange(new Date(now + hours * HOUR).toISOString().replace(/\.\d+Z$/, "Z")); }}>{name}</Button>
        ))}
        <Button tone="quiet" onClick={() => { onChange(""); }}>No time</Button>
      </div>
    </div>
  );
}

/** What the projects' own files say. They are tracked in Git, so a change goes through a pull request. */
function ProjectFiles() {
  const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
  return (
    <Part about={<>A project&apos;s rules are in its <code className="font-mono">.upshot-routing.json</code>, which everyone in the project shares. They can only be read here. Change them with a pull request.</>} title="Each project's rules">
      <Answered answer={answer} title="The projects' rules">
        {({ policy: { projects } }) => projects.length === 0 ? <p className="text-sub">No project is registered.</p> : (
          <ul className="divide-y divide-hair rounded-xl border border-edge">
            {projects.map(({ id, name, layer, problem }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2.5">
                <b className="min-w-0 flex-1 font-semibold">{name}</b>
                <span className={problem === null ? "text-sub" : "text-amber"}>{problem ?? (layer === null ? "No rules of its own" : `Strategy ${layer.strategy ?? "not set"}`)}</span>
                <Link className="inline-flex min-h-8 items-center font-semibold text-mint" to={linkTo("/insights", { project: id })}>See what counts</Link>
              </li>
            ))}
          </ul>
        )}
      </Answered>
    </Part>
  );
}

