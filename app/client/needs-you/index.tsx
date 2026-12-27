import type { ComponentType } from "react";

import { narrowInbox, narrowProject } from "../../shared/project-entry.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { useConnection, useInbox, useIsConnected, useProjects } from "../data/index.ts";
import { OpenOnPC, Screen, useIsPhone, useParameters, useProjectArea } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { EmptyState, Loading } from "../ui/index.ts";
import { useTidyDrafts } from "./answer.ts";
import { Desk } from "./desk.tsx";
import { HERE } from "./parts.tsx";
import { NeedsYouOnPhone, QuestionOnPhone, RepliesOnPhone } from "./phone.tsx";
import { SharedNeedsYou, SharedQuestion } from "./shared.tsx";

/** Questions, changed questions, plans to read and what waits in chat. */
export function NeedsYouScreen() {
  if (PAGE.isReceiver) return <Screen title="Needs you"><SharedNeedsYou /></Screen>;
  return <WithInbox path="/needs-you" phone={NeedsYouOnPhone} title="Needs you" />;
}

/** One question, with its options, the note and the state of the reply. */
export function QuestionScreen() {
  if (PAGE.isReceiver) return <SharedQuestion />;
  return <WithInbox path="/question" phone={QuestionOnPhone} title="Question" />;
}

/** Every reply and comment that the person sent. */
export function RepliesScreen() {
  if (PAGE.isReceiver) return <Screen title="Your replies"><EmptyState icon="inbox" title="Replies are available on the source PC"
    action={<OpenOnPC />}>Sent replies and comments stay with the original project.</EmptyState></Screen>;
  return <WithInbox path="/replies" phone={RepliesOnPhone} title="Your replies" />;
}

interface WithInboxProps {
  path: "/needs-you" | "/question" | "/replies";
  title: string;
  phone: ComponentType<{ inbox: InboxSection; projects: readonly ProjectSection[] }>;
}

/** A phone has a screen for each address. A wide page shows all three as one, with a tab for each. */
function WithInbox({ path, title, phone: Phone }: WithInboxProps) {
  const inbox = useInbox()?.data ?? null;
  const projects = useProjects();
  const isPhone = useIsPhone();
  const { project } = useParameters();
  const area = useProjectArea();
  useTidyDrafts(inbox);
  if (inbox === null) return <Screen title={title}><NoInbox /></Screen>;
  if (isPhone) return <Phone inbox={inbox} projects={projects} />;
  const repository = projects.find(({ id }) => id === project);
  if (repository?.state !== "available" || area === null) return <Desk key={project} inbox={inbox} path={path} projects={projects} />;
  return <Desk key={JSON.stringify([project, area])} inbox={narrowInbox(inbox, repository, area)} path={path} projects={[narrowProject(repository, area)]} />;
}

/** No questions are known. That is not the same as none, so it never says that all is clear. */
function NoInbox() {
  const isConnected = useIsConnected();
  const connection = useConnection();
  if (isConnected || connection === "connecting" || connection === "reconnecting") return <Loading>Loading your questions</Loading>;
  return <EmptyState icon="offline" title="Your questions are not here">{`They are only on your PC, and show again once ${HERE.server} answers. Your drafts are safe ${HERE.place}.`}</EmptyState>;
}
export { SharedActions } from "./actions.tsx";
