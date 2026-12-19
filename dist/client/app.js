import { n as __toESM } from "./rolldown-runtime.js";
import { _ as config, a as discriminatedUnion, c as literal, d as strictObject, f as string, g as uuid, h as url, i as boolean, l as number, m as union, n as _enum, o as int, p as templateLiteral, r as array, s as lazy, t as datetime, u as object } from "./zod.js";
import { n as require_react, t as require_client } from "./react-dom.js";
import { a as Navigate, c as useLocation, d as Action, i as useSearchParams, l as useNavigate, n as ScrollRestoration, o as Outlet, r as createBrowserRouter, s as RouterProvider, t as Link, u as useNavigationType } from "./router.js";
import { n as hookstate, r as useHookstate, t as require_jsx_runtime } from "./vendor.js";
// client/setup.ts
config({ jitless: true });
// client/page/index.ts
var import_react = __toESM(require_react(), 1);
var import_client = require_client();
var PAGE = {
	build: fact("upshot-build"),
	isPhoneListener: fact("upshot-listener") === "phone"
};
var WORKER = "/sw.js";
var LONGEST_UPDATE = 1e4;
function fact(name) {
	const text = document.querySelector(`meta[name="${name}"]`)?.content ?? "";
	return text === "" || text.startsWith("{{") ? null : text;
}
function installWorker() {
	if (!PAGE.isPhoneListener || !("serviceWorker" in navigator)) return;
	navigator.serviceWorker.register(WORKER, { updateViaCache: "none" }).catch(() => void 0);
}
async function loadNewVersion() {
	if (PAGE.isPhoneListener && "serviceWorker" in navigator) await Promise.race([updateWorker().catch(() => void 0), new Promise((resolve) => {
		setTimeout(resolve, LONGEST_UPDATE);
	})]);
	location.reload();
}
async function updateWorker() {
	const registration = await navigator.serviceWorker.getRegistration(WORKER);
	await registration?.update();
	const worker = registration?.installing ?? registration?.waiting;
	if (worker === void 0 || worker === null) return;
	await new Promise((resolve) => {
		const look = () => {
			if (worker.state === "activated" || worker.state === "redundant") resolve();
		};
		worker.addEventListener("statechange", look);
		look();
	});
}
// shared/values.ts
var timeSchema = datetime();
var countSchema = int().nonnegative();
var hashSchema = string().regex(/^[0-9a-f]{64}$/);
var planNameSchema = string().max(200).regex(/^[^\\/\p{Cc}]+\.md$/u);
var sliceRefSchema = string().max(300).regex(/^[^\s\\/]+\/[^\s\\/]+$/);
var tokenSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/);
var providerSchema = _enum([
	"claude",
	"codex",
	"antigravity",
	"other"
]);
function lineSchema(longest) {
	return string().trim().min(1).max(longest).regex(/^\P{Cc}*$/u);
}
function textSchema(longest) {
	return string().trim().min(1).max(longest).regex(/^(?:\P{Cc}|[\t\n\r])*$/u);
}
// shared/plan.ts
var planStateSchema = _enum([
	"proposed",
	"active",
	"complete",
	"superseded"
]);
var sliceStateSchema = _enum([
	"proposed",
	"authorized",
	"in progress",
	"merged",
	"not kept",
	"superseded"
]);
var planSourceSchema = discriminatedUnion("kind", [object({ kind: literal("default") }), object({
	kind: literal("worktree"),
	id: hashSchema,
	branch: string().nullable()
})]);
var planVersionSchema = object({
	plan: planNameSchema,
	source: planSourceSchema,
	title: string(),
	state: planStateSchema.nullable(),
	hash: hashSchema
});
function findVersion(versions, plan, worktreeId) {
	const ofPlan = versions.filter((version) => version.plan === plan);
	return worktreeId === null ? ofPlan[0] : ofPlan.find(({ source }) => source.kind === "worktree" && source.id === worktreeId);
}
var paragraphSchema = object({
	headings: array(string()).max(6),
	heading: countSchema,
	hash: hashSchema,
	copy: countSchema
});
var linkTargetSchema = discriminatedUnion("to", [
	object({
		to: literal("web"),
		url: url({ protocol: /^https$/ }),
		host: string()
	}),
	object({
		to: literal("plan"),
		plan: planNameSchema,
		anchor: string().nullable()
	}),
	object({
		to: literal("file"),
		name: string()
	}),
	object({ to: literal("nowhere") })
]);
var inlineSchema = lazy(() => discriminatedUnion("type", [
	object({
		type: _enum([
			"text",
			"code",
			"image"
		]),
		text: string()
	}),
	object({ type: literal("break") }),
	object({
		type: _enum([
			"strong",
			"emphasis",
			"deleted"
		]),
		children: array(inlineSchema)
	}),
	object({
		type: literal("link"),
		target: linkTargetSchema,
		children: array(inlineSchema)
	})
]));
var place = {
	paragraph: paragraphSchema,
	depth: countSchema,
	quote: countSchema
};
var cellsSchema = array(array(inlineSchema));
var blockSchema = discriminatedUnion("type", [
	object({
		...place,
		type: literal("heading"),
		level: int().min(1).max(6),
		anchor: string(),
		slice: sliceRefSchema.nullable(),
		text: array(inlineSchema)
	}),
	object({
		...place,
		type: literal("paragraph"),
		text: array(inlineSchema)
	}),
	object({
		...place,
		type: literal("item"),
		number: countSchema.nullable(),
		first: boolean(),
		checked: boolean().nullable(),
		text: array(inlineSchema)
	}),
	object({
		...place,
		type: literal("code"),
		language: string().nullable(),
		text: string()
	}),
	object({
		...place,
		type: literal("table"),
		align: array(_enum([
			"left",
			"center",
			"right"
		]).nullable()),
		header: cellsSchema,
		rows: array(cellsSchema)
	}),
	object({
		...place,
		type: literal("html"),
		text: string()
	}),
	object({
		...place,
		type: literal("rule")
	})
]);
var planSliceSchema = object({
	id: string(),
	ref: sliceRefSchema,
	title: string(),
	state: sliceStateSchema,
	authorizedOn: string().nullable(),
	merge: _enum(["on green", "after testing"]).nullable(),
	gates: string().nullable(),
	anchor: string(),
	dependsOn: array(string())
});
var planContentSchema = object({
	...planVersionSchema.omit({ source: true }).shape,
	blocks: array(blockSchema),
	slices: array(planSliceSchema)
});
object({
	...planContentSchema.shape,
	projectId: hashSchema,
	source: planSourceSchema
});
var planReadSchema = object({
	projectId: hashSchema,
	plan: planNameSchema,
	hash: hashSchema,
	readAt: timeSchema
});
// shared/inbox.ts
var idSchema = uuid();
var optionSchema = object({
	id: lineSchema(40),
	label: lineSchema(120),
	effect: textSchema(400).nullable(),
	suggested: boolean()
});
var questionTextSchema = object({
	text: textSchema(500),
	detail: textSchema(2e3).nullable(),
	options: array(optionSchema).max(6).refine((options) => new Set(options.map(({ id }) => id)).size === options.length, "Give each option its own id."),
	allowText: boolean()
});
var questionSchema = object({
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
var replyBodySchema = object({
	option: lineSchema(40).nullable(),
	note: textSchema(4e3).nullable()
}).refine(({ option, note }) => option !== null || note !== null, "Choose an option or write a note.");
var replyTargetSchema = discriminatedUnion("kind", [object({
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
var outdatedReasonSchema = _enum([
	"question-changed",
	"answered-in-chat",
	"withdrawn",
	"dismissed",
	"paragraph-changed",
	"version-gone"
]);
var replySchema = object({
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
var inboxSectionSchema = object({
	questions: array(questionSchema),
	replies: array(replySchema),
	readPlans: array(planReadSchema)
});
var CLOSED_BY_PERSON = "Closed by you";
var NO_RESULT_AFTER = 72e5;
function hasNoResult({ state, pickedUpAt }, now) {
	return state === "picked-up" && pickedUpAt !== null && now - Date.parse(pickedUpAt) > NO_RESULT_AFTER;
}
var paragraphPlaceSchema = strictObject({
	kind: literal("paragraph"),
	projectId: hashSchema,
	plan: planNameSchema,
	source: planSourceSchema,
	paragraph: paragraphSchema
});
strictObject({
	id: idSchema,
	target: discriminatedUnion("kind", [strictObject({
		kind: literal("question"),
		questionId: idSchema,
		revision: int().positive()
	}), paragraphPlaceSchema]),
	body: replyBodySchema
});
strictObject({
	id: idSchema,
	version: int().positive(),
	body: replyBodySchema
});
var closeRequestSchema = strictObject({ id: idSchema });
var dismissRequestSchema = strictObject({ questionId: idSchema });
planReadSchema.omit({ readAt: true }).strict();
_enum([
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
// shared/project.ts
var time = timeSchema.nullable();
var line = string().nullable();
var taskStateSchema = _enum([
	"reserved",
	"pending",
	"started",
	"completed",
	"cancelled",
	"failed"
]);
var taskSchema = object({
	id: tokenSchema,
	title: string(),
	role: _enum([
		"Planning",
		"Implementation",
		"Review",
		"Session"
	]),
	source: _enum([
		"t3",
		"claude-hook",
		"antigravity-hook",
		"codex-hook"
	]).nullable(),
	sliceRef: sliceRefSchema.nullable(),
	state: taskStateSchema,
	active: boolean(),
	evidence: _enum([
		"current",
		"stale",
		"unverified"
	]),
	reportedAt: time,
	note: line,
	noteAt: time,
	quietSince: time,
	startedAt: time,
	endedAt: time,
	prOpenedAt: time,
	ciGreenAt: time,
	harness: line,
	model: line,
	subscription: line,
	rationale: line,
	learning: object({
		summary: string(),
		detail: line
	}).nullable(),
	poolIds: array(string())
});
var sliceSchema = object({
	...planSliceSchema.shape,
	plan: planNameSchema,
	summary: string(),
	dependsOn: array(object({
		text: string(),
		resolved: boolean(),
		target: sliceRefSchema.nullable()
	})),
	url: url().nullable(),
	prs: array(object({
		number: countSchema,
		url: url().nullable()
	})),
	ready: boolean(),
	authorizedAt: time,
	startedAt: time,
	mergedAt: time,
	mergePr: countSchema.nullable()
});
var planSchema = object({
	name: planNameSchema,
	title: string(),
	state: planStateSchema.nullable(),
	startedAt: time,
	completedAt: time
});
var graphSchema = object({
	columns: array(array(sliceRefSchema)),
	independent: array(sliceRefSchema),
	edges: array(object({
		from: sliceRefSchema,
		to: sliceRefSchema,
		resolved: boolean()
	})),
	cycles: array(array(sliceRefSchema))
});
var milestoneSchema = object({
	kind: _enum([
		"pr-opened",
		"ci-green",
		"pr-merged",
		"plan-finished"
	]),
	at: timeSchema,
	plan: planNameSchema.nullable(),
	sliceRef: sliceRefSchema.nullable(),
	prNumber: countSchema.nullable(),
	label: string()
});
var worktreeSchema = object({
	id: hashSchema,
	label: string(),
	branch: line,
	head: line,
	detached: boolean(),
	locked: boolean(),
	prunable: boolean(),
	dirty: boolean().nullable(),
	ahead: countSchema.nullable(),
	behind: countSchema.nullable()
});
var coverage = _enum([
	"available",
	"partial",
	"stale",
	"unavailable"
]);
var sourcesSchema = object({
	plans: coverage,
	noPlans: boolean(),
	assignments: coverage,
	worktrees: coverage,
	assignmentsObservedAt: time,
	plansRef: line,
	plansBehindRef: line,
	plansCheckoutBehind: countSchema.nullable(),
	worktreesTotal: countSchema.nullable()
});
var activeCountSchema = object({
	coverage: _enum(["complete", "incomplete"]),
	verified: countSchema
});
var progressSchema = object({
	completed: countSchema,
	total: countSchema,
	inProgress: countSchema
});
var identity = {
	id: hashSchema,
	name: string()
};
var projectSectionSchema = discriminatedUnion("state", [object({
	...identity,
	state: literal("available"),
	progress: progressSchema.nullable(),
	activeCount: activeCountSchema,
	decision: object({
		title: string(),
		detail: line,
		checklist: array(string())
	}).nullable(),
	sources: sourcesSchema,
	plans: array(planSchema),
	planVersions: array(planVersionSchema),
	slices: array(sliceSchema),
	problems: array(string()),
	graph: graphSchema,
	tasks: array(taskSchema),
	milestones: array(milestoneSchema),
	worktrees: array(worktreeSchema),
	poolIds: array(string())
}), object({
	...identity,
	state: literal("unavailable"),
	reason: _enum(["invalid-data", "no-answer"])
})]);
var overviewSectionSchema = object({
	projects: array(object({
		...identity,
		state: _enum(["available", "unavailable"]),
		progress: progressSchema.nullable(),
		activeCount: activeCountSchema
	})),
	activeCount: activeCountSchema
});
// shared/quota.ts
var quotaWindowSchema = object({
	window: string().nullable(),
	remaining: number().nullable(),
	reserved: number().nullable(),
	available: number().nullable(),
	unit: string().nullable(),
	observedAt: timeSchema.nullable(),
	resetAt: timeSchema.nullable(),
	stale: boolean()
});
var WINDOWS = {
	five_hour: "session",
	"300 min": "session",
	seven_day: "week",
	"10080 min": "week",
	weekly: "week"
};
function windowName(window) {
	return window === null ? "limit" : WINDOWS[window] ?? window;
}
var quotaPoolSchema = object({
	id: string(),
	provider: providerSchema,
	name: string().nullable(),
	subscription: string().nullable(),
	windows: array(quotaWindowSchema)
});
function bindingWindow({ windows }) {
	return windows.filter(({ remaining }) => remaining !== null).sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))[0] ?? null;
}
var readerProviderSchema = _enum([
	"codex",
	"claude",
	"antigravity"
]);
readerProviderSchema.options;
var readerProblemSchema = _enum([
	"not-installed",
	"unsupported-install",
	"unknown-version",
	"old-version",
	"signed-out",
	"no-subscription",
	"too-slow",
	"failed",
	"unknown-reply",
	"spent",
	"unproven"
]);
var quotaReaderSchema = object({
	provider: readerProviderSchema,
	state: _enum([
		"off",
		"on",
		"stopped"
	]),
	problem: readerProblemSchema.nullable(),
	needs: string().nullable(),
	triedAt: timeSchema.nullable(),
	readAt: timeSchema.nullable()
});
var quotaSectionSchema = object({
	coverage: _enum([
		"available",
		"partial",
		"unavailable"
	]),
	pools: array(quotaPoolSchema),
	readers: array(quotaReaderSchema).optional()
});
var scopeSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/);
strictObject({
	provider: readerProviderSchema,
	scope: scopeSchema.optional(),
	canSpendCredits: boolean().optional()
}).refine(({ provider, canSpendCredits }) => provider === "claude" || canSpendCredits === void 0);
strictObject({ provider: readerProviderSchema });
object({ readers: array(object({
	...quotaReaderSchema.shape,
	scope: string().nullable(),
	scopes: array(string()),
	credits: object({
		canSpend: boolean(),
		at: timeSchema,
		until: timeSchema
	}).nullable()
})) });
function poolState({ windows }) {
	const known = windows.filter((window) => !window.stale && leftOf(window) !== null).sort((a, b) => (leftOf(a) ?? 0) - (leftOf(b) ?? 0));
	const empty = known.filter((window) => leftOf(window) === 0).sort((a, b) => (b.resetAt ?? "").localeCompare(a.resetAt ?? ""));
	if (empty[0] !== void 0) return {
		state: "empty",
		window: empty[0]
	};
	const stale = windows.find((window) => window.stale);
	if (stale !== void 0) return {
		state: "stale",
		window: stale
	};
	const missing = windows.find((window) => leftOf(window) === null);
	if (missing !== void 0 || known[0] === void 0) return {
		state: "missing",
		window: missing ?? null
	};
	return {
		state: "available",
		window: known[0]
	};
}
function leftOf({ available, remaining }) {
	return available ?? remaining;
}
var PROGRAMS = {
	codex: "Codex",
	claude: "Claude Code",
	antigravity: "The Antigravity CLI"
};
function describeReaderProblem({ provider, problem, needs }) {
	const program = PROGRAMS[provider];
	switch (problem) {
		case "not-installed": return `${program} was not found on this PC's search path.`;
		case "unsupported-install": return `${program} is installed in a way that Upshot cannot start without a shell.`;
		case "unknown-version": return `${program} gave no version that Upshot can read, so it was not asked.`;
		case "old-version": return `${program} needs version ${needs ?? "unknown"} or later. Update it, then turn the reader on again.`;
		case "signed-out": return `${program} is not signed in.`;
		case "no-subscription": return `${program} is signed in without a subscription, so it has no limits to read.`;
		case "too-slow": return `${program} took too long and was ended.`;
		case "failed": return `${program} ended with an error. It may need a new sign-in.`;
		case "unknown-reply": return `${program} gave a reply in a form that Upshot does not know, so nothing was read from it.`;
		case "spent": return `${program} used the model to answer, which costs quota or money. The reader turned itself off.`;
		case "unproven": return `${program} did not show that its answer was free. The reader turned itself off.`;
	}
}
// shared/server.ts
var serverSectionSchema = object({
	runId: uuid(),
	version: string().min(1),
	build: string().regex(/^[0-9a-f]{12}$/),
	ready: boolean(),
	startedAt: timeSchema
});
var devicesSectionSchema = object({ devices: array(object({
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
var envelope = {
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
var sectionSchema = union([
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
var streamEventSchema = discriminatedUnion("event", [
	object({
		event: literal("hello"),
		runId: uuid(),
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
// shared/sign-in.ts
var randomTextSchema = string().regex(/^[A-Za-z0-9_-]{43}$/);
var base64url = string().regex(/^[A-Za-z0-9_-]{1,512}$/);
var TICKET_NAME = "ticket";
strictObject({ challenge: randomTextSchema });
var proofSchema = object({
	run: uuid(),
	signature: base64url
});
function proofText(address, run, challenge) {
	return `upshot dashboard proof 1\n${address}\n${run}\n${challenge}`;
}
strictObject({ ticket: randomTextSchema });
var signInSchema = object({
	token: randomTextSchema,
	publicKey: base64url
});
object({
	build: string(),
	version: string(),
	ready: boolean()
});
var problemSchema = object({ error: object({
	code: string(),
	message: string()
}) });
// client/connection/index.ts
var SAVED = "upshot.";
var SIGN_IN = `${SAVED}sign-in`;
var DEADLINE = 1e4;
var ConnectionProblem = class extends Error {
	reason;
	code;
	constructor(reason, code = reason, message = "The dashboard's server could not be used.") {
		super(message);
		this.reason = reason;
		this.code = code;
	}
};
function takeTicket() {
	const ticket = new URLSearchParams(location.hash.slice(1)).get(TICKET_NAME);
	if (ticket === null) return null;
	history.replaceState(null, "", location.pathname + location.search);
	return randomTextSchema.safeParse(ticket).data ?? null;
}
async function signIn(ticket) {
	const answer = signInSchema.parse(await readAnswer(await send("POST", "/api/sign-in", {
		body: { ticket },
		deadline: AbortSignal.timeout(DEADLINE)
	})));
	localStorage.setItem(SIGN_IN, JSON.stringify(answer));
}
function isSignedIn() {
	return savedSignIn() !== null;
}
function onSignInChange(changed) {
	const listen = (event) => {
		if (event.key === SIGN_IN || event.key === null) changed();
	};
	addEventListener("storage", listen);
	return () => {
		removeEventListener("storage", listen);
	};
}
async function signOut() {
	try {
		await ask("POST", "/api/sign-out", object({}), {});
	} catch {}
	deleteSaved();
}
var tellTrouble = () => void 0;
function onTrouble(listener) {
	tellTrouble = listener;
}
async function ask(method, path, schema, body) {
	try {
		const answer = schema.safeParse(await readAnswer(await request(method, path, {
			body,
			deadline: AbortSignal.timeout(DEADLINE)
		})));
		if (!answer.success) throw new ConnectionProblem("unreadable");
		return answer.data;
	} catch (error) {
		if (error instanceof ConnectionProblem && error.reason !== "refused") tellTrouble(error.reason);
		throw error;
	}
}
async function* events(leaving) {
	const opening = new AbortController();
	const timer = setTimeout(() => {
		opening.abort();
	}, DEADLINE);
	const response = await request("GET", "/api/events", { deadline: AbortSignal.any([leaving, opening.signal]) }).finally(() => {
		clearTimeout(timer);
	});
	if (!response.ok || response.body === null) {
		await readAnswer(response);
		throw new ConnectionProblem("unreadable");
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let text = "";
	try {
		for (;;) {
			const { done, value } = await reader.read().catch(() => {
				throw new ConnectionProblem("unreachable");
			});
			if (done) return;
			const parts = (text + decoder.decode(value, { stream: true })).split("\n\n");
			text = parts.pop() ?? "";
			for (const part of parts) yield readEvent(part);
		}
	} finally {
		reader.cancel().catch(() => void 0);
	}
}
function readEvent(text) {
	try {
		const value = JSON.parse(text.replace(/^data: /, ""));
		return streamEventSchema.parse(value);
	} catch {
		throw new ConnectionProblem("unreadable");
	}
}
async function request(method, path, options) {
	const saved = savedSignIn();
	if (saved === null) throw new ConnectionProblem("sign-in-needed");
	await prove(saved, options.deadline);
	const response = await send(method, path, {
		...options,
		token: saved.token
	});
	if (response.status !== 401) return response;
	if (problemSchema.safeParse(await response.json().catch(() => null)).data?.error.code === "signed-out") {
		if (savedSignIn()?.token === saved.token) deleteSaved();
		throw new ConnectionProblem("signed-out");
	}
	if (savedSignIn()?.token === saved.token) localStorage.removeItem(SIGN_IN);
	throw new ConnectionProblem("sign-in-needed");
}
function savedSignIn() {
	try {
		const saved = JSON.parse(localStorage.getItem(SIGN_IN) ?? "null");
		return signInSchema.safeParse(saved).data ?? null;
	} catch {
		return null;
	}
}
function deleteSaved() {
	for (const name of Object.keys(localStorage)) if (name.startsWith(SAVED)) localStorage.removeItem(name);
}
async function prove({ publicKey }, deadline) {
	const challenge = toText(crypto.getRandomValues(new Uint8Array(32)));
	const response = await send("POST", "/api/proof", {
		body: { challenge },
		deadline
	});
	if (response.status === 503) throw new ConnectionProblem("unreachable");
	const answer = proofSchema.safeParse(await response.json().catch(() => null));
	if (!answer.success) throw new ConnectionProblem("different-server");
	const text = new TextEncoder().encode(proofText(location.origin, answer.data.run, challenge));
	const algorithm = {
		name: "ECDSA",
		namedCurve: "P-256",
		hash: "SHA-256"
	};
	if (!await crypto.subtle.importKey("spki", toBytes(publicKey), algorithm, false, ["verify"]).then((key) => crypto.subtle.verify(algorithm, key, toBytes(answer.data.signature), text)).catch(() => false)) throw new ConnectionProblem("different-server");
}
async function send(method, path, { body, token, deadline }) {
	try {
		return await fetch(path, {
			method,
			headers: {
				...body === void 0 ? {} : { "content-type": "application/json" },
				...token === void 0 ? {} : { authorization: `Bearer ${token}` }
			},
			...body === void 0 ? {} : { body: JSON.stringify(body) },
			cache: "no-store",
			credentials: "omit",
			redirect: "error",
			signal: deadline
		});
	} catch {
		throw new ConnectionProblem("unreachable");
	}
}
async function readAnswer(response) {
	const body = await response.json().catch(() => null);
	if (response.ok) return body;
	const problem = problemSchema.safeParse(body).data?.error;
	if (response.status === 503 && isStopping(problem)) throw new ConnectionProblem("unreachable");
	throw new ConnectionProblem("refused", problem?.code, problem?.message);
}
function isStopping(problem) {
	return problem === void 0 || problem.code === "stopping";
}
function toText(bytes) {
	return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function toBytes(text) {
	return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0));
}
// client/data/saved.ts
var NAME = "upshot.last-data";
var KEPT_FOR = 864e5;
var copySchema = object({
	heardAt: number(),
	contactAt: number(),
	isDemo: boolean(),
	sections: array(sectionSchema)
});
var SavedData = class {
	#storage;
	#isSignedIn;
	constructor(storage, isSignedIn) {
		this.#storage = storage;
		this.#isSignedIn = isSignedIn;
	}
	read(now) {
		const text = this.#storage.getItem(NAME);
		if (text === null) return null;
		const copy = this.#isSignedIn() ? parse(text) : null;
		if (copy !== null && isKept(copy.heardAt, now)) return copy;
		this.delete();
		return null;
	}
	write(copy) {
		if (!this.#isSignedIn()) return;
		try {
			this.#storage.setItem(NAME, JSON.stringify({
				...copy,
				sections: copy.sections.flatMap((section) => listData(section) ?? [])
			}));
		} catch {
			this.delete();
		}
	}
	delete() {
		this.#storage.removeItem(NAME);
	}
};
function isKept(heardAt, now) {
	return Math.abs(now - heardAt) < KEPT_FOR;
}
function parse(text) {
	try {
		const value = JSON.parse(text);
		return copySchema.parse(value);
	} catch {
		return null;
	}
}
function listData(section) {
	if (section.name === "inbox") {
		const replies = section.data.replies.map((reply) => reply.target.kind === "paragraph" ? {
			...reply,
			target: {
				...reply.target,
				excerpt: ""
			}
		} : reply);
		return {
			...section,
			data: {
				...section.data,
				replies
			}
		};
	}
	return section.name === "overview" || section.name === "quota" || section.name === "server" || section.name.startsWith("project:") ? section : null;
}
// client/data/store.ts
var nothing = (stream) => ({
	stream,
	isDemo: false,
	isUpdated: false,
	refusal: null,
	now: 0,
	contactAt: null,
	sections: {}
});
var held = hookstate(nothing("connecting"));
function currentData() {
	return held.get({ noproxy: true });
}
function show(changes) {
	held.merge(changes);
}
function replaceAll(sections) {
	held.sections.set(Object.fromEntries(sections.map((section) => [section.name, section])));
}
function replaceOne(section) {
	if (section.name !== "overview") {
		held.sections.merge({ [section.name]: section });
		return;
	}
	const listed = new Set(section.data.projects.map(({ id }) => `project:${id}`));
	replaceAll([...currentSections().filter(({ name }) => name !== "overview" && (!name.startsWith("project:") || listed.has(name))), section]);
}
function currentSections() {
	return Object.values(currentData().sections).filter((section) => section !== void 0);
}
function clear(stream) {
	held.set({
		...nothing(stream),
		isDemo: currentData().isDemo
	});
}
function useConnection() {
	const stream = useHookstate(held.stream).get();
	const isDemo = useHookstate(held.isDemo).get();
	const isUpdated = useHookstate(held.isUpdated).get();
	if (stream === "unreadable") return "updated";
	if (stream !== "live") return stream;
	if (isUpdated) return "updated";
	return isDemo ? "demo" : "live";
}
function useIsConnected() {
	return useHookstate(held.stream).get() === "live";
}
function useIsDemo() {
	return useHookstate(held.isDemo).get();
}
function useRefusal() {
	return useHookstate(held.refusal).get();
}
function useNow() {
	return useHookstate(held.now).get();
}
function useLastContact() {
	return useHookstate(held.contactAt).get();
}
function useDataTime() {
	const now = useNow();
	const contact = useLastContact();
	return useIsConnected() || contact === null ? now : contact;
}
function useHasData() {
	return useHookstate(held.sections).keys.length > 0;
}
function useProgress() {
	const overview = useOverview();
	const server = useServer();
	if (overview !== null) return "ready";
	return server?.data.ready === true ? "failed" : "loading";
}
function useSection(name) {
	return useHookstate(held.sections).nested(name).get({ noproxy: true }) ?? null;
}
function useOverview() {
	const section = useSection("overview");
	return section?.name === "overview" ? section : null;
}
function useQuota() {
	const section = useSection("quota");
	return section?.name === "quota" ? section : null;
}
function useInbox() {
	const section = useSection("inbox");
	return section?.name === "inbox" ? section : null;
}
function useServer() {
	const section = useSection("server");
	return section?.name === "server" ? section : null;
}
function useProject(id) {
	const section = useSection(`project:${id ?? ""}`);
	return section !== null && isProject(section) ? section : null;
}
function useProjects() {
	const overview = useOverview();
	const sections = useHookstate(held.sections);
	return (overview?.data.projects ?? []).flatMap(({ id }) => {
		const section = sections.nested(`project:${id}`).get({ noproxy: true });
		return section !== void 0 && isProject(section) ? [section.data] : [];
	});
}
function useOldProjects() {
	const overview = useOverview();
	const sections = useHookstate(held.sections);
	return (overview?.data.projects ?? []).flatMap(({ id, name }) => {
		const stale = sections.nested(`project:${id}`).get({ noproxy: true })?.stale ?? null;
		return stale === null ? [] : [{
			id,
			name,
			since: stale.since
		}];
	});
}
function isProject(section) {
	return section.name.startsWith("project:");
}
// client/data/live.ts
var SECOND = 1e3;
var SILENCE = 40 * SECOND;
var FRESH = 20 * SECOND;
var LONGEST_PAUSE = 30 * SECOND;
var HIDDEN_FOR = 60 * SECOND;
var CLOCK_STEP = 10 * SECOND;
var SAVE_AFTER = 5 * SECOND;
var SAVE_AGAIN = 60 * SECOND;
var RESTING = new Set(["sign-in-needed", "signed-out"]);
var LiveData = class {
	#source;
	#attempt = null;
	#answered = () => void 0;
	#answer = Promise.resolve(void 0);
	#failures = 0;
	#isAsleep = false;
	#revisions = new Map();
	#signAt = 0;
	#heardAt = null;
	#savedAt = 0;
	#ahead = 0;
	#standsAt = null;
	#clock;
	#retry;
	#silence;
	#hiding;
	#saving;
	constructor(source) {
		this.#source = source;
	}
	start() {
		const copy = this.#source.saved.read(Date.now());
		if (copy !== null) {
			const { heardAt, contactAt, isDemo, sections } = copy;
			this.#heardAt = heardAt;
			this.#setClock(contactAt, heardAt, isDemo);
			show({
				contactAt,
				isDemo
			});
			replaceAll(sections);
		}
		this.#tick();
		this.connect();
	}
	connect() {
		return this.#attempt === null ? this.#open() : this.#answer;
	}
	report(reason) {
		if (reason === "sign-in-needed" || reason === "signed-out") {
			if (!RESTING.has(currentData().stream)) this.#lose(reason);
		} else if (reason !== "refused" && currentData().stream === "live") {
			this.#turn(reason);
			this.#open();
		}
	}
	setVisible(isVisible) {
		clearTimeout(this.#hiding);
		if (isVisible) {
			this.#isAsleep = false;
			this.#look();
		} else {
			this.#save();
			this.#hiding = setTimeout(() => {
				this.#sleep();
			}, HIDDEN_FOR);
		}
	}
	wake() {
		if (!this.#isAsleep) this.#look();
	}
	forget() {
		this.#close();
		clearInterval(this.#clock);
		clearTimeout(this.#hiding);
		clearTimeout(this.#saving);
		this.#clock = this.#saving = void 0;
		this.#failures = 0;
		this.#heardAt = null;
		clear("signed-out");
		this.#source.saved.delete();
	}
	#open() {
		this.#close();
		const attempt = new AbortController();
		this.#attempt = attempt;
		({promise: this.#answer, resolve: this.#answered} = Promise.withResolvers());
		if (RESTING.has(currentData().stream)) show({ stream: "connecting" });
		this.#clock ??= setInterval(() => {
			this.#tick();
		}, CLOCK_STEP);
		this.#expectMore();
		this.#read(attempt);
		return this.#answer;
	}
	#close() {
		const attempt = this.#attempt;
		this.#attempt = null;
		clearTimeout(this.#retry);
		clearTimeout(this.#silence);
		attempt?.abort();
		this.#answered(void 0);
	}
	async #read(attempt) {
		let problem = new ConnectionProblem("unreachable");
		try {
			const first = [];
			let hello = null;
			for await (const event of this.#source.events(attempt.signal)) {
				if (this.#attempt !== attempt) return;
				this.#hear();
				if (event.event === "hello") {
					hello = event;
					this.#revisions = new Map();
					this.#setClock(Date.parse(event.now), Date.now(), event.isDemo);
				} else if (event.event === "section") {
					if (!this.#isNext(event.section)) break;
					if (currentData().stream === "live") this.#change(event.section);
					else first.push(event.section);
				} else if (event.event === "ready" && hello !== null) this.#goLive(first, hello.isDemo, hello.build);
				else if (event.event === "heartbeat") {
					this.#failures = 0;
					if (Date.now() - this.#savedAt >= SAVE_AGAIN) this.#save();
				}
			}
		} catch (error) {
			if (error instanceof ConnectionProblem) problem = error;
		}
		if (this.#attempt === attempt) this.#lose(problem.reason, problem);
	}
	#isNext({ name, revision }) {
		const known = this.#revisions.get(name);
		this.#revisions.set(name, revision);
		return known === void 0 || revision === known + 1;
	}
	#goLive(sections, isDemo, build) {
		replaceAll(sections);
		show({
			stream: "live",
			isDemo,
			isUpdated: this.#source.build !== null && build !== this.#source.build,
			refusal: null,
			contactAt: this.#now(),
			now: this.#now()
		});
		this.#saveSoon();
		this.#answered(void 0);
	}
	#change(section) {
		replaceOne(section);
		this.#saveSoon();
	}
	#hear() {
		this.#heardAt = Date.now();
		this.#expectMore();
		if (currentData().stream === "live") show({ contactAt: this.#now() });
	}
	#expectMore() {
		this.#signAt = Date.now();
		clearTimeout(this.#silence);
		this.#silence = setTimeout(() => {
			this.#turn("unreachable");
			this.#lose("unreachable");
		}, SILENCE);
	}
	#turn(stream, refusal = null) {
		this.#save();
		show({
			stream,
			refusal
		});
	}
	#lose(reason, { message } = {}) {
		const wasLive = currentData().stream === "live";
		this.#close();
		if (reason === "signed-out") {
			this.forget();
			return;
		}
		if (wasLive && reason === "unreachable") this.#turn("reconnecting");
		else {
			this.#turn(reason === "refused" ? "unreachable" : reason, reason === "refused" ? message ?? null : null);
			this.#failures = Math.max(this.#failures, 1);
		}
		if (reason === "sign-in-needed" || this.#isAsleep) return;
		const pause = this.#failures === 0 ? 0 : Math.min(LONGEST_PAUSE, SECOND * 2 ** (this.#failures - 1));
		this.#failures += 1;
		if (pause === 0) this.#open();
		else this.#retry = setTimeout(() => {
			this.#open();
		}, pause);
	}
	#look() {
		this.#tick();
		if (RESTING.has(currentData().stream)) return;
		if (this.#attempt !== null && Date.now() - this.#signAt < FRESH) return;
		if (currentData().stream === "live") this.#turn("reconnecting");
		this.#failures = 0;
		this.#open();
	}
	#sleep() {
		this.#isAsleep = true;
		if (currentData().stream === "live") this.#turn("reconnecting");
		this.#close();
	}
	#setClock(serverTime, at, isDemo) {
		this.#ahead = serverTime - at;
		this.#standsAt = isDemo ? serverTime : null;
	}
	#now() {
		return this.#standsAt ?? Date.now() + this.#ahead;
	}
	#tick() {
		show({ now: this.#now() });
		if (currentData().stream === "live" || this.#heardAt === null || isKept(this.#heardAt, Date.now())) return;
		this.#heardAt = null;
		replaceAll([]);
		this.#source.saved.delete();
	}
	#saveSoon() {
		this.#saving ??= setTimeout(() => {
			this.#save();
		}, SAVE_AFTER);
	}
	#save() {
		clearTimeout(this.#saving);
		this.#saving = void 0;
		const { stream, isDemo, contactAt } = currentData();
		const sections = currentSections();
		if (stream !== "live" || this.#heardAt === null || contactAt === null || !sections.some(({ name }) => name === "overview")) return;
		this.#savedAt = Date.now();
		this.#source.saved.write({
			heardAt: this.#heardAt,
			contactAt,
			isDemo,
			sections
		});
	}
};
// client/data/start.ts
var live = new LiveData({
	events,
	build: PAGE.build,
	saved: new SavedData(localStorage, isSignedIn)
});
var isStarted = false;
function startLive() {
	if (isStarted) {
		live.connect();
		return;
	}
	isStarted = true;
	onTrouble((reason) => {
		live.report(reason);
	});
	document.addEventListener("visibilitychange", () => {
		live.setVisible(!document.hidden);
	});
	addEventListener("online", () => {
		live.wake();
	});
	live.start();
	if (document.hidden) live.setVisible(false);
}
function endData() {
	live.report("sign-in-needed");
}
function tryAgain() {
	return live.connect();
}
function forgetData() {
	live.forget();
}
// client/ui/icon.tsx
var import_jsx_runtime = require_jsx_runtime();
var PATHS = {
	back: import_jsx_runtime.jsx("path", { d: "M15 5l-7 7 7 7" }),
	forward: import_jsx_runtime.jsx("path", { d: "M9 5l7 7-7 7" }),
	down: import_jsx_runtime.jsx("path", { d: "M6 9.5l6 6 6-6" }),
	close: import_jsx_runtime.jsx("path", { d: "M6 6l12 12M18 6L6 18" }),
	check: import_jsx_runtime.jsx("path", { d: "M5 12.5l4.5 4.5L19 7.5" }),
	inbox: import_jsx_runtime.jsx("path", { d: "M4 13l2.2-7h11.6L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4.5l1 2.5h5l1-2.5H20" }),
	pulse: import_jsx_runtime.jsx("path", { d: "M3 12h4l2.5-6 4 12 2.5-6h5" }),
	document: import_jsx_runtime.jsx("path", { d: "M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 6 20V4.5a1 1 0 0 1 1-1zM14 3.5v4h4M9.5 12h5M9.5 15.5h5" }),
	gauge: import_jsx_runtime.jsx("path", { d: "M4.6 17a8.5 8.5 0 1 1 14.8 0M12 14.5l3.6-5" }),
	message: import_jsx_runtime.jsx("path", { d: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" }),
	list: import_jsx_runtime.jsx("path", { d: "M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01" }),
	clock: import_jsx_runtime.jsx("path", { d: "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 7.5V12l3 2" }),
	computer: import_jsx_runtime.jsx("path", { d: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM9 19.5h6M12 16v3.5" }),
	offline: import_jsx_runtime.jsx("path", { d: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM9 19.5h6M12 16v3.5M9.5 8.5l5 4M14.5 8.5l-5 4" }),
	retry: import_jsx_runtime.jsx("path", { d: "M5.5 12a6.5 6.5 0 1 1 2 4.7M5 18.5v-4.2h4.2" }),
	insights: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "4",
			y: "4"
		}),
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "13",
			y: "4"
		}),
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "4",
			y: "13"
		}),
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "13",
			y: "13"
		})
	] }),
	settings: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
		cx: "12",
		cy: "12",
		r: "3"
	}), import_jsx_runtime.jsx("path", { d: "M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18" })] }),
	warning: import_jsx_runtime.jsx("path", { d: "M12 4.5l8.5 15h-17zM12 10.5v4M12 17h.01" })
};
function Icon({ name, className = "size-4" }) {
	return import_jsx_runtime.jsx("svg", {
		"aria-hidden": "true",
		className: `flex-none fill-none stroke-current stroke-[1.7] ${className}`,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		viewBox: "0 0 24 24",
		children: PATHS[name]
	});
}
// client/ui/button.tsx
var TONES = {
	primary: "border-mint bg-mint text-on-fill hover:brightness-110",
	secondary: "border-edge-strong bg-panel text-ink hover:bg-elev",
	quiet: "border-transparent text-mint hover:bg-hover",
	danger: "border-rose bg-transparent text-rose hover:bg-rose/10"
};
function buttonClass(tone = "secondary") {
	return `inline-flex min-h-8 items-center justify-center gap-2 rounded-lg border px-3 text-center font-semibold
    phone:min-h-12 phone:rounded-xl phone:px-4 disabled:border-edge disabled:bg-panel disabled:text-dim aria-disabled:cursor-default ${TONES[tone]}`;
}
function Button({ tone = "secondary", pending = false, className = "", children, onClick, ...rest }) {
	return import_jsx_runtime.jsxs("button", {
		type: "button",
		...rest,
		"aria-busy": pending,
		"aria-disabled": pending,
		className: `relative ${buttonClass(tone)} ${className}`,
		onClick: (event) => {
			if (pending) event.preventDefault();
			else onClick?.(event);
		},
		children: [import_jsx_runtime.jsx("span", {
			className: `inline-flex items-center gap-2 ${pending ? "opacity-40" : ""}`,
			children
		}), pending ? import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "absolute size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
		}) : null]
	});
}
var iconButtonClass = `inline-grid size-7 flex-none place-items-center rounded-md text-sub hover:bg-hover hover:text-ink
  aria-[current=page]:bg-mint/10 aria-[current=page]:text-mint phone:size-11 phone:rounded-xl`;
function IconButton({ icon, label, className = "", ...rest }) {
	return import_jsx_runtime.jsx("button", {
		type: "button",
		...rest,
		"aria-label": label,
		className: `${iconButtonClass} ${className}`,
		title: label,
		children: import_jsx_runtime.jsx(Icon, {
			className: "size-4 phone:size-5.5",
			name: icon
		})
	});
}
// client/ui/field.tsx
function Field({ label, hint = null, error = null, children }) {
	const id = import_react.useId();
	const described = [...hint === null ? [] : [`${id}-hint`], ...error === null ? [] : [`${id}-error`]].join(" ");
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-1.5",
		children: [
			import_jsx_runtime.jsx("label", {
				className: "font-semibold text-sub phone:text-sm",
				htmlFor: id,
				children: label
			}),
			children({
				id,
				className: control,
				"aria-invalid": error !== null,
				...described === "" ? {} : { "aria-describedby": described }
			}),
			hint === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim phone:text-compact",
				id: `${id}-hint`,
				children: hint
			}),
			error === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-xs text-rose phone:text-compact",
				id: `${id}-error`,
				children: error
			})
		]
	});
}
var control = `w-full rounded-lg border border-control bg-bg px-3 py-2 text-ink placeholder:text-dim focus:border-mint
  aria-invalid:border-rose disabled:text-dim phone:min-h-12 phone:rounded-xl phone:px-3.5 phone:text-base`;
// client/ui/marks.tsx
var PROVIDERS = {
	claude: {
		name: "Claude",
		color: "text-amber",
		shape: import_jsx_runtime.jsx("path", {
			d: "M8 1.6v12.8M1.6 8h12.8M3.5 3.5l9 9M12.5 3.5l-9 9",
			fill: "none",
			stroke: "currentColor",
			strokeLinecap: "round",
			strokeWidth: "1.7"
		})
	},
	codex: {
		name: "Codex",
		color: "text-sky",
		shape: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
			cx: "8",
			cy: "8",
			fill: "none",
			r: "5.6",
			stroke: "currentColor",
			strokeWidth: "1.7"
		}), import_jsx_runtime.jsx("circle", {
			cx: "8",
			cy: "8",
			fill: "currentColor",
			r: "2"
		})] })
	},
	antigravity: {
		name: "Antigravity",
		color: "text-violet",
		shape: import_jsx_runtime.jsx("path", {
			d: "M8 1 9.9 6.1 15 8 9.9 9.9 8 15 6.1 9.9 1 8 6.1 6.1z",
			fill: "currentColor"
		})
	},
	other: {
		name: "Another agent",
		color: "text-sub",
		shape: import_jsx_runtime.jsx("rect", {
			fill: "none",
			height: "10",
			rx: "2.5",
			stroke: "currentColor",
			strokeWidth: "1.7",
			width: "10",
			x: "3",
			y: "3"
		})
	}
};
function providerName(provider) {
	return PROVIDERS[provider].name;
}
function ProviderMark({ provider }) {
	const { name, color, shape } = PROVIDERS[provider];
	return import_jsx_runtime.jsx("svg", {
		"aria-label": name,
		className: `inline-block size-3 flex-none phone:size-[0.9375rem] ${color}`,
		role: "img",
		viewBox: "0 0 16 16",
		children: shape
	});
}
var STAGES$1 = {
	"not-started": {
		name: "Not started",
		color: "text-dim",
		look: ""
	},
	planning: {
		name: "Planning",
		color: "text-sky",
		look: "bg-conic from-current from-25% to-transparent to-0%"
	},
	implementation: {
		name: "Implementation",
		color: "text-mint",
		look: "bg-conic from-current from-50% to-transparent to-0%"
	},
	review: {
		name: "Review",
		color: "text-violet",
		look: "bg-conic from-current from-75% to-transparent to-0%"
	},
	waiting: {
		name: "Waiting",
		color: "text-amber",
		look: "hatched"
	},
	merged: {
		name: "Merged",
		color: "text-merged",
		look: "bg-current"
	}
};
var circle = "inline-grid size-3.25 flex-none place-items-center rounded-full border-[1.5px] border-current phone:size-[0.9375rem]";
var tick = import_jsx_runtime.jsx("span", { className: "h-[3px] w-1.5 -translate-y-px -rotate-45 border-b-[1.5px] border-l-[1.5px] border-bg" });
function StageMark({ stage }) {
	const { name, color, look } = STAGES$1[stage];
	return import_jsx_runtime.jsx("span", {
		"aria-label": name,
		className: `${circle} ${color} ${look}`,
		role: "img",
		children: stage === "merged" ? tick : null
	});
}
var REPLIES = {
	waiting: {
		name: "Waiting",
		color: "text-amber",
		look: "hatched"
	},
	"picked-up": {
		name: "Picked up",
		color: "text-mint",
		look: "bg-conic from-current from-50% to-transparent to-0%"
	},
	done: {
		name: "Done",
		color: "text-sub",
		look: "bg-current"
	},
	outdated: {
		name: "Outdated",
		color: "text-rose",
		look: ""
	}
};
function ReplyMark({ state }) {
	const { name, color, look } = REPLIES[state];
	return import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold phone:text-compact ${color}`,
		children: [import_jsx_runtime.jsxs("span", {
			"aria-hidden": "true",
			className: `${circle} ${look}`,
			children: [state === "done" ? tick : null, state === "outdated" ? import_jsx_runtime.jsx("span", { className: "h-[1.5px] w-2 -rotate-45 bg-current" }) : null]
		}), name]
	});
}
var LOW = 20;
function isLow(left) {
	return left > 0 && left <= LOW;
}
function Meter({ label, left, isStale = false, className = "w-8.5" }) {
	const size = `block h-1 flex-none overflow-hidden rounded-full phone:h-2 ${className}`;
	if (left === null) return import_jsx_runtime.jsx("span", {
		"aria-label": `${label}: no reading`,
		className: `${size} border border-dashed border-dim`,
		role: "img"
	});
	const value = Math.min(100, Math.max(0, left));
	const color = value <= LOW ? "bg-amber" : "bg-mint";
	return import_jsx_runtime.jsx("span", {
		"aria-label": label,
		"aria-valuemax": 100,
		"aria-valuemin": 0,
		"aria-valuenow": value,
		"aria-valuetext": `${String(value)}% left`,
		className: `${size} ${value === 0 ? "bg-rose/45" : "bg-edge-strong"}`,
		role: "meter",
		children: import_jsx_runtime.jsx("span", {
			className: `block h-full ${color} ${isStale ? "opacity-45" : ""}`,
			style: { width: `${String(value)}%` }
		})
	});
}
function LiveDot({ isLive = true }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: `size-1.75 flex-none rounded-full ${isLive ? "bg-mint motion-safe:animate-live" : "bg-dim"}`
	});
}
// client/ui/overlay.tsx
function Dialog(props) {
	return import_jsx_runtime.jsx(Overlay, {
		...props,
		className: "m-auto w-[calc(100%-2rem)] max-w-md rounded-xl"
	});
}
function Sheet(props) {
	return import_jsx_runtime.jsx(Overlay, {
		...props,
		className: "mx-auto mt-auto w-full mb-0 max-w-140 rounded-t-2xl motion-safe:animate-rise"
	});
}
function Overlay({ title, onClose, children, footer = null, className }) {
	const overlay = import_react.useRef(null);
	const content = import_react.useRef(null);
	const titleId = import_react.useId();
	import_react.useLayoutEffect(() => {
		const dialog = overlay.current;
		if (dialog === null) return;
		dialog.showModal();
		content.current?.focus();
		return () => {
			dialog.close();
		};
	}, []);
	return import_jsx_runtime.jsxs("dialog", {
		ref: overlay,
		"aria-labelledby": titleId,
		className: `flex-col overflow-hidden border border-edge-strong bg-panel text-ink shadow-2xl
        backdrop:bg-scrim open:flex max-h-[90dvh] ${className}`,
		onCancel: (event) => {
			event.preventDefault();
			onClose();
		},
		onClick: (event) => {
			if (event.target === event.currentTarget) onClose();
		},
		onClose: ({ currentTarget }) => {
			if (currentTarget.isConnected && !currentTarget.open) onClose();
		},
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex flex-none items-center gap-2 py-1.5 pr-1.5 pl-4",
				children: [import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 text-base font-bold phone:text-[1.0625rem]",
					id: titleId,
					children: title
				}), import_jsx_runtime.jsx(IconButton, {
					icon: "close",
					label: "Close",
					onClick: onClose
				})]
			}),
			import_jsx_runtime.jsx("div", {
				ref: content,
				className: "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.125rem+env(safe-area-inset-bottom))] -outline-offset-2",
				tabIndex: 0,
				children
			}),
			footer === null ? null : import_jsx_runtime.jsx("footer", {
				className: "flex flex-none flex-wrap justify-end gap-2 border-t border-edge px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
				children: footer
			})
		]
	});
}
// client/ui/popover.tsx
function Popover({ label, button, buttonClass, children }) {
	const id = import_react.useId();
	const [isOpen, setOpen] = import_react.useState(false);
	const [isText, setText] = import_react.useState(false);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("button", {
		"aria-expanded": isOpen,
		className: buttonClass,
		popoverTarget: id,
		type: "button",
		children: button
	}), import_jsx_runtime.jsx("div", {
		"aria-label": label,
		className: "below-button max-h-[70dvh] w-82 max-w-[calc(100vw-1.75rem)] flex-col gap-1.5 overflow-y-auto rounded-xl border border-edge-strong\n          bg-elev p-2.5 text-xs text-sub shadow-2xl open:flex",
		id,
		popover: "auto",
		role: "group",
		tabIndex: isText ? 0 : void 0,
		onClick: (event) => {
			if (event.target instanceof Element && event.target.closest("a") !== null) event.currentTarget.hidePopover();
		},
		onBeforeToggle: ({ newState }) => {
			if (newState === "open") setOpen(true);
		},
		onToggle: ({ newState, currentTarget }) => {
			setOpen(newState === "open");
			setText(currentTarget.querySelector("a, button") === null);
		},
		children: isOpen ? children : null
	})] });
}
// client/ui/states.tsx
function Loading({ children }) {
	return import_jsx_runtime.jsxs("p", {
		className: "flex animate-late items-center justify-center gap-2.5 p-10 text-sub",
		role: "status",
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "size-4 rounded-full border-2 border-dim border-t-transparent motion-safe:animate-spin"
		}), children]
	});
}
function EmptyState({ icon, title, children, action = null }) {
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col items-center gap-1.5 rounded-xl border border-edge bg-surface px-4 py-10 text-center phone:rounded-[1.25rem] phone:py-8",
		children: [
			import_jsx_runtime.jsx("span", {
				className: "mb-2 grid size-12 place-items-center rounded-full border-2 border-edge-strong text-sub",
				children: import_jsx_runtime.jsx(Icon, {
					className: "size-6",
					name: icon
				})
			}),
			import_jsx_runtime.jsx("h2", {
				className: "text-base font-bold tracking-tight phone:text-[1.375rem]",
				children: title
			}),
			import_jsx_runtime.jsx("div", {
				className: "max-w-[42ch] text-sub phone:text-[0.9375rem]",
				children
			}),
			action === null ? null : import_jsx_runtime.jsx("div", {
				className: "mt-3",
				children: action
			})
		]
	});
}
function Notice({ icon, title, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "w-full rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3",
		children: [import_jsx_runtime.jsxs("h3", {
			className: "flex items-center gap-2 font-semibold text-amber phone:text-base",
			children: [import_jsx_runtime.jsx(Icon, { name: icon }), title]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 text-ink",
			children
		})]
	});
}
function ErrorState({ title, children, onRetry }) {
	const [isRetrying, setRetrying] = import_react.useState(false);
	const retry = async () => {
		setRetrying(true);
		await onRetry?.();
		setRetrying(false);
	};
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-3",
		role: "alert",
		children: [
			import_jsx_runtime.jsxs("h2", {
				className: "flex items-center gap-2 font-semibold text-rose phone:text-base",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), title]
			}),
			import_jsx_runtime.jsx("div", {
				className: "mt-1 phone:text-[0.9375rem]",
				children
			}),
			onRetry === void 0 ? null : import_jsx_runtime.jsx(Button, {
				className: "mt-2.5",
				pending: isRetrying,
				onClick: () => {
					retry();
				},
				children: "Try again"
			})
		]
	});
}
function SaveStatus({ save }) {
	return import_jsx_runtime.jsxs("p", {
		className: "flex min-h-5 items-center gap-1.5 text-xs phone:text-compact",
		role: "status",
		children: [
			save.state === "saving" ? import_jsx_runtime.jsx("span", {
				className: "animate-late text-sub",
				children: "Saving"
			}) : null,
			save.state === "saved" ? import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-center gap-1 text-mint",
				children: [import_jsx_runtime.jsx(Icon, { name: "check" }), "Saved"]
			}) : null,
			save.state === "failed" ? import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-center gap-1 text-rose",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), save.reason]
			}) : null
		]
	});
}
// client/ui/tabs.tsx
var frame = "inline-flex gap-px rounded-[0.5625rem] border border-edge bg-bg p-0.5 phone:flex phone:rounded-xl phone:bg-surface";
var tab = `inline-flex min-h-6.5 items-center justify-center gap-1 whitespace-nowrap rounded-[0.4375rem] px-3 font-medium text-sub hover:bg-hover hover:text-ink
  compact:px-2 phone:min-h-11 phone:flex-1 phone:rounded-[0.5625rem] phone:px-1.5 phone:text-sm`;
var current = `aria-[current=page]:bg-mint/12 aria-[current=page]:font-semibold aria-[current=page]:text-mint aria-[current=page]:inset-ring aria-[current=page]:inset-ring-mint/30
  phone:aria-[current=page]:bg-elev phone:aria-[current=page]:text-ink phone:aria-[current=page]:inset-ring-edge-strong`;
function Tabs({ label, children, className = "" }) {
	return import_jsx_runtime.jsx("nav", {
		"aria-label": label,
		className: `${frame} ${className}`,
		children
	});
}
function Tab({ to, isCurrent, children }) {
	return import_jsx_runtime.jsx(Link, {
		"aria-current": isCurrent ? "page" : void 0,
		className: `${tab} ${current}`,
		to,
		children
	});
}
// client/ui/time.ts
var MINUTE$1 = 6e4;
var HOUR = 60 * MINUTE$1;
var DAY = 24 * HOUR;
function clockTime(time, now) {
	const clock = new Date(time).toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit"
	});
	if (new Date(time).toDateString() === new Date(now).toDateString()) return clock;
	return `${new Date(time).toLocaleDateString("en-GB", {
		weekday: "short",
		day: "numeric",
		month: "short"
	})}, ${clock}`;
}
function shortDuration(milliseconds) {
	if (milliseconds < MINUTE$1) return "less than a minute";
	if (milliseconds < HOUR) return `${String(Math.floor(milliseconds / MINUTE$1))}m`;
	if (milliseconds < DAY) return `${String(Math.floor(milliseconds / HOUR))}h`;
	return `${String(Math.floor(milliseconds / DAY))}d`;
}
function longDuration(milliseconds) {
	if (milliseconds < HOUR) return shortDuration(milliseconds);
	if (milliseconds < DAY) return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % HOUR / MINUTE$1)).padStart(2, "0")}m`;
	return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % DAY / HOUR))}h`;
}
// client/sign-in/index.tsx
var isLinkRefused = hookstate(false);
async function startSignIn() {
	onSignInChange(() => {
		if (isSignedIn()) {
			isLinkRefused.set(false);
			startLive();
		} else endData();
	});
	const ticket = takeTicket();
	if (ticket !== null) try {
		await signIn(ticket);
	} catch (error) {
		if (!isSignedIn() && !(error instanceof ConnectionProblem && error.reason === "unreachable")) {
			isLinkRefused.set(true);
			return;
		}
	}
	startLive();
}
async function endSignIn() {
	await signOut();
	forgetData();
}
function SignInGate({ children }) {
	const connection = useConnection();
	const hasData = useHasData();
	if (useHookstate(isLinkRefused).get()) return import_jsx_runtime.jsx(SignInAgain, {
		icon: "clock",
		title: "This link no longer works",
		children: "A sign-in link works once, for 30 seconds."
	});
	switch (connection) {
		case "sign-in-needed": return import_jsx_runtime.jsx(SignInAgain, {
			icon: "computer",
			title: "Open the dashboard again",
			children: "A sign-in ends when the dashboard's server stops. Drafts stay in this browser."
		});
		case "signed-out": return import_jsx_runtime.jsx(SignInAgain, {
			icon: "check",
			title: "You are signed out",
			children: "This browser keeps none of your data."
		});
		case "different-server": return import_jsx_runtime.jsxs(Problem, {
			title: "This is a different server",
			onRetry: tryAgain,
			children: ["Another program answers at this address, so the page sent it nothing. ", import_jsx_runtime.jsx(HowToOpen, {})]
		});
		case "live":
		case "demo":
		case "connecting":
		case "reconnecting":
		case "unreachable":
		case "updated": if (hasData) return children;
	}
	if (connection === "updated") return import_jsx_runtime.jsx(OldPage, {});
	if (connection === "unreachable") return import_jsx_runtime.jsxs(Problem, {
		title: "The dashboard is not answering",
		onRetry: tryAgain,
		children: [
			PAGE.isPhoneListener ? "Your PC may be asleep, switched off, or off the private network." : "Its server may have stopped.",
			" ",
			import_jsx_runtime.jsx(HowToOpen, {})
		]
	});
	return import_jsx_runtime.jsx("p", {
		className: "p-6",
		role: "status",
		children: "Opening the dashboard"
	});
}
function SignInAgain({ icon, title, children }) {
	return import_jsx_runtime.jsx(Alone, { children: import_jsx_runtime.jsxs(EmptyState, {
		icon,
		title,
		children: [
			children,
			" ",
			import_jsx_runtime.jsx(HowToOpen, {})
		]
	}) });
}
function Problem({ title, children, onRetry }) {
	return import_jsx_runtime.jsx(Alone, { children: import_jsx_runtime.jsx(ErrorState, {
		title,
		onRetry,
		children
	}) });
}
function OldPage() {
	const [isLoading, setLoading] = import_react.useState(false);
	const reload = () => {
		setLoading(true);
		loadNewVersion();
	};
	return import_jsx_runtime.jsx(Alone, { children: import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			pending: isLoading,
			tone: "primary",
			onClick: reload,
			children: "Reload the page"
		}),
		icon: "retry",
		title: "Upshot was updated",
		children: "This page is from another version than its server. Drafts stay."
	}) });
}
function Alone({ children }) {
	return import_jsx_runtime.jsxs("main", {
		className: "mx-auto w-full max-w-xl p-4",
		children: [import_jsx_runtime.jsx("h1", {
			className: "sr-only",
			children: "Upshot"
		}), children]
	});
}
function HowToOpen() {
	if (PAGE.isPhoneListener) return "Open it again from the dashboard on your PC.";
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"On this PC, run ",
		import_jsx_runtime.jsx(OpenCommand, {}),
		" to open it."
	] });
}
function OpenCommand() {
	return import_jsx_runtime.jsx("code", {
		className: "font-mono whitespace-nowrap text-ink",
		children: useIsDemo() ? "upshot dashboard next --demo" : "upshot dashboard next"
	});
}
// client/frame/links.ts
var PHONE = "(max-width: 700px), (pointer: coarse) and (max-height: 520px)";
var PARENTS = {
	"/needs-you": null,
	"/question": "/needs-you",
	"/replies": "/needs-you",
	"/running": null,
	"/timeline": null,
	"/plans": null,
	"/plan": "/plans",
	"/slice": "/plans",
	"/list": "/plans",
	"/board": "/plans",
	"/graph": "/plans",
	"/quota": null,
	"/insights": "/plans",
	"/settings": "/plans"
};
function linkTo(path, params = {}) {
	const set = Object.entries(params).flatMap(([name, value]) => value === null ? [] : [[name, value]]);
	return set.length === 0 ? path : `${path}?${new URLSearchParams(set).toString()}`;
}
function useParameters() {
	const [search] = useSearchParams();
	return {
		project: search.get("project"),
		plan: search.get("plan"),
		worktree: search.get("worktree"),
		slice: search.get("slice"),
		question: search.get("question"),
		comment: search.get("comment")
	};
}
function usePath() {
	const { pathname } = useLocation();
	return isPath(pathname) ? pathname : null;
}
function isPath(text) {
	return Object.hasOwn(PARENTS, text);
}
function useIsPhone() {
	return import_react.useSyncExternalStore(watchWidth, () => matchMedia(PHONE).matches);
}
function watchWidth(changed) {
	const query = matchMedia(PHONE);
	query.addEventListener("change", changed);
	return () => {
		query.removeEventListener("change", changed);
	};
}
function useGoBack() {
	const { key } = useLocation();
	const { project } = useParameters();
	const path = usePath();
	const navigate = useNavigate();
	return () => {
		if (key === FIRST) navigate(linkTo((path === null ? null : PARENTS[path]) ?? "/plans", { project }), { replace: true });
		else navigate(-1);
	};
}
var FIRST = "default";
function useSheet(name) {
	const location = useLocation();
	const navigate = useNavigate();
	const [search] = useSearchParams();
	const closing = import_react.useRef(false);
	import_react.useEffect(() => {
		closing.current = false;
	}, [location.key]);
	const withSheet = (value) => {
		const next = new URLSearchParams(search);
		if (value === null) next.delete(SHEET$1);
		else next.set(SHEET$1, value);
		return `${location.pathname}?${next.toString()}`.replace(/\?$/, "");
	};
	return {
		isOpen: search.get(SHEET$1) === name,
		link: withSheet(name),
		state: OPENED_HERE,
		close: () => {
			if (closing.current) return;
			closing.current = true;
			if (wasOpenedHere(location.state)) navigate(-1);
			else navigate(withSheet(null), { replace: true });
		}
	};
}
var SHEET$1 = "sheet";
var OPENED_HERE = { openedSheet: true };
function wasOpenedHere(state) {
	return typeof state === "object" && state !== null && "openedSheet" in state;
}
// client/frame/connection.tsx
var NAMES = {
	live: { name: "Live" },
	demo: { name: "Demo" },
	updated: {
		name: "Updated",
		more: "reload the page"
	},
	connecting: { name: "Connecting" },
	reconnecting: { name: "Reconnecting" },
	unreachable: {
		name: "Offline",
		wide: "Paused",
		more: "no answer"
	},
	"different-server": { name: "Different server" },
	"sign-in-needed": { name: "Signed out" },
	"signed-out": { name: "Signed out" }
};
function isTrouble(connection) {
	return connection === "unreachable" || connection === "updated";
}
var bar = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border px-2.25 text-xs compact:px-1.5";
var calm = "border-transparent text-sub hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
var amber = "border-amber/40 bg-amber/12 text-amber";
function ConnectionButton() {
	const connection = useConnection();
	const { name, wide = name, more } = NAMES[connection];
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(Dot, { connection }),
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: "Connection:"
			}),
			" ",
			wide,
			more === void 0 ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only 2xl:not-sr-only",
				children: ["· ", more]
			})
		] }),
		buttonClass: `${bar} ${isTrouble(connection) ? `${amber} hover:bg-amber/20` : calm}`,
		label: "Connection",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Connection"
		}), import_jsx_runtime.jsx(ConnectionText, {})]
	});
}
function ConnectionLink() {
	const connection = useConnection();
	const { link, state } = useSheet(SHEET);
	return import_jsx_runtime.jsx(Link, {
		className: "inline-flex min-h-11 flex-none items-center",
		state,
		to: link,
		children: import_jsx_runtime.jsxs("span", {
			className: `inline-flex min-h-8 items-center gap-1.75 whitespace-nowrap rounded-full border px-3 text-compact font-semibold ${isTrouble(connection) ? amber : "border-edge bg-surface text-sub"}`,
			children: [
				import_jsx_runtime.jsx(Dot, { connection }),
				import_jsx_runtime.jsx("span", {
					className: "sr-only",
					children: "Connection:"
				}),
				" ",
				NAMES[connection].name
			]
		})
	});
}
function Dot({ connection }) {
	if (isTrouble(connection)) return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "size-1.75 flex-none rounded-xs bg-amber"
	});
	return import_jsx_runtime.jsx(LiveDot, { isLive: connection === "live" || connection === "demo" });
}
var SHEET = "connection";
function ConnectionBanner() {
	const connection = useConnection();
	const server = useServerName();
	const from = useDataFrom();
	const { link, state } = useSheet(SHEET);
	if (!isTrouble(connection)) return null;
	return import_jsx_runtime.jsxs(Link, {
		className: "flex min-h-11 items-center gap-2.5 border-b border-amber/40 bg-amber/12 px-4 py-2 text-sm",
		state,
		to: link,
		children: [
			import_jsx_runtime.jsx(Icon, {
				className: "size-5 text-amber",
				name: connection === "updated" ? "retry" : "offline"
			}),
			import_jsx_runtime.jsx("span", {
				className: "min-w-0 flex-1",
				children: connection === "updated" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Upshot was updated."
				}), " Reload this page to use it."] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("b", {
					className: "text-amber",
					children: [
						"Can't reach ",
						server,
						"."
					]
				}), from === null ? null : ` Showing what it sent at ${from}.`] })
			}),
			import_jsx_runtime.jsx("span", {
				className: "rounded-lg border border-amber/40 px-2.5 py-1.5 font-semibold text-amber",
				children: "Details"
			})
		]
	});
}
function ConnectionStatus() {
	const connection = useConnection();
	const server = useServerName();
	const [hadTrouble, setHadTrouble] = import_react.useState(false);
	if (connection === "unreachable" && !hadTrouble) setHadTrouble(true);
	let text = "";
	if (connection === "unreachable") text = `Can't reach ${server}. The page shows the last data.`;
	else if (connection === "updated") text = "Upshot was updated. Reload this page to use it.";
	else if (hadTrouble && (connection === "live" || connection === "demo")) text = "Connected again.";
	return import_jsx_runtime.jsx("p", {
		className: "sr-only",
		role: "status",
		children: text
	});
}
function ConnectionSheet() {
	const { isOpen, close } = useSheet(SHEET);
	return isOpen ? import_jsx_runtime.jsx(Sheet, {
		title: "Connection",
		onClose: close,
		children: import_jsx_runtime.jsx(ConnectionText, {})
	}) : null;
}
function ConnectionText() {
	const connection = useConnection();
	const [isLeaving, setLeaving] = import_react.useState(false);
	const leave = () => {
		setLeaving(true);
		endSignIn();
	};
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col items-start gap-2.5 text-sub phone:text-[0.9375rem]",
		children: [
			import_jsx_runtime.jsx(State, { connection }),
			import_jsx_runtime.jsx(BuildLine, {}),
			import_jsx_runtime.jsx(Button, {
				className: "phone:w-full",
				pending: isLeaving,
				onClick: leave,
				children: "Sign out"
			})
		]
	});
}
function State({ connection }) {
	const from = useDataFrom();
	const server = useServerName();
	switch (connection) {
		case "demo": return import_jsx_runtime.jsx("p", { children: "These projects are invented, and their clock stands still. Your own projects are not in here." });
		case "live": return import_jsx_runtime.jsxs("p", { children: ["Updates arrive as they happen.", from === null ? null : ` Last contact at ${from}.`] });
		case "updated": return import_jsx_runtime.jsx(Updated, {});
		case "unreachable": return import_jsx_runtime.jsx(Unreachable, {});
		case "connecting":
		case "reconnecting":
		case "different-server":
		case "sign-in-needed":
		case "signed-out": return import_jsx_runtime.jsxs("p", { children: [
			"Connecting to ",
			server,
			".",
			from === null ? null : ` Everything shown is from ${from}.`
		] });
	}
}
function Unreachable() {
	const server = useServerName();
	const refusal = useRefusal();
	const contact = useLastContact();
	const now = useNow();
	const [attempt, setAttempt] = import_react.useState("none");
	const retry = async () => {
		setAttempt("pending");
		await tryAgain();
		setAttempt("failed");
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx(Notice, {
			icon: "offline",
			title: `Can't reach ${server}`,
			children: refusal ?? (contact === null ? "It did not answer yet." : `Last contact at ${clockTime(contact, now)}, ${shortDuration(now - contact)} ago. Everything shown is from then.`)
		}),
		PAGE.isPhoneListener ? import_jsx_runtime.jsx("p", { children: "Your PC may be asleep, switched off, or off the private network. Nothing is lost: replies and comments you already sent are saved on the PC." }) : import_jsx_runtime.jsxs("p", { children: [
			"It may have stopped. Run ",
			import_jsx_runtime.jsx(OpenCommand, {}),
			" on this PC to start it again. Nothing is lost: replies and comments you already sent are saved."
		] }),
		import_jsx_runtime.jsxs("p", { children: [
			"Until it is back you can read, but you can't send. A draft stays ",
			PAGE.isPhoneListener ? "on this phone" : "in this browser",
			"."
		] }),
		import_jsx_runtime.jsxs(Button, {
			className: "phone:w-full",
			pending: attempt === "pending",
			onClick: () => {
				retry();
			},
			children: [import_jsx_runtime.jsx(Icon, { name: "retry" }), "Try again"]
		}),
		import_jsx_runtime.jsx("p", {
			className: "text-amber empty:hidden",
			role: "status",
			children: attempt === "failed" ? "Tried again just now. Still no answer." : null
		})
	] });
}
function Updated() {
	const [isLoading, setLoading] = import_react.useState(false);
	const reload = () => {
		setLoading(true);
		loadNewVersion();
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Notice, {
		icon: "retry",
		title: "Upshot was updated",
		children: "This page is from another version than its server. Reload it to use the server's version. Drafts stay."
	}), import_jsx_runtime.jsx(Button, {
		className: "phone:w-full",
		pending: isLoading,
		tone: "primary",
		onClick: reload,
		children: "Reload the page"
	})] });
}
function BuildLine() {
	const server = useServer();
	return server === null ? null : import_jsx_runtime.jsx("p", {
		className: "text-dim",
		children: `Version ${server.data.version}, build ${server.data.build}`
	});
}
function useServerName() {
	return PAGE.isPhoneListener ? "your PC" : "the dashboard's server";
}
function useDataFrom() {
	const contact = useLastContact();
	const now = useNow();
	return contact === null ? null : clockTime(contact, now);
}
// client/frame/project-filter.tsx
function ProjectFilter({ path, countOf }) {
	const overview = useOverview();
	const { project } = useParameters();
	if (overview === null || overview.data.projects.length === 0) return null;
	const chips = [{
		id: null,
		name: "All"
	}, ...overview.data.projects];
	return import_jsx_runtime.jsx("nav", {
		"aria-label": "Project",
		className: "-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]",
		children: chips.map(({ id, name }) => {
			const count = countOf(id);
			return import_jsx_runtime.jsx(Link, {
				"aria-current": id === project ? "true" : void 0,
				className: "group inline-flex min-h-11 flex-none items-center",
				to: linkTo(path, { project: id }),
				children: import_jsx_runtime.jsxs("span", {
					className: "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub group-aria-current:border-edge-strong group-aria-current:bg-elev group-aria-current:text-ink",
					children: [import_jsx_runtime.jsx("span", {
						className: "max-w-44 truncate",
						children: name
					}), count === 0 ? null : import_jsx_runtime.jsx("b", {
						className: "font-mono text-xs font-semibold text-dim group-aria-current:text-amber",
						children: count
					})]
				})
			}, id);
		})
	});
}
// client/frame/screen.tsx
function Screen({ title, place = null, actions = null, top = null, bottom = null, children }) {
	const isPhone = useIsPhone();
	import_react.useEffect(() => {
		document.title = `${title} · Upshot`;
	}, [title]);
	if (!isPhone) return import_jsx_runtime.jsxs("main", {
		className: "flex flex-1 flex-col gap-3 px-3.5 pt-3 pb-7",
		children: [
			import_jsx_runtime.jsx("h1", {
				className: "sr-only",
				tabIndex: -1,
				children: title
			}),
			top,
			import_jsx_runtime.jsx("div", {
				className: "flex-1",
				children
			}),
			bottom
		]
	});
	return import_jsx_runtime.jsxs("main", {
		className: "flex flex-1 flex-col",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "sticky top-0 z-10 bg-bg pt-[env(safe-area-inset-top)]",
				children: [
					import_jsx_runtime.jsx(ConnectionBanner, {}),
					import_jsx_runtime.jsx(PhoneTitle, {
						actions,
						place,
						title
					}),
					top === null ? null : import_jsx_runtime.jsx("div", {
						className: "px-4 pb-2",
						children: top
					})
				]
			}),
			import_jsx_runtime.jsx("div", {
				className: "flex-1 px-4 pt-1.5 pb-7",
				children
			}),
			bottom === null ? null : import_jsx_runtime.jsx("div", {
				className: "sticky bottom-0 z-10 border-t border-edge bg-surface px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]",
				children: bottom
			})
		]
	});
}
function PhoneTitle({ title, place, actions }) {
	const path = usePath();
	const goBack = useGoBack();
	if (path !== null && PARENTS[path] === null) return import_jsx_runtime.jsxs("header", {
		className: "flex items-center gap-2.5 px-4 pt-2.5 pb-1.5",
		children: [import_jsx_runtime.jsx("h1", {
			className: "min-w-0 flex-1 text-[1.75rem]/[1.15] font-bold tracking-tight outline-none max-[372px]:text-2xl",
			tabIndex: -1,
			children: title
		}), import_jsx_runtime.jsx(ConnectionLink, {})]
	});
	return import_jsx_runtime.jsxs("header", {
		className: "flex min-h-13 items-center gap-0.5 border-b border-edge px-1.5 py-1",
		children: [
			import_jsx_runtime.jsx(IconButton, {
				icon: "back",
				label: "Back",
				onClick: goBack
			}),
			import_jsx_runtime.jsxs("div", {
				className: "min-w-0 flex-1 px-1",
				children: [import_jsx_runtime.jsx("h1", {
					className: "truncate text-base font-semibold outline-none",
					tabIndex: -1,
					children: title
				}), place === null ? null : import_jsx_runtime.jsx("p", {
					className: "truncate text-xs text-dim",
					children: place
				})]
			}),
			actions
		]
	});
}
// client/insights/index.tsx
function InsightsScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Insights",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "insights",
			title: "Insights are not here yet",
			children: "You will see here how well each model did its work."
		})
	});
}
// client/needs-you/parts.tsx
var HERE = PAGE.isPhoneListener ? {
	server: "your PC",
	place: "on this phone"
} : {
	server: "the dashboard's server",
	place: "in this browser"
};
function agentName(provider) {
	return provider === "other" ? "The agent" : providerName(provider);
}
function placeOf$2({ projectId, plan, sliceRef }, projects) {
	const project = projects.find(({ id }) => id === projectId);
	const section = project?.state === "available" ? project : null;
	const slice = section?.slices.find(({ ref }) => ref === sliceRef) ?? null;
	return {
		project: project?.name ?? "A project",
		plan: section?.planVersions.find((version) => version.plan === plan)?.title ?? plan,
		slice,
		sliceId: slice?.id ?? sliceRef?.split("/")[1] ?? null,
		section
	};
}
function Where({ place: { project, plan, sliceId } }) {
	return import_jsx_runtime.jsxs("span", {
		className: "flex min-w-0 flex-1 items-baseline",
		children: [import_jsx_runtime.jsxs("span", {
			className: "truncate",
			children: [project, plan === null ? null : ` · ${plan}`]
		}), import_jsx_runtime.jsx("span", {
			className: "flex-none whitespace-pre",
			children: sliceId === null ? null : ` #${sliceId}`
		})]
	});
}
function questionLink({ id, projectId }) {
	return linkTo("/question", {
		project: projectId,
		question: id
	});
}
function commentLink({ id, target }) {
	if (target.kind !== "paragraph") return linkTo("/plans");
	const { projectId, plan, source } = target;
	return linkTo("/plan", {
		project: projectId,
		plan,
		worktree: source.kind === "worktree" ? source.id : null,
		comment: id
	});
}
function replyText({ body, optionLabel }) {
	if (body.option === null) return {
		title: body.note ?? "",
		note: null
	};
	return {
		title: optionLabel ?? "An option of the question as it was then",
		note: body.note
	};
}
function Tag({ tone, children }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-block rounded-md border px-1.5 py-0.5 font-mono text-2xs font-semibold tracking-wider whitespace-nowrap uppercase ${tone === "mint" ? "border-mint/45 bg-mint/8 text-mint" : "border-rose/45 bg-rose/8 text-rose"}`,
		children
	});
}
function TextLink({ to, children }) {
	return import_jsx_runtime.jsx(Link, {
		className: "inline-flex items-center gap-0.5 font-semibold text-mint hover:underline phone:min-h-11 phone:text-sm",
		to,
		children
	});
}
function useFocusKept(target, shown) {
	const last = import_react.useRef(shown);
	import_react.useEffect(() => {
		if (last.current === shown) return;
		last.current = shown;
		if (document.activeElement === document.body) target.current?.focus();
	}, [shown, target]);
}
// client/needs-you/confirm.tsx
var post = (name, schema, body) => ask("POST", `/api/inbox/${name}`, schema, body);
function isLost(error) {
	return !(error instanceof ConnectionProblem && error.reason === "refused");
}
function reasonOf(error) {
	return error instanceof ConnectionProblem && !isLost(error) ? error.message : `No answer from ${HERE.server}, so this may not be saved. You can do it again.`;
}
function Confirm({ title, children, action, keep, run, onClose }) {
	const isConnected = useIsConnected();
	const isRunning = import_react.useRef(false);
	const [save, setSave] = import_react.useState({ state: "idle" });
	const confirm = async () => {
		if (isRunning.current) return;
		isRunning.current = true;
		setSave({ state: "saving" });
		try {
			await run();
			onClose();
		} catch (error) {
			setSave({
				state: "failed",
				reason: reasonOf(error)
			});
		}
		isRunning.current = false;
	};
	return import_jsx_runtime.jsxs(Dialog, {
		footer: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
			onClick: onClose,
			children: keep
		}), import_jsx_runtime.jsx(Button, {
			disabled: !isConnected,
			pending: save.state === "saving",
			tone: "danger",
			onClick: () => {
				confirm();
			},
			children: action
		})] }),
		title,
		onClose,
		children: [import_jsx_runtime.jsx("p", {
			className: "text-sub phone:text-[0.9375rem]",
			children
		}), isConnected ? import_jsx_runtime.jsx(SaveStatus, { save }) : import_jsx_runtime.jsxs("p", {
			className: "mt-2 text-amber",
			children: [
				"This needs ",
				HERE.server,
				", which does not answer now."
			]
		})]
	});
}
function ConfirmDismiss({ question, hasWaitingReply, onClose }) {
	return import_jsx_runtime.jsx(Confirm, {
		action: "Dismiss",
		keep: "Keep it",
		title: "Dismiss this question?",
		run: () => post("dismiss", object({}), dismissRequestSchema.parse({ questionId: question.id })),
		onClose,
		children: `It goes away on every device. ${agentName(question.provider)} gets no answer, and sees that you dismissed the question when it next looks.${hasWaitingReply ? " Your waiting reply is not used." : ""}`
	});
}
function ConfirmClose({ reply, onClose }) {
	return import_jsx_runtime.jsx(Confirm, {
		action: "Close it",
		keep: "Keep waiting",
		title: "Close this without a result?",
		run: () => post("close", object({}), closeRequestSchema.parse({ id: reply.id })),
		onClose,
		children: `${agentName(reply.pickedUpBy ?? "other")} took it and never said what it did. It may still have used it. If it reports a result later, it sees that you closed this.`
	});
}
// client/needs-you/drafts.ts
var PREFIX = "upshot.reply-draft.";
var draftSchema = object({
	id: uuid(),
	revision: int().positive(),
	version: int().positive().nullable(),
	option: string().nullable(),
	note: string(),
	sent: array(replyBodySchema)
});
function readDraft(text) {
	try {
		const value = JSON.parse(text ?? "null");
		return draftSchema.safeParse(value).data ?? null;
	} catch {
		return null;
	}
}
function bodyOf({ option, note }) {
	const text = note.replace(/[^\P{Cc}\t\n\r]/gu, "").trim();
	return {
		option,
		note: text === "" ? null : text
	};
}
function isSame(a, b) {
	return a.option === b.option && a.note === b.note;
}
function draftOf({ id, version, body }, { revision }) {
	return {
		id,
		version,
		revision,
		option: body.option,
		note: body.note ?? "",
		sent: []
	};
}
function nextDraft(question, form, changes, newId) {
	const { draft, isOlder } = form;
	if (draft !== null && !isOlder) return {
		...draft,
		...changes
	};
	return {
		id: newId,
		version: null,
		revision: question.revision,
		option: null,
		note: draft?.note ?? "",
		sent: [],
		...changes
	};
}
var listeners = new Set();
function watch(changed) {
	listeners.add(changed);
	addEventListener("storage", changed);
	return () => {
		listeners.delete(changed);
		removeEventListener("storage", changed);
	};
}
function save(questionId, draft) {
	let isSaved = true;
	try {
		if (draft === null) localStorage.removeItem(PREFIX + questionId);
		else localStorage.setItem(PREFIX + questionId, JSON.stringify(draft));
	} catch {
		isSaved = false;
	}
	for (const changed of listeners) changed();
	return isSaved;
}
function useDraft(questionId) {
	const text = import_react.useSyncExternalStore(watch, () => localStorage.getItem(PREFIX + questionId));
	const stored = import_react.useMemo(() => readDraft(text), [text]);
	const [unsaved, setUnsaved] = import_react.useState(null);
	return {
		draft: unsaved ?? stored,
		keep: (draft) => {
			setUnsaved(save(questionId, draft) ? null : draft);
		},
		isOnlyHere: unsaved !== null
	};
}
function tidyDrafts(isNeeded) {
	for (const name of Object.keys(localStorage)) {
		if (!name.startsWith(PREFIX)) continue;
		const questionId = name.slice(19);
		const draft = readDraft(localStorage.getItem(name));
		if (draft === null || !isNeeded(draft, questionId)) save(questionId, null);
	}
}
// client/needs-you/send.ts
async function sendDraft(post, questionId, draft) {
	const { id, revision, sent } = draft;
	const body = bodyOf(draft);
	let { version } = draft;
	if (version === null) {
		const saved = await post("send", replySchema, {
			id,
			target: {
				kind: "question",
				questionId,
				revision
			},
			body
		});
		if (isSame(saved.body, body)) return;
		if (!sent.some((one) => isSame(one, saved.body))) throw new ConnectionProblem("refused", "edited", "This was edited somewhere else. Your text was not sent.");
		version = saved.version;
	}
	await post("edit", replySchema, {
		id,
		version,
		body
	});
}
// client/needs-you/situation.ts
function situationOf(question, replies, saved) {
	const own = replies.filter(({ target }) => target.kind === "question" && target.questionId === question.id);
	const reply = own.findLast(({ state }) => state !== "outdated") ?? null;
	const all = {
		reply,
		earlier: own.findLast(({ state }) => state === "outdated") ?? null
	};
	const draft = saved === null || isDelivered(saved, own) ? null : saved;
	const isEmpty = draft === null || [{
		option: null,
		note: null
	}, reply?.body].some((body) => body !== void 0 && isSame(bodyOf(draft), body));
	const kept = (because) => draft === null || isEmpty ? {
		...all,
		show: reply === null ? "closed" : "reply"
	} : {
		...all,
		show: "kept",
		draft,
		because
	};
	if (question.state === "open" && question.answerIn === "chat") return {
		...all,
		show: "chat"
	};
	if (reply === null) {
		if (question.state !== "open") return kept("closed");
		const isOlder = draft !== null && draft.revision !== question.revision;
		return {
			...all,
			show: "form",
			draft: isOlder ? {
				...draft,
				option: null
			} : draft,
			isEdit: false,
			isOlder
		};
	}
	if (draft === null) return {
		...all,
		show: "reply"
	};
	if (reply.state !== "waiting") return kept("picked-up");
	if (reply.id !== draft.id) return kept("replied");
	const version = isSent(draft, reply) ? reply.version : draft.version;
	if (version === null || version < reply.version) return kept("edited");
	return {
		...all,
		show: "form",
		draft: {
			...draft,
			version
		},
		isEdit: true,
		isOlder: false
	};
}
function isSent({ sent }, { body }) {
	return sent.some((one) => isSame(one, body));
}
function isDelivered(draft, replies) {
	return replies.some((reply) => reply.id === draft.id && isSame(reply.body, bodyOf(draft)) && isSent(draft, reply));
}
function isDraftNeeded(draft, questionId, { questions, replies }) {
	return questions.some(({ id }) => id === questionId) && !isDelivered(draft, replies);
}
function changedAt({ outdatedAt, doneAt, pickedUpAt, sentAt }) {
	return outdatedAt ?? doneAt ?? pickedUpAt ?? sentAt;
}
function repliesIn({ questions, replies }, projectId) {
	return replies.flatMap((reply) => {
		const { target } = reply;
		if (target.kind === "paragraph") return projectId === null || target.projectId === projectId ? [{
			reply,
			question: null
		}] : [];
		const question = questions.find(({ id }) => id === target.questionId);
		if (question === void 0 || question.state === "dismissed") return [];
		return projectId === null || question.projectId === projectId ? [{
			reply,
			question
		}] : [];
	}).sort((a, b) => Date.parse(changedAt(b.reply)) - Date.parse(changedAt(a.reply)));
}
function asksAgain({ reply, question }) {
	return reply.state === "outdated" && question?.state === "open";
}
// client/needs-you/answer.ts
function useAnswer(question, replies) {
	const { draft: saved, keep, isOnlyHere } = useDraft(question.id);
	const isConnected = useIsConnected();
	const isSending = import_react.useRef(false);
	const [attempt, setAttempt] = import_react.useState(null);
	const situation = situationOf(question, replies, saved);
	const draft = situation.show === "form" ? situation.draft : null;
	const send = async () => {
		if (situation.show !== "form" || !isConnected || isSending.current || !canSend(question, draft)) return;
		isSending.current = true;
		const words = nextDraft(question, situation, {}, crypto.randomUUID());
		const body = bodyOf(words);
		const sent = {
			...words,
			sent: [...words.sent.filter((one) => !isSame(one, body)), body]
		};
		keep(sent);
		const tell = (save) => {
			setAttempt({
				of: nameOf$1(sent),
				save
			});
		};
		tell({ state: "saving" });
		try {
			await sendDraft(post, question.id, words);
			tell({ state: "saved" });
		} catch (error) {
			tell({
				state: "failed",
				reason: isLost(error) ? "No answer came, so this may not be saved. Your text is still here. Send it again: it is saved only once." : reasonOf(error)
			});
		}
		isSending.current = false;
	};
	return {
		situation,
		save: attempt !== null && draft !== null && attempt.of === nameOf$1(draft) ? attempt.save : { state: "idle" },
		isOnlyHere,
		change: (changes) => {
			if (situation.show === "form") keep(nextDraft(question, situation, changes, crypto.randomUUID()));
		},
		edit: (reply, words) => {
			const fresh = draftOf(reply, question);
			keep(words === void 0 ? fresh : {
				...fresh,
				option: words.revision === question.revision ? words.option : null,
				note: words.note
			});
		},
		discard: () => {
			keep(null);
		},
		send
	};
}
function canSend({ options, allowText }, draft) {
	if (draft === null) return false;
	const { option, note } = bodyOf(draft);
	if (note !== null && !allowText) return false;
	return option === null ? note !== null : options.some(({ id }) => id === option);
}
function nameOf$1(draft) {
	return JSON.stringify([draft.id, bodyOf(draft)]);
}
function useTidyDrafts(inbox) {
	const isConnected = useIsConnected();
	import_react.useEffect(() => {
		if (isConnected && inbox !== null) tidyDrafts((draft, questionId) => isDraftNeeded(draft, questionId, inbox));
	}, [inbox, isConnected]);
}
// shared/attention.ts
function needsYou(inbox, projects, projectId = null) {
	const wanted = (id) => projectId === null || id === projectId;
	const replied = new Set(inbox.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
	const open = inbox.questions.filter((question) => question.state === "open" && wanted(question.projectId));
	const questions = open.filter(({ answerIn, id }) => answerIn === "dashboard" && !replied.has(id));
	const read = new Set(inbox.readPlans.map(planKey));
	const plans = projects.flatMap((project) => project.state === "available" && wanted(project.id) ? project.planVersions.filter(({ state }) => state === "proposed").map((version) => ({
		...version,
		projectId: project.id
	})) : []).filter((version) => !read.has(planKey(version)));
	return {
		questions,
		plans,
		chat: open.filter(({ answerIn }) => answerIn === "chat"),
		count: questions.length + plans.length
	};
}
function planKey({ projectId, plan, hash }) {
	return JSON.stringify([
		projectId,
		plan,
		hash
	]);
}
// client/needs-you/outcome.tsx
function deliveryText({ provider }, presence) {
	const agent = agentName(provider);
	switch (presence) {
		case "running": return `${agent} reads your answer at its next checkpoint. You can change it until then.`;
		case "idle": return `${agent}'s session is idle. It reads your answer when the session next runs. Starting it stays in chat on your PC.`;
		case "unknown": return `${agent} reads your answer at its next checkpoint, or when its session next runs. You can change it until then.`;
	}
}
function Delivery({ question, presence }) {
	const isIdle = presence === "idle";
	return import_jsx_runtime.jsxs("p", {
		className: `flex min-w-50 flex-1 items-start gap-2 text-xs phone:text-sm ${isIdle ? "text-amber" : "text-sub"}`,
		children: [isIdle ? import_jsx_runtime.jsx(Icon, { name: "clock" }) : null, import_jsx_runtime.jsx("span", { children: deliveryText(question, presence) })]
	});
}
function unusedText({ outdatedBecause }, provider) {
	const agent = agentName(provider);
	switch (outdatedBecause) {
		case "question-changed": return `${agent} changed the question after your reply, so it was not used.`;
		case "answered-in-chat": return "The question was answered in chat, so your reply was not used.";
		case "withdrawn": return `${agent} withdrew the question before it read your reply.`;
		case "dismissed": return "The question was dismissed, so your reply was not used.";
		case "paragraph-changed": return "The paragraph changed before an agent read your comment.";
		case "version-gone": return "That version of the plan is gone, and no agent read your comment.";
		case void 0: return "What it was about changed, so it was not used.";
	}
}
var box = "rounded-xl border px-3.5 py-3 phone:rounded-2xl";
function SentReply({ reply }) {
	const now = useNow();
	const { title, note } = replyText(reply);
	const { from, sentAt } = reply;
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Your reply",
		className: `${box} max-w-130 self-start rounded-br-sm border-edge-strong bg-elev phone:w-full phone:max-w-none`,
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "text-xs text-sub phone:text-compact",
				children: [
					"Your reply · ",
					clockTime(Date.parse(sentAt), now),
					from.kind === "device" ? ` · ${from.name}` : null
				]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1 text-sm font-semibold whitespace-pre-wrap phone:text-base",
				children: title
			}),
			note === null ? null : import_jsx_runtime.jsx("p", {
				className: "mt-0.5 whitespace-pre-wrap text-sub phone:text-[0.9375rem]",
				children: note
			})
		]
	});
}
var STEPS = [
	["Saved", "sentAt"],
	["Picked up", "pickedUpAt"],
	["Done", "doneAt"]
];
var reached = "border-mint bg-mint";
function Track({ question, reply, presence }) {
	const now = useNow();
	const isStuck = hasNoResult(reply, now);
	const { head, text } = trackWords(question, reply, presence, now);
	const current = {
		waiting: 1,
		"picked-up": 2,
		done: 3,
		outdated: 1
	}[reply.state];
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "What became of it",
		className: `${box} max-w-130 border-edge bg-bg phone:max-w-none phone:bg-surface`,
		children: [
			import_jsx_runtime.jsx("ol", {
				className: "mb-3 grid grid-cols-3",
				children: STEPS.map(([name, field], index) => {
					const time = reply[field];
					const look = index < current ? reached : index > current ? "border-edge-strong bg-bg" : reply.state === "waiting" ? "border-amber hatched" : "border-mint bg-conic from-mint from-50% to-transparent to-0%";
					return import_jsx_runtime.jsxs("li", {
						className: `relative flex flex-col items-center gap-1 text-xs font-semibold phone:text-compact ${index < current ? "text-ink" : index === current ? "text-sub" : "text-dim"}`,
						children: [
							index === 0 ? null : import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: `absolute top-2 right-1/2 h-0.5 w-full ${index <= current ? "bg-mint" : "bg-edge-strong"}`
							}),
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "relative z-1 grid size-4.5 place-items-center rounded-full bg-bg",
								children: import_jsx_runtime.jsx("span", {
									className: `grid size-4.5 place-items-center rounded-full border-2 ${look}`,
									children: index < current ? import_jsx_runtime.jsx("span", { className: "h-1 w-2 -translate-y-px -rotate-45 border-b-2 border-l-2 border-on-fill" }) : null
								})
							}),
							name,
							import_jsx_runtime.jsx("span", {
								className: "min-h-4 font-mono text-2xs font-medium text-dim phone:text-xs",
								children: time === null ? import_jsx_runtime.jsx("span", {
									className: "sr-only",
									children: "not yet"
								}) : clockTime(Date.parse(time), now)
							})
						]
					}, name);
				})
			}),
			import_jsx_runtime.jsx("h3", {
				className: "text-sm font-semibold phone:text-base",
				children: head
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-0.5 text-sub phone:text-[0.9375rem]",
				children: text
			}),
			isStuck ? import_jsx_runtime.jsx(CloseButton, { reply }) : null
		]
	});
}
function trackWords(question, reply, presence, now) {
	const agent = agentName(reply.pickedUpBy ?? question.provider);
	const ago = (time) => time === null ? "some time" : shortDuration(now - Date.parse(time));
	switch (reply.state) {
		case "waiting": return {
			head: presence === "idle" ? "Saved. The agent is idle" : `Waiting for ${agent === "The agent" ? "the agent" : agent} to read it`,
			text: deliveryText(question, presence)
		};
		case "picked-up": return hasNoResult(reply, now) ? {
			head: "Picked up, no result",
			text: `${agent} read this ${ago(reply.pickedUpAt)} ago and has not said what it did. Ask in chat, or close it.`
		} : {
			head: `${agent} picked it up`,
			text: `Read ${ago(reply.pickedUpAt)} ago. To change course now, tell the agent in chat.`
		};
		case "done": return reply.result === "Closed by you" ? {
			head: CLOSED_BY_PERSON,
			text: `${agent} read it and never said what it did.`
		} : {
			head: "Done",
			text: `Finished ${ago(reply.doneAt)} ago. Nothing more is needed from you here.`
		};
		case "outdated": return {
			head: "Not used",
			text: unusedText(reply, question.provider)
		};
	}
}
function CloseButton({ reply }) {
	const [isAsking, setAsking] = import_react.useState(false);
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
		className: "mt-2.5",
		disabled: !isConnected,
		onClick: () => {
			setAsking(true);
		},
		children: "Close without a result"
	}), isAsking ? import_jsx_runtime.jsx(ConfirmClose, {
		reply,
		onClose: () => {
			setAsking(false);
		}
	}) : null] });
}
function Result({ question, reply }) {
	const now = useNow();
	if (reply.state !== "done" || reply.result === null || reply.result === "Closed by you") return null;
	const provider = reply.pickedUpBy ?? question.provider;
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "What the agent did",
		className: `${box} ml-4 max-w-126 border-edge bg-bg phone:max-w-none`,
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-1.5 text-xs text-sub phone:text-compact",
			children: [
				import_jsx_runtime.jsx(ProviderMark, { provider }),
				import_jsx_runtime.jsx("b", {
					className: "font-semibold text-ink",
					children: agentName(provider)
				}),
				reply.doneAt === null ? null : ` · ${clockTime(Date.parse(reply.doneAt), now)}`
			]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 whitespace-pre-wrap phone:text-[0.9375rem]",
			children: reply.result
		})]
	});
}
function KeptText({ question, draft, because, reply, onUse, onDiscard }) {
	const [copied, setCopied] = import_react.useState("no");
	const { note } = bodyOf(draft);
	const label = draft.revision === question.revision ? question.options.find(({ id }) => id === draft.option)?.label : void 0;
	const text = [draft.option === null ? null : label ?? "An option of the question as it was then", note].filter((part) => part !== null).join("\n\n");
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text);
			setCopied("yes");
		} catch {
			setCopied("failed");
		}
	};
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": "kept",
		className: `${box} border-amber/40 bg-amber/8`,
		children: [
			import_jsx_runtime.jsxs("h3", {
				className: "flex items-center gap-2 font-semibold text-amber phone:text-base",
				id: "kept",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), keptTitle(question, because, reply)]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1",
				children: because === "picked-up" || because === "closed" ? "What you wrote was not sent. Copy it if you still need it, for example for the chat." : "What you wrote was not sent. It can take the place of the reply below until an agent reads that."
			}),
			import_jsx_runtime.jsx("blockquote", {
				className: "mt-2 max-h-60 overflow-y-auto rounded-lg border border-edge bg-bg px-3 py-2 whitespace-pre-wrap select-text",
				tabIndex: 0,
				children: text
			}),
			import_jsx_runtime.jsxs("div", {
				className: "mt-2.5 flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx(Button, {
						onClick: () => {
							copy();
						},
						children: "Copy text"
					}),
					onUse === null ? null : import_jsx_runtime.jsx(Button, {
						onClick: onUse,
						children: "Use it instead"
					}),
					import_jsx_runtime.jsx(Button, {
						tone: "danger",
						onClick: onDiscard,
						children: "Delete it"
					}),
					import_jsx_runtime.jsx("span", {
						className: "text-sub",
						role: "status",
						children: copied === "yes" ? "Copied." : copied === "failed" ? "The browser did not allow that. Select the text to copy it." : null
					})
				]
			})
		]
	});
}
function keptTitle(question, because, reply) {
	switch (because) {
		case "picked-up": return `${agentName(reply?.pickedUpBy ?? question.provider)} already picked this up`;
		case "edited": return `This reply was changed ${fromWhere(reply)}`;
		case "replied": return `A reply was already sent ${fromWhere(reply)}`;
		case "closed": return closedTitle(question);
	}
}
function fromWhere(reply) {
	return reply?.from.kind === "device" ? `from ${reply.from.name}` : "on your PC";
}
function closedTitle({ state, provider }) {
	return state === "dismissed" ? "This question was dismissed" : state === "withdrawn" ? `${agentName(provider)} withdrew this question` : "This question was answered";
}
function AwayNote({ isOnlyHere }) {
	return import_jsx_runtime.jsxs("p", {
		className: "flex items-start gap-2 text-xs text-amber phone:text-compact",
		children: [import_jsx_runtime.jsx(Icon, { name: "offline" }), import_jsx_runtime.jsx("span", { children: `Can't send while ${HERE.server} does not answer. ${isOnlyHere ? "Your draft is in this page only." : `Your draft stays ${HERE.place}.`}` })]
	});
}
// client/needs-you/words.ts
var AGENTS = [
	"claude",
	"codex",
	"antigravity"
];
function agentPresence({ sliceRef, provider }, project) {
	if (sliceRef === null || project?.state !== "available") return "unknown";
	const tasks = project.tasks.filter((task) => task.sliceRef === sliceRef && isOf(task.harness, provider));
	if (tasks.some(({ active, evidence }) => active && evidence === "current")) return "running";
	return tasks.length > 0 && tasks.every(({ active }) => !active) ? "idle" : "unknown";
}
function isOf(harness, provider) {
	const named = AGENTS.find((agent) => harness?.toLowerCase().startsWith(agent));
	return named === void 0 || named === provider;
}
function inOrder(questions, projects) {
	const rank = (question) => (question.previous === null ? 0 : 2) + (agentPresence(question, projects.find(({ id }) => id === question.projectId)) === "idle" ? 1 : 0);
	return questions.toSorted((a, b) => rank(a) - rank(b) || Date.parse(askedAt(a)) - Date.parse(askedAt(b)));
}
function askedAt({ previous, askedAt: first }) {
	return previous?.changedAt ?? first;
}
function changedWords(before, after) {
	const [old, now] = [before, after].map((text) => text.match(/[\p{L}\p{N}]+|\s+|./gsu) ?? []);
	if (old === void 0 || now === void 0) return [
		"",
		after,
		""
	];
	const shorter = Math.min(old.length, now.length);
	let start = 0;
	while (start < shorter && old[start] === now[start]) start += 1;
	let end = 0;
	while (end < shorter - start && old.at(-1 - end) === now.at(-1 - end)) end += 1;
	return [
		now.slice(0, start).join(""),
		now.slice(start, now.length - end).join(""),
		now.slice(now.length - end).join("")
	];
}
// client/needs-you/lists.tsx
function useNeeds({ questions, plans, chat }, projects, linkOf) {
	const now = useNow();
	const ofQuestion = (question) => {
		const { id, provider, previous, text, answerIn } = question;
		const agent = agentName(provider);
		const isIdle = agentPresence(question, projects.find((project) => project.id === question.projectId)) === "idle";
		const age = now - Date.parse(askedAt(question));
		const common = {
			key: id,
			to: linkOf(question),
			text,
			time: age < 6e4 ? "now" : shortDuration(age),
			where: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(ProviderMark, { provider }), import_jsx_runtime.jsx(Where, { place: placeOf$2(question, projects) })] })
		};
		if (answerIn === "chat") return {
			...common,
			kind: "chat",
			isUrgent: false,
			foot: `Answer in ${provider === "other" ? "the agent" : agent}'s chat`,
			action: "Read"
		};
		const foot = isIdle ? `${agent} is idle and reads it at its next run` : `${agent} waits for your answer`;
		return previous === null ? {
			...common,
			kind: "question",
			isUrgent: !isIdle,
			foot,
			action: "Answer"
		} : {
			...common,
			kind: "changed",
			isUrgent: !isIdle,
			foot,
			action: "Read again"
		};
	};
	const ofPlan = ({ projectId, plan, title, source }) => {
		const to = linkTo("/plan", {
			project: projectId,
			plan,
			worktree: source.kind === "worktree" ? source.id : null
		});
		const { project } = placeOf$2({
			projectId,
			plan: null,
			sliceRef: null
		}, projects);
		return {
			key: to,
			to,
			kind: "plan",
			text: title,
			time: null,
			isUrgent: false,
			action: "Read",
			where: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Icon, {
				className: "size-3.5 flex-none",
				name: "document"
			}), import_jsx_runtime.jsx(Where, { place: {
				project,
				plan: "New plan",
				sliceId: null
			} })] }),
			foot: source.kind === "default" ? "On the default branch" : source.branch === null ? "In a worktree without a branch" : `On branch ${source.branch}`
		};
	};
	return [
		{
			title: "Questions",
			needs: inOrder(questions, projects).map(ofQuestion)
		},
		{
			title: "Plans to read",
			needs: plans.map(ofPlan)
		},
		{
			title: "Waiting in chat",
			needs: chat.map(ofQuestion)
		}
	].filter(({ needs }) => needs.length > 0);
}
var STRIPES = {
	question: "hatched",
	changed: "bg-rose",
	plan: "bg-sky",
	chat: "bg-dim"
};
var DOTS = {
	question: "border-amber hatched",
	changed: "border-rose bg-rose/45",
	plan: "border-sky",
	chat: "border-dim"
};
function Group$1({ title, count, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "mt-5",
		children: [import_jsx_runtime.jsxs("h2", {
			className: "label mb-2.5",
			children: [
				title,
				" ",
				count === void 0 ? null : import_jsx_runtime.jsx("span", {
					className: "text-ink",
					children: count
				})
			]
		}), children]
	});
}
function NeedCards({ needs: all, projects }) {
	return useNeeds(all, projects, questionLink).map(({ title, needs }) => import_jsx_runtime.jsx(Group$1, {
		count: needs.length,
		title,
		children: import_jsx_runtime.jsx("ul", {
			className: "flex flex-col gap-2.5",
			children: needs.map(({ key, to, kind, where, text, time, isUrgent, foot, action }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Link, {
				className: "relative block overflow-hidden rounded-2xl border border-edge bg-surface py-3 pr-3.5 pl-5 hover:bg-panel",
				to,
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: `absolute inset-y-0 left-0 w-1.25 ${STRIPES[kind]}`
					}),
					import_jsx_runtime.jsxs("span", {
						className: "flex items-center gap-2 text-sm text-sub",
						children: [where, time === null ? null : import_jsx_runtime.jsx("span", {
							className: `flex-none font-mono text-compact font-semibold ${isUrgent ? "text-amber" : "text-dim"}`,
							children: time
						})]
					}),
					kind === "changed" ? import_jsx_runtime.jsx("span", {
						className: "mt-1.5 block",
						children: import_jsx_runtime.jsx(Tag, {
							tone: "rose",
							children: "Question changed"
						})
					}) : null,
					import_jsx_runtime.jsx("span", {
						className: "mt-1.5 line-clamp-6 text-[1.0625rem]/snug font-semibold",
						children: text
					}),
					import_jsx_runtime.jsxs("span", {
						className: "mt-2 flex items-center justify-between gap-3 text-sm text-sub",
						children: [import_jsx_runtime.jsx("span", {
							className: "min-w-0",
							children: foot
						}), import_jsx_runtime.jsxs("span", {
							className: "flex flex-none items-center gap-1 text-[0.9375rem] font-semibold text-mint",
							children: [action, import_jsx_runtime.jsx(Icon, { name: "forward" })]
						})]
					})
				]
			}) }, key))
		})
	}, title));
}
var ROW = `flex gap-3 border-l-2 border-transparent px-3.5 py-3 -outline-offset-2 hover:bg-hover
  aria-[current=true]:border-mint aria-[current=true]:bg-mint/10`;
function NeedRows({ needs: all, projects, selected, linkOf }) {
	return useNeeds(all, projects, linkOf).map(({ title, needs }) => import_jsx_runtime.jsx(RowGroup, {
		title,
		children: import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-edge",
			children: needs.map(({ key, to, kind, where, text, time, isUrgent, foot }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Link, {
				preventScrollReset: true,
				"aria-current": key === selected ? "true" : void 0,
				className: ROW,
				to,
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: `mt-0.5 size-3.25 flex-none rounded-full border-[1.5px] ${DOTS[kind]}`
					}),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							import_jsx_runtime.jsx("span", {
								className: "line-clamp-3 font-semibold",
								children: text
							}),
							import_jsx_runtime.jsx("span", {
								className: "mt-0.5 flex items-center gap-1.5 text-xs text-sub",
								children: where
							}),
							import_jsx_runtime.jsx("span", {
								className: `block text-xs ${kind === "changed" ? "text-rose" : "text-dim"}`,
								children: kind === "changed" ? "Question changed" : foot
							})
						]
					}),
					time === null ? null : import_jsx_runtime.jsx("span", {
						className: `flex-none font-mono text-xs ${isUrgent ? "text-amber" : "text-dim"}`,
						children: time
					})
				]
			}) }, key))
		})
	}, title));
}
function RowGroup({ title, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "border-t border-edge",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label px-3.5 pt-3 pb-1.5",
			children: title
		}), children]
	});
}
function ReplyRows({ listed, projects, selected = null, linkOf = questionLink }) {
	const now = useNow();
	return import_jsx_runtime.jsx("ul", {
		className: "divide-y divide-edge overflow-hidden phone:rounded-2xl phone:border phone:border-edge phone:bg-surface",
		children: listed.map(({ reply, question }) => {
			const { target, state } = reply;
			const { title } = replyText(reply);
			const isStuck = hasNoResult(reply, now);
			const about = target.kind === "paragraph" ? `On: ${target.excerpt}` : `You: ${title}`;
			const place = question !== null ? placeOf$2(question, projects) : target.kind === "paragraph" ? placeOf$2({
				...target,
				sliceRef: null
			}, projects) : null;
			return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs(Link, {
				preventScrollReset: question !== null,
				"aria-current": question?.id === selected ? "true" : void 0,
				className: ROW,
				to: question === null ? commentLink(reply) : linkOf(question),
				children: [import_jsx_runtime.jsxs("span", {
					className: "min-w-0 flex-1",
					children: [
						import_jsx_runtime.jsx("span", {
							className: "line-clamp-2 font-semibold phone:text-[0.9375rem]",
							children: question?.text ?? title
						}),
						import_jsx_runtime.jsx("span", {
							className: "mt-0.5 line-clamp-1 text-sub phone:text-sm",
							children: about
						}),
						place === null ? null : import_jsx_runtime.jsxs("span", {
							className: "flex items-center gap-1 text-xs text-dim phone:text-sm",
							children: [question === null ? import_jsx_runtime.jsx("span", {
								className: "flex-none",
								children: "Comment ·"
							}) : null, import_jsx_runtime.jsx(Where, { place })]
						})
					]
				}), import_jsx_runtime.jsxs("span", {
					className: "flex flex-none flex-col items-end gap-0.5",
					children: [
						import_jsx_runtime.jsx(ReplyMark, { state }),
						isStuck ? import_jsx_runtime.jsx("span", {
							className: "text-xs text-amber",
							children: "no result"
						}) : null,
						import_jsx_runtime.jsx("span", {
							className: "font-mono text-2xs text-dim phone:text-xs",
							children: clockTime(Date.parse(changedAt(reply)), now)
						})
					]
				})]
			}), question === null && isStuck ? import_jsx_runtime.jsx("div", {
				className: "px-3.5 pb-3",
				children: import_jsx_runtime.jsx(CloseButton, { reply })
			}) : null] }, reply.id);
		})
	});
}
// client/needs-you/form.tsx
var CHOICE = `group relative flex cursor-pointer items-start gap-3 rounded-xl border border-edge bg-bg px-3 py-2.5 hover:border-edge-strong
  has-checked:border-mint has-checked:bg-mint/8 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mint
  phone:min-h-12 phone:rounded-2xl phone:bg-surface phone:px-3.5 phone:py-3.5`;
function ReplyForm({ id, question: { options, allowText }, form: { draft }, answer }) {
	const name = import_react.useId();
	const chosen = options.find((option) => option.id === draft?.option);
	return import_jsx_runtime.jsxs("form", {
		className: "flex flex-col gap-3.5",
		id,
		onKeyDown: (event) => {
			if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit();
		},
		onSubmit: (event) => {
			event.preventDefault();
			answer.send();
		},
		children: [options.length === 0 ? null : import_jsx_runtime.jsxs("fieldset", {
			className: "flex min-w-0 flex-col gap-2",
			children: [
				import_jsx_runtime.jsx("legend", {
					className: "label mb-2",
					children: "Choose one"
				}),
				options.map((option) => {
					const about = `${name}-${option.id}`;
					return import_jsx_runtime.jsxs("label", {
						className: CHOICE,
						children: [
							import_jsx_runtime.jsx("input", {
								"aria-describedby": `${about}-tag ${about}-effect`,
								"aria-labelledby": `${about}-label`,
								checked: option === chosen,
								className: "absolute inset-0 size-full cursor-pointer opacity-0",
								name,
								type: "radio",
								onChange: () => {
									answer.change({ option: option.id });
								}
							}),
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "mt-px grid size-4 flex-none place-items-center rounded-full border-2 border-control group-has-checked:border-mint phone:size-5.5",
								children: import_jsx_runtime.jsx("span", { className: "size-2 rounded-full bg-mint opacity-0 group-has-checked:opacity-100 phone:size-3" })
							}),
							import_jsx_runtime.jsxs("span", {
								className: "min-w-0 flex-1",
								children: [import_jsx_runtime.jsxs("span", {
									className: "flex flex-wrap items-center gap-x-2 gap-y-1",
									children: [import_jsx_runtime.jsx("span", {
										className: "text-sm font-semibold phone:text-base",
										id: `${about}-label`,
										children: option.label
									}), import_jsx_runtime.jsx("span", {
										id: `${about}-tag`,
										children: option.suggested ? import_jsx_runtime.jsx(Tag, {
											tone: "mint",
											children: "Agent suggests"
										}) : null
									})]
								}), import_jsx_runtime.jsx("span", {
									className: "block whitespace-pre-wrap text-sub phone:mt-0.5 phone:text-[0.9375rem]",
									id: `${about}-effect`,
									children: option.effect
								})]
							})
						]
					}, option.id);
				}),
				chosen === void 0 || !allowText ? null : import_jsx_runtime.jsx("button", {
					className: "self-start font-semibold text-mint hover:underline phone:min-h-11 phone:text-sm",
					type: "button",
					onClick: ({ currentTarget }) => {
						currentTarget.form?.querySelector("input")?.focus();
						answer.change({ option: null });
					},
					children: "Choose none of them"
				})
			]
		}), allowText ? import_jsx_runtime.jsx(Field, {
			label: options.length === 0 ? "Your answer" : "Add a note, or write your own answer",
			children: (control) => import_jsx_runtime.jsx("textarea", {
				...control,
				className: `${control.className} block field-sizing-content max-h-96 min-h-20 resize-y phone:min-h-24`,
				maxLength: 4e3,
				placeholder: options.length === 0 ? void 0 : "Optional",
				value: draft?.note ?? "",
				onChange: ({ currentTarget: { value } }) => {
					answer.change({ note: value });
				}
			})
		}) : null]
	});
}
function SendBar({ id, question, form: { draft, isEdit }, answer: { save, isOnlyHere, discard }, delivery }) {
	const isConnected = useIsConnected();
	const connection = useConnection();
	const isAway = !isConnected && connection !== "connecting" && connection !== "reconnecting";
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-1.5",
		children: [
			isAway ? import_jsx_runtime.jsx(AwayNote, { isOnlyHere }) : null,
			isOnlyHere && !isAway ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-amber phone:text-compact",
				children: "This browser has no room to keep your draft. It is in this page only, so send it before you leave."
			}) : null,
			save.state === "idle" ? null : import_jsx_runtime.jsx(SaveStatus, { save }),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-x-3 gap-y-2 phone:flex-nowrap",
				children: [
					import_jsx_runtime.jsx(Button, {
						className: "phone:flex-1",
						disabled: !isConnected || !canSend(question, draft),
						form: id,
						pending: save.state === "saving" || save.state === "saved",
						tone: "primary",
						type: "submit",
						children: isEdit ? "Send the change" : "Send reply"
					}),
					isEdit ? import_jsx_runtime.jsx(Button, {
						tone: "quiet",
						onClick: discard,
						children: "Keep the old one"
					}) : null,
					delivery
				]
			})
		]
	});
}
// client/needs-you/question.tsx
function QuestionView({ formId, question, presence, answer, actions }) {
	const now = useNow();
	const isConnected = useIsConnected();
	const [isDismissing, setDismissing] = import_react.useState(false);
	const outcome = import_react.useRef(null);
	const { situation } = answer;
	const { show, reply, earlier } = situation;
	useFocusKept(outcome, `${show} ${reply?.state ?? ""}`);
	const { previous, provider, text, detail } = question;
	const isChanged = previous !== null && question.state === "open" && reply === null;
	const [start, changed, end] = isChanged ? changedWords(previous.text, text) : [
		text,
		"",
		""
	];
	const shown = reply ?? (isChanged ? null : earlier);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("p", {
			className: "sr-only",
			role: "status",
			children: announcementOf(question, answer, presence, now)
		}),
		isChanged ? import_jsx_runtime.jsx(Changed, {
			answer,
			earlier,
			question
		}) : null,
		import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-1.5 text-sub phone:text-sm",
			children: [import_jsx_runtime.jsx(ProviderMark, { provider }), import_jsx_runtime.jsxs("span", { children: [
				import_jsx_runtime.jsx("b", {
					className: "font-semibold text-ink",
					children: agentName(provider)
				}),
				" ",
				isChanged ? "asks now" : "asked",
				" · ",
				clockTime(Date.parse(isChanged ? askedAt(question) : question.askedAt), now)
			] })]
		}),
		import_jsx_runtime.jsxs("h2", {
			className: "text-xl/snug font-semibold whitespace-pre-wrap phone:-mt-1.5 phone:text-[1.375rem]/snug phone:font-bold",
			children: [
				start,
				changed === "" ? null : import_jsx_runtime.jsx("ins", {
					className: "rounded-sm bg-mint/15 decoration-mint decoration-2 underline-offset-4",
					children: changed
				}),
				end
			]
		}),
		detail === null ? null : import_jsx_runtime.jsx("p", {
			className: "max-w-[75ch] text-sm/relaxed whitespace-pre-wrap text-sub phone:-mt-1.5 phone:text-[0.9375rem]/relaxed",
			children: detail
		}),
		import_jsx_runtime.jsxs("div", {
			ref: outcome,
			className: "flex flex-col gap-3.5 outline-none",
			tabIndex: -1,
			children: [
				show === "chat" ? import_jsx_runtime.jsx(ChatOnly, { question }) : null,
				show === "closed" ? import_jsx_runtime.jsx("h3", {
					className: "text-sm font-semibold phone:text-base",
					children: closedTitle(question)
				}) : null,
				show === "kept" ? import_jsx_runtime.jsx(KeptText, {
					because: situation.because,
					draft: situation.draft,
					question,
					reply,
					onDiscard: answer.discard,
					onUse: reply?.state === "waiting" ? () => {
						answer.edit(reply, situation.draft);
					} : null
				}) : null,
				show === "form" ? import_jsx_runtime.jsx(ReplyForm, {
					answer,
					form: situation,
					id: formId,
					question
				}) : null,
				show === "form" || shown === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx(SentReply, { reply: shown }),
					import_jsx_runtime.jsx(Track, {
						presence,
						question,
						reply: shown
					}),
					import_jsx_runtime.jsx(Result, {
						question,
						reply: shown
					})
				] }),
				actions
			]
		}),
		question.state === "open" ? import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-edge pt-3.5 phone:mt-2",
			children: [import_jsx_runtime.jsx(Button, {
				disabled: !isConnected,
				tone: "danger",
				onClick: () => {
					setDismissing(true);
				},
				children: "Dismiss question"
			}), import_jsx_runtime.jsx("p", {
				className: "min-w-50 flex-1 text-xs text-dim phone:text-compact",
				children: "For a question that needs no answer any more, for example because its agent is gone."
			})]
		}) : null,
		isDismissing ? import_jsx_runtime.jsx(ConfirmDismiss, {
			hasWaitingReply: reply?.state === "waiting",
			question,
			onClose: () => {
				setDismissing(false);
			}
		}) : null
	] });
}
function actionsOf({ formId, question, presence, answer }, isPhone) {
	const { situation } = answer;
	if (situation.show === "form") return import_jsx_runtime.jsx(SendBar, {
		answer,
		delivery: isPhone ? null : import_jsx_runtime.jsx(Delivery, {
			presence,
			question
		}),
		form: situation,
		id: formId,
		question
	});
	const { reply } = situation;
	if (situation.show !== "reply" || reply?.state !== "waiting") return null;
	return import_jsx_runtime.jsx("div", {
		className: "flex",
		children: import_jsx_runtime.jsx(Button, {
			className: "phone:flex-1",
			onClick: () => {
				answer.edit(reply);
			},
			children: "Change reply"
		})
	});
}
function announcementOf(question, { situation }, presence, now) {
	const { show, reply } = situation;
	if (show === "kept") return keptTitle(question, situation.because, reply);
	if (show === "closed") return closedTitle(question);
	return show === "reply" && reply !== null ? trackWords(question, reply, presence, now).head : "";
}
function Changed({ question: { previous, provider, allowText }, earlier, answer }) {
	const now = useNow();
	if (previous === null) return null;
	const { situation } = answer;
	const changed = `${agentName(provider)} changed the question ${shortDuration(now - Date.parse(previous.changedAt))} ago`;
	const old = earlier === null ? null : replyText(earlier);
	const asNote = old === null ? null : [old.title, old.note].filter((part) => part !== null).join("\n\n");
	const hasNote = situation.show !== "form" || (situation.draft?.note ?? "") !== "";
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": "changed",
		className: "rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-3 phone:rounded-2xl",
		children: [
			import_jsx_runtime.jsxs("h2", {
				className: "flex items-center gap-2 font-semibold text-rose phone:text-[1.0625rem]",
				id: "changed",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), "The question changed"]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1 phone:text-[0.9375rem]",
				children: earlier === null ? `${changed}.` : `You answered the earlier wording at ${clockTime(Date.parse(earlier.sentAt), now)}. ${changed}, so your reply was not used.`
			}),
			import_jsx_runtime.jsxs("details", {
				className: "group mt-1",
				children: [import_jsx_runtime.jsxs("summary", {
					className: "inline-flex items-center gap-1.5 font-semibold text-sub phone:min-h-11 phone:text-sm",
					children: [import_jsx_runtime.jsx(Icon, {
						className: "size-3.5 group-open:rotate-90",
						name: "forward"
					}), earlier === null ? "Earlier question" : "Earlier question and your reply"]
				}), import_jsx_runtime.jsxs("dl", {
					className: "mt-1.5 flex flex-col gap-2 [&_dd]:whitespace-pre-wrap [&_dt]:text-xs [&_dt]:text-sub",
					children: [
						import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("dt", { children: "Earlier question" }), import_jsx_runtime.jsx("dd", { children: previous.text })] }),
						old === null ? null : import_jsx_runtime.jsxs("div", { children: [
							import_jsx_runtime.jsx("dt", { children: "Your reply" }),
							import_jsx_runtime.jsx("dd", { children: old.title }),
							old.note === null ? null : import_jsx_runtime.jsx("dd", { children: old.note })
						] }),
						previous.reason === null ? null : import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("dt", { children: "Why it changed" }), import_jsx_runtime.jsx("dd", { children: previous.reason })] })
					]
				})]
			}),
			asNote === null || hasNote || !allowText ? null : import_jsx_runtime.jsx("div", {
				className: "mt-2",
				children: import_jsx_runtime.jsx(Button, {
					onClick: () => {
						answer.change({ note: asNote.slice(0, 4e3) });
					},
					children: "Use my earlier reply as the note"
				})
			})
		]
	});
}
function ChatOnly({ question: { provider } }) {
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge-strong bg-panel px-3.5 py-3 phone:rounded-2xl",
		children: [import_jsx_runtime.jsxs("h3", {
			className: "flex items-center gap-2 font-semibold phone:text-base",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-4 text-sub",
				name: "message"
			}), `Answer this in ${provider === "other" ? "the agent" : agentName(provider)}'s chat`]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 text-sub phone:text-[0.9375rem]",
			children: "It is here so that you know about it. A reply from here would not reach the agent, so there is nothing to fill in."
		})]
	});
}
// client/needs-you/slice.tsx
var STATES = {
	proposed: ["planning", "Proposed"],
	authorized: ["not-started", "Ready to start"],
	"in progress": ["implementation", "In progress"],
	merged: ["merged", "Merged"],
	"not kept": ["not-started", "Not kept"],
	superseded: ["not-started", "Superseded"]
};
function statusOf(slice, { question, reply, presence }, now) {
	if (reply?.state === "waiting") return {
		stage: "waiting",
		text: "Waits until the agent reads your reply"
	};
	if (question.state === "open" && slice.state !== "merged") {
		if (question.answerIn === "chat") return {
			stage: "waiting",
			text: `Waiting on you in ${question.provider === "other" ? "the agent" : agentName(question.provider)}'s chat`
		};
		const time = shortDuration(now - Date.parse(askedAt(question)));
		return {
			stage: "waiting",
			text: presence === "idle" ? `Waiting on you for ${time}, agent idle` : `Waiting on you for ${time}`
		};
	}
	const [stage, text] = STATES[slice.state];
	return {
		stage,
		text
	};
}
function SliceCard(props) {
	const now = useNow();
	const { question: { projectId }, place: { slice } } = props;
	if (slice === null) return null;
	const { stage, text } = statusOf(slice, props, now);
	return import_jsx_runtime.jsxs(Link, {
		className: "flex min-h-14 items-center gap-3 rounded-2xl border border-edge bg-surface px-3.5 py-2.5 hover:bg-panel",
		to: linkTo("/slice", {
			project: projectId,
			slice: slice.ref
		}),
		children: [
			import_jsx_runtime.jsx(StageMark, { stage }),
			import_jsx_runtime.jsxs("span", {
				className: "min-w-0 flex-1",
				children: [import_jsx_runtime.jsxs("span", {
					className: "block truncate text-[0.9375rem] font-semibold",
					children: [
						"#",
						slice.id,
						" ",
						slice.title
					]
				}), import_jsx_runtime.jsx("span", {
					className: `block text-sm ${stage === "waiting" ? "text-amber" : "text-sub"}`,
					children: text
				})]
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-5 text-dim",
				name: "forward"
			})
		]
	});
}
function SliceAside(props) {
	const now = useNow();
	const { question: { projectId }, place: { slice, plan } } = props;
	if (slice === null) return null;
	const { stage, text } = statusOf(slice, props, now);
	const { startedAt, merge, prs } = slice;
	const facts = [
		...startedAt === null ? [] : [["Started", clockTime(Date.parse(startedAt), now)]],
		...merge === null ? [] : [["Merge", merge === "on green" ? "when its checks pass" : "after your test"]],
		...prs.length === 0 ? [] : [["Pull request", prs.map(({ number }) => `#${String(number)}`).join(", ")]]
	];
	return import_jsx_runtime.jsxs("aside", {
		"aria-label": "The slice",
		className: "flex flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 compact:hidden",
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "flex items-center gap-1.5 text-xs text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "truncate",
					children: plan
				}), import_jsx_runtime.jsx(SliceNumber, { id: slice.id })]
			}),
			import_jsx_runtime.jsx("h2", {
				className: "text-sm/tight font-semibold",
				children: slice.title
			}),
			import_jsx_runtime.jsxs("p", {
				className: `flex items-center gap-1.75 font-semibold ${stage === "waiting" ? "text-amber" : "text-sub"}`,
				children: [import_jsx_runtime.jsx(StageMark, { stage }), text]
			}),
			facts.length === 0 ? null : import_jsx_runtime.jsx("dl", {
				className: "flex flex-col gap-1.5",
				children: facts.map(([name, value]) => import_jsx_runtime.jsxs("div", {
					className: "flex justify-between gap-3",
					children: [import_jsx_runtime.jsx("dt", {
						className: "text-dim",
						children: name
					}), import_jsx_runtime.jsx("dd", {
						className: "text-right font-mono text-xs",
						children: value
					})]
				}, name))
			}),
			import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/plan", {
					project: projectId,
					plan: slice.plan,
					slice: slice.ref
				}),
				children: "Read this slice in the plan"
			})
		]
	});
}
function SliceNumber({ id }) {
	return import_jsx_runtime.jsxs("span", {
		className: "flex-none rounded-md border border-edge-strong bg-elev px-1.5 text-xs font-semibold text-ink",
		children: ["#", id]
	});
}
// client/needs-you/desk.tsx
function Desk({ path, inbox, projects }) {
	const { project, question: named } = useParameters();
	const needs = needsYou(inbox, projects, project);
	const waiting = needs.count + needs.chat.length;
	const replied = repliesIn(inbox, project).filter((listed) => !asksAgain(listed));
	const [first] = [...path === "/replies" ? [] : [...inOrder(needs.questions, projects), ...needs.chat], ...path === "/needs-you" ? [] : replied.flatMap(({ question }) => question === null ? [] : [question])];
	const [opened, setOpened] = import_react.useState(first?.id ?? null);
	if (opened === null && first !== void 0) setOpened(first.id);
	const selected = named ?? opened;
	const question = inbox.questions.find(({ id }) => id === selected);
	const linkOf = ({ id }) => linkTo(path, {
		project,
		question: id
	});
	return import_jsx_runtime.jsx(Screen, {
		title: "Questions and replies",
		children: import_jsx_runtime.jsxs("div", {
			className: "grid grid-cols-[23.75rem_minmax(0,1fr)_18.75rem] items-start gap-3.5 compact:grid-cols-[21.25rem_minmax(0,1fr)] max-[900px]:grid-cols-1",
			children: [import_jsx_runtime.jsxs("section", {
				"aria-label": "List",
				className: "overflow-hidden rounded-xl border border-edge bg-surface",
				children: [
					import_jsx_runtime.jsxs("div", {
						className: "flex flex-col gap-2.5 p-3.5",
						children: [import_jsx_runtime.jsx("p", {
							"aria-hidden": "true",
							className: "text-sm font-semibold",
							children: "Questions and replies"
						}), import_jsx_runtime.jsxs(Tabs, {
							className: "self-start",
							label: "Questions and replies",
							children: [
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/needs-you",
									to: linkTo("/needs-you", { project }),
									children: ["Needs you ", import_jsx_runtime.jsx(Count, { children: needs.count })]
								}),
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/replies",
									to: linkTo("/replies", { project }),
									children: ["Replied ", import_jsx_runtime.jsx(Count, { children: replied.length })]
								}),
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/question",
									to: linkTo("/question", { project }),
									children: ["All ", import_jsx_runtime.jsx(Count, { children: waiting + replied.length })]
								})
							]
						})]
					}),
					path === "/replies" ? null : import_jsx_runtime.jsx(NeedRows, {
						linkOf,
						needs,
						projects,
						selected
					}),
					path === "/needs-you" && waiting === 0 ? import_jsx_runtime.jsx(Nothing$1, { children: "No agent waits for you, and you have read every proposed plan." }) : null,
					path !== "/needs-you" && replied.length > 0 ? import_jsx_runtime.jsx(RowGroup, {
						title: "Replied",
						children: import_jsx_runtime.jsx(ReplyRows, {
							linkOf,
							listed: replied,
							projects,
							selected
						})
					}) : null,
					path === "/replies" && replied.length === 0 ? import_jsx_runtime.jsx(Nothing$1, { children: "What you answer or comment is listed here, with what became of it." }) : null
				]
			}), question === void 0 ? import_jsx_runtime.jsx("div", {
				className: "col-span-2 compact:col-span-1",
				children: named === null ? import_jsx_runtime.jsx(EmptyState, {
					icon: "inbox",
					title: waiting === 0 ? "Nothing needs you" : "No question is open",
					children: "A question from an agent opens here."
				}) : import_jsx_runtime.jsx(EmptyState, {
					icon: "message",
					title: "This question is gone",
					children: "Its project was removed, or it ended more than 30 days ago."
				})
			}) : import_jsx_runtime.jsx(Detail, {
				inbox,
				projects,
				question
			}, question.id)]
		})
	});
}
function Nothing$1({ children }) {
	return import_jsx_runtime.jsx("p", {
		className: "border-t border-edge p-3.5 text-sub",
		children
	});
}
function Count({ children }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-xs text-dim",
		children
	});
}
function Detail({ question, inbox, projects }) {
	const formId = import_react.useId();
	const answer = useAnswer(question, inbox.replies);
	const place = placeOf$2(question, projects);
	const presence = agentPresence(question, place.section ?? void 0);
	const props = {
		formId,
		question,
		presence,
		answer
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("section", {
		"aria-label": "Question",
		className: `flex flex-col gap-3.5 rounded-xl border border-edge bg-surface px-6 py-4.5 ${place.slice === null ? "col-span-2 compact:col-span-1" : ""}`,
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-2 text-xs text-sub",
			children: [
				place.project,
				place.plan === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					children: "›"
				}), place.plan] }),
				place.sliceId === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					children: "›"
				}), import_jsx_runtime.jsx(SliceNumber, { id: place.sliceId })] })
			]
		}), import_jsx_runtime.jsx(QuestionView, {
			...props,
			actions: actionsOf(props, false)
		})]
	}), import_jsx_runtime.jsx(SliceAside, {
		place,
		presence,
		question,
		reply: answer.situation.reply
	})] });
}
// client/needs-you/glance.tsx
function Glance() {
	const overview = useOverview()?.data;
	const pools = useQuota()?.data.pools ?? [];
	const quiet = useProjects().flatMap((project) => project.state === "available" ? project.tasks : []).filter(({ active, quietSince }) => active && quietSince !== null).length;
	const [lowest] = pools.flatMap((pool) => {
		const left = bindingWindow(pool)?.remaining ?? null;
		return left === null ? [] : [{
			left,
			pool
		}];
	}).sort((a, b) => a.left - b.left);
	const isLeast = overview?.activeCount.coverage === "incomplete" && overview.projects.length > 0;
	return import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-2 gap-2.5",
		children: [import_jsx_runtime.jsx(Tile, {
			name: "Running now",
			note: quiet === 0 ? "None silent for too long" : `${String(quiet)} silent for too long`,
			to: "/running",
			children: overview === void 0 ? "–" : `${String(overview.activeCount.verified)}${isLeast ? "+" : ""}`
		}), import_jsx_runtime.jsx(Tile, {
			name: "Lowest quota",
			note: lowest === void 0 ? "No reading yet" : [providerName(lowest.pool.provider), lowest.pool.name].filter((part) => part !== null).join(" · "),
			to: "/quota",
			children: lowest === void 0 ? "–" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				Math.round(lowest.left),
				"%",
				import_jsx_runtime.jsx("small", {
					className: "ml-1 text-sm font-medium text-sub",
					children: "left"
				})
			] })
		})]
	});
}
function Tile({ to, name, note, children }) {
	return import_jsx_runtime.jsxs(Link, {
		className: "flex flex-col rounded-2xl border border-edge bg-surface px-3.5 py-3 hover:bg-panel",
		to: linkTo(to),
		children: [
			import_jsx_runtime.jsx("span", {
				className: "text-compact text-sub",
				children: name
			}),
			import_jsx_runtime.jsx("span", {
				className: "text-[1.75rem]/tight font-bold",
				children
			}),
			import_jsx_runtime.jsx("span", {
				className: "text-compact text-dim",
				children: note
			})
		]
	});
}
// client/needs-you/phone.tsx
function NeedsYouOnPhone({ inbox, projects }) {
	const { project } = useParameters();
	const needs = needsYou(inbox, projects, project);
	const { count, chat } = needs;
	const replied = repliesIn(inbox, project).filter((listed) => !asksAgain(listed));
	return import_jsx_runtime.jsxs(Screen, {
		title: count === 0 ? "All clear" : `${String(count)} ${count === 1 ? "thing needs" : "things need"} you`,
		children: [
			import_jsx_runtime.jsx(ProjectFilter, {
				countOf: (id) => needsYou(inbox, projects, id).count,
				path: "/needs-you"
			}),
			count > 0 ? null : import_jsx_runtime.jsx("div", {
				className: "mt-4",
				children: import_jsx_runtime.jsx(EmptyState, {
					icon: "check",
					title: "Nothing needs you",
					children: project === null ? "No agent waits for you, and you have read every proposed plan." : "No agent of this project waits for you, and you have read its proposed plans."
				})
			}),
			count + chat.length === 0 ? null : import_jsx_runtime.jsx(NeedCards, {
				needs,
				projects
			}),
			import_jsx_runtime.jsx(Group$1, {
				title: "At a glance",
				children: import_jsx_runtime.jsx(Glance, {})
			}),
			replied.length === 0 ? null : import_jsx_runtime.jsxs(Group$1, {
				title: "Your replies",
				children: [import_jsx_runtime.jsx(ReplyRows, {
					listed: replied.slice(0, 3),
					projects
				}), import_jsx_runtime.jsx(TextLink, {
					to: linkTo("/replies", { project }),
					children: "All replies and comments"
				})]
			})
		]
	});
}
function QuestionOnPhone({ inbox, projects }) {
	const { question: id, project } = useParameters();
	const question = inbox.questions.find((one) => one.id === id);
	if (question !== void 0) return import_jsx_runtime.jsx(OneQuestion, {
		projects,
		question,
		replies: inbox.replies
	}, question.id);
	return import_jsx_runtime.jsx(Screen, {
		title: "Question",
		children: import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/needs-you", { project }),
				children: "What needs you"
			}),
			icon: "message",
			title: id === null ? "No question is open" : "This question is gone",
			children: id === null ? "Choose one from the list." : "Its project was removed, or it ended more than 30 days ago."
		})
	});
}
function OneQuestion({ question, replies, projects }) {
	const formId = import_react.useId();
	const answer = useAnswer(question, replies);
	const place = placeOf$2(question, projects);
	const presence = agentPresence(question, place.section ?? void 0);
	const props = {
		formId,
		question,
		presence,
		answer
	};
	const { show, reply } = answer.situation;
	return import_jsx_runtime.jsx(Screen, {
		bottom: actionsOf(props, true),
		place: [place.project, place.plan].filter((part) => part !== null).join(" · "),
		title: show === "reply" ? "Your reply" : "Question",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-4 pt-2",
			children: [import_jsx_runtime.jsx(SliceCard, {
				place,
				presence,
				question,
				reply
			}), import_jsx_runtime.jsx(QuestionView, {
				...props,
				actions: show === "form" ? import_jsx_runtime.jsx(Delivery, {
					presence,
					question
				}) : null
			})]
		})
	});
}
var states = replySchema.shape.state;
function RepliesOnPhone({ inbox, projects }) {
	const { project } = useParameters();
	const [search] = useSearchParams();
	const wanted = states.safeParse(search.get("state")).data ?? null;
	const all = repliesIn(inbox, project);
	const inState = (state) => state === null ? all : all.filter(({ reply }) => reply.state === state);
	const addressOf = (state) => {
		const address = linkTo("/replies", { project });
		return state === null ? address : `${address}${project === null ? "?" : "&"}state=${state}`;
	};
	const listed = inState(wanted);
	return import_jsx_runtime.jsxs(Screen, {
		place: projects.find(({ id }) => id === project)?.name ?? null,
		title: "Your replies",
		children: [import_jsx_runtime.jsx("nav", {
			"aria-label": "State",
			className: "-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]",
			children: [null, ...states.options].map((state) => import_jsx_runtime.jsx(Link, {
				replace: true,
				"aria-current": state === wanted ? "true" : void 0,
				className: "group inline-flex min-h-11 flex-none items-center",
				to: addressOf(state),
				children: import_jsx_runtime.jsxs("span", {
					className: "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub group-aria-current:border-edge-strong group-aria-current:bg-elev group-aria-current:text-ink",
					children: [state === null ? "All" : import_jsx_runtime.jsx(ReplyMark, { state }), import_jsx_runtime.jsx("b", {
						className: "font-mono text-xs font-semibold text-dim group-aria-current:text-ink",
						children: inState(state).length
					})]
				})
			}, state))
		}), import_jsx_runtime.jsxs("div", {
			className: "mt-3 flex flex-col gap-3",
			children: [listed.length > 0 ? import_jsx_runtime.jsx(ReplyRows, {
				listed,
				projects
			}) : import_jsx_runtime.jsx(EmptyState, {
				icon: "message",
				title: "Nothing here",
				children: all.length === 0 ? "What you answer or comment is listed here, with what became of it." : "Nothing that you sent has this state now."
			}), import_jsx_runtime.jsx("p", {
				className: "text-sm text-dim",
				children: "What you send is saved on your PC. An agent reads it at its next checkpoint, or when its session next runs if it is idle."
			})]
		})]
	});
}
// client/needs-you/index.tsx
function NeedsYouScreen() {
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/needs-you",
		phone: NeedsYouOnPhone,
		title: "Needs you"
	});
}
function QuestionScreen() {
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/question",
		phone: QuestionOnPhone,
		title: "Question"
	});
}
function RepliesScreen() {
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/replies",
		phone: RepliesOnPhone,
		title: "Your replies"
	});
}
function WithInbox({ path, title, phone: Phone }) {
	const inbox = useInbox()?.data ?? null;
	const projects = useProjects();
	const isPhone = useIsPhone();
	const { project } = useParameters();
	useTidyDrafts(inbox);
	if (inbox === null) return import_jsx_runtime.jsx(Screen, {
		title,
		children: import_jsx_runtime.jsx(NoInbox, {})
	});
	return isPhone ? import_jsx_runtime.jsx(Phone, {
		inbox,
		projects
	}) : import_jsx_runtime.jsx(Desk, {
		inbox,
		path,
		projects
	}, project);
}
function NoInbox() {
	const isConnected = useIsConnected();
	const connection = useConnection();
	if (isConnected || connection === "connecting" || connection === "reconnecting") return import_jsx_runtime.jsx(Loading, { children: "Loading your questions" });
	return import_jsx_runtime.jsx(EmptyState, {
		icon: "offline",
		title: "Your questions are not here",
		children: `They are only on your PC, and show again once ${HERE.server} answers. Your drafts are safe ${HERE.place}.`
	});
}
// client/plan-reader/index.tsx
function PlanScreen() {
	const { project: id, plan, worktree } = useParameters();
	const project = useProject(id)?.data;
	const version = project?.state === "available" ? findVersion(project.planVersions, plan, worktree) : void 0;
	if (version === void 0 || project === void 0) return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "document",
			title: "No plan is open",
			children: "Choose a project, and then one of its plans."
		})
	});
	return import_jsx_runtime.jsx(Screen, {
		place: `${project.name} · Plan`,
		title: version.title,
		children: import_jsx_runtime.jsxs(EmptyState, {
			icon: "document",
			title: "Plans are not here yet",
			children: [
				"You will read ",
				version.title,
				" here and comment on it."
			]
		})
	});
}
// client/plans/index.tsx
function PlansScreen() {
	const projects = useProjects();
	const isPhone = useIsPhone();
	const countOf = (id) => projects.reduce((sum, project) => project.state === "available" && (id === null || id === project.id) ? sum + new Set(project.planVersions.map(({ plan }) => plan)).size : sum, 0);
	return import_jsx_runtime.jsxs(Screen, {
		title: isPhone ? "Plans" : "All projects",
		children: [isPhone ? import_jsx_runtime.jsx(ProjectFilter, {
			countOf,
			path: "/plans"
		}) : null, import_jsx_runtime.jsx("div", {
			className: "mt-4",
			children: import_jsx_runtime.jsx(EmptyState, {
				icon: "document",
				title: "The overview is not here yet",
				children: "Your projects and their plans will be listed here, with their progress."
			})
		})]
	});
}
function ListScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "List",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "list",
			title: "The list is not here yet",
			children: "The slices of a project will be listed here."
		})
	});
}
function BoardScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Board",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "insights",
			title: "The board is not here yet",
			children: "The slices of a project will be in columns here, by state."
		})
	});
}
function GraphScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Graph",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "pulse",
			title: "The graph is not here yet",
			children: "You will see here which slices wait on others."
		})
	});
}
// client/quota/notes.tsx
function StaleTag() {
	return import_jsx_runtime.jsx("span", {
		className: "mr-1.5 rounded border border-amber/45 px-1 font-mono text-2xs font-semibold text-amber uppercase",
		children: "Stale"
	});
}
function OldReadings() {
	const stale = useQuota()?.stale ?? null;
	const now = useNow();
	if (stale === null) return null;
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub",
		children: [
			import_jsx_runtime.jsx("b", {
				className: "text-amber",
				children: "Old data:"
			}),
			" the readings could not be loaded again. They are as of ",
			clockTime(Date.parse(stale.since), now),
			"."
		]
	});
}
// client/quota/pools.ts
var ORDER = [
	"claude",
	"codex",
	"antigravity",
	"other"
];
function quotaByProvider({ pools, readers = [] }) {
	return ORDER.map((provider) => ({
		provider,
		pools: pools.filter((pool) => pool.provider === provider),
		reader: readers.find((one) => one.provider === provider) ?? null
	})).filter((one) => one.pools.length > 0 || one.reader !== null);
}
function limitOf(pool) {
	const { state, window } = poolState(pool);
	if (state === "empty") return {
		state,
		window,
		left: 0
	};
	const binding = bindingWindow(pool);
	return {
		state,
		window: binding ?? window,
		left: binding?.remaining ?? null
	};
}
function summaryOf(pools) {
	const limits = pools.map((pool) => ({
		pool,
		...limitOf(pool)
	}));
	const usable = limits.flatMap(({ pool, state, left }) => state === "available" && left !== null ? [{
		pool,
		left
	}] : []).sort((a, b) => a.left - b.left);
	return {
		empty: limits.filter(({ state }) => state === "empty").map(({ pool }) => pool),
		isCertain: limits.every(({ state }) => state === "available" || state === "empty"),
		lowest: usable[0] ?? null
	};
}
function isShare({ unit }) {
	return unit === null || unit === "%" || unit === "percent";
}
function amount(left, window) {
	const rounded = left > 0 && left < 1 ? "<1" : String(Math.round(left));
	return window === null || isShare(window) ? `${rounded}%` : `${rounded} ${window.unit ?? ""}`;
}
function poolName({ name, subscription }, providerName) {
	const text = name ?? subscription ?? "Limits";
	const prefix = `${providerName} · `;
	return text.startsWith(prefix) && text.length > prefix.length ? text.slice(prefix.length) : text;
}
function fullPoolName(pool, providerName, joint = " ") {
	const name = poolName(pool, providerName);
	return name.startsWith(providerName) ? name : `${providerName}${joint}${name}`;
}
// client/quota/reader.tsx
function ReaderNote({ reader, hasPools }) {
	const { provider, state, problem, triedAt } = reader;
	const now = useNow();
	if (state === "on" && problem === null) return hasPools ? null : import_jsx_runtime.jsx("p", { children: "The background check is on and has read nothing yet." });
	if (state === "off") return import_jsx_runtime.jsxs("p", { children: [
		"Upshot does not check ",
		providerName(provider),
		"'s limits. ",
		import_jsx_runtime.jsx(HowToTurnOn, { provider })
	] });
	return import_jsx_runtime.jsxs("p", { children: [
		import_jsx_runtime.jsx("span", {
			className: "text-amber",
			children: problem === null ? "The reader turned itself off." : describeReaderProblem({
				...reader,
				problem
			})
		}),
		" ",
		state === "stopped" ? import_jsx_runtime.jsx(HowToTurnOn, {
			again: true,
			provider
		}) : null,
		state === "on" && triedAt !== null ? `Last tried ${longDuration(now - Date.parse(triedAt))} ago. Upshot tries again by itself.` : null
	] });
}
function HowToTurnOn({ provider, again = false }) {
	const isDemo = useIsDemo();
	const goal = again ? "turn it on again" : "turn it on";
	if (PAGE.isPhoneListener) return `Only your PC can ${goal}.`;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		isDemo ? "The demo checks no provider. On your own dashboard" : "On this PC",
		", run",
		" ",
		import_jsx_runtime.jsx("code", {
			className: "font-mono text-ink select-all",
			children: `upshot dashboard next quota enable ${provider}`
		}),
		" to ",
		goal,
		"."
	] });
}
// client/quota/words.ts
function noteOn(window, now) {
	const { remaining, reserved, stale, observedAt, resetAt } = window;
	if (remaining === null) return hasReset(window, now) && resetAt !== null ? `reset at ${clockTime(Date.parse(resetAt), now)}, no reading since` : "no reading yet";
	if (stale) return `${observedAt === null ? "read at an unknown time" : readAge(observedAt, now)}, may have changed`;
	const held = reserved !== null && reserved > 0 ? `. Running tasks hold ${amount(reserved, window)}` : "";
	return `${remaining === 0 ? "used up, " : ""}${resetOf(window, now)}${held}`;
}
function resetOf(window, now) {
	const { resetAt } = window;
	if (resetAt === null) return "reset time not known";
	const clock = clockTime(Date.parse(resetAt), now);
	return hasReset(window, now) ? `was due to reset at ${clock}` : `resets in ${longDuration(Date.parse(resetAt) - now)} (${clock})`;
}
function hasReset({ resetAt }, now) {
	return resetAt !== null && Date.parse(resetAt) <= now;
}
function readAge(time, now) {
	return `read ${longDuration(now - Date.parse(time))} ago`;
}
function capitalized(text) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}
function roomIn({ available, remaining }) {
	return available ?? remaining;
}
function whyEmpty(pool, now) {
	const { state, window } = limitOf(pool);
	if (state !== "empty" || window === null) return null;
	const name = windowName(window.window);
	const end = hasReset(window, now) || window.resetAt === null ? "resets" : `resets in ${longDuration(Date.parse(window.resetAt) - now)}`;
	if ((window.remaining ?? 0) > 0) return `Running tasks hold all that is left of the ${name}. This pool can't run another task until one of them ends or the ${name} ${end}.`;
	const other = pool.windows.find((one) => one !== window && (roomIn(one) ?? 0) > 0);
	return other === void 0 ? null : `The ${windowName(other.window)} has room, but the ${name} is used up. This pool can't run tasks until the ${name} ${end}.`;
}
function bindingNote(pool, now) {
	const { state, window } = limitOf(pool);
	if (window === null) return "No reading yet";
	const name = capitalized(windowName(window.window));
	const others = pool.windows.filter((one) => one !== window).map((one) => {
		if (one.remaining === null) return `${windowName(one.window)} has no reading`;
		return `${windowName(one.window)} ${amount(one.remaining, one)}${state === "empty" && one.remaining > 0 ? " does not help" : ""}`;
	});
	if (state === "empty") return [
		`${name} ${(window.remaining ?? 0) > 0 ? "held by running tasks" : "used up"}`,
		...others,
		resetOf(window, now)
	].join(" · ");
	const isKnown = window.remaining !== null;
	return [
		isKnown && others.length > 0 ? `${name} binds` : name,
		isKnown && !window.stale ? resetOf(window, now) : noteOn(window, now),
		...others
	].join(" · ");
}
// client/quota/capacity.tsx
var MOST_SIDE_BY_SIDE = 3;
function CapacityMeters() {
	const quota = useQuota();
	const providers = (quota === null ? [] : quotaByProvider(quota.data)).filter(({ pools }) => pools.length > 0);
	const isTight = providers.flatMap(({ pools }) => pools).length > MOST_SIDE_BY_SIDE;
	if (providers.length === 0) return import_jsx_runtime.jsx("span", {
		className: "text-dim",
		children: "No quota readings"
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
		className: "sr-only",
		children: "Capacity left:"
	}), providers.map(({ provider, pools }, index) => import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 compact:gap-1 ${index === 0 ? "" : "border-l border-edge pl-2 compact:pl-1.5"}`,
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "inline-flex",
			children: import_jsx_runtime.jsx(ProviderMark, { provider })
		}), pools.map((pool) => import_jsx_runtime.jsx(PoolMeter, {
			isTight,
			pool
		}, pool.id))]
	}, provider))] });
}
function PoolMeter({ pool, isTight }) {
	const { state, left, window } = limitOf(pool);
	const isCertain = state === "available" || state === "empty";
	const text = left === null ? "–" : amount(left, window);
	return import_jsx_runtime.jsxs("span", {
		className: `inline-flex gap-1.25 ${isTight ? "flex-col-reverse gap-y-0.75" : "items-center compact:flex-col-reverse compact:items-stretch compact:gap-y-0.75"}`,
		children: [
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: `${fullPoolName(pool, providerName(pool.provider))} ${left === null ? "not known" : `${text}${isCertain ? "" : " at its last reading"}`};`
			}),
			window === null || isShare(window) ? import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				children: import_jsx_runtime.jsx(Meter, {
					className: isTight ? "w-full" : "w-8.5 compact:w-full compact:min-w-5",
					isStale: !isCertain,
					label: "",
					left
				})
			}) : null,
			import_jsx_runtime.jsxs("b", {
				"aria-hidden": "true",
				className: `font-mono text-xs font-semibold ${isTight ? "text-center leading-none" : "compact:text-center compact:leading-none"} ${state === "empty" ? "text-rose" : "text-ink"}`,
				children: [text, isCertain || left === null ? "" : "?"]
			})
		]
	});
}
function CapacityPanel() {
	const quota = useQuota();
	const providers = quota === null ? [] : quotaByProvider(quota.data);
	if (providers.length === 0) return import_jsx_runtime.jsx("p", { children: quota === null ? "Quota has not arrived yet." : "No limit was read yet." });
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(OldReadings, {}), providers.map(({ provider, pools, reader }) => import_jsx_runtime.jsxs("section", {
		"aria-label": providerName(provider),
		className: "flex flex-col gap-1.5",
		children: [pools.map((pool) => import_jsx_runtime.jsx(PanelPool, { pool }, pool.id)), reader === null ? null : import_jsx_runtime.jsx("div", {
			className: "rounded-lg border border-edge bg-panel px-2 py-1.75 empty:hidden",
			children: import_jsx_runtime.jsx(ReaderNote, {
				hasPools: pools.length > 0,
				reader
			})
		})]
	}, provider))] });
}
function PanelPool({ pool }) {
	const now = useNow();
	const { state, left, window } = limitOf(pool);
	const name = providerName(pool.provider);
	return import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-[1fr_5rem_auto] items-center gap-x-2.5 gap-y-1 rounded-lg border border-edge bg-panel px-2 py-1.75",
		children: [
			import_jsx_runtime.jsxs("span", {
				className: "flex min-w-0 items-center gap-1.5 text-ink",
				children: [import_jsx_runtime.jsx(ProviderMark, { provider: pool.provider }), import_jsx_runtime.jsx("span", {
					className: "min-w-0",
					children: fullPoolName(pool, name, " · ")
				})]
			}),
			window === null || isShare(window) ? import_jsx_runtime.jsx(Meter, {
				className: "w-full",
				isStale: state === "stale" || state === "missing",
				label: fullPoolName(pool, name),
				left
			}) : import_jsx_runtime.jsx("span", {}),
			import_jsx_runtime.jsx("b", {
				className: `min-w-7.5 text-right font-mono text-2xs font-semibold ${state === "empty" ? "text-rose" : "text-ink"}`,
				children: left === null ? "–" : amount(left, window)
			}),
			import_jsx_runtime.jsxs("p", {
				className: "col-span-full text-2xs text-dim",
				children: [window?.stale === true ? import_jsx_runtime.jsx(StaleTag, {}) : null, bindingNote(pool, now)]
			})
		]
	});
}
// client/quota/index.tsx
function QuotaScreen() {
	const quota = useQuota();
	return import_jsx_runtime.jsx(Screen, {
		title: "Quota",
		children: quota === null ? import_jsx_runtime.jsx(NoReadings, { title: "Quota has not arrived yet" }) : import_jsx_runtime.jsx(Providers, {
			pools: quota.data.pools,
			providers: quotaByProvider(quota.data)
		})
	});
}
function NoReadings({ title }) {
	return import_jsx_runtime.jsx(EmptyState, {
		icon: "gauge",
		title,
		children: "What is left of each provider's limits shows here once it was read."
	});
}
function Providers({ pools, providers }) {
	if (providers.length === 0) return import_jsx_runtime.jsx(NoReadings, { title: "No quota readings" });
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3.5",
		children: [
			import_jsx_runtime.jsx(Summary, { pools }),
			import_jsx_runtime.jsx(OldReadings, {}),
			import_jsx_runtime.jsx("div", {
				className: "grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-2.5",
				children: providers.map((one) => import_jsx_runtime.jsx(ProviderCard, { quota: one }, one.provider))
			}),
			import_jsx_runtime.jsx(Source, {})
		]
	});
}
var names$1 = new Intl.ListFormat("en");
function nameOf(pool) {
	return fullPoolName(pool, providerName(pool.provider));
}
function Summary({ pools }) {
	const { empty, isCertain, lowest } = summaryOf(pools);
	const uncertain = pools.length === 0 ? "No limit was read yet." : "Some readings are old or missing.";
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub phone:text-[0.9375rem]",
		children: [empty.length > 0 ? import_jsx_runtime.jsxs("b", {
			className: "text-rose",
			children: [names$1.format(empty.map(nameOf)), " can't run tasks."]
		}) : pools.length > 0 && isCertain ? "Every pool can run tasks." : uncertain, lowest === null ? null : ` Lowest usable: ${nameOf(lowest.pool)} at ${amount(lowest.left, limitOf(lowest.pool).window)}.`]
	});
}
function Source() {
	const contact = useLastContact();
	const now = useNow();
	const isAway = useConnection() === "unreachable";
	return import_jsx_runtime.jsxs("p", {
		className: "text-compact text-dim",
		children: [
			isAway && contact !== null ? `Readings as of ${clockTime(contact, now)}.` : `Readings come from ${PAGE.isPhoneListener ? "your" : "this"} PC's background check.`,
			" ",
			"A pool is only as usable as its emptiest limit."
		]
	});
}
function ProviderCard({ quota: { provider, pools, reader } }) {
	const now = useNow();
	const readAt = reader?.state === "on" ? reader.readAt : null;
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-3.5 rounded-2xl border border-edge bg-surface p-3.5",
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "inline-flex",
						children: import_jsx_runtime.jsx(ProviderMark, { provider })
					}),
					import_jsx_runtime.jsx("h2", {
						className: "text-base font-bold phone:text-[1.0625rem]",
						children: providerName(provider)
					}),
					readAt === null ? null : import_jsx_runtime.jsx("span", {
						className: "ml-auto text-xs text-dim",
						children: capitalized(readAge(readAt, now))
					})
				]
			}),
			pools.map((pool) => import_jsx_runtime.jsx(Pool, { pool }, pool.id)),
			reader === null ? null : import_jsx_runtime.jsx("div", {
				className: "text-compact text-sub empty:hidden",
				children: import_jsx_runtime.jsx(ReaderNote, {
					hasPools: pools.length > 0,
					reader
				})
			})
		]
	});
}
var TAG = "ml-auto rounded-md border px-1.75 py-1 font-mono text-2xs/none font-semibold whitespace-nowrap uppercase";
function Pool({ pool }) {
	const now = useNow();
	const { state, left, window } = limitOf(pool);
	const reason = whyEmpty(pool, now);
	const low = state === "available" && left !== null && window !== null && isShare(window) && isLow(left);
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-2.25 border-hair not-first-of-type:border-t not-first-of-type:pt-3.25",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx("h3", {
						className: "font-semibold phone:text-[0.9375rem]",
						children: poolName(pool, providerName(pool.provider))
					}),
					state === "empty" ? import_jsx_runtime.jsx("span", {
						className: `${TAG} border-rose/50 bg-rose/8 text-rose`,
						children: "Can't run"
					}) : null,
					low ? import_jsx_runtime.jsx("span", {
						className: `${TAG} border-amber/45 bg-amber/8 text-amber`,
						children: "Low"
					}) : null
				]
			}),
			pool.windows.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: "No reading yet"
			}) : import_jsx_runtime.jsx("ul", {
				className: "flex flex-col gap-2.25",
				children: pool.windows.map((one, index) => import_jsx_runtime.jsx(Limit, {
					pool,
					window: one
				}, one.window ?? index))
			}),
			reason === null ? null : import_jsx_runtime.jsx("p", {
				className: "rounded-xl border border-rose/45 bg-rose/7 px-3 py-2.25 text-sm text-rose",
				children: reason
			})
		]
	});
}
function Limit({ pool, window }) {
	const now = useNow();
	const { remaining, stale } = window;
	const name = windowName(window.window);
	const note = capitalized(noteOn(window, now));
	if (remaining === null) return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[4.6rem_1fr] gap-x-2.5 text-sm",
		children: [import_jsx_runtime.jsx("span", {
			className: "text-sub",
			children: capitalized(name)
		}), import_jsx_runtime.jsx("span", {
			className: "text-compact text-sub",
			children: note
		})]
	});
	return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[4.6rem_1fr_auto] items-center gap-x-2.5 gap-y-0.75 text-sm",
		children: [
			import_jsx_runtime.jsx("span", {
				className: "text-sub",
				children: capitalized(name)
			}),
			isShare(window) ? import_jsx_runtime.jsx(Meter, {
				className: "w-full",
				isStale: stale,
				label: `${nameOf(pool)}, ${name}`,
				left: remaining
			}) : import_jsx_runtime.jsx("span", {}),
			import_jsx_runtime.jsxs("span", {
				className: `text-right font-mono font-semibold whitespace-nowrap phone:text-[0.9375rem] ${colorOf(window, remaining)}`,
				children: [amount(remaining, window), import_jsx_runtime.jsx("small", {
					className: "font-sans text-xs font-medium text-sub",
					children: " left"
				})]
			}),
			import_jsx_runtime.jsxs("span", {
				className: "col-start-2 -col-end-1 text-compact text-dim",
				children: [stale ? import_jsx_runtime.jsx(StaleTag, {}) : null, note]
			})
		]
	});
}
function colorOf(window, remaining) {
	if (window.stale) return "text-ink";
	if (remaining === 0) return "text-rose";
	return isShare(window) && isLow(remaining) ? "text-amber" : "text-ink";
}
// client/running/tasks.ts
function runningWork({ listed, projects, inbox, projectId }) {
	const isWanted = ({ id }) => projectId === null || id === projectId;
	const available = projects.filter((project) => project.state === "available").filter(isWanted);
	const waits = inbox === null ? new Map() : waitsOf(inbox, projects);
	const all = available.map((project) => workOf(project, waits));
	const work = all.flatMap((one) => one.work);
	const active = work.filter(({ wait }) => wait === null).sort((a, b) => timeOf(a.task?.startedAt) - timeOf(b.task?.startedAt));
	return {
		quiet: active.filter(({ task }) => task?.quietSince != null).sort((a, b) => timeOf(a.task?.quietSince) - timeOf(b.task?.quietSince)),
		running: active.filter(({ task }) => task?.quietSince == null),
		waiting: work.filter(({ wait }) => wait !== null).sort((a, b) => orderOf(a.wait) - orderOf(b.wait) || timeOf(a.wait?.question.askedAt) - timeOf(b.wait?.question.askedAt)),
		unconfirmed: all.reduce((sum, one) => sum + one.unconfirmed, 0),
		gaps: listed.filter(isWanted).flatMap(({ id, name }) => {
			const project = available.find((one) => one.id === id);
			return project?.activeCount.coverage === "complete" ? [] : [{
				id,
				name,
				isRead: project !== void 0
			}];
		})
	};
}
var WAIT_ORDER = [
	"you",
	"agent",
	"chat"
];
function orderOf(wait) {
	return wait === null ? WAIT_ORDER.length : WAIT_ORDER.indexOf(wait.on);
}
function waitsOf(inbox, projects) {
	const { questions, chat } = needsYou(inbox, projects);
	const waits = inbox.questions.filter(({ state }) => state === "open").map((question) => {
		if (chat.includes(question)) return {
			question,
			on: "chat"
		};
		return {
			question,
			on: questions.includes(question) ? "you" : "agent"
		};
	});
	return new Map(waits.sort((a, b) => orderOf(b) - orderOf(a) || timeOf(b.question.askedAt) - timeOf(a.question.askedAt)).flatMap((wait) => wait.question.sliceRef === null ? [] : [[placeOf$1(wait.question.projectId, wait.question.sliceRef), wait]]));
}
function workOf(project, waits) {
	const { id, name, tasks, slices, plans } = project;
	const running = tasks.filter(({ active, evidence }) => active && evidence === "current");
	const describe = (key, task, sliceRef, isRunning) => {
		const slice = slices.find(({ ref }) => ref === sliceRef) ?? null;
		const isShared = sliceRef !== null && running.filter((one) => one.sliceRef === sliceRef).length > 1;
		return {
			key: `${id} ${key}`,
			project: {
				id,
				name
			},
			task,
			isRunning,
			slice,
			title: (isShared ? task?.title : slice?.title) ?? task?.title ?? "",
			planTitle: plans.find((plan) => plan.name === slice?.plan)?.title ?? null,
			wait: sliceRef === null ? null : waits.get(placeOf$1(id, sliceRef)) ?? null
		};
	};
	const busy = new Set(running.map(({ sliceRef }) => sliceRef));
	const paused = slices.filter(({ ref, state }) => !busy.has(ref) && state !== "merged" && waits.has(placeOf$1(id, ref)));
	return {
		work: [...running.map((task) => describe(`task ${task.id}`, task, task.sliceRef, true)), ...paused.map(({ ref }) => describe(`slice ${ref}`, lastTask(tasks, ref), ref, false))],
		unconfirmed: tasks.filter(({ active, evidence, sliceRef }) => active && evidence !== "current" && !paused.some(({ ref }) => ref === sliceRef)).length
	};
}
function lastTask(tasks, sliceRef) {
	return tasks.filter((task) => task.sliceRef === sliceRef).sort((a, b) => timeOf(b.startedAt) - timeOf(a.startedAt))[0] ?? null;
}
function placeOf$1(projectId, sliceRef) {
	return `${projectId} ${sliceRef}`;
}
function timeOf(time) {
	return time == null ? 0 : Date.parse(time);
}
var HARNESSES = [
	[/claude/i, "claude"],
	[/codex/i, "codex"],
	[/antigravity|agy/i, "antigravity"]
];
function providerOf({ task, wait }) {
	if (task === null) return wait?.question.provider ?? "other";
	const name = task.harness ?? task.source ?? "";
	return HARNESSES.find(([pattern]) => pattern.test(name))?.[1] ?? "other";
}
// client/running/rows.tsx
var MINUTE = 6e4;
var STAGES = {
	Planning: "planning",
	Implementation: "implementation",
	Review: "review"
};
var WAITS = {
	you: "Answer",
	agent: "Reply sent",
	chat: "In chat"
};
function useTimes() {
	const now = useNow();
	const until = useDataTime();
	const isAway = useConnection() === "unreachable";
	const clock = (time) => clockTime(Date.parse(time), now);
	return {
		clock,
		ago: (time) => {
			if (isAway) return `at ${clock(time)}`;
			return now - Date.parse(time) < MINUTE ? "just now" : `${longDuration(now - Date.parse(time))} ago`;
		},
		lasting: (time) => {
			if (isAway) return `since ${clock(time)}`;
			return until - Date.parse(time) < MINUTE ? "<1m" : longDuration(until - Date.parse(time));
		}
	};
}
function useAddress({ project, slice, wait }) {
	const isPhone = useIsPhone();
	if (wait?.on === "you") return linkTo("/question", {
		project: project.id,
		question: wait.question.id
	});
	if (slice === null) return null;
	return isPhone ? linkTo("/slice", {
		project: project.id,
		slice: slice.ref
	}) : linkTo("/timeline", {
		project: project.id,
		plan: slice.plan,
		slice: slice.ref
	});
}
function Row({ work, className, children }) {
	const address = useAddress(work);
	return address === null ? import_jsx_runtime.jsx("div", {
		className,
		children
	}) : import_jsx_runtime.jsx(Link, {
		className: `${className} -outline-offset-2 hover:bg-hover`,
		to: address,
		children
	});
}
function placeOf({ project, planTitle, slice, task }) {
	if (slice !== null) return `${project.name} · ${planTitle ?? slice.plan} #${slice.id}`;
	return task?.sliceRef == null ? project.name : `${project.name} · ${task.sliceRef}`;
}
function QuietCard({ work }) {
	const { ago, lasting, clock } = useTimes();
	const { task, title } = work;
	if (task?.quietSince == null) return null;
	const silence = lasting(task.quietSince);
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Row, {
		className: "relative block overflow-hidden rounded-2xl border border-edge bg-surface p-3.5 pl-4.75",
		work,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "absolute inset-y-0 left-0 hatched w-1.25 bg-amber/20"
			}),
			import_jsx_runtime.jsxs("span", {
				className: "flex items-center gap-1.5 text-compact text-sub",
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(work) }),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							placeOf(work),
							" · ",
							task.role
						]
					}),
					task.startedAt === null ? null : import_jsx_runtime.jsx("span", {
						className: "flex-none font-mono font-semibold text-amber",
						children: lasting(task.startedAt)
					})
				]
			}),
			import_jsx_runtime.jsx("b", {
				className: "mt-1.5 block text-base font-semibold",
				children: title
			}),
			import_jsx_runtime.jsxs("span", {
				className: "mt-2 block text-compact text-sub",
				children: [
					"No checkpoint ",
					silence.startsWith("since") ? silence : `for ${silence}`,
					".",
					" ",
					task.note === null ? `The last report came ${ago(task.quietSince)}.` : `Last: “${task.note}” at ${clock(task.noteAt ?? task.quietSince)}.`,
					" It may be stuck."
				]
			})
		]
	}) });
}
function WorkRow({ work }) {
	const { ago, lasting } = useTimes();
	const { task, title, isRunning, wait } = work;
	const since = wait === null ? task?.startedAt ?? null : wait.question.askedAt;
	const role = task === null ? null : isRunning ? task.role : `${task.role} ended${task.endedAt === null ? "" : ` ${ago(task.endedAt)}`}`;
	return import_jsx_runtime.jsx("li", {
		className: "border-hair not-first:border-t",
		children: import_jsx_runtime.jsxs(Row, {
			className: "flex min-h-14 items-center gap-2.75 py-2.75 pr-3 pl-3.5",
			work,
			children: [
				import_jsx_runtime.jsx("span", {
					className: "grid w-5 flex-none place-items-center",
					children: wait === null ? import_jsx_runtime.jsx(RoleMark, { role: task?.role ?? "Session" }) : import_jsx_runtime.jsx(StageMark, { stage: "waiting" })
				}),
				import_jsx_runtime.jsxs("span", {
					className: "flex min-w-0 flex-1 flex-col gap-0.5",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "line-clamp-2 text-sm font-semibold phone:text-[0.9375rem]",
							children: title
						}),
						import_jsx_runtime.jsxs("span", {
							className: "text-compact text-sub",
							children: [
								import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(work) }),
								" ",
								placeOf(work),
								role === null ? null : ` · ${role}`
							]
						}),
						isRunning && task !== null ? import_jsx_runtime.jsx(Checkpoint, {
							ago,
							task
						}) : null
					]
				}),
				import_jsx_runtime.jsxs("span", {
					className: "flex flex-none flex-col items-end gap-0.5 text-right text-compact font-semibold",
					children: [wait === null ? null : import_jsx_runtime.jsx("span", {
						className: wait.on === "you" ? "text-amber" : "text-sub",
						children: WAITS[wait.on]
					}), import_jsx_runtime.jsx("span", {
						className: `font-mono ${wait === null ? "text-sub" : "text-dim"}`,
						children: since === null ? "–" : lasting(since)
					})]
				})
			]
		})
	});
}
function RoleMark({ role }) {
	return role === "Session" ? import_jsx_runtime.jsx(LiveDot, {}) : import_jsx_runtime.jsx(StageMark, { stage: STAGES[role] });
}
function Checkpoint({ task: { note, noteAt, reportedAt }, ago }) {
	const at = note === null ? reportedAt : noteAt ?? reportedAt;
	const time = at === null ? null : ago(at);
	let text;
	if (note === null) text = time === null ? "No checkpoint yet" : `No checkpoint yet, last report ${time}`;
	else text = time === null ? note : `${time.charAt(0).toUpperCase()}${time.slice(1)}: ${note}`;
	return import_jsx_runtime.jsx("span", {
		className: "line-clamp-3 text-compact text-dim",
		children: text
	});
}
function PanelRow({ work }) {
	const { lasting } = useTimes();
	const { task, title, wait, project } = work;
	const since = wait?.question.askedAt ?? task?.quietSince ?? task?.startedAt ?? null;
	const state = wait !== null ? "waits" : task?.quietSince != null ? "quiet" : null;
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Row, {
		className: "flex min-h-7.5 items-center gap-2 rounded-lg border border-edge bg-panel px-2 py-1",
		work,
		children: [
			import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(work) }),
			import_jsx_runtime.jsxs("span", {
				className: "min-w-0 flex-1 truncate text-ink",
				title,
				children: [import_jsx_runtime.jsxs("span", {
					className: "sr-only",
					children: [project.name, ": "]
				}), title]
			}),
			import_jsx_runtime.jsxs("span", {
				className: `flex-none font-mono text-2xs font-medium ${state === null ? "text-sub" : "text-amber"}`,
				children: [state === null ? null : `${state} `, since === null ? "–" : lasting(since)]
			})
		]
	}) });
}
// client/running/index.tsx
function useWork(projectId) {
	return runningWork({
		listed: useOverview()?.data.projects ?? [],
		projects: useProjects(),
		inbox: useInbox()?.data ?? null,
		projectId
	});
}
function useOld(projectId) {
	return useOldProjects().filter(({ id }) => projectId === null || id === projectId);
}
function useIsComplete({ gaps, unconfirmed }, projectId) {
	return useOld(projectId).length === 0 && gaps.length === 0 && unconfirmed === 0;
}
function RunningScreen() {
	const overview = useOverview();
	const isPhone = useIsPhone();
	const { project } = useParameters();
	const work = useWork(project);
	const isCertain = useIsComplete(work, project);
	const isAway = useConnection() === "unreachable";
	const time = clockTime(useDataTime(), useNow());
	const countOf = (id) => (id === null ? overview?.data : overview?.data.projects.find((one) => one.id === id))?.activeCount.verified ?? 0;
	const { quiet, running, waiting } = work;
	return import_jsx_runtime.jsxs(Screen, {
		title: "Running",
		top: isPhone ? import_jsx_runtime.jsx(RunningTabs, { current: "/running" }) : null,
		children: [isPhone ? import_jsx_runtime.jsx(ProjectFilter, {
			countOf,
			path: "/running"
		}) : null, import_jsx_runtime.jsxs("div", {
			className: "max-w-3xl",
			children: [
				quiet.length + running.length + waiting.length === 0 ? import_jsx_runtime.jsx("div", {
					className: "mt-4",
					children: import_jsx_runtime.jsx(Nothing, {
						hasProjects: overview?.data.projects.length !== 0,
						isCertain,
						since: isAway ? time : null
					})
				}) : null,
				quiet.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: quiet.length,
					title: "Quiet too long",
					children: import_jsx_runtime.jsx("ul", {
						className: "flex flex-col gap-2.5",
						children: quiet.map((one) => import_jsx_runtime.jsx(QuietCard, { work: one }, one.key))
					})
				}),
				running.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: running.length,
					title: isAway ? `Running at ${time}` : "Running",
					children: import_jsx_runtime.jsx(List, { children: running.map((one) => import_jsx_runtime.jsx(WorkRow, { work: one }, one.key)) })
				}),
				waiting.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: waiting.length,
					title: "Waiting",
					children: import_jsx_runtime.jsx(List, { children: waiting.map((one) => import_jsx_runtime.jsx(WorkRow, { work: one }, one.key)) })
				}),
				import_jsx_runtime.jsx(Missing$1, {
					projectId: project,
					work
				})
			]
		})]
	});
}
function Group({ title, count, children }) {
	return import_jsx_runtime.jsxs("section", { children: [import_jsx_runtime.jsxs("h2", {
		className: "label mt-5 mb-2",
		children: [
			title,
			" ",
			import_jsx_runtime.jsx("b", {
				className: "text-sub",
				children: count
			})
		]
	}), children] });
}
function List({ children }) {
	return import_jsx_runtime.jsx("ul", {
		className: "overflow-hidden rounded-2xl border border-edge bg-surface",
		children
	});
}
function Nothing({ hasProjects, isCertain, since }) {
	if (!hasProjects) return import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: "No projects yet",
		children: "The tasks of your projects will be listed here once a project is on the dashboard."
	});
	return isCertain ? import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: since === null ? "Nothing is running" : `Nothing ran at ${since}`,
		children: "A task is listed here from its start to its end, with its last checkpoint."
	}) : import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: "No running task is known",
		children: "Some tasks may be missing here, for the reason below."
	});
}
var names = new Intl.ListFormat("en");
function Missing$1({ work: { gaps, unconfirmed }, projectId }) {
	const old = useOld(projectId);
	const now = useNow();
	const namesOf = (isRead) => names.format(gaps.filter((gap) => gap.isRead === isRead).map(({ name }) => name));
	const partly = namesOf(true);
	const unread = namesOf(false);
	return import_jsx_runtime.jsxs("div", {
		className: "mt-4 flex flex-col gap-1.5 text-compact text-sub empty:hidden",
		children: [
			old.map(({ id, name, since }) => import_jsx_runtime.jsxs("p", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Old data:"
				}),
				" ",
				name,
				" could not be read again. Its tasks are as of ",
				clockTime(Date.parse(since), now),
				"."
			] }, id)),
			unread === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Not read:"
				}),
				" ",
				unread,
				". Tasks there are missing from this list."
			] }),
			partly === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				"This list may be incomplete: not every task report of ",
				partly,
				" could be read."
			] }),
			unconfirmed === 0 ? null : import_jsx_runtime.jsx("p", { children: unconfirmed === 1 ? "1 more task began and has not reported for an hour or more. It may have ended." : `${String(unconfirmed)} more tasks began and have not reported for an hour or more. They may have ended.` })
		]
	});
}
function RunningTabs({ current }) {
	const { project } = useParameters();
	return import_jsx_runtime.jsxs(Tabs, {
		label: "Running work",
		children: [import_jsx_runtime.jsx(Tab, {
			isCurrent: current === "/running",
			to: linkTo("/running", { project }),
			children: "Now"
		}), import_jsx_runtime.jsx(Tab, {
			isCurrent: current === "/timeline",
			to: linkTo("/timeline", { project }),
			children: "Timeline"
		})]
	});
}
function RunningPanel() {
	const work = useWork(null);
	const isCertain = useIsComplete(work, null);
	const rows = [
		...work.quiet,
		...work.running,
		...work.waiting.filter(({ isRunning }) => isRunning)
	];
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [rows.length === 0 ? import_jsx_runtime.jsx("p", { children: isCertain ? "Nothing is running." : "No running task is known." }) : import_jsx_runtime.jsx("ul", {
		className: "flex flex-col gap-1.5",
		children: rows.map((one) => import_jsx_runtime.jsx(PanelRow, { work: one }, one.key))
	}), import_jsx_runtime.jsx(Missing$1, {
		projectId: null,
		work
	})] });
}
// client/settings/index.tsx
function SettingsScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Settings",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "settings",
			title: "Settings are not here yet",
			children: "You will change how the dashboard works here."
		})
	});
}
// client/timeline/index.tsx
function TimelineScreen() {
	const isPhone = useIsPhone();
	return import_jsx_runtime.jsx(Screen, {
		title: isPhone ? "Running" : "Timeline",
		top: isPhone ? import_jsx_runtime.jsx(RunningTabs, { current: "/timeline" }) : null,
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "clock",
			title: "The Timeline is not here yet",
			children: "You will see here when each slice was planned, built, reviewed and merged."
		})
	});
}
function SliceScreen() {
	const { project: id, slice } = useParameters();
	const project = useProject(id)?.data;
	const found = project?.state === "available" ? project.slices.find(({ ref }) => ref === slice) : void 0;
	return import_jsx_runtime.jsx(Screen, {
		place: project?.name ?? null,
		title: found === void 0 ? "Slice" : `Slice ${found.id}`,
		children: import_jsx_runtime.jsxs(EmptyState, {
			icon: "clock",
			title: "Slices are not here yet",
			children: [
				"You will see the phases and tasks of ",
				found?.title ?? "a slice",
				" here."
			]
		})
	});
}
// client/shell/counts.ts
function runningCount(overview) {
	if (overview === null) return {
		text: "–",
		words: "Running tasks not known yet",
		isSome: false
	};
	const { coverage, verified } = overview.data.activeCount;
	return coverage === "complete" || overview.data.projects.length === 0 ? {
		text: String(verified),
		words: `${String(verified)} running`,
		isSome: verified > 0
	} : {
		text: `${String(verified)}+`,
		words: `At least ${String(verified)} running`,
		isSome: verified > 0
	};
}
// client/shell/desktop-bar.tsx
var VIEWS = [
	["/plan", "Plan"],
	["/list", "List"],
	["/board", "Board"],
	["/graph", "Graph"],
	["/timeline", "Timeline"]
];
function DesktopBar() {
	const path = usePath();
	const { project, plan, worktree } = useParameters();
	const server = useServer();
	const place = {
		project,
		plan,
		worktree
	};
	return import_jsx_runtime.jsxs("header", {
		className: "flex min-h-11.5 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-edge bg-surface px-3.5 py-1.5 compact:gap-x-2",
		children: [
			import_jsx_runtime.jsx("button", {
				className: "sr-only focus:not-sr-only focus:rounded-lg focus:bg-mint focus:px-3 focus:py-1.5 focus:font-semibold focus:text-on-fill",
				type: "button",
				onClick: () => {
					document.querySelector("h1")?.focus();
				},
				children: "Skip to the content"
			}),
			import_jsx_runtime.jsxs(Link, {
				className: "inline-flex min-h-7.5 items-center gap-1.5 text-sm font-bold tracking-tight",
				to: "/plans",
				children: ["Upshot", server === null ? null : import_jsx_runtime.jsxs("span", {
					className: "rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim compact:hidden",
					children: ["v", server.data.version.replace(/-.*/, "")]
				})]
			}),
			import_jsx_runtime.jsxs("nav", {
				"aria-label": "Project and plan",
				className: "flex min-w-0 items-center gap-1",
				children: [
					import_jsx_runtime.jsx(ProjectPicker, {}),
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "text-dim",
						children: "/"
					}),
					import_jsx_runtime.jsx(PlanPicker, {})
				]
			}),
			import_jsx_runtime.jsx(Tabs, {
				label: "Views",
				children: VIEWS.map(([to, name]) => import_jsx_runtime.jsx(Tab, {
					isCurrent: to === path,
					to: linkTo(to, place),
					children: name
				}, to))
			}),
			import_jsx_runtime.jsxs("div", {
				className: "ml-auto flex flex-wrap items-center gap-2 compact:gap-1",
				children: [
					import_jsx_runtime.jsx(NeedsYouLink, { isCurrent: path === "/needs-you" }),
					import_jsx_runtime.jsx(Running, {}),
					import_jsx_runtime.jsx(Capacity, {}),
					import_jsx_runtime.jsx(ConnectionButton, {}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/insights" ? "page" : void 0,
						"aria-label": "Insights",
						className: iconButtonClass,
						title: "Insights",
						to: "/insights",
						children: import_jsx_runtime.jsx(Icon, { name: "insights" })
					}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/settings" ? "page" : void 0,
						"aria-label": "Settings",
						className: iconButtonClass,
						title: "Settings",
						to: "/settings",
						children: import_jsx_runtime.jsx(Icon, { name: "settings" })
					})
				]
			})
		]
	});
}
var bare = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border border-transparent px-2.25 text-sub compact:gap-1 compact:px-1.5 hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
var picker = "inline-flex min-h-7.5 min-w-0 items-center gap-1 rounded-lg border border-transparent px-1.5 font-semibold hover:border-edge hover:bg-hover aria-expanded:border-edge aria-expanded:bg-hover";
var choice = "flex min-h-8 items-center gap-2 rounded-lg px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=true]:bg-mint/10 aria-[current=true]:font-semibold aria-[current=true]:text-mint";
function ProjectPicker() {
	const overview = useOverview();
	const view = useView();
	const { project } = useParameters();
	const projects = overview?.data.projects ?? [];
	const name = projects.find(({ id }) => id === project)?.name ?? "All projects";
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "label compact:sr-only",
				children: "Project"
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "max-w-56 truncate compact:max-w-40",
				children: name
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-3.5 text-dim",
				name: "down"
			})
		] }),
		buttonClass: picker,
		label: "Choose a project",
		children: [import_jsx_runtime.jsx(Link, {
			"aria-current": project === null ? "true" : void 0,
			className: choice,
			to: "/plans",
			children: "All projects"
		}), projects.map(({ id, name: one }) => import_jsx_runtime.jsx(Link, {
			"aria-current": id === project ? "true" : void 0,
			className: choice,
			to: linkTo(view ?? "/timeline", { project: id }),
			children: one
		}, id))]
	});
}
function PlanPicker() {
	const view = useView();
	const { project: id, plan, worktree } = useParameters();
	const project = useProject(id)?.data;
	if (project?.state !== "available" || project.planVersions.length === 0) return import_jsx_runtime.jsx("span", {
		className: "px-1.5 text-dim",
		children: id === null ? "No project chosen" : "No plans"
	});
	const open = findVersion(project.planVersions, plan, worktree);
	const title = open?.title ?? "All plans";
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: "Plan"
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "max-w-72 truncate compact:max-w-44",
				children: title
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-3.5 text-dim",
				name: "down"
			})
		] }),
		buttonClass: picker,
		label: "Choose a plan",
		children: [import_jsx_runtime.jsx(Link, {
			"aria-current": plan === null ? "true" : void 0,
			className: choice,
			to: linkTo(view ?? "/timeline", { project: id }),
			children: "All plans"
		}), project.planVersions.map((version) => {
			const { source } = version;
			const worktreeId = source.kind === "default" ? null : source.id;
			return import_jsx_runtime.jsxs(Link, {
				"aria-current": version === open ? "true" : void 0,
				className: choice,
				to: linkTo(view ?? "/plan", {
					project: id,
					plan: version.plan,
					worktree: worktreeId
				}),
				children: [import_jsx_runtime.jsx("span", {
					className: "min-w-0 flex-1",
					children: version.title
				}), source.kind === "default" ? null : import_jsx_runtime.jsx("span", {
					className: "max-w-32 truncate font-mono text-2xs font-normal text-dim",
					children: source.branch ?? "another worktree"
				})]
			}, `${version.plan} ${worktreeId ?? ""}`);
		})]
	});
}
function useView() {
	const path = usePath();
	return VIEWS.find(([view]) => view === path)?.[0] ?? null;
}
function NeedsYouLink({ isCurrent }) {
	const inbox = useInbox();
	const projects = useProjects();
	const count = inbox === null ? null : needsYou(inbox.data, projects).count;
	return import_jsx_runtime.jsx(Link, {
		"aria-current": isCurrent ? "page" : void 0,
		className: `inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border px-2.25 font-medium ${count === null || count === 0 ? "border-edge text-sub hover:text-ink" : "border-amber/50 bg-amber/12 text-amber hover:bg-amber/20"}`,
		to: "/needs-you",
		children: count === 0 ? "Nothing needs you" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: `size-3 rounded-full border-[1.5px] border-current ${count === null ? "" : "hatched"}`
			}),
			import_jsx_runtime.jsx("b", {
				className: "font-mono font-semibold",
				children: count ?? "–"
			}),
			" need you"
		] })
	});
}
function Running() {
	const { text, words, isSome } = runningCount(useOverview());
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(LiveDot, { isLive: isSome && isConnected }),
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: words
			}),
			import_jsx_runtime.jsxs("span", {
				"aria-hidden": "true",
				className: "inline-flex gap-1.75",
				children: [import_jsx_runtime.jsx("b", {
					className: "font-mono font-semibold text-ink",
					children: text
				}), import_jsx_runtime.jsx("span", {
					className: "compact:hidden",
					children: "running"
				})]
			})
		] }),
		buttonClass: bare,
		label: "Running tasks",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Running now"
		}), import_jsx_runtime.jsx(RunningPanel, {})]
	});
}
function Capacity() {
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsx(CapacityMeters, {}),
		buttonClass: bare,
		label: "Capacity",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Capacity left"
		}), import_jsx_runtime.jsx(CapacityPanel, {})]
	});
}
// client/shell/focus.ts
function useFocusAfterNavigation() {
	const { key } = useLocation();
	const type = useNavigationType();
	const leftBy = import_react.useRef(new Map());
	const last = import_react.useRef(key);
	import_react.useEffect(() => {
		if (last.current === key) return;
		last.current = key;
		if (document.activeElement !== document.body) return;
		const href = type === Action.Pop ? leftBy.current.get(key) : void 0;
		([...document.querySelectorAll("main a")].find((one) => one.getAttribute("href") === href) ?? document.querySelector("h1"))?.focus({ preventScroll: true });
	}, [key, type]);
	return ({ target }) => {
		const href = target instanceof Element ? target.closest("a")?.getAttribute("href") : null;
		if (href != null) leftBy.current.set(key, href);
	};
}
// client/shell/phone-tabs.tsx
function PhoneTabs() {
	const path = usePath();
	const inbox = useInbox();
	const projects = useProjects();
	const running = runningCount(useOverview());
	const quota = useQuota();
	const needs = inbox === null ? 0 : needsYou(inbox.data, projects).count;
	const isUsedUp = quota?.data.pools.some((pool) => bindingWindow(pool)?.remaining === 0) ?? false;
	if (path === null || PARENTS[path] !== null) return null;
	return import_jsx_runtime.jsxs("nav", {
		"aria-label": "Main",
		className: "sticky bottom-0 z-10 grid grid-cols-4 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)]",
		children: [
			import_jsx_runtime.jsx(PhoneTab, {
				badge: needs === 0 ? null : import_jsx_runtime.jsx(Badge, {
					className: "bg-amber",
					children: needs
				}),
				current: path === "/needs-you",
				icon: "inbox",
				name: "Needs you",
				note: needs === 0 ? null : String(needs),
				to: "/needs-you"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: running.isSome ? import_jsx_runtime.jsx(Badge, {
					className: "bg-mint",
					children: running.text
				}) : null,
				current: path === "/running" || path === "/timeline",
				icon: "pulse",
				name: "Running",
				note: running.isSome ? running.text : null,
				to: "/running"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: null,
				current: path === "/plans",
				icon: "document",
				name: "Plans",
				note: null,
				to: "/plans"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: isUsedUp ? import_jsx_runtime.jsx("span", { className: "absolute -top-1 -right-1 size-2.25 rounded-full bg-rose ring-2 ring-surface" }) : null,
				current: path === "/quota",
				icon: "gauge",
				name: "Quota",
				note: isUsedUp ? "a limit is used up" : null,
				to: "/quota"
			})
		]
	});
}
function PhoneTab({ to, name, icon, current, badge, note }) {
	return import_jsx_runtime.jsxs(Link, {
		"aria-current": current ? "page" : void 0,
		className: "flex min-h-14 flex-col items-center justify-center gap-0.5 text-sub aria-[current=page]:text-mint",
		to,
		children: [import_jsx_runtime.jsxs("span", {
			"aria-hidden": "true",
			className: "relative",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-6",
				name: icon
			}), badge]
		}), import_jsx_runtime.jsxs("span", {
			className: "text-xs font-semibold",
			children: [name, note === null ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only",
				children: [" ", note]
			})]
		})]
	});
}
function Badge({ className, children }) {
	return import_jsx_runtime.jsx("span", {
		className: `absolute -top-1.5 left-3.5 min-w-4.5 rounded-full px-1 text-center font-mono text-2xs/4.5 font-bold text-on-fill ring-2 ring-surface ${className}`,
		children
	});
}
var routes = [{
	path: "/",
	Component: Shell,
	ErrorBoundary: Broken,
	children: [
		{
			index: true,
			Component: FirstScreen
		},
		...Object.entries({
			"/needs-you": NeedsYouScreen,
			"/question": QuestionScreen,
			"/replies": RepliesScreen,
			"/running": RunningScreen,
			"/timeline": TimelineScreen,
			"/plans": PlansScreen,
			"/plan": PlanScreen,
			"/slice": SliceScreen,
			"/list": ListScreen,
			"/board": BoardScreen,
			"/graph": GraphScreen,
			"/quota": QuotaScreen,
			"/insights": InsightsScreen,
			"/settings": SettingsScreen
		}).map(([path, Component]) => ({
			path,
			Component
		})),
		{
			path: "*",
			Component: UnknownAddress
		}
	]
}];
function Shell() {
	const isPhone = useIsPhone();
	const rememberLink = useFocusAfterNavigation();
	return import_jsx_runtime.jsxs("div", {
		className: "flex min-h-dvh flex-col",
		onClickCapture: rememberLink,
		children: [
			isPhone ? null : import_jsx_runtime.jsx(DesktopBar, {}),
			import_jsx_runtime.jsx(Content, {}),
			isPhone ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(PhoneTabs, {}), import_jsx_runtime.jsx(ConnectionSheet, {})] }) : null,
			import_jsx_runtime.jsx(ConnectionStatus, {}),
			import_jsx_runtime.jsx(ScrollRestoration, { storageKey: "upshot.scroll" })
		]
	});
}
function Content() {
	const progress = useProgress();
	const overview = useOverview();
	const { project } = useParameters();
	const { pathname } = useLocation();
	if (pathname === "/") return import_jsx_runtime.jsx(Outlet, {});
	if (progress === "loading") return import_jsx_runtime.jsxs("main", {
		className: "flex-1",
		children: [import_jsx_runtime.jsx("h1", {
			className: "sr-only",
			tabIndex: -1,
			children: "Upshot"
		}), import_jsx_runtime.jsx(Loading, { children: "Loading your projects" })]
	});
	if (progress === "failed") return import_jsx_runtime.jsx(Screen, {
		title: "Upshot",
		children: import_jsx_runtime.jsx(ErrorState, {
			title: "Your projects could not be loaded",
			children: "The dashboard could not read any of them. It tries again by itself, and nothing was changed."
		})
	});
	if (project !== null && overview !== null && !overview.data.projects.some(({ id }) => id === project)) return import_jsx_runtime.jsx(Missing, {
		title: "This project is not on the dashboard",
		children: "It was removed, or the link is wrong."
	});
	return import_jsx_runtime.jsx(Outlet, {});
}
function FirstScreen() {
	return import_jsx_runtime.jsx(Navigate, {
		replace: true,
		to: useIsPhone() ? "/needs-you" : "/plans"
	});
}
function UnknownAddress() {
	return import_jsx_runtime.jsx(Missing, {
		title: "There is nothing at this address",
		children: "The link may be wrong, or from another version."
	});
}
function Missing({ title, children }) {
	return import_jsx_runtime.jsx(Screen, {
		title: "Not found",
		children: import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/plans"),
				children: "All projects"
			}),
			icon: "warning",
			title,
			children
		})
	});
}
function Broken() {
	return import_jsx_runtime.jsxs("main", {
		className: "mx-auto w-full max-w-xl p-4",
		children: [import_jsx_runtime.jsx("h1", {
			className: "sr-only",
			children: "Upshot"
		}), import_jsx_runtime.jsx(ErrorState, {
			title: "This page stopped working",
			onRetry: () => {
				location.reload();
			},
			children: "Your projects are not affected. Load the page again."
		})]
	});
}
// client/main.tsx
startSignIn();
installWorker();
var router = createBrowserRouter(routes);
var root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
import_client.createRoot(root).render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(SignInGate, { children: import_jsx_runtime.jsx(RouterProvider, { router }) }) }));
