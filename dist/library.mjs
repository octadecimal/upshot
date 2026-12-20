import { homedir } from "node:os";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, normalize, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import "node:util";
import { execFileSync } from "node:child_process";

// ../tools/dashboard/codex-capacity.mjs
const token$2 = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const isToken$1 = (value) => typeof value === "string" && token$2.test(value);
const capacityAge = 36e5;
const subscriptionName = "Codex ChatGPT";
const bucketId = (bucket) => isToken$1(bucket?.limitId) ? bucket.limitId : void 0;
const minutes = (window) => Number.isSafeInteger(window?.windowDurationMins) && window.windowDurationMins > 0 ? window.windowDurationMins : void 0;
function quotaWindows(bucket) {
	const primary = minutes(bucket.primary);
	const secondary = minutes(bucket.secondary);
	return ["primary", "secondary"].flatMap((slot) => {
		const reading = bucket[slot];
		if (!reading || typeof reading !== "object") return [];
		const duration = minutes(reading);
		const name = slot === "primary" ? "Primary" : "Secondary";
		return [{
			window: duration === void 0 ? name : primary === secondary ? `${name} · ${duration} min` : `${duration} min`,
			reading
		}];
	});
}
function codexBuckets(result) {
	const buckets = /* @__PURE__ */ new Map();
	const legacyId = bucketId(result?.rateLimits);
	if (legacyId) buckets.set(legacyId, result.rateLimits);
	for (const [id, bucket] of Object.entries(result?.rateLimitsByLimitId ?? {})) if (id === bucketId(bucket)) buckets.set(id, bucket);
	if (!buckets.size) buckets.set("codex", {});
	return buckets;
}
function codexCapacity(input, now) {
	const { version, subscription, observedAt, result } = input ?? {};
	if (version !== 1 || !isToken$1(subscription) || !Number.isSafeInteger(observedAt) || observedAt < 0 || observedAt > now) throw new Error("Invalid Codex capacity evidence.");
	const buckets = codexBuckets(result);
	const pools = [];
	const observations = [];
	for (const [id, bucket] of buckets) {
		const poolId = `codex-chatgpt:${subscription}:${id}`;
		const windows = quotaWindows(bucket);
		pools.push({
			id: poolId,
			name: id === "codex" ? subscriptionName : `${subscriptionName} · ${id}`,
			subscription: subscriptionName,
			windows: windows.map((entry) => entry.window)
		});
		for (const { window, reading } of windows) {
			const { usedPercent, resetsAt } = reading;
			const resetAt = resetsAt == null ? void 0 : resetsAt * 1e3;
			if (!Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100 || resetsAt != null && (!Number.isSafeInteger(resetsAt) || !Number.isSafeInteger(resetAt) || resetAt <= observedAt || resetAt > 864e13)) continue;
			observations.push({
				poolId,
				window,
				source: "telemetry",
				observedAt,
				resetAt,
				remaining: 100 - usedPercent,
				unit: "%"
			});
		}
	}
	return {
		pools,
		observations,
		maxAgeMs: capacityAge
	};
}

// ../tools/dashboard/registry.mjs
const entryName = /^[a-f0-9]{64}\.json$/;
const idFor = (path) => createHash("sha256").update(path).digest("hex");
const canonicalPath = realpathSync.native;
function statIfPresent(path) {
	return lstatSync(path, { throwIfNoEntry: false });
}
function privateDirectory(path, create = false) {
	if (create && !statIfPresent(path)) mkdirSync(path, {
		mode: 448,
		recursive: true
	});
	const status = statIfPresent(path);
	if (!status) return null;
	if (!status.isDirectory() || process.platform !== "win32" && (status.mode & 63) !== 0) throw new Error("Unsafe dashboard directory.");
	return path;
}
function readLocalJson(path) {
	const status = lstatSync(path);
	if (!status.isFile() || status.nlink !== 1) throw new Error("Expected a regular local dashboard file.");
	const contents = readFileSync(path, "utf8");
	try {
		return JSON.parse(contents);
	} catch {
		throw new Error("Invalid local dashboard JSON.");
	}
}
const sleepCell$1 = new Int32Array(new SharedArrayBuffer(4));
function pauseMs(ms) {
	Atomics.wait(sleepCell$1, 0, 0, ms);
}
function writePrivate(path, content) {
	const existing = statIfPresent(path);
	if (existing && (!existing.isFile() || existing.nlink !== 1 || process.platform !== "win32" && (existing.mode & 63) !== 0)) throw new Error("Expected a regular private local dashboard file.");
	const pending = path + "." + randomUUID() + ".tmp";
	try {
		writeFileSync(pending, content, {
			mode: 384,
			flag: "wx"
		});
		for (let attempt = 0;; attempt += 1) try {
			renameSync(pending, path);
			break;
		} catch (error) {
			if (!(process.platform === "win32" && (error?.code === "EPERM" || error?.code === "EBUSY")) || attempt >= 4) throw error;
			pauseMs(10 * 2 ** attempt);
		}
	} finally {
		rmSync(pending, { force: true });
	}
}
function gitEnv() {
	return {
		...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name))),
		GIT_OPTIONAL_LOCKS: "0",
		GIT_NO_LAZY_FETCH: "1",
		GIT_TERMINAL_PROMPT: "0"
	};
}
function isUncPath(path) {
	return path.startsWith("\\\\") || /^[\\/]{2}/.test(path);
}
function gitPaths(input) {
	if (typeof input !== "string" || !input.trim()) return null;
	if (isUncPath(input)) throw new Error("Expected a local path.");
	const requested = resolve(input);
	if (isUncPath(requested)) throw new Error("Expected a local path.");
	let path;
	try {
		path = canonicalPath(requested);
	} catch {
		return null;
	}
	if (isUncPath(path)) throw new Error("Expected a local path.");
	const status = statIfPresent(path);
	if (!status || !status.isDirectory()) return null;
	let output;
	try {
		output = execFileSync("git", [
			"--no-optional-locks",
			"-c",
			"core.fsmonitor=false",
			"-c",
			"protocol.allow=never",
			"-c",
			"core.pager=cat",
			"-C",
			path,
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel",
			"--git-dir",
			"--git-common-dir"
		], {
			env: gitEnv(),
			encoding: "utf8",
			stdio: [
				"ignore",
				"pipe",
				"ignore"
			],
			windowsHide: true
		});
	} catch {
		return null;
	}
	const [rawTop, rawGitDir, rawCommon] = output.trimEnd().split(/\r?\n/);
	if (!rawTop || !rawGitDir || !rawCommon) return null;
	if (isUncPath(rawTop) || isUncPath(rawGitDir) || isUncPath(rawCommon)) return null;
	try {
		const top = canonicalPath(rawTop);
		const gitDir = canonicalPath(rawGitDir);
		const common = canonicalPath(rawCommon);
		if (isUncPath(top) || isUncPath(gitDir) || isUncPath(common)) return null;
		return {
			top,
			gitDir,
			common,
			isLinkedWorktree: gitDir !== common
		};
	} catch {
		return null;
	}
}
function repositoryRoot(input) {
	const requested = resolve(input);
	if (requested.startsWith("\\\\")) throw new Error("Expected a local Git repository root.");
	const path = canonicalPath(requested);
	if (path.startsWith("\\\\") || !lstatSync(path).isDirectory() || !statIfPresent(join(path, ".git"))) throw new Error("Expected a local Git repository root.");
	const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
	let top;
	try {
		top = execFileSync("git", [
			"-C",
			path,
			"rev-parse",
			"--show-toplevel"
		], {
			env,
			encoding: "utf8",
			stdio: [
				"ignore",
				"pipe",
				"ignore"
			],
			windowsHide: true
		}).replace(/\r?\n$/, "");
	} catch {
		throw new Error("Could not verify the local Git repository root.");
	}
	if (canonicalPath(top) !== path) throw new Error("Expected a local Git repository root.");
	return path;
}
function openRegistry(home = homedir()) {
	const store = join(canonicalPath(home), ".upshot-dashboard");
	const directory = join(store, "projects");
	function list() {
		if (!privateDirectory(store) || !privateDirectory(directory)) return [];
		return readdirSync(directory).filter((name) => entryName.test(name)).sort().map((name) => {
			const { version, id, path, name: label } = readLocalJson(join(directory, name));
			if (version !== 1 || typeof path !== "string" || resolve(path) !== path || id !== idFor(path) || name !== id + ".json" || typeof label !== "string") throw new Error("Invalid dashboard registration.");
			return {
				id,
				path,
				name: label
			};
		});
	}
	function find(input, entries = list()) {
		const requested = resolve(input);
		const entry = entries.find(({ id, path }) => id === input || path === requested);
		if (entry) return entry;
		if (process.platform === "win32" && entries.length && !requested.startsWith("\\\\")) {
			let canonical;
			try {
				canonical = canonicalPath(requested);
			} catch {}
			const alias = entries.find(({ path }) => path === canonical);
			if (alias) return alias;
		}
		throw new Error("Project is not registered. Use a registered ID or path.");
	}
	function register(input, name) {
		const path = repositoryRoot(input);
		const existing = list().find((entry) => entry.path === path);
		if (existing) return existing;
		const entry = {
			id: idFor(path),
			path,
			name: name?.trim() || basename(path)
		};
		privateDirectory(store, true);
		privateDirectory(directory, true);
		writePrivate(join(directory, entry.id + ".json"), JSON.stringify({
			version: 1,
			...entry
		}));
		return entry;
	}
	function resolveProject(input = process.cwd()) {
		const target = gitPaths(input);
		if (!target) return {
			registered: false,
			ambiguous: false,
			project: null
		};
		const entries = list();
		const exact = entries.find((entry) => {
			try {
				return canonicalPath(entry.path) === target.top;
			} catch {
				return entry.path === target.top;
			}
		});
		if (exact) return {
			registered: true,
			ambiguous: false,
			project: exact
		};
		const matches = entries.filter((entry) => {
			try {
				const entryCanonical = canonicalPath(entry.path);
				const info = gitPaths(entryCanonical);
				return Boolean(info && info.top === entryCanonical && info.common === target.common);
			} catch {
				return false;
			}
		});
		if (matches.length === 1) return {
			registered: true,
			ambiguous: false,
			project: matches[0]
		};
		if (matches.length > 1) return {
			registered: false,
			ambiguous: true,
			project: null,
			matches
		};
		return {
			registered: false,
			ambiguous: false,
			project: null
		};
	}
	function inspectWorktree(input, expectedProjectId) {
		if (typeof input !== "string" || !input.trim()) return {
			ok: false,
			reason: "invalid"
		};
		if (isUncPath(input)) return {
			ok: false,
			reason: "unc"
		};
		const requested = resolve(input);
		if (isUncPath(requested)) return {
			ok: false,
			reason: "unc"
		};
		let target;
		try {
			target = gitPaths(requested);
		} catch {
			return {
				ok: false,
				reason: "unc"
			};
		}
		if (!target) return {
			ok: false,
			reason: "not-git"
		};
		if (expectedProjectId !== void 0) {
			if (typeof expectedProjectId !== "string" || !expectedProjectId) return {
				ok: false,
				reason: "different-repo"
			};
			const entry = list().find((item) => item.id === expectedProjectId);
			if (!entry || isUncPath(entry.path)) return {
				ok: false,
				reason: "different-repo"
			};
			let entryCanonical;
			let entryInfo;
			try {
				entryCanonical = canonicalPath(entry.path);
				entryInfo = gitPaths(entryCanonical);
			} catch {
				return {
					ok: false,
					reason: "different-repo"
				};
			}
			if (!entryInfo || entryInfo.top !== entryCanonical || entryInfo.common !== target.common) return {
				ok: false,
				reason: "different-repo"
			};
			return {
				ok: true,
				isLinkedWorktree: target.isLinkedWorktree,
				worktreeKey: target.isLinkedWorktree ? idFor(target.top) : void 0
			};
		}
		return {
			ok: true,
			isLinkedWorktree: target.isLinkedWorktree,
			worktreeKey: void 0
		};
	}
	function linkedWorktreeKey(input, expectedProjectId) {
		if (typeof expectedProjectId !== "string" || !expectedProjectId) return void 0;
		const result = inspectWorktree(input, expectedProjectId);
		return result.ok ? result.worktreeKey : void 0;
	}
	function remove(input) {
		const entry = find(input);
		unlinkSync(join(directory, entry.id + ".json"));
		return entry;
	}
	return {
		store,
		list,
		find,
		resolve: resolveProject,
		inspectWorktree,
		linkedWorktreeKey,
		register,
		remove
	};
}

// ../tools/routing/antigravity-evidence.mjs
const token$1 = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs$1 = 36e5;
const windowNames = ["five_hour", "weekly"];
const geminiModel = /^gemini(?:$|[-_.])/;
const claudeGptModel = /^(?:claude|gpt)(?:$|[-_.])/;
const isToken = (value) => typeof value === "string" && token$1.test(value);
const isObject$3 = (value) => value !== null && typeof value === "object";
const ANTIGRAVITY_GROUPS$1 = Object.freeze(["gemini", "claude_gpt"]);
function antigravityGroupFor(modelId) {
	if (typeof modelId !== "string") return null;
	const id = modelId.toLowerCase();
	if (geminiModel.test(id)) return "gemini";
	if (claudeGptModel.test(id)) return "claude_gpt";
	return null;
}
function antigravityRoutingEvidence(input, now) {
	const { version, account, observedAt, groups, creditOveragesOff } = input ?? {};
	if (version !== 1 || !isToken(account) || !Number.isSafeInteger(observedAt) || observedAt < 0 || observedAt > now) throw new Error("Invalid Antigravity capacity evidence.");
	const pools = [];
	const observations = [];
	for (const [group, report] of Object.entries(isObject$3(groups) ? groups : {})) {
		if (!isToken(group) || !isObject$3(report)) continue;
		const poolId = `antigravity:${account}:${group}`;
		const present = windowNames.filter((window) => isObject$3(report[window]));
		pools.push({
			id: poolId,
			name: `Antigravity · ${group}`,
			subscription: "Antigravity",
			windows: present
		});
		for (const window of present) {
			const { remainingPercent: remaining, resetsAt: resets } = report[window];
			const resetAt = resets == null ? void 0 : resets * 1e3;
			if (typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0 || remaining > 100 || resets != null && (!Number.isSafeInteger(resets) || !Number.isSafeInteger(resetAt) || resetAt <= observedAt || resetAt > 864e13)) continue;
			observations.push({
				poolId,
				window,
				source: "user",
				observedAt,
				resetAt,
				remaining,
				unit: "%"
			});
		}
	}
	return {
		pools,
		observations,
		maxAgeMs: maxAgeMs$1,
		cost: creditOveragesOff === true ? { kind: "included" } : null
	};
}

// ../tools/routing/codex-evidence.mjs
function allowanceCost({ pool, observations, spendable, now, maxAgeMs }) {
	const usable = pool.windows.map((window) => observations.find((entry) => entry.poolId === pool.id && entry.window === window && now - entry.observedAt < maxAgeMs && (entry.resetAt === void 0 || entry.resetAt > now)));
	if (usable.some((entry) => entry && entry.remaining <= 0)) {
		if (spendable === true) return {
			kind: "metered",
			includedExhausted: true
		};
		return spendable === false ? { kind: "included" } : null;
	}
	return usable.length && usable.every((entry) => entry && entry.remaining > 0) ? { kind: "included" } : null;
}
function codexRoutingEvidence(input, now) {
	const { pools, observations, maxAgeMs } = codexCapacity(input, now);
	const buckets = codexBuckets(input.result);
	const costs = {};
	for (const pool of pools) {
		const limitId = pool.id.slice(`codex-chatgpt:${input.subscription}:`.length);
		const spendable = buckets.get(limitId)?.creditsSpendable;
		costs[pool.id] = allowanceCost({
			pool,
			observations,
			spendable,
			now,
			maxAgeMs
		});
	}
	return {
		pools,
		observations,
		maxAgeMs,
		costs
	};
}

// ../tools/routing/claude-evidence.mjs
const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs = 36e5;
const windows = ["five_hour", "seven_day"];
function claudeRoutingEvidence(input, now) {
	const { version, subscription, source, observedAt, rateLimits, usageCreditsSpendable } = input ?? {};
	if (version !== 1 || typeof subscription !== "string" || !token.test(subscription) || source !== "telemetry" && source !== "user" || !Number.isSafeInteger(observedAt) || observedAt < 0 || observedAt > now) throw new Error("Invalid Claude capacity evidence.");
	const poolId = `claude-subscription:${subscription}`;
	const pool = {
		id: poolId,
		name: "Claude subscription",
		subscription: "Claude",
		windows: [...windows]
	};
	const observations = [];
	for (const window of windows) {
		const reading = rateLimits?.[window];
		if (!reading || typeof reading !== "object") continue;
		const { used_percentage: used, resets_at: resets } = reading;
		const resetAt = resets == null ? void 0 : resets * 1e3;
		if (typeof used !== "number" || !Number.isFinite(used) || used < 0 || used > 100 || resets != null && (!Number.isSafeInteger(resets) || !Number.isSafeInteger(resetAt) || resetAt <= observedAt || resetAt > 864e13)) continue;
		observations.push({
			poolId,
			window,
			source,
			observedAt,
			resetAt,
			remaining: 100 - used,
			unit: "%"
		});
	}
	const spendable = typeof usageCreditsSpendable === "boolean" ? usageCreditsSpendable : void 0;
	return {
		pools: [pool],
		observations,
		maxAgeMs,
		costs: { [poolId]: allowanceCost({
			pool,
			observations,
			spendable,
			now,
			maxAgeMs
		}) }
	};
}

// ../tools/dashboard/capacity-store.mjs
const CAPACITY_PROVIDERS = Object.freeze([
	"codex",
	"claude",
	"antigravity",
	"manual"
]);
const CAPACITY_MAX_AGE_MS = 36e5;
const CAPACITY_PRUNE_AGE_MS = 6048e5;
const SCOPE_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const FILE_PATTERN = /^(codex|claude|antigravity|manual)-([a-f0-9]{64})\.json$/;
const POOL_TOKEN_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const CUSTOM_WINDOW_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,47}$/;
const CONTROL_CHARS$2 = /[\x00-\x1f\x7f-\x9f]/;
const VALID_SOURCES = /* @__PURE__ */ new Set(["telemetry", "user"]);
const CANONICAL_WINDOWS = {
	codex: /* @__PURE__ */ new Set(["300 min", "10080 min"]),
	claude: /* @__PURE__ */ new Set(["five_hour", "seven_day"]),
	antigravity: /* @__PURE__ */ new Set(["five_hour", "weekly"])
};
const ANTIGRAVITY_GROUPS = /* @__PURE__ */ new Set(["gemini", "claude_gpt"]);
const isScope = (value) => typeof value === "string" && SCOPE_PATTERN.test(value);
const isObject$2 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isTime$1 = (value, now) => Number.isSafeInteger(value) && value >= 0 && value <= now;
function printableLabel(value, maxLength = 80) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	if (!trimmed || value.length > maxLength || CONTROL_CHARS$2.test(value)) return void 0;
	return trimmed;
}
function hashScope(scope) {
	return createHash("sha256").update(scope).digest("hex");
}
function fileNameFor(provider, scope) {
	return `${provider}-${hashScope(scope)}.json`;
}
function assertPrivateCapacityFile(filePath, allowMissing = false) {
	const stat = lstatSync(filePath, { throwIfNoEntry: false });
	if (!stat) {
		if (allowMissing) return null;
		throw new Error("Missing dashboard capacity file.");
	}
	if (!stat.isFile() || stat.nlink !== 1) throw new Error("Unsafe dashboard capacity file.");
	if (process.platform !== "win32" && (stat.mode & 63) !== 0) throw new Error("Unsafe dashboard capacity file permissions.");
	return stat;
}
function normalizePoolId(id) {
	if (typeof id !== "string") return id;
	const parts = id.split(":");
	if (parts.length === 2 && (parts[0] === "claude" || parts[0] === "claude-code") && isScope(parts[1])) return `claude-subscription:${parts[1]}`;
	if (parts.length === 3 && parts[0] === "codex" && isScope(parts[1]) && isScope(parts[2])) return `codex-chatgpt:${parts[1]}:${parts[2]}`;
	return id;
}
function describePoolIdentity(poolId) {
	const canonical = normalizePoolId(poolId);
	if (typeof canonical !== "string") return { provider: "other" };
	const parts = canonical.split(":");
	if (parts.length === 3 && parts[0] === "codex-chatgpt" && isScope(parts[1]) && isScope(parts[2])) {
		const [, scope, limitId] = parts;
		return {
			provider: "codex",
			scope,
			name: limitId === "codex" ? "Codex ChatGPT" : `Codex ChatGPT · ${limitId}`,
			subscription: "Codex ChatGPT"
		};
	}
	if (parts.length === 2 && parts[0] === "claude-subscription" && isScope(parts[1])) return {
		provider: "claude",
		scope: parts[1],
		name: "Claude subscription",
		subscription: "Claude"
	};
	if (parts.length === 3 && parts[0] === "antigravity" && isScope(parts[1]) && isScope(parts[2])) {
		const [, scope, group] = parts;
		return {
			provider: "antigravity",
			scope,
			name: group === "gemini" ? "Antigravity · Gemini Models" : group === "claude_gpt" ? "Antigravity · Claude & GPT" : `Antigravity · ${group}`,
			subscription: "Antigravity"
		};
	}
	if (parts.length === 2 && parts[0] === "manual" && isScope(parts[1])) return {
		provider: "other",
		scope: parts[1]
	};
	return { provider: "other" };
}
function displayPoolName(poolId, explicitName) {
	const identity = describePoolIdentity(poolId);
	const clean = printableLabel(explicitName);
	if (!clean) return identity.name;
	if (identity.provider === "antigravity" && (clean === "Antigravity · gemini" || clean === "Antigravity · claude_gpt")) return identity.name;
	return clean;
}
function sanitizePools(pools) {
	return pools.map((pool) => {
		const id = normalizePoolId(pool.id);
		const identity = describePoolIdentity(id);
		const out = {
			id,
			windows: [...new Set((Array.isArray(pool.windows) ? pool.windows : []).filter((w) => typeof w === "string" && w.trim()))]
		};
		const name = displayPoolName(id, pool.name);
		if (name !== void 0) out.name = name;
		const subscription = printableLabel(pool.subscription) ?? identity.subscription;
		if (subscription !== void 0) out.subscription = subscription;
		return out;
	});
}
function sanitizeObservations(observations) {
	return observations.map((entry) => {
		const out = {
			poolId: normalizePoolId(entry.poolId),
			window: entry.window,
			source: entry.source,
			observedAt: entry.observedAt,
			remaining: entry.remaining,
			unit: entry.unit
		};
		if (entry.resetAt !== void 0 && entry.resetAt !== null) out.resetAt = entry.resetAt;
		return out;
	});
}
function validateManualPool(entry, topScope, observedAt, source) {
	if (!isObject$2(entry)) throw new Error("Invalid manual capacity pool entry.");
	let poolId;
	let targetProvider;
	let extractedScope;
	if (entry.poolId !== void 0) {
		if (typeof entry.poolId !== "string" || !POOL_TOKEN_PATTERN.test(entry.poolId)) throw new Error("Invalid manual capacity poolId.");
		poolId = normalizePoolId(entry.poolId);
		const identity = describePoolIdentity(poolId);
		targetProvider = identity.provider;
		extractedScope = identity.scope;
		if (entry.targetProvider !== void 0 && entry.targetProvider !== targetProvider) throw new Error("Manual capacity targetProvider does not match poolId.");
		if (targetProvider === "antigravity") {
			const group = poolId.split(":")[2];
			if (!ANTIGRAVITY_GROUPS.has(group)) throw new Error("Invalid Antigravity quota group.");
		}
	} else {
		targetProvider = entry.targetProvider;
		if (![
			"codex",
			"claude",
			"antigravity",
			"other"
		].includes(targetProvider)) throw new Error("Invalid manual capacity targetProvider.");
		const localScope = entry.scope ?? topScope;
		if (!isScope(localScope)) throw new Error("Invalid manual capacity scope.");
		extractedScope = localScope;
		if (targetProvider === "codex") {
			const limitId = entry.limitId === void 0 ? "codex" : entry.limitId;
			if (!isScope(limitId)) throw new Error("Invalid Codex limitId.");
			poolId = `codex-chatgpt:${localScope}:${limitId}`;
		} else if (targetProvider === "claude") poolId = `claude-subscription:${localScope}`;
		else if (targetProvider === "antigravity") {
			if (!ANTIGRAVITY_GROUPS.has(entry.group)) throw new Error("Invalid Antigravity quota group.");
			poolId = `antigravity:${localScope}:${entry.group}`;
		} else poolId = `manual:${localScope}`;
	}
	if (!Array.isArray(entry.windows) || entry.windows.length === 0) throw new Error("Manual capacity requires at least one window reading.");
	const allowedWindows = CANONICAL_WINDOWS[targetProvider];
	const seenWindows = /* @__PURE__ */ new Set();
	const observations = [];
	for (const row of entry.windows) {
		if (!isObject$2(row)) throw new Error("Invalid manual capacity window entry.");
		const win = row.window;
		if (typeof win !== "string" || (allowedWindows ? !allowedWindows.has(win) : !CUSTOM_WINDOW_PATTERN.test(win))) throw new Error(`Invalid canonical window name for ${targetProvider}: ${String(win)}`);
		if (seenWindows.has(win)) throw new Error(`Duplicate manual capacity window: ${win}`);
		seenWindows.add(win);
		const { remaining } = row;
		if (typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0 || remaining > 100) throw new Error("Manual capacity remaining must be a number between 0 and 100.");
		const rawReset = row.resetsAt !== void 0 ? row.resetsAt : row.resetAt;
		let resetAt;
		if (rawReset !== void 0 && rawReset !== null) {
			if (!Number.isSafeInteger(rawReset) || rawReset <= observedAt || rawReset > 864e13) throw new Error("Manual capacity resetsAt must be an integer timestamp after observedAt.");
			resetAt = rawReset;
		}
		observations.push({
			poolId,
			window: win,
			source,
			observedAt,
			...resetAt !== void 0 ? { resetAt } : {},
			remaining,
			unit: "%"
		});
	}
	const identity = describePoolIdentity(poolId);
	const pool = {
		id: poolId,
		windows: [...seenWindows]
	};
	const name = displayPoolName(poolId, entry.name);
	if (name !== void 0) pool.name = name;
	const subscription = printableLabel(entry.subscription) ?? identity.subscription;
	if (subscription !== void 0) pool.subscription = subscription;
	return {
		pool,
		observations,
		extractedScope
	};
}
function validateManualCapacity(input, now) {
	if (!isObject$2(input) || input.version !== 1) throw new Error("Invalid manual capacity evidence.");
	const { observedAt } = input;
	if (!isTime$1(observedAt, now)) throw new Error("Invalid manual capacity observedAt.");
	const source = input.source === void 0 ? "user" : input.source;
	if (!VALID_SOURCES.has(source)) throw new Error("Invalid manual capacity source.");
	if (input.scope !== void 0 && !isScope(input.scope)) throw new Error("Invalid manual capacity scope.");
	const entries = Array.isArray(input.pools) ? input.pools : [{
		poolId: input.poolId,
		targetProvider: input.targetProvider,
		scope: input.scope,
		limitId: input.limitId,
		group: input.group,
		name: input.name,
		subscription: input.subscription,
		windows: input.windows
	}];
	if (entries.length === 0) throw new Error("Manual capacity requires at least one pool.");
	const pools = [];
	const observations = [];
	const extractedScopes = /* @__PURE__ */ new Set();
	for (const poolEntry of entries) {
		const validated = validateManualPool(poolEntry, input.scope, observedAt, source);
		pools.push(validated.pool);
		observations.push(...validated.observations);
		if (validated.extractedScope) extractedScopes.add(validated.extractedScope);
	}
	const scope = input.scope ?? (extractedScopes.size === 1 ? [...extractedScopes][0] : void 0);
	if (!isScope(scope)) throw new Error("Manual capacity requires a valid scope token.");
	return {
		scope,
		observedAt,
		maxAgeMs: CAPACITY_MAX_AGE_MS,
		pools: sanitizePools(pools),
		observations: sanitizeObservations(observations)
	};
}
function validateProviderInput(provider, input, now) {
	if (!CAPACITY_PROVIDERS.includes(provider)) throw new Error(`Unsupported capacity provider: ${String(provider)}.`);
	if (!Number.isSafeInteger(now) || now < 0) throw new RangeError("Capacity store requires a valid clock.");
	if (provider === "codex") {
		const converted = codexCapacity(input, now);
		return {
			scope: input.subscription,
			observedAt: input.observedAt,
			maxAgeMs: converted.maxAgeMs,
			pools: sanitizePools(converted.pools),
			observations: sanitizeObservations(converted.observations)
		};
	}
	if (provider === "claude") {
		const converted = claudeRoutingEvidence(input, now);
		return {
			scope: input.subscription,
			observedAt: input.observedAt,
			maxAgeMs: converted.maxAgeMs,
			pools: sanitizePools(converted.pools),
			observations: sanitizeObservations(converted.observations)
		};
	}
	if (provider === "antigravity") {
		const converted = antigravityRoutingEvidence(input, now);
		return {
			scope: input.account,
			observedAt: input.observedAt,
			maxAgeMs: converted.maxAgeMs,
			pools: sanitizePools(converted.pools),
			observations: sanitizeObservations(converted.observations)
		};
	}
	return validateManualCapacity(input, now);
}
function readStoredRecord(filePath, expectedProvider, expectedHash) {
	assertPrivateCapacityFile(filePath, false);
	let parsed;
	try {
		parsed = JSON.parse(readFileSync(filePath, "utf8"));
	} catch {
		throw new Error("Invalid persisted dashboard capacity JSON.");
	}
	if (!isObject$2(parsed) || parsed.version !== 1 || parsed.provider !== expectedProvider || !isScope(parsed.scope) || hashScope(parsed.scope) !== expectedHash || !Number.isSafeInteger(parsed.observedAt) || parsed.observedAt < 0 || !Array.isArray(parsed.pools) || !Array.isArray(parsed.observations)) throw new Error("Invalid persisted dashboard capacity record.");
	return parsed;
}
function capacityDirectory(store, create = false) {
	const root = privateDirectory(store, create);
	return root && privateDirectory(join(root, "capacity"), create);
}
function pruneExpiredFiles(dir, now, excludeFileName = null) {
	let pruned = 0;
	for (const name of readdirSync(dir).sort()) {
		if (name === excludeFileName) continue;
		const match = FILE_PATTERN.exec(name);
		if (!match) continue;
		const fullPath = join(dir, name);
		try {
			if (now - readStoredRecord(fullPath, match[1], match[2]).observedAt > 6048e5) {
				unlinkSync(fullPath);
				pruned += 1;
			}
		} catch {}
	}
	return pruned;
}
function saveCapacity(store, provider, input, now = Date.now()) {
	const validated = validateProviderInput(provider, input, now);
	const dir = capacityDirectory(store, true);
	const fileName = fileNameFor(provider, validated.scope);
	const filePath = join(dir, fileName);
	assertPrivateCapacityFile(filePath, true);
	const pruned = pruneExpiredFiles(dir, now, fileName);
	const record = {
		version: 1,
		provider,
		scope: validated.scope,
		observedAt: validated.observedAt,
		maxAgeMs: validated.maxAgeMs,
		pools: validated.pools,
		observations: validated.observations
	};
	writePrivate(filePath, JSON.stringify(record, null, 2) + "\n");
	return {
		...record,
		pruned
	};
}
function listCapacity(store, now = Date.now()) {
	const dir = capacityDirectory(store, false);
	if (!dir) return [];
	const records = [];
	for (const name of readdirSync(dir).sort()) {
		const match = FILE_PATTERN.exec(name);
		if (!match) continue;
		const fullPath = join(dir, name);
		assertPrivateCapacityFile(fullPath, false);
		let record;
		try {
			record = readStoredRecord(fullPath, match[1], match[2]);
		} catch {
			continue;
		}
		if (record.observedAt > now || now - record.observedAt > 6048e5) continue;
		const maxAgeMs = Number.isFinite(record.maxAgeMs) && record.maxAgeMs > 0 ? record.maxAgeMs : CAPACITY_MAX_AGE_MS;
		records.push({
			...record,
			maxAgeMs,
			stale: now - record.observedAt >= maxAgeMs
		});
	}
	return records.sort((a, b) => a.provider.localeCompare(b.provider) || a.scope.localeCompare(b.scope));
}
function readPersistedCapacity(store, now = Date.now()) {
	const records = listCapacity(store, now);
	if (!records.length) return null;
	return {
		...mergeCapacityEvidence(...records.map((record) => ({
			...record,
			persisted: true
		}))),
		persisted: true
	};
}
function clearCapacity(store, { provider, scope, all } = {}, now = Date.now()) {
	if (all) {
		if (provider !== void 0 || scope !== void 0) throw new Error("Cannot combine --all with --provider or --scope.");
	} else {
		if (provider === void 0 && scope === void 0) throw new Error("Specify --all, --provider, or --scope to clear capacity.");
		if (provider !== void 0 && !CAPACITY_PROVIDERS.includes(provider)) throw new Error(`Unsupported capacity provider: ${String(provider)}.`);
		if (scope !== void 0 && !isScope(scope)) throw new Error("Invalid capacity scope token.");
	}
	const dir = capacityDirectory(store, false);
	if (!dir) return {
		cleared: 0,
		pruned: 0
	};
	const targetHash = scope === void 0 ? null : hashScope(scope);
	let cleared = 0;
	let pruned = 0;
	for (const name of readdirSync(dir).sort()) {
		const match = FILE_PATTERN.exec(name);
		if (!match) continue;
		const [, fileProvider, fileHash] = match;
		const fullPath = join(dir, name);
		const stat = lstatSync(fullPath, { throwIfNoEntry: false });
		if (!stat || stat.isDirectory()) continue;
		if (Boolean(all) || (provider === void 0 || fileProvider === provider) && (targetHash === null || fileHash === targetHash)) {
			unlinkSync(fullPath);
			cleared += 1;
			continue;
		}
		let record;
		try {
			record = readStoredRecord(fullPath, fileProvider, fileHash);
		} catch {
			continue;
		}
		if (fileProvider === "manual" && record.pools.length > 0) {
			const remainingPools = record.pools.filter((pool) => {
				const identity = describePoolIdentity(pool?.id);
				const providerOk = provider === void 0 || identity.provider === provider;
				const scopeOk = scope === void 0 || identity.scope === scope;
				return !(providerOk && scopeOk);
			});
			if (remainingPools.length < record.pools.length) {
				if (remainingPools.length === 0 || now - record.observedAt > 6048e5) unlinkSync(fullPath);
				else {
					const keptIds = new Set(remainingPools.map((pool) => normalizePoolId(pool.id)));
					const remainingObservations = record.observations.filter((obs) => keptIds.has(normalizePoolId(obs?.poolId)));
					writePrivate(fullPath, JSON.stringify({
						...record,
						pools: remainingPools,
						observations: remainingObservations
					}, null, 2) + "\n");
				}
				cleared += 1;
				continue;
			}
		}
		if (now - record.observedAt > 6048e5) {
			unlinkSync(fullPath);
			pruned += 1;
		}
	}
	return {
		cleared,
		pruned
	};
}
function scopeKeyFor(poolId, source) {
	const identity = describePoolIdentity(poolId);
	if (identity.provider !== "other" && identity.scope) return `${identity.provider}:${identity.scope}`;
	if (source?.provider && source?.scope) return `${source.provider}:${source.scope}`;
	return null;
}
function mergeCapacityEvidence(...sources) {
	const poolsById = /* @__PURE__ */ new Map();
	let observations = [];
	const reservations = [];
	const usage = [];
	let maxAgeMs;
	for (const source of sources) {
		if (!isObject$2(source)) continue;
		if (Number.isFinite(source.maxAgeMs) && source.maxAgeMs > 0) maxAgeMs = source.maxAgeMs;
		const isPersisted = source.persisted === true;
		const isOverlay = source.overlay === true;
		const rawPools = Array.isArray(source.pools) ? source.pools : [];
		const rawObservations = Array.isArray(source.observations) ? source.observations : [];
		const sourceScopeKeys = /* @__PURE__ */ new Set();
		if (source.provider && source.scope && source.provider !== "manual") sourceScopeKeys.add(`${source.provider}:${source.scope}`);
		for (const pool of rawPools) {
			if (typeof pool?.id !== "string" || !pool.id) continue;
			const key = scopeKeyFor(pool.id, source);
			if (key) sourceScopeKeys.add(key);
		}
		for (const obs of rawObservations) {
			if (typeof obs?.poolId !== "string" || !obs.poolId) continue;
			const key = scopeKeyFor(obs.poolId, source);
			if (key) sourceScopeKeys.add(key);
		}
		if (sourceScopeKeys.size > 0 && (isOverlay || !isPersisted)) {
			for (const [id, entry] of poolsById.entries()) if (entry.scopeKey && sourceScopeKeys.has(entry.scopeKey) && (isOverlay || entry.fromPersisted)) poolsById.delete(id);
			observations = observations.filter((entry) => !(entry.scopeKey && sourceScopeKeys.has(entry.scopeKey) && (isOverlay || entry.fromPersisted)));
		}
		for (const rawPool of rawPools) {
			if (!isObject$2(rawPool) || typeof rawPool.id !== "string" || !rawPool.id.trim()) continue;
			const id = normalizePoolId(rawPool.id);
			const identity = describePoolIdentity(id);
			const existing = poolsById.get(id);
			const incomingWindows = Array.isArray(rawPool.windows) ? rawPool.windows.filter((w) => typeof w === "string" && w.trim()) : [];
			const mergedWindows = [.../* @__PURE__ */ new Set([...existing?.pool.windows ?? [], ...incomingWindows])];
			const pool = {
				...existing?.pool ?? {},
				id
			};
			if (mergedWindows.length > 0) pool.windows = mergedWindows;
			else if (existing?.pool.windows) pool.windows = existing.pool.windows;
			const resolvedName = displayPoolName(id, rawPool.name) ?? existing?.pool.name ?? identity.name;
			if (resolvedName !== void 0) pool.name = resolvedName;
			const resolvedSub = printableLabel(rawPool.subscription) ?? existing?.pool.subscription ?? identity.subscription;
			if (resolvedSub !== void 0) pool.subscription = resolvedSub;
			if (typeof rawPool.sharedPoolId === "string" && rawPool.sharedPoolId.trim()) pool.sharedPoolId = normalizePoolId(rawPool.sharedPoolId);
			if (typeof rawPool.parentPoolId === "string" && rawPool.parentPoolId.trim()) pool.parentPoolId = normalizePoolId(rawPool.parentPoolId);
			poolsById.set(id, {
				pool,
				scopeKey: scopeKeyFor(id, source),
				fromPersisted: existing ? existing.fromPersisted && isPersisted : isPersisted
			});
		}
		for (const obs of rawObservations) {
			if (!isObject$2(obs) || typeof obs.poolId !== "string" || !obs.poolId.trim()) continue;
			const normalized = {
				...obs,
				poolId: normalizePoolId(obs.poolId)
			};
			observations.push({
				obs: normalized,
				scopeKey: scopeKeyFor(normalized.poolId, source),
				fromPersisted: isPersisted
			});
		}
		if (Array.isArray(source.reservations)) for (const hold of source.reservations) {
			if (!isObject$2(hold) || typeof hold.poolId !== "string") continue;
			reservations.push({
				...hold,
				poolId: normalizePoolId(hold.poolId)
			});
		}
		if (Array.isArray(source.usage)) for (const entry of source.usage) {
			if (!isObject$2(entry) || typeof entry.poolId !== "string") continue;
			usage.push({
				...entry,
				poolId: normalizePoolId(entry.poolId)
			});
		}
	}
	const seenObs = /* @__PURE__ */ new Set();
	const dedupedObservations = [];
	for (const { obs } of observations) {
		const key = JSON.stringify([
			obs.poolId,
			obs.window,
			obs.source,
			obs.observedAt,
			obs.remaining,
			obs.unit,
			obs.resetAt ?? null,
			obs.expiresAt ?? null
		]);
		if (seenObs.has(key)) continue;
		seenObs.add(key);
		dedupedObservations.push(obs);
	}
	const result = {
		pools: [...poolsById.values()].map((entry) => entry.pool),
		observations: dedupedObservations,
		maxAgeMs: maxAgeMs ?? 36e5
	};
	if (reservations.length > 0) result.reservations = reservations;
	if (usage.length > 0) result.usage = usage;
	return result;
}

// ../tools/dashboard/observations.mjs
const filePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/;
const tokenPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const sliceRefPattern = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/;
const sha256Pattern$1 = /^[a-f0-9]{64}$/;
const sessionSources$1 = /* @__PURE__ */ new Set([
	"t3",
	"claude-hook",
	"antigravity-hook",
	"codex-hook"
]);
const controlChars = /[\x00-\x1f\x7f-\x9f]/;
const assignmentStates$1 = [
	"reserved",
	"pending",
	"started",
	"completed",
	"cancelled",
	"failed"
];
const terminal = (state) => assignmentStates$1.indexOf(state) >= 3;
const matches = (value, pattern) => typeof value === "string" && pattern.test(value);
const isTime = (value, now) => Number.isSafeInteger(value) && value >= 0 && value <= now;
const MAX_NOTE_LENGTH = 120;
const MILESTONE_KINDS = Object.freeze([
	"pr-opened",
	"ci-green",
	"pr-merged",
	"plan-finished"
]);
const milestoneKinds = new Set(MILESTONE_KINDS);
const planNamePattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const strictIsoPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;
function sanitizeOptionalEpochMs(value, now) {
	return isTime(value, now) ? value : void 0;
}
function sanitizeMilestoneTimestamp(value, now) {
	if (typeof value === "number") return isTime(value, now) ? new Date(value).toISOString() : null;
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	const match = strictIsoPattern.exec(trimmed);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const hour = Number(match[4]);
	const minute = Number(match[5]);
	const second = Number(match[6]);
	if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
	const calendarCheck = new Date(Date.UTC(year, month - 1, day));
	if (calendarCheck.getUTCFullYear() !== year || calendarCheck.getUTCMonth() !== month - 1 || calendarCheck.getUTCDate() !== day) return null;
	if (match[8] !== "Z") {
		const tzHour = Number(match[8].slice(1, 3));
		const tzMinute = Number(match[8].slice(4, 6));
		if (tzHour > 23 || tzMinute > 59) return null;
	}
	const ms = Date.parse(trimmed);
	if (!Number.isFinite(ms) || ms < 0 || ms > now) return null;
	return new Date(ms).toISOString();
}
function sanitizeMilestoneLabel(value) {
	return printableField(value, 120);
}
function sanitizeMilestone(record, now) {
	if (!record || typeof record !== "object" || Array.isArray(record)) return null;
	if (typeof record.kind !== "string" || !milestoneKinds.has(record.kind)) return null;
	const at = sanitizeMilestoneTimestamp(record.at, now);
	if (at === null) return null;
	const out = {
		kind: record.kind,
		at
	};
	if (record.plan !== void 0 && record.plan !== null) {
		if (typeof record.plan !== "string" || !planNamePattern.test(record.plan) || record.plan.includes("..")) return null;
		out.plan = record.plan;
	}
	if (record.sliceRef !== void 0 && record.sliceRef !== null) {
		if (!matches(record.sliceRef, sliceRefPattern)) return null;
		out.sliceRef = record.sliceRef;
	}
	if (Number.isSafeInteger(record.prNumber) && record.prNumber > 0) out.prNumber = record.prNumber;
	const label = sanitizeMilestoneLabel(record.label);
	if (label !== void 0) out.label = label;
	return out;
}
const CARRY_FORWARD_FIELDS = [
	"startedAt",
	"kind",
	"source",
	"sessionKey",
	"worktreeKey",
	"sliceRef",
	"title",
	"modelId",
	"actualModelId",
	"harness",
	"subscription",
	"rationale",
	"learning",
	"poolIds",
	"sequence",
	"note",
	"noteAt"
];
const sleepCell = new Int32Array(new SharedArrayBuffer(4));
function printableField(value, maxLength) {
	if (typeof value !== "string" || !value.trim() || value.length > maxLength || controlChars.test(value)) return;
	return value;
}
function compareAttempts(a, b) {
	const firstA = a.firstObservedAt ?? a.observedAt ?? 0;
	const firstB = b.firstObservedAt ?? b.observedAt ?? 0;
	if (firstA !== firstB) return firstA - firstB;
	const seqA = Number.isSafeInteger(a.sequence) ? a.sequence : 0;
	const seqB = Number.isSafeInteger(b.sequence) ? b.sequence : 0;
	if (seqA !== seqB) return seqA - seqB;
	const obsA = a.observedAt ?? 0;
	const obsB = b.observedAt ?? 0;
	if (obsA !== obsB) return obsA - obsB;
	return String(a.attemptId ?? "").localeCompare(String(b.attemptId ?? ""));
}
function sanitizeAttempt(record, observedAt, now) {
	if (!matches(record?.id, tokenPattern) || !matches(record.attemptId, tokenPattern) || !assignmentStates$1.includes(record.state)) throw new Error("Invalid dashboard assignment identity or state.");
	const attempt = {
		id: record.id,
		attemptId: record.attemptId,
		state: record.state,
		observedAt
	};
	if (record.kind === "plan" || record.kind === "review" || record.kind === "session") attempt.kind = record.kind;
	if (attempt.kind === "session" && typeof record.source === "string" && sessionSources$1.has(record.source)) attempt.source = record.source;
	if (matches(record.sessionKey, sha256Pattern$1)) attempt.sessionKey = record.sessionKey;
	if (matches(record.worktreeKey, sha256Pattern$1)) attempt.worktreeKey = record.worktreeKey;
	if (Number.isSafeInteger(record.sequence) && record.sequence >= 0) attempt.sequence = record.sequence;
	for (const field of [
		"modelId",
		"actualModelId",
		"harness"
	]) if (matches(record[field], tokenPattern)) attempt[field] = record[field];
	if (matches(record.sliceRef, sliceRefPattern)) attempt.sliceRef = record.sliceRef;
	if (typeof record.title === "string" && record.title.length <= 160 && !/[\x00-\x1f\x7f]/.test(record.title)) attempt.title = record.title;
	const subscription = printableField(record.subscription, 80);
	if (subscription !== void 0) attempt.subscription = subscription;
	const rationale = printableField(record.rationale, 400);
	if (rationale !== void 0) attempt.rationale = rationale;
	const note = printableField(record.note, 120);
	if (note !== void 0) {
		attempt.note = note;
		attempt.noteAt = isTime(record.noteAt, observedAt) ? record.noteAt : observedAt;
	}
	if (record.learning && typeof record.learning === "object" && !Array.isArray(record.learning)) {
		const summary = printableField(record.learning.summary, 160);
		if (summary !== void 0) {
			const detail = printableField(record.learning.detail, 400);
			attempt.learning = detail !== void 0 ? {
				summary,
				detail
			} : { summary };
		}
	}
	for (const field of [
		"startedAt",
		"endedAt",
		"prOpenedAt",
		"ciGreenAt"
	]) {
		const ts = sanitizeOptionalEpochMs(record[field], now);
		if (ts !== void 0) attempt[field] = ts;
	}
	if (Array.isArray(record.poolIds)) attempt.poolIds = record.poolIds.filter((id) => matches(id, tokenPattern));
	return attempt;
}
function readRun(path, projectId, runId, now) {
	const stat = lstatSync(path, { throwIfNoEntry: false });
	if (!stat) return void 0;
	if (process.platform !== "win32" && (stat.mode & 63) !== 0) throw new Error("Unsafe dashboard observation file.");
	const input = readLocalJson(path);
	if (input?.version !== 1 || input.projectId !== projectId || input.runId !== runId || !isTime(input.observedAt, now) || !Array.isArray(input.assignments)) throw new Error("Invalid stored dashboard observation.");
	const assignments = input.assignments.map((record) => {
		if (!isTime(record?.observedAt, input.observedAt) || !isTime(record.firstObservedAt, record.observedAt)) throw new Error("Invalid stored assignment time.");
		return {
			...sanitizeAttempt(record, record.observedAt, now),
			firstObservedAt: record.firstObservedAt
		};
	});
	return {
		observedAt: input.observedAt,
		assignments
	};
}
function earliestEpochMs$1(a, b) {
	const aOk = Number.isSafeInteger(a) && a >= 0;
	const bOk = Number.isSafeInteger(b) && b >= 0;
	if (aOk && bOk) return Math.min(a, b);
	if (aOk) return a;
	if (bOk) return b;
}
function mergeAttempt(attempts, next) {
	const previous = attempts.get(next.attemptId);
	if (!previous) {
		attempts.set(next.attemptId, next);
		return;
	}
	if (previous.id !== next.id) throw new Error("Dashboard attempt ID was reused for another task.");
	const advances = next.observedAt >= previous.observedAt && assignmentStates$1.indexOf(next.state) >= assignmentStates$1.indexOf(previous.state);
	const nextWins = !terminal(previous.state) && (terminal(next.state) || advances);
	const merged = nextWins ? { ...next } : { ...previous };
	if (nextWins) {
		for (const field of CARRY_FORWARD_FIELDS) if (merged[field] === void 0 && previous[field] !== void 0) {
			if (field === "source" && merged.kind !== "session") continue;
			merged[field] = previous[field];
		}
	}
	merged.firstObservedAt = Math.min(previous.firstObservedAt, next.firstObservedAt);
	for (const field of ["prOpenedAt", "ciGreenAt"]) {
		const preserved = earliestEpochMs$1(previous[field], next[field]);
		if (preserved !== void 0) merged[field] = preserved;
	}
	attempts.set(next.attemptId, merged);
}
function projectDirectory(store, projectId, create = false) {
	const root = privateDirectory(store, create);
	const observations = root && privateDirectory(join(root, "observations"), create);
	return observations && privateDirectory(join(observations, projectId), create);
}
function readProject(store, projectId, now) {
	const directory = projectDirectory(store, projectId);
	if (!directory) return void 0;
	const attempts = /* @__PURE__ */ new Map();
	let observedAt;
	for (const name of readdirSync(directory).filter((name) => filePattern.test(name)).sort()) try {
		const run = readRun(join(directory, name), projectId, name.slice(0, -5), now);
		if (!run) continue;
		if (run.assignments.some((record) => attempts.has(record.attemptId) && attempts.get(record.attemptId).id !== record.id)) continue;
		for (const record of run.assignments) mergeAttempt(attempts, record);
		observedAt = Math.max(observedAt ?? 0, run.observedAt);
	} catch {}
	if (observedAt === void 0) return void 0;
	const assignments = [...attempts.values()].sort(compareAttempts);
	return {
		id: projectId,
		observedAt,
		assignments,
		assignmentsComplete: false
	};
}
function readObservations(store, entries, now) {
	return {
		version: 1,
		projects: entries.map((entry) => readProject(store, entry.id, now)).filter(Boolean)
	};
}

// ../tools/plans/plan-status.mjs
const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const PLAN_EXPECTED = "Expected a line **Status:** <proposed | active | complete | superseded>.";
const PLAN_STATUS = /^\*\*Status:\*\* (proposed|active|complete|superseded)$/;
const STATE = new RegExp(`^(?:proposed|authorized on (?:${MONTHS}) \\d{1,2}, \\d{4}|in progress|merged in #\\d+(?:(?:, and |, | and )#\\d+)*|not kept)$`);
const FIELD = /^- \*\*([^*:]+):\*\* ?(.*)$/;
const LIST_ITEM = /^(?:[-*+]|\d+\.)\s/;
const BASE_FIELDS = [
	"Merge",
	"Depends on",
	"Gates"
];
const MERGE_POLICIES = /* @__PURE__ */ new Set(["on green", "after testing"]);
const LINK$1 = /\[[^\]]*\]\(([^)]*)\)/g;
const MASK = "";
const extraNames = (options) => Object.keys(options?.fields ?? {});
function joinNames(names) {
	if (names.length <= 2) return names.join(" and ");
	return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
const allFieldNames = (options) => [
	"Status",
	...BASE_FIELDS,
	...extraNames(options)
];
function expectedFormat(options) {
	const optional = [
		`- **Merge:** <on green | after testing>`,
		"- **Depends on:** …",
		"- **Gates:** …",
		...extraNames(options).map((name) => `- **${name}:** …`)
	];
	return `Expected a field list directly under the heading: - **Status:** <proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by …>, then optional ${`${optional.slice(0, -1).join(", ")}, and ${optional[optional.length - 1]}`} items, one per line.`;
}
function headingAnchor(heading) {
	return heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");
}
function namedSlice(item) {
	return /^Slice (\S+)$/.exec(item)?.[1]?.replace(/[:.,;—–-]+$/, "");
}
function withoutFences(lines) {
	let fence;
	return lines.map((line) => {
		if (fence === void 0) {
			fence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
			return fence === void 0 ? line : "";
		}
		const closing = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
		if (closing !== void 0 && closing[0] === fence[0] && closing.length >= fence.length) fence = void 0;
		return "";
	});
}
function setKey(object, name, value) {
	Object.defineProperty(object, name, {
		value,
		enumerable: true,
		writable: true,
		configurable: true
	});
}
const SLICE_ID = /^(?:\d+[a-z]?|[A-Z][a-z]?)$/;
const BARE_REF = /^([a-z0-9][a-z0-9-]*)\/(\S+)$/;
function namedRef(item) {
	const match = BARE_REF.exec(item);
	return match === null ? void 0 : {
		plan: match[1] ?? "",
		id: match[2] ?? ""
	};
}
function sliceId(heading) {
	const token = /^Slice (\S+)/.exec(heading)?.[1];
	const id = token !== void 0 ? token.replace(/[:.,;—–-]+$/, "") : /^(\d+[a-z]?)\.\s/.exec(heading)?.[1];
	return id !== void 0 && SLICE_ID.test(id) ? id : void 0;
}
function splitList(value) {
	const links = [];
	return value.replace(LINK$1, (link) => {
		links.push(link);
		return `${MASK}${links.length - 1}${MASK}`;
	}).split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((item) => item.replace(new RegExp(`${MASK}(\\d+)${MASK}`, "g"), (_, n) => links[Number(n)] ?? "").trim()).filter((item) => item !== "");
}
function stateOf(text) {
	if (text.startsWith("authorized on ")) return {
		state: "authorized",
		authorizedOn: text.slice(14),
		prs: []
	};
	if (text.startsWith("merged in ")) return {
		state: "merged",
		authorizedOn: null,
		prs: Array.from(text.matchAll(/#(\d+)/g), (match) => Number(match[1]))
	};
	if (text === "in progress" || text === "not kept") return {
		state: text,
		authorizedOn: null,
		prs: []
	};
	return {
		state: "proposed",
		authorizedOn: null,
		prs: []
	};
}
function parseSliceStatus(block, options) {
	const fieldNames = allFieldNames(options);
	const names = joinNames(fieldNames);
	const items = [];
	for (const line of block) {
		const field = FIELD.exec(line);
		if (field !== null) items.push({
			name: field[1] ?? "",
			value: (field[2] ?? "").trim()
		});
		else if (/^\s+\S/.test(line) && items.length > 0) {
			const last = items[items.length - 1];
			if (last !== void 0) last.value = `${last.value} ${line.trim()}`.trim();
		} else if (line.startsWith("- ")) return {
			ok: false,
			reason: `"${line.trim()}" is not a field; fields are ${names}, written as - **Name:** value`
		};
		else return {
			ok: false,
			reason: `"${line.trim()}" directly follows the field list; leave a blank line after the list`
		};
	}
	const status = items[0];
	if (status === void 0 || status.name !== "Status") return {
		ok: false,
		reason: "Status must be the first item"
	};
	let info;
	if (STATE.test(status.value)) info = stateOf(status.value);
	else if (status.value.startsWith("superseded by ")) {
		if (status.value.slice(14).trim() === "") return {
			ok: false,
			reason: "superseded by names nothing"
		};
		info = {
			state: "superseded",
			authorizedOn: null,
			prs: []
		};
	} else if (status.value.startsWith("merged")) return {
		ok: false,
		reason: "a merged slice must name its PR, as merged in #N, with no trailing period"
	};
	else return {
		ok: false,
		reason: "the state is not one of the allowed states, or has a trailing period"
	};
	const seen = /* @__PURE__ */ new Set();
	let dependsOn = [];
	let gates = null;
	let merge = null;
	const fields = {};
	for (const { name, value } of items.slice(1)) {
		if (!fieldNames.slice(1).includes(name)) return {
			ok: false,
			reason: `${name} is not a field; fields are ${names}`
		};
		if (seen.has(name)) return {
			ok: false,
			reason: `${name} is given more than once`
		};
		seen.add(name);
		if (value === "") return {
			ok: false,
			reason: `${name} is empty`
		};
		if (name === "Depends on") dependsOn = splitList(value);
		else if (name === "Gates") gates = value;
		else if (name === "Merge") {
			if (!MERGE_POLICIES.has(value)) return {
				ok: false,
				reason: `Merge must be "on green" or "after testing", not "${value}"`
			};
			merge = value;
		} else {
			const items = splitList(value);
			const pattern = Object.hasOwn(options?.fields ?? {}, name) ? options.fields[name]?.pattern : void 0;
			const bad = pattern === void 0 ? [] : items.filter((item) => !pattern.test(item));
			if (bad.length > 0) return {
				ok: false,
				reason: `${name} items must match ${pattern}, not ${bad.join(", ")}`
			};
			setKey(fields, name, items);
		}
	}
	return {
		ok: true,
		...info,
		dependsOn,
		gates,
		fields,
		merge
	};
}
function dependencyProblems(path, slice, ids, planNames) {
	const found = [];
	const where = `${path}:${slice.line}: Slice "${slice.id}"`;
	for (const item of slice.dependsOn) {
		const id = namedSlice(item);
		if (id !== void 0) {
			if (!ids.has(id)) found.push(`${where} depends on Slice ${id}, which is not a slice of this plan.`);
			continue;
		}
		for (const link of item.matchAll(LINK$1)) {
			const file = (link[1] ?? "").split("#")[0]?.replace(/^\.\//, "") ?? "";
			if (file === "" || file.includes("://")) continue;
			if (!planNames.has(file)) found.push(`${where} depends on ${file}, which is not a file in docs/plans/.`);
		}
	}
	return found;
}
function tableProblems(path, lines) {
	const found = [];
	lines.forEach((line, index) => {
		const next = lines[index + 1] ?? "";
		if (!line.trimStart().startsWith("|") || !/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(next)) return;
		if (line.split("|").map((cell) => cell.trim().toLowerCase()).includes("status")) found.push(`${path}:${index + 1}: Plans no longer carry slice tables. Remove this Status table; status lives in each slice's Status item.`);
	});
	return found;
}
function inspectPlan(path, text, planNames, options) {
	const expected = expectedFormat(options);
	const lines = withoutFences(text.split(/\r?\n/));
	const problems = [];
	const h1 = lines.findIndex((line) => line.startsWith("# "));
	const header = lines.slice(h1 + 1, h1 + 11);
	const statusLine = h1 < 0 ? void 0 : header.find((line) => line.startsWith("**Status:**"));
	const planState = statusLine === void 0 ? void 0 : PLAN_STATUS.exec(statusLine.trimEnd())?.[1];
	if (statusLine === void 0 || planState === void 0) {
		const old = h1 < 0 ? void 0 : header.find((line) => line.startsWith("Status:"));
		const shown = statusLine ?? old;
		const at = shown === void 0 ? Math.max(h1, 0) : h1 + 1 + header.indexOf(shown);
		const lead = old !== void 0 && statusLine === void 0 ? "The plan uses the old Status line." : "The plan needs a status line within 10 lines of its heading.";
		problems.push(`${path}:${at + 1}: ${lead} ${PLAN_EXPECTED} Put any explanation in its own paragraph after a blank line.`);
	}
	const slices = [];
	const model = [];
	const anchors = /* @__PURE__ */ new Map();
	const idLines = /* @__PURE__ */ new Map();
	const planName = path.replace(/^.*\//, "");
	lines.forEach((line, index) => {
		const heading = /^#{2,3}\s+(.+?)\s*$/.exec(line)?.[1];
		if (heading === void 0) return;
		const start = lines.findIndex((candidate, at) => at > index && candidate.trim() !== "");
		const first = lines[start];
		const named = /^Slice \S+/.test(heading) || /^\d+[a-z]?\.\s/.test(heading);
		if (first?.startsWith("Status:") === true) {
			const oldId = sliceId(heading) ?? heading;
			slices.push({
				id: oldId,
				line: start + 1,
				dependsOn: []
			});
			problems.push(`${path}:${start + 1}: Slice "${oldId}" uses the old Status line. ${expected}`);
			return;
		}
		if (first?.startsWith("- **Status:**") !== true) {
			if (named) problems.push(`${path}:${index + 1}: Slice "${sliceId(heading) ?? heading}" has no field list with a Status item directly under its heading. ${expected}`);
			return;
		}
		const id = sliceId(heading);
		if (id === void 0) {
			problems.push(`${path}:${start + 1}: Slice "${heading}" needs an id: start its heading with "Slice <n>" (or "<n>."), using the next unused number or a letter suffix such as 3a. Slices are never renumbered.`);
			return;
		}
		const earlier = idLines.get(id);
		if (earlier !== void 0) problems.push(`${path}:${start + 1}: Slice id "${id}" is already used by the slice at line ${earlier}. Slice ids must be unique within a plan; use the next unused number or a letter suffix such as 3a.`);
		else idLines.set(id, start + 1);
		let end = start;
		while (end < lines.length && (lines[end] ?? "").trim() !== "" && !/^#{1,6}\s/.test(lines[end] ?? "")) end += 1;
		const block = lines.slice(start, end).map((row) => row.trimEnd());
		const after = lines.slice(end).find((candidate) => candidate.trim() !== "");
		const parsed = after !== void 0 && LIST_ITEM.test(after) && (lines[end] ?? "").trim() === "" ? {
			ok: false,
			reason: "a list follows the field list, and Markdown would render them as one list; add a lead-in sentence or prose between them"
		} : parseSliceStatus(block, options);
		if (parsed.ok) {
			slices.push({
				id,
				line: start + 1,
				dependsOn: parsed.dependsOn
			});
			const base = headingAnchor(heading);
			const seen = anchors.get(base) ?? 0;
			anchors.set(base, seen + 1);
			model.push({
				id,
				ref: `${planName.replace(/\.md$/, "")}/${id}`,
				heading,
				anchor: seen === 0 ? base : `${base}-${seen}`,
				line: start + 1,
				state: parsed.state,
				authorizedOn: parsed.authorizedOn,
				prs: parsed.prs,
				dependsOn: parsed.dependsOn,
				gates: parsed.gates,
				fields: parsed.fields,
				merge: parsed.merge
			});
		} else {
			slices.push({
				id,
				line: start + 1,
				dependsOn: []
			});
			problems.push(`${path}:${start + 1}: Slice "${id}" has a malformed field list: ${parsed.reason}. ${expected}`);
		}
	});
	const ids = new Set(slices.map((slice) => slice.id));
	for (const slice of slices) problems.push(...dependencyProblems(path, slice, ids, planNames));
	problems.push(...tableProblems(path, lines));
	return {
		problems,
		slices: slices.length,
		info: {
			name: planName,
			state: planState ?? null,
			slices: model
		}
	};
}
function parsePlans(plans, options) {
	const names = new Set(plans.map((plan) => plan.name));
	return plans.map((plan) => inspectPlan(`docs/plans/${plan.name}`, plan.text, names, options).info);
}
const FIELDS_EXPECTED = "Expected a level-two heading ## Slice fields, then one list item per field: - **Name**, or - **Name:** `pattern` when every item of the field must match a regular expression.";
function codeSpan(value) {
	const ticks = /^`+/.exec(value)?.[0];
	if (ticks === void 0 || value.length <= ticks.length * 2 || !value.endsWith(ticks)) return void 0;
	const inner = value.slice(ticks.length, -ticks.length);
	if (inner.startsWith("`") || inner.endsWith("`")) return void 0;
	if ((inner.match(/`+/g) ?? []).some((run) => run.length === ticks.length)) return void 0;
	return inner.trim() !== "" && inner.startsWith(" ") && inner.endsWith(" ") ? inner.slice(1, -1) : inner;
}
function declaredField(line) {
	const item = /^- \*\*([^*]*)\*\*(.*)$/.exec(line);
	if (item === null) return { reason: `"${line.trim()}" does not declare a field.` };
	const colon = (item[1] ?? "").endsWith(":");
	const name = colon ? (item[1] ?? "").slice(0, -1) : item[1] ?? "";
	const rest = (item[2] ?? "").trim();
	if (name === "" || name !== name.trim() || name.includes(":")) return { reason: `"${name}" is not a usable field name; a name cannot be empty, start or end with a space, or hold * or :.` };
	if (name === "Status" || BASE_FIELDS.includes(name)) return { reason: `${name} is already a built-in field (${["Status", ...BASE_FIELDS].join(", ")}); declare only extra fields.` };
	if (!colon) {
		if (rest === "") return {
			name,
			field: {}
		};
		return {
			name,
			field: {},
			reason: `${name} is followed by text; a pattern goes after a colon inside the bold name, as - **${name}:** \`pattern\`.`
		};
	}
	if (rest === "") return {
		name,
		field: {},
		reason: `${name} has a colon but no pattern; write - **${name}** for a field without one.`
	};
	const source = codeSpan(rest);
	if (source === void 0) return {
		name,
		field: {},
		reason: `The pattern of ${name} must be one code span with nothing after it, such as \`^T\\d+$\`.`
	};
	try {
		return {
			name,
			field: { pattern: new RegExp(source) }
		};
	} catch (error) {
		return {
			name,
			field: {},
			reason: `The pattern of ${name} is not a valid regular expression: ${source} (${error.message}).`
		};
	}
}
function sliceFields(indexText, path = "docs/plans.md") {
	const fields = {};
	const problems = [];
	const report = (index, reason) => problems.push(`${path}:${index + 1}: ${reason} ${FIELDS_EXPECTED}`);
	let inside = false;
	let first;
	withoutFences(indexText.split(/\r?\n/)).forEach((raw, index) => {
		const line = raw.trimEnd();
		const heading = /^(#{1,6})\s+(.+)$/.exec(line);
		if (heading !== null) {
			inside = (heading[2] ?? "").toLowerCase() === "slice fields";
			if (!inside) return;
			if (line !== "## Slice fields") report(index, `The heading "${line}" must be written exactly as ## Slice fields.`);
			else if (first !== void 0) report(index, `The Slice fields section is already given at line ${first}; keep one.`);
			else first = index + 1;
			return;
		}
		if (!inside || !/^\s*(?:[-*+]|\d+\.)\s/.test(line)) return;
		const declared = declaredField(line);
		if (declared.reason !== void 0) report(index, declared.reason);
		if (declared.name === void 0) return;
		if (Object.hasOwn(fields, declared.name)) {
			if (declared.reason === void 0) report(index, `${declared.name} is declared more than once; keep one item.`);
			return;
		}
		setKey(fields, declared.name, declared.field);
	});
	return {
		fields,
		problems
	};
}
function indexProblems(path, text, planNames) {
	const rows = /* @__PURE__ */ new Map();
	withoutFences(text.split(/\r?\n/)).forEach((line, index) => {
		if (!line.trimStart().startsWith("|")) return;
		const linked = new Set(Array.from(line.matchAll(/\]\(plans\/([^)#\s]+\.md)(?:#[^)]*)?\)/g), (match) => match[1] ?? ""));
		for (const name of linked) rows.set(name, [...rows.get(name) ?? [], index + 1]);
	});
	const found = [];
	for (const [name, at] of rows) {
		if (!planNames.has(name)) found.push(`${path}:${at[0]}: The row links plans/${name}, which does not exist.`);
		for (const line of at.slice(1)) found.push(`${path}:${line}: plans/${name} appears in more than one row; keep exactly one.`);
	}
	for (const name of [...planNames].sort()) if (!rows.has(name)) found.push(`${path}:1: plans/${name} has no row in the planning index. Add one so agents can find it.`);
	found.push(...sliceFields(text, path).problems);
	return found;
}
function checkPlanDocs(indexText, plans, options) {
	const names = new Set(plans.map((plan) => plan.name));
	const problems = indexProblems("docs/plans.md", indexText, names);
	let slices = 0;
	const inspected = plans.map((plan) => inspectPlan(`docs/plans/${plan.name}`, plan.text, names, options));
	const refs = new Set(inspected.flatMap((result) => result.info.slices.map((slice) => slice.ref)));
	for (const result of inspected) {
		problems.push(...result.problems);
		slices += result.slices;
		for (const slice of result.info.slices) for (const item of slice.dependsOn) {
			const ref = namedRef(item);
			if (ref !== void 0 && names.has(`${ref.plan}.md`) && !refs.has(item)) problems.push(`docs/plans/${result.info.name}:${slice.line}: Slice "${slice.id}" depends on ${item}, which is not a slice of ${ref.plan}.md.`);
		}
	}
	return {
		problems,
		plans: plans.length,
		slices
	};
}

// ../tools/plans/plan-queries.mjs
const LINK = /\[[^\]]*\]\(([^)]*)\)/;
const USAGE = [
	"Usage:",
	"  upshot plans check",
	"  upshot plans status [plan | plan/id] [--json]",
	"  upshot plans ready [--all] [--json]"
].join("\n");
function dependencyTarget(item, plan, plans) {
	const id = namedSlice(item);
	if (id !== void 0) return plan.slices.find((slice) => slice.id === id);
	const ref = namedRef(item);
	if (ref !== void 0) {
		const owner = plans.find((candidate) => candidate.name === `${ref.plan}.md`);
		if (owner !== void 0) return owner.slices.find((slice) => slice.id === ref.id);
	}
	const target = LINK.exec(item)?.[1];
	if (target === void 0) return void 0;
	const [file = "", anchor] = target.split("#");
	if (anchor === void 0 || anchor === "" || file.includes("://")) return void 0;
	const name = file.replace(/^\.\//, "");
	return (name === "" ? plan : plans.find((candidate) => candidate.name === name))?.slices.find((slice) => slice.anchor === anchor);
}
function rows(plans, dependencyTargets = false) {
	return plans.flatMap((plan) => plan.slices.map((slice) => {
		const dependsOn = slice.dependsOn.map((text) => {
			const target = dependencyTarget(text, plan, plans);
			return {
				text,
				resolved: target?.state === "merged",
				...dependencyTargets ? { target: target?.ref ?? null } : {}
			};
		});
		const reasons = [...slice.gates === null ? [] : [`gates: ${slice.gates}`], ...dependsOn.filter((item) => !item.resolved).map((item) => `waits on: ${item.text}`)];
		return {
			plan: plan.name,
			slice,
			dependsOn,
			ready: slice.state === "authorized" && reasons.length === 0,
			reasons
		};
	}));
}
function statusSlices(plans, plan, { dependencyTargets = false } = {}) {
	if (plan === void 0) return rows(plans, dependencyTargets);
	if (plan.includes("/")) {
		const found = rows(plans, dependencyTargets).filter((row) => row.slice.ref === plan);
		return found.length === 0 ? void 0 : found;
	}
	const name = plan.endsWith(".md") ? plan : `${plan}.md`;
	return plans.some((candidate) => candidate.name === name) ? rows(plans, dependencyTargets).filter((row) => row.plan === name) : void 0;
}

// ../tools/plans/cli.mjs
function loadPlans(root) {
	const dir = join(root, "docs", "plans");
	const index = join(root, "docs", "plans.md");
	if (!existsSync(dir) || !existsSync(index)) return { error: "No plans found: expected docs/plans.md and a docs/plans/ folder under the current directory. Run this from the repository root." };
	const names = readdirSync(dir).filter((name) => name.endsWith(".md")).sort();
	return {
		indexText: readFileSync(index, "utf8"),
		plans: names.map((name) => ({
			name,
			text: readFileSync(join(dir, name), "utf8")
		}))
	};
}

// ../tools/dashboard/plan-source.mjs
const DEFAULT_BRANCH_NAMES = /* @__PURE__ */ new Set(["main", "master"]);
const MAX_GIT_BUFFER = 33554432;
const COMMIT_OID = /^[0-9a-f]{40,64}$/;
const REGULAR_BLOB_MODES$1 = /* @__PURE__ */ new Set(["100644", "100755"]);
const DISALLOWED_MODES = /* @__PURE__ */ new Set(["120000", "160000"]);
const BASE_GIT_ARGS = [
	"--no-optional-locks",
	"-c",
	"core.fsmonitor=false",
	"-c",
	"protocol.allow=never",
	"-c",
	"core.pager=cat"
];
const isLocalPath = (value) => typeof value === "string" && value.length > 0 && isAbsolute(value) && !/^[\\/]{2}/.test(value);
function sanitizedGitEnv() {
	const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
	env.GIT_NO_LAZY_FETCH = "1";
	env.GIT_OPTIONAL_LOCKS = "0";
	env.GIT_TERMINAL_PROMPT = "0";
	return env;
}
function runGitText(root, args, extraConfigArgs = [], options = {}) {
	const execOptions = {
		env: sanitizedGitEnv(),
		encoding: "utf8",
		stdio: [
			"ignore",
			"pipe",
			"ignore"
		],
		windowsHide: true,
		maxBuffer: options.maxBuffer ?? MAX_GIT_BUFFER
	};
	if (Number.isFinite(options.timeout) && options.timeout > 0) execOptions.timeout = options.timeout;
	return execFileSync("git", [
		...BASE_GIT_ARGS,
		...extraConfigArgs,
		"-C",
		root,
		...args
	], execOptions);
}
function runGitBuffer(root, args, input, extraConfigArgs = [], options = {}) {
	const execOptions = {
		env: sanitizedGitEnv(),
		input,
		stdio: [
			input === void 0 ? "ignore" : "pipe",
			"pipe",
			"ignore"
		],
		windowsHide: true,
		maxBuffer: options.maxBuffer ?? MAX_GIT_BUFFER
	};
	if (Number.isFinite(options.timeout) && options.timeout > 0) execOptions.timeout = options.timeout;
	return execFileSync("git", [
		...BASE_GIT_ARGS,
		...extraConfigArgs,
		"-C",
		root,
		...args
	], execOptions);
}
function isValidRemoteRef(ref) {
	if (typeof ref !== "string" || !ref.startsWith("refs/remotes/")) return false;
	if (ref.includes("..") || ref.includes("@{") || /[\s\x00-\x1f\x7f-\x9f~^:?*[\\]/.test(ref)) return false;
	const rest = ref.slice(13);
	if (!rest || rest.startsWith("/") || rest.endsWith("/") || rest.includes("//")) return false;
	const parts = rest.split("/");
	if (parts.length < 2) return false;
	return !parts.some((part) => !part || part === "." || part.startsWith(".") || part.endsWith(".") || part.endsWith(".lock"));
}
function shortRemoteRef(ref) {
	return ref.slice(13);
}
function remoteBranchName(ref) {
	const rest = shortRemoteRef(ref);
	const slash = rest.indexOf("/");
	return slash > 0 ? rest.slice(slash + 1) : "";
}
function resolveCommit(root, rev, options = {}) {
	try {
		const oid = runGitText(root, [
			"rev-parse",
			"--verify",
			"--quiet",
			`${rev}^{commit}`
		], [], options).replace(/\r?\n$/, "");
		return COMMIT_OID.test(oid) ? oid : null;
	} catch {
		return null;
	}
}
function resolveRemoteCommit(root, ref, options = {}) {
	if (!isValidRemoteRef(ref)) return null;
	return resolveCommit(root, ref, options);
}
function revListCounts(root, left, right, options = {}) {
	try {
		const out = runGitText(root, [
			"rev-list",
			"--left-right",
			"--count",
			`${left}...${right}`
		], [], options).trim();
		const match = /^(\d+)\s+(\d+)$/.exec(out);
		if (!match) return null;
		const leftCount = Number(match[1]);
		const rightCount = Number(match[2]);
		if (!Number.isSafeInteger(leftCount) || !Number.isSafeInteger(rightCount)) return null;
		return {
			left: leftCount,
			right: rightCount
		};
	} catch {
		return null;
	}
}
function inspectLocalGitRoot(root, options = {}) {
	if (!isLocalPath(root)) return null;
	try {
		if (canonicalPath(root) !== root) return null;
		const rootStat = lstatSync(root, { throwIfNoEntry: false });
		if (!rootStat || !rootStat.isDirectory()) return null;
		if (!lstatSync(join(root, ".git"), { throwIfNoEntry: false })) return null;
		const lines = runGitText(root, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel",
			"--git-dir",
			"--git-common-dir",
			"--revs-only",
			"HEAD^{commit}"
		], [], options).trimEnd().split(/\r?\n/);
		if (lines.length !== 3 && lines.length !== 4) return null;
		const [rawTop, rawGitDir, rawCommonDir, rawHead] = lines;
		if (!isLocalPath(rawTop) || !isLocalPath(rawGitDir) || !isLocalPath(rawCommonDir)) return null;
		const top = canonicalPath(rawTop);
		const gitDir = canonicalPath(rawGitDir);
		const commonDir = canonicalPath(rawCommonDir);
		if (!isLocalPath(top) || !isLocalPath(gitDir) || !isLocalPath(commonDir) || top !== root) return null;
		return {
			top,
			gitDir,
			commonDir,
			headOid: rawHead && COMMIT_OID.test(rawHead) ? rawHead : null
		};
	} catch {
		return null;
	}
}
function verifyRootAndHead(root) {
	return inspectLocalGitRoot(root)?.headOid ?? null;
}
function readOptionalGitLine(root, args, options = {}) {
	try {
		return runGitText(root, args, [], options).replace(/\r?\n$/, "");
	} catch {
		return "";
	}
}
function resolveDefaultRef(root, headOid, options = {}) {
	const originHeadRaw = readOptionalGitLine(root, [
		"symbolic-ref",
		"--quiet",
		"refs/remotes/origin/HEAD"
	], options);
	const originHeadOid = resolveRemoteCommit(root, originHeadRaw, options);
	const validOriginHead = originHeadOid ? originHeadRaw : null;
	const currentBranch = readOptionalGitLine(root, [
		"symbolic-ref",
		"--quiet",
		"--short",
		"HEAD"
	], options);
	if (!validOriginHead && !DEFAULT_BRANCH_NAMES.has(currentBranch)) return null;
	const upstreamRaw = currentBranch ? readOptionalGitLine(root, [
		"rev-parse",
		"--symbolic-full-name",
		"@{u}"
	], options) : "";
	const upstreamOid = resolveRemoteCommit(root, upstreamRaw, options);
	const validUpstream = upstreamOid ? upstreamRaw : null;
	let defaultRef = null;
	let defaultOid = null;
	if (validOriginHead) {
		defaultRef = validOriginHead;
		defaultOid = originHeadOid;
		const expectedOriginRef = DEFAULT_BRANCH_NAMES.has(currentBranch) ? `refs/remotes/origin/${currentBranch}` : null;
		if (expectedOriginRef && validUpstream === expectedOriginRef && validUpstream !== validOriginHead) {
			const vsUpstream = revListCounts(root, headOid, upstreamOid, options);
			const vsOriginHead = revListCounts(root, headOid, originHeadOid, options);
			const originHeadBranch = remoteBranchName(validOriginHead);
			const originVsUpstream = DEFAULT_BRANCH_NAMES.has(originHeadBranch) ? revListCounts(root, originHeadOid, upstreamOid, options) : null;
			const headCleanlyOnUpstream = vsUpstream !== null && vsUpstream.left === 0 && vsOriginHead !== null && vsOriginHead.right === 0;
			const originHeadIsOlderRenamed = originHeadBranch !== currentBranch && originVsUpstream !== null && originVsUpstream.left === 0 && originVsUpstream.right >= 0;
			if (headCleanlyOnUpstream || originHeadIsOlderRenamed) {
				defaultRef = validUpstream;
				defaultOid = upstreamOid;
			}
		}
	} else if (DEFAULT_BRANCH_NAMES.has(currentBranch)) {
		const expectedOriginRef = `refs/remotes/origin/${currentBranch}`;
		if (validUpstream === expectedOriginRef) {
			defaultRef = validUpstream;
			defaultOid = upstreamOid;
		} else {
			const fallbackOid = resolveRemoteCommit(root, expectedOriginRef, options);
			if (fallbackOid) {
				defaultRef = expectedOriginRef;
				defaultOid = fallbackOid;
			}
		}
	}
	if (!defaultRef || !defaultOid) return null;
	const defaultBranchName = remoteBranchName(defaultRef);
	const onDefaultBranch = currentBranch !== "" && currentBranch === defaultBranchName;
	return {
		headOid,
		defaultRef,
		defaultOid,
		shortRef: shortRemoteRef(defaultRef),
		onDefaultBranch
	};
}
function resolveDisabledFilterConfigArgs(root, options = {}) {
	let raw;
	try {
		raw = runGitText(root, [
			"config",
			"--name-only",
			"--get-regexp",
			"^filter\\..*\\.(clean|process|smudge|required)$"
		], [], options);
	} catch (error) {
		if (error && error.status === 1 && !error.signal && !error.code) return {
			ok: true,
			args: []
		};
		return {
			ok: false,
			args: []
		};
	}
	const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
	const keys = [];
	const seen = /* @__PURE__ */ new Set();
	for (const line of lines) {
		if (!/^filter\..+\.(?:clean|process|smudge|required)$/i.test(line)) continue;
		if (line.includes("=")) return {
			ok: false,
			args: []
		};
		if (!seen.has(line)) {
			seen.add(line);
			keys.push(line);
		}
	}
	const args = [];
	for (const key of keys) args.push("-c", key.toLowerCase().endsWith(".required") ? `${key}=false` : `${key}=`);
	return {
		ok: true,
		args
	};
}
function isPlansTreeClean(root) {
	try {
		const filters = resolveDisabledFilterConfigArgs(root);
		if (!filters.ok) return false;
		if (runGitText(root, [
			"status",
			"--porcelain",
			"--untracked-files=all",
			"--ignored=matching",
			"--",
			"docs/plans.md",
			"docs/plans"
		], [
			"-c",
			"diff.external=",
			...filters.args
		]).length > 0) return false;
		if (runGitText(root, [
			"ls-files",
			"-v",
			"--",
			"docs/plans.md",
			"docs/plans"
		]).split(/\r?\n/).some((line) => /^[Ssh]\s/.test(line))) return false;
		return true;
	} catch {
		return false;
	}
}
function parseLsTree(buffer) {
	const text = buffer.toString("utf8");
	if (!text) return [];
	const trimmed = text.endsWith("\0") ? text.slice(0, -1) : text;
	if (!trimmed) return [];
	const entries = [];
	for (const record of trimmed.split("\0")) {
		if (!record) continue;
		const tab = record.indexOf("	");
		if (tab < 0) return null;
		const meta = record.slice(0, tab);
		const path = record.slice(tab + 1);
		const match = /^([0-7]{6}) (blob|tree|commit) ([0-9a-f]{40,64})$/.exec(meta);
		if (!match || !path) return null;
		entries.push({
			mode: match[1],
			type: match[2],
			oid: match[3],
			path
		});
	}
	return entries;
}
function inspectPathEntry(root, commitOid, targetPath) {
	const entries = parseLsTree(runGitBuffer(root, [
		"ls-tree",
		"-z",
		commitOid,
		"--",
		targetPath
	]));
	if (entries === null) return { error: true };
	return {
		error: false,
		entry: entries.find((entry) => entry.path === targetPath) ?? null
	};
}
function readBlobs(root, uniqueOids) {
	if (uniqueOids.length === 0) return /* @__PURE__ */ new Map();
	const buf = runGitBuffer(root, ["cat-file", "--batch"], Buffer.from(uniqueOids.join("\n") + "\n", "utf8"));
	const blobs = /* @__PURE__ */ new Map();
	let offset = 0;
	for (const expectedOid of uniqueOids) {
		const nl = buf.indexOf(10, offset);
		if (nl < 0) return null;
		const header = buf.subarray(offset, nl).toString("utf8");
		const match = /^([0-9a-f]{40,64}) blob (\d+)$/.exec(header);
		if (!match || match[1] !== expectedOid) return null;
		const size = Number(match[2]);
		if (!Number.isSafeInteger(size) || size < 0) return null;
		const contentStart = nl + 1;
		const contentEnd = contentStart + size;
		if (contentEnd >= buf.length || buf[contentEnd] !== 10) return null;
		blobs.set(expectedOid, buf.subarray(contentStart, contentEnd).toString("utf8"));
		offset = contentEnd + 1;
	}
	if (offset !== buf.length) return null;
	return blobs;
}
function readRemoteRefPlans(root, commitOid) {
	let entries;
	try {
		entries = parseLsTree(runGitBuffer(root, [
			"ls-tree",
			"-z",
			commitOid,
			"--",
			"docs/plans.md",
			"docs/plans/"
		]));
	} catch {
		return { status: "error" };
	}
	if (entries === null) return { status: "error" };
	let indexEntry = null;
	let hasPlansDir = false;
	const planEntries = [];
	for (const item of entries) {
		if (item.path === "docs/plans.md") {
			if (DISALLOWED_MODES.has(item.mode) || item.type !== "blob" || !REGULAR_BLOB_MODES$1.has(item.mode)) return { status: "refused" };
			indexEntry = item;
			continue;
		}
		if (item.path.startsWith("docs/plans/")) {
			hasPlansDir = true;
			const relName = item.path.slice(11);
			if (relName.includes("/") || !relName.endsWith(".md")) continue;
			if (DISALLOWED_MODES.has(item.mode) || item.type !== "blob" || !REGULAR_BLOB_MODES$1.has(item.mode)) return { status: "refused" };
			planEntries.push({
				name: relName,
				oid: item.oid
			});
		}
	}
	if (!indexEntry || !hasPlansDir) {
		try {
			const docsCheck = inspectPathEntry(root, commitOid, "docs");
			if (docsCheck.error) return { status: "error" };
			if (docsCheck.entry && (DISALLOWED_MODES.has(docsCheck.entry.mode) || docsCheck.entry.type !== "tree")) return { status: "refused" };
			const plansDirCheck = inspectPathEntry(root, commitOid, "docs/plans");
			if (plansDirCheck.error) return { status: "error" };
			if (plansDirCheck.entry && (DISALLOWED_MODES.has(plansDirCheck.entry.mode) || plansDirCheck.entry.type !== "tree")) return { status: "refused" };
			if (!hasPlansDir && plansDirCheck.entry?.type === "tree") hasPlansDir = true;
		} catch {
			return { status: "error" };
		}
		if (!indexEntry || !hasPlansDir) return { status: "missing" };
	}
	planEntries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
	const uniqueOids = [.../* @__PURE__ */ new Set([indexEntry.oid, ...planEntries.map((entry) => entry.oid)])];
	let blobs;
	try {
		blobs = readBlobs(root, uniqueOids);
	} catch {
		return { status: "error" };
	}
	if (!blobs) return { status: "error" };
	const indexText = blobs.get(indexEntry.oid);
	if (typeof indexText !== "string") return { status: "error" };
	const plans = [];
	for (const entry of planEntries) {
		const text = blobs.get(entry.oid);
		if (typeof text !== "string") return { status: "error" };
		plans.push({
			name: entry.name,
			text
		});
	}
	return {
		status: "ok",
		loaded: {
			indexText,
			plans
		}
	};
}
function safePlanSource(path) {
	if (!isLocalPath(path) || canonicalPath(path) !== path) return false;
	for (const components of [["docs"], ["docs", "plans"]]) if (!lstatSync(join(path, ...components)).isDirectory()) return false;
	return [join(path, "docs", "plans.md"), ...readdirSync(join(path, "docs", "plans")).filter((name) => name.endsWith(".md")).map((name) => join(path, "docs", "plans", name))].every((file) => {
		const stat = lstatSync(file);
		return stat.isFile() && stat.nlink === 1;
	});
}
function loadWorkingTreePlans(root) {
	try {
		if (!safePlanSource(root)) return null;
		const loaded = loadPlans(root);
		if (loaded.error) return null;
		return loaded;
	} catch {
		return null;
	}
}
function resolveLocalHistoryAnchor(root, headOid) {
	if (readOptionalGitLine(root, [
		"for-each-ref",
		"--count=1",
		"--format=%(refname)",
		"refs/remotes"
	]).length > 0) return null;
	const currentBranch = readOptionalGitLine(root, [
		"symbolic-ref",
		"--quiet",
		"--short",
		"HEAD"
	]);
	if (!DEFAULT_BRANCH_NAMES.has(currentBranch)) return null;
	if (!isPlansTreeClean(root)) return null;
	return {
		commitOid: headOid,
		source: currentBranch
	};
}
function loadProjectPlans(root, { gitRoot } = {}) {
	if (!isLocalPath(root)) return {
		loaded: null,
		sources: {},
		historyAnchor: null
	};
	try {
		if (canonicalPath(root) !== root) return {
			loaded: null,
			sources: {},
			historyAnchor: null
		};
	} catch {
		return {
			loaded: null,
			sources: {},
			historyAnchor: null
		};
	}
	const headOid = gitRoot !== void 0 ? gitRoot && gitRoot.top === root ? gitRoot.headOid : null : verifyRootAndHead(root);
	if (!headOid) return {
		loaded: loadWorkingTreePlans(root),
		sources: {},
		historyAnchor: null
	};
	const resolved = resolveDefaultRef(root, headOid);
	if (!resolved) return {
		loaded: loadWorkingTreePlans(root),
		sources: {},
		historyAnchor: resolveLocalHistoryAnchor(root, headOid)
	};
	const remoteHistoryAnchor = {
		commitOid: resolved.defaultOid,
		source: resolved.shortRef
	};
	const counts = revListCounts(root, resolved.headOid, resolved.defaultOid);
	if (!counts || counts.right === 0) return {
		loaded: loadWorkingTreePlans(root),
		sources: {},
		historyAnchor: remoteHistoryAnchor
	};
	const ahead = counts.left;
	const behind = counts.right;
	if (!resolved.onDefaultBranch || ahead > 0 || !isPlansTreeClean(root)) return {
		loaded: loadWorkingTreePlans(root),
		sources: {
			plansCheckoutBehind: behind,
			plansBehindRef: resolved.shortRef
		},
		historyAnchor: remoteHistoryAnchor
	};
	const remote = readRemoteRefPlans(root, resolved.defaultOid);
	if (remote.status === "ok") return {
		loaded: remote.loaded,
		sources: {
			plansRef: resolved.shortRef,
			plansCheckoutBehind: behind
		},
		historyAnchor: remoteHistoryAnchor
	};
	if (remote.status === "refused") return {
		loaded: null,
		sources: {},
		historyAnchor: null
	};
	if (remote.status === "missing") return {
		loaded: null,
		sources: {
			plansRef: resolved.shortRef,
			plansCheckoutBehind: behind
		},
		historyAnchor: remoteHistoryAnchor
	};
	return {
		loaded: loadWorkingTreePlans(root),
		sources: {
			plansCheckoutBehind: behind,
			plansBehindRef: resolved.shortRef
		},
		historyAnchor: remoteHistoryAnchor
	};
}

// ../tools/dashboard/plan-history.mjs
const MAX_HISTORY_CACHE = 32;
const MAX_HISTORY_COMMITS = 500;
const MAX_HISTORY_BLOBS = 2e3;
const MAX_BLOB_BYTES = 1048576;
const MAX_TOTAL_BLOB_BYTES = 16777216;
const HISTORY_TIMEOUT_MS = 3e3;
const HISTORY_MAX_BUFFER = 16777216;
const REGULAR_BLOB_MODES = /* @__PURE__ */ new Set(["100644", "100755"]);
const ZERO_MODE = "000000";
const ZERO_OID$1 = /^0{40,64}$/;
const RAW_ENTRY_PATTERN = /^:([0-7]{6}) ([0-7]{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) ([A-Z])(\d*)$/;
const MONTH_INDEX = {
	Jan: 0,
	Feb: 1,
	Mar: 2,
	Apr: 3,
	May: 4,
	Jun: 5,
	Jul: 6,
	Aug: 7,
	Sep: 8,
	Oct: 9,
	Nov: 10,
	Dec: 11
};
const historyCache = /* @__PURE__ */ new Map();
const historyCacheStats = {
	hits: 0,
	misses: 0
};
function emptyPlanHistory() {
	return { plans: /* @__PURE__ */ new Map() };
}
function prSetKey(prs) {
	if (!Array.isArray(prs) || prs.length === 0) return "";
	return [...new Set(prs.filter((n) => Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b).join(",");
}
function parseAuthorizedOnUtc(value) {
	if (typeof value !== "string") return null;
	const match = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/.exec(value.trim());
	if (!match) return null;
	const month = MONTH_INDEX[match[1]];
	const day = Number(match[2]);
	const year = Number(match[3]);
	if (!Number.isInteger(day) || day < 1 || day > 31 || !Number.isInteger(year)) return null;
	const date = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) return null;
	return date.toISOString();
}
function normalizeCommitTimestamp(raw) {
	if (typeof raw !== "string" || !raw.trim()) return null;
	const ms = Date.parse(raw.trim());
	if (!Number.isFinite(ms) || Math.abs(ms) > 864e13) return null;
	return new Date(ms).toISOString();
}
function latestIso$1(values) {
	let bestMs = -1e400;
	let bestIso = null;
	for (const value of values) {
		if (typeof value !== "string" || !value) continue;
		const ms = Date.parse(value);
		if (!Number.isFinite(ms)) continue;
		if (ms > bestMs) {
			bestMs = ms;
			bestIso = new Date(ms).toISOString();
		}
	}
	return bestIso;
}
function extractH1Title(text) {
	if (typeof text !== "string" || !text) return "";
	for (const line of text.split(/\r?\n/)) if (line.startsWith("# ")) return line.slice(2).trim();
	return "";
}
function topLevelPlanName(path) {
	if (typeof path !== "string" || !path.startsWith("docs/plans/")) return null;
	const rel = path.slice(11);
	if (!rel || rel.includes("/") || !rel.endsWith(".md")) return null;
	return rel;
}
function parseGitLogRawZ(buffer) {
	const text = Buffer.isBuffer(buffer) ? buffer.toString("utf8") : String(buffer ?? "");
	if (!text) return [];
	const tokens = text.split("\0");
	const commits = [];
	let current = null;
	for (let i = 0; i < tokens.length; i += 1) {
		const raw = tokens[i];
		if (!raw) continue;
		const trimmed = raw.replace(/^[\r\n]+/, "");
		if (!trimmed) continue;
		if (trimmed.startsWith("")) {
			const parts = trimmed.slice(1).split("");
			const oid = parts[0] ?? "";
			const timestamp = normalizeCommitTimestamp(parts[1] ?? "");
			if (COMMIT_OID.test(oid) && timestamp !== null) {
				current = {
					oid,
					timestamp,
					entries: []
				};
				commits.push(current);
			} else current = null;
			continue;
		}
		if (trimmed.startsWith(":") && current) {
			const match = RAW_ENTRY_PATTERN.exec(trimmed);
			if (!match) continue;
			const oldMode = match[1];
			const newMode = match[2];
			const oldOid = match[3];
			const newOid = match[4];
			const status = match[5];
			const pathToken = tokens[i + 1];
			if (pathToken === void 0) break;
			i += 1;
			let targetPath = pathToken;
			if (status === "R" || status === "C") {
				const destToken = tokens[i + 1];
				if (destToken === void 0) break;
				i += 1;
				targetPath = destToken;
			}
			const planName = topLevelPlanName(targetPath);
			if (!planName) continue;
			current.entries.push({
				planName,
				status,
				oldMode,
				newMode,
				oldOid,
				newOid
			});
		}
	}
	return commits;
}
function readRegularBlobs(root, uniqueOids, extraConfigArgs, gitOptions, runBufferImpl) {
	if (uniqueOids.length === 0) return /* @__PURE__ */ new Map();
	const buf = runBufferImpl(root, ["cat-file", "--batch"], Buffer.from(uniqueOids.join("\n") + "\n", "utf8"), extraConfigArgs, gitOptions);
	const blobs = /* @__PURE__ */ new Map();
	let offset = 0;
	let totalBytes = 0;
	for (const expectedOid of uniqueOids) {
		const nl = buf.indexOf(10, offset);
		if (nl < 0) return null;
		const header = buf.subarray(offset, nl).toString("utf8");
		if (header === `${expectedOid} missing` || header === `${expectedOid} ambiguous`) {
			offset = nl + 1;
			continue;
		}
		const match = /^([0-9a-f]{40,64}) (blob|tree|commit|tag) (\d+)$/.exec(header);
		if (!match || match[1] !== expectedOid) return null;
		const size = Number(match[3]);
		if (!Number.isSafeInteger(size) || size < 0) return null;
		const contentStart = nl + 1;
		const contentEnd = contentStart + size;
		if (contentEnd >= buf.length || buf[contentEnd] !== 10) return null;
		if (match[2] === "blob" && size <= 1048576 && totalBytes + size <= 16777216) {
			totalBytes += size;
			blobs.set(expectedOid, buf.subarray(contentStart, contentEnd).toString("utf8"));
		}
		offset = contentEnd + 1;
	}
	if (offset !== buf.length) return null;
	return blobs;
}
function normalizeDeclaredFields(fields) {
	if (!fields || typeof fields !== "object" || Array.isArray(fields)) return {
		parseOptions: void 0,
		key: ""
	};
	const names = Object.keys(fields).sort();
	if (names.length === 0) return {
		parseOptions: void 0,
		key: ""
	};
	const relaxed = Object.create(null);
	for (const name of names) relaxed[name] = {};
	return {
		parseOptions: { fields: relaxed },
		key: JSON.stringify(names)
	};
}
function getOrCreatePlanRecord(plansMap, planName) {
	let rec = plansMap.get(planName);
	if (!rec) {
		rec = {
			createdAt: null,
			completedAt: null,
			anchorState: null,
			anchorAllMergedAt: null,
			slices: /* @__PURE__ */ new Map()
		};
		plansMap.set(planName, rec);
	}
	return rec;
}
function getOrCreateSliceRecord(planRec, sliceId) {
	let rec = planRec.slices.get(sliceId);
	if (!rec) {
		rec = {
			authorizedAt: null,
			startedAt: null,
			mergedByPrSet: /* @__PURE__ */ new Map()
		};
		planRec.slices.set(sliceId, rec);
	}
	return rec;
}
function indexSlicesById(planInfo) {
	const map = /* @__PURE__ */ new Map();
	if (!planInfo || !Array.isArray(planInfo.slices)) return map;
	for (const slice of planInfo.slices) if (!map.has(slice.id)) map.set(slice.id, slice);
	return map;
}
function invalidateAnchorCompletion(plansMap, planName) {
	const existing = plansMap.get(planName);
	if (!existing) return;
	existing.completedAt = null;
	existing.anchorState = null;
	existing.anchorAllMergedAt = null;
}
function computeAnchorAllMergedAt(afterInfo, afterSlices, planRec) {
	if (!afterInfo || afterInfo.state === "superseded") return null;
	const afterSliceList = [...afterSlices.values()];
	const mergedSlices = afterSliceList.filter((slice) => slice.state === "merged");
	if (mergedSlices.length === 0) return null;
	if (afterSliceList.filter((slice) => slice.state !== "not kept" && slice.state !== "superseded").length !== mergedSlices.length) return null;
	const mergedTimes = [];
	for (const slice of mergedSlices) {
		const key = prSetKey(Array.isArray(slice.prs) ? slice.prs.filter((n) => Number.isSafeInteger(n) && n > 0) : []);
		const mergedAt = key ? planRec.slices.get(slice.id)?.mergedByPrSet?.get(key) ?? null : null;
		if (!mergedAt) return null;
		mergedTimes.push(mergedAt);
	}
	return latestIso$1(mergedTimes);
}
function slicesOverlapForRename(beforeSlice, afterSlice) {
	if (beforeSlice.heading === afterSlice.heading) return true;
	if (beforeSlice.state === "merged" && afterSlice.state === "merged" && Array.isArray(beforeSlice.prs) && Array.isArray(afterSlice.prs)) {
		const beforePrs = new Set(beforeSlice.prs.filter((n) => Number.isSafeInteger(n) && n > 0));
		if (beforePrs.size > 0 && afterSlice.prs.some((n) => beforePrs.has(n))) return true;
	}
	return false;
}
function findRenamedSource(addEntry, afterInfo, deletedInCommit, blobs) {
	for (const candidate of deletedInCommit) {
		if (candidate.matched) continue;
		if (candidate.entry.oldOid === addEntry.newOid) {
			candidate.matched = true;
			return candidate;
		}
	}
	const afterSlices = indexSlicesById(afterInfo);
	const afterTitle = extractH1Title(blobs.get(addEntry.newOid));
	let best = null;
	let bestScore = -1;
	let bestTitleMatch = false;
	for (const candidate of deletedInCommit) {
		if (candidate.matched || !candidate.beforeInfo) continue;
		const beforeSlices = indexSlicesById(candidate.beforeInfo);
		const beforeTitle = extractH1Title(blobs.get(candidate.entry.oldOid));
		const sameH1 = Boolean(beforeTitle && afterTitle && beforeTitle === afterTitle);
		let matchedSlices = 0;
		for (const [sliceId, afterSlice] of afterSlices) {
			const beforeSlice = beforeSlices.get(sliceId);
			if (beforeSlice && slicesOverlapForRename(beforeSlice, afterSlice)) matchedSlices += 1;
		}
		const minSlices = Math.min(beforeSlices.size, afterSlices.size);
		if (!(minSlices > 0 ? matchedSlices > 0 && matchedSlices >= Math.ceil(minSlices / 2) : beforeSlices.size === 0 && afterSlices.size === 0 && sameH1)) continue;
		if (matchedSlices > bestScore || matchedSlices === bestScore && sameH1 && !bestTitleMatch) {
			best = candidate;
			bestScore = matchedSlices;
			bestTitleMatch = sameH1;
		}
	}
	if (best) best.matched = true;
	return best;
}
function applyPlanTransition(planRec, beforeInfo, afterInfo, commitTimestamp, isAdded) {
	if (isAdded && planRec.createdAt === null) planRec.createdAt = commitTimestamp;
	if (afterInfo.state === "complete") {
		if (beforeInfo?.state !== "complete") planRec.completedAt = commitTimestamp;
	} else planRec.completedAt = null;
	planRec.anchorState = afterInfo.state ?? null;
	const beforeSlices = indexSlicesById(beforeInfo);
	const afterSlices = indexSlicesById(afterInfo);
	for (const [sliceId, afterSlice] of afterSlices) {
		const beforeSlice = beforeSlices.get(sliceId) ?? null;
		const sliceRec = getOrCreateSliceRecord(planRec, sliceId);
		if (beforeSlice?.state !== "authorized" && afterSlice.state === "authorized") {
			if (sliceRec.authorizedAt === null) sliceRec.authorizedAt = commitTimestamp;
		}
		if (beforeSlice?.state !== "in progress" && afterSlice.state === "in progress") {
			if (sliceRec.startedAt === null) sliceRec.startedAt = commitTimestamp;
		}
		if (afterSlice.state === "merged" && Array.isArray(afterSlice.prs) && afterSlice.prs.length > 0) {
			const afterKey = prSetKey(afterSlice.prs);
			const beforeKey = beforeSlice?.state === "merged" ? prSetKey(beforeSlice.prs) : "";
			if (afterKey && afterKey !== beforeKey) {
				if (beforeSlice !== null || !sliceRec.mergedByPrSet.has(afterKey)) sliceRec.mergedByPrSet.set(afterKey, commitTimestamp);
			}
		}
	}
	planRec.anchorAllMergedAt = computeAnchorAllMergedAt(afterInfo, afterSlices, planRec);
}
function buildHistoryFromCommits(commits, blobs, parseOptions) {
	const plansMap = /* @__PURE__ */ new Map();
	const parsedCache = /* @__PURE__ */ new Map();
	const parseBlob = (planName, oid) => {
		const cacheKey = `${planName}\0${oid}`;
		if (parsedCache.has(cacheKey)) return parsedCache.get(cacheKey);
		const text = blobs.get(oid);
		if (typeof text !== "string") return void 0;
		const [info] = parsePlans([{
			name: planName,
			text
		}], parseOptions);
		parsedCache.set(cacheKey, info ?? null);
		return info ?? null;
	};
	for (let i = commits.length - 1; i >= 0; i -= 1) {
		const commit = commits[i];
		const deleteEntries = [];
		const addEntries = [];
		const otherEntries = [];
		for (const entry of commit.entries) {
			const { status, oldMode, newMode, newOid } = entry;
			if (status === "D") deleteEntries.push(entry);
			else if (status === "A" && oldMode === ZERO_MODE && REGULAR_BLOB_MODES.has(newMode) && COMMIT_OID.test(newOid) && !ZERO_OID$1.test(newOid)) addEntries.push(entry);
			else otherEntries.push(entry);
		}
		const deletedInCommit = [];
		for (const entry of deleteEntries) {
			const existing = plansMap.get(entry.planName) ?? null;
			plansMap.delete(entry.planName);
			if (addEntries.length > 0 && entry.newMode === ZERO_MODE && REGULAR_BLOB_MODES.has(entry.oldMode) && COMMIT_OID.test(entry.oldOid) && !ZERO_OID$1.test(entry.oldOid)) deletedInCommit.push({
				entry,
				planRec: existing,
				beforeInfo: parseBlob(entry.planName, entry.oldOid) ?? null,
				matched: false
			});
		}
		for (const entry of addEntries) {
			const afterInfo = parseBlob(entry.planName, entry.newOid);
			if (!afterInfo) {
				invalidateAnchorCompletion(plansMap, entry.planName);
				continue;
			}
			const renamed = deletedInCommit.length > 0 ? findRenamedSource(entry, afterInfo, deletedInCommit, blobs) : null;
			if (renamed) {
				const planRec = renamed.planRec ?? getOrCreatePlanRecord(plansMap, entry.planName);
				plansMap.set(entry.planName, planRec);
				applyPlanTransition(planRec, renamed.beforeInfo ?? afterInfo, afterInfo, commit.timestamp, false);
			} else applyPlanTransition(getOrCreatePlanRecord(plansMap, entry.planName), null, afterInfo, commit.timestamp, true);
		}
		for (const entry of otherEntries) {
			const { planName, status, oldMode, newMode, oldOid, newOid } = entry;
			if (!(status === "M" && REGULAR_BLOB_MODES.has(oldMode) && REGULAR_BLOB_MODES.has(newMode) && COMMIT_OID.test(oldOid) && !ZERO_OID$1.test(oldOid) && COMMIT_OID.test(newOid) && !ZERO_OID$1.test(newOid))) {
				invalidateAnchorCompletion(plansMap, planName);
				continue;
			}
			const afterInfo = parseBlob(planName, newOid);
			const beforeInfo = parseBlob(planName, oldOid);
			if (!afterInfo || !beforeInfo) {
				invalidateAnchorCompletion(plansMap, planName);
				continue;
			}
			applyPlanTransition(getOrCreatePlanRecord(plansMap, planName), beforeInfo, afterInfo, commit.timestamp, false);
		}
	}
	return { plans: plansMap };
}
function storeInCache(key, value) {
	if (historyCache.has(key)) historyCache.delete(key);
	historyCache.set(key, value);
	while (historyCache.size > 32) {
		const oldestKey = historyCache.keys().next().value;
		historyCache.delete(oldestKey);
	}
}
function readPlanHistory(root, commitOid, options = {}) {
	if (!isLocalPath(root) || typeof commitOid !== "string" || !COMMIT_OID.test(commitOid)) return emptyPlanHistory();
	let canonicalRoot;
	try {
		canonicalRoot = canonicalPath(root);
	} catch {
		return emptyPlanHistory();
	}
	if (!isLocalPath(canonicalRoot)) return emptyPlanHistory();
	const { parseOptions, key: fieldsKey } = normalizeDeclaredFields(options.fields);
	const cacheKey = fieldsKey ? `${canonicalRoot}::${commitOid}::${fieldsKey}` : `${canonicalRoot}::${commitOid}`;
	const useCache = options.bypassCache !== true && options.runGitTextImpl === void 0 && options.runGitBufferImpl === void 0;
	if (useCache && historyCache.has(cacheKey)) {
		historyCacheStats.hits += 1;
		const hit = historyCache.get(cacheKey);
		historyCache.delete(cacheKey);
		historyCache.set(cacheKey, hit);
		return hit;
	}
	if (useCache) historyCacheStats.misses += 1;
	const runTextImpl = options.runGitTextImpl ?? runGitText;
	const runBufferImpl = options.runGitBufferImpl ?? runGitBuffer;
	const gitOptions = {
		timeout: Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : HISTORY_TIMEOUT_MS,
		maxBuffer: Number.isFinite(options.maxBuffer) && options.maxBuffer > 0 ? options.maxBuffer : HISTORY_MAX_BUFFER
	};
	try {
		if (runTextImpl(canonicalRoot, ["rev-parse", "--is-shallow-repository"], [], gitOptions).trim() === "true") return emptyPlanHistory();
		const filters = options.runGitTextImpl ? {
			ok: true,
			args: []
		} : resolveDisabledFilterConfigArgs(canonicalRoot, gitOptions);
		if (!filters.ok) return emptyPlanHistory();
		const extraConfigArgs = [
			"-c",
			"diff.external=",
			"-c",
			"diff.orderFile=/dev/null",
			"-c",
			"log.showSignature=false",
			"-c",
			"log.showRoot=true",
			...filters.args
		];
		const commits = parseGitLogRawZ(runBufferImpl(canonicalRoot, [
			"log",
			"-m",
			"--first-parent",
			`--max-count=${500}`,
			"--format=%x1e%H%x1f%cI%x1f",
			"--raw",
			"-z",
			"--no-abbrev",
			"--no-renames",
			"--no-textconv",
			"--no-ext-diff",
			commitOid,
			"--",
			":(glob)docs/plans/*.md"
		], void 0, extraConfigArgs, gitOptions));
		if (commits.length === 0) {
			const empty = emptyPlanHistory();
			if (useCache) storeInCache(cacheKey, empty);
			return empty;
		}
		const uniqueOids = [];
		const seenOids = /* @__PURE__ */ new Set();
		const addBlobOid = (mode, oid) => {
			if (!REGULAR_BLOB_MODES.has(mode)) return;
			if (!COMMIT_OID.test(oid) || ZERO_OID$1.test(oid)) return;
			if (seenOids.has(oid) || uniqueOids.length >= 2e3) return;
			seenOids.add(oid);
			uniqueOids.push(oid);
		};
		for (const commit of commits) {
			const hasRegularAdd = commit.entries.some((entry) => entry.status === "A" && entry.oldMode === ZERO_MODE && REGULAR_BLOB_MODES.has(entry.newMode));
			for (const entry of commit.entries) if (entry.status === "A" && entry.oldMode === ZERO_MODE) addBlobOid(entry.newMode, entry.newOid);
			else if (entry.status === "M" && REGULAR_BLOB_MODES.has(entry.oldMode) && REGULAR_BLOB_MODES.has(entry.newMode)) {
				addBlobOid(entry.newMode, entry.newOid);
				addBlobOid(entry.oldMode, entry.oldOid);
			} else if (hasRegularAdd && entry.status === "D" && entry.newMode === ZERO_MODE && REGULAR_BLOB_MODES.has(entry.oldMode)) addBlobOid(entry.oldMode, entry.oldOid);
		}
		const blobs = readRegularBlobs(canonicalRoot, uniqueOids, extraConfigArgs, gitOptions, runBufferImpl);
		if (!blobs) return emptyPlanHistory();
		const history = buildHistoryFromCommits(commits, blobs, parseOptions);
		if (useCache) storeInCache(cacheKey, history);
		return history;
	} catch {
		return emptyPlanHistory();
	}
}

// ../tools/dashboard/slice-browser.mjs
const template = new URL("./slice-browser.html", import.meta.url);
const assets = new URL("../../assets/slice-browser/", import.meta.url);
function earliestIso(values) {
	let bestMs = 1e400;
	let bestIso = null;
	for (const value of values) {
		if (typeof value !== "string" || !value) continue;
		const ms = Date.parse(value);
		if (!Number.isFinite(ms)) continue;
		if (ms < bestMs) {
			bestMs = ms;
			bestIso = new Date(ms).toISOString();
		}
	}
	return bestIso;
}
function latestIso(values) {
	let bestMs = -1e400;
	let bestIso = null;
	for (const value of values) {
		if (typeof value !== "string" || !value) continue;
		const ms = Date.parse(value);
		if (!Number.isFinite(ms)) continue;
		if (ms > bestMs) {
			bestMs = ms;
			bestIso = new Date(ms).toISOString();
		}
	}
	return bestIso;
}
function computePlanCompletedAt(planState, planSlices, planHist = null) {
	if (!planHist || typeof planHist !== "object") return null;
	if (planState === "complete" && planHist.anchorState === "complete" && typeof planHist.completedAt === "string" && planHist.completedAt) return planHist.completedAt;
	if (planState === "superseded") return null;
	const mergedSlices = planSlices.filter((slice) => slice.state === "merged");
	if (mergedSlices.length === 0) return null;
	if (planSlices.filter((slice) => slice.state !== "not kept" && slice.state !== "superseded").length !== mergedSlices.length) return null;
	if (!mergedSlices.every((slice) => typeof slice.mergedAt === "string" && slice.mergedAt.length > 0)) return null;
	if (typeof planHist.anchorAllMergedAt !== "string" || !planHist.anchorAllMergedAt) return null;
	return latestIso([...mergedSlices.map((slice) => slice.mergedAt), planHist.anchorAllMergedAt]);
}
function describeSlice(lines, line) {
	const body = [];
	let afterFields = false;
	for (let index = line - 1; index < lines.length; index += 1) {
		const text = lines[index];
		if (/^#{1,3}\s/.test(text)) break;
		if (text.trim() === "") afterFields = true;
		if (afterFields) body.push(text);
	}
	const paragraphs = body.join("\n").trim().split(/\n\s*\n/);
	return (paragraphs.find((paragraph) => paragraph.startsWith("**Outcome**")) ?? paragraphs.find((paragraph) => !/^(Mockup:|Picked for a build)/.test(paragraph)) ?? "").replace(/^\*\*Outcome\*\*\s*/, "").replace(/\s+/g, " ");
}
function buildSliceSnapshot({ indexText, plans }, { project, githubRepo, history } = {}) {
	if (githubRepo !== void 0 && !/^[\w-]+\/[\w.-]+$/.test(githubRepo)) throw new Error("Expected --github-repo OWNER/REPO.");
	const github = githubRepo === void 0 ? null : "https://github.com/" + githubRepo;
	const sections = new Map(plans.map(({ name, text }) => [name, text.split(/\r?\n/)]));
	const options = { fields: sliceFields(indexText).fields };
	const parsed = parsePlans(plans, options);
	const slices = statusSlices(parsed, void 0, { dependencyTargets: true }).map((row) => {
		const { id, ref, heading, anchor, state, authorizedOn, prs, gates, merge } = row.slice;
		const path = "docs/plans/" + row.plan;
		const sliceHist = (history?.plans?.get(row.plan) ?? null)?.slices?.get(id) ?? null;
		const validPrs = prs.filter((number) => Number.isSafeInteger(number) && number > 0);
		const authorizedAt = state === "proposed" ? null : sliceHist?.authorizedAt ?? parseAuthorizedOnUtc(authorizedOn) ?? null;
		const startedAt = state === "proposed" ? null : sliceHist?.startedAt ?? null;
		const mergePr = state === "merged" && validPrs.length > 0 ? validPrs.reduce((highest, n) => n > highest ? n : highest, validPrs[0]) : null;
		const mergedAt = state === "merged" && validPrs.length > 0 ? sliceHist?.mergedByPrSet?.get(prSetKey(validPrs)) ?? null : null;
		return {
			id,
			ref,
			state,
			authorizedOn,
			gates,
			merge,
			path,
			anchor,
			plan: row.plan,
			title: heading.replace(/^(?:Slice \S+|\d+[a-z]?\.)(?:\s*[:—–-])?\s*/, "") || heading,
			summary: describeSlice(sections.get(row.plan), row.slice.line),
			planUrl: github === null ? null : github + "/blob/HEAD/docs/plans/" + encodeURIComponent(row.plan) + "#" + encodeURIComponent(anchor),
			prs: prs.map((number) => ({
				number,
				url: github === null ? null : github + "/pull/" + number
			})),
			dependsOn: row.dependsOn,
			ready: row.ready,
			authorizedAt,
			startedAt,
			mergedAt,
			mergePr
		};
	});
	const groups = parsed.map((planInfo) => {
		const { name, state } = planInfo;
		const title = sections.get(name).find((line) => line.startsWith("# "))?.slice(2).trim() || name;
		const planHist = history?.plans?.get(name) ?? null;
		const planSlices = slices.filter((slice) => slice.plan === name);
		const planState = state ?? null;
		return {
			name,
			title,
			state: planState,
			startedAt: earliestIso([planHist?.createdAt ?? null, ...planSlices.flatMap((slice) => [slice.authorizedAt, slice.startedAt])]),
			completedAt: computePlanCompletedAt(planState, planSlices, planHist)
		};
	});
	return {
		project: project || "",
		plans: groups,
		slices,
		problems: checkPlanDocs(indexText, plans, options).problems,
		graph: layoutGraph(slices)
	};
}
function finishOrder(refs, adjacency) {
	const seen = /* @__PURE__ */ new Set();
	const ordered = [];
	for (const start of refs) {
		if (seen.has(start)) continue;
		seen.add(start);
		const stack = [[start, adjacency.get(start).values()]];
		while (stack.length) {
			const [ref, next] = stack.at(-1);
			const step = next.next();
			if (step.done) {
				ordered.push(ref);
				stack.pop();
			} else if (!seen.has(step.value)) {
				seen.add(step.value);
				stack.push([step.value, adjacency.get(step.value).values()]);
			}
		}
	}
	return ordered;
}
function layoutGraph(slices) {
	const refs = slices.map(({ ref }) => ref);
	const forward = new Map(refs.map((ref) => [ref, /* @__PURE__ */ new Set()]));
	const reverse = new Map(refs.map((ref) => [ref, /* @__PURE__ */ new Set()]));
	const edges = [];
	for (const slice of slices) for (const { target, resolved } of slice.dependsOn) {
		if (!forward.has(target) || reverse.get(slice.ref).has(target)) continue;
		forward.get(target).add(slice.ref);
		reverse.get(slice.ref).add(target);
		edges.push({
			from: target,
			to: slice.ref,
			resolved
		});
	}
	const owner = /* @__PURE__ */ new Map();
	const components = [];
	for (const ref of finishOrder(refs, forward).reverse()) {
		if (owner.has(ref)) continue;
		const members = [ref];
		const index = components.length;
		components.push({
			members,
			depth: 0
		});
		owner.set(ref, index);
		for (const member of members) for (const prior of reverse.get(member)) {
			if (owner.has(prior)) continue;
			owner.set(prior, index);
			members.push(prior);
		}
	}
	const cycles = [];
	for (const [index, { members, depth }] of components.entries()) {
		if (members.length > 1 || forward.get(members[0]).has(members[0])) cycles.push(members);
		for (const ref of members) for (const next of forward.get(ref)) {
			const target = owner.get(next);
			if (target !== index) components[target].depth = Math.max(components[target].depth, depth + 1);
		}
	}
	const columns = [];
	const independent = [];
	for (const slice of slices) {
		const ref = slice.ref;
		if (reverse.get(ref).size === 0 && forward.get(ref).size === 0) independent.push(ref);
		else {
			const depth = components[owner.get(ref)].depth;
			columns[depth] ??= [];
			columns[depth].push(ref);
		}
	}
	return {
		columns,
		independent,
		edges,
		cycles
	};
}

// ../tools/routing/capacity.mjs
const BALANCE_SOURCES = [
	"telemetry",
	"estimate",
	"user"
];
const HOUR_MS = 36e5;
const limitKey = ({ poolId, window }) => JSON.stringify([poolId, window]);
const amount = (value) => Number.isFinite(value) && value >= 0;
const hasUnit = (unit) => typeof unit === "string" && unit.length > 0;
function createCapacityContext({ now, maxAgeMs, pools, observations = [], reservations = [], usage = [] }) {
	if (!Number.isFinite(now) || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) throw new RangeError("Capacity requires a clock and a positive maximum evidence age");
	const byId = new Map(pools.map((pool) => [pool.id, pool]));
	if (byId.size !== pools.length) throw new Error("Duplicate capacity pool ID");
	function canonicalPool(poolId, path = /* @__PURE__ */ new Set()) {
		if (path.has(poolId)) throw new Error("Cycle in shared capacity pools");
		const sharedPoolId = byId.get(poolId)?.sharedPoolId;
		if (sharedPoolId == null) return poolId;
		return canonicalPool(sharedPoolId, /* @__PURE__ */ new Set([...path, poolId]));
	}
	function resolveLimits(poolIds) {
		const limits = /* @__PURE__ */ new Map();
		const visited = /* @__PURE__ */ new Set();
		function visit(poolId, path) {
			if (path.has(poolId)) throw new Error("Cycle in capacity pool relationships");
			if (visited.has(poolId)) return;
			const pool = byId.get(poolId);
			const nextPath = /* @__PURE__ */ new Set([...path, poolId]);
			if (pool?.sharedPoolId != null) visit(pool.sharedPoolId, nextPath);
			else {
				const windows = pool?.windows?.length ? pool.windows : [null];
				for (const window of windows) {
					const limit = {
						poolId,
						window
					};
					limits.set(limitKey(limit), limit);
				}
			}
			if (pool?.parentPoolId != null) visit(pool.parentPoolId, nextPath);
			visited.add(poolId);
		}
		for (const poolId of poolIds) visit(poolId, /* @__PURE__ */ new Set());
		return limits;
	}
	const canonicalRecord = (record) => ({
		...record,
		poolId: canonicalPool(record.poolId)
	});
	function index(records) {
		const groups = /* @__PURE__ */ new Map();
		for (const record of records) {
			const canonical = canonicalRecord(record);
			const key = limitKey(canonical);
			if (!groups.has(key)) groups.set(key, []);
			groups.get(key).push(canonical);
		}
		return groups;
	}
	const balances = index(observations);
	const holds = index(reservations);
	const measurements = index(usage);
	function currentLimit(limit) {
		const key = limitKey(limit);
		return readLimit(limit, {
			now,
			maxAgeMs,
			observations: balances.get(key) ?? [],
			reservations: holds.get(key) ?? [],
			usage: measurements.get(key) ?? []
		});
	}
	return {
		resolveLimits,
		canonicalRecord,
		readLimit: currentLimit
	};
}
function datedObservations(observations, now) {
	return observations.filter((entry) => Number.isFinite(entry.observedAt) && entry.observedAt <= now && (entry.resetAt == null || Number.isFinite(entry.resetAt) && entry.resetAt > entry.observedAt) && (entry.expiresAt == null || Number.isFinite(entry.expiresAt) && entry.expiresAt > entry.observedAt));
}
function chooseBalance(observations, now, maxAgeMs) {
	const dated = datedObservations(observations, now);
	const balances = dated.filter((entry) => BALANCE_SOURCES.includes(entry.source) && amount(entry.remaining) && hasUnit(entry.unit)).sort((left, right) => BALANCE_SOURCES.indexOf(left.source) - BALANCE_SOURCES.indexOf(right.source) || right.observedAt - left.observedAt);
	const latestRejection = dated.filter((entry) => entry.source === "rejection").sort((left, right) => right.observedAt - left.observedAt || (right.resetAt ?? 1e400) - (left.resetAt ?? 1e400))[0];
	const latestTelemetry = balances.find((entry) => entry.source === "telemetry");
	const confirmed = latestTelemetry?.observedAt > latestRejection?.observedAt;
	if (latestRejection && !confirmed && (latestRejection.resetAt == null || latestRejection.resetAt > now)) return {
		...latestRejection,
		remaining: 0
	};
	const reportedReset = balances.find((entry) => entry.source !== "estimate" && entry.resetAt != null);
	const boundary = latestRejection?.resetAt != null && latestRejection.observedAt >= (reportedReset?.observedAt ?? -1e400) ? latestRejection : reportedReset;
	const lastReset = boundary?.resetAt <= now ? boundary.resetAt : -1e400;
	const fresh = balances.filter((entry) => entry.observedAt >= lastReset && entry.observedAt >= (latestTelemetry?.observedAt ?? -1e400) && entry.observedAt > (latestRejection?.observedAt ?? -1e400) && now - entry.observedAt < maxAgeMs && (entry.resetAt == null || entry.resetAt > now) && (entry.expiresAt == null || entry.expiresAt > now));
	const best = fresh[0];
	if (best && fresh.some((entry) => entry.source === best.source && entry.observedAt === best.observedAt && (entry.remaining !== best.remaining || entry.unit !== best.unit || (entry.resetAt ?? null) !== (best.resetAt ?? null)))) return null;
	return best ?? null;
}
function activeReservations(reservations, now) {
	const active = /* @__PURE__ */ new Map();
	for (const entry of reservations) {
		if (!Number.isFinite(entry.expiresAt) || entry.expiresAt <= now) continue;
		const previous = active.get(entry.id);
		if (!entry.id || previous && (previous.amount !== entry.amount || previous.unit !== entry.unit || previous.expiresAt !== entry.expiresAt)) throw new Error("Active reservations require distinct IDs within each limit");
		active.set(entry.id, entry);
	}
	return [...active.values()].map(({ id, amount, unit, expiresAt }) => ({
		id,
		amount,
		unit,
		expiresAt
	}));
}
function recentBurnRate(usage, now, maxAgeMs, unit) {
	const measured = usage.filter((entry) => hasUnit(entry.unit) && (unit == null || entry.unit === unit) && amount(entry.amount) && Number.isFinite(entry.startedAt) && entry.endedAt > entry.startedAt && entry.endedAt <= now && now - entry.startedAt < maxAgeMs).sort((left, right) => right.endedAt - left.endedAt || right.startedAt - left.startedAt)[0];
	if (!measured) return null;
	const { amount: consumed, unit: measuredUnit, source, startedAt, endedAt } = measured;
	return {
		perHour: consumed / ((endedAt - startedAt) / HOUR_MS),
		unit: measuredUnit,
		source,
		startedAt,
		endedAt
	};
}
function readLimit(limit, { now, maxAgeMs, observations, reservations, usage }) {
	const balance = limit.window == null ? null : chooseBalance(observations, now, maxAgeMs);
	const unit = balance?.unit ?? null;
	const active = activeReservations(reservations, now);
	const reserved = active.every((entry) => entry.unit === unit && amount(entry.amount)) ? active.reduce((total, entry) => total + entry.amount, 0) : null;
	const remaining = balance?.remaining ?? null;
	let available = null;
	if (remaining === 0) available = 0;
	else if (remaining != null && reserved != null) available = Math.max(0, remaining - reserved);
	const resetAt = balance?.resetAt ?? null;
	return {
		...limit,
		remaining,
		reserved,
		available,
		unit,
		resetAt,
		timeToResetMs: resetAt == null ? null : resetAt - now,
		status: available == null ? "unknown" : available === 0 ? "exhausted" : "available",
		source: balance?.source ?? null,
		observedAt: balance?.observedAt ?? null,
		reservations: active,
		burnRate: recentBurnRate(usage, now, maxAgeMs, unit)
	};
}
function capacityEvidence({ poolIds, ...inputs }) {
	const context = createCapacityContext(inputs);
	const { now, maxAgeMs } = inputs;
	const observations = datedObservations(inputs.observations ?? [], now).filter((entry) => entry.source === "rejection" || BALANCE_SOURCES.includes(entry.source) && amount(entry.remaining) && hasUnit(entry.unit));
	const latestByLimit = /* @__PURE__ */ new Map();
	for (const entry of observations) {
		const canonical = context.canonicalRecord(entry);
		const key = limitKey(canonical);
		if (entry.observedAt > (latestByLimit.get(key)?.observedAt ?? -1e400)) latestByLimit.set(key, canonical);
	}
	return [...context.resolveLimits(poolIds).values()].map((limit) => {
		const reading = context.readLimit(limit);
		const latest = latestByLimit.get(limitKey(limit));
		const stale = reading.observedAt == null && latest != null && (latest.resetAt <= now && latest.resetAt != null || latest.expiresAt <= now && latest.expiresAt != null || latest.source !== "rejection" && now - latest.observedAt >= maxAgeMs);
		return stale ? {
			...reading,
			stale,
			observedAt: latest.observedAt,
			resetAt: latest.resetAt ?? null
		} : {
			...reading,
			stale: false
		};
	});
}

// ../tools/routing/preferences.mjs
const PROJECT_PREFERENCES_FILE = ".upshot-routing.json";
const STRATEGIES = [
	"balanced",
	"quality",
	"conserve",
	"utilize",
	"manual"
];
const SHARED_FIELDS = [
	"modelProvider",
	"modelId",
	"modelRevision",
	"host",
	"harness"
];
const FILTER_FIELDS = {
	personal: [
		...SHARED_FIELDS,
		"providerInstance",
		"subscriptionId"
	],
	project: SHARED_FIELDS
};
const SESSION_KEYS = [
	"pin",
	"allow",
	"prefer",
	"strategy",
	"limits",
	"loosenLimits"
];
const TOP_KEYS = [
	"version",
	"pin",
	"allow",
	"prefer",
	"strategy",
	"limits",
	"override"
];
const OVERRIDE_KEYS = [
	"pin",
	"allow",
	"prefer",
	"strategy",
	"expiresAt"
];
const STORED = [
	"pin",
	"allow",
	"prefer",
	"strategy",
	"override"
];
const EXPIRY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const CURRENCY = /^[A-Z]{3}$/;
const isObject$1 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const defined = (value) => value !== void 0;
function checker(scope) {
	const fail = (message) => {
		throw new TypeError(`${scope} routing preferences: ${message}`);
	};
	const object = (value, name) => {
		if (!isObject$1(value)) fail(`${name} must be an object`);
	};
	const only = (value, keys, prefix) => {
		for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`unknown field "${prefix}${key}"`);
	};
	const filter = (value, name) => {
		object(value, name);
		if (!Object.keys(value).length) fail(`${name} must name at least one route field`);
		for (const [key, field] of Object.entries(value)) {
			if (!FILTER_FIELDS[scope].includes(key)) fail(`unknown field "${name}.${key}"`);
			if (typeof field !== "string" || !field) fail(`${name}.${key} must be a nonempty string`);
		}
		return { ...value };
	};
	const list = (value, name, empty) => {
		if (!Array.isArray(value) || !empty && !value.length) fail(`${name} must be ${empty ? "an array" : "a nonempty array"} of filters`);
		return value.map((entry, index) => filter(entry, `${name}[${index}]`));
	};
	const strategy = (value, name) => {
		if (!STRATEGIES.includes(value)) fail(`${name} must be one of ${STRATEGIES.join(", ")}`);
		return value;
	};
	return {
		fail,
		object,
		only,
		filter,
		list,
		strategy
	};
}
function parseLimits(value, check) {
	check.object(value, "limits");
	check.only(value, ["allowMetered", "maxCost"], "limits.");
	const limits = {};
	if (defined(value.allowMetered)) {
		if (typeof value.allowMetered !== "boolean") check.fail("limits.allowMetered must be a boolean");
		limits.allowMetered = value.allowMetered;
	}
	if (defined(value.maxCost)) {
		const { maxCost } = value;
		check.object(maxCost, "limits.maxCost");
		check.only(maxCost, ["amount", "currency"], "limits.maxCost.");
		if (!Number.isFinite(maxCost.amount) || maxCost.amount < 0) check.fail("limits.maxCost.amount must be a nonnegative number");
		if (typeof maxCost.currency !== "string" || !CURRENCY.test(maxCost.currency)) check.fail("limits.maxCost.currency must be a three-letter uppercase code");
		limits.maxCost = {
			amount: maxCost.amount,
			currency: maxCost.currency
		};
	}
	return limits;
}
function parseShared(value, check, out) {
	if (defined(value.pin)) out.pin = check.filter(value.pin, "pin");
	if (defined(value.allow)) out.allow = check.list(value.allow, "allow", false);
	if (defined(value.prefer)) out.prefer = check.list(value.prefer, "prefer", true);
	if (defined(value.strategy)) out.strategy = check.strategy(value.strategy, "strategy");
}
function parseOverride(value, check) {
	check.object(value, "override");
	check.only(value, OVERRIDE_KEYS, "override.");
	const expiresAt = typeof value.expiresAt === "string" && EXPIRY.test(value.expiresAt) ? Date.parse(value.expiresAt) : NaN;
	if (!Number.isFinite(expiresAt)) check.fail("override.expiresAt must be an ISO 8601 date-time with a zone");
	if (![
		"pin",
		"allow",
		"prefer",
		"strategy"
	].some((key) => defined(value[key]))) check.fail("override must set a pin, allow, prefer or strategy");
	const override = {};
	parseShared(value, {
		...check,
		filter: (entry, name) => check.filter(entry, `override.${name}`),
		list: (entry, name, empty) => check.list(entry, `override.${name}`, empty),
		strategy: (entry, name) => check.strategy(entry, `override.${name}`)
	}, override);
	return {
		...override,
		expiresAt
	};
}
function parseRoutingPreferences(value, scope) {
	if (!Object.hasOwn(FILTER_FIELDS, scope)) throw new TypeError("Expected a personal or project scope");
	const check = checker(scope);
	check.object(value, "file");
	check.only(value, TOP_KEYS, "");
	if (value.version !== 1) check.fail("version must be 1");
	const out = {};
	parseShared(value, check, out);
	if (defined(value.limits)) out.limits = parseLimits(value.limits, check);
	if (defined(value.override)) out.override = parseOverride(value.override, check);
	return out;
}
function checkSession(session) {
	const fail = (message) => {
		throw new TypeError(`session routing preferences: ${message}`);
	};
	if (!isObject$1(session)) fail("session must be an object");
	for (const key of Object.keys(session)) if (!SESSION_KEYS.includes(key)) fail(`unknown field "${key}"`);
	if (defined(session.loosenLimits) && typeof session.loosenLimits !== "boolean") fail("loosenLimits must be a boolean");
	const { limits } = session;
	if (limits == null) return;
	if (!isObject$1(limits)) fail("limits must be an object");
	for (const key of Object.keys(limits)) if (![
		"allowMetered",
		"maxCost",
		"requireCapacity"
	].includes(key)) fail(`unknown field "limits.${key}"`);
	for (const key of ["allowMetered", "requireCapacity"]) if (defined(limits[key]) && typeof limits[key] !== "boolean") fail(`limits.${key} must be a boolean`);
	const { maxCost } = limits;
	if (defined(maxCost) && (!isObject$1(maxCost) || !Number.isFinite(maxCost.amount) || maxCost.amount < 0 || typeof maxCost.currency !== "string" || !CURRENCY.test(maxCost.currency))) fail("limits.maxCost must hold a nonnegative amount and a three-letter uppercase currency");
}
function scopeRecord(source) {
	const record = {};
	for (const key of STORED) if (source?.[key] != null) record[key] = source[key];
	return Object.keys(record).length ? record : void 0;
}
function mergeMetered(stored, session, loosen, notes) {
	const wanted = session.limits?.allowMetered;
	if (loosen && typeof wanted === "boolean") {
		if (wanted) {
			for (const [scope, entry] of stored) if (entry?.limits?.allowMetered === false) notes.push({
				code: "loosened-by-member",
				scope,
				field: "allowMetered"
			});
		}
		return wanted;
	}
	const values = [...stored.map(([, entry]) => entry?.limits?.allowMetered), wanted].filter(defined);
	if (values.includes(false)) return false;
	return values.includes(true) ? true : void 0;
}
function mergeMaxCost(stored, session, loosen, notes) {
	const wanted = session.limits?.maxCost;
	if (loosen && wanted != null) {
		for (const [scope, entry] of stored) {
			const own = entry?.limits?.maxCost;
			if (own && (own.currency !== wanted.currency || wanted.amount > own.amount)) notes.push({
				code: "loosened-by-member",
				scope,
				field: "maxCost"
			});
		}
		return { maxCost: {
			amount: wanted.amount,
			currency: wanted.currency
		} };
	}
	const costs = [...stored.map(([, entry]) => entry?.limits?.maxCost), wanted].filter((cost) => cost != null);
	if (!costs.length) return {};
	if (new Set(costs.map((cost) => cost.currency)).size > 1) {
		notes.push({ code: "max-cost-currency-mismatch" });
		return { mismatch: true };
	}
	const lowest = costs.reduce((best, cost) => cost.amount < best.amount ? cost : best);
	return { maxCost: {
		amount: lowest.amount,
		currency: lowest.currency
	} };
}
function mergeRoutingPreferences({ personal = null, project = null, session = {}, now }) {
	if (!Number.isFinite(now)) throw new RangeError("Merging preferences requires a clock");
	checkSession(session);
	const notes = [];
	const stored = [["project", project], ["personal", personal]].map(([scope, entry]) => [scope, entry ? structuredClone(entry) : null]);
	for (const [scope, entry] of stored) if (entry?.override && entry.override.expiresAt <= now) {
		delete entry.override;
		notes.push({
			code: "override-expired",
			scope
		});
	}
	for (const field of ["pin", "allow"]) for (const [scope, entry] of stored) {
		const replaced = session[field] != null || field === "allow" && scope === "personal" && session.pin != null;
		if (!entry || !replaced) continue;
		if (entry[field] != null) {
			delete entry[field];
			notes.push({
				code: "replaced-by-session",
				scope,
				field
			});
		}
		if (entry.override?.[field] != null) {
			delete entry.override[field];
			notes.push({
				code: "replaced-by-session",
				scope,
				field: `override.${field}`
			});
			if (Object.keys(entry.override).length === 1) delete entry.override;
		}
	}
	const preferences = {};
	const task = scopeRecord(session);
	if (task) preferences.task = task;
	for (const [scope, entry] of stored) {
		const record = scopeRecord(entry);
		if (record) preferences[scope] = record;
	}
	const loosen = session.loosenLimits === true;
	const metered = mergeMetered(stored, session, loosen, notes);
	const cost = mergeMaxCost(stored, session, loosen, notes);
	const limits = {};
	const allowMetered = cost.mismatch ? false : metered;
	if (defined(allowMetered)) limits.allowMetered = allowMetered;
	if (cost.maxCost) limits.maxCost = cost.maxCost;
	if (typeof session.limits?.requireCapacity === "boolean") limits.requireCapacity = session.limits.requireCapacity;
	return {
		preferences,
		limits,
		notes
	};
}

// ../tools/routing/profiles.mjs
const MODEL_PROVIDERS = Object.freeze({
	anthropic: Object.freeze({
		prefix: "claude",
		bareAlias: true
	}),
	openai: Object.freeze({ prefix: "gpt" }),
	google: Object.freeze({ prefix: "gemini" })
});
const PROFILE_KEYS = Object.freeze([
	"planner",
	"planner.deep",
	"worker.narrow",
	"worker.routine",
	"worker.difficult"
]);
const row = (host, modelProvider, family, key, quality, isDefault) => Object.freeze({
	host,
	modelProvider,
	family,
	key,
	quality,
	default: isDefault
});
const PROFILES = Object.freeze([
	row("claude-code", "anthropic", "opus", "planner", 2, true),
	row("claude-code", "anthropic", "fable", "planner.deep", 2, true),
	row("claude-code", "anthropic", "opus", "planner.deep", 1, false),
	row("claude-code", "anthropic", "haiku", "worker.narrow", 2, true),
	row("claude-code", "anthropic", "sonnet", "worker.routine", 2, true),
	row("claude-code", "anthropic", "opus", "worker.difficult", 2, true),
	row("codex", "openai", "astra", "planner", 2, true),
	row("codex", "openai", "astra", "planner.deep", 2, true),
	row("codex", "openai", "luna", "worker.narrow", 2, true),
	row("codex", "openai", "terra", "worker.routine", 2, true),
	row("codex", "openai", "sol", "worker.routine", 2, false),
	row("codex", "openai", "sol", "worker.difficult", 2, true),
	row("codex", "openai", "astra", "worker.difficult", 2, false),
	row("antigravity", "google", "neon", "planner", 2, true),
	row("antigravity", "google", "neon", "planner.deep", 2, true),
	row("antigravity", "google", "hydrogen", "worker.narrow", 2, true),
	row("antigravity", "google", "hydrogen", "worker.routine", 2, true),
	row("antigravity", "google", "neon", "worker.routine", 2, false),
	row("antigravity", "google", "neon", "worker.difficult", 2, true)
]);

// ../tools/dashboard/worktrees.mjs
const MAX_WORKTREES = 32;
const DEFAULT_GIT_TIMEOUT_MS = 3e3;
const MAX_LABEL_LENGTH = 80;
const MAX_BRANCH_LENGTH = 120;
const CONTROL_CHARS$1 = /[\x00-\x1f\x7f-\x9f]/g;
const ZERO_OID = /^0+$/;
const DRIVE_ROOT = /^[a-zA-Z]:$/;
const sha256$1 = (value) => createHash("sha256").update(value).digest("hex");
const unavailable = () => ({
	worktrees: [],
	sources: { worktrees: "unavailable" }
});
function sanitizeLabel(rawPath) {
	if (typeof rawPath !== "string" || !rawPath) return "worktree";
	const segments = rawPath.replace(/[\\/]+$/, "").split(/[\\/]+/).filter(Boolean);
	if (segments.length === 0) return "worktree";
	if (/^[\\/]{2}/.test(rawPath) && segments.length <= 2) return "worktree";
	const last = segments[segments.length - 1];
	if (!last || last === "." || last === ".." || DRIVE_ROOT.test(last)) return "worktree";
	const cleaned = last.replace(CONTROL_CHARS$1, "").trim().slice(0, MAX_LABEL_LENGTH).trim();
	if (!cleaned || cleaned === "." || cleaned === ".." || DRIVE_ROOT.test(cleaned)) return "worktree";
	return cleaned;
}
function sanitizeBranch(rawRef, detached) {
	if (detached || typeof rawRef !== "string" || !rawRef) return null;
	return (rawRef.startsWith("refs/heads/") ? rawRef.slice(11) : rawRef).replace(CONTROL_CHARS$1, "").trim().slice(0, MAX_BRANCH_LENGTH).trim() || null;
}
function validHeadOid(rawOid) {
	if (typeof rawOid !== "string") return null;
	const oid = rawOid.trim().toLowerCase();
	if (!COMMIT_OID.test(oid) || ZERO_OID.test(oid)) return null;
	return oid;
}
function normalizePathWithoutFs(rawPath) {
	if (/^[\\/]{2}/.test(rawPath)) return rawPath.replace(/[\\/]+$/, "");
	return normalize(rawPath).replace(/[\\/]+$/, "");
}
function parseWorktreePorcelainZ(raw) {
	if (typeof raw !== "string" || !raw) return [];
	const stanzas = [];
	let current = null;
	for (const token of raw.split("\0")) {
		if (token === "") {
			if (current) {
				stanzas.push(current);
				current = null;
			}
			continue;
		}
		if (token.startsWith("worktree ")) {
			if (current) stanzas.push(current);
			current = {
				path: token.slice(9),
				headOid: null,
				branchRef: null,
				detached: false,
				bare: false,
				locked: false,
				prunable: false
			};
			continue;
		}
		if (!current) continue;
		if (token.startsWith("HEAD ")) current.headOid = token.slice(5);
		else if (token.startsWith("branch ")) current.branchRef = token.slice(7);
		else if (token === "detached") current.detached = true;
		else if (token === "bare") current.bare = true;
		else if (token === "locked" || token.startsWith("locked ")) current.locked = true;
		else if (token === "prunable" || token.startsWith("prunable ")) current.prunable = true;
	}
	if (current) stanzas.push(current);
	return stanzas;
}
function inspectGitCheckout(dir, deps, gitOptions) {
	if (!isLocalPath(dir)) return {
		ok: false,
		timedOut: false,
		info: null
	};
	let raw;
	try {
		raw = deps.runGitText(dir, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel",
			"--git-dir",
			"--git-common-dir"
		], [], gitOptions);
	} catch (error) {
		return {
			ok: false,
			timedOut: Boolean(error && (error.code === "ETIMEDOUT" || error.signal === "SIGTERM")),
			info: null
		};
	}
	const lines = raw.trimEnd().split(/\r?\n/);
	if (lines.length !== 3) return {
		ok: false,
		timedOut: false,
		info: null
	};
	const [rawTop, rawGitDir, rawCommonDir] = lines;
	if (!isLocalPath(rawTop) || !isLocalPath(rawGitDir) || !isLocalPath(rawCommonDir)) return {
		ok: false,
		timedOut: false,
		info: null
	};
	try {
		const top = deps.canonicalPath(rawTop);
		const gitDir = deps.canonicalPath(rawGitDir);
		const commonDir = deps.canonicalPath(rawCommonDir);
		if (!isLocalPath(top) || !isLocalPath(gitDir) || !isLocalPath(commonDir)) return {
			ok: false,
			timedOut: false,
			info: null
		};
		return {
			ok: true,
			timedOut: false,
			info: {
				top,
				gitDir,
				commonDir
			}
		};
	} catch {
		return {
			ok: false,
			timedOut: false,
			info: null
		};
	}
}
function resolveProjectDefaultOid(root, deps, gitOptions, knownHeadOid) {
	const rootHeadOid = knownHeadOid !== void 0 ? knownHeadOid : deps.resolveCommit(root, "HEAD", gitOptions);
	if (rootHeadOid) {
		const resolved = deps.resolveDefaultRef(root, rootHeadOid, gitOptions);
		if (resolved?.defaultOid) return resolved.defaultOid;
	} else try {
		const originHeadRaw = deps.runGitText(root, [
			"symbolic-ref",
			"--quiet",
			"refs/remotes/origin/HEAD"
		], [], gitOptions).replace(/\r?\n$/, "");
		const originHeadOid = deps.resolveRemoteCommit(root, originHeadRaw, gitOptions);
		if (originHeadOid) return originHeadOid;
	} catch {}
	for (const remoteRef of ["refs/remotes/origin/main", "refs/remotes/origin/master"]) {
		const oid = deps.resolveRemoteCommit(root, remoteRef, gitOptions);
		if (oid) return oid;
	}
	for (const localRef of ["refs/heads/main", "refs/heads/master"]) {
		const oid = deps.resolveCommit(root, localRef, gitOptions);
		if (oid) return oid;
	}
	return null;
}
function inspectProjectWorktrees(root, options = {}) {
	const deps = {
		canonicalPath: options.canonicalPath ?? canonicalPath,
		lstatSync: options.lstatSync ?? lstatSync,
		runGitText: options.runGitText ?? runGitText,
		resolveDisabledFilterConfigArgs: options.resolveDisabledFilterConfigArgs ?? resolveDisabledFilterConfigArgs,
		resolveCommit: options.resolveCommit ?? resolveCommit,
		resolveRemoteCommit: options.resolveRemoteCommit ?? resolveRemoteCommit,
		resolveDefaultRef: options.resolveDefaultRef ?? resolveDefaultRef,
		revListCounts: options.revListCounts ?? revListCounts
	};
	const maxWorktrees = Number.isSafeInteger(options.maxWorktrees) && options.maxWorktrees > 0 ? options.maxWorktrees : 32;
	const gitOptions = { timeout: Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_GIT_TIMEOUT_MS };
	if (!isLocalPath(root)) return unavailable();
	let canonicalRoot;
	let rootCheck;
	const hasCustomDeps = Boolean(options.canonicalPath || options.lstatSync || options.runGitText);
	if (options.gitRoot !== void 0 && !hasCustomDeps) {
		if (!options.gitRoot || options.gitRoot.top !== root) return unavailable();
		canonicalRoot = root;
		rootCheck = {
			ok: true,
			timedOut: false,
			info: options.gitRoot
		};
	} else {
		try {
			canonicalRoot = deps.canonicalPath(root);
		} catch {
			return unavailable();
		}
		if (!isLocalPath(canonicalRoot) || canonicalRoot !== root) return unavailable();
		const rootStat = deps.lstatSync(canonicalRoot, { throwIfNoEntry: false });
		if (!rootStat || !rootStat.isDirectory()) return unavailable();
		if (!deps.lstatSync(join(canonicalRoot, ".git"), { throwIfNoEntry: false })) return unavailable();
		rootCheck = inspectGitCheckout(canonicalRoot, deps, gitOptions);
		if (!rootCheck.ok || rootCheck.info.top !== canonicalRoot) return unavailable();
	}
	const rootCommonDir = rootCheck.info.commonDir;
	if (!options.runGitText && rootCheck.info.gitDir === rootCommonDir && !deps.lstatSync(join(rootCommonDir, "worktrees"), { throwIfNoEntry: false })) return {
		worktrees: [],
		sources: { worktrees: "available" }
	};
	let rawPorcelain;
	try {
		rawPorcelain = deps.runGitText(canonicalRoot, [
			"worktree",
			"list",
			"--porcelain",
			"-z"
		], [], gitOptions);
	} catch {
		return unavailable();
	}
	const stanzas = parseWorktreePorcelainZ(rawPorcelain);
	const linkedStanzas = [];
	const cachedChecks = /* @__PURE__ */ new Map();
	let checkedFirstNonBare = false;
	function resolveKnownOrInspectCheckout(stanzaPath) {
		if (!isLocalPath(stanzaPath)) return {
			ok: false,
			timedOut: false,
			info: null
		};
		try {
			if (deps.canonicalPath(stanzaPath) === canonicalRoot) return rootCheck;
		} catch {}
		return inspectGitCheckout(stanzaPath, deps, gitOptions);
	}
	for (const stanza of stanzas) {
		if (!stanza.path || stanza.bare) continue;
		if (!checkedFirstNonBare) {
			checkedFirstNonBare = true;
			const isMainSlot = stanza === stanzas[0];
			if (isLocalPath(stanza.path) && !stanza.prunable) {
				const check = resolveKnownOrInspectCheckout(stanza.path);
				if (check.ok && check.info.commonDir === rootCommonDir && check.info.gitDir === rootCommonDir) continue;
				if (isMainSlot && !check.ok) continue;
				cachedChecks.set(stanza, check);
			} else if (isMainSlot) continue;
		}
		linkedStanzas.push(stanza);
	}
	const candidates = linkedStanzas.map((stanza) => {
		const local = isLocalPath(stanza.path);
		let canonicalWorktreePath = null;
		if (local && !stanza.prunable) try {
			const stat = deps.lstatSync(stanza.path, { throwIfNoEntry: false });
			if (stat && stat.isDirectory()) {
				const canon = deps.canonicalPath(stanza.path);
				if (isLocalPath(canon)) canonicalWorktreePath = canon;
			}
		} catch {
			canonicalWorktreePath = null;
		}
		const idSource = canonicalWorktreePath ?? normalizePathWithoutFs(stanza.path);
		const label = sanitizeLabel(canonicalWorktreePath ?? stanza.path);
		return {
			stanza,
			local,
			canonicalWorktreePath,
			id: sha256$1(idSource),
			label
		};
	});
	candidates.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	const totalCount = candidates.length;
	const truncated = totalCount > maxWorktrees;
	const selected = truncated ? candidates.slice(0, maxWorktrees) : candidates;
	const defaultOid = selected.length > 0 ? resolveProjectDefaultOid(canonicalRoot, deps, gitOptions, rootCheck.info.headOid) : null;
	return {
		worktrees: selected.map((candidate) => {
			const { stanza, local, canonicalWorktreePath, id, label } = candidate;
			const headOid = validHeadOid(stanza.headOid);
			const head = headOid ? headOid.slice(0, 8) : null;
			const detached = Boolean(stanza.detached);
			const branch = sanitizeBranch(stanza.branchRef, detached);
			const locked = Boolean(stanza.locked);
			let prunable = Boolean(stanza.prunable);
			let dirty = null;
			let ahead = null;
			let behind = null;
			if (!local) return {
				id,
				label,
				branch,
				head,
				detached,
				locked,
				prunable,
				dirty,
				ahead,
				behind
			};
			if (defaultOid && headOid) {
				const counts = deps.revListCounts(canonicalRoot, defaultOid, headOid, gitOptions);
				if (counts) {
					behind = counts.left;
					ahead = counts.right;
				}
			}
			if (prunable) return {
				id,
				label,
				branch,
				head,
				detached,
				locked,
				prunable,
				dirty,
				ahead,
				behind
			};
			if (!canonicalWorktreePath) {
				prunable = true;
				return {
					id,
					label,
					branch,
					head,
					detached,
					locked,
					prunable,
					dirty,
					ahead,
					behind
				};
			}
			const gitEntryStat = deps.lstatSync(join(canonicalWorktreePath, ".git"), { throwIfNoEntry: false });
			if (!gitEntryStat || !gitEntryStat.isFile()) {
				prunable = true;
				return {
					id,
					label,
					branch,
					head,
					detached,
					locked,
					prunable,
					dirty,
					ahead,
					behind
				};
			}
			const check = cachedChecks.has(stanza) ? cachedChecks.get(stanza) : canonicalWorktreePath === canonicalRoot ? rootCheck : inspectGitCheckout(canonicalWorktreePath, deps, gitOptions);
			if (!check.ok) return {
				id,
				label,
				branch,
				head,
				detached,
				locked,
				prunable,
				dirty,
				ahead,
				behind
			};
			if (check.info.top !== canonicalWorktreePath || check.info.commonDir !== rootCommonDir || check.info.gitDir === rootCommonDir) {
				prunable = true;
				return {
					id,
					label,
					branch,
					head,
					detached,
					locked,
					prunable,
					dirty,
					ahead,
					behind
				};
			}
			const filters = deps.resolveDisabledFilterConfigArgs(canonicalWorktreePath, gitOptions);
			if (!filters.ok) return {
				id,
				label,
				branch,
				head,
				detached,
				locked,
				prunable,
				dirty,
				ahead,
				behind
			};
			try {
				dirty = deps.runGitText(canonicalWorktreePath, [
					"status",
					"--porcelain",
					"--untracked-files=normal"
				], [
					"-c",
					"diff.external=",
					...filters.args
				], gitOptions).length > 0;
			} catch {
				dirty = null;
			}
			options.onWorktree?.({
				id,
				branch,
				path: canonicalWorktreePath,
				headOid,
				defaultOid,
				ahead,
				dirty,
				filterArgs: filters.args
			});
			return {
				id,
				label,
				branch,
				head,
				detached,
				locked,
				prunable,
				dirty,
				ahead,
				behind
			};
		}),
		sources: {
			worktrees: "available",
			...truncated ? {
				worktreesTruncated: true,
				worktreesTotal: totalCount
			} : {}
		}
	};
}

// ../tools/dashboard/snapshot.mjs
const activeStates = /* @__PURE__ */ new Set([
	"reserved",
	"pending",
	"started"
]);
const terminalStates = /* @__PURE__ */ new Set([
	"completed",
	"cancelled",
	"failed"
]);
const assignmentStates = /* @__PURE__ */ new Set([...activeStates, ...terminalStates]);
const sessionSources = /* @__PURE__ */ new Set([
	"t3",
	"claude-hook",
	"antigravity-hook",
	"codex-hook"
]);
const runtimeHookSources = /* @__PURE__ */ new Set([
	"claude-hook",
	"antigravity-hook",
	"codex-hook"
]);
const sha256Pattern = /^[a-f0-9]{64}$/;
const ageLimit = 36e5;
const MIN_LEARNING_SAMPLES = 10;
const WILSON_Z_95 = 1.96;
const list = (value) => Array.isArray(value) ? value : [];
const text = (value) => typeof value === "string" && value.trim() ? value : void 0;
const poolIds = (value) => list(value).filter(text).map(normalizePoolId);
const iso = (value) => Number.isFinite(value) && Math.abs(value) <= 864e13 ? new Date(value).toISOString() : null;
function readBuildInfo() {
	const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
	return {
		upshotVersion: version,
		buildHash: null
	};
}
function keyed(records, key) {
	return new Map(list(records).filter((record) => text(record?.[key])).map((record) => [record[key], record]));
}
const MILESTONE_ORDER = new Map(MILESTONE_KINDS.map((kind, index) => [kind, index]));
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/g;
function earliestEpochMs(a, b) {
	if (a !== void 0 && b !== void 0) return Math.min(a, b);
	return a !== void 0 ? a : b;
}
function defaultMilestoneLabel(kind, { prNumber = null, sliceRef = null, planTitle = null, planName = null } = {}) {
	let candidate;
	if (kind === "pr-opened") candidate = prNumber ? `PR #${prNumber} opened` : sliceRef ? `PR opened · ${sliceRef}` : "PR opened";
	else if (kind === "ci-green") candidate = prNumber ? `CI green · PR #${prNumber}` : sliceRef ? `CI green · ${sliceRef}` : "CI green";
	else if (kind === "pr-merged") candidate = prNumber ? `PR #${prNumber} merged` : sliceRef ? `${sliceRef} merged` : "PR merged";
	else {
		const cleanTitle = typeof planTitle === "string" ? planTitle.replace(CONTROL_CHARS, "").trim().slice(0, 100) : "";
		const cleanName = typeof planName === "string" ? planName.replace(CONTROL_CHARS, "").trim().slice(0, 100) : "";
		candidate = cleanTitle ? `${cleanTitle} finished` : cleanName ? `${cleanName} finished` : "Plan finished";
	}
	const safe = sanitizeMilestoneLabel(candidate);
	if (safe !== void 0) return safe;
	return candidate.replace(CONTROL_CHARS, "").trim().slice(0, 120) || kind;
}
function deduplicateAndSortMilestones(rawMilestones) {
	const byExactKey = /* @__PURE__ */ new Map();
	for (const milestone of rawMilestones) {
		const baseKey = JSON.stringify([
			milestone.kind,
			milestone.at,
			milestone.plan ?? "",
			milestone.sliceRef ?? ""
		]);
		const exactKey = JSON.stringify([baseKey, milestone.prNumber ?? ""]);
		if (byExactKey.has(exactKey)) continue;
		if (milestone.prNumber !== null) {
			const noPrKey = JSON.stringify([baseKey, ""]);
			if (byExactKey.has(noPrKey)) byExactKey.delete(noPrKey);
		} else if ([...byExactKey.values()].some((existing) => existing.kind === milestone.kind && existing.at === milestone.at && existing.plan === milestone.plan && existing.sliceRef === milestone.sliceRef && existing.prNumber !== null)) continue;
		byExactKey.set(exactKey, milestone);
	}
	return [...byExactKey.values()].sort((a, b) => {
		const msDiff = Date.parse(a.at) - Date.parse(b.at);
		if (msDiff !== 0) return msDiff;
		const kindDiff = (MILESTONE_ORDER.get(a.kind) ?? 99) - (MILESTONE_ORDER.get(b.kind) ?? 99);
		if (kindDiff !== 0) return kindDiff;
		const planDiff = String(a.plan ?? "").localeCompare(String(b.plan ?? ""));
		if (planDiff !== 0) return planDiff;
		const sliceDiff = String(a.sliceRef ?? "").localeCompare(String(b.sliceRef ?? ""));
		if (sliceDiff !== 0) return sliceDiff;
		const prDiff = (a.prNumber ?? 0) - (b.prNumber ?? 0);
		if (prDiff !== 0) return prDiff;
		return String(a.label ?? "").localeCompare(String(b.label ?? ""));
	});
}
function projectPlans(entry, githubRepo, gitRoot, onPlans) {
	try {
		const { loaded, sources, historyAnchor } = loadProjectPlans(entry.path, { gitRoot });
		onPlans?.(loaded);
		if (!loaded) return {
			slices: null,
			sources
		};
		const declaredFields = sliceFields(loaded.indexText).fields;
		const history = historyAnchor?.commitOid ? readPlanHistory(entry.path, historyAnchor.commitOid, { fields: declaredFields }) : null;
		return {
			slices: buildSliceSnapshot(loaded, {
				project: entry.name,
				githubRepo: /^[\w-]+\/[\w.-]+$/.test(text(githubRepo) ?? "") ? githubRepo : void 0,
				history
			}),
			sources,
			history
		};
	} catch {
		return {
			slices: null,
			sources: {},
			history: null
		};
	}
}
function projectWorktrees(entry, gitRoot, onWorktree) {
	try {
		return inspectProjectWorktrees(entry?.path, {
			gitRoot,
			onWorktree
		});
	} catch {
		return {
			worktrees: [],
			sources: { worktrees: "unavailable" }
		};
	}
}
function pendingDecision(input) {
	const title = text(input?.title);
	if (!title) return void 0;
	return {
		title,
		detail: text(input.detail),
		checklist: list(input.checklist).filter(text)
	};
}
function evidenceAt(value, now) {
	if (iso(value) === null || value > now) return "unverified";
	return now - value >= ageLimit ? "stale" : "current";
}
function extractLearning(source) {
	const summary = text(source?.summary);
	if (!summary) return void 0;
	const detail = text(source?.detail);
	return detail ? {
		summary,
		detail
	} : { summary };
}
function validSha256(value) {
	return typeof value === "string" && sha256Pattern.test(value) ? value : void 0;
}
function finiteTime(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function recordTier(record) {
	if (record.kind !== "session") return 1;
	if (record.source === "t3") return 2;
	if (runtimeHookSources.has(record.source)) return 3;
	return 4;
}
function deduplicateRecords(latest, details, projectObservedAt, now) {
	const entries = latest.map((record) => {
		const task = details.get(record.id) ?? record;
		const observedAt = finiteTime(record.observedAt) ?? finiteTime(projectObservedAt);
		const startedAt = finiteTime(task?.startedAt) ?? finiteTime(record.startedAt);
		const endedAt = finiteTime(task?.endedAt) ?? finiteTime(record.endedAt);
		return {
			record,
			tier: recordTier(record),
			active: activeStates.has(record.state),
			terminal: terminalStates.has(record.state),
			activityEvidence: evidenceAt(record.observedAt ?? projectObservedAt, now),
			observedAt,
			startedAt,
			endedAt,
			sessionKey: validSha256(record.sessionKey),
			worktreeKey: validSha256(record.worktreeKey)
		};
	});
	const survivors = [];
	const suppressed = /* @__PURE__ */ new Set();
	for (let tier = 1; tier <= 4; tier += 1) for (const lower of entries) {
		if (lower.tier !== tier) continue;
		if (lower.tier === 1) {
			survivors.push(lower);
			continue;
		}
		if (survivors.some((higher) => {
			if (higher.tier >= lower.tier) return false;
			const higherActiveCurrent = higher.active && higher.activityEvidence === "current";
			if (lower.sessionKey && higher.sessionKey && lower.sessionKey === higher.sessionKey) {
				if (higherActiveCurrent) return true;
				if (higher.terminal) {
					const higherEnd = higher.endedAt ?? higher.observedAt;
					const lowerStart = lower.startedAt ?? lower.observedAt;
					if (higherEnd !== void 0 && lowerStart !== void 0 && higherEnd >= lowerStart) return true;
				}
			}
			if (lower.worktreeKey && higher.worktreeKey && lower.worktreeKey === higher.worktreeKey) {
				if (higherActiveCurrent) return true;
			}
			return false;
		})) suppressed.add(lower.record);
		else survivors.push(lower);
	}
	return latest.filter((record) => !suppressed.has(record));
}
function describeProject(entry, source, now, { taskDetails, onPlans, onWorktree, remember }) {
	const gitRoot = remember("root", () => inspectLocalGitRoot(entry?.path));
	const { slices, sources: planSources, history } = remember("plans", () => projectPlans(entry, source?.githubRepo, gitRoot, onPlans));
	const { worktrees, sources: worktreeSources } = remember("worktrees", () => projectWorktrees(entry, gitRoot, onWorktree));
	const byRef = keyed(slices?.slices, "ref");
	const planByName = new Map(list(slices?.plans).map((plan) => [plan.name, plan]));
	const planBySlug = new Map(list(slices?.plans).map((plan) => [plan.name.replace(/\.md$/, ""), plan]));
	const details = keyed(source?.tasks, "id");
	const candidates = keyed(source?.candidates, "routeId");
	const reasons = keyed(source?.decisions, "id");
	const records = list(source?.assignments);
	const validRecords = records.filter((record) => record && typeof record === "object" && !Array.isArray(record) && text(record.id) && assignmentStates.has(record.state));
	const taskTimestamps = /* @__PURE__ */ new Map();
	const planAttemptStarts = /* @__PURE__ */ new Map();
	const collectedMilestones = [];
	for (const record of validRecords) {
		const taskDetail = details.get(record.id);
		const prOpenedAt = earliestEpochMs(sanitizeOptionalEpochMs(record.prOpenedAt, now), sanitizeOptionalEpochMs(taskDetail?.prOpenedAt, now));
		const ciGreenAt = earliestEpochMs(sanitizeOptionalEpochMs(record.ciGreenAt, now), sanitizeOptionalEpochMs(taskDetail?.ciGreenAt, now));
		const existingMeta = taskTimestamps.get(record.id) ?? {
			prOpenedAt: void 0,
			ciGreenAt: void 0
		};
		existingMeta.prOpenedAt = earliestEpochMs(existingMeta.prOpenedAt, prOpenedAt);
		existingMeta.ciGreenAt = earliestEpochMs(existingMeta.ciGreenAt, ciGreenAt);
		taskTimestamps.set(record.id, existingMeta);
		if (record.kind === "session") continue;
		const rawSliceRef = taskDetail?.sliceRef !== void 0 ? taskDetail.sliceRef : record.sliceRef;
		const slice = byRef.get(rawSliceRef);
		const hasForeignSliceRef = rawSliceRef !== void 0 && rawSliceRef !== null && !slice;
		const attemptStartedAt = earliestEpochMs(sanitizeOptionalEpochMs(record.startedAt, now), sanitizeOptionalEpochMs(taskDetail?.startedAt, now));
		if (slice && attemptStartedAt !== void 0) {
			const startedIso = iso(attemptStartedAt);
			if (slice.state !== "proposed") slice.startedAt = earliestIso([slice.startedAt, startedIso]);
			let starts = planAttemptStarts.get(slice.plan);
			if (!starts) {
				starts = [];
				planAttemptStarts.set(slice.plan, starts);
			}
			starts.push(startedIso);
		}
		if (!hasForeignSliceRef) {
			for (const candidatePrOpen of [sanitizeOptionalEpochMs(record.prOpenedAt, now), sanitizeOptionalEpochMs(taskDetail?.prOpenedAt, now)]) if (candidatePrOpen !== void 0) collectedMilestones.push({
				kind: "pr-opened",
				at: iso(candidatePrOpen),
				plan: slice?.plan ?? null,
				sliceRef: slice?.ref ?? null,
				prNumber: null,
				label: defaultMilestoneLabel("pr-opened", { sliceRef: slice?.ref ?? null })
			});
			for (const candidateCiGreen of [sanitizeOptionalEpochMs(record.ciGreenAt, now), sanitizeOptionalEpochMs(taskDetail?.ciGreenAt, now)]) if (candidateCiGreen !== void 0) collectedMilestones.push({
				kind: "ci-green",
				at: iso(candidateCiGreen),
				plan: slice?.plan ?? null,
				sliceRef: slice?.ref ?? null,
				prNumber: null,
				label: defaultMilestoneLabel("ci-green", { sliceRef: slice?.ref ?? null })
			});
		}
	}
	if (slices) {
		for (const slice of slices.slices) if (slice.state === "merged" && slice.mergedAt) collectedMilestones.push({
			kind: "pr-merged",
			at: slice.mergedAt,
			plan: slice.plan,
			sliceRef: slice.ref,
			prNumber: slice.mergePr ?? null,
			label: defaultMilestoneLabel("pr-merged", {
				prNumber: slice.mergePr,
				sliceRef: slice.ref
			})
		});
		for (const plan of slices.plans) {
			const planSlices = slices.slices.filter((slice) => slice.plan === plan.name);
			const planHist = history?.plans?.get(plan.name) ?? null;
			plan.startedAt = earliestIso([
				plan.startedAt,
				...planSlices.flatMap((slice) => [slice.authorizedAt, slice.startedAt]),
				...planAttemptStarts.get(plan.name) ?? []
			]);
			plan.completedAt = computePlanCompletedAt(plan.state, planSlices, planHist);
			if (plan.completedAt) collectedMilestones.push({
				kind: "plan-finished",
				at: plan.completedAt,
				plan: plan.name,
				sliceRef: null,
				prNumber: null,
				label: defaultMilestoneLabel("plan-finished", {
					planTitle: plan.title,
					planName: plan.name
				})
			});
		}
	}
	for (const rawMilestone of list(source?.milestones)) {
		const clean = sanitizeMilestone(rawMilestone, now);
		if (!clean) continue;
		let resolvedPlan = null;
		let resolvedSliceRef = null;
		if (clean.sliceRef !== void 0) {
			const slice = byRef.get(clean.sliceRef);
			if (!slice) continue;
			if (clean.plan !== void 0) {
				const matchedPlan = planByName.get(clean.plan) ?? planBySlug.get(clean.plan);
				if (!matchedPlan || matchedPlan.name !== slice.plan) continue;
			}
			resolvedPlan = slice.plan;
			resolvedSliceRef = slice.ref;
		} else if (clean.plan !== void 0) {
			const matchedPlan = planByName.get(clean.plan) ?? planBySlug.get(clean.plan);
			if (!matchedPlan) continue;
			resolvedPlan = matchedPlan.name;
		} else if (clean.kind === "plan-finished") continue;
		const prNumber = clean.prNumber ?? null;
		const planMeta = resolvedPlan ? planByName.get(resolvedPlan) : null;
		const label = clean.label ?? defaultMilestoneLabel(clean.kind, {
			prNumber,
			sliceRef: resolvedSliceRef,
			planTitle: planMeta?.title ?? null,
			planName: resolvedPlan
		});
		collectedMilestones.push({
			kind: clean.kind,
			at: clean.at,
			plan: resolvedPlan,
			sliceRef: resolvedSliceRef,
			prNumber,
			label
		});
	}
	const milestones = deduplicateAndSortMilestones(collectedMilestones);
	const current = deduplicateRecords([...keyed(records, "id").values()].filter((record) => assignmentStates.has(record.state)), details, source?.observedAt, now);
	const observedAt = iso(source?.observedAt);
	const projectEvidence = evidenceAt(source?.observedAt, now);
	const hasSessionRecord = records.some((record) => record?.kind === "session");
	const assignmentSource = !Array.isArray(source?.assignments) ? "unavailable" : projectEvidence === "stale" ? "stale" : projectEvidence !== "current" || source.assignmentsComplete === false || hasSessionRecord || records.some((record) => !text(record?.id) || !assignmentStates.has(record.state)) ? "partial" : "available";
	const tasks = current.map((record) => {
		const task = details.get(record.id) ?? record;
		const candidate = candidates.get(record.routeId);
		const reason = reasons.get(record.id);
		const rawSliceRef = task?.sliceRef !== void 0 ? task.sliceRef : record.sliceRef;
		const slice = byRef.get(rawSliceRef);
		const sliceRef = slice?.ref ?? (typeof rawSliceRef === "string" && sliceRefPattern.test(rawSliceRef) ? rawSliceRef : void 0);
		const learning = extractLearning(task?.learning) ?? extractLearning(record.learning);
		const isSession = record.kind === "session";
		const sessionSource = isSession && typeof record.source === "string" && sessionSources.has(record.source) ? record.source : void 0;
		const preserved = taskTimestamps.get(record.id);
		const prOpenedAt = preserved?.prOpenedAt !== void 0 ? iso(preserved.prOpenedAt) : void 0;
		const ciGreenAt = preserved?.ciGreenAt !== void 0 ? iso(preserved.ciGreenAt) : void 0;
		return {
			...isSession ? {
				id: record.id,
				kind: "session"
			} : {},
			...taskDetails ? {
				id: record.id,
				attemptId: text(record.attemptId),
				note: text(record.note),
				noteAt: iso(record.noteAt) ?? void 0
			} : {},
			title: slice?.title ?? text(task?.title) ?? "Assignment",
			sliceRef,
			status: record.state,
			active: activeStates.has(record.state),
			activityEvidence: evidenceAt(record.observedAt ?? source.observedAt, now),
			assignmentObservedAt: iso(record.observedAt) ?? void 0,
			startedAt: iso(task?.startedAt),
			endedAt: iso(task?.endedAt),
			...prOpenedAt ? { prOpenedAt } : {},
			...ciGreenAt ? { ciGreenAt } : {},
			harness: text(candidate?.harness) ?? text(record.harness),
			model: text(record.actualModelId) ?? text(record.modelId),
			subscription: text(task?.subscription) ?? text(record.subscription),
			role: isSession ? "Session" : record.kind === "plan" ? "Planning" : record.kind === "review" ? "Review" : "Implementation",
			...sessionSource ? { source: sessionSource } : {},
			rationale: text(task?.rationale) ?? text(record.rationale) ?? (reason?.routeId === record.routeId ? text(reason?.reason?.code) : void 0),
			learning,
			poolIds: poolIds(record.poolIds)
		};
	});
	const progress = slices && {
		completed: slices.slices.filter((slice) => slice.state === "merged").length,
		total: slices.slices.length,
		inProgress: slices.slices.filter((slice) => slice.state === "in progress").length
	};
	return {
		project: {
			id: entry.id,
			name: entry.name,
			tasks,
			progress,
			activeCount: {
				coverage: assignmentSource === "available" ? "complete" : "incomplete",
				verified: tasks.filter((task) => task.active && task.activityEvidence === "current").length
			},
			decision: pendingDecision(source?.decision),
			sources: {
				plans: !slices ? "unavailable" : slices.problems.length ? "partial" : "available",
				...planSources,
				...worktreeSources,
				assignments: assignmentSource,
				assignmentsObservedAt: observedAt
			},
			worktrees,
			slices,
			milestones
		},
		reservations: current.filter((record) => activeStates.has(record.state) && evidenceAt(record.observedAt ?? source.observedAt, now) === "current").flatMap((record) => list(record.reservations).filter((hold) => text(hold?.id))),
		pools: poolIds(source?.poolIds)
	};
}
function joinCapacity(observed, projects, workspacePoolIds, now) {
	const mergedObserved = observed ? mergeCapacityEvidence(observed) : null;
	const projectHolds = projects.flatMap((project) => project.reservations).map((hold) => typeof hold?.poolId === "string" ? {
		...hold,
		poolId: normalizePoolId(hold.poolId)
	} : hold);
	const inputs = mergedObserved ? {
		...mergedObserved,
		now,
		reservations: [...list(mergedObserved.reservations), ...projectHolds]
	} : null;
	const canonical = /* @__PURE__ */ new Map();
	const pools = /* @__PURE__ */ new Map();
	const names = keyed(mergedObserved?.pools, "id");
	let status = mergedObserved ? "available" : "unavailable";
	const used = /* @__PURE__ */ new Set([...poolIds(workspacePoolIds), ...projects.flatMap(({ project, pools }) => [...pools, ...project.tasks.flatMap((task) => task.poolIds)])]);
	try {
		if (inputs) {
			for (const id of used) {
				const limits = capacityEvidence({
					...inputs,
					poolIds: [id]
				});
				canonical.set(id, limits.map((limit) => {
					const key = JSON.stringify([limit.poolId, limit.window]);
					const identity = describePoolIdentity(limit.poolId);
					const poolMeta = names.get(limit.poolId);
					const resolvedName = displayPoolName(limit.poolId, poolMeta?.name);
					const resolvedSub = text(poolMeta?.subscription) ?? identity.subscription;
					pools.set(key, {
						id: key,
						groupId: limit.poolId,
						provider: identity.provider,
						name: resolvedName,
						...resolvedSub ? { subscription: resolvedSub } : {},
						window: text(limit.window),
						remaining: limit.remaining,
						unit: text(limit.unit),
						reserved: limit.reserved,
						available: limit.available,
						observedAt: iso(limit.observedAt),
						resetAt: iso(limit.resetAt),
						stale: limit.stale
					});
					return key;
				}));
			}
			if ([...pools.values()].some((pool) => pool.remaining === null)) status = "partial";
		}
	} catch {
		canonical.clear();
		pools.clear();
		status = "unavailable";
	}
	for (const id of used) {
		if (canonical.has(id)) continue;
		canonical.set(id, [id]);
		const identity = describePoolIdentity(id);
		pools.set(id, {
			id,
			groupId: id,
			provider: identity.provider,
			...identity.name ? { name: identity.name } : {},
			...identity.subscription ? { subscription: identity.subscription } : {},
			remaining: null
		});
	}
	for (const { project, pools } of projects) {
		project.poolIds = [...new Set([...pools, ...project.tasks.flatMap((task) => task.poolIds)].flatMap((id) => canonical.get(id)))];
		for (const task of project.tasks) {
			const subscriptions = new Set(task.poolIds.map((id) => text(names.get(id)?.subscription)).filter(Boolean));
			if (task.subscription === void 0 && subscriptions.size === 1) [task.subscription] = subscriptions;
			task.poolIds = [...new Set(task.poolIds.flatMap((id) => canonical.get(id)))];
		}
	}
	return {
		pools: [...pools.values()],
		capacitySource: status
	};
}
function buildDashboardSnapshot(entries, evidence, projectId, now = Date.now(), { buildInfo = readBuildInfo(), taskDetails = false, onPlans, onWorktree, remember = (_part, read) => read() } = {}) {
	const sources = keyed(evidence?.projects, "id");
	const work = entries.map((entry) => describeProject(entry, sources.get(entry.id), now, {
		taskDetails,
		onPlans,
		onWorktree,
		remember
	}));
	const capacity = joinCapacity(evidence?.capacity, work, evidence?.workspacePoolIds, now);
	const projects = work.map((item) => item.project);
	const activeCount = {
		coverage: projects.length && projects.every((project) => project.activeCount.coverage === "complete") ? "complete" : "incomplete",
		verified: projects.reduce((sum, project) => sum + project.activeCount.verified, 0)
	};
	const { upshotVersion, buildHash } = buildInfo;
	return {
		version: 1,
		...upshotVersion ? { upshotVersion } : {},
		...buildHash ? { buildHash } : {},
		observedAt: iso(now),
		projectId,
		projects,
		activeCount,
		...capacity
	};
}
function wilsonInterval95(successes, samples) {
	if (samples === 0) return null;
	const proportion = successes / samples;
	const zSquaredOverN = WILSON_Z_95 * WILSON_Z_95 / samples;
	const midpoint = proportion + zSquaredOverN / 2;
	const halfWidth = WILSON_Z_95 * Math.sqrt((proportion * (1 - proportion) + zSquaredOverN / 4) / samples);
	const denom = 1 + zSquaredOverN;
	return {
		lower: Math.max(0, (midpoint - halfWidth) / denom),
		upper: Math.min(1, (midpoint + halfWidth) / denom)
	};
}
function summarizeLearningOutcomes(outcomes, { enabled = false, chosen = false } = {}) {
	const projectCounts = /* @__PURE__ */ new Map();
	const groupMap = /* @__PURE__ */ new Map();
	for (const entry of list(outcomes)) {
		if (!entry || typeof entry !== "object") continue;
		const projectId = text(entry.projectId);
		if (projectId) projectCounts.set(projectId, (projectCounts.get(projectId) ?? 0) + 1);
		const host = text(entry.host) ?? null;
		const groupKey = JSON.stringify([
			entry.role,
			entry.taskClass,
			entry.difficulty,
			host
		]);
		let group = groupMap.get(groupKey);
		if (!group) {
			group = {
				role: entry.role,
				taskClass: entry.taskClass,
				difficulty: entry.difficulty,
				host,
				candidates: /* @__PURE__ */ new Map()
			};
			groupMap.set(groupKey, group);
		}
		let candidate = group.candidates.get(entry.modelRevision);
		if (!candidate) {
			candidate = {
				modelRevision: entry.modelRevision,
				samples: 0,
				firstPassAccepted: 0,
				cancellations: 0,
				infrastructureFailures: 0
			};
			group.candidates.set(entry.modelRevision, candidate);
		}
		if (entry.result === "cancelled") candidate.cancellations += 1;
		else if (entry.result === "infrastructure-failure") candidate.infrastructureFailures += 1;
		else {
			candidate.samples += 1;
			if (entry.firstPassAccepted) candidate.firstPassAccepted += 1;
		}
	}
	const groups = [...groupMap.values()].map((group) => {
		const candidates = [...group.candidates.values()].map((candidate) => ({
			...candidate,
			rate: candidate.samples > 0 ? candidate.firstPassAccepted / candidate.samples : null,
			interval: wilsonInterval95(candidate.firstPassAccepted, candidate.samples)
		})).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.samples - a.samples || String(a.modelRevision).localeCompare(String(b.modelRevision)));
		let preferredModelRevision = null;
		let reason;
		if (!enabled) reason = "disabled";
		else if (candidates.length < 2) reason = "fewer-than-two-candidates";
		else if (candidates.some((c) => c.samples < MIN_LEARNING_SAMPLES)) reason = "insufficient-samples";
		else {
			const winner = candidates.find((candidate) => candidates.every((other) => candidate === other || candidate.interval.lower > other.interval.upper));
			if (winner) {
				preferredModelRevision = winner.modelRevision;
				reason = "higher-first-pass-acceptance";
			} else reason = "overlapping-intervals";
		}
		return {
			role: group.role,
			taskClass: group.taskClass,
			difficulty: group.difficulty,
			host: group.host,
			preferredModelRevision,
			reason,
			candidates
		};
	}).sort((a, b) => String(a.role).localeCompare(String(b.role)) || String(a.taskClass).localeCompare(String(b.taskClass)) || String(a.difficulty).localeCompare(String(b.difficulty)) || String(a.host ?? "").localeCompare(String(b.host ?? "")));
	const projectIds = [...projectCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([projectId, count]) => ({
		projectId,
		count
	}));
	return {
		enabled: Boolean(enabled),
		chosen: Boolean(chosen),
		totalOutcomes: list(outcomes).length,
		minSamples: MIN_LEARNING_SAMPLES,
		projectIds,
		groups,
		error: null
	};
}
async function readLearningInsights(home, openStore) {
	try {
		const state = (openStore ?? null)(home).inspect();
		return summarizeLearningOutcomes(state.outcomes, {
			enabled: state.enabled,
			chosen: state.chosen
		});
	} catch (error) {
		return {
			enabled: false,
			chosen: false,
			totalOutcomes: 0,
			minSamples: MIN_LEARNING_SAMPLES,
			projectIds: [],
			groups: [],
			error: text(error?.message) ?? "Could not read local learning store."
		};
	}
}
function readSafeJsonFile(filePath, label) {
	const stat = lstatSync(filePath, { throwIfNoEntry: false });
	if (!stat) return {
		present: false,
		raw: null,
		revision: null,
		error: null
	};
	if (!stat.isFile() || stat.nlink !== 1) return {
		present: true,
		raw: null,
		revision: null,
		error: `Refused ${label}: symlinks and hardlinks are not allowed.`
	};
	const bytes = readFileSync(filePath);
	const revision = createHash("sha256").update(bytes).digest("hex");
	try {
		return {
			present: true,
			raw: JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")),
			revision,
			error: null
		};
	} catch (error) {
		return {
			present: true,
			raw: null,
			revision,
			error: `${label}: ${error.message}`
		};
	}
}
function readRoutingInsights(entries, home, now) {
	let personal = null;
	let personalRaw = null;
	let personalRevision = null;
	let personalError = null;
	try {
		const personalDir = join(canonicalPath(home), ".upshot-routing");
		const dirStat = lstatSync(personalDir, { throwIfNoEntry: false });
		if (dirStat && !dirStat.isDirectory()) personalError = "Refused personal routing preferences directory: symlinks are not allowed.";
		else if (dirStat) {
			const read = readSafeJsonFile(join(personalDir, "preferences.json"), "personal routing preferences");
			personalRevision = read.revision;
			personalRaw = read.raw;
			if (read.error) personalError = read.error;
			else if (read.present) try {
				personal = parseRoutingPreferences(read.raw, "personal");
			} catch (error) {
				personalError = error.message;
			}
		}
	} catch (error) {
		personalError = text(error?.message) ?? "Could not read personal routing preferences.";
	}
	const projects = list(entries).map((entry) => {
		let project = null;
		let projectError = null;
		try {
			if (lstatSync(entry.path, { throwIfNoEntry: false })) {
				if (canonicalPath(entry.path) !== entry.path) projectError = `Refused ${PROJECT_PREFERENCES_FILE}: project root path is not canonical.`;
				else {
					const read = readSafeJsonFile(join(entry.path, PROJECT_PREFERENCES_FILE), PROJECT_PREFERENCES_FILE);
					if (read.error) projectError = read.error;
					else if (read.present) try {
						project = parseRoutingPreferences(read.raw, "project");
					} catch (error) {
						projectError = error.message;
					}
				}
			}
		} catch (error) {
			projectError = text(error?.message) ?? `Could not read ${".upshot-routing.json"}.`;
		}
		const effective = mergeRoutingPreferences({
			personal,
			project,
			now
		});
		return {
			id: entry.id,
			name: entry.name,
			project,
			projectError,
			effective
		};
	});
	return {
		personal,
		personalRaw,
		personalRevision,
		personalError,
		projects
	};
}
async function buildDashboardInsights(entries, home = homedir(), now = Date.now(), { openLearningStore } = {}) {
	const [learning, routing] = await Promise.all([readLearningInsights(home, openLearningStore), Promise.resolve(readRoutingInsights(entries, home, now))]);
	return {
		learning,
		routing,
		profiles: PROFILES.map((row) => ({ ...row }))
	};
}

// ../tools/dashboard/ui-prefs.mjs
const DEFAULT_UI_PREFS = Object.freeze({
	refreshIntervalSec: 60,
	timeZoneMode: "local",
	defaultOpenOnly: true,
	defaultView: "list"
});
const ALLOWED_KEYS = /* @__PURE__ */ new Set([
	"version",
	"refreshIntervalSec",
	"timeZoneMode",
	"defaultOpenOnly",
	"defaultView"
]);
const ALLOWED_REFRESH_INTERVALS = /* @__PURE__ */ new Set([
	0,
	30,
	60,
	300
]);
const ALLOWED_TIME_ZONE_MODES = /* @__PURE__ */ new Set(["local", "utc"]);
const ALLOWED_VIEWS = /* @__PURE__ */ new Set([
	"list",
	"board",
	"graph",
	"timeline"
]);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");
function uiPrefsPath(store) {
	return join(store, "ui-prefs.json");
}
function assertSafeUiPrefsFile(filePath) {
	const stat = lstatSync(filePath, { throwIfNoEntry: false });
	if (!stat) return null;
	if (!stat.isFile() || stat.nlink !== 1) throw new Error("Unsafe dashboard UI preferences file.");
	if (process.platform !== "win32" && (stat.mode & 63) !== 0) throw new Error("Unsafe dashboard UI preferences file permissions.");
	return stat;
}
function validateUiPrefs(input) {
	if (!isObject(input)) throw new TypeError("UI preferences must be an object.");
	for (const key of Object.keys(input)) if (!ALLOWED_KEYS.has(key)) throw new TypeError(`UI preferences: unknown field "${key}".`);
	if (input.version !== void 0 && input.version !== 1) throw new TypeError("UI preferences: version must be 1.");
	const prefs = { ...DEFAULT_UI_PREFS };
	if (input.refreshIntervalSec !== void 0) {
		if (!ALLOWED_REFRESH_INTERVALS.has(input.refreshIntervalSec)) throw new TypeError("UI preferences: refreshIntervalSec must be 0, 30, 60, or 300.");
		prefs.refreshIntervalSec = input.refreshIntervalSec;
	}
	if (input.timeZoneMode !== void 0) {
		if (!ALLOWED_TIME_ZONE_MODES.has(input.timeZoneMode)) throw new TypeError("UI preferences: timeZoneMode must be \"local\" or \"utc\".");
		prefs.timeZoneMode = input.timeZoneMode;
	}
	if (input.defaultOpenOnly !== void 0) {
		if (typeof input.defaultOpenOnly !== "boolean") throw new TypeError("UI preferences: defaultOpenOnly must be a boolean.");
		prefs.defaultOpenOnly = input.defaultOpenOnly;
	}
	if (input.defaultView !== void 0) {
		if (!ALLOWED_VIEWS.has(input.defaultView)) throw new TypeError("UI preferences: defaultView must be list, board, graph, or timeline.");
		prefs.defaultView = input.defaultView;
	}
	return prefs;
}
function readUiPrefs(store) {
	const dir = privateDirectory(store, false);
	if (!dir) return {
		prefs: { ...DEFAULT_UI_PREFS },
		revision: null
	};
	const filePath = uiPrefsPath(dir);
	if (!assertSafeUiPrefsFile(filePath)) return {
		prefs: { ...DEFAULT_UI_PREFS },
		revision: null
	};
	const raw = readFileSync(filePath);
	const revision = sha256(raw);
	let parsed;
	try {
		parsed = JSON.parse(raw.toString("utf8").replace(/^\uFEFF/, ""));
	} catch (error) {
		throw new TypeError(`UI preferences: invalid JSON (${error.message}).`, { cause: error });
	}
	return {
		prefs: validateUiPrefs(parsed),
		revision
	};
}
function writeUiPrefs(store, input, expectedRevision) {
	const prefs = validateUiPrefs(input);
	const filePath = uiPrefsPath(privateDirectory(store, true));
	const currentRevision = assertSafeUiPrefsFile(filePath) ? sha256(readFileSync(filePath)) : null;
	if (expectedRevision !== void 0 && currentRevision !== expectedRevision) {
		const conflict = /* @__PURE__ */ new Error("UI preferences changed on disk since last load.");
		conflict.code = "REVISION_CONFLICT";
		conflict.currentRevision = currentRevision;
		throw conflict;
	}
	const serialized = JSON.stringify({
		version: 1,
		...prefs
	}, null, 2) + "\n";
	writePrivate(filePath, serialized);
	return {
		prefs,
		revision: sha256(Buffer.from(serialized, "utf8"))
	};
}

// ../tools/routing/learning.mjs
const MIN_SAMPLES = 10;
const Z_95 = 1.96;
const APPLICATION_ID = 0x5550534c;
const RESULTS = /* @__PURE__ */ new Set([
	"accepted",
	"rejected",
	"cancelled",
	"infrastructure-failure"
]);
const CONFIDENCE_LEVELS = /* @__PURE__ */ new Set([
	"low",
	"medium",
	"high"
]);
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;
const EFFORT_SUFFIXES = [
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
const OPEN_STATES = /* @__PURE__ */ new Set([
	"reserved",
	"pending",
	"started"
]);
function identifier(value, field) {
	if (typeof value !== "string" || !IDENTIFIER.test(value)) throw new TypeError(`Expected an opaque identifier for ${field}`);
	return value;
}
function modelRevision({ modelProvider, modelId } = {}) {
	if (typeof modelProvider !== "string" || typeof modelId !== "string") return null;
	const revision = `${modelProvider}:${modelId}`;
	return IDENTIFIER.test(revision) ? revision : null;
}
function withoutEffort(id) {
	const suffix = EFFORT_SUFFIXES.find((value) => id.endsWith(`-${value}`));
	return suffix ? id.slice(0, -(suffix.length + 1)) : id;
}
function sameDispatchedModel(dispatchedModelId, executedModelId) {
	return typeof dispatchedModelId === "string" && typeof executedModelId === "string" && withoutEffort(dispatchedModelId) === withoutEffort(executedModelId);
}
function count(value, field, minimum = 0) {
	if (!Number.isSafeInteger(value) || value < minimum) throw new TypeError(`Expected an integer of at least ${minimum} for ${field}`);
	return value;
}
function workClass({ role, taskClass, difficulty }) {
	return {
		role: identifier(role, "role"),
		taskClass: identifier(taskClass, "taskClass"),
		difficulty: identifier(difficulty, "difficulty")
	};
}
function measuredUsage({ amount, unit, confidence }) {
	if (!Number.isFinite(amount) || amount < 0 || !CONFIDENCE_LEVELS.has(confidence)) throw new TypeError("Expected nonnegative measured usage and a confidence level");
	return {
		amount,
		unit: identifier(unit, "usage.unit"),
		confidence
	};
}
function outcomeRecord(input) {
	const { result, elapsedMs, usage } = input;
	if (!RESULTS.has(result)) throw new TypeError("Expected a terminal task result");
	const attemptedWork = result === "accepted" || result === "rejected";
	const attempts = count(input.attempts, "attempts", attemptedWork ? 1 : 0);
	const rework = count(input.rework, "rework");
	const entry = {
		...workClass(input),
		projectId: identifier(input.projectId, "projectId"),
		taskId: identifier(input.taskId, "taskId"),
		modelRevision: identifier(input.modelRevision, "modelRevision"),
		result,
		attempts,
		rework,
		firstPassAccepted: result === "accepted" && attempts === 1 && rework === 0
	};
	if (elapsedMs !== void 0) entry.elapsedMs = count(elapsedMs, "elapsedMs");
	if (usage !== void 0) entry.usage = measuredUsage(usage);
	return entry;
}
function enabled(db) {
	return db.prepare("SELECT enabled FROM settings WHERE id = 1").get().enabled === 1;
}
function outcomes(db) {
	return db.prepare("SELECT outcome FROM outcomes ORDER BY project, task").all().map(({ outcome }) => outcomeRecord(JSON.parse(outcome)));
}
function interval95(successes, samples) {
	if (samples === 0) return null;
	const rate = successes / samples;
	const variance = Z_95 * Z_95 / samples;
	const center = rate + variance / 2;
	const margin = Z_95 * Math.sqrt((rate * (1 - rate) + variance / 4) / samples);
	return {
		lower: Math.max(0, (center - margin) / (1 + variance)),
		upper: Math.min(1, (center + margin) / (1 + variance))
	};
}
function comparison(history, request) {
	const { role, taskClass, difficulty } = workClass(request);
	const { modelRevisions } = request;
	if (!Array.isArray(modelRevisions)) throw new TypeError("Expected a list of model revisions");
	const candidates = new Map(modelRevisions.map((value) => {
		const modelRevision = identifier(value, "modelRevision");
		return [modelRevision, {
			modelRevision,
			samples: 0,
			firstPassAccepted: 0,
			cancellations: 0,
			infrastructureFailures: 0
		}];
	}));
	for (const entry of history) {
		const candidate = candidates.get(entry.modelRevision);
		if (!candidate || entry.role !== role || entry.taskClass !== taskClass || entry.difficulty !== difficulty) continue;
		if (entry.result === "cancelled") candidate.cancellations += 1;
		else if (entry.result === "infrastructure-failure") candidate.infrastructureFailures += 1;
		else {
			candidate.samples += 1;
			if (entry.firstPassAccepted) candidate.firstPassAccepted += 1;
		}
	}
	const statistics = [...candidates.values()].map((candidate) => ({
		...candidate,
		interval: interval95(candidate.firstPassAccepted, candidate.samples)
	}));
	const undecided = {
		preferredModelRevision: null,
		candidates: statistics
	};
	if (statistics.length < 2) return {
		...undecided,
		reason: "fewer-than-two-candidates"
	};
	if (statistics.some(({ samples }) => samples < MIN_SAMPLES)) return {
		...undecided,
		reason: "insufficient-samples"
	};
	const preferred = statistics.find((candidate) => statistics.every((other) => candidate === other || candidate.interval.lower > other.interval.upper));
	if (!preferred) return {
		...undecided,
		reason: "overlapping-intervals"
	};
	return {
		...undecided,
		preferredModelRevision: preferred.modelRevision,
		reason: "higher-first-pass-acceptance"
	};
}
function fileState(path) {
	return lstatSync(path, { throwIfNoEntry: false });
}
function rejectLinkedFile(path) {
	const state = fileState(path);
	if (state && (!state.isFile() || state.nlink !== 1)) throw new Error("Unsafe learning database path");
	return state;
}
function ensureSchema(db, create) {
	const { user_version: version } = db.prepare("PRAGMA user_version").get();
	const { application_id: applicationId } = db.prepare("PRAGMA application_id").get();
	if (applicationId === APPLICATION_ID && version === 1) return;
	const existing = db.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get();
	if (!create || applicationId !== 0 || version !== 0 || existing) throw new Error("Unsupported learning database schema");
	db.exec(`
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL);
    INSERT INTO settings VALUES (1, 0);
    CREATE TABLE outcomes (
      project TEXT NOT NULL,
      task TEXT NOT NULL,
      outcome TEXT NOT NULL,
      PRIMARY KEY (project, task)
    ) WITHOUT ROWID;
    PRAGMA application_id = ${APPLICATION_ID};
    PRAGMA user_version = 1;
  `);
}
function openLearningStore(homeDirectory = homedir()) {
	if (!isAbsolute(homeDirectory)) throw new TypeError("Expected an absolute user home directory");
	const directory = join(realpathSync(homeDirectory), ".upshot-learning");
	const file = join(directory, "outcomes.sqlite");
	function access(action, empty, { write = false, create = false } = {}) {
		if (create) mkdirSync(directory, {
			recursive: true,
			mode: 448
		});
		const root = fileState(directory);
		if (root && (!root.isDirectory() || process.platform !== "win32" && (root.mode & 63) !== 0)) throw new Error("Expected a private learning directory");
		if (!rejectLinkedFile(file) && !create) return empty;
		for (const suffix of [
			"-journal",
			"-wal",
			"-shm"
		]) rejectLinkedFile(file + suffix);
		const db = new DatabaseSync(file, { readOnly: !write });
		try {
			db.exec("PRAGMA busy_timeout = 5000");
			if (write) db.exec("PRAGMA secure_delete = ON; BEGIN IMMEDIATE");
			else db.exec("BEGIN");
			ensureSchema(db, create);
			const result = action(db);
			db.exec("COMMIT");
			return result;
		} finally {
			db.close();
		}
	}
	function save(input) {
		return access((db) => {
			if (!enabled(db)) return "disabled";
			const entry = outcomeRecord(input);
			const { changes } = db.prepare("INSERT INTO outcomes VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(entry.projectId, entry.taskId, JSON.stringify(entry));
			return changes === 1 ? "recorded" : "duplicate";
		}, "disabled", { write: true });
	}
	return {
		setEnabled(value) {
			if (typeof value !== "boolean") throw new TypeError("Expected a boolean learning preference");
			access((db) => db.prepare("UPDATE settings SET enabled = ? WHERE id = 1").run(Number(value)), void 0, {
				write: true,
				create: true
			});
		},
		inspect() {
			return access((db) => ({
				enabled: enabled(db),
				chosen: true,
				outcomes: outcomes(db)
			}), {
				enabled: false,
				chosen: false,
				outcomes: []
			});
		},
		record: save,
		settle({ assignments, ...input }) {
			if (!Array.isArray(assignments)) throw new TypeError("Expected the run assignment ledger");
			const attempts = assignments.filter((record) => record.id === input.taskId);
			if (attempts.some((record) => OPEN_STATES.has(record.state))) throw new Error("Settle a task only after its attempts settle");
			const final = attempts.at(-1);
			if ((input.result === "accepted" || input.result === "rejected") && final?.state !== "completed") throw new Error(`Settle a ${input.result} task only when its last attempt completed`);
			if (!final) return {
				status: "skipped",
				reason: "no-attempt"
			};
			const revision = modelRevision(final);
			if (revision === null) return {
				status: "skipped",
				reason: "model-revision-unknown"
			};
			if (typeof final.actualModelId !== "string") return {
				status: "skipped",
				reason: "executed-model-unknown"
			};
			if (!sameDispatchedModel(final.modelId, final.actualModelId)) return {
				status: "skipped",
				reason: "executed-model-differs"
			};
			const outcome = {
				...input,
				modelRevision: revision,
				attempts: attempts.length
			};
			for (const field of ["elapsedMs", "usage"]) if (outcome[field] === void 0) delete outcome[field];
			return { status: save(outcome) };
		},
		correct(input) {
			const entry = outcomeRecord(input);
			return access((db) => db.prepare("UPDATE outcomes SET outcome = ? WHERE project = ? AND task = ?").run(JSON.stringify(entry), entry.projectId, entry.taskId).changes === 1, false, { write: true });
		},
		forgetProject(projectId) {
			identifier(projectId, "projectId");
			return access((db) => db.prepare("DELETE FROM outcomes WHERE project = ?").run(projectId).changes, 0, { write: true });
		},
		reset() {
			return access((db) => db.prepare("DELETE FROM outcomes").run().changes, 0, { write: true });
		},
		compare(request) {
			const off = {
				preferredModelRevision: null,
				reason: "disabled",
				candidates: []
			};
			return access((db) => enabled(db) ? comparison(outcomes(db), request) : off, off);
		}
	};
}

export { antigravityRoutingEvidence as C, readLocalJson as D, privateDirectory as E, antigravityGroupFor as S, openRegistry as T, normalizePoolId as _, buildDashboardSnapshot as a, allowanceCost as b, buildSliceSnapshot as c, runGitText as d, safePlanSource as f, listCapacity as g, describePoolIdentity as h, buildDashboardInsights as i, isLocalPath as l, clearCapacity as m, readUiPrefs as n, parseWorktreePorcelainZ as o, readObservations as p, writeUiPrefs as r, parseRoutingPreferences as s, openLearningStore as t, loadProjectPlans as u, readPersistedCapacity as v, canonicalPath as w, codexRoutingEvidence as x, saveCapacity as y };