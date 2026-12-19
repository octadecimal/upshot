import { useState } from "react";

import { insightsSchema, type Learning } from "../../shared/insights.ts";
import { deletedSchema } from "../../shared/settings.ts";
import { ask } from "../connection/index.ts";
import { useAnswer, useSettingsVersion } from "../data/index.ts";
import { Answered } from "../frame/index.ts";
import { Field, Notice } from "../ui/index.ts";
import { AskedFirst, Line, Outcome, Part, Switch } from "./parts.tsx";
import { useSending } from "./sending.ts";

export function LearningSettings() {
  const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
  return <Answered answer={answer} title="The learning settings">{({ learning }) => <LearningFields learning={learning} reload={async () => { await answer.reload(); }} />}</Answered>;
}

function LearningFields({ learning, reload }: { learning: Learning; reload: () => Promise<void> }) {
  const recording = useSending();
  const deleting = useSending();
  const { enabled, total, projects, problem } = learning;
  const [picked, setPicked] = useState<string | null>(null);
  const project = projects.find(({ id }) => id === picked) ?? projects[0] ?? null;

  const record = (on: boolean) => recording.run("record", async () => {
    await ask("PUT", "/api/settings/learning", insightsSchema.shape.learning, { enabled: on });
    await reload();
    return on ? "Results are recorded from now on." : "Nothing is recorded any more. The results so far stay.";
  });
  const forget = async (id: string) => {
    const { deleted } = await ask("POST", "/api/settings/learning/forget", deletedSchema, { project: id });
    await reload();
    return `Deleted ${resultsOf(deleted)} of ${id}.`;
  };
  const reset = async () => {
    const { deleted } = await ask("POST", "/api/settings/learning/reset", deletedSchema, { confirm: true });
    await reload();
    return `Deleted ${resultsOf(deleted)}.`;
  };
  return (
    <>
      {problem === null ? null : <Notice icon="warning" title="The results could not be read">{problem}</Notice>}
      <Part title="Recording">
        <Line
          about={<>How tasks went, without any text of them. It stays in <code className="font-mono">~/.upshot-learning/</code> on this PC. Recorded so far: {resultsOf(total)}.</>}
          name="Record how models do their work"
        >
          <Switch isOn={enabled} label="Record how models do their work" pending={recording.isBusy} onChange={(on) => { void record(on); }} />
        </Line>
        <Outcome sending={recording} />
      </Part>
      <Part about="Deleted results cannot be brought back. Whether new ones are recorded stays as it is." title="Delete results">
        {project === null ? <p className="text-sub">No results are recorded.</p> : (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-[1_1_16rem]">
              <Field label="Project">
                {(control) => (
                  <select {...control} value={project.id} onChange={({ target }) => { setPicked(target.value); }}>
                    {projects.map(({ id, count }) => <option key={id} value={id}>{`${id} (${resultsOf(count)})`}</option>)}
                  </select>
                )}
              </Field>
            </div>
            <AskedFirst
              confirm="Delete them" name="Delete this project's results" sending={deleting} work={() => forget(project.id)}
              question={`This deletes ${resultsOf(project.count)} of ${project.id} for good.`}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <AskedFirst
            confirm="Delete all" disabled={total === 0} name="Delete all results" sending={deleting} work={reset}
            question={`This deletes ${resultsOf(total)} of every project for good. Upshot then begins to compare models from nothing.`}
          />
          <Outcome sending={deleting} />
        </div>
      </Part>
    </>
  );
}

function resultsOf(count: number): string {
  return count === 1 ? "1 result" : `${String(count)} results`;
}
