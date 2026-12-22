import type { ProjectSection } from "../../shared/project.ts";
import { CheckStatus, SliceChecks } from "../checks/index.tsx";
import { useSliceSubagents } from "../data/index.ts";
import { Tag } from "./marks.tsx";

export function SliceBadges({ project, slice }: { project: ProjectSection; slice: string }) {
  const children = useSliceSubagents(project, slice);
  return <>
    <CheckStatus project={project.id} slice={slice} />
    {!children?.verified ? null : <span title={`${children.complete ? "" : "At least "}${String(children.verified)} verified running subagents`}>
      <Tag compact>{`${String(children.verified)}${children.complete ? "" : "+"} sub`}</Tag>
    </span>}
  </>;
}

export function EvidenceDetails({ project, slice }: { project: ProjectSection; slice: string }) {
  const children = useSliceSubagents(project, slice);
  return <>
    <SliceChecks project={project.id} slice={slice}><p className="text-sub">Checks unavailable</p></SliceChecks>
    {children === null ? <p className="text-sub">Subagent count unavailable</p>
      : <p>{children.complete ? null : "At least "}<b>{children.verified}</b> verified running {children.verified === 1 ? "subagent" : "subagents"}</p>}
  </>;
}

export function gitHubLink(address: string | null): string | null {
  if (address === null || !URL.canParse(address)) return null;
  const { origin, username, password, href } = new URL(address);
  return origin === "https://github.com" && username === "" && password === "" ? href : null;
}
