import { z } from "zod";

import { costSchema, filterSchema, type Insights, insightsSchema, learningGroupSchema } from "../../shared/insights.ts";
import type { Provider } from "../../shared/timeline/index.ts";
import { buildDashboardInsights, openLearningStore } from "../library/index.ts";
import { plain } from "./refusals.ts";

/** A project whose own preferences count. */
export interface Place {
  id: string;
  name: string;
  path: string;
}

const list = <Item extends z.ZodType>(item: Item) => z.array(item).optional().transform((items) => items ?? []);
const rules = { strategy: z.string().nullable().default(null), pin: filterSchema.nullable().default(null), allow: list(filterSchema), prefer: list(filterSchema) };
const limitsSchema = z.object({ allowMetered: z.boolean().nullable().default(null), maxCost: costSchema.nullable().default(null) });
const NO_LIMITS = { allowMetered: null, maxCost: null };
const layerSchema = z.object({
  ...rules,
  limits: limitsSchema.default(NO_LIMITS),
  override: z.object({ ...rules, expiresAt: z.number().transform((time) => new Date(time).toISOString()) }).nullable().default(null),
}).nullable();
const problemSchema = z.string().nullable().transform((text) => text === null ? null : plain(text) ?? "The file could not be read.");

const groupSchema = z.object({
  role: z.string(), taskClass: z.string(), difficulty: z.string(), host: z.string().nullish(), reason: learningGroupSchema.shape.reason,
  preferredModelRevision: z.string().nullable(),
  candidates: z.array(z.object({
    modelRevision: z.string(), samples: z.number(), firstPassAccepted: z.number(), cancellations: z.number(), infrastructureFailures: z.number(),
    interval: z.object({ lower: z.number(), upper: z.number() }).nullable(),
  })),
});
/** What the 3.x library answers, as far as the page shows it. */
const answerSchema = z.object({
  learning: z.object({
    enabled: z.boolean(), chosen: z.boolean(), totalOutcomes: z.number(), minSamples: z.number(),
    projectIds: z.array(z.object({ projectId: z.string(), count: z.number() })), groups: z.array(groupSchema), error: problemSchema,
  }),
  routing: z.object({
    personal: layerSchema, personalError: problemSchema,
    projects: z.array(z.object({
      id: z.string(), name: z.string(), project: layerSchema, projectError: problemSchema,
      effective: z.object({ limits: limitsSchema, notes: z.array(z.looseObject({ code: z.string() })) }),
    })),
  }),
  profiles: z.array(z.object({ host: z.string(), modelProvider: z.string(), family: z.string(), key: z.string(), quality: z.number(), default: z.boolean() })),
});

const PROVIDERS: ReadonlyMap<string, Provider> = new Map([["anthropic", "claude"], ["openai", "codex"], ["google", "antigravity"]]);

/** How each model did its work, the routing rules that count, and the models that Upshot suggests. It only reads. */
export async function readInsights(home: string, places: readonly Place[], now: number): Promise<Insights> {
  const { learning, routing, profiles } = answerSchema.parse(await buildDashboardInsights([...places], home, now, { openLearningStore }));
  const { projectIds, groups, totalOutcomes, error, ...state } = learning;
  return insightsSchema.parse({
    learning: {
      ...state, total: totalOutcomes, problem: error,
      projects: projectIds.map(({ projectId, count }) => ({ id: projectId, count })),
      groups: groups.map(({ candidates, preferredModelRevision, host, ...group }) => ({
        ...group, host: host ?? null, preferred: preferredModelRevision,
        candidates: candidates.map(({ modelRevision, samples, firstPassAccepted, cancellations, infrastructureFailures, interval }) => ({
          model: modelRevision, samples, accepted: firstPassAccepted, cancelled: cancellations, broken: infrastructureFailures, interval,
        })),
      })),
    },
    policy: {
      personal: { layer: routing.personal, problem: routing.personalError },
      projects: routing.projects.map(({ id, name, project, projectError, effective: { limits, notes } }) => ({
        id, name, layer: project, problem: projectError, limits, hasTwoCurrencies: notes.some(({ code }) => code === "max-cost-currency-mismatch"),
      })),
    },
    profiles: profiles.map(({ modelProvider, key, default: isDefault, host, family, quality }) => ({
      host, family, quality, isDefault, role: key, provider: PROVIDERS.get(modelProvider) ?? "other",
    })),
  });
}
