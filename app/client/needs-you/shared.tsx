import { actionLabel, isCurrentMemberBlocker } from "../../shared/human-action.ts";
import { questionSourceKey, type SavedSnapshot } from "../../shared/receiver-workspace.ts";
import { useActivityNow, useNow, useReceiverQuestions } from "../data/index.ts";
import { linkTo, OpenOnPC, Screen, useParameters } from "../frame/index.ts";
import { clockTime, EmptyState, QuestionCoverage, SnapshotReadAt } from "../ui/index.ts";
import { SharedActions } from "./actions.tsx";
import { NeedRow, RowGroup } from "./lists.tsx";

type Question = Extract<SavedSnapshot, { kind: "questions" }>["questions"][number];

export function SharedNeedsYou() {
  const now = useNow();
  const { project } = useParameters();
  const selection = useReceiverQuestions(project);
  const { actions, coverage } = selection;
  const reports = actions.length > 0 ? selection.reports.filter(({ snapshot }) => snapshot.questions.length > 0) : selection.reports;
  return <div className="flex flex-col gap-3">
    <SharedActions project={project} />
    <QuestionCoverage selection={selection} className="rounded-xl border border-edge bg-surface p-3.5" />
    {reports.length === 0 && actions.length === 0 && coverage !== "incomplete" ? <EmptyState icon="inbox" title="No shared question reports">
      {coverage === "off" ? "Question sharing is off for this selection." : "No permitted, unexpired question report is available."}
    </EmptyState> : null}
    {reports.map(({ snapshot: row, name }) => <div key={questionSourceKey(row)} className="overflow-hidden rounded-xl border border-edge bg-surface">
      <div className="px-3.5 pt-2.5 pb-2"><SnapshotReadAt row={row} /></div>
      <RowGroup title={name}>
        {row.questions.length === 0 ? <p className="px-3.5 pb-3 text-sub">No open questions in this snapshot.</p> : (
          <ul className="divide-y divide-edge">{row.questions.map(question => <li key={question.id}>
            <NeedRow to={linkTo("/question", { project: row.project, question: question.id })} kind="question" selected={false}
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
  const activityNow = useActivityNow();
  const { reports, actions } = useReceiverQuestions(project ?? of);
  const action = actions.find(row => row.id === id && row.project === (project ?? of) && row.replyIn === "dashboard");
  const fresh = !!action && action.confirmedUntil > activityNow;
  if (action) return <Screen title="Question">
    <article className="flex max-w-176 flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 wrap-anywhere">
      <p className="text-sub">{fresh || action.state === "open" ? null : "Last known · "}
        {actionLabel(action.state, isCurrentMemberBlocker(action, activityNow), fresh)}</p>
      <h2 className="font-semibold">{action.text}</h2>
      <p>{action.request.reason}</p>
      <p>{action.request.unlocks}</p>
      <p className="text-sub">Asked {clockTime(action.askedAt, now)} · Revision <bdi>{action.request.revision}</bdi></p>
      {action.state === "open" && fresh ? <p>Open the Dashboard inbox on <bdi>{action.source}</bdi> to check and reply.</p>
        : <p>Reported by <bdi>{action.source}</bdi></p>}
      <OpenOnPC owner={action.project} />
    </article>
  </Screen>;
  const report = reports.find(({ snapshot }) => snapshot.questions.some(row => row.id === id));
  const question = report?.snapshot.questions.find(row => row.id === id);
  return <Screen title="Question" place={report?.name ?? null}>
    {report === undefined || question === undefined
      ? <EmptyState action={<OpenOnPC />} icon="inbox" title="Question unavailable">No permitted, unexpired report matches this question.</EmptyState>
      : <article className="flex max-w-176 flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 wrap-anywhere">
        <h2 className="font-semibold">{question.text}</h2>
        <p className="text-sub">{questionStatus(question, now)}{question.askedAt === undefined ? null : <> · Asked {clockTime(question.askedAt, now)}</>}</p>
        {question.detail === undefined ? null : <p className="whitespace-pre-line">{question.detail}</p>}
        {question.plan === undefined ? null : <p className="font-mono text-sub">{question.plan}{question.slice === undefined ? null : "/" + question.slice}</p>}
        <SnapshotReadAt row={report.snapshot} />
        <OpenOnPC owner={report.snapshot.project} />
      </article>}
  </Screen>;
}

function questionStatus(question: Question, now: number): string {
  return "Open at last report" + (question.deadline === null ? "" : " · Due " + clockTime(question.deadline, now));
}
