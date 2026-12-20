import { A as unknown, C as object, E as string, M as uuid, P as _regex, S as number$1, T as strictObject, _ as json, a as number, b as looseObject$1, c as string$1, d as _undefined, f as array$1, g as int, h as discriminatedUnion, i as nullable, k as union, l as datetime, n as boolean, o as object$1, p as boolean$1, r as looseObject, s as record, t as array, u as _enum, w as record$1, y as literal } from "./zod.mjs";
import { At as scopeSchema, Ct as disableReaderSchema, Et as quotaReaderSchema, F as loadProjectPlans, Ft as planNameSchema, It as providerSchema, L as safePlanSource, Lt as sliceRefSchema, Mt as countSchema, Nt as hashSchema, Ot as readerProblemSchema, Pt as lineSchema, Rt as textSchema, T as parseWorktreePorcelainZ, ct as openRegistry, et as describePoolIdentity, f as readPlan, ft as isSameSource, ht as plainText, it as readPersistedCapacity, kt as readerProviderSchema, mt as paragraphSchema, ot as canonicalPath, pt as paragraphKey, u as loadedPlansSchema, vt as planReadSchema, wt as enableReaderSchema, xt as READER_PROVIDERS, yt as planSourceSchema, zt as timeSchema } from "./builder.mjs";
import { a as runProgram, i as runGitText, l as findProgram, o as runPython, s as runRegistryTool } from "./programs.mjs";
import { D as antigravityGroupFor, E as allowanceCost, j as codexRoutingEvidence, k as antigravityRoutingEvidence } from "./library.mjs";
import { tmpdir, userInfo } from "node:os";
import fs, { appendFileSync, lstatSync, mkdtempSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
import { rm } from "node:fs/promises";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, randomInt, randomUUID, sign, timingSafeEqual, verify } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { connect } from "node:net";

// server/private-folder/index.ts
const PARTS = [".upshot-dashboard", "app"];
const ONLY_THE_OWNER = 63;
const isWindows$1 = process.platform === "win32";
const ATTEMPT_PAUSE = 5;
const MOST_ATTEMPTS = 200;
const pauseCell = new Int32Array(new SharedArrayBuffer(4));
function openPrivateFolder(home, { create }) {
	let path = fs.realpathSync.native(home);
	for (const part of PARTS) {
		path = join(path, part);
		if (!privateDirectory(path, create)) return null;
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
			privateDirectory(folder, true);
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
		if (!privateDirectory(folder, false)) return null;
	}
	const path = join(folder, "server-info");
	if (!isPrivateFile(path)) return null;
	if (fs.lstatSync(path).size > 65536) throw new Error("Oversized server record.");
	return fs.readFileSync(path, "utf8");
}
function privateDirectory(path, create) {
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
	return !isWindows$1 && ((status.mode & ONLY_THE_OWNER) !== 0 || status.uid !== process.getuid?.());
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
		if (!(isWindows$1 && error instanceof Error && "code" in error && (error.code === "EPERM" || error.code === "EBUSY" || error.code === "EACCES")) || attempt === MOST_ATTEMPTS) throw error;
		Atomics.wait(pauseCell, 0, 0, ATTEMPT_PAUSE);
	}
}

// server/demo-home/index.ts
const PREFIX = "upshot-demo-";
const MARK = "demo";
function createDemoHome() {
	const home = mkdtempSync(join(realpathSync.native(tmpdir()), PREFIX));
	openPrivateFolder(home, { create: true }).write(MARK, "");
	return home;
}
function isDemoHome(home) {
	if (!basename(home).startsWith(PREFIX)) return false;
	try {
		const real = realpathSync.native(home);
		return dirname(real) === realpathSync.native(tmpdir()) && (openPrivateFolder(real, { create: false })?.read(MARK) ?? null) !== null;
	} catch {
		return false;
	}
}
function clearDemoHome(home) {
	if (!isDemoHome(home)) return;
	const folder = openPrivateFolder(home, { create: true });
	for (const suffix of [
		"",
		"-wal",
		"-shm"
	]) removeFile(folder.file(`dashboard.sqlite${suffix}`));
}
async function removeDemoHome(home) {
	if (!isDemoHome(home)) return;
	if (!relative(realpathSync.native(home), realpathSync.native(process.cwd())).startsWith("..")) process.chdir(dirname(home));
	await rm(home, {
		recursive: true,
		force: true,
		maxRetries: 10,
		retryDelay: 100
	});
}

// server/lock/index.ts
const SQLITE_BUSY = 5;
const LOOK_AGAIN$1 = 50;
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
		await setTimeout$1(LOOK_AGAIN$1);
	}
}

// server/instance/index.ts
const FILE$3 = "server.json";
const recordSchema = object({
	port: int().min(1).max(65535),
	run: object({
		id: string(),
		pid: int().positive(),
		control: string()
	}).nullable()
});
function readRecord(folder) {
	const text = folder.read(FILE$3);
	if (text === null) return null;
	try {
		return recordSchema.parse(JSON.parse(text));
	} catch {
		return null;
	}
}
function writeRecord(folder, record) {
	folder.write(FILE$3, `${JSON.stringify(record)}\n`);
}

// server/installed/copies.ts
const VERSIONS = "versions";
const MANIFEST = "build.json";
const manifestSchema = object$1({
	version: string$1().check(_regex(/^\d[0-9A-Za-z.+-]{0,60}$/)),
	build: string$1().check(_regex(/^[0-9a-f]{12}$/)),
	files: record(string$1().check(_regex(/^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/)), string$1())
});
function nameOf({ version, build }) {
	return `${version}-${build}`;
}
function buildOf(name) {
	return {
		version: name.slice(0, -13),
		build: name.slice(-12)
	};
}
function copyFolder(folder, name) {
	return join(folder.path, VERSIONS, name);
}
function readManifest(folder) {
	return manifestSchema.parse(JSON.parse(fs.readFileSync(join(folder, MANIFEST), "utf8")));
}
function readBuild(folder) {
	const { version, build } = readManifest(folder);
	return {
		version,
		build
	};
}
function refuseLink(path) {
	if (fs.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() !== true) return;
	throw new Error(`${path} is a link. Nothing behind it was changed. Move it somewhere else, then try again.`);
}
function hasCopy(folder, name) {
	return [folder.file(VERSIONS), copyFolder(folder, name)].every((path) => fs.lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true);
}
function isIntactIn(path, name) {
	try {
		const manifest = readManifest(path);
		return nameOf(manifest) === name && Object.entries(manifest.files).every(([file, hash]) => createHash("sha256").update(fs.readFileSync(join(path, file))).digest("hex") === hash);
	} catch {
		return false;
	}
}
async function installCopy(folder, source) {
	const manifest = readManifest(source);
	const name = nameOf(manifest);
	const target = copyFolder(folder, name);
	refuseLink(folder.file(VERSIONS));
	refuseLink(target);
	if (isIntactIn(target, name)) return name;
	const pending = copyFolder(folder, `.${randomUUID()}`);
	try {
		for (const file of [...Object.keys(manifest.files), MANIFEST]) {
			fs.mkdirSync(dirname(join(pending, file)), {
				recursive: true,
				mode: 448
			});
			fs.copyFileSync(join(source, file), join(pending, file), fs.constants.COPYFILE_EXCL);
		}
		if (!isIntactIn(pending, name)) throw new Error("This plugin's built files are damaged. Install Upshot again.");
		await removeFolder(target, 5);
		replace(pending, target);
	} finally {
		await removeFolder(pending, 5);
	}
	return name;
}
function removeFolder(path, maxRetries) {
	return fs.promises.rm(path, {
		recursive: true,
		force: true,
		maxRetries
	});
}
async function keepCopies(folder, names) {
	const versions = folder.file(VERSIONS);
	refuseLink(versions);
	if (!fs.existsSync(versions)) return;
	for (const name of fs.readdirSync(versions)) {
		const path = join(versions, name);
		if (names.includes(name) || fs.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true) continue;
		try {
			await removeFolder(path, 2);
		} catch {}
	}
	if (fs.readdirSync(versions).length === 0) fs.rmdirSync(versions);
}

// server/installed/state.ts
const STATE_FILE = "startup.json";
const LOCK_LIMIT = 2e4;
const nameSchema = string$1().check(_regex(/^\d[0-9A-Za-z.+-]{0,60}-[0-9a-f]{12}$/));
const crashSchema = looseObject({
	at: number(),
	build: string$1(),
	reason: string$1()
});
const END_REASONS = [
	"crashed",
	"damaged",
	"other-server",
	"data-newer",
	"data-unreadable",
	"data-unsafe"
];
const stateSchema = looseObject({
	current: nullable(nameSchema),
	previous: nullable(nameSchema),
	wanted: boolean(),
	node: string$1(),
	python: string$1(),
	failed: array(crashSchema),
	lastCrash: nullable(crashSchema),
	ended: nullable(looseObject({
		at: number(),
		reason: string$1()
	}))
});
const NOTHING = {
	current: null,
	previous: null,
	wanted: false,
	node: "",
	python: "",
	failed: [],
	lastCrash: null,
	ended: null
};
function readState(folder) {
	const text = folder.read(STATE_FILE);
	if (text === null) return NOTHING;
	try {
		return stateSchema.parse(JSON.parse(text));
	} catch {
		return NOTHING;
	}
}
async function changeState(folder, change, finish = () => Promise.resolve()) {
	const release = await waitForLock(folder, "startup.lock", LOCK_LIMIT);
	if (release === null) throw new Error("Another Upshot command is changing how the dashboard starts. Try again in a moment.");
	try {
		const before = readState(folder);
		const after = await change(before);
		if (after === before) return after;
		folder.write(STATE_FILE, `${JSON.stringify(after, null, 2)}\n`);
		await finish(after);
		return after;
	} finally {
		release();
	}
}
function hasFailed(state, build) {
	return state.failed.some((failure) => failure.build === build);
}

// server/steps/index.ts
async function tryEach(...steps) {
	const failures = [];
	for (const step of steps) try {
		await step();
	} catch (error) {
		failures.push(error instanceof Error ? error : new Error(String(error)));
	}
	return failures;
}
function messagesOf(failures) {
	return failures.map(({ message }) => message).join("\n");
}

// server/installed/versions.ts
function compareVersions(one, other) {
	const [first, second] = [parse(one), parse(other)];
	const release = compareParts(first.release, second.release);
	if (release !== 0) return release;
	if (first.preview.length === 0 || second.preview.length === 0) return second.preview.length - first.preview.length;
	return compareParts(first.preview, second.preview);
}
function parse(version) {
	const [text = ""] = version.split("+");
	const dash = text.indexOf("-");
	return dash < 0 ? {
		release: text.split("."),
		preview: []
	} : {
		release: text.slice(0, dash).split("."),
		preview: text.slice(dash + 1).split(".")
	};
}
function compareParts(first, second) {
	for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
		const [one, other] = [first[index], second[index]];
		if (one === void 0 || other === void 0) return one === void 0 ? -1 : 1;
		if (one === other) continue;
		const [isNumber, isOtherNumber] = [/^\d+$/.test(one), /^\d+$/.test(other)];
		if (isNumber && isOtherNumber && Number(one) !== Number(other)) return Number(one) - Number(other);
		if (isNumber !== isOtherNumber) return isNumber ? -1 : 1;
		if (!isNumber) return one < other ? -1 : 1;
	}
	return 0;
}

// server/installed/update.ts
function judge(plugin, current, state, { replace, retry }) {
	if (hasFailed(state, plugin.build) && !retry) return "failed";
	const order = compareVersions(plugin.version, current.version);
	if (order === 0 && plugin.build === current.build) return "same";
	if (order > 0 || replace) return "newer";
	return order < 0 ? "older" : "different";
}
const STABLE = ["launcher.mjs", "login.pyw"];
async function installBuild(folder, source, force, programs) {
	const plugin = readBuild(source);
	let verdict = "newer";
	await changeState(folder, async (before) => {
		const runs = before.current === null || hasFailed(before, buildOf(before.current).build) ? plugin : buildOf(before.current);
		verdict = judge(plugin, runs, before, force);
		if (verdict === "failed") return before;
		const state = {
			...before,
			node: fs.existsSync(before.node) && programs.python === void 0 ? before.node : programs.node,
			python: programs.python ?? before.python,
			wanted: true
		};
		const current = nameOf(plugin);
		if (verdict === "older" || verdict === "different") return state;
		await installCopy(folder, source);
		for (const file of STABLE) {
			const text = fs.readFileSync(join(copyFolder(folder, current), file), "utf8");
			if (folder.read(file) !== text) folder.write(file, text);
		}
		const previous = before.current === current ? before.previous : before.current;
		const kept = previous === null || hasFailed(before, buildOf(previous).build) ? null : previous;
		return {
			...state,
			current,
			previous: kept,
			failed: before.failed.filter(({ build }) => build !== plugin.build),
			ended: null
		};
	}, ({ current, previous }) => keepCopies(folder, [current, previous]));
	return verdict;
}
async function removeInstalled(folder, isUnused = () => Promise.resolve(true)) {
	await changeState(folder, async (state) => await isUnused() ? {
		...state,
		current: null,
		previous: null,
		wanted: false,
		node: "",
		python: "",
		lastCrash: null,
		ended: null
	} : state, async ({ failed }) => {
		const failures = await tryEach(() => keepCopies(folder, []), ...(failed.length === 0 ? [...STABLE, STATE_FILE] : STABLE).map((file) => () => {
			removeFile(folder.file(file));
		}));
		if (failures.length > 0) throw new Error(messagesOf(failures));
	});
}

// shared/sign-in.ts
const randomTextSchema = string().regex(/^[A-Za-z0-9_-]{43}$/);
const base64url = string().regex(/^[A-Za-z0-9_-]{1,512}$/);
const TICKET_NAME = "ticket";
const proofRequestSchema = strictObject({ challenge: randomTextSchema });
const proofSchema = object({
	run: uuid(),
	signature: base64url
});
function proofText(address, run, challenge) {
	return `upshot dashboard proof 1\n${address}\n${run}\n${challenge}`;
}
const signInRequestSchema = strictObject({ ticket: randomTextSchema });
const signInSchema = object({
	token: randomTextSchema,
	publicKey: base64url
});
const sessionSchema = object({
	build: string(),
	version: string(),
	ready: boolean$1()
});
const problemSchema = object({ error: object({
	code: string(),
	message: string()
}) });
const SESSION_ENDED = "session-ended";
const SIGNED_OUT$1 = "signed-out";
const SERVER_STOPPING = "stopping";

// server/identity/index.ts
const FILE$2 = "installation-key.pem";
const FORM = { dsaEncoding: "ieee-p1363" };
function randomText() {
	return randomBytes(32).toString("base64url");
}
var Identity = class {
	#key;
	constructor(key = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey) {
		this.#key = key;
	}
	get publicKey() {
		return createPublicKey(this.#key).export({
			type: "spki",
			format: "der"
		}).toString("base64url");
	}
	prove(address, run, challenge) {
		return sign("sha256", Buffer.from(proofText(address, run, challenge)), {
			key: this.#key,
			...FORM
		}).toString("base64url");
	}
	proves(address, run, challenge, signature) {
		const key = {
			key: createPublicKey(this.#key),
			...FORM
		};
		return verify("sha256", Buffer.from(proofText(address, run, challenge)), key, Buffer.from(signature, "base64url"));
	}
	toPem() {
		return this.#key.export({
			type: "pkcs8",
			format: "pem"
		}).toString();
	}
};
function readIdentity(folder) {
	const pem = folder.read(FILE$2);
	if (pem === null) return null;
	try {
		return new Identity(createPrivateKey(pem));
	} catch {
		throw new Error(`${folder.file(FILE$2)} is damaged. Delete it to make a new key, which ends every sign-in.`);
	}
}
function openIdentity(folder) {
	const existing = readIdentity(folder);
	if (existing !== null) return existing;
	const identity = new Identity();
	folder.write(FILE$2, identity.toPem());
	return identity;
}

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
async function isAnswered(port, timeout = LOOK_DEADLINE) {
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
	}, timeout);
	const answered = await promise;
	clearTimeout(deadline);
	socket.destroy();
	return answered;
}

// shared/settings.ts
const generalSchema = strictObject({
	timeZone: _enum(["local", "utc"]),
	openOnly: boolean$1(),
	view: _enum([
		"plan",
		"list",
		"board",
		"graph",
		"timeline"
	])
});
const DEFAULT_GENERAL = {
	timeZone: "local",
	openOnly: true,
	view: "timeline"
};
const revisionSchema = hashSchema.nullable();
const generalAnswerSchema = object({
	general: generalSchema,
	revision: revisionSchema,
	problem: string().nullable()
});
const generalChangeSchema = strictObject({
	general: generalSchema,
	revision: revisionSchema
});
const rules = {
	strategy: string().nullable(),
	pin: json(),
	allow: json(),
	prefer: json()
};
const routingValuesSchema = strictObject({
	...rules,
	allowMetered: boolean$1().nullable(),
	maxCost: strictObject({
		amount: union([number$1(), string()]),
		currency: string()
	}).nullable(),
	override: strictObject({
		...rules,
		expiresAt: string().nullable()
	}).nullable()
});
const routingAnswerSchema = object({
	values: routingValuesSchema,
	exists: boolean$1(),
	revision: revisionSchema,
	problem: string().nullable()
});
const routingCheckSchema = strictObject({ values: routingValuesSchema });
const routingChangeSchema = strictObject({
	values: routingValuesSchema,
	revision: revisionSchema
});
const routingClearSchema = strictObject({ revision: revisionSchema });
const learningChangeSchema = strictObject({ enabled: boolean$1() });
const learningForgetSchema = strictObject({ project: string().min(1).max(128) });
const learningResetSchema = strictObject({ confirm: literal(true) });
const deletedSchema = object({ deleted: countSchema });
const allowanceSchema = discriminatedUnion("provider", [
	strictObject({
		provider: literal("codex"),
		scope: scopeSchema,
		limit: scopeSchema
	}),
	strictObject({
		provider: literal("claude"),
		scope: scopeSchema
	}),
	strictObject({
		provider: literal("antigravity"),
		scope: scopeSchema,
		group: _enum(["gemini", "claude_gpt"])
	})
]);
const readingChangeSchema = strictObject({
	allowance: allowanceSchema,
	windows: array$1(strictObject({
		window: string(),
		remaining: number$1().min(0).max(100),
		resetAt: timeSchema.nullable()
	})).min(1).max(2)
});
const readingsSchema = object({
	readings: array$1(object({
		source: _enum([
			"codex",
			"claude",
			"antigravity",
			"manual"
		]),
		scope: scopeSchema,
		observedAt: timeSchema,
		isStale: boolean$1(),
		pools: array$1(object({
			id: string(),
			provider: providerSchema,
			name: string().nullable(),
			windows: array$1(object({
				window: string(),
				remaining: number$1(),
				resetAt: timeSchema.nullable()
			}))
		}))
	})),
	problem: string().nullable()
});
const readingRemovalSchema = union([strictObject({
	source: readingsSchema.shape.readings.element.shape.source,
	scope: scopeSchema
}), strictObject({ all: literal(true) })]);

// shared/server.ts
const serverSectionSchema = object({
	runId: uuid(),
	version: string().min(1),
	build: string().regex(/^[0-9a-f]{12}$/),
	ready: boolean$1(),
	startedAt: timeSchema,
	settings: object({
		general: generalSchema,
		changes: int().nonnegative()
	}).optional()
});
const pairingSchema = discriminatedUnion("kind", [
	object({
		kind: literal("active"),
		code: string().length(6),
		expires: timeSchema
	}),
	object({
		kind: literal("paired"),
		name: lineSchema(60)
	}),
	object({ kind: _enum([
		"idle",
		"expired",
		"cancelled"
	]) })
]);
const pairRequest = strictObject({
	name: lineSchema(60),
	code: string().max(64)
});
const phoneStatus = object({
	enabled: boolean$1(),
	online: boolean$1(),
	address: string().nullable(),
	problem: string().nullable(),
	change: string().nullable()
});
const devicesSectionSchema = object({
	phone: phoneStatus.optional(),
	pairing: pairingSchema.optional(),
	devices: array$1(object({
		id: hashSchema,
		name: lineSchema(60),
		kind: _enum([
			"phone",
			"tablet",
			"computer"
		]),
		pairedAt: timeSchema,
		seenAt: timeSchema.nullable()
	}))
});

// server/database/migrations/activity.ts
const activity = {
	area: "activity",
	steps: [`CREATE TABLE reports (
      project TEXT NOT NULL,
      attempt TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (project, attempt, at)
    ) STRICT, WITHOUT ROWID`]
};

// server/database/migrations/devices.ts
const devices = {
	area: "devices",
	steps: [`CREATE TABLE phones (
    id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, name TEXT NOT NULL, paired INTEGER NOT NULL, seen INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE phone_access (id INTEGER PRIMARY KEY CHECK(id = 1), settings TEXT NOT NULL) STRICT;`]
};

// server/database/migrations/inbox.ts
const inbox = {
	area: "inbox",
	steps: [`CREATE TABLE inbox_sessions (
      id TEXT PRIMARY KEY,
      key_hash TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL,
      started_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE inbox_questions (
      id TEXT PRIMARY KEY,
      session TEXT NOT NULL REFERENCES inbox_sessions (id),
      told INTEGER NOT NULL DEFAULT 0,
      record TEXT NOT NULL,
      project TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.projectId'),
      state TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.state')
    ) STRICT;
    CREATE INDEX inbox_questions_by_session ON inbox_questions (session, state);
    CREATE TABLE inbox_replies (
      id TEXT PRIMARY KEY,
      taken_by TEXT REFERENCES inbox_sessions (id),
      record TEXT NOT NULL,
      question TEXT GENERATED ALWAYS AS (record ->> '$.target.questionId'),
      project TEXT GENERATED ALWAYS AS (record ->> '$.target.projectId'),
      plan TEXT GENERATED ALWAYS AS (record ->> '$.target.plan'),
      state TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.state')
    ) STRICT;
    CREATE UNIQUE INDEX inbox_one_waiting_reply ON inbox_replies (question) WHERE state = 'waiting';
    CREATE INDEX inbox_comments ON inbox_replies (project, plan, state);
    CREATE TABLE inbox_read_plans (
      project TEXT NOT NULL,
      plan TEXT NOT NULL,
      hash TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (project, plan, hash)
    ) STRICT, WITHOUT ROWID`]
};

// server/database/migrations/quota.ts
const quota = {
	area: "quota",
	steps: [`CREATE TABLE quota_readers (
      provider TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      scope TEXT NOT NULL,
      credits INTEGER,
      credits_at INTEGER,
      problem TEXT,
      needs TEXT,
      failures INTEGER NOT NULL DEFAULT 0,
      unproven INTEGER NOT NULL DEFAULT 0,
      tried_at INTEGER,
      reading TEXT,
      run TEXT,
      run_until INTEGER
    ) STRICT`]
};

// server/database/migrations/settings.ts
const settings = {
	area: "settings",
	steps: ["CREATE TABLE preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT"]
};

// server/database/index.ts
const AREAS = [
	activity,
	devices,
	inbox,
	quota,
	settings
];
const FILE$1 = "dashboard.sqlite";
const LOCK_WAIT_MS = 5e3;
const CHECK_MS = 500;
var DatabaseRefused = class extends Error {
	reason;
	constructor(reason, cause) {
		super({
			newer: "The dashboard's data was written by a newer version of Upshot.",
			unreadable: "The dashboard's data file cannot be read.",
			unsafe: "The dashboard's data file is not a private file of its own."
		}[reason], { cause });
		this.name = "DatabaseRefused";
		this.reason = reason;
	}
};
function openDatabase(folder, areas = AREAS) {
	const file = join(folder, FILE$1);
	for (const suffix of [
		"",
		"-wal",
		"-shm"
	]) {
		const entry = lstatSync(file + suffix, { throwIfNoEntry: false });
		if (entry !== void 0 && (!entry.isFile() || entry.nlink > 1)) throw new DatabaseRefused("unsafe");
	}
	const sql = new DatabaseSync(file, { timeout: LOCK_WAIT_MS });
	try {
		versionsIn(sql, areas);
		turnOnLog(sql);
		sql.exec("PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON");
		migrate(sql, areas);
		return new SharedDatabase(sql);
	} catch (error) {
		sql.close();
		throw error instanceof DatabaseRefused ? error : new DatabaseRefused("unreadable", error);
	}
}
function turnOnLog(sql) {
	const limit = performance.now() + LOCK_WAIT_MS;
	for (;;) try {
		sql.exec("PRAGMA journal_mode = WAL");
		return;
	} catch (error) {
		if (!busySchema.safeParse(error).success || performance.now() > limit) throw error;
		Atomics.wait(PAUSE, 0, 0, 10);
	}
}
const PAUSE = new Int32Array(new SharedArrayBuffer(4));
const busySchema = object({ errcode: literal(5) });
const versionSchema = object({
	area: string(),
	version: int().positive()
});
function versionsIn(sql, areas) {
	const rows = sql.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'areas'").get() !== void 0 ? array$1(versionSchema).parse(sql.prepare("SELECT area, version FROM areas WHERE version > 0").all()) : [];
	const known = new Map(areas.map(({ area, steps }) => [area, steps.length]));
	if (rows.some(({ area, version }) => version > (known.get(area) ?? 0))) throw new DatabaseRefused("newer");
	return new Map(rows.map(({ area, version }) => [area, version]));
}
function migrate(sql, areas) {
	const behind = () => {
		const versions = versionsIn(sql, areas);
		return areas.filter(({ area, steps }) => (versions.get(area) ?? 0) < steps.length).map((one) => ({
			...one,
			from: versions.get(one.area) ?? 0
		}));
	};
	transaction(sql, "IMMEDIATE", () => {
		sql.exec("CREATE TABLE IF NOT EXISTS areas (area TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, changes INTEGER NOT NULL DEFAULT 0) STRICT");
		for (const { area, steps, from } of behind()) {
			for (const step of steps.slice(from)) sql.exec(step);
			sql.prepare("INSERT INTO areas (area, version) VALUES (?, ?) ON CONFLICT (area) DO UPDATE SET version = excluded.version").run(area, steps.length);
		}
	});
}
function transaction(sql, kind, work) {
	sql.exec(`BEGIN ${kind}`);
	try {
		const result = work();
		sql.exec("COMMIT");
		return result;
	} catch (error) {
		if (sql.isTransaction) sql.exec("ROLLBACK");
		throw error;
	}
}
var SharedDatabase = class {
	#sql;
	#watchers = /* @__PURE__ */ new Map();
	#timer;
	#dataVersion;
	#changes;
	constructor(sql) {
		this.#sql = sql;
		this.#dataVersion = this.#readDataVersion();
		this.#changes = this.#readChanges();
		this.#timer = setInterval(() => {
			this.#look();
		}, CHECK_MS);
		this.#timer.unref();
	}
	read(query) {
		return transaction(this.#sql, "DEFERRED", () => query(this.#sql));
	}
	write(area, change) {
		const result = transaction(this.#sql, "IMMEDIATE", () => {
			const changed = change(this.#sql);
			this.#sql.prepare("INSERT INTO areas (area, changes) VALUES (?, 1) ON CONFLICT (area) DO UPDATE SET changes = changes + 1").run(area);
			return changed;
		});
		this.#announce();
		return result;
	}
	watch(area, changed) {
		const watchers = this.#watchers.get(area) ?? /* @__PURE__ */ new Set();
		this.#watchers.set(area, watchers.add(changed));
		return () => {
			watchers.delete(changed);
		};
	}
	close() {
		clearInterval(this.#timer);
		this.#watchers.clear();
		if (this.#sql.isOpen) this.#sql.close();
	}
	#look() {
		try {
			const version = this.#readDataVersion();
			if (version === this.#dataVersion) return;
			this.#announce();
			this.#dataVersion = version;
		} catch {}
	}
	#announce() {
		const before = this.#changes;
		this.#changes = this.#readChanges();
		for (const [area, changes] of this.#changes) if (changes !== (before.get(area) ?? 0)) for (const changed of this.#watchers.get(area) ?? []) changed();
	}
	#readDataVersion() {
		return object({ data_version: number$1() }).parse(this.#sql.prepare("PRAGMA data_version").get()).data_version;
	}
	#readChanges() {
		const rows = array$1(object({
			area: string(),
			changes: number$1()
		})).parse(this.#sql.prepare("SELECT area, changes FROM areas").all());
		return new Map(rows.map(({ area, changes }) => [area, changes]));
	}
};

// shared/inbox.ts
const idSchema = uuid();
const optionSchema = object({
	id: lineSchema(40),
	label: lineSchema(120),
	effect: textSchema(400).nullable(),
	suggested: boolean$1()
});
const questionTextSchema = object({
	text: textSchema(500),
	detail: textSchema(2e3).nullable(),
	options: array$1(optionSchema).max(6).refine((options) => new Set(options.map(({ id }) => id)).size === options.length, "Give each option its own id."),
	allowText: boolean$1()
});
const questionSchema = object({
	id: idSchema,
	projectId: hashSchema,
	plan: planNameSchema.nullable(),
	sliceRef: sliceRefSchema.nullable(),
	provider: providerSchema,
	...questionTextSchema.shape,
	revision: int().positive(),
	previous: object({
		text: textSchema(500),
		reason: textSchema(400).nullable(),
		changedAt: timeSchema
	}).nullable(),
	askedAt: timeSchema,
	answerIn: _enum(["dashboard", "chat"]),
	state: _enum([
		"open",
		"answered",
		"withdrawn",
		"dismissed"
	]),
	closedAt: timeSchema.optional()
});
const replyBodySchema = object({
	option: lineSchema(40).nullable(),
	note: textSchema(4e3).nullable()
}).refine(({ option, note }) => option !== null || note !== null, "Choose an option or write a note.");
const replyTargetSchema = discriminatedUnion("kind", [object({
	kind: literal("question"),
	questionId: idSchema,
	revision: int().positive()
}), object({
	kind: literal("paragraph"),
	projectId: hashSchema,
	plan: planNameSchema,
	source: planSourceSchema,
	paragraph: paragraphSchema,
	excerpt: string().max(400)
})]);
const outdatedReasonSchema = _enum([
	"question-changed",
	"answered-in-chat",
	"withdrawn",
	"dismissed",
	"paragraph-changed",
	"version-gone"
]);
const replySchema$1 = object({
	id: idSchema,
	target: replyTargetSchema,
	body: replyBodySchema,
	optionLabel: lineSchema(120).optional(),
	version: int().positive(),
	state: _enum([
		"waiting",
		"picked-up",
		"done",
		"outdated"
	]),
	from: discriminatedUnion("kind", [object({ kind: literal("pc") }), object({
		kind: literal("device"),
		name: lineSchema(60)
	})]),
	delivery: literal("checkpoint"),
	sentAt: timeSchema,
	pickedUpAt: timeSchema.nullable(),
	pickedUpBy: providerSchema.nullable(),
	doneAt: timeSchema.nullable(),
	outdatedAt: timeSchema.nullable(),
	outdatedBecause: outdatedReasonSchema.optional(),
	result: lineSchema(400).nullable()
});
const inboxSectionSchema = object({
	questions: array$1(questionSchema),
	replies: array$1(replySchema$1),
	readPlans: array$1(planReadSchema)
});
const CLOSED_BY_PERSON = "Closed by you";
const NO_RESULT_AFTER = 72e5;
function hasNoResult({ state, pickedUpAt }, now) {
	return state === "picked-up" && pickedUpAt !== null && now - Date.parse(pickedUpAt) > NO_RESULT_AFTER;
}
const paragraphPlaceSchema = strictObject({
	kind: literal("paragraph"),
	projectId: hashSchema,
	plan: planNameSchema,
	source: planSourceSchema,
	paragraph: paragraphSchema
});
const sendRequestSchema = strictObject({
	id: idSchema,
	target: discriminatedUnion("kind", [strictObject({
		kind: literal("question"),
		questionId: idSchema,
		revision: int().positive()
	}), paragraphPlaceSchema]),
	body: replyBodySchema
});
const editRequestSchema = strictObject({
	id: idSchema,
	version: int().positive(),
	body: replyBodySchema
});
const closeRequestSchema = strictObject({ id: idSchema });
const dismissRequestSchema = strictObject({ questionId: idSchema });
const readRequestSchema = planReadSchema.omit({ readAt: true }).strict();
const inboxRefusalSchema = _enum([
	"picked-up",
	"edited",
	"question-changed",
	"question-closed",
	"already-replied",
	"outdated",
	"finished",
	"paragraph-changed",
	"version-gone",
	"plan-changed",
	"chat-only",
	"invalid-body",
	"too-early",
	"not-found",
	"disk-full",
	"busy"
]);

// server/http/problem.ts
var Problem = class extends Error {
	status;
	code;
	constructor(status, code, message) {
		super(message);
		this.status = status;
		this.code = code;
	}
};

// server/log/index.ts
const FILE = "server.log";
const LIMIT$1 = 1048576;
const noLog = () => void 0;
function openLog(folder) {
	const file = folder.file(FILE);
	folder.ensure(FILE);
	if (statSync(file).size >= LIMIT$1) folder.write(FILE, "");
	return (event, details = {}) => {
		const { code, count } = details;
		const line = {
			at: (/* @__PURE__ */ new Date()).toISOString(),
			event,
			code: code === void 0 || /^[\w-]{1,60}$/.test(code) ? code : "unnamed",
			count
		};
		try {
			appendFileSync(file, `${JSON.stringify(line)}\n`);
		} catch {}
	};
}
function codeOf(error) {
	if (!(error instanceof Error)) return "unknown";
	return "code" in error && typeof error.code === "string" ? error.code : error.name;
}

// server/http/checks.ts
const SECURITY_HEADERS = {
	"cache-control": "no-store",
	"content-security-policy": [
		"default-src 'none'",
		"script-src 'self'",
		"style-src 'self'",
		"img-src 'self' data:",
		"font-src 'self'",
		"connect-src 'self'",
		"manifest-src 'self'",
		"worker-src 'self'",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'"
	].join("; "),
	"cross-origin-opener-policy": "same-origin",
	"cross-origin-resource-policy": "same-origin",
	"referrer-policy": "no-referrer",
	"x-content-type-options": "nosniff",
	"x-frame-options": "DENY"
};
const READS = /* @__PURE__ */ new Set(["GET", "HEAD"]);
const FORWARDED = /^(?:tailscale-|x-forwarded-|forwarded$)/;
function addChecks(server, checks) {
	server.decorateRequest("session", null);
	server.removeContentTypeParser("text/plain");
	server.addHook("onRequest", async (request, reply) => {
		reply.headers(SECURITY_HEADERS);
		const address = checks.address();
		const { phone } = checks;
		const login = request.headers["tailscale-user-login"];
		const marker = request.headers["x-upshot-check"];
		if (phone && request.url === "/api/proof") phone.observe(typeof marker === "string" ? marker : void 0, request.headers.host, typeof login === "string" ? login : void 0);
		if (address === null || !isOwnHost(request, address)) return reply.code(421).send();
		if (phone) {
			if (!phone.owner || login !== phone.owner || request.headers["tailscale-funnel-request"] !== void 0) return reply.code(403).send();
			if (!phone.ready() && request.url !== "/api/proof") return reply.code(503).send();
		}
		checkOrigin(request, address, phone !== void 0);
		if (checks.stopping()) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Open the dashboard again in a moment.");
		if (phone && request.routeOptions.url === "/api/pair" && phone.paired.state.kind !== "active") return reply.code(404).send();
		if (!READS.has(request.method) && !isJson(request)) throw new Problem(415, "json-only", "This server accepts only JSON.");
		if (!isPage(request)) checkAccess(request, checks);
	});
	server.setNotFoundHandler((request, reply) => {
		if (isPage(request)) return checks.sendPage(request, reply);
		throw new Problem(404, "not-found", "This server has nothing at that address.");
	});
	server.setErrorHandler((error, _request, reply) => sendProblem(reply, error, checks.log));
}
function isOwnHost(request, address) {
	return `${address?.startsWith("https://") ? "https" : "http"}://${request.headers.host ?? ""}` === address;
}
function refuseUnreadable(error, request, reply, { address, log }) {
	if (isOwnHost(request, address())) sendProblem(reply, error, log);
	else reply.code(421).headers(SECURITY_HEADERS).send();
}
function sendProblem(reply, error, log) {
	const problem = error instanceof Problem ? error : frameworkProblem(error);
	if (problem.status >= 500 && problem.code !== "stopping") log("request-failed", { code: codeOf(error) });
	return reply.code(problem.status).headers(SECURITY_HEADERS).send({ error: {
		code: problem.code,
		message: problem.message
	} });
}
function frameworkProblem(error) {
	const status = error instanceof Error && "statusCode" in error ? error.statusCode : 500;
	if (status === 413) return new Problem(413, "too-large", "The request is larger than this server accepts.");
	if (status === 415) return new Problem(415, "json-only", "This server accepts only JSON.");
	if (typeof status === "number" && status >= 400 && status < 500) return new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
	return new Problem(500, "internal", "Something went wrong in the dashboard's server. Try again.");
}
function checkOrigin(request, address, phone) {
	const { headers } = request;
	if (!phone && Object.keys(headers).some((name) => FORWARDED.test(name))) throw new Problem(403, "forwarded", "This address does not accept forwarded requests.");
	const { origin, "sec-fetch-site": site } = headers;
	const fromAnotherOrigin = origin !== void 0 && origin !== address;
	const fromAnotherSite = site !== void 0 && site !== "same-origin" && site !== "none";
	if (!(isPage(request) ? !fromAnotherOrigin && (!fromAnotherSite || isNavigation(request)) : !fromAnotherOrigin && !fromAnotherSite && (origin === address || READS.has(request.method) && site === "same-origin"))) throw new Problem(403, "cross-site", "Only the dashboard's own page may ask this.");
}
function isPage(request) {
	if (request.is404) return isNavigation(request) && !/^\/api(?:[/?]|$)/.test(request.url);
	return request.routeOptions.config.access === "page";
}
function isNavigation({ method, headers }) {
	return method === "GET" && headers["sec-fetch-mode"] === "navigate" && headers["sec-fetch-dest"] === "document";
}
function isJson(request) {
	return /^application\/json\s*(?:;|$)/i.test(request.headers["content-type"] ?? "");
}
function checkAccess(request, { sessions, control }) {
	const access = request.is404 ? "session" : request.routeOptions.config.access ?? "session";
	if (access === "open") return;
	const [, scheme, secret = ""] = /^(Bearer|Upshot-Command) ([\w-]{43})$/.exec(request.headers.authorization ?? "") ?? [];
	if (access === "command") {
		if (scheme !== "Upshot-Command" || !isSame(secret, control)) throw signInNeeded();
		return;
	}
	if (scheme !== "Bearer") throw signInNeeded();
	const session = sessions.find(secret);
	if (session === "signed-out") throw new Problem(401, SIGNED_OUT$1, "You signed out of the dashboard.");
	if (session === "session-ended") throw new Problem(401, SESSION_ENDED, "This sign-in has ended. Open the dashboard again.");
	if (!READS.has(request.method) && !session.mayWrite()) throw new Problem(429, "too-many-writes", "That was a lot at once. Wait a minute, then try again.");
	request.session = session;
}
function signInNeeded() {
	return new Problem(401, "sign-in-needed", "This needs a sign-in. Open the dashboard again.");
}
function isSame(a, b) {
	const [left, right] = [a, b].map((text) => createHash("sha256").update(text).digest());
	return left !== void 0 && right !== void 0 && timingSafeEqual(left, right);
}

// server/http/index.ts
function route(description) {
	return define(description, "session", (input) => {
		const { session } = input.request;
		if (session === null) throw new Error("A session route ran without a session.");
		return description.handle({
			...input,
			session
		});
	});
}
function routeWithoutSession(description) {
	return define(description, description.access, description.handle);
}
const noBody = _undefined();
const emptyBody = strictObject({});
function define(description, access, handle) {
	const { method, path, audience = "pc", body } = description;
	return {
		method,
		path,
		audience,
		access,
		handle: (request, reply) => {
			const checked = body.safeParse(request.body);
			if (!checked.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
			return handle({
				body: checked.data,
				request,
				reply
			});
		}
	};
}
function addRoutes(server, routes) {
	for (const { method, path: url, access, handle } of routes) server.route({
		method,
		url,
		config: { access },
		handler: async (request, reply) => handle(request, reply)
	});
}

// server/inbox/plans.ts
const LONGEST_EXCERPT = 400;
const BELIEVED_GONE_AFTER = 12e4;
function paragraphsIn(blocks) {
	const keys = new Set(blocks.map(({ paragraph }) => paragraphKey(paragraph)));
	return (paragraph) => keys.has(paragraphKey(paragraph));
}
var LivePlans = class {
	#data;
	#now;
	#missingSince = /* @__PURE__ */ new Map();
	constructor(data, now) {
		this.#data = data;
		this.#now = now;
	}
	placeOf({ projectId, plan, source, paragraph }) {
		const document = this.#data.plan(projectId, plan, source);
		if (document === null) return "version-gone";
		const block = document.blocks.find((one) => paragraphKey(one.paragraph) === paragraphKey(paragraph));
		return block === void 0 ? "paragraph-changed" : {
			source: document.source,
			excerpt: excerptOf(block)
		};
	}
	isProposed(read) {
		return this.#versions(read).some(({ hash, state }) => hash === read.hash && state === "proposed");
	}
	isCurrent(read) {
		return this.#project(read.projectId) === null || this.#versions(read).some(({ hash }) => hash === read.hash);
	}
	fateOf(target) {
		const { projectId, plan, source, paragraph } = target;
		const project = this.#project(projectId);
		if (project === null || this.#data.sections.get(`project:${projectId}`)?.stale !== null) return "stays";
		const documents = this.#versions(target).map((version) => ({
			source: version.source,
			document: this.#data.plan(projectId, plan, version.source)
		}));
		const own = documents.find((one) => isSameSource(one.source, source));
		const key = JSON.stringify([
			projectId,
			plan,
			source.kind === "worktree" ? source.id : null
		]);
		if (own !== void 0) {
			this.#missingSince.delete(key);
			return own.document === null || has(own.document, paragraph) ? "stays" : "paragraph-changed";
		}
		const certainty = howGone(project, source);
		if (certainty === "unknown") return "stays";
		if (certainty === "unlikely") {
			const since = this.#missingSince.get(key) ?? this.#now();
			this.#missingSince.set(key, since);
			if (this.#now() - since < BELIEVED_GONE_AFTER) return "stays";
		}
		return documents.filter((one) => one.source.kind === "default" || source.kind === "worktree" && certainty === "unlikely").find(({ document }) => has(document, paragraph))?.source ?? "version-gone";
	}
	#versions({ projectId, plan }) {
		return this.#project(projectId)?.planVersions.filter((version) => version.plan === plan) ?? [];
	}
	#project(projectId) {
		const section = this.#data.sections.get(`project:${projectId}`);
		return section !== void 0 && "state" in section.data && section.data.state === "available" ? section.data : null;
	}
};
function howGone({ planVersions, worktrees, sources }, source) {
	if (sources.plans === "unavailable" && !sources.noPlans && !planVersions.some((version) => version.source.kind === "default")) return "unknown";
	if (source.kind === "default") return "unlikely";
	const worktree = worktrees.find(({ id }) => id === source.id);
	if (worktree !== void 0) return worktree.prunable ? "certain" : "unlikely";
	return sources.worktrees === "available" && sources.worktreesTotal === null ? "certain" : "unknown";
}
function has(document, paragraph) {
	return document !== null && paragraphsIn(document.blocks)(paragraph);
}
function excerptOf(block) {
	const text = textOf(block).replace(/\s+/g, " ").trim();
	return text.length <= LONGEST_EXCERPT ? text : `${text.slice(0, 399).replace(/[\uD800-\uDBFF]$/, "")}…`;
}
function textOf(block) {
	switch (block.type) {
		case "heading":
		case "paragraph":
		case "item": return plainText(block.text);
		case "code":
		case "html": return block.text;
		case "table": return [block.header, ...block.rows].map((row) => row.map(plainText).join(" | ")).join("\n");
		case "rule": return "";
	}
}

// server/inbox/refused.ts
var Refused = class extends Error {
	kind;
	code;
	constructor(kind, code, message) {
		super(message);
		this.name = "Refused";
		this.kind = kind;
		this.code = code;
	}
};
const BUSY = 5;
const FULL = 13;
const sqliteErrorSchema = object({ errcode: int() });
function storageRefusal(error) {
	const code = ((sqliteErrorSchema.safeParse(error).data ?? sqliteErrorSchema.safeParse(error instanceof Error ? error.cause : null).data)?.errcode ?? 0) & 255;
	if (code === BUSY) return new Refused("unsaved", "busy", "The dashboard's data is in use by another program. Nothing was changed. Try again.");
	return code === FULL ? new Refused("unsaved", "disk-full", "The disk is full, so nothing was changed. Make room, then try again.") : null;
}

// server/inbox/records.ts
const questionRows = array$1(object({
	record: string(),
	session: string()
}));
const replyRows = array$1(object({
	record: string(),
	taken_by: string().nullable()
}));
function questionsIn(sql, rest, ...values) {
	return questionRows.parse(sql.prepare(`SELECT record, session FROM inbox_questions ${rest}`).all(...values)).map(({ record, session }) => ({
		question: questionSchema.parse(JSON.parse(record)),
		session
	}));
}
function repliesIn(sql, rest, ...values) {
	return replyRows.parse(sql.prepare(`SELECT record, taken_by FROM inbox_replies ${rest}`).all(...values)).map(({ record, taken_by: takenBy }) => ({
		reply: replySchema$1.parse(JSON.parse(record)),
		takenBy
	}));
}
function addQuestion(sql, question, session) {
	sql.prepare("INSERT INTO inbox_questions (id, session, record) VALUES (?, ?, ?)").run(question.id, session, questionText(question));
}
function saveQuestion(sql, question) {
	sql.prepare("UPDATE inbox_questions SET record = ? WHERE id = ?").run(questionText(question), question.id);
}
function addReply(sql, reply, takenBy = null) {
	sql.prepare("INSERT INTO inbox_replies (id, taken_by, record) VALUES (?, ?, ?)").run(reply.id, takenBy, replyText(reply));
}
function saveReply(sql, reply, takenBy) {
	sql.prepare("UPDATE inbox_replies SET record = ?, taken_by = ? WHERE id = ?").run(replyText(reply), takenBy, reply.id);
}
function addReadPlan(sql, { projectId, plan, hash, readAt }) {
	sql.prepare("INSERT OR IGNORE INTO inbox_read_plans (project, plan, hash, read_at) VALUES (?, ?, ?, ?)").run(projectId, plan, hash, readAt);
}
function readPlansIn(sql) {
	return array$1(planReadSchema).parse(sql.prepare("SELECT project AS projectId, plan, hash, read_at AS readAt FROM inbox_read_plans ORDER BY read_at, project, plan, hash").all());
}
function questionText(question) {
	return JSON.stringify(questionSchema.parse(question));
}
function replyText(reply) {
	return JSON.stringify(replySchema$1.parse(reply));
}

// server/inbox/service.ts
const MOST_OPEN_QUESTIONS = 200;
const KEPT_FOR = 2592e6;
const AGENTS = {
	claude: "Claude",
	codex: "Codex",
	antigravity: "Antigravity",
	other: "An agent"
};
var Inbox = class {
	#database;
	#now;
	constructor(database, now) {
		this.#database = database;
		this.#now = now;
	}
	addSession({ id, provider }, key) {
		this.#write((sql) => sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES (?, ?, ?, ?)").run(id, hashOf(key), provider, this.#time()));
	}
	findSession(key) {
		const row = this.#read((sql) => sql.prepare("SELECT id, provider FROM inbox_sessions WHERE key_hash = ?").get(hashOf(key)));
		return row === void 0 ? null : object({
			id: string(),
			provider: providerSchema
		}).parse(row);
	}
	ask(session, asked) {
		return this.#write((sql) => {
			if (questionsIn(sql, "WHERE project = ? AND state = 'open'", asked.projectId).length >= MOST_OPEN_QUESTIONS) throw new Refused("not-allowed", "too-many-questions", `This project has ${String(MOST_OPEN_QUESTIONS)} open questions already. Withdraw some first.`);
			const question = {
				...asked,
				id: randomUUID(),
				provider: session.provider,
				revision: 1,
				previous: null,
				askedAt: this.#time(),
				state: "open"
			};
			addQuestion(sql, question, session.id);
			return question;
		});
	}
	revise(session, id, { reason, ...changes }) {
		return this.#write((sql) => {
			const question = this.#ownOpenQuestion(sql, session, id);
			const { text, detail, options, allowText } = question;
			const next = {
				text: changes.text ?? text,
				detail: changes.detail === void 0 ? detail : changes.detail,
				options: changes.options ?? options,
				allowText: changes.allowText ?? allowText
			};
			if (JSON.stringify(next) === JSON.stringify({
				text,
				detail,
				options,
				allowText
			})) return question;
			const revised = {
				...question,
				...next,
				revision: question.revision + 1,
				previous: {
					text,
					reason,
					changedAt: this.#time()
				}
			};
			checkAnswerable(revised);
			saveQuestion(sql, revised);
			this.#outdateReply(sql, id, "question-changed");
			return revised;
		});
	}
	withdraw(session, id, because) {
		return this.#write((sql) => {
			const withdrawn = this.#closed(this.#ownOpenQuestion(sql, session, id), "withdrawn");
			saveQuestion(sql, withdrawn);
			this.#outdateReply(sql, id, because);
			return withdrawn;
		});
	}
	take(session, copy) {
		return this.#changeIfAny((sql) => {
			const replies = repliesIn(sql, "WHERE state = 'waiting' AND question IN (SELECT id FROM inbox_questions WHERE session = ?)", session.id);
			const dismissed = questionsIn(sql, "WHERE session = ? AND state = 'dismissed' AND told = 0", session.id).map(({ question }) => question);
			const comments = copy === null ? [] : waitingComments(sql, copy.projectId, copy.plan).map((comment) => ({
				...comment,
				fate: copy.fateOf(comment.target)
			}));
			const lost = comments.flatMap(({ reply, fate }) => fate === "there" || fate === "unknown" ? [] : [{
				reply,
				fate
			}]);
			const matching = comments.filter(({ target, fate }) => fate === "there" && copy?.has(target.paragraph));
			return replies.length + dismissed.length + lost.length + matching.length === 0 ? null : {
				replies,
				dismissed,
				lost,
				matching
			};
		}, (sql, { replies, dismissed, lost, matching }) => {
			const pickUp = (reply) => {
				const picked = {
					...reply,
					state: "picked-up",
					pickedUpAt: this.#time(),
					pickedUpBy: session.provider
				};
				saveReply(sql, picked, session.id);
				return picked;
			};
			for (const { reply, fate } of lost) this.#outdate(sql, reply, fate);
			const tell = sql.prepare("UPDATE inbox_questions SET told = 1 WHERE id = ?");
			for (const { id } of dismissed) tell.run(id);
			return {
				dismissed,
				comments: matching.map(({ reply }) => pickUp(reply)),
				replies: replies.flatMap(({ reply }) => {
					const [held] = reply.target.kind === "question" ? questionsIn(sql, "WHERE id = ?", reply.target.questionId) : [];
					if (held === void 0) return [];
					const question = this.#closed(held.question, "answered");
					saveQuestion(sql, question);
					return [{
						reply: pickUp(reply),
						question
					}];
				})
			};
		}) ?? {
			replies: [],
			comments: [],
			dismissed: []
		};
	}
	sourcesOfComments(projectId, plan) {
		return this.#read((sql) => waitingComments(sql, projectId, plan)).map(({ target }) => target.source);
	}
	hasOpenQuestion(session) {
		return this.#read((sql) => questionsIn(sql, "WHERE session = ? AND state = 'open'", session.id)).some(({ question }) => question.answerIn === "dashboard");
	}
	finish(session, id, result) {
		return this.#write((sql) => {
			const { reply, takenBy } = this.#heldReply(sql, id);
			if (takenBy !== session.id) throw new Refused("not-allowed", "wrong-key", "This session did not take that, so it cannot finish it.");
			if (reply.state !== "picked-up") throw new Refused("conflict", "finished", reply.result === "Closed by you" ? "The person closed this, because it had no result for more than two hours. Nothing was changed." : "This is already finished. Nothing was changed.");
			const done = {
				...reply,
				state: "done",
				doneAt: this.#time(),
				result
			};
			saveReply(sql, done, takenBy);
			return done;
		});
	}
	send({ id, target, body }, from, placeOf) {
		return this.#write((sql) => {
			const [saved] = repliesIn(sql, "WHERE id = ?", id);
			if (saved !== void 0) {
				if (isSameTarget(saved.reply.target, target)) return saved.reply;
				throw new Refused("conflict", "edited", "Something else was saved under this ID.");
			}
			const reply = withLabel({
				id,
				target: target.kind === "question" ? this.#openTarget(sql, target, body) : commentTarget(target, body, placeOf),
				body,
				version: 1,
				state: "waiting",
				from,
				delivery: "checkpoint",
				sentAt: this.#time(),
				pickedUpAt: null,
				pickedUpBy: null,
				doneAt: null,
				outdatedAt: null,
				result: null
			}, this.#optionsOf(sql, target));
			addReply(sql, reply);
			return reply;
		});
	}
	edit({ id, version, body }, from) {
		return this.#write((sql) => {
			const { reply, takenBy } = this.#heldReply(sql, id);
			if (reply.version > version && JSON.stringify(reply.body) === JSON.stringify(body)) return reply;
			switch (reply.state) {
				case "picked-up": throw new Refused("conflict", "picked-up", `${AGENTS[reply.pickedUpBy ?? "other"]} already picked this up. Your text was not sent.`);
				case "done": throw new Refused("conflict", "finished", "This is already finished. Your text was not sent.");
				case "outdated": throw new Refused("conflict", "outdated", "This is outdated, because what it was about changed. Your text was not sent.");
			}
			if (reply.version !== version) throw new Refused("conflict", "edited", "This was edited somewhere else. Your text was not sent.");
			if (reply.target.kind === "question") checkBody(this.#heldQuestion(sql, reply.target.questionId).question, body);
			else checkComment(body);
			const edited = withLabel({
				...reply,
				body,
				from,
				version: version + 1
			}, this.#optionsOf(sql, reply.target));
			saveReply(sql, edited, takenBy);
			return edited;
		});
	}
	close(id) {
		this.#write((sql) => {
			const { reply, takenBy } = this.#heldReply(sql, id);
			if (reply.result === "Closed by you") return;
			if (reply.state === "done") throw new Refused("conflict", "finished", "The agent finished this a moment ago.");
			if (!hasNoResult(reply, this.#now())) throw new Refused("conflict", "too-early", "You can close this once an agent has had it for two hours without a result.");
			saveReply(sql, {
				...reply,
				state: "done",
				doneAt: this.#time(),
				result: CLOSED_BY_PERSON
			}, takenBy);
		});
	}
	dismiss(questionId) {
		this.#write((sql) => {
			const { question } = this.#heldQuestion(sql, questionId);
			if (question.state === "dismissed") return;
			if (question.state !== "open") throw new Refused("conflict", "question-closed", question.state === "answered" ? "The agent already picked up your reply." : "The agent already withdrew this question.");
			saveQuestion(sql, this.#closed(question, "dismissed"));
			this.#outdateReply(sql, questionId, "dismissed");
		});
	}
	markRead(read) {
		this.#write((sql) => {
			addReadPlan(sql, {
				...read,
				readAt: this.#time()
			});
		});
	}
	section() {
		return this.#read((sql) => ({
			questions: questionsIn(sql, "ORDER BY record ->> '$.askedAt', id").map(({ question }) => question),
			replies: repliesIn(sql, "ORDER BY record ->> '$.sentAt', rowid").map(({ reply }) => reply),
			readPlans: readPlansIn(sql)
		}));
	}
	settleComments(fateOf) {
		this.#changeIfAny((sql) => {
			const fates = waitingComments(sql).map(({ reply, target }) => ({
				reply,
				target,
				fate: fateOf(target)
			})).filter(({ fate }) => fate !== "stays");
			return fates.length === 0 ? null : fates;
		}, (sql, fates) => {
			for (const { reply, target, fate } of fates) if (typeof fate === "object") saveReply(sql, {
				...reply,
				target: {
					...target,
					source: fate
				}
			}, null);
			else if (fate !== "stays") this.#outdate(sql, reply, fate);
		});
	}
	forgetProjects(isRegistered) {
		this.#changeIfAny((sql) => {
			const rows = sql.prepare("SELECT project FROM inbox_questions UNION SELECT project FROM inbox_replies WHERE project IS NOT NULL UNION SELECT project FROM inbox_read_plans").all();
			const gone = array$1(object({ project: string() })).parse(rows).filter(({ project }) => !isRegistered(project));
			return gone.length === 0 ? null : gone;
		}, (sql, gone) => {
			for (const { project } of gone) {
				sql.prepare("DELETE FROM inbox_replies WHERE project = ?1 OR question IN (SELECT id FROM inbox_questions WHERE project = ?1)").run(project);
				sql.prepare("DELETE FROM inbox_questions WHERE project = ?").run(project);
				sql.prepare("DELETE FROM inbox_read_plans WHERE project = ?").run(project);
			}
		});
	}
	prune(isCurrent) {
		const limit = this.#limit();
		this.#changeIfAny((sql) => {
			const replies = repliesIn(sql, "WHERE state IN ('done', 'outdated')").map(({ reply }) => reply).filter(({ doneAt, outdatedAt }) => (doneAt ?? outdatedAt ?? limit) < limit);
			const questions = questionsIn(sql, "WHERE state <> 'open'").map(({ question }) => question).filter(({ id, closedAt = limit }) => closedAt < limit && repliesIn(sql, "WHERE question = ?", id).every(({ reply }) => replies.some((one) => one.id === reply.id)));
			const reads = readPlansIn(sql).filter((read) => read.readAt < limit && !isCurrent(read));
			return replies.length + questions.length + reads.length === 0 ? null : {
				replies,
				questions,
				reads
			};
		}, (sql, { replies, questions, reads }) => {
			for (const { id } of replies) sql.prepare("DELETE FROM inbox_replies WHERE id = ?").run(id);
			for (const { id } of questions) sql.prepare("DELETE FROM inbox_questions WHERE id = ?").run(id);
			for (const { projectId, plan, hash } of reads) sql.prepare("DELETE FROM inbox_read_plans WHERE project = ? AND plan = ? AND hash = ?").run(projectId, plan, hash);
		});
	}
	forgetOldSessions() {
		return this.#changeIfAny((sql) => {
			const rows = sql.prepare(`SELECT id FROM inbox_sessions WHERE started_at < ?
        AND id NOT IN (SELECT session FROM inbox_questions) AND id NOT IN (SELECT taken_by FROM inbox_replies WHERE taken_by IS NOT NULL)`).all(this.#limit());
			const ids = array$1(object({ id: string() })).parse(rows).map(({ id }) => id);
			return ids.length === 0 ? null : ids;
		}, (sql, ids) => {
			for (const id of ids) sql.prepare("DELETE FROM inbox_sessions WHERE id = ?").run(id);
			return ids;
		}) ?? [];
	}
	#heldQuestion(sql, id) {
		const [held] = questionsIn(sql, "WHERE id = ?", id);
		if (held === void 0) throw new Refused("not-found", "not-found", "There is no such question. Its project may have been removed, or it ended more than 30 days ago.");
		return held;
	}
	#heldReply(sql, id) {
		const [held] = repliesIn(sql, "WHERE id = ?", id);
		if (held === void 0) throw new Refused("not-found", "not-found", "There is no such reply or comment. Its project may have been removed, or it ended more than 30 days ago.");
		return held;
	}
	#optionsOf(sql, target) {
		return target.kind === "question" ? this.#heldQuestion(sql, target.questionId).question.options : [];
	}
	#ownOpenQuestion(sql, { id: own }, id) {
		const { question, session } = this.#heldQuestion(sql, id);
		if (session !== own) throw new Refused("not-allowed", "wrong-key", "Another session asked this question.");
		switch (question.state) {
			case "open": return question;
			case "answered": throw new Refused("conflict", "picked-up", "The reply to this question was already picked up. Finish that instead.");
			case "withdrawn": throw new Refused("conflict", "question-closed", "This question is already withdrawn.");
			case "dismissed": throw new Refused("conflict", "question-closed", "The person dismissed this question.");
		}
	}
	#openTarget(sql, target, body) {
		const { question } = this.#heldQuestion(sql, target.questionId);
		if (question.answerIn === "chat") throw new Refused("not-allowed", "chat-only", "Answer this question in the agent's chat.");
		if (question.state !== "open") throw new Refused("conflict", "question-closed", "This question is no longer open.");
		if (question.revision !== target.revision) throw new Refused("conflict", "question-changed", "The question changed. Read it again before you reply.");
		if (repliesIn(sql, "WHERE question = ? AND state = 'waiting'", question.id).length > 0) throw new Refused("conflict", "already-replied", "A reply to this question already waits. Edit that one.");
		checkBody(question, body);
		return target;
	}
	#closed(question, state) {
		return {
			...question,
			state,
			closedAt: this.#time()
		};
	}
	#outdateReply(sql, questionId, because) {
		for (const { reply } of repliesIn(sql, "WHERE question = ? AND state = 'waiting'", questionId)) this.#outdate(sql, reply, because);
	}
	#outdate(sql, reply, because) {
		saveReply(sql, {
			...reply,
			state: "outdated",
			outdatedAt: this.#time(),
			outdatedBecause: because
		}, null);
	}
	#changeIfAny(find, change) {
		if (this.#read(find) === null) return null;
		return this.#write((sql) => {
			const found = find(sql);
			return found === null ? null : change(sql, found);
		});
	}
	#read(query) {
		return orRefused(() => this.#database.read(query));
	}
	#write(change) {
		return orRefused(() => this.#database.write("inbox", change));
	}
	#time() {
		return new Date(this.#now()).toISOString();
	}
	#limit() {
		return (/* @__PURE__ */ new Date(this.#now() - KEPT_FOR)).toISOString();
	}
};
function waitingComments(sql, ...place) {
	return (place.length === 0 ? repliesIn(sql, "WHERE state = 'waiting' AND plan IS NOT NULL") : repliesIn(sql, "WHERE project = ? AND plan = ? AND state = 'waiting' ORDER BY rowid", ...place)).flatMap(({ reply }) => reply.target.kind === "paragraph" ? [{
		reply,
		target: reply.target
	}] : []);
}
function commentTarget(target, body, placeOf) {
	checkComment(body);
	const place = placeOf(target);
	if (place === "paragraph-changed") throw new Refused("conflict", place, "This paragraph changed. Read it again before you comment.");
	if (place === "version-gone") throw new Refused("conflict", place, "This version of the plan is gone. Open the plan again.");
	return {
		...target,
		...place
	};
}
function checkAnswerable({ answerIn, allowText, options }) {
	if (answerIn === "dashboard" && !allowText && options.length === 0) throw new Refused("invalid", "wrong-call", "options: give some, or allow text. Otherwise nobody can answer.");
}
function checkComment({ option }) {
	if (option !== null) throw new Refused("invalid", "invalid-body", "A comment has no options to choose from.");
}
function checkBody({ options, allowText }, { option, note }) {
	if (option !== null && !options.some(({ id }) => id === option)) throw new Refused("invalid", "invalid-body", "Choose one of the question's own options.");
	if (note !== null && !allowText) throw new Refused("invalid", "invalid-body", "This question takes one of its options and no note.");
}
function withLabel(reply, options) {
	const labeled = { ...reply };
	const chosen = options.find(({ id }) => id === reply.body.option);
	if (chosen === void 0) delete labeled.optionLabel;
	else labeled.optionLabel = chosen.label;
	return labeled;
}
function isSameTarget(saved, sent) {
	if (saved.kind === "question") return sent.kind === "question" && sent.questionId === saved.questionId && sent.revision === saved.revision;
	return sent.kind === "paragraph" && sent.projectId === saved.projectId && sent.plan === saved.plan && JSON.stringify(sent.paragraph) === JSON.stringify(saved.paragraph);
}
function orRefused(work) {
	try {
		return work();
	} catch (error) {
		throw storageRefusal(error) ?? error;
	}
}
function hashOf(key) {
	return createHash("sha256").update(key).digest("hex");
}

// server/inbox/checkout.ts
const resolvedSchema = object({ project: object({
	id: string(),
	path: string()
}).nullable() });
const GIT = { timeout: 1e4 };
function findCheckout(home, folder) {
	const { project } = resolvedSchema.parse(openRegistry(home).resolve(folder));
	if (project === null) throw new Refused("not-allowed", "not-registered", "This folder belongs to no registered project, or to more than one. Ask in chat, or register it with `upshot dashboard register`.");
	const top = runGitText(folder, ["rev-parse", "--show-toplevel"], [], GIT).replace(/\r?\n$/, "");
	return {
		projectId: project.id,
		project: project.path,
		top: canonicalPath(top)
	};
}
function planReader({ projectId, project, top }, plan) {
	const versionOf = (text, index) => paragraphsIn(readPlan({
		name: plan,
		text
	}, index).blocks);
	const versionIn = (folder) => {
		const files = readFiles(folder, plan);
		return files === null ? null : versionOf(files.text, files.index);
	};
	const read = () => {
		const version = versionIn(top);
		if (version === null) throw new Refused("not-found", "no-plan", "This checkout has no plan with that name in docs/plans/.");
		return version;
	};
	read();
	return (sources) => {
		const has = read();
		const loaded = loadedPlansSchema.nullable().parse(loadProjectPlans(project).loaded);
		const saved = loaded?.plans.find(({ name }) => name === plan);
		const inDefault = loaded === null || saved === void 0 ? null : versionOf(saved.text, loaded.indexText);
		const own = worktreeId(top);
		const others = new Set(sources.flatMap((source) => source.kind === "worktree" && source.id !== own ? [source.id] : []));
		const { folders, complete } = others.size === 0 ? {
			folders: /* @__PURE__ */ new Map(),
			complete: false
		} : worktreesOf(project);
		const inWorktrees = new Map([[own, has], ...[...others].flatMap((id) => {
			const folder = folders.get(id);
			return folder === void 0 ? [] : [[id, versionIn(folder)]];
		})]);
		return {
			projectId,
			plan,
			has,
			fateOf: ({ source, paragraph }) => {
				const isGone = source.kind === "worktree" && complete && !folders.has(source.id);
				const version = source.kind === "default" || isGone ? inDefault : inWorktrees.get(source.id) ?? null;
				if (version === null) return "unknown";
				return version(paragraph) ? "there" : isGone ? "version-gone" : "paragraph-changed";
			}
		};
	};
}
function readFiles(folder, plan) {
	try {
		if (!safePlanSource(folder)) return null;
		return {
			text: fs.readFileSync(join(folder, "docs", "plans", plan), "utf8"),
			index: fs.readFileSync(join(folder, "docs", "plans.md"), "utf8")
		};
	} catch {
		return null;
	}
}
const listedSchema = array$1(object({
	path: string(),
	prunable: boolean$1()
}));
function worktreesOf(project) {
	const folders = /* @__PURE__ */ new Map();
	try {
		const listed = listedSchema.parse(parseWorktreePorcelainZ(runGitText(project, [
			"worktree",
			"list",
			"--porcelain",
			"-z"
		], [], GIT)));
		let complete = true;
		for (const { path } of listed.filter(({ prunable }) => !prunable)) try {
			const folder = canonicalPath(path);
			folders.set(worktreeId(folder), folder);
		} catch {
			complete = false;
		}
		return {
			folders,
			complete
		};
	} catch {
		return {
			folders,
			complete: false
		};
	}
}
function worktreeId(folder) {
	return createHash("sha256").update(folder).digest("hex");
}

// server/inbox/seed.ts
function seedInbox(database, { questions, replies, readPlans }) {
	database.write("inbox", (sql) => {
		const session = randomUUID();
		sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES (?, 'demo', 'other', ?)").run(session, (/* @__PURE__ */ new Date(0)).toISOString());
		for (const question of questions) addQuestion(sql, question, session);
		for (const reply of replies) addReply(sql, reply, reply.pickedUpAt === null ? null : session);
		for (const read of readPlans) addReadPlan(sql, read);
	});
}

// server/inbox/index.ts
const STATUSES = {
	invalid: 400,
	"not-allowed": 403,
	"not-found": 404,
	conflict: 409,
	unsaved: 503
};
const MINUTE$5 = 6e4;
const openInbox = ({ data, log, stop, now }) => {
	const inbox = new Inbox(data.database, now);
	const plans = new LivePlans(data, now);
	keepCurrent(inbox, plans, {
		data,
		log,
		stop
	});
	const sender = ({ device }) => device === null ? { kind: "pc" } : {
		kind: "device",
		name: device
	};
	return { routes: [
		post("send", sendRequestSchema, (body, session) => inbox.send(body, sender(session), (target) => plans.placeOf(target))),
		post("edit", editRequestSchema, (body, session) => inbox.edit(body, sender(session))),
		post("close", closeRequestSchema, ({ id }) => {
			inbox.close(id);
		}),
		post("dismiss", dismissRequestSchema, ({ questionId }) => {
			inbox.dismiss(questionId);
		}),
		post("read", readRequestSchema, (body) => {
			if (!plans.isProposed(body)) throw new Refused("conflict", "plan-changed", "The plan changed, or it is no longer proposed. Open it again.");
			inbox.markRead(body);
		})
	] };
};
function post(name, body, act) {
	return route({
		method: "POST",
		path: `/api/inbox/${name}`,
		audience: "pc-and-phone",
		body,
		handle: (input) => {
			try {
				return act(input.body, input.session) ?? {};
			} catch (error) {
				throw error instanceof Refused ? new Problem(STATUSES[error.kind], error.code, error.message) : error;
			}
		}
	});
}
function keepCurrent(inbox, plans, { data, log, stop }) {
	const attempt = (work) => {
		try {
			work();
		} catch (error) {
			log("inbox-failed", { code: codeOf(error) });
		}
	};
	const publish = () => {
		attempt(() => {
			data.sections.set({
				name: "inbox",
				data: inbox.section()
			});
		});
	};
	const settle = () => {
		attempt(() => {
			inbox.forgetProjects((id) => data.isRegistered(id));
		});
		attempt(() => {
			inbox.settleComments((target) => plans.fateOf(target));
		});
		attempt(() => {
			inbox.prune((read) => plans.isCurrent(read));
		});
	};
	const closers = [data.database.watch("inbox", publish), data.sections.watch(({ name }) => {
		if (name === "overview" || name.startsWith("project:")) settle();
	})];
	const settleAndPublish = () => {
		settle();
		publish();
	};
	settleAndPublish();
	const timer = setInterval(settleAndPublish, MINUTE$5).unref();
	stop.add("writes", () => {
		clearInterval(timer);
		for (const close of closers) close();
	});
}

// server/quota/programs.ts
const PASSED_ON = [
	"PATH",
	"SystemRoot",
	"SystemDrive",
	"windir",
	"ComSpec",
	"PATHEXT",
	"TEMP",
	"TMP",
	"TMPDIR",
	"APPDATA",
	"LOCALAPPDATA",
	"ProgramData",
	"ProgramFiles",
	"ProgramFiles(x86)",
	"USERNAME",
	"USER",
	"LOGNAME",
	"LANG",
	"LC_ALL",
	"TZ",
	"XDG_CONFIG_HOME",
	"XDG_DATA_HOME",
	"XDG_STATE_HOME",
	"XDG_CACHE_HOME",
	"XDG_RUNTIME_DIR",
	"DBUS_SESSION_BUS_ADDRESS",
	"HTTP_PROXY",
	"HTTPS_PROXY",
	"ALL_PROXY",
	"NO_PROXY",
	"http_proxy",
	"https_proxy",
	"all_proxy",
	"no_proxy",
	"SSL_CERT_FILE",
	"SSL_CERT_DIR",
	"NODE_EXTRA_CA_CERTS",
	"CODEX_HOME",
	"CLAUDE_CONFIG_DIR"
];
const HOOKS_OFF = {
	UPSHOT_CLAUDE_ACTIVITY_HOOK: "0",
	UPSHOT_CODEX_ACTIVITY_HOOK: "0",
	UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: "0"
};
const isWindows = process.platform === "win32";
function environment({ env, home }) {
	const keyOf = (name) => isWindows ? name.toUpperCase() : name;
	const given = new Map(Object.entries(env).map(([name, value]) => [keyOf(name), value]));
	const passed = [...new Map(PASSED_ON.toReversed().map((name) => [keyOf(name), name]))].flatMap(([key, name]) => {
		const value = given.get(key);
		return value === void 0 ? [] : [[name, value]];
	});
	return {
		...Object.fromEntries(passed),
		...HOOKS_OFF,
		[isWindows ? "USERPROFILE" : "HOME"]: home
	};
}
async function askProgram(context, { program, args, oldest, conversation }) {
	const env = environment(context);
	const found = findProgram(program, env["PATH"]);
	if ("problem" in found) return found;
	const { command, file } = found;
	const run = (more) => runProgram({
		command: [...command, ...more],
		env,
		folder: context.folder,
		signal: context.signal
	});
	if (oldest !== void 0) {
		const version = await versionOf(file, () => run(["--version"]));
		if (context.signal.aborted) return { problem: "too-slow" };
		if (version === null) return { problem: "unknown-version" };
		if (isOlder(version, oldest)) return {
			problem: "old-version",
			needs: oldest,
			stop: true
		};
	}
	const result = conversation === void 0 ? await run(args) : await runProgram({
		command: [...command, ...args],
		env,
		folder: context.folder,
		signal: context.signal,
		conversation
	});
	return result.ended === "not-started" ? { problem: "failed" } : result;
}
const versions = /* @__PURE__ */ new Map();
async function versionOf(file, ask) {
	const { ino, size, mtimeMs } = statSync(file);
	const key = [
		file,
		ino,
		size,
		mtimeMs
	].join("|");
	const known = versions.get(key);
	if (known !== void 0) return known;
	const { ended, code, output } = await ask();
	const [version] = ended === "exited" && code === 0 ? /\d+\.\d+\.\d+/.exec(output) ?? [] : [];
	if (version !== void 0) versions.set(key, version);
	return version ?? null;
}
function isOlder(version, oldest) {
	return version.localeCompare(oldest, "en", { numeric: true }) < 0;
}
function parseJson(text) {
	try {
		return JSON.parse(text);
	} catch {
		return;
	}
}

// server/quota/reading.ts
const MINUTE$4 = 6e4;
const HOUR = 60 * MINUTE$4;
const SESSION = 5 * HOUR;
const WEEK = 168 * HOUR;
function canReset(resetAt, { observedAt, length }) {
	return resetAt > observedAt && resetAt - observedAt <= length + 5 * MINUTE$4;
}
const momentSchema = int().min(0).max(Date.UTC(9999, 0));
const readingSchema = object({
	observedAt: momentSchema,
	pools: array$1(object({
		id: string(),
		name: string(),
		subscription: string(),
		canSpendCredits: boolean$1().nullable(),
		windows: array$1(object({
			window: string(),
			remaining: number$1().min(0).max(100),
			resetAt: momentSchema.nullable()
		})).min(1)
	})).min(1)
});
const identitySchema$1 = object({
	name: string(),
	subscription: string()
});
function poolOf(id, { windows, canSpendCredits }) {
	return {
		id,
		...identitySchema$1.parse(describePoolIdentity(id)),
		canSpendCredits,
		windows
	};
}

// server/quota/store.ts
const MINUTE$3 = 6e4;
const CLAIM = 3e4;
const PAUSES = [
	1,
	2,
	4,
	8,
	15
].map((minutes) => minutes * MINUTE$3);
const MOST_UNPROVEN = 3;
const CREDITS_COUNT_FOR = {
	codex: 0,
	claude: 30 * (1440 * MINUTE$3),
	antigravity: 60 * MINUTE$3
};
const time = momentSchema.nullable().catch(null);
const rowSchema = object({
	provider: readerProviderSchema,
	state: quotaReaderSchema.shape.state,
	scope: string(),
	credits: int().nullable(),
	credits_at: time,
	problem: readerProblemSchema.nullable(),
	needs: string().nullable(),
	failures: int(),
	tried_at: time,
	run_until: time,
	reading: string().transform(parseJson).pipe(readingSchema).nullable().catch(null)
});
var ReaderStore = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	list() {
		const rows = this.#database === null ? [] : this.#database.read((sql) => sql.prepare("SELECT * FROM quota_readers").all()).flatMap((row) => rowSchema.safeParse(row).data ?? []);
		return READER_PROVIDERS.map((provider) => {
			const row = rows.find((one) => one.provider === provider);
			if (row === void 0) return {
				provider,
				state: "off",
				scope: null,
				credits: null,
				problem: null,
				needs: null,
				failures: 0,
				triedAt: null,
				reading: null,
				claimedUntil: null
			};
			const { credits, credits_at: at, tried_at: triedAt, run_until: claimedUntil, ...rest } = row;
			return {
				...rest,
				triedAt,
				claimedUntil,
				credits: credits === null || at === null ? null : {
					canSpend: credits === 1,
					at,
					until: at + CREDITS_COUNT_FOR[provider]
				}
			};
		});
	}
	get(provider) {
		const record = this.list().find((one) => one.provider === provider);
		if (record === void 0) throw new Error(`There is no reader for ${provider}.`);
		return record;
	}
	enable(provider, { scope, canSpendCredits }, now) {
		this.#write((sql) => {
			sql.prepare(`INSERT INTO quota_readers (provider, state, scope) VALUES (?1, 'on', ?2) ON CONFLICT (provider) DO UPDATE SET
        state = 'on', reading = CASE WHEN scope = ?2 THEN reading END, credits = CASE WHEN scope = ?2 THEN credits END, scope = ?2,
        problem = NULL, needs = NULL, failures = 0, unproven = 0, tried_at = NULL, run = NULL, run_until = NULL`).run(provider, scope);
			if (canSpendCredits !== void 0) sql.prepare("UPDATE quota_readers SET credits = ?, credits_at = ? WHERE provider = ?").run(canSpendCredits ? 1 : 0, now, provider);
		});
	}
	disable(provider) {
		this.#write((sql) => {
			sql.prepare(`UPDATE quota_readers SET state = 'off', reading = NULL, credits = CASE provider WHEN 'claude' THEN credits END, problem = NULL, needs = NULL, failures = 0, unproven = 0,
        tried_at = NULL, run = NULL, run_until = NULL WHERE provider = ?`).run(provider);
		});
	}
	claim(provider, now) {
		const run = randomUUID();
		const { changes } = this.#write((sql) => sql.prepare(`UPDATE quota_readers SET run = ?1, run_until = ?2
      WHERE provider = ?3 AND state = 'on' AND (run IS NULL OR run_until <= ?4 OR run_until > ?2)`).run(run, now + CLAIM, provider, now));
		return Number(changes) === 1 ? run : null;
	}
	release(provider, run) {
		this.#write((sql) => {
			sql.prepare("UPDATE quota_readers SET run = NULL, run_until = NULL WHERE provider = ? AND run = ?").run(provider, run);
		});
	}
	finish(provider, run, outcome, now) {
		this.#write((sql) => {
			const mine = "WHERE provider = ? AND run = ?";
			if (outcome.credits !== void 0) {
				const credits = outcome.credits === null ? [null, null] : [outcome.credits ? 1 : 0, now];
				sql.prepare(`UPDATE quota_readers SET credits = ?, credits_at = ? ${mine}`).run(...credits, provider, run);
			}
			if ("reading" in outcome) {
				sql.prepare(`UPDATE quota_readers SET reading = ?, problem = NULL, needs = NULL, failures = 0, unproven = 0, tried_at = ?, run = NULL, run_until = NULL ${mine}`).run(JSON.stringify(outcome.reading), now, provider, run);
				return;
			}
			const { problem, needs = null, stop = false, unproven = false } = outcome;
			sql.prepare(`UPDATE quota_readers SET problem = ?, needs = ?, failures = failures + 1, unproven = CASE WHEN ? THEN unproven + 1 ELSE 0 END,
        state = CASE WHEN ? THEN 'stopped' ELSE state END, tried_at = ?, run = NULL, run_until = NULL ${mine}`).run(problem, needs, unproven ? 1 : 0, stop ? 1 : 0, now, provider, run);
			sql.prepare("UPDATE quota_readers SET state = 'stopped', problem = 'unproven' WHERE provider = ? AND unproven >= ?").run(provider, MOST_UNPROVEN);
		});
	}
	#write(change) {
		if (this.#database === null) throw new Error("The quota readers have no database.");
		return this.#database.write("quota", change);
	}
};
function isClaimed({ claimedUntil }, now) {
	return claimedUntil !== null && claimedUntil > now && claimedUntil <= now + CLAIM;
}
function isDue(record, now, interval) {
	const { state, failures, triedAt } = record;
	if (state !== "on" || isClaimed(record, now)) return false;
	const pause = failures === 0 ? 0 : PAUSES[Math.min(failures, PAUSES.length) - 1] ?? 0;
	return triedAt === null || triedAt > now || now - triedAt >= Math.max(interval, pause);
}
function creditsOf({ state, credits }, now) {
	return state === "on" && credits !== null && credits.at <= now && now < credits.until ? credits.canSpend : null;
}

// server/quota/stored.ts
const poolSchema = object({
	id: string(),
	name: string().optional(),
	subscription: string().optional(),
	windows: array$1(string())
});
const observationSchema = object({
	poolId: string(),
	window: string(),
	source: string(),
	observedAt: number$1(),
	resetAt: number$1().optional(),
	remaining: number$1(),
	unit: string()
});
const capacitySchema = object({
	maxAgeMs: number$1(),
	pools: array$1(poolSchema),
	observations: array$1(observationSchema)
});
const MAX_AGE = 36e5;
const identitySchema = object({
	provider: readerProviderSchema,
	scope: string()
});
function readStored(home, now) {
	const capacity = readCapacity(home, now);
	const identities = capacity.pools.flatMap(({ id }) => identitySchema.safeParse(describePoolIdentity(id)).data ?? []);
	const scopesOf = (provider) => [...new Set(identities.filter((one) => one.provider === provider).map(({ scope }) => scope))].sort();
	return {
		capacity,
		scopes: {
			codex: scopesOf("codex"),
			claude: scopesOf("claude"),
			antigravity: scopesOf("antigravity")
		}
	};
}
function readCapacity(home, now) {
	const none = {
		maxAgeMs: MAX_AGE,
		pools: [],
		observations: []
	};
	try {
		return capacitySchema.nullable().parse(readPersistedCapacity(join(home, ".upshot-dashboard"), now)) ?? none;
	} catch {
		return none;
	}
}

// server/quota/evidence.ts
const costSchema = discriminatedUnion("kind", [object({ kind: literal("included") }), object({
	kind: literal("metered"),
	includedExhausted: literal(true)
})]).nullable();
function storedCounts(storedAt, collectedAt, now) {
	return storedAt !== null && (storedAt > collectedAt || collectedAt > now);
}
function evidenceOf(records, stored, now) {
	const pools = new Map(stored.pools.map((pool) => [pool.id, pool]));
	let observations = stored.observations;
	for (const { observedAt, pools: collected } of records.flatMap(({ reading }) => reading ?? [])) for (const { id, name, subscription, windows } of collected) {
		const newer = observations.filter((one) => one.poolId === id && storedCounts(one.observedAt, observedAt, now));
		const read = observedAt > now ? [] : windows.filter(({ window }) => !newer.some((one) => one.window === window)).map(({ window, remaining, resetAt }) => ({
			poolId: id,
			window,
			source: "telemetry",
			observedAt,
			remaining,
			unit: "%",
			...resetAt === null ? {} : { resetAt }
		}));
		observations = [
			...observations.filter(({ poolId }) => poolId !== id),
			...newer,
			...read
		];
		pools.set(id, {
			id,
			name,
			subscription,
			windows: [...new Set([...windows, ...newer].map(({ window }) => window))]
		});
	}
	const all = [...pools.values()].sort((a, b) => a.id < b.id ? -1 : 1);
	return {
		now,
		maxAgeMs: MAX_AGE,
		pools: all,
		observations,
		costs: Object.fromEntries(all.map((pool) => [pool.id, costOf$1(pool, {
			records,
			observations,
			now
		})]))
	};
}
const ownerSchema = object({
	provider: string(),
	scope: string().optional()
});
function costOf$1(pool, { records, observations, now }) {
	const { provider, scope } = isClaudeFamily(pool.id) ? {
		provider: "claude",
		scope: pool.id.split(":")[1]
	} : ownerSchema.parse(describePoolIdentity(pool.id));
	const record = records.find((one) => one.provider === provider && one.scope === scope);
	if (provider === "antigravity") {
		const isOff = record !== void 0 && creditsOf(record, now) === false;
		return object({ cost: costSchema }).parse(antigravityRoutingEvidence({
			version: 1,
			account: scope,
			observedAt: now,
			groups: {},
			creditOveragesOff: isOff
		}, now)).cost;
	}
	if (provider === "other") return null;
	const reading = record?.state === "on" ? record.reading : null;
	const reported = reading !== null && reading.observedAt <= now && now - reading.observedAt < 36e5 ? reading.pools.find(({ id }) => id === pool.id)?.canSpendCredits : null;
	const spendable = provider === "claude" && record !== void 0 ? creditsOf(record, now) : reported;
	return costSchema.parse(allowanceCost({
		pool,
		observations,
		spendable: spendable ?? void 0,
		now,
		maxAgeMs: MAX_AGE
	}));
}
function isClaudeFamily(id) {
	return /^claude-subscription:[^:]+:[^:]+$/.test(id);
}
function routeOf({ provider, model }, { pools, costs }, scope) {
	const poolIds = scope === null ? [] : poolsFor({
		provider,
		model
	}, scope, pools.map(({ id }) => id));
	const all = poolIds.map((id) => costs[id] ?? null);
	return {
		provider,
		model,
		poolIds,
		cost: all.length === 0 || all.includes(null) ? null : all.find((one) => one?.kind === "metered") ?? { kind: "included" }
	};
}
function poolsFor({ provider, model }, scope, known) {
	switch (provider) {
		case "codex": return [`codex-chatgpt:${scope}:codex`];
		case "claude": {
			const main = `claude-subscription:${scope}`;
			const words = model.toLowerCase().split(/[^a-z0-9]+/);
			return [main, ...known.filter((id) => id.startsWith(`${main}:`) && words.includes(id.slice(main.length + 1)))];
		}
		case "antigravity": {
			const group = string().nullable().parse(antigravityGroupFor(model));
			return group === null ? [] : [`antigravity:${scope}:${group}`];
		}
	}
}

// server/quota/antigravity.ts
const OLDEST$1 = "1.5.22";
const SETTINGS = [
	".gemini",
	"antigravity-cli",
	"settings.json"
];
const bucketSchema$1 = strictObject({
	id: string().optional(),
	name: string().optional(),
	description: string().optional(),
	window: _enum(["weekly", "5h"]),
	remaining_fraction: number$1().min(0).max(1),
	reset_time: datetime({ offset: true }).transform((time) => Date.parse(time)).optional(),
	disabled: boolean$1().optional()
});
const groupSchema = object({
	name: _enum(["Gemini Models", "Claude and GPT models"]),
	buckets: array$1(bucketSchema$1)
});
const replySchema = object({
	status: literal("SUCCESS"),
	command: object({
		name: literal("usage"),
		data: object({ groups: array$1(groupSchema).min(1) })
	})
});
async function readAntigravity(context) {
	const result = await askProgram(context, {
		program: "agy",
		args: ["usage", "--json"],
		oldest: OLDEST$1
	});
	if (result.problem !== void 0) return result;
	const credits = canSpendCredits(context.home);
	if (result.ended === "cut-off") return {
		problem: "too-slow",
		credits
	};
	if (result.code !== 0) return {
		problem: "failed",
		credits
	};
	const { data } = replySchema.safeParse(parseJson(result.output));
	const unknownReply = {
		problem: "unknown-reply",
		credits
	};
	if (data === void 0) return unknownReply;
	const observedAt = context.now();
	const pools = [];
	const seenGroups = /* @__PURE__ */ new Set();
	for (const { name, buckets } of data.command.data.groups) {
		if (seenGroups.has(name)) return unknownReply;
		seenGroups.add(name);
		const group = name === "Gemini Models" ? "gemini" : "claude_gpt";
		const seenWindows = /* @__PURE__ */ new Set();
		const windows = [];
		for (const bucket of buckets) {
			const { disabled, reset_time: resetAt } = bucket;
			const window = bucket.window === "weekly" ? "weekly" : "five_hour";
			if (seenWindows.has(window)) return unknownReply;
			seenWindows.add(window);
			if (disabled === true) continue;
			if (resetAt === void 0 || !canReset(resetAt, {
				observedAt,
				length: window === "weekly" ? 6048e5 : 18e6
			})) return unknownReply;
			windows.push({
				window,
				remaining: bucket.remaining_fraction * 100,
				resetAt
			});
		}
		if (windows.length === 0) return unknownReply;
		pools.push(poolOf(`antigravity:${context.scope}:${group}`, {
			canSpendCredits: credits,
			windows
		}));
	}
	return {
		reading: {
			observedAt,
			pools
		},
		credits
	};
}
function canSpendCredits(home) {
	let text;
	try {
		text = fs.readFileSync(join(home, ...SETTINGS), "utf8");
	} catch {
		return null;
	}
	const { data } = object({ useG1Credits: boolean$1().default(false) }).safeParse(parseJson(text));
	return data?.useG1Credits ?? null;
}

// server/quota/claude-usage.ts
const FIRST_LINE = "You are currently using your subscription to power your Claude Code usage";
const SAVED_EARLIER = /last-known usage/i;
const LIMIT = /^Current (session|week \(([^()]+)\)): (\d{1,3}(?:\.\d+)?)% used((?: · [^·]+)*)$/;
const DAY_OF_WEEK = /^day [1-7] of 7$/;
const RESET = /^resets (?:([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?, )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([\w+/-]+)\)$/;
const FAMILY = /^([A-Za-z]{2,20})(?: only)?$/;
const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
];
const MINUTE$2 = 6e4;
const LENGTHS = {
	five_hour: SESSION,
	seven_day: WEEK
};
function readUsage(text, now) {
	const [first, limits = ""] = text.replaceAll("\r\n", "\n").trim().split(/\n{2,}/);
	if (first !== FIRST_LINE || SAVED_EARLIER.test(text)) return null;
	const read = limits.split("\n").map((line) => readLimit(line, now));
	const known = read.filter((limit) => limit !== null);
	return new Set(known.map(({ window, model }) => `${window} ${model ?? ""}`)).size === read.length && known.some(({ model }) => model === null) ? known : null;
}
function readLimit(line, now) {
	const [, kind, scope, percent, rest = ""] = LIMIT.exec(line) ?? [];
	if (kind === void 0) return null;
	const window = kind === "session" ? "five_hour" : "seven_day";
	const [, family] = scope === void 0 || scope === "all models" ? [] : FAMILY.exec(scope) ?? [];
	const model = family?.toLowerCase() ?? null;
	if (model === null && scope !== void 0 && scope !== "all models") return null;
	const used = Number(percent);
	const [reset, ...others] = rest.split(" · ").slice(1).filter((detail) => !(window === "seven_day" && DAY_OF_WEEK.test(detail)));
	if (used > 100 || others.length > 0) return null;
	if (reset === void 0) return used === 0 ? {
		window,
		model,
		used,
		resetAt: null
	} : null;
	const resetAt = readReset(reset, now, LENGTHS[window]);
	return resetAt === null ? null : {
		window,
		model,
		used,
		resetAt
	};
}
function readReset(text, now, length) {
	const [, month, day, year, hours, minutes = "0", half, zone = ""] = RESET.exec(text) ?? [];
	if (hours === void 0 || Number(hours) < 1 || Number(hours) > 12 || Number(minutes) > 59) return null;
	const hour = Number(hours) % 12 + (half === "pm" ? 12 : 0);
	const today = wallClock(now, zone);
	if (today === null) return null;
	const monthIndex = month === void 0 ? today.month : MONTHS.indexOf(month);
	const candidates = month === void 0 ? [0, 1].map((later) => ({
		year: today.year,
		day: today.day + later
	})) : (year === void 0 ? [today.year, today.year + 1] : [Number(year)]).map((one) => ({
		year: one,
		day: Number(day)
	}));
	for (const candidate of candidates) {
		const at = momentOf(Date.UTC(candidate.year, monthIndex, candidate.day, hour, Number(minutes)), zone);
		if (month !== void 0 && (monthIndex < 0 || wallClock(at, zone)?.day !== Number(day))) return null;
		if (month === void 0 && at <= now && now - at < 2 * MINUTE$2) return null;
		if (at > now) return canReset(at, {
			observedAt: now,
			length
		}) ? at : null;
	}
	return null;
}
function wallClock(at, zone) {
	let parts;
	try {
		const format = new Intl.DateTimeFormat("en-US", {
			timeZone: zone,
			hourCycle: "h23",
			year: "numeric",
			month: "numeric",
			day: "numeric",
			hour: "numeric",
			minute: "numeric",
			second: "numeric"
		});
		parts = new Map(format.formatToParts(at).map(({ type, value }) => [type, Number(value)]));
	} catch {
		return null;
	}
	const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = [
		"year",
		"month",
		"day",
		"hour",
		"minute",
		"second"
	].map((name) => parts.get(name));
	return {
		year,
		month: month - 1,
		day,
		asUtc: Date.UTC(year, month - 1, day, hour, minute, second)
	};
}
function momentOf(shown, zone) {
	let at = shown;
	for (let step = 0; step < 2; step += 1) at += shown - (wallClock(at, zone)?.asUtc ?? shown);
	return at;
}

// server/quota/claude.ts
const OLDEST = "2.1.169";
const ARGUMENTS = [
	"-p",
	"/usage",
	"--output-format",
	"json",
	"--safe-mode",
	"--no-session-persistence",
	"--settings",
	"{\"disableAllHooks\":true}"
];
const SIGNED_OUT = /\/login|not logged in/i;
const envelopeSchema = looseObject$1({ type: literal("result") });
const DESCRIPTIONS = /* @__PURE__ */ new Set([
	"service_tier",
	"inference_geo",
	"speed"
]);
const usedNothingSchema = object({
	total_cost_usd: number$1(),
	num_turns: number$1(),
	usage: looseObject$1({
		input_tokens: number$1(),
		output_tokens: number$1()
	})
});
async function readClaude(context) {
	const result = await askProgram(context, {
		program: "claude",
		args: ARGUMENTS,
		oldest: OLDEST
	});
	if (result.problem !== void 0) return result;
	const { data: envelope } = envelopeSchema.safeParse(parseJson(result.output));
	if (envelope === void 0) return {
		problem: result.ended === "cut-off" ? "too-slow" : "failed",
		unproven: true
	};
	const text = string().safeParse(envelope["result"]).data ?? "";
	const cost = costOf(envelope);
	if (cost !== null) return cost;
	if (envelope["is_error"] !== false) return { problem: SIGNED_OUT.test(text) ? "signed-out" : "failed" };
	const observedAt = context.now();
	const limits = readUsage(text, observedAt);
	return limits === null ? { problem: "unknown-reply" } : { reading: {
		observedAt,
		pools: poolsOf(limits, context.scope)
	} };
}
function costOf(envelope) {
	const { total_cost_usd: cost, num_turns: turns, usage, modelUsage } = envelope;
	const signs = signsOf([
		cost,
		turns,
		usage,
		typeof modelUsage === "object" && modelUsage !== null ? Object.keys(modelUsage).length : modelUsage
	]);
	if (signs.includes("spent")) return {
		problem: "spent",
		stop: true
	};
	return signs.length === 0 && usedNothingSchema.safeParse(envelope).success ? null : {
		problem: "unproven",
		stop: true
	};
}
function signsOf(value, name = "") {
	if (value === void 0 || value === null || value === 0 || value === "" || value === false) return [];
	if (typeof value === "number") return ["spent"];
	if (typeof value === "string" && DESCRIPTIONS.has(name)) return [];
	if (typeof value !== "object") return ["unproven"];
	return Object.entries(value).flatMap(([field, inner]) => signsOf(inner, field));
}
function poolsOf(limits, scope) {
	const main = `claude-subscription:${scope}`;
	const windowsOf = (model) => limits.filter((limit) => limit.model === model).map(({ window, used, resetAt }) => ({
		window,
		remaining: 100 - used,
		resetAt
	}));
	const families = limits.flatMap(({ model }) => model ?? []);
	return [poolOf(main, {
		windows: windowsOf(null),
		canSpendCredits: null
	}), ...families.map((family) => ({
		id: `${main}:${family}`,
		name: `Claude · ${family.charAt(0).toUpperCase()}${family.slice(1)}`,
		subscription: "Claude",
		canSpendCredits: null,
		windows: windowsOf(family)
	}))];
}

// server/quota/codex.ts
const ACCOUNT = 2;
const LIMITS = 3;
const lineOf = (message) => `${JSON.stringify(message)}\n`;
const OPENING = lineOf({
	id: 1,
	method: "initialize",
	params: { clientInfo: {
		name: "upshot_dashboard",
		version: "1"
	} }
});
const ASK_ACCOUNT = lineOf({
	method: "initialized",
	params: {}
}) + lineOf({
	id: ACCOUNT,
	method: "account/read",
	params: { refreshToken: false }
});
const ASK_LIMITS = lineOf({
	id: LIMITS,
	method: "account/rateLimits/read"
});
const answerSchema = object({
	id: int(),
	method: _undefined().optional(),
	result: unknown().optional(),
	error: unknown().optional()
});
const accountSchema = object({ account: looseObject$1({ type: string() }).nullable() });
const MINUTE$1 = 6e4;
const windowSchema = object({
	usedPercent: number$1().min(0).max(100),
	windowDurationMins: int().positive().max(527040),
	resetsAt: int().positive().nullish()
});
const creditsSchema = object({
	hasCredits: boolean$1(),
	unlimited: boolean$1()
}).transform(({ hasCredits, unlimited }) => hasCredits || unlimited);
const bucketSchema = object({
	limitId: scopeSchema.nullish(),
	primary: windowSchema.nullish(),
	secondary: windowSchema.nullish(),
	credits: creditsSchema.nullish().catch(null)
}).transform(({ credits, ...bucket }) => ({
	...bucket,
	creditsSpendable: credits ?? null
}));
const limitsSchema = object({
	rateLimits: bucketSchema,
	rateLimitsByLimitId: record$1(string(), bucketSchema).nullish()
}).refine(({ rateLimitsByLimitId }) => Object.entries(rateLimitsByLimitId ?? {}).every(([id, { limitId }]) => id === limitId));
const evidenceSchema = object({
	pools: array$1(object({
		id: string(),
		windows: array$1(string())
	})),
	observations: array$1(object({
		poolId: string(),
		window: string(),
		remaining: number$1(),
		resetAt: number$1().optional()
	}))
});
async function readCodex(context) {
	let refusal = null;
	let limits = null;
	return concludeFrom(await askProgram(context, {
		program: "codex",
		args: ["app-server"],
		conversation: {
			opening: OPENING,
			hear: (line, input) => {
				const { data: message } = answerSchema.safeParse(parseJson(line));
				if (message === void 0 || refusal !== null || limits !== null) return;
				if (message.error !== void 0) refusal = { problem: "failed" };
				else if (message.id === 1) input.send(ASK_ACCOUNT);
				else if (message.id === ACCOUNT) refusal = refusalOf(message.result);
				else if (message.id === LIMITS) limits = {
					given: message.result,
					observedAt: context.now()
				};
				if (refusal !== null || limits !== null) input.end();
				else if (message.id === ACCOUNT) input.send(ASK_LIMITS);
			}
		}
	}), {
		refusal,
		limits
	}, context.scope);
}
function concludeFrom(result, { refusal, limits }, scope) {
	if (limits !== null) return limitsOf(limits, scope);
	if (refusal !== null) return refusal;
	return result.problem !== void 0 ? result : { problem: result.ended === "cut-off" ? "too-slow" : "failed" };
}
function refusalOf(given) {
	const { data } = accountSchema.safeParse(given);
	if (data === void 0) return { problem: "unknown-reply" };
	if (data.account === null) return { problem: "signed-out" };
	return data.account.type === "chatgpt" ? null : { problem: "no-subscription" };
}
function limitsOf({ given, observedAt }, scope) {
	const { data: limits } = limitsSchema.safeParse(given);
	if (limits === void 0) return { problem: "unknown-reply" };
	const buckets = [limits.rateLimits, ...Object.values(limits.rateLimitsByLimitId ?? {})];
	if (!buckets.flatMap(({ primary, secondary }) => [primary ?? [], secondary ?? []].flat()).every(({ resetsAt, windowDurationMins }) => !resetsAt || canReset(resetsAt * 1e3, {
		observedAt,
		length: windowDurationMins * MINUTE$1
	}))) return { problem: "unknown-reply" };
	const { pools, observations } = evidenceSchema.parse(codexRoutingEvidence({
		version: 1,
		subscription: scope,
		observedAt,
		result: limits
	}, observedAt));
	if (observations.length !== pools.flatMap((pool) => pool.windows).length) return { problem: "unknown-reply" };
	const read = pools.filter(({ windows }) => windows.length > 0).map(({ id }) => poolOf(id, {
		canSpendCredits: buckets.findLast(({ limitId }) => id === `codex-chatgpt:${scope}:${limitId ?? ""}`)?.creditsSpendable ?? null,
		windows: observations.filter(({ poolId }) => poolId === id).map(({ window, remaining, resetAt }) => ({
			window,
			remaining,
			resetAt: resetAt ?? null
		}))
	}));
	return read.length === 0 ? { problem: "unknown-reply" } : { reading: {
		observedAt,
		pools: read
	} };
}

// server/quota/readers.ts
const READERS = {
	codex: readCodex,
	claude: readClaude,
	antigravity: readAntigravity
};

// server/quota/quota.ts
const SECOND = 1e3;
const MINUTE = 60 * SECOND;
const LOOK = 5 * SECOND;
const DEADLINE = 20 * SECOND;
const LOOK_AGAIN = 200;
var Quota = class {
	#options;
	#store;
	#running = /* @__PURE__ */ new Set();
	#closed = false;
	constructor(options) {
		this.#options = {
			readers: READERS,
			...options
		};
		this.#store = new ReaderStore(options.database);
	}
	settings() {
		const { scopes } = this.#stored();
		return { readers: this.#store.list().map(({ provider, state, problem, needs, triedAt, reading, scope, credits }) => ({
			provider,
			state,
			problem,
			needs,
			triedAt: timeOf$1(triedAt),
			readAt: timeOf$1(reading?.observedAt ?? null),
			scope,
			scopes: scopes[provider],
			credits: credits === null ? null : {
				canSpend: credits.canSpend,
				at: new Date(credits.at).toISOString(),
				until: new Date(credits.until).toISOString()
			}
		})) };
	}
	enable({ provider, scope, canSpendCredits }) {
		if (canSpendCredits !== void 0 && provider !== "claude") throw new Error("Only for Claude must the person say whether credits can be spent.");
		const choices = this.#stored().scopes[provider];
		const current = this.#store.get(provider).scope;
		const known = current !== null && choices.includes(current) ? current : choices.length > 1 ? null : choices[0] ?? current ?? "default";
		const chosen = scope ?? known;
		if (chosen === null) return { choices };
		this.#store.enable(provider, {
			scope: chosen,
			canSpendCredits
		}, this.#options.now());
		return { scope: chosen };
	}
	disable(provider) {
		this.#store.disable(provider);
	}
	async readNow(provider, maxAge) {
		const { now } = this.#options;
		const asked = now();
		const hasReading = () => {
			const at = this.#store.get(provider).reading?.observedAt ?? -1e400;
			return at <= now() && (at >= asked || now() - at <= maxAge);
		};
		while (!hasReading()) {
			const record = this.#store.get(provider);
			const isFree = !isClaimed(record, now());
			if (isFree && (this.#closed || !isDue(record, now(), 0))) return false;
			if (!isFree || !await this.#run(provider)) await setTimeout$1(LOOK_AGAIN);
			const { problem, triedAt } = this.#store.get(provider);
			if (problem !== null && triedAt !== null && triedAt >= asked) return false;
		}
		return true;
	}
	collect(isBusy) {
		const failed = (error) => {
			this.#options.log("quota-failed", { code: codeOf(error) });
		};
		const look = () => {
			try {
				const now = this.#options.now();
				const interval = isBusy() ? MINUTE : 5 * MINUTE;
				for (const record of this.#store.list()) if (isDue(record, now, interval)) this.#run(record.provider).catch(failed);
			} catch (error) {
				failed(error);
			}
		};
		const timer = setInterval(look, LOOK).unref();
		const unwatch = this.#options.database?.watch("quota", look);
		look();
		return { close: async () => {
			clearInterval(timer);
			unwatch?.();
			this.#closed = true;
			const runs = [...this.#running];
			for (const { provider, run, cut } of runs) {
				this.#store.release(provider, run);
				cut.abort();
			}
			await Promise.all(runs.map(({ ended }) => ended));
		} };
	}
	evidence() {
		const now = this.#options.now();
		return evidenceOf(this.#store.list(), this.#stored().capacity, now);
	}
	route(route, evidence) {
		const { state, scope, reading } = this.#store.get(route.provider);
		const stored = this.#stored().scopes[route.provider];
		const isMeant = scope !== null && (state === "on" || reading !== null || stored.includes(scope));
		return routeOf(route, evidence, isMeant ? scope : stored.length === 1 ? stored[0] ?? null : null);
	}
	#stored() {
		return readStored(this.#options.home, this.#options.now());
	}
	async #run(provider) {
		const { now } = this.#options;
		const { scope } = this.#store.get(provider);
		const run = scope === null ? null : this.#store.claim(provider, now());
		if (run === null || scope === null) return false;
		const cut = new AbortController();
		const { promise: ended, resolve } = Promise.withResolvers();
		const entry = {
			provider,
			run,
			cut,
			ended
		};
		this.#running.add(entry);
		const deadline = setTimeout(() => {
			cut.abort();
		}, DEADLINE);
		try {
			const outcome = await this.#read(provider, scope, cut.signal);
			if (!this.#closed) this.#store.finish(provider, run, outcome, now());
			return true;
		} finally {
			clearTimeout(deadline);
			this.#running.delete(entry);
			resolve(void 0);
		}
	}
	async #read(provider, scope, signal) {
		const { home, env, now, log, readers } = this.#options;
		try {
			const folder = openPrivateFolder(home, { create: true }).emptyFolder();
			return await readers[provider]({
				home,
				folder,
				scope,
				env,
				now,
				signal
			});
		} catch (error) {
			log("quota-failed", { code: codeOf(error) });
			return { problem: "failed" };
		}
	}
};
function timeOf$1(at) {
	return at === null ? null : new Date(at).toISOString();
}

// server/quota/routes.ts
const openQuota = ({ data, log, stop, now }) => {
	const { database, home, isDemo, sections } = data;
	const quota = new Quota({
		database,
		home,
		env: process.env,
		now,
		log
	});
	const isWorking = () => {
		const overview = sections.get("overview");
		return overview?.name === "overview" && overview.data.activeCount.verified > 0;
	};
	if (!isDemo) stop.add("writes", quota.collect(() => sections.isFollowed || isWorking()).close);
	const refuseInDemo = () => {
		if (isDemo) throw new Problem(409, "demo", "A demo shows invented quota and reads no provider.");
	};
	return { routes: [
		route({
			method: "GET",
			path: "/api/quota/readers",
			body: noBody,
			handle: () => quota.settings()
		}),
		route({
			method: "POST",
			path: "/api/quota/enable",
			body: enableReaderSchema,
			handle: ({ body }) => {
				refuseInDemo();
				const chosen = quota.enable(body);
				if ("choices" in chosen) throw new Problem(409, "scope-needed", `Readings of several subscriptions are stored. Choose one of them: ${chosen.choices.join(", ")}.`);
				return quota.settings();
			}
		}),
		route({
			method: "POST",
			path: "/api/quota/disable",
			body: disableReaderSchema,
			handle: ({ body }) => {
				refuseInDemo();
				quota.disable(body.provider);
				return quota.settings();
			}
		})
	] };
};

// server/quota/section.ts
function addReadings({ coverage, pools }, records, now) {
	const readers = records.map(({ provider, state, problem, needs, triedAt, reading }) => ({
		provider,
		state,
		problem,
		needs,
		triedAt: timeOf(triedAt),
		readAt: timeOf(reading?.observedAt ?? null)
	}));
	const merged = new Map(pools.map((pool) => [pool.id, pool]));
	for (const { provider, reading } of records) for (const pool of reading?.pools ?? []) {
		const { id, name, subscription } = pool;
		const windows = windowsOf(pool, reading?.observedAt ?? 0, merged.get(id)?.windows ?? [], now);
		merged.set(id, {
			id,
			provider,
			name,
			subscription,
			windows
		});
	}
	const all = [...merged.values()].sort((a, b) => a.id < b.id ? -1 : 1);
	return {
		coverage: records.some(({ reading }) => reading !== null) ? coverageOf(all) : coverage,
		pools: all,
		readers
	};
}
function windowsOf({ windows }, observedAt, stored, now) {
	const newer = stored.filter((one) => storedCounts(one.observedAt === null ? null : Date.parse(one.observedAt), observedAt, now));
	const current = windows.map(({ window, remaining, resetAt }) => {
		const saved = newer.find((one) => one.window === window);
		if (saved !== void 0) return saved;
		const hasReset = resetAt !== null && resetAt <= now;
		const reserved = stored.find((one) => one.window === window)?.reserved ?? null;
		const left = hasReset ? null : remaining;
		return {
			window,
			remaining: left,
			reserved,
			available: left === null ? null : Math.max(0, left - (reserved ?? 0)),
			unit: left === null ? null : "%",
			observedAt: timeOf(observedAt),
			resetAt: timeOf(resetAt),
			stale: hasReset || observedAt > now || now - observedAt >= 36e5
		};
	});
	return [...current, ...newer.filter((one) => !current.includes(one))];
}
function coverageOf(pools) {
	const windows = pools.flatMap((pool) => pool.windows);
	const current = windows.filter((window) => !window.stale && window.remaining !== null);
	if (current.length === 0) return "unavailable";
	return current.length === windows.length ? "available" : "partial";
}
function timeOf(at) {
	return at === null ? null : new Date(at).toISOString();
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

export { listenOnFreePort as $, optionSchema as A, isDemoHome as At, generalSchema as B, addChecks as C, nameOf as Ct, openLog as D, takeLock as Dt, noLog as E, writeRecord as Et, pairRequest as F, replace as Ft, readingRemovalSchema as G, learningForgetSchema as H, phoneStatus as I, routingCheckSchema as J, readingsSchema as K, serverSectionSchema as L, DatabaseRefused as M, openPrivateFolder as Mt, openDatabase as N, readLegacyServer as Nt, Problem as O, clearDemoHome as Ot, devicesSectionSchema as P, removeFile as Pt, isAnswered as Q, DEFAULT_GENERAL as R, routeWithoutSession as S, buildOf as St, codeOf as T, readRecord as Tt, learningResetSchema as U, learningChangeSchema as V, readingChangeSchema as W, routingValuesSchema as X, routingClearSchema as Y, HOST as Z, storageRefusal as _, messagesOf as _t, LoginRefused as a, SESSION_ENDED as at, noBody as b, hasFailed as bt, Quota as c, problemSchema as ct, seedInbox as d, randomTextSchema as dt, Identity as et, findCheckout as f, sessionSchema as ft, Refused as g, removeInstalled as gt, checkAnswerable as h, judge as ht, turnOn as i, SERVER_STOPPING as it, questionTextSchema as j, removeDemoHome as jt, inboxSectionSchema as k, createDemoHome as kt, ReaderStore as l, proofRequestSchema as lt, Inbox as m, installBuild as mt, loginEntry as n, randomText as nt, addReadings as o, SIGNED_OUT$1 as ot, planReader as p, signInRequestSchema as pt, routingChangeSchema as q, readStartup as r, readIdentity as rt, openQuota as s, TICKET_NAME as st, describeUnavailable as t, openIdentity as tt, openInbox as u, proofSchema as ut, addRoutes as v, tryEach as vt, refuseUnreadable as w, readBuild as wt, route as x, readState as xt, emptyBody as y, changeState as yt, generalChangeSchema as z };