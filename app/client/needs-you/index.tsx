import { needsYou } from "../../shared/attention.ts";
import { useInbox, useProjects } from "../data/index.ts";
import { ProjectFilter, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { EmptyState } from "../ui/index.ts";

/** Questions, changed questions, plans to read and what waits in chat. */
export function NeedsYouScreen() {
  const inbox = useInbox();
  const projects = useProjects();
  const isPhone = useIsPhone();
  const { project } = useParameters();
  const countOf = (id: string | null) => inbox === null ? 0 : needsYou(inbox.data, projects, id).count;
  const count = countOf(project);
  return (
    <Screen title={count === 0 ? "All clear" : `${String(count)} ${count === 1 ? "thing needs" : "things need"} you`}>
      {isPhone ? <ProjectFilter countOf={countOf} path="/needs-you" /> : null}
      <div className="mt-4"><EmptyState icon="inbox" title="The list is not here yet">Questions from agents and plans to read will be listed here.</EmptyState></div>
    </Screen>
  );
}

/** One question, with its options, the note and the state of the reply. */
export function QuestionScreen() {
  return <Screen title="Question"><EmptyState icon="message" title="Questions are not here yet">You will read a question and answer it here.</EmptyState></Screen>;
}

/** Every reply that the person sent. */
export function RepliesScreen() {
  return <Screen title="Your replies"><EmptyState icon="message" title="Replies are not here yet">You will see here whether an agent used your reply.</EmptyState></Screen>;
}
