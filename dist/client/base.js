import { n as __toESM } from "./rolldown-runtime.js";
import { C as config, S as uuid, _ as strictObject, a as datetime, b as union, c as boolean, d as json, f as lazy, g as record, h as object, i as useHookstate, l as discriminatedUnion, m as number, n as require_jsx_runtime, o as _enum, p as literal, r as hookstate, s as array, u as int, v as string, x as url, y as templateLiteral } from "./vendor.js";
import { n as require_react } from "./react-dom.js";
import { c as useLocation, i as useSearchParams, l as useNavigate, t as Link } from "./router.js";
// client/setup.ts
config({ jitless: true });
// client/page/index.ts
var import_react = __toESM(require_react(), 1);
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
function isSameSource(a, b) {
	return a.kind === "worktree" ? b.kind === "worktree" && a.id === b.id : b.kind === "default";
}
var planVersionSchema = object({
	plan: planNameSchema,
	source: planSourceSchema,
	title: string(),
	state: planStateSchema.nullable(),
	hash: hashSchema,
	textOnDefaultBranch: boolean().optional()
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
function paragraphKey({ headings, heading, hash, copy }) {
	return JSON.stringify([
		headings,
		heading,
		hash,
		copy
	]);
}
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
var planDocumentSchema = object({
	...planContentSchema.shape,
	projectId: hashSchema,
	source: planSourceSchema
});
strictObject({
	project: hashSchema,
	plan: planNameSchema,
	worktree: hashSchema.optional()
});
function plainText(nodes) {
	return nodes.map((node) => "children" in node ? plainText(node.children) : node.type === "break" ? " " : node.text).join("").trim();
}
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
var WINDOWS = new Map([
	["five_hour", "session"],
	["300 min", "session"],
	["seven_day", "week"],
	["10080 min", "week"],
	["weekly", "week"]
]);
function windowName(window) {
	return window === null ? "limit" : WINDOWS.get(window) ?? window;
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
var readerSettingsSchema = object({ readers: array(object({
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
// shared/settings.ts
var generalSchema = strictObject({
	timeZone: _enum(["local", "utc"]),
	openOnly: boolean(),
	view: _enum([
		"plan",
		"list",
		"board",
		"graph",
		"timeline"
	])
});
var DEFAULT_GENERAL = {
	timeZone: "local",
	openOnly: true,
	view: "timeline"
};
var revisionSchema = hashSchema.nullable();
var generalAnswerSchema = object({
	general: generalSchema,
	revision: revisionSchema,
	problem: string().nullable()
});
strictObject({
	general: generalSchema,
	revision: revisionSchema
});
var rules$1 = {
	strategy: string().nullable(),
	pin: json(),
	allow: json(),
	prefer: json()
};
var routingValuesSchema = strictObject({
	...rules$1,
	allowMetered: boolean().nullable(),
	maxCost: strictObject({
		amount: union([number(), string()]),
		currency: string()
	}).nullable(),
	override: strictObject({
		...rules$1,
		expiresAt: string().nullable()
	}).nullable()
});
var routingAnswerSchema = object({
	values: routingValuesSchema,
	exists: boolean(),
	revision: revisionSchema,
	problem: string().nullable()
});
strictObject({ values: routingValuesSchema });
strictObject({
	values: routingValuesSchema,
	revision: revisionSchema
});
strictObject({ revision: revisionSchema });
strictObject({ enabled: boolean() });
strictObject({ project: string().min(1).max(128) });
strictObject({ confirm: literal(true) });
var deletedSchema = object({ deleted: countSchema });
var LIMITS = {
	codex: ["300 min", "10080 min"],
	claude: ["five_hour", "seven_day"],
	antigravity: ["five_hour", "weekly"]
};
var allowanceSchema = discriminatedUnion("provider", [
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
strictObject({
	allowance: allowanceSchema,
	windows: array(strictObject({
		window: string(),
		remaining: number().min(0).max(100),
		resetAt: timeSchema.nullable()
	})).min(1).max(2)
});
var readingsSchema = object({
	readings: array(object({
		source: _enum([
			"codex",
			"claude",
			"antigravity",
			"manual"
		]),
		scope: scopeSchema,
		observedAt: timeSchema,
		isStale: boolean(),
		pools: array(object({
			id: string(),
			provider: providerSchema,
			name: string().nullable(),
			windows: array(object({
				window: string(),
				remaining: number(),
				resetAt: timeSchema.nullable()
			}))
		}))
	})),
	problem: string().nullable()
});
union([strictObject({
	source: readingsSchema.shape.readings.element.shape.source,
	scope: scopeSchema
}), strictObject({ all: literal(true) })]);
// shared/server.ts
var serverSectionSchema = object({
	runId: uuid(),
	version: string().min(1),
	build: string().regex(/^[0-9a-f]{12}$/),
	ready: boolean(),
	startedAt: timeSchema,
	settings: object({
		general: generalSchema,
		changes: int().nonnegative()
	}).optional()
});
var pairingSchema = discriminatedUnion("kind", [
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
strictObject({
	name: lineSchema(60),
	code: string().max(64)
});
var phoneStatus = object({
	enabled: boolean(),
	online: boolean(),
	address: string().nullable(),
	problem: string().nullable(),
	change: string().nullable()
});
var devicesSectionSchema = object({
	phone: phoneStatus.optional(),
	pairing: pairingSchema.optional(),
	devices: array(object({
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
	keepSignIn(signInSchema.parse(await readAnswer(await send("POST", "/api/sign-in", {
		body: { ticket },
		deadline: AbortSignal.timeout(DEADLINE)
	}))));
}
async function pairPhone(code, name) {
	const response = await send("POST", "/api/pair", {
		body: {
			code,
			name
		},
		deadline: AbortSignal.timeout(DEADLINE)
	});
	if (response.status === 404) throw new ConnectionProblem("refused", "not-found");
	keepSignIn(signInSchema.parse(await readAnswer(response)));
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
function keepSignIn(answer) {
	localStorage.setItem(SIGN_IN, JSON.stringify(answer));
	removeEventListener("storage", removeLateSave);
}
function deleteSaved() {
	addEventListener("storage", removeLateSave);
	localStorage.removeItem(SIGN_IN);
	for (const name of Object.keys(localStorage)) if (name.startsWith(SAVED)) localStorage.removeItem(name);
}
function removeLateSave(event) {
	const { key, newValue, storageArea } = event;
	if (storageArea !== localStorage || key === null || newValue === null || !key.startsWith(SAVED)) return;
	if (isSignedIn()) removeEventListener("storage", removeLateSave);
	else if (key !== SIGN_IN) localStorage.removeItem(key);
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
// client/zone/index.ts
var chosen;
function showTimesIn(zone) {
	chosen = zone === "utc" ? "UTC" : void 0;
}
function shownZone() {
	return chosen;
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
	const server = sections.find(({ name }) => name === "server");
	if (server !== void 0) applyZone(server);
	held.sections.set(Object.fromEntries(sections.map((section) => [section.name, section])));
}
function replaceOne(section) {
	if (section.name !== "overview") {
		applyZone(section);
		held.sections.merge({ [section.name]: section });
		return;
	}
	const listed = new Set(section.data.projects.map(({ id }) => `project:${id}`));
	replaceAll([...currentSections().filter(({ name }) => name !== "overview" && (!name.startsWith("project:") || listed.has(name))), section]);
}
function applyZone(section) {
	if (section.name === "server") showTimesIn(section.data.settings?.general.timeZone ?? DEFAULT_GENERAL.timeZone);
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
	useGeneral();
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
function useDevices() {
	const section = useSection("devices");
	return section?.name === "devices" ? section : null;
}
function useServer() {
	const section = useSection("server");
	return section?.name === "server" ? section : null;
}
function useGeneral() {
	return useServer()?.data.settings?.general ?? DEFAULT_GENERAL;
}
function useSettingsVersion() {
	return useServer()?.data.settings?.changes ?? 0;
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
// client/data/answer.ts
function useAnswer(path, schema, version) {
	const isConnected = useIsConnected();
	const [held, setHeld] = import_react.useState({
		data: null,
		problem: null
	});
	const asked = import_react.useRef(0);
	const reload = import_react.useCallback(async () => {
		asked.current += 1;
		const own = asked.current;
		try {
			const data = await ask("GET", path, schema);
			if (own === asked.current) setHeld({
				data,
				problem: null
			});
			return data;
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			if (own === asked.current) setHeld(({ data }) => ({
				data,
				problem: error
			}));
			return null;
		}
	}, [path, schema]);
	const accept = import_react.useCallback((data) => {
		asked.current += 1;
		setHeld({
			data,
			problem: null
		});
	}, []);
	import_react.useEffect(() => {
		if (isConnected) reload();
	}, [
		isConnected,
		reload,
		version
	]);
	return {
		...held,
		reload,
		accept
	};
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
// client/data/live.ts
var SECOND$1 = 1e3;
var SILENCE = 40 * SECOND$1;
var FRESH = 20 * SECOND$1;
var LONGEST_PAUSE = 30 * SECOND$1;
var HIDDEN_FOR = 60 * SECOND$1;
var CLOCK_STEP = 10 * SECOND$1;
var SAVE_AFTER = 5 * SECOND$1;
var SAVE_AGAIN = 60 * SECOND$1;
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
		const pause = this.#failures === 0 ? 0 : Math.min(LONGEST_PAUSE, SECOND$1 * 2 ** (this.#failures - 1));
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
function Field({ label, isLabelHidden = false, hint = null, error = null, children }) {
	const id = import_react.useId();
	const described = [...hint === null ? [] : [`${id}-hint`], ...error === null ? [] : [`${id}-error`]].join(" ");
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-1.5",
		children: [
			import_jsx_runtime.jsx("label", {
				className: isLabelHidden ? "sr-only" : "font-semibold text-sub phone:text-sm",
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
var PROVIDERS$1 = {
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
	return PROVIDERS$1[provider].name;
}
function ProviderMark({ provider }) {
	const { name, color, shape } = PROVIDERS$1[provider];
	return import_jsx_runtime.jsx("svg", {
		"aria-label": name,
		className: `inline-block size-3 flex-none phone:size-[0.9375rem] ${color}`,
		role: "img",
		viewBox: "0 0 16 16",
		children: shape
	});
}
var STAGES = {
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
	const { name, color, look } = STAGES[stage];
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
function Notice({ icon, title, level = 3, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "w-full rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3",
		children: [import_jsx_runtime.jsxs(level === 2 ? "h2" : "h3", {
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
function Choice({ label, options, value, onChange }) {
	return import_jsx_runtime.jsx("div", {
		"aria-label": label,
		className: `${frame} max-w-full flex-wrap`,
		role: "group",
		children: options.map((option) => import_jsx_runtime.jsx("button", {
			"aria-pressed": option.value === value,
			className: `${tab} aria-pressed:bg-elev aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:inset-ring aria-pressed:inset-ring-edge-strong`,
			type: "button",
			onClick: () => {
				onChange(option.value);
			},
			children: option.label
		}, option.value))
	});
}
// shared/duration.ts
var MINUTE$1 = 6e4;
var HOUR$1 = 60 * MINUTE$1;
var DAY$1 = 24 * HOUR$1;
function shortDuration(milliseconds) {
	if (milliseconds < MINUTE$1) return "less than a minute";
	if (milliseconds < HOUR$1) return `${String(Math.floor(milliseconds / MINUTE$1))}m`;
	if (milliseconds < DAY$1) return `${String(Math.floor(milliseconds / HOUR$1))}h`;
	return `${String(Math.floor(milliseconds / DAY$1))}d`;
}
function longDuration(milliseconds, brief = false) {
	if (brief && milliseconds < MINUTE$1) return "<1m";
	if (milliseconds < HOUR$1) return shortDuration(milliseconds);
	if (milliseconds < DAY$1) return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % HOUR$1 / MINUTE$1)).padStart(2, "0")}m`;
	return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % DAY$1 / HOUR$1))}h`;
}
// client/ui/time.ts
function clockTime(time, now) {
	const moment = new Date(time);
	const timeZone = shownZone();
	const clock = moment.toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone
	});
	if (dayOf(moment) === dayOf(new Date(now))) return clock;
	return `${moment.toLocaleDateString("en-GB", {
		weekday: "short",
		day: "numeric",
		month: "short",
		timeZone
	})}, ${clock}`;
}
function dayOf(moment) {
	return moment.toLocaleDateString("en-GB", { timeZone: shownZone() });
}
// client/frame/answered.tsx
function Answered({ answer, title, children }) {
	const isConnected = useIsConnected();
	const { data, problem, reload } = answer;
	const retry = async () => {
		await reload();
	};
	if (problem?.code === "not-found") return import_jsx_runtime.jsx(EmptyState, {
		icon: "computer",
		title: "Only on your PC",
		children: "Open the dashboard on the PC that Upshot runs on to see this."
	});
	if (data !== null) return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [problem?.reason === "refused" ? import_jsx_runtime.jsx(ErrorState, {
		title: `${title} could not be read again`,
		onRetry: retry,
		children: "What you see is from before."
	}) : null, children(data)] });
	if (!isConnected) return import_jsx_runtime.jsx(Notice, {
		icon: "offline",
		title: `${title} cannot be shown now`,
		children: "The server on your PC does not answer. This comes by itself once it does."
	});
	if (problem === null) return import_jsx_runtime.jsx(Loading, { children: `Loading ${title.slice(0, 1).toLowerCase()}${title.slice(1)}` });
	return import_jsx_runtime.jsx(ErrorState, {
		title: `${title} could not be read`,
		onRetry: retry,
		children: "Nothing was changed."
	});
}
// client/sign-in/pair.tsx
var STEPS$1 = [
	import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"On your PC, open Upshot and go to ",
		import_jsx_runtime.jsx("b", {
			className: "text-ink",
			children: "Settings, Devices"
		}),
		"."
	] }),
	import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"Choose ",
		import_jsx_runtime.jsx("b", {
			className: "text-ink",
			children: "Pair a device"
		}),
		". A code appears."
	] }),
	import_jsx_runtime.jsx(import_jsx_runtime.Fragment, { children: "Enter it here. It works once and lasts 2 minutes." })
];
function PairPhone() {
	const [code, setCode] = import_react.useState("");
	const [name, setName] = import_react.useState("My phone");
	const [busy, setBusy] = import_react.useState(false);
	const [error, setError] = import_react.useState("");
	const pair = async () => {
		if (busy) return;
		if (code.length !== 6) {
			setError("Enter all six characters shown on the PC.");
			return;
		}
		setBusy(true);
		setError("");
		try {
			await pairPhone(code, name.trim() || "My phone");
			startLive();
		} catch (problem) {
			if (problem instanceof ConnectionProblem && problem.reason === "refused") setError(problem.code === "not-found" ? "That code expired or was used. Ask for a new code on your PC." : problem.message);
			else setError("Can’t reach your PC. Check Tailscale and try again.");
			setBusy(false);
		}
	};
	return import_jsx_runtime.jsxs("main", {
		className: "mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6 text-[0.9375rem]",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex items-center gap-2 text-lg font-bold tracking-tight text-sub",
				children: [import_jsx_runtime.jsx(Icon, { name: "computer" }), "Upshot"]
			}),
			import_jsx_runtime.jsx("h1", {
				className: "text-[1.6875rem] leading-tight font-bold tracking-tight",
				children: "Pair with your PC"
			}),
			import_jsx_runtime.jsx("ol", {
				className: "grid gap-2.5 text-sub",
				children: STEPS$1.map((step, index) => import_jsx_runtime.jsxs("li", {
					className: "flex items-start gap-3",
					children: [import_jsx_runtime.jsx("span", {
						className: "grid size-6 shrink-0 place-items-center rounded-full border border-edge-strong font-mono text-xs font-semibold text-ink",
						children: index + 1
					}), import_jsx_runtime.jsx("span", { children: step })]
				}, index))
			}),
			import_jsx_runtime.jsxs("form", {
				className: "flex flex-1 flex-col gap-4",
				onSubmit: (event) => {
					event.preventDefault();
					pair();
				},
				children: [
					import_jsx_runtime.jsx(Field, {
						label: "Pairing code",
						children: (control) => import_jsx_runtime.jsx("input", {
							...control,
							className: control.className + " h-16 bg-surface! text-center font-mono text-2xl! font-bold tracking-[0.3em]",
							value: code,
							autoComplete: "one-time-code",
							autoCapitalize: "characters",
							autoCorrect: "off",
							spellCheck: false,
							placeholder: "· · · · · ·",
							onChange: (event) => {
								setCode(event.target.value.toUpperCase().replaceAll(/\s/g, "").slice(0, 6));
							}
						})
					}),
					error ? import_jsx_runtime.jsx("p", {
						className: "text-sm text-rose",
						role: "alert",
						children: error
					}) : null,
					import_jsx_runtime.jsx(Field, {
						label: "Name for this phone",
						children: (control) => import_jsx_runtime.jsx("input", {
							...control,
							maxLength: 60,
							autoComplete: "off",
							value: name,
							onChange: (event) => {
								setName(event.target.value);
							}
						})
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-compact text-sub",
						children: "Pairing works on your private network only. This phone can read, comment and answer. Devices, providers and settings stay on the PC, where you can remove this phone at any time."
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-compact text-sub",
						children: "To install Upshot, choose Share in Safari on iPhone or open the Chrome menu on Android. Choose Add to Home Screen."
					}),
					import_jsx_runtime.jsx(Button, {
						type: "submit",
						tone: "primary",
						className: "mt-auto min-h-12",
						pending: busy,
						children: "Pair"
					})
				]
			})
		]
	});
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
	if (ticket !== null && !PAGE.isPhoneListener) try {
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
		case "sign-in-needed":
			if (PAGE.isPhoneListener) return import_jsx_runtime.jsx(PairPhone, {});
			return import_jsx_runtime.jsx(SignInAgain, {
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
		children: useIsDemo() ? "upshot dashboard --demo" : "upshot dashboard"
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
		item: search.get("item"),
		of: search.get("of"),
		question: search.get("question"),
		comment: search.get("comment"),
		section: search.get("section"),
		show: ["merged", "open"].find((one) => one === search.get("show")) ?? null,
		status: search.get("status")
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
// client/frame/first-view.ts
function useFirstView() {
	const { view } = useGeneral();
	return `/${view}`;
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
// shared/insights.ts
var shareSchema = number().min(0).max(1);
var candidateSchema = object({
	model: string(),
	samples: countSchema,
	accepted: countSchema,
	cancelled: countSchema,
	broken: countSchema,
	interval: object({
		lower: shareSchema,
		upper: shareSchema
	}).nullable()
});
var learningGroupSchema = object({
	role: string(),
	taskClass: string(),
	difficulty: string(),
	host: string().nullable(),
	reason: _enum([
		"disabled",
		"fewer-than-two-candidates",
		"insufficient-samples",
		"overlapping-intervals",
		"higher-first-pass-acceptance"
	]),
	preferred: string().nullable(),
	candidates: array(candidateSchema)
});
var learningSchema = object({
	enabled: boolean(),
	chosen: boolean(),
	total: countSchema,
	minSamples: countSchema,
	projects: array(object({
		id: string(),
		count: countSchema
	})),
	groups: array(learningGroupSchema),
	problem: string().nullable()
});
var filterSchema = record(string(), string());
var costSchema = object({
	amount: number(),
	currency: string()
});
var rules = {
	strategy: string().nullable(),
	pin: filterSchema.nullable(),
	allow: array(filterSchema),
	prefer: array(filterSchema)
};
var limitsSchema = object({
	allowMetered: boolean().nullable(),
	maxCost: costSchema.nullable()
});
var layerSchema = object({
	...rules,
	limits: limitsSchema,
	override: object({
		...rules,
		expiresAt: timeSchema
	}).nullable()
});
var fileSchema = object({
	layer: layerSchema.nullable(),
	problem: string().nullable()
});
var policySchema = object({
	personal: fileSchema,
	projects: array(object({
		id: string(),
		name: string(),
		...fileSchema.shape,
		limits: limitsSchema,
		hasTwoCurrencies: boolean()
	}))
});
var profileSchema = object({
	host: string(),
	provider: providerSchema,
	family: string(),
	role: string(),
	quality: number(),
	isDefault: boolean()
});
var insightsSchema = object({
	learning: learningSchema,
	policy: policySchema,
	profiles: array(profileSchema)
});
// shared/timeline/milestones.ts
var KINDS = [
	"pr-opened",
	"ci-green",
	"pr-merged",
	"plan-finished"
];
var TOO_CLOSE = .025;
function idOf({ kind, at, plan, sliceRef, prNumber }) {
	return [
		kind,
		Date.parse(at),
		sliceRef ?? plan ?? "",
		prNumber ?? ""
	].join(" ");
}
function milestonesIn(milestones, window, plan) {
	return milestones.filter((milestone) => plan === null || milestone.plan === plan).map((milestone) => ({
		...milestone,
		id: idOf(milestone),
		time: Date.parse(milestone.at)
	})).filter(({ time }) => time >= window.from && time <= window.to).sort((a, b) => a.time - b.time || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.id.localeCompare(b.id));
}
function cluster(pins, { from, to }) {
	const groups = [];
	for (const pin of pins) {
		const group = groups.at(-1);
		const last = group?.at(-1);
		if (group !== void 0 && last !== void 0 && pin.time - last.time <= (to - from) * TOO_CLOSE) group.push(pin);
		else groups.push([pin]);
	}
	return groups.flatMap((items) => {
		const [first] = items;
		if (first === void 0) return [];
		return [{
			items,
			primary: items.reduce((best, pin) => KINDS.indexOf(pin.kind) >= KINDS.indexOf(best.kind) ? pin : best, first),
			time: items.reduce((sum, { time }) => sum + time, 0) / items.length
		}];
	});
}
// shared/timeline/questions.ts
function answeredBy(inbox) {
	return repliesWith(inbox, (state) => state !== "outdated");
}
function repliesWith(inbox, wants) {
	return new Set(inbox?.replies.flatMap(({ state, target }) => target.kind === "question" && wants(state) ? [target.questionId] : []));
}
var ORDER$1 = [
	"answer",
	"answer-again",
	"chat",
	"wait"
];
function openQuestions(inbox, projectId, sliceRef) {
	const replied = answeredBy(inbox);
	const outdated = repliesWith(inbox, (state) => state === "outdated");
	const nextOf = ({ id, answerIn }) => {
		if (replied.has(id)) return "wait";
		if (answerIn === "chat") return "chat";
		return outdated.has(id) ? "answer-again" : "answer";
	};
	return (inbox?.questions ?? []).filter((question) => question.state === "open" && question.projectId === projectId && question.sliceRef === sliceRef).map((question) => ({
		question,
		next: nextOf(question)
	})).sort((a, b) => ORDER$1.indexOf(a.next) - ORDER$1.indexOf(b.next) || Date.parse(a.question.askedAt) - Date.parse(b.question.askedAt));
}
function waitingLabel(on) {
	return on === "you" ? "Waiting on you" : "Reply not read yet";
}
function waitingOn(inbox, projectId, slice) {
	if (slice.state === "merged" || slice.state === "superseded" || slice.state === "not kept") return null;
	const first = openQuestions(inbox, projectId, slice.ref)[0];
	return first === void 0 ? null : {
		id: first.question.id,
		label: waitingLabel(first.next === "wait" ? "reply" : "you")
	};
}
// shared/timeline/work.ts
var MINUTE = 6e4;
var HOUR = 60 * MINUTE;
var DAY = 24 * HOUR;
function timeOf(text) {
	return text === null || text === void 0 ? null : Date.parse(text);
}
function isSession(task) {
	return task.role === "Session";
}
function isRunning(task) {
	return task.active && task.evidence === "current";
}
function spanOf(task) {
	const from = timeOf(task.startedAt);
	if (from === null) return null;
	const open = isRunning(task) ? 1e400 : task.evidence === "unverified" ? null : timeOf(task.reportedAt);
	const to = timeOf(task.endedAt) ?? open;
	return to === null || to < from ? null : {
		from,
		to
	};
}
function before(span, end) {
	return span.from >= end ? null : {
		from: span.from,
		to: Math.min(span.to, end)
	};
}
function lastNote(tasks) {
	const said = tasks.filter(({ note }) => note !== null);
	const when = ({ noteAt }) => timeOf(noteAt) ?? -1e400;
	return said.reduce((last, task) => last === null || when(task) > when(last) ? task : last, null);
}
var PROVIDERS = [
	["codex", /\b(?:codex|openai|chatgpt|astra|terra|luna|sol)\b|gpt[-_ ]?\d/i],
	["claude", /\b(?:claude|anthropic|opus|sonnet|haiku|fable)\b/i],
	["antigravity", /\b(?:antigravity|gemini|google|neon|hydrogen|carbon)\b/i]
];
function providerOf({ poolIds, harness, subscription, model, source }) {
	for (const text of [
		...poolIds,
		harness,
		subscription,
		model,
		source
	]) {
		const found = PROVIDERS.find(([, pattern]) => text !== null && pattern.test(text));
		if (found !== void 0) return found[0];
	}
	return "other";
}
function modelName(raw) {
	const name = raw.trim().replace(/^(?:openai|anthropic|google|codex|claude|antigravity):/i, "");
	if (!/[-_]/.test(name)) return name === name.toLowerCase() ? capitalized(name) : name;
	return name.replace(/[-_]\d{8}$/, "").replace(/(?<=\b\d+)[-_](?=\d+(?:[-_]|$))/g, ".").replace(/^gpt[-_](?=\d)/i, "GPT:").split(/[-_]+/).map(capitalized).join(" ").replace(/^GPT:/, "GPT-");
}
function capitalized(word) {
	return word === "gpt" ? "GPT" : word.charAt(0).toUpperCase() + word.slice(1);
}
// shared/timeline/segments.ts
var RANK = {
	waiting: 6,
	review: 5,
	implementation: 4,
	planning: 3,
	failed: 2,
	"in-progress": 1,
	merged: 1
};
var LONG_WAIT = 15 * MINUTE;
function waitsOf(inbox, projectId) {
	const waits = new Map();
	const replied = answeredBy(inbox);
	for (const question of inbox?.questions ?? []) {
		const { sliceRef, state } = question;
		if (question.projectId !== projectId || sliceRef === null) continue;
		const isOpen = state === "open";
		const to = isOpen ? 1e400 : timeOf(question.closedAt);
		if (to === null) continue;
		const waitsFor = !isOpen ? null : replied.has(question.id) ? "reply" : "you";
		waits.set(sliceRef, [...waits.get(sliceRef) ?? [], {
			from: Date.parse(question.askedAt),
			to,
			waitsFor
		}]);
	}
	return waits;
}
function isClosed({ state }) {
	return state === "not kept" || state === "superseded";
}
function mergeTime(slice) {
	return slice.state === "merged" ? timeOf(slice.mergedAt) : null;
}
function phaseOf({ state, role }) {
	if (state === "failed" || state === "cancelled") return "failed";
	if (role === "Review") return "review";
	return role === "Planning" ? "planning" : "implementation";
}
function sliceSegments(slice, linked, assignments, waits = []) {
	const mergedAt = mergeTime(slice);
	const end = mergedAt ?? 1e400;
	const isOver = isClosed(slice) || slice.state === "merged";
	const tasks = linked.filter((task) => !isSession(task));
	const part = (span, phase, more = {}) => {
		const inside = span === null ? null : before(span, end);
		return inside === null ? [] : [{
			...inside,
			phase,
			waitsFor: null,
			rank: RANK[phase],
			task: null,
			...more
		}];
	};
	const work = tasks.flatMap((task) => part(spanOf(task), phaseOf(task), { task }));
	const asked = waits.flatMap((wait) => wait.to === 1e400 && isOver && mergedAt === null ? [] : part(wait, "waiting", {
		waitsFor: wait.waitsFor,
		rank: rankOf(wait)
	}));
	const known = work.length > 0 ? part(gapAfter(slice, tasks, assignments), "waiting", { rank: 0 }) : recorded(slice, mergedAt).flatMap(({ phase, ...span }) => part(span, phase));
	return joined([
		...work,
		...asked,
		...known
	]);
}
function rankOf({ waitsFor }) {
	return RANK.waiting + (waitsFor === "you" ? 2 : waitsFor === "reply" ? 1 : 0);
}
function recorded(slice, mergedAt) {
	const from = timeOf(slice.startedAt);
	if (from === null) return [];
	if (mergedAt !== null) return [{
		phase: "merged",
		from,
		to: mergedAt
	}];
	return slice.state === "in progress" ? [{
		phase: "in-progress",
		from,
		to: 1e400
	}] : [];
}
function gapAfter(slice, tasks, assignments) {
	const mergedAt = mergeTime(slice);
	if (assignments === "stale" || assignments === "unavailable" || slice.state === "proposed" || isClosed(slice)) return null;
	if (slice.state === "merged" && mergedAt === null) return null;
	if (tasks.some(({ active }) => active)) return null;
	const end = mergedAt ?? 1e400;
	const started = tasks.filter(({ startedAt }) => (timeOf(startedAt) ?? -1e400) < end);
	const finished = started.flatMap((task) => {
		const span = task.state === "completed" ? spanOf(task) : null;
		return span === null ? [] : [{
			task,
			to: Math.min(span.to, end)
		}];
	});
	if (finished.length === 0) return null;
	const last = Math.max(...finished.map(({ to }) => to));
	const isCertain = finished.every(({ task, to }) => to < last || task.endedAt !== null && task.evidence === "current");
	const isFailed = started.some((task) => phaseOf(task) === "failed" && stopOf(task) >= last);
	return isCertain && !isFailed && end > last ? {
		from: last,
		to: end
	} : null;
	function stopOf(task) {
		const known = [timeOf(task.startedAt), timeOf(task.endedAt) ?? spanOf(task)?.to ?? null].filter((time) => time !== null);
		return known.length === 0 ? 1e400 : Math.min(Math.max(...known), end);
	}
}
function joined(parts) {
	const moments = [...new Set(parts.flatMap(({ from, to }) => [from, to]))].sort((a, b) => a < b ? -1 : 1);
	const segments = [];
	for (const [index, from] of moments.entries()) {
		const to = moments[index + 1];
		if (to === void 0) break;
		const here = parts.filter((part) => part.from <= from && part.to >= to);
		const [first, ...others] = here;
		if (first === void 0) continue;
		const shown = others.reduce((best, part) => part.rank > best.rank || part.rank === best.rank && part.from > best.from ? part : best, first);
		const running = here.flatMap(({ phase, task }) => phase === shown.phase && task !== null && isRunning(task) ? [task] : []);
		add(segments, {
			from,
			to,
			phase: shown.phase,
			waitsFor: shown.waitsFor,
			isGrowing: to === 1e400 && running.length > 0,
			isQuiet: to === 1e400 && running.length > 0 && running.every(({ quietSince }) => quietSince !== null),
			runs: shown.task === null ? [] : [{
				from,
				to,
				provider: providerOf(shown.task),
				model: shown.task.model,
				taskIds: [shown.task.id]
			}]
		});
	}
	return segments;
}
function add(segments, next) {
	const last = segments.at(-1);
	if (last?.to !== next.from || last.phase !== next.phase || last.waitsFor !== next.waitsFor) {
		segments.push(next);
		return;
	}
	Object.assign(last, {
		to: next.to,
		isGrowing: next.isGrowing,
		isQuiet: next.isQuiet
	});
	const run = last.runs.at(-1);
	for (const later of next.runs) if (run?.provider === later.provider && run.model === later.model) Object.assign(run, {
		to: later.to,
		taskIds: [...new Set([...run.taskIds, ...later.taskIds])]
	});
	else last.runs.push(later);
}
function lasted(segments, at, counts) {
	return segments.filter(counts).reduce((sum, { from, to }) => sum + Math.max(0, Math.min(to, at) - from), 0);
}
function workedFor(segments, at) {
	return lasted(segments, at, ({ phase }) => phase === "planning" || phase === "implementation" || phase === "review");
}
function waitedFor(segments, at) {
	return lasted(segments.slice(-1), at, ({ phase }) => phase === "waiting");
}
function isLongWait(segments, at) {
	const waited = waitedFor(segments, at);
	const worked = workedFor(segments, at);
	return waited >= LONG_WAIT || worked > 0 && waited > worked;
}
// shared/timeline/stage.ts
var ORDER = [
	"review",
	"implementation",
	"planning"
];
function stageOf(slice, tasks, segments) {
	const only = (stage) => ({
		stage,
		since: null,
		waitsFor: null
	});
	if (slice.state === "merged") return only("merged");
	if (isClosed(slice)) return only("closed");
	const last = segments.at(-1);
	if (last?.to === 1e400 && last.phase !== "merged") return {
		stage: last.phase,
		since: last.from,
		waitsFor: last.waitsFor
	};
	const running = new Set(tasks.filter((task) => isRunning(task) && !isSession(task)).map(phaseOf));
	const untimed = ORDER.find((phase) => running.has(phase));
	if (untimed !== void 0) return only(untimed);
	if (slice.state === "proposed") return only("not-started");
	if (last?.phase === "failed") return only("failed");
	return only(slice.state === "in progress" || segments.length > 0 ? "in-progress" : "not-started");
}
function showsTasks({ title }, tasks) {
	const own = tasks.filter((task) => !isSession(task));
	return own.length > 1 || own.some((task) => task.title !== title);
}
function foldedTask(slice, tasks) {
	return showsTasks(slice, tasks) ? null : tasks[0] ?? null;
}
// shared/timeline/plans.ts
function timelineOf(project, inbox) {
	const known = new Set(project.slices.map(({ ref }) => ref));
	const isLinked = (task) => !isSession(task) && task.sliceRef !== null && known.has(task.sliceRef);
	const tasks = Map.groupBy(sorted(project.tasks), (task) => isLinked(task) ? task.sliceRef : null);
	const waits = waitsOf(inbox, project.id);
	const slices = Map.groupBy(project.slices, ({ plan }) => plan);
	const nodeOf = (slice) => {
		const own = tasks.get(slice.ref) ?? [];
		const segments = sliceSegments(slice, own, project.sources.assignments, waits.get(slice.ref));
		const times = [
			...own.map(latestOf),
			timeOf(slice.mergedAt),
			timeOf(slice.startedAt),
			timeOf(slice.authorizedAt)
		];
		return {
			slice,
			tasks: own,
			segments,
			mergedAt: mergeTime(slice),
			isRunning: own.some(isRunning),
			latest: latest(times),
			...stageOf(slice, own, segments)
		};
	};
	return {
		plans: project.plans.map((plan) => {
			const own = slices.get(plan.name) ?? [];
			const nodes = own.map(nodeOf);
			const isComplete = isPlanComplete(plan, own);
			return {
				name: plan.name,
				plan,
				slices: nodes,
				isComplete,
				isRunning: nodes.some((node) => node.isRunning),
				completedAt: isComplete ? timeOf(plan.completedAt) : null,
				merged: own.filter(({ state }) => state === "merged").length
			};
		}),
		others: othersOf(tasks.get(null) ?? [])
	};
}
function othersOf(tasks) {
	if (tasks.length === 0) return null;
	const sessions = tasks.filter(isSession).length;
	const last = latest(tasks.map((task) => spanOf(task)?.to ?? null).filter((to) => to !== 1e400));
	return {
		tasks,
		sessions,
		unlinked: tasks.length - sessions,
		running: tasks.filter(isRunning).length,
		providers: [...new Set(tasks.map(providerOf))],
		lastAt: last === -1e400 ? null : last
	};
}
function isPlanComplete({ state }, slices) {
	if (state === "complete" || state === "superseded") return state === "complete";
	const wanted = slices.filter((slice) => !isClosed(slice));
	return wanted.length > 0 && wanted.every((slice) => slice.state === "merged");
}
function latest(times) {
	return Math.max(-1e400, ...times.filter((time) => time !== null));
}
function latestOf(task) {
	const start = timeOf(task.startedAt);
	return (isRunning(task) ? start : timeOf(task.endedAt) ?? start) ?? timeOf(task.reportedAt) ?? -1e400;
}
function by(...values) {
	return (a, b) => {
		for (const value of values) {
			const [first, second] = [value(a), value(b)];
			if (first !== second) return first < second ? -1 : 1;
		}
		return 0;
	};
}
function sorted(tasks) {
	return tasks.toSorted(by((task) => isRunning(task) ? 0 : 1, (task) => -latestOf(task)));
}
function sliceGroup({ slice, isRunning: runs }) {
	if (runs || slice.state === "in progress") return 0;
	return slice.state === "merged" || isClosed(slice) ? 2 : 1;
}
function planGroup({ plan, isRunning: runs, isComplete, slices }) {
	if (runs || slices.some(({ slice }) => slice.state === "in progress")) return 0;
	return isComplete || plan.state === "superseded" ? 2 : 1;
}
function planLatest(node) {
	if (planGroup(node) === 0) return 1e400;
	return latest([
		...node.slices.map((slice) => slice.latest),
		node.completedAt,
		timeOf(node.plan.startedAt)
	]);
}
function viewOf({ plans, others }, { plan, showsMerged, keep }) {
	const chosen = plans.filter(({ name }) => plan === null || name === plan);
	const isKept = ({ slice }) => slice.ref === keep?.slice;
	return {
		plans: chosen.filter((node) => showsMerged || !node.isComplete || node.name === keep?.plan || node.slices.some(isKept)).toSorted(by(planGroup, (node) => -planLatest(node))).map((node) => ({
			node,
			slices: node.slices.filter((slice) => showsMerged || slice.stage !== "merged" || isKept(slice)).toSorted(by(sliceGroup, (slice) => -slice.latest))
		})),
		mergedSlices: chosen.reduce((sum, { merged }) => sum + merged, 0),
		others: plan === null ? others : null
	};
}
var IDLE = new Set([
	"not-started",
	"merged",
	"closed"
]);
function activeSlices({ slices }) {
	return slices.filter(({ stage }) => !IDLE.has(stage)).length;
}
function flatSlices({ plans }) {
	return plans.flatMap(({ slices }) => slices).filter(({ stage, segments }) => stage !== "not-started" && (stage !== "closed" || segments.length > 0)).toSorted(by((node) => node.isRunning ? 0 : 1, (node) => -node.latest));
}
function isInside({ from, to }, window, at) {
	return Math.min(to, at) > Math.max(from, window.from) && from < window.to;
}
var MOST_LANES = 6;
function isAtWork({ stage, mergedAt }, { from, to }) {
	return stage === "merged" ? mergedAt !== null && mergedAt >= from && mergedAt <= to : !IDLE.has(stage);
}
function previewLanes(slices, window, at) {
	const all = slices.filter(({ stage, segments }) => (stage === "merged" || !IDLE.has(stage)) && segments.some((segment) => isInside(segment, window, at)));
	return {
		lanes: all.slice(0, MOST_LANES),
		left: Math.max(0, all.length - MOST_LANES)
	};
}
function runningNow({ activeCount, slices, tasks }, plan) {
	const refs = new Set(slices.filter((slice) => slice.plan === plan).map(({ ref }) => ref));
	const inPlan = () => tasks.filter((task) => isRunning(task) && !isSession(task) && task.sliceRef !== null && refs.has(task.sliceRef)).length;
	return {
		count: plan === null ? activeCount.verified : inPlan(),
		isComplete: activeCount.coverage === "complete"
	};
}
function summaryOf({ plans }) {
	const slices = plans.flatMap((plan) => plan.slices);
	const longest = (stage) => slices.filter((node) => node.stage === stage).toSorted(by(({ since }) => since ?? 1e400));
	const [waiting, inReview] = [longest("waiting"), longest("review")];
	return {
		counts: {
			waiting: waiting.length,
			inReview: inReview.length,
			merged: slices.filter(({ stage }) => stage === "merged").length
		},
		needsAttention: [...waiting, ...inReview],
		latestMerges: slices.filter(({ mergedAt }) => mergedAt !== null).toSorted(by(({ mergedAt }) => -(mergedAt ?? 0))).slice(0, 3)
	};
}
function tasksOf({ plans, others }) {
	return [...plans.flatMap(({ slices }) => slices.flatMap(({ tasks }) => tasks)), ...others?.tasks ?? []];
}
function workIn(shown) {
	return tasksOf(shown).flatMap((task) => task.evidence === "unverified" ? [] : spanOf(task) ?? []);
}
function earliestIn({ milestones }, shown, { plan }) {
	const known = (times) => times.flatMap((time) => timeOf(time) ?? []);
	return {
		tasks: known(tasksOf(shown).map(({ startedAt }) => startedAt)),
		others: known([...shown.plans.flatMap(({ node, slices }) => [
			node.plan.startedAt,
			node.plan.completedAt,
			...slices.flatMap(({ slice }) => [
				slice.authorizedAt,
				slice.startedAt,
				slice.mergedAt
			])
		]), ...milestones.filter((milestone) => plan === null || milestone.plan === plan).map(({ at }) => at)])
	};
}
// shared/timeline/overview.ts
var RESTS_ON = {
	running: ["tasks"],
	waiting: [
		"plans",
		"tasks",
		"questions"
	],
	inReview: ["plans", "tasks"],
	merged: ["plans"]
};
function gapsOf({ sources: { plans, noPlans, assignments }, activeCount }, inbox) {
	const tasks = assignments === "available" && activeCount.coverage === "incomplete" ? "partial" : assignments;
	return [
		...plans === "available" || noPlans ? [] : [{
			what: "plans",
			state: plans
		}],
		...tasks === "available" ? [] : [{
			what: "tasks",
			state: tasks
		}],
		...inbox === null ? [{
			what: "questions",
			state: "unavailable"
		}] : []
	];
}
function rightNow(project, timeline, inbox, plan) {
	const { counts, ...lists } = summaryOf({
		...timeline,
		plans: timeline.plans.filter(({ name }) => plan === null || name === plan)
	});
	const gaps = gapsOf(project, inbox);
	const countOf = (name, count) => {
		const missing = gaps.filter(({ what }) => RESTS_ON[name].includes(what));
		return count === 0 && missing.some(({ state }) => state === "unavailable") ? null : {
			count,
			isAtLeast: missing.length > 0
		};
	};
	return {
		...lists,
		gaps,
		counts: {
			running: countOf("running", runningNow(project, plan).count),
			waiting: countOf("waiting", counts.waiting),
			inReview: countOf("inReview", counts.inReview),
			merged: countOf("merged", counts.merged)
		}
	};
}
// shared/timeline/window.ts
var LENGTHS = {
	"30m": 30 * MINUTE,
	"2h": 2 * HOUR,
	"6h": 6 * HOUR,
	"24h": DAY
};
var LONGEST = 30 * DAY;
var SHORTEST = MINUTE;
var LEAD = .045;
function windowOf({ range, custom }, now, starts) {
	if (custom !== null) return {
		from: custom.from,
		to: custom.to,
		isLive: false,
		notice: null
	};
	const { from, notice } = range === "all" ? wholeTime(now, starts) : {
		from: now - LENGTHS[range],
		notice: null
	};
	return {
		from,
		to: now + (now - from) * LEAD,
		isLive: true,
		notice
	};
}
function wholeTime(now, { tasks, others }) {
	const known = [...tasks, ...others].filter((time) => time <= now);
	if (known.length === 0) return {
		from: now - LENGTHS["30m"],
		notice: "Nothing here has a known time, so this shows the last 30 minutes."
	};
	const earliest = known.reduce((a, b) => Math.min(a, b));
	const from = now - LONGEST;
	if (earliest >= from) return {
		from: Math.min(earliest, now - SHORTEST),
		notice: null
	};
	const older = tasks.filter((time) => time < from).length;
	return {
		from,
		notice: `This shows the last 30 days. ${older === 0 ? "Plans and slices" : older === 1 ? "1 older task" : `${String(older)} older tasks`} began before them.`
	};
}
function panned(choice, now, starts, direction) {
	const window = windowOf(choice, now, starts);
	const to = window.isLive ? now : window.to;
	const length = to - window.from;
	const shift = direction * length / 2;
	return to + shift >= now - length * .045 ? null : {
		from: window.from + shift,
		to: to + shift
	};
}
function zoomedTo(window, start, end, now) {
	const last = Math.min(window.to, now);
	const inside = (time) => Math.min(last, Math.max(window.from, time));
	const [a, b] = [inside(Math.min(start, end)), inside(Math.max(start, end))];
	const length = Math.min(last - window.from, Math.max(SHORTEST, b - a));
	const from = Math.max(window.from, Math.min(last - length, Math.round((a + b - length) / 2)));
	return {
		from,
		to: from + length
	};
}
var SECOND = 1e3;
var STEPS = [
	10 * SECOND,
	30 * SECOND,
	MINUTE,
	2 * MINUTE,
	5 * MINUTE,
	10 * MINUTE,
	15 * MINUTE,
	30 * MINUTE,
	HOUR,
	3 * HOUR,
	6 * HOUR,
	12 * HOUR,
	DAY,
	2 * DAY,
	4 * DAY
];
var MOST_TICKS = 8;
function ticksIn({ from, to }, offsetAt, most = MOST_TICKS) {
	const step = STEPS.find((length) => (to - from) / length <= most * 1.045) ?? 3456e5;
	const ticks = [];
	for (let clock = Math.ceil((from + offsetAt(from)) / step) * step;; clock += step) {
		const time = clock - offsetAt(clock - offsetAt(from));
		if (time > to) return ticks;
		if (time >= from) ticks.push({
			time,
			isMidnight: clock % DAY === 0
		});
	}
}
function concurrencyIn(work, window, at, steps = 48) {
	const end = Math.min(window.to, at);
	const length = (end - window.from) / steps;
	if (length <= 0) return {
		counts: Array(steps).fill(0),
		peak: 0
	};
	const changes = work.map(({ from, to }) => ({
		from: Math.max(from, window.from),
		to: Math.min(to, end)
	})).filter(({ from, to }) => to > from).flatMap(({ from, to }) => [{
		time: from,
		change: 1
	}, {
		time: to,
		change: -1
	}]).sort((a, b) => a.time - b.time || a.change - b.change);
	let running = 0;
	let next = 0;
	const counts = Array.from({ length: steps }, (_, step) => {
		const start = window.from + step * length;
		let most = null;
		for (let item = changes[next]; item !== void 0 && (item.time <= start || item.time < start + length); item = changes[next]) {
			if (item.time > start) most = Math.max(most ?? 0, running);
			running += item.change;
			next += 1;
		}
		return Math.max(most ?? 0, running);
	});
	return {
		counts,
		peak: Math.max(...counts)
	};
}
// client/sending/index.ts
var post = (name, schema, body) => ask("POST", `/api/inbox/${name}`, schema, body);
function isSame(a, b) {
	return a.option === b.option && a.note === b.note;
}
async function sendWords(post, target, { id, version, body, sent }) {
	let known = version;
	if (known === null) {
		const saved = await post("send", replySchema, {
			id,
			target,
			body
		});
		if (isSame(saved.body, body)) return;
		if (!sent.some((one) => isSame(one, saved.body))) throw new ConnectionProblem("refused", "edited", "This was edited somewhere else. Your text was not sent.");
		known = saved.version;
	}
	await post("edit", replySchema, {
		id,
		version: known,
		body
	});
}
// shared/attention.ts
function needsYou(inbox, projects, projectId = null) {
	const wanted = (id) => projectId === null || id === projectId;
	const replied = new Set(inbox.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
	const open = inbox.questions.filter((question) => question.state === "open" && wanted(question.projectId));
	const questions = open.filter(({ answerIn, id }) => answerIn === "dashboard" && !replied.has(id));
	const read = new Set(inbox.readPlans.map(planKey));
	const plans = projects.flatMap((project) => project.state === "available" && wanted(project.id) ? project.planVersions.filter(({ state, textOnDefaultBranch }) => state === "proposed" && textOnDefaultBranch !== true).map((version) => ({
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
// shared/build-info.ts
var sha256 = string().regex(/^[0-9a-f]{64}$/);
object({
	build: string().regex(/^[0-9a-f]{12}$/),
	version: string().min(1),
	ready: boolean(),
	source: sha256,
	files: record(string(), sha256)
});
function describeBuild(info) {
	const preview = info.ready ? "" : ", a preview";
	return `Upshot dashboard ${info.version} (build ${info.build}${preview})`;
}
// shared/startup.ts
var startupSchema = object({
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
strictObject({ login: _enum(["on", "off"]) });
export { usePath as $, allowanceSchema as $t, isRunning as A, Icon as At, cluster as B, useNow as Bt, foldedTask as C, isLow as Ct, waitedFor as D, IconButton as Dt, phaseOf as E, Button as Et, spanOf as F, useGeneral as Ft, useFirstView as G, useProjects as Gt, insightsSchema as H, useOverview as Ht, timeOf as I, useInbox as It, ConnectionStatus as J, useSettingsVersion as Jt, ConnectionButton as K, useQuota as Kt, openQuestions as L, useIsConnected as Lt, lastNote as M, useConnection as Mt, modelName as N, useDataTime as Nt, DAY as O, buttonClass as Ot, providerOf as P, useDevices as Pt, useParameters as Q, LIMITS as Qt, waitingLabel as R, useIsDemo as Rt, workIn as S, installWorker as Sn, StageMark as St, isLongWait as T, Field as Tt, Screen as U, useProgress as Ut, milestonesIn as V, useOldProjects as Vt, ProjectFilter as W, useProject as Wt, linkTo as X, ask as Xt, PARENTS as Y, ConnectionProblem as Yt, useIsPhone as Z, phoneStatus as Zt, isInside as _, isSameSource as _n, Sheet as _t, post as a, describeReaderProblem as an, longDuration as at, timelineOf as b, planDocumentSchema as bn, ProviderMark as bt, panned as c, scopeSchema as cn, Tab as ct, zoomedTo as d, closeRequestSchema as dn, ErrorState as dt, deletedSchema as en, useSheet as et, rightNow as f, dismissRequestSchema as fn, Loading as ft, isAtWork as g, findVersion as gn, Dialog as gt, flatSlices as h, replySchema as hn, Popover as ht, isSame as i, bindingWindow as in, clockTime as it, isSession as j, useAnswer as jt, MINUTE as k, iconButtonClass as kt, ticksIn as l, windowName as ln, Tabs as lt, earliestIn as m, replyBodySchema as mn, SaveStatus as mt, describeBuild as n, readingsSchema as nn, startSignIn as nt, sendWords as o, poolState as on, shortDuration as ot, activeSlices as p, hasNoResult as pn, Notice as pt, ConnectionSheet as q, useServer as qt, needsYou as r, routingAnswerSchema as rn, Answered as rt, concurrencyIn as s, readerSettingsSchema as sn, Choice as st, startupSchema as t, generalAnswerSchema as tn, SignInGate as tt, windowOf as u, CLOSED_BY_PERSON as un, EmptyState as ut, previewLanes as v, paragraphKey as vn, LiveDot as vt, showsTasks as w, providerName as wt, viewOf as x, PAGE as xn, ReplyMark as xt, runningNow as y, plainText as yn, Meter as yt, waitingOn as z, useLastContact as zt };
