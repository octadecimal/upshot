import { o as __toESM } from "./rolldown-runtime.mjs";
import { A as uuid$1, C as strictObject, D as union, T as templateLiteral, _ as literal, b as object, f as array, h as int, m as discriminatedUnion, p as boolean, u as _enum, w as string } from "./zod.mjs";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { t as require_fastify } from "./fastify.mjs";
import { B as SIGNED_OUT, C as addChecks, D as openLog, E as noLog, F as openIdentity, I as randomText, N as openDatabase, O as Problem, P as Identity, S as routeWithoutSession, T as codeOf, U as proofRequestSchema, X as removeInstalled, a as LoginRefused, at as readRecord, b as noBody, ct as clearDemoHome, d as seedInbox, dt as removeDemoHome, ft as openPrivateFolder, i as turnOn, k as inboxSectionSchema, l as ReaderStore, n as loginEntry, o as addReadings, ot as writeRecord, q as signInRequestSchema, r as readStartup, s as openQuota, st as takeLock, tt as readState, u as openInbox, ut as isDemoHome, v as addRoutes, w as refuseUnreadable, x as route, y as emptyBody, z as SESSION_ENDED } from "./login.mjs";
import { A as planTextQuerySchema, D as planDocumentSchema, M as hashSchema, N as lineSchema, R as timeSchema, S as isSameSource, _ as projectSectionSchema, b as versionKey, g as overviewSectionSchema, h as overviewOf, n as readPlanSet, u as quotaSectionSchema, v as isRegistered, x as readPlan, z as readBuildInfo } from "./builder.mjs";
import { Worker } from "node:worker_threads";
import { i as scanSchema, n as messageSchema, t as builtProjectSchema } from "./protocol.mjs";
import fs, { existsSync, watch } from "node:fs";
import { s as EXIT_CODES } from "./programs.mjs";
import { once } from "node:events";
import { gzipSync } from "node:zlib";
import { connect } from "node:net";

// server/activity/index.ts
var import_fastify = /* @__PURE__ */ __toESM(require_fastify(), 1);
const MINUTE$1 = 6e4;
const SILENCE = 15 * MINUTE$1;
const LONGER_THAN_USUAL = 3;
const FEWEST_GAPS = 3;
const CURRENT = 60 * MINUTE$1;
const MOST_REPORTS = 20;
function isQuiet(reports, now) {
	const last = reports.at(-1);
	const gaps = reports.slice(1).map((at, index) => at - (reports[index] ?? at)).sort((a, b) => a - b);
	if (last === void 0 || gaps.length < FEWEST_GAPS) return false;
	const silence = now - last;
	return silence > SILENCE && silence > LONGER_THAN_USUAL * median(gaps) && silence <= CURRENT;
}
function median(sorted) {
	const middle = sorted.slice(Math.ceil(sorted.length / 2) - 1, Math.floor(sorted.length / 2) + 1);
	return middle.reduce((sum, value) => sum + value, 0) / middle.length;
}
const rowSchema = object({
	attempt: string(),
	at: int()
});
var ActivityLog = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	record(project, reports) {
		const known = this.#read(project);
		const added = reports.filter((report) => known.get(attemptOf(report))?.includes(report.at) !== true);
		const running = new Set(reports.map(attemptOf));
		const ended = [...known.keys()].filter((attempt) => !running.has(attempt));
		if (added.length === 0 && ended.length === 0) return;
		this.#database.write("activity", (sql) => {
			const remove = sql.prepare("DELETE FROM reports WHERE project = ? AND attempt = ?");
			for (const attempt of ended) remove.run(project, attempt);
			const insert = sql.prepare("INSERT OR IGNORE INTO reports (project, attempt, at) VALUES (?, ?, ?)");
			const trim = sql.prepare(`DELETE FROM reports WHERE project = ?1 AND attempt = ?2 AND at NOT IN
        (SELECT at FROM reports WHERE project = ?1 AND attempt = ?2 ORDER BY at DESC LIMIT ${String(MOST_REPORTS)})`);
			for (const report of added) {
				insert.run(project, attemptOf(report), report.at);
				trim.run(project, attemptOf(report));
			}
		});
	}
	quietTasks(project, now) {
		return new Map([...this.#read(project)].flatMap(([attempt, times]) => {
			const [task = ""] = attempt.split(" ");
			const last = times.at(-1);
			return last !== void 0 && isQuiet(times, now) ? [[task, last]] : [];
		}));
	}
	keepOnly(projects) {
		const gone = this.#database.read((sql) => array(object({ project: string() })).parse(sql.prepare("SELECT DISTINCT project FROM reports").all())).filter(({ project }) => !projects.includes(project));
		if (gone.length === 0) return;
		this.#database.write("activity", (sql) => {
			for (const { project } of gone) sql.prepare("DELETE FROM reports WHERE project = ?").run(project);
		});
	}
	#read(project) {
		const rows = this.#database.read((sql) => array(rowSchema).parse(sql.prepare("SELECT attempt, at FROM reports WHERE project = ? ORDER BY attempt, at").all(project)));
		const times = /* @__PURE__ */ new Map();
		for (const { attempt, at } of rows) times.set(attempt, [...times.get(attempt) ?? [], at]);
		return times;
	}
};
function attemptOf({ taskId, attemptId }) {
	return `${taskId} ${attemptId}`;
}

// shared/server.ts
const serverSectionSchema = object({
	runId: uuid$1(),
	version: string().min(1),
	build: string().regex(/^[0-9a-f]{12}$/),
	ready: boolean(),
	startedAt: timeSchema
});
const devicesSectionSchema = object({ devices: array(object({
	id: hashSchema,
	name: lineSchema(60),
	kind: _enum([
		"phone",
		"tablet",
		"computer"
	]),
	pairedAt: timeSchema,
	seenAt: timeSchema.nullable()
})) });

// shared/sections.ts
const envelope = {
	revision: int().positive(),
	changedAt: timeSchema,
	stale: object({
		since: timeSchema,
		reason: _enum([
			"timeout",
			"crash",
			"error"
		])
	}).nullable()
};
const sectionSchema = union([
	object({
		...envelope,
		name: templateLiteral(["project:", string().regex(/^[0-9a-f]{64}$/)]),
		data: projectSectionSchema
	}),
	object({
		...envelope,
		name: literal("overview"),
		data: overviewSectionSchema
	}),
	object({
		...envelope,
		name: literal("quota"),
		data: quotaSectionSchema
	}),
	object({
		...envelope,
		name: literal("inbox"),
		data: inboxSectionSchema
	}),
	object({
		...envelope,
		name: literal("devices"),
		data: devicesSectionSchema
	}),
	object({
		...envelope,
		name: literal("server"),
		data: serverSectionSchema
	})
]);
function maySee(audience, name) {
	return audience === "pc" || name !== "devices";
}
const streamEventSchema = discriminatedUnion("event", [
	object({
		event: literal("hello"),
		runId: uuid$1(),
		build: string(),
		now: timeSchema,
		isDemo: boolean()
	}),
	object({
		event: literal("section"),
		section: sectionSchema
	}),
	object({ event: literal("ready") }),
	object({ event: literal("heartbeat") })
]);

// server/sections/index.ts
var SectionStore = class {
	#now;
	#held = /* @__PURE__ */ new Map();
	#revisions = /* @__PURE__ */ new Map();
	#listeners = /* @__PURE__ */ new Set();
	constructor(now = Date.now) {
		this.#now = now;
	}
	set(content) {
		const at = this.#time();
		const before = this.#held.get(content.name);
		const section = sectionSchema.parse({
			...content,
			revision: this.#nextRevision(content.name),
			changedAt: at,
			stale: null
		});
		const data = JSON.stringify(section.data);
		if (before?.data !== data) this.#publish({
			section,
			data,
			confirmedAt: at
		});
		else if (before.section.stale !== null) this.#publish({
			section: {
				...section,
				changedAt: before.section.changedAt
			},
			data,
			confirmedAt: at
		});
		else before.confirmedAt = at;
	}
	markStale(name, reason) {
		const held = this.#held.get(name);
		if (held === void 0 || held.section.stale?.reason === reason) return;
		this.#publish({
			...held,
			section: {
				...held.section,
				revision: this.#nextRevision(name),
				stale: {
					since: held.confirmedAt,
					reason
				}
			}
		});
	}
	remove(name) {
		this.#held.delete(name);
	}
	get(name) {
		return this.#held.get(name)?.section;
	}
	list(audience) {
		return [...this.#held.values()].flatMap(({ section }) => maySee(audience, section.name) ? [section] : []);
	}
	get isFollowed() {
		return this.#listeners.size > 0;
	}
	subscribe(changed) {
		this.#listeners.add(changed);
		return () => {
			this.#listeners.delete(changed);
		};
	}
	#publish(held) {
		const { section } = held;
		this.#held.set(section.name, held);
		this.#revisions.set(section.name, section.revision);
		for (const changed of this.#listeners) changed(section);
	}
	#nextRevision(name) {
		return (this.#revisions.get(name) ?? 0) + 1;
	}
	#time() {
		return new Date(this.#now()).toISOString();
	}
};

// server/snapshots/client.ts
const DEADLINE_MS = 3e4;
var NoAnswer = class extends Error {
	reason;
	constructor(reason) {
		super(`The snapshot worker gave no answer: ${reason}.`);
		this.name = "NoAnswer";
		this.reason = reason;
	}
};
var SnapshotClient = class {
	#file;
	#home;
	#worker = null;
	#waiting = null;
	#number = 0;
	#closed = false;
	constructor(file, home) {
		this.#file = file;
		this.#home = home;
	}
	async scan(now) {
		return scanSchema.parse(await this.#ask({
			ask: "scan",
			now
		}));
	}
	async project(request) {
		return builtProjectSchema.parse(await this.#ask({
			ask: "project",
			...request
		}));
	}
	async close() {
		const worker = this.#worker;
		this.#closed = true;
		this.#give({ reason: "crash" });
		this.#worker = null;
		await worker?.terminate();
	}
	async #ask(request) {
		if (this.#closed) throw new NoAnswer("crash");
		if (this.#waiting !== null) throw new Error("Ask one question at a time.");
		const worker = this.#worker ??= this.#start();
		const number = this.#number += 1;
		const { promise, resolve } = Promise.withResolvers();
		this.#waiting = {
			number,
			settle: resolve
		};
		const deadline = setTimeout(() => {
			this.#replace(worker, "timeout");
		}, DEADLINE_MS);
		worker.postMessage({
			number,
			request
		});
		const result = await promise;
		clearTimeout(deadline);
		if ("reason" in result) throw new NoAnswer(result.reason);
		return result.answer;
	}
	#start() {
		const worker = new Worker(this.#file, {
			workerData: { home: this.#home },
			execArgv: []
		});
		worker.unref();
		worker.on("message", (value) => {
			const message = messageSchema.parse(value);
			if (message.type === "ready" || message.number !== this.#waiting?.number) return;
			this.#give(message.type === "answer" ? { answer: message.answer } : { reason: "error" });
		});
		worker.on("error", () => {
			this.#replace(worker, "crash");
		});
		worker.on("exit", () => {
			this.#replace(worker, "crash");
		});
		return worker;
	}
	#replace(worker, reason) {
		if (worker !== this.#worker) return;
		this.#worker = null;
		worker.terminate();
		this.#give({ reason });
	}
	#give(result) {
		this.#waiting?.settle(result);
		this.#waiting = null;
	}
};

// server/snapshots/watcher.ts
const IGNORED = /^app$|\.(?:lock|tmp)$/;
function watchFolders(changed) {
	const watchers = /* @__PURE__ */ new Map();
	const leave = (folder) => {
		watchers.get(folder)?.close();
		watchers.delete(folder);
	};
	return {
		follow(folders) {
			for (const folder of watchers.keys()) if (!folders.includes(folder)) leave(folder);
			for (const folder of new Set(folders)) {
				if (watchers.has(folder) || !existsSync(folder)) continue;
				try {
					const watcher = watch(folder, { persistent: false }, (_event, name) => {
						if (!existsSync(folder)) leave(folder);
						if (name === null || !IGNORED.test(name)) changed();
					});
					watcher.on("error", () => {
						leave(folder);
					});
					watchers.set(folder, watcher);
				} catch {}
			}
		},
		close() {
			for (const folder of watchers.keys()) leave(folder);
		}
	};
}

// server/snapshots/index.ts
const CHECK_MS = 5e3;
const REBUILD_MS = 6e4;
const BURST_MS = 100;
var Snapshots = class {
	#options;
	#client;
	#watcher;
	#check;
	#projects = /* @__PURE__ */ new Map();
	#burst = null;
	#running = Promise.resolve();
	#next = null;
	#quota = null;
	#rebuildWanted = true;
	#rebuiltAt = 0;
	#closed = false;
	constructor(options) {
		this.#options = options;
		this.#client = new SnapshotClient(options.workerFile, options.home);
		this.#watcher = (options.watchFolders ?? watchFolders)(() => {
			this.#burst ??= setTimeout(() => {
				this.#burst = null;
				this.#look();
			}, BURST_MS).unref();
		});
		this.#check = setInterval(() => {
			this.#look();
		}, CHECK_MS).unref();
	}
	refresh() {
		this.#rebuildWanted = true;
		return this.#look();
	}
	plan(projectId, plan, source) {
		const section = this.#section(projectId);
		if (section?.state !== "available") return null;
		const version = section.planVersions.find((one) => one.plan === plan && isSameSource(one.source, source));
		const content = version === void 0 ? void 0 : this.#projects.get(projectId)?.contents.get(versionKey(version));
		return version === void 0 || content === void 0 ? null : {
			...content,
			projectId,
			source: version.source
		};
	}
	publishQuota() {
		const { sections, addReadings } = this.#options;
		if (this.#quota === null || this.#isClosed()) return;
		const { coverage, pools } = this.#quota;
		const all = new Map([...this.#projects.values()].flatMap((held) => held.pools).map((pool) => [pool.id, pool]));
		for (const pool of pools) all.set(pool.id, pool);
		const stored = {
			coverage,
			pools: [...all.values()].sort((a, b) => a.id < b.id ? -1 : 1)
		};
		attempt(() => {
			sections.set({
				name: "quota",
				data: addReadings(stored)
			});
		});
	}
	async close() {
		this.#closed = true;
		clearInterval(this.#check);
		if (this.#burst !== null) clearTimeout(this.#burst);
		this.#watcher.close();
		await this.#client.close();
		await this.#running;
	}
	#look() {
		this.#next ??= this.#running.then(() => {
			this.#next = null;
			this.#running = this.#run();
			return this.#running;
		});
		return this.#next;
	}
	async #run() {
		if (this.#isClosed()) return;
		const { sections, activity, now } = this.#options;
		const at = now();
		const rebuild = this.#rebuildWanted || Math.abs(at - this.#rebuiltAt) >= REBUILD_MS;
		let scan;
		try {
			scan = await this.#client.scan(at);
		} catch (error) {
			if (!this.#isClosed()) for (const name of this.#names()) sections.markStale(name, reasonOf(error));
			return;
		}
		if (rebuild) {
			this.#rebuildWanted = false;
			this.#rebuiltAt = at;
		}
		this.#watcher.follow(scan.watch);
		this.#forgetOthers(scan);
		attempt(() => {
			activity.keepOnly(scan.projects.map(({ id }) => id));
		});
		this.#publishOverview(scan);
		this.#quota = scan.quota;
		this.publishQuota();
		for (const { id, name, fingerprint } of scan.projects) {
			const held = this.#projects.get(id) ?? {
				fingerprint: "",
				contents: /* @__PURE__ */ new Map(),
				pools: []
			};
			if (!rebuild && held.fingerprint === fingerprint) continue;
			this.#projects.set(id, held);
			held.fingerprint = fingerprint;
			await this.#build({
				id,
				name,
				held,
				at,
				fresh: rebuild
			});
			if (this.#isClosed()) return;
			this.#publishOverview(scan);
			this.publishQuota();
		}
	}
	async #build({ id, name, held, at, fresh }) {
		const { sections } = this.#options;
		try {
			const built = await this.#client.project({
				now: at,
				id,
				fresh,
				known: [...held.contents.keys()]
			});
			const section = built.section.state === "available" ? this.#withQuietTasks(built.section, built.reports, at) : built.section;
			for (const content of built.contents) held.contents.set(versionKey(content), content);
			const versions = new Set(section.state === "available" ? section.planVersions.map(versionKey) : []);
			for (const key of held.contents.keys()) if (!versions.has(key)) held.contents.delete(key);
			held.pools = built.pools;
			sections.set({
				name: `project:${id}`,
				data: section
			});
		} catch (error) {
			if (this.#isClosed()) return;
			if (this.#section(id)?.state === "available") sections.markStale(`project:${id}`, reasonOf(error));
			else sections.set({
				name: `project:${id}`,
				data: {
					id,
					name,
					state: "unavailable",
					reason: "no-answer"
				}
			});
		}
	}
	#withQuietTasks(section, reports, at) {
		const { activity } = this.#options;
		let quiet = /* @__PURE__ */ new Map();
		attempt(() => {
			activity.record(section.id, reports);
			quiet = activity.quietTasks(section.id, at);
		});
		return {
			...section,
			tasks: section.tasks.map((task) => {
				const since = task.active && task.evidence === "current" ? quiet.get(task.id) : void 0;
				return since === void 0 ? task : {
					...task,
					quietSince: new Date(since).toISOString()
				};
			})
		};
	}
	#forgetOthers(scan) {
		const registered = new Set(scan.projects.map(({ id }) => id));
		for (const id of this.#projects.keys()) {
			if (registered.has(id)) continue;
			this.#projects.delete(id);
			this.#options.sections.remove(`project:${id}`);
		}
	}
	#publishOverview(scan) {
		const projects = scan.projects.flatMap(({ id }) => this.#section(id) ?? []);
		if (projects.length === scan.projects.length) this.#options.sections.set({
			name: "overview",
			data: overviewOf(projects)
		});
	}
	#section(id) {
		const section = this.#options.sections.get(`project:${id}`);
		return section !== void 0 && "state" in section.data ? section.data : void 0;
	}
	#isClosed() {
		return this.#closed;
	}
	#names() {
		return [
			...[...this.#projects.keys()].map((id) => `project:${id}`),
			"overview",
			"quota"
		];
	}
};
function reasonOf(error) {
	return error instanceof NoAnswer ? error.reason : "error";
}
function attempt(work) {
	try {
		work();
	} catch {}
}

// demo/describe.ts
function task(model, provider, role, from, to = 0, more = {}) {
	return {
		model,
		provider,
		role,
		from,
		to,
		...more
	};
}
function merged(title, pr, to, length = 70) {
	return {
		title,
		state: "merged",
		pr,
		from: to - length,
		to,
		tasks: [task("Sol", "codex", "Implementation", to - length, to - 22)]
	};
}
function planText({ title, state, body, slices }) {
	return [
		`# ${title}`,
		`**Status:** ${state}`,
		body.trim(),
		"## Slices",
		...slices.flatMap(sliceText)
	].join("\n\n") + "\n";
}
function sliceText(slice, index) {
	const { title, merge, dependsOn = [], text = `${title}.`, done = [] } = slice;
	const fields = [
		`- **Status:** ${statusOf(slice)}`,
		...merge === void 0 ? [] : [`- **Merge:** ${merge}`],
		...dependsOn.length === 0 ? [] : [`- **Depends on:** ${dependsOn.map((id) => `Slice ${String(id)}`).join(", ")}`]
	];
	return [
		`### Slice ${String(index + 1)}: ${title}`,
		fields.join("\n"),
		text,
		...done.length === 0 ? [] : ["#### Done when", done.map((item) => `- ${item}`).join("\n")]
	];
}
function statusOf({ state, pr = 0 }) {
	return {
		merged: `merged in #${String(pr)}`,
		active: "in progress",
		authorized: "authorized on Dec 17, 2026",
		proposed: "proposed"
	}[state];
}
function indexText(plans) {
	return ["# Plans", [
		"| Plan | Read it when working on |",
		"| --- | --- |",
		...plans.map(({ name, title }) => `| [${title}](plans/${name}.md) | ${title} |`)
	].join("\n")].join("\n\n") + "\n";
}

// demo/phone-plans.ts
const CONFLICT_RULES = "Defines what happens for each kind of conflict. Field against field uses the later change. Edit against delete is not decided yet and waits for an answer.";
const EARLIER_CONFLICT_RULES = "Defines what happens for each kind of conflict.";
const BADGES = "The header shows one sync state for the whole app. Each record shows a small badge while it is saved here only or sending.";
const RETRY_LIMIT = "Retries stop 24 hours after the first attempt, not after a fixed number of tries.";
const RETRY_SCHEDULE = "A worker picks up failed deliveries and tries again on a growing schedule: 30 seconds, 2 minutes, 10 minutes, then every hour until the 24 hour limit.";
function syncPlan(conflictRules) {
	return {
		name: "sync",
		title: "Offline sync and conflict handling",
		state: "active",
		body: `## Goal

Atlas should keep working with no connection. Changes made offline are saved on the device, sent when the connection returns, and merged without losing anyone's work.

## Decisions

- Every change is stored as an entry in a local log and sent in order.
- When two devices change the same field, the later change wins.
- People always see whether a record is saved here only, sending, or synced.

## Out of scope

- Live editing by two people at once.
- Syncing attachments larger than 25 MB.`,
		slices: [
			{
				...merged("Local change log and outbox queue", 212, -300, 80),
				text: "A local log records each change, and an outbox sends entries in order when a connection is available."
			},
			{
				title: "Conflict detection on reconnect",
				state: "active",
				from: -150,
				dependsOn: [1],
				merge: "after testing",
				tasks: [task("Sol", "codex", "Implementation", -150, -26), task("Sonnet 5.5", "claude", "Review", -26, 0, { said: [-2, "Reading the diff for missed conflict cases"] })],
				text: "On reconnect, the server compares incoming entries with what changed since the device was last seen and marks each one clean or in conflict.",
				done: ["Conflicts are found for edits to the same field and for edits to a deleted record.", "Clean entries apply without any prompt."]
			},
			{
				title: "Merge rules for records edited and deleted at once",
				state: "active",
				from: -70,
				dependsOn: [2],
				merge: "after testing",
				tasks: [task("Opus 5.5", "claude", "Planning", -70, -58), task("Opus 5.5", "claude", "Implementation", -58, 0, {
					said: [-23, "Stopped before the rule for edit against delete"],
					rationale: "The rules touch every record type, so the strongest model writes them."
				})],
				text: conflictRules,
				done: ["Every conflict kind has one rule and a test.", "No rule drops a change without leaving a way to get it back."]
			},
			{
				title: "Sync status in the header and per-record badges",
				state: "active",
				from: -44,
				dependsOn: [1],
				merge: "on green",
				tasks: [task("Gemini 3", "antigravity", "Implementation", -44, 0, { said: [-1, "Wiring the per-record badge states"] })],
				text: BADGES,
				done: ["The header state is correct after going offline and back.", "Badges clear within a second of a successful sync."]
			},
			{
				title: "Background retry with backoff and battery limits",
				state: "authorized",
				dependsOn: [3],
				merge: "after testing",
				text: "Failed sends are retried with growing gaps. Retries pause on low battery and resume when charging."
			}
		]
	};
}
function cartsPlan(quiet) {
	return {
		name: "carts",
		title: "Saved carts and express checkout",
		state: "active",
		body: "## Goal\n\nPeople can save a cart, come back later and pay in two taps.",
		slices: [
			merged("Cart model and persistence", 198, -900),
			merged("Save for later and restore", 203, -700),
			merged("Express checkout button and sheet", 219, -420),
			merged("Address and payment prefill", 224, -190),
			{
				title: "Saved cart expiry and cleanup",
				state: quiet ? "merged" : "active",
				from: -160,
				...quiet ? { to: -20 } : {},
				pr: 231,
				dependsOn: [1],
				merge: "after testing",
				tasks: [task("Sol", "codex", "Implementation", -160, -48), task("Sonnet 5.5", "claude", "Review", -48, -40)],
				text: "Saved carts are removed after a set time, with a nightly cleanup job."
			}
		]
	};
}
const MEDIA = {
	name: "media",
	title: "Media library uploads",
	state: "active",
	body: "## Goal\n\nTeams upload images to a shared library with clear limits.",
	slices: [
		merged("Upload endpoint and storage layout", 228, -200, 60),
		{
			title: "Upload limits and quota messages",
			state: "active",
			from: -66,
			dependsOn: [1],
			merge: "on green",
			tasks: [task("Sol", "codex", "Implementation", -66, 0, { said: [-9, "Asked about the limit for video too"] })],
			text: "Uploads over the limit are refused with a message that says what the limit is."
		},
		{
			title: "Video uploads and thumbnails",
			state: "authorized",
			dependsOn: [2],
			merge: "after testing"
		}
	]
};
const SEARCH = {
	name: "search",
	title: "Search index rebuild without downtime",
	state: "active",
	body: `## Goal

Rebuild the search index on a new layout while search stays up.

## Steps

1. Write every change to both indexes.
2. Copy the existing documents, shard by shard:
   - A shard ends with a checkpoint, so a stop costs *one shard* at most.
   - The copy slows down when search gets slower.
3. Switch reads to the new index. The [cutover slice](#slice-3-cutover-switch-and-rollback-check) holds the steps.

| Index | Shards | Size |
| --- | ---: | ---: |
| Old | 4 | 38 GB |
| New | 8 | 31 GB |

The job can be stopped and started again:

\`\`\`text
grove index backfill --from-checkpoint
\`\`\`

The [layout notes](https://example.com/grove/index-layout) explain the fields.`,
	slices: [
		merged("Shadow index and dual writes", 87, -420, 80),
		{
			title: "Backfill job with checkpoints",
			state: "active",
			from: -131,
			dependsOn: [1],
			merge: "on green",
			tasks: [task("Sol", "codex", "Implementation", -131, 0, {
				said: [-48, "Backfilled 3 of 8 shards"],
				quiet: true
			})],
			text: "Copies existing documents into the new index in batches, saving a checkpoint after each shard."
		},
		{
			title: "Cutover switch and rollback check",
			state: "active",
			from: -62,
			dependsOn: [2],
			merge: "after testing",
			tasks: [task("Opus 5.5", "claude", "Planning", -62, -35)],
			text: "Switches reads to the new index and checks that the old one can be restored."
		},
		{
			title: "Remove the old index",
			state: "authorized",
			dependsOn: [3],
			merge: "after testing"
		}
	]
};
const ONBOARD = {
	name: "onboard",
	title: "Onboarding checklist",
	state: "active",
	body: "## Goal\n\nA short checklist walks new teams through setup.",
	slices: [
		{
			title: "Checklist model and progress API",
			state: "active",
			from: -31,
			merge: "on green",
			tasks: [task("Sonnet 5.5", "claude", "Implementation", -31, 0, { said: [-9, "Asked what a finished checklist does"] })],
			text: "Stores checklist steps and each team's progress."
		},
		{
			title: "Checklist panel on the home screen",
			state: "authorized",
			dependsOn: [1],
			merge: "after testing"
		},
		{
			title: "Nudges for unfinished steps",
			state: "proposed",
			dependsOn: [2],
			merge: "after testing"
		}
	]
};
const KEYS = {
	name: "keys",
	title: "Scoped API keys",
	state: "active",
	body: "## Goal\n\nAPI keys carry only the permissions their owner chooses.",
	slices: [
		merged("Key scopes and permission checks", 54, -240, 60),
		{
			title: "Key rotation with an overlap window",
			state: "active",
			from: -52,
			dependsOn: [1],
			merge: "after testing",
			tasks: [task("Sol", "codex", "Implementation", -52, 0, { said: [-3, "Writing the overlap expiry test"] })],
			text: "A new key can be issued while the old one keeps working for a set time."
		},
		{
			title: "Usage log per key",
			state: "authorized",
			dependsOn: [1],
			merge: "on green"
		}
	]
};
const KEY_TEST = {
	title: "Test key scopes before slice 2 goes on",
	detail: "Slice 1 is merged and runs in the preview. The overlap window builds on it.",
	checklist: ["Create a key that can only read.", "Try to write with it. It should be refused."]
};
const HOOKS = {
	name: "hooks",
	title: "Webhook delivery retries",
	state: "proposed",
	body: `## Goal

When a customer's server is down, Relay tries a webhook once and then gives up, so the event is lost. This plan adds retries with growing gaps, a place to see what failed, and a way to send a delivery again by hand.

## Why now

Three of the last five support threads were about missing events. Scoped API keys ships first, so retries can sign with the new keys from day one.

## Decisions

- ${RETRY_LIMIT}
- Gaps grow from 30 seconds to 1 hour, with a little randomness so retries do not arrive in bursts.
- An endpoint that fails for the full 24 hours is paused, and its owner is told once.
- Every attempt is recorded: time, status code, and how long it took.

## Out of scope

- Changing the payload format.
- Delivery order. Events can still arrive out of order.
- Email alerts. Owners see paused endpoints in Relay only.`,
	slices: [
		{
			title: "Attempt log and delivery states",
			state: "proposed",
			merge: "on green",
			text: "Adds a record for each delivery attempt and gives every delivery a state: pending, delivered, retrying or failed. Nothing retries yet. This slice only makes failures visible.",
			done: [
				"Each attempt stores its time, status code and duration.",
				"A delivery's state can be read through the API.",
				"Existing deliveries are migrated as delivered or failed."
			]
		},
		{
			title: "Retry schedule with backoff",
			state: "proposed",
			dependsOn: [1],
			merge: "after testing",
			text: `${RETRY_SCHEDULE}\n\nEach retry is signed with the key that is current when it is sent, so a rotated key does not break older deliveries.`,
			done: [
				"A failed delivery is retried on the schedule without manual action.",
				"Retries stop at 24 hours and the delivery is marked failed.",
				"Two workers never send the same retry."
			]
		},
		{
			title: "Endpoint pause and owner notice",
			state: "proposed",
			dependsOn: [2],
			merge: "after testing",
			text: "When every retry for an endpoint has failed for 24 hours, Relay stops sending to it and shows the owner a notice with the last error. The owner turns it back on with one action.",
			done: ["A paused endpoint receives nothing until it is resumed.", "The notice appears once, not once per event."]
		},
		{
			title: "Failed deliveries view and manual resend",
			state: "proposed",
			dependsOn: [1],
			merge: "after testing",
			text: "A list of failed deliveries with their attempts, filtered by endpoint and time. Any delivery can be sent again by hand, and that attempt is recorded like the others.",
			done: ["An owner can find a failed delivery and read why it failed.", "Resend works for one delivery and for a selected group."]
		}
	]
};
function atlasPlans(quiet) {
	return [
		syncPlan(CONFLICT_RULES),
		cartsPlan(quiet),
		MEDIA
	];
}
const GROVE_PLANS = [SEARCH, ONBOARD];
const RELAY_PLANS = [KEYS];

// demo/project.ts
function timeAt(now) {
	return (minutes) => new Date(now + minutes * 6e4).toISOString();
}
function idOf(number) {
	return number.toString(16).padStart(4, "0").repeat(16);
}
function demoProject({ number, name, now, plans, worktreePlans = [], sessions = [], decision = null }, reader) {
	const at = timeAt(now);
	const id = idOf(number);
	const index = indexText(plans);
	const set = reader.set(index, plans.map(fileOf));
	const described = new Map(plans.flatMap((plan) => plan.slices.map((slice, position) => [`${plan.name}/${String(position + 1)}`, slice])));
	const slices = set.slices.map((slice) => {
		const { from, to, pr, state } = described.get(slice.ref) ?? {};
		return {
			...slice,
			authorizedAt: state === "proposed" ? null : at((from ?? -1440) - 180),
			startedAt: from === void 0 ? null : at(from),
			mergedAt: to === void 0 ? null : at(to),
			mergePr: state === "merged" ? pr ?? null : null
		};
	});
	const tasks = [...[...described].flatMap(([ref, slice]) => (slice.tasks ?? []).map((one, position) => taskOf(one, at, {
		id: `${ref.replace("/", "-")}-${String(position + 1)}`,
		sliceRef: ref,
		title: one.title ?? slice.title,
		...slice.state === "active" && slice.pr !== void 0 ? {
			prOpenedAt: at(one.to - 8),
			ciGreenAt: at(one.to)
		} : {}
	}))), ...sessions.map((one, position) => taskOf(one, at, {
		id: `session-${String(position + 1)}`,
		source: "claude-hook"
	}))];
	const running = tasks.filter(({ active }) => active);
	const worktreeId = (position) => idOf(number * 256 + position);
	const documentOf = (plan, source) => ({
		...reader.content(fileOf(plan), index),
		projectId: id,
		source
	});
	const documents = [...plans.map((plan) => documentOf(plan, { kind: "default" })), ...worktreePlans.map(({ plan, branch }, position) => documentOf(plan, {
		kind: "worktree",
		id: worktreeId(position),
		branch
	}))];
	const worktrees = [...worktreePlans.map(({ branch }, position) => worktreeOf(worktreeId(position), branch, { ahead: 1 })), ...running.filter(({ sliceRef }) => sliceRef !== null).map(({ id: branch }, position) => worktreeOf(worktreeId(128 + position), branch, {
		dirty: position % 2 === 0,
		ahead: position,
		behind: position * 2,
		locked: position === 1
	}))];
	const count = (state) => slices.filter((slice) => slice.state === state).length;
	return {
		documents,
		section: {
			id,
			name,
			state: "available",
			...set,
			slices,
			tasks,
			worktrees,
			plans: set.plans.map((plan) => ({
				...plan,
				startedAt: slices.find((slice) => slice.plan === plan.name)?.startedAt ?? null
			})),
			planVersions: documents.map(({ plan, source, title, state, hash }) => ({
				plan,
				source,
				title,
				state,
				hash
			})),
			progress: {
				completed: count("merged"),
				total: slices.length,
				inProgress: count("in progress")
			},
			activeCount: {
				coverage: "complete",
				verified: running.length
			},
			decision,
			sources: {
				plans: "available",
				assignments: "available",
				worktrees: "available",
				assignmentsObservedAt: at(-1),
				noPlans: false,
				plansRef: null,
				plansBehindRef: null,
				plansCheckoutBehind: null,
				worktreesTotal: worktrees.length
			},
			milestones: slices.flatMap(({ ref, plan, title, mergedAt, mergePr }) => mergedAt === null ? [] : [{
				kind: "pr-merged",
				at: mergedAt,
				plan,
				sliceRef: ref,
				prNumber: mergePr,
				label: title
			}]),
			poolIds: [...new Set(tasks.flatMap(({ poolIds }) => poolIds))]
		}
	};
}
function fileOf(plan) {
	return {
		name: `${plan.name}.md`,
		text: planText(plan)
	};
}
function poolsFor({ provider, model }) {
	if (provider === "claude") return model.startsWith("Opus") ? ["claude", "claude-opus"] : ["claude"];
	return provider === "codex" ? ["codex"] : ["antigravity-a"];
}
function taskOf(task, at, more) {
	const { from, to, said, quiet = false, rationale = null, role, model, provider, title = model } = task;
	const active = to === 0;
	const reported = active ? said?.[0] ?? -1 : to;
	return {
		title,
		role,
		rationale,
		model,
		source: null,
		sliceRef: null,
		state: active ? "started" : "completed",
		active,
		evidence: reported > -60 ? "current" : "stale",
		reportedAt: at(reported),
		note: said?.[1] ?? null,
		noteAt: said === void 0 ? null : at(said[0]),
		quietSince: quiet ? at(reported) : null,
		startedAt: at(from),
		endedAt: active ? null : at(to),
		prOpenedAt: null,
		ciGreenAt: null,
		harness: provider,
		subscription: provider === "claude" ? "Max" : null,
		learning: null,
		poolIds: poolsFor(task),
		...more
	};
}
function worktreeOf(id, branch, state) {
	return {
		id,
		label: branch,
		branch,
		head: id.slice(0, 40),
		detached: false,
		locked: false,
		prunable: false,
		dirty: false,
		ahead: 0,
		behind: 0,
		...state
	};
}

// demo/inbox.ts
function uuid(kind, number) {
	return `00000000-0000-4000-8000-${{
		question: "1",
		reply: "2",
		answer: "3"
	}[kind]}${String(number).padStart(11, "0")}`;
}
const QUESTIONS = [
	{
		number: 1,
		ref: "sync/3",
		provider: "claude",
		asked: -23,
		suggested: 0,
		text: "A record was edited on one device and deleted on another. Which change wins?",
		detail: "The plan says the later change wins, but a delete has no content to compare. I stopped before writing the rule because the choice changes what people see after they reconnect.",
		options: [
			["Keep the edit", "The record comes back on the device that deleted it. Nothing is lost."],
			["Keep the delete", "The edit is dropped. The record stays in Recently deleted for 30 days."],
			["Ask the person", "They choose the next time they open the record. Adds one screen and about a day of work."]
		]
	},
	{
		number: 5,
		ref: "media/2",
		provider: "codex",
		asked: -41,
		suggested: 1,
		text: "What is the largest upload we accept, and should video have a higher limit?",
		detail: "I need the numbers to write the limit check and the message people see when a file is refused.",
		options: [
			["25 MB for everything", "Simplest. Most video will be refused until slice 3 changes it."],
			["25 MB images, 200 MB video", "Two limits and two messages. Fits what slice 3 plans."],
			["25 MB images, no video yet", "Video is refused with a message that it is coming."]
		]
	},
	{
		number: 2,
		ref: "search/3",
		provider: "claude",
		asked: -35,
		suggested: 0,
		text: "The cutover needs search to be read-only for about 40 minutes. When should it run?",
		detail: "Nothing happens until the backfill finishes. I need the window now so I can write the cutover steps and the rollback check.",
		options: [
			["Tonight after 22:00", "Lowest traffic. I schedule it and write the rollback check."],
			["As soon as the backfill finishes", "Could land during working hours."],
			["Two shorter windows", "Two 20-minute windows on different days. Needs one more slice."]
		]
	},
	{
		number: 6,
		ref: "onboard/1",
		provider: "claude",
		asked: -9,
		text: "Should a finished checklist hide itself or stay with a done mark?",
		detail: "The plan does not say. It changes one field in the progress API.",
		options: [["Hide it"], ["Stay, with a done mark"]]
	},
	{
		number: 3,
		ref: "keys/2",
		provider: "codex",
		asked: -27,
		more: { state: "answered" },
		text: "Should old keys keep working during rotation?",
		detail: "If they stop at once, anything still using the old key fails until it is updated.",
		options: [
			["Yes, for 24 hours"],
			["Yes, until the owner turns them off"],
			["No, switch at once"]
		]
	},
	{
		number: 4,
		ref: "carts/5",
		provider: "codex",
		asked: -95,
		more: { state: "answered" },
		text: "How long should a saved cart be kept?",
		detail: "The plan says saved carts expire but gives no time.",
		options: [
			["30 days"],
			["90 days"],
			["Until the person removes it"]
		]
	},
	{
		number: 7,
		ref: "carts/5",
		provider: "codex",
		asked: -40,
		more: {
			answerIn: "chat",
			allowText: false
		},
		text: "Saved cart expiry is ready for your test. Shall I merge it?",
		detail: "The test steps are in the chat of this session. A merge needs your answer there.",
		options: []
	},
	{
		number: 8,
		ref: "search/2",
		provider: "codex",
		asked: -125,
		more: { state: "withdrawn" },
		text: "May the backfill use four workers?",
		detail: "Two were fast enough in the end.",
		options: [["Yes"], ["No"]]
	},
	{
		number: 9,
		ref: "media/1",
		provider: "codex",
		asked: -230,
		more: { state: "dismissed" },
		text: "Should uploads keep their original file name?",
		detail: "The session that asked this has ended.",
		options: [["Yes"], ["No"]]
	}
];
function busyInbox({ now, documents, projectOf, conflictRules }) {
	const at = timeAt(now);
	const questions = QUESTIONS.map(({ number, ref, provider, asked, text, detail, options, suggested, more }) => {
		const plan = `${ref.split("/")[0] ?? ""}.md`;
		return {
			id: uuid("question", number),
			projectId: projectOf(plan),
			plan,
			sliceRef: ref,
			provider,
			text,
			detail,
			options: options.map(([label, effect = null], index) => ({
				id: "abc".charAt(index),
				label,
				effect,
				suggested: index === suggested
			})),
			allowText: true,
			revision: 1,
			previous: null,
			askedAt: at(asked),
			answerIn: "dashboard",
			state: "open",
			...number === 5 ? {
				revision: 2,
				previous: {
					text: "What is the largest upload we accept?",
					reason: "Slice 3 adds video. One limit will not fit both, so I widened the question before going on.",
					changedAt: at(-9)
				}
			} : {},
			...more
		};
	});
	const reply = (number, sent, more) => ({
		id: uuid("reply", number),
		version: 1,
		state: "waiting",
		from: {
			kind: "device",
			name: "Pocket phone"
		},
		delivery: "checkpoint",
		sentAt: at(sent),
		pickedUpAt: null,
		pickedUpBy: null,
		doneAt: null,
		outdatedAt: null,
		result: null,
		...more
	});
	const toQuestion = (number) => ({
		kind: "question",
		questionId: uuid("question", number),
		revision: 1
	});
	const choice = (number, option, text = null) => {
		const label = questions.find(({ id }) => id === uuid("question", number))?.options.find(({ id }) => id === option)?.label;
		if (label === void 0) throw new Error(`The demo's question ${String(number)} has no option ${option}.`);
		return {
			body: {
				option,
				note: text
			},
			optionLabel: label
		};
	};
	const note = (text) => ({
		option: null,
		note: text
	});
	return {
		questions,
		replies: [
			reply(6, -4, {
				target: toQuestion(6),
				...choice(6, "b")
			}),
			reply(3, -21, {
				target: toQuestion(3),
				...choice(3, "a", "Show the time left on the key list."),
				version: 2,
				state: "picked-up",
				pickedUpAt: at(-6),
				pickedUpBy: "codex"
			}),
			reply(4, -90, {
				target: toQuestion(4),
				...choice(4, "a"),
				from: { kind: "pc" },
				state: "done",
				pickedUpAt: at(-78),
				pickedUpBy: "codex",
				doneAt: at(-72),
				result: "Used 30 days. Added a nightly cleanup job and a test for it. The slice is ready for you to test."
			}),
			reply(5, -27, {
				target: toQuestion(5),
				body: note("25 MB"),
				state: "outdated",
				outdatedAt: at(-9),
				outdatedBecause: "question-changed"
			}),
			reply(11, -58, {
				target: paragraphIn(find(documents, "hooks.md"), RETRY_LIMIT),
				from: { kind: "pc" },
				body: note("A fixed count is hard to explain to customers. Can retries stop after a time limit instead?"),
				state: "done",
				pickedUpAt: at(-52),
				pickedUpBy: "claude",
				doneAt: at(-41),
				result: "Changed. Retries now stop 24 hours after the first attempt. Slices 2 and 3 use the same limit."
			}),
			reply(12, -12, {
				target: paragraphIn(find(documents, "hooks.md"), RETRY_SCHEDULE),
				body: note("Hourly for a day is a lot of attempts against a dead endpoint. Can the gap keep growing to 4 hours?")
			}),
			reply(13, -30, {
				target: paragraphIn(find(documents, "sync.md"), BADGES),
				body: note("Use the same colors for badges as the header state."),
				state: "picked-up",
				pickedUpAt: at(-12),
				pickedUpBy: "antigravity"
			}),
			reply(14, -75, {
				target: paragraphIn(conflictRules.document, conflictRules.text),
				body: note("Keep it simple here: the later change wins."),
				state: "outdated",
				outdatedAt: at(-23),
				outdatedBecause: "paragraph-changed"
			})
		],
		readPlans: []
	};
}
function quietInbox(options) {
	const at = timeAt(options.now);
	const { questions, replies } = busyInbox(options);
	const finish = (reply) => reply.state === "done" ? reply : {
		...reply,
		state: "done",
		outdatedAt: null,
		outdatedBecause: void 0,
		pickedUpAt: reply.pickedUpAt ?? at(-3),
		pickedUpBy: reply.pickedUpBy ?? "claude",
		doneAt: at(-2),
		result: "Done. The text follows your comment now."
	};
	const open = questions.filter(({ state }) => state === "open");
	return {
		questions: questions.map((question) => question.state === "open" ? {
			...question,
			state: "answered",
			revision: 1,
			previous: null
		} : question),
		replies: [...open.filter(({ answerIn }) => answerIn === "dashboard").map((question, index) => ({
			id: uuid("answer", index + 1),
			target: {
				kind: "question",
				questionId: question.id,
				revision: 1
			},
			...chosen(question.options.find(({ suggested }) => suggested) ?? question.options[0]),
			version: 1,
			state: "done",
			from: { kind: "pc" },
			delivery: "checkpoint",
			sentAt: at(-5),
			pickedUpAt: at(-4),
			pickedUpBy: question.provider,
			doneAt: at(-2),
			outdatedAt: null,
			result: "Used your reply and went on with the slice."
		})), ...replies.filter(({ target }) => target.kind === "paragraph" || !open.some(({ id }) => id === target.questionId)).map(finish)],
		readPlans: options.documents.filter(({ state }) => state === "proposed").map(({ projectId, plan, hash }) => ({
			projectId,
			plan,
			hash,
			readAt: at(-3)
		}))
	};
}
function chosen(option) {
	return option === void 0 ? { body: {
		option: null,
		note: "Yes"
	} } : {
		body: {
			option: option.id,
			note: null
		},
		optionLabel: option.label
	};
}
function find(documents, plan) {
	const found = documents.find((document) => document.plan === plan);
	if (found === void 0) throw new Error(`The demo has no plan ${plan}.`);
	return found;
}
function paragraphIn({ projectId, plan, source, blocks }, text) {
	const block = blocks.find((one) => (one.type === "paragraph" || one.type === "item") && plainText(one.text) === text);
	if (block === void 0) throw new Error(`The demo plan ${plan} has no paragraph "${text}".`);
	return {
		kind: "paragraph",
		projectId,
		plan,
		source,
		paragraph: block.paragraph,
		excerpt: text
	};
}
function plainText(nodes) {
	return nodes.map((node) => "children" in node ? plainText(node.children) : "text" in node ? node.text : " ").join("");
}

// demo/quota.ts
const DAY = 1440;
function pool(now, id, provider, name, windows) {
	const at = timeAt(now);
	return {
		id,
		provider,
		name,
		subscription: provider === "claude" ? "Max" : null,
		windows: windows.map(({ window, left, resets, staleFor }) => ({
			window,
			remaining: left,
			reserved: null,
			available: left,
			unit: left === null ? null : "percent",
			observedAt: left === null ? null : at(-(staleFor ?? 4)),
			resetAt: resets === void 0 ? null : at(resets),
			stale: staleFor !== void 0
		}))
	};
}
function phoneQuota(now) {
	const monday = 3418;
	return {
		coverage: "partial",
		pools: [
			pool(now, "claude", "claude", "All models", [{
				window: "session",
				left: 78,
				resets: 130
			}, {
				window: "weekly",
				left: 41,
				resets: monday
			}]),
			pool(now, "claude-opus", "claude", "Opus only", [{
				window: "weekly",
				left: 12,
				resets: monday
			}]),
			pool(now, "codex", "codex", "All models", [{
				window: "weekly",
				left: 64,
				resets: 4558
			}]),
			pool(now, "antigravity-a", "antigravity", "Group A: Pro models", [{
				window: "session",
				left: 100,
				resets: 185
			}, {
				window: "weekly",
				left: 0,
				resets: 1808
			}]),
			pool(now, "antigravity-b", "antigravity", "Group B: Fast models", [{
				window: "session",
				left: 55,
				resets: 80,
				staleFor: 52
			}, {
				window: "weekly",
				left: null
			}])
		]
	};
}
function timelineQuota(now) {
	return {
		coverage: "partial",
		pools: [
			pool(now, "claude", "claude", "All models", [{
				window: "session",
				left: 62,
				resets: 142
			}, {
				window: "weekly",
				left: 81,
				resets: 4 * DAY
			}]),
			pool(now, "codex", "codex", "All models", [{
				window: "session",
				left: 36,
				resets: 180,
				staleFor: 47
			}]),
			pool(now, "antigravity-a", "antigravity", "Group A: Pro models", [])
		],
		readers: [
			{
				provider: "codex",
				state: "on",
				problem: "too-slow",
				needs: null,
				triedAt: timeAt(now)(-1),
				readAt: timeAt(now)(-47)
			},
			{
				provider: "claude",
				state: "on",
				problem: null,
				needs: null,
				triedAt: timeAt(now)(-1),
				readAt: timeAt(now)(-1)
			},
			{
				provider: "antigravity",
				state: "off",
				problem: null,
				needs: null,
				triedAt: null,
				readAt: null
			}
		]
	};
}
function pairedDevices(now) {
	const at = timeAt(now);
	return { devices: [
		{
			id: idOf(209),
			name: "Pocket phone",
			kind: "phone",
			pairedAt: at(-7 * DAY),
			seenAt: at(0)
		},
		{
			id: idOf(210),
			name: "Kitchen tablet",
			kind: "tablet",
			pairedAt: at(-16 * DAY),
			seenAt: at(-1038)
		},
		{
			id: idOf(211),
			name: "Old phone",
			kind: "phone",
			pairedAt: at(-31 * DAY),
			seenAt: at(-22 * DAY)
		}
	] };
}

// demo/timeline-plans.ts
const TITLES = [
	"Schema and migration scaffolding",
	"Read path and cache keys",
	"Write path with idempotent retries",
	"Settings surface and defaults",
	"Empty and error states",
	"Audit events and admin view"
];
function earlier(count, offset) {
	return Array.from({ length: count }, (_, index) => {
		const title = TITLES[(index + offset / 7) % TITLES.length] ?? "";
		return merged(title, 180 + index + offset, -(150 + offset + (count - 1 - index) * 205), 110);
	});
}
const active = (title, from, tasks, more = {}) => ({
	title,
	state: "active",
	from,
	tasks,
	...more
});
const waiting = (title, dependsOn) => ({
	title,
	state: "authorized",
	dependsOn
});
const goal = (text) => `## Goal\n\n${text}`;
const TIMELINE_PLANS = [
	{
		name: "checkout",
		title: "Saved carts & express checkout",
		state: "active",
		body: goal("People can save a cart and pay in two taps."),
		slices: [...earlier(6, 0), active("Wallet tokenization fallback and retry ledger", -99, [task("Opus 5.5", "claude", "Implementation", -99)])]
	},
	{
		name: "media",
		title: "Media library uploads & theme kit",
		state: "active",
		body: goal("Projects share images and one theme."),
		slices: [
			...earlier(1, 35),
			active("Content-addressed asset store and upload endpoints", -111, [task("Opus 5.5", "claude", "Planning", -111, -99), task("Opus 5.5", "claude", "Implementation", -99)], {
				dependsOn: [1],
				text: "Saved projects get content-addressed asset storage with authenticated upload, list, fetch and delete routes, strict quota, and reference-in-use enforcement."
			}),
			active("Theme kit token editor with live preview", -64, [task("Sol", "codex", "Implementation", -64, -14), task("Sonnet 5.5", "claude", "Review", -14)]),
			active("Asset propagation across duplicate and template flows", -50, [task("Gemini 3", "antigravity", "Implementation", -50, -22)], { dependsOn: [2] }),
			waiting("Admin storage telemetry dashboard", [2]),
			waiting("Bulk import from archive", [4])
		]
	},
	{
		name: "playtest",
		title: "Playtest harness & drop animations",
		state: "active",
		body: goal("A recorded playtest shows whether a drop still feels right."),
		slices: [
			active("Cascade drop animation timing verifier", -14, [task("Sol", "codex", "Implementation", -10)]),
			active("Recorded playtest replays in CI", -9, [task("Gemini 3", "antigravity", "Implementation", -9)]),
			waiting("Flake triage report", [2])
		]
	},
	{
		name: "engine",
		title: "Parallel engine execution and fast-path acceleration",
		state: "active",
		body: goal("Discovery uses every core without a different result."),
		slices: [
			{
				...merged("Work-stealing scheduler behind a feature flag", 212, -21, 129),
				tasks: [task("Opus 5.5", "claude", "Implementation", -150, -52)]
			},
			active("Fast-screened discovery with checkpoint restore", -99, [task("Opus 5.5", "claude", "Implementation", -99, 0, { title: "Discovery screen and checkpoint restore" }), task("Gemini 3", "antigravity", "Implementation", -41, 0, { title: "Discovery replay tests" })], { dependsOn: [1] }),
			active("Optimizer evolution with chunked holdout confirmation", -99, [task("Opus 5.5", "claude", "Implementation", -99)], { dependsOn: [1] }),
			active("Bounded compute pool and worker telemetry", -6, [task("Opus 5.5", "claude", "Planning", -6)])
		]
	},
	{
		name: "sound",
		title: "Global sound & studio preferences",
		state: "active",
		body: goal("Sound settings follow a person between projects."),
		slices: [...earlier(3, 70), active("Per-device volume profiles and mute persistence", -99, [task("Sol", "codex", "Implementation", -99, -31), task("Opus 5.5", "claude", "Review", -31)])]
	}
];
const SESSIONS = [
	[-27, -24],
	[-12, -11],
	[-83, -71],
	[-200, -170],
	[-410, -380],
	[-700, -640]
].map(([from, to]) => task("Sonnet 5.5", "claude", "Session", from, to, { title: "Ad-hoc session" }));

// demo/index.ts
const PHONE_NOW = Date.UTC(2026, 11, 19, 14, 32);
const TIMELINE_NOW = Date.UTC(2026, 11, 19, 0, 48);
const EMPTY_INBOX = {
	name: "inbox",
	data: {
		questions: [],
		replies: [],
		readPlans: []
	}
};
const NO_DEVICES = {
	name: "devices",
	data: { devices: [] }
};
function buildDemo(scenario, reader) {
	switch (scenario) {
		case "busy":
		case "quiet": return phoneDemo(scenario === "quiet", reader);
		case "timeline": {
			const { section, documents } = demoProject({
				number: 161,
				name: "Atlas",
				now: TIMELINE_NOW,
				plans: TIMELINE_PLANS,
				sessions: SESSIONS
			}, reader);
			return demoOf(TIMELINE_NOW, [section], documents, [
				{
					name: "quota",
					data: timelineQuota(TIMELINE_NOW)
				},
				EMPTY_INBOX,
				NO_DEVICES
			]);
		}
		case "trouble": {
			const { now, sections, documents } = phoneDemo(false, reader);
			const projects = sections.flatMap(({ data }) => "state" in data ? [data] : []).map((project) => project.name === "Relay" ? {
				id: project.id,
				name: project.name,
				state: "unavailable",
				reason: "invalid-data"
			} : project);
			return {
				...demoOf(now, projects, documents, sections.filter(({ name }) => name !== "overview" && !name.startsWith("project:"))),
				stale: projects.filter(({ name }) => name === "Grove").map(({ id }) => `project:${id}`)
			};
		}
		case "empty": return demoOf(PHONE_NOW, [], [], [
			{
				name: "quota",
				data: {
					coverage: "unavailable",
					pools: []
				}
			},
			EMPTY_INBOX,
			NO_DEVICES
		]);
	}
}
function phoneDemo(quiet, reader) {
	const now = PHONE_NOW;
	const decided = syncPlan("Defines what happens for each kind of conflict. The later change wins, and an edit brings a deleted record back.");
	const atlas = demoProject({
		number: 161,
		name: "Atlas",
		now,
		plans: atlasPlans(quiet),
		worktreePlans: [{
			plan: decided,
			branch: "sync-3"
		}]
	}, reader);
	const projects = [
		atlas,
		demoProject({
			number: 162,
			name: "Grove",
			now,
			plans: GROVE_PLANS
		}, reader),
		demoProject({
			number: 163,
			name: "Relay",
			now,
			plans: RELAY_PLANS,
			worktreePlans: [{
				plan: HOOKS,
				branch: "plan-hooks"
			}],
			decision: quiet ? null : KEY_TEST
		}, reader)
	];
	const documents = projects.flatMap((project) => project.documents);
	const seen = quiet ? CONFLICT_RULES : EARLIER_CONFLICT_RULES;
	const earlierSync = reader.content(fileOf(syncPlan(seen)), indexText(atlasPlans(quiet)));
	const inbox = (quiet ? quietInbox : busyInbox)({
		now,
		documents,
		projectOf: (plan) => documents.find((document) => document.plan === plan)?.projectId ?? "",
		conflictRules: {
			document: {
				...earlierSync,
				projectId: atlas.section.id,
				source: { kind: "default" }
			},
			text: seen
		}
	});
	return demoOf(now, projects.map(({ section }) => section), documents, [
		{
			name: "quota",
			data: phoneQuota(now)
		},
		{
			name: "inbox",
			data: inbox
		},
		{
			name: "devices",
			data: pairedDevices(now)
		}
	]);
}
function demoOf(now, projects, documents, others) {
	return {
		now,
		documents,
		stale: [],
		sections: [
			...projects.map((data) => ({
				name: `project:${data.id}`,
				data
			})),
			{
				name: "overview",
				data: overviewOf(projects)
			},
			...others
		]
	};
}

// server/data/demo.ts
function openDemoCore({ home, build, version, runId = randomUUID(), scenario = "busy" }) {
	const demo = buildDemo(scenario, {
		content: readPlan,
		set: readPlanSet
	});
	let now = demo.now - STALE_FOR;
	const sections = new SectionStore(() => now);
	for (const content of demo.sections) sections.set(content);
	now = demo.now;
	for (const content of demo.sections) if (!demo.stale.includes(content.name)) sections.set(content);
	for (const name of demo.stale) sections.markStale(name, "timeout");
	sections.set({
		name: "server",
		data: {
			runId,
			version,
			build,
			ready: true,
			startedAt: new Date(now).toISOString()
		}
	});
	const database = openDatabase(openPrivateFolder(home, { create: true }).path);
	for (const { name, data } of demo.sections) if (name === "inbox") seedInbox(database, data);
	return {
		home,
		isDemo: true,
		sections,
		database,
		plan: (projectId, plan, source) => demo.documents.find((one) => one.projectId === projectId && one.plan === plan && isSameSource(one.source, source)) ?? null,
		isRegistered: (projectId) => demo.sections.some(({ name }) => name === `project:${projectId}`),
		now: () => demo.now,
		refresh: () => Promise.resolve(),
		close: () => {
			database.close();
			return Promise.resolve();
		}
	};
}
const STALE_FOR = 72e4;

// server/data/index.ts
function openDataCore({ home, build, version, runId = randomUUID(), workerFile = WORKER$1, now = () => Date.now(), watchFolders }) {
	const database = openDatabase(openPrivateFolder(home, { create: true }).path);
	const sections = new SectionStore(now);
	const server = {
		runId,
		version,
		build,
		startedAt: new Date(now()).toISOString()
	};
	sections.set({
		name: "server",
		data: {
			...server,
			ready: false
		}
	});
	const readers = new ReaderStore(database);
	const snapshots = new Snapshots({
		home,
		workerFile,
		sections,
		activity: new ActivityLog(database),
		now,
		watchFolders,
		addReadings: (quota) => addReadings(quota, readers.list(), now())
	});
	database.watch("quota", () => {
		snapshots.publishQuota();
	});
	let closing = null;
	snapshots.refresh().then(() => {
		if (closing === null) sections.set({
			name: "server",
			data: {
				...server,
				ready: true
			}
		});
	});
	return {
		home,
		isDemo: false,
		sections,
		database,
		plan: (projectId, plan, source) => snapshots.plan(projectId, plan, source),
		now,
		isRegistered: (projectId) => isRegistered(home, projectId),
		refresh: () => snapshots.refresh(),
		close: () => {
			if (closing === null) {
				closing = snapshots.close();
				database.close();
			}
			return closing;
		}
	};
}
const WORKER$1 = join(import.meta.dirname, "worker.mjs");

// server/devices/index.ts
const openDevices = () => ({ routes: [] });

// server/events/stream.ts
const MOST_BEHIND = 1048576;
var EventStream = class {
	#response;
	#first;
	#waiting = [];
	#behind = 0;
	#isFull = false;
	constructor(response, first) {
		this.#response = response;
		this.#first = [...first];
		this.#write();
	}
	send(text) {
		this.#waiting.push(text);
		this.#behind += Buffer.byteLength(text);
		this.#write();
		return this.#behind <= MOST_BEHIND;
	}
	async close() {
		if (this.#response.destroyed || this.#response.closed) return;
		const closed = once(this.#response, "close");
		if (this.#isFull) this.#response.destroy();
		else this.#response.end();
		await closed;
	}
	#write() {
		while (!this.#isFull && this.#response.writable) {
			const text = this.#first.shift()?.() ?? this.#next();
			if (text === void 0) return;
			if (this.#response.write(text)) continue;
			this.#isFull = true;
			this.#response.once("drain", () => {
				this.#isFull = false;
				this.#write();
			});
		}
	}
	#next() {
		const text = this.#waiting.shift();
		if (text !== void 0) this.#behind -= Buffer.byteLength(text);
		return text;
	}
};

// server/events/index.ts
const HEARTBEAT_MS = 15e3;
const MOST_STREAMS = 20;
function openEvents({ data, log, stop, run, build }) {
	const streams = /* @__PURE__ */ new Set();
	let heartbeat = null;
	const texts = /* @__PURE__ */ new WeakMap();
	const textOf = (section) => {
		const text = texts.get(section) ?? toText({
			event: "section",
			section
		});
		texts.set(section, text);
		return text;
	};
	const send = (open, text) => {
		if (open.stream.send(text)) return;
		log("stream-behind");
		open.close();
	};
	const beat = () => {
		for (const open of streams) if (open.session.isOpen()) send(open, HEARTBEAT);
		else open.close();
	};
	const start = (response, session) => {
		const first = data.sections.list(session.audience).map((section) => () => textOf(section));
		const hello = toText({
			event: "hello",
			runId: run,
			build,
			now: new Date(data.now()).toISOString(),
			isDemo: data.isDemo
		});
		const stream = new EventStream(response, [
			() => hello,
			...first,
			() => READY
		]);
		const closers = [data.sections.subscribe((section) => {
			if (maySee(session.audience, section.name)) send(open, textOf(section));
		})];
		const open = {
			stream,
			session,
			close: () => {
				streams.delete(open);
				for (const close of closers.splice(0)) close();
				if (streams.size === 0 && heartbeat !== null) {
					clearInterval(heartbeat);
					heartbeat = null;
				}
				return stream.close();
			}
		};
		streams.add(open);
		heartbeat ??= setInterval(beat, HEARTBEAT_MS).unref();
		response.once("close", () => {
			open.close();
		});
		closers.push(session.onEnd(() => {
			open.close();
		}), stop.add("streams", open.close));
	};
	return { routes: [route({
		method: "GET",
		path: "/api/events",
		audience: "pc-and-phone",
		body: noBody,
		handle: ({ reply, session }) => {
			if (streams.size >= MOST_STREAMS) throw new Problem(429, "too-many-streams", "The dashboard is open in too many places. Close one of them, then try again.");
			reply.hijack();
			reply.raw.writeHead(200, {
				...headersOf(reply.getHeaders()),
				"content-type": "text/event-stream; charset=utf-8"
			});
			start(reply.raw, session);
		}
	})] };
}
function toText(event) {
	return `data: ${JSON.stringify(event)}\n\n`;
}
const READY = toText({ event: "ready" });
const HEARTBEAT = toText({ event: "heartbeat" });
function headersOf(headers) {
	return Object.fromEntries(Object.entries(headers).flatMap(([name, value]) => value === void 0 ? [] : [[name, value]]));
}

// server/pages/index.ts
const CONTENT_TYPES = /* @__PURE__ */ new Map([
	[".css", "text/css; charset=utf-8"],
	[".html", "text/html; charset=utf-8"],
	[".js", "text/javascript; charset=utf-8"],
	[".png", "image/png"],
	[".webmanifest", "application/manifest+json"]
]);
const CLIENT = "client/";
const INDEX = `${CLIENT}index.html`;
const WORKER = `${CLIENT}sw.js`;
function addPages(server, folder, info, listener) {
	const names = Object.keys(info.files).filter((name) => name.startsWith(CLIENT) && (name !== WORKER || listener === "phone"));
	const facts = {
		build: info.build,
		listener,
		files: names.filter((name) => name !== WORKER).map(addressOf).join(" ")
	};
	const senders = new Map(names.map((name) => {
		const content = readChecked(join(folder, name), info.files[name]);
		return [name, sender(name, name === INDEX || name === WORKER ? fillIn(content, facts) : content)];
	}));
	for (const [name, send] of senders) server.get(addressOf(name), { config: { access: "page" } }, async (request, reply) => send(request, reply));
	const index = senders.get(INDEX);
	if (index === void 0) throw new Error("The build has no page.");
	return index;
}
function addressOf(name) {
	return name === INDEX ? "/" : `/${name.slice(7)}`;
}
function readChecked(file, hash) {
	const content = fs.readFileSync(file);
	if (hashOf(content) !== hash) throw new Error("A built file does not match its hash.");
	return content;
}
function hashOf(content) {
	return createHash("sha256").update(content).digest("hex");
}
function fillIn(content, facts) {
	return Buffer.from(Object.entries(facts).reduce((text, [name, fact]) => text.replaceAll(`{{${name}}}`, fact), content.toString("utf8")));
}
function sender(file, content) {
	const hash = hashOf(content);
	const compressed = gzipSync(content);
	const type = CONTENT_TYPES.get(extname(file)) ?? "application/octet-stream";
	return (request, reply) => {
		reply.headers({
			"cache-control": "no-cache",
			etag: `"${hash}"`,
			vary: "accept-encoding"
		}).type(type);
		if (request.headers["if-none-match"] === `"${hash}"`) return reply.code(304).send();
		return /\bgzip\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))/.test(String(request.headers["accept-encoding"])) ? reply.header("content-encoding", "gzip").send(compressed) : reply.send(content);
	};
}

// server/plan-text/index.ts
const openPlanText = ({ data }) => ({ routes: [route({
	method: "GET",
	path: "/api/plan-text",
	audience: "pc-and-phone",
	body: noBody,
	handle: ({ request }) => {
		const query = planTextQuerySchema.safeParse(request.query);
		if (!query.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
		const { project, plan, worktree } = query.data;
		const document = data.isRegistered(project) ? data.plan(project, plan, worktree === void 0 ? { kind: "default" } : {
			kind: "worktree",
			id: worktree,
			branch: null
		}) : null;
		if (document === null) throw new Problem(404, "plan-gone", "This version of the plan is gone. Its branch may have merged, or its folder was removed.");
		return planDocumentSchema.parse(document);
	}
})] });

// server/port/index.ts
const HOST = "127.0.0.1";
const ATTEMPTS = 20;
const LOOK_DEADLINE = 1e3;
function randomPort() {
	return randomInt(2e4, 3e4);
}
async function listenOnFreePort(listen, saved, pickPort = randomPort) {
	for (let attempt = 1, port = saved ?? pickPort(); attempt <= ATTEMPTS; attempt += 1, port = pickPort()) {
		if (await isAnswered(port)) continue;
		try {
			await listen(port);
			return port;
		} catch (error) {
			if (!(error instanceof Error && "code" in error && (error.code === "EADDRINUSE" || error.code === "EACCES"))) throw error;
		}
	}
	throw Object.assign(/* @__PURE__ */ new Error("Every port that the dashboard's server tried is taken."), { code: "EADDRINUSE" });
}
async function isAnswered(port) {
	const { promise, resolve } = Promise.withResolvers();
	const socket = connect({
		host: HOST,
		port
	});
	socket.on("connect", () => {
		resolve(true);
	});
	socket.on("error", (error) => {
		resolve(!("code" in error && error.code === "ECONNREFUSED"));
	});
	const deadline = setTimeout(() => {
		resolve(true);
	}, LOOK_DEADLINE);
	const answered = await promise;
	clearTimeout(deadline);
	socket.destroy();
	return answered;
}

// server/sessions/index.ts
const TICKET_LIFE = 3e4;
const SESSION_LIFE = 2592e6;
const MOST_SESSIONS = 100;
const MINUTE = 6e4;
const WRITES_A_MINUTE = 120;
var PcSessions = class {
	#now;
	#tickets = /* @__PURE__ */ new Map();
	#sessions = /* @__PURE__ */ new Map();
	constructor(now = Date.now) {
		this.#now = now;
	}
	createTicket() {
		for (const [ticket, endsAt] of this.#tickets) if (endsAt <= this.#now()) this.#tickets.delete(ticket);
		const ticket = randomText();
		this.#tickets.set(hash(ticket), this.#now() + TICKET_LIFE);
		return ticket;
	}
	trade(ticket) {
		const key = hash(ticket);
		const endsAt = this.#tickets.get(key);
		this.#tickets.delete(key);
		if (endsAt === void 0 || endsAt <= this.#now()) return null;
		const token = randomText();
		this.#sessions.set(hash(token), {
			endsAt: this.#now() + SESSION_LIFE,
			signedOut: false,
			minute: 0,
			writes: 0,
			listeners: /* @__PURE__ */ new Set()
		});
		for (const [oldest, entry] of this.#sessions) {
			if (this.#sessions.size <= MOST_SESSIONS) break;
			this.#sessions.delete(oldest);
			tellEnded(entry);
		}
		return token;
	}
	find(token) {
		const key = hash(token);
		const entry = this.#sessions.get(key);
		if (entry === void 0) return SESSION_ENDED;
		if (entry.endsAt <= this.#now()) {
			this.#sessions.delete(key);
			return SESSION_ENDED;
		}
		if (entry.signedOut) return SIGNED_OUT;
		return {
			audience: "pc",
			device: null,
			mayWrite: () => {
				const minute = Math.floor(this.#now() / MINUTE);
				if (entry.minute !== minute) Object.assign(entry, {
					minute,
					writes: 0
				});
				entry.writes += 1;
				return entry.writes <= WRITES_A_MINUTE;
			},
			signOut: () => {
				signOut(entry);
			},
			isOpen: () => this.#sessions.get(key) === entry && !entry.signedOut && entry.endsAt > this.#now(),
			onEnd: (ended) => {
				entry.listeners.add(ended);
				return () => {
					entry.listeners.delete(ended);
				};
			}
		};
	}
	endAll() {
		this.#tickets.clear();
		const open = [...this.#sessions.values()].filter((entry) => !entry.signedOut && entry.endsAt > this.#now());
		for (const entry of open) signOut(entry);
		return open.length;
	}
};
function signOut(entry) {
	entry.signedOut = true;
	tellEnded(entry);
}
function tellEnded({ listeners }) {
	const ended = [...listeners];
	listeners.clear();
	for (const tell of ended) tell();
}
function hash(secret) {
	return createHash("sha256").update(secret).digest("base64url");
}

// server/settings/index.ts
const openSettings = () => ({ routes: [] });

// shared/startup.ts
const startupSchema = object({
	unavailable: _enum(["unsupported", "other-home"]).nullable(),
	login: _enum([
		"on",
		"off",
		"blocked",
		"broken"
	]),
	problem: _enum([
		"python-missing",
		"node-missing",
		"files-missing"
	]).nullable(),
	installed: object({
		version: string(),
		build: string()
	}).nullable(),
	restarts: boolean(),
	lastCrash: object({
		at: timeSchema,
		build: string(),
		reason: string()
	}).nullable(),
	failedBuilds: array(string()),
	ended: object({
		at: timeSchema,
		reason: _enum([
			"crashed",
			"damaged",
			"other-server",
			"data-newer",
			"data-unreadable",
			"data-unsafe",
			"unknown"
		])
	}).nullable()
});
const startupChangeSchema = strictObject({ login: _enum(["on", "off"]) });

// server/startup/index.ts
const openStartup = ({ process: { home, built, launched, login, stop: stopServer }, stop, log }) => {
	const open = () => {
		const folder = openPrivateFolder(home, { create: true });
		return {
			folder,
			entry: login ?? loginEntry(folder, home)
		};
	};
	const look = () => {
		const { folder, entry } = open();
		return readStartup(folder, entry, launched);
	};
	stop.add("database", async () => {
		const folder = openPrivateFolder(home, { create: false });
		if (folder === null || readState(folder).current === null) return;
		const entry = login ?? loginEntry(folder, home);
		if (entry.unavailable === null) await removeInstalled(folder, async () => await entry.look() === "off");
	});
	const change = async (login) => {
		const { folder, entry } = open();
		if (entry.unavailable !== null) throw new Problem(409, "startup-unavailable", "Starting at login cannot be turned on here.");
		if (login === "off") {
			await entry.remove();
			log("login-off");
			return;
		}
		if (await turnOn(folder, entry, built, {
			replace: false,
			retry: false
		}) === "failed") throw new Problem(409, "build-failed", "This version kept crashing before, so it does not start at login.");
		log("login-on");
	};
	return { routes: [
		route({
			method: "GET",
			path: "/api/startup",
			body: noBody,
			handle: look
		}),
		route({
			method: "PUT",
			path: "/api/startup",
			body: startupChangeSchema,
			handle: async ({ body }) => {
				try {
					await change(body.login);
				} catch (error) {
					if (error instanceof LoginRefused) throw new Problem(409, "startup-refused", error.message);
					throw error;
				}
				return look();
			}
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/hand-over",
			access: "command",
			body: emptyBody,
			handle: () => {
				stopServer(EXIT_CODES.handedOver);
				return {};
			}
		})
	] };
};

// server/stop/index.ts
const ORDER = [
	"streams",
	"requests",
	"writes",
	"database"
];
const LIMITS = {
	streams: 1e3,
	requests: 2e3,
	writes: 1e3
};
const WHOLE_STOP = 4500;
var CleanStop = class {
	#waiting = /* @__PURE__ */ new Map();
	#closing = /* @__PURE__ */ new Set();
	#step = -1;
	get stopping() {
		return this.#step >= 0;
	}
	add(stage, close) {
		const closer = () => close();
		if (ORDER.indexOf(stage) <= this.#step) this.#close(closer);
		else this.#waiting.set(closer, stage);
		return () => {
			this.#waiting.delete(closer);
		};
	}
	async run(server) {
		const whole = timer(WHOLE_STOP);
		this.#begin("streams");
		await this.#finish(timer(LIMITS.streams));
		this.#begin("requests");
		this.#close(() => server.close());
		await this.#finish(timer(LIMITS.requests));
		server.server.closeAllConnections();
		this.#begin("writes");
		await this.#finish(timer(LIMITS.writes));
		this.#begin("database");
		await this.#finish(whole);
	}
	#begin(step) {
		this.#step = ORDER.indexOf(step);
		for (const [close, stage] of this.#waiting) {
			if (stage !== step) continue;
			this.#waiting.delete(close);
			this.#close(close);
		}
	}
	#close(close) {
		const closing = settled(close).then(() => {
			this.#closing.delete(closing);
		});
		this.#closing.add(closing);
	}
	async #finish({ over, cancel }) {
		while (this.#closing.size > 0) if (await Promise.race([Promise.all(this.#closing).then(() => false), over])) this.#closing.clear();
		cancel();
	}
};
async function settled(close) {
	try {
		await close();
	} catch {}
}
function timer(limit) {
	const { promise, resolve } = Promise.withResolvers();
	const timeout = setTimeout(() => {
		resolve(true);
	}, limit);
	return {
		over: promise,
		cancel: () => {
			clearTimeout(timeout);
		}
	};
}

// server/listener/index.ts
const BODY_LIMIT = 65536;
const REQUEST_DEADLINE = 3e4;
const AREAS = [
	openQuota,
	openInbox,
	openPlanText,
	openSettings,
	openStartup,
	openDevices
];
function createServer(changes) {
	const parts = {
		folder: import.meta.dirname,
		identity: new Identity(),
		sessions: new PcSessions(),
		run: randomUUID(),
		control: randomText(),
		listener: "pc",
		log: noLog,
		stop: new CleanStop(),
		now: Date.now,
		process: {
			home: changes.data.home,
			built: changes.folder ?? import.meta.dirname,
			launched: false,
			stop: () => void 0
		},
		...changes
	};
	const info = readBuildInfo(parts.folder);
	let known = null;
	const address = () => {
		const [listening] = server.addresses();
		return known ??= typeof listening === "object" ? `http://${HOST}:${String(listening.port)}` : null;
	};
	const server = (0, import_fastify.default)({
		logger: false,
		bodyLimit: BODY_LIMIT,
		requestTimeout: REQUEST_DEADLINE,
		exposeHeadRoutes: false,
		return503OnClosing: false,
		frameworkErrors: (error, request, reply) => {
			refuseUnreadable(error, request, reply, {
				address,
				log: parts.log
			});
		}
	});
	const sendPage = addPages(server, parts.folder, info, parts.listener);
	addChecks(server, {
		address,
		sessions: parts.sessions,
		control: parts.control,
		stopping: () => parts.stop.stopping,
		sendPage,
		log: parts.log
	});
	const areas = AREAS.map((open) => open(parts));
	addRoutes(server, [
		signIn(parts, address, info),
		openEvents({
			...parts,
			build: info.build
		}),
		...areas
	].flatMap(({ routes }) => routes));
	return server;
}
function signIn(parts, address, { build, version, ready }) {
	const { identity, sessions, run, log, process: { launched } } = parts;
	return { routes: [
		routeWithoutSession({
			method: "POST",
			path: "/api/proof",
			access: "open",
			audience: "pc-and-phone",
			body: proofRequestSchema,
			handle: ({ body }) => ({
				run,
				signature: identity.prove(address() ?? "", run, body.challenge)
			})
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/sign-in",
			access: "open",
			body: signInRequestSchema,
			handle: ({ body }) => {
				const token = sessions.trade(body.ticket);
				if (token === null) throw new Problem(401, "ticket-refused", "This sign-in link was already used, or it is too old.");
				log("signed-in");
				return {
					token,
					publicKey: identity.publicKey
				};
			}
		}),
		route({
			method: "GET",
			path: "/api/session",
			body: noBody,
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
			handle: ({ session }) => {
				session.signOut();
				return {};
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
				launched
			})
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/ticket",
			access: "command",
			body: emptyBody,
			handle: () => ({ ticket: sessions.createTicket() })
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/sign-out",
			access: "command",
			body: emptyBody,
			handle: () => ({ ended: sessions.endAll() })
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/stop",
			access: "command",
			body: emptyBody,
			handle: () => {
				parts.process.stop(EXIT_CODES.stopped);
				return {};
			}
		})
	] };
}
async function startServer(options = {}) {
	const { home = homedir(), folder: built = import.meta.dirname, now = Date.now, stop = new CleanStop(), launched = false } = options;
	const folder = openPrivateFolder(home, { create: true });
	const log = openLog(folder);
	const release = takeLock(folder);
	if (release === null) {
		log("already-running");
		return null;
	}
	let data;
	try {
		const saved = readRecord(folder)?.port ?? null;
		const [run, control] = [randomUUID(), randomText()];
		const { build, version } = readBuildInfo(built);
		const isDemo = isDemoHome(home);
		if (isDemo) clearDemoHome(home);
		const about = {
			home,
			build,
			version,
			runId: run
		};
		data = isDemo ? openDemoCore(about) : openDataCore({
			...about,
			workerFile: options.workerFile ?? join(built, "worker.mjs"),
			now
		});
		stop.add("database", data.close);
		const stopped = Promise.withResolvers();
		let stopping;
		const server = createServer({
			folder: built,
			data,
			identity: openIdentity(folder),
			sessions: new PcSessions(now),
			run,
			control,
			log,
			stop,
			now: data.now,
			process: {
				home,
				built,
				launched,
				login: options.login,
				stop: (code) => {
					stopOnce(code);
				}
			}
		});
		const port = await listenOnFreePort((candidate) => server.listen({
			host: HOST,
			port: candidate
		}), saved, options.pickPort);
		const finish = async (code) => {
			try {
				await stop.run(server);
				writeRecord(folder, {
					port,
					run: null
				});
				log(code === EXIT_CODES.handedOver ? "handed-over" : "stopped");
			} finally {
				release();
				if (isDemo && code !== EXIT_CODES.handedOver) removeDemoHome(home);
				stopped.resolve(code);
			}
		};
		const stopOnce = (code = EXIT_CODES.stopped) => stopping ??= finish(code);
		writeRecord(folder, {
			port,
			run: {
				id: run,
				pid: process.pid,
				control
			}
		});
		log(saved !== null && saved !== port ? "started-on-another-port" : "started");
		return {
			server,
			address: `http://${HOST}:${String(port)}`,
			stop: () => stopOnce(),
			stopped: stopped.promise,
			log
		};
	} catch (error) {
		log("start-failed", { code: codeOf(error) });
		await data?.close();
		release();
		throw error;
	}
}

export { startServer as t };