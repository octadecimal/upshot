import { C as number, D as string, E as strictObject, N as uuid, b as literal, g as discriminatedUnion, h as custom, j as unknown, k as tuple, l as datetime, m as boolean, p as array, u as _enum, w as object } from "./zod.mjs";
import { Ar as buildInfoSchema, B as checkPlanDocs, Dt as openLearningStore, Er as timeSchema, G as activitySliceRef, H as sliceFields, J as sampleHealthSchema, Jn as graphSchema, L as sliceViewCode, Qn as projectSectionSchema, Qt as quotaPoolSchema, R as loadPlans, Sr as planNameSchema, U as activityPlanSchema, V as parsePlans, W as activityReportSchema, Yn as milestoneSchema, Zn as planSchema, _t as antigravityRoutingEvidence, at as PROJECT_PREFERENCES_FILE, br as hashSchema, ct as parseRoutingPreferences, dr as plainText, en as quotaSectionSchema, er as sliceReportSchema, et as PROFILES, fr as planContentSchema, gr as planStateSchema, hr as planSliceSchema, ir as worktreeSchema, kt as capacityEvidence$1, nr as sourcesSchema, rr as taskSchema$1, st as mergeRoutingPreferences, tn as quotaWindowSchema, tr as sliceSchema, vn as HISTORY_AGE, vr as countSchema, vt as claudeRoutingEvidence, wn as historyEvidence, xt as codexCapacity, yr as executionEnvironmentSchema, z as statusSlices } from "./library.mjs";
import { i as runGitText, t as gitRegistrationRoot } from "./programs.mjs";
import { A as prSetKey, B as resolveRemoteCommit, F as loadProjectPlans, H as safePlanSource, I as readDefaultPlanTexts, L as resolveCommit, M as COMMIT_OID, N as inspectLocalGitRoot, O as parseAuthorizedOnUtc, P as isLocalPath, R as resolveDefaultRef, V as revListCounts, j as readPlanHistory, z as resolveDisabledFilterConfigArgs } from "./machines.mjs";
import { a as Ir } from "./vendor.mjs";
import { homedir } from "node:os";
import fs, { constants, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, normalize, posix, relative, resolve, sep } from "node:path";
import { setTimeout } from "node:timers/promises";
import { lstat, open, opendir } from "node:fs/promises";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";

// server/build-info/index.ts
function readBuildInfo$1(folder) {
	const record = JSON.parse(fs.readFileSync(join(folder, "build.json"), "utf8"));
	return buildInfoSchema.parse(record);
}

// server/private-folder/index.ts
const PARTS = [".upshot-dashboard", "app"];
const ONLY_THE_OWNER = 63;
const isWindows = process.platform === "win32";
const ATTEMPT_PAUSE = 5;
const MOST_ATTEMPTS = 200;
const pauseCell = new Int32Array(new SharedArrayBuffer(4));
function openPrivateFolder(home, { create }) {
	let path = fs.realpathSync.native(home);
	for (const part of PARTS) {
		path = join(path, part);
		if (!privateDirectory$1(path, create)) return null;
	}
	const file = (name) => join(path, name);
	return {
		path,
		file,
		read(name) {
			return patiently(() => isPrivateFile(file(name)) ? fs.readFileSync(file(name), "utf8") : null);
		},
		write(name, text) {
			isPrivateFile(file(name));
			const pending = file(`${name}.${randomUUID()}.tmp`);
			try {
				fs.writeFileSync(pending, text, {
					mode: 384,
					flag: "wx"
				});
				replace(pending, file(name));
			} finally {
				removeFile(pending);
			}
		},
		ensure(name) {
			try {
				fs.writeFileSync(file(name), "", {
					mode: 384,
					flag: "wx"
				});
			} catch (error) {
				if (!isPrivateFile(file(name))) throw error;
			}
		},
		emptyFolder() {
			const folder = file("empty");
			privateDirectory$1(folder, true);
			return folder;
		}
	};
}
function readLegacyServer(home) {
	let folder = fs.realpathSync.native(home);
	for (const name of [
		".upshot-dashboard",
		"preview",
		"state"
	]) {
		folder = join(folder, name);
		if (!privateDirectory$1(folder, false)) return null;
	}
	const path = join(folder, "server-info");
	if (!isPrivateFile(path)) return null;
	if (fs.lstatSync(path).size > 65536) throw new Error("Oversized server record.");
	return fs.readFileSync(path, "utf8");
}
function privateDirectory$1(path, create) {
	if (create) fs.mkdirSync(path, {
		mode: 448,
		recursive: true
	});
	const status = fs.lstatSync(path, { throwIfNoEntry: false });
	if (status === void 0) return false;
	if (!status.isDirectory() || openToOthers(status)) throw new Error(`${path} must be a folder that only you can use.`);
	return true;
}
function isPrivateFile(path) {
	const status = fs.lstatSync(path, { throwIfNoEntry: false });
	if (status === void 0) return false;
	if (!status.isFile() || status.nlink !== 1 || openToOthers(status)) throw new Error(`${path} must be a file that only you can use.`);
	return true;
}
function openToOthers(status) {
	return !isWindows && ((status.mode & ONLY_THE_OWNER) !== 0 || status.uid !== process.getuid?.());
}
function replace(from, to) {
	patiently(() => {
		fs.renameSync(from, to);
	});
}
function removeFile(path) {
	patiently(() => {
		try {
			fs.unlinkSync(path);
		} catch (error) {
			if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
		}
	});
}
function patiently(action) {
	for (let attempt = 1;; attempt += 1) try {
		return action();
	} catch (error) {
		if (!(isWindows && error instanceof Error && "code" in error && (error.code === "EPERM" || error.code === "EBUSY" || error.code === "EACCES")) || attempt === MOST_ATTEMPTS) throw error;
		Atomics.wait(pauseCell, 0, 0, ATTEMPT_PAUSE);
	}
}

// server/lock/index.ts
const SQLITE_BUSY = 5;
const LOOK_AGAIN = 50;
function takeLock(folder, name = "server.lock") {
	folder.ensure(name);
	const database = new DatabaseSync(folder.file(name));
	try {
		database.exec("BEGIN EXCLUSIVE");
	} catch (error) {
		database.close();
		if (error instanceof Error && "errcode" in error && error.errcode === SQLITE_BUSY) return null;
		throw error;
	}
	return () => {
		database.close();
	};
}
async function waitForLock(folder, name, limit) {
	const end = performance.now() + limit;
	for (;;) {
		const release = takeLock(folder, name);
		if (release !== null || performance.now() >= end) return release;
		await setTimeout(LOOK_AGAIN);
	}
}

// server/library/input.ts
const recordSchema = custom((value) => value !== null && typeof value === "object" && !Array.isArray(value));
const arraySchema = custom(Array.isArray);
function errorCode(error) {
	return error instanceof Error && "code" in error ? error.code : void 0;
}
function errorMessage(error) {
	return error instanceof Error ? error.message : String(error);
}
function formatValue(value) {
	if (value === null || typeof value !== "object") return String(value);
	const items = arraySchema.safeParse(value).data;
	if (items) return items.map((item) => item == null ? "" : formatValue(item)).join(",");
	return Object.prototype.toString.call(value);
}

// server/library/registry.ts
const registrationSchema$1 = object({
	version: literal(1),
	id: string(),
	path: string(),
	name: string(),
	generation: uuid().optional()
});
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
	if (!status) {
		if (create) throw new Error("Unsafe dashboard directory.");
		return null;
	}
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
const sleepCell$2 = new Int32Array(new SharedArrayBuffer(4));
function pauseMs$2(ms) {
	Atomics.wait(sleepCell$2, 0, 0, ms);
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
			const code = error instanceof Error && "code" in error ? error.code : void 0;
			if (!(process.platform === "win32" && (code === "EPERM" || code === "EBUSY")) || attempt >= 4) throw error;
			pauseMs$2(10 * 2 ** attempt);
		}
	} finally {
		rmSync(pending, { force: true });
	}
}
function isUncPath$1(path) {
	return path.startsWith("\\\\") || /^[\\/]{2}/.test(path);
}
function gitPaths(input) {
	if (typeof input !== "string" || !input.trim()) return null;
	if (isUncPath$1(input)) throw new Error("Expected a local path.");
	const requested = resolve(input);
	if (isUncPath$1(requested)) throw new Error("Expected a local path.");
	let path;
	try {
		path = canonicalPath(requested);
	} catch {
		return null;
	}
	if (isUncPath$1(path)) throw new Error("Expected a local path.");
	if (!statIfPresent(path)?.isDirectory()) return null;
	let output;
	try {
		output = runGitText(path, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel",
			"--git-dir",
			"--git-common-dir"
		], [], { maxBuffer: 1048576 });
	} catch {
		return null;
	}
	const [rawTop, rawGitDir, rawCommon] = output.trimEnd().split(/\r?\n/);
	if (!rawTop || !rawGitDir || !rawCommon) return null;
	if (isUncPath$1(rawTop) || isUncPath$1(rawGitDir) || isUncPath$1(rawCommon)) return null;
	try {
		const top = canonicalPath(rawTop);
		const gitDir = canonicalPath(rawGitDir);
		const common = canonicalPath(rawCommon);
		if (isUncPath$1(top) || isUncPath$1(gitDir) || isUncPath$1(common)) return null;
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
	let top;
	try {
		top = gitRegistrationRoot(path).replace(/\r?\n$/, "");
	} catch {
		throw new Error("Could not verify the local Git repository root.");
	}
	if (canonicalPath(top) !== path) throw new Error("Expected a local Git repository root.");
	return path;
}
function openRegistry(home = homedir()) {
	const store = join(canonicalPath(home), ".upshot-dashboard");
	const directory = join(store, "projects");
	function record(name) {
		const input = readLocalJson(join(directory, name));
		if (input === null) throw new TypeError("Cannot destructure property 'version' of 'readLocalJson(...)' as it is null.");
		const entry = registrationSchema$1.safeParse(input).data;
		if (!entry?.path || resolve(entry.path) !== entry.path || entry.id !== idFor(entry.path) || name !== entry.id + ".json") throw new Error("Invalid dashboard registration.");
		return entry;
	}
	function records() {
		if (!privateDirectory(store) || !privateDirectory(directory)) return [];
		return readdirSync(directory).filter((name) => entryName.test(name)).sort().map(record);
	}
	function list() {
		return records().map(({ id, path, name }) => ({
			id,
			path,
			name
		}));
	}
	function change(action) {
		const release = takeLock(openPrivateFolder(home, { create: true }), "registrations.lock");
		if (release === null) throw new Error("Registrations are changing. Try again.");
		try {
			return action();
		} finally {
			release();
		}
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
		return change(() => {
			const existing = list().find((entry) => entry.path === path);
			if (existing) return existing;
			const label = name?.trim();
			const entry = {
				id: idFor(path),
				path,
				name: label === "" || label === void 0 ? basename(path) : label
			};
			privateDirectory(directory, true);
			writePrivate(join(directory, entry.id + ".json"), JSON.stringify({
				version: 1,
				...entry,
				generation: randomUUID()
			}));
			return entry;
		});
	}
	function sharingProject(input, approve = false) {
		const read = () => {
			const entries = records();
			const { id, path } = find(input, entries);
			const entry = entries.find((one) => one.id === id);
			if (!entry) throw new Error("The registered Git repository is unavailable.");
			const url = sharingOrigin(path);
			if (url === null) throw new Error("Choose one fetch URL for origin before approving sharing.");
			const generation = entry.generation ?? (approve ? randomUUID() : void 0);
			if (approve && !entry.generation) writePrivate(join(directory, id + ".json"), JSON.stringify({
				...entry,
				generation
			}));
			return {
				id,
				generation,
				url
			};
		};
		return approve ? change(read) : read();
	}
	function inspectSharing(id, generation) {
		const name = id + ".json";
		if (!entryName.test(name) || !privateDirectory(store) || !privateDirectory(directory)) throw new Error("Registrations are unavailable.");
		if (!statIfPresent(join(directory, name))) return null;
		const entry = record(name);
		return entry.generation === generation ? sharingOrigin(entry.path) : null;
	}
	function rotateGenerations() {
		change(() => {
			for (const entry of records()) writePrivate(join(directory, entry.id + ".json"), JSON.stringify({
				...entry,
				generation: randomUUID()
			}));
		});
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
				return info?.top === entryCanonical && info.common === target.common;
			} catch {
				return false;
			}
		});
		const [match] = matches;
		if (matches.length === 1 && match) return {
			registered: true,
			ambiguous: false,
			project: match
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
		if (isUncPath$1(input)) return {
			ok: false,
			reason: "unc"
		};
		const requested = resolve(input);
		if (isUncPath$1(requested)) return {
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
			if (!entry || isUncPath$1(entry.path)) return {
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
			if (entryInfo?.top !== entryCanonical || entryInfo.common !== target.common) return {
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
		return change(() => {
			const entry = find(input);
			unlinkSync(join(directory, entry.id + ".json"));
			return entry;
		});
	}
	return {
		store,
		list,
		find,
		resolve: resolveProject,
		inspectWorktree,
		linkedWorktreeKey,
		register,
		remove,
		sharingProject,
		inspectSharing,
		rotateGenerations
	};
}
function sharingOrigin(path) {
	if (gitPaths(path)?.top !== path) throw new Error("The registered Git repository is unavailable.");
	let text;
	try {
		text = runGitText(path, [
			"config",
			"--includes",
			"--null",
			"--get-all",
			"remote.origin.url"
		], [], { maxBuffer: 16384 });
	} catch (error) {
		if (error instanceof Error && "status" in error && error.status === 1) return null;
		throw error;
	}
	const urls = text.split("\0");
	const [url, end] = urls;
	return url && end === "" && urls.length === 2 ? url : null;
}
function linkedWorktreeKey(input, expectedProjectId, registryOrHome = homedir()) {
	if (typeof input !== "string" || !input.trim() || isUncPath$1(input)) return void 0;
	return (typeof registryOrHome === "string" ? openRegistry(registryOrHome) : registryOrHome).linkedWorktreeKey(input, expectedProjectId);
}

// server/library/capacity-store.ts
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
const CONTROL_CHARS$3 = /[\x00-\x1f\x7f-\x9f]/;
const isProvider = (value) => typeof value === "string" && CAPACITY_PROVIDERS.includes(value);
const CANONICAL_WINDOWS = {
	codex: /* @__PURE__ */ new Set(["300 min", "10080 min"]),
	claude: /* @__PURE__ */ new Set(["five_hour", "seven_day"]),
	antigravity: /* @__PURE__ */ new Set(["five_hour", "weekly"])
};
const ANTIGRAVITY_GROUPS = /* @__PURE__ */ new Set(["gemini", "claude_gpt"]);
const isScope = (value) => typeof value === "string" && SCOPE_PATTERN.test(value);
const isTime$1 = (value, now) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= now;
function printableLabel(value, maxLength = 80) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	if (!trimmed || value.length > maxLength || CONTROL_CHARS$3.test(value)) return void 0;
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
		const scope = parts[1];
		const limitId = parts[2];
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
		const scope = parts[1];
		const group = parts[2];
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
function validateManualPool(value, topScope, observedAt, source) {
	const entry = recordSchema.safeParse(value).data;
	if (!entry) throw new Error("Invalid manual capacity pool entry.");
	let poolId;
	let targetProvider;
	let extractedScope;
	if (entry["poolId"] !== void 0) {
		if (typeof entry["poolId"] !== "string" || !POOL_TOKEN_PATTERN.test(entry["poolId"])) throw new Error("Invalid manual capacity poolId.");
		poolId = normalizePoolId(entry["poolId"]);
		const identity = describePoolIdentity(poolId);
		targetProvider = identity.provider;
		extractedScope = identity.scope;
		if (entry["targetProvider"] !== void 0 && entry["targetProvider"] !== targetProvider) throw new Error("Manual capacity targetProvider does not match poolId.");
		if (targetProvider === "antigravity") {
			const group = poolId.split(":")[2];
			if (group === void 0 || !ANTIGRAVITY_GROUPS.has(group)) throw new Error("Invalid Antigravity quota group.");
		}
	} else {
		targetProvider = entry["targetProvider"];
		if (targetProvider !== "codex" && targetProvider !== "claude" && targetProvider !== "antigravity" && targetProvider !== "other") throw new Error("Invalid manual capacity targetProvider.");
		const localScope = entry["scope"] ?? topScope;
		if (!isScope(localScope)) throw new Error("Invalid manual capacity scope.");
		extractedScope = localScope;
		if (targetProvider === "codex") {
			const limitId = entry["limitId"] === void 0 ? "codex" : entry["limitId"];
			if (!isScope(limitId)) throw new Error("Invalid Codex limitId.");
			poolId = `codex-chatgpt:${localScope}:${limitId}`;
		} else if (targetProvider === "claude") poolId = `claude-subscription:${localScope}`;
		else if (targetProvider === "antigravity") {
			const group = entry["group"];
			if (typeof group !== "string" || !ANTIGRAVITY_GROUPS.has(group)) throw new Error("Invalid Antigravity quota group.");
			poolId = `antigravity:${localScope}:${group}`;
		} else poolId = `manual:${localScope}`;
	}
	const rows = arraySchema.safeParse(entry["windows"]).data;
	if (!rows || rows.length === 0) throw new Error("Manual capacity requires at least one window reading.");
	const allowedWindows = targetProvider === "other" ? void 0 : CANONICAL_WINDOWS[targetProvider];
	const seenWindows = /* @__PURE__ */ new Set();
	const observations = [];
	for (const value of rows) {
		const row = recordSchema.safeParse(value).data;
		if (!row) throw new Error("Invalid manual capacity window entry.");
		const win = row["window"];
		if (typeof win !== "string" || (allowedWindows ? !allowedWindows.has(win) : !CUSTOM_WINDOW_PATTERN.test(win))) throw new Error(`Invalid canonical window name for ${targetProvider}: ${String(win)}`);
		if (seenWindows.has(win)) throw new Error(`Duplicate manual capacity window: ${win}`);
		seenWindows.add(win);
		const { remaining } = row;
		if (typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0 || remaining > 100) throw new Error("Manual capacity remaining must be a number between 0 and 100.");
		const rawReset = row["resetsAt"] !== void 0 ? row["resetsAt"] : row["resetAt"];
		let resetAt;
		if (rawReset !== void 0 && rawReset !== null) {
			if (typeof rawReset !== "number" || !Number.isSafeInteger(rawReset) || rawReset <= observedAt || rawReset > 864e13) throw new Error("Manual capacity resetsAt must be an integer timestamp after observedAt.");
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
	const name = displayPoolName(poolId, entry["name"]);
	if (name !== void 0) pool.name = name;
	const subscription = printableLabel(entry["subscription"]) ?? identity.subscription;
	if (subscription !== void 0) pool.subscription = subscription;
	return {
		pool,
		observations,
		extractedScope
	};
}
function validateManualCapacity(value, now) {
	const input = recordSchema.safeParse(value).data;
	if (input?.["version"] !== 1) throw new Error("Invalid manual capacity evidence.");
	const { observedAt } = input;
	if (!isTime$1(observedAt, now)) throw new Error("Invalid manual capacity observedAt.");
	const source = input["source"] === void 0 ? "user" : input["source"];
	if (source !== "telemetry" && source !== "user") throw new Error("Invalid manual capacity source.");
	if (input["scope"] !== void 0 && !isScope(input["scope"])) throw new Error("Invalid manual capacity scope.");
	const entries = arraySchema.safeParse(input["pools"]).data ?? [{
		poolId: input["poolId"],
		targetProvider: input["targetProvider"],
		scope: input["scope"],
		limitId: input["limitId"],
		group: input["group"],
		name: input["name"],
		subscription: input["subscription"],
		windows: input["windows"]
	}];
	if (entries.length === 0) throw new Error("Manual capacity requires at least one pool.");
	const pools = [];
	const observations = [];
	const extractedScopes = /* @__PURE__ */ new Set();
	for (const poolEntry of entries) {
		const validated = validateManualPool(poolEntry, input["scope"], observedAt, source);
		pools.push(validated.pool);
		observations.push(...validated.observations);
		if (validated.extractedScope) extractedScopes.add(validated.extractedScope);
	}
	const scope = input["scope"] ?? (extractedScopes.size === 1 ? [...extractedScopes][0] : void 0);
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
	if (!isProvider(provider)) throw new Error(`Unsupported capacity provider: ${formatValue(provider)}.`);
	if (!Number.isSafeInteger(now) || now < 0) throw new RangeError("Capacity store requires a valid clock.");
	if (provider === "manual") return validateManualCapacity(input, now);
	const converted = (provider === "codex" ? codexCapacity : provider === "claude" ? claudeRoutingEvidence : antigravityRoutingEvidence)(input, now);
	const record = recordSchema.safeParse(input).data;
	const scope = record?.[provider === "antigravity" ? "account" : "subscription"];
	const observedAt = record?.["observedAt"];
	if (!isScope(scope) || !isTime$1(observedAt, now)) throw new Error("Invalid provider capacity evidence.");
	return {
		scope,
		observedAt,
		maxAgeMs: converted.maxAgeMs,
		pools: sanitizePools(converted.pools),
		observations: sanitizeObservations(converted.observations)
	};
}
function readStoredRecord(filePath, expectedProvider, expectedHash) {
	assertPrivateCapacityFile(filePath, false);
	let value;
	try {
		value = JSON.parse(readFileSync(filePath, "utf8"));
	} catch {
		throw new Error("Invalid persisted dashboard capacity JSON.");
	}
	const parsed = recordSchema.safeParse(value).data;
	const { version, provider, scope, observedAt, maxAgeMs } = parsed ?? {};
	const pools = arraySchema.safeParse(parsed?.["pools"]).data;
	const observations = arraySchema.safeParse(parsed?.["observations"]).data;
	if (version !== 1 || typeof provider !== "string" || provider !== expectedProvider || !isScope(scope) || hashScope(scope) !== expectedHash || typeof observedAt !== "number" || !Number.isSafeInteger(observedAt) || observedAt < 0 || !pools || !observations) throw new Error("Invalid persisted dashboard capacity record.");
	return {
		...parsed,
		version,
		provider,
		scope,
		observedAt,
		pools,
		observations,
		...typeof maxAgeMs === "number" ? { maxAgeMs } : {}
	};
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
	if (!dir) throw new Error("Unsafe dashboard directory.");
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
		const maxAgeMs = record.maxAgeMs !== void 0 && Number.isFinite(record.maxAgeMs) && record.maxAgeMs > 0 ? record.maxAgeMs : CAPACITY_MAX_AGE_MS;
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
		if (provider !== void 0 && !isProvider(provider)) throw new Error(`Unsupported capacity provider: ${formatValue(provider)}.`);
		if (scope !== void 0 && !isScope(scope)) throw new Error("Invalid capacity scope token.");
	}
	const dir = capacityDirectory(store, false);
	if (!dir) return {
		cleared: 0,
		pruned: 0
	};
	const targetHash = isScope(scope) ? hashScope(scope) : null;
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
				const identity = describePoolIdentity(recordSchema.safeParse(pool).data?.["id"]);
				const providerOk = provider === void 0 || identity.provider === provider;
				const scopeOk = scope === void 0 || identity.scope === scope;
				return !(providerOk && scopeOk);
			});
			if (remainingPools.length < record.pools.length) {
				if (remainingPools.length === 0 || now - record.observedAt > 6048e5) unlinkSync(fullPath);
				else {
					const keptIds = new Set(remainingPools.map((pool) => normalizePoolId(recordSchema.safeParse(pool).data?.["id"])));
					const remainingObservations = record.observations.filter((obs) => keptIds.has(normalizePoolId(recordSchema.safeParse(obs).data?.["poolId"])));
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
	if (source["provider"] && source["scope"]) return `${formatValue(source["provider"])}:${formatValue(source["scope"])}`;
	return null;
}
function mergeCapacityEvidence(...sources) {
	const poolsById = /* @__PURE__ */ new Map();
	let observations = [];
	const reservations = [];
	const usage = [];
	let maxAgeMs;
	for (const value of sources) {
		const source = recordSchema.safeParse(value).data;
		if (!source) continue;
		if (typeof source["maxAgeMs"] === "number" && Number.isFinite(source["maxAgeMs"]) && source["maxAgeMs"] > 0) maxAgeMs = source["maxAgeMs"];
		const isPersisted = source["persisted"] === true;
		const isOverlay = source["overlay"] === true;
		const rawPools = (arraySchema.safeParse(source["pools"]).data ?? []).map((value) => recordSchema.safeParse(value).data);
		const rawObservations = (arraySchema.safeParse(source["observations"]).data ?? []).map((value) => recordSchema.safeParse(value).data);
		const sourceScopeKeys = /* @__PURE__ */ new Set();
		if (source["provider"] && source["scope"] && source["provider"] !== "manual") sourceScopeKeys.add(`${formatValue(source["provider"])}:${formatValue(source["scope"])}`);
		for (const pool of rawPools) {
			if (typeof pool?.["id"] !== "string" || !pool["id"]) continue;
			const key = scopeKeyFor(pool["id"], source);
			if (key) sourceScopeKeys.add(key);
		}
		for (const obs of rawObservations) {
			if (typeof obs?.["poolId"] !== "string" || !obs["poolId"]) continue;
			const key = scopeKeyFor(obs["poolId"], source);
			if (key) sourceScopeKeys.add(key);
		}
		if (sourceScopeKeys.size > 0 && (isOverlay || !isPersisted)) {
			for (const [id, entry] of poolsById.entries()) if (entry.scopeKey && sourceScopeKeys.has(entry.scopeKey) && (isOverlay || entry.fromPersisted)) poolsById.delete(id);
			observations = observations.filter((entry) => !(entry.scopeKey && sourceScopeKeys.has(entry.scopeKey) && (isOverlay || entry.fromPersisted)));
		}
		for (const rawPool of rawPools) {
			if (typeof rawPool?.["id"] !== "string" || !rawPool["id"].trim()) continue;
			const id = normalizePoolId(rawPool["id"]);
			const identity = describePoolIdentity(id);
			const existing = poolsById.get(id);
			const incomingWindows = (arraySchema.safeParse(rawPool["windows"]).data ?? []).filter((w) => typeof w === "string" && Boolean(w.trim()));
			const mergedWindows = [.../* @__PURE__ */ new Set([...existing?.value.windows ?? [], ...incomingWindows])];
			const pool = {
				...existing?.value ?? {},
				id
			};
			if (mergedWindows.length > 0) pool.windows = mergedWindows;
			else if (existing?.value.windows) pool.windows = existing.value.windows;
			const resolvedName = displayPoolName(id, rawPool["name"]) ?? existing?.value.name ?? identity.name;
			if (resolvedName !== void 0) pool.name = resolvedName;
			const resolvedSub = printableLabel(rawPool["subscription"]) ?? existing?.value.subscription ?? identity.subscription;
			if (resolvedSub !== void 0) pool.subscription = resolvedSub;
			if (typeof rawPool["sharedPoolId"] === "string" && rawPool["sharedPoolId"].trim()) pool.sharedPoolId = normalizePoolId(rawPool["sharedPoolId"]);
			if (typeof rawPool["parentPoolId"] === "string" && rawPool["parentPoolId"].trim()) pool.parentPoolId = normalizePoolId(rawPool["parentPoolId"]);
			poolsById.set(id, {
				value: pool,
				scopeKey: scopeKeyFor(id, source),
				fromPersisted: existing ? existing.fromPersisted && isPersisted : isPersisted
			});
		}
		for (const obs of rawObservations) {
			if (typeof obs?.["poolId"] !== "string" || !obs["poolId"].trim()) continue;
			const normalized = {
				...obs,
				poolId: normalizePoolId(obs["poolId"])
			};
			observations.push({
				value: normalized,
				scopeKey: scopeKeyFor(normalized.poolId, source),
				fromPersisted: isPersisted
			});
		}
		for (const [key, target] of Object.entries({
			reservations,
			usage
		})) for (const value of arraySchema.safeParse(source[key]).data ?? []) {
			const record = recordSchema.safeParse(value).data;
			if (typeof record?.["poolId"] === "string") target.push({
				...record,
				poolId: normalizePoolId(record["poolId"])
			});
		}
	}
	const seenObs = /* @__PURE__ */ new Set();
	const dedupedObservations = [];
	for (const { value: obs } of observations) {
		const key = JSON.stringify([
			obs.poolId,
			obs["window"],
			obs["source"],
			obs["observedAt"],
			obs["remaining"],
			obs["unit"],
			obs["resetAt"] ?? null,
			obs["expiresAt"] ?? null
		]);
		if (seenObs.has(key)) continue;
		seenObs.add(key);
		dedupedObservations.push(obs);
	}
	const result = {
		pools: [...poolsById.values()].map((entry) => entry.value),
		observations: dedupedObservations,
		maxAgeMs: maxAgeMs ?? 36e5
	};
	if (reservations.length > 0) result.reservations = reservations;
	if (usage.length > 0) result.usage = usage;
	return result;
}

// server/library/codex-hooks.ts
const CODEX_HOOK_EVENTS = Object.freeze([
	"UserPromptSubmit",
	"Stop",
	"Interrupt",
	"SessionEnd"
]);
const UPSHOT_CODEX_COMMAND_PATTERN = /^\s*node\s+(?:"([^"\r\n]*[\\/]scripts[\\/]codex-activity-hook\.cjs)"|([^\s"'`;&|]*[\\/]scripts[\\/]codex-activity-hook\.cjs))\s*$/;
const CODEX_TRUST_NOTE = "Approve (or re-approve after path updates) Upshot hooks once via /hooks in Codex and confirm [features] hooks is not disabled.";
const CONTROL_CHARS$2 = /[\x00-\x1f\x7f-\x9f]/;
const UNSAFE_COMMAND_PATH_CHARS = /[\x00-\x1f\x7f-\x9f"'`$;&|<>]/;
const sleepCell$1 = new Int32Array(new SharedArrayBuffer(4));
function pauseMs$1(ms) {
	Atomics.wait(sleepCell$1, 0, 0, ms);
}
function isPlainObject(value) {
	return recordSchema.safeParse(value).success;
}
function isUncPath(value) {
	return typeof value === "string" && (value.startsWith("\\\\") || /^[\\/]{2}/.test(value));
}
function isUpshotCodexHookEntry(entry) {
	return isPlainObject(entry) && entry["type"] === "command" && typeof entry["command"] === "string" && UPSHOT_CODEX_COMMAND_PATTERN.test(entry["command"]);
}
function extractUpshotScriptPath(command) {
	if (typeof command !== "string") return null;
	const match = UPSHOT_CODEX_COMMAND_PATTERN.exec(command);
	return match ? match[1] ?? match[2] ?? null : null;
}
function resolveCodexHome({ homeDir = homedir(), env = process.env } = {}) {
	const envCodexHome = env["CODEX_HOME"];
	if (typeof envCodexHome === "string" && envCodexHome.trim().length > 0) {
		if (CONTROL_CHARS$2.test(envCodexHome)) throw new Error("Unsafe CODEX_HOME: control characters are not allowed.");
		if (isUncPath(envCodexHome)) throw new Error("Unsafe CODEX_HOME: UNC paths are not allowed.");
		const resolved = resolve(envCodexHome);
		if (isUncPath(resolved)) throw new Error("Unsafe CODEX_HOME: UNC paths are not allowed.");
		return resolved;
	}
	if (typeof homeDir !== "string" || !homeDir.trim() || CONTROL_CHARS$2.test(homeDir) || isUncPath(homeDir)) throw new Error("Unsafe home directory for Codex hooks.");
	let resolvedHome = resolve(homeDir);
	if (isUncPath(resolvedHome)) throw new Error("Unsafe home directory for Codex hooks.");
	try {
		resolvedHome = realpathSync.native(resolvedHome);
	} catch {}
	if (isUncPath(resolvedHome)) throw new Error("Unsafe home directory for Codex hooks.");
	return join(resolvedHome, ".codex");
}
function validateCodexHomeDir(codexHome, { create = false } = {}) {
	let stat = lstatSync(codexHome, { throwIfNoEntry: false });
	if (!stat) {
		if (!create) return {
			exists: false,
			dir: codexHome
		};
		mkdirSync(codexHome, {
			recursive: true,
			mode: 448
		});
		stat = lstatSync(codexHome, { throwIfNoEntry: false });
	}
	if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Unsafe Codex home directory: expected a regular directory, not a symlink or file.");
	if (process.platform !== "win32" && (stat.mode & 18) !== 0) throw new Error("Unsafe Codex home directory: directory must not be group- or world-writable.");
	if (isUncPath(realpathSync.native(codexHome))) throw new Error("Unsafe Codex home directory: UNC paths are not allowed.");
	return {
		exists: true,
		dir: codexHome
	};
}
function assertSafeCodexHooksStat(stat) {
	if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Unsafe Codex hooks.json: expected a regular file, not a symlink or directory.");
	if (stat.nlink !== 1) throw new Error("Unsafe Codex hooks.json: hardlinked files are not allowed.");
	if (process.platform !== "win32" && (stat.mode & 18) !== 0) throw new Error("Unsafe Codex hooks.json: file must not be group- or world-writable.");
}
function readAndValidateCodexHooksFile(hooksFile) {
	const stat = lstatSync(hooksFile, { throwIfNoEntry: false });
	if (!stat) return {
		exists: false,
		data: null
	};
	assertSafeCodexHooksStat(stat);
	let parsed;
	try {
		parsed = JSON.parse(readFileSync(hooksFile, "utf8"));
	} catch {
		throw new Error("Malformed JSON in Codex hooks.json.");
	}
	if (!isPlainObject(parsed)) throw new Error("Malformed Codex hooks.json: expected a top-level JSON object.");
	if (Object.hasOwn(parsed, "hooks")) {
		if (!isPlainObject(parsed["hooks"])) throw new Error("Malformed Codex hooks.json: expected \"hooks\" to be a JSON object.");
		for (const [eventName, groups] of Object.entries(parsed["hooks"])) {
			const values = arraySchema.safeParse(groups).data;
			if (!values) throw new Error(`Malformed Codex hooks.json: expected "hooks.${eventName}" to be an array.`);
			if (CODEX_HOOK_EVENTS.includes(eventName)) for (const group of values) {
				if (!isPlainObject(group)) throw new Error(`Malformed Codex hooks.json: expected each entry in "hooks.${eventName}" to be an object.`);
				if (Object.hasOwn(group, "hooks") && !Array.isArray(group["hooks"])) throw new Error(`Malformed Codex hooks.json: expected "hooks" array inside "hooks.${eventName}" group.`);
			}
		}
	}
	return {
		exists: true,
		data: parsed
	};
}
function writeCodexHooksFile(hooksFile, content) {
	const existing = lstatSync(hooksFile, { throwIfNoEntry: false });
	if (existing) assertSafeCodexHooksStat(existing);
	const pending = hooksFile + "." + randomUUID() + ".tmp";
	try {
		writeFileSync(pending, content, {
			mode: 384,
			flag: "wx"
		});
		for (let attempt = 0;; attempt += 1) try {
			renameSync(pending, hooksFile);
			break;
		} catch (error) {
			if (!(process.platform === "win32" && (errorCode(error) === "EPERM" || errorCode(error) === "EBUSY")) || attempt >= 4) throw error;
			pauseMs$1(10 * 2 ** attempt);
		}
	} finally {
		rmSync(pending, { force: true });
	}
}
function resolveCodexHookCommand(pluginRoot) {
	if (typeof pluginRoot !== "string" || !pluginRoot.trim() || isUncPath(pluginRoot)) return {
		available: false,
		pathInvalid: false,
		error: "Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs is not installed in this plugin root."
	};
	let realRoot;
	let realScript;
	try {
		realRoot = realpathSync.native(pluginRoot);
		if (isUncPath(realRoot)) return {
			available: false,
			pathInvalid: false,
			error: "Cannot enable Codex activity hook: plugin root must be a local non-UNC path."
		};
		const scriptPath = join(realRoot, "scripts", "codex-activity-hook.cjs");
		const stat = lstatSync(scriptPath, { throwIfNoEntry: false });
		if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) return {
			available: false,
			pathInvalid: false,
			error: "Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs is not installed in this plugin root."
		};
		realScript = realpathSync.native(scriptPath);
		const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
		if (!realScript.startsWith(prefix) || isUncPath(realScript)) return {
			available: false,
			pathInvalid: false,
			error: "Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs resolves outside the plugin root."
		};
	} catch {
		return {
			available: false,
			pathInvalid: false,
			error: "Cannot enable Codex activity hook: scripts/codex-activity-hook.cjs is not installed in this plugin root."
		};
	}
	const posixScriptPath = process.platform === "win32" ? realScript.replace(/\\/g, "/") : realScript;
	if (UNSAFE_COMMAND_PATH_CHARS.test(realRoot) || UNSAFE_COMMAND_PATH_CHARS.test(posixScriptPath) || process.platform !== "win32" && realScript.includes("\\")) return {
		available: true,
		pathInvalid: true,
		error: "Cannot register Codex activity hook: plugin root path contains unsupported control characters or shell metacharacters."
	};
	const command = `node "${posixScriptPath}"`;
	if (!UPSHOT_CODEX_COMMAND_PATTERN.test(command)) return {
		available: true,
		pathInvalid: true,
		error: "Cannot register Codex activity hook: formatted hook command failed validation."
	};
	return {
		available: true,
		pathInvalid: false,
		scriptPath: realScript,
		posixScriptPath,
		command
	};
}
function isRegularSingleLinkTarget(scriptPath) {
	if (typeof scriptPath !== "string" || !scriptPath.trim() || CONTROL_CHARS$2.test(scriptPath) || isUncPath(scriptPath)) return false;
	try {
		const stat = lstatSync(scriptPath, { throwIfNoEntry: false });
		return Boolean(stat && stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1);
	} catch {
		return false;
	}
}
function codexHooksDisplayPath(env) {
	return typeof env["CODEX_HOME"] === "string" && env["CODEX_HOME"].trim().length > 0 ? "$CODEX_HOME/hooks.json" : "~/.codex/hooks.json";
}
function updateUpshotEntriesInPlace(groups, expectedCommand) {
	let replacedFirst = false;
	let changed = false;
	const nextGroups = [];
	for (const group of groups) {
		const hooks = isPlainObject(group) ? arraySchema.safeParse(group["hooks"]).data : void 0;
		if (hooks) {
			let groupRemovedDuplicate = false;
			let groupChanged = false;
			const nextHooks = [];
			for (const entry of hooks) if (isUpshotCodexHookEntry(entry)) {
				if (!replacedFirst) {
					replacedFirst = true;
					if (entry.command === expectedCommand) nextHooks.push(entry);
					else {
						nextHooks.push({
							...entry,
							command: expectedCommand
						});
						groupChanged = true;
						changed = true;
					}
				} else {
					groupRemovedDuplicate = true;
					groupChanged = true;
					changed = true;
				}
			} else nextHooks.push(entry);
			if (groupRemovedDuplicate && nextHooks.length === 0) continue;
			nextGroups.push(groupChanged ? {
				...isPlainObject(group) ? group : {},
				hooks: nextHooks
			} : group);
		} else nextGroups.push(group);
	}
	if (!replacedFirst) {
		nextGroups.push({ hooks: [{
			type: "command",
			command: expectedCommand
		}] });
		changed = true;
	}
	return {
		groups: nextGroups,
		changed
	};
}
function inspectCodexHooks({ homeDir = homedir(), env = process.env, pluginRoot } = {}) {
	try {
		const codexHome = resolveCodexHome({
			homeDir,
			env
		});
		if (!validateCodexHomeDir(codexHome, { create: false }).exists) return {
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
		const fileState = readAndValidateCodexHooksFile(join(codexHome, "hooks.json"));
		if (!fileState.exists) return {
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
		const hooksObj = isPlainObject(fileState.data["hooks"]) ? fileState.data["hooks"] : {};
		const matchesByEvent = /* @__PURE__ */ new Map();
		for (const event of CODEX_HOOK_EVENTS) {
			const groups = arraySchema.safeParse(hooksObj[event]).data ?? [];
			const found = [];
			for (const group of groups) {
				const hooks = isPlainObject(group) ? arraySchema.safeParse(group["hooks"]).data : void 0;
				for (const entry of hooks ?? []) if (isUpshotCodexHookEntry(entry)) found.push(entry);
			}
			matchesByEvent.set(event, found);
		}
		const registered = CODEX_HOOK_EVENTS.every((event) => (matchesByEvent.get(event)?.length ?? 0) > 0);
		const allMatches = CODEX_HOOK_EVENTS.flatMap((event) => matchesByEvent.get(event) ?? []);
		const allPaths = allMatches.map((entry) => extractUpshotScriptPath(entry.command));
		const targetExists = allPaths.length > 0 && allPaths.every((scriptPath) => isRegularSingleLinkTarget(scriptPath));
		let expectedCommand = null;
		if (pluginRoot !== void 0) {
			const resolved = resolveCodexHookCommand(pluginRoot);
			if ("command" in resolved) expectedCommand = resolved.command;
		}
		return {
			registered,
			targetExists,
			commandCurrent: registered && expectedCommand !== null && allMatches.every((entry) => entry.command === expectedCommand),
			trustNote: CODEX_TRUST_NOTE
		};
	} catch (error) {
		return {
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE,
			registrationError: errorMessage(error)
		};
	}
}
function stripUpshotEntriesFromGroups(groups) {
	let removed = false;
	const keptGroups = [];
	for (const group of groups) {
		const hooks = isPlainObject(group) ? arraySchema.safeParse(group["hooks"]).data : void 0;
		if (hooks) {
			const keptHooks = hooks.filter((entry) => !isUpshotCodexHookEntry(entry));
			if (keptHooks.length !== hooks.length) {
				removed = true;
				if (keptHooks.length > 0) keptGroups.push({
					...isPlainObject(group) ? group : {},
					hooks: keptHooks
				});
			} else keptGroups.push(group);
		} else keptGroups.push(group);
	}
	return {
		groups: keptGroups,
		removed
	};
}
function registerCodexHooks({ homeDir = homedir(), env = process.env, pluginRoot, createCodexHome = false } = {}) {
	const codexHome = resolveCodexHome({
		homeDir,
		env
	});
	if (!createCodexHome) {
		if (!validateCodexHomeDir(codexHome, { create: false }).exists) return {
			skipped: true,
			reason: "codex-home-absent",
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
	}
	const resolved = resolveCodexHookCommand(pluginRoot);
	if ("error" in resolved) throw new Error(resolved.error);
	if (createCodexHome) validateCodexHomeDir(codexHome, { create: true });
	const hooksFile = join(codexHome, "hooks.json");
	const { exists, data } = readAndValidateCodexHooksFile(hooksFile);
	const rootObj = exists ? { ...data } : {};
	const hooks = recordSchema.safeParse(rootObj["hooks"]).data;
	const nextHooks = { ...hooks };
	let changed = !exists || !hooks;
	for (const event of CODEX_HOOK_EVENTS) {
		const existingGroups = arraySchema.safeParse(nextHooks[event]).data;
		const updated = updateUpshotEntriesInPlace(existingGroups ?? [], resolved.command);
		if (!existingGroups || updated.changed) {
			nextHooks[event] = updated.groups;
			changed = true;
		}
	}
	if (changed) {
		rootObj["hooks"] = nextHooks;
		writeCodexHooksFile(hooksFile, JSON.stringify(rootObj, null, 2) + "\n");
	}
	return {
		skipped: false,
		registered: true,
		targetExists: true,
		commandCurrent: true,
		trustRequired: true,
		trustNote: CODEX_TRUST_NOTE
	};
}
function deregisterCodexHooks({ homeDir = homedir(), env = process.env } = {}) {
	try {
		const codexHome = resolveCodexHome({
			homeDir,
			env
		});
		if (!validateCodexHomeDir(codexHome, { create: false }).exists) return {
			ok: true,
			changed: false,
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
		const hooksFile = join(codexHome, "hooks.json");
		const { exists, data } = readAndValidateCodexHooksFile(hooksFile);
		if (!exists || !isPlainObject(data["hooks"])) return {
			ok: true,
			changed: false,
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
		const nextHooks = new Map(Object.entries(data["hooks"]));
		let changed = false;
		for (const event of CODEX_HOOK_EVENTS) {
			if (!nextHooks.has(event)) continue;
			const { groups, removed } = stripUpshotEntriesFromGroups(arraySchema.safeParse(nextHooks.get(event)).data ?? []);
			if (removed) {
				changed = true;
				if (groups.length > 0) nextHooks.set(event, groups);
				else nextHooks.delete(event);
			}
		}
		if (changed) writeCodexHooksFile(hooksFile, JSON.stringify({
			...data,
			hooks: Object.fromEntries(nextHooks)
		}, null, 2) + "\n");
		return {
			ok: true,
			changed,
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
	} catch (error) {
		const targetLabel = codexHooksDisplayPath(env);
		return {
			ok: false,
			deregistrationError: errorMessage(error),
			manualCleanupNote: `Updated ~/.upshot-dashboard/hooks.json to disable Codex activity hooks, but left ${targetLabel} untouched because it could not be safely parsed or validated. Inspect ${targetLabel} and remove any Upshot codex-activity-hook.cjs entries manually.`,
			registered: false,
			targetExists: false,
			commandCurrent: false,
			trustNote: CODEX_TRUST_NOTE
		};
	}
}

// server/library/layout.ts
function findPluginRoot(folder) {
	const parent = dirname(folder);
	if (existsSync(join(folder, "tools", "upshot.mjs")) || parent === folder) return folder;
	return findPluginRoot(parent);
}
const pluginRoot = findPluginRoot(import.meta.dirname);

// server/library/hooks-config.ts
const HOOK_HARNESSES = Object.freeze([
	"claude",
	"antigravity",
	"codex"
]);
const HOOK_HARNESS_CONFIG = Object.freeze({
	claude: Object.freeze({
		key: "claudeActivity",
		envVar: "UPSHOT_CLAUDE_ACTIVITY_HOOK",
		scriptRelPath: "scripts/claude-activity-hook.cjs",
		label: "Claude Code"
	}),
	antigravity: Object.freeze({
		key: "antigravityActivity",
		envVar: "UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK",
		scriptRelPath: "scripts/antigravity-activity-hook.cjs",
		label: "Antigravity"
	}),
	codex: Object.freeze({
		key: "codexActivity",
		envVar: "UPSHOT_CODEX_ACTIVITY_HOOK",
		scriptRelPath: "scripts/codex-activity-hook.cjs",
		label: "Codex"
	})
});
const HOOKS_ENV_VAR = HOOK_HARNESS_CONFIG.claude.envVar;
const HOOKS_ENV_VARS = Object.freeze({
	claude: HOOK_HARNESS_CONFIG.claude.envVar,
	antigravity: HOOK_HARNESS_CONFIG.antigravity.envVar,
	codex: HOOK_HARNESS_CONFIG.codex.envVar
});
const DEFAULT_PLUGIN_ROOT = pluginRoot;
const isHarness = (value) => typeof value === "string" && Object.hasOwn(HOOK_HARNESS_CONFIG, value);
function defaultHooksConfig() {
	return {
		version: 1,
		claudeActivity: false,
		antigravityActivity: false,
		codexActivity: false
	};
}
function normalizeHarnessTarget(harness) {
	if (harness === void 0 || harness === "all") return "all";
	if (isHarness(harness)) return harness;
	throw new Error("Invalid --harness value. Expected claude, antigravity, codex, or all.");
}
function hooksConfigPath(store) {
	return join(store, "hooks.json");
}
function isHookScriptAvailable(harness, pluginRoot = DEFAULT_PLUGIN_ROOT) {
	if (!isHarness(harness)) return false;
	if (typeof pluginRoot !== "string" || !pluginRoot.trim()) return false;
	try {
		const realRoot = realpathSync.native(pluginRoot);
		const scriptPath = join(realRoot, HOOK_HARNESS_CONFIG[harness].scriptRelPath);
		const stat = lstatSync(scriptPath, { throwIfNoEntry: false });
		if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) return false;
		const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
		return realpathSync.native(scriptPath).startsWith(prefix);
	} catch {
		return false;
	}
}
function readEnvOverride(envVar, env = process.env) {
	const value = env[envVar];
	if (value === "0") return "0";
	if (value === "1") return "1";
	return null;
}
function envOverrideNote(meta, envOverride, effective) {
	return `${meta.envVar}="${envOverride}" is set in the current environment and still ${effective ? "enables" : "disables"} the ${meta.label} activity hook for this process.`;
}
function assertSafeHooksTarget(store) {
	const dir = privateDirectory(store, false);
	if (!dir) return;
	const existing = lstatSync(hooksConfigPath(dir), { throwIfNoEntry: false });
	if (existing && (!existing.isFile() || existing.nlink !== 1 || process.platform !== "win32" && (existing.mode & 63) !== 0)) throw new Error("Expected a regular private local dashboard file.");
}
function readHooksConfig(store) {
	try {
		const dir = privateDirectory(store, false);
		if (!dir) return defaultHooksConfig();
		const filePath = hooksConfigPath(dir);
		const stat = lstatSync(filePath, { throwIfNoEntry: false });
		if (!stat || !stat.isFile() || stat.nlink !== 1) return defaultHooksConfig();
		if (process.platform !== "win32" && (stat.mode & 63) !== 0) return defaultHooksConfig();
		const value = JSON.parse(readFileSync(filePath, "utf8"));
		const parsed = recordSchema.safeParse(value).data;
		if (parsed?.["version"] !== 1) return defaultHooksConfig();
		const config = defaultHooksConfig();
		for (const harness of HOOK_HARNESSES) {
			const { key } = HOOK_HARNESS_CONFIG[harness];
			if (Object.hasOwn(parsed, key)) {
				if (typeof parsed[key] !== "boolean") return defaultHooksConfig();
				config[key] = parsed[key];
			}
		}
		return config;
	} catch {
		return defaultHooksConfig();
	}
}
function resolveEffectiveHomeDir(store, homeDir) {
	if (typeof homeDir === "string" && homeDir.trim()) return homeDir;
	if (typeof store === "string" && basename(store) === ".upshot-dashboard") return dirname(store);
	return homedir();
}
function buildHarnessStatus(config, harness, env, pluginRoot, { skippedUnavailable = false, codexState = null } = {}) {
	const meta = HOOK_HARNESS_CONFIG[harness];
	const configured = config[meta.key];
	const envOverride = readEnvOverride(meta.envVar, env);
	const scriptAvailable = isHookScriptAvailable(harness, pluginRoot);
	const effective = scriptAvailable && (envOverride === "0" ? false : envOverride === "1" ? true : configured);
	const envOverrideActive = envOverride !== null && effective !== configured;
	const notes = [];
	if (skippedUnavailable) {
		const outcome = configured ? "left unchanged (already enabled in hooks.json)" : "left disabled";
		notes.push(`${meta.label} activity hook script (${meta.scriptRelPath}) is not installed in this plugin root; ${outcome}.`);
	} else if (codexState?.skippedCodexHomeAbsent) {
		const outcome = configured ? "left unchanged (already enabled in hooks.json)" : "left disabled";
		notes.push(`Codex home directory does not exist; skipped Codex hook registration (${outcome}). Run upshot dashboard hooks enable --harness codex to create it explicitly.`);
	}
	if (codexState?.trustRequired && codexState.trustNote) notes.push(codexState.trustNote);
	if (codexState?.registrationError) notes.push(`Codex hooks.json inspection error: ${codexState.registrationError}`);
	if (codexState?.manualCleanupNote) notes.push(codexState.manualCleanupNote);
	if (envOverride === "1" && !scriptAvailable) notes.push(`${meta.envVar}="1" is set in the current environment, but ${meta.scriptRelPath} is not installed in this plugin root so it is not effective here.`);
	else if (envOverrideActive) notes.push(envOverrideNote(meta, envOverride, effective));
	const skipped = skippedUnavailable ? {
		skipped: true,
		reason: "script-unavailable"
	} : codexState?.skippedCodexHomeAbsent ? {
		skipped: true,
		reason: "codex-home-absent"
	} : {};
	const codexFields = harness === "codex" && codexState ? {
		registered: codexState.registered,
		targetExists: codexState.targetExists,
		commandCurrent: codexState.commandCurrent,
		trustNote: codexState.trustNote,
		...codexState.trustRequired ? { trustRequired: true } : {},
		...codexState.registrationError ? { registrationError: codexState.registrationError } : {},
		...codexState.deregistrationError ? { deregistrationError: codexState.deregistrationError } : {}
	} : {};
	return {
		harness,
		configured,
		envVar: meta.envVar,
		envOverride,
		effective,
		scriptAvailable,
		envOverrideActive,
		...codexFields,
		...skipped,
		...notes.length > 0 ? { note: notes.join(" ") } : {}
	};
}
function resolveHooksStatus(store, { harness = "all", env = process.env, pluginRoot = DEFAULT_PLUGIN_ROOT, homeDir } = {}) {
	const target = normalizeHarnessTarget(harness);
	const config = readHooksConfig(store);
	const effectiveHomeDir = resolveEffectiveHomeDir(store, homeDir);
	if (target !== "all") return buildHarnessStatus(config, target, env, pluginRoot, { codexState: target === "codex" ? inspectCodexHooks({
		homeDir: effectiveHomeDir,
		env,
		pluginRoot
	}) : null });
	const codexState = inspectCodexHooks({
		homeDir: effectiveHomeDir,
		env,
		pluginRoot
	});
	const harnesses = {};
	const notes = [];
	for (const name of HOOK_HARNESSES) {
		const entry = buildHarnessStatus(config, name, env, pluginRoot, { codexState: name === "codex" ? codexState : null });
		harnesses[name] = entry;
		if (entry.note) notes.push(entry.note);
	}
	return {
		harnesses,
		envOverrideActive: HOOK_HARNESSES.some((name) => harnesses[name]?.envOverrideActive),
		...notes.length > 0 ? { note: notes.join(" ") } : {}
	};
}
function setActivityHooks(store, enabled, { harness = "all", env = process.env, pluginRoot = DEFAULT_PLUGIN_ROOT, homeDir } = {}) {
	if (typeof enabled !== "boolean") throw new TypeError("Hook preference must be a boolean.");
	const target = normalizeHarnessTarget(harness);
	assertSafeHooksTarget(store);
	const current = readHooksConfig(store);
	const effectiveHomeDir = resolveEffectiveHomeDir(store, homeDir);
	if (target !== "all") {
		const meta = HOOK_HARNESS_CONFIG[target];
		if (enabled) {
			let codexState = null;
			if (target === "codex") codexState = registerCodexHooks({
				homeDir: effectiveHomeDir,
				env,
				pluginRoot,
				createCodexHome: true
			});
			else if (!isHookScriptAvailable(target, pluginRoot)) throw new Error(`Cannot enable ${meta.label} activity hook: ${meta.scriptRelPath} is not installed in this plugin root.`);
			const nextConfig = {
				...current,
				[meta.key]: true
			};
			const dir = privateDirectory(store, true);
			writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + "\n");
			return buildHarnessStatus(nextConfig, target, env, pluginRoot, { codexState });
		}
		const nextConfig = {
			...current,
			[meta.key]: false
		};
		const dir = privateDirectory(store, true);
		writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + "\n");
		return buildHarnessStatus(nextConfig, target, env, pluginRoot, { codexState: target === "codex" ? deregisterCodexHooks({
			homeDir: effectiveHomeDir,
			env
		}) : null });
	}
	const nextConfig = { ...current };
	const skippedUnavailable = /* @__PURE__ */ new Set();
	let codexState = null;
	let shouldWrite = !enabled;
	if (enabled) {
		for (const name of HOOK_HARNESSES) {
			const meta = HOOK_HARNESS_CONFIG[name];
			if (!isHookScriptAvailable(name, pluginRoot)) {
				skippedUnavailable.add(name);
				if (name === "codex") codexState = inspectCodexHooks({
					homeDir: effectiveHomeDir,
					env,
					pluginRoot
				});
				continue;
			}
			if (name === "codex") try {
				const codexReg = registerCodexHooks({
					homeDir: effectiveHomeDir,
					env,
					pluginRoot,
					createCodexHome: false
				});
				if (codexReg.skipped) codexState = {
					...codexReg,
					skippedCodexHomeAbsent: true
				};
				else {
					codexState = codexReg;
					nextConfig[meta.key] = true;
					shouldWrite = true;
				}
			} catch (error) {
				codexState = {
					registered: false,
					targetExists: false,
					commandCurrent: false,
					trustNote: CODEX_TRUST_NOTE,
					registrationError: errorMessage(error)
				};
			}
			else {
				nextConfig[meta.key] = true;
				shouldWrite = true;
			}
		}
		if (shouldWrite) {
			const dir = privateDirectory(store, true);
			writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + "\n");
		}
	} else {
		for (const name of HOOK_HARNESSES) nextConfig[HOOK_HARNESS_CONFIG[name].key] = false;
		const dir = privateDirectory(store, true);
		writePrivate(hooksConfigPath(dir), JSON.stringify(nextConfig, null, 2) + "\n");
		codexState = deregisterCodexHooks({
			homeDir: effectiveHomeDir,
			env
		});
	}
	const harnesses = {};
	const notes = [];
	for (const name of HOOK_HARNESSES) {
		const entry = buildHarnessStatus(nextConfig, name, env, pluginRoot, {
			skippedUnavailable: skippedUnavailable.has(name),
			codexState: name === "codex" ? codexState : null
		});
		harnesses[name] = entry;
		if (entry.note) notes.push(entry.note);
	}
	return {
		harnesses,
		envOverrideActive: HOOK_HARNESSES.some((name) => harnesses[name]?.envOverrideActive),
		...codexState?.registrationError ? { registrationError: codexState.registrationError } : {},
		...codexState?.deregistrationError ? { deregistrationError: codexState.deregistrationError } : {},
		...notes.length > 0 ? { note: notes.join(" ") } : {}
	};
}
function setClaudeActivityHook(store, enabled, env = process.env, options = {}) {
	return setActivityHooks(store, enabled, {
		...options,
		harness: "claude",
		env
	});
}

// server/library/observations.ts
const runIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const filePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/;
const tokenPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const sliceRefPattern = activitySliceRef;
const t3AttemptPattern = /^t3-[a-f0-9]{24}$/;
const ASSIGNMENT_FRESH_MS = 36e5;
const sha256Pattern$1 = /^[a-f0-9]{64}$/;
const sessionSources$1 = /* @__PURE__ */ new Set([
	"t3",
	"claude-hook",
	"antigravity-hook",
	"codex-hook"
]);
const controlChars$1 = /[\x00-\x1f\x7f-\x9f]/;
const assignmentStates$1 = [
	"reserved",
	"pending",
	"started",
	"completed",
	"cancelled",
	"failed"
];
const terminal$1 = (state) => assignmentStates$1.indexOf(state) >= 3;
const matches = (value, pattern) => typeof value === "string" && pattern.test(value);
const isTime = (value, now) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= now;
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
	const zone = match[8];
	if (zone && zone !== "Z") {
		const tzHour = Number(zone.slice(1, 3));
		const tzMinute = Number(zone.slice(4, 6));
		if (tzHour > 23 || tzMinute > 59) return null;
	}
	const ms = Date.parse(trimmed);
	if (!Number.isFinite(ms) || ms < 0 || ms > now) return null;
	return new Date(ms).toISOString();
}
function sanitizeMilestoneLabel(value) {
	return printableField(value, 120);
}
function sanitizeMilestone(input, now) {
	const record = recordSchema.safeParse(input).data;
	if (!record) return null;
	if (typeof record["kind"] !== "string" || !milestoneKinds.has(record["kind"])) return null;
	const at = sanitizeMilestoneTimestamp(record["at"], now);
	if (at === null) return null;
	const out = {
		kind: record["kind"],
		at
	};
	if (record["plan"] !== void 0 && record["plan"] !== null) {
		if (typeof record["plan"] !== "string" || !planNamePattern.test(record["plan"]) || record["plan"].includes("..")) return null;
		out.plan = record["plan"];
	}
	if (record["sliceRef"] !== void 0 && record["sliceRef"] !== null) {
		if (!matches(record["sliceRef"], sliceRefPattern)) return null;
		out.sliceRef = record["sliceRef"];
	}
	if (typeof record["prNumber"] === "number" && Number.isSafeInteger(record["prNumber"]) && record["prNumber"] > 0) out.prNumber = record["prNumber"];
	const label = sanitizeMilestoneLabel(record["label"]);
	if (label !== void 0) out.label = label;
	return out;
}
const CARRY_FORWARD_FIELDS = [
	"startedAt",
	"kind",
	"source",
	"sessionKey",
	"t3AttemptId",
	"executionEnvironment",
	"planKey",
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
const STALE_LOCK_MS = 3e4;
const LOCK_TIMEOUT_MS = 1e4;
const SESSION_RETENTION_MS = 6048e5;
const MAX_SESSION_HISTORICAL = 200;
const sleepCell = new Int32Array(new SharedArrayBuffer(4));
function pauseMs(ms) {
	Atomics.wait(sleepCell, 0, 0, ms);
}
function printableField(value, maxLength) {
	if (typeof value !== "string" || !value.trim() || value.length > maxLength || controlChars$1.test(value)) return;
	return value;
}
function compareAttempts(a, b) {
	const firstA = a.firstObservedAt ?? a.observedAt ?? 0;
	const firstB = b.firstObservedAt ?? b.observedAt ?? 0;
	if (firstA !== firstB) return firstA - firstB;
	const seqA = a.sequence !== void 0 && Number.isSafeInteger(a.sequence) ? a.sequence : 0;
	const seqB = b.sequence !== void 0 && Number.isSafeInteger(b.sequence) ? b.sequence : 0;
	if (seqA !== seqB) return seqA - seqB;
	const obsA = a.observedAt ?? 0;
	const obsB = b.observedAt ?? 0;
	if (obsA !== obsB) return obsA - obsB;
	return (a.attemptId ?? "").localeCompare(b.attemptId ?? "");
}
function sanitizeAttempt(input, observedAt, now) {
	const record = recordSchema.safeParse(input).data;
	if (!matches(record?.["id"], tokenPattern) || !matches(record["attemptId"], tokenPattern) || typeof record["state"] !== "string" || !assignmentStates$1.includes(record["state"])) throw new Error("Invalid dashboard assignment identity or state.");
	const attempt = {
		id: record["id"],
		attemptId: record["attemptId"],
		state: record["state"],
		observedAt
	};
	if (record["kind"] === "plan" || record["kind"] === "review" || record["kind"] === "session") attempt.kind = record["kind"];
	if (attempt.kind === "session" && typeof record["source"] === "string" && sessionSources$1.has(record["source"])) attempt.source = record["source"];
	if (matches(record["t3AttemptId"], t3AttemptPattern)) attempt.t3AttemptId = record["t3AttemptId"];
	if (matches(record["sessionKey"], sha256Pattern$1)) attempt.sessionKey = record["sessionKey"];
	if (matches(record["worktreeKey"], sha256Pattern$1)) attempt.worktreeKey = record["worktreeKey"];
	if (typeof record["sequence"] === "number" && Number.isSafeInteger(record["sequence"]) && record["sequence"] >= 0) attempt.sequence = record["sequence"];
	for (const field of [
		"modelId",
		"actualModelId",
		"harness"
	]) {
		const value = record[field];
		if (matches(value, tokenPattern)) attempt[field] = value;
	}
	if (matches(record["sliceRef"], sliceRefPattern)) attempt.sliceRef = record["sliceRef"];
	if (record["executionEnvironment"] !== void 0) {
		const environment = executionEnvironmentSchema.safeParse(record["executionEnvironment"]).data;
		if (attempt.kind === "session" || environment === void 0) throw new Error("Invalid dashboard executionEnvironment.");
		attempt.executionEnvironment = environment;
	}
	if (record["planKey"] !== void 0) {
		const planKey = activityPlanSchema.safeParse(record["planKey"]).data;
		if (attempt.kind !== "plan" || record["sliceRef"] !== void 0 || planKey === void 0) throw new Error("Invalid dashboard planKey. Supply a plan key only for planning without a slice.");
		attempt.planKey = planKey;
	}
	if (typeof record["title"] === "string" && record["title"].length <= 160 && !/[\x00-\x1f\x7f]/.test(record["title"])) attempt.title = record["title"];
	const subscription = printableField(record["subscription"], 80);
	if (subscription !== void 0) attempt.subscription = subscription;
	const rationale = printableField(record["rationale"], 400);
	if (rationale !== void 0) attempt.rationale = rationale;
	const note = printableField(record["note"], 120);
	if (note !== void 0) {
		attempt.note = note;
		attempt.noteAt = isTime(record["noteAt"], observedAt) ? record["noteAt"] : observedAt;
	}
	const learning = recordSchema.safeParse(record["learning"]).data;
	if (learning) {
		const summary = printableField(learning["summary"], 160);
		if (summary !== void 0) {
			const detail = printableField(learning["detail"], 400);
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
	const poolIds = arraySchema.safeParse(record["poolIds"]).data;
	if (poolIds) attempt.poolIds = poolIds.filter((id) => matches(id, tokenPattern));
	const queuedAt = record["queuedAt"];
	if (isTime(queuedAt, observedAt)) attempt.queuedAt = queuedAt;
	else if (attempt.state === "reserved" || attempt.state === "pending") attempt.queuedAt = observedAt;
	return attempt;
}
function reportsOf$1(value, now) {
	if (value === void 0) return [];
	const reports = array(sliceReportSchema.strict()).parse(value);
	if (reports.some((report) => !sliceRefPattern.test(report.sliceRef) || report.at > now)) throw new Error("Invalid slice report.");
	return reports;
}
function readRun(path, projectId, runId, now) {
	const stat = lstatSync(path, { throwIfNoEntry: false });
	if (!stat) return void 0;
	if (process.platform !== "win32" && (stat.mode & 63) !== 0) throw new Error("Unsafe dashboard observation file.");
	return parseRun(readLocalJson(path), projectId, runId, now);
}
function parseRun(raw, projectId, runId, now) {
	const input = recordSchema.safeParse(raw).data;
	const records = arraySchema.safeParse(input?.["assignments"]).data;
	if (input?.["version"] !== 1 || input["projectId"] !== projectId || input["runId"] !== runId || !isTime(input["observedAt"], now) || !records) throw new Error("Invalid stored dashboard observation.");
	const { observedAt } = input;
	const assignments = records.map((value) => {
		const record = recordSchema.safeParse(value).data;
		if (!isTime(record?.["observedAt"], observedAt) || !isTime(record["firstObservedAt"], record["observedAt"])) throw new Error("Invalid stored assignment time.");
		const attempt = sanitizeAttempt(record, record["observedAt"], now);
		if (record["kind"] !== attempt.kind || record["sliceRef"] !== attempt.sliceRef || record["t3AttemptId"] !== attempt.t3AttemptId) throw new Error("Invalid stored dashboard assignment binding.");
		return {
			...attempt,
			firstObservedAt: record["firstObservedAt"]
		};
	});
	if (new Set(assignments.map((record) => record.attemptId)).size !== assignments.length) throw new Error("Duplicate dashboard attempt in a run.");
	return {
		runId,
		observedAt,
		assignments,
		reports: reportsOf$1(input["reports"], now)
	};
}
function earliestEpochMs$1(a, b) {
	const aOk = a !== void 0 && Number.isSafeInteger(a) && a >= 0;
	const bOk = b !== void 0 && Number.isSafeInteger(b) && b >= 0;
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
	const nextWins = !terminal$1(previous.state) && (terminal$1(next.state) || advances);
	const merged = nextWins ? { ...next } : { ...previous };
	if (nextWins) {
		function carry(field, value) {
			if (merged[field] === void 0 && value !== void 0 && (field !== "source" || merged.kind === "session")) merged[field] = value;
		}
		for (const field of CARRY_FORWARD_FIELDS) carry(field, previous[field]);
	}
	const queuedAt = earliestEpochMs$1(previous.queuedAt, next.queuedAt);
	if (queuedAt !== void 0 && queuedAt <= merged.observedAt) merged.queuedAt = queuedAt;
	merged.firstObservedAt = Math.min(previous.firstObservedAt, next.firstObservedAt);
	for (const field of ["prOpenedAt", "ciGreenAt"]) {
		const preserved = earliestEpochMs$1(previous[field], next[field]);
		if (preserved !== void 0) merged[field] = preserved;
	}
	attempts.set(next.attemptId, merged);
}
function withRunLock(lockPath, fn, lockTimeoutMs = LOCK_TIMEOUT_MS) {
	const timeoutMs = Number.isFinite(lockTimeoutMs) && lockTimeoutMs >= 0 ? lockTimeoutMs : LOCK_TIMEOUT_MS;
	const lockPayload = JSON.stringify({
		pid: process.pid,
		token: randomUUID()
	});
	const lockDeadline = Date.now() + timeoutMs;
	for (let attempt = 0;; attempt += 1) try {
		writeFileSync(lockPath, lockPayload, {
			flag: "wx",
			mode: 384
		});
		break;
	} catch (error) {
		if (!(errorCode(error) === "EEXIST" || process.platform === "win32" && (errorCode(error) === "EPERM" || errorCode(error) === "EBUSY"))) throw error;
		const stat = lstatSync(lockPath, { throwIfNoEntry: false });
		if (stat && stat.nlink !== 0) {
			if (!stat.isFile() || stat.nlink > 1 || process.platform !== "win32" && (stat.mode & 63) !== 0) throw new Error("Unsafe dashboard observation lockfile.");
			if (Date.now() - stat.mtimeMs >= STALE_LOCK_MS) {
				const stalePath = lockPath + "." + randomUUID() + ".stale";
				try {
					renameSync(lockPath, stalePath);
				} catch {} finally {
					rmSync(stalePath, { force: true });
				}
				continue;
			}
		}
		const remaining = lockDeadline - Date.now();
		if (remaining <= 0) throw new Error("Timed out waiting for dashboard observation lock.");
		pauseMs(Math.min(remaining, Math.min(50, 5 * (attempt + 1)) + attempt % 7));
	}
	try {
		return fn();
	} finally {
		try {
			if (readFileSync(lockPath, "utf8") === lockPayload) for (let attempt = 0;; attempt += 1) try {
				unlinkSync(lockPath);
				break;
			} catch (error) {
				if (errorCode(error) === "ENOENT") break;
				if (!(process.platform === "win32" && (errorCode(error) === "EPERM" || errorCode(error) === "EBUSY")) || attempt >= 4) break;
				pauseMs(10 * 2 ** attempt);
			}
		} catch {}
	}
}
function boundSessionAttempts(attemptList, now) {
	if (attemptList.length === 0 || !attemptList.every((record) => record.kind === "session")) return attemptList;
	const sorted = [...attemptList].sort(compareAttempts);
	const latestById = /* @__PURE__ */ new Map();
	for (const record of sorted) latestById.set(record.id, record);
	const cutoff = now - SESSION_RETENTION_MS;
	const live = [];
	const historical = [];
	for (const record of sorted) if (latestById.get(record.id) === record && !terminal$1(record.state) && record.observedAt >= cutoff) live.push(record);
	else historical.push(record);
	const keptHistorical = historical.length > MAX_SESSION_HISTORICAL ? [...historical].sort((a, b) => a.observedAt - b.observedAt || compareAttempts(a, b)).slice(-200) : historical;
	return [...live, ...keptHistorical].sort(compareAttempts);
}
function projectDirectory(store, projectId, create = false) {
	const root = privateDirectory(store, create);
	const observations = root && privateDirectory(join(root, "observations"), create);
	return observations && privateDirectory(join(observations, projectId), create);
}
function publishObservation(registry, value, now = Date.now(), options = {}) {
	const input = recordSchema.safeParse(value).data;
	const records = arraySchema.safeParse(input?.["assignments"]).data;
	if (input?.["version"] !== 1 || !matches(input["runId"], runIdPattern) || !isTime(input["observedAt"], now) || !records) throw new Error("Invalid dashboard publication.");
	const project = registry.list().find((entry) => entry.id === input["projectId"]);
	if (!project) throw new Error("Dashboard publication requires a registered project ID.");
	const { runId, observedAt: publicationAt } = input;
	const reports = reportsOf$1(input["reports"], publicationAt);
	const updates = records.map((value) => {
		const record = recordSchema.safeParse(value).data;
		if (!record) throw new Error("Invalid dashboard assignment identity or state.");
		const recordObservedAt = record["observedAt"] === void 0 ? publicationAt : record["observedAt"];
		if (!isTime(recordObservedAt, publicationAt)) throw new Error("Invalid dashboard assignment time.");
		const recordFirstObservedAt = record["firstObservedAt"] === void 0 ? recordObservedAt : record["firstObservedAt"];
		if (!isTime(recordFirstObservedAt, recordObservedAt)) throw new Error("Invalid dashboard assignment time.");
		if (record["t3AttemptId"] !== void 0 && !matches(record["t3AttemptId"], t3AttemptPattern)) throw new Error("Invalid dashboard t3AttemptId.");
		return {
			...sanitizeAttempt(record, recordObservedAt, now),
			firstObservedAt: recordFirstObservedAt
		};
	});
	const config = options ?? {};
	const removeIds = config.removeAttemptIds ? [...new Set([...config.removeAttemptIds].filter((id) => matches(id, tokenPattern)))] : [];
	const skipIfNoop = config.skipIfNoop === true;
	const defaultStartedAt = config.defaultStartedAt === true;
	const validateEndedAfterStarted = config.validateEndedAfterStarted === true;
	const lockTimeoutMs = config.lockTimeoutMs;
	const dir = projectDirectory(registry.store, project.id, true);
	if (dir === null) throw new Error("Unsafe dashboard directory.");
	const path = join(dir, runId + ".json");
	return withRunLock(join(dir, runId + ".lock"), () => {
		const previous = readRun(path, project.id, runId, now);
		const attempts = new Map(previous?.assignments.map((record) => [record.attemptId, record]));
		let removed = 0;
		const isSessionOnly = (!previous || previous.assignments.every((record) => record.kind === "session")) && updates.every((record) => record.kind === "session");
		if (removeIds.length > 0 && isSessionOnly) {
			for (const attemptId of removeIds) if (attempts.delete(attemptId)) removed += 1;
		}
		if (skipIfNoop && updates.length === 0 && removed === 0) return {
			projectId: project.id,
			runId,
			observedAt: previous?.observedAt ?? publicationAt,
			removed: 0,
			written: false
		};
		for (const update of updates) {
			const before = attempts.get(update.attemptId);
			if (before) {
				if (before.kind === "session" && update.kind !== "session" || update.kind !== void 0 && update.kind !== before.kind || [
					"executionEnvironment",
					"t3AttemptId",
					"sliceRef",
					"planKey"
				].some((field) => before[field] !== void 0 && update[field] !== void 0 && before[field] !== update[field]) || before.planKey !== void 0 && update.sliceRef !== void 0 || before.sliceRef !== void 0 && update.planKey !== void 0) throw new Error("Conflicting dashboard assignment identity. Publish a new attempt for new work.");
			}
			if (update.kind !== "session" && update.t3AttemptId !== void 0 && [...attempts.values()].some((existing) => existing.kind !== "session" && existing.attemptId !== update.attemptId && existing.t3AttemptId === update.t3AttemptId)) throw new Error("A dashboard T3 run already belongs to another attempt.");
			mergeAttempt(attempts, update);
			let merged = attempts.get(update.attemptId);
			if (defaultStartedAt && merged?.state === "started" && merged.startedAt === void 0) {
				merged = {
					...merged,
					startedAt: update.observedAt
				};
				attempts.set(update.attemptId, merged);
			}
			if (validateEndedAfterStarted) {
				const effectiveStart = merged?.startedAt;
				const effectiveEnd = update.endedAt ?? merged?.endedAt;
				if (effectiveStart !== void 0 && effectiveEnd !== void 0 && effectiveEnd < effectiveStart) throw new Error("Invalid --ended-at: cannot be earlier than startedAt.");
			}
		}
		const reportOnly = reports.length > 0 && updates.length === 0;
		const observedAt = reportOnly ? previous?.observedAt ?? 0 : Math.max(publicationAt, previous?.observedAt ?? 0);
		const history = previous?.reports ?? [];
		for (const report of reports) if (!history.some((old) => old.sliceRef === report.sliceRef && old.at === report.at && old.state === report.state)) history.push(report);
		const assignments = boundSessionAttempts([...attempts.values()], now);
		writePrivate(path, JSON.stringify({
			version: 1,
			projectId: project.id,
			runId,
			observedAt,
			assignments,
			...history.length ? { reports: history } : {}
		}));
		const result = {
			projectId: project.id,
			runId,
			observedAt: reportOnly ? publicationAt : observedAt
		};
		if (config.removeAttemptIds || skipIfNoop) {
			result.removed = removed;
			result.written = true;
		}
		return result;
	}, lockTimeoutMs);
}
function readObservationRuns(store, projectId, now) {
	const runs = [];
	let directory;
	let names;
	try {
		const path = projectDirectory(store, projectId);
		if (path === null) return {
			runs,
			assignmentsReadFailed: false
		};
		directory = path;
		names = readdirSync(directory).sort();
	} catch {
		return {
			runs,
			assignmentsReadFailed: true
		};
	}
	let assignmentsReadFailed = false;
	for (const name of names) {
		const [runId, lock, reclaimId, extension] = name.split(".");
		const reclaimedLock = runId !== void 0 && runIdPattern.test(runId) && lock === "lock" && reclaimId !== void 0 && runIdPattern.test(reclaimId) && extension === "stale" && name === `${runId}.lock.${reclaimId}.stale`;
		if (name.endsWith(".lock") || name.endsWith(".tmp") || reclaimedLock) continue;
		try {
			const run = filePattern.test(name) ? readRun(join(directory, name), projectId, name.slice(0, -5), now) : void 0;
			if (run) runs.push(run);
			else assignmentsReadFailed = true;
		} catch {
			assignmentsReadFailed = true;
		}
	}
	return {
		runs,
		assignmentsReadFailed
	};
}
const HISTORY_DIRECTORY_LIMIT = 16384;
const HISTORY_RUN_LIMIT = 1024;
const HISTORY_STAT_BATCH = 32;
const HISTORY_READ_BYTES = 4194304;
const HISTORY_FILE_BYTES = 524288;
async function readHistoryRuns(store, projectId, now, signal) {
	const runs = [];
	let missing = 0;
	let rejected = 0;
	let bytes = 0;
	const path = projectDirectory(store, projectId);
	if (path === null) {
		for (const parent of [
			store,
			join(store, "observations"),
			join(store, "observations", projectId)
		]) {
			if (!lstatSync(parent, { throwIfNoEntry: false })) return {
				runs,
				missing,
				rejected
			};
			if (!privateDirectory(parent)) throw new Error("Unsafe local history directory.");
		}
		throw new Error("Local history directory changed during the read.");
	}
	const dir = await opendir(path);
	const candidates = [];
	const pending = [];
	async function inspect(directory) {
		signal.throwIfAborted();
		const inspected = await Promise.all(pending.splice(0).map(async (name) => ({
			name,
			info: await lstat(join(directory, name))
		})));
		for (const candidate of inspected) {
			const { info } = candidate;
			if (!info.isFile() || info.nlink !== 1 || process.platform !== "win32" && (info.mode & 63) !== 0) rejected++;
			else candidates.push(candidate);
		}
	}
	let entries = 0;
	for await (const entry of dir) {
		signal.throwIfAborted();
		if (++entries > HISTORY_DIRECTORY_LIMIT) {
			missing++;
			break;
		}
		if (!filePattern.test(entry.name)) continue;
		pending.push(entry.name);
		if (pending.length === HISTORY_STAT_BATCH) await inspect(path);
	}
	if (pending.length) await inspect(path);
	candidates.sort((a, b) => b.info.mtimeMs - a.info.mtimeMs || a.name.localeCompare(b.name));
	let reads = 0;
	for (const { name, info: before } of candidates) {
		signal.throwIfAborted();
		if (before.size > HISTORY_FILE_BYTES) {
			missing++;
			continue;
		}
		if (reads >= HISTORY_RUN_LIMIT || bytes + before.size + 1 > HISTORY_READ_BYTES) {
			missing++;
			continue;
		}
		reads++;
		const file = join(path, name);
		const handle = await open(file, constants.O_RDONLY | (process.platform === "win32" ? 0 : constants.O_NOFOLLOW));
		try {
			const stat = await handle.stat();
			if (stat.dev !== before.dev || stat.ino !== before.ino || !stat.isFile() || stat.nlink !== 1 || process.platform !== "win32" && (stat.mode & 63) !== 0) {
				rejected++;
				continue;
			}
			const buffer = Buffer.alloc(before.size + 1);
			const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
			bytes += buffer.length;
			if (bytesRead !== before.size) throw new Error("Local observation changed during the history read.");
			try {
				const raw = JSON.parse(buffer.toString("utf8", 0, bytesRead));
				runs.push(parseRun(raw, projectId, name.slice(0, -5), now));
			} catch {
				rejected++;
			}
		} finally {
			await handle.close();
		}
	}
	return {
		runs,
		missing,
		rejected
	};
}
function readProject$1(store, projectId, now) {
	const evidence = readObservationRuns(store, projectId, now);
	let { assignmentsReadFailed } = evidence;
	const attempts = /* @__PURE__ */ new Map();
	const histories = /* @__PURE__ */ new Map();
	let observedAt = null;
	for (const run of evidence.runs) {
		if (run.assignments.some(({ attemptId, id }) => (attempts.get(attemptId)?.id ?? id) !== id)) {
			assignmentsReadFailed = true;
			continue;
		}
		for (const record of run.assignments) mergeAttempt(attempts, record);
		for (const [ref, events] of Map.groupBy(run.reports, (report) => report.sliceRef)) histories.set(ref, [...histories.get(ref) ?? [], events.sort((a, b) => a.at - b.at)]);
		observedAt = Math.max(observedAt ?? 0, run.observedAt);
	}
	if (observedAt === null && !assignmentsReadFailed) return void 0;
	const assignments = [...attempts.values()].sort(compareAttempts);
	const reports = [...histories.values()].flatMap((runs) => {
		runs.sort((a, b) => (a[0]?.at ?? 0) - (b[0]?.at ?? 0));
		return runs.flatMap((events, i) => events.filter((event) => event.at < (runs[i + 1]?.[0]?.at ?? 1e400)));
	});
	if (observedAt === 0 && assignments.length === 0) observedAt = null;
	return {
		id: projectId,
		observedAt,
		assignments,
		assignmentsComplete: false,
		assignmentsReadFailed,
		...reports.length ? { reports } : {}
	};
}
function readObservations(store, entries, now) {
	return {
		version: 1,
		projects: entries.map((entry) => readProject$1(store, entry.id, now)).filter((project) => project !== void 0)
	};
}

// server/library/slice-browser.ts
const template = join(pluginRoot, "tools", "dashboard", "slice-browser.html");
const assets = join(pluginRoot, "assets", "slice-browser");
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
		if (text === void 0 || /^#{1,3}\s/.test(text)) break;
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
	const slices = (statusSlices(parsed, void 0, { dependencyTargets: true }) ?? []).map((row) => {
		const { id, ref, heading, anchor, state, authorizedOn, prs, gates, merge } = row.slice;
		const path = "docs/plans/" + row.plan;
		const sliceHist = (history?.plans.get(row.plan) ?? null)?.slices.get(id) ?? null;
		const validPrs = prs.filter((number) => Number.isSafeInteger(number) && number > 0);
		const authorizedAt = state === "proposed" ? null : sliceHist?.authorizedAt ?? parseAuthorizedOnUtc(authorizedOn) ?? null;
		const startedAt = state === "proposed" ? null : sliceHist?.startedAt ?? null;
		const mergePr = state === "merged" && validPrs.length > 0 ? Math.max(...validPrs) : null;
		const mergedAt = state === "merged" && validPrs.length > 0 ? sliceHist?.mergedByPrSet.get(prSetKey(validPrs)) ?? null : null;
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
			summary: describeSlice(sections.get(row.plan) ?? [], row.slice.line),
			planUrl: github === null ? null : github + "/blob/HEAD/docs/plans/" + encodeURIComponent(row.plan) + "#" + encodeURIComponent(anchor),
			prs: prs.map((number) => ({
				number,
				url: github === null ? null : github + "/pull/" + String(number)
			})),
			dependsOn: row.dependsOn.map((dependency) => dependency),
			ready: row.ready,
			authorizedAt,
			startedAt,
			mergedAt,
			mergePr
		};
	});
	const groups = parsed.map((planInfo) => {
		const { name, state } = planInfo;
		const heading = sections.get(name)?.find((line) => line.startsWith("# "))?.slice(2).trim();
		const title = heading === void 0 || heading === "" ? name : heading;
		const planHist = history?.plans.get(name) ?? null;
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
		project: project ?? "",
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
		const stack = [[start, (adjacency.get(start) ?? /* @__PURE__ */ new Set()).values()]];
		while (stack.length) {
			const frame = stack.at(-1);
			if (!frame) break;
			const [ref, next] = frame;
			const step = next.next();
			if (step.done) {
				ordered.push(ref);
				stack.pop();
			} else if (!seen.has(step.value)) {
				seen.add(step.value);
				stack.push([step.value, (adjacency.get(step.value) ?? /* @__PURE__ */ new Set()).values()]);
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
		const outgoing = target == null ? void 0 : forward.get(target);
		const incoming = reverse.get(slice.ref);
		if (target == null || !outgoing || !incoming || incoming.has(target)) continue;
		outgoing.add(slice.ref);
		incoming.add(target);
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
		for (const member of members) for (const prior of reverse.get(member) ?? []) {
			if (owner.has(prior)) continue;
			owner.set(prior, index);
			members.push(prior);
		}
	}
	const cycles = [];
	for (const [index, { members, depth }] of components.entries()) {
		if (members.length > 1 || members.some((member) => forward.get(member)?.has(member))) cycles.push(members);
		for (const ref of members) for (const next of forward.get(ref) ?? []) {
			const target = owner.get(next);
			const component = target === void 0 ? void 0 : components[target];
			if (component && target !== index) component.depth = Math.max(component.depth, depth + 1);
		}
	}
	const columns = [];
	const independent = [];
	for (const slice of slices) {
		const ref = slice.ref;
		if (reverse.get(ref)?.size === 0 && forward.get(ref)?.size === 0) independent.push(ref);
		else {
			const index = owner.get(ref);
			const depth = index === void 0 ? void 0 : components[index]?.depth;
			if (depth === void 0) continue;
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
function renderSliceBrowser(snapshot) {
	const code = sliceViewCode;
	if (code === null) throw new Error("Build Upshot before rendering the standalone slice browser.");
	const payload = JSON.stringify(snapshot).replace(/[<>&]/g, (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
	return readFileSync(template, "utf8").replace("<!-- SLICE_STYLE -->", () => readFileSync(join(assets, "slice-view.css"), "utf8")).replace("<!-- SLICE_VIEW -->", () => code).replace("<!-- SLICE_SNAPSHOT -->", () => payload);
}
function runSliceBrowser(args, root = process.cwd()) {
	try {
		const { values } = parseArgs({
			args: [...args],
			options: {
				project: { type: "string" },
				"github-repo": { type: "string" }
			}
		});
		const loaded = loadPlans(root);
		if ("error" in loaded) throw new Error(loaded.error);
		return {
			code: 0,
			stdout: renderSliceBrowser(buildSliceSnapshot(loaded, {
				project: values.project,
				githubRepo: values["github-repo"]
			})),
			stderr: ""
		};
	} catch (error) {
		return {
			code: 2,
			stdout: "",
			stderr: errorMessage(error) + "\nUsage: upshot dashboard slices [--project NAME] [--github-repo OWNER/REPO]"
		};
	}
}

// server/library/worktrees.ts
const MAX_WORKTREES = 32;
const DEFAULT_GIT_TIMEOUT_MS = 3e3;
const MAX_LABEL_LENGTH = 80;
const MAX_BRANCH_LENGTH = 120;
const CONTROL_CHARS$1 = /[\x00-\x1f\x7f-\x9f]/g;
const ZERO_OID = /^0+$/;
const DRIVE_ROOT = /^[a-zA-Z]:$/;
const sha256$2 = (value) => createHash("sha256").update(value).digest("hex");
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
function parseWorktreePorcelainZ(raw, strict = false) {
	if (strict && (typeof raw !== "string" || !raw.endsWith("\0\0") || raw.includes("�"))) throw new Error("Incomplete worktree list.");
	if (typeof raw !== "string" || !raw) return [];
	const stanzas = [];
	let current = null;
	for (const token of raw.replace(/\0$/, "").split("\0")) {
		if (strict && !current && !token.startsWith("worktree ")) throw new Error("Missing worktree header.");
		if (token === "") {
			if (current) {
				stanzas.push(current);
				current = null;
			}
			continue;
		}
		if (token.startsWith("worktree ")) {
			if (strict && current) throw new Error("Missing worktree separator.");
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
		if (token.startsWith("HEAD ")) {
			if (strict && current.headOid !== null) throw new Error("Duplicate HEAD.");
			current.headOid = token.slice(5);
		} else if (token.startsWith("branch ")) {
			if (strict && current.branchRef !== null) throw new Error("Duplicate branch.");
			current.branchRef = token.slice(7);
		} else if (token === "detached") {
			if (strict && current.detached) throw new Error("Duplicate detached flag.");
			current.detached = true;
		} else if (token === "bare") {
			if (strict && current.bare) throw new Error("Duplicate bare flag.");
			current.bare = true;
		} else if (token === "locked" || token.startsWith("locked ")) {
			if (strict && current.locked) throw new Error("Duplicate lock.");
			current.locked = true;
		} else if (token === "prunable" || token.startsWith("prunable ")) {
			if (strict && current.prunable) throw new Error("Duplicate prune flag.");
			current.prunable = true;
		} else if (strict) throw new Error("Unknown worktree field.");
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
			timedOut: error instanceof Error && ("code" in error && error.code === "ETIMEDOUT" || "signal" in error && error.signal === "SIGTERM"),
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
function candidatePath(stanza, deps) {
	if (!isLocalPath(stanza.path) || stanza.prunable || stanza.bare) return null;
	try {
		if (!deps.lstatSync(stanza.path, { throwIfNoEntry: false })?.isDirectory()) return null;
		const path = deps.canonicalPath(stanza.path);
		return isLocalPath(path) ? path : null;
	} catch {
		return null;
	}
}
function linkedTo(check, path, common) {
	return check.ok && check.info.top === path && check.info.commonDir === common && check.info.gitDir !== common;
}
const identityDeps = {
	canonicalPath,
	lstatSync,
	runGitText
};
function refreshLinkedCandidates(root, remaining) {
	try {
		const timeout = remaining();
		if (timeout <= 0) return void 0;
		const raw = runGitText(root, [
			"worktree",
			"list",
			"--porcelain",
			"-z"
		], [], { timeout });
		const found = /* @__PURE__ */ new Map();
		for (const stanza of parseWorktreePorcelainZ(raw, true)) {
			if (remaining() <= 0) return void 0;
			const path = candidatePath(stanza, identityDeps);
			if (path !== null) found.set(sha256$2(path), {
				path,
				branch: sanitizeBranch(stanza.branchRef, stanza.detached)
			});
		}
		return found;
	} catch {
		return;
	}
}
function linkedIdentity({ path }, common) {
	try {
		if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory() || canonicalPath(path) !== path) return null;
		const entry = join(path, ".git");
		const pointer = lstatSync(entry, { throwIfNoEntry: false });
		if (!pointer?.isFile() || pointer.size > 16384) return null;
		const named = /^gitdir: ([^\r\n]+)\r?\n?$/.exec(readFileSync(entry, "utf8"))?.[1];
		if (!named) return null;
		const gitDir = resolve(path, named);
		const worktrees = join(common, "worktrees");
		if (relative(worktrees, dirname(gitDir)) !== "" || !lstatSync(worktrees).isDirectory()) return null;
		const admin = lstatSync(gitDir);
		if (!admin.isDirectory()) return null;
		const commondir = join(gitDir, "commondir");
		const commonFile = lstatSync(commondir);
		if (!commonFile.isFile() || commonFile.size > 16384 || relative(common, resolve(gitDir, readFileSync(commondir, "utf8").replace(/\r?\n$/, ""))) !== "") return null;
		const backlink = join(gitDir, "gitdir");
		const link = lstatSync(backlink, { throwIfNoEntry: false });
		if (!link?.isFile() || link.size > 16384 || relative(entry, resolve(gitDir, readFileSync(backlink, "utf8").replace(/\r?\n$/, ""))) !== "") return null;
		return {
			gitDir,
			proof: sha256$2(JSON.stringify([
				canonicalPath(gitDir),
				admin.ino,
				admin.birthtimeMs,
				pointer.ino,
				pointer.birthtimeMs,
				pointer.mtimeMs
			]))
		};
	} catch (error) {
		return error instanceof Error && "code" in error && error.code === "ENOENT" ? null : void 0;
	}
}
function linkedCandidateProof(candidate, common) {
	const identity = linkedIdentity(candidate, common);
	return identity ? identity.proof : identity;
}
function verifyLinkedCandidate(candidate, common, remaining) {
	if (remaining() <= 0) return void 0;
	const before = linkedIdentity(candidate, common);
	if (!before) return before;
	const timeout = remaining();
	if (timeout <= 0) return void 0;
	const check = inspectGitCheckout(candidate.path, identityDeps, { timeout });
	if (check.timedOut || remaining() <= 0) return void 0;
	if (!linkedTo(check, candidate.path, common) || relative(before.gitDir, check.info.gitDir) !== "") return null;
	const after = linkedCandidateProof(candidate, common);
	return after === before.proof || after === void 0 ? after : null;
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
	const maxWorktrees = options.maxWorktrees !== void 0 && Number.isSafeInteger(options.maxWorktrees) && options.maxWorktrees > 0 ? options.maxWorktrees : 32;
	const gitOptions = { timeout: options.timeoutMs !== void 0 && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_GIT_TIMEOUT_MS };
	if (!isLocalPath(root)) return unavailable();
	let canonicalRoot;
	let rootCheck;
	const hasCustomDeps = options.canonicalPath !== void 0 || options.lstatSync !== void 0 || options.runGitText !== void 0;
	if (options.gitRoot !== void 0 && !hasCustomDeps) {
		if (options.gitRoot?.top !== root) return unavailable();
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
		if (!deps.lstatSync(canonicalRoot, { throwIfNoEntry: false })?.isDirectory()) return unavailable();
		if (!deps.lstatSync(join(canonicalRoot, ".git"), { throwIfNoEntry: false })) return unavailable();
		rootCheck = inspectGitCheckout(canonicalRoot, deps, gitOptions);
		if (!rootCheck.ok || rootCheck.info.top !== canonicalRoot) return unavailable();
	}
	const rootCommonDir = rootCheck.info.commonDir;
	if (!options.runGitText && rootCheck.info.gitDir === rootCommonDir && !deps.lstatSync(join(rootCommonDir, "worktrees"), { throwIfNoEntry: false })) {
		options.onCandidates?.(/* @__PURE__ */ new Map());
		return {
			worktrees: [],
			sources: { worktrees: "available" }
		};
	}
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
		const canonicalWorktreePath = candidatePath(stanza, deps);
		const idSource = canonicalWorktreePath ?? normalizePathWithoutFs(stanza.path);
		const label = sanitizeLabel(canonicalWorktreePath ?? stanza.path);
		return {
			stanza,
			local,
			canonicalWorktreePath,
			id: sha256$2(idSource),
			label
		};
	});
	options.onCandidates?.(new Map(candidates.flatMap(({ id, stanza, canonicalWorktreePath: path }) => path === null ? [] : [[id, {
		path,
		branch: sanitizeBranch(stanza.branchRef, stanza.detached)
	}]])));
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
			const detached = stanza.detached;
			const branch = sanitizeBranch(stanza.branchRef, detached);
			const locked = stanza.locked;
			let prunable = stanza.prunable;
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
			if (!deps.lstatSync(join(canonicalWorktreePath, ".git"), { throwIfNoEntry: false })?.isFile()) {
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
			const check = cachedChecks.get(stanza) ?? (canonicalWorktreePath === canonicalRoot ? rootCheck : inspectGitCheckout(canonicalWorktreePath, deps, gitOptions));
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
			if (!linkedTo(check, canonicalWorktreePath, rootCommonDir)) {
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

// server/library/snapshot.ts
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
const MIN_LEARNING_SAMPLES = 10;
const WILSON_Z_95 = 1.96;
const list$1 = (value) => arraySchema.safeParse(value).data ?? [];
const recordOf = (value) => recordSchema.safeParse(value).data;
const text = (value) => typeof value === "string" && Boolean(value.trim());
const nonempty = (value) => text(value) ? value : void 0;
const emptyPoolIds = () => [];
const poolIds = (value) => list$1(value).filter(text).map((value) => normalizePoolId(value));
const iso = (value) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 864e13 ? new Date(value).toISOString() : null;
function readBuildInfo() {
	const value = JSON.parse(readFileSync(join(pluginRoot, "package.json"), "utf8"));
	return {
		upshotVersion: nonempty(recordOf(value)?.["version"]) ?? null,
		buildHash: null
	};
}
function keyed(records, key) {
	const items = /* @__PURE__ */ new Map();
	for (const value of list$1(records)) {
		const record = recordOf(value);
		if (record && nonempty(record[key])) items.set(record[key], record);
	}
	return items;
}
function assignment(value) {
	const record = recordOf(value);
	const id = record?.["id"];
	const state = record?.["state"];
	return record && text(id) && typeof state === "string" && assignmentStates.has(state) ? {
		...record,
		id,
		state
	} : void 0;
}
const MILESTONE_ORDER = new Map(MILESTONE_KINDS.map((kind, index) => [kind, index]));
const CONTROL_CHARS = /[\x00-\x1f\x7f-\x9f]/g;
function earliestEpochMs(a, b) {
	if (a !== void 0 && b !== void 0) return Math.min(a, b);
	return a ?? b;
}
function defaultMilestoneLabel(kind, { prNumber = null, sliceRef = null, planTitle = null, planName = null } = {}) {
	let candidate;
	if (kind === "pr-opened") candidate = prNumber ? `PR #${String(prNumber)} opened` : sliceRef ? `PR opened · ${sliceRef}` : "PR opened";
	else if (kind === "ci-green") candidate = prNumber ? `CI green · PR #${String(prNumber)}` : sliceRef ? `CI green · ${sliceRef}` : "CI green";
	else if (kind === "pr-merged") candidate = prNumber ? `PR #${String(prNumber)} merged` : sliceRef ? `${sliceRef} merged` : "PR merged";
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
		const msDiff = Date.parse(a.at ?? "") - Date.parse(b.at ?? "");
		if (msDiff !== 0) return msDiff;
		const kindDiff = (MILESTONE_ORDER.get(a.kind) ?? 99) - (MILESTONE_ORDER.get(b.kind) ?? 99);
		if (kindDiff !== 0) return kindDiff;
		const planDiff = (a.plan ?? "").localeCompare(b.plan ?? "");
		if (planDiff !== 0) return planDiff;
		const sliceDiff = (a.sliceRef ?? "").localeCompare(b.sliceRef ?? "");
		if (sliceDiff !== 0) return sliceDiff;
		const prDiff = (a.prNumber ?? 0) - (b.prNumber ?? 0);
		if (prDiff !== 0) return prDiff;
		return a.label.localeCompare(b.label);
	});
}
function projectPlans(entry, githubRepo, gitRoot, onPlans) {
	try {
		const { loaded, sources, historyAnchor } = loadProjectPlans(entry.path, { gitRoot });
		onPlans?.(loaded, sources.plansRef ? loaded : readDefaultPlanTexts(entry.path, historyAnchor));
		if (!loaded) return {
			slices: null,
			sources,
			history: null
		};
		const declaredFields = sliceFields(loaded.indexText).fields;
		const history = historyAnchor?.commitOid ? readPlanHistory(entry.path, historyAnchor.commitOid, { fields: declaredFields }) : null;
		return {
			slices: buildSliceSnapshot(loaded, {
				project: entry.name,
				githubRepo: text(githubRepo) && /^[\w-]+\/[\w.-]+$/.test(githubRepo) ? githubRepo : void 0,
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
function projectWorktrees(entry, gitRoot, { onWorktree, onCandidates }) {
	try {
		return inspectProjectWorktrees(entry.path, {
			gitRoot,
			onWorktree,
			onCandidates
		});
	} catch {
		return {
			worktrees: [],
			sources: { worktrees: "unavailable" }
		};
	}
}
function pendingDecision(value) {
	const input = recordOf(value);
	const title = nonempty(input?.["title"]);
	if (!title || !input) return void 0;
	return {
		title,
		detail: nonempty(input["detail"]),
		checklist: list$1(input["checklist"]).filter(text)
	};
}
function evidenceAt(value, now) {
	if (typeof value !== "number" || iso(value) === null || value > now) return "unverified";
	return now - value >= 36e5 ? "stale" : "current";
}
function extractLearning(value) {
	const source = recordOf(value);
	const summary = nonempty(source?.["summary"]);
	if (!summary) return void 0;
	const detail = nonempty(source?.["detail"]);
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
	if (record["kind"] !== "session") return 1;
	if (record["source"] === "t3") return 2;
	if (typeof record["source"] === "string" && runtimeHookSources.has(record["source"])) return 3;
	return 4;
}
function deduplicateRecords(latest, details, projectObservedAt, now, onSuppressed) {
	const entries = latest.map((record) => {
		const task = details.get(record.id) ?? record;
		const observedAt = finiteTime(record["observedAt"]) ?? finiteTime(projectObservedAt);
		const startedAt = finiteTime(task["startedAt"]) ?? finiteTime(record["startedAt"]);
		const endedAt = finiteTime(task["endedAt"]) ?? finiteTime(record["endedAt"]);
		return {
			record,
			tier: recordTier(record),
			active: activeStates.has(record.state),
			terminal: terminalStates.has(record.state),
			activityEvidence: evidenceAt(record["observedAt"] ?? projectObservedAt, now),
			observedAt,
			startedAt,
			endedAt,
			sessionKey: validSha256(record["sessionKey"]),
			worktreeKey: validSha256(record["worktreeKey"])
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
		const suppresses = (higher) => {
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
		};
		const by = onSuppressed ? survivors.filter(suppresses) : void 0;
		const isSuppressed = by ? by.length > 0 : survivors.some(suppresses);
		if (by?.length) onSuppressed?.(lower.record.id, by.map((entry) => entry.record));
		if (isSuppressed) suppressed.add(lower.record);
		else survivors.push(lower);
	}
	return latest.filter((record) => !suppressed.has(record));
}
function describeProject(entry, source, now, { taskDetails, onPlans, onWorktree, onCandidates, onSuppressed, remember }) {
	const gitRoot = remember("root", () => inspectLocalGitRoot(entry.path));
	const { slices, sources: planSources, history } = remember("plans", () => projectPlans(entry, source?.["githubRepo"], gitRoot, onPlans));
	const { worktrees, sources: worktreeSources } = remember("worktrees", () => projectWorktrees(entry, gitRoot, {
		onWorktree,
		onCandidates
	}));
	const byRef = new Map(slices?.slices.map((slice) => [slice.ref, slice]));
	const planByName = new Map((slices?.plans ?? []).map((plan) => [plan.name, plan]));
	const planBySlug = new Map((slices?.plans ?? []).map((plan) => [plan.name.replace(/\.md$/, ""), plan]));
	const details = keyed(source?.["tasks"], "id");
	const candidates = keyed(source?.["candidates"], "routeId");
	const reasons = keyed(source?.["decisions"], "id");
	const records = list$1(source?.["assignments"]);
	const validRecords = records.map(assignment).filter((record) => record !== void 0);
	const taskTimestamps = /* @__PURE__ */ new Map();
	const planAttemptStarts = /* @__PURE__ */ new Map();
	const collectedMilestones = [];
	for (const record of validRecords) {
		const taskDetail = details.get(record.id);
		const prOpenedAt = earliestEpochMs(sanitizeOptionalEpochMs(record["prOpenedAt"], now), sanitizeOptionalEpochMs(taskDetail?.["prOpenedAt"], now));
		const ciGreenAt = earliestEpochMs(sanitizeOptionalEpochMs(record["ciGreenAt"], now), sanitizeOptionalEpochMs(taskDetail?.["ciGreenAt"], now));
		const existingMeta = taskTimestamps.get(record.id) ?? {
			prOpenedAt: void 0,
			ciGreenAt: void 0
		};
		existingMeta.prOpenedAt = earliestEpochMs(existingMeta.prOpenedAt, prOpenedAt);
		existingMeta.ciGreenAt = earliestEpochMs(existingMeta.ciGreenAt, ciGreenAt);
		taskTimestamps.set(record.id, existingMeta);
		if (record["kind"] === "session") continue;
		const rawSliceRef = taskDetail?.["sliceRef"] !== void 0 ? taskDetail["sliceRef"] : record["sliceRef"];
		const slice = byRef.get(rawSliceRef);
		const hasForeignSliceRef = rawSliceRef !== void 0 && rawSliceRef !== null && !slice;
		const attemptStartedAt = earliestEpochMs(sanitizeOptionalEpochMs(record["startedAt"], now), sanitizeOptionalEpochMs(taskDetail?.["startedAt"], now));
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
			for (const candidatePrOpen of [sanitizeOptionalEpochMs(record["prOpenedAt"], now), sanitizeOptionalEpochMs(taskDetail?.["prOpenedAt"], now)]) if (candidatePrOpen !== void 0) collectedMilestones.push({
				kind: "pr-opened",
				at: iso(candidatePrOpen),
				plan: slice?.plan ?? null,
				sliceRef: slice?.ref ?? null,
				prNumber: null,
				label: defaultMilestoneLabel("pr-opened", { sliceRef: slice?.ref ?? null })
			});
			for (const candidateCiGreen of [sanitizeOptionalEpochMs(record["ciGreenAt"], now), sanitizeOptionalEpochMs(taskDetail?.["ciGreenAt"], now)]) if (candidateCiGreen !== void 0) collectedMilestones.push({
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
			const planHist = history?.plans.get(plan.name) ?? null;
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
	for (const rawMilestone of list$1(source?.["milestones"])) {
		const clean = sanitizeMilestone(rawMilestone, now);
		if (!clean) continue;
		let resolvedPlan = null;
		let resolvedSliceRef = null;
		if (clean.sliceRef !== void 0) {
			const slice = byRef.get(clean.sliceRef);
			if (!slice) continue;
			if (clean.plan !== void 0) {
				if ((planByName.get(clean.plan) ?? planBySlug.get(clean.plan))?.name !== slice.plan) continue;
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
	const current = deduplicateRecords([...keyed(records, "id").values()].map(assignment).filter((record) => record !== void 0), details, source?.["observedAt"], now, onSuppressed);
	const observedAt = records.length === 0 && source?.["observedAt"] === 0 ? null : iso(source?.["observedAt"]);
	const noWorkers = records.length === 0 && observedAt === null;
	const projectEvidence = evidenceAt(source?.["observedAt"], now);
	const hasSessionRecord = records.some((record) => recordOf(record)?.["kind"] === "session");
	const assignmentsReadFailed = source?.["assignmentsReadFailed"] === true;
	const assignmentSource = noWorkers || !Array.isArray(source?.["assignments"]) ? "unavailable" : projectEvidence === "stale" ? "stale" : projectEvidence !== "current" || source["assignmentsComplete"] === false || hasSessionRecord || assignmentsReadFailed || records.some((record) => !assignment(record)) ? "partial" : "available";
	const describeTask = (record, historical = false) => {
		const task = historical ? record : details.get(record.id) ?? record;
		const candidate = candidates.get(record["routeId"]);
		const reason = reasons.get(record.id);
		const rawSliceRef = task["sliceRef"] !== void 0 ? task["sliceRef"] : record["sliceRef"];
		const slice = byRef.get(rawSliceRef);
		const sliceRef = slice?.ref ?? (typeof rawSliceRef === "string" && sliceRefPattern.test(rawSliceRef) ? rawSliceRef : void 0);
		const learning = extractLearning(task["learning"]) ?? extractLearning(record["learning"]);
		const isSession = record["kind"] === "session";
		const sessionSource = isSession && typeof record["source"] === "string" && sessionSources.has(record["source"]) ? record["source"] : void 0;
		const preserved = taskTimestamps.get(record.id);
		const prOpenedAt = preserved?.prOpenedAt !== void 0 ? iso(preserved.prOpenedAt) : void 0;
		const ciGreenAt = preserved?.ciGreenAt !== void 0 ? iso(preserved.ciGreenAt) : void 0;
		return {
			...isSession ? {
				id: record.id,
				kind: "session"
			} : {},
			...taskDetails ? {
				queuedAt: iso(record["queuedAt"]),
				id: record.id,
				attemptId: nonempty(record["attemptId"]),
				note: nonempty(record["note"]),
				noteAt: iso(record["noteAt"]) ?? void 0
			} : {},
			title: slice?.title ?? nonempty(task["title"]) ?? "Assignment",
			sliceRef,
			status: record.state,
			active: !historical && activeStates.has(record.state),
			activityEvidence: evidenceAt(record["observedAt"] ?? source?.["observedAt"], now),
			assignmentObservedAt: iso(record["observedAt"]) ?? void 0,
			startedAt: iso(task["startedAt"]),
			endedAt: iso(task["endedAt"]),
			...prOpenedAt ? { prOpenedAt } : {},
			...ciGreenAt ? { ciGreenAt } : {},
			harness: nonempty(candidate?.["harness"]) ?? nonempty(record["harness"]),
			model: nonempty(record["actualModelId"]) ?? nonempty(record["modelId"]),
			subscription: nonempty(task["subscription"]) ?? nonempty(record["subscription"]),
			role: isSession ? "Session" : record["kind"] === "plan" ? "Planning" : record["kind"] === "review" ? "Review" : "Implementation",
			...sessionSource ? { source: sessionSource } : {},
			rationale: nonempty(task["rationale"]) ?? nonempty(record["rationale"]) ?? (reason?.["routeId"] === record["routeId"] ? nonempty(recordOf(reason?.["reason"])?.["code"]) : void 0),
			learning,
			poolIds: poolIds(record["poolIds"])
		};
	};
	const tasks = current.map((record) => describeTask(record));
	const latestById = new Map(validRecords.map((record) => [record.id, record]));
	const previousTasks = taskDetails ? validRecords.filter((record) => record["kind"] !== "session" && latestById.get(record.id) !== record).map((record) => describeTask(record, true)) : [];
	const reports = array(sliceReportSchema).safeParse(source?.["reports"]).data;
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
			...previousTasks.length ? { history: previousTasks } : {},
			...reports?.length ? { reports } : {},
			activeCount: {
				coverage: assignmentSource === "available" ? "complete" : "incomplete",
				verified: tasks.filter((task) => task.active && task.activityEvidence === "current").length
			},
			decision: pendingDecision(source?.["decision"]),
			sources: {
				plans: !slices ? "unavailable" : slices.problems.length ? "partial" : "available",
				...planSources,
				...worktreeSources,
				assignments: assignmentSource,
				assignmentsReadFailed,
				assignmentsObservedAt: observedAt
			},
			worktrees,
			slices,
			milestones,
			poolIds: emptyPoolIds()
		},
		reservations: current.filter((record) => activeStates.has(record.state) && evidenceAt(record["observedAt"] ?? source?.["observedAt"], now) === "current").flatMap((record) => list$1(record["reservations"]).filter((hold) => nonempty(recordOf(hold)?.["id"]))),
		pools: poolIds(source?.["poolIds"])
	};
}
const windowKey = {
	poolId: string(),
	window: string().nullable()
};
const balanceSchema = object({
	...windowKey,
	observedAt: number(),
	source: string(),
	resetAt: number().nullish(),
	expiresAt: number().nullish(),
	remaining: number().optional().catch(void 0),
	unit: string().optional().catch(void 0)
});
const holdSchema = object({
	...windowKey,
	id: string(),
	expiresAt: number(),
	amount: unknown().optional(),
	unit: unknown().optional()
}).transform((hold) => ({
	...hold,
	amount: hold.amount,
	unit: hold.unit
}));
const usageSchema = object({
	...windowKey,
	startedAt: number(),
	endedAt: number(),
	amount: number(),
	unit: string()
});
function checkedRows(values, schema) {
	return values.flatMap((value) => {
		const parsed = schema.safeParse(value);
		return parsed.success ? [parsed.data] : [];
	});
}
function joinCapacity(observed, projects, workspacePoolIds, now) {
	const mergedObserved = observed ? mergeCapacityEvidence(observed) : null;
	const projectHolds = projects.flatMap((project) => project.reservations).map((value) => {
		const hold = recordOf(value);
		return typeof hold?.["poolId"] === "string" ? {
			...hold,
			poolId: normalizePoolId(hold["poolId"])
		} : value;
	});
	const canonical = /* @__PURE__ */ new Map();
	const pools = /* @__PURE__ */ new Map();
	const names = new Map(mergedObserved?.pools.map((pool) => [pool.id, pool]));
	let status = mergedObserved ? "available" : "unavailable";
	const used = /* @__PURE__ */ new Set([...poolIds(workspacePoolIds), ...projects.flatMap(({ project, pools }) => [...pools, ...project.tasks.flatMap((task) => task.poolIds)])]);
	try {
		if (mergedObserved) {
			const inputs = {
				now,
				maxAgeMs: mergedObserved.maxAgeMs,
				pools: mergedObserved.pools,
				observations: checkedRows(mergedObserved.observations, balanceSchema),
				reservations: checkedRows([...mergedObserved.reservations ?? [], ...projectHolds], holdSchema),
				usage: checkedRows(mergedObserved.usage ?? [], usageSchema)
			};
			for (const id of used) {
				const limits = capacityEvidence$1({
					...inputs,
					poolIds: [id]
				});
				canonical.set(id, limits.map((limit) => {
					const key = JSON.stringify([limit.poolId, limit.window]);
					const identity = describePoolIdentity(limit.poolId);
					const poolMeta = names.get(limit.poolId);
					const resolvedName = displayPoolName(limit.poolId, poolMeta?.name);
					const resolvedSub = nonempty(poolMeta?.subscription) ?? identity.subscription;
					pools.set(key, {
						id: key,
						groupId: limit.poolId,
						provider: identity.provider,
						name: resolvedName,
						...resolvedSub ? { subscription: resolvedSub } : {},
						window: nonempty(limit.window),
						remaining: limit.remaining,
						unit: nonempty(limit.unit),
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
		project.poolIds = [...new Set([...pools, ...project.tasks.flatMap((task) => task.poolIds)].flatMap((id) => canonical.get(id) ?? []))];
		for (const task of project.tasks) {
			const subscriptions = new Set(task.poolIds.map((id) => nonempty(names.get(id)?.subscription)).filter(text));
			if (task.subscription === void 0 && subscriptions.size === 1) [task.subscription] = subscriptions;
			task.poolIds = [...new Set(task.poolIds.flatMap((id) => canonical.get(id) ?? []))];
		}
	}
	return {
		pools: [...pools.values()],
		capacitySource: status
	};
}
function buildDashboardSnapshot(entries, input, projectId, now = Date.now(), { buildInfo = readBuildInfo(), taskDetails = false, onPlans, onWorktree, onCandidates, onSuppressed, remember = (_part, read) => read() } = {}) {
	const evidence = recordOf(input);
	const sources = keyed(evidence?.["projects"], "id");
	const work = entries.map((entry) => describeProject(entry, sources.get(entry.id), now, {
		taskDetails,
		onPlans,
		onWorktree,
		onCandidates,
		onSuppressed,
		remember
	}));
	const capacity = joinCapacity(evidence?.["capacity"], work, evidence?.["workspacePoolIds"], now);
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
	for (const value of list$1(outcomes)) {
		const entry = recordOf(value);
		if (!entry) continue;
		const projectId = nonempty(entry["projectId"]);
		if (projectId) projectCounts.set(projectId, (projectCounts.get(projectId) ?? 0) + 1);
		const host = nonempty(entry["host"]) ?? null;
		const groupKey = JSON.stringify([
			entry["role"],
			entry["taskClass"],
			entry["difficulty"],
			host
		]);
		let group = groupMap.get(groupKey);
		if (!group) {
			group = {
				role: entry["role"],
				taskClass: entry["taskClass"],
				difficulty: entry["difficulty"],
				host,
				candidates: /* @__PURE__ */ new Map()
			};
			groupMap.set(groupKey, group);
		}
		let candidate = group.candidates.get(entry["modelRevision"]);
		if (!candidate) {
			candidate = {
				modelRevision: entry["modelRevision"],
				samples: 0,
				firstPassAccepted: 0,
				cancellations: 0,
				infrastructureFailures: 0
			};
			group.candidates.set(entry["modelRevision"], candidate);
		}
		if (entry["result"] === "cancelled") candidate.cancellations += 1;
		else if (entry["result"] === "infrastructure-failure") candidate.infrastructureFailures += 1;
		else {
			candidate.samples += 1;
			if (entry["firstPassAccepted"]) candidate.firstPassAccepted += 1;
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
			const winner = candidates.find((candidate) => candidates.every((other) => candidate === other || candidate.interval !== null && other.interval !== null && candidate.interval.lower > other.interval.upper));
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
	}).sort((a, b) => String(a.role).localeCompare(String(b.role)) || String(a.taskClass).localeCompare(String(b.taskClass)) || String(a.difficulty).localeCompare(String(b.difficulty)) || (a.host ?? "").localeCompare(b.host ?? ""));
	const projectIds = [...projectCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([projectId, count]) => ({
		projectId,
		count
	}));
	return {
		enabled,
		chosen,
		totalOutcomes: list$1(outcomes).length,
		minSamples: MIN_LEARNING_SAMPLES,
		projectIds,
		groups,
		error: null
	};
}
function readLearningInsights(home, openStore) {
	try {
		const state = (openStore ?? openLearningStore)(home).inspect();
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
			error: nonempty(error instanceof Error ? error.message : void 0) ?? "Could not read local learning store."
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
			error: `${label}: ${errorMessage(error)}`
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
				personalError = errorMessage(error);
			}
		}
	} catch (error) {
		personalError = nonempty(error instanceof Error ? error.message : void 0) ?? "Could not read personal routing preferences.";
	}
	const projects = entries.map((entry) => {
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
						projectError = errorMessage(error);
					}
				}
			}
		} catch (error) {
			projectError = nonempty(error instanceof Error ? error.message : void 0) ?? `Could not read ${".upshot-routing.json"}.`;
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
async function buildDashboardInsights(entries, home = homedir(), now = Date.now(), { openLearningStore: opener } = {}) {
	return {
		learning: await Promise.resolve(readLearningInsights(home, opener)),
		routing: readRoutingInsights(entries, home, now),
		profiles: PROFILES.map((row) => ({ ...row }))
	};
}

// server/library/t3-reconciliation.ts
const hour = 36e5;
const pending = [
	"preparing",
	"queued",
	"starting"
];
const active = ["running", "waiting"];
const activeAttemptStates = /* @__PURE__ */ new Set([
	"reserved",
	"pending",
	"started"
]);
const terminal = /* @__PURE__ */ new Map([
	["completed", "completed"],
	["cancelled", "cancelled"],
	["failed", "failed"],
	["interrupted", "cancelled"],
	["rolled_back", "cancelled"]
]);
const controlChars = /[\x00-\x1f\x7f-\x9f]/;
const MAX_GIT_BUFFER = 1048576;
const opaque = (value) => typeof value === "string" && value.length > 0;
const time = (value) => typeof value === "string" ? Date.parse(value) : NaN;
const sha256$1 = (value) => createHash("sha256").update(value).digest("hex");
const t3SessionKey = (threadId) => sha256$1("t3:" + threadId);
const t3SessionId = (threadId) => "t3-" + t3SessionKey(threadId).slice(0, 16);
const t3AttemptId = (threadId, runId) => "t3-" + sha256$1("t3:" + threadId + ":" + runId).slice(0, 24);
function t3SessionsRunId(projectId) {
	const hex = sha256$1("upshot-t3-sessions-v1:" + projectId).slice(0, 32);
	return [
		hex.slice(0, 8),
		hex.slice(8, 12),
		"5" + hex.slice(13, 16),
		(parseInt(hex.charAt(16), 16) & 3 | 8).toString(16) + hex.slice(17, 20),
		hex.slice(20, 32)
	].join("-");
}
function gitIdentity(root) {
	if (!isLocalPath(root)) return;
	try {
		const path = canonicalPath(root);
		if (!isLocalPath(path)) return;
		const lines = runGitText(path, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel",
			"--git-dir",
			"--git-common-dir"
		], [], { maxBuffer: MAX_GIT_BUFFER }).trimEnd().split(/\r?\n/);
		if (lines.length !== 3) return;
		const [rawTop, rawGitDir, rawCommon] = lines;
		if (!isLocalPath(rawTop) || !isLocalPath(rawGitDir) || !isLocalPath(rawCommon)) return;
		const top = canonicalPath(rawTop);
		const gitDir = canonicalPath(rawGitDir);
		const common = canonicalPath(rawCommon);
		if (!isLocalPath(top) || top !== path || !isLocalPath(gitDir) || !isLocalPath(common)) return;
		return {
			top,
			gitDir,
			common,
			isLinkedWorktree: gitDir !== common
		};
	} catch {
		return;
	}
}
function gitShortBranch(root) {
	if (!isLocalPath(root)) return void 0;
	try {
		return runGitText(root, [
			"symbolic-ref",
			"--quiet",
			"--short",
			"HEAD"
		], [], { maxBuffer: MAX_GIT_BUFFER }).replace(/\r?\n$/, "") || void 0;
	} catch {
		return;
	}
}
const bindingSchema = object({
	id: string().min(1),
	attemptId: string().min(1),
	childThreadId: string().min(1),
	childRunId: string().min(1),
	coordinatorThreadId: string().min(1),
	kind: unknown().optional(),
	sliceRef: unknown().optional()
});
const delegationSchema = object({
	environmentId: unknown().optional(),
	threadId: unknown().optional()
});
const taskSchema = object({
	kind: unknown().optional(),
	childThreadId: unknown().optional()
});
const threadSchema = object({
	threadId: unknown().optional(),
	environmentId: unknown().optional(),
	projectId: unknown().optional(),
	worktreePath: unknown().optional(),
	status: unknown().optional(),
	latestRunId: unknown().optional(),
	activeRunId: unknown().optional(),
	parentThreadId: unknown().optional(),
	relationshipToParent: unknown().optional(),
	delegatedFrom: unknown().optional(),
	pendingBackgroundTasks: unknown().optional()
});
const readSchema = object({
	thread: threadSchema,
	checkedAt: unknown().optional(),
	environmentId: unknown().optional(),
	recentRuns: unknown().optional()
});
const runSchema = object({
	runId: unknown().optional(),
	status: unknown().optional(),
	completedAt: unknown().optional(),
	startedAt: unknown().optional(),
	requestedAt: unknown().optional(),
	model: unknown().optional(),
	executedModel: unknown().optional()
});
const projectSchema = object({
	id: unknown().optional(),
	environmentId: unknown().optional(),
	workspaceRoot: unknown().optional()
});
function parseRows(input, schema) {
	return (arraySchema.safeParse(input).data ?? []).flatMap((value) => {
		const parsed = schema.safeParse(value);
		return parsed.success ? [parsed.data] : [];
	});
}
function matchingRun(read, runId) {
	const matches = parseRows(read.recentRuns, runSchema).filter((row) => row.runId === runId);
	const [match] = matches;
	return matches.length === 1 && match ? {
		...match,
		runId
	} : void 0;
}
function sanitizeLabelPart(value, maxLength = 80) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	if (!trimmed || controlChars.test(trimmed)) return void 0;
	return trimmed.slice(0, maxLength).trimEnd() || void 0;
}
function sanitizeWorktreeLabel(top) {
	const name = basename(top);
	if (!name || name === "." || name === ".." || /[\\/:]/.test(name)) return void 0;
	return sanitizeLabelPart(name, 80);
}
function synthesizeT3Title(info, branchFor) {
	const branch = sanitizeLabelPart(branchFor(info.top), 80);
	if (branch) return `T3 \u00b7 ${branch}`;
	if (info.isLinkedWorktree) {
		const label = sanitizeWorktreeLabel(info.top);
		if (label) return `T3 \u00b7 ${label}`;
	}
	return "T3 session";
}
function sampledSession(sessionKey, top, linked, branch) {
	return {
		id: "t3-" + sessionKey.slice(0, 16),
		kind: "session",
		source: "t3",
		sessionKey,
		harness: "T3",
		...linked ? { worktreeKey: sha256$1(top) } : {},
		title: synthesizeT3Title({
			top,
			isLinkedWorktree: linked
		}, () => branch ?? void 0)
	};
}
function uniqueIndex(items, keyFor) {
	const result = /* @__PURE__ */ new Map();
	for (const item of items) {
		const key = keyFor(item);
		if (opaque(key)) result.set(key, result.has(key) ? void 0 : item);
	}
	return result;
}
function isSameEnvironment(read, project, environmentId) {
	const { thread } = read;
	if (read.environmentId && read.environmentId !== environmentId) return false;
	if (thread.environmentId && thread.environmentId !== environmentId) return false;
	const delegation = delegationSchema.safeParse(thread.delegatedFrom).data;
	if (delegation?.environmentId && delegation.environmentId !== environmentId) return false;
	if (project?.environmentId && project.environmentId !== environmentId) return false;
	return true;
}
function isOwned(parent, child, environmentId) {
	if (!parent || parent.threadId === child.threadId) return false;
	const delegation = delegationSchema.safeParse(child.delegatedFrom).data;
	if (delegation?.environmentId && delegation.environmentId !== environmentId) return false;
	const source = delegation?.threadId;
	if (source && source !== parent.threadId || child.parentThreadId && child.parentThreadId !== parent.threadId || child.relationshipToParent === "fork") return false;
	return source === parent.threadId || child.parentThreadId === parent.threadId && child.relationshipToParent === "subagent" || parseRows(parent.pendingBackgroundTasks, taskSchema).some((task) => task.kind === "subagent" && task.childThreadId === child.threadId);
}
function pendingSubagentIds(thread) {
	const ids = [];
	for (const task of parseRows(thread.pendingBackgroundTasks, taskSchema)) if (task.kind === "subagent" && opaque(task.childThreadId) && task.childThreadId !== thread.threadId) ids.push(task.childThreadId);
	return ids;
}
function runState(thread, run, observedAt) {
	if (typeof run.status !== "string" || thread.latestRunId !== run.runId || thread.status !== run.status) return;
	if (terminal.has(run.status)) {
		const endedAt = time(run.completedAt);
		if (thread.activeRunId === null && endedAt >= 0 && endedAt <= observedAt) return terminal.get(run.status);
	} else if (run.completedAt === null) {
		if (pending.includes(run.status) && (thread.activeRunId === null || thread.activeRunId === run.runId)) return "pending";
		const startedAt = time(run.startedAt);
		if (active.includes(run.status) && thread.activeRunId === run.runId && startedAt >= 0 && startedAt <= observedAt) return "started";
	}
}
function analyzeT3Evidence(registry, input, now, { includeUnbound }) {
	const entries = registry.list();
	const evidence = readObservations(registry.store, entries, now);
	const projects = new Map(evidence.projects.map((project) => [project.id, {
		...project,
		attempts: new Map(project.assignments.map((record) => [record.attemptId, record]))
	}]));
	const identities = /* @__PURE__ */ new Map();
	const branches = /* @__PURE__ */ new Map();
	function gitInfo(path) {
		if (!identities.has(path)) identities.set(path, gitIdentity(path));
		return identities.get(path);
	}
	function branchFor(top) {
		if (!branches.has(top)) branches.set(top, gitShortBranch(top));
		return branches.get(top);
	}
	const registered = uniqueIndex(entries, (entry) => gitInfo(entry.path)?.common);
	const environments = uniqueIndex(parseRows(input.projects, projectSchema), (project) => project.id);
	const reads = uniqueIndex(parseRows(input.reads, readSchema), (read) => read.thread.threadId);
	const fresh = (read) => read !== void 0 && typeof read.checkedAt === "number" && Number.isSafeInteger(read.checkedAt) && read.checkedAt > now - hour && read.checkedAt <= now;
	const projectOf = (thread) => typeof thread.projectId === "string" ? environments.get(thread.projectId) : void 0;
	const threadProject = (thread) => thread.worktreePath == null ? projectOf(thread) : void 0;
	const threadGitInfo = (thread) => gitInfo(thread.worktreePath ?? projectOf(thread)?.workspaceRoot);
	const bindings = [...new Map(parseRows(input.bindings, bindingSchema).map((binding) => [JSON.stringify([
		binding.id,
		binding.attemptId,
		binding.childThreadId,
		binding.childRunId,
		binding.coordinatorThreadId
	]), binding])).values()];
	const projectFor = (binding) => {
		const owner = reads.get(binding.coordinatorThreadId);
		const common = fresh(owner) ? threadGitInfo(owner.thread)?.common : void 0;
		return common === void 0 ? void 0 : registered.get(common);
	};
	const attemptKey = (binding) => {
		const project = projectFor(binding);
		return project ? JSON.stringify([project.id, binding.attemptId]) : void 0;
	};
	const byAttempt = uniqueIndex(bindings, attemptKey);
	const byChild = uniqueIndex(bindings, (binding) => binding.childThreadId);
	const boundRunKeys = new Set(bindings.map((binding) => JSON.stringify([binding.childThreadId, binding.childRunId])));
	const boundAttemptIds = new Set(bindings.map((binding) => t3AttemptId(binding.childThreadId, binding.childRunId)));
	const reconciledBoundChildrenByProject = /* @__PURE__ */ new Map();
	const activeBoundCoordinators = /* @__PURE__ */ new Set();
	for (const binding of bindings) {
		const key = attemptKey(binding);
		if (key === void 0 || byAttempt.get(key) !== binding || byChild.get(binding.childThreadId) !== binding) continue;
		const owner = reads.get(binding.coordinatorThreadId);
		const child = reads.get(binding.childThreadId);
		if (!fresh(owner) || !fresh(child) || !isOwned(owner.thread, child.thread, input.environmentId)) continue;
		if (!isSameEnvironment(owner, threadProject(owner.thread), input.environmentId) || !isSameEnvironment(child, threadProject(child.thread), input.environmentId)) continue;
		const ownerInfo = threadGitInfo(owner.thread);
		const childInfo = threadGitInfo(child.thread);
		const entry = projectFor(binding);
		if (!entry || !ownerInfo || childInfo?.common !== ownerInfo.common) continue;
		const run = matchingRun(child, binding.childRunId);
		if (!run) continue;
		const observedAt = child.checkedAt;
		const state = runState(child.thread, run, observedAt);
		const requestedAt = time(run.requestedAt);
		if (!state || !(requestedAt >= 0 && requestedAt <= observedAt)) continue;
		const project = projects.get(entry.id) ?? {
			id: entry.id,
			observedAt,
			attempts: /* @__PURE__ */ new Map()
		};
		const previous = project.attempts.get(binding.attemptId);
		if (previous && previous.id !== binding.id) continue;
		const sessionKey = t3SessionKey(binding.childThreadId);
		const worktreeKey = childInfo.isLinkedWorktree ? sha256$1(childInfo.top) : void 0;
		const boundKind = previous?.kind ?? (binding.kind === "review" ? "review" : void 0);
		let record;
		try {
			record = sanitizeAttempt({
				...previous,
				id: binding.id,
				attemptId: binding.attemptId,
				t3AttemptId: t3AttemptId(binding.childThreadId, binding.childRunId),
				state,
				kind: boundKind,
				sliceRef: previous?.sliceRef ?? binding.sliceRef,
				sessionKey,
				...worktreeKey ? { worktreeKey } : {},
				harness: previous?.harness ?? "T3",
				modelId: previous?.modelId ?? run.model,
				actualModelId: run.executedModel ?? previous?.actualModelId,
				startedAt: time(run.startedAt),
				endedAt: time(run.completedAt)
			}, observedAt, observedAt);
		} catch {
			continue;
		}
		mergeAttempt(project.attempts, {
			...record,
			firstObservedAt: previous?.firstObservedAt ?? requestedAt
		});
		project.observedAt = Math.max(project.observedAt ?? 0, observedAt);
		projects.set(entry.id, project);
		let boundChildren = reconciledBoundChildrenByProject.get(entry.id);
		if (!boundChildren) {
			boundChildren = /* @__PURE__ */ new Set();
			reconciledBoundChildrenByProject.set(entry.id, boundChildren);
		}
		boundChildren.add(binding.childThreadId);
		const merged = project.attempts.get(binding.attemptId);
		if (merged && activeAttemptStates.has(merged.state)) activeBoundCoordinators.add(binding.coordinatorThreadId);
	}
	const unboundByProject = /* @__PURE__ */ new Map();
	if (includeUnbound) {
		const candidatesByProject = /* @__PURE__ */ new Map();
		for (const read of reads.values()) {
			if (!fresh(read)) continue;
			const thread = read.thread;
			if (!opaque(thread.threadId) || !opaque(thread.latestRunId)) continue;
			if (!isSameEnvironment(read, threadProject(thread), input.environmentId)) continue;
			const info = threadGitInfo(thread);
			if (!info) continue;
			const entry = registered.get(info.common);
			if (!entry) continue;
			if (boundRunKeys.has(JSON.stringify([thread.threadId, thread.latestRunId]))) continue;
			if (thread.status === "waiting" && activeBoundCoordinators.has(thread.threadId)) continue;
			const run = matchingRun(read, thread.latestRunId);
			if (!run) continue;
			const observedAt = read.checkedAt;
			const state = runState(thread, run, observedAt);
			const requestedAt = time(run.requestedAt);
			if (!state || !(requestedAt >= 0 && requestedAt <= observedAt)) continue;
			let list = candidatesByProject.get(entry.id);
			if (!list) {
				list = [];
				candidatesByProject.set(entry.id, list);
			}
			list.push({
				thread: {
					...thread,
					threadId: thread.threadId
				},
				run,
				info,
				observedAt,
				state,
				requestedAt
			});
		}
		for (const [projectId, candidates] of candidatesByProject) {
			const boundChildren = reconciledBoundChildrenByProject.get(projectId) ?? /* @__PURE__ */ new Set();
			const candidateIds = new Set(candidates.map((item) => item.thread.threadId));
			const covered = new Set(boundChildren);
			for (const item of candidates) if (item.thread.status !== "waiting") covered.add(item.thread.threadId);
			else if (!pendingSubagentIds(item.thread).some((childId) => boundChildren.has(childId) || candidateIds.has(childId))) covered.add(item.thread.threadId);
			const excluded = /* @__PURE__ */ new Set();
			let changed = true;
			while (changed) {
				changed = false;
				for (const item of candidates) {
					if (item.thread.status !== "waiting" || excluded.has(item.thread.threadId)) continue;
					if (pendingSubagentIds(item.thread).some((childId) => covered.has(childId))) {
						excluded.add(item.thread.threadId);
						covered.add(item.thread.threadId);
						changed = true;
					}
				}
			}
			const project = projects.get(projectId);
			const batchMaxSeq = /* @__PURE__ */ new Map();
			const emitted = [];
			for (const item of candidates) {
				if (excluded.has(item.thread.threadId)) continue;
				const { thread, run, info, observedAt, state, requestedAt } = item;
				const id = t3SessionId(thread.threadId);
				const attemptId = t3AttemptId(thread.threadId, run.runId);
				const previous = project?.attempts.get(attemptId);
				if (previous && previous.id !== id) continue;
				let sequence;
				if (previous?.sequence !== void 0 && Number.isSafeInteger(previous.sequence) && previous.sequence >= 0) sequence = previous.sequence;
				else {
					let maxSeq = batchMaxSeq.get(id) ?? 0;
					if (project) {
						for (const existing of project.attempts.values()) if (existing.id === id && existing.sequence !== void 0 && Number.isSafeInteger(existing.sequence) && existing.sequence > maxSeq) maxSeq = existing.sequence;
					}
					sequence = maxSeq + 1;
				}
				batchMaxSeq.set(id, Math.max(batchMaxSeq.get(id) ?? 0, sequence));
				const sessionKey = t3SessionKey(thread.threadId);
				const worktreeKey = info.isLinkedWorktree ? sha256$1(info.top) : void 0;
				const title = synthesizeT3Title(info, branchFor);
				let record;
				try {
					record = sanitizeAttempt({
						id,
						attemptId,
						state,
						kind: "session",
						source: "t3",
						sessionKey,
						...worktreeKey ? { worktreeKey } : {},
						sequence,
						title,
						harness: "T3",
						modelId: previous?.modelId ?? run.model,
						actualModelId: run.executedModel ?? previous?.actualModelId,
						startedAt: time(run.startedAt),
						endedAt: time(run.completedAt)
					}, observedAt, observedAt);
				} catch {
					continue;
				}
				const firstObservedAt = previous ? Math.min(previous.firstObservedAt, requestedAt) : requestedAt;
				emitted.push({
					...record,
					firstObservedAt
				});
			}
			if (emitted.length > 0) unboundByProject.set(projectId, emitted);
		}
	}
	return {
		entries,
		projects,
		unboundByProject,
		boundAttemptIds
	};
}
function reconcileT3Observations(registry, value, now = Date.now(), options = {}) {
	const { version, projects: rawProjects, reads: rawReads, bindings: rawBindings, environmentId, includeUnbound: embedded } = recordSchema.safeParse(value).data ?? {};
	const projectsInput = arraySchema.safeParse(rawProjects).data;
	const reads = arraySchema.safeParse(rawReads).data;
	const bindings = arraySchema.safeParse(rawBindings).data;
	if (version !== 1 || !bindings || !projectsInput || !reads) throw new Error("Invalid T3 dashboard evidence.");
	const includeUnbound = options.includeUnbound === true || embedded === true;
	const { projects, unboundByProject, boundAttemptIds } = analyzeT3Evidence(registry, {
		projects: projectsInput,
		reads,
		bindings,
		environmentId
	}, now, { includeUnbound });
	if (includeUnbound) {
		if (boundAttemptIds.size > 0) for (const project of projects.values()) for (const attemptId of boundAttemptIds) {
			const existing = project.attempts.get(attemptId);
			if (existing?.kind === "session" && existing.source === "t3") project.attempts.delete(attemptId);
		}
		for (const [projectId, sessions] of unboundByProject) for (const record of sessions) {
			const project = projects.get(projectId) ?? {
				id: projectId,
				observedAt: record.observedAt,
				attempts: /* @__PURE__ */ new Map()
			};
			mergeAttempt(project.attempts, record);
			project.observedAt = Math.max(project.observedAt ?? 0, record.observedAt);
			projects.set(projectId, project);
		}
	}
	return {
		version: 1,
		projects: [...projects.values()].map(({ id, observedAt, assignmentsReadFailed, attempts, reports }) => ({
			...reports ? { reports } : {},
			id,
			observedAt,
			assignmentsComplete: false,
			...assignmentsReadFailed === true ? { assignmentsReadFailed } : {},
			assignments: [...attempts.values()].sort((a, b) => a.firstObservedAt - b.firstObservedAt || (a.sequence ?? 0) - (b.sequence ?? 0))
		}))
	};
}
function publishT3Sessions(registry, value, now = Date.now()) {
	const { version, projects: rawProjects, reads: rawReads, bindings: rawBindings, environmentId } = recordSchema.safeParse(value).data ?? {};
	const projects = arraySchema.safeParse(rawProjects).data;
	const reads = arraySchema.safeParse(rawReads).data;
	const bindings = arraySchema.safeParse(rawBindings).data;
	if (version !== 1 || !projects || !reads || rawBindings !== void 0 && !bindings) throw new Error("Invalid T3 dashboard evidence.");
	const { entries, unboundByProject, boundAttemptIds } = analyzeT3Evidence(registry, {
		projects,
		reads,
		bindings: bindings ?? [],
		environmentId
	}, now, { includeUnbound: true });
	const publishedProjects = [];
	let sessionsPublished = 0;
	let sessionsCleared = 0;
	for (const projectEntry of entries) {
		const projectId = projectEntry.id;
		const sessions = unboundByProject.get(projectId) ?? [];
		const runId = t3SessionsRunId(projectId);
		const runPath = join(registry.store, "observations", projectId, runId + ".json");
		const hasExistingFile = Boolean(lstatSync(runPath, { throwIfNoEntry: false }));
		if (sessions.length === 0 && (boundAttemptIds.size === 0 || !hasExistingFile)) continue;
		const observedAt = sessions.length > 0 ? Math.max(...sessions.map((record) => record.observedAt)) : 0;
		const result = publishObservation(registry, {
			version: 1,
			projectId,
			runId,
			observedAt,
			assignments: sessions
		}, now, {
			removeAttemptIds: boundAttemptIds,
			skipIfNoop: sessions.length === 0
		});
		if (!result.written) continue;
		const cleared = result.removed ?? 0;
		sessionsPublished += sessions.length;
		sessionsCleared += cleared;
		publishedProjects.push({
			projectId,
			runId,
			observedAt: result.observedAt,
			sessionsPublished: sessions.length,
			sessionsCleared: cleared
		});
	}
	return {
		version: 1,
		projectsUpdated: publishedProjects.length,
		sessionsPublished,
		sessionsCleared,
		projects: publishedProjects
	};
}

// server/library/cli.ts
const usage = [
	"Usage: upshot dashboard register ROOT [--name NAME]",
	"       upshot dashboard list",
	"       upshot dashboard resolve [PATH]",
	"       upshot dashboard remove ID_OR_ROOT",
	"       upshot dashboard publish --run RUN_UUID --slice PLAN/ID --report queued|dependency|ci|approval|resumed|cancelled|reset [--observed-at MS] [--project ID | --project-path PATH]",
	"       upshot dashboard publish FILE [--worktree PATH]",
	"       upshot dashboard publish --run RUN_UUID --id TASK_ID --attempt ATTEMPT_ID --state STATE [--project ID | --project-path PATH] [--kind plan|review] [--slice PLAN/ID | --plan PLAN] [--execution-environment ID] [--t3-attempt DIGEST] [--title TEXT] [--model MODEL_ID] [--actual-model MODEL_ID] [--harness HARNESS] [--worktree PATH] [--started-at MS] [--ended-at MS] [--observed-at MS] [--note TEXT] [--rationale TEXT] [--subscription TEXT] [--pool POOL_ID]...",
	"       upshot dashboard t3-publish FILE",
	"       upshot dashboard capacity save --provider <codex|claude|antigravity|manual> FILE",
	"       upshot dashboard capacity list",
	"       upshot dashboard capacity clear [--provider <codex|claude|antigravity|manual>] [--scope SCOPE | --all]",
	"       upshot dashboard hooks status [--harness <claude|antigravity|codex|all>]",
	"       upshot dashboard hooks enable [--harness <claude|antigravity|codex|all>]",
	"       upshot dashboard hooks disable [--harness <claude|antigravity|codex|all>]",
	"       upshot dashboard snapshot [--project ID_OR_ROOT] [--observations FILE | --codex-capacity FILE] [--demo] [--insights]",
	"       upshot dashboard serve [--demo] [--open | --no-open]",
	"       upshot dashboard status",
	"       upshot dashboard stop"
].join("\n");
const options = {
	register: { name: { type: "string" } },
	resolve: {},
	publish: {
		project: { type: "string" },
		"project-path": { type: "string" },
		report: { type: "string" },
		run: { type: "string" },
		id: { type: "string" },
		attempt: { type: "string" },
		state: { type: "string" },
		kind: { type: "string" },
		slice: { type: "string" },
		plan: { type: "string" },
		"execution-environment": { type: "string" },
		"t3-attempt": { type: "string" },
		title: { type: "string" },
		model: { type: "string" },
		"actual-model": { type: "string" },
		harness: { type: "string" },
		worktree: { type: "string" },
		"started-at": { type: "string" },
		"ended-at": { type: "string" },
		"observed-at": { type: "string" },
		note: { type: "string" },
		rationale: { type: "string" },
		subscription: { type: "string" },
		pool: {
			type: "string",
			multiple: true
		}
	},
	"t3-publish": {},
	snapshot: {
		project: { type: "string" },
		observations: { type: "string" },
		"codex-capacity": { type: "string" },
		demo: { type: "boolean" },
		synthetic: { type: "boolean" },
		insights: { type: "boolean" },
		stage: { type: "boolean" }
	}
};
const capacityOptions = {
	save: { provider: { type: "string" } },
	list: {},
	clear: {
		provider: { type: "string" },
		scope: { type: "string" },
		all: { type: "boolean" }
	}
};
const valuesSchema = object({
	provider: string().optional(),
	scope: string().optional(),
	all: boolean().optional(),
	name: string().optional(),
	project: string().optional(),
	"project-path": string().optional(),
	observations: string().optional(),
	"codex-capacity": string().optional(),
	demo: boolean().optional(),
	synthetic: boolean().optional(),
	insights: boolean().optional(),
	stage: boolean().optional(),
	report: string().optional(),
	run: string().optional(),
	id: string().optional(),
	attempt: string().optional(),
	state: string().optional(),
	kind: string().optional(),
	slice: string().optional(),
	title: string().optional(),
	model: string().optional(),
	plan: string().optional(),
	"execution-environment": string().optional(),
	"t3-attempt": string().optional(),
	"actual-model": string().optional(),
	harness: string().optional(),
	worktree: string().optional(),
	"started-at": string().optional(),
	"ended-at": string().optional(),
	"observed-at": string().optional(),
	note: string().optional(),
	rationale: string().optional(),
	subscription: string().optional(),
	pool: array(string()).optional()
});
function runCapacity(registry, [action, ...rest], now) {
	const flags = action !== void 0 && Object.hasOwn(capacityOptions, action) ? capacityOptions[action] : void 0;
	if (!flags) throw new Error("Invalid dashboard capacity command.");
	const parsed = parseArgs({
		args: rest,
		allowPositionals: action === "save",
		options: flags
	});
	const values = valuesSchema.parse(parsed.values);
	const [file] = parsed.positionals;
	const { positionals } = parsed;
	if (action === "save" && positionals.length === 1 && file !== void 0) {
		if (!values.provider) throw new Error("Capacity save requires --provider.");
		return saveCapacity(registry.store, values.provider, readLocalJson(file), now);
	}
	if (action === "list" && positionals.length === 0) return listCapacity(registry.store, now);
	if (action === "clear" && positionals.length === 0) return clearCapacity(registry.store, {
		provider: values.provider,
		scope: values.scope,
		all: values.all === true
	}, now);
	throw new Error("Invalid dashboard capacity command.");
}
const hooksActions = /* @__PURE__ */ new Set([
	"status",
	"enable",
	"disable"
]);
function runHooks(registry, [action, ...rest]) {
	if (action === void 0 || !hooksActions.has(action)) throw new Error("Invalid dashboard hooks command.");
	const { values } = parseArgs({
		args: rest,
		allowPositionals: false,
		options: { harness: { type: "string" } }
	});
	const harness = values.harness ?? "all";
	if (action === "status") return resolveHooksStatus(registry.store, { harness });
	return setActivityHooks(registry.store, action === "enable", { harness });
}
const PUBLISH_FLAG_KEYS = [
	"project",
	"project-path",
	"report",
	"run",
	"id",
	"attempt",
	"state",
	"kind",
	"slice",
	"plan",
	"execution-environment",
	"t3-attempt",
	"title",
	"model",
	"actual-model",
	"harness",
	"started-at",
	"ended-at",
	"observed-at",
	"note",
	"rationale",
	"subscription",
	"pool"
];
function parseTimestampFlag(raw, flagName, maxBound) {
	if (typeof raw !== "string" || !/^\d+$/.test(raw)) throw new Error(`Invalid ${flagName}: expected non-negative integer epoch milliseconds.`);
	const value = Number(raw);
	if (!Number.isSafeInteger(value) || value < 0 || value > maxBound) throw new Error(`Invalid ${flagName}: timestamp must be between 0 and now.`);
	return value;
}
function publishProject(registry, values) {
	if (values["project-path"] !== void 0) {
		const projectPath = values["project-path"];
		if (!projectPath.trim() || projectPath.startsWith("\\\\") || /^[\\/]{2}/.test(projectPath)) throw new Error("Invalid --project-path: expected a local non-UNC path.");
	}
	if (values.worktree !== void 0) {
		const precheck = registry.inspectWorktree(values.worktree);
		if (!precheck.ok) throw new Error(precheck.reason === "unc" ? "Invalid --worktree: expected a local non-UNC path." : "Invalid --worktree: expected an existing local Git checkout.");
	}
	let projectId;
	if (values.project !== void 0) {
		if (!values.project.trim()) throw new Error("Invalid --project: expected a registered project ID.");
		const entry = registry.list().find((item) => item.id === values.project);
		if (!entry) throw new Error("Invalid --project: project is not registered.");
		projectId = entry.id;
	} else {
		const resolved = registry.resolve(values["project-path"] ?? values.worktree ?? process.cwd());
		if (resolved.ambiguous) throw new Error("Ambiguous dashboard project registration for path; pass --project ID explicitly.");
		if (!resolved.registered || !resolved.project) return null;
		projectId = resolved.project.id;
	}
	return projectId;
}
function runPublish(registry, values, positionals, now) {
	if (positionals.length > 1) throw new Error("Invalid dashboard publish command.");
	if (positionals.length === 1) {
		if (PUBLISH_FLAG_KEYS.some((key) => values[key] !== void 0)) throw new Error("Cannot combine positional FILE with single-line publish flags.");
		const [file] = positionals;
		if (file === void 0) throw new Error("Invalid dashboard publish command.");
		const payload = readLocalJson(file);
		const publication = recordSchema.safeParse(payload).data;
		if (values.worktree !== void 0 && publication) {
			const derivedKey = registry.linkedWorktreeKey(values.worktree, publication["projectId"]);
			const assignments = arraySchema.safeParse(publication["assignments"]).data;
			if (derivedKey && assignments) publication["assignments"] = assignments.map((value) => {
				const record = recordSchema.safeParse(value).data;
				return record && record["worktreeKey"] === void 0 ? {
					...record,
					worktreeKey: derivedKey
				} : value;
			});
		}
		return publishObservation(registry, payload, now);
	}
	if (typeof values.run !== "string" || !runIdPattern.test(values.run)) throw new Error("Invalid --run: expected a lowercase UUID.");
	const observedAt = values["observed-at"] !== void 0 ? parseTimestampFlag(values["observed-at"], "--observed-at", now) : now;
	const unregistered = {
		published: false,
		skipped: true,
		reason: "unregistered"
	};
	if (values.report !== void 0) {
		const allowed = /* @__PURE__ */ new Set([
			"project",
			"project-path",
			"run",
			"report",
			"slice",
			"observed-at"
		]);
		if (Object.keys(values).some((key) => !allowed.has(key)) || !values.slice || !sliceRefPattern.test(values.slice)) throw new Error("A --report requires --slice and cannot include assignment flags.");
		if (!sliceReportSchema.shape.state.safeParse(values.report).success) throw new Error("Invalid --report.");
		const projectId = publishProject(registry, values);
		if (!projectId) return unregistered;
		const reports = [{
			sliceRef: values.slice,
			at: observedAt,
			state: values.report
		}];
		return {
			published: true,
			...publishObservation(registry, {
				version: 1,
				projectId,
				runId: values.run,
				observedAt,
				assignments: [],
				reports
			}, now)
		};
	}
	if (typeof values.id !== "string" || !tokenPattern.test(values.id)) throw new Error("Invalid --id: expected a valid token.");
	if (typeof values.attempt !== "string" || !tokenPattern.test(values.attempt)) throw new Error("Invalid --attempt: expected a valid token.");
	if (typeof values.state !== "string" || !assignmentStates$1.includes(values.state)) throw new Error(`Invalid --state: expected one of ${assignmentStates$1.join(", ")}.`);
	if (values.kind !== void 0 && values.kind !== "plan" && values.kind !== "review") throw new Error("Invalid --kind: expected \"plan\" or \"review\" (omit for implementation).");
	if (values.slice !== void 0 && !sliceRefPattern.test(values.slice)) throw new Error("Invalid --slice: expected <plan>/<id>.");
	if (values.plan !== void 0 && (values.kind !== "plan" || values.slice !== void 0 || !activityPlanSchema.safeParse(values.plan).success)) throw new Error("Invalid --plan: expected a plan key with --kind plan and no --slice.");
	if (values["execution-environment"] !== void 0 && !executionEnvironmentSchema.safeParse(values["execution-environment"]).success) throw new Error("Invalid --execution-environment: expected a verified environment ID.");
	if (values["t3-attempt"] !== void 0 && !t3AttemptPattern.test(values["t3-attempt"])) throw new Error("Invalid --t3-attempt: expected the T3 thread/run digest.");
	if (values.title !== void 0 && printableField(values.title, 160) === void 0) throw new Error("Invalid --title: expected printable text (1-160 chars, no control characters).");
	if (values.model !== void 0 && !tokenPattern.test(values.model)) throw new Error("Invalid --model: expected a valid token.");
	if (values["actual-model"] !== void 0 && !tokenPattern.test(values["actual-model"])) throw new Error("Invalid --actual-model: expected a valid token.");
	if (values.harness !== void 0 && !tokenPattern.test(values.harness)) throw new Error("Invalid --harness: expected a valid token.");
	if (values.subscription !== void 0 && printableField(values.subscription, 80) === void 0) throw new Error("Invalid --subscription: expected printable text (1-80 chars, no control characters).");
	if (values.note !== void 0 && printableField(values.note, 120) === void 0) throw new Error("Invalid --note: expected printable text (1-120 chars, no control characters).");
	if (values.rationale !== void 0 && printableField(values.rationale, 400) === void 0) throw new Error("Invalid --rationale: expected printable text (1-400 chars, no control characters).");
	if (values.pool !== void 0) {
		for (const poolId of values.pool) if (!tokenPattern.test(poolId)) throw new Error("Invalid --pool: expected valid pool token(s).");
	}
	const startedAt = values["started-at"] !== void 0 ? parseTimestampFlag(values["started-at"], "--started-at", now) : void 0;
	const isTerminal = assignmentStates$1.indexOf(values.state) >= 3;
	const endedAt = values["ended-at"] !== void 0 ? parseTimestampFlag(values["ended-at"], "--ended-at", now) : isTerminal ? observedAt : void 0;
	if (startedAt !== void 0 && endedAt !== void 0 && endedAt < startedAt) throw new Error("Invalid --ended-at: cannot be earlier than --started-at.");
	const projectId = publishProject(registry, values);
	if (!projectId) return unregistered;
	let worktreeKey;
	if (values.worktree !== void 0) {
		const inspected = registry.inspectWorktree(values.worktree, projectId);
		if (!inspected.ok) throw new Error("Invalid --worktree: checkout does not belong to the target registered project.");
		worktreeKey = inspected.worktreeKey;
	}
	const assignment = {
		id: values.id,
		attemptId: values.attempt,
		state: values.state,
		observedAt
	};
	if (values.kind !== void 0) assignment.kind = values.kind;
	if (values.slice !== void 0) assignment.sliceRef = values.slice;
	if (values.plan !== void 0) assignment.planKey = values.plan;
	if (values["execution-environment"] !== void 0) assignment.executionEnvironment = values["execution-environment"];
	if (values["t3-attempt"] !== void 0) assignment.t3AttemptId = values["t3-attempt"];
	if (values.title !== void 0) assignment.title = values.title;
	if (values.model !== void 0) assignment.modelId = values.model;
	if (values["actual-model"] !== void 0) assignment.actualModelId = values["actual-model"];
	if (values.harness !== void 0) assignment.harness = values.harness;
	if (values.subscription !== void 0) assignment.subscription = values.subscription;
	if (values.note !== void 0) assignment.note = values.note;
	if (values.rationale !== void 0) assignment.rationale = values.rationale;
	if (values.pool !== void 0) assignment.poolIds = values.pool;
	if (worktreeKey !== void 0) assignment.worktreeKey = worktreeKey;
	if (startedAt !== void 0) assignment.startedAt = startedAt;
	if (endedAt !== void 0) assignment.endedAt = endedAt;
	return {
		published: true,
		...publishObservation(registry, {
			version: 1,
			projectId,
			runId: values.run,
			observedAt,
			assignments: [assignment]
		}, now, {
			...values.state === "started" && startedAt === void 0 ? { defaultStartedAt: true } : {},
			validateEndedAfterStarted: true
		})
	};
}
async function prepareSnapshotForCli(registry, values, now) {
	const isSynthetic = values.demo === true || values.synthetic === true;
	const includeInsights = values.insights === true;
	if (isSynthetic && includeInsights) throw new Error("Cannot combine --insights with --demo.");
	const entries = registry.list();
	const selected = values.project === void 0 ? void 0 : registry.find(values.project, entries);
	const input = values.observations === void 0 ? readObservations(registry.store, entries, now) : readLocalJson(values.observations);
	const evidence = recordSchema.safeParse(input).data;
	if (evidence?.["version"] !== 1) throw new Error("Unsupported dashboard observations.");
	let persisted = null;
	if (!isSynthetic) try {
		persisted = readPersistedCapacity(registry.store, now);
	} catch {
		persisted = null;
	}
	let overlay = null;
	let overlayIds = [];
	if (values.observations === void 0 && values["codex-capacity"] !== void 0) {
		const converted = codexCapacity(readLocalJson(values["codex-capacity"]), now);
		overlay = {
			...converted,
			overlay: true
		};
		overlayIds = converted.pools.map((pool) => pool.id);
	} else if (values.observations !== void 0) {
		if (evidence["capacity"]) overlay = {
			...recordSchema.safeParse(evidence["capacity"]).data,
			overlay: true
		};
	}
	if (persisted || overlay) {
		const merged = mergeCapacityEvidence(persisted, overlay);
		evidence["capacity"] = merged;
		const mergedIds = new Set(merged.pools.map((pool) => pool.id));
		const extraPools = [...persisted ? persisted.pools.map((pool) => pool.id).filter((id) => mergedIds.has(id)) : [], ...overlayIds.filter((id) => mergedIds.has(id))];
		if (extraPools.length > 0) evidence["workspacePoolIds"] = [.../* @__PURE__ */ new Set([...arraySchema.safeParse(evidence["workspacePoolIds"]).data ?? [], ...extraPools])];
	}
	const snapshot = buildDashboardSnapshot(entries, evidence, selected?.id, now);
	return { snapshot: includeInsights ? {
		...snapshot,
		insights: await buildDashboardInsights(entries, homedir(), now)
	} : snapshot };
}
async function runDashboard([command, ...args]) {
	try {
		const registry = openRegistry();
		const now = Date.now();
		let output;
		let stderr = "";
		if (command === "capacity") output = runCapacity(registry, args, now);
		else if (command === "hooks") {
			output = runHooks(registry, args);
			const hooksAction = args[0];
			const status = recordSchema.safeParse(output).data;
			const hooksError = hooksAction === "disable" ? status?.["deregistrationError"] : hooksAction === "enable" ? status?.["registrationError"] : null;
			if (typeof hooksError === "string" && hooksError) return {
				code: 2,
				stdout: JSON.stringify(output, null, 2),
				stderr: hooksError + "\n"
			};
		} else {
			const parsed = parseArgs({
				args,
				allowPositionals: true,
				options: command !== void 0 && Object.hasOwn(options, command) ? options[command] ?? {} : {}
			});
			const values = valuesSchema.parse(parsed.values);
			const { positionals } = parsed;
			const [project] = positionals;
			if (command === "list" && positionals.length === 0) output = registry.list();
			else if (command === "resolve" && positionals.length <= 1) output = registry.resolve(project);
			else if (command === "register" && positionals.length === 1 && project !== void 0) output = registry.register(project, values.name);
			else if (command === "remove" && positionals.length === 1 && project !== void 0) output = registry.remove(project);
			else if (command === "publish") output = runPublish(registry, values, positionals, now);
			else if (command === "t3-publish" && positionals.length === 1 && project !== void 0) output = publishT3Sessions(registry, readLocalJson(project), now);
			else if (command === "snapshot" && positionals.length === 0) {
				if (values.stage) throw new Error("--stage was removed. Use upshot dashboard serve for the live page.");
				if (values.synthetic) stderr = "Use --demo in place of --synthetic.\n";
				output = await prepareSnapshotForCli(registry, values, now);
			} else throw new Error("Invalid dashboard command.");
		}
		return {
			code: 0,
			stdout: JSON.stringify(output, null, 2),
			stderr
		};
	} catch (error) {
		return {
			code: 2,
			stdout: "",
			stderr: (errorCode(error) ? "Could not read or update local dashboard files." : errorMessage(error)) + "\n" + usage
		};
	}
}

// server/library/ui-prefs.ts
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
const objectSchema = custom((value) => value !== null && typeof value === "object" && !Array.isArray(value));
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
function validateUiPrefs(value) {
	const input = objectSchema.safeParse(value).data;
	if (!input) throw new TypeError("UI preferences must be an object.");
	for (const key of Object.keys(input)) if (!ALLOWED_KEYS.has(key)) throw new TypeError(`UI preferences: unknown field "${key}".`);
	if (input["version"] !== void 0 && input["version"] !== 1) throw new TypeError("UI preferences: version must be 1.");
	const prefs = { ...DEFAULT_UI_PREFS };
	if (input["refreshIntervalSec"] !== void 0) {
		if (typeof input["refreshIntervalSec"] !== "number" || !ALLOWED_REFRESH_INTERVALS.has(input["refreshIntervalSec"])) throw new TypeError("UI preferences: refreshIntervalSec must be 0, 30, 60, or 300.");
		prefs.refreshIntervalSec = input["refreshIntervalSec"];
	}
	if (input["timeZoneMode"] !== void 0) {
		if (typeof input["timeZoneMode"] !== "string" || !ALLOWED_TIME_ZONE_MODES.has(input["timeZoneMode"])) throw new TypeError("UI preferences: timeZoneMode must be \"local\" or \"utc\".");
		prefs.timeZoneMode = input["timeZoneMode"];
	}
	if (input["defaultOpenOnly"] !== void 0) {
		if (typeof input["defaultOpenOnly"] !== "boolean") throw new TypeError("UI preferences: defaultOpenOnly must be a boolean.");
		prefs.defaultOpenOnly = input["defaultOpenOnly"];
	}
	if (input["defaultView"] !== void 0) {
		if (typeof input["defaultView"] !== "string" || !ALLOWED_VIEWS.has(input["defaultView"])) throw new TypeError("UI preferences: defaultView must be list, board, graph, or timeline.");
		prefs.defaultView = input["defaultView"];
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
		throw new TypeError(`UI preferences: invalid JSON (${error instanceof Error ? error.message : String(error)}).`, { cause: error });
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
	if (expectedRevision !== void 0 && currentRevision !== expectedRevision) throw Object.assign(/* @__PURE__ */ new Error("UI preferences changed on disk since last load."), {
		code: "REVISION_CONFLICT",
		currentRevision
	});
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

// server/plans/links.ts
const FOLDER = "docs/plans";
function linkTarget(href, plan) {
	if (href.startsWith("#")) return {
		to: "plan",
		plan,
		anchor: decoded(href.slice(1))
	};
	if (/^https:\/\//i.test(href)) {
		const url = URL.parse(href);
		return url === null ? { to: "nowhere" } : {
			to: "web",
			url: url.href,
			host: url.host
		};
	}
	if (/^[\\/]{2}|^[^/?#]*:/.test(href)) return { to: "nowhere" };
	const [, path = "", anchor] = /^([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/.exec(href) ?? [];
	const target = posix.normalize(posix.join(FOLDER, decoded(path)));
	const [, name] = /^docs\/plans\/([^/\\\p{Cc}]+\.md)$/u.exec(target) ?? [];
	if (name !== void 0) return {
		to: "plan",
		plan: name,
		anchor: anchor === void 0 || anchor === "" ? null : decoded(anchor)
	};
	return {
		to: "file",
		name: target.startsWith("../") ? posix.basename(target) : target
	};
}
function decoded(text) {
	try {
		return decodeURIComponent(text);
	} catch {
		return text;
	}
}

// server/plans/blocks.ts
const DEEPEST = 20;
const KNOWN = /* @__PURE__ */ new Set([
	"blockquote",
	"br",
	"checkbox",
	"code",
	"codespan",
	"def",
	"del",
	"em",
	"escape",
	"heading",
	"hr",
	"html",
	"image",
	"link",
	"list",
	"list_item",
	"paragraph",
	"space",
	"strong",
	"table",
	"text"
]);
const ENTITIES = {
	amp: "&",
	apos: "'",
	colon: ":",
	copy: "©",
	gt: ">",
	hellip: "…",
	lt: "<",
	mdash: "—",
	middot: "·",
	nbsp: "\xA0",
	ndash: "–",
	quot: "\"",
	rarr: "→",
	times: "×"
};
function normalText(text) {
	return text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
}
function hashOf(text) {
	return createHash("sha256").update(text).digest("hex");
}
function readPlan(file, indexText) {
	const text = normalText(file.text);
	const { plans: [plan], slices } = snapshotSchema.parse(buildSliceSnapshot({
		indexText,
		plans: [{
			name: file.name,
			text
		}]
	}));
	const reader = new BlockReader(file.name, slices);
	try {
		reader.read(Ir(text), {
			depth: 0,
			quote: 0
		});
	} catch (error) {
		if (!(error instanceof RangeError)) throw error;
		reader.restart(text);
	}
	return {
		plan: file.name,
		title: plan.title,
		state: plan.state,
		hash: hashOf(text),
		blocks: reader.blocks,
		slices: slices.map((slice) => ({
			...slice,
			dependsOn: slice.dependsOn.map((item) => item.text)
		}))
	};
}
const snapshotSchema = object({
	plans: tuple([object({
		title: string(),
		state: planStateSchema.nullable()
	})]),
	slices: array(planSliceSchema.extend({ dependsOn: array(object({ text: string() })) }))
});
var BlockReader = class {
	blocks = [];
	#plan;
	#slices;
	#headings = [];
	#occurrence = 0;
	#occurrences = /* @__PURE__ */ new Map();
	#copies = /* @__PURE__ */ new Map();
	#anchors = /* @__PURE__ */ new Map();
	constructor(plan, slices) {
		this.#plan = plan;
		this.#slices = slices;
	}
	restart(text) {
		this.blocks = [];
		this.#headings = [];
		this.#occurrence = 0;
		this.#copies.clear();
		this.blocks.push({
			...this.#place({
				depth: 0,
				quote: 0
			}, text),
			type: "code",
			language: null,
			text
		});
	}
	read(tokens, place) {
		for (const token of tokens) if (isKnown(token)) this.#block(token, place);
	}
	#block(token, place) {
		const add = (text) => this.#place(place, text);
		switch (token.type) {
			case "heading":
				this.#heading(token, place);
				return;
			case "paragraph":
			case "text":
				this.blocks.push({
					...add(token.text),
					type: "paragraph",
					text: this.#inline(tokensOf(token))
				});
				return;
			case "list":
				this.#list(token, place);
				return;
			case "blockquote":
				if (place.quote < DEEPEST) this.read(token.tokens, {
					...place,
					quote: place.quote + 1
				});
				else this.#source(token, place);
				return;
			case "code":
				this.blocks.push({
					...add(token.text),
					type: "code",
					language: token.lang?.split(/\s/)[0] ?? null,
					text: token.text
				});
				return;
			case "table":
				this.blocks.push({
					...add(token.raw),
					type: "table",
					align: token.align,
					header: token.header.map((cell) => this.#inline(cell.tokens)),
					rows: token.rows.map((row) => row.map((cell) => this.#inline(cell.tokens)))
				});
				return;
			case "html":
				this.blocks.push({
					...add(token.text),
					type: "html",
					text: token.text.trimEnd()
				});
				return;
			case "hr":
				this.blocks.push({
					...add("---"),
					type: "rule"
				});
				return;
		}
	}
	#source(token, place) {
		this.blocks.push({
			...this.#place(place, token.raw),
			type: "code",
			language: null,
			text: token.raw
		});
	}
	#heading(token, place) {
		const text = this.#inline(token.tokens);
		const above = this.#headings.slice(0, token.depth - 1);
		this.#enter(above);
		const base = token.text.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-");
		const seen = this.#anchors.get(base) ?? 0;
		this.#anchors.set(base, seen + 1);
		const anchor = seen === 0 ? base : `${base}-${String(seen)}`;
		const slice = token.depth === 2 || token.depth === 3 ? this.#slices.find((one) => one.anchor === anchor) : void 0;
		this.#slices = this.#slices.filter((one) => one !== slice);
		this.blocks.push({
			...this.#place(place, token.text),
			type: "heading",
			level: token.depth,
			anchor,
			slice: slice?.ref ?? null,
			text
		});
		if (token.depth === 1) {
			this.#enter([]);
			return;
		}
		above[token.depth - 1] = plainText(text);
		this.#enter(above);
		const key = JSON.stringify(this.#path());
		this.#occurrence = this.#occurrences.get(key) ?? 0;
		this.#occurrences.set(key, this.#occurrence + 1);
	}
	#enter(headings) {
		this.#headings = headings;
		this.#occurrence = Math.max(0, (this.#occurrences.get(JSON.stringify(this.#path())) ?? 0) - 1);
	}
	#path() {
		return this.#headings.filter((heading) => heading !== void 0);
	}
	#place(place, text) {
		const hash = hashOf(text.replace(/\s+/g, " ").trim());
		const headings = this.#path();
		const key = JSON.stringify([
			headings,
			this.#occurrence,
			hash
		]);
		const copy = this.#copies.get(key) ?? 0;
		this.#copies.set(key, copy + 1);
		return {
			paragraph: {
				headings,
				heading: this.#occurrence,
				hash,
				copy
			},
			...place
		};
	}
	#list(list, place) {
		if (place.depth >= DEEPEST) {
			this.#source(list, place);
			return;
		}
		const inside = {
			...place,
			depth: place.depth + 1
		};
		for (const [index, item] of list.items.entries()) {
			const rest = item.tokens.filter((token) => token.type !== "checkbox" && token.type !== "space");
			const [lead] = rest;
			const written = lead !== void 0 && isKnown(lead) && (lead.type === "text" || lead.type === "paragraph") ? lead : void 0;
			this.blocks.push({
				...this.#place(inside, written === void 0 ? "" : written.text.replace(/^\[[ xX]\] /, "")),
				type: "item",
				number: list.ordered ? Number(list.start) + index : null,
				first: index === 0,
				checked: item.task ? item.checked === true : null,
				text: written === void 0 ? [] : this.#inline(tokensOf(written))
			});
			this.read(written === void 0 ? rest : rest.slice(1), inside);
		}
	}
	#inline(tokens, depth = 0) {
		const found = [];
		for (const token of tokens) {
			if (!isKnown(token) || token.type === "checkbox") continue;
			const node = this.#node(token, depth);
			const last = found.at(-1);
			if (node.type === "text" && last?.type === "text") last.text += node.text;
			else found.push(node);
		}
		return found;
	}
	#node(token, depth) {
		switch (token.type) {
			case "br": return { type: "break" };
			case "codespan": return {
				type: "code",
				text: token.text
			};
			case "image": return {
				type: "image",
				text: readEntities(token.text)
			};
			case "text": return {
				type: "text",
				text: readEntities(token.text)
			};
			case "escape": return {
				type: "text",
				text: token.text
			};
			case "strong":
			case "em":
			case "del":
			case "link": {
				if (depth >= DEEPEST) break;
				const children = this.#inline(token.tokens, depth + 1);
				if (token.type === "link") return {
					type: "link",
					target: linkTarget(readEntities(token.href), this.#plan),
					children
				};
				return {
					type: token.type === "strong" ? "strong" : token.type === "em" ? "emphasis" : "deleted",
					children
				};
			}
		}
		return {
			type: "text",
			text: token.raw
		};
	}
};
function isKnown(token) {
	return KNOWN.has(token.type);
}
function tokensOf(token) {
	return "tokens" in token ? token.tokens : [{
		type: "text",
		raw: token.raw,
		text: token.text,
		escaped: false
	}];
}
function readEntities(text) {
	return text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g, (whole, decimal, hex, name) => {
		if (name !== void 0) return (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : void 0) ?? whole;
		const code = decimal === void 0 ? Number.parseInt(hex ?? "", 16) : Number(decimal);
		return code > 0 && code <= 1114111 && !(code >= 55296 && code <= 57343) ? String.fromCodePoint(code) : "�";
	});
}

// server/plans/versions.ts
const loadedPlansSchema = object({
	indexText: string(),
	plans: array(object({
		name: planNameSchema,
		text: string()
	}))
});
const PLANS = "docs/plans/";
const LONGEST_PLAN = 1048576;
const TIMEOUT = { timeout: 3e3 };
const COMMITS = "500";
function readVersions(own, worktrees, defaultPlans) {
	const found = {
		versions: [],
		contents: /* @__PURE__ */ new Map()
	};
	const listed = /* @__PURE__ */ new Set();
	const onDefault = new Map(defaultPlans?.plans.map(({ name, text }) => [name, normalText(text)]));
	const add = (file, indexText, source) => {
		const text = normalText(file.text);
		const key = contentKey(file.name, text);
		if (text.length > LONGEST_PLAN || listed.has(key)) return;
		listed.add(key);
		const content = readOnce(key, file, indexText);
		found.contents.set(key, content);
		found.versions.push({
			plan: file.name,
			source,
			title: content.title,
			state: content.state,
			hash: content.hash,
			textOnDefaultBranch: onDefault.get(file.name) === text
		});
	};
	for (const file of own?.plans ?? []) add(file, own?.indexText ?? "", { kind: "default" });
	const changed = worktrees.flatMap((worktree) => {
		const plans = changedPlans(worktree);
		return plans.files.map((file) => ({
			file,
			indexText: plans.indexText,
			source: {
				kind: "worktree",
				id: worktree.id,
				branch: worktree.branch
			}
		}));
	});
	const order = (one) => [
		one.file.name,
		one.source.branch ?? "",
		one.source.id
	].join("\0");
	changed.sort((a, b) => order(a) < order(b) ? -1 : 1);
	for (const { file, indexText, source } of changed) add(file, indexText, source);
	return found;
}
function contentKey(plan, text) {
	return versionKey({
		plan,
		hash: hashOf(text)
	});
}
function versionKey({ plan, hash }) {
	return `${hash} ${plan}`;
}
const contents = /* @__PURE__ */ new Map();
function readOnce(key, file, indexText) {
	const read = `${key} ${hashOf(indexText)}`;
	const content = contents.get(read) ?? readPlan(file, indexText);
	contents.delete(read);
	contents.set(read, content);
	for (const oldest of contents.keys()) {
		if (contents.size <= 500) break;
		contents.delete(oldest);
	}
	return content;
}
function changedPlans(worktree) {
	const none = {
		indexText: "",
		files: []
	};
	const { path, headOid, defaultOid, ahead, dirty, filterArgs } = worktree;
	if (headOid === null || defaultOid === null || ahead === 0 && dirty === false) return none;
	try {
		const safe = [
			"-c",
			"diff.external=",
			...filterArgs
		];
		const committed = ahead === 0 ? [] : list(runGitText(path, [
			"diff",
			"--name-only",
			"--no-renames",
			"--no-ext-diff",
			"--no-textconv",
			"-z",
			`${defaultOid}...${headOid}`,
			"--",
			PLANS
		], safe, TIMEOUT));
		const uncommitted = dirty === false ? [] : list(runGitText(path, [
			"status",
			"--porcelain",
			"--no-renames",
			"--untracked-files=all",
			"-z",
			"--",
			PLANS
		], safe, TIMEOUT)).map((entry) => entry.slice(3));
		const names = new Set([...committed, ...uncommitted].flatMap((file) => {
			const name = file.startsWith(PLANS) ? file.slice(11) : "";
			return planNameSchema.safeParse(name).success ? [name] : [];
		}));
		if (names.size === 0 || !safePlanSource(path)) return none;
		const merged = mergedTexts(worktree, safe);
		const files = [...names].flatMap((name) => {
			const text = readIfPresent(join(path, PLANS, name));
			return text === null || merged.has(blobId(normalText(text), headOid.length)) ? [] : [{
				name,
				text
			}];
		});
		return {
			indexText: fs.readFileSync(join(path, "docs", "plans.md"), "utf8"),
			files
		};
	} catch {
		return none;
	}
}
function mergedTexts({ path, headOid, defaultOid }, safe) {
	const log = runGitText(path, [
		"log",
		"--format=",
		"--raw",
		"--no-abbrev",
		"--no-renames",
		"--no-ext-diff",
		`--max-count=${COMMITS}`,
		`${String(headOid)}..${String(defaultOid)}`,
		"--",
		PLANS
	], safe, TIMEOUT);
	return new Set(Array.from(log.matchAll(/^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) /gm), ([, id = ""]) => id));
}
function blobId(text, length) {
	return createHash(length === 40 ? "sha1" : "sha256").update(`blob ${String(Buffer.byteLength(text))}\0${text}`).digest("hex");
}
function list(output) {
	return String(output).split("\0").filter((entry) => entry !== "");
}
function readIfPresent(path) {
	try {
		return fs.readFileSync(path, "utf8");
	} catch {
		return null;
	}
}

// server/protocol/index.ts
const SNAPSHOT_DEADLINE_MS = 3e4;
const SAMPLE_FRESH_MS = 6e4;
const sampleProofs = array(object({
	index: countSchema,
	proof: hashSchema.nullable()
})).max(64);
const sampleSchema = strictObject({
	sessionKey: hashSchema,
	attemptId: string().regex(/^t3-[a-f0-9]{24}$/),
	checkout: hashSchema,
	observedAt: countSchema,
	state: _enum(["pending", "started"]),
	executionEnvironment: executionEnvironmentSchema.optional(),
	crossEnvironmentParent: literal(true).optional()
});
const targetSchema = object({ common: hashSchema });
const requestSchema = discriminatedUnion("ask", [object({
	ask: literal("scan"),
	now: countSchema
}), object({
	ask: literal("project"),
	now: countSchema,
	id: hashSchema,
	fresh: boolean(),
	known: array(string()),
	samples: array(sampleSchema).max(64).optional(),
	sampleProofs: sampleProofs.optional()
})]);
const scanSchema = object({
	projects: array(object({
		id: hashSchema,
		name: string(),
		root: string().nullable(),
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
	target: targetSchema.optional(),
	discoveryComplete: boolean().optional(),
	liveTasks: array(taskSchema$1).optional(),
	sampleIndexes: array(countSchema).optional(),
	sampleProofs: sampleProofs.optional(),
	liveSuppressions: array(object({
		taskId: string(),
		sampleIndexes: array(countSchema)
	})).optional(),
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

// server/builder/activity-report.ts
const BINDING_AFTER_EXPIRY_MS = 36e5;
const CORRELATION_BYTES = 32;
function activityKey(key, ...parts) {
	if (key.byteLength !== CORRELATION_BYTES) throw new Error("Invalid activity correlation key.");
	const [type, ...fields] = parts;
	const hmac = createHmac("sha256", key);
	for (const field of [`upshot/activity/v1/${type}`, ...fields]) {
		const bytes = Buffer.from(field, "utf8");
		const length = Buffer.alloc(4);
		length.writeUInt32BE(bytes.length);
		hmac.update(length).update(bytes);
	}
	return hmac.digest("hex");
}
function sampleIsCurrent({ observedAt }, now) {
	return observedAt <= now && now - observedAt < 6e4;
}
function currentActivitySamples(samples, checkouts, now) {
	const verified = new Set(checkouts);
	return samples.filter((sample) => sampleIsCurrent(sample, now) && verified.has(sample.checkout));
}
function scopeOf({ sliceRef, kind, planKey }) {
	if (sliceRef !== void 0) return {
		kind: "slice",
		key: sliceRef
	};
	if (kind === "plan" && planKey !== void 0) return {
		kind: "plan",
		key: planKey
	};
	return { kind: "project" };
}
function assignmentOf(key, run, record, reset, now, nativeTurn) {
	const { id, attemptId, observedAt, firstObservedAt, startedAt, state } = record;
	const age = now - observedAt;
	if (record.kind === "session" && (!nativeTurn || !record.source?.endsWith("-hook") || state !== "started" || age >= 36e5)) return void 0;
	if (age >= 36e5 + BINDING_AFTER_EXPIRY_MS) return void 0;
	const assignmentKey = activityKey(key, "assignment", run, id, attemptId);
	const t3Key = record.t3AttemptId === void 0 ? void 0 : activityKey(key, "t3-attempt", record.t3AttemptId);
	const execution = record.kind === "session" ? { source: "reporter" } : record.executionEnvironment === void 0 ? { source: "unknown" } : {
		source: "environment",
		key: activityKey(key, "environment", record.executionEnvironment)
	};
	const match = {
		assignmentKey,
		runKey: activityKey(key, "coordinator-run", run),
		...t3Key === void 0 ? {} : { t3Key },
		execution,
		observedAt
	};
	if (state === "completed" || state === "cancelled" || state === "failed") {
		const ended = record.endedAt ?? observedAt;
		return now - ended < BINDING_AFTER_EXPIRY_MS ? {
			kind: "suppression",
			...match,
			observedAt: ended
		} : void 0;
	}
	const retired = reset !== void 0 && firstObservedAt <= reset;
	if (state !== "reserved" && state !== "pending" && state !== "started") return void 0;
	const reference = scopeOf(record);
	const role = record.kind === "session" ? "session" : record.kind === "plan" ? "planning" : record.kind === "review" ? "review" : "implementation";
	if (!retired && age < 36e5) return {
		kind: "current",
		...match,
		reference,
		role,
		state,
		firstObservedAt,
		...startedAt !== void 0 && startedAt <= observedAt ? { startedAt } : {}
	};
	if (state === "started" && t3Key !== void 0 && reference.kind !== "project") return {
		kind: "binding",
		...match,
		t3Key,
		reference,
		role,
		firstObservedAt
	};
}
function matchesSample(execution, local) {
	return execution.source !== "environment" || local.source === "environment" && execution.key === local.key;
}
function joinSamples(assignments, samples) {
	const candidates = Map.groupBy(assignments, (row) => row.t3Key);
	const executions = Map.groupBy(samples, (row) => row.t3Key);
	return samples.filter((sample) => {
		const matches = candidates.get(sample.t3Key)?.filter((row) => matchesSample(row.execution, sample.execution)) ?? [];
		if (matches.length !== 1) return true;
		const [match] = matches;
		if (match?.kind !== "current" && match?.kind !== "suppression") return true;
		const owned = match;
		if (owned.execution.source === "unknown") {
			if (executions.get(sample.t3Key)?.length !== 1) return true;
			owned.execution = sample.execution;
		}
		return false;
	});
}
function readLocalActivity(input) {
	const { store, grantId, correlationKey: key } = input;
	const now = countSchema.parse(input.now);
	if (key.byteLength !== CORRELATION_BYTES) throw new Error("Invalid activity correlation key.");
	const projectId = hashSchema.parse(input.projectId);
	const sampleHealth = sampleHealthSchema.parse(input.sampleHealth);
	const project = readObservationRuns(store, projectId, now);
	const assignments = [];
	const transitions = [];
	const ids = /* @__PURE__ */ new Map();
	for (const run of project.runs) {
		const resets = /* @__PURE__ */ new Map();
		const runKey = activityKey(key, "coordinator-run", run.runId);
		for (const [sliceRef, events] of Map.groupBy(run.reports, (row) => row.sliceRef)) {
			const latest = events.toSorted((a, b) => a.at - b.at || Number(a.state === "reset") - Number(b.state === "reset")).at(-1);
			if (!latest) continue;
			const lastReset = events.reduce((last, event) => event.state === "reset" ? Math.max(last ?? 0, event.at) : last, void 0);
			if (lastReset !== void 0) resets.set(sliceRef, lastReset);
			transitions.push({
				runKey,
				...latest,
				...lastReset !== void 0 && { lastResetAt: lastReset }
			});
		}
		for (const record of run.assignments) {
			const reset = record.sliceRef === void 0 ? void 0 : resets.get(record.sliceRef);
			const row = assignmentOf(key, run.runId, record, reset, now, input.nativeTurns?.get(record.id) === record.observedAt);
			if (row) {
				assignments.push(row);
				ids.set(row.assignmentKey, record.id);
			}
		}
	}
	const samples = /* @__PURE__ */ new Map();
	const suppliedSamples = sampleHealth === "ok" || sampleHealth === "failed" ? input.samples : [];
	const checkedSamples = suppliedSamples.flatMap((row) => {
		const checked = sampleSchema.safeParse(row).data;
		return checked ? [checked] : [];
	});
	const environments = /* @__PURE__ */ new Map();
	for (const { attemptId, observedAt, state, executionEnvironment, crossEnvironmentParent, sessionKey } of currentActivitySamples(checkedSamples, input.checkouts, now)) {
		const t3Key = activityKey(key, "t3-attempt", attemptId);
		if (executionEnvironment !== void 0) {
			const environment = activityKey(key, "environment", executionEnvironment);
			environments.set(environment, Math.max(observedAt, environments.get(environment) ?? 0));
		}
		if (!crossEnvironmentParent) ids.set(t3Key, "t3-" + sessionKey.slice(0, 16));
		const execution = executionEnvironment === void 0 ? { source: "reporter" } : {
			source: "environment",
			key: activityKey(key, "environment", executionEnvironment)
		};
		const identity = JSON.stringify([t3Key, execution]);
		if (observedAt > (samples.get(identity)?.observedAt ?? -1)) samples.set(identity, {
			t3Key,
			execution,
			observedAt,
			state,
			...crossEnvironmentParent && { boundOnly: true }
		});
	}
	return {
		report: activityReportSchema.parse({
			version: 2,
			grantId,
			assignments,
			transitions,
			environments: [...environments].map(([key, observedAt]) => ({
				key,
				observedAt
			})),
			samples: joinSamples(assignments, [...samples.values()]),
			readHealth: project.assignmentsReadFailed || sampleHealth !== "disabled" && input.discoveryComplete === false ? "partial" : "ok",
			sampleHealth: suppliedSamples.length !== checkedSamples.length ? "failed" : sampleHealth
		}),
		ids
	};
}

// server/builder/registrations.ts
const registrationSchema = object({
	version: literal(1),
	id: string(),
	path: string(),
	name: string()
});
function storeFolder(home) {
	return join(home, ".upshot-dashboard");
}
function readRegistrations(home) {
	const store = storeFolder(home);
	const folder = join(store, "projects");
	if (privateDirectory(store) === null || privateDirectory(folder) === null) return [];
	return readdirSync(folder).filter((name) => /^[0-9a-f]{64}\.json$/.test(name)).sort().map((file) => {
		const id = file.slice(0, -5);
		try {
			const { path, name, ...record } = registrationSchema.parse(readLocalJson(join(folder, file)));
			if (record.id === id && resolve(path) === path && createHash("sha256").update(path).digest("hex") === id) return {
				id,
				name,
				path
			};
		} catch {}
		return {
			id,
			name: "Unreadable project",
			path: null
		};
	});
}
function isRegistered(home, id) {
	return lstatSync(join(storeFolder(home), "projects", `${id}.json`), { throwIfNoEntry: false }) !== void 0;
}

// server/builder/inputs.ts
const MOST_WORKTREES = 64;
function inspectInputs(home, { id, path }) {
	const observations = join(storeFolder(home), "observations", id);
	const reports = describeFolder(observations);
	if (path === null || !isLocalPath(path)) return {
		git: "",
		reports,
		folders: [observations]
	};
	const own = gitFolders(path);
	const checkouts = own === null ? [path] : [path, ...linkedCheckouts(own.common)];
	const folders = checkouts.flatMap((checkout) => [join(checkout, "docs"), join(checkout, "docs", "plans")]);
	const refs = own === null ? [] : [
		join(own.common, "HEAD"),
		join(own.common, "packed-refs"),
		join(own.common, "logs", "HEAD"),
		join(own.folder, "HEAD"),
		join(own.folder, "logs", "HEAD")
	];
	return {
		git: [
			...checkouts.flatMap((checkout) => [describeFile(join(checkout, "docs", "plans.md")), describeFolder(join(checkout, "docs", "plans"))]),
			...refs.map(describeFile),
			...own === null ? [] : [
				describeFolder(join(own.common, "refs", "heads")),
				describeFolder(join(own.common, "refs", "remotes", "origin")),
				...childFolders(join(own.common, "worktrees")).flatMap((folder) => [describeFile(join(folder, "HEAD")), describeFile(join(folder, "logs", "HEAD"))])
			]
		].join("\n"),
		reports,
		folders: [observations, ...folders]
	};
}
function gitFolders(checkout) {
	const entry = join(checkout, ".git");
	const folder = lstatSync(entry, { throwIfNoEntry: false })?.isDirectory() === true ? entry : pointer(entry, /^gitdir: (.+)$/m, checkout);
	if (folder === null) return null;
	return {
		folder,
		common: pointer(join(folder, "commondir"), /^(.+)$/m, folder) ?? folder
	};
}
function uniqueCommon(home, id, common, remaining) {
	let registrations;
	try {
		registrations = readRegistrations(home);
	} catch {
		return false;
	}
	for (const { id: other, path } of registrations) {
		if (other === id || !isLocalPath(path)) continue;
		if (remaining() <= 0) return false;
		try {
			const folders = gitFolders(path);
			if (folders && canonicalPath(folders.common) === common) return false;
		} catch {}
	}
	return remaining() > 0;
}
function linkedCheckouts(common) {
	return childFolders(join(common, "worktrees")).flatMap((folder) => {
		const entry = pointer(join(folder, "gitdir"), /^(.+)$/m, folder);
		return entry === null ? [] : [dirname(entry)];
	});
}
function pointer(file, pattern, from) {
	try {
		const [, named = ""] = pattern.exec(readFileSync(file, "utf8")) ?? [];
		const path = named === "" ? "" : resolve(from, named.trim());
		return isLocalPath(path) ? path : null;
	} catch {
		return null;
	}
}
function childFolders(folder) {
	return entries(folder).slice(0, MOST_WORKTREES).map((name) => join(folder, name));
}
function entries(folder) {
	try {
		return readdirSync(folder).sort();
	} catch {
		return [];
	}
}
function describeFolder(folder) {
	return entries(folder).filter((name) => !name.endsWith(".lock") && !name.endsWith(".tmp")).map((name) => `${name} ${describeFile(join(folder, name))}`).join("\n");
}
function describeFile(path) {
	try {
		const { mtimeMs, size, ino } = statSync(path);
		return `${String(mtimeMs)} ${String(size)} ${String(ino)}`;
	} catch {
		return "missing";
	}
}

// server/builder/projection.ts
const storedTaskSchema = taskSchema$1.omit({
	machine: true,
	reporter: true,
	machineGroup: true,
	machineExpiresAt: true,
	expiresAt: true,
	planKey: true
});
function pick(schema, fields) {
	return schema.parse(Object.fromEntries(Object.keys(schema.shape).map((name) => [name, fields[name] ?? null])));
}
function projectOf(snapshot, { id, name, planVersions, noPlansFolder, folders }) {
	const { projects: [project], pools } = snapshot;
	if (!project || snapshot.projects.length !== 1) throw new Error("Expected one dashboard project.");
	const clean = pathRemover(folders);
	const groups = new Map(pools.map((pool) => [pool.id, pool.groupId]));
	const poolIds = (ids) => [...new Set(ids.map((pool) => groups.get(pool) ?? pool))];
	const projectTask = (task) => pick(storedTaskSchema, {
		...clean(task, "title", "subscription", "rationale", "note"),
		learning: task.learning === void 0 ? null : filled(clean(task.learning, "summary", "detail"), "detail"),
		state: task.status,
		evidence: task.activityEvidence,
		reportedAt: task.assignmentObservedAt,
		poolIds: poolIds(task.poolIds)
	});
	const resets = new Map(project.reports?.filter((report) => report.state === "reset").map((report) => [report.sliceRef, report.at]));
	const history = project.history?.map(projectTask) ?? [];
	const tasks = project.tasks.filter((record) => {
		const reset = typeof record.sliceRef === "string" && record.role !== "Session" ? resets.get(record.sliceRef) : void 0;
		if (reset === void 0 || record.assignmentObservedAt && Date.parse(record.assignmentObservedAt) > reset) return true;
		history.push({
			...projectTask(record),
			active: false
		});
		return false;
	});
	const decision = project.decision === void 0 ? null : filled(clean(project.decision, "title", "detail"), "detail");
	const section = projectSectionSchema.parse({
		id,
		name,
		state: "available",
		progress: project.progress ?? null,
		activeCount: project.activeCount,
		decision,
		sources: pick(sourcesSchema, {
			...project.sources,
			noPlans: project.sources.plans === "unavailable" && (typeof project.sources.plansRef === "string" || noPlansFolder)
		}),
		planVersions,
		...planSetOf(project.slices ?? {
			plans: [],
			slices: [],
			problems: [],
			graph: {
				columns: [],
				independent: [],
				edges: [],
				cycles: []
			}
		}),
		tasks: tasks.map(projectTask),
		history: history.length ? history : void 0,
		reports: project.reports,
		milestones: project.milestones.map((milestone) => pick(milestoneSchema, clean({ ...milestone }, "label"))),
		worktrees: project.worktrees.map((worktree) => pick(worktreeSchema, worktree)),
		poolIds: poolIds(project.poolIds)
	});
	if (section.state !== "available") throw new Error("A project that was built is available.");
	return {
		section,
		reports: reportsOf(tasks),
		pools: poolsOf(pools)
	};
}
function planSetOf({ plans, slices, problems, graph }) {
	return {
		plans: plans.map((plan) => pick(planSchema, plan)),
		slices: slices.map((slice) => pick(sliceSchema, {
			...slice,
			url: slice.planUrl
		})),
		problems,
		graph: graphSchema.parse(graph)
	};
}
function filled(fields, ...names) {
	return {
		...Object.fromEntries(names.map((name) => [name, null])),
		...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== void 0))
	};
}
function reportsOf(tasks) {
	const reportSchema = object({
		id: string(),
		attemptId: string(),
		status: literal("started"),
		active: literal(true),
		assignmentObservedAt: datetime()
	});
	return tasks.flatMap((task) => {
		const { data } = reportSchema.safeParse(task);
		return data === void 0 ? [] : [{
			taskId: data.id,
			attemptId: data.attemptId,
			at: Date.parse(data.assignmentObservedAt)
		}];
	});
}
function poolsOf(rows) {
	const pools = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const pool = pick(quotaPoolSchema, {
			...row,
			id: row.groupId,
			windows: []
		});
		const known = pools.get(pool.id) ?? pool;
		pools.set(pool.id, known);
		const resetAt = timeSchema.safeParse(row.resetAt).data;
		known.windows.push(pick(quotaWindowSchema, {
			...row,
			resetAt,
			stale: row.stale === true
		}));
	}
	return [...pools.values()].sort((a, b) => a.id < b.id ? -1 : 1);
}
function quotaOf({ pools, capacitySource }) {
	return quotaSectionSchema.parse({
		coverage: capacitySource,
		pools: poolsOf(pools)
	});
}
function pathRemover(folders) {
	const clean = pathCleaner(folders);
	return (fields, ...names) => ({
		...fields,
		...Object.fromEntries(names.flatMap((name) => {
			const value = fields[name];
			return typeof value === "string" ? [[name, clean(value)]] : [];
		}))
	});
}
function pathCleaner(folders) {
	const known = folders.flatMap((folder) => [folder, folder.replaceAll("\\", "/")]).sort((a, b) => b.length - a.length).map((folder) => folder.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
	const any = String.raw`(?<![\p{L}\p{N}])[A-Za-z]:[\\/]|\\\\|(?<![\p{L}\p{N}:/.~])/(?:home|Users|root|tmp|var|private|mnt|opt|etc|usr)/`;
	const pattern = new RegExp(`(?:${[...known, any].join("|")})[^\\s"'<>|\`]*`, "giu");
	return (text) => text.replace(pattern, "[path]");
}

// server/builder/sample-checkouts.ts
function verifySampleCheckouts({ home, id, root, samples, display, cached, deadline, facts, proofs }) {
	const accepted = /* @__PURE__ */ new Map();
	const pending = samples.filter((sample) => !display.has(sample.checkout) && proofs.get(sample) !== null);
	const stop = Math.min(deadline, performance.now() + 1500);
	const remaining = () => Math.floor(stop - performance.now());
	const commandTime = () => Math.min(400, remaining());
	const record = (group, candidate, proof) => {
		if (proof === void 0) return;
		for (const sample of group) {
			const before = proofs.get(sample);
			const verified = proof !== null && (before === void 0 || before === proof);
			proofs.set(sample, verified ? proof : null);
			if (verified && candidate) accepted.set(sample, candidate);
			else accepted.delete(sample);
		}
	};
	const carried = samples.filter((sample) => typeof proofs.get(sample) === "string");
	for (const [checkout, group] of Map.groupBy(carried, (sample) => sample.checkout)) {
		const candidate = display.get(checkout);
		if (candidate && remaining() > 0) record(group, candidate, linkedCandidateProof(candidate, root.commonDir));
	}
	if (!pending.length) return accepted;
	if (remaining() <= 0 || !uniqueCommon(home, id, root.commonDir, remaining)) return accepted;
	const groups = [...Map.groupBy(pending, (sample) => sample.checkout)].sort(([a], [b]) => a.localeCompare(b));
	const orderedAfter = (group, last) => {
		const start = Math.max(0, group.findIndex(([checkout]) => checkout > (last ?? "")));
		return [...group.slice(start), ...group.slice(0, start)];
	};
	const buckets = Map.groupBy(groups, ([, group]) => group.some((sample) => !proofs.has(sample)));
	const discovery = orderedAfter(buckets.get(true) ?? [], facts.lastDiscovered);
	const rechecks = orderedAfter(buckets.get(false) ?? [], facts.lastChecked);
	const known = new Set(rechecks.map(([checkout]) => checkout));
	const selected = [...discovery, ...rechecks].slice(0, 4);
	let listing = facts.candidates;
	if (cached && (selected.some(([checkout]) => !listing?.has(checkout)) || carried.some((sample) => !display.has(sample.checkout) && !listing?.has(sample.checkout)))) {
		listing = refreshLinkedCandidates(root.top, commandTime);
		if (listing) facts.candidates = listing;
	}
	const unlisted = listing === void 0 ? void 0 : null;
	for (const [checkout, group] of Map.groupBy(carried.filter((sample) => !display.has(sample.checkout)), (sample) => sample.checkout)) {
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

// server/builder/history-samples.ts
const MAX_GROUPS = 1024;
const MAX_SPANS = 32;
var HistorySamples = class {
	#groups = /* @__PURE__ */ new Map();
	#lostGroups = 0;
	#lostEvents = 0;
	#lastLoss = 0;
	#uncheckedAt;
	observe(samples, now, missing) {
		this.#prune(now);
		if (missing || this.#uncheckedAt === void 0) this.#uncheckedAt = now;
		const present = /* @__PURE__ */ new Set();
		for (const sample of samples) {
			const { attemptId, sessionKey, checkout, observedAt, state, executionEnvironment, crossEnvironmentParent } = sample;
			if (observedAt > now || now - observedAt >= 6e4) continue;
			const key = JSON.stringify([
				attemptId,
				sessionKey,
				checkout,
				executionEnvironment,
				crossEnvironmentParent
			]);
			present.add(key);
			const prior = this.#groups.get(key);
			const last = prior?.spans.at(-1);
			if (last && observedAt <= last[2]) continue;
			const group = prior ?? {
				sample,
				spans: [],
				continuous: false
			};
			if (prior?.continuous && last?.[3] === state && observedAt - last[2] < 6e4) last[2] = observedAt;
			else group.spans.push([
				"sample",
				observedAt,
				observedAt,
				state
			]);
			group.continuous = !missing;
			group.sample = sample;
			const removed = group.spans.length > MAX_SPANS ? group.spans.shift() : void 0;
			if (removed) this.#omit(0, 1, removed[2]);
			this.#groups.set(key, group);
		}
		for (const [key, group] of this.#groups) if (!present.has(key) || missing) group.continuous = false;
		if (this.#groups.size > MAX_GROUPS) {
			const oldest = [...this.#groups].sort(([, a], [, b]) => a.sample.observedAt - b.sample.observedAt);
			for (const [key, group] of oldest.slice(0, this.#groups.size - MAX_GROUPS)) {
				this.#omit(1, group.spans.length, group.sample.observedAt);
				this.#groups.delete(key);
			}
		}
	}
	#omit(groups, events, at) {
		this.#lostGroups += groups;
		this.#lostEvents += events;
		this.#lastLoss = Math.max(this.#lastLoss, at);
	}
	#prune(now) {
		const cutoff = now - HISTORY_AGE;
		for (const [key, group] of this.#groups) {
			group.spans = group.spans.filter((span) => span[2] > cutoff);
			if (!group.spans.length) this.#groups.delete(key);
		}
		if (this.#lastLoss <= cutoff) this.#lostGroups = this.#lostEvents = this.#lastLoss = 0;
	}
	read(now) {
		this.#prune(now);
		return {
			samples: [...this.#groups.values()].map((row) => ({
				...row,
				spans: row.spans.map(([kind, first, last, state]) => [
					kind,
					first,
					last,
					state
				])
			})),
			missing: Number(this.#uncheckedAt !== void 0 && now - this.#uncheckedAt < 2592e5),
			omittedGroups: this.#lostGroups,
			omittedEvents: this.#lostEvents
		};
	}
};

// server/builder/recorded-history.ts
function plainTitle(title) {
	const text = title?.replace(/\p{C}/gu, " ").trim().slice(0, 160).toWellFormed().trimEnd();
	return text === "" ? null : text ?? null;
}
function titleLookup(titles) {
	const plans = new Map(titles?.plans.map((plan) => [plan.name, plainTitle(plan.title)]));
	const slices = new Map(titles?.slices.map((slice) => [slice.ref, plainTitle(slice.title)]));
	return (plan, ref) => {
		const [planKey, sliceKey] = ref?.split("/") ?? [plan];
		return {
			plan: planKey ? [planKey, plans.get(`${planKey}.md`) ?? null] : null,
			slice: planKey && sliceKey && ref ? [sliceKey, slices.get(ref) ?? null] : null
		};
	};
}
function endState(state) {
	return state === "completed" || state === "cancelled" || state === "failed" ? state : void 0;
}
function assignmentEvents(record, before, cutoff) {
	const events = [];
	const { queuedAt, startedAt, endedAt, observedAt, state } = record;
	const eligible = (at) => at !== void 0 && at <= observedAt && at <= before && at > cutoff;
	if (eligible(queuedAt) && queuedAt <= (startedAt ?? 1e400)) events.push([
		"transition",
		queuedAt,
		"queued"
	]);
	if (eligible(startedAt) && startedAt <= (endedAt ?? 1e400)) events.push(["start", startedAt]);
	if ((state === "started" || state === "pending") && eligible(observedAt)) events.push([
		"sample",
		observedAt,
		observedAt,
		state
	]);
	const end = endState(state);
	if (end && eligible(endedAt) && endedAt >= (startedAt ?? 0)) events.push([
		"end",
		endedAt,
		end
	]);
	return events;
}
function coordinatorReports(runs) {
	const bySlice = /* @__PURE__ */ new Map();
	for (const run of runs) for (const [ref, reports] of Map.groupBy(run.reports, (row) => row.sliceRef)) {
		const events = reports.toSorted((a, b) => a.at - b.at);
		const entry = {
			run: run.runId,
			events,
			first: events[0]?.at ?? 0
		};
		const groups = bySlice.get(ref);
		if (groups) groups.push(entry);
		else bySlice.set(ref, [entry]);
	}
	return [...bySlice].flatMap(([ref, groups]) => {
		groups.sort((a, b) => a.first - b.first || a.run.localeCompare(b.run));
		return groups.map(({ run, events }, i) => ({
			ref,
			run,
			events: events.filter((event) => event.at < (groups[i + 1]?.first ?? 1e400))
		}));
	});
}
function withinAttempt(candidate, at) {
	return at >= candidate.record.firstObservedAt && at <= candidate.before;
}
function checkoutOf(record, project) {
	return record.worktreeKey ?? project;
}
function matchesT3Hints(record, sessionKey, checkout) {
	return (record.sessionKey === void 0 || record.sessionKey === sessionKey) && (record.worktreeKey === void 0 || record.worktreeKey === checkout);
}
async function readLocalHistory({ store, project, key, now, titles, samples, signal }) {
	const input = await readHistoryRuns(store, project, now, signal);
	signal.throwIfAborted();
	let { rejected, missing } = input;
	missing += samples?.missing ?? 0;
	let omittedEvents = samples?.omittedEvents ?? 0;
	let omittedGroups = samples?.omittedGroups ?? 0;
	const cutoff = now - HISTORY_AGE;
	const reference = titleLookup(titles);
	const evidence = [];
	const config = readHooksConfig(store);
	const hooks = new Set(HOOK_HARNESSES.filter((harness) => {
		const { key, envVar } = HOOK_HARNESS_CONFIG[harness];
		const override = process.env[envVar];
		return override !== "0" && (override === "1" || config[key]);
	}).map((harness) => `${harness}-hook`));
	const reports = coordinatorReports(input.runs);
	const resets = /* @__PURE__ */ new Map();
	const seen = /* @__PURE__ */ new Map();
	function add(row) {
		if (!row.events.length) return;
		row.events = [...new Map(row.events.map((event) => [JSON.stringify(event), event])).values()];
		if (row.events.length > 1024) {
			omittedGroups++;
			omittedEvents += row.events.length;
			return;
		}
		if (!historyEvidence.safeParse(row).success) {
			rejected++;
			return;
		}
		const prior = seen.get(row.attempt);
		if (prior) {
			if (prior.role !== row.role || prior.execution !== row.execution || JSON.stringify(prior.slice) !== JSON.stringify(row.slice) || JSON.stringify(prior.plan) !== JSON.stringify(row.plan)) {
				rejected++;
				return;
			}
			const unique = new Map([...prior.events, ...row.events].map((event) => [JSON.stringify(event), event]));
			if (unique.size <= 1024) prior.events = [...unique.values()];
			else omittedEvents += unique.size - prior.events.length;
			return;
		}
		seen.set(row.attempt, row);
		evidence.push(row);
	}
	for (const { ref, run, events } of reports) {
		const boundaries = events.filter((row) => row.state === "reset").map((row) => row.at);
		if (boundaries.length) resets.set(ref, [...resets.get(ref) ?? [], ...boundaries]);
		const transitions = events.filter((row) => row.at > cutoff).map(({ at, state }) => [
			"transition",
			at,
			state
		]);
		add({
			...reference(void 0, ref),
			attempt: activityKey(key, "history-transition", run, ref),
			run: activityKey(key, "coordinator-run", run),
			role: "coordinator",
			execution: "unknown",
			events: transitions
		});
	}
	const candidates = /* @__PURE__ */ new Map();
	const records = [];
	const nativeTurns = /* @__PURE__ */ new Map();
	for (const run of input.runs.toSorted((a, b) => a.runId.localeCompare(b.runId))) {
		const runKey = activityKey(key, "coordinator-run", run.runId);
		for (const record of run.assignments) {
			const { kind, source, id, attemptId, sessionKey, t3AttemptId, executionEnvironment, sliceRef, planKey } = record;
			if (kind === "session" && (source === "t3" ? !sessionKey : !source || !hooks.has(source))) continue;
			const reset = sliceRef === void 0 ? void 0 : resets.get(sliceRef)?.find((at) => at >= record.firstObservedAt);
			const before = Math.min(reset ?? 1e400, endState(record.state) ? record.endedAt ?? record.observedAt : 1e400);
			const execution = kind === "session" ? "reporter" : executionEnvironment === void 0 ? "unknown" : activityKey(key, "environment", executionEnvironment);
			const attempt = source === "t3" ? activityKey(key, "t3-attempt", attemptId) : activityKey(key, "assignment", run.runId, id, attemptId);
			const role = kind === "session" ? "session" : kind === "plan" ? "planning" : kind === "review" ? "review" : "implementation";
			if (record.observedAt > cutoff && ((record.startedAt ?? 0) > record.observedAt || (record.endedAt ?? 0) > record.observedAt || (record.endedAt ?? 1e400) < (record.startedAt ?? 0))) rejected++;
			const row = {
				...reference(planKey, sliceRef),
				attempt,
				run: runKey,
				role,
				execution,
				events: assignmentEvents(record, before, cutoff)
			};
			if (kind === "session" && source !== "t3" && sessionKey) {
				const identity = JSON.stringify([
					source,
					sessionKey,
					id,
					attemptId,
					checkoutOf(record, project)
				]);
				const prior = nativeTurns.get(identity);
				if (prior) {
					prior.events.push(...row.events);
					continue;
				}
				nativeTurns.set(identity, row);
			}
			records.push(row);
			const binding = kind === "session" && source === "t3" ? attemptId : t3AttemptId;
			if (binding && before > cutoff) {
				const candidate = {
					record,
					row,
					before
				};
				const existing = candidates.get(binding);
				if (existing) existing.push(candidate);
				else candidates.set(binding, [candidate]);
			}
		}
	}
	const sampled = Map.groupBy(samples?.samples ?? [], (row) => row.sample.attemptId);
	const joinedSessions = /* @__PURE__ */ new Set();
	for (const group of candidates.values()) {
		const sessions = group.filter((candidate) => candidate.record.source === "t3");
		const [session] = sessions;
		if (!session || sessions.length > 1) continue;
		const checkout = checkoutOf(session.record, project);
		const owners = group.filter((owner) => owner.record.kind !== "session" && matchesT3Hints(owner.record, session.record.sessionKey, checkout));
		const [owner] = owners;
		if (!owner || owners.length > 1) continue;
		const environments = new Set(sampled.get(session.record.attemptId)?.filter(({ sample }) => !sample.crossEnvironmentParent && sample.sessionKey === session.record.sessionKey && sample.checkout === checkout).flatMap(({ sample }) => sample.executionEnvironment ?? []));
		if (environments.size > 1 || environments.size > 0 && owner.record.executionEnvironment !== void 0 && !environments.has(owner.record.executionEnvironment)) continue;
		const events = session.row.events.filter((event) => withinAttempt(owner, event[1]) && (event[0] !== "sample" || withinAttempt(owner, event[2])));
		if (!events.length) continue;
		joinedSessions.add(session.row);
		if (events.length < session.row.events.length) missing++;
		const hasStart = owner.row.events.some((event) => event[0] === "start");
		const hasEnd = owner.row.events.some((event) => event[0] === "end");
		owner.row.events.push(...events.filter((event) => !(event[0] === "start" && hasStart) && !(event[0] === "end" && hasEnd)));
	}
	for (const { sample, spans } of samples?.samples ?? []) {
		const { attemptId, sessionKey, checkout, executionEnvironment, crossEnvironmentParent } = sample;
		const execution = executionEnvironment === void 0 ? "reporter" : activityKey(key, "environment", executionEnvironment);
		const possible = candidates.get(attemptId) ?? [];
		const matches = possible.filter(({ record }) => {
			if (!matchesT3Hints(record, sessionKey, checkout)) return false;
			return record.kind === "session" ? !crossEnvironmentParent && checkoutOf(record, project) === checkout : record.executionEnvironment === void 0 || record.executionEnvironment === executionEnvironment;
		});
		const owned = matches.filter(({ record }) => record.kind !== "session");
		const eligible = owned.length ? owned : matches;
		if (eligible.length > 1 || crossEnvironmentParent && !owned.length) {
			missing++;
			continue;
		}
		const match = eligible[0];
		if (match) {
			const executions = new Set(sampled.get(attemptId)?.map((row) => row.sample.executionEnvironment));
			if (!match.record.executionEnvironment && executions.size > 1) {
				missing++;
				continue;
			}
			const before = match.row.events.length;
			const within = (at) => withinAttempt(match, at);
			for (const [, first, last, state] of spans) if (within(first) && within(last)) match.row.events.push([
				"sample",
				first,
				last,
				state
			]);
			else {
				if (within(first)) match.row.events.push([
					"sample",
					first,
					first,
					state
				]);
				if (last !== first && within(last)) match.row.events.push([
					"sample",
					last,
					last,
					state
				]);
				missing++;
			}
			if (before < match.row.events.length && match.row.execution === "unknown") match.row.execution = execution;
		} else if (!possible.length) {
			const attempt = activityKey(key, "t3-attempt", attemptId);
			add({
				attempt,
				run: attempt,
				plan: null,
				slice: null,
				role: "session",
				execution,
				events: [...spans]
			});
		} else missing++;
	}
	for (const row of records) if (!joinedSessions.has(row)) add(row);
	return {
		kind: "history",
		readAt: now,
		evidence,
		missing,
		rejected,
		omittedEvents,
		omittedGroups
	};
}

// server/builder/index.ts
const BUILD_INFO = {
	upshotVersion: null,
	buildHash: null
};
function answer(home, request) {
	if (request.ask === "scan") return scan(home, request.now);
	const registration = readRegistrations(home).find(({ id }) => id === request.id);
	if (registration === void 0) throw new Error("The project is no longer registered.");
	return readProject({
		home,
		registration,
		now: request.now,
		fresh: request.fresh,
		known: request.known,
		samples: request.samples,
		sampleProofs: request.sampleProofs
	});
}
function readPlanSet(indexText, plans) {
	return planSetOf(buildSliceSnapshot({
		indexText,
		plans: [...plans]
	}));
}
function scan(home, now) {
	const store = storeFolder(home);
	const registrations = readRegistrations(home);
	const inputs = registrations.map((registration) => inspectInputs(home, registration));
	return {
		projects: registrations.map(({ id, name, path }, index) => ({
			id,
			name,
			root: path,
			fingerprint: JSON.stringify([
				name,
				path,
				inputs[index]?.git,
				inputs[index]?.reports
			])
		})),
		quota: quotaOf(buildDashboardSnapshot([], capacityEvidence(store, now), void 0, now, { buildInfo: BUILD_INFO })),
		watch: [
			store,
			...[
				"projects",
				"capacity",
				"observations"
			].map((name) => `${store}/${name}`),
			...inputs.flatMap(({ folders }) => folders)
		]
	};
}
function capacityEvidence(store, now) {
	try {
		const capacity = readPersistedCapacity(store, now);
		if (capacity === null) return {
			version: 1,
			projects: []
		};
		const { pools } = capacity;
		return {
			version: 1,
			projects: [],
			capacity,
			workspacePoolIds: pools.map(({ id }) => id)
		};
	} catch {
		return {
			version: 1,
			projects: []
		};
	}
}
const remembered = /* @__PURE__ */ new Map();
function readProject(request) {
	const { id, name, path } = request.registration;
	try {
		if (path === null) throw new Error("The registration cannot be read.");
		return buildProject(request, path);
	} catch {
		return {
			section: {
				id,
				name,
				state: "unavailable",
				reason: "invalid-data"
			},
			reports: [],
			contents: [],
			pools: []
		};
	}
}
function buildProject({ home, registration, now, fresh, known, samples = [], sampleProofs = [] }, path) {
	const deadline = performance.now() + SNAPSHOT_DEADLINE_MS - 1e3;
	const { id, name } = registration;
	const entry = {
		id,
		name,
		path
	};
	const inputs = inspectInputs(home, registration).git;
	const before = remembered.get(id);
	const facts = !fresh && before?.inputs === inputs ? before : {
		inputs,
		parts: {},
		plans: null,
		defaultPlans: null,
		worktrees: [],
		lastChecked: before?.lastChecked,
		lastDiscovered: before?.lastDiscovered,
		contents: /* @__PURE__ */ new Map()
	};
	const store = storeFolder(home);
	const { projects } = readObservations(store, [entry], now);
	const capacity = capacityEvidence(store, now);
	const build = (evidence, suppressed, indexes) => buildDashboardSnapshot([entry], {
		...capacity,
		workspacePoolIds: [],
		projects: evidence
	}, id, now, {
		buildInfo: BUILD_INFO,
		taskDetails: true,
		onPlans: (plans, defaultPlans) => {
			facts.plans = plans;
			facts.defaultPlans = defaultPlans;
		},
		onWorktree: (worktree) => {
			facts.worktrees.push(worktree);
		},
		onCandidates: (candidates) => {
			facts.candidates = candidates;
		},
		...suppressed && { onSuppressed: (taskId, by) => {
			const sampleIndexes = by.flatMap((record) => {
				const index = indexes?.get(record["attemptId"]);
				return index === void 0 ? [] : [index];
			});
			if (sampleIndexes.length) suppressed.set(taskId, sampleIndexes);
		} },
		remember: (part, read) => {
			if (!Object.hasOwn(facts.parts, part)) {
				const value = read();
				facts.parts[part] = value;
				return structuredClone(value);
			}
			const value = facts.parts[part];
			return value === void 0 ? read() : structuredClone(value);
		}
	});
	const snapshot = build(projects);
	const sent = before?.contents;
	const { versions, contents } = readVersions(loadedPlansSchema.nullable().parse(facts.plans), facts.worktrees, loadedPlansSchema.nullable().parse(facts.defaultPlans));
	const folders = [
		path,
		home,
		...facts.worktrees.map((worktree) => worktree.path)
	];
	const projection = {
		id,
		name,
		planVersions: versions,
		noPlansFolder: hasNoPlansFolder(path),
		folders
	};
	const { section, reports, pools } = projectOf(snapshot, projection);
	const root = facts.parts.root;
	const target = root ? { common: createHash("sha256").update(root.commonDir).digest("hex") } : void 0;
	const display = new Map(facts.worktrees.map((tree) => [tree.id, tree]));
	const discoveryComplete = target !== void 0 && section.sources.worktrees === "available" && section.worktrees.every((tree) => tree.prunable || display.has(tree.id));
	const [stored] = projects;
	const records = stored?.assignments ?? [];
	const current = samples.filter((sample) => sampleIsCurrent(sample, now));
	const proofs = new Map(sampleProofs.flatMap(({ index, proof }) => {
		const sample = samples[index];
		return sample ? [[sample, proof]] : [];
	}));
	const extra = root ? verifySampleCheckouts({
		root,
		home,
		id,
		samples: current.filter((sample) => sample.checkout !== id),
		display,
		cached: facts === before,
		deadline,
		facts,
		proofs
	}) : /* @__PURE__ */ new Map();
	const liveSamples = new Set(current.filter((sample) => root && ((sample.checkout === id || display.has(sample.checkout)) && !proofs.has(sample) || extra.has(sample))));
	const sessions = [...liveSamples].flatMap((sample) => {
		const { checkout, sessionKey, attemptId, observedAt, state, crossEnvironmentParent } = sample;
		if (!root || crossEnvironmentParent) return [];
		const tree = extra.get(sample) ?? facts.worktrees.find((one) => one.id === checkout);
		if (records.some((record) => record.t3AttemptId === attemptId || record.attemptId === attemptId || record.sessionKey === sessionKey && Math.max(record.observedAt, record.endedAt ?? 0) >= observedAt)) return [];
		return [{
			...sampledSession(sessionKey, tree?.path ?? path, tree !== void 0 || root.gitDir !== root.commonDir, tree?.branch),
			attemptId,
			observedAt,
			state
		}];
	});
	const suppressed = /* @__PURE__ */ new Map();
	const indexes = new Map(samples.flatMap((sample, index) => sessions.some((session) => session.attemptId === sample.attemptId) ? [[sample.attemptId, index]] : []));
	const liveTasks = sessions.length === 0 ? void 0 : projectOf(build([{
		id,
		...stored,
		assignmentsComplete: false,
		assignments: [...records, ...sessions]
	}], suppressed, indexes), projection).section.tasks;
	facts.contents = contents;
	remembered.set(id, facts);
	return {
		section,
		target,
		discoveryComplete,
		liveTasks,
		sampleIndexes: samples.flatMap((sample, index) => liveSamples.has(sample) ? [index] : []),
		sampleProofs: samples.flatMap((sample, index) => {
			const proof = proofs.get(sample);
			return proof === void 0 ? [] : [{
				index,
				proof
			}];
		}),
		liveSuppressions: [...suppressed].map(([taskId, sampleIndexes]) => ({
			taskId,
			sampleIndexes
		})),
		reports,
		contents: [...contents].filter(([key, content]) => !known.includes(key) || sent?.get(key) !== content).map(([, content]) => planContentSchema.parse(content)),
		pools
	};
}
function hasNoPlansFolder(path) {
	const isThere = (...name) => lstatSync(join(path, ...name), { throwIfNoEntry: false }) !== void 0;
	try {
		return isThere(".git") && !isThere("docs", "plans");
	} catch {
		return false;
	}
}

export { clearCapacity as $, buildDashboardSnapshot as A, readObservations as B, writeUiPrefs as C, t3AttemptId as D, reconcileT3Observations as E, buildSliceSnapshot as F, setActivityHooks as G, sanitizeMilestone as H, renderSliceBrowser as I, deregisterCodexHooks as J, setClaudeActivityHook as K, runSliceBrowser as L, MAX_WORKTREES as M, inspectProjectWorktrees as N, t3SessionKey as O, parseWorktreePorcelainZ as P, CAPACITY_PRUNE_AGE_MS as Q, mergeAttempt as R, validateUiPrefs as S, publishT3Sessions as T, readHooksConfig as U, sanitizeAttempt as V, resolveHooksStatus as W, isUpshotCodexHookEntry as X, inspectCodexHooks as Y, registerCodexHooks as Z, loadedPlansSchema as _, readLegacyServer as _t, pathCleaner as a, saveCapacity as at, DEFAULT_UI_PREFS as b, readBuildInfo$1 as bt, storeFolder as c, openRegistry as ct, SNAPSHOT_DEADLINE_MS as d, writePrivate as dt, describePoolIdentity as et, builtProjectSchema as f, arraySchema as ft, workerDataSchema as g, openPrivateFolder as gt, scanSchema as h, waitForLock as ht, HistorySamples as i, readPersistedCapacity as it, summarizeLearningOutcomes as j, buildDashboardInsights as k, readLocalActivity as l, privateDirectory as lt, questionSchema as m, takeLock as mt, readPlanSet as n, mergeCapacityEvidence as nt, isRegistered as o, canonicalPath as ot, messageSchema as p, formatValue as pt, CODEX_HOOK_EVENTS as q, readLocalHistory as r, normalizePoolId as rt, readRegistrations as s, linkedWorktreeKey as st, answer as t, listCapacity as tt, SAMPLE_FRESH_MS as u, readLocalJson as ut, versionKey as v, removeFile as vt, runDashboard as w, readUiPrefs as x, readPlan as y, replace as yt, publishObservation as z };