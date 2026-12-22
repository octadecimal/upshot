import { createHash } from "node:crypto";

import { detailPlans, safeExcerpt, type DetailPlans } from "../../shared/plan-detail.ts";
import { buildSliceSnapshot, openRegistry, readSummaryPlanTexts, type SliceSnapshot } from "../library/index.ts";

export const MAX_DETAIL_BYTES = 1024 * 1024;
export const MAX_PARTS = 64;
// Leave space for the complete authority and publication envelope, including retention.
const CHUNK = 11_000;

function excerpt(text: string, limit: number) {
  if (!safeExcerpt(text)) return { text: "", quality: "omitted" };
  const chars = Array.from(text);
  if (chars.length <= limit) return { text, quality: "full" };
  if (!limit) return { text: "", quality: "omitted" };
  let prefix = "";
  let length = 0;
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    length += Array.from(segment).length;
    if (length > limit) break;
    prefix += segment;
  }
  if (!prefix) return { text: "", quality: "omitted" };
  return safeExcerpt(prefix) ? { text: prefix, quality: "shortened" } : { text: "", quality: "omitted" };
}

export function encodeDetail(plans: DetailPlans) {
  const data = Buffer.from(JSON.stringify(plans));
  const revision = createHash("sha256").update(data).digest("hex");
  const parts: string[] = [];
  for (let offset = 0; offset < data.length; offset += CHUNK) {
    parts.push(data.subarray(offset, offset + CHUNK).toString("base64url"));
  }
  return { revision, parts };
}

export function projectDetail(snapshot: SliceSnapshot) {
  if (snapshot.problems.length) return "failed";
  if (snapshot.plans.length > 128 || snapshot.slices.length > 512) return "too-large";
  const groups = Map.groupBy(snapshot.slices, slice => slice.plan);
  const ordered = snapshot.plans.flatMap(row => groups.get(row.name) ?? []);
  const indices = new Map(ordered.map((row, i) => [row.ref, i]));
  if (indices.size !== snapshot.slices.length) return "failed";
  const plans = snapshot.plans.map(({ name, state, title }) => ({
    key: name.slice(0, -3), state, title: title === name ? "" : title,
    slices: (groups.get(name) ?? []).map(({ id, state, title, summary, merge, gates, ready, dependsOn }) => ({
      id, state, title, summary, merge, gated: !!gates, ready,
      waits: dependsOn.filter(dep => !dep.target && !dep.resolved).length,
      targets: dependsOn.flatMap(dep => dep.target ? [[indices.get(dep.target), dep.resolved]] : []),
    })),
  }));
  // Shorten prose first, then headings. Never omit a slice or edge to make a read fit.
  for (const [heading, body] of [[160, 480], [160, 240], [160, 120], [80, 60], [40, 0], [0, 0]] as const) {
    const parsed = detailPlans.safeParse(plans.map(plan => ({ ...plan, title: excerpt(plan.title, heading),
      slices: plan.slices.map(row => ({ ...row, title: excerpt(row.title, heading), summary: excerpt(row.summary, body) })),
    })));
    if (!parsed.success) return "failed";
    const encoded = encodeDetail(parsed.data);
    if (encoded.parts.length <= MAX_PARTS) return encoded;
  }
  return "too-large";
}

export function readDetail(home: string, id: string) {
  try {
    const repo = openRegistry(home).list().find(one => one.id === id);
    const files = repo && readSummaryPlanTexts(repo.path);
    if (files) return projectDetail(buildSliceSnapshot(files));
  } catch { /* Never put a local path or parser diagnostic on the wire. */ }
  return "failed";
}
