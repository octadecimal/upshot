import type { SavedSnapshot } from "../../shared/receiver-workspace.ts";
import { useNow, useProjects, useReceiverWorkspace } from "../data/index.ts";
import { linkTo, OpenOnPC, Screen, useParameters } from "../frame/index.ts";
import { clockTime, EmptyState, SnapshotReadAt } from "../ui/index.ts";
import { NeedRow, RowGroup } from "./lists.tsx";

type Question = Extract<SavedSnapshot, { kind: "questions" }>["questions"][number];

function useQuestionReports() {
  const { project } = useParameters();
  const projects = useProjects();
  const workspace = useReceiverWorkspace();
  const reports = workspace?.snapshots.flatMap(row => {
    if (row.kind !== "questions" || (project !== null && row.project !== project)) return [];
    const owner = projects.find(one => one.id === row.project);
    return owner === undefined ? [] : [{ row, owner }];
  }) ?? [];
  return { reports, isOff: workspace?.availability.questions === "off" };
}

export function SharedNeedsYou() {
  const now = useNow();
  const { reports, isOff } = useQuestionReports();
  return <div className="flex flex-col gap-3">
    {reports.length === 0 ? <EmptyState icon="inbox" title="No shared question reports">
      {isOff ? "Sharing is off for this viewer." : "No permitted, unexpired question report is available."}
    </EmptyState> : null}
    {reports.map(({ row, owner }) => <div key={owner.id} className="overflow-hidden rounded-xl border border-edge bg-surface">
      <div className="px-3.5 pt-2.5 pb-2"><SnapshotReadAt row={row} /></div>
      <RowGroup title={owner.name}>
        {row.questions.length === 0 ? <p className="px-3.5 pb-3 text-sub">No open questions in this snapshot.</p> : (
          <ul className="divide-y divide-edge">{row.questions.map(question => <li key={question.id}>
            <NeedRow to={linkTo("/question", { project: owner.id, question: question.id })} kind="question" selected={false}
              where={question.askedAt === undefined ? null : <>Asked {clockTime(question.askedAt, now)}</>}
              text={question.text} time={null} isUrgent={false} foot={questionStatus(question, now)} />
          </li>)}</ul>
        )}
      </RowGroup>
    </div>)}
    <OpenOnPC />
  </div>;
}

export function SharedQuestion() {
  const { project, of, question: id } = useParameters();
  const now = useNow();
  const { reports } = useQuestionReports();
  const report = reports.find(({ row }) => row.project === (project ?? of));
  const question = report?.row.questions.find(row => row.id === id);
  return <Screen title="Question" place={report?.owner.name ?? null}>
    {report === undefined || question === undefined
      ? <EmptyState action={<OpenOnPC />} icon="inbox" title="Question unavailable">No permitted, unexpired report matches this question.</EmptyState>
      : <article className="flex max-w-176 flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 wrap-anywhere">
        <h2 className="font-semibold">{question.text}</h2>
        <p className="text-sub">{questionStatus(question, now)}{question.askedAt === undefined ? null : <> · Asked {clockTime(question.askedAt, now)}</>}</p>
        {question.detail === undefined ? null : <p className="whitespace-pre-line">{question.detail}</p>}
        {question.plan === undefined ? null : <p className="font-mono text-sub">{question.plan}{question.slice === undefined ? null : "/" + question.slice}</p>}
        <SnapshotReadAt row={report.row} />
        <OpenOnPC owner={report.owner.id} />
      </article>}
  </Screen>;
}

function questionStatus(question: Question, now: number): string {
  return "Open at last report" + (question.deadline === null ? "" : " · Due " + clockTime(question.deadline, now));
}
