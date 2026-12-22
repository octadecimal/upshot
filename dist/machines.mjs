import { A as union, C as number, D as string, E as strictObject, N as uuid, P as ZodError, T as record$2, _ as int, b as literal, d as _null, g as discriminatedUnion, j as unknown, l as datetime, m as boolean, p as array, u as _enum, w as object, x as looseObject } from "./zod.mjs";
import { An as historySettings, Bn as workspaceQuestion, C as snapshotWindow, Cn as historyCopy, Dn as historyResult, En as historyPermission, Fn as currentSnapshots, Gn as machineMode, Hn as machineAction, In as snapshotDeadline, K as legacyActivitySliceRef, Kn as machineOrigin, Ln as snapshotPublication, Mn as SNAPSHOT_BYTES, Mt as devicesSectionSchema, Nn as SNAPSHOT_SKEW, On as historySelection, Pn as WORKSPACE_PATH, R as loadPlans, Rn as snapshotScope, S as snapshotSelection, Sn as currentHistory, T as sourceConsentPath, Tn as historyIndex, V as parsePlans, Vn as workspaceView, W as activityReportSchema, Wn as machineLabel, Xn as overviewOf, _ as receiverConsentPath, _n as DEFAULT_HISTORY_PERMISSION, an as windowName, ar as SUMMARY_LIFETIME, b as snapshotOffer, bn as HISTORY_PATH, br as hashSchema, c as receiverHeartbeat, cn as SIGNED_OUT, cr as summaryView, d as receiverSessionPath, fn as proofSchema, g as narrowerAudience, gn as signInRequestSchema, h as receiverViewersPath, jn as packHistory, kn as historySettingChange, l as receiverMachineAction, m as receiverViewerAction, mn as randomTextSchema, p as receiverTicketPath, pn as proofText, q as legacyAssignment, qn as machineSettingsPath, sn as SESSION_ENDED, sr as summarySnapshot, u as receiverMachinesPath, un as problemSchema, v as snapshotDestination, vn as HISTORY_AGE, vr as countSchema, w as snapshotWithdrawal, wn as historyEvidence, x as snapshotOwnerAction, xn as HISTORY_SETTINGS_PATH, xr as lineSchema, yn as HISTORY_DETAILS, zn as snapshotViewKey } from "./library.mjs";
import { F as buildSliceSnapshot, bt as readBuildInfo, ct as openRegistry, ft as arraySchema, gt as openPrivateFolder, mt as takeLock, ot as canonicalPath, pt as formatValue, u as SAMPLE_FRESH_MS, vt as removeFile } from "./builder.mjs";
import { A as listenOnFreePort, B as END_REASONS, D as openDatabase, F as installBuild, G as hasCopy, J as RECEIVER_FILE, L as removeInstalled, M as openIdentity, N as randomText, O as HOST, Q as writeRecord, R as messagesOf, T as Problem, U as readState, V as changeState, W as buildOf, Y as hasServerRecord, Z as receiverConfigured, a as CombinedActivity, b as route, c as SectionStore, d as ReaderStore, i as receivedProject, j as Identity, l as openEvents, m as Inbox, r as CleanStop, t as createServer, v as emptyBody, w as openLog, x as routeWithoutSession, y as noBody, z as tryEach } from "./listener.mjs";
import { a as runProgram, i as runGitText, l as findProgram, o as runPython, r as runGitBuffer, s as runRegistryTool } from "./programs.mjs";
import { i as Aes256Gcm, n as DhkemP256HkdfSha256, r as HkdfSha256, t as CipherSuite } from "./vendor.mjs";
import { userInfo } from "node:os";
import fs, { lstatSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { dirname, isAbsolute, join, posix } from "node:path";
import { createHash, createPublicKey, randomBytes, randomInt, randomUUID, timingSafeEqual, verify } from "node:crypto";
import { Readable } from "node:stream";
import { request as request$2 } from "node:https";

// server/library/plan-source.ts
const DEFAULT_BRANCH_NAMES = /* @__PURE__ */ new Set(["main", "master"]);
const COMMIT_OID = /^[0-9a-f]{40,64}$/;
const REGULAR_BLOB_MODES$1 = /* @__PURE__ */ new Set(["100644", "100755"]);
const DISALLOWED_MODES = /* @__PURE__ */ new Set(["120000", "160000"]);
const isLocalPath = (value) => typeof value === "string" && value.length > 0 && isAbsolute(value) && !/^[\\/]{2}/.test(value);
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
		if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return null;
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
	if (validOriginHead && originHeadOid) {
		defaultRef = validOriginHead;
		defaultOid = originHeadOid;
		const expectedOriginRef = DEFAULT_BRANCH_NAMES.has(currentBranch) ? `refs/remotes/origin/${currentBranch}` : null;
		if (expectedOriginRef && upstreamOid && validUpstream === expectedOriginRef && validUpstream !== validOriginHead) {
			const vsUpstream = revListCounts(root, headOid, upstreamOid, options);
			const vsOriginHead = revListCounts(root, headOid, originHeadOid, options);
			const originHeadBranch = remoteBranchName(validOriginHead);
			const originVsUpstream = DEFAULT_BRANCH_NAMES.has(originHeadBranch) ? revListCounts(root, originHeadOid, upstreamOid, options) : null;
			const headCleanlyOnUpstream = vsUpstream?.left === 0 && vsOriginHead?.right === 0;
			const originHeadIsOlderRenamed = originHeadBranch !== currentBranch && originVsUpstream?.left === 0 && originVsUpstream.right >= 0;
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
		if (error instanceof Error && "status" in error && error.status === 1 && (!("signal" in error) || !error.signal) && (!("code" in error) || !error.code)) return {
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
		const statusConfig = [
			"-c",
			"diff.external=",
			...filters.args
		];
		if (runGitText(root, [
			"status",
			"--porcelain",
			"--untracked-files=all",
			"--ignored=matching",
			"--",
			"docs/plans.md",
			"docs/plans"
		], statusConfig).length > 0) return false;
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
		const [, mode, type, oid] = /^([0-7]{6}) (blob|tree|commit) ([0-9a-f]{40,64})$/.exec(meta) ?? [];
		if (!mode || !type || !oid || !path) return null;
		entries.push({
			mode,
			type,
			oid,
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
	const input = Buffer.from(uniqueOids.join("\n") + "\n", "utf8");
	const buf = runGitBuffer(root, ["cat-file", "--batch"], input);
	const blobs = /* @__PURE__ */ new Map();
	let offset = 0;
	for (const expectedOid of uniqueOids) {
		const nl = buf.indexOf(10, offset);
		if (nl < 0) return null;
		const header = buf.subarray(offset, nl).toString("utf8");
		const match = /^([0-9a-f]{40,64}) blob (\d+)$/.exec(header);
		if (match?.[1] !== expectedOid) return null;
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
function readDefaultPlanTexts(root, historyAnchor) {
	let commitOid = historyAnchor?.commitOid ?? null;
	if (!commitOid && readOptionalGitLine(root, ["remote"]) === "") commitOid = resolveCommit(root, "refs/heads/main") ?? resolveCommit(root, "refs/heads/master");
	if (!commitOid) return null;
	const remote = readRemoteRefPlans(root, commitOid);
	return remote.status === "ok" ? remote.loaded : null;
}
function readSummaryPlanTexts(root) {
	const head = verifyRootAndHead(root);
	const source = head ? resolveDefaultRef(root, head) : null;
	if (!source?.defaultRef.startsWith("refs/remotes/origin/")) return null;
	const remote = readRemoteRefPlans(root, source.defaultOid, true);
	return remote.status === "ok" ? remote.loaded : null;
}
function readRemoteRefPlans(root, commitOid, allowEmpty = false) {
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
		if (!indexEntry || !hasPlansDir && !allowEmpty) return { status: "missing" };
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
		if ("error" in loaded) return null;
		return loaded;
	} catch {
		return null;
	}
}
function workingTreePlansAbsent(root) {
	try {
		const docs = join(root, "docs");
		const docStat = lstatSync(docs, { throwIfNoEntry: false });
		if (!docStat) return true;
		if (!docStat.isDirectory() || lstatSync(join(docs, "plans.md"), { throwIfNoEntry: false })) return false;
		const plansDir = join(docs, "plans");
		const plansStat = lstatSync(plansDir, { throwIfNoEntry: false });
		return !plansStat || plansStat.isDirectory() && readdirSync(plansDir).every((name) => !name.endsWith(".md"));
	} catch {
		return false;
	}
}
function localPlanHistoryUntouched(root, defaultOid, headOid) {
	try {
		if (runGitText(root, ["rev-parse", "--is-shallow-repository"]).trim() !== "false") return false;
		const base = runGitText(root, [
			"merge-base",
			"--all",
			defaultOid,
			headOid
		], [], { maxBuffer: 1024 }).trim();
		if (!COMMIT_OID.test(base)) return false;
		const entries = parseLsTree(runGitBuffer(root, [
			"ls-tree",
			"-z",
			base,
			"--",
			"docs/plans.md",
			"docs/plans/"
		]));
		if (entries === null || entries.some(({ path }) => path === "docs/plans.md" || path.startsWith("docs/plans/") && path.split("/").length === 3 && path.endsWith(".md"))) return false;
		return runGitText(root, [
			"rev-list",
			"--full-history",
			"--max-count=1",
			`${defaultOid}..${headOid}`,
			"--",
			"docs/plans.md",
			":(top,glob)docs/plans/*.md"
		]) === "";
	} catch {
		return false;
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
	const headOid = gitRoot !== void 0 ? gitRoot?.top === root ? gitRoot.headOid : null : verifyRootAndHead(root);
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
	const behind = counts.right;
	const isDiverged = counts.left > 0;
	if (resolved.onDefaultBranch && (!isDiverged || workingTreePlansAbsent(root)) && isPlansTreeClean(root) && (!isDiverged || localPlanHistoryUntouched(root, resolved.defaultOid, resolved.headOid))) {
		const remote = readRemoteRefPlans(root, resolved.defaultOid);
		if (remote.status === "refused") return {
			loaded: null,
			sources: {},
			historyAnchor: null
		};
		if (remote.status === "ok" || remote.status === "missing" && !isDiverged) return {
			loaded: remote.status === "ok" ? remote.loaded : null,
			sources: {
				plansRef: resolved.shortRef,
				plansCheckoutBehind: behind
			},
			historyAnchor: remoteHistoryAnchor
		};
	}
	return {
		loaded: loadWorkingTreePlans(root),
		sources: {
			plansCheckoutBehind: behind,
			plansBehindRef: resolved.shortRef
		},
		historyAnchor: remoteHistoryAnchor
	};
}

// server/library/plan-history.ts
const MAX_HISTORY_CACHE = 32;
const MAX_HISTORY_COMMITS = 500;
const MAX_HISTORY_BLOBS = 2e3;
const MAX_BLOB_BYTES = 1048576;
const MAX_TOTAL_BLOB_BYTES = 16777216;
const HISTORY_TIMEOUT_MS = 3e3;
const HISTORY_MAX_BUFFER = 16777216;
const REGULAR_BLOB_MODES = /* @__PURE__ */ new Set(["100644", "100755"]);
const ZERO_MODE = "000000";
const ZERO_OID = /^0{40,64}$/;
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
function clearPlanHistoryCache() {
	historyCache.clear();
	historyCacheStats.hits = 0;
	historyCacheStats.misses = 0;
}
function getPlanHistoryCacheStats() {
	return {
		hits: historyCacheStats.hits,
		misses: historyCacheStats.misses,
		size: historyCache.size
	};
}
function prSetKey(prs) {
	const values = arraySchema.safeParse(prs).data;
	if (!values || values.length === 0) return "";
	return [...new Set(values.filter((n) => typeof n === "number" && Number.isSafeInteger(n) && n > 0))].sort((a, b) => a - b).join(",");
}
function parseAuthorizedOnUtc(value) {
	if (typeof value !== "string") return null;
	const match = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}), (\d{4})$/.exec(value.trim());
	if (!match) return null;
	const month = MONTH_INDEX[match[1] ?? ""];
	if (month === void 0) return null;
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
	const text = Buffer.isBuffer(buffer) ? buffer.toString("utf8") : formatValue(buffer ?? "");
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
			const [, oldMode, newMode, oldOid, newOid, status] = match;
			if (!oldMode || !newMode || !oldOid || !newOid || !status) continue;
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
		if (match?.[1] !== expectedOid) return null;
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
	return {
		parseOptions: { fields: Object.fromEntries(names.map((name) => [name, {}])) },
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
	if (afterInfo.state === "superseded") return null;
	const afterSliceList = [...afterSlices.values()];
	const mergedSlices = afterSliceList.filter((slice) => slice.state === "merged");
	if (mergedSlices.length === 0) return null;
	if (afterSliceList.filter((slice) => slice.state !== "not kept" && slice.state !== "superseded").length !== mergedSlices.length) return null;
	const mergedTimes = [];
	for (const slice of mergedSlices) {
		const key = prSetKey(Array.isArray(slice.prs) ? slice.prs.filter((n) => Number.isSafeInteger(n) && n > 0) : []);
		const mergedAt = key ? planRec.slices.get(slice.id)?.mergedByPrSet.get(key) ?? null : null;
		if (!mergedAt) return null;
		mergedTimes.push(mergedAt);
	}
	return latestIso(mergedTimes);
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
		if (beforeSlice?.state !== "authorized" && afterSlice.state === "authorized") sliceRec.authorizedAt ??= commitTimestamp;
		if (beforeSlice?.state !== "in progress" && afterSlice.state === "in progress") sliceRec.startedAt ??= commitTimestamp;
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
		if (!commit) continue;
		const deleteEntries = [];
		const addEntries = [];
		const otherEntries = [];
		for (const entry of commit.entries) {
			const { status, oldMode, newMode, newOid } = entry;
			if (status === "D") deleteEntries.push(entry);
			else if (status === "A" && oldMode === ZERO_MODE && REGULAR_BLOB_MODES.has(newMode) && COMMIT_OID.test(newOid) && !ZERO_OID.test(newOid)) addEntries.push(entry);
			else otherEntries.push(entry);
		}
		const deletedInCommit = [];
		for (const entry of deleteEntries) {
			const existing = plansMap.get(entry.planName) ?? null;
			plansMap.delete(entry.planName);
			if (addEntries.length > 0 && entry.newMode === ZERO_MODE && REGULAR_BLOB_MODES.has(entry.oldMode) && COMMIT_OID.test(entry.oldOid) && !ZERO_OID.test(entry.oldOid)) deletedInCommit.push({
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
			if (!(status === "M" && REGULAR_BLOB_MODES.has(oldMode) && REGULAR_BLOB_MODES.has(newMode) && COMMIT_OID.test(oldOid) && !ZERO_OID.test(oldOid) && COMMIT_OID.test(newOid) && !ZERO_OID.test(newOid))) {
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
		if (oldestKey === void 0) break;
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
	const hit = useCache ? historyCache.get(cacheKey) : void 0;
	if (hit !== void 0) {
		historyCacheStats.hits += 1;
		historyCache.delete(cacheKey);
		historyCache.set(cacheKey, hit);
		return hit;
	}
	if (useCache) historyCacheStats.misses += 1;
	const runTextImpl = options.runGitTextImpl ?? runGitText;
	const runBufferImpl = options.runGitBufferImpl ?? runGitBuffer;
	const gitOptions = {
		timeout: options.timeoutMs !== void 0 && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : HISTORY_TIMEOUT_MS,
		maxBuffer: options.maxBuffer !== void 0 && Number.isFinite(options.maxBuffer) && options.maxBuffer > 0 ? options.maxBuffer : HISTORY_MAX_BUFFER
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
			`--max-count=${String(500)}`,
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
			if (!COMMIT_OID.test(oid) || ZERO_OID.test(oid)) return;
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

// server/machines/wire.ts
const publicKey = string().regex(/^[\w-]{40,128}$/);
const hpkeKey = string().regex(/^[\w-]{87}$/);
const signature = string().regex(/^[\w-]{86}$/);
const selection = strictObject({
	id: hashSchema,
	generation: uuid(),
	fingerprint: hashSchema
});
function sameProject(a, b) {
	return a !== null && a.id === b?.id && a.generation === b.generation && a.fingerprint === b.fingerprint;
}
const paths = {
	hello: "/api/machines/hello",
	exchange: "/api/machines/exchange",
	summaryHello: "/api/machines/summary/hello",
	summaryExchange: "/api/machines/summary/exchange",
	workspaceHello: "/api/machines/workspace/hello",
	workspaceExchange: "/api/machines/workspace/exchange"
};
const versions = array(int().min(1).max(255)).max(16);
const supported = [1];
const WORKSPACE_CHANNEL_VERSIONS = [3, 2];
const DECISIONS_PER_REQUEST = 2;
const decision = strictObject({
	offer: snapshotOffer,
	confirmation: uuid().nullable(),
	withdrawal: uuid().nullable()
});
const decisionAnswer = discriminatedUnion("kind", [
	strictObject({
		kind: literal("ignored"),
		id: uuid()
	}),
	strictObject({
		kind: literal("capacity"),
		id: uuid()
	}),
	strictObject({
		kind: literal("selection"),
		id: uuid(),
		selection: snapshotSelection.nullable()
	}),
	strictObject({
		kind: _enum(["withdraw", "ack"]),
		id: uuid(),
		token: uuid()
	})
]);
const scope = discriminatedUnion("kind", [
	strictObject({ kind: literal("pair") }),
	strictObject({
		kind: literal("peer"),
		relationship: uuid()
	}),
	strictObject({
		kind: literal("grant"),
		id: uuid(),
		relationship: uuid()
	}),
	strictObject({
		kind: literal("workspace"),
		relationship: uuid()
	})
]);
const hello = strictObject({
	client: publicKey,
	server: publicKey,
	ephemeral: hpkeKey,
	nonce: randomTextSchema,
	scope,
	feeds: strictObject({
		activity: versions,
		summary: versions.optional()
	})
});
const opening = strictObject({
	hello,
	signature
});
const reply = strictObject({
	id: uuid(),
	ephemeral: hpkeKey,
	feeds: hello.shape.feeds,
	key: publicKey,
	signature
});
const changedProof = strictObject({
	key: publicKey,
	signature
});
const envelope = strictObject({
	id: uuid(),
	sequence: int().positive().max(0xffffffff),
	ciphertext: string().max(48e3).regex(/^[\w-]+$/),
	enc: hpkeKey
});
const invitation = strictObject({
	version: literal(1),
	origin: machineOrigin,
	key: publicKey,
	secret: randomTextSchema
});
const summaryConsentVersion = int().positive();
const summaryPermission = strictObject({
	revision: int().positive(),
	enabled: boolean(),
	consentVersion: summaryConsentVersion.optional()
});
const grantBinding = {
	project: selection,
	receiver: selection,
	approval: uuid()
};
const historyBinding$1 = strictObject({
	grant: uuid(),
	...grantBinding
});
const historySetting = historyBinding$1.extend({ permission: historyPermission });
const historyPublication = historySetting.extend({
	action: literal("timeline-history"),
	version: literal(1),
	sentAt: countSchema,
	result: historyResult
}).refine(({ result, sentAt }) => result.readAt <= sentAt && (result.kind === "failed" || result.records.groups.every((row) => row[6].every((item) => (item[0] === "sample" ? item[2] : item[1]) <= result.readAt))));
const request$1 = union([
	discriminatedUnion("action", [
		strictObject({
			action: literal("pair"),
			secret: randomTextSchema,
			label: machineLabel,
			relationship: uuid()
		}),
		strictObject({ action: literal("check") }),
		strictObject({
			action: literal("offer"),
			project: selection,
			consentVersion: literal(1).optional()
		}),
		strictObject({ action: literal("revoke") }),
		strictObject({ action: literal("ack") }),
		strictObject({
			action: literal("report"),
			version: int().positive(),
			project: selection,
			receiver: selection,
			approval: uuid(),
			sentAt: countSchema,
			snapshot: activityReportSchema
		}),
		strictObject({
			action: literal("summary-check"),
			...grantBinding,
			permission: summaryPermission
		}),
		strictObject({
			action: literal("summary-update"),
			...grantBinding,
			generation: uuid(),
			permissionRevision: countSchema,
			version: literal(1),
			sentAt: countSchema,
			snapshot: summarySnapshot
		}),
		strictObject({
			action: literal("workspace-decisions"),
			decisions: array(decision).max(2),
			history: array(historySetting).max(16).refine((rows) => new Set(rows.map((row) => row.grant)).size === rows.length).optional()
		})
	]),
	snapshotPublication,
	historyPublication
]);
const response = discriminatedUnion("status", [
	strictObject({
		status: literal("paired"),
		label: machineLabel,
		relationship: uuid()
	}),
	strictObject({ status: _enum([
		"pending",
		"revoked",
		"accepted",
		"update-required",
		"project-unavailable",
		"consent-required",
		"summary-unsupported",
		"summary-unavailable",
		"workspace-denied",
		"workspace-capacity"
	]) }),
	strictObject({
		status: literal("approved"),
		project: selection,
		approval: uuid(),
		correlation: randomTextSchema
	}),
	strictObject({
		status: literal("summary-selection"),
		generation: uuid().nullable()
	}),
	strictObject({
		status: literal("summary-withdrawn"),
		revision: int().positive()
	}),
	strictObject({
		status: literal("workspace-decisions"),
		decisions: array(decisionAnswer).max(2)
	})
]);

// server/machines/channel.ts
const ACTIVITY_VERSIONS = [1, 2];
const DOMAIN = "upshot machine HPKE auth 1";
const suite = new CipherSuite({
	kem: new DhkemP256HkdfSha256(),
	kdf: new HkdfSha256(),
	aead: new Aes256Gcm()
});
var PeerProofRefused = class extends Error {
	constructor() {
		super("The receiver could not prove its pinned identity. Check the installation and pair again if its identity changed.");
	}
};
function signedText(origin, name, message) {
	return JSON.stringify([
		DOMAIN,
		origin,
		name,
		message
	]);
}
function check(key, origin, name, message, signature) {
	try {
		const publicKey = createPublicKey({
			key: Buffer.from(key, "base64url"),
			format: "der",
			type: "spki"
		});
		if (publicKey.asymmetricKeyType !== "ec" || publicKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") return false;
		if (publicKey.export({
			format: "der",
			type: "spki"
		}).toString("base64url") !== key) return false;
		const text = proofText(DOMAIN, name, signedText(origin, name, message));
		return verify("sha256", Buffer.from(text), {
			key: publicKey,
			dsaEncoding: "ieee-p1363"
		}, Buffer.from(signature, "base64url"));
	} catch {
		return false;
	}
}
async function ephemeral() {
	const keys = await suite.kem.generateKeyPair();
	return {
		keys,
		text: Buffer.from(await suite.kem.serializePublicKey(keys.publicKey)).toString("base64url")
	};
}
function commonVersion(a, b) {
	const common = a.filter((version) => b.includes(version));
	return common.length ? Math.max(...common) : null;
}
async function begin(identity, origin, server, scope, activity = ACTIVITY_VERSIONS, summary) {
	const key = await ephemeral();
	const feeds = summary === void 0 ? { activity } : {
		activity,
		summary
	};
	const hello = {
		client: identity.publicKey,
		server,
		ephemeral: key.text,
		nonce: randomText(),
		scope,
		feeds
	};
	return {
		opening: {
			hello,
			signature: identity.prove(DOMAIN, "hello", signedText(origin, "hello", hello))
		},
		finish: (value) => {
			const { key: reported, signature, ...answer } = reply.parse(value);
			if (reported !== server || !check(server, origin, "reply", [hello, answer], signature)) throw new PeerProofRefused();
			return channel(key.keys, answer.ephemeral, origin, hello, answer);
		}
	};
}
function authentic(origin, { hello, signature }) {
	return hello.client !== hello.server && check(hello.client, origin, "hello", hello, signature);
}
function refusal(identity, origin, { hello }) {
	const key = identity.publicKey;
	return {
		key,
		signature: identity.prove(DOMAIN, "different-installation", signedText(origin, "different-installation", [hello, key]))
	};
}
function changedIdentity(origin, hello, key, signature) {
	return key !== hello.server && check(key, origin, "different-installation", [hello, key], signature);
}
async function accept(identity, origin, { hello }, id, activity = ACTIVITY_VERSIONS, summary = supported) {
	const key = await ephemeral();
	const answer = {
		id,
		ephemeral: key.text,
		feeds: hello.feeds.summary === void 0 ? { activity } : {
			activity,
			summary
		}
	};
	return {
		answer: {
			...answer,
			key: identity.publicKey,
			signature: identity.prove(DOMAIN, "reply", signedText(origin, "reply", [hello, answer]))
		},
		channel: channel(key.keys, hello.ephemeral, origin, hello, answer)
	};
}
function channel(keys, remote, origin, hello, answer) {
	const info = (direction) => Buffer.from(signedText(origin, direction, [hello, answer]));
	const aad = (sequence) => Buffer.from(JSON.stringify([answer.id, sequence]));
	return {
		id: answer.id,
		peer: hello.client,
		scope: hello.scope,
		version: commonVersion(hello.feeds.activity, answer.feeds.activity),
		summaryVersion: commonVersion(hello.feeds.summary ?? [], answer.feeds.summary ?? []),
		async seal(direction, sequence, message) {
			const recipientPublicKey = await suite.kem.deserializePublicKey(Buffer.from(remote, "base64url"));
			const { ct, enc } = await suite.seal({
				recipientPublicKey,
				senderKey: keys,
				info: info(direction)
			}, Buffer.from(JSON.stringify(message)), aad(sequence));
			return envelope.parse({
				id: answer.id,
				sequence,
				ciphertext: Buffer.from(ct).toString("base64url"),
				enc: Buffer.from(enc).toString("base64url")
			});
		},
		async open(direction, message) {
			if (message.id !== answer.id) throw new Error("Machine session changed.");
			const senderPublicKey = await suite.kem.deserializePublicKey(Buffer.from(remote, "base64url"));
			const plain = await suite.open({
				recipientKey: keys,
				senderPublicKey,
				enc: Buffer.from(message.enc, "base64url"),
				info: info(direction)
			}, Buffer.from(message.ciphertext, "base64url"), aad(message.sequence));
			return JSON.parse(Buffer.from(plain).toString("utf8"));
		}
	};
}

// server/machines/snapshot-records.ts
const approval = strictObject({
	selection: snapshotSelection,
	readAfter: int().nonnegative()
});
const retained = union([
	array(approval).max(32 - 1),
	approval,
	_null()
]).transform((value) => value === null ? [] : Array.isArray(value) ? value : [value]);
const record$1 = strictObject({
	peer: publicKey,
	offer: snapshotOffer,
	selection: snapshotSelection.nullable(),
	confirmed: approval.nullable(),
	retained,
	retired: strictObject({
		token: uuid(),
		pending: boolean()
	}).nullable()
});
const SNAPSHOT_RECORD_LIMIT = 512;
const snapshotRecords = strictObject({
	version: literal(1),
	rows: array(record$1).max(512)
}).refine(({ rows }) => new Set(rows.map((row) => row.offer.id)).size === rows.length);
const exact = (left, right) => JSON.stringify(left) === JSON.stringify(right);
function retire(record, token = randomUUID(), pending = true) {
	record.retired ??= {
		token,
		pending
	};
	record.selection = record.confirmed = null;
	record.retained = [];
}
function livePeer(state, { peer, offer }) {
	return state.peers.find((one) => !one.revoked && one.key === peer && one.relationship === offer.relationship);
}
function liveBinding(state, row, scope) {
	const peer = livePeer(state, row);
	if (!peer) return false;
	const target = row.offer.target;
	if (target.feed === "quota") return peer.role === "send" || state.receiverProjects !== void 0;
	const grant = state.grants.find((one) => one.id === target.grant && one.peer === peer.key && !one.revoked && one.approval && one.consentVersion === 1 && one.sender.generation === target.senderGeneration && one.receiver?.id === target.project && one.receiver.generation === target.receiverGeneration);
	if (!grant) return false;
	if (target.feed === "plans" && !(grant.summaryPermission?.enabled && grant.summaryPermission.consentVersion === 1 && grant.summaryPermission.revision === target.summaryRevision)) return false;
	if (peer.role === "send") return true;
	const project = state.receiverProjects?.find((one) => sameProject(grant.receiver, one));
	return project !== void 0 && (target.feed === "questions" || project.summarySource?.grant === grant.id && project.summarySource.consentVersion === 1 && project.summarySource.permissionRevision === target.summaryRevision && (scope?.feed !== "plans" || scope.sourceGeneration === project.summarySource.generation));
}
function retireChangedSnapshots(state) {
	if (!state.snapshots) return;
	state.snapshots.rows = state.snapshots.rows.filter((row) => livePeer(state, row));
	for (const row of state.snapshots.rows) {
		if (row.offer.disclosureVersion !== 1) continue;
		if (!liveBinding(state, row, row.selection?.scope)) retire(row);
		else row.retained = row.retained.filter((approval) => liveBinding(state, row, approval.selection.scope));
	}
}

// server/machines/state.ts
const FILE = "machines.json";
const PEER_LIMIT = 32;
const peer = strictObject({
	key: publicKey,
	label: machineLabel,
	role: _enum(["send", "receive"]),
	origin: machineOrigin,
	relationship: uuid(),
	revoked: boolean(),
	notify: boolean(),
	acknowledge: boolean().optional()
});
const grant = strictObject({
	id: uuid(),
	peer: publicKey,
	sender: selection,
	receiver: selection.nullable(),
	approval: uuid().nullable(),
	consentVersion: literal(1).optional(),
	summaryPermission: summaryPermission.optional(),
	historyPermission: historyPermission.optional(),
	summaryWithdrawalAcknowledged: literal(true).optional(),
	revoked: boolean(),
	notify: boolean(),
	acknowledge: boolean().optional()
});
const summarySource = strictObject({
	grant: uuid(),
	generation: uuid(),
	permissionRevision: int().positive(),
	consentVersion: summaryConsentVersion.optional()
});
const receiverProject = selection.extend({
	label: machineLabel,
	senders: array(hashSchema).min(1).max(32),
	summarySource: summarySource.optional()
});
const state = strictObject({
	version: literal(1),
	resetting: boolean(),
	label: machineLabel.nullable(),
	mode: machineMode.optional(),
	peers: array(peer).max(32),
	grants: array(grant).max(1024),
	receiverProjects: array(receiverProject).max(512).optional(),
	snapshots: snapshotRecords.optional(),
	correlations: array(strictObject({
		project: selection,
		key: randomTextSchema
	})).max(512)
}).superRefine((value, context) => {
	const active = value.peers.filter((one) => !one.revoked);
	const projects = value.receiverProjects ?? [];
	if (new Set(projects.map((one) => one.id)).size !== projects.length || new Set(projects.map((one) => one.fingerprint)).size !== projects.length || new Set(projects.map((one) => one.generation)).size !== projects.length || projects.some((one) => new Set(one.senders).size !== one.senders.length) || value.receiverProjects !== void 0 && active.some((one) => one.role === "send") || active.some((one) => one.role === "send") && active.length !== 1 || new Set(value.peers.map((one) => one.key)).size !== value.peers.length || new Set(value.grants.map((one) => one.id)).size !== value.grants.length || new Set(value.correlations.map((one) => one.project.generation)).size !== value.correlations.length || value.grants.some((one) => !value.peers.some((peer) => peer.key === one.peer) || one.receiver === null !== (one.approval === null) || one.receiver !== null && one.receiver.fingerprint !== one.sender.fingerprint)) context.addIssue({
		code: "custom",
		message: "Inconsistent sharing state."
	});
});
const peerId = (key) => createHash("sha256").update(key).digest("hex");
function modeOf(state) {
	const active = state.peers.find((one) => !one.revoked);
	return active ? active.role === "send" ? "send" : "host" : state.mode ?? "standalone";
}
function revisionOf({ label, mode, peers, grants, receiverProjects, snapshots }) {
	return peerId(JSON.stringify({
		label,
		mode,
		peers,
		grants,
		receiverProjects,
		snapshots
	}));
}
var SharingConflict = class extends Error {
	constructor(message = "Machine sharing changed on this PC. Review the latest settings and confirm again.") {
		super(message);
	}
};
var SharingBusy = class extends Error {
	constructor() {
		super("Machine sharing settings are changing. Try again.");
	}
};
var SharingUnavailable = class extends Error {
	constructor() {
		super("Machine sharing state is unreadable or its reset is incomplete. Stop the dashboard and use the offline reset.");
	}
};
function requireRevision(state, expected) {
	if (expected !== void 0 && expected !== revisionOf(state)) throw new SharingConflict();
}
function resetOutstanding(folder) {
	try {
		const json = folder.read(FILE);
		return json !== null && object({ resetting: literal(true) }).safeParse(JSON.parse(json)).success;
	} catch {
		return false;
	}
}
function empty() {
	return {
		version: 1,
		resetting: false,
		label: null,
		peers: [],
		grants: [],
		correlations: []
	};
}
var MachineStore = class {
	home;
	constructor(home) {
		this.home = home;
	}
	read() {
		try {
			const json = openPrivateFolder(this.home, { create: false })?.read(FILE);
			const value = json == null ? empty() : state.parse(JSON.parse(json));
			if (value.resetting) throw new Error("resetting");
			return value;
		} catch {
			throw new SharingUnavailable();
		}
	}
	change(work) {
		const folder = openPrivateFolder(this.home, { create: true });
		const release = takeLock(folder, "machines.lock");
		if (!release) throw new SharingBusy();
		try {
			const value = this.read();
			const before = JSON.stringify(value);
			const result = work(value);
			reclaim(value);
			const after = JSON.stringify(state.parse(value));
			if (after !== before) folder.write(FILE, after);
			return result;
		} finally {
			release();
		}
	}
	reset() {
		const folder = openPrivateFolder(this.home, { create: true });
		const launcher = takeLock(folder, "launcher.lock");
		if (!launcher) throw new Error("Stop the dashboard and its launcher before resetting machine sharing.");
		try {
			const offline = takeLock(folder);
			if (!offline) throw new Error("Stop the dashboard before resetting machine sharing.");
			try {
				this.#reset(folder);
			} finally {
				offline();
			}
		} finally {
			launcher();
		}
	}
	#reset(folder) {
		const release = takeLock(folder, "machines.lock");
		if (!release) throw new Error("Machine sharing settings are changing. Try again.");
		try {
			const receiver = receiverConfigured(folder);
			const cleared = receiver ? {
				...empty(),
				receiverProjects: []
			} : empty();
			folder.write(FILE, JSON.stringify({
				...cleared,
				resetting: true
			}));
			folder.write("installation-key.pem", new Identity().toPem());
			if (!receiver) openRegistry(this.home).rotateGenerations();
			const database = openDatabase(folder.path);
			try {
				database.write("devices", (sql) => sql.exec("DELETE FROM phones"));
			} finally {
				database.close();
			}
			folder.write(FILE, JSON.stringify(cleared));
		} finally {
			release();
		}
	}
	status() {
		const value = this.read();
		const grouping = value.peers.map((peer) => ({
			id: peerId(peer.key),
			label: peer.label,
			role: peer.role,
			origin: peer.origin,
			revoked: peer.revoked,
			notify: peer.notify,
			grants: value.grants.filter((grant) => grant.peer === peer.key).map(({ id, sender, receiver, revoked, notify, summaryPermission, summaryWithdrawalAcknowledged }) => ({
				id,
				sender,
				receiver,
				revoked,
				notify,
				...summaryPermission && {
					summaryConsent: summaryPermission.enabled && summaryPermission.consentVersion === 1,
					summaryStatus: summaryPermission.enabled && summaryPermission.consentVersion !== 1 ? "consent-required" : !summaryPermission.enabled && !summaryWithdrawalAcknowledged ? "withdrawal-pending" : void 0
				}
			}))
		}));
		return {
			label: value.label,
			peers: grouping
		};
	}
	summaryConsent(id, enabled, expected) {
		this.change((state) => {
			requireRevision(state, expected);
			const grant = state.grants.find((one) => one.id === id && !one.revoked);
			if (!grant || !state.peers.some((peer) => peer.key === grant.peer && !peer.revoked && peer.role === "send")) throw new Error("Choose an approved grant on the source PC.");
			const permission = grant.summaryPermission;
			if ((enabled || !permission) && (!grant.approval || grant.consentVersion !== 1)) throw new Error("Choose an approved grant on the source PC.");
			if ((permission?.enabled ?? false) === enabled && (!enabled || permission?.consentVersion === 1)) return;
			grant.summaryPermission = {
				enabled,
				consentVersion: 1,
				revision: (permission?.revision ?? 0) + 1
			};
			delete grant.summaryWithdrawalAcknowledged;
		});
	}
	setHistory(id, enabled, expected) {
		this.change((state) => {
			requireRevision(state, expected);
			const grant = state.grants.find((one) => one.id === id && !one.revoked && one.approval && one.consentVersion === 1);
			if (!grant || !state.peers.some((peer) => peer.key === grant.peer && !peer.revoked && peer.role === "send")) throw new Error("Choose an approved grant on the source PC.");
			const previous = grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
			if (previous.enabled !== enabled) grant.historyPermission = {
				revision: previous.revision + 1,
				enabled
			};
		});
	}
	revoke(id, expected) {
		this.change((value) => {
			requireRevision(value, expected);
			const peer = value.peers.find((one) => peerId(one.key) === id);
			if (peer) {
				revokePeer(value, peer, true);
				return;
			}
			const grant = value.grants.find((one) => one.id === id);
			if (grant) revokeGrant(grant, true);
		});
	}
};
function reclaim(state) {
	const keep = (one) => !one.revoked || one.notify || one.acknowledge;
	state.peers = state.peers.filter(keep);
	const peers = new Set(state.peers.map((peer) => peer.key));
	state.grants = state.grants.filter((grant) => peers.has(grant.peer) && keep(grant));
	for (const project of state.receiverProjects ?? []) if (project.summarySource && !ownedSummaryGrant(state, project)) delete project.summarySource;
	retireChangedSnapshots(state);
}
function ownedSummaryGrant(state, project) {
	const source = project.summarySource;
	const grant = state.grants.find((one) => one.id === source?.grant);
	return summaryEligible(state, project, grant) && grant.summaryPermission?.revision === source?.permissionRevision ? grant : void 0;
}
function activeSummaryGrant(state, project) {
	const grant = ownedSummaryGrant(state, project);
	return project.summarySource?.consentVersion === 1 && grant?.summaryPermission?.consentVersion === 1 ? grant : void 0;
}
function summaryEligible(state, project, grant) {
	return !!grant && !grant.revoked && !!grant.approval && grant.consentVersion === 1 && grant.summaryPermission?.enabled === true && sameProject(grant.receiver, project) && project.senders.includes(peerId(grant.peer)) && state.peers.some((peer) => peer.key === grant.peer && !peer.revoked && peer.role === "receive");
}
function revokeGrant(grant, local) {
	if (grant.revoked) return;
	grant.revoked = true;
	grant.notify = local;
}
function revokePeer(state, peer, local) {
	if (!peer.revoked) {
		peer.revoked = true;
		peer.notify = local;
	}
	for (const grant of state.grants) if (grant.peer === peer.key) {
		revokeGrant(grant, false);
		grant.notify = false;
		delete grant.acknowledge;
	}
}
function newGrant(peer, project) {
	return {
		id: randomUUID(),
		peer: peer.key,
		sender: project,
		receiver: null,
		approval: null,
		revoked: false,
		notify: false
	};
}

// server/machines/history.ts
function historyBinding(grant) {
	return grant.receiver && grant.approval && !grant.revoked && grant.consentVersion === 1 ? {
		grant: grant.id,
		project: grant.sender,
		receiver: grant.receiver,
		approval: grant.approval
	} : void 0;
}
function boundHistoryGrant(state, peer, binding) {
	const grant = state.grants.find((one) => one.id === binding.grant && one.peer === peer);
	const active = grant && historyBinding(grant);
	return active?.approval === binding.approval && sameProject(active.project, binding.project) && sameProject(active.receiver, binding.receiver) ? grant : void 0;
}
function historySource(state, peer, relationship, binding) {
	const source = state.peers.find((one) => one.key === peer && !one.revoked && one.role === "receive" && one.relationship === relationship);
	const project = state.receiverProjects?.find((one) => sameProject(one, binding.receiver));
	const grant = boundHistoryGrant(state, peer, binding);
	return source && grant && project?.senders.includes(peerId(peer)) ? {
		grant,
		label: source.label
	} : void 0;
}
function checkedHistory(input) {
	const parsed = historyPublication.safeParse(input);
	return parsed.success && bytes$1(parsed.data) <= 24576 ? parsed.data : void 0;
}
function bytes$1(value) {
	return Buffer.byteLength(JSON.stringify(value));
}
function fitHistory(header, read) {
	if (read.kind === "failed") return checkedHistory({
		...header,
		result: read
	});
	const { missing, readAt, omittedGroups = 0, omittedEvents = 0 } = read;
	const attempts = /* @__PURE__ */ new Set();
	let rejected = read.rejected;
	const active = read.evidence.flatMap((value) => {
		const parsed = historyEvidence.safeParse(value);
		if (!parsed.success || attempts.has(parsed.data.attempt) || parsed.data.events.some((item) => (item[0] === "sample" ? item[2] : item[1]) > read.readAt)) {
			rejected++;
			return [];
		}
		attempts.add(parsed.data.attempt);
		return [{
			...parsed.data,
			events: parsed.data.events.toSorted((a, b) => a[1] - b[1])
		}];
	}).flatMap((row) => {
		const events = currentHistory(packHistory([row], {
			missing: 0,
			rejected: 0,
			omittedGroups: 0,
			omittedEvents: 0
		}), read.readAt).groups[0]?.[6];
		return events ? [{
			...row,
			events
		}] : [];
	});
	const latest = (row) => Math.max(...row.events.map((item) => item[0] === "sample" ? item[2] : item[1]));
	active.sort((a, b) => latest(b) - latest(a) || a.attempt.localeCompare(b.attempt));
	const totalEvents = active.reduce((n, row) => n + row.events.length, 0);
	function message(included) {
		const records = packHistory(included, {
			missing,
			rejected,
			omittedGroups: omittedGroups + active.length - included.length,
			omittedEvents: omittedEvents + totalEvents - included.reduce((n, row) => n + row.events.length, 0)
		});
		return {
			...header,
			result: {
				kind: "history",
				readAt,
				records
			}
		};
	}
	const eligible = active.filter((row) => bytes$1(message([row])) <= SNAPSHOT_BYTES);
	let lo = 0, hi = Math.min(1024, eligible.length);
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if (bytes$1(message(eligible.slice(0, mid))) <= 24576) lo = mid;
		else hi = mid - 1;
	}
	return checkedHistory(message(eligible.slice(0, lo)));
}
var ReceiverHistory = class {
	#copies = /* @__PURE__ */ new Map();
	#expired = /* @__PURE__ */ new Map();
	#readAfter;
	#wall;
	#tick;
	#clock;
	constructor(wall, tick) {
		this.#wall = wall;
		this.#tick = tick;
		this.#readAfter = wall();
		this.#clock = {
			wall: this.#readAfter,
			tick: tick()
		};
	}
	#now() {
		const tick = this.#tick();
		const wall = Math.max(this.#wall(), this.#clock.wall + Math.max(0, tick - this.#clock.tick));
		this.#clock = {
			wall,
			tick
		};
		return Math.floor(wall);
	}
	clear() {
		this.#copies.clear();
		this.#expired.clear();
		this.#readAfter = this.#wall();
	}
	get size() {
		return this.#copies.size;
	}
	prune(state) {
		const now = this.#now();
		for (const [key, entry] of this.#expired) if (!this.#allowed(state, entry)) this.#expired.delete(key);
		for (const [key, entry] of this.#copies) {
			const source = this.#allowed(state, entry);
			if (!source) {
				this.#copies.delete(key);
				continue;
			}
			if (entry.observed + 2592e5 <= now || entry.copy.scope.expiresAt <= now) {
				const { peer, relationship, binding, permission } = entry;
				this.#expired.set(key, {
					peer,
					relationship,
					binding,
					permission
				});
				this.#copies.delete(key);
				continue;
			}
			const copy = entry.copy;
			const records = currentHistory(copy.records, now, entry.offset);
			if (copy.records.groups.length && records.groups.length === 0) {
				const { peer, relationship, binding, permission } = entry;
				this.#expired.set(key, {
					peer,
					relationship,
					binding,
					permission
				});
			}
			entry.copy = {
				records,
				scope: {
					...copy.scope,
					source: source.label,
					coverage: records.coverage,
					revision: eventCount(records) === eventCount(copy.records) ? copy.scope.revision : randomUUID()
				}
			};
		}
	}
	#allowed(state, entry) {
		const source = historySource(state, entry.peer, entry.relationship, entry.binding);
		const permission = source?.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
		return permission.enabled && permission.revision === entry.permission ? source : void 0;
	}
	accept(state, peer, relationship, input, occupied) {
		const received = this.#wall();
		this.prune(state);
		const message = checkedHistory(input);
		const now = this.#now();
		if (!message) return "workspace-denied";
		const { sentAt, result } = message;
		const source = historySource(state, peer, relationship, message);
		const permission = source?.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
		const offset = Math.min(0, received - sentAt);
		const expiresAt = result.readAt + offset + HISTORY_AGE;
		if (!source || !permission.enabled || !message.permission.enabled || message.permission.revision !== permission.revision || Math.abs(received - sentAt) > 5e3 || result.readAt < this.#readAfter || expiresAt <= now) return "workspace-denied";
		const previous = this.#copies.get(message.grant);
		if (previous && result.readAt <= previous.observed) return "workspace-denied";
		if (result.kind === "failed") {
			if (previous) this.#copies.set(message.grant, {
				...previous,
				observed: result.readAt,
				copy: {
					...previous.copy,
					scope: {
						...previous.copy.scope,
						refresh: "stale"
					}
				}
			});
			return "accepted";
		}
		if (!previous && this.size + occupied >= 32) return "workspace-capacity";
		const id = previous?.id ?? randomUUID();
		const { grant, project, receiver, approval } = message;
		const evidenceOffset = Math.min(previous?.offset ?? offset, offset);
		const records = currentHistory(result.records, now, evidenceOffset);
		const prior = previous?.copy;
		const copy = {
			scope: {
				scope: id,
				revision: prior && JSON.stringify(prior.records) === JSON.stringify(records) ? prior.scope.revision : randomUUID(),
				project: receiver.id,
				source: source.label,
				readAt: result.readAt,
				expiresAt,
				evidenceOffset,
				refresh: "ok",
				coverage: records.coverage
			},
			records
		};
		this.#copies.set(grant, {
			peer,
			relationship,
			binding: {
				grant,
				project,
				receiver,
				approval
			},
			permission: permission.revision,
			id,
			observed: result.readAt,
			offset: evidenceOffset,
			copy
		});
		this.#expired.delete(grant);
		return "accepted";
	}
	index(state, details = false) {
		this.prune(state);
		const now = this.#now();
		const scopes = [...this.#copies.values()].map((entry) => entry.copy.scope);
		if (!details) return {
			now,
			scopes
		};
		return {
			now,
			scopes,
			sources: state.grants.flatMap((grant) => {
				const binding = historyBinding(grant);
				const peer = state.peers.find((one) => one.key === grant.peer && !one.revoked && one.role === "receive");
				if (!binding || !peer || !historySource(state, peer.key, peer.relationship, binding)) return [];
				const enabled = (grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION).enabled;
				const copy = this.#copies.get(grant.id);
				return [{
					project: binding.receiver.id,
					source: peer.label,
					liveSource: grant.id,
					scope: copy?.id ?? null,
					state: !enabled ? "off" : this.#expired.has(grant.id) ? "expired" : copy ? "available" : "waiting"
				}];
			})
		};
	}
	copy(state, scope, revision) {
		this.prune(state);
		const entry = [...this.#copies.values()].find((one) => one.id === scope);
		return entry?.copy.scope.revision === revision ? {
			now: this.#now(),
			...entry.copy
		} : null;
	}
};
function eventCount(records) {
	return records.groups.reduce((n, row) => n + row[6].length, 0);
}

// server/machines/projects.ts
function originFingerprint(value) {
	const scp = /^(?:[^@/:\\\s]+@)?([a-z0-9.-]+):([^/\\\s][^\\\s]*)$/i.exec(value);
	let host;
	let path;
	if (scp?.[1] && scp[2] && !value.includes("://")) {
		host = scp[1];
		path = scp[2];
	} else {
		const match = /^(https|ssh):\/\/([^/\\\s]+)\/([^\\\s]+)$/i.exec(value);
		if (!match?.[1] || !match[2] || !match[3]) throw mismatch();
		const url = new URL(value);
		if (url.port && !(url.protocol === "ssh:" && url.port === "22") || url.search || url.hash) throw mismatch();
		host = url.hostname;
		path = match[3];
	}
	const repo = path.replace(/\.git$/, "");
	if (!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(host) || !/^[\w.-]+(?:\/[\w.-]+)+$/.test(repo) || repo.split("/").some((part) => part === "." || part === "..")) throw mismatch();
	return createHash("sha256").update(host.toLowerCase() + "/" + repo).digest("hex");
}
function mismatch() {
	return /* @__PURE__ */ new Error("Use matching standard SSH or HTTPS origin URLs. Aliases, forks and changed repository names need fresh approval.");
}
function registeredProject(home, input, approve = false) {
	try {
		const { id, generation, url } = openRegistry(home).sharingProject(input, approve);
		if (!generation) throw new Error("The registration has no generation.");
		return {
			id,
			generation,
			fingerprint: originFingerprint(url)
		};
	} catch {
		throw new Error("Choose a registered repository with one standard SSH or HTTPS fetch URL for origin. Check the registration and origin on this PC.");
	}
}
function projectFingerprint(home, input) {
	try {
		return originFingerprint(openRegistry(home).sharingProject(input).url);
	} catch {
		throw mismatch();
	}
}
function checkProject(home, saved) {
	let url;
	try {
		url = openRegistry(home).inspectSharing(saved.id, saved.generation);
	} catch {
		return "unavailable";
	}
	if (url === null) return "changed";
	try {
		return originFingerprint(url) === saved.fingerprint ? "current" : "changed";
	} catch {
		return "changed";
	}
}

// server/machines/activity-publication.ts
const MAX_BYTES = 35e3;
const HOUR = 36e5;
const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
function compatible(report) {
	const { correlationIncomplete, ...snapshot } = report;
	const excluded = report.assignments.filter((row) => !legacyAssignment(row));
	const attempts = new Set(excluded.map((row) => row.t3Key));
	const transitions = report.transitions.filter((row) => legacyActivitySliceRef.test(row.sliceRef));
	return {
		...snapshot,
		version: 1,
		assignments: report.assignments.filter(legacyAssignment),
		transitions,
		samples: report.samples.filter((row) => !attempts.has(row.t3Key)),
		readHealth: excluded.length || transitions.length !== report.transitions.length || correlationIncomplete ? "partial" : report.readHealth
	};
}
const protectsReset = (row) => row.state === "reset" || row.lastResetAt !== void 0;
const protectsAttempt = (row) => row.kind === "binding" || row.t3Key !== void 0;
const group = (run, slice) => JSON.stringify([run, slice]);
const running = (row) => row.kind === "current" && row.state === "started";
function boundActivityMessage(message) {
	const report = message.version === 1 ? compatible(message.snapshot) : message.snapshot;
	const transitions = report.transitions.filter((row) => protectsReset(row) || message.sentAt - row.at < HOUR && (row.state === "ci" || row.state === "approval" || row.state === "dependency"));
	const trimmed = {
		...message,
		snapshot: {
			...report,
			transitions
		}
	};
	if (bytes({
		...message,
		snapshot: report
	}) <= MAX_BYTES) return {
		...message,
		snapshot: report
	};
	if (bytes(trimmed) <= MAX_BYTES) return trimmed;
	const resets = transitions.filter(protectsReset);
	const protectedAttempts = report.assignments.filter(protectsAttempt);
	const essential = {
		...report,
		readHealth: "partial",
		assignments: protectedAttempts,
		samples: [],
		environments: report.environments,
		transitions: resets
	};
	const canCorrelate = bytes({
		...message,
		snapshot: essential
	}) <= MAX_BYTES;
	const snapshot = canCorrelate ? essential : {
		...essential,
		assignments: [],
		environments: [],
		transitions: [],
		...message.version === 2 && {
			version: 2,
			correlationIncomplete: true
		}
	};
	let remaining = MAX_BYTES - bytes({
		...message,
		snapshot
	});
	function cost(rows, added) {
		return added.length ? bytes(added) - (rows.length ? 1 : 2) : 0;
	}
	function keep(rows, added) {
		const size = cost(rows, added);
		if (size > remaining) return false;
		rows.push(...added);
		remaining -= size;
		return true;
	}
	const resetByGroup = new Map(resets.map((row) => [group(row.runKey, row.sliceRef), row]));
	const keptResets = new Set(snapshot.transitions);
	const groups = report.assignments.filter((row) => row.kind === "current" && !protectsAttempt(row)).map((row) => [row]);
	if (!canCorrelate) groups.push(...Map.groupBy(protectedAttempts, (row) => row.t3Key ?? row.assignmentKey).values());
	groups.sort((a, b) => Number(b.some(running)) - Number(a.some(running)));
	for (const rows of groups) {
		const needed = [...new Set(rows.flatMap((row) => {
			if (row.kind === "suppression" || row.reference.kind !== "slice") return [];
			const reset = resetByGroup.get(group(row.runKey, row.reference.key));
			return reset && !keptResets.has(reset) ? [reset] : [];
		}))];
		if (cost(snapshot.assignments, rows) + cost(snapshot.transitions, needed) > remaining) continue;
		keep(snapshot.assignments, rows);
		keep(snapshot.transitions, needed);
		for (const reset of needed) keptResets.add(reset);
	}
	if (canCorrelate) {
		const bindings = Map.groupBy(snapshot.assignments.filter((row) => {
			if (row.kind === "suppression" || row.t3Key === void 0 || message.sentAt - row.observedAt >= 2 * HOUR) return false;
			const reset = row.reference.kind === "slice" ? resetByGroup.get(group(row.runKey, row.reference.key)) : void 0;
			const resetAt = reset?.state === "reset" ? reset.at : reset?.lastResetAt;
			return resetAt === void 0 || row.firstObservedAt > resetAt;
		}), (row) => row.t3Key);
		const ordered = report.samples.toSorted((a, b) => Number(b.state === "started") - Number(a.state === "started") || b.observedAt - a.observedAt);
		const sampleGroups = [...Map.groupBy(ordered, (row) => row.t3Key)].map(([key, rows]) => ({
			rows,
			bound: rows.some((sample) => message.sentAt - sample.observedAt < 6e4 && bindings.get(key)?.some(({ execution }) => execution.source !== "environment" || sample.execution.source === "environment" && execution.key === sample.execution.key))
		}));
		sampleGroups.sort((a, b) => Number(b.bound) - Number(a.bound));
		for (const { rows } of sampleGroups) keep(snapshot.samples, rows);
	} else for (const row of resets) if (!keptResets.has(row)) keep(snapshot.transitions, [row]);
	for (const row of transitions) if (!protectsReset(row)) keep(snapshot.transitions, [row]);
	return {
		...message,
		snapshot
	};
}

// server/machines/summary-source.ts
function summaryRevision(plans) {
	return createHash("sha256").update(JSON.stringify(plans)).digest("hex");
}
function readSummary(home, id, now) {
	const readAt = now();
	try {
		const entry = openRegistry(home).list().find((one) => one.id === id);
		const files = entry && readSummaryPlanTexts(entry.path);
		if (files && files.plans.length <= 128) {
			const result = buildSliceSnapshot(files);
			if (!result.problems.length) {
				const byPlan = Map.groupBy(result.slices, (slice) => slice.plan);
				const plans = result.plans.map(({ name, state }) => ({
					key: name.slice(0, -3),
					state,
					slices: (byPlan.get(name) ?? []).map(({ id, state }) => ({
						id,
						state
					}))
				}));
				const revision = summaryRevision(plans);
				const checked = summarySnapshot.safeParse({
					coverage: "available",
					readAt,
					plans,
					revision
				});
				if (checked.success) return checked.data;
			}
		}
	} catch {}
	return {
		coverage: "unavailable",
		readAt
	};
}

// server/machines/transport.ts
var SummaryEndpointUnavailable = class extends Error {};
const LIMIT = 65536;
const TIMEOUT = 5e3;
const endpoints = new Set(Object.values(paths));
function tailnetAddress(address) {
	let ipv4 = address;
	if (address.includes(":")) {
		let host;
		try {
			host = new URL("https://[" + address + "]/").hostname.slice(1, -1);
		} catch {
			return false;
		}
		if (host.startsWith("fd7a:115c:a1e0:")) return true;
		const mapped = /^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(host);
		if (!mapped?.[1] || !mapped[2]) return false;
		const high = Number.parseInt(mapped[1], 16);
		const low = Number.parseInt(mapped[2], 16);
		ipv4 = [
			high >> 8,
			high & 255,
			low >> 8,
			low & 255
		].join(".");
	}
	const octets = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(ipv4) ? ipv4.split(".").map(Number) : [];
	const second = octets[1];
	return octets[0] === 100 && second !== void 0 && second >= 64 && second <= 127 && octets.every((part) => part <= 255);
}
const https = (url, origin, length, signal, events) => {
	const call = request$2(url, {
		method: "POST",
		agent: false,
		rejectUnauthorized: true,
		signal,
		headers: {
			origin,
			"content-type": "application/json",
			"content-length": length
		}
	}, (response) => {
		response.on("data", (chunk) => {
			events.data(chunk);
		});
		response.on("end", events.end);
		response.on("error", events.error);
		response.on("aborted", events.error);
		events.status(response.statusCode);
	});
	call.on("error", events.error);
	call.on("socket", (socket) => {
		socket.once("secureConnect", () => {
			events.secured(socket.remoteAddress);
		});
	});
	return {
		send: (payload) => {
			call.end(payload);
		},
		close: () => {
			call.destroy();
		}
	};
};
function machineTransport(connect = https, timeout = TIMEOUT) {
	return async (address, path, body, signal, ready = () => true) => {
		machineOrigin.parse(address);
		if (!endpoints.has(path)) throw new Error("Unknown machine endpoint.");
		const payload = Buffer.from(JSON.stringify(body));
		if (payload.length > LIMIT) throw new Error("Machine request is too large.");
		const expires = performance.now() + timeout;
		const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
		deadline.throwIfAborted();
		let cancel;
		try {
			return await new Promise((resolve, reject) => {
				const chunks = [];
				let total = 0;
				let sent = false;
				let ended = false;
				let status;
				const failed = (cause = /* @__PURE__ */ new Error("The private receiver did not answer. Check its HTTPS address, Tailscale and machine sharing status.")) => {
					if (ended) return;
					ended = true;
					reject(cause);
					connection.close();
				};
				cancel = () => {
					failed();
				};
				deadline.addEventListener("abort", cancel, { once: true });
				const connection = connect(new URL(path, address), address, payload.length, deadline, {
					secured: (remote) => {
						try {
							deadline.throwIfAborted();
							if (!remote || !tailnetAddress(remote) || !ready() || performance.now() >= expires) {
								failed();
								return;
							}
							sent = true;
							connection.send(payload);
						} catch {
							failed();
						}
					},
					status: (code) => {
						if (sent) status = code;
						if (status !== 200 && !(path === paths.summaryHello && status === 401)) failed(sent && path === paths.summaryHello && code === 404 ? new SummaryEndpointUnavailable() : void 0);
					},
					data: (chunk) => {
						total += chunk.length;
						if (total > LIMIT) failed();
						else if (!ended) chunks.push(chunk);
					},
					end: () => {
						if (ended || deadline.aborted || total > LIMIT) {
							failed();
							return;
						}
						try {
							const json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
							if (status !== 200) {
								const problem = problemSchema.safeParse(json);
								failed(status === 401 && problem.success && problem.data.error.code === "sign-in-needed" ? new SummaryEndpointUnavailable() : void 0);
								return;
							}
							ended = true;
							resolve(json);
						} catch {
							failed();
						}
					},
					error: () => {
						failed();
					}
				});
			});
		} finally {
			if (cancel) deadline.removeEventListener("abort", cancel);
		}
	};
}
const contact = machineTransport();

// server/machines/workspace.ts
function approvedSnapshot(lookup, peer, scope) {
	const requested = snapshotScope.safeParse(scope);
	return requested.success ? checkedApproval(lookup?.lookup(peer, requested.data), requested.data) : void 0;
}
function checkedApproval(approval, scope) {
	const requested = snapshotScope.safeParse(scope);
	if (!requested.success) return void 0;
	const checked = snapshotScope.safeParse(approval?.scope);
	return approval && approval.viewers.size > 0 && checked.success && JSON.stringify(checked.data) === JSON.stringify(requested.data) ? approval : void 0;
}
function checkedPublication(input) {
	const parsed = snapshotPublication.safeParse(input);
	if (parsed.success && Buffer.byteLength(JSON.stringify(parsed.data)) <= 24576) return parsed.data;
}
function keyOf(peer, scope) {
	return JSON.stringify([
		peer,
		scope.relationship,
		snapshotDestination(scope)
	]);
}
var ReceiverWorkspace = class {
	#entries = /* @__PURE__ */ new Map();
	#started;
	#clock;
	#wall;
	#tick;
	#authority;
	constructor(wall, tick, authority) {
		this.#wall = wall;
		this.#tick = tick;
		this.#authority = authority;
		this.#started = wall();
		this.#clock = {
			wall: this.#started,
			tick: tick()
		};
	}
	#now() {
		const tick = this.#tick();
		const wall = Math.max(this.#wall(), this.#clock.wall + Math.max(0, tick - this.#clock.tick));
		this.#clock = {
			wall,
			tick
		};
		return Math.floor(wall);
	}
	clear() {
		for (const entry of this.#entries.values()) entry.copy = null;
	}
	occupied(state) {
		const occupied = new Set(this.#entries.keys());
		for (const row of state.snapshots?.rows ?? []) {
			if (row.retired || row.offer.disclosureVersion !== 1 || livePeer(state, row)?.role !== "receive" || !liveBinding(state, row, row.selection?.scope)) continue;
			occupied.add(row.selection ? keyOf(row.peer, row.selection.scope) : row.offer.id);
		}
		return occupied;
	}
	prune(source) {
		const now = this.#now();
		for (const [key, entry] of this.#entries) if (!source(entry.peer, entry.scope) || !this.#visibleApproval(entry.peer, entry.scope)) this.#entries.delete(key);
		else if (entry.copy && entry.copy.expiresAt <= now) entry.copy = null;
	}
	#visibleApproval(peer, scope) {
		return approvedSnapshot(this.#authority, peer, scope) ?? checkedApproval(this.#authority?.retained?.(peer, scope), scope);
	}
	accept(peer, input, source, historySlots = 0, state) {
		this.prune(source);
		const message = checkedPublication(input);
		if (!message) return "workspace-denied";
		const { scope, sentAt, result } = message;
		const label = source(peer, scope);
		const approval = approvedSnapshot(this.#authority, peer, scope);
		if (!label || !approval) return "workspace-denied";
		const received = this.#wall();
		const now = this.#now();
		if (Math.abs(received - sentAt) > 5e3 || result.readAt < Math.max(this.#started, approval.readAfter) || result.readAt > sentAt) return "workspace-denied";
		const key = keyOf(peer, scope);
		const previous = this.#entries.get(key);
		if (previous && result.readAt <= previous.observed) return "workspace-denied";
		const occupied = state ? this.occupied(state) : this.#entries;
		if (!occupied.has(key) && occupied.size + historySlots >= 32) return "workspace-capacity";
		const sameGeneration = previous?.scope.generation === scope.generation;
		const viewers = sameGeneration ? previous.viewers : new Set(approval.viewers);
		if (result.kind === "failed") {
			if (previous && !sameGeneration) return "workspace-denied";
			const copy = previous?.copy ? {
				...previous.copy,
				refresh: "unknown"
			} : null;
			this.#entries.set(key, {
				peer,
				scope,
				observed: result.readAt,
				copy,
				viewers
			});
			return "accepted";
		}
		const expiresAt = snapshotDeadline(result, sentAt, received);
		if (expiresAt <= now) return "workspace-denied";
		const dates = {
			source: label,
			lastRead: result.readAt,
			expiresAt,
			refresh: "ok"
		};
		let copy;
		if (scope.feed === "plans" && result.kind === "plans") copy = {
			...dates,
			kind: "plans",
			project: scope.project,
			plans: result.plans
		};
		else if (scope.feed === "questions" && result.kind === "questions") {
			const questions = result.questions.map((question) => ({
				...question,
				deadline: question.deadline === null ? null : question.deadline + Math.min(0, received - sentAt)
			})).filter((question) => question.deadline === null || question.deadline > now);
			copy = {
				...dates,
				kind: "questions",
				project: scope.project,
				questions
			};
		} else if (scope.feed === "quota" && result.kind === "quota") copy = {
			...dates,
			kind: "quota",
			pool: scope.pool,
			window: scope.window,
			reading: result.reading
		};
		else return "workspace-denied";
		this.#entries.set(key, {
			peer,
			scope,
			observed: result.readAt,
			copy,
			viewers
		});
		return "accepted";
	}
	view(viewer, source) {
		const now = this.#now();
		const availability = {
			plans: "off",
			questions: "off",
			quota: "off"
		};
		if (viewer === void 0) return {
			now,
			availability,
			snapshots: []
		};
		this.prune(source);
		for (const { peer, scope } of this.#authority?.forViewer?.(viewer) ?? []) if (approvedSnapshot(this.#authority, peer, scope)?.viewers.has(viewer) && source(peer, scope)) availability[scope.feed] = "unknown";
		const rows = [];
		for (const { peer, scope, copy, viewers } of this.#entries.values()) {
			if (!viewers.has(viewer) || !this.#visibleApproval(peer, scope)?.viewers.has(viewer)) continue;
			const label = source(peer, scope);
			if (!label) continue;
			if (availability[scope.feed] === "off") availability[scope.feed] = "unknown";
			if (copy) rows.push({
				...copy,
				source: label
			});
		}
		const snapshots = currentSnapshots(rows, now);
		for (const row of snapshots) availability[row.kind] = "last-known";
		return {
			now,
			availability,
			snapshots
		};
	}
};

// server/machines/sender.ts
const CONTACT_INTERVAL = 2e4;
const HISTORY_REFRESH = 6e4;
const DEADLINE = 1e4;
var PairingBusy = class extends Error {
	constructor() {
		super("A machine pairing is already in progress.");
	}
};
var PairingUncertain = class extends Error {
	constructor(cause) {
		super("Pairing was not confirmed. Check both PCs before retrying. If only the receiver saved the relationship, remove it there. Then request a fresh code and use distinct machine names.", { cause });
	}
};
var PairingUnavailable = class extends Error {
	constructor(cause) {
		super("The receiver could not be reached to start pairing. Check that the receiver is online and its code is current.", { cause });
	}
};
var Sender = class {
	#stop = new AbortController();
	#work = /* @__PURE__ */ new Map();
	#contacts = /* @__PURE__ */ new Map();
	#reports = /* @__PURE__ */ new Map();
	#keys = /* @__PURE__ */ new Map();
	#summaryStatus = /* @__PURE__ */ new Map();
	#summaryWork = /* @__PURE__ */ new Map();
	#summaryLanes = /* @__PURE__ */ new Map();
	#shortReads = /* @__PURE__ */ new Map();
	#capacity = /* @__PURE__ */ new Set();
	#historySent = /* @__PURE__ */ new Map();
	#historyWork;
	#workspacePeer;
	#timer;
	#running;
	#summaryTimer;
	#summaryRunning;
	#workspaceRunning = Promise.resolve();
	#paired = false;
	#started = false;
	#delay = CONTACT_INTERVAL;
	#store;
	#identity;
	#transport;
	#now;
	#versions;
	#report;
	#readSummary;
	#snapshotAuthority;
	constructor(store, identity, transport, now, versions, report, readSummary, snapshotAuthority) {
		this.#store = store;
		this.#identity = identity;
		this.#transport = transport;
		this.#now = now;
		this.#versions = versions;
		this.#report = report;
		this.#readSummary = readSummary;
		this.#snapshotAuthority = snapshotAuthority;
	}
	publishWorkspace(input, signal = this.#stop.signal, sourceReady) {
		const message = checkedPublication(input);
		if (!message || message.scope.feed === "plans") return Promise.resolve(false);
		return this.#queueWorkspace(() => this.#publishWorkspace(message, signal, sourceReady), false);
	}
	publishPlanSummary(scope, signal = this.#stop.signal) {
		return this.#queueWorkspace(() => this.#publishPlanSummary(scope, signal), false);
	}
	publishWorkspaceFrom(read, signal = this.#stop.signal) {
		return this.#queueWorkspace(() => {
			if (signal.aborted || this.#stop.signal.aborted) return Promise.resolve(false);
			const message = checkedPublication(read());
			return message && message.scope.feed !== "plans" ? this.#publishWorkspace(message, signal) : Promise.resolve(false);
		}, false);
	}
	#queueWorkspace(send, failed) {
		const pending = this.#workspaceRunning.then(send).catch(() => failed);
		this.#workspaceRunning = pending;
		return pending;
	}
	workspaceCompatibility(relationship) {
		return this.#workspacePeer?.relationship === relationship ? this.#workspacePeer.status : "unavailable";
	}
	historyCompatibility(relationship) {
		const peer = this.#workspacePeer;
		if (peer?.relationship !== relationship) return "unavailable";
		return peer.status === "ready" && peer.version === 3 ? "ready" : "incompatible";
	}
	historyTargets() {
		const { peers, grants } = this.#store.read();
		const peer = peers.find((one) => one.role === "send" && !one.revoked);
		const compatibility = peer ? this.historyCompatibility(peer.relationship) : "unavailable";
		const targets = !peer || compatibility === "incompatible" ? [] : grants.flatMap((grant) => {
			const binding = grant.peer === peer.key && historyBinding(grant);
			const policy = grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
			return binding && policy.enabled ? [{
				grant: grant.id,
				project: binding.project.id,
				scope: JSON.stringify([
					peer.key,
					peer.relationship,
					peer.origin,
					binding,
					policy
				]),
				ready: compatibility === "ready",
				publish: compatibility === "ready" && this.#keys.has(grant.id)
			}] : [];
		});
		const active = new Map(targets.map((target) => [target.grant, target.scope]));
		for (const [id, sent] of this.#historySent) if (active.get(id) !== sent.scope) this.#historySent.delete(id);
		const work = this.#historyWork;
		if (work && active.get(work.grant) !== work.scope) work.controller.abort();
		return targets;
	}
	workspaceAtCapacity(id) {
		return this.#capacity.has(id);
	}
	#recordCapacity(id, full) {
		this.#capacity.delete(id);
		if (!full) return;
		this.#capacity.add(id);
		if (this.#capacity.size > 32) {
			const oldest = this.#capacity.values().next();
			if (!oldest.done) this.#capacity.delete(oldest.value);
		}
	}
	publishHistory(grantId, read, signal = this.#stop.signal, expectedScope) {
		return this.#queueWorkspace(async () => {
			const state = this.#store.read();
			const grant = state.grants.find((one) => one.id === grantId);
			const peer = state.peers.find((one) => one.key === grant?.peer && one.role === "send" && !one.revoked);
			const binding = grant && historyBinding(grant);
			const permission = grant?.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
			if (!permission.enabled) return "disabled";
			if (!peer || !binding || this.historyCompatibility(peer.relationship) !== "ready") return "unavailable";
			const scope = JSON.stringify([
				peer.key,
				peer.relationship,
				peer.origin,
				binding,
				permission
			]);
			if (expectedScope !== void 0 && expectedScope !== scope) return "unavailable";
			const ready = () => {
				if (signal.aborted || this.#stop.signal.aborted) return false;
				const current = this.#store.read();
				const active = current.grants.find((one) => one.id === grantId && one.peer === peer.key);
				const currentBinding = active && historyBinding(active);
				const policy = active?.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
				return currentBinding?.approval === binding.approval && sameProject(currentBinding.project, binding.project) && sameProject(currentBinding.receiver, binding.receiver) && policy.enabled && policy.revision === permission.revision && current.peers.some((one) => one.key === peer.key && one.origin === peer.origin && one.relationship === peer.relationship && one.role === "send" && !one.revoked) && checkProject(this.#store.home, binding.project) === "current";
			};
			if (!ready()) return "unavailable";
			const controller = new AbortController();
			this.#historyWork = {
				scope,
				grant: grantId,
				controller
			};
			const exchangeSignal = AbortSignal.any([
				signal,
				this.#stop.signal,
				controller.signal
			]);
			const reading = AbortSignal.any([exchangeSignal, AbortSignal.timeout(DEADLINE)]);
			let digest;
			try {
				let result;
				try {
					result = await read(binding.project.id, reading);
				} catch {
					result = {
						kind: "failed",
						readAt: this.#now()
					};
				}
				exchangeSignal.throwIfAborted();
				if (!ready()) return "unavailable";
				const sentAt = this.#now();
				const publication = fitHistory({
					action: "timeline-history",
					version: 1,
					...binding,
					permission,
					sentAt
				}, result);
				if (!publication) throw new Error("History publication exceeded its bounds.");
				if (expectedScope !== void 0) {
					digest = publication.result.kind === "failed" ? "failed" : createHash("sha256").update(JSON.stringify(publication.result.records)).digest("hex");
					const prior = this.#historySent.get(grantId);
					if (prior?.scope === scope && prior.digest === digest && sentAt - prior.at < HISTORY_REFRESH) return "unchanged";
				}
				const negotiation = { version: null };
				const answer = await this.#exchange(peer, {
					kind: "workspace",
					relationship: peer.relationship
				}, (version) => {
					negotiation.version = version;
					return version === 3 ? {
						...publication,
						sentAt: this.#now()
					} : {
						action: "workspace-decisions",
						decisions: []
					};
				}, ready, exchangeSignal);
				if (negotiation.version !== 3) {
					this.#workspacePeer = {
						relationship: peer.relationship,
						status: "incompatible"
					};
					this.#historySent.delete(grantId);
					return "unavailable";
				}
				this.#recordCapacity(grantId, answer.status === "workspace-capacity");
				if (answer.status === "accepted" && ready()) {
					if (digest !== void 0) this.#historySent.set(grantId, {
						digest,
						scope,
						at: this.#now()
					});
					return "accepted";
				}
				this.#historySent.delete(grantId);
				if (answer.status === "workspace-capacity") return "capacity";
				if (answer.status === "update-required") this.#workspacePeer = {
					relationship: peer.relationship,
					status: "incompatible"
				};
				return "denied";
			} catch (error) {
				this.#historySent.delete(grantId);
				if (error instanceof PeerProofRefused) this.#lostTrust(peer);
				return "unavailable";
			} finally {
				this.#historyWork = void 0;
			}
		}, "unavailable");
	}
	syncWorkspaceDecisions(peer, decisions, approvals) {
		return this.#queueWorkspace(async () => {
			const ready = () => this.#store.read().peers.some((one) => one.key === peer.key && one.origin === peer.origin && one.role === "send" && one.relationship === peer.relationship && !one.revoked);
			if (!ready()) return false;
			const scope = {
				kind: "workspace",
				relationship: peer.relationship
			};
			try {
				let negotiated = 0;
				const answer = await this.#exchange(peer, scope, (version) => {
					negotiated = version ?? 0;
					const base = {
						action: "workspace-decisions",
						decisions
					};
					if (version !== 3) return base;
					const history = this.#store.read().grants.flatMap((grant) => {
						const binding = grant.peer === peer.key && historyBinding(grant);
						return binding && grant.historyPermission ? [{
							...binding,
							permission: grant.historyPermission
						}] : [];
					});
					return history.length ? {
						...base,
						history
					} : base;
				}, ready);
				if (!ready()) return false;
				if (answer.status !== "workspace-decisions") {
					if (answer.status === "update-required" || answer.status === "revoked") this.#workspacePeer = {
						relationship: peer.relationship,
						status: "incompatible"
					};
					return false;
				}
				if (answer.decisions.length !== decisions.length || answer.decisions.some((result, index) => result.id !== decisions[index]?.offer.id)) return false;
				this.#workspacePeer = {
					relationship: peer.relationship,
					status: "ready",
					version: negotiated
				};
				for (const [index, result] of answer.decisions.entries()) {
					const offered = decisions[index];
					if (!offered) continue;
					this.#recordCapacity(result.id, result.kind === "capacity");
					try {
						if (result.kind === "ack" && result.token === offered.withdrawal) approvals.acknowledgeWithdrawal(peer.key, result.id, result.token);
						else if (result.kind === "withdraw") approvals.receiveWithdrawal(peer.key, {
							offer: offered.offer,
							token: result.token
						});
						else if (result.kind === "selection" && result.selection && !offered.withdrawal) approvals.receiveSelection(peer.key, result.id, result.selection);
					} catch (error) {
						if (!(error instanceof SharingConflict)) throw error;
					}
				}
				return true;
			} catch (error) {
				if (error instanceof PeerProofRefused) this.#lostTrust(peer);
				else if (this.#workspacePeer?.relationship === peer.relationship && this.#workspacePeer.status === "ready") this.#workspacePeer = void 0;
				return false;
			}
		}, false);
	}
	#withSummary(id, run) {
		const pending = (this.#summaryLanes.get(id) ?? Promise.resolve()).catch(() => void 0).then(run).finally(() => {
			if (this.#summaryLanes.get(id) === pending) this.#summaryLanes.delete(id);
		});
		this.#summaryLanes.set(id, pending);
		return pending;
	}
	async #publishPlanSummary(scope, signal) {
		const state = this.#store.read();
		const peer = state.peers.find((one) => one.role === "send" && !one.revoked && one.relationship === scope.relationship);
		const grant = state.grants.find((one) => one.id === scope.grant && one.peer === peer?.key && !one.revoked);
		const reader = this.#readSummary;
		const permission = grant?.summaryPermission;
		if (!peer || !grant?.receiver || !grant.approval || !reader || !permission?.enabled || permission.consentVersion !== 1) return false;
		const binding = {
			project: grant.sender,
			receiver: grant.receiver,
			approval: grant.approval
		};
		const ready = () => {
			if (this.#stop.signal.aborted) return false;
			const current = this.#store.read();
			const active = current.grants.find((one) => one.id === grant.id && one.peer === peer.key && !one.revoked);
			return active?.approval === binding.approval && active.consentVersion === 1 && active.sender.generation === scope.senderGeneration && active.receiver?.generation === scope.receiverGeneration && active.receiver.id === scope.project && sameProject(active.sender, binding.project) && sameProject(active.receiver, binding.receiver) && active.summaryPermission?.enabled === true && active.summaryPermission.revision === permission.revision && active.summaryPermission.consentVersion === 1 && current.peers.some((one) => one.key === peer.key && one.origin === peer.origin && one.relationship === scope.relationship && one.role === "send" && !one.revoked) && checkProject(this.#store.home, active.sender) === "current";
		};
		if (signal.aborted || !ready() || !approvedSnapshot(this.#snapshotAuthority, peer.key, scope)) return false;
		const read = await (this.#shortReads.get(grant.id) ?? this.#withSummary(grant.id, async () => {
			if (!ready() || signal.aborted || !approvedSnapshot(this.#snapshotAuthority, peer.key, scope)) return;
			const answer = await this.#exchange(peer, {
				kind: "grant",
				id: grant.id,
				relationship: scope.relationship
			}, {
				action: "summary-check",
				...binding,
				permission
			}, ready, this.#stop.signal, void 0, true);
			signal.throwIfAborted();
			if (answer.status !== "summary-selection" || answer.generation !== scope.sourceGeneration || !ready()) return;
			const started = this.#now();
			const parsed = summarySnapshot.safeParse(reader(grant.sender.id));
			return {
				generation: answer.generation,
				started,
				snapshot: parsed.data ?? {
					coverage: "unavailable",
					readAt: started
				}
			};
		}));
		signal.throwIfAborted();
		const approval = approvedSnapshot(this.#snapshotAuthority, peer.key, scope);
		if (!read || !approval || read.generation !== scope.sourceGeneration || read.started < approval.readAfter || !ready()) return false;
		const { started } = read;
		const snapshot = read.snapshot.readAt >= started ? read.snapshot : void 0;
		const failed = {
			kind: "failed",
			readAt: snapshot?.readAt ?? started
		};
		const message = {
			action: "workspace-update",
			version: 1,
			scope,
			sentAt: this.#now(),
			result: snapshot?.coverage === "available" && snapshot.revision === summaryRevision(snapshot.plans) ? {
				kind: "plans",
				plans: snapshot.plans,
				readAt: snapshot.readAt
			} : failed
		};
		return this.#publishWorkspace(checkedPublication(message) ?? {
			...message,
			result: failed
		}, signal, ready);
	}
	async #publishWorkspace(message, signal, sourceReady = () => true) {
		const { scope } = message;
		const peer = this.#store.read().peers.find((one) => one.role === "send" && !one.revoked && one.relationship === scope.relationship);
		if (!peer) return false;
		const ready = () => {
			if (signal.aborted || this.#stop.signal.aborted || !sourceReady()) return false;
			const state = this.#store.read();
			const current = state.peers.find((one) => one.key === peer.key && one.origin === peer.origin && one.role === "send" && !one.revoked && one.relationship === scope.relationship);
			const approval = approvedSnapshot(this.#snapshotAuthority, peer.key, scope);
			if (!current || !approval || message.result.readAt < approval.readAfter || message.result.readAt > message.sentAt) return false;
			if (scope.feed === "quota") return true;
			const grant = state.grants.find((one) => one.id === scope.grant && one.peer === peer.key && !one.revoked && one.approval && one.sender.generation === scope.senderGeneration && one.receiver?.generation === scope.receiverGeneration && one.receiver.id === scope.project && one.consentVersion === 1);
			return grant !== void 0 && checkProject(this.#store.home, grant.sender) === "current";
		};
		if (!ready()) return false;
		try {
			const answer = await this.#exchange(peer, {
				kind: "workspace",
				relationship: scope.relationship
			}, message, ready, signal);
			this.#recordCapacity(scope.generation, answer.status === "workspace-capacity");
			return answer.status === "accepted" && ready();
		} catch (error) {
			if (error instanceof PeerProofRefused) this.#lostTrust(peer);
			return false;
		}
	}
	start() {
		if (this.#started) return;
		this.#started = true;
		this.#schedule(0);
		this.#scheduleSummaries(0);
	}
	close() {
		clearTimeout(this.#timer);
		clearTimeout(this.#summaryTimer);
		this.#stop.abort();
		this.#keys.clear();
		return Promise.allSettled([
			this.#running,
			this.#summaryRunning,
			this.#workspaceRunning
		]);
	}
	#schedule(delay) {
		if (!this.#started || this.#stop.signal.aborted) return;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => {
			const began = Date.now();
			this.poll().then((online) => {
				const next = online ? CONTACT_INTERVAL : this.#delay;
				this.#delay = online ? CONTACT_INTERVAL : Math.min(next * 2, 6e4);
				this.#schedule(Math.max(0, next - (Date.now() - began)));
			});
		}, delay).unref();
	}
	get pairing() {
		return this.#paired;
	}
	async pair(code, name, expected) {
		if (this.#paired) throw new PairingBusy();
		const target = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
		const choices = this.#store.read();
		requireRevision(choices, expected);
		const reserved = (peer) => !peer.revoked || peer.key === target.key && (peer.notify || peer.acknowledge);
		if (choices.peers.some(reserved) || choices.peers.length >= 32) throw new SharingConflict("Revoke the previous machine relationship before pairing. Retry its pending revocation on contact.");
		this.#paired = true;
		const dispatch = { attempted: false };
		try {
			const relationship = randomUUID();
			const destination = {
				key: target.key,
				origin: target.origin,
				relationship
			};
			let answer;
			try {
				answer = await this.#exchange(destination, { kind: "pair" }, {
					action: "pair",
					secret: target.secret,
					label: name,
					relationship
				}, () => {
					requireRevision(this.#store.read(), expected);
					return true;
				}, void 0, () => {
					dispatch.attempted = true;
				});
			} catch (error) {
				if (!dispatch.attempted) throw error;
				answer = await this.#exchange(destination, {
					kind: "peer",
					relationship
				}, { action: "check" }).catch(() => {
					throw error;
				});
			}
			if (answer.status !== "paired" || answer.label === name || answer.relationship !== relationship) throw new Error("The receiver did not confirm this pairing. Check the invitation and machine names.");
			const remoteLabel = answer.label;
			this.#store.change((state) => {
				if (state.peers.some(reserved) || state.peers.length >= 32) throw new Error("The local sharing role changed while pairing.");
				const peer = {
					...destination,
					label: remoteLabel,
					role: "send",
					revoked: false,
					notify: false
				};
				state.peers = state.peers.filter((one) => one.key !== peer.key);
				state.peers.push(peer);
				state.label = name;
				state.mode = "send";
			});
			this.#schedule(0);
		} catch (error) {
			if (dispatch.attempted) throw new PairingUncertain(error);
			if (error instanceof PeerProofRefused || error instanceof SharingConflict) throw error;
			throw new PairingUnavailable(error);
		} finally {
			this.#paired = false;
		}
	}
	offer(id, project, fingerprint, expected) {
		const grant = this.#store.change((state) => {
			requireRevision(state, expected);
			const peer = state.peers.find((one) => one.role === "send" && !one.revoked && peerId(one.key) === id);
			if (!peer) throw new Error("The receiver changed. Review the destination and approve sharing again.");
			const selection = registeredProject(this.#store.home, project, true);
			if (selection.fingerprint !== fingerprint) throw new Error("The origin changed. Review the new fingerprint before approving sharing.");
			const owned = state.grants.filter((grant) => grant.peer === peer.key);
			const active = owned.filter((grant) => !grant.revoked);
			if (active.some((grant) => grant.sender.id === selection.id)) throw new Error("Revoke the existing grant before requesting another for this project.");
			if (active.length >= 16 || owned.length >= 32) throw new Error("The project grant limit is full. Revoke an active project or deliver pending revocations.");
			const grant = newGrant(peer, selection);
			grant.consentVersion = 1;
			state.grants.push(grant);
			return grant.id;
		});
		this.#schedule(0);
		return grant;
	}
	revoke(id, expected) {
		this.#store.revoke(id, expected);
		for (const grant of this.#store.read().grants) {
			if (!grant.revoked) continue;
			this.#work.get(grant.id)?.abort();
			this.#summaryWork.get(grant.id)?.abort();
			this.#keys.delete(grant.id);
		}
		this.#schedule(0);
	}
	contact(id) {
		return this.#contacts.get(id);
	}
	summaryStatus(id) {
		return this.#summaryStatus.get(id);
	}
	summaryConsent(id, enabled, expected) {
		this.#store.summaryConsent(id, enabled, expected);
		this.#summaryWork.get(id)?.abort();
		this.#summaryStatus.delete(id);
		this.#scheduleSummaries(0);
	}
	#scheduleSummaries(delay) {
		if (!this.#readSummary || !this.#started || this.#stop.signal.aborted) return;
		clearTimeout(this.#summaryTimer);
		this.#summaryTimer = setTimeout(() => {
			const began = performance.now();
			this.pollSummaries().finally(() => this.#scheduleSummaries(Math.max(0, CONTACT_INTERVAL - (performance.now() - began))));
		}, delay).unref();
	}
	pollSummaries() {
		return this.#summaryRunning ??= this.#pollSummaries().catch(() => void 0).finally(() => {
			this.#summaryRunning = void 0;
		});
	}
	async #pollSummaries() {
		if (this.#stop.signal.aborted) return;
		const state = this.#store.read();
		const peer = state.peers.find((one) => one.role === "send" && !one.revoked);
		const grants = state.grants.filter((one) => one.peer === peer?.key && !one.revoked && one.summaryPermission);
		for (const id of this.#summaryStatus.keys()) if (!grants.some((one) => one.id === id)) this.#summaryStatus.delete(id);
		if (!peer) return;
		await Promise.all(grants.filter((grant) => !grant.summaryWithdrawalAcknowledged).map((grant) => {
			const read = this.#withSummary(grant.id, () => this.#sendSummary(peer, grant)).finally(() => {
				this.#shortReads.delete(grant.id);
			});
			this.#shortReads.set(grant.id, read);
			return read;
		}));
	}
	async #sendSummary(peer, grant) {
		const { receiver, approval, summaryPermission: permission } = grant;
		if (!permission) return;
		if (!receiver || !approval || grant.consentVersion !== 1) {
			this.#summaryStatus.set(grant.id, "grant-inactive");
			return;
		}
		if (permission.enabled && permission.consentVersion !== 1) {
			this.#summaryStatus.set(grant.id, "consent-required");
			return;
		}
		const scope = {
			kind: "grant",
			id: grant.id,
			relationship: peer.relationship
		};
		const binding = {
			project: grant.sender,
			receiver,
			approval
		};
		const controller = new AbortController();
		this.#summaryWork.set(grant.id, controller);
		const ready = () => {
			if (controller.signal.aborted) return false;
			const state = this.#store.read();
			const current = state.grants.find((one) => one.id === grant.id && one.peer === peer.key && !one.revoked);
			return current?.approval === approval && current.consentVersion === 1 && sameProject(current.sender, grant.sender) && sameProject(current.receiver, receiver) && current.summaryPermission?.revision === permission.revision && current.summaryPermission.enabled === permission.enabled && current.summaryPermission.consentVersion === permission.consentVersion && state.peers.some((one) => one.key === peer.key && one.relationship === peer.relationship && one.role === "send" && !one.revoked) && (!permission.enabled || checkProject(this.#store.home, grant.sender) === "current");
		};
		try {
			if (!ready()) {
				this.#summaryStatus.set(grant.id, "project-unavailable");
				return;
			}
			const exchange = (message) => this.#exchange(peer, scope, message, ready, controller.signal, void 0, true);
			const answer = await exchange({
				action: "summary-check",
				...binding,
				permission
			});
			if (!ready()) return;
			if (!permission.enabled && answer.status === "summary-withdrawn" && answer.revision === permission.revision) {
				this.#store.change((state) => {
					const current = state.grants.find((one) => one.id === grant.id && one.peer === peer.key && !one.revoked);
					if (current?.summaryPermission?.enabled === false && current.summaryPermission.revision === permission.revision) current.summaryWithdrawalAcknowledged = true;
				});
				this.#summaryStatus.set(grant.id, "off");
				return;
			}
			this.#summaryStatus.set(grant.id, summaryStatusOf(answer, permission.enabled));
			if (!permission.enabled || !this.#readSummary || answer.status !== "summary-selection" || !answer.generation) return;
			const started = this.#now();
			const parsed = summarySnapshot.safeParse(this.#readSummary(grant.sender.id));
			const message = {
				action: "summary-update",
				...binding,
				generation: answer.generation,
				permissionRevision: permission.revision,
				version: 1,
				sentAt: this.#now(),
				snapshot: parsed.success ? parsed.data : {
					coverage: "unavailable",
					readAt: this.#now()
				}
			};
			const result = await exchange(Buffer.byteLength(JSON.stringify(message)) <= 35e3 ? message : {
				...message,
				snapshot: {
					coverage: "unavailable",
					readAt: message.snapshot.readAt
				}
			});
			if (ready()) {
				this.#summaryStatus.set(grant.id, summaryStatusOf(result, true));
				if (result.status === "accepted") return {
					generation: answer.generation,
					started,
					snapshot: message.snapshot
				};
			}
		} catch (error) {
			if (controller.signal.aborted) return;
			if (error instanceof PeerProofRefused) this.#lostTrust(peer);
			this.#summaryStatus.set(grant.id, error instanceof SummaryEndpointUnavailable ? "update-required" : permission.enabled ? "offline" : "withdrawal-pending");
		} finally {
			this.#summaryWork.delete(grant.id);
		}
	}
	activity(id) {
		const report = this.#reports.get(id);
		return report && report.at + 6e4 > this.#now() ? report.health : "awaiting-report";
	}
	destination() {
		const peer = this.#store.read().peers.find((one) => one.role === "send" && !one.revoked);
		if (!peer) return void 0;
		const contact = this.contact(peerId(peer.key));
		if (contact?.status !== "paired" || contact.at === null || contact.at + 6e4 <= this.#now()) return null;
		return {
			origin: peer.origin,
			expiresAt: contact.at + 6e4
		};
	}
	correlation(id) {
		const grant = this.#store.read().grants.find((one) => one.id === id);
		if (!grant || grant.revoked || checkProject(this.#store.home, grant.sender) !== "current") return void 0;
		return this.#keys.get(id);
	}
	async sendReport(id, snapshot) {
		const state = this.#store.read();
		const grant = state.grants.find((one) => one.id === id && !one.revoked);
		const peer = state.peers.find((one) => one.key === grant?.peer && !one.revoked && one.role === "send");
		if (!peer || !grant?.receiver || !grant.approval || grant.consentVersion !== 1 || this.#work.has(id)) return false;
		const target = grant.receiver;
		const approval = grant.approval;
		let readHealth;
		try {
			if ((await this.#forGrant(peer, grant, (version) => {
				if (version === null) throw new Error("Update required on both machines before sharing this feed.");
				const report = activityReportSchema.parse(snapshot);
				if (report.grantId !== id) throw new Error("Report does not match its grant.");
				const sized = boundActivityMessage({
					action: "report",
					version,
					project: grant.sender,
					receiver: target,
					approval,
					sentAt: this.#now(),
					snapshot: report
				});
				readHealth = activityHealth(sized.snapshot);
				return sized;
			}))?.status !== "accepted" || readHealth === void 0) return false;
			this.#reports.set(id, {
				at: this.#now(),
				health: readHealth
			});
			return true;
		} catch (error) {
			if (error instanceof PeerProofRefused) this.#lostTrust(peer);
			return false;
		}
	}
	poll() {
		if (this.#running) return this.#running;
		return this.#running = this.#poll().catch(() => false).finally(() => {
			this.#running = void 0;
		});
	}
	async #poll() {
		if (this.#stop.signal.aborted) return false;
		const saved = this.#store.read();
		if (saved.grants.some((grant) => !grant.revoked && saved.peers.some((peer) => peer.role === "send" && peer.key === grant.peer))) this.#store.change((state) => {
			for (const grant of state.grants) if (!grant.revoked && state.peers.some((peer) => peer.role === "send" && peer.key === grant.peer) && checkProject(this.#store.home, grant.sender) === "changed") {
				revokeGrant(grant, true);
				this.#keys.delete(grant.id);
			}
		});
		const { peers, grants } = this.#store.read();
		const contacts = /* @__PURE__ */ new Set([...peers.map((peer) => peerId(peer.key)), ...grants.map((grant) => grant.id)]);
		for (const id of this.#contacts.keys()) if (!contacts.has(id)) this.#contacts.delete(id);
		const currentGrants = new Set(grants.filter((grant) => !grant.revoked).map((grant) => grant.id));
		for (const id of this.#keys.keys()) if (!currentGrants.has(id)) this.#keys.delete(id);
		for (const id of this.#reports.keys()) if (!currentGrants.has(id)) this.#reports.delete(id);
		const active = peers.filter((peer) => peer.role === "send" && (!peer.revoked || peer.notify || peer.acknowledge));
		let success = true;
		for (const peer of active) try {
			const action = peer.revoked ? peer.notify ? "revoke" : "ack" : "check";
			const scope = {
				kind: "peer",
				relationship: peer.relationship
			};
			const answer = await this.#exchange(peer, scope, { action }, () => {
				return this.#store.read().peers.find((one) => one.key === peer.key && one.relationship === peer.relationship)?.revoked === peer.revoked;
			});
			const id = peerId(peer.key);
			this.#contacts.set(id, {
				at: this.#now(),
				status: answer.status
			});
			if (answer.status === "revoked") {
				this.#store.change((state) => {
					const current = state.peers.find((one) => one.key === peer.key && one.relationship === peer.relationship);
					if (current) {
						revokePeer(state, current, false);
						if (action === "revoke") current.notify = false;
						if (action === "check") current.acknowledge = true;
						if (action === "ack") delete current.acknowledge;
					}
				});
				for (const grant of grants) if (grant.peer === peer.key) this.#keys.delete(grant.id);
				if (action === "check") await this.#confirmRevocation(peer, scope);
				continue;
			}
			if (answer.status !== "paired" || answer.relationship !== peer.relationship) throw new Error("The receiver did not confirm the pinned relationship.");
			const eligible = grants.filter((grant) => grant.peer === peer.key && (!grant.revoked || grant.notify || grant.acknowledge));
			for (const grant of eligible) try {
				const answer = await this.#forGrant(peer, grant, () => grant.revoked ? { action: grant.notify ? "revoke" : "ack" } : {
					action: "offer",
					project: grant.sender,
					consentVersion: grant.consentVersion
				});
				const key = this.#keys.get(grant.id);
				if (this.#report && answer?.status === "approved" && key && grant.consentVersion === 1) {
					const report = this.#report(grant.sender.id, grant.id, Buffer.from(key, "base64url"));
					await this.sendReport(grant.id, report);
				}
			} catch (error) {
				if (error instanceof PeerProofRefused) this.#lostTrust(peer);
				this.#keys.delete(grant.id);
				success = false;
			}
		} catch (error) {
			const id = peerId(peer.key);
			const previous = this.#contacts.get(id);
			this.#contacts.set(id, {
				at: previous?.at ?? null,
				status: error instanceof PeerProofRefused ? "pairing required" : "offline",
				failures: (previous?.failures ?? 0) + 1
			});
			for (const grant of grants) if (grant.peer === peer.key) this.#keys.delete(grant.id);
			success = false;
		}
		return success;
	}
	async #forGrant(peer, grant, message) {
		if (this.#work.has(grant.id)) return null;
		const controller = new AbortController();
		this.#work.set(grant.id, controller);
		const scope = {
			kind: "grant",
			id: grant.id,
			relationship: peer.relationship
		};
		const ready = () => this.#store.change((state) => {
			const currentPeer = state.peers.find((one) => one.key === peer.key && one.relationship === peer.relationship && !one.revoked);
			const current = state.grants.find((one) => one.id === grant.id && one.peer === peer.key);
			if (!currentPeer || current?.revoked !== grant.revoked || !sameProject(current.sender, grant.sender)) return false;
			if (current.revoked) return current.notify || current.acknowledge === true;
			const health = checkProject(this.#store.home, current.sender);
			if (health === "current") return current.consentVersion === grant.consentVersion;
			if (health === "changed") {
				revokeGrant(current, true);
				this.#keys.delete(current.id);
			} else this.#contacts.set(current.id, {
				at: this.#now(),
				status: "project-unavailable"
			});
			return false;
		});
		try {
			if (!ready()) return null;
			const answer = await this.#exchange(peer, scope, message, ready, controller.signal);
			if (!ready()) return null;
			this.#contacts.set(grant.id, {
				at: this.#now(),
				status: answer.status
			});
			const correlation = this.#store.change((state) => {
				const current = state.grants.find((one) => one.id === grant.id);
				if (current?.revoked !== grant.revoked) return void 0;
				if (answer.status === "revoked") {
					revokeGrant(current, false);
					if (!grant.revoked) current.acknowledge = true;
					else {
						current.notify = false;
						delete current.acknowledge;
					}
				}
				if (answer.status === "approved" && !current.revoked) {
					if (answer.project.fingerprint !== current.sender.fingerprint || current.receiver && (!sameProject(current.receiver, answer.project) || current.approval !== answer.approval)) {
						revokeGrant(current, true);
						return;
					}
					current.receiver = answer.project;
					current.approval = answer.approval;
					return answer.correlation;
				}
				return answer.status === "accepted" || answer.status === "project-unavailable" ? this.#keys.get(grant.id) : void 0;
			});
			if (correlation === void 0) this.#keys.delete(grant.id);
			else this.#keys.set(grant.id, correlation);
			if (answer.status === "revoked" && !grant.revoked) await this.#confirmRevocation(peer, scope);
			return answer;
		} finally {
			this.#work.delete(grant.id);
		}
	}
	#lostTrust(peer) {
		const id = peerId(peer.key);
		this.#contacts.set(id, {
			at: this.#contacts.get(id)?.at ?? null,
			status: "pairing required"
		});
		this.#workspacePeer = {
			relationship: peer.relationship,
			status: "incompatible"
		};
	}
	async #confirmRevocation(peer, scope) {
		if ((await this.#exchange(peer, scope, { action: "ack" })).status !== "revoked") return;
		this.#store.change((state) => {
			const current = scope.kind === "peer" ? state.peers.find((one) => one.key === peer.key && one.relationship === peer.relationship) : state.grants.find((one) => one.id === scope.id && one.peer === peer.key);
			if (current?.revoked) delete current.acknowledge;
		});
	}
	async #exchange(peer, scope, message, ready = () => true, abort = this.#stop.signal, onDispatch, summary = false) {
		const signal = AbortSignal.any([
			this.#stop.signal,
			abort,
			AbortSignal.timeout(DEADLINE)
		]);
		const workspace = scope.kind === "workspace";
		const { opening, finish } = await begin(this.#identity, peer.origin, peer.key, scope, workspace ? WORKSPACE_CHANNEL_VERSIONS : this.#versions, summary ? [1] : void 0);
		const hello = await this.#transport(peer.origin, workspace ? paths.workspaceHello : summary ? paths.summaryHello : paths.hello, opening, signal);
		signal.throwIfAborted();
		const changed = changedProof.safeParse(hello);
		if (changed.success && changedIdentity(peer.origin, opening.hello, changed.data.key, changed.data.signature)) throw new PeerProofRefused();
		const channel = finish(hello);
		if (summary && (channel.summaryVersion !== 1 || channel.version === null)) return { status: "update-required" };
		if (workspace && channel.version === null) return { status: "update-required" };
		if (!ready()) throw new Error("Approval changed before sending.");
		const data = typeof message === "function" ? await message(channel.version, signal) : message;
		signal.throwIfAborted();
		const sealed = await channel.seal("request", 1, data);
		signal.throwIfAborted();
		if (!ready()) throw new Error("Approval changed before sending.");
		onDispatch?.();
		const readable = await this.#transport(peer.origin, workspace ? paths.workspaceExchange : summary ? paths.summaryExchange : paths.exchange, sealed, signal, ready);
		signal.throwIfAborted();
		return response.parse(await channel.open("response", envelope.parse(readable)));
	}
};
function summaryStatusOf(answer, enabled) {
	switch (answer.status) {
		case "accepted": return enabled ? "selected" : "withdrawal-pending";
		case "summary-selection": return !enabled ? "withdrawal-pending" : answer.generation === null ? "awaiting-selection" : "selected";
		case "revoked":
		case "pending": return "grant-inactive";
		case "consent-required":
		case "project-unavailable":
		case "update-required":
		case "summary-unsupported":
		case "summary-unavailable": return answer.status;
		case "approved":
		case "paired":
		case "summary-withdrawn":
		case "workspace-denied":
		case "workspace-capacity":
		case "workspace-decisions": return enabled ? "offline" : "withdrawal-pending";
	}
}
function activityHealth(report) {
	if (report.readHealth === "partial" || report.sampleHealth === "failed" || report.sampleHealth === "unread") return "read-incomplete";
	return report.assignments.some((row) => row.kind === "current") || report.samples.some((row) => !row.boundOnly) ? "active" : "idle";
}

// server/machines/snapshot-approvals.ts
var SnapshotCapacity = class extends Error {};
function rows(state) {
	return state.snapshots?.rows ?? [];
}
function add(state, peer, offer) {
	state.snapshots ??= {
		version: 1,
		rows: []
	};
	if (state.snapshots.rows.length >= 512) throw new SnapshotCapacity("The approval record limit is full. Remove obsolete machine relationships.");
	const row = {
		peer,
		offer,
		selection: null,
		confirmed: null,
		retained: [],
		retired: null
	};
	state.snapshots.rows.push(row);
	return row;
}
function current(state, id, key) {
	const row = rows(state).find((one) => one.offer.id === id && (key === void 0 || key === one.peer));
	if (!row || !livePeer(state, row)) throw new SharingConflict();
	return row;
}
function usable(state, row) {
	return !row.retired && row.offer.disclosureVersion === 1 && liveBinding(state, row, row.selection?.scope);
}
function matchesOffer(offer, scope) {
	const target = offer.target;
	if (scope.relationship !== offer.relationship || scope.disclosureVersion !== offer.disclosureVersion || scope.feed !== target.feed) return false;
	if (scope.feed === "quota" || target.feed === "quota") return scope.feed === "quota" && target.feed === "quota" && scope.window === target.window;
	return scope.grant === target.grant && scope.project === target.project && scope.senderGeneration === target.senderGeneration && scope.receiverGeneration === target.receiverGeneration;
}
function sameBinding(previous, next) {
	const { generation, audience, approvalRevision } = next;
	return exact({
		...previous,
		generation,
		audience,
		approvalRevision
	}, next);
}
function audienceIds(selection) {
	return selection.viewers.map((viewer) => viewer.id);
}
function narrowedSelection(previous, next) {
	return sameBinding(previous.scope, next.scope) && next.scope.approvalRevision > previous.scope.approvalRevision && next.scope.generation !== previous.scope.generation && next.scope.audience !== previous.scope.audience && narrowerAudience(audienceIds(previous), audienceIds(next));
}
function issue(scope, viewers) {
	return snapshotSelection.parse({
		scope: {
			...scope,
			generation: randomUUID(),
			audience: randomUUID(),
			approvalRevision: scope.approvalRevision + 1
		},
		viewers: viewers.slice().sort((left, right) => left.id.localeCompare(right.id))
	});
}
var SnapshotApprovals = class {
	#store;
	#side;
	#now;
	#compatibility;
	#viewers;
	#quotaChoices;
	#capacity;
	constructor(store, side, options = {}) {
		this.#store = store;
		this.#side = side;
		this.#now = options.now ?? Date.now;
		this.#compatibility = options.compatibility ?? (() => "unavailable");
		this.#viewers = () => (options.viewers?.() ?? []).map(({ id, name }) => ({
			id,
			name
		}));
		this.#quotaChoices = options.quotaChoices;
		this.#capacity = options.capacity;
	}
	terminalState() {
		const state = this.#store.read();
		return {
			revision: revisionOf(state),
			records: rows(state).flatMap((row) => {
				const peer = livePeer(state, row);
				return peer?.role === this.#side ? [{
					id: row.offer.id,
					feed: row.offer.target.feed,
					peer: peer.label,
					state: row.retired ? row.retired.pending ? "withdrawal pending" : "off" : row.confirmed ? "active" : "pending"
				}] : [];
			})
		};
	}
	settings() {
		this.reconcileViewers();
		const state = this.#store.read();
		const target = state.peers.find((peer) => !peer.revoked && peer.role === "send");
		const names = this.#side === "send" ? new Map(openRegistry(this.#store.home).list().map((project) => [project.id, project.name])) : new Map(state.receiverProjects?.map((project) => [project.id, project.label]));
		return {
			revision: revisionOf(state),
			side: this.#side,
			destination: target ? {
				name: target.label,
				origin: target.origin
			} : null,
			compatibility: target ? this.#compatibility(target) : "unavailable",
			eligibleViewers: this.#viewers(),
			...this.#quotaChoices && { quotaChoices: target ? this.#quotaChoices(target) : [] },
			projects: target ? state.grants.flatMap((grant) => grant.peer === target.key && !grant.revoked && grant.receiver && grant.approval && grant.consentVersion === 1 && names.has(grant.sender.id) ? [{
				grant: grant.id,
				name: names.get(grant.sender.id) ?? "Registered project",
				plans: grant.summaryPermission?.enabled === true && grant.summaryPermission.consentVersion === 1
			}] : []) : [],
			records: rows(state).flatMap((row) => {
				const peer = livePeer(state, row);
				if (peer?.role !== this.#side) return [];
				const compatibility = this.#compatibility(peer);
				const target = row.offer.target;
				const grant = target.feed === "quota" ? void 0 : state.grants.find((grant) => grant.id === target.grant);
				const project = this.#side === "send" ? grant?.sender.id : grant?.receiver?.id;
				const atCapacity = this.#capacity && (this.#capacity(row.offer.id) || row.selection && this.#capacity(row.selection.scope.generation));
				return [{
					offer: row.offer,
					peer: peer.label,
					source: target.feed === "quota" ? `${target.pool} / ${target.window}` : names.get(project ?? "") ?? "Project unavailable",
					selection: row.selection,
					compatibility,
					...!row.retired && atCapacity && { capacity: true },
					state: row.retired ? row.retired.pending ? "withdrawal-pending" : "off" : row.offer.disclosureVersion !== 1 || compatibility === "incompatible" ? "incompatible" : row.confirmed ? "active" : row.selection && this.#side === "send" ? "confirmation-required" : "pending"
				}];
			})
		};
	}
	change(action) {
		this.#store.change((state) => {
			requireRevision(state, action.revision);
			if (action.action === "offer-project" || action.action === "offer-quota") {
				this.#offer(state, action);
				return;
			}
			const row = current(state, action.id);
			const peer = livePeer(state, row);
			if (peer?.role !== this.#side) throw new SharingConflict();
			if (action.action === "withdraw") {
				retire(row);
				return;
			}
			if (this.#compatibility(peer) !== "ready" || !usable(state, row)) throw new SharingConflict();
			if (this.#side === "send" && row.offer.target.feed === "quota" && !this.#hasQuota(peer, row.offer.target)) throw new SharingConflict();
			if (action.action === "select" && peer.role === "receive") {
				this.#select(state, row, action);
				return;
			}
			if (action.action === "confirm" && peer.role === "send" && row.selection?.scope.generation === action.generation) {
				row.confirmed ??= {
					selection: row.selection,
					readAfter: this.#now()
				};
				return;
			}
			throw new SharingConflict();
		});
	}
	#offer(state, action) {
		const peer = state.peers.find((one) => !one.revoked && one.role === "send");
		if (this.#side !== "send" || !peer || this.#compatibility(peer) !== "ready") throw new SharingConflict();
		let target;
		if (action.action === "offer-quota") {
			if (!this.#hasQuota(peer, action)) throw new SharingConflict();
			target = {
				feed: "quota",
				pool: action.pool,
				window: action.window
			};
		} else {
			const grant = state.grants.find((grant) => grant.id === action.grant && grant.peer === peer.key);
			if (!grant?.receiver || checkProject(this.#store.home, grant.sender) !== "current") throw new SharingConflict();
			const project = {
				grant: grant.id,
				project: grant.receiver.id,
				senderGeneration: grant.sender.generation,
				receiverGeneration: grant.receiver.generation
			};
			target = action.feed === "plans" ? {
				...project,
				feed: "plans",
				summaryRevision: grant.summaryPermission?.revision ?? 0
			} : {
				...project,
				feed: "questions"
			};
		}
		const offer = snapshotOffer.parse({
			id: randomUUID(),
			relationship: peer.relationship,
			disclosureVersion: 1,
			target
		});
		if (rows(state).some((row) => row.peer === peer.key && !row.retired && exact(row.offer.target, offer.target))) return;
		this.#checkCapacity(state);
		if (!usable(state, add(state, peer.key, offer))) throw new SharingConflict();
	}
	#checkCapacity(state, historySlots = 0) {
		if (rows(state).filter((row) => !row.retired).length + historySlots >= 32) throw new SnapshotCapacity("Withdraw an existing snapshot permission before adding another.");
	}
	#hasQuota(peer, target) {
		return this.#quotaChoices?.(peer).some((choice) => choice.pool === target.pool && choice.window === target.window) ?? true;
	}
	retireMissingQuota() {
		const choices = this.#quotaChoices;
		if (!choices || this.#side !== "send") return;
		const state = this.#store.read();
		const peer = state.peers.find((peer) => peer.role === "send" && !peer.revoked);
		if (!peer) return;
		const quota = rows(state).filter((row) => !row.retired && row.peer === peer.key && row.offer.target.feed === "quota");
		if (!quota.length) return;
		const available = choices(peer);
		const missing = new Set(quota.flatMap(({ offer }) => {
			const target = offer.target;
			return target.feed === "quota" && !available.some((row) => row.pool === target.pool && row.window === target.window) ? [offer.id] : [];
		}));
		if (!missing.size) return;
		this.#store.change((state) => {
			for (const row of rows(state)) if (missing.has(row.offer.id)) retire(row);
		});
	}
	#select(state, row, action) {
		const target = row.offer.target;
		const viewers = this.#viewers().filter((viewer) => action.viewers.includes(viewer.id));
		if (!viewers.length || viewers.length !== action.viewers.length || target.feed === "quota" !== (action.pool !== void 0)) throw new SharingConflict();
		const binding = {
			relationship: row.offer.relationship,
			disclosureVersion: 1,
			approvalRevision: row.selection?.scope.approvalRevision ?? 0
		};
		let draft;
		if (target.feed === "quota") draft = {
			...target,
			pool: action.pool,
			...binding
		};
		else {
			const { grant, project, senderGeneration, receiverGeneration, feed } = target;
			const projectScope = {
				...binding,
				grant,
				project,
				senderGeneration,
				receiverGeneration,
				feed
			};
			const source = state.receiverProjects?.find((one) => one.id === project)?.summarySource;
			draft = feed === "plans" ? {
				...projectScope,
				sourceGeneration: source?.generation
			} : projectScope;
		}
		const next = snapshotSelection.parse({
			scope: {
				...draft,
				approvalRevision: binding.approvalRevision + 1,
				generation: randomUUID(),
				audience: randomUUID()
			},
			viewers: viewers.sort((left, right) => left.id.localeCompare(right.id))
		});
		const key = snapshotDestination(next.scope);
		const previous = rows(state).find((one) => one.selection && snapshotDestination(one.selection.scope) === key);
		if ((previous?.selection?.scope.generation ?? null) !== action.previous) throw new SharingConflict();
		if (previous && previous !== row) retire(previous);
		this.#selectAudience(row, next);
	}
	#selectAudience(row, next) {
		const previous = row.selection;
		if (previous && sameBinding(previous.scope, next.scope) && exact(audienceIds(previous), audienceIds(next))) return;
		if (previous && narrowedSelection(previous, next)) {
			if (row.confirmed) row.retained.push(row.confirmed);
		} else row.retained = [];
		row.selection = next;
		row.confirmed = null;
	}
	reconcileViewers(removed) {
		if (this.#side !== "receive") return;
		const selected = rows(this.#store.read()).flatMap((row) => row.selection?.viewers ?? []);
		if (!selected.length) return;
		const eligible = new Set(this.#viewers().filter((viewer) => viewer.id !== removed).map((viewer) => viewer.id));
		if (selected.every((viewer) => eligible.has(viewer.id))) return;
		this.#store.change((state) => {
			for (const row of rows(state)) {
				if (!row.selection) continue;
				const viewers = row.selection.viewers.filter((viewer) => eligible.has(viewer.id));
				if (!viewers.length) retire(row);
				else if (viewers.length !== row.selection.viewers.length) this.#selectAudience(row, issue(row.selection.scope, viewers));
			}
		});
	}
	receiveOffer(peer, input, historySlots = 0) {
		if (this.#side !== "receive") throw new SharingConflict();
		const offer = snapshotOffer.parse(input);
		this.#store.change((state) => {
			const known = rows(state).find((row) => row.offer.id === offer.id);
			if (known) {
				if (known.peer !== peer || !exact(known.offer, offer) || known.retired) throw new SharingConflict();
				return;
			}
			this.#checkCapacity(state, historySlots);
			const row = add(state, peer, offer);
			if (livePeer(state, row)?.role !== "receive" || !liveBinding(state, row)) throw new SharingConflict();
		});
	}
	receiveSelection(peer, id, input) {
		if (this.#side !== "send") throw new SharingConflict();
		const selection = snapshotSelection.parse(input);
		this.#store.change((state) => {
			const row = current(state, id, peer);
			if (livePeer(state, row)?.role !== "send" || !usable(state, row) || !matchesOffer(row.offer, selection.scope)) throw new SharingConflict();
			if (exact(row.selection, selection)) return;
			const previous = row.selection?.scope;
			if (previous && (selection.scope.approvalRevision <= previous.approvalRevision || selection.scope.generation === previous.generation || selection.scope.audience === previous.audience)) throw new SharingConflict();
			const approved = row.confirmed;
			const narrows = approved !== null && narrowedSelection(approved.selection, selection) && this.#approval(state, row, approved) !== void 0;
			row.selection = selection;
			row.retained = [];
			row.confirmed = narrows ? {
				selection,
				readAfter: this.#now()
			} : null;
		});
	}
	receiveConfirmation(peer, id, input) {
		if (this.#side !== "receive") throw new SharingConflict();
		const selection = snapshotSelection.parse(input);
		this.reconcileViewers();
		this.#store.change((state) => {
			const row = current(state, id, peer);
			if (livePeer(state, row)?.role !== "receive" || !usable(state, row) || !exact(row.selection, selection)) throw new SharingConflict();
			row.confirmed ??= {
				selection,
				readAfter: this.#now()
			};
		});
	}
	receiveWithdrawal(peer, input) {
		const { offer, token } = snapshotWithdrawal.parse(input);
		return this.#store.change((state) => {
			const known = rows(state).find((row) => row.offer.id === offer.id);
			if (!known && this.#side !== "receive") throw new SharingConflict();
			const row = known ?? add(state, peer, offer);
			if (row.peer !== peer || livePeer(state, row)?.role !== this.#side || !exact(row.offer, offer)) throw new SharingConflict();
			retire(row, token, this.#side === "send");
			if (this.#side === "receive" && row.retired) row.retired.pending = false;
			return token;
		});
	}
	acknowledgeWithdrawal(peer, id, token) {
		this.#store.change((state) => {
			const row = current(state, id, peer);
			if (row.retired?.token !== token) throw new SharingConflict();
			row.retired.pending = false;
		});
	}
	changesFor(peer) {
		this.reconcileViewers();
		const state = this.#store.read();
		return rows(state).filter((row) => row.peer === peer && livePeer(state, row)?.role === this.#side).map((row) => ({
			offer: row.offer,
			selection: row.selection,
			confirmed: row.confirmed !== null,
			withdrawal: row.retired?.pending ? {
				offer: row.offer,
				token: row.retired.token
			} : null,
			retired: row.retired !== null
		}));
	}
	receiveDecision(peer, { offer, confirmation, withdrawal }, historySlots = 0, reportCapacity = false) {
		const id = offer.id;
		try {
			if (withdrawal) return {
				kind: "ack",
				id,
				token: this.receiveWithdrawal(peer, {
					offer,
					token: withdrawal
				})
			};
			const prior = rows(this.#store.read()).find((row) => row.offer.id === id && row.peer === peer && exact(row.offer, offer));
			if (prior?.retired) return {
				kind: "withdraw",
				id,
				token: prior.retired.token
			};
			if (offer.disclosureVersion !== 1) return {
				kind: "ignored",
				id
			};
			if (!prior) this.receiveOffer(peer, offer, historySlots);
			const selection = rows(this.#store.read()).find((row) => row.offer.id === id)?.selection ?? null;
			if (selection?.scope.generation === confirmation) this.receiveConfirmation(peer, id, selection);
			return {
				kind: "selection",
				id,
				selection
			};
		} catch (error) {
			if (error instanceof SnapshotCapacity) return {
				kind: reportCapacity ? "capacity" : "ignored",
				id
			};
			if (error instanceof SharingConflict) return {
				kind: "ignored",
				id
			};
			throw error;
		}
	}
	#approval(state, row, approval, retained = false) {
		const peer = livePeer(state, row);
		if (!approval || peer?.role !== this.#side || this.#compatibility(peer) === "incompatible" || !usable(state, row) || !liveBinding(state, row, approval.selection.scope)) return;
		if (this.#side === "send" && row.offer.target.feed === "quota" && !this.#hasQuota(peer, row.offer.target)) return;
		const { scope, viewers } = approval.selection;
		if (this.#side === "send" && scope.feed !== "quota") {
			const grant = state.grants.find((grant) => grant.id === scope.grant);
			if (!grant || checkProject(this.#store.home, grant.sender) !== "current") return;
		}
		const eligible = this.#side === "receive" ? new Set(this.#viewers().map((viewer) => viewer.id)) : void 0;
		const audience = viewers.filter((viewer) => (!eligible || eligible.has(viewer.id)) && (!retained || row.selection?.viewers.some((one) => one.id === viewer.id)));
		return {
			scope,
			viewers: new Set(audience.map((viewer) => viewer.id)),
			readAfter: approval.readAfter
		};
	}
	lookup(peer, scope) {
		return this.#lookup(peer, scope, false);
	}
	retained(peer, scope) {
		return this.#lookup(peer, scope, true);
	}
	#lookup(peer, input, retained) {
		const scope = snapshotScope.parse(input);
		const state = this.#store.read();
		for (const row of rows(state)) {
			if (row.peer !== peer) continue;
			const approval = (retained ? row.retained : [row.confirmed]).find((approval) => exact(approval?.selection.scope, scope));
			if (approval) return this.#approval(state, row, approval, retained);
		}
	}
	forViewer(viewer) {
		const state = this.#store.read();
		return rows(state).flatMap((row) => {
			const approval = this.#approval(state, row, row.confirmed);
			return approval?.viewers.has(viewer) ? [{
				peer: row.peer,
				scope: approval.scope
			}] : [];
		});
	}
};

// server/machines/snapshot-owner.ts
function snapshotOwnerRoutes(path, approvals, authorize, changed) {
	function execute(session, work) {
		authorize?.(session);
		try {
			return work();
		} catch (error) {
			if (error instanceof SharingConflict) throw new Problem(409, "snapshot-settings-changed", "Snapshot settings changed or the peer is unavailable. Review the latest settings.");
			if (error instanceof SharingUnavailable) throw new Problem(503, "snapshot-settings-unreadable", error.message);
			const message = error instanceof Error && !(error instanceof ZodError) && !("code" in error) ? error.message : "The snapshot change was refused. Review the current settings.";
			throw new Problem(409, "snapshot-change-refused", message);
		}
	}
	return [route({
		method: "GET",
		path,
		body: noBody,
		handle: ({ session }) => execute(session, () => approvals.settings())
	}), route({
		method: "POST",
		path,
		body: snapshotOwnerAction,
		handle: ({ body, session }) => execute(session, () => {
			approvals.change(body);
			changed?.();
			return {};
		})
	})];
}

// server/machines/owner.ts
function inspectCode(code) {
	try {
		const parsed = invitation.parse(JSON.parse(Buffer.from(code, "base64url").toString("utf8")));
		return {
			identity: peerId(parsed.key),
			origin: parsed.origin
		};
	} catch {
		throw new Problem(400, "code-invalid", "That machine code is invalid. Generate a new code on the receiver.");
	}
}
function ownerRoutes(services) {
	const { store, receiver, sender, online, identity, demo } = services;
	let previousRelationships;
	try {
		previousRelationships = new Set(store.read().peers.map((peer) => peer.relationship));
	} catch (error) {
		if (!(error instanceof SharingUnavailable)) throw error;
		previousRelationships = /* @__PURE__ */ new Set();
	}
	return [
		...snapshotOwnerRoutes(sourceConsentPath, services.approvals ?? new SnapshotApprovals(store, "send", { now: services.now }), void 0, services.snapshotChanged),
		route({
			method: "GET",
			path: HISTORY_SETTINGS_PATH,
			body: noBody,
			handle: () => {
				const state = store.read();
				const peer = state.peers.find((one) => one.role === "send" && !one.revoked);
				const projects = peer ? state.grants.flatMap((grant) => {
					if (grant.peer !== peer.key || !historyBinding(grant)) return [];
					const { enabled } = grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
					return [{
						grant: grant.id,
						enabled,
						...enabled && sender.workspaceAtCapacity(grant.id) && { capacity: true }
					}];
				}) : [];
				return historySettings.parse({
					revision: revisionOf(state),
					compatibility: peer ? sender.historyCompatibility(peer.relationship) : "unavailable",
					projects
				});
			}
		}),
		route({
			method: "POST",
			path: HISTORY_SETTINGS_PATH,
			body: historySettingChange,
			handle: ({ body }) => {
				try {
					store.setHistory(body.grant, body.enabled, body.revision);
					services.snapshotChanged?.();
					return {};
				} catch (error) {
					if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
					if (error instanceof SharingConflict || error instanceof SharingBusy) throw new Problem(409, "machine-sharing-changed", error.message);
					throw new Problem(409, "machine-sharing-refused", "Choose an approved grant on the source PC.");
				}
			}
		}),
		route({
			method: "GET",
			path: machineSettingsPath,
			body: noBody,
			handle: () => {
				try {
					return readSettings(services, previousRelationships);
				} catch (error) {
					if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
					throw error;
				}
			}
		}),
		route({
			method: "POST",
			path: machineSettingsPath,
			body: machineAction,
			async handle({ body }) {
				try {
					switch (body.action) {
						case "mode":
							if (sender.pairing || receiver.invitation()) throw new Error("Finish pairing or cancel the active code before switching modes.");
							store.change((state) => {
								requireRevision(state, body.revision);
								if (modeOf(state) === body.mode) return;
								if (state.peers.some((peer) => !peer.revoked)) throw new Error("Remove the active machine relationships before switching modes.");
								state.mode = body.mode;
							});
							break;
						case "invite": {
							if (sender.pairing || receiver.invitation()) throw new SharingConflict();
							const address = online();
							if (!address) throw new Error("Turn on verified, owner-only phone access in Devices before issuing a machine code.");
							const code = receiver.invite(address, body.label, body.revision);
							const info = receiver.invitation();
							if (!info) throw new Error("The code expired. Generate another when both machines are ready.");
							return {
								kind: "invitation",
								code,
								invitation: info
							};
						}
						case "cancel":
							receiver.cancelInvitation(body.invitation);
							break;
						case "inspect-code": return {
							kind: "identity",
							...inspectCode(body.code)
						};
						case "pair":
							if (demo) throw new Error("This demo can display sample codes. Pair two installations from their local dashboards.");
							if (receiver.invitation()) throw new Error("Cancel the receiver code on this PC before pairing as a sender.");
							if (inspectCode(body.code).identity !== body.identity || body.identity === identity) throw new Error("The code and confirmed receiver identity do not match. Check the code on the receiver.");
							try {
								await sender.pair(body.code, body.label, body.revision);
							} catch (error) {
								if (error instanceof PeerProofRefused) throw new Error("The receiver's identity could not be verified. Compare the identities and request a new code.");
								throw error;
							}
							break;
						case "inspect-project": return {
							kind: "project",
							fingerprint: projectFingerprint(store.home, body.project)
						};
						case "offer":
							sender.offer(body.receiver, body.project, body.fingerprint, body.revision);
							break;
						case "approve":
							receiver.approve(body.grant, body.project, body.revision, body.fingerprint);
							break;
						case "revoke":
							sender.revoke(body.id, body.revision);
							receiver.refresh();
							services.snapshotChanged?.();
							break;
						case "summary-enable":
						case "summary-revoke":
							if (demo) throw new Error("This demo does not send plan summaries.");
							sender.summaryConsent(body.grant, body.action === "summary-enable", body.revision);
					}
					return { kind: "ok" };
				} catch (error) {
					if (error instanceof Problem) throw error;
					if (error instanceof PairingBusy) throw new Problem(409, "machine-pairing-active", error.message);
					if (error instanceof PairingUnavailable) throw new Problem(409, "machine-receiver-unreachable", error.message);
					if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
					if (error instanceof SharingConflict) throw new Problem(409, "machine-sharing-changed", error.message);
					const message = error instanceof Error && !(error instanceof ZodError) && !("code" in error) ? error.message : "Machine sharing could not confirm this change.";
					throw new Problem(409, "machine-sharing-refused", message);
				}
			}
		})
	];
}
function readSettings({ store, receiver, sender, online, identity, now, demo }, previousRelationships) {
	try {
		receiver.refresh();
	} catch (error) {
		if (!(error instanceof SharingBusy)) throw error;
	}
	const state = store.read();
	const mode = modeOf(state);
	const projects = openRegistry(store.home).list().map(({ id, name }) => ({
		id,
		name
	}));
	const names = new Map(projects.map(({ id, name }) => [id, name]));
	const reports = new Map(receiver.latest(false).map((report) => [report.grant, report.snapshot]));
	function grantView(grant, peer) {
		const outbound = peer.role === "send";
		const contact = sender.contact(grant.id);
		const report = reports.get(grant.id);
		const project = outbound ? grant.sender : grant.receiver;
		const permission = grant.summaryPermission;
		const allowed = permission?.enabled === true;
		const summary = outbound && !grant.revoked && (permission || grant.receiver && grant.consentVersion === 1) ? {
			allowed,
			status: allowed ? permission.consentVersion !== 1 ? "consent-required" : sender.summaryStatus(grant.id) ?? "awaiting-selection" : permission && !grant.summaryWithdrawalAcknowledged ? "withdrawal-pending" : "off"
		} : void 0;
		return {
			id: grant.id,
			project: project ? names.get(project.id) ?? "Unregistered project" : null,
			fingerprint: grant.sender.fingerprint,
			notify: grant.notify,
			state: grant.revoked ? "revoked" : contact?.status === "update-required" || receiver.needsUpdate(grant.id) ? "update-required" : contact?.status === "project-unavailable" || receiver.paused(grant.id) ? "project-unavailable" : contact?.status === "consent-required" || (outbound || grant.receiver !== null) && grant.consentVersion !== 1 ? "renew-approval" : grant.receiver ? "approved" : !outbound ? "approve-here" : contact ? "receiver-approval" : "awaiting-contact",
			activity: outbound ? sender.activity(grant.id) : report ? activityHealth(report) : "awaiting-report",
			...summary && { summary }
		};
	}
	function peerView(peer) {
		const id = peerId(peer.key);
		const outbound = peer.role === "send";
		const contact = sender.contact(id);
		const lastContact = outbound ? contact?.at ?? null : receiver.lastContact(peer.key);
		const grants = state.grants.filter((grant) => grant.peer === peer.key).map((grant) => grantView(grant, peer));
		const offline = lastContact !== null && lastContact + 6e4 <= now();
		let health = lastContact === null ? previousRelationships.has(peer.relationship) ? "since-restart" : "first-contact" : offline ? "offline" : "connected";
		if (grants.some((grant) => grant.state === "update-required")) health = "update-required";
		if (contact?.status === "offline") health = (contact.failures ?? 0) > 1 || offline ? "offline" : "retrying";
		if (contact?.status === "pairing required") health = "lost-trust";
		if (peer.revoked) health = "revoked";
		return {
			id,
			label: peer.label,
			destination: outbound ? peer.origin : null,
			lastContact,
			grants,
			health,
			notify: peer.notify
		};
	}
	const target = state.peers.find((peer) => peer.role === "send" && !peer.revoked) ?? state.peers.find((peer) => peer.role === "send" && peer.notify);
	const listed = state.peers.filter((peer) => peer.role === "receive" && mode === "host" || peer === target);
	const otherPendingRemovals = state.peers.filter((peer) => !listed.includes(peer) && (peer.notify || state.grants.some((grant) => grant.peer === peer.key && grant.notify))).length;
	return {
		mode,
		label: state.label,
		identity,
		revision: revisionOf(state),
		canHost: online() !== null,
		demo,
		projects,
		invitation: receiver.invitation(),
		receiver: target ? peerView(target) : null,
		otherPendingRemovals,
		peers: listed.filter((peer) => peer.role === "receive").map(peerView)
	};
}

// server/machines/plan-summaries.ts
const MAX_SKEW = 5e3;
const off = {
	coverage: "off",
	source: null,
	lastRead: null,
	expiresAt: null,
	plans: []
};
var PlanSummaries = class {
	#samples = /* @__PURE__ */ new Map();
	#store;
	#now;
	#tick;
	constructor(store, now, tick) {
		this.#store = store;
		this.#now = now;
		this.#tick = tick;
	}
	clear() {
		this.#samples.clear();
	}
	select(id, grantId, previous, expected) {
		this.#store.change((state) => {
			requireRevision(state, expected);
			const project = state.receiverProjects?.find((one) => one.id === id);
			if (!project) throw new Error("Choose a project on the private receiver.");
			if ((project.summarySource?.generation ?? null) !== previous) throw new Error("The plan source changed. Review the current selection.");
			if (grantId === null) {
				delete project.summarySource;
				return;
			}
			if (project.summarySource?.grant === grantId && activeSummaryGrant(state, project)) throw new Error("This grant is already the plan source.");
			const grant = state.grants.find((one) => one.id === grantId);
			if (!summaryEligible(state, project, grant) || grant.summaryPermission?.consentVersion !== 1) throw new Error("Choose an active project grant with current plan summary consent on its PC.");
			project.summarySource = {
				grant: grantId,
				generation: randomUUID(),
				consentVersion: 1,
				permissionRevision: grant.summaryPermission.revision
			};
		});
		this.#samples.delete(id);
	}
	apply(state, grant, message, version) {
		if (version !== 1) return { status: "update-required" };
		if (grant.approval !== message.approval || !sameProject(grant.sender, message.project) || !sameProject(grant.receiver, message.receiver)) return { status: "consent-required" };
		const project = state.receiverProjects?.find((one) => sameProject(one, grant.receiver) && one.senders.includes(peerId(grant.peer)));
		if (!project) return { status: "project-unavailable" };
		if (message.action === "summary-check") {
			const current = grant.summaryPermission;
			const { permission } = message;
			if (permission.revision > (current?.revision ?? 0)) grant.summaryPermission = permission;
			const saved = grant.summaryPermission;
			if (!permission.enabled && saved?.enabled === false && saved.revision === permission.revision) return {
				status: "summary-withdrawn",
				revision: permission.revision
			};
			if (permission.revision !== saved?.revision || !saved.enabled || saved.consentVersion !== 1 || permission.consentVersion !== 1) return { status: "consent-required" };
			const source = project.summarySource;
			if (source?.grant === grant.id && source.consentVersion !== 1) return { status: "consent-required" };
			return {
				status: "summary-selection",
				generation: activeSummaryGrant(state, project)?.id === grant.id ? source?.generation ?? null : null
			};
		}
		const source = project.summarySource;
		if (source?.generation !== message.generation || source.permissionRevision !== message.permissionRevision || activeSummaryGrant(state, project)?.id !== grant.id) return {
			status: "summary-selection",
			generation: null
		};
		const { snapshot, sentAt } = message;
		const now = this.#now();
		const last = this.#samples.get(project.id);
		const prior = last?.generation === source.generation ? last : void 0;
		if (Math.abs(sentAt - now) > MAX_SKEW || snapshot.readAt > sentAt || snapshot.readAt > now + MAX_SKEW || snapshot.readAt <= now - 6e4 || snapshot.readAt <= (prior?.readAt ?? -1) || snapshot.coverage === "available" && snapshot.revision !== summaryRevision(snapshot.plans)) return { status: "summary-unavailable" };
		const available = snapshot.coverage === "available";
		const deadline = Math.min(snapshot.readAt, now) + SUMMARY_LIFETIME;
		this.#samples.set(project.id, {
			generation: source.generation,
			readAt: snapshot.readAt,
			lastRead: available ? snapshot.readAt : prior?.lastRead ?? null,
			deadline,
			deadlineTick: this.#tick() + deadline - now,
			plans: available ? snapshot.plans : null,
			stale: false
		});
		return { status: "accepted" };
	}
	prune(state) {
		for (const [id, sample] of this.#samples) {
			const project = state.receiverProjects?.find((one) => one.id === id);
			if (project?.summarySource?.generation !== sample.generation || !activeSummaryGrant(state, project)) this.#samples.delete(id);
		}
	}
	view(state, project) {
		const grant = ownedSummaryGrant(state, project);
		const source = state.peers.find((peer) => peer.key === grant?.peer)?.label;
		if (!source) return off;
		if (!activeSummaryGrant(state, project)) return {
			...off,
			source,
			coverage: "consent-required"
		};
		const sample = this.#samples.get(project.id);
		if (!sample || sample.generation !== project.summarySource?.generation) return {
			...off,
			source,
			coverage: "unavailable"
		};
		const now = this.#now();
		const expiry = Math.min(sample.deadline, Math.floor(now + sample.deadlineTick - this.#tick()));
		if (expiry <= now) {
			sample.stale = true;
			sample.plans = null;
		}
		return {
			coverage: sample.plans !== null ? "available" : sample.stale ? "stale" : "unavailable",
			source,
			lastRead: sample.lastRead,
			expiresAt: sample.stale ? null : expiry,
			plans: sample.plans ?? []
		};
	}
};

// server/machines/receiver.ts
const INVITE_MS = 12e4;
const SESSION_MS = 15e3;
const REPORT_MS = 6e4;
const REPORT_CLOCK_TOLERANCE = 5e3;
const SESSIONS_PER_PEER = 6;
const UNVERIFIED_SESSIONS = 12;
function evidenceFits(report, limit) {
	return report.assignments.every((row) => row.observedAt <= limit) && report.samples.every((row) => row.observedAt <= limit) && report.environments.every((row) => row.observedAt <= limit) && report.transitions.every((row) => row.at <= limit);
}
var Refused$1 = class extends Error {};
function requireSenders(state, ids) {
	const paired = new Set(state.peers.filter((peer) => !peer.revoked && peer.role === "receive").map((peer) => peerId(peer.key)));
	if (new Set(ids).size !== ids.length || ids.some((id) => !paired.has(id))) throw new Error("Choose distinct identities of paired senders.");
}
var Receiver = class {
	#invite = null;
	#sessions = /* @__PURE__ */ new Map();
	#rate = /* @__PURE__ */ new Map();
	#summaryRate = /* @__PURE__ */ new Map();
	#workspaceRate = /* @__PURE__ */ new Map();
	#latest = /* @__PURE__ */ new Map();
	#seen = /* @__PURE__ */ new Map();
	#reportSeen = /* @__PURE__ */ new Map();
	#readSeen = /* @__PURE__ */ new Map();
	#upgrade = /* @__PURE__ */ new Set();
	#paused = /* @__PURE__ */ new Set();
	#store;
	#identity;
	#now;
	#versions;
	#tick;
	summaries;
	#workspace;
	#history;
	#snapshotOwners;
	#workspacePeers = /* @__PURE__ */ new Set();
	#epoch = 0;
	constructor(store, identity, now, versions, tick = () => performance.now(), authority, snapshotOwners) {
		this.#store = store;
		this.#identity = identity;
		this.#now = now;
		this.#versions = versions;
		this.#tick = tick;
		this.summaries = new PlanSummaries(store, now, tick);
		this.#snapshotOwners = snapshotOwners;
		this.#workspace = new ReceiverWorkspace(now, tick, authority ?? snapshotOwners);
		this.#history = new ReceiverHistory(now, tick);
	}
	workspaceCompatibility(relationship) {
		return this.#workspacePeers.has(relationship) ? "ready" : "unavailable";
	}
	disconnect() {
		this.#epoch++;
		this.#invite = null;
		this.#sessions.clear();
		this.#latest.clear();
		this.#reportSeen.clear();
		this.#readSeen.clear();
		this.#seen.clear();
		this.summaries.clear();
		this.#workspace.clear();
		this.#history.clear();
		this.#workspacePeers.clear();
	}
	workspace(viewer) {
		return this.#workspace.view(viewer, this.#snapshotSource(this.#store.read()));
	}
	history(details = false) {
		return this.#history.index(this.#store.read(), details);
	}
	historyCopy(scope, revision) {
		return this.#history.copy(this.#store.read(), scope, revision);
	}
	#snapshotSource(state) {
		return (key, scope) => {
			const peer = state.peers.find((one) => one.key === key && one.role === "receive" && !one.revoked && one.relationship === scope.relationship);
			if (!peer || !state.receiverProjects) return void 0;
			if (scope.feed === "quota") return peer.label;
			const project = state.receiverProjects.find((one) => one.id === scope.project && one.generation === scope.receiverGeneration);
			const grant = state.grants.find((one) => one.id === scope.grant && one.peer === key && !one.revoked && one.approval && one.sender.generation === scope.senderGeneration && one.consentVersion === 1);
			if (!project?.senders.includes(peerId(key)) || !grant || !sameProject(project, grant.receiver)) return void 0;
			if (scope.feed === "plans" && (project.summarySource?.generation !== scope.sourceGeneration || activeSummaryGrant(state, project)?.id !== scope.grant)) return void 0;
			return peer.label;
		};
	}
	addProject(label, fingerprint, senders, expected) {
		return this.#store.change((state) => {
			requireRevision(state, expected);
			const projects = state.receiverProjects;
			if (!projects) throw new Error("A private receiver is required.");
			if (projects.some((project) => project.fingerprint === fingerprint || project.label === label)) throw new Error("A project already uses this fingerprint or label.");
			requireSenders(state, senders);
			const id = randomBytes(32).toString("hex");
			projects.push({
				id,
				generation: randomUUID(),
				fingerprint,
				label,
				senders
			});
			return id;
		});
	}
	expectSenders(id, senders, expected) {
		this.#store.change((state) => {
			requireRevision(state, expected);
			const project = state.receiverProjects?.find((project) => project.id === id);
			if (!project) throw new Error("Choose a receiver project from status.");
			requireSenders(state, senders);
			const removed = new Set(project.senders.filter((sender) => !senders.includes(sender)));
			for (const grant of state.grants) if (removed.has(peerId(grant.peer)) && grant.sender.fingerprint === project.fingerprint) revokeGrant(grant, true);
			project.senders = senders;
		});
		this.refresh();
	}
	removeProject(id, expected) {
		this.#store.change((state) => {
			requireRevision(state, expected);
			const projects = state.receiverProjects;
			const current = projects?.find((project) => project.id === id);
			if (!projects || !current) throw new Error("Choose a receiver project from status.");
			state.receiverProjects = projects.filter((project) => project.id !== id);
			state.correlations = state.correlations.filter((one) => one.project.id !== id);
			for (const grant of state.grants) if (grant.receiver?.id === id || !grant.receiver && grant.sender.fingerprint === current.fingerprint) revokeGrant(grant, true);
		});
		this.refresh();
	}
	invite(address, name, expected) {
		this.#store.change((state) => {
			requireRevision(state, expected);
			if (state.peers.some((peer) => !peer.revoked && peer.role === "send")) throw new Error("Revoke the sending relationship before becoming a receiver.");
			if (state.peers.some((peer) => !peer.revoked && peer.label === name)) throw new Error("Choose a different local machine name.");
			state.label = name;
			if (state.receiverProjects === void 0) state.mode = "host";
		});
		const secret = randomText();
		this.#invite = {
			origin: address,
			secret,
			until: this.#now() + INVITE_MS,
			id: randomUUID()
		};
		return Buffer.from(JSON.stringify(invitation.parse({
			version: 1,
			origin: address,
			key: this.#identity.publicKey,
			secret
		}))).toString("base64url");
	}
	invitation() {
		const current = this.#invite;
		if (!current || current.until <= this.#now()) {
			this.#invite = null;
			return null;
		}
		return {
			id: current.id,
			expiresAt: current.until
		};
	}
	cancelInvitation(id) {
		if (id !== void 0 && this.#invite?.id !== id) throw new SharingConflict();
		this.#invite = null;
	}
	async start(address, input, feed = false) {
		const summary = feed === true;
		const workspace = feed === "workspace";
		const now = this.#now();
		for (const [id, row] of this.#sessions) if (row.until <= now) this.#sessions.delete(id);
		const sessions = [...this.#sessions.values()].filter((one) => one.feed === feed);
		if (sessions.length >= (summary ? 32 * 16 : 32 * SESSIONS_PER_PEER + UNVERIFIED_SESSIONS)) throw new Refused$1("Machine requests exceeded their limit.");
		const { client, scope } = input.hello;
		if (summary !== (input.hello.feeds.summary !== void 0) || summary && scope.kind !== "grant" || workspace !== (scope.kind === "workspace")) throw new Refused$1("Machine feed refused.");
		const state = this.#store.read();
		const peer = state.peers.find((peer) => peer.role === "receive" && peer.key === client && peer.origin === address);
		const known = scope.kind !== "pair" && peer?.relationship === scope.relationship;
		if (feed && (!known || peer.revoked)) throw new Refused$1("Separate machine feeds require a paired source.");
		const rate = workspace ? this.#workspaceRate : summary ? this.#summaryRate : this.#rate;
		const admission = known ? client + "/admission" : "unverified";
		if (!this.#budget(admission, known ? 240 : 60, rate)) throw new Refused$1("Machine requests exceeded their limit.");
		if (!authentic(address, input)) throw new Refused$1("Machine pairing or proof refused.");
		if (input.hello.server !== this.#identity.publicKey) return refusal(this.#identity, address, input);
		const pairing = scope.kind === "pair" && this.#invite?.origin === address && this.#invite.until > now && (!peer || peer.revoked);
		if (!known && !pairing && scope.kind !== "peer") throw new Refused$1("Machine pairing or proof refused.");
		const scopeKey = JSON.stringify([scope, feed]);
		if (sessions.filter((one) => known ? one.client === client : one.unverified).length >= (summary ? 16 : known ? SESSIONS_PER_PEER : UNVERIFIED_SESSIONS) || sessions.some((one) => one.client === client && one.scope === scopeKey) || known && !this.#budget(client + "/" + scopeKey, 35, rate)) throw new Refused$1("Machine requests exceeded their limit.");
		if (!summary && known && scope.kind === "grant" && !state.grants.some((grant) => grant.id === scope.id && grant.peer === client) && !this.#budget(client + "/new-grant", 40)) throw new Refused$1("Machine requests exceeded their limit.");
		const id = randomUUID();
		const session = {
			channel: null,
			client,
			scope: scopeKey,
			unverified: !known,
			origin: address,
			until: now + SESSION_MS,
			feed
		};
		this.#sessions.set(id, session);
		try {
			const { answer, channel } = await accept(this.#identity, address, input, id, workspace ? WORKSPACE_CHANNEL_VERSIONS : this.#versions);
			if (this.#sessions.get(id) !== session) throw new Refused$1("Machine session expired.");
			session.channel = channel;
			return answer;
		} catch (error) {
			this.#sessions.delete(id);
			throw error;
		}
	}
	async exchange(address, input, feed = false) {
		const session = this.#sessions.get(input.id);
		if (session?.origin !== address || session.until <= this.#now() || session.channel === null || session.feed !== feed) throw new Refused$1("Machine session expired or replayed.");
		const { channel } = session;
		const epoch = this.#epoch;
		this.#sessions.delete(input.id);
		if (input.sequence !== 1) throw new Refused$1("Machine sequence refused.");
		const message = request$1.parse(await channel.open("request", input));
		if (epoch !== this.#epoch || session.until <= this.#now()) throw new Refused$1("Machine session expired.");
		const answer = message.action === "workspace-update" || message.action === "workspace-decisions" || message.action === "timeline-history" ? this.#applyWorkspace(address, channel, feed, message) : this.#store.change((state) => {
			if (message.action === "summary-check" || message.action === "summary-update") {
				if (feed !== true || channel.scope.kind !== "grant") throw new Refused$1("Machine feed refused.");
				const { id, relationship } = channel.scope;
				const peer = state.peers.find((one) => one.key === channel.peer && one.origin === address && one.relationship === relationship && one.role === "receive" && !one.revoked);
				if (!peer) return { status: "revoked" };
				this.#seen.set(peer.key, this.#now());
				if (channel.version === null || channel.summaryVersion === null) return { status: "update-required" };
				if (!state.receiverProjects) return { status: "summary-unsupported" };
				const grant = state.grants.find((one) => one.id === id && one.peer === peer.key && !one.revoked);
				if (!grant) return { status: "revoked" };
				if (!grant.approval || !grant.receiver) return { status: "pending" };
				if (grant.consentVersion !== 1) return { status: "consent-required" };
				return this.summaries.apply(state, grant, message, channel.summaryVersion);
			}
			if (feed) throw new Refused$1("Machine feed refused.");
			return this.#apply(state, channel, address, message);
		});
		const sealed = await channel.seal("response", input.sequence, answer);
		if (epoch !== this.#epoch) throw new Refused$1("Machine session expired.");
		return sealed;
	}
	#applyWorkspace(address, channel, feed, message) {
		if (feed !== "workspace" || channel.scope.kind !== "workspace") throw new Refused$1("Machine feed refused.");
		if (channel.version === null) return { status: "update-required" };
		const { relationship } = channel.scope;
		const state = this.#store.read();
		const peer = state.peers.find((one) => one.key === channel.peer && one.origin === address && one.role === "receive" && one.relationship === relationship && !one.revoked);
		if (!peer) return { status: "revoked" };
		if (message.action === "timeline-history") {
			if (channel.version !== 3) return { status: "update-required" };
			this.#workspace.prune(this.#snapshotSource(state));
			return { status: this.#history.accept(state, peer.key, relationship, message, this.#workspace.occupied(state).size) };
		}
		if (message.action === "workspace-decisions") {
			const approvals = this.#snapshotOwners;
			if (!approvals || !state.receiverProjects) return { status: "update-required" };
			if (message.decisions.some(({ offer }) => offer.relationship !== relationship)) throw new Refused$1("Machine feed refused.");
			if (message.history !== void 0) {
				if (channel.version !== 3) return { status: "update-required" };
				const newer = message.history.filter((setting) => {
					const source = historySource(state, peer.key, relationship, setting);
					return source && setting.permission.revision > (source.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION).revision;
				});
				if (newer.length) this.#store.change((saved) => {
					for (const setting of newer) {
						const source = historySource(saved, peer.key, relationship, setting);
						if (!source) continue;
						const previous = source.grant.historyPermission ?? DEFAULT_HISTORY_PERMISSION;
						if (setting.permission.revision > previous.revision) source.grant.historyPermission = setting.permission;
					}
				});
				if (newer.length) this.#history.prune(this.#store.read());
			}
			this.#workspacePeers.add(relationship);
			this.#history.prune(state);
			return {
				status: "workspace-decisions",
				decisions: message.decisions.map((decision) => approvals.receiveDecision(peer.key, decision, this.#history.size, channel.version === 3))
			};
		}
		if (message.scope.relationship !== relationship) throw new Refused$1("Machine feed refused.");
		this.#seen.set(peer.key, this.#now());
		this.#history.prune(state);
		const status = this.#workspace.accept(peer.key, message, this.#snapshotSource(state), this.#history.size, state);
		return { status: channel.version !== 3 && status === "workspace-capacity" ? "workspace-denied" : status };
	}
	#apply(state, channel, address, message) {
		const { peer: key, scope } = channel;
		if (scope.kind === "pair" && message.action === "pair") {
			const invite = this.#invite;
			if (invite?.origin !== address || invite.until <= this.#now() || !timingSafeEqual(Buffer.from(invite.secret), Buffer.from(message.secret)) || !state.label || state.label === message.label || state.peers.some((peer) => !peer.revoked && (peer.role === "send" || peer.label === message.label))) throw new Refused$1("Machine invitation refused. Check the invitation and choose distinct machine names.");
			const old = state.peers.findIndex((peer) => peer.key === key);
			const previous = state.peers[old];
			if (previous && (!previous.revoked || previous.relationship === message.relationship)) throw new Refused$1("The old relationship must be revoked before pairing again.");
			if (!previous && state.peers.length >= 32) throw new Refused$1("The receiver's machine limit is full.");
			const { relationship } = message;
			const paired = {
				key,
				label: message.label,
				role: "receive",
				origin: address,
				revoked: false,
				notify: false,
				relationship
			};
			if (old < 0) state.peers.push(paired);
			else state.peers[old] = paired;
			this.#invite = null;
			return {
				status: "paired",
				label: state.label,
				relationship
			};
		}
		const peer = state.peers.find((peer) => peer.key === key && peer.role === "receive" && peer.origin === address);
		if (!peer || scope.kind === "pair" || scope.relationship !== peer.relationship) {
			if (scope.kind === "peer" && (message.action === "revoke" || message.action === "ack")) return { status: "revoked" };
			throw new Refused$1("Machine pairing required.");
		}
		if (scope.kind === "peer") {
			if (message.action === "revoke") {
				revokePeer(state, peer, false);
				peer.notify = false;
			} else if (message.action === "ack" && peer.revoked) peer.notify = false;
			else if (message.action !== "check") throw new Refused$1("Machine request has the wrong scope.");
			if (!peer.revoked) this.#seen.set(key, this.#now());
			if (!state.label) throw new Refused$1("Machine label is missing.");
			return peer.revoked ? { status: "revoked" } : {
				status: "paired",
				label: state.label,
				relationship: peer.relationship
			};
		}
		if (scope.kind !== "grant") throw new Refused$1("Machine request has the wrong scope.");
		if (peer.revoked) return { status: "revoked" };
		let grant = state.grants.find((grant) => grant.id === scope.id);
		if (grant && grant.peer !== peer.key) throw new Refused$1("Project grant refused.");
		if (!grant) {
			if (message.action === "revoke" || message.action === "ack") return { status: "revoked" };
			if (message.action !== "offer") throw new Refused$1("Project grant refused.");
			const owned = state.grants.filter((grant) => grant.peer === peer.key);
			if (state.receiverProjects && owned.some((one) => !one.revoked && one.sender.fingerprint === message.project.fingerprint)) throw new Refused$1("This sender already has a grant for the project fingerprint.");
			if (owned.filter((grant) => !grant.revoked).length >= 16 || owned.length >= 32) throw new Refused$1("The sender's project limit is full.");
			grant = {
				id: scope.id,
				peer: key,
				sender: message.project,
				receiver: null,
				approval: null,
				revoked: false,
				notify: false
			};
			state.grants.push(grant);
		}
		if (message.action === "offer" && !sameProject(grant.sender, message.project)) throw new Refused$1("Project selection changed.");
		if (message.action === "revoke") {
			revokeGrant(grant, false);
			grant.notify = false;
		}
		if (grant.receiver && !grant.revoked) {
			const health = this.#projectHealth(state, grant.receiver, peerId(peer.key));
			if (health === "changed") revokeGrant(grant, true);
			else if (health === "unavailable") {
				this.#paused.add(grant.id);
				this.#latest.delete(grant.id);
				return { status: "project-unavailable" };
			}
		}
		this.#paused.delete(grant.id);
		if (grant.revoked) {
			if (message.action === "ack") grant.notify = false;
			this.#latest.delete(grant.id);
			return { status: "revoked" };
		}
		if (message.action === "pair" || message.action === "ack") throw new Refused$1("Machine request has the wrong scope.");
		this.#seen.set(key, this.#now());
		if (!grant.receiver || !grant.approval) {
			if (message.action === "report") throw new Refused$1("Project grant awaits local approval.");
			return { status: "pending" };
		}
		if (channel.version === null) {
			this.#upgrade.add(grant.id);
			this.#latest.delete(grant.id);
			return { status: "update-required" };
		}
		this.#upgrade.delete(grant.id);
		if (grant.consentVersion !== 1 || message.action === "offer" && message.consentVersion !== 1) return { status: "consent-required" };
		if (message.action === "report") {
			if (message.version !== channel.version || message.snapshot.version > channel.version || message.approval !== grant.approval || !sameProject(grant.sender, message.project) || !sameProject(grant.receiver, message.receiver)) throw new Refused$1("Report did not match the approved project or feed version.");
			const { sentAt, snapshot } = message;
			const seen = this.#now();
			if (snapshot.grantId !== grant.id || Math.abs(sentAt - seen) > 5e3 || !evidenceFits(snapshot, Math.min(seen, sentAt) + 5e3) || sentAt < (this.#latest.get(grant.id)?.sentAt ?? 0)) throw new Refused$1("The report clock or grant does not match.");
			this.#latest.set(grant.id, {
				grant: grant.id,
				peer: peerId(key),
				name: peer.label,
				target: grant.receiver,
				snapshot,
				seen,
				sentAt,
				receivedTick: this.#tick()
			});
			this.#reportSeen.set(grant.id, seen);
			if (snapshot.readHealth === "ok" && snapshot.sampleHealth !== "failed" && snapshot.sampleHealth !== "unread") this.#readSeen.set(grant.id, Math.min(seen, sentAt));
			return { status: "accepted" };
		}
		const correlation = state.correlations.find((one) => sameProject(one.project, grant.receiver));
		if (!correlation) throw new Refused$1("Project correlation key is unavailable.");
		return {
			status: "approved",
			project: grant.receiver,
			approval: grant.approval,
			correlation: correlation.key
		};
	}
	#projectHealth(state, selection, sender) {
		if (!state.receiverProjects) return checkProject(this.#store.home, selection);
		const project = state.receiverProjects.find((project) => sameProject(project, selection));
		return project && (sender === void 0 || project.senders.includes(sender)) ? "current" : "changed";
	}
	approve(id, input, expected, fingerprint) {
		this.#store.change((state) => {
			requireRevision(state, expected);
			const grant = state.grants.find((one) => one.id === id && !one.revoked);
			const peer = state.peers.find((one) => one.key === grant?.peer && one.role === "receive" && !one.revoked);
			if (!grant || !peer) throw new Error("Choose a pending project grant from machine sharing status.");
			const explicit = state.receiverProjects?.find((project) => project.id === input && project.fingerprint === fingerprint && project.senders.includes(peerId(peer.key)));
			if (state.receiverProjects && !explicit) throw new Error("Choose a receiver project with the matching fingerprint and expected sender.");
			const local = explicit ? {
				id: explicit.id,
				generation: explicit.generation,
				fingerprint: explicit.fingerprint
			} : registeredProject(this.#store.home, input, true);
			if (local.fingerprint !== grant.sender.fingerprint || fingerprint !== void 0 && local.fingerprint !== fingerprint) throw new Error("The origin fingerprints differ. Compare the selected project's fingerprint and request fresh approval.");
			if (grant.receiver && !sameProject(grant.receiver, local)) throw new Error("Revoke the old grant and request new approval.");
			if (state.grants.some((one) => one.id !== grant.id && one.peer === grant.peer && !one.revoked && sameProject(one.receiver, local))) throw new Error("This machine already has an active grant for the registered project.");
			grant.receiver = local;
			grant.approval ??= randomUUID();
			grant.consentVersion = 1;
			if (!state.correlations.some((one) => sameProject(one.project, local))) state.correlations.push({
				project: local,
				key: randomText()
			});
		});
	}
	refresh() {
		const saved = this.#store.read();
		const relationships = new Set(saved.peers.filter((peer) => peer.role === "receive" && !peer.revoked).map((peer) => peer.relationship));
		for (const relationship of this.#workspacePeers) if (!relationships.has(relationship)) this.#workspacePeers.delete(relationship);
		this.summaries.prune(saved);
		this.#workspace.prune(this.#snapshotSource(saved));
		this.#history.prune(saved);
		if (!saved.correlations.length && !saved.peers.some((peer) => peer.role === "receive" && !peer.revoked)) {
			this.#latest.clear();
			this.#seen.clear();
			this.#reportSeen.clear();
			this.#readSeen.clear();
			this.#paused.clear();
			this.#upgrade.clear();
			return;
		}
		this.#store.change((state) => {
			const checked = /* @__PURE__ */ new Map();
			const current = (selection) => {
				const previous = checked.get(selection.generation);
				if (previous !== void 0) return previous;
				const matches = this.#projectHealth(state, selection);
				checked.set(selection.generation, matches);
				return matches;
			};
			state.correlations = state.correlations.filter((one) => current(one.project) !== "changed");
			const active = /* @__PURE__ */ new Set();
			for (const grant of state.grants) {
				if (grant.revoked || !grant.receiver || !state.peers.some((peer) => peer.key === grant.peer && peer.role === "receive")) continue;
				const health = current(grant.receiver);
				if (health === "unavailable") this.#paused.add(grant.id);
				else this.#paused.delete(grant.id);
				if (health === "changed") revokeGrant(grant, true);
				else if (health === "current") active.add(grant.id);
			}
			for (const id of this.#latest.keys()) if (!active.has(id)) this.#latest.delete(id);
			const peers = new Set(state.peers.filter((one) => !one.revoked).map((one) => one.key));
			for (const key of this.#seen.keys()) if (!peers.has(key)) this.#seen.delete(key);
			const known = new Set(state.grants.filter((one) => !one.revoked).map((one) => one.id));
			for (const id of this.#reportSeen.keys()) if (!known.has(id)) this.#reportSeen.delete(id);
			for (const id of this.#readSeen.keys()) if (!known.has(id)) this.#readSeen.delete(id);
			for (const id of this.#upgrade) if (!known.has(id)) this.#upgrade.delete(id);
			for (const id of this.#paused) if (!known.has(id)) this.#paused.delete(id);
		});
	}
	latest(refresh = true) {
		if (refresh) this.refresh();
		const now = this.#now();
		const tick = this.#tick();
		for (const [id, report] of this.#latest) if (reportAge(report, now, tick) >= REPORT_MS) this.#latest.delete(id);
		return [...this.#latest.values()];
	}
	expected(project, refresh = true) {
		if (refresh) this.refresh();
		const { peers, grants, receiverProjects } = this.#store.read();
		const explicit = receiverProjects?.find((one) => one.id === project);
		let fingerprint = null;
		if (receiverProjects) fingerprint = explicit?.fingerprint ?? null;
		else if (grants.some((grant) => !grant.revoked && grant.receiver === null)) try {
			fingerprint = projectFingerprint(this.#store.home, project);
		} catch {}
		const listed = grants.flatMap((grant) => {
			const sender = peers.find((peer) => peer.key === grant.peer && peer.role === "receive" && !peer.revoked);
			if (!sender || explicit && !explicit.senders.includes(peerId(sender.key)) || grant.revoked || (grant.receiver ? grant.receiver.id !== project : grant.sender.fingerprint !== fingerprint)) return [];
			const activity = !grant.receiver ? "pending" : this.#paused.has(grant.id) ? "project unavailable" : this.#upgrade.has(grant.id) ? "update required" : grant.consentVersion !== 1 ? "consent required" : this.#latest.has(grant.id) ? "online" : "offline";
			return [{
				grant: grant.id,
				peer: peerId(sender.key),
				name: sender.label,
				status: activity,
				lastContact: this.#reportSeen.get(grant.id) ?? null,
				authenticatedAt: this.lastContact(sender.key),
				lastRead: this.#readSeen.get(grant.id) ?? null
			}];
		});
		if (!explicit) return listed;
		const missing = explicit.senders.filter((id) => !listed.some((row) => row.peer === id)).map((id) => {
			const sender = peers.find((peer) => peer.role === "receive" && peerId(peer.key) === id);
			const revoked = sender && grants.some((grant) => grant.peer === sender.key && grant.revoked && (grant.receiver?.id === project || grant.receiver === null && grant.sender.fingerprint === explicit.fingerprint));
			const status = sender === void 0 ? "pairing required" : sender.revoked ? "sender revoked" : revoked ? "grant revoked" : "grant required";
			return {
				grant: id,
				peer: id,
				name: sender?.label ?? "Expected sender",
				status,
				lastContact: null,
				authenticatedAt: null,
				lastRead: null
			};
		});
		return [...listed, ...missing];
	}
	activity(project, refresh = true) {
		const state = this.#store.read();
		if (!state.receiverProjects && !state.peers.some((peer) => peer.role === "receive" && !peer.revoked)) return {
			localName: state.label ?? "This PC",
			sources: [],
			reports: [],
			key: void 0
		};
		const reports = this.latest(refresh).filter((row) => row.target.id === project);
		const sources = this.expected(project, false);
		const key = state.correlations.find((row) => row.project.id === project)?.key;
		return {
			localName: state.label ?? "This PC",
			sources,
			reports,
			key: key === void 0 ? void 0 : Buffer.from(key, "base64url")
		};
	}
	seen(key) {
		const seen = this.#seen.get(key);
		return seen !== void 0 && seen + REPORT_MS > this.#now() ? seen : null;
	}
	lastContact(key) {
		return this.#seen.get(key) ?? null;
	}
	needsUpdate(id) {
		return this.#upgrade.has(id);
	}
	paused(id) {
		return this.#paused.has(id);
	}
	#budget(key, max, rate = this.#rate) {
		const now = this.#now();
		for (const [id, entry] of rate) if (entry.until <= now) rate.delete(id);
		const entry = rate.get(key);
		if (!entry) {
			if (rate.size >= 32 * (16 + 42)) return false;
			rate.set(key, {
				until: now + 6e4,
				count: 1
			});
			return true;
		}
		if (entry.count >= max) return false;
		entry.count++;
		return true;
	}
};
function reportAge(report, now, tick) {
	return Math.max(tick - report.receivedTick, now - report.seen, 0) + Math.max(0, report.seen - report.sentAt + REPORT_CLOCK_TOLERANCE);
}

// server/machines/history-feed.ts
const TICK$1 = 2500;
const READ_INTERVAL = 2e4;
const MIN_READ_SPACING = 1e4;
var HistoryFeed = class {
	#stop = new AbortController();
	#next = /* @__PURE__ */ new Map();
	#sender;
	#source;
	#running;
	#timer;
	#nextRead = 0;
	constructor(sender, source) {
		this.#sender = sender;
		this.#source = source;
	}
	start() {
		this.#timer ??= setInterval(() => this.changed(), TICK$1).unref();
		this.changed();
	}
	changed() {
		if (this.#stop.signal.aborted) return;
		try {
			const targets = this.#sender.historyTargets();
			this.#source.sampleHistory(targets);
			const active = new Set(targets.map((target) => target.scope));
			for (const scope of this.#next.keys()) if (!active.has(scope)) this.#next.delete(scope);
			const now = performance.now();
			if (this.#running || now < this.#nextRead) return;
			const target = targets.filter((one) => one.publish && (this.#next.get(one.scope) ?? 0) <= now).sort((a, b) => (this.#next.get(a.scope) ?? 0) - (this.#next.get(b.scope) ?? 0))[0];
			if (!target) return;
			this.#nextRead = now + MIN_READ_SPACING;
			this.#next.set(target.scope, now + READ_INTERVAL);
			this.#running = this.#sender.publishHistory(target.grant, (project, signal) => {
				const key = this.#sender.correlation(target.grant);
				if (!key) throw new Error("The approved project has no current history key.");
				return this.#source.localHistory(project, target.scope, Buffer.from(key, "base64url"), signal);
			}, this.#stop.signal, target.scope).finally(() => {
				this.#running = void 0;
			});
		} catch {
			this.#source.sampleHistory([]);
		}
	}
	close() {
		this.#stop.abort();
		clearInterval(this.#timer);
		this.#source.sampleHistory([]);
		return this.#running;
	}
};

// server/machines/open-questions.ts
function publishOpenQuestions(scope, source, signal) {
	return source.sender.publishWorkspaceFrom(() => readPublication(scope, source), signal);
}
function readPublication(scope, { store, authority, inbox, now }) {
	if (!authority) return void 0;
	const state = store.read();
	const peer = state.peers.find((one) => one.role === "send" && !one.revoked && one.relationship === scope.relationship);
	const approval = peer && approvedSnapshot(authority, peer.key, scope);
	const grant = peer && state.grants.find((one) => one.id === scope.grant && one.peer === peer.key && !one.revoked && one.approval && one.consentVersion === 1 && one.sender.generation === scope.senderGeneration && one.receiver?.id === scope.project && one.receiver.generation === scope.receiverGeneration);
	if (!approval || !grant || checkProject(store.home, grant.sender) !== "current") return void 0;
	const started = now();
	if (started < approval.readAfter) return void 0;
	let result = {
		kind: "failed",
		readAt: started
	};
	try {
		const rows = inbox.openQuestionsFor(grant.sender.id);
		const readAt = now();
		if (readAt < started) return void 0;
		result = {
			kind: "failed",
			readAt
		};
		if (rows.length <= 32 && rows.every((row) => row.projectId === grant.sender.id && row.state === "open" && Date.parse(row.askedAt) <= readAt)) result = {
			kind: "questions",
			readAt,
			questions: rows.map((row) => projectQuestion(scope, row))
		};
	} catch {}
	const message = {
		action: "workspace-update",
		version: 1,
		scope,
		sentAt: now(),
		result
	};
	return checkedPublication(message) ?? {
		...message,
		result: {
			kind: "failed",
			readAt: result.readAt
		}
	};
}
function projectQuestion(scope, row) {
	const id = createHash("sha256").update(JSON.stringify([
		scope.relationship,
		scope.grant,
		scope.generation,
		row.id
	])).digest("hex");
	const plan = workspaceQuestion.shape.plan.safeParse(row.plan?.slice(0, -3)).data;
	const slice = plan && row.sliceRef?.startsWith(plan + "/") ? workspaceQuestion.shape.slice.safeParse(row.sliceRef.slice(plan.length + 1)).data : void 0;
	const text = row.text.replace(/\p{Bidi_Control}/gu, "").trim();
	const detail = row.detail?.replace(/\p{Bidi_Control}/gu, "").trim().slice(0, 512).toWellFormed();
	return {
		id,
		text,
		askedAt: Date.parse(row.askedAt),
		revision: row.revision,
		deadline: null,
		...detail ? { detail } : {},
		...plan === void 0 ? {} : { plan },
		...slice === void 0 ? {} : { slice }
	};
}

// server/machines/quota-source.ts
async function publishQuotaWindow(source, scope, signal) {
	function current() {
		if (signal?.aborted) return void 0;
		const approval = approvedSnapshot(source.authority, source.peer, scope);
		const selection = approval && source.select(source.peer, scope);
		if (!approval || !selection) return void 0;
		const { provider, readerScope, poolId } = selection;
		const record = source.readers.get(provider);
		if (record.state !== "on" || record.scope !== readerScope || record.provider !== provider) return void 0;
		const now = source.now();
		const result = observation(record, poolId, selection.window);
		if (!result || result.readAt < approval.readAfter || result.readAt > now) return void 0;
		const message = checkedPublication({
			action: "workspace-update",
			version: 1,
			scope,
			sentAt: now,
			result
		});
		if (!message || result.kind !== "failed" && snapshotDeadline(result, now, now) <= now) return void 0;
		return {
			message,
			binding: JSON.stringify([
				provider,
				readerScope,
				poolId,
				selection.window,
				message.result
			])
		};
	}
	try {
		const read = current();
		if (!read) return false;
		return await source.sender.publishWorkspace(read.message, signal, () => current()?.binding === read.binding);
	} catch {
		return false;
	}
}
function observation(record, poolId, window) {
	const { provider, problem, reading, triedAt } = record;
	if (problem !== null) return triedAt !== null && triedAt > (reading?.observedAt ?? -1) ? {
		kind: "failed",
		readAt: triedAt
	} : void 0;
	if (!reading) return void 0;
	const pools = reading.pools.filter((pool) => pool.id === poolId);
	const windows = pools.length === 1 ? pools[0]?.windows.filter((row) => row.window === window) : void 0;
	const observed = windows?.length === 1 ? windows[0] : void 0;
	if (!observed) return void 0;
	return {
		kind: "quota",
		readAt: reading.observedAt,
		reading: {
			provider,
			remainingPercent: observed.remaining,
			resetAt: observed.resetAt
		}
	};
}

// server/machines/snapshot-feeds.ts
const TICK = 2500;
const REFRESH = 2e4;
function quotaWindows(readers) {
	return readers.list().flatMap(({ provider, state, scope, reading }) => {
		if (state !== "on" || scope === null || !reading) return [];
		return (reading.shareWindows ?? []).flatMap(({ pool: poolId, window: localWindow, generation }) => {
			const pools = reading.pools.filter((pool) => pool.id === poolId);
			const pool = pools.length === 1 ? pools[0] : void 0;
			const window = snapshotWindow.safeParse(windowName(localWindow === "5h" ? "five_hour" : localWindow));
			if (!window.success || pool?.windows.filter((row) => row.window === localWindow).length !== 1) return [];
			return [{
				pool: createHash("sha256").update(generation).digest("hex"),
				window: window.data,
				label: `${provider} · ${pool.name} · ${localWindow}`.slice(0, 160).toWellFormed(),
				local: {
					provider,
					readerScope: scope,
					poolId,
					window: localWindow
				}
			}];
		});
	});
}
var SnapshotFeeds = class {
	#options;
	#tick;
	#due = /* @__PURE__ */ new Map();
	#running;
	#timer;
	#closed = false;
	#relationship;
	#withdrawal;
	#nextDecision = 0;
	#cursor = 0;
	constructor(options) {
		this.#options = options;
		this.#tick = options.tick ?? (() => performance.now());
	}
	start() {
		this.#timer ??= setInterval(() => {
			this.poll();
		}, TICK).unref();
		this.poll();
	}
	changed(feed) {
		const at = this.#tick();
		for (const due of this.#due.values()) if (!feed || due.feed === feed) due.at = Math.min(at, due.at);
		if (!feed) this.#nextDecision = 0;
	}
	poll() {
		if (this.#closed) return Promise.resolve();
		return this.#running ??= this.#step().catch(() => void 0).finally(() => {
			this.#running = void 0;
		});
	}
	close() {
		this.#closed = true;
		clearInterval(this.#timer);
		return this.#running;
	}
	async #step() {
		const { store, approvals, sender, inbox, readers, now } = this.#options;
		approvals.retireMissingQuota();
		const peer = store.read().peers.find((one) => one.role === "send" && !one.revoked);
		if (!peer) return;
		if (this.#relationship !== peer.relationship) {
			this.#relationship = peer.relationship;
			this.#cursor = this.#nextDecision = 0;
			this.#withdrawal = void 0;
			this.#due.clear();
		}
		const changes = approvals.changesFor(peer.key);
		const active = changes.flatMap((row) => {
			const scope = row.selection?.scope;
			return row.confirmed && scope ? [{
				id: row.offer.id,
				scope,
				target: row.offer.target
			}] : [];
		});
		const ids = new Set(active.map((row) => row.id));
		for (const id of this.#due.keys()) if (!ids.has(id)) this.#due.delete(id);
		const at = this.#tick();
		const next = active.map((row) => ({
			...row,
			due: this.#due.get(row.id)?.at ?? 0
		})).filter((row) => row.due <= at).sort((left, right) => left.due - right.due)[0];
		const withdrawal = changes.find((row) => row.withdrawal);
		if (withdrawal && this.#withdrawal !== withdrawal.offer.id) this.#nextDecision = 0;
		this.#withdrawal = withdrawal?.offer.id;
		if (at >= this.#nextDecision) {
			const decisions = changes.filter((row) => !row.retired);
			const batch = withdrawal ? [withdrawal] : [];
			for (let i = 0; i < Math.min(decisions.length, 2 - batch.length); i++) {
				const row = decisions[(this.#cursor + i) % decisions.length];
				if (row) batch.push(row);
			}
			this.#cursor += batch.filter((row) => !row.retired).length;
			const ready = await sender.syncWorkspaceDecisions(peer, batch.map((row) => ({
				offer: row.offer,
				confirmation: row.confirmed ? row.selection?.scope.generation ?? null : null,
				withdrawal: row.withdrawal?.token ?? null
			})), approvals);
			this.#nextDecision = this.#tick() + (!ready || batch.length === 0 ? REFRESH : next ? 2 * TICK : TICK);
			return;
		}
		if (!next || sender.workspaceCompatibility(peer.relationship) !== "ready") return;
		const { id, scope, target } = next;
		this.#due.set(id, {
			feed: scope.feed,
			at: at + REFRESH
		});
		switch (scope.feed) {
			case "plans":
				await sender.publishPlanSummary(scope);
				break;
			case "questions":
				await publishOpenQuestions(scope, {
					store,
					sender,
					inbox,
					authority: approvals,
					now
				});
				break;
			case "quota": if (target.feed === "quota") await publishQuotaWindow({
				peer: peer.key,
				authority: approvals,
				select: () => quotaWindows(readers).find((row) => row.pool === target.pool && row.window === target.window)?.local,
				readers,
				sender,
				now
			}, scope);
		}
	}
};

// server/machines/index.ts
const project = string().min(1).max(4096);
const revokeId = union([hashSchema, uuid()]);
const admin = discriminatedUnion("action", [
	strictObject({ action: literal("status") }),
	strictObject({
		action: literal("invite"),
		label: machineLabel
	}),
	strictObject({
		action: literal("pair"),
		code: string().regex(/^[\w-]{1,1024}$/),
		label: machineLabel
	}),
	strictObject({
		action: literal("offer"),
		receiver: hashSchema,
		project,
		fingerprint: hashSchema,
		consentVersion: literal(1)
	}),
	strictObject({
		action: literal("approve"),
		grant: uuid(),
		project,
		consentVersion: literal(1)
	}),
	strictObject({
		action: literal("revoke"),
		id: revokeId
	}),
	strictObject({
		action: literal("summary-enable"),
		grant: uuid(),
		consentVersion: literal(1)
	}),
	strictObject({
		action: literal("summary-revoke"),
		grant: uuid()
	})
]);
const sharingStatus = strictObject({
	identity: hashSchema.nullable(),
	label: machineLabel.nullable(),
	peers: array(strictObject({
		id: hashSchema,
		label: machineLabel,
		role: _enum(["send", "receive"]),
		origin: machineOrigin,
		revoked: boolean(),
		notify: boolean(),
		contact: number().nullable().optional(),
		problem: string().optional(),
		grants: array(strictObject({
			id: uuid(),
			sender: selection,
			receiver: selection.nullable(),
			revoked: boolean(),
			notify: boolean(),
			status: string().optional(),
			summaryConsent: boolean().optional(),
			summaryStatus: string().optional()
		}))
	}))
});
const adminResult = discriminatedUnion("kind", [
	strictObject({ kind: literal("ok") }),
	strictObject({
		kind: literal("status"),
		state: sharingStatus
	}),
	strictObject({
		kind: literal("invitation"),
		code: string(),
		identity: hashSchema
	}),
	strictObject({
		kind: literal("offer"),
		grant: uuid()
	}),
	strictObject({
		kind: literal("error"),
		message: string()
	})
]);
function openMachines(context, address) {
	const { now, identity, stop, data } = context;
	const store = new MachineStore(data.home);
	if (data.isDemo) {
		const receiver = new Receiver(store, identity, Date.now);
		const sender = new Sender(store, identity, () => Promise.reject(/* @__PURE__ */ new Error("Demo networking is disabled.")), Date.now);
		return {
			localRoutes: ownerRoutes({
				store,
				receiver,
				sender,
				identity: peerId(identity.publicKey),
				online: () => "https://demo.example.ts.net:8443",
				now: Date.now,
				demo: true
			}),
			senderRoutes: []
		};
	}
	const receiver = new Receiver(store, identity, now);
	const readers = new ReaderStore(data.database);
	const approvals = new SnapshotApprovals(store, "send", {
		now,
		compatibility: (peer) => sender.workspaceCompatibility(peer.relationship),
		capacity: (id) => sender.workspaceAtCapacity(id),
		quotaChoices: () => quotaWindows(readers).map(({ pool, window, label }) => ({
			pool,
			window,
			label
		}))
	});
	const sender = new Sender(store, identity, context.transport ?? contact, now, void 0, data.activityReport, (id) => readSummary(data.home, id, now), approvals);
	const feeds = new SnapshotFeeds({
		store,
		approvals,
		sender,
		readers,
		inbox: new Inbox(data.database, now),
		now
	});
	const history = data.history && new HistoryFeed(sender, data.history);
	const unwatchInbox = data.database.watch("inbox", () => {
		feeds.changed("questions");
	});
	const unwatchQuota = data.database.watch("quota", () => {
		try {
			approvals.retireMissingQuota();
		} catch {}
		feeds.changed("quota");
	});
	data.followMachines?.({
		receiver,
		sender
	});
	sender.start();
	feeds.start();
	history?.start();
	const refresh = setInterval(() => {
		try {
			receiver.refresh();
		} catch {}
	}, 15e3).unref();
	stop.add("streams", () => {
		clearInterval(refresh);
		unwatchInbox();
		unwatchQuota();
		return Promise.allSettled([
			history?.close(),
			feeds.close(),
			sender.close()
		]);
	});
	function verifiedAddress() {
		const result = machineOrigin.safeParse(address());
		return result.success ? result.data : null;
	}
	function online() {
		const verified = verifiedAddress();
		if (verified === null) throw new Error("Turn on verified, owner-only phone access before using this PC as a machine receiver.");
		return verified;
	}
	const senderRoutes = machineSenderRoutes(receiver, online);
	const localRoutes = [routeWithoutSession({
		method: "POST",
		path: "/api/command/machines",
		access: "command",
		body: admin,
		async handle({ body }) {
			try {
				switch (body.action) {
					case "invite":
						if (sender.pairing) throw new Error("A machine pairing is already in progress.");
						return {
							kind: "invitation",
							code: receiver.invite(online(), body.label),
							identity: peerId(identity.publicKey)
						};
					case "pair":
						if (receiver.invitation()) throw new Error("Cancel the receiver code on this PC before pairing as a sender.");
						await sender.pair(body.code, body.label);
						break;
					case "offer": return {
						kind: "offer",
						grant: sender.offer(body.receiver, body.project, body.fingerprint)
					};
					case "approve":
						receiver.approve(body.grant, body.project);
						break;
					case "revoke":
						sender.revoke(body.id);
						receiver.refresh();
						history?.changed();
						break;
					case "summary-enable":
						sender.summaryConsent(body.grant, true);
						break;
					case "summary-revoke":
						sender.summaryConsent(body.grant, false);
						break;
					case "status": {
						receiver.refresh();
						const status = store.status();
						const saved = store.read();
						const peers = status.peers.map((peer) => {
							const key = saved.peers.find((one) => peerId(one.key) === peer.id)?.key;
							const outbound = sender.contact(peer.id);
							return {
								...peer,
								contact: peer.role === "send" ? outbound?.at ?? null : key ? receiver.seen(key) : null,
								problem: outbound?.status === "pairing required" ? "Pinned identity could not be verified. Check the receiver and pair again if its identity changed." : outbound?.status === "offline" ? "Receiver offline" : void 0,
								grants: peer.grants.map((grant) => {
									const contact = sender.contact(grant.id);
									const status = contact?.status === "consent-required" ? "renew project approval" : receiver.needsUpdate(grant.id) || contact?.status === "update-required" ? "update required" : receiver.paused(grant.id) || contact?.status === "project-unavailable" ? "project unavailable" : void 0;
									return {
										...grant,
										status,
										summaryStatus: sender.summaryStatus(grant.id) ?? grant.summaryStatus
									};
								})
							};
						});
						return {
							kind: "status",
							state: {
								...status,
								identity: peerId(identity.publicKey),
								peers
							}
						};
					}
				}
				return { kind: "ok" };
			} catch (error) {
				return {
					kind: "error",
					message: error instanceof Error && !(error instanceof ZodError) ? error.message : "Machine sharing refused the requested change."
				};
			}
		}
	})];
	localRoutes.push(...ownerRoutes({
		store,
		receiver,
		sender,
		identity: peerId(identity.publicKey),
		online: verifiedAddress,
		now,
		demo: false,
		approvals,
		snapshotChanged: () => {
			feeds.changed();
			history?.changed();
		}
	}));
	return {
		localRoutes,
		senderRoutes,
		receiver,
		sender
	};
}
function machineSenderRoutes(receiver, online, changed, workspace = false) {
	async function authenticated(execute, after) {
		try {
			return await execute(online());
		} catch {
			throw new Problem(403, "machine-refused", "This machine request could not be authenticated or its scope was refused.");
		} finally {
			after?.();
		}
	}
	return [
		routeWithoutSession({
			method: "POST",
			path: paths.hello,
			audience: "machine-sender",
			access: "machine-proof",
			body: opening,
			handle: ({ body }) => authenticated((origin) => receiver.start(origin, body))
		}),
		routeWithoutSession({
			method: "POST",
			path: paths.exchange,
			audience: "machine-sender",
			access: "machine-proof",
			body: envelope,
			handle: ({ body }) => authenticated((origin) => receiver.exchange(origin, body), changed)
		}),
		routeWithoutSession({
			method: "POST",
			path: paths.summaryHello,
			audience: "machine-sender",
			access: "machine-proof",
			body: opening,
			handle: ({ body }) => authenticated((origin) => receiver.start(origin, body, true))
		}),
		routeWithoutSession({
			method: "POST",
			path: paths.summaryExchange,
			audience: "machine-sender",
			access: "machine-proof",
			body: envelope,
			handle: ({ body }) => authenticated((origin) => receiver.exchange(origin, body, true), changed)
		}),
		...workspace ? [routeWithoutSession({
			method: "POST",
			path: paths.workspaceHello,
			audience: "machine-sender",
			access: "machine-proof",
			body: opening,
			handle: ({ body }) => authenticated((origin) => receiver.start(origin, body, "workspace"))
		}), routeWithoutSession({
			method: "POST",
			path: paths.workspaceExchange,
			audience: "machine-sender",
			access: "machine-proof",
			body: envelope,
			handle: ({ body }) => authenticated((origin) => receiver.exchange(origin, body, "workspace"), changed)
		})] : []
	];
}

// server/devices/pairing.ts
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LIFE = 12e4;
const IDLE = 2592e6;
const record = object({
	id: hashSchema,
	name: lineSchema(60),
	paired: int(),
	seen: int()
});
const digest$1 = (value) => createHash("sha256").update(value).digest();
var Pairing = class {
	#database;
	#now;
	#changed;
	#active = /* @__PURE__ */ new Map();
	#state = { kind: "idle" };
	#revision = 0;
	#codePlace;
	#tries = 0;
	#timer;
	constructor(database, now, changed, codePlace = "your PC") {
		this.#database = database;
		this.#now = now;
		this.#changed = changed;
		this.#codePlace = codePlace;
	}
	get state() {
		if (this.#state.kind === "active" && Date.parse(this.#state.expires) <= this.#now()) this.#set({ kind: "expired" });
		return this.#state;
	}
	get revision() {
		return this.#revision;
	}
	issue() {
		const code = Array.from(randomBytes(6), (byte) => ALPHABET.charAt(byte % 32)).join("");
		this.#tries = 0;
		this.#set({
			kind: "active",
			code,
			expires: new Date(this.#now() + LIFE).toISOString()
		});
		this.#timer = setTimeout(() => {
			this.#set({ kind: "expired" });
		}, LIFE).unref();
		return code;
	}
	cancel() {
		this.#set({ kind: "idle" });
	}
	#set(state) {
		this.#revision += 1;
		clearTimeout(this.#timer);
		this.#state = state;
		this.#changed();
	}
	pair(code, name) {
		const state = this.state;
		if (state.kind !== "active") throw new Problem(404, "not-found", "This server has nothing at that address.");
		if (!timingSafeEqual(digest$1(state.code), digest$1(code))) {
			if (++this.#tries >= 5) this.#set({ kind: "cancelled" });
			throw new Problem(403, "wrong-code", `That code did not match. Check the code on ${this.#codePlace}.`);
		}
		const token = randomText();
		const now = this.#now();
		this.#state = {
			kind: "paired",
			name
		};
		this.#revision += 1;
		clearTimeout(this.#timer);
		this.#database.write("devices", (sql) => sql.prepare("INSERT INTO phones VALUES (?,?,?,?,?)").run(randomBytes(32).toString("hex"), digest$1(token).toString("hex"), name, now, now));
		this.#changed();
		return token;
	}
	list() {
		return this.#database.read((sql) => record.array().parse(sql.prepare("SELECT id,name,paired,seen FROM phones WHERE seen > ? ORDER BY paired DESC").all(this.#now() - IDLE))).map(({ id, name, paired, seen }) => ({
			id,
			name,
			kind: "phone",
			pairedAt: new Date(paired).toISOString(),
			seenAt: new Date(seen).toISOString()
		}));
	}
	remove(id) {
		this.#database.write("devices", (sql) => sql.prepare("DELETE FROM phones WHERE id = ?").run(id));
		this.#end(id);
		if (this.#state.kind === "paired") this.cancel();
	}
	disconnect() {
		for (const id of this.#active.keys()) this.#end(id);
		this.cancel();
	}
	#end(id) {
		const item = this.#active.get(id);
		this.#active.delete(id);
		if (item !== void 0) for (const end of item.listeners) end();
	}
	find(token) {
		const hash = digest$1(token).toString("hex");
		const now = this.#now();
		const found = this.#database.read((sql) => record.optional().parse(sql.prepare("SELECT id,name,paired,seen FROM phones WHERE digest = ?").get(hash)));
		if (found === void 0) return SIGNED_OUT;
		const { id, name, seen } = found;
		if (seen <= now - IDLE) {
			this.remove(id);
			return SIGNED_OUT;
		}
		if (seen !== now && !this.#touch(id, now)) return SIGNED_OUT;
		const active = this.#active.get(id) ?? {
			listeners: /* @__PURE__ */ new Set(),
			minute: 0,
			writes: 0
		};
		this.#active.set(id, active);
		return {
			device: name,
			deviceId: id,
			audience: "phone",
			isOpen: () => this.#active.get(id) === active && this.#touch(id, this.#now()),
			onEnd: (end) => {
				active.listeners.add(end);
				return () => {
					active.listeners.delete(end);
				};
			},
			signOut: () => {
				this.remove(id);
			},
			mayWrite: () => {
				const minute = Math.floor(this.#now() / 6e4);
				if (minute !== active.minute) Object.assign(active, {
					minute,
					writes: 0
				});
				return ++active.writes <= 120;
			}
		};
	}
	#touch(id, now) {
		return this.#database.write("devices", (sql) => sql.prepare("UPDATE phones SET seen = ? WHERE id = ? AND seen > ?").run(now, id, now - IDLE).changes === 1);
	}
};

// server/devices/tailscale.ts
const PORT = "8443";
const HTTPS = "--https=8443";
const MISSING = "Install Tailscale, then try again.";
const DENIED = "Tailscale denied the request. Check your permissions and try again.";
const INVALID = "Could not read Tailscale status. Check Tailscale and try again.";
const LATE = "Tailscale did not answer in time. Check the connection and try again.";
var Refused = class extends Error {};
function localNetwork(home, demo) {
	return {
		probe,
		originOf: (dns) => `https://${dns}:${PORT}`,
		program: async (args, signal) => {
			if (demo || home !== userInfo().homedir) throw new Refused("Phone access needs your own home folder outside the demo.");
			const found = findProgram("tailscale", process.env["PATH"]);
			if ("problem" in found) throw new Refused(MISSING);
			const folder = openPrivateFolder(home, { create: true }).emptyFolder();
			const env = {
				HOME: home,
				USERPROFILE: home
			};
			const result = await runProgram({
				command: [...found.command, ...args],
				folder,
				env,
				signal
			});
			if (result.ended === "not-started") throw new Refused(MISSING);
			if (result.ended === "cut-off") throw new Refused(LATE);
			if (result.code !== 0) throw new Refused(DENIED);
			return result.output;
		}
	};
}
function change(port, on) {
	return [
		"serve",
		"--bg",
		HTTPS,
		`http://127.0.0.1:${String(port)}`,
		...on ? [] : ["off"]
	];
}
async function call(network, args, signal) {
	try {
		const result = await network.program(args, signal);
		signal.throwIfAborted();
		return result;
	} catch (error) {
		if (signal.aborted) throw new Refused(LATE);
		if (error instanceof Refused) throw error;
		throw new Refused(args[0] === "status" ? MISSING : DENIED);
	}
}
const dnsName = string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net$/);
const machine = object({
	dns: dnsName,
	owner: string().min(1).max(256).regex(/^[^\s,]+$/)
});
const status = object({
	Self: object({
		DNSName: string(),
		UserID: int(),
		KeyExpiry: unknown().optional(),
		Expired: unknown().optional(),
		Tags: array(string()).nullish()
	}),
	User: record$2(string(), object({ LoginName: string() })).nullish(),
	CertDomains: array(string()).nullish()
});
const config = strictObject({
	Services: record$2(string(), unknown()).optional(),
	TCP: record$2(string(), looseObject({ HTTPS: boolean().optional() })).optional(),
	Web: record$2(string(), looseObject({ Handlers: record$2(string(), looseObject({ Proxy: string().optional() })) })).optional(),
	AllowFunnel: record$2(string(), boolean()).optional(),
	Foreground: record$2(string(), unknown()).optional()
});
function json(text) {
	try {
		return JSON.parse(text);
	} catch {
		throw new Refused(INVALID);
	}
}
async function inspect(network, signal, receiver) {
	const raw = json(await call(network, ["status", "--json"], signal));
	if (object({ BackendState: string() }).parse(raw).BackendState !== "Running") throw new Refused(receiver ? "Sign in to Tailscale on the receiver." : "Sign in to Tailscale on this PC.");
	const { Self, User, CertDomains } = status.parse(raw);
	const owner = User?.[String(Self.UserID)]?.LoginName;
	if (Self.Tags?.length || !owner || Self.UserID === 0) throw new Refused(receiver ? "The receiver is tagged or has no owner. Use an untagged host with your own Tailscale login." : "This PC is tagged or has no owner. Use a PC with your own Tailscale login.");
	const dns = Self.DNSName.replace(/\.$/, "");
	if (!dnsName.safeParse(dns).success || !CertDomains?.includes(dns)) throw new Refused(receiver ? "Enable HTTPS names in Tailscale for the receiver." : "Enable HTTPS names in Tailscale for this PC.");
	const account = machine.parse({
		dns,
		owner
	});
	const keyExpiry = receiver ? datetime({ offset: true }).nullish().parse(Self.KeyExpiry) ?? null : null;
	const keyExpired = receiver && (Self.Expired === true || keyExpiry !== null && Date.parse(keyExpiry) <= Date.now());
	const settings = json(await call(network, [
		"serve",
		"status",
		"--json"
	], signal));
	const parsed = config.parse(settings);
	if (receiver) {
		checkReceiverConfig(parsed, receiver);
		for (const nested of Object.values(parsed.Foreground ?? {})) checkReceiverConfig(config.parse(nested), receiver, true);
	}
	for (const nested of Object.values(parsed.Foreground ?? {})) {
		const foreground = config.parse(nested);
		if (foreground.Foreground || foreground.TCP?.[PORT] || Object.keys(foreground.Web ?? {}).some((name) => name.endsWith(":8443")) || Object.entries(foreground.AllowFunnel ?? {}).some(([name, allowed]) => allowed && name.endsWith(":8443"))) throw new Refused("Another Serve or Funnel command is using the HTTPS port.");
	}
	const key = `${dns}:${PORT}`;
	const onPort = (name) => name.endsWith(":8443");
	if (Object.entries(parsed.AllowFunnel ?? {}).some(([name, allowed]) => onPort(name) && allowed)) throw new Refused("Funnel is on for this port. Disable public access in Tailscale.");
	const web = Object.keys(parsed.Web ?? {}).filter(onPort);
	const handlers = parsed.Web?.[key]?.Handlers;
	const tcp = parsed.TCP?.[PORT];
	const occupied = tcp !== void 0 || web.length > 0;
	const proxies = web.flatMap((name) => Object.values(parsed.Web?.[name]?.Handlers ?? {}).map((handler) => handler.Proxy));
	const root = handlers?.["/"];
	const exact = tcp?.HTTPS && Object.keys(tcp).length === 1 && web.length === 1 && Object.keys(parsed.Web?.[key] ?? {}).length === 1 && handlers && Object.keys(handlers).length === 1 && root && Object.keys(root).length === 1;
	return {
		...account,
		occupied,
		proxies,
		target: exact ? root.Proxy : void 0,
		keyExpiry,
		keyExpired
	};
}
function checkReceiverConfig(settings, { adminPort, devicePort }, foreground = false) {
	if (Object.values(settings.AllowFunnel ?? {}).some(Boolean) || Object.keys(settings.Services ?? {}).length > 0) throw new Refused("Cannot verify private receiver access while Funnel or Tailscale Services are configured.");
	const reserved = [adminPort, devicePort];
	if (Object.values(settings.TCP ?? {}).some((handler) => {
		const forward = handler["TCPForward"];
		const port = typeof forward === "string" ? /:(\d+)$/.exec(forward)?.[1] : void 0;
		return reserved.includes(Number(port));
	})) throw new Refused("Another Serve rule forwards to a receiver port.");
	for (const [name, entry] of Object.entries(settings.Web ?? {})) for (const handler of Object.values(entry.Handlers)) {
		if (!handler.Proxy) continue;
		const target = new URL(handler.Proxy.replace(/^https\+insecure:/, "https:"));
		const port = target.port ? Number(target.port) : target.protocol === "http:" ? 80 : 443;
		if (port === adminPort || port === devicePort && (foreground || !name.endsWith(":8443"))) throw new Refused("Another Serve rule forwards to a receiver port.");
	}
}
function reason(error) {
	return error instanceof Refused ? error.message : INVALID;
}
function probe(origin, marker, signal) {
	return new Promise((resolve, reject) => {
		const call = request$2(new URL("/api/proof", origin), {
			method: "POST",
			signal,
			agent: false,
			headers: {
				origin,
				"content-type": "application/json",
				"x-upshot-check": marker
			}
		}, (response) => {
			let text = "";
			response.on("data", (part) => {
				text += part.toString();
				if (text.length > 4096) response.destroy(/* @__PURE__ */ new Error("Oversized proof."));
			});
			response.once("error", reject);
			response.once("end", () => {
				try {
					resolve(response.statusCode === 200 ? JSON.parse(text) : null);
				} catch {
					resolve(null);
				}
			});
		});
		call.once("error", reject);
		call.end(JSON.stringify({ challenge: marker }));
	});
}
var PathCheck = class {
	#marker;
	#arrived;
	observe = (marker, host, login) => {
		if (marker && marker === this.#marker) this.#arrived = {
			host: host ?? "(none)",
			login: login ?? "(none)"
		};
	};
	async check(send, origin, owner, identity, run, signal) {
		const marker = randomText();
		this.#marker = marker;
		const response = await send(origin, marker, signal).catch(() => null);
		const arrived = this.#arrived;
		this.#arrived = void 0;
		this.#marker = void 0;
		const host = new URL(origin).host;
		if (arrived?.host !== host || arrived.login !== owner) return `Expected host ${host} and login ${owner}. Received ${arrived ? `host ${arrived.host} and login ${arrived.login}` : "no request"}.`;
		const proof = proofSchema.safeParse(response).data;
		return proof?.run === run && identity.proves(origin, run, marker, proof.signature) ? null : "Expected this dashboard’s proof. Serve returned a missing or invalid proof.";
	}
};

// server/devices/access.ts
const FIRST_PORT = 3e4;
const saved$1 = machine.extend({ port: int().min(FIRST_PORT).max(32767) }).extend({
	enabled: boolean(),
	collision: boolean().optional()
}).or(literal("blocked"));
const targetOf$1 = (rule) => `http://${HOST}:${String(rule.port)}`;
const COLLISION = "Another program holds the device port. Phone access was turned off and all pairings were removed. Turn it on again to choose a new port.";
const AGAIN = "The settings changed. Review the change again.";
const BUSY = "A phone access check is in progress. Try again in a moment.";
const OCCUPIED = "The HTTPS port is already in use or its settings changed. Check Tailscale Serve.";
const DELAYS = [5e3, 15e3];
var Access = class {
	paired;
	#context;
	#network;
	#path = new PathCheck();
	#saved = null;
	#preview = null;
	#problem = null;
	#listener = null;
	#online = false;
	#retry = 0;
	#timer;
	#checking;
	constructor(context) {
		const { data, stop, now } = context;
		this.#context = context;
		this.#network = context.network ?? localNetwork(data.home, data.isDemo);
		this.paired = new Pairing(data.database, now, () => {
			this.#publish();
		});
		const row = data.database.read((sql) => sql.prepare("SELECT settings FROM phone_access").get());
		if (row) try {
			this.#saved = saved$1.parse(JSON.parse(string().parse(row["settings"])));
		} catch {
			this.#problem = "Could not read phone access settings. Check Tailscale Serve before turning access on.";
		}
		const leave = data.database.watch("devices", () => {
			this.#publish();
		});
		stop.add("streams", () => {
			clearTimeout(this.#timer);
			this.#checking?.abort();
			leave();
			return this.#close();
		});
		this.#publish();
		if (this.#rule) queueMicrotask(() => {
			this.act("status");
		});
	}
	get #rule() {
		return this.#saved === "blocked" ? null : this.#saved;
	}
	get status() {
		const pending = this.#preview;
		const rule = this.#rule;
		let problem = this.#problem;
		if (rule && !rule.enabled) {
			problem = "Phone access is off. The Serve rule may remain. Check port 8443 in Tailscale. Upshot will retry. " + (problem ?? "");
			if (rule.collision) problem = COLLISION + " " + problem;
		} else if (this.#saved === "blocked" && !pending) problem ??= COLLISION;
		return {
			enabled: rule?.enabled ?? false,
			online: this.#online,
			problem,
			address: this.#online && rule ? this.#network.originOf(rule.dns) : null,
			change: pending ? ["tailscale", ...change(pending.port, pending.action === "on")].join(" ") : null
		};
	}
	#publish() {
		const { data, stop } = this.#context;
		if (stop.stopping) return;
		data.sections.set({
			name: "devices",
			data: {
				devices: this.paired.list(),
				phone: this.status,
				pairing: this.paired.state
			}
		});
	}
	#save(value) {
		this.#context.data.database.write("devices", (sql) => {
			if (value && value !== "blocked" && value.collision) sql.exec("DELETE FROM phones");
			if (value) sql.prepare("INSERT OR REPLACE INTO phone_access VALUES (1, ?)").run(JSON.stringify(value));
			else sql.exec("DELETE FROM phone_access");
		});
		this.#saved = value;
	}
	async #close() {
		this.#online = false;
		this.paired.disconnect();
		const listener = this.#listener;
		this.#listener = null;
		if (listener) {
			const closing = listener.close();
			listener.server.closeAllConnections();
			await closing;
		}
	}
	async act(action, confirm) {
		if (this.#checking || this.#context.stop.stopping) return {
			...this.status,
			problem: BUSY
		};
		if (action === "cancel") {
			this.#preview = null;
			this.#publish();
			return this.status;
		}
		if (action === "off" && confirm === void 0 && this.#rule?.enabled) {
			this.#preview = {
				...this.#rule,
				action
			};
			this.#publish();
			return {
				...this.status,
				problem: null
			};
		}
		clearTimeout(this.#timer);
		this.#checking = new AbortController();
		const controller = this.#checking;
		const { signal } = controller;
		const deadline = setTimeout(() => {
			controller.abort();
		}, 8e3);
		const expired = () => {
			this.#close();
		};
		signal.addEventListener("abort", expired, { once: true });
		try {
			this.#problem = null;
			await this.#perform(action, confirm, signal);
			signal.throwIfAborted();
			this.#retry = 0;
		} catch (error) {
			this.#problem = reason(error);
			if (action !== "status" || this.#preview?.action !== "off" || !this.#rule?.enabled) this.#preview = null;
			await this.#close();
		} finally {
			clearTimeout(deadline);
			signal.removeEventListener("abort", expired);
			this.#checking = void 0;
			if (this.#rule && !this.#stopping()) {
				const delay = this.#online ? 6e4 : DELAYS[this.#retry++] ?? 6e4;
				this.#timer = setTimeout(() => {
					this.act("status");
				}, delay).unref();
			}
			this.#publish();
		}
		return this.status;
	}
	#stopping() {
		return this.#context.stop.stopping;
	}
	async #perform(action, confirm, signal) {
		const previous = this.#rule;
		if (action === "off" && previous?.enabled) {
			if (this.#preview?.action !== action || previous.port !== confirm || this.#preview.port !== confirm) throw new Refused(AGAIN);
			this.#preview = null;
			this.#save({
				...previous,
				enabled: false
			});
			await this.#close();
		}
		const pending = this.#rule;
		if (pending && !pending.enabled) await this.#cleanup(pending, signal);
		if (action === "off") {
			this.#preview = null;
			return;
		}
		if (action === "status" && !this.#rule) return;
		const check = await inspect(this.#network, signal);
		const { dns, owner } = check;
		const current = this.#rule;
		if (current) {
			if (action === "on") this.#preview = null;
			if (current.dns !== dns || current.owner !== owner) throw new Refused("The Tailscale name or login changed. Turn phone access off and review your Serve settings.");
			if (check.target !== targetOf$1(current)) throw new Refused(OCCUPIED);
			await this.#open(current, signal);
		} else {
			if (check.occupied) throw new Refused(OCCUPIED);
			if (confirm === void 0) {
				this.#preview = {
					dns,
					owner,
					action: "on",
					port: randomInt(FIRST_PORT, 32768)
				};
				return;
			}
			const preview = this.#preview;
			this.#preview = null;
			if (preview?.action !== "on" || preview.port !== confirm || preview.dns !== dns || preview.owner !== owner) throw new Refused(AGAIN);
			const rule = {
				dns,
				owner,
				port: confirm
			};
			await this.#open(rule, signal);
			this.#save({
				...rule,
				enabled: false
			});
			await call(this.#network, change(confirm, true), signal);
			const after = await inspect(this.#network, signal);
			if (after.dns !== dns || after.owner !== owner || after.target !== targetOf$1(rule)) {
				if (!after.proxies.includes(targetOf$1(rule))) this.#save(null);
				throw new Refused(OCCUPIED);
			}
			this.#save({
				...rule,
				enabled: true
			});
		}
		const { identity, run } = this.#context;
		const problem = await this.#path.check(this.#network.probe, this.#network.originOf(dns), owner, identity, run, signal);
		if (problem) throw new Refused(problem);
		signal.throwIfAborted();
		this.#online = true;
	}
	async #cleanup(rule, signal) {
		const check = await inspect(this.#network, signal);
		const target = targetOf$1(rule);
		if (check.proxies.includes(target)) {
			if (check.dns !== rule.dns) throw new Refused("Serve cannot remove a rule under the old name. Review that rule in Tailscale.");
			if (check.owner !== rule.owner) throw new Refused("The login changed. Sign in as the original owner or review the rule in Tailscale.");
			if (check.target !== target) throw new Refused(OCCUPIED);
			await call(this.#network, change(rule.port, false), signal);
			if ((await inspect(this.#network, signal)).proxies.includes(target)) throw new Refused("Serve still forwards to the device port.");
		}
		this.#save(this.#rule?.collision ? "blocked" : null);
	}
	async #open(settings, signal) {
		if (this.#listener) return;
		const { owner, dns, port } = settings;
		const listener = this.#context.listen({
			owner,
			origin: this.#network.originOf(dns),
			paired: this.paired,
			ready: () => this.#online && this.#listener === listener,
			observe: this.#path.observe
		});
		this.#listener = listener;
		try {
			await listenOnFreePort((candidate) => listener.listen({
				host: HOST,
				port: candidate
			}), port, () => {
				throw new Refused("Another program holds the device port. Try again to choose a new one.");
			});
		} catch (error) {
			if (this.#rule && error instanceof Refused) {
				this.#save({
					...settings,
					enabled: false,
					collision: true
				});
				await this.#close();
				await this.#cleanup(settings, signal);
				throw new Refused(COLLISION);
			}
			throw error;
		}
	}
};

// server/devices/index.ts
const request = strictObject({
	action: _enum([
		"on",
		"off",
		"status",
		"cancel"
	]),
	confirm: int().optional()
});
function openDevices(context) {
	const access = new Access(context);
	const act = ({ body }) => access.act(body.action, body.confirm);
	return {
		address: () => access.status.address,
		routes: [
			routeWithoutSession({
				method: "POST",
				path: "/api/command/phone",
				access: "command",
				body: request,
				handle: act
			}),
			route({
				method: "POST",
				path: "/api/devices/access",
				body: request,
				handle: act
			}),
			route({
				method: "POST",
				path: "/api/devices/code",
				body: emptyBody,
				handle: () => {
					if (!access.status.online) throw new Problem(409, "access-off", "Turn phone access on before pairing.");
					access.paired.issue();
					return {};
				}
			}),
			route({
				method: "POST",
				path: "/api/devices/cancel",
				body: emptyBody,
				handle: () => {
					access.paired.cancel();
					return {};
				}
			}),
			route({
				method: "POST",
				path: "/api/devices/remove",
				body: strictObject({ id: hashSchema }),
				handle: ({ body }) => {
					access.paired.remove(body.id);
					return {};
				}
			})
		]
	};
}

// server/login/entry.ts
var LoginRefused = class extends Error {};
function joined(failures) {
	return failures.every((failure) => failure instanceof LoginRefused) ? new LoginRefused(messagesOf(failures)) : new Error(messagesOf(failures));
}
const noLoginEntry = {
	unavailable: "unsupported",
	look: () => Promise.resolve("off"),
	findProgram: () => Promise.reject(/* @__PURE__ */ new Error("Starting at login is not supported yet on this system.")),
	add: () => Promise.reject(/* @__PURE__ */ new Error("Starting at login is not supported yet on this system.")),
	remove: () => Promise.resolve()
};

// server/login/windows.ts
const NAME = "Upshot dashboard";
const EXPLORER = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
const RUN = `${EXPLORER}\\Run`;
const APPROVED = `${EXPLORER}\\Explorer\\StartupApproved\\Run`;
const LONGEST_LINE = 260;
const FULL_PATH = /^(?:[a-z]:[\\/]|\\\\)/i;
const REAL_TOOLS = {
	registry: runRegistryTool,
	python: runPython,
	startMenu
};
function windowsLoginEntry(folder, home, accountHome = userInfo().homedir, tools = REAL_TOOLS) {
	const registry = (...args) => tools.registry(args, folder.emptyFolder());
	const shortcut = () => join(tools.startMenu(), `${NAME}.lnk`);
	const has = async (key) => {
		const { code } = await registry("query", key, "/v", NAME);
		if (code === null) throw new LoginRefused("Windows did not say whether the dashboard starts at login. Try again.");
		return code === 0;
	};
	const removeValue = async (key, refusal) => {
		if (await has(key) && (await registry("delete", key, "/v", NAME, "/f")).code !== 0) throw new LoginRefused(refusal);
	};
	const removeSwitch = () => removeValue(APPROVED, "Windows did not clear its own switch for the dashboard's login entry.");
	const removeShortcut = () => {
		const file = shortcut();
		try {
			removeFile(file);
		} catch {
			throw new LoginRefused(`Windows did not delete "${NAME}" from your Start menu. Delete it there.`);
		}
	};
	const removeEach = () => tryEach(() => removeValue(RUN, "Windows did not remove the dashboard's login entry. Turn it off under Settings > Apps > Startup."), removeSwitch, removeShortcut);
	return {
		unavailable: isSameFolder(home, accountHome) ? null : "other-home",
		async look() {
			if (!await has(RUN)) return "off";
			const { printed } = await registry("query", APPROVED, "/v", NAME);
			const [, first = "00"] = /REG_BINARY\s+([0-9A-Fa-f]{2})/.exec(printed) ?? [];
			return Number.parseInt(first, 16) % 2 === 1 ? "blocked" : "on";
		},
		async findProgram() {
			for (const program of pythonPrograms(process.env["PATH"] ?? "")) {
				const { code } = await tools.python(program, ["-c", "import sys; sys.exit(sys.version_info < (3, 12))"], folder.emptyFolder());
				if (code === 0) return program;
			}
			throw new LoginRefused("Starting at login needs Python 3.12 or later, with its pythonw.exe, on your search path. Nothing was changed.");
		},
		async add(program, script) {
			const line = `"${program}" -I "${script}"`;
			if (line.length > LONGEST_LINE) throw new LoginRefused("The path to your home folder or to Python is too long for a Windows login entry.");
			const [failure] = await tryEach(async () => {
				if ((await tools.python(program, [
					script,
					"--shortcut",
					shortcut(),
					"Opens the Upshot dashboard in your browser"
				], folder.emptyFolder())).code !== 0) throw new LoginRefused("Windows did not accept the Start menu entry.");
				await removeSwitch();
				if ((await registry("add", RUN, "/v", NAME, "/t", "REG_SZ", "/d", line, "/f")).code !== 0) throw new LoginRefused("Windows did not accept the login entry.");
			});
			if (failure !== void 0) throw joined([failure, ...await removeEach()]);
		},
		async remove() {
			const failures = await removeEach();
			if (failures.length > 0) throw joined(failures);
		}
	};
}
function startMenu() {
	const roaming = process.env["APPDATA"];
	if (roaming === void 0) throw new LoginRefused("Windows does not say where your Start menu is (APPDATA is not set).");
	return join(roaming, "Microsoft", "Windows", "Start Menu", "Programs");
}
function isSameFolder(one, other) {
	try {
		return fs.realpathSync.native(one).toLowerCase() === fs.realpathSync.native(other).toLowerCase();
	} catch {
		return false;
	}
}
function pythonPrograms(path) {
	return (path.match(/(?:"[^"]*"?|[^;"])+/g) ?? []).map((folder) => folder.replaceAll("\"", "")).filter((folder) => FULL_PATH.test(folder) && !fs.existsSync(join(dirname(folder), "pyvenv.cfg"))).map((folder) => join(folder, "pythonw.exe")).filter((program) => fs.lstatSync(program, { throwIfNoEntry: false }) !== void 0);
}

// server/login/index.ts
function loginEntry(folder, home) {
	return process.platform === "win32" ? windowsLoginEntry(folder, home) : noLoginEntry;
}
async function turnOn(folder, entry, built, force) {
	if (entry.unavailable !== null) throw new Error(describeUnavailable(entry.unavailable));
	const wasInstalled = readState(folder).current !== null;
	const program = await entry.findProgram();
	const install = () => installBuild(folder, built, force, {
		node: fs.realpathSync.native(process.execPath),
		python: program
	});
	const verdict = await install();
	if (verdict === "failed") return verdict;
	const [failure] = await tryEach(() => entry.add(program, folder.file("login.pyw")));
	if (failure !== void 0) throw joined([failure, ...wasInstalled ? [] : await tryEach(() => removeInstalled(folder))]);
	if ((await changeState(folder, (state) => state)).current === null) await install();
	return verdict;
}
function describeUnavailable(reason) {
	return reason === "unsupported" ? "Starting at login is not supported yet on this system. You can still run the dashboard by hand: upshot dashboard" : "Starting at login belongs to your Windows account, and this command runs with another home folder.";
}
async function readStartup(folder, entry, restarts) {
	const state = folder === null ? null : readState(folder);
	const { current, lastCrash, ended } = state ?? {
		current: null,
		lastCrash: null,
		ended: null
	};
	const found = entry.unavailable === null ? await entry.look() : "off";
	const problem = folder === null || state === null || found === "off" ? null : problemOf(folder, state);
	const time = (at) => new Date(at).toISOString();
	return {
		unavailable: entry.unavailable,
		login: found === "on" && problem !== null ? "broken" : found,
		problem,
		installed: current === null ? null : buildOf(current),
		restarts,
		lastCrash: lastCrash === null ? null : {
			at: time(lastCrash.at),
			build: lastCrash.build,
			reason: lastCrash.reason
		},
		failedBuilds: state?.failed.map(({ build }) => build) ?? [],
		ended: ended === null ? null : {
			at: time(ended.at),
			reason: END_REASONS.find((reason) => reason === ended.reason) ?? "unknown"
		}
	};
}
function problemOf(folder, state) {
	const isGone = (file) => fs.lstatSync(file, { throwIfNoEntry: false }) === void 0;
	if (state.current === null || !hasCopy(folder, state.current) || isGone(folder.file("login.pyw")) || isGone(folder.file("launcher.mjs"))) return "files-missing";
	if (isGone(state.python)) return "python-missing";
	return isGone(state.node) ? "node-missing" : null;
}

// server/receiver/socket.ts
const ports = strictObject({
	adminPort: int().min(1024).max(65535).refine((port) => port !== 8443),
	devicePort: int().min(1).max(1023)
});
function deviceSocket(home, port, host = activation()) {
	if (host.platform !== "linux" || host.uid <= 0 || !home.startsWith("/") || home !== posix.resolve(home) || home !== host.accountHome || home !== host.env["HOME"] || !host.privateHome(home, host.uid)) throw new Error("Run the private receiver on Linux as its unprivileged account with its own account home.");
	if (host.env["LISTEN_PID"] !== String(host.pid) || host.env["LISTEN_FDS"] !== "1") throw new Error("The private receiver requires one systemd device socket at fd 3.");
	let verified = false;
	try {
		const firstUnprivileged = Number(host.read("/proc/sys/net/ipv4/ip_unprivileged_port_start").trim());
		const inode = /^socket:\[(\d+)\]$/.exec(host.link("/proc/self/fd/3"))?.[1];
		const local = "0100007F:" + port.toString(16).padStart(4, "0").toUpperCase();
		const capabilities = host.read("/proc/self/status");
		verified = Boolean(inode) && Number.isInteger(firstUnprivileged) && port < firstUnprivileged && /^CapPrm:\s+0+$/m.test(capabilities) && /^CapEff:\s+0+$/m.test(capabilities) && /^CapAmb:\s+0+$/m.test(capabilities) && host.read("/proc/self/net/tcp").split("\n").some((row) => {
			const fields = row.trim().split(/\s+/);
			return fields[1] === local && fields[3] === "0A" && fields[9] === inode;
		});
	} catch {}
	if (!verified) throw new Error("The inherited socket must listen on the configured privileged IPv4 loopback device port.");
	return 3;
}
function activation() {
	const { uid, homedir } = userInfo();
	return {
		platform: process.platform,
		pid: process.pid,
		uid,
		accountHome: homedir,
		env: process.env,
		read: (path) => readFileSync(path, "utf8"),
		link: (path) => readlinkSync(path),
		privateHome: (path, owner) => {
			const info = lstatSync(path);
			return info.isDirectory() && info.uid === owner && (info.mode & 63) === 0;
		}
	};
}

// server/receiver/access.ts
const rule = machine.strict().extend({ target: string() });
const saved = ports.extend({
	version: literal(1),
	access: discriminatedUnion("kind", [
		strictObject({
			kind: literal("off"),
			previous: rule.nullable()
		}),
		strictObject({
			kind: literal("preview"),
			rule
		}),
		strictObject({
			kind: literal("enabled"),
			rule
		})
	])
}).superRefine((value, result) => {
	const current = value.access.kind === "off" ? value.access.previous : value.access.rule;
	if (current && current.target !== targetOf(value.devicePort)) result.addIssue({
		code: "custom",
		message: "Wrong receiver proxy target."
	});
});
const targetOf = (port) => `http://127.0.0.1:${String(port)}`;
const accessRequest = discriminatedUnion("action", [strictObject({
	action: literal("preview"),
	owner: machine.shape.owner,
	acknowledged: literal(true)
}), strictObject({ action: _enum([
	"confirm",
	"off",
	"status"
]) })]);
const accessStatus = strictObject({
	enabled: boolean(),
	address: string().nullable(),
	change: string().nullable(),
	problem: string().nullable(),
	cleanup: string().nullable(),
	keyExpiry: string().nullable()
});
function loadReceiver(folder, requested) {
	const raw = folder.read(RECEIVER_FILE);
	if (raw === null) return saved.parse({
		...requested,
		version: 1,
		access: {
			kind: "off",
			previous: null
		}
	});
	const config = saved.parse(JSON.parse(raw));
	if (config.adminPort !== requested.adminPort || config.devicePort !== requested.devicePort) throw new Error("The requested ports differ from the private receiver configuration.");
	return config;
}
var ExternalAccess = class {
	#folder;
	#context;
	#network;
	#path = new PathCheck();
	#saved;
	#bound = null;
	#online = false;
	#problem = null;
	#expiry = null;
	#checking = null;
	constructor(folder, config, context, home, network) {
		this.#folder = folder;
		this.#saved = config;
		this.#context = context;
		const service = network ?? localNetwork(home, false);
		this.#network = {
			...service,
			program: (args, signal) => {
				const command = args.join(" ");
				if (command !== "status --json" && command !== "serve status --json") throw new Error("Receiver requires read-only Tailscale status.");
				return service.program(args, signal);
			}
		};
	}
	get owner() {
		return this.#bound?.owner ?? "";
	}
	get origin() {
		return this.#bound ? this.#network.originOf(this.#bound.dns) : "https://receiver-disabled.invalid";
	}
	ready = () => this.#online;
	observe = this.#path.observe;
	get status() {
		const access = this.#saved.access;
		const recorded = access.kind === "preview" ? access.rule : access.kind === "off" ? access.previous : null;
		return {
			enabled: access.kind === "enabled",
			address: this.ready() ? this.origin : null,
			change: access.kind === "preview" ? command(access.rule) : null,
			cleanup: recorded ? `Check ${recorded.dns}:8443 → ${recorded.target} for any outstanding operator cleanup.` : null,
			problem: this.#problem,
			keyExpiry: this.#expiry
		};
	}
	persist(access = this.#saved.access) {
		const value = saved.parse({
			...this.#saved,
			access
		});
		this.#folder.write(RECEIVER_FILE, JSON.stringify(value));
		this.#saved = value;
	}
	async act(request) {
		const current = this.#saved.access;
		if (request.action === "off") {
			const access = {
				kind: "off",
				previous: current.kind === "off" ? current.previous : current.rule
			};
			this.disconnect();
			this.#saved = {
				...this.#saved,
				access
			};
			this.persist();
			this.#problem = null;
		} else if (request.action === "preview") {
			if (current.kind === "enabled") throw new Error("Disable the current receiver rule before previewing a new setup.");
			await this.#check(async (signal) => {
				const observed = await this.#inspect(signal);
				signal.throwIfAborted();
				if (observed.owner !== request.owner) throw new Error("The Tailscale owner does not match the expected login.");
				if (observed.occupied) throw new Error("Tailscale HTTPS port 8443 is occupied. Check the existing service before proceeding.");
				this.persist({
					kind: "preview",
					rule: {
						dns: observed.dns,
						owner: observed.owner,
						target: targetOf(this.#saved.devicePort)
					}
				});
			});
		} else if (request.action === "confirm") {
			if (current.kind !== "preview") throw new Error("Preview the private Serve rule before confirming.");
			await this.#check(async (signal) => {
				await this.#verify(current.rule, signal);
				signal.throwIfAborted();
				this.persist({
					kind: "enabled",
					rule: current.rule
				});
				this.#online = true;
			});
		}
		return this.status;
	}
	async recheck() {
		const current = this.#saved.access;
		if (current.kind !== "enabled" || this.#checking) return;
		await this.#check(async (signal) => {
			await this.#verify(current.rule, signal);
			signal.throwIfAborted();
			this.#online = true;
		});
	}
	disconnect() {
		this.#checking?.abort();
		this.#bound = null;
		this.#online = false;
		this.#context.paired.disconnect();
		this.#context.disconnect();
	}
	async #inspect(signal) {
		const observed = await inspect(this.#network, signal, this.#saved);
		this.#expiry = observed.keyExpiry;
		if (observed.keyExpired) throw new Error("The Tailscale node key expired. Reauthenticate and recheck the Serve rule.");
		return observed;
	}
	async #verify(expected, signal) {
		const observed = await this.#inspect(signal);
		signal.throwIfAborted();
		if (observed.dns !== expected.dns || observed.owner !== expected.owner || observed.target !== expected.target) throw new Error("The verified Tailscale owner, HTTPS name or Serve target changed.");
		this.#bound = expected;
		const { identity, run } = this.#context;
		const problem = await this.#path.check(this.#network.probe, this.origin, expected.owner, identity, run, signal);
		signal.throwIfAborted();
		if (problem) throw new Error("The private Serve self-probe failed. Check reachability and the proxy configuration.");
	}
	async #check(work) {
		if (this.#checking) throw new Error("A receiver access check is in progress.");
		const controller = new AbortController();
		this.#checking = controller;
		try {
			await work(AbortSignal.any([controller.signal, AbortSignal.timeout(6e3)]));
			this.#problem = null;
		} catch (error) {
			if (!controller.signal.aborted) {
				this.#problem = error instanceof Error && !(error instanceof ZodError) && error.constructor === Error ? error.message : reason(error);
				this.disconnect();
			}
		} finally {
			this.#checking = null;
		}
	}
};
function command({ target }) {
	return `tailscale serve --bg --https=8443 ${target}`;
}

// server/receiver/admin-machines.ts
function machineSettings(store, receiver, access, identity, now) {
	const state = store.read();
	const projects = state.receiverProjects ?? [];
	const reports = new Map(receiver.latest(false).map((report) => [report.grant, report.snapshot]));
	const { enabled, address, problem, cleanup } = access.status;
	return {
		revision: revisionOf(state),
		label: state.label,
		identity,
		invitation: receiver.invitation(),
		access: {
			enabled,
			address,
			problem,
			cleanup
		},
		peers: state.peers.filter((peer) => peer.role === "receive").map((peer) => {
			const lastContact = receiver.lastContact(peer.key);
			return {
				id: peerId(peer.key),
				label: peer.label,
				revoked: peer.revoked,
				notify: peer.notify,
				lastContact,
				health: peer.revoked ? "removed" : lastContact === null ? "waiting" : now - lastContact >= 6e4 ? "offline" : "connected",
				grants: state.grants.filter((grant) => grant.peer === peer.key).map((grant) => {
					const report = reports.get(grant.id);
					return {
						id: grant.id,
						project: projects.find((project) => project.id === grant.receiver?.id)?.label ?? null,
						fingerprint: grant.sender.fingerprint,
						notify: grant.notify,
						state: grant.revoked ? "revoked" : receiver.needsUpdate(grant.id) ? "update-required" : receiver.paused(grant.id) ? "project-unavailable" : !grant.receiver ? "approve-here" : grant.consentVersion === 1 ? "approved" : "renew-approval",
						activity: report ? activityHealth(report) : "awaiting-report",
						summaryConsent: grant.summaryPermission?.enabled === true && grant.summaryPermission.consentVersion === 1
					};
				})
			};
		}),
		projects: projects.map((project) => {
			const { coverage, source, lastRead, expiresAt } = receiver.summaries.view(state, project);
			return {
				id: project.id,
				label: project.label,
				fingerprint: project.fingerprint,
				senders: project.senders,
				eligible: state.grants.filter((grant) => summaryEligible(state, project, grant) && grant.summaryPermission?.consentVersion === 1).map((grant) => grant.id),
				source: project.summarySource ? {
					generation: project.summarySource.generation,
					grant: project.summarySource.grant
				} : null,
				summary: {
					coverage,
					source,
					lastRead,
					expiresAt
				}
			};
		})
	};
}

// server/receiver/admin-session.ts
const TICKET_LIFE = 3e4;
const SESSION_LIFE = 6e5;
const CONNECT_LIFE = 1e4;
const MINUTE = 6e4;
const digest = (value) => createHash("sha256").update(value).digest("base64url");
function limit(tick, maximum) {
	const attempts = [];
	return () => {
		const now = tick();
		while (attempts.length && (attempts[0] ?? now) + MINUTE <= now) attempts.shift();
		if (attempts.length >= maximum) return false;
		attempts.push(now);
		return true;
	};
}
function ended() {
	return new Problem(401, SESSION_ENDED, "The receiver admin session ended. Check the SSH forward and issue a fresh ticket.");
}
function receiverAdminSession(run, identity, tick) {
	let pending = null;
	let active = null;
	const issue = limit(tick, 3);
	const exchange = limit(tick, 8);
	const throttle = () => new Problem(429, "receiver-admin-rate", "Too many ticket attempts. Wait one minute and try again.");
	return {
		routes: [
			routeWithoutSession({
				method: "POST",
				path: "/api/command/receiver-admin-ticket",
				access: "command",
				body: emptyBody,
				handle: () => {
					if (!issue()) throw throttle();
					const ticket = randomText();
					pending = {
						hash: digest(ticket),
						expires: tick() + TICKET_LIFE
					};
					return { ticket };
				}
			}),
			routeWithoutSession({
				method: "POST",
				path: receiverTicketPath,
				access: "open",
				body: signInRequestSchema,
				handle: ({ body }) => {
					if (!exchange()) throw throttle();
					if (pending?.hash !== digest(body.ticket) || pending.expires <= tick()) throw new Problem(401, "receiver-ticket-refused", "This receiver admin ticket is invalid, expired or used. Issue a fresh ticket.");
					pending = null;
					active?.session.signOut();
					const token = randomText();
					const expires = tick() + SESSION_LIFE;
					const listeners = /* @__PURE__ */ new Set();
					const session = {
						audience: "pc",
						device: null,
						isOpen: () => active?.session === session && expires > tick(),
						mayWrite: limit(tick, 120),
						signOut: () => {
							if (active?.session !== session) return;
							active = null;
							for (const listener of listeners) listener();
							listeners.clear();
						},
						onEnd: (listener) => {
							listeners.add(listener);
							return () => {
								listeners.delete(listener);
							};
						}
					};
					active = {
						hash: digest(token),
						session,
						stream: null,
						connectBy: tick() + CONNECT_LIFE
					};
					return {
						token,
						publicKey: identity.publicKey,
						run
					};
				}
			}),
			route({
				method: "GET",
				path: receiverSessionPath,
				body: noBody,
				handle: ({ reply, session }) => {
					if (active?.session !== session || active.stream || active.connectBy <= tick()) throw ended();
					const stream = new Readable({ read: () => void 0 });
					active.stream = stream;
					const beat = () => {
						if (!session.isOpen() || !stream.push("alive\n")) session.signOut();
					};
					const timer = setInterval(beat, receiverHeartbeat).unref();
					const unlisten = session.onEnd(() => {
						stream.push(null);
					});
					reply.raw.once("close", () => {
						clearInterval(timer);
						unlisten();
						session.signOut();
						stream.destroy();
					});
					beat();
					return reply.type("text/plain; charset=utf-8").send(stream);
				}
			}),
			route({
				method: "POST",
				path: "/api/sign-out",
				body: emptyBody,
				handle: ({ session }) => {
					session.signOut();
					return {};
				}
			})
		],
		find(token) {
			if (active?.hash !== digest(token)) return SESSION_ENDED;
			if (!active.session.isOpen() || !active.stream && active.connectBy <= tick()) {
				active.session.signOut();
				return SESSION_ENDED;
			}
			return active.session;
		},
		requireConnected(session) {
			if (active?.session !== session || !active.stream || !session.isOpen()) throw ended();
		},
		close: () => {
			pending = null;
			active?.session.signOut();
		}
	};
}

// server/receiver/view.ts
function combinedView(store, receiver, sections, now) {
	const merged = /* @__PURE__ */ new Map();
	return () => {
		try {
			receiver.refresh();
			const at = now();
			const state = store.read();
			const projects = (state.receiverProjects ?? []).map((project) => {
				const { id } = project;
				const combined = merged.get(id) ?? new CombinedActivity();
				merged.set(id, combined);
				return {
					...receivedProject(emptyProject(project), receiver, combined, at),
					summary: receiver.summaries.view(state, project)
				};
			});
			for (const id of merged.keys()) {
				if (projects.some((project) => project.id === id)) continue;
				sections.remove(`project:${id}`);
				merged.delete(id);
			}
			for (const project of projects) sections.set({
				name: `project:${project.id}`,
				data: project
			});
			sections.set({
				name: "overview",
				data: overviewOf(projects)
			});
		} catch {
			receiver.disconnect();
			for (const id of merged.keys()) sections.remove(`project:${id}`);
			merged.clear();
			sections.set({
				name: "overview",
				data: overviewOf([])
			});
		}
	};
}
function emptyProject({ id, label }) {
	return {
		id,
		name: label,
		state: "available",
		progress: null,
		activeCount: {
			coverage: "incomplete",
			verified: 0
		},
		decision: null,
		sharing: {
			sources: [],
			waits: [],
			localOnly: false,
			receiver: null,
			activityCoverage: "unknown"
		},
		sources: {
			plans: "unavailable",
			noPlans: false,
			assignments: "unavailable",
			assignmentsObservedAt: null,
			worktrees: "unavailable",
			plansRef: null,
			plansBehindRef: null,
			plansCheckoutBehind: null,
			worktreesTotal: null
		},
		plans: [],
		planVersions: [],
		slices: [],
		problems: [],
		graph: {
			columns: [],
			independent: [],
			edges: [],
			cycles: []
		},
		tasks: [],
		milestones: [],
		worktrees: [],
		poolIds: []
	};
}

// server/receiver/index.ts
const projectStatus = strictObject({
	id: hashSchema,
	generation: uuid(),
	fingerprint: hashSchema,
	label: lineSchema(64),
	senders: array(hashSchema),
	summarySource: summarySource.optional(),
	summary: summaryView.omit({ plans: true }).optional()
});
const receiverStatus = object({
	access: accessStatus,
	machines: sharingStatus,
	projects: array(projectStatus)
});
const receiverCommandBody = discriminatedUnion("action", [
	strictObject({ action: literal("viewer-code") }),
	strictObject({ action: literal("viewer-cancel") }),
	strictObject({ action: literal("viewer-list") }),
	strictObject({
		action: literal("viewer-revoke"),
		id: hashSchema
	}),
	strictObject({
		action: literal("invite"),
		label: machineLabel
	}),
	strictObject({ action: literal("invite-cancel") }),
	strictObject({
		action: literal("revoke"),
		id: union([hashSchema, uuid()])
	}),
	strictObject({
		action: literal("project-add"),
		label: machineLabel,
		fingerprint: hashSchema,
		senders: array(hashSchema).min(1).max(32)
	}),
	strictObject({
		action: literal("project-expect"),
		id: hashSchema,
		senders: array(hashSchema).min(1).max(32)
	}),
	strictObject({
		action: literal("project-remove"),
		id: hashSchema
	}),
	strictObject({
		action: literal("approve"),
		grant: uuid(),
		project: hashSchema,
		fingerprint: hashSchema,
		consentVersion: literal(1)
	}),
	strictObject({
		action: literal("summary-select"),
		grant: uuid(),
		project: hashSchema,
		previous: uuid().nullable(),
		consentVersion: literal(1)
	}),
	strictObject({
		action: literal("summary-revoke"),
		project: hashSchema,
		previous: uuid()
	})
]);
const receiverResult = object({
	code: string().optional(),
	identity: hashSchema.optional(),
	project: hashSchema.optional(),
	viewers: devicesSectionSchema.shape.devices.optional(),
	error: string().optional()
});
async function startReceiver(options) {
	const { home, built, adminPort, devicePort, now = Date.now } = options;
	const requested = ports.parse({
		adminPort,
		devicePort
	});
	const inherited = options.socket ? options.socket() : {
		fd: deviceSocket(home, devicePort),
		host: HOST
	};
	const folder = openPrivateFolder(home, { create: true });
	const launcher = takeLock(folder, "launcher.lock");
	if (!launcher) throw new Error("Stop the dashboard launcher before running the private receiver.");
	const release = takeLock(folder);
	if (!release) {
		launcher();
		throw new Error("This account already runs a dashboard or receiver.");
	}
	const stop = new CleanStop();
	let opened;
	let admin;
	let device;
	try {
		if (resetOutstanding(folder)) throw new Error("The previous sharing reset is incomplete.");
		const config = loadReceiver(folder, requested);
		const store = new MachineStore(home);
		const saved = store.read();
		if (hasServerRecord(folder) && (!receiverConfigured(folder) || saved.receiverProjects === void 0)) throw new Error("Use a dedicated home without PC dashboard state.");
		if (saved.receiverProjects === void 0 && (saved.mode !== void 0 || saved.label !== null || saved.peers.length || saved.grants.length || saved.correlations.length)) throw new Error("Use a dedicated home without PC machine sharing state.");
		const database = opened = openDatabase(folder.path);
		stop.add("database", () => database.close());
		if (database.read((sql) => sql.prepare("SELECT settings FROM phone_access").get())) throw new Error("This home has PC device access settings. Use a separate dedicated account.");
		const [run, control] = [randomUUID(), randomText()];
		const { build, version, ready } = readBuildInfo(built);
		const log = openLog(folder);
		const identity = openIdentity(folder);
		const sections = new SectionStore(now);
		const paired = new Pairing(database, now, () => void 0, "the receiver");
		const approvals = options.snapshotOwners?.(store, paired) ?? new SnapshotApprovals(store, "receive", {
			now,
			viewers: () => paired.list(),
			compatibility: (peer) => receiver.workspaceCompatibility(peer.relationship)
		});
		const receiver = new Receiver(store, identity, now, void 0, options.tick, options.snapshotAuthority, approvals);
		const refreshActivity = combinedView(store, receiver, sections, now);
		function refresh() {
			refreshActivity();
			events.refreshWorkspace();
		}
		const access = new ExternalAccess(folder, config, {
			run,
			identity,
			paired,
			disconnect: () => {
				receiver.disconnect();
				refresh();
			}
		}, home, options.network);
		const online = () => {
			if (!access.ready()) throw new Error("Verify private Serve access first.");
			return access.origin;
		};
		const data = {
			home,
			isDemo: false,
			database,
			sections,
			now,
			plan: () => null,
			isRegistered: () => false,
			refresh: () => Promise.resolve(),
			close: () => Promise.resolve()
		};
		const stopped = Promise.withResolvers();
		let closing;
		const shared = {
			folder: built,
			data,
			identity,
			run,
			control,
			stop,
			now,
			log,
			process: {
				home,
				built,
				launched: false,
				stop: () => {
					stopOnce();
				}
			}
		};
		const events = openEvents({
			...shared,
			build,
			workspaceKeys: (viewer) => receiver.workspace(viewer).snapshots.map(snapshotViewKey).sort()
		});
		const senderRoutes = machineSenderRoutes(receiver, online, refresh, true);
		device = createServer({
			...shared,
			listener: "phone",
			phone: {
				receiver: true,
				get owner() {
					return access.owner;
				},
				get origin() {
					return access.origin;
				},
				ready: access.ready,
				observe: access.observe,
				paired,
				routes: [
					...events.routes,
					...senderRoutes,
					route({
						method: "GET",
						path: WORKSPACE_PATH,
						body: noBody,
						audience: "pc-and-phone",
						handle: ({ session }) => {
							if (session.deviceId === void 0 || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
							return workspaceView.parse(receiver.workspace(session.deviceId));
						}
					}),
					route({
						method: "GET",
						path: HISTORY_PATH,
						body: noBody,
						audience: "pc-and-phone",
						handle: ({ session, request }) => {
							if (session.deviceId === void 0 || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
							return historyIndex.parse(receiver.history(request.headers.accept === HISTORY_DETAILS));
						}
					}),
					route({
						method: "POST",
						path: HISTORY_PATH,
						body: historySelection,
						audience: "pc-and-phone",
						handle: ({ session, body }) => {
							if (session.deviceId === void 0 || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
							return historyCopy.nullable().parse(receiver.historyCopy(body.scope, body.revision));
						}
					}),
					route({
						method: "GET",
						path: "/api/session",
						body: noBody,
						audience: "pc-and-phone",
						handle: () => ({
							build,
							version,
							ready
						})
					}),
					route({
						method: "POST",
						path: "/api/sign-out",
						body: emptyBody,
						audience: "pc-and-phone",
						handle: ({ session }) => {
							session.signOut();
							return {};
						}
					})
				]
			}
		});
		const deviceServer = device;
		stop.add("streams", async () => {
			access.disconnect();
			deviceServer.server.closeAllConnections();
			await deviceServer.close();
		});
		const adminSessions = receiverAdminSession(run, identity, options.tick ?? (() => performance.now()));
		stop.add("streams", adminSessions.close);
		const id = peerId(identity.publicKey);
		function change(body) {
			const expected = "revision" in body && typeof body.revision === "string" ? body.revision : void 0;
			if ("revision" in body && typeof body.revision === "number") {
				const active = paired.state.kind === "active";
				if (body.revision !== paired.revision || body.action === "viewer-code" && active) throw new Problem(409, "viewer-code-changed", "The viewer code changed. Review its current status.");
			}
			try {
				switch (body.action) {
					case "viewer-code":
						online();
						return { code: paired.issue() };
					case "viewer-cancel":
						paired.cancel();
						break;
					case "viewer-revoke":
						approvals.reconcileViewers(body.id);
						paired.remove(body.id);
						break;
					case "viewer-list": return { viewers: paired.list() };
					case "invite":
						if (expected && receiver.invitation()) throw new Error("Cancel the active machine code before issuing another.");
						return {
							code: receiver.invite(online(), body.label, expected),
							identity: id
						};
					case "invite-cancel":
						receiver.cancelInvitation("invitation" in body ? body.invitation : void 0);
						break;
					case "revoke":
						store.revoke(body.id, expected);
						break;
					case "project-add": return { project: receiver.addProject(body.label, body.fingerprint, body.senders, expected) };
					case "project-expect":
						receiver.expectSenders(body.id, body.senders, expected);
						break;
					case "project-remove":
						receiver.removeProject(body.id, expected);
						break;
					case "approve":
						receiver.approve(body.grant, body.project, expected, body.fingerprint);
						break;
					case "summary-select":
						receiver.summaries.select(body.project, body.grant, body.previous, expected);
						break;
					case "summary-revoke": receiver.summaries.select(body.project, null, body.previous, expected);
				}
				return {};
			} finally {
				refresh();
			}
		}
		function messageOf(error) {
			return error instanceof Error && !(error instanceof ZodError) && !("code" in error) ? error.message : "The private receiver refused the change.";
		}
		function browserChange(body) {
			try {
				return change(body);
			} catch (error) {
				if (error instanceof Problem) throw error;
				if (error instanceof SharingConflict) throw new Problem(409, "receiver-settings-changed", "Receiver settings changed. Review the latest settings and try again.");
				if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
				throw new Problem(409, "receiver-change-refused", messageOf(error));
			}
		}
		function viewerCodeState() {
			const state = paired.state;
			return {
				revision: paired.revision,
				expiresAt: state.kind === "active" ? Date.parse(state.expires) : null
			};
		}
		admin = createServer({
			...shared,
			listener: "receiver-admin",
			adminSessions,
			routes: [
				...adminSessions.routes,
				...snapshotOwnerRoutes(receiverConsentPath, approvals, (session) => {
					adminSessions.requireConnected(session);
				}, refresh),
				route({
					method: "GET",
					path: receiverMachinesPath,
					body: noBody,
					handle: ({ session }) => {
						adminSessions.requireConnected(session);
						try {
							return machineSettings(store, receiver, access, id, now());
						} catch (error) {
							if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
							throw error;
						}
					}
				}),
				route({
					method: "POST",
					path: receiverMachinesPath,
					body: receiverMachineAction,
					handle: ({ body, session }) => {
						adminSessions.requireConnected(session);
						const result = browserChange(body);
						const invitation = receiver.invitation();
						return result.code && invitation ? {
							code: result.code,
							invitation
						} : {};
					}
				}),
				route({
					method: "GET",
					path: receiverViewersPath,
					body: noBody,
					handle: ({ session }) => {
						adminSessions.requireConnected(session);
						return {
							address: access.status.address,
							...viewerCodeState(),
							viewers: paired.list()
						};
					}
				}),
				route({
					method: "POST",
					path: receiverViewersPath,
					body: receiverViewerAction,
					handle: ({ body, session }) => {
						adminSessions.requireConnected(session);
						const result = browserChange(body);
						const { revision, expiresAt } = viewerCodeState();
						return result.code && expiresAt !== null ? {
							code: result.code,
							revision,
							expiresAt
						} : {};
					}
				}),
				routeWithoutSession({
					method: "GET",
					path: "/api/command/status",
					access: "command",
					body: noBody,
					handle: () => ({
						build,
						version,
						ready,
						launched: false
					})
				}),
				routeWithoutSession({
					method: "POST",
					path: "/api/command/stop",
					access: "command",
					body: emptyBody,
					handle: () => {
						stopOnce();
						return {};
					}
				}),
				routeWithoutSession({
					method: "GET",
					path: "/api/command/receiver",
					access: "command",
					body: noBody,
					handle: async () => {
						await access.recheck();
						const saved = store.read();
						const state = store.status();
						const projects = (saved.receiverProjects ?? []).map((project) => {
							const { coverage, source, lastRead, expiresAt } = receiver.summaries.view(saved, project);
							return {
								...project,
								summary: {
									coverage,
									source,
									lastRead,
									expiresAt
								}
							};
						});
						return {
							access: access.status,
							machines: {
								...state,
								identity: peerId(identity.publicKey)
							},
							projects
						};
					}
				}),
				routeWithoutSession({
					method: "POST",
					path: "/api/command/receiver-access",
					access: "command",
					body: accessRequest,
					handle: async ({ body }) => {
						try {
							return await access.act(body);
						} catch (error) {
							throw new Problem(409, "receiver-access", error instanceof Error ? error.message : "Receiver access refused.");
						}
					}
				}),
				routeWithoutSession({
					method: "POST",
					path: "/api/command/receiver",
					access: "command",
					body: receiverCommandBody,
					handle: ({ body }) => {
						try {
							return change(body);
						} catch (error) {
							return { error: messageOf(error) };
						}
					}
				})
			]
		});
		const adminServer = admin;
		await adminServer.listen({
			host: HOST,
			port: adminPort
		});
		await deviceServer.listen(inherited);
		const address = deviceServer.server.address();
		if (!address || typeof address === "string" || address.address !== "127.0.0.1" || !options.socket && address.port !== devicePort) throw new Error("The device listener must use the configured IPv4 loopback socket.");
		access.persist();
		store.change((state) => {
			state.receiverProjects ??= [];
		});
		sections.set({
			name: "server",
			data: {
				runId: run,
				version,
				build,
				ready,
				startedAt: new Date(now()).toISOString()
			}
		});
		refresh();
		const health = setInterval(() => {
			access.recheck();
		}, 15e3).unref();
		const activity = setInterval(refresh, 5e3).unref();
		stop.add("streams", () => {
			clearInterval(health);
			clearInterval(activity);
		});
		async function finish() {
			try {
				await stop.run(adminServer);
				writeRecord(folder, {
					port: adminPort,
					run: null
				});
				log("stopped");
			} finally {
				release?.();
				launcher?.();
				stopped.resolve(void 0);
			}
		}
		const stopOnce = () => closing ??= finish();
		writeRecord(folder, {
			port: adminPort,
			run: {
				id: run,
				pid: process.pid,
				control
			}
		});
		log("started");
		access.recheck();
		return {
			admin: adminServer,
			device: deviceServer,
			stop: stopOnce,
			stopped: stopped.promise
		};
	} catch (error) {
		try {
			if (admin) await stop.run(admin);
			else {
				await device?.close();
				opened?.close();
			}
		} finally {
			release();
			launcher();
		}
		throw error;
	}
}

export { prSetKey as A, resolveRemoteCommit as B, peerId as C, getPlanHistoryCacheStats as D, clearPlanHistoryCache as E, loadProjectPlans as F, safePlanSource as H, readDefaultPlanTexts as I, resolveCommit as L, COMMIT_OID as M, inspectLocalGitRoot as N, parseAuthorizedOnUtc as O, isLocalPath as P, resolveDefaultRef as R, MachineStore as S, invitation as T, revListCounts as V, openMachines as _, accessRequest as a, SnapshotApprovals as b, describeUnavailable as c, turnOn as d, LoginRefused as f, adminResult as g, admin as h, startReceiver as i, readPlanHistory as j, parseGitLogRawZ as k, loginEntry as l, Pairing as m, receiverResult as n, accessStatus as o, openDevices as p, receiverStatus as r, ports as s, receiverCommandBody as t, readStartup as u, REPORT_CLOCK_TOLERANCE as v, resetOutstanding as w, projectFingerprint as x, reportAge as y, resolveDisabledFilterConfigArgs as z };