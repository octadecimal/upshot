/** Provider ID rules for recognizing a model family. See references/routing-fields.md#curated-profiles. */
export const MODEL_PROVIDERS = Object.freeze({
  anthropic: Object.freeze({ prefix: 'claude', bareAlias: true }),
  openai: Object.freeze({ prefix: 'gpt' }),
  google: Object.freeze({ prefix: 'gemini' }),
});

/** Role-mapping keys a profile can be attached for. See references/routing-fields.md#curated-profiles. */
export const PROFILE_KEYS = Object.freeze(['planner', 'planner.deep', 'worker.narrow', 'worker.routine', 'worker.difficult']);

const row = (host: string, modelProvider: string, family: string, key: string, quality: number, isDefault: boolean) =>
  Object.freeze({ host, modelProvider, family, key, quality, default: isDefault });

/** The curated profile table, one row per host provider role-mapping entry. See references/routing-fields.md#curated-profiles. */
export const PROFILES = Object.freeze([
  row('claude-code', 'anthropic', 'opus', 'planner', 2, true),
  row('claude-code', 'anthropic', 'fable', 'planner.deep', 2, true),
  row('claude-code', 'anthropic', 'opus', 'planner.deep', 1, false),
  row('claude-code', 'anthropic', 'haiku', 'worker.narrow', 2, true),
  row('claude-code', 'anthropic', 'sonnet', 'worker.routine', 2, true),
  row('claude-code', 'anthropic', 'opus', 'worker.difficult', 2, true),
  row('codex', 'openai', 'astra', 'planner', 2, true),
  row('codex', 'openai', 'astra', 'planner.deep', 2, true),
  row('codex', 'openai', 'luna', 'worker.narrow', 2, true),
  row('codex', 'openai', 'terra', 'worker.routine', 2, true),
  row('codex', 'openai', 'sol', 'worker.routine', 2, false),
  row('codex', 'openai', 'sol', 'worker.difficult', 2, true),
  row('codex', 'openai', 'astra', 'worker.difficult', 2, false),
  row('antigravity', 'google', 'neon', 'planner', 2, true),
  row('antigravity', 'google', 'neon', 'planner.deep', 2, true),
  row('antigravity', 'google', 'hydrogen', 'worker.narrow', 2, true),
  row('antigravity', 'google', 'hydrogen', 'worker.routine', 2, true),
  row('antigravity', 'google', 'neon', 'worker.routine', 2, false),
  row('antigravity', 'google', 'neon', 'worker.difficult', 2, true),
]);

/** Find the provider and family in a live model ID, or null. See references/routing-fields.md#curated-profiles. */
export function modelFamily(modelId: unknown) {
  if (typeof modelId !== 'string') return null;
  const id = modelId.toLowerCase();
  const tokens = id.split('-');
  for (const [modelProvider, rule] of Object.entries(MODEL_PROVIDERS)) {
    const known = new Set(PROFILES.filter(entry => entry.modelProvider === modelProvider)
      .map(entry => entry.family));
    if ('bareAlias' in rule && known.has(id)) return { modelProvider, family: id };
    if (tokens[0] !== rule.prefix) continue;
    const rest = tokens.slice(1).filter(token => !/^\d+(\.\d+)*$/.test(token));
    const [family] = rest;
    if (rest.length === 1 && family !== undefined && known.has(family)) return { modelProvider, family };
  }
  return null;
}

/** Return the `{ quality, default }` profile for a model ID, key, and host, or null. See references/routing-fields.md#curated-profiles. */
export function profileFor(modelId: unknown, key: unknown, host?: unknown) {
  if (typeof key !== 'string' || !PROFILE_KEYS.includes(key)) throw new TypeError(`unknown profile key: ${String(key)}`);
  if (typeof host !== 'string' || !host) return null;
  const found = modelFamily(modelId);
  const match = found && PROFILES.find(entry => entry.host === host
    && entry.modelProvider === found.modelProvider
    && entry.family === found.family && entry.key === key);
  return match ? { quality: match.quality, default: match.default } : null;
}

/** Copy a candidate with the curated profile for its model ID, key, and host, or none. See references/routing-fields.md#curated-profiles. */
type CuratedProfile = NonNullable<ReturnType<typeof profileFor>>;

export function attachProfile<T extends { modelId?: unknown; host?: unknown; profile?: unknown }>(
  candidate: T | null | undefined, key: unknown,
): Omit<T, "profile"> & { profile?: CuratedProfile } {
  if (candidate == null) {
    throw new TypeError(`Cannot destructure property 'profile' of 'candidate' as it is ${String(candidate)}.`);
  }
  const rest: Omit<T, "profile"> = { ...candidate };
  Reflect.deleteProperty(rest, "profile");
  const curated = profileFor(candidate.modelId, key, candidate.host);
  return curated ? { ...rest, profile: curated } : rest;
}
