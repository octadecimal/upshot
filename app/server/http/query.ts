import { Problem } from "./problem.ts";

/** The checked query of a GET request. */
export function queryOf<Query>(schema: { safeParse: (query: unknown) => { success: true; data: Query } | { success: false } }, query: unknown): Query {
  const checked = schema.safeParse(query);
  if (!checked.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
  return checked.data;
}
