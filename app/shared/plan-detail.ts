import { z } from "zod";

import { machineLabel } from "./machines.ts";
import { planSliceSchema } from "./plan.ts";
import { summaryPlans } from "./plan-summary.ts";
import { countSchema, hashSchema } from "./values.ts";

export const PLAN_DETAIL_PATH = "/api/receiver/plan-detail/v1";
export const PLAN_DETAIL_EVENTS = "application/vnd.upshot.plan-detail-events+json";
export const PLAN_DETAIL_STATUS = "application/vnd.upshot.plan-detail-status+json";
export const DETAIL_SETTINGS_PATH = "/api/settings/machines/plan-detail";
export const detailPermission = z.strictObject({ enabled: z.boolean(), revision: z.int().positive() });
export const defaultDetail = { enabled: true, revision: 1 };
export const detailSettings = z.strictObject({
  revision: hashSchema,
  projects: z.array(z.strictObject({ grant: z.uuid(), enabled: z.boolean(),
    status: z.enum(["waiting", "off", "pending", "current", "delayed", "failed", "capacity", "too-large", "incompatible"]) })),
});
export type DetailStatus = z.infer<typeof detailSettings>["projects"][number]["status"];
export const detailChange = z.strictObject({ grant: z.uuid(), enabled: z.boolean(), revision: hashSchema });

// Apply the same exclusions to the complete source text and every received excerpt.
// A labelled comment or PR description has no reliable end inside a paragraph.
export function redactExcerpt(text: string) {
  return text
    .replace(/\b(?:comments?|PRs?|pull requests?)(?:\s+(?:title|body|description))?\s*[:=“"].*/iu, "…")
    .replace(/(?:\b(?:PRs?|pull[\s\p{Pd}]requests?)\s*(?:\p{Pd}\s*)?#?\d+|#\d+).*/iu, "…")
    .replace(/\b(?:main|master|trunk|develop|HEAD|FETCH_HEAD|ORIG_HEAD)\b/gu, "…")
    .replace(/(?<!\S)\S+(?=\s+branch\b(?!\s+picker(?=$|[\s.,;:!?])))/giu, "…")
    .replace(/(?<![\p{L}\p{N}_-])branch(?!\s+picker(?=$|[\s.,;:!?]))(?:\s+(?:named?|called|is))?[\s:=]+\S+|\bgit (?:checkout|switch)\s+(?:-\S+\s+)?\S+/giu, "…")
    .replace(/\S+/gu, word => {
      if (/^CI\/CD[.,;:!?]?$/u.test(word)) return word;
      return /[\\/@#]|(?:https?|ftp|file|mailto):|\.[\p{L}_][\p{L}\p{N}_-]*|\b[a-f0-9]{7,64}\b/iu.test(word) ? "…" : word;
    });
}

export function safeExcerpt(text: string) {
  return text.isWellFormed() && !/[\p{C}<>*_\x60~\[\]{}]|^(?:[-+>]|[0-9]+\.)\s/iu.test(text)
    && redactExcerpt(text) === text;
}
const excerpt = (max: number) => z.strictObject({
  text: z.string().max(max * 2).refine(value => safeExcerpt(value) && Array.from(value).length <= max),
  quality: z.enum(["full", "shortened", "partial", "omitted"]),
}).refine(row => row.quality === "omitted" ? !row.text : row.quality === "full" || !!row.text);
const plan = summaryPlans.element;
const slice = plan.shape.slices.element.extend({
  title: excerpt(160), summary: excerpt(480), merge: planSliceSchema.shape.merge,
  gated: z.boolean(), ready: z.boolean(), waits: countSchema,
  targets: z.array(z.tuple([z.int().min(0).max(511), z.boolean()])).max(512),
});
export const detailPlans = z.array(plan.extend({ title: excerpt(160), slices: z.array(slice).max(512) })).max(128)
  .refine(plans => {
    const slices = plans.flatMap(row => row.slices);
    return slices.length <= 512 && new Set(plans.map(row => row.key)).size === plans.length
      && plans.every(row => new Set(row.slices.map(one => one.id)).size === row.slices.length)
      && slices.every(row => new Set(row.targets.map(([n]) => n)).size === row.targets.length
        && row.targets.every(([n]) => n < slices.length));
  });
export type DetailPlans = z.infer<typeof detailPlans>;

/** All indices refer to the same immutable, ordered project read. */
export function detailGraph(plans: DetailPlans) {
  const rows = plans.flatMap(plan => plan.slices.map(slice => ({ ...slice, ref: plan.key + "/" + slice.id })));
  const refs = rows.map(row => row.ref);
  const dependents = new Map<number, string[]>();
  for (const row of rows) for (const [index] of row.targets) {
    const links = dependents.get(index) ?? [];
    links.push(row.ref);
    dependents.set(index, links);
  }
  return {
    plans: plans.map(({ key, title, state, slices }) => ({ key, title, state,
      merged: slices.filter(row => row.state === "merged").length, total: slices.length })),
    slices: rows.map(({ targets, ...row }, index) => ({ ...row, dependents: dependents.get(index) ?? [],
      dependsOn: targets.map(([n, resolved]) => ({ target: z.string().parse(refs[n]), resolved })) })),
  };
}

export const detailSelection = z.strictObject({ project: hashSchema, revision: z.uuid() });
const entry = z.strictObject({
  project: hashSchema, source: machineLabel, revision: z.uuid().nullable(),
  readAt: countSchema.nullable(), expiresAt: countSchema.nullable(),
  coverage: z.enum(["current", "last-known", "unavailable"]),
  refresh: z.enum(["ok", "delayed", "failed", "too-large", "capacity"]),
  reason: z.enum(["off", "permission", "incompatible", "unavailable"]).optional(),
});
export const detailIndex = z.strictObject({ now: countSchema, projects: z.array(entry) });
export const detailCopy = z.strictObject({ now: countSchema, project: entry, plans: detailPlans });
export type DetailEntry = z.infer<typeof entry>;
export type DetailIndex = z.infer<typeof detailIndex>;
export type DetailCopy = z.infer<typeof detailCopy>;
