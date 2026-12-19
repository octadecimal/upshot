import type { ReactNode } from "react";

import { type Answer, useIsConnected } from "../data/index.ts";
import { EmptyState, ErrorState, Loading, Notice } from "../ui/index.ts";

/** Shows what the server answered to a screen's own question, or why there is nothing. `title` names it, such as "The insights". */
export function Answered<Data>({ answer, title, children }: { answer: Answer<Data>; title: string; children: (data: Data) => ReactNode }) {
  const isConnected = useIsConnected();
  const { data, problem, reload } = answer;
  const retry = async () => { await reload(); };
  // A device's listener does not have what only the PC may see.
  if (problem?.code === "not-found") return <EmptyState icon="computer" title="Only on your PC">Open the dashboard on the PC that Upshot runs on to see this.</EmptyState>;
  if (data !== null) {
    return (
      <>
        {problem?.reason === "refused" ? <ErrorState title={`${title} could not be read again`} onRetry={retry}>What you see is from before.</ErrorState> : null}
        {children(data)}
      </>
    );
  }
  if (!isConnected) return <Notice icon="offline" title={`${title} cannot be shown now`}>The server on your PC does not answer. This comes by itself once it does.</Notice>;
  if (problem === null) return <Loading>{`Loading ${title.slice(0, 1).toLowerCase()}${title.slice(1)}`}</Loading>;
  return <ErrorState title={`${title} could not be read`} onRetry={retry}>Nothing was changed.</ErrorState>;
}
