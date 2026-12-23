import { createHash } from "node:crypto";

import { Lexer, type Token } from "marked";

import { detailPlans, redactExcerpt, safeExcerpt, type DetailPlans } from "../../shared/plan-detail.ts";
import { buildSliceSnapshot, openRegistry, readSummaryPlanTexts, type SliceSnapshot } from "../library/index.ts";

export const MAX_DETAIL_BYTES = 1024 * 1024;
export const MAX_PARTS = 64;
// Leave space for the complete authority and publication envelope, including retention.
const CHUNK = 11_000;

function plain(text: string) {
  const result = { partial: false };
  // Branch names can precede the label or appear in a list. Check before flattening inline code.
  const mentionsBranch = /(?<![\p{L}\p{N}])branch(?:es)?(?![\p{L}\p{N}])/iu.test(text);
  const inline = (token: Token): string => {
    if (token.type === "text") return token.raw;
    if (token.type === "codespan" && typeof token.text === "string") {
      if (!mentionsBranch && redactExcerpt(token.text) === token.text) return token.text;
    }
    if (token.type === "link") {
      result.partial = true;
      if (/\/(?:pulls?|merge_requests|tree|commit)\/|#(?:issue|discussion|comment)/iu.test(token.raw)) return "…";
    }
    if (token.type === "strong" || token.type === "em" || token.type === "link") {
      if (token.tokens) return token.tokens.map(inline).join("");
    }
    result.partial = true;
    return "…";
  };
  try {
    const source = Lexer.lexInline(text).map(inline).join("");
    const cleaned = redactExcerpt(source);
    if (safeExcerpt(cleaned) && /[\p{L}\p{N}]/u.test(cleaned)) return { text: cleaned, partial: result.partial || cleaned !== source };
  } catch { /* Deeply nested Markdown can exceed the parser's stack. Omit this field only. */ }
  return { text: "", partial: false };
}

function excerpt({ text, partial }: ReturnType<typeof plain>, limit: number) {
  const omitted = { text: "", quality: "omitted" };
  if (!text || !limit) return omitted;
  if (Array.from(text).length <= limit) return { text, quality: partial ? "partial" : "full" };
  let prefix = "";
  let length = 0;
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    length += Array.from(segment).length;
    if (length > limit) break;
    prefix += segment;
  }
  return prefix && safeExcerpt(prefix) ? { text: prefix, quality: partial ? "partial" : "shortened" } : omitted;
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
  const plans = projectDetailPlans(snapshot);
  return typeof plans === "string" ? plans : encodeDetail(plans);
}

type DetailSource = Pick<SliceSnapshot, "problems"> & {
  plans: readonly Pick<SliceSnapshot["plans"][number], "name" | "state" | "title">[];
  slices: readonly Pick<SliceSnapshot["slices"][number], "plan" | "ref" | "id" | "state" | "title" | "summary" | "merge" | "gates" | "ready" | "dependsOn">[];
};

export function projectDetailPlans(snapshot: DetailSource): DetailPlans | "failed" | "too-large" {
  if (snapshot.problems.length) return "failed";
  if (snapshot.plans.length > 128 || snapshot.slices.length > 512) return "too-large";
  const groups = Map.groupBy(snapshot.slices, slice => slice.plan);
  const ordered = snapshot.plans.flatMap(row => groups.get(row.name) ?? []);
  const indices = new Map(ordered.map((row, i) => [row.ref, i]));
  if (indices.size !== snapshot.slices.length) return "failed";
  const plans = snapshot.plans.map(({ name, state, title }) => ({
    key: name.slice(0, -3), state, title: plain(title === name ? "" : title),
    slices: (groups.get(name) ?? []).map(({ id, state, title, summary, merge, gates, ready, dependsOn }) => ({
      id, state, title: plain(title), summary: plain(summary), merge, gated: !!gates, ready,
      waits: dependsOn.filter(dep => !dep.target && !dep.resolved).length,
      targets: [...new Map(dependsOn.flatMap(dep =>
        dep.target ? [[indices.get(dep.target), dep.resolved] as const] : []))],
    })),
  }));
  // Shorten prose first, then headings. Never omit a slice or edge to make a read fit.
  for (const [heading, body] of [[160, 480], [160, 240], [160, 120], [80, 60], [40, 0], [0, 0]] as const) {
    const parsed = detailPlans.safeParse(plans.map(plan => ({ ...plan, title: excerpt(plan.title, heading),
      slices: plan.slices.map(row => ({ ...row, title: excerpt(row.title, heading), summary: excerpt(row.summary, body) })),
    })));
    if (!parsed.success) return "failed";
    if (Buffer.byteLength(JSON.stringify(parsed.data)) <= MAX_PARTS * CHUNK) return parsed.data;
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
