import type { z } from "zod";

import { type General, generalAnswerSchema } from "../../shared/settings.ts";
import { ask } from "../connection/index.ts";
import { type Answer, useAnswer, useSettingsVersion } from "../data/index.ts";
import { Answered } from "../frame/index.ts";
import { Choice, Notice } from "../ui/index.ts";
import { useDraft } from "./draft.ts";
import { Line, Part, SaveBar } from "./parts.tsx";

type GeneralAnswer = z.infer<typeof generalAnswerSchema>;
const PATH = "/api/settings/general";

export function GeneralSettings() {
  const answer = useAnswer(PATH, generalAnswerSchema, useSettingsVersion());
  return <Answered answer={answer} title="The general settings">{(data) => <GeneralForm answer={answer} data={data} />}</Answered>;
}

function GeneralForm({ answer, data }: { answer: Answer<GeneralAnswer>; data: GeneralAnswer }) {
  const draft = useDraft(answer, data, ({ general }) => general, (general: General, revision) => ask("PUT", PATH, generalAnswerSchema, { general, revision }));
  const { form: { timeZone, view, openOnly }, edit } = draft;
  return (
    <>
      {data.problem === null ? null : <Notice icon="warning" title="The saved choices cannot be used">{data.problem}</Notice>}
      <Part title="What you see first">
        <Line about="A project opens in this view until you choose another one." name="Default view">
          <Choice
            label="Default view" value={view}
            options={[{ value: "plan", label: "Plan" }, { value: "list", label: "List" }, { value: "board", label: "Board" }, { value: "graph", label: "Graph" }, { value: "timeline", label: "Timeline" }]}
            onChange={(chosen) => { edit({ view: chosen }); }}
          />
        </Line>
        <Line about="Whether lists begin with the slices that are already merged." name="Slices">
          <Choice label="Slices" options={[{ value: "open", label: "Open only" }, { value: "all", label: "Include merged" }]} value={openOnly ? "open" : "all"} onChange={(chosen) => { edit({ openOnly: chosen === "open" }); }} />
        </Line>
        <Line about="The zone of every time. The Timeline can show another one for a while." name="Time zone">
          <Choice label="Time zone" options={[{ value: "local", label: "This computer's" }, { value: "utc", label: "UTC" }]} value={timeZone} onChange={(chosen) => { edit({ timeZone: chosen }); }} />
        </Line>
      </Part>
      <SaveBar draft={draft} />
    </>
  );
}
