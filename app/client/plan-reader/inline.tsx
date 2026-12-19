import type { ReactNode } from "react";
import { Link } from "react-router";

import type { Inline, LinkTarget } from "../../shared/plan.ts";
import { anchorLink } from "./outline.ts";
import { headingLink, planLink, type View } from "./view.ts";

/**
 * The words of a block. Everything from a plan becomes text or one of these elements, never HTML. An image is only
 * its description, because the page would have to fetch it from somewhere.
 */
export function Words({ nodes, view }: { nodes: readonly Inline[]; view: View }): ReactNode {
  return nodes.map((node, index) => <Node key={index} node={node} view={view} />);
}

function Node({ node, view }: { node: Inline; view: View }): ReactNode {
  switch (node.type) {
    case "text": return node.text;
    case "code": return <code className="rounded bg-elev px-1 py-px font-mono text-[0.88em]">{node.text}</code>;
    case "image": return <span className="rounded border border-dashed border-edge-strong px-1 text-sub">Image: {node.text === "" ? "no description" : node.text}</span>;
    case "break": return <br />;
    case "strong": return <strong className="font-semibold text-ink"><Words nodes={node.children} view={view} /></strong>;
    case "emphasis": return <em><Words nodes={node.children} view={view} /></em>;
    case "deleted": return <del className="text-sub"><Words nodes={node.children} view={view} /></del>;
    case "link": return <PlanLink target={node.target} view={view}><Words nodes={node.children} view={view} /></PlanLink>;
  }
}

const link = "text-mint underline decoration-mint/40 underline-offset-2 hover:decoration-mint";

function PlanLink({ target, view, children }: { target: LinkTarget; view: View; children: ReactNode }) {
  switch (target.to) {
    // The host says where it really leads, whatever the plan's own words are.
    case "web": return <><a className={link} href={target.url} rel="noopener noreferrer" target="_blank"><bdi>{children}</bdi></a> <span className="text-[0.85em] text-dim">(<bdi>{target.host}</bdi>)</span></>;
    case "plan": return <ToPlan target={target} view={view}>{children}</ToPlan>;
    case "file": return <><bdi>{children}</bdi> <span className="text-[0.85em] text-dim">(file <bdi>{target.name}</bdi>)</span></>;
    case "nowhere": return <bdi>{children}</bdi>;
  }
}

function ToPlan({ target: { plan, anchor }, view, children }: { target: Extract<LinkTarget, { to: "plan" }>; view: View; children: ReactNode }) {
  if (plan === view.address.plan && anchor !== null) return <Link preventScrollReset className={link} to={headingLink(view, anchor)}>{children}</Link>;
  const address = planLink(view, plan);
  if (address === null) return <><bdi>{children}</bdi> <span className="text-[0.85em] text-dim">(plan <bdi>{plan}</bdi>, which is not here)</span></>;
  return <Link className={link} to={anchor === null ? address : address + anchorLink(anchor)}>{children}</Link>;
}
