import { useId } from "react";
import { Link, useSearchParams } from "react-router";

import { needsYou } from "../../shared/attention.ts";
import { type InboxSection, type Question, type Reply, replySchema } from "../../shared/inbox.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { linkTo, ProjectFilter, Screen, useParameters } from "../frame/index.ts";
import { buttonClass, EmptyState, ReplyMark } from "../ui/index.ts";
import { useAnswer } from "./answer.ts";
import { Glance } from "./glance.tsx";
import { Group, NeedCards, ReplyRows } from "./lists.tsx";
import { Delivery } from "./outcome.tsx";
import { placeOf, TextLink } from "./parts.tsx";
import { actionsOf, QuestionView } from "./question.tsx";
import { asksAgain, repliesIn } from "./situation.ts";
import { SliceCard } from "./slice.tsx";
import { agentPresence } from "./words.ts";

interface PhoneProps {
  inbox: InboxSection;
  projects: readonly ProjectSection[];
}

/** The first screen of a phone. */
export function NeedsYouOnPhone({ inbox, projects }: PhoneProps) {
  const { project } = useParameters();
  const needs = needsYou(inbox, projects, project);
  const { count, chat } = needs;
  const replied = repliesIn(inbox, project).filter((listed) => !asksAgain(listed));
  return (
    <Screen title={count === 0 ? "All clear" : `${String(count)} ${count === 1 ? "thing needs" : "things need"} you`}>
      <ProjectFilter countOf={(id) => needsYou(inbox, projects, id).count} path="/needs-you" />
      {count > 0 ? null : (
        <div className="mt-4">
          <EmptyState icon="check" title="Nothing needs you">{project === null ? "No agent waits for you, and you have read every proposed plan." : "No agent of this project waits for you, and you have read its proposed plans."}</EmptyState>
        </div>
      )}
      {count + chat.length === 0 ? null : <NeedCards needs={needs} projects={projects} />}
      <Group title="At a glance"><Glance /></Group>
      {replied.length === 0 ? null : (
        <Group title="Your replies">
          <ReplyRows listed={replied.slice(0, 3)} projects={projects} />
          <TextLink to={linkTo("/replies", { project })}>All replies and comments</TextLink>
        </Group>
      )}
    </Screen>
  );
}

export function QuestionOnPhone({ inbox, projects }: PhoneProps) {
  const { question: id, project } = useParameters();
  const question = inbox.questions.find((one) => one.id === id);
  if (question !== undefined) return <OneQuestion key={question.id} projects={projects} question={question} replies={inbox.replies} />;
  return (
    <Screen title="Question">
      <EmptyState action={<Link className={buttonClass()} to={linkTo("/needs-you", { project })}>What needs you</Link>} icon="message" title={id === null ? "No question is open" : "This question is gone"}>
        {id === null ? "Choose one from the list." : "Its project was removed, or it ended more than 30 days ago."}
      </EmptyState>
    </Screen>
  );
}

function OneQuestion({ question, replies, projects }: { question: Question; replies: readonly Reply[]; projects: readonly ProjectSection[] }) {
  const formId = useId();
  const answer = useAnswer(question, replies);
  const place = placeOf(question, projects);
  const presence = agentPresence(question, place.section ?? undefined);
  const props = { formId, question, presence, answer };
  const { show, reply } = answer.situation;
  return (
    <Screen bottom={actionsOf(props, true)} place={[place.project, place.plan].filter((part) => part !== null).join(" · ")} title={show === "reply" ? "Your reply" : "Question"}>
      <div className="flex flex-col gap-4 pt-2">
        <SliceCard place={place} presence={presence} question={question} reply={reply} />
        <QuestionView {...props} actions={show === "form" ? <Delivery presence={presence} question={question} /> : null} />
      </div>
    </Screen>
  );
}

const states = replySchema.shape.state;

/** Everything that was sent, in every state or in one, which the address names. */
export function RepliesOnPhone({ inbox, projects }: PhoneProps) {
  const { project } = useParameters();
  const [search] = useSearchParams();
  const wanted = states.safeParse(search.get("state")).data ?? null;
  const all = repliesIn(inbox, project);
  const inState = (state: Reply["state"] | null) => state === null ? all : all.filter(({ reply }) => reply.state === state);
  const addressOf = (state: string | null) => {
    const address = linkTo("/replies", { project });
    return state === null ? address : `${address}${project === null ? "?" : "&"}state=${state}`;
  };
  const listed = inState(wanted);
  return (
    <Screen place={projects.find(({ id }) => id === project)?.name ?? null} title="Your replies">
      <nav aria-label="State" className="-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
        {[null, ...states.options].map((state) => (
          <Link key={state} replace aria-current={state === wanted ? "true" : undefined} className="group inline-flex min-h-11 flex-none items-center" to={addressOf(state)}>
            <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub group-aria-current:border-edge-strong group-aria-current:bg-elev group-aria-current:text-ink">
              {state === null ? "All" : <ReplyMark state={state} />}
              <b className="font-mono text-xs font-semibold text-dim group-aria-current:text-ink">{inState(state).length}</b>
            </span>
          </Link>
        ))}
      </nav>
      <div className="mt-3 flex flex-col gap-3">
        {listed.length > 0 ? <ReplyRows listed={listed} projects={projects} /> : (
          <EmptyState icon="message" title="Nothing here">{all.length === 0 ? "What you answer or comment is listed here, with what became of it." : "Nothing that you sent has this state now."}</EmptyState>
        )}
        <p className="text-sm text-dim">What you send is saved on your PC. An agent reads it at its next checkpoint, or when its session next runs if it is idle.</p>
      </div>
    </Screen>
  );
}
