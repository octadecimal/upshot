import { questionSourceKey } from "../../shared/receiver-workspace.ts";
import { questionCountLabel, type receiverQuestions } from "../data/index.ts";

const descriptions = {
  missing: "No question snapshot received",
  failed: "Question refresh failed",
  expired: "Question snapshot expired",
  stale: "Question snapshot is out of date",
};

export function QuestionCoverage({ selection, className }: {
  selection: ReturnType<typeof receiverQuestions>; className?: string;
}) {
  const { coverage, count, issues } = selection;
  if (coverage === "off" || (coverage === "unknown" && count === 0)) return null;
  return <section aria-label="Question coverage" className={className}>
    {count > 0 || coverage === "complete" ? <p className="font-semibold">{questionCountLabel(count, coverage)}</p> : null}
    {coverage === "incomplete" ? <>
      <p>Question coverage is incomplete</p>
      <ul className="mt-2 grid gap-2">
        {issues.map(row => <li key={questionSourceKey(row)}>
          <p><bdi>{row.name}</bdi> · <bdi>{row.source}</bdi></p>
          <p className="text-sub">{descriptions[row.status]}{row.retained ? " · Earlier copy shown" : ""}</p>
        </li>)}
      </ul>
    </> : coverage === "unknown" ? <p>Question coverage is unknown.</p> : null}
  </section>;
}
