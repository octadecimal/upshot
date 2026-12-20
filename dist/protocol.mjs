import { A as unknown, C as object, E as string, f as array, h as discriminatedUnion, p as boolean, y as literal } from "./zod.mjs";
import { Et as quotaPoolSchema, Nt as countSchema, Ot as quotaSectionSchema, Pt as hashSchema, _t as planContentSchema, o as projectSectionSchema } from "./builder.mjs";

// server/protocol/index.ts
const requestSchema = discriminatedUnion("ask", [object({
	ask: literal("scan"),
	now: countSchema
}), object({
	ask: literal("project"),
	now: countSchema,
	id: hashSchema,
	fresh: boolean(),
	known: array(string())
})]);
const scanSchema = object({
	projects: array(object({
		id: hashSchema,
		name: string(),
		fingerprint: string()
	})),
	quota: quotaSectionSchema,
	watch: array(string())
});
const reportSchema = object({
	taskId: string(),
	attemptId: string(),
	at: countSchema
});
const builtProjectSchema = object({
	section: projectSectionSchema,
	reports: array(reportSchema),
	contents: array(planContentSchema),
	pools: array(quotaPoolSchema)
});
const messageSchema = discriminatedUnion("type", [
	object({
		type: literal("ready"),
		build: string()
	}),
	object({
		type: literal("answer"),
		number: countSchema,
		answer: unknown()
	}),
	object({
		type: literal("failed"),
		number: countSchema
	})
]);
const questionSchema = object({
	number: countSchema,
	request: requestSchema
});
const workerDataSchema = object({ home: string() });

export { workerDataSchema as a, scanSchema as i, messageSchema as n, questionSchema as r, builtProjectSchema as t };