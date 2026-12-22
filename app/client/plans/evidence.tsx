import { SliceChecks } from "../checks/index.tsx";
import { clockTime } from "../ui/index.ts";
import { useNow } from "../data/index.ts";
import { Tag } from "./marks.tsx";

type CheckState = "passed" | "running" | "failed";

interface Check {
  name: string;
  state: CheckState;
  at: number | null;
  url: string | null;
}

/** Evidence tied to one slice by its source. An omitted value has no verified reading. */
export interface SliceEvidence {
  checks?: { jobs: readonly Check[]; pullRequest: string | null };
  subagents?: number;
}

export type PlanEvidence = ReadonlyMap<string, SliceEvidence>;

const tones: Record<CheckState, string> = {
  passed: "border-mint/30 text-mint",
  running: "border-sky/30 text-sky",
  failed: "border-rose/40 text-rose",
};

export function CheckBadge({ evidence, compact = false }: { evidence: SliceEvidence | undefined; compact?: boolean }) {
  const jobs = evidence?.checks?.jobs;
  if (!jobs?.length) return null;
  const failed = jobs.filter(job => job.state === "failed").length;
  const running = jobs.filter(job => job.state === "running").length;
  const state = failed > 0 ? "failed" : running > 0 ? "running" : "passed";
  const count = failed || running || jobs.length;
  return <Tag tone={tones[state]} compact={compact}>{`CI · ${String(count)} ${state}`}</Tag>;
}

export function EvidenceDetails({ project, slice, evidence }: { project: string; slice: string; evidence: SliceEvidence | undefined }) {
  const now = useNow();
  const checks = evidence?.checks;
  const failed = checks?.jobs.filter(job => job.state === "failed") ?? [];
  return <>
    <SliceChecks project={project} slice={slice}>
    {checks === undefined ? <p className="text-sub">Checks unavailable</p> : <section className="space-y-1 border-t border-hair pt-2">
      <h3 className="label">Checks</h3>
      <CheckBadge evidence={evidence} />
      {failed.map(job => <p className="text-rose" key={job.name}>{job.name}{job.at === null ? "" : ` · ${clockTime(job.at, now)}`}</p>)}
      {checks.jobs.length === 0 ? <p className="text-sub">No checks reported</p> : <details>
        <summary className="py-1 phone:min-h-11">All checks</summary>
        <ul className="space-y-1">
          {checks.jobs.map(job => <li key={job.name}><GitHub address={job.url}>{job.name}</GitHub> · {job.state}{job.at === null ? "" : ` · ${clockTime(job.at, now)}`}</li>)}
        </ul>
      </details>}
      {checks.pullRequest === null ? null : <GitHub address={checks.pullRequest}>Open pull request on GitHub</GitHub>}
    </section>}
    </SliceChecks>
    {evidence?.subagents === undefined ? <p className="text-sub">Subagent count unavailable</p>
      : <p><b>{evidence.subagents}</b> verified running {evidence.subagents === 1 ? "subagent" : "subagents"}</p>}
  </>;
}

export function gitHubLink(address: string | null): string | null {
  if (address === null || !URL.canParse(address)) return null;
  const { origin, username, password, href } = new URL(address);
  return origin === "https://github.com" && username === "" && password === "" ? href : null;
}

function GitHub({ address, children }: { address: string | null; children: string }) {
  const href = gitHubLink(address);
  return href === null ? <>{children}</> : <a className="text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center" href={href} rel="noopener noreferrer" target="_blank">{children}</a>;
}
