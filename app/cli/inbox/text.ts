import { z } from "zod";

import { actionHandoff, actionRequest, type ActionRequest } from "../../shared/human-action.ts";
import { optionSchema, questionTextSchema } from "../../shared/inbox.ts";
import { lineSchema, planNameSchema, sliceRefSchema, textSchema } from "../../shared/values.ts";
import { checkAnswerable, type NewQuestion, type Revision } from "../../server/inbox/index.ts";

/** The call itself is wrong: an option, or what the input holds. The message names a field and never its value. */
export class WrongCall extends Error {}

export function readExpectedRevision(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const revision = Number(value);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(revision)) throw new WrongCall("--revision takes a positive integer.");
  return revision;
}

const LETTERS = "abcdef";
const { text, detail } = questionTextSchema.shape;
const fields = {
  text,
  detail: detail.optional(),
  /** The options get their IDs from their order. */
  options: z.array(z.strictObject({ label: optionSchema.shape.label, effect: optionSchema.shape.effect.optional(), suggested: z.boolean().optional() })).max(LETTERS.length).optional(),
  allowText: z.boolean().optional(),
};
const askSchema = z.strictObject({ ...fields, answerIn: z.enum(["dashboard", "chat"]).optional(), plan: z.string().optional(),
  slice: z.string().optional(), action: actionRequest.optional(), handoff: actionHandoff.optional() });
const reasonSchema = textSchema(400);
const reviseSchema = z.strictObject({ ...fields, text: fields.text.optional(), reason: reasonSchema.optional(), action: actionRequest.optional() });

type Cleaner = (text: string) => string;

/** Reads what `ask` got. `clean` takes paths out of the text. */
export function readQuestion(input: string, clean: Cleaner): Omit<NewQuestion, "projectId"> {
  const given = read(askSchema, input);
  const { sliceRef, plan } = given.slice === undefined ? { sliceRef: null, plan: null } : readSlice(given.slice);
  const named = given.plan === undefined ? null : readPlanName(given.plan);
  if (named !== null && plan !== null && named !== plan) throw new WrongCall("slice: belongs to another plan than `plan` names.");
  const { allowText = true, answerIn = "dashboard" } = given;
  const question = { text: given.text, detail: given.detail ?? null, options: withIds(given.options ?? []), allowText };
  checkAnswerable({ ...question, answerIn });
  return { ...readText(question, clean), sliceRef, plan: plan ?? named, answerIn,
    actionRequest: readAction(given.action, clean), handoff: given.handoff };
}

/** Reads what `revise` got. A field that it leaves out stays as it was. */
export function readRevision(input: string, clean: Cleaner): Revision {
  const { reason = null, options: given, action, ...changes } = read(reviseSchema, input);
  checkSecrets(reason, "reason");
  // The other fields are checked as part of a whole question, with stand-ins for what does not change.
  const whole = readText({ text: changes.text ?? "-", detail: changes.detail ?? null, options: withIds(given ?? []), allowText: true }, clean);
  return {
    reason: reason === null ? null : readField("reason", reasonSchema, clean(reason)),
    text: changes.text === undefined ? undefined : whole.text,
    detail: changes.detail === undefined ? undefined : whole.detail,
    options: given === undefined ? undefined : whole.options,
    allowText: changes.allowText,
    actionRequest: readAction(action, clean),
  };
}

function readAction(action: ActionRequest | undefined, clean: Cleaner) {
  if (action === undefined) return undefined;
  checkSecrets(action.reason, "action.reason");
  checkSecrets(action.unlocks, "action.unlocks");
  checkSecrets(action.revision, "action.revision");
  action.slices.forEach(slice => checkSecrets(slice, "action.slices"));
  return readField("action", actionRequest, {
    ...action, reason: clean(action.reason), unlocks: clean(action.unlocks),
    slices: action.slices.map(clean), revision: clean(action.revision),
  });
}

export function readResult(result: string, clean: Cleaner): string {
  checkSecrets(result, "result");
  return readField("result", lineSchema(400), clean(readField("result", lineSchema(400), result)));
}

/** A plan's file name, from a name with or without its ending. */
export function readPlanName(name: string): string {
  checkSecrets(name, "plan");
  return readField("plan", planNameSchema, name.endsWith(".md") ? name : `${name}.md`);
}

/** A slice's reference and its plan. Stricter than the contract, which also has to take what a plan's own headings say. */
function readSlice(given: string): { sliceRef: string; plan: string } {
  checkSecrets(given, "slice");
  const sliceRef = readField("slice", sliceRefSchema.regex(/^\P{Cc}*$/u), given);
  return { sliceRef, plan: readField("slice", planNameSchema, `${sliceRef.slice(0, sliceRef.indexOf("/"))}.md`) };
}

function withIds(given: NonNullable<z.infer<typeof askSchema>["options"]>): NewQuestion["options"] {
  return given.map(({ label, effect = null, suggested = false }, index) => ({ id: LETTERS.charAt(index), label, effect, suggested }));
}

function readText(question: z.infer<typeof questionTextSchema>, clean: Cleaner): z.infer<typeof questionTextSchema> {
  checkSecrets(question.text, "text");
  checkSecrets(question.detail, "detail");
  for (const [index, { label, effect }] of question.options.entries()) {
    checkSecrets(label, `options.${String(index)}.label`);
    checkSecrets(effect, `options.${String(index)}.effect`);
  }
  // A path can be shorter than what stands in for it, so the limits are checked again.
  return check(questionTextSchema, {
    ...question, text: clean(question.text), detail: question.detail === null ? null : clean(question.detail),
    options: question.options.map((option) => ({ ...option, label: clean(option.label), effect: option.effect === null ? null : clean(option.effect) })),
  });
}

function read<Value>(schema: z.ZodType<Value>, input: string): Value {
  let value: unknown;
  try {
    value = JSON.parse(input.replace(/^\uFEFF/, ""));
  } catch {
    // The parser's own message quotes the input.
    throw new WrongCall("The input is not JSON.");
  }
  return check(schema, value);
}

function readField<Value>(name: string, schema: z.ZodType<Value>, value: unknown): Value {
  return check(schema, value, [name]);
}

function check<Value>(schema: z.ZodType<Value>, value: unknown, at: readonly string[] = []): Value {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  const field = [...at, ...issue?.path ?? []].join(".");
  throw new WrongCall(`${field === "" ? "The input" : field}: ${issue === undefined ? "is wrong." : describe(issue)}`);
}

function describe(issue: z.core.$ZodIssue): string {
  if (issue.code === "too_big") return issue.origin === "array" ? `has more than ${String(issue.maximum)} entries.` : `is longer than ${String(issue.maximum)} characters.`;
  if (issue.code === "too_small") return "is empty.";
  if (issue.code === "invalid_format") return "has a form that is not allowed here, or holds a control character.";
  return issue.code === "unrecognized_keys" ? `has no field named ${issue.keys.join(", ")}.` : `${issue.message}.`;
}

/** The forms of well-known credentials, then a name such as `password` with a value that holds a digit. */
const SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:sk-|gh[opsur]_|github_pat_|glpat-|npm_|xox[a-z]-|AIza)[\w-]{16,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]+/,
  /\bBearer\s+[\w.~+/-]{20,}/i,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i,
  /\b(?:password|passwd|secret|token|api[_ -]?key)["']?\s*[:=]\s*["']?(?=[^\s"']*\d)[^\s"']{8,}/i,
];

function checkSecrets(value: string | null, field: string): void {
  if (value !== null && SECRETS.some((form) => form.test(value))) throw new WrongCall(`${field}: holds something that looks like a credential. Take it out, and say what it is for instead.`);
}
