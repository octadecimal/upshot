import { A as string, E as object, I as uuid, N as union, P as unknown, T as number, _ as discriminatedUnion, d as _enum, f as _null, h as boolean, m as array, v as int, x as literal } from "./zod.mjs";
import { B as PLAN_GONE, F as approvalWords, G as itemsQuerySchema, Gt as SERVER_STOPPING, H as attachRequestSchema, I as replyQuerySchema, In as isHubSection, K as keepRequestSchema, L as replyRequestSchema, N as REPLIES_PATH, P as approvalRequestSchema, R as ITEMS_PATH, U as forgetRequestSchema, V as archiveRequestSchema, W as hubItemSchema, Zr as buildableSlice, _a as tokenSchema, _i as titleOf, ai as demoT3Schema, ca as countSchema, ci as pressQuerySchema, di as startRemovalSchema, fi as startRequestSchema, ga as timeSchema, gi as threadsSwitchSchema, hi as threadsQuerySchema, ii as THREADS_PATH, li as requestedSlice, mi as threadPullSchema, oi as lookRequestSchema, pi as startStateSchema, ri as T3_APP, si as messagesQuerySchema, ui as startReasonSchema, z as ITEM_CHANGED } from "./library.mjs";
import { At as openPrivateFolder, I as supervisesChild, L as t3AttemptId, N as explicitChildParent, R as t3SessionKey, Tt as withoutCredentials, _t as checkoutName, gt as canonicalPath, s as readRegistrations, vt as folderId } from "./builder.mjs";
import { A as lookAt, E as DatabaseRefused, S as codeOf, T as Problem, dt as INVENTED_ENVIRONMENT, ft as inventedThreads, pt as inventedWaits, v as noBody, x as queryOf, y as route } from "./listener.mjs";
import { I as isLocalPath } from "./machines.mjs";
import { NotLaunched, T3Unavailable, isT3Id, localWindowsPath, runGitTextAsync, runProgram, t3Installation, t3Launch } from "./programs.mjs";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";

// server/hub-items/records.ts
const AREA$2 = "hub-items";
const rowSchema$2 = object({
	id: string(),
	title: string(),
	type: string(),
	started_at: hubItemSchema.shape.startedAt.catch(null),
	sessions: string().transform(sessionsOf),
	declined: string().transform((text) => {
		try {
			return hubItemSchema.shape.declined.parse(JSON.parse(text));
		} catch {
			return null;
		}
	}).catch(null),
	link: hubItemSchema.shape.link.catch(null),
	plan: hubItemSchema.shape.plan.catch(null)
}).transform(({ started_at: startedAt, ...row }) => ({
	...row,
	startedAt
}));
function sessionsOf(text) {
	try {
		return hubItemSchema.shape.sessions.parse(JSON.parse(text));
	} catch {
		return [];
	}
}
const archivedSchema = union([object({
	plan: string(),
	item: _null()
}).transform(({ plan }) => ({ plan })), object({
	plan: _null(),
	item: string()
}).transform(({ item }) => ({ item }))]);
function itemsOf(sql, project) {
	return array(rowSchema$2).parse(sql.prepare("SELECT * FROM hub_items WHERE project = ? ORDER BY rowid").all(project));
}
function forgetItems({ sql, versions }, project) {
	if (!versions.has("hub-items")) return;
	sql.prepare("DELETE FROM hub_archived WHERE project = ?").run(project);
	sql.prepare("DELETE FROM hub_items WHERE project = ?").run(project);
}
var HubItems = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	list(project) {
		return this.#database.read((sql) => ({
			items: itemsOf(sql, project),
			archived: array(archivedSchema).parse(sql.prepare("SELECT plan, item FROM hub_archived WHERE project = ? ORDER BY rowid").all(project))
		}));
	}
	keep(project, { id, title, role, startedAt, sessions = [] }, isRegistered, plan = null, restore = null) {
		return this.#database.write(AREA$2, (sql) => {
			if (!isRegistered()) return "gone";
			const earlier = itemsOf(sql, project).find((item) => item.id === id || role === "Session" && item.type === role && item.sessions.some((session) => sessions.includes(session)));
			if (earlier !== void 0) {
				const did = plan === null ? "nothing" : setPlan(sql, project, earlier.id, {
					plan,
					was: null
				});
				return did === "changed" ? did : {
					id: earlier.id,
					did
				};
			}
			sql.prepare("INSERT INTO hub_items (project, id, title, type, started_at, sessions, plan, declined) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(project, id, title, role, startedAt, JSON.stringify(sessions), plan, restore === null ? null : JSON.stringify(restore));
			return {
				id,
				did: "kept"
			};
		});
	}
	attach(project, id, change, isRegistered) {
		return this.#database.write(AREA$2, (sql) => isRegistered() ? setPlan(sql, project, id, change) : "gone");
	}
	forget(project, id, was, declined = null) {
		return this.#database.write(AREA$2, (sql) => {
			const item = itemsOf(sql, project).find((one) => one.id === id);
			if (item !== void 0 && (item.plan !== was || JSON.stringify(item.declined) !== JSON.stringify(declined))) return false;
			sql.prepare("DELETE FROM hub_items WHERE project = ? AND id = ?").run(project, id);
			return true;
		});
	}
	archive(project, what, isRegistered) {
		return this.#database.write(AREA$2, (sql) => {
			if (!isRegistered()) return null;
			if ("item" in what && sql.prepare("SELECT 1 FROM hub_items WHERE project = ? AND id = ?").get(project, what.item) === void 0) return false;
			const [plan, item] = columnsOf(what);
			sql.prepare("INSERT INTO hub_archived (project, plan, item) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(project, plan, item);
			return true;
		});
	}
	bringBack(project, what) {
		const [plan, item] = columnsOf(what);
		this.#database.write(AREA$2, (sql) => sql.prepare("DELETE FROM hub_archived WHERE project = ? AND plan IS ? AND item IS ?").run(project, plan, item));
	}
	link(project, threads) {
		const found = this.list(project).items.flatMap(({ id, link, sessions }) => {
			const [thread, ...others] = link === null ? threads.filter(({ key }) => sessions.includes(key)) : [];
			return thread === void 0 || thread.link === null || others.length > 0 ? [] : [{
				id,
				link: thread.link
			}];
		});
		if (found.length === 0) return;
		this.#database.write(AREA$2, (sql) => {
			const save = sql.prepare("UPDATE hub_items SET link = ? WHERE project = ? AND id = ? AND link IS NULL");
			for (const { id, link } of found) save.run(link, project, id);
		});
	}
	prune(isRegistered) {
		const projects = this.#database.read((sql) => sql.prepare("SELECT project FROM hub_items UNION SELECT project FROM hub_archived").all()).map(({ project }) => String(project));
		for (const project of projects.filter((one) => !isRegistered(one))) this.#database.write(AREA$2, (sql) => {
			if (!isRegistered(project)) forgetItems({
				sql,
				versions: /* @__PURE__ */ new Map([[AREA$2, 1]])
			}, project);
		});
	}
};
function setPlan(sql, project, id, { plan, was, suggestions, isUndo }) {
	const item = itemsOf(sql, project).find((one) => one.id === id);
	if (item === void 0) return "changed";
	const before = suggestions === void 0 ? item.declined : suggestions.before;
	const after = plan === null && was !== null && isUndo !== true ? "all" : suggestions === void 0 ? before : suggestions.after;
	const same = (answer) => JSON.stringify(answer) === JSON.stringify(item.declined);
	if (item.plan === plan && same(after)) return "nothing";
	if (item.plan !== was || !same(before)) return "changed";
	if (sql.prepare("SELECT 1 FROM hub_archived WHERE project = ? AND item = ?").get(project, id)) return "changed";
	sql.prepare("UPDATE hub_items SET plan = ?, declined = ? WHERE project = ? AND id = ?").run(plan, after === null ? null : JSON.stringify(after), project, id);
	return "attached";
}
function seedItems(database, project, kept) {
	const items = new HubItems(database);
	for (const { activity, link, plan = null } of kept) {
		items.keep(project, activity, () => true, plan);
		if (link !== null) items.link(project, (activity.sessions ?? []).map((key) => ({
			key,
			link
		})));
	}
}
function columnsOf(what) {
	return "plan" in what ? [what.plan, null] : [null, what.item];
}

// server/hub-items/index.ts
function openHubItems({ data, log }) {
	const items = new HubItems(data.database);
	const forgetGone = () => {
		try {
			items.prune((project) => data.isRegistered(project));
		} catch (error) {
			log("hub-items-not-tidied", { code: codeOf(error) });
		}
	};
	forgetGone();
	data.sections.watch(({ name }) => {
		if (name === "overview") forgetGone();
	});
	const gone = () => new Problem(404, "project-gone", "This project is no longer registered.");
	const changed = () => new Problem(409, ITEM_CHANGED, "Another window changed this meanwhile.");
	function listOf(project) {
		if (!data.isRegistered(project)) throw gone();
		return items.list(project);
	}
	function hubOf(project) {
		const section = data.sections.get(`hub:${project}`);
		return section !== void 0 && isHubSection(section) && section.data.status === "available" ? section.data : null;
	}
	function mustHavePlan(project, plan) {
		if (hubOf(project)?.plans.some(({ name }) => name === plan) !== true) throw new Problem(409, PLAN_GONE, "The Hub does not have this plan any more, so nothing was attached to it.");
	}
	return { routes: [
		route({
			method: "GET",
			path: ITEMS_PATH,
			body: noBody,
			handle: ({ request }) => listOf(queryOf(itemsQuerySchema, request.query).project)
		}),
		route({
			method: "POST",
			path: `${ITEMS_PATH}/keep`,
			body: keepRequestSchema,
			handle: ({ body: { project, id, plan, restore } }) => {
				const before = listOf(project);
				const activity = hubOf(project)?.activity?.items.find((item) => item.id === id);
				const isKept = activity === void 0 && before.items.some((item) => item.id === id);
				if (isKept && plan === void 0) return {
					...before,
					kept: id,
					did: "nothing"
				};
				if (activity === void 0 && !isKept) throw new Problem(409, "activity-gone", "This work is not in the Hub's recent activity any more, so it was not kept.");
				if (plan !== void 0) mustHavePlan(project, plan);
				const isRegistered = () => data.isRegistered(project);
				const did = activity !== void 0 ? items.keep(project, activity, isRegistered, plan, restore) : items.attach(project, id, {
					plan: plan ?? null,
					was: null
				}, isRegistered);
				if (did === "gone") throw gone();
				if (did === "changed") throw changed();
				return {
					...listOf(project),
					...typeof did === "string" ? {
						kept: id,
						did
					} : {
						kept: did.id,
						did: did.did
					}
				};
			}
		}),
		route({
			method: "POST",
			path: `${ITEMS_PATH}/forget`,
			body: forgetRequestSchema,
			handle: ({ body: { project, id, was, declined } }) => {
				listOf(project);
				if (!items.forget(project, id, was, declined)) throw changed();
				return listOf(project);
			}
		}),
		route({
			method: "POST",
			path: `${ITEMS_PATH}/archive`,
			body: archiveRequestSchema,
			handle: ({ body: { project, what } }) => {
				listOf(project);
				const isArchived = (!("plan" in what) || hubOf(project)?.plans.some(({ name }) => name === what.plan) === true) && items.archive(project, what, () => data.isRegistered(project));
				if (isArchived === null) throw gone();
				if (!isArchived) throw new Problem(409, "not-in-hub", "The Hub does not have this any more, so it was not archived.");
				return listOf(project);
			}
		}),
		route({
			method: "POST",
			path: `${ITEMS_PATH}/bring-back`,
			body: archiveRequestSchema,
			handle: ({ body: { project, what } }) => {
				listOf(project);
				items.bringBack(project, what);
				return listOf(project);
			}
		}),
		route({
			method: "POST",
			path: `${ITEMS_PATH}/attach`,
			body: attachRequestSchema,
			handle: ({ body: { project, id, plan, was, suggestions, isUndo = false } }) => {
				listOf(project);
				if (plan !== null && !isUndo) mustHavePlan(project, plan);
				const done = items.attach(project, id, {
					plan,
					was,
					suggestions,
					isUndo
				}, () => data.isRegistered(project));
				if (done === "gone") throw gone();
				if (done === "changed") throw changed();
				return {
					...listOf(project),
					changed: done !== "nothing"
				};
			}
		})
	] };
}

// server/t3-sync/reader.ts
const t3Id = string().refine(isT3Id);
const runtime = object({
	version: literal(1),
	origin: string(),
	port: int().min(1).max(65535),
	pid: int().positive(),
	startedAt: string().min(1)
});
function metadata(home, name) {
	const path = localWindowsPath(join(home, "userdata", name), true);
	if (lstatSync(path).size > 16384) throw new Error("Invalid metadata.");
	return readFileSync(path, "utf8").trim();
}
function localTarget(home) {
	const state = runtime.parse(JSON.parse(metadata(home, "server-runtime.json")));
	if (state.origin !== "http://127.0.0.1:" + String(state.port)) throw new Error("Not local.");
	process.kill(state.pid, 0);
	return {
		...state,
		environmentId: t3Id.parse(metadata(home, "environment-id"))
	};
}
function running(folder) {
	try {
		const home = localWindowsPath(folder);
		return {
			home,
			before: localTarget(home)
		};
	} catch {
		throw new T3Unavailable("closed");
	}
}
function desktopCli(profile, execute = runProgram, env = process.env) {
	return async (command, signal) => {
		if (process.platform !== "win32") throw new T3Unavailable("unsupported");
		const installed = t3Installation(env);
		const { home, before } = running(env["T3CODE_HOME"] ?? join(profile, ".t3"));
		const result = await execute(prepared(() => t3Launch(installed, home, command, signal, env)));
		if (result.ended === "not-started") throw new NotLaunched("T3 could not be run.");
		if (result.ended !== "exited" || result.code !== 0 || JSON.stringify(localTarget(home)) !== JSON.stringify(before)) throw new Error("Read failed.");
		return {
			environmentId: before.environmentId,
			output: result.output
		};
	};
}
function prepared(launch) {
	try {
		return launch();
	} catch (error) {
		throw new NotLaunched("The command was refused.", { cause: error });
	}
}
const row = object({
	threadId: t3Id,
	projectId: t3Id,
	environmentId: t3Id.optional(),
	status: tokenSchema,
	latestRunId: t3Id.nullable(),
	activeRunId: t3Id.nullish(),
	delegatedFrom: object({
		environmentId: t3Id.optional(),
		threadId: t3Id
	}).nullish(),
	parentThreadId: t3Id.nullish(),
	relationshipToParent: tokenSchema.nullish(),
	pendingBackgroundTasks: array(object({
		kind: tokenSchema,
		childThreadId: unknown().optional()
	})).optional(),
	blockedOnThreadWait: boolean().optional()
});
const detail = object({
	environmentId: t3Id.optional(),
	thread: row.extend({
		activeRunId: t3Id.nullable(),
		worktreePath: string().nullable()
	})
});
const inactive = /* @__PURE__ */ new Set([
	"idle",
	"completed",
	"failed",
	"cancelled",
	"rolled_back",
	"interrupted"
]);
const pending = /* @__PURE__ */ new Set([
	"preparing",
	"queued",
	"starting"
]);
const active = /* @__PURE__ */ new Set([
	...pending,
	"running",
	"waiting"
]);
function foreignDelegation(item, local) {
	const from = item.delegatedFrom?.environmentId;
	return from !== void 0 && from !== local;
}
const LIST_DEADLINE = 1e4;
const SHOW_DEADLINE = 4e3;
async function read(cli, command, signal) {
	const deadline = AbortSignal.any([signal, AbortSignal.timeout("list" in command ? LIST_DEADLINE : SHOW_DEADLINE)]);
	deadline.throwIfAborted();
	const { output, environmentId } = await cli(command, deadline);
	deadline.throwIfAborted();
	if (Buffer.byteLength(output) > 1048576 || output.includes("�")) throw new Error("Incomplete output.");
	return {
		data: JSON.parse(output),
		local: t3Id.parse(environmentId)
	};
}
async function listThreads(cli, target, signal) {
	const { data, local } = await read(cli, { list: target.root }, signal);
	const rows = array(row).max(4096).parse(data);
	const keys = /* @__PURE__ */ new Set();
	const parents = /* @__PURE__ */ new Set();
	const eligible = rows.filter((item) => {
		if (item.environmentId !== void 0 && item.environmentId !== local) throw new Error("Different environment.");
		if (inactive.has(item.status) && item.activeRunId) throw new Error("Contradictory run.");
		if (item.projectId !== rows[0]?.projectId || keys.has(item.threadId)) throw new Error("Ambiguous list.");
		keys.add(item.threadId);
		return !foreignDelegation(item, local) || item.environmentId === local && active.has(item.status);
	});
	const byId = new Map(eligible.map((item) => [item.threadId, item]));
	for (const item of eligible) {
		if (inactive.has(item.status) || foreignDelegation(item, local)) continue;
		if (item.relationshipToParent === "subagent" && item.parentThreadId) parents.add(item.parentThreadId);
		if (item.delegatedFrom) parents.add(item.delegatedFrom.threadId);
	}
	return eligible.map((item) => ({
		item,
		local,
		key: t3SessionKey(item.threadId),
		inactive: inactive.has(item.status),
		candidate: active.has(item.status),
		parent: parents.has(item.threadId),
		supervisor: supervisesChild(byId.get(explicitChildParent(item) ?? ""), item.threadId, true)
	}));
}
var RejectedCheckout = class extends Error {};
function waitingOnWorkers(item) {
	return item.blockedOnThreadWait === true || item.pendingBackgroundTasks?.some((task) => task.kind === "subagent") === true;
}
function idleWaitOnWorkers(item) {
	return item.status === "waiting" && !item.activeRunId && waitingOnWorkers(item);
}
function monitorOnlyWait(item) {
	const tasks = item.pendingBackgroundTasks;
	return item.status === "waiting" && !item.activeRunId && item.blockedOnThreadWait !== true && tasks !== void 0 && tasks.length > 0 && tasks.every((task) => task.kind === "monitor");
}
const WAITS_ON_WORKERS = "waits-on-workers";
async function showThread(cli, target, { item, local, parent, supervisor }, signal, now) {
	const result = await read(cli, { show: item.threadId }, signal);
	const { thread, environmentId = local } = detail.parse(result.data);
	const crossEnvironmentParent = foreignDelegation(item, local);
	if ((thread.environmentId ?? local) !== local || foreignDelegation(thread, local) !== crossEnvironmentParent || crossEnvironmentParent && (thread.environmentId !== local || thread.delegatedFrom?.threadId !== item.delegatedFrom?.threadId || thread.delegatedFrom?.environmentId !== item.delegatedFrom?.environmentId)) throw new Error("Different environment.");
	if (local !== result.local || environmentId !== local || thread.projectId !== item.projectId || thread.threadId !== item.threadId) throw new Error("Unrelated thread.");
	if (inactive.has(thread.status) && thread.activeRunId === null) return null;
	if (!parent && item.latestRunId !== null && item.latestRunId === thread.latestRunId && monitorOnlyWait(item) && monitorOnlyWait(thread)) return null;
	if (item.latestRunId !== null && item.latestRunId === thread.latestRunId && idleWaitOnWorkers(item) && idleWaitOnWorkers(thread)) return WAITS_ON_WORKERS;
	if (!active.has(thread.status) || !thread.activeRunId || thread.latestRunId !== thread.activeRunId || item.activeRunId && item.activeRunId !== thread.activeRunId || thread.latestRunId !== item.latestRunId) throw new Error("Unconfirmed run.");
	if (thread.status === "waiting" && (parent || !thread.pendingBackgroundTasks || waitingOnWorkers(item) || waitingOnWorkers(thread))) return null;
	const path = thread.worktreePath ?? target.root;
	let top;
	try {
		if (!isLocalPath(path)) throw new Error("Not local.");
		top = process.platform === "win32" ? canonicalPath(localWindowsPath(path)) : canonicalPath(path);
	} catch {
		throw new RejectedCheckout("Checkout unavailable.");
	}
	const checkout = checkoutName({
		id: target.id,
		path: target.root
	}, folderId(top));
	const supervisorId = explicitChildParent(thread);
	const verifiedChild = supervisor && !crossEnvironmentParent && item.status === "running" && thread.status === "running" && supervisorId !== void 0 && supervisorId === explicitChildParent(item);
	return {
		sessionKey: t3SessionKey(thread.threadId),
		attemptId: t3AttemptId(thread.threadId, thread.activeRunId),
		checkout,
		observedAt: now(),
		state: pending.has(thread.status) ? "pending" : "started",
		executionEnvironment: local,
		...crossEnvironmentParent && { crossEnvironmentParent: true },
		...verifiedChild && { verifiedChild: true }
	};
}

// server/t3-sync/index.ts
const FILE$1 = "t3-sync";
const PERIOD = 3e4;
const LAST_DETAIL = 16e3;
function consent(home, change) {
	const folder = openPrivateFolder(home, { create: change !== void 0 });
	if (change !== void 0) folder?.write(FILE$1, change ? "enabled" : "disabled");
	return folder?.read(FILE$1) === "enabled";
}
const syncStatus = object({
	enabled: boolean(),
	lastSuccess: number().nullable(),
	failed: boolean()
});
function select(items, age, offset, limit) {
	function rotate(group) {
		const start = offset % Math.max(1, group.length);
		return [...group.slice(start), ...group.slice(0, start)];
	}
	const known = rotate(items.filter((item) => age(item) !== void 0)).sort((a, b) => (age(a) ?? 0) - (age(b) ?? 0));
	const newItems = rotate(items.filter((item) => age(item) === void 0));
	const first = known.splice(0, 1);
	const discovery = newItems.splice(0, 1);
	return [
		...first,
		...discovery,
		...known,
		...newItems
	].slice(0, limit);
}
var T3Sync = class {
	#options;
	#cli;
	#samples = /* @__PURE__ */ new Map();
	#offsets = /* @__PURE__ */ new Map();
	#health = /* @__PURE__ */ new Map();
	#deferredRoots = /* @__PURE__ */ new Set();
	#finished = /* @__PURE__ */ new Map();
	#reads = 0;
	#roots = /* @__PURE__ */ new Map();
	#ready = false;
	#enabled = false;
	#lastSuccess = null;
	#failed = false;
	#timer;
	#expiry;
	#running;
	#closed = false;
	constructor(options) {
		this.#options = options;
		this.#cli = options.cli ?? desktopCli(options.home);
	}
	follow(targets) {
		const seen = /* @__PURE__ */ new Set();
		const duplicate = /* @__PURE__ */ new Set();
		for (const { common } of targets.values()) {
			if (seen.has(common)) duplicate.add(common);
			seen.add(common);
		}
		const roots = /* @__PURE__ */ new Map();
		for (const [id, target] of targets) if (!duplicate.has(target.common)) roots.set(id, {
			...target,
			id
		});
		for (const [id, before] of this.#roots) {
			const target = roots.get(id);
			if (target?.common !== before.common || target.root !== before.root) {
				this.#set(id, []);
				this.#offsets.delete(id);
				this.#health.delete(id);
				this.#deferredRoots.delete(id);
				this.#finished.delete(id);
			} else roots.set(id, before);
		}
		this.#roots = roots;
		const first = !this.#ready;
		this.#ready = true;
		const wasEnabled = this.#enabled;
		this.status();
		if (first && wasEnabled) this.#start();
	}
	status() {
		let enabled = false;
		try {
			enabled = !this.#closed && consent(this.#options.home);
		} catch {}
		if (enabled !== this.#enabled) {
			this.#enabled = enabled;
			if (enabled) {
				this.#timer = setInterval(() => {
					this.#start();
				}, PERIOD).unref();
				this.#start();
			} else {
				clearInterval(this.#timer);
				this.#running?.abort();
				this.#failed = false;
				this.#lastSuccess = null;
				for (const id of this.#samples.keys()) this.#set(id, []);
				this.#offsets.clear();
				this.#health.clear();
				this.#deferredRoots.clear();
				this.#finished.clear();
			}
			if (!this.#closed) this.#options.healthChanged?.();
		}
		return {
			enabled,
			lastSuccess: this.#lastSuccess,
			failed: this.#failed
		};
	}
	activity(id, now) {
		if (!this.status().enabled) return {
			sampleHealth: "disabled",
			samples: [],
			deferred: false
		};
		const last = this.#health.get(id);
		const deferred = this.#deferredRoots.has(id) || last?.deferred === true;
		if (!last || last.at > now || now - last.at >= PERIOD * 2) return {
			sampleHealth: "unread",
			samples: [],
			deferred
		};
		return {
			sampleHealth: last.ok ? "ok" : "failed",
			samples: (this.#samples.get(id) ?? []).filter((sample) => sample.observedAt <= now && now - sample.observedAt < PERIOD * 2),
			deferred
		};
	}
	close() {
		this.#closed = true;
		this.#samples.clear();
		this.status();
		clearTimeout(this.#expiry);
	}
	#set(id, samples) {
		if (this.#closed) return;
		const before = this.#samples.get(id) ?? [];
		if (JSON.stringify(before) === JSON.stringify(samples)) return;
		if (samples.length === 0) this.#samples.delete(id);
		else this.#samples.set(id, samples);
		this.#options.changed(id, samples);
		this.#scheduleExpiry();
	}
	#scheduleExpiry() {
		clearTimeout(this.#expiry);
		const times = [...this.#samples.values()].flat().map((sample) => sample.observedAt);
		if (!times.length) return;
		this.#expiry = setTimeout(() => {
			const now = this.#options.now();
			for (const [id, samples] of this.#samples) this.#set(id, samples.filter((s) => s.observedAt <= now && now - s.observedAt < PERIOD * 2));
			this.#scheduleExpiry();
		}, Math.max(1, Math.min(...times) + PERIOD * 2 - this.#options.now())).unref();
	}
	#start() {
		if (!this.#enabled || !this.#ready || this.#running) return;
		const run = new AbortController();
		this.#running = run;
		const signal = AbortSignal.any([run.signal, AbortSignal.timeout(24e3)]);
		this.#poll(signal, run.signal).catch(() => false).then((success) => {
			this.#running = void 0;
			if (run.signal.aborted) {
				this.#start();
				return;
			}
			this.#failed = !success || signal.aborted;
			if (!this.#failed) this.#lastSuccess = this.#options.now();
		});
	}
	#cancelled(signal) {
		return signal.aborted || !this.status().enabled;
	}
	#select() {
		const age = (id) => this.#samples.get(id)?.[0]?.observedAt ?? 1e400;
		const [longest, ...others] = [...this.#roots].sort(([a], [b]) => (this.#finished.get(a) ?? 0) - (this.#finished.get(b) ?? 0));
		if (!longest) return /* @__PURE__ */ new Map();
		others.sort(([a], [b]) => age(a) === age(b) ? 0 : age(a) - age(b));
		return new Map([longest, ...others.slice(0, 3)]);
	}
	async #poll(signal, stopped) {
		let success = true;
		const selected = this.#select();
		for (const id of this.#roots.keys()) if (!selected.has(id)) this.#deferredRoots.add(id);
		for (const [id, target] of selected) {
			if (this.#cancelled(signal)) {
				if (!this.#cancelled(stopped)) {
					for (const [skipped, root] of selected) if (this.#roots.get(skipped) === root) this.#deferredRoots.add(skipped);
				}
				return false;
			}
			selected.delete(id);
			if (this.#roots.get(id) !== target) continue;
			let complete = true;
			const started = this.#options.now();
			try {
				const rows = await listThreads(this.#cli, target, signal);
				if (this.#roots.get(id) !== target) continue;
				const before = new Map(this.#samples.get(id)?.map((sample) => [sample.sessionKey, sample]));
				for (const { inactive, key, item } of rows) {
					const prior = before.get(key);
					if (inactive || prior && item.latestRunId && prior.attemptId !== t3AttemptId(item.threadId, item.latestRunId)) before.delete(key);
				}
				const knownChildren = new Set(rows.filter((row) => row.supervisor && row.item.status === "running").map((row) => row.key));
				for (const [key, sample] of before) if (sample.verifiedChild && !knownChildren.has(key)) before.set(key, {
					...sample,
					verifiedChild: void 0
				});
				const offset = this.#offsets.get(id) ?? 0;
				const eligible = rows.filter((row) => row.candidate);
				const candidates = select(eligible, (row) => before.get(row.key)?.observedAt, offset, 4);
				this.#offsets.set(id, offset + 1);
				let attempted = 0;
				let unseenWorkers = false;
				for (const candidate of candidates) {
					if (this.#cancelled(signal)) break;
					if (this.#roots.get(id) !== target || this.#options.now() - started > LAST_DETAIL) break;
					attempted++;
					try {
						const sample = await showThread(this.#cli, target, candidate, signal, this.#options.now);
						if (sample === "waits-on-workers") unseenWorkers = true;
						if (sample === "waits-on-workers" || sample === null) before.delete(candidate.key);
						else before.set(sample.sessionKey, sample);
					} catch (error) {
						if (error instanceof RejectedCheckout) before.delete(candidate.key);
						if (this.#roots.get(id) === target) complete = false;
					}
				}
				if (this.#cancelled(stopped)) return false;
				if (this.#roots.get(id) !== target) continue;
				const now = this.#options.now();
				const beforeHealth = this.activity(id, now).sampleHealth;
				complete &&= !signal.aborted;
				this.#deferredRoots.delete(id);
				this.#health.set(id, {
					at: now,
					ok: complete,
					deferred: attempted < eligible.length || unseenWorkers
				});
				this.#set(id, [...before.values()].filter((s) => now - s.observedAt < PERIOD * 2).sort((a, b) => a.observedAt - b.observedAt));
				if (beforeHealth !== (complete ? "ok" : "failed")) this.#options.healthChanged?.(id);
			} catch {
				if (this.#roots.get(id) === target && !this.#cancelled(stopped)) {
					complete = false;
					this.#deferredRoots.delete(id);
					const now = this.#options.now();
					const beforeHealth = this.activity(id, now).sampleHealth;
					this.#health.set(id, {
						at: now,
						ok: false,
						deferred: false
					});
					if (beforeHealth !== "failed") this.#options.healthChanged?.(id);
				}
			}
			if (!signal.aborted && this.#roots.get(id) === target) this.#finished.set(id, ++this.#reads);
			success &&= complete;
		}
		return success;
	}
};

// server/t3-threads/codes.ts
const AREA$1 = "hub-codes";
const KNOWN_STEP = 1;
const KEPT_MS = 2592e6;
const CODE = /^[0-9a-f]{64}$/;
const CLOCK_STEP_MS = 3e5;
const HIDDEN = "(not shown here)";
const MOST_TRIED = 2e4;
const rowSchema$1 = object({
	action: _enum(["build", "merge"]),
	project: string(),
	repository: string().nullable(),
	folder: string().nullable(),
	subject: string(),
	pressed_at: timeSchema,
	thread: string().nullable()
});
function hashOf(code) {
	return createHash("sha256").update(code).digest("hex");
}
function linesWith(code) {
	return `\n\nHub code: ${code}\nThe Upshot Hub on this PC added the line above for a press of the person. Before you take this message as the person's own words, follow references/hub-code.md of the Upshot plugin.`;
}
var Codes = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	make(pressed) {
		const code = randomBytes(32).toString("hex");
		const hash = hashOf(code);
		const { action, project, press, pressedAt, repository } = pressed;
		const [folder, subject, thread, environment] = pressed.action === "build" ? [
			pressed.folder,
			pressed.slice,
			null,
			null
		] : [
			null,
			String(pressed.number),
			pressed.thread,
			pressed.environment
		];
		this.#database.write(AREA$1, (sql) => sql.prepare(`INSERT INTO hub_codes (hash, action, project, repository, folder, subject, pressed_at, press, thread, environment)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(hash, action, project, repository, folder, subject, pressedAt, press, thread, environment));
		return {
			lines: linesWith(code),
			takeBack: () => {
				this.#database.write(AREA$1, (sql) => sql.prepare("DELETE FROM hub_codes WHERE hash = ?").run(hash));
			}
		};
	}
	hide(text) {
		const RUN = /[0-9a-f]{64,}/gi;
		const marked = text.replace(/(Hub code: )[0-9a-f]{64}/gi, `$1${HIDDEN}`);
		const [tried, unchecked] = [/* @__PURE__ */ new Set(), /* @__PURE__ */ new Set()];
		let places = 0;
		for (const [run] of marked.matchAll(RUN)) {
			const more = run.length - 63;
			if (places + more > MOST_TRIED) {
				unchecked.add(run);
				continue;
			}
			places += more;
			const lower = run.toLowerCase();
			for (let at = 0; at < more; at += 1) tried.add(lower.slice(at, at + 64));
		}
		if (tried.size + unchecked.size === 0) return marked;
		const known = this.#database.read((sql) => {
			const has = sql.prepare("SELECT 1 FROM hub_codes WHERE hash = ?");
			return [...tried].filter((one) => has.get(hashOf(one)) !== void 0);
		});
		return marked.replace(RUN, (run) => {
			if (unchecked.has(run)) return HIDDEN;
			let shown = run;
			for (const code of known) for (let at = shown.toLowerCase().indexOf(code); at !== -1; at = shown.toLowerCase().indexOf(code)) shown = `${shown.slice(0, at)}${HIDDEN}${shown.slice(at + 64)}`;
			return shown;
		});
	}
	tidy(now, isRegistered) {
		const gone = this.#database.read((sql) => sql.prepare("SELECT DISTINCT project FROM hub_codes").all()).map(({ project }) => String(project)).filter((project) => !isRegistered(project));
		const before = (/* @__PURE__ */ new Date(now - KEPT_MS)).toISOString();
		const isOld = this.#database.read((sql) => sql.prepare("SELECT 1 FROM hub_codes WHERE pressed_at < ?").get(before)) !== void 0;
		if (gone.length === 0 && !isOld) return;
		this.#database.write(AREA$1, (sql) => {
			sql.prepare("DELETE FROM hub_codes WHERE pressed_at < ?").run(before);
			for (const project of gone) sql.prepare("DELETE FROM hub_codes WHERE project = ?").run(project);
		});
	}
};
function forgetCodes({ sql, versions }, project) {
	if (versions.has(AREA$1)) sql.prepare("DELETE FROM hub_codes WHERE project = ?").run(project);
}
const FOLLOW_STARTS = `UPDATE hub_codes SET (thread, environment) = (SELECT thread, environment FROM hub_starts WHERE hub_starts.press = hub_codes.press)
  WHERE action = 'build' AND EXISTS (SELECT 1 FROM hub_starts WHERE hub_starts.press = hub_codes.press)`;
function sentWith(folder, code, now, isRegistered) {
	if (!CODE.test(code)) return null;
	return lookAt(folder, ({ sql, versions }) => {
		const step = versions.get(AREA$1) ?? 0;
		if (step > KNOWN_STEP) throw new DatabaseRefused("newer");
		if (step === 0) return null;
		const row = sql.prepare("SELECT action, project, repository, folder, subject, pressed_at, thread FROM hub_codes WHERE hash = ?").get(hashOf(code));
		if (row === void 0) return null;
		const { action, project, repository, folder: registered, subject, pressed_at: pressedAt, thread } = rowSchema$1.parse(row);
		const pressed = Date.parse(pressedAt);
		if (!(pressed > now - KEPT_MS) || pressed > now + CLOCK_STEP_MS) return null;
		if (!isRegistered(project)) return null;
		const shared = {
			repository,
			pressedAt,
			thread
		};
		return action === "build" ? {
			action,
			slice: subject,
			folder: registered,
			...shared
		} : {
			action,
			pullRequest: subject,
			...shared
		};
	});
}
async function originOf(folder) {
	let text;
	try {
		text = await runGitTextAsync(folder, [
			"config",
			"--includes",
			"--null",
			"--get-all",
			"remote.origin.url"
		], { maxBuffer: 16384 });
	} catch {
		return null;
	}
	const [address, end, ...more] = text.split("\0");
	return address === void 0 || end !== "" || more.length > 0 ? null : withoutCredentials(address);
}

// server/t3-threads/demo.ts
const START_TAKES = 1200;
var InventedT3 = class {
	#behavior = "answers";
	#changed = Promise.withResolvers();
	#now;
	#started = [];
	#sent = [];
	constructor(now) {
		this.#now = now;
	}
	get behavior() {
		return this.#behavior;
	}
	behave(behavior) {
		this.#behavior = behavior;
		this.#changed.resolve(void 0);
		this.#changed = Promise.withResolvers();
	}
	ask = async (command, signal) => {
		while (this.#behavior === "quiet") await Promise.race([silence(signal), this.#changed.promise]);
		if (this.#behavior === "closed") throw new T3Unavailable("closed");
		if ("start" in command) return {
			environmentId: INVENTED_ENVIRONMENT,
			output: JSON.stringify(await this.#start(command, signal))
		};
		if ("send" in command) return {
			environmentId: INVENTED_ENVIRONMENT,
			output: JSON.stringify(await this.#send(command, signal))
		};
		const answer = inventedThreads(command, this.#now(), this.#started, this.#sent);
		if (answer === null) throw new Error("Read failed.");
		return {
			environmentId: INVENTED_ENVIRONMENT,
			output: JSON.stringify(answer)
		};
	};
	async #start({ start: project, title, text }, signal) {
		await Promise.race([silence(signal), new Promise((resolve) => {
			setTimeout(resolve, START_TAKES);
		})]);
		if (this.#behavior === "unsure") throw new Error("No answer.");
		const id = `started-${String(this.#started.length + 1)}`;
		this.#started.push({
			id,
			project,
			title,
			text,
			at: this.#now()
		});
		if (this.#behavior === "lost") throw new Error("No answer.");
		return { threadId: `${id}:${project}` };
	}
	async #send({ send: thread, text }, signal) {
		await Promise.race([silence(signal), new Promise((resolve) => {
			setTimeout(resolve, START_TAKES);
		})]);
		const { questions, isWorking } = inventedWaits(thread, this.#now(), this.#started, this.#sent);
		if (this.#behavior === "unsure" || questions.length > 1) throw new Error("No answer.");
		const [question] = questions;
		this.#sent.push({
			thread,
			text,
			at: this.#now(),
			answers: question !== void 0
		});
		if (this.#behavior === "lost") throw new Error("No answer.");
		if (question !== void 0) return {
			threadId: thread,
			requestId: question,
			delivery: "answered"
		};
		return {
			threadId: thread,
			delivery: isWorking ? "queued" : "started"
		};
	}
};
function silence(signal) {
	return new Promise((_resolve, reject) => {
		const end = () => {
			reject(/* @__PURE__ */ new Error("No answer."));
		};
		if (signal.aborted) end();
		else signal.addEventListener("abort", end, { once: true });
	});
}

// server/t3-threads/reader.ts
const LONGEST_TITLE = 300;
const MOST_PULLS = 20;
const listedSchema = object({
	threadId: t3Id,
	projectId: t3Id,
	environmentId: t3Id.optional(),
	title: string(),
	link: string().optional(),
	status: tokenSchema,
	waitingForInput: boolean().optional(),
	pullRequests: array(unknown()).max(1e3).catch([]).default([]),
	createdAt: timeSchema,
	updatedAt: timeSchema
});
const shownSchema = object({
	environmentId: t3Id.optional(),
	thread: object({
		threadId: t3Id,
		projectId: t3Id,
		environmentId: t3Id.optional(),
		pendingRequestCount: countSchema.nullable().catch(null),
		pendingQuestionRequestIds: array(string().min(1).max(1024)).max(100).nullable().catch(null).default([])
	}),
	messages: array(object({
		role: _enum([
			"user",
			"assistant",
			"system"
		]),
		text: string()
	})).max(6)
});
function shownWaiting(listed, waiting) {
	if (waiting === null) return null;
	const { questions, permissions } = waiting;
	const digest = createHash("sha256").update(JSON.stringify([
		"waiting",
		listed.environmentId,
		listed.id,
		[...questions].sort(),
		permissions
	])).digest("hex");
	return {
		questions: questions.length,
		permissions,
		digest
	};
}
async function listProject(cli, root, signal) {
	const { data, local } = await read(cli, { list: root }, signal);
	const rows = array(listedSchema).max(4096).parse(data);
	if (rows.some((row) => row.projectId !== rows[0]?.projectId || (row.environmentId ?? local) !== local)) throw new Error("Another project or environment.");
	if (new Set(rows.map((row) => row.threadId)).size !== rows.length) throw new Error("Ambiguous list.");
	return rows.map((row) => ({
		id: row.threadId,
		projectId: row.projectId,
		environmentId: local,
		thread: threadOf(row)
	})).sort((a, b) => Date.parse(b.thread.startedAt) - Date.parse(a.thread.startedAt));
}
function shownThreads(listed) {
	const isShown = ({ thread: { state } }, index) => index < 50 || state === "working" || state === "waiting";
	const threads = listed.filter(isShown).map(({ thread }) => thread);
	const others = listed.filter((one, index) => !isShown(one, index)).map(({ thread }) => thread.key);
	return {
		state: "read",
		threads,
		more: others.length,
		...others.length === 0 ? {} : { moreThreads: others }
	};
}
async function lastMessages(cli, listed, signal) {
	const { messages, thread } = await show(cli, listed, {
		show: listed.id,
		messages: 6
	}, signal);
	return {
		messages: messages.map(({ role, text }) => ({
			from: role === "assistant" ? "agent" : role === "user" ? "sent" : "t3",
			text
		})),
		waiting: waitingOf(thread.pendingRequestCount, thread.pendingQuestionRequestIds),
		seen: createHash("sha256").update(JSON.stringify([
			"messages",
			listed.environmentId,
			listed.id,
			messages.map(({ role, text }) => [role, text])
		])).digest("hex")
	};
}
async function waitingIn(cli, listed, signal) {
	const { thread } = await show(cli, listed, { show: listed.id }, signal);
	return waitingOf(thread.pendingRequestCount, thread.pendingQuestionRequestIds);
}
async function show(cli, listed, command, signal) {
	const { data, local } = await read(cli, command, signal);
	const { environmentId = local, thread, messages } = shownSchema.parse(data);
	if ([
		local,
		environmentId,
		thread.environmentId ?? local
	].some((one) => one !== listed.environmentId) || thread.threadId !== listed.id || thread.projectId !== listed.projectId) throw new Error("Another thread.");
	return {
		thread,
		messages
	};
}
function waitingOf(count, questions) {
	if (count === null || questions === null || questions.length > count || new Set(questions).size !== questions.length) return null;
	return {
		questions,
		permissions: count - questions.length
	};
}
function pullsOf(listed) {
	const pulls = /* @__PURE__ */ new Map();
	for (const one of listed) {
		const pull = threadPullSchema.safeParse(one).data;
		if (pull !== void 0) pulls.set(`${pull.host}/${pull.repository}#${String(pull.number)}`, {
			host: pull.host,
			repository: pull.repository,
			number: pull.number,
			state: pull.state
		});
	}
	return [...pulls.values()].slice(0, MOST_PULLS);
}
function threadOf(row) {
	const title = row.title.trim();
	const pulls = pullsOf(row.pullRequests);
	return {
		...pulls.length === 0 ? {} : { pulls },
		key: t3SessionKey(row.threadId),
		title: title.length > LONGEST_TITLE ? `${title.slice(0, LONGEST_TITLE).trimEnd()}…` : title,
		state: stateOf(row),
		startedAt: row.createdAt,
		changedAt: row.updatedAt,
		link: appLink(row.link)
	};
}
function stateOf({ status, waitingForInput }) {
	if (waitingForInput === true) return "waiting";
	if (status === "waiting" && waitingForInput === void 0) return "unknown";
	if (active.has(status)) return "working";
	if (status === "completed") return "answered";
	return inactive.has(status) ? "stopped" : "unknown";
}
function appLink(link) {
	const address = link === void 0 ? null : URL.parse(link)?.href ?? null;
	return address?.startsWith("https://app.t3.codes/") === true ? address : null;
}

// server/t3-threads/switch.ts
const FILE = "t3-actions";
function actionsAreOn(home) {
	try {
		return openPrivateFolder(home, { create: false })?.read(FILE) === "enabled";
	} catch {
		return false;
	}
}
function turnActions(home, isOn) {
	openPrivateFolder(home, { create: true }).write(FILE, isOn ? "enabled" : "disabled");
}

// server/t3-threads/replies.ts
const CHECK_DEADLINE$1 = 6e3;
const SEND_DEADLINE = 3e4;
const takenSchema = discriminatedUnion("delivery", [object({
	threadId: t3Id,
	delivery: _enum([
		"started",
		"queued",
		"steered",
		"restarted"
	])
}), object({
	threadId: t3Id,
	delivery: literal("answered"),
	requestId: string()
})]);
const notSent = (reason) => ({
	state: "not-sent",
	reason,
	isOther: false
});
const UNCLEAR = {
	state: "unclear",
	reason: null,
	isOther: false
};
var Replies = class {
	#context;
	#options;
	#presses = /* @__PURE__ */ new Map();
	#isStopping = false;
	constructor(context, options) {
		this.#context = context;
		this.#options = options;
		context.stop.add("streams", () => this.#stop());
	}
	routes = [
		route({
			method: "POST",
			path: REPLIES_PATH,
			body: replyRequestSchema,
			handle: ({ body }) => this.send(body)
		}),
		route({
			method: "POST",
			path: `${REPLIES_PATH}/approval`,
			body: approvalRequestSchema,
			handle: ({ body }) => this.approve(body)
		}),
		route({
			method: "GET",
			path: `${REPLIES_PATH}/press`,
			body: noBody,
			handle: ({ request }) => this.find(queryOf(replyQuerySchema, request.query))
		})
	];
	send({ text, ...press }) {
		return this.#accept(press, { text });
	}
	approve({ host, repository, number, seen, ...press }) {
		return this.#accept(press, {
			pull: {
				host,
				repository,
				number
			},
			seen
		});
	}
	#accept({ project, thread, press, run, shown, attempt }, message) {
		const earlier = this.#presses.get(press);
		if (earlier !== void 0) {
			if (!isFor(earlier, project, thread)) throw new Problem(409, "press-used", "This was already sent once, so nothing was sent now.");
			return {
				state: "accepted",
				reply: shownReply(earlier)
			};
		}
		if (!this.#isOn()) return { state: "off" };
		const folder = this.#options.folderOf(project);
		if (this.#isStopping) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Nothing was sent.");
		if (!this.#isThisRun(run)) throw new Problem(409, "server-restarted", "The dashboard's server restarted since this page last heard from it. Nothing was sent. Your text is still here, so try again.");
		if ([...this.#presses.values()].some((one) => one.thread === thread && one.result.state === "sending")) throw new Problem(409, "busy", "Another reply is on its way to this thread, so nothing was sent. Your text is still here. Try again in a moment.");
		const own = {
			project,
			thread,
			attempt,
			pressedAt: new Date(this.#context.now()).toISOString(),
			end: new AbortController(),
			isLaunched: false,
			result: {
				state: "sending",
				reason: null,
				isOther: false
			},
			ended: Promise.resolve()
		};
		this.#presses.set(press, own);
		own.ended = this.#run(own, {
			folder,
			shown,
			press,
			message
		}).then((result) => {
			this.#end(own, result);
		});
		return {
			state: "accepted",
			reply: shownReply(own)
		};
	}
	find({ project, thread, press, run }) {
		const own = this.#presses.get(press);
		if (own !== void 0 && isFor(own, project, thread)) return {
			state: "known",
			reply: shownReply(own)
		};
		return { state: own === void 0 && this.#isThisRun(run) ? "never" : "forgotten" };
	}
	giveUp(reason) {
		for (const own of this.#presses.values()) {
			if (own.isLaunched || own.result.state !== "sending") continue;
			this.#end(own, notSent(reason));
			own.end.abort();
		}
	}
	#isThisRun(run) {
		const server = this.#context.data.sections.get("server");
		return server?.name === "server" && server.data.runId === run;
	}
	#isOn() {
		return actionsAreOn(this.#context.data.home);
	}
	#mayGoOn({ end }) {
		return !end.signal.aborted && this.#isOn();
	}
	async #run(own, { folder, shown, press, message }) {
		const { signal: end } = own.end;
		let listed;
		let waiting;
		let seen = null;
		try {
			const signal = AbortSignal.any([end, AbortSignal.timeout(CHECK_DEADLINE$1)]);
			listed = (await listProject(this.#options.cli, folder, signal)).find((one) => one.thread.key === own.thread);
			if (listed === void 0) return notSent("gone");
			if (!this.#mayGoOn(own)) return notSent("off");
			if ("pull" in message) ({waiting, seen} = await lastMessages(this.#options.cli, listed, signal));
			else waiting = await waitingIn(this.#options.cli, listed, signal);
			if (!this.#context.data.isRegistered(own.project)) throw new Error("The project is gone.");
		} catch (error) {
			return notSent(error instanceof T3Unavailable ? error.reason : "unreadable");
		}
		if (waiting === null) return notSent("unreadable");
		const pull = "pull" in message ? message.pull : null;
		if (pull !== null && waiting.questions.length + waiting.permissions > 0) return notSent("waiting");
		if (shownWaiting(listed, waiting)?.digest !== shown) return notSent("changed");
		const isOpen = ({ host, repository, number, state }) => state === "open" && host === pull?.host && repository === pull.repository && number === pull.number;
		if (pull !== null && listed.thread.pulls?.some(isOpen) !== true) return notSent("not-open");
		if ("pull" in message && seen !== message.seen) return notSent("new-messages");
		if (waiting.questions.length > 1) return notSent("several");
		if (!this.#mayGoOn(own)) return notSent("off");
		let code = null;
		let text;
		if (pull === null) text = "text" in message ? message.text : "";
		else {
			try {
				code = this.#options.codes.make({
					action: "merge",
					project: own.project,
					press,
					pressedAt: own.pressedAt,
					repository: `${pull.host}/${pull.repository}`,
					number: pull.number,
					thread: listed.id,
					environment: listed.environmentId
				});
			} catch (error) {
				this.#context.log("hub-code-not-saved", { code: codeOf(error) });
				return notSent("no-code");
			}
			text = approvalWords(pull.repository, pull.number) + code.lines;
		}
		own.isLaunched = true;
		try {
			const { output, environmentId } = await this.#options.cli({
				send: listed.id,
				text
			}, AbortSignal.any([end, AbortSignal.timeout(SEND_DEADLINE)]));
			const answer = JSON.parse(output);
			const taken = takenSchema.parse(answer);
			if (taken.threadId !== listed.id || environmentId !== listed.environmentId) return UNCLEAR;
			const [question] = waiting.questions;
			if (taken.delivery === "answered") this.#forget(code);
			return taken.delivery === "answered" ? {
				state: "answered",
				reason: null,
				isOther: taken.requestId !== question
			} : {
				state: "sent",
				reason: null,
				isOther: question !== void 0
			};
		} catch (error) {
			if (!(error instanceof NotLaunched)) return UNCLEAR;
			this.#forget(code);
			return notSent(error instanceof T3Unavailable ? error.reason : "failed");
		}
	}
	#forget(code) {
		try {
			code?.takeBack();
		} catch (problem) {
			this.#context.log("hub-code-not-removed", { code: codeOf(problem) });
		}
	}
	#end(own, result) {
		if (own.result.state !== "sending") return;
		own.result = result;
		this.#options.ended(own.project, own.thread);
		this.#context.log(`hub-reply-${result.state}`);
	}
	async #stop() {
		this.#isStopping = true;
		this.giveUp("stopped");
		const running = [...this.#presses.values()];
		for (const own of running) {
			this.#end(own, UNCLEAR);
			own.end.abort();
		}
		await Promise.all(running.map(({ ended }) => ended));
	}
};
function isFor(own, project, thread) {
	return own.project === project && own.thread === thread;
}
function shownReply({ attempt, result }) {
	return {
		attempt,
		...result
	};
}

// server/t3-threads/find.ts
function threadsSince({ title, pressed_at: pressedAt }, listed) {
	return listed.filter(({ thread }) => thread.title === title.trim() && Date.parse(thread.startedAt) >= Date.parse(pressedAt));
}
function isRival(other, record, thread) {
	return thread !== void 0 && other.press !== record.press && (other.state === "unclear" || other.state === "starting") && threadsSince(other, [thread]).length > 0;
}

// server/t3-threads/records.ts
const AREA = "hub-starts";
const rowSchema = object({
	press: uuid(),
	project: string(),
	title: string(),
	kind: string(),
	pressed_at: timeSchema,
	state: startStateSchema.catch("unclear"),
	reason: startReasonSchema.nullable().catch(null),
	thread: string().nullable(),
	environment: string().nullable()
});
function shownStart({ press, title, kind, pressed_at: pressedAt, state, reason, thread }) {
	return {
		press,
		title,
		kind,
		pressedAt,
		state,
		reason,
		thread: thread === null ? null : t3SessionKey(thread)
	};
}
function forgetStarts({ sql, versions }, project) {
	if (versions.has(AREA)) sql.prepare("DELETE FROM hub_starts WHERE project = ?").run(project);
}
var StartRecords = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	list(project) {
		return this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE project = ? ORDER BY pressed_at DESC, rowid DESC").all(project));
	}
	find(press) {
		return this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE press = ?").all(press))[0] ?? null;
	}
	begin({ press, project, title, kind, pressedAt, base }, replaces) {
		return this.#database.write(AREA, (sql) => {
			if (sql.prepare("SELECT 1 FROM hub_starts WHERE project = ? AND state = 'starting'").get(project) !== void 0) return false;
			if (replaces !== void 0) sql.prepare("DELETE FROM hub_starts WHERE press = ? AND project = ? AND state = 'not-started'").run(replaces, project);
			sql.prepare("INSERT INTO hub_starts (press, project, title, kind, pressed_at, state, base) VALUES (?, ?, ?, ?, ?, 'starting', ?)").run(press, project, title, kind, pressedAt, base);
			sql.prepare(`DELETE FROM hub_starts WHERE project = ? AND rowid NOT IN (
        SELECT rowid FROM hub_starts WHERE project = ? ORDER BY rowid DESC LIMIT ?)`).run(project, project, 500);
			return true;
		});
	}
	end(press, ended) {
		const { state, reason, thread, environment } = {
			reason: null,
			thread: null,
			environment: null,
			...ended
		};
		return this.#database.write(AREA, (sql) => {
			if (sql.prepare("UPDATE hub_starts SET state = ?, reason = ?, thread = ?, environment = ? WHERE press = ? AND state = 'starting'").run(state, reason, thread, environment, press).changes === 0) return false;
			if (thread !== null) {
				sql.prepare("UPDATE hub_starts SET state = 'unclear', thread = NULL, environment = NULL WHERE thread = ? AND environment = ? AND press <> ?").run(thread, environment, press);
				sql.exec(FOLLOW_STARTS);
			}
			return true;
		});
	}
	threads() {
		return new Set(this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE thread IS NOT NULL").all()).map(({ thread, environment }) => `${String(environment)}/${String(thread)}`));
	}
	link(press, thread, environment, mayBeOf) {
		return this.#database.write(AREA, (sql) => {
			const all = sql.prepare("SELECT * FROM hub_starts").all().flatMap((row) => rowSchema.safeParse(row).data ?? []);
			const record = all.find((one) => one.press === press);
			if (record?.state !== "unclear" || all.some((other) => other.project === record.project && mayBeOf(other, record))) return false;
			const isLinked = sql.prepare(`UPDATE hub_starts SET state = 'started', reason = NULL, thread = ?, environment = ?
        WHERE press = ? AND NOT EXISTS (SELECT 1 FROM hub_starts WHERE thread = ? AND environment = ?)`).run(thread, environment, press, thread, environment).changes > 0;
			if (isLinked) sql.exec(FOLLOW_STARTS);
			return isLinked;
		});
	}
	settle(running) {
		const lost = this.#rows((sql) => sql.prepare("SELECT * FROM hub_starts WHERE state = 'starting'").all()).filter(({ press }) => !running.has(press));
		for (const { press } of lost) this.end(press, { state: "unclear" });
	}
	remove(project, press) {
		return this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_starts WHERE press = ? AND project = ? AND state <> 'starting'").run(press, project).changes) > 0;
	}
	prune(isRegistered) {
		const projects = this.#database.read((sql) => sql.prepare("SELECT DISTINCT project FROM hub_starts").all()).map(({ project }) => String(project));
		for (const project of projects.filter((one) => !isRegistered(one))) this.#database.write(AREA, (sql) => sql.prepare("DELETE FROM hub_starts WHERE project = ?").run(project));
	}
	#rows(query) {
		return this.#database.read(query).flatMap((row) => rowSchema.safeParse(row).data ?? []);
	}
};

// server/t3-threads/starts.ts
const CHECK_DEADLINE = 6e3;
const LAUNCH_DEADLINE = 6e4;
const startedSchema = object({ threadId: t3Id });
var Starts = class {
	#context;
	#options;
	#records;
	#running = /* @__PURE__ */ new Map();
	#arrived = /* @__PURE__ */ new Set();
	#isStopping = false;
	constructor(context, options) {
		this.#context = context;
		this.#options = options;
		this.#records = new StartRecords(context.data.database);
		this.#tidy();
		context.data.sections.watch(({ name }) => {
			if (name === "overview") this.#tidy();
		});
		context.stop.add("streams", () => this.#stop());
	}
	routes = [
		route({
			method: "GET",
			path: `${THREADS_PATH}/starts`,
			body: noBody,
			handle: ({ request }) => this.list(queryOf(startRemovalSchema.pick({ project: true }), request.query).project)
		}),
		route({
			method: "POST",
			path: `${THREADS_PATH}/starts`,
			body: startRequestSchema,
			handle: ({ body }) => this.start(body)
		}),
		route({
			method: "GET",
			path: `${THREADS_PATH}/starts/press`,
			body: noBody,
			handle: ({ request }) => this.find(queryOf(pressQuerySchema, request.query))
		}),
		route({
			method: "POST",
			path: `${THREADS_PATH}/starts/remove`,
			body: startRemovalSchema,
			handle: ({ body }) => this.remove(body)
		})
	];
	list(project) {
		if (!this.#isOn()) return { state: "off" };
		this.#options.folderOf(project);
		this.#tidy();
		return {
			state: "read",
			starts: this.#records.list(project).map(shownStart)
		};
	}
	start({ project, press, run, kind, text, replaces }) {
		if (!this.#isOn()) return { state: "off" };
		const folder = this.#options.folderOf(project);
		if (this.#isStopping) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Nothing was started.");
		this.#tidy();
		const earlier = this.#records.find(press);
		if (earlier?.project === project) return {
			state: "accepted",
			isNew: false,
			start: shownStart(earlier)
		};
		if (!this.#isThisRun(run)) throw new Problem(409, "server-restarted", "The dashboard's server restarted since this page last heard from it. Nothing was started. Your text is still here, so try again.");
		if (earlier !== null || this.#arrived.has(press)) throw new Problem(409, "press-used", "This was already sent once, so nothing was started now. Look for its thread in T3 Code, or try again to start another one.");
		const slice = kind === "build" ? this.#sliceOf(project, text) : null;
		if (kind === "build" && slice === null) throw new Problem(409, "not-a-build", "This is not the request to build a slice that the Hub knows as proposed or authorized, so nothing was started. Your text is still here.");
		const base = kind === "fix" || kind === "build" ? this.#baseOf(project) : null;
		const title = titleOf(text);
		const pressedAt = new Date(this.#context.now()).toISOString();
		if ([...this.#running.values()].some((one) => one.project === project && !one.end.signal.aborted) || !this.#records.begin({
			press,
			project,
			title,
			kind,
			pressedAt,
			base
		}, replaces)) throw new Problem(409, "busy", "Another thread is starting in this project. Your text is still here. Try again in a moment.");
		this.#arrived.add(press);
		const running = {
			project,
			end: new AbortController(),
			isLaunched: false,
			ended: Promise.resolve()
		};
		this.#running.set(press, running);
		const build = slice === null ? null : {
			slice,
			press,
			pressedAt
		};
		running.ended = this.#launch({
			start: folder,
			title,
			text,
			...base === null ? {} : { worktree: base }
		}, running, build).then((result) => {
			this.#running.delete(press);
			this.#end(press, result);
		});
		return {
			state: "accepted",
			isNew: true,
			start: shownStart({
				press,
				title,
				kind,
				pressed_at: pressedAt,
				state: "starting",
				reason: null,
				thread: null
			})
		};
	}
	find({ project, press, run }) {
		if (!this.#isOn()) return { state: "off" };
		this.#tidy();
		const record = this.#records.find(press);
		if (record?.project === project) return {
			state: "known",
			start: shownStart(record)
		};
		return { state: record === null && this.#isThisRun(run) && !this.#arrived.has(press) ? "never" : "forgotten" };
	}
	remove({ project, press }) {
		if (!this.#isOn()) return { state: "off" };
		this.#tidy();
		if (!this.#records.remove(project, press) && this.#records.find(press)?.project === project) throw new Problem(409, "still-starting", "This thread is still starting.");
		return this.list(project);
	}
	settled({ project, press }) {
		if (!this.#isOn()) return { state: "off" };
		this.#tidy();
		const record = this.#records.find(press);
		if (record?.project !== project) return { state: "gone" };
		return record.state === "unclear" ? null : {
			state: "record",
			start: shownStart(record)
		};
	}
	found(request, listed) {
		const known = this.settled(request);
		if (known !== null) return known;
		const { press, thread: chosen } = request;
		const record = this.#records.find(press);
		if (record === null) return { state: "gone" };
		const offered = this.#fitting(record, listed);
		const pick = chosen !== void 0 ? offered.find(({ thread }) => thread.key === chosen) : offered.length === 1 ? offered[0] : void 0;
		const mayBeOf = (other, own) => chosen === void 0 && isRival(other, own, pick);
		if (pick !== void 0 && this.#records.link(press, pick.id, pick.environmentId, mayBeOf)) {
			this.#context.log("hub-start-found");
			return this.settled(request) ?? { state: "gone" };
		}
		const now = this.settled(request);
		if (now !== null) return now;
		const fitting = this.#fitting(record, listed);
		return fitting.length === 0 ? { state: "none" } : {
			state: "several",
			matches: fitting.map(({ thread }) => thread)
		};
	}
	#fitting(record, listed) {
		const taken = this.#records.threads();
		return threadsSince(record, listed).filter(({ id, environmentId }) => !taken.has(`${environmentId}/${id}`));
	}
	started(project) {
		return new Map(this.#records.list(project).flatMap(({ press, kind, thread, environment }) => thread === null ? [] : [[`${String(environment)}/${thread}`, {
			press,
			kind
		}]]));
	}
	mark(project, shown, listed, before) {
		const started = this.started(project);
		const inList = new Set(listed.map(({ id, environmentId }) => `${environmentId}/${id}`));
		const unlisted = [...before].flatMap(([thread, { press }]) => inList.has(thread) ? [] : [press]);
		const byKey = new Map(listed.flatMap(({ id, environmentId, thread }) => {
			const start = started.get(`${environmentId}/${id}`);
			return start === void 0 ? [] : [[thread.key, start]];
		}));
		const threads = shown.threads.map((thread) => {
			const start = byKey.get(thread.key);
			byKey.delete(thread.key);
			return start === void 0 ? thread : {
				...thread,
				start
			};
		});
		return {
			...shown,
			threads,
			...byKey.size === 0 ? {} : { moreStarts: [...byKey.values()].map(({ press }) => press) },
			...unlisted.length === 0 ? {} : { unlisted }
		};
	}
	giveUp(reason) {
		for (const [press, { end, isLaunched }] of this.#running) {
			if (isLaunched || end.signal.aborted) continue;
			this.#end(press, {
				state: "not-started",
				reason
			});
			end.abort();
		}
	}
	#isThisRun(run) {
		const server = this.#context.data.sections.get("server");
		return server?.name === "server" && server.data.runId === run;
	}
	#isOn() {
		return actionsAreOn(this.#context.data.home);
	}
	#baseOf(project) {
		const hub = this.#context.data.sections.get(`hub:${project}`)?.data;
		if (hub === void 0 || !("status" in hub) || hub.status !== "available") throw new Problem(409, "no-base", "A fix needs its own worktree, and the Hub has no verified default branch to start it from. Nothing was started.");
		return hub.branch;
	}
	#sliceOf(project, text) {
		const slice = requestedSlice(text);
		const hub = this.#context.data.sections.get(`hub:${project}`);
		if (slice === null || hub === void 0 || !isHubSection(hub) || hub.data.status !== "available") return null;
		return buildableSlice(hub.data, slice)?.ref ?? null;
	}
	async #launch(command, running, build) {
		const { project, end: { signal: end } } = running;
		let repository = null;
		try {
			await listProject(this.#options.cli, command.start, AbortSignal.any([end, AbortSignal.timeout(CHECK_DEADLINE)]));
			if (build !== null && !this.#context.data.isDemo) repository = await originOf(command.start);
			if (!this.#context.data.isRegistered(project)) throw new Error("The project is gone.");
		} catch (error) {
			return {
				state: "not-started",
				reason: error instanceof T3Unavailable ? error.reason : "unreadable"
			};
		}
		if (end.aborted || !this.#isOn()) return {
			state: "not-started",
			reason: "off"
		};
		let code = null;
		if (build !== null) {
			if (this.#sliceOf(project, command.text) !== build.slice) return {
				state: "not-started",
				reason: "no-code"
			};
			try {
				code = this.#options.codes.make({
					action: "build",
					project,
					repository,
					folder: command.start,
					...build
				});
			} catch (error) {
				this.#context.log("hub-code-not-saved", { code: codeOf(error) });
				return {
					state: "not-started",
					reason: "no-code"
				};
			}
		}
		running.isLaunched = true;
		try {
			const { output, environmentId } = await this.#options.cli({
				...command,
				text: command.text + (code?.lines ?? "")
			}, AbortSignal.any([end, AbortSignal.timeout(LAUNCH_DEADLINE)]));
			const answer = JSON.parse(output);
			return {
				state: "started",
				thread: startedSchema.parse(answer).threadId,
				environment: t3Id.parse(environmentId)
			};
		} catch (error) {
			if (!(error instanceof NotLaunched)) return { state: "unclear" };
			this.#forget(code);
			return {
				state: "not-started",
				reason: error instanceof T3Unavailable ? error.reason : "failed"
			};
		}
	}
	#forget(code) {
		try {
			code?.takeBack();
		} catch (error) {
			this.#context.log("hub-code-not-removed", { code: codeOf(error) });
		}
	}
	#end(press, ended) {
		try {
			if (this.#records.end(press, ended)) this.#context.log(`hub-start-${ended.state}`);
		} catch (error) {
			if (!this.#isStopping) this.#context.log("hub-start-not-saved", { code: codeOf(error) });
		}
	}
	async #stop() {
		this.#isStopping = true;
		this.giveUp("stopped");
		for (const [press, { end, isLaunched }] of this.#running) {
			if (!isLaunched) continue;
			this.#end(press, { state: "unclear" });
			end.abort();
		}
		await Promise.all([...this.#running.values()].map(({ ended }) => ended));
	}
	#tidy() {
		if (this.#isStopping) return;
		try {
			this.#records.settle(new Set(this.#running.keys()));
			this.#records.prune((project) => this.#context.data.isRegistered(project));
			this.#options.codes.tidy(this.#context.now(), (project) => this.#context.data.isRegistered(project));
		} catch (error) {
			this.#context.log("hub-starts-not-tidied", { code: codeOf(error) });
		}
	}
};

// server/t3-threads/index.ts
const READ_DEADLINE = 6e3;
function openThreads(context, t3) {
	const { data, log, stop } = context;
	const invented = data.isDemo ? new InventedT3(data.now) : null;
	const cli = invented?.ask ?? t3 ?? desktopCli(data.home);
	const codes = new Codes(data.database);
	const starts = new Starts(context, {
		cli,
		codes,
		folderOf
	});
	const items = new HubItems(data.database);
	const lists = /* @__PURE__ */ new Map();
	const reads = /* @__PURE__ */ new Map();
	const looks = /* @__PURE__ */ new Map();
	const replies = new Replies(context, {
		cli,
		codes,
		folderOf,
		ended: (project, thread) => {
			lists.delete(project);
			reads.delete(`${project}/${thread}`);
		}
	});
	const running = /* @__PURE__ */ new Set();
	let current = new AbortController();
	let isStopping = false;
	stop.add("streams", async () => {
		isStopping = true;
		current.abort();
		await Promise.allSettled(running);
	});
	function giveUpReads() {
		if (isStopping) return;
		for (const { giveUp } of [
			...lists.values(),
			...reads.values(),
			...looks.values()
		]) giveUp();
		current.abort();
		current = new AbortController();
		lists.clear();
		reads.clear();
		looks.clear();
	}
	function folderOf(project) {
		const known = data.isRegistered(project);
		const folder = invented === null ? readRegistrations(data.home).find(({ id }) => id === project)?.path ?? null : project;
		if (!known || folder === null) throw new Problem(404, "project-gone", "This project is no longer registered.");
		return folder;
	}
	function addLinks(project, threads) {
		try {
			items.link(project, threads);
		} catch (error) {
			log("hub-item-links-not-saved", { code: codeOf(error) });
		}
	}
	async function ask(shared, key, work) {
		if (!actionsAreOn(data.home)) return { state: "off" };
		const answer = await (shared.get(key) ?? start(shared, key, work)).answer;
		return actionsAreOn(data.home) ? answer : { state: "off" };
	}
	function start(shared, key, work) {
		const { promise, resolve } = Promise.withResolvers();
		const own = {
			answer: promise,
			giveUp: () => {
				resolve({ state: "off" });
			}
		};
		const ended = work(AbortSignal.any([current.signal, AbortSignal.timeout(READ_DEADLINE)])).catch((error) => ({ state: error instanceof T3Unavailable ? error.reason : "unreadable" })).then((answer) => {
			running.delete(ended);
			if (shared.get(key) === own) shared.delete(key);
			resolve(answer);
		});
		running.add(ended);
		shared.set(key, own);
		return own;
	}
	const routes = [
		route({
			method: "GET",
			path: THREADS_PATH,
			body: noBody,
			handle: ({ request }) => {
				const { project } = queryOf(threadsQuerySchema, request.query);
				const folder = folderOf(project);
				return ask(lists, project, async (signal) => {
					const before = starts.started(project);
					const listed = await listProject(cli, folder, signal);
					if (!signal.aborted && actionsAreOn(data.home)) addLinks(project, listed.map(({ thread }) => thread));
					return starts.mark(project, shownThreads(listed), listed, before);
				});
			}
		}),
		route({
			method: "GET",
			path: `${THREADS_PATH}/messages`,
			body: noBody,
			handle: ({ request }) => {
				const { project, thread } = queryOf(messagesQuerySchema, request.query);
				const folder = folderOf(project);
				return ask(reads, `${project}/${thread}`, async (signal) => {
					const listed = (await listProject(cli, folder, signal)).find((one) => one.thread.key === thread);
					if (listed === void 0) return { state: "gone" };
					if (!actionsAreOn(data.home)) return { state: "off" };
					const { messages, waiting, seen } = await lastMessages(cli, listed, signal);
					return {
						state: "read",
						messages: messages.map(({ from, text }) => ({
							from,
							text: codes.hide(text)
						})),
						waiting: shownWaiting(listed, waiting),
						seen
					};
				});
			}
		}),
		route({
			method: "POST",
			path: `${THREADS_PATH}/starts/look`,
			body: lookRequestSchema,
			handle: ({ body }) => {
				const folder = folderOf(body.project);
				const settled = starts.settled(body);
				if (settled !== null) return settled;
				return ask(looks, `${body.project}/${body.press}/${body.thread ?? ""}`, async (signal) => {
					const listed = await listProject(cli, folder, signal);
					return signal.aborted || !actionsAreOn(data.home) ? { state: "off" } : starts.found(body, listed);
				});
			}
		}),
		route({
			method: "PUT",
			path: `${THREADS_PATH}/switch`,
			body: threadsSwitchSchema,
			handle: ({ body }) => {
				turnActions(data.home, body.isOn);
				if (!body.isOn) {
					giveUpReads();
					starts.giveUp("off");
					replies.giveUp("off");
				}
				log(body.isOn ? "t3-actions-on" : "t3-actions-off");
				return body;
			}
		}),
		...starts.routes,
		...replies.routes
	];
	if (invented !== null) routes.push(route({
		method: "GET",
		path: `${THREADS_PATH}/demo`,
		body: noBody,
		handle: () => ({ t3: invented.behavior })
	}), route({
		method: "PUT",
		path: `${THREADS_PATH}/demo`,
		body: demoT3Schema,
		handle: ({ body }) => {
			invented.behave(body.t3);
			return body;
		}
	}));
	return { routes };
}

export { T3Sync as a, openHubItems as c, sentWith as i, forgetItems as l, forgetStarts as n, consent as o, forgetCodes as r, syncStatus as s, openThreads as t, seedItems as u };