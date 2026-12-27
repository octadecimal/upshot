import { useId, useState } from "react";

import { needsYou } from "../../shared/attention.ts";
import type { InboxSection, Question } from "../../shared/inbox.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { Screen, useParameters, useProjectLink } from "../frame/index.ts";
import { EmptyState, Tab, Tabs } from "../ui/index.ts";
import { useAnswer } from "./answer.ts";
import { NeedRows, ReplyRows, RowGroup } from "./lists.tsx";
import { placeOf } from "./parts.tsx";
import { actionsOf, QuestionView } from "./question.tsx";
import { asksAgain, repliesIn } from "./situation.ts";
import { SliceAside, SliceNumber } from "./slice.tsx";
import { agentPresence, inOrder } from "./words.ts";

interface DeskProps {
  path: "/needs-you" | "/replies" | "/question";
  inbox: InboxSection;
  projects: readonly ProjectSection[];
}

/** A wide page: what needs the person or was sent, and one question beside it. Each tab is the address of a phone's screen. */
export function Desk({ path, inbox, projects }: DeskProps) {
  const linkTo = useProjectLink();
  const { project, question: named } = useParameters();
  const needs = needsYou(inbox, projects, project);
  const waiting = needs.count + needs.chat.length;
  const replied = repliesIn(inbox, project).filter((listed) => !asksAgain(listed));
  const [first] = [
    ...path === "/replies" ? [] : [...inOrder(needs.questions, projects), ...needs.chat],
    ...path === "/needs-you" ? [] : replied.flatMap(({ question }) => question === null ? [] : [question]),
  ];
  // The question that is open stays open once it is answered, although another one is then the first.
  const [opened, setOpened] = useState(first?.id ?? null);
  if (opened === null && first !== undefined) setOpened(first.id);
  const selected = named ?? opened;
  const question = inbox.questions.find(({ id }) => id === selected);
  const linkOf = ({ id }: Question) => linkTo(path, { project, question: id });
  return (
    <Screen title="Questions and replies">
      <div className="grid grid-cols-[23.75rem_minmax(0,1fr)_18.75rem] items-start gap-3.5 compact:grid-cols-[21.25rem_minmax(0,1fr)] max-[900px]:grid-cols-1">
        <section aria-label="List" className="overflow-hidden rounded-xl border border-edge bg-surface">
          <div className="flex flex-col gap-2.5 p-3.5">
            <p aria-hidden="true" className="text-sm font-semibold">Questions and replies</p>
            <Tabs className="self-start" label="Questions and replies">
              <Tab isCurrent={path === "/needs-you"} to={linkTo("/needs-you", { project })}>Needs you <Count>{needs.count}</Count></Tab>
              <Tab isCurrent={path === "/replies"} to={linkTo("/replies", { project })}>Replied <Count>{replied.length}</Count></Tab>
              <Tab isCurrent={path === "/question"} to={linkTo("/question", { project })}>All <Count>{waiting + replied.length}</Count></Tab>
            </Tabs>
          </div>
          {path === "/replies" ? null : <NeedRows linkOf={linkOf} needs={needs} projects={projects} selected={selected} />}
          {path === "/needs-you" && waiting === 0 ? <Nothing>No agent waits for you, and you have read every proposed plan.</Nothing> : null}
          {path !== "/needs-you" && replied.length > 0 ? <RowGroup title="Replied"><ReplyRows linkOf={linkOf} listed={replied} projects={projects} selected={selected} /></RowGroup> : null}
          {path === "/replies" && replied.length === 0 ? <Nothing>What you answer or comment is listed here, with what became of it.</Nothing> : null}
        </section>
        {question === undefined ? (
          <div className="col-span-2 compact:col-span-1">
            {named === null
              ? <EmptyState icon="inbox" title={waiting === 0 ? "Nothing needs you" : "No question is open"}>A question from an agent opens here.</EmptyState>
              : <EmptyState icon="message" title="This question is gone">Its project was removed, or it ended more than 30 days ago.</EmptyState>}
          </div>
        ) : <Detail key={question.id} inbox={inbox} projects={projects} question={question} />}
      </div>
    </Screen>
  );
}

function Nothing({ children }: { children: string }) {
  return <p className="border-t border-edge p-3.5 text-sub">{children}</p>;
}

function Count({ children }: { children: number }) {
  return <span className="font-mono text-xs text-dim">{children}</span>;
}

function Detail({ question, inbox, projects }: { question: Question; inbox: InboxSection; projects: readonly ProjectSection[] }) {
  const formId = useId();
  const answer = useAnswer(question, inbox.replies);
  const place = placeOf(question, projects);
  const presence = agentPresence(question, place.section ?? undefined);
  const props = { formId, question, presence, answer };
  return (
    <>
      <section aria-label="Question" className={`flex flex-col gap-3.5 rounded-xl border border-edge bg-surface px-6 py-4.5 ${place.slice === null ? "col-span-2 compact:col-span-1" : ""}`}>
        <p className="flex items-center gap-2 text-xs text-sub">
          {place.project}
          {place.plan === null ? null : <><span aria-hidden="true">›</span>{place.plan}</>}
          {place.sliceId === null ? null : <><span aria-hidden="true">›</span><SliceNumber id={place.sliceId} /></>}
        </p>
        <QuestionView {...props} actions={actionsOf(props, false)} />
      </section>
      <SliceAside place={place} presence={presence} question={question} reply={answer.situation.reply} />
    </>
  );
}
