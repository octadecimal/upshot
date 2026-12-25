import { checkoutName, linkedCandidateProof, type LinkedCandidate, refreshLinkedCandidates, verifyLinkedCandidate } from "../library/index.ts";
import { MAX_T3_SHOWS, type Sample } from "../protocol/index.ts";
import { uniqueCommon } from "./inputs.ts";

interface Options {
  home: string;
  id: string;
  root: { top: string; commonDir: string };
  samples: Sample[];
  display: ReadonlyMap<string, LinkedCandidate>;
  cached: boolean;
  deadline: number;
  proofs: Map<Sample, string | null>;
  facts: {
    candidates?: Map<string, LinkedCandidate> | undefined;
    lastChecked?: string | undefined;
    lastDiscovered?: string | undefined;
  };
}

/** Linked worktrees by the checkout that a sample names. */
export function byCheckout<Tree>(trees: Iterable<readonly [string, Tree]>, project: { id: string; path: string }): Map<string, Tree> {
  return new Map([...trees].map(([folder, tree]) => [checkoutName(project, folder), tree]));
}

/** Reuse the poll's checkout budget without running status, history or plan commands for these paths. */
export function verifySampleCheckouts({ home, id, root, samples, display, cached, deadline, facts, proofs }: Options): Map<Sample, LinkedCandidate> {
  const accepted = new Map<Sample, LinkedCandidate>();
  const pending = samples.filter(sample => !display.has(sample.checkout) && proofs.get(sample) !== null);
  const stop = Math.min(deadline, performance.now() + 1_500);
  const remaining = () => Math.floor(stop - performance.now());
  const commandTime = () => Math.min(400, remaining());

  const record = (group: Sample[], candidate: LinkedCandidate | undefined, proof: string | null | undefined) => {
    if (proof === undefined) return;
    for (const sample of group) {
      const before = proofs.get(sample);
      // A later build cannot revive this observation after removal or replacement.
      const verified = proof !== null && (before === undefined || before === proof);
      proofs.set(sample, verified ? proof : null);
      if (verified && candidate) accepted.set(sample, candidate);
      else accepted.delete(sample);
    }
  };

  const carried = samples.filter(sample => typeof proofs.get(sample) === "string");
  for (const [checkout, group] of Map.groupBy(carried, sample => sample.checkout)) {
    const candidate = display.get(checkout);
    if (candidate && remaining() > 0) record(group, candidate, linkedCandidateProof(candidate, root.commonDir));
  }
  if (!pending.length) return accepted;
  if (remaining() <= 0 || !uniqueCommon(home, id, root.commonDir, remaining)) return accepted;
  const groups = [...Map.groupBy(pending, sample => sample.checkout)].sort(([a], [b]) => a.localeCompare(b));
  const orderedAfter = (group: typeof groups, last: string | undefined) => {
    const start = Math.max(0, group.findIndex(([checkout]) => checkout > (last ?? "")));
    return [...group.slice(start), ...group.slice(0, start)];
  };
  const buckets = Map.groupBy(groups, ([, group]) => group.some(sample => !proofs.has(sample)));
  const discovery = orderedAfter(buckets.get(true) ?? [], facts.lastDiscovered);
  const rechecks = orderedAfter(buckets.get(false) ?? [], facts.lastChecked);
  const known = new Set(rechecks.map(([checkout]) => checkout));
  // Unchanged observations can keep their proof after the metadata check below.
  const selected = [...discovery, ...rechecks].slice(0, MAX_T3_SHOWS);
  let listing = facts.candidates;
  if (cached && (selected.some(([checkout]) => !listing?.has(checkout)) ||
      carried.some(sample => !display.has(sample.checkout) && !listing?.has(sample.checkout)))) {
    listing = refreshLinkedCandidates(root.top, commandTime);
    if (listing) facts.candidates = listing = byCheckout(listing, { id, path: root.top });
  }
  const unlisted = listing === undefined ? undefined : null;
  for (const [checkout, group] of Map.groupBy(carried.filter(sample => !display.has(sample.checkout)), sample => sample.checkout)) {
    if (remaining() <= 0) break;
    const candidate = (listing ?? facts.candidates)?.get(checkout);
    record(group, candidate, candidate ? linkedCandidateProof(candidate, root.commonDir) : unlisted);
  }
  for (const [checkout, group] of selected) {
    if (remaining() <= 0) break;
    if (known.has(checkout)) facts.lastChecked = checkout;
    else facts.lastDiscovered = checkout;
    const candidate = (listing ?? facts.candidates)?.get(checkout);
    if (!candidate && !listing) continue;
    record(group, candidate, candidate ? verifyLinkedCandidate(candidate, root.commonDir, commandTime) : null);
  }
  return accepted;
}
