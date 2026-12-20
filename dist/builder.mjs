import { A as unknown, C as object, E as string, O as tuple, S as number, T as strictObject, f as array, g as int, h as discriminatedUnion, j as url, l as datetime, p as boolean, u as _enum, v as lazy, w as record, y as literal } from "./zod.mjs";
import { d as readObservations, g as readPersistedCapacity, i as buildDashboardSnapshot, l as runGitText, nt as readLocalJson, o as buildSliceSnapshot, s as isLocalPath, tt as privateDirectory, u as safePlanSource } from "./library.mjs";
import { t as Ir } from "./marked.mjs";
import fs, { lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { createHash } from "node:crypto";

// shared/build-info.ts
const sha256 = string().regex(/^[0-9a-f]{64}$/);
const buildInfoSchema = object({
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

// server/build-info/index.ts
function readBuildInfo(folder) {
	const record = JSON.parse(fs.readFileSync(join(folder, "build.json"), "utf8"));
	return buildInfoSchema.parse(record);
}

// shared/values.ts
const timeSchema = datetime();
const countSchema = int().nonnegative();
const hashSchema = string().regex(/^[0-9a-f]{64}$/);
const planNameSchema = string().max(200).regex(/^[^\\/\p{Cc}]+\.md$/u);
const sliceRefSchema = string().max(300).regex(/^[^\s\\/]+\/[^\s\\/]+$/);
const tokenSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/);
const providerSchema = _enum([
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

// shared/quota.ts
const quotaWindowSchema = object({
	window: string().nullable(),
	remaining: number().nullable(),
	reserved: number().nullable(),
	available: number().nullable(),
	unit: string().nullable(),
	observedAt: timeSchema.nullable(),
	resetAt: timeSchema.nullable(),
	stale: boolean()
});
const WINDOWS = /* @__PURE__ */ new Map([
	["five_hour", "session"],
	["300 min", "session"],
	["seven_day", "week"],
	["10080 min", "week"],
	["weekly", "week"]
]);
function windowName(window) {
	return window === null ? "limit" : WINDOWS.get(window) ?? window;
}
const quotaPoolSchema = object({
	id: string(),
	provider: providerSchema,
	name: string().nullable(),
	subscription: string().nullable(),
	windows: array(quotaWindowSchema)
});
const readerProviderSchema = _enum([
	"codex",
	"claude",
	"antigravity"
]);
const READER_PROVIDERS = readerProviderSchema.options;
const readerProblemSchema = _enum([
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
const quotaReaderSchema = object({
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
const quotaSectionSchema = object({
	coverage: _enum([
		"available",
		"partial",
		"unavailable"
	]),
	pools: array(quotaPoolSchema),
	readers: array(quotaReaderSchema).optional()
});
const scopeSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/);
const enableReaderSchema = strictObject({
	provider: readerProviderSchema,
	scope: scopeSchema.optional(),
	canSpendCredits: boolean().optional()
}).refine(({ provider, canSpendCredits }) => provider === "claude" || canSpendCredits === void 0);
const disableReaderSchema = strictObject({ provider: readerProviderSchema });
const readerSettingsSchema = object({ readers: array(object({
	...quotaReaderSchema.shape,
	scope: string().nullable(),
	scopes: array(string()),
	credits: object({
		canSpend: boolean(),
		at: timeSchema,
		until: timeSchema
	}).nullable()
})) });
const PROGRAMS = {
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

// shared/plan.ts
const planStateSchema = _enum([
	"proposed",
	"active",
	"complete",
	"superseded"
]);
const sliceStateSchema = _enum([
	"proposed",
	"authorized",
	"in progress",
	"merged",
	"not kept",
	"superseded"
]);
const planSourceSchema = discriminatedUnion("kind", [object({ kind: literal("default") }), object({
	kind: literal("worktree"),
	id: hashSchema,
	branch: string().nullable()
})]);
function isSameSource(a, b) {
	return a.kind === "worktree" ? b.kind === "worktree" && a.id === b.id : b.kind === "default";
}
const planVersionSchema = object({
	plan: planNameSchema,
	source: planSourceSchema,
	title: string(),
	state: planStateSchema.nullable(),
	hash: hashSchema,
	textOnDefaultBranch: boolean().optional()
});
const paragraphSchema = object({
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
const linkTargetSchema = discriminatedUnion("to", [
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
const inlineSchema = lazy(() => discriminatedUnion("type", [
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
const place = {
	paragraph: paragraphSchema,
	depth: countSchema,
	quote: countSchema
};
const cellsSchema = array(array(inlineSchema));
const blockSchema = discriminatedUnion("type", [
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
const planSliceSchema = object({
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
const planContentSchema = object({
	...planVersionSchema.omit({ source: true }).shape,
	blocks: array(blockSchema),
	slices: array(planSliceSchema)
});
const planDocumentSchema = object({
	...planContentSchema.shape,
	projectId: hashSchema,
	source: planSourceSchema
});
const planTextQuerySchema = strictObject({
	project: hashSchema,
	plan: planNameSchema,
	worktree: hashSchema.optional()
});
function plainText(nodes) {
	return nodes.map((node) => "children" in node ? plainText(node.children) : node.type === "break" ? " " : node.text).join("").trim();
}
const planReadSchema = object({
	projectId: hashSchema,
	plan: planNameSchema,
	hash: hashSchema,
	readAt: timeSchema
});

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
	const { plans: [plan], slices } = snapshotSchema$1.parse(buildSliceSnapshot({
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
const snapshotSchema$1 = object({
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
const worktreeFolderSchema = object({
	id: hashSchema,
	branch: string().nullable(),
	path: string(),
	headOid: string().nullable(),
	defaultOid: string().nullable(),
	ahead: number().nullable(),
	dirty: boolean().nullable(),
	filterArgs: array(string())
});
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
	return new Set(Array.from(String(log).matchAll(/^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) /gm), ([, id = ""]) => id));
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

// shared/project.ts
const time = timeSchema.nullable();
const line = string().nullable();
const taskStateSchema = _enum([
	"reserved",
	"pending",
	"started",
	"completed",
	"cancelled",
	"failed"
]);
const taskSchema = object({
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
const sliceSchema = object({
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
const planSchema = object({
	name: planNameSchema,
	title: string(),
	state: planStateSchema.nullable(),
	startedAt: time,
	completedAt: time
});
const graphSchema = object({
	columns: array(array(sliceRefSchema)),
	independent: array(sliceRefSchema),
	edges: array(object({
		from: sliceRefSchema,
		to: sliceRefSchema,
		resolved: boolean()
	})),
	cycles: array(array(sliceRefSchema))
});
const milestoneSchema = object({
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
const worktreeSchema = object({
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
const coverage = _enum([
	"available",
	"partial",
	"stale",
	"unavailable"
]);
const sourcesSchema = object({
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
const activeCountSchema = object({
	coverage: _enum(["complete", "incomplete"]),
	verified: countSchema
});
const progressSchema = object({
	completed: countSchema,
	total: countSchema,
	inProgress: countSchema
});
const identity = {
	id: hashSchema,
	name: string()
};
const projectSectionSchema = discriminatedUnion("state", [object({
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
const overviewSectionSchema = object({
	projects: array(object({
		...identity,
		state: _enum(["available", "unavailable"]),
		progress: progressSchema.nullable(),
		activeCount: activeCountSchema
	})),
	activeCount: activeCountSchema
});
function overviewOf(projects) {
	const rows = projects.map((project) => project.state === "available" ? {
		id: project.id,
		name: project.name,
		state: project.state,
		progress: project.progress,
		activeCount: project.activeCount
	} : {
		id: project.id,
		name: project.name,
		state: project.state,
		progress: null,
		activeCount: {
			coverage: "incomplete",
			verified: 0
		}
	});
	return {
		projects: rows,
		activeCount: {
			coverage: rows.length > 0 && rows.every((row) => row.activeCount.coverage === "complete") ? "complete" : "incomplete",
			verified: rows.reduce((sum, row) => sum + row.activeCount.verified, 0)
		}
	};
}

// server/builder/projection.ts
const fieldsSchema = record(string(), unknown());
const rowsSchema = array(fieldsSchema);
function pick(schema, fields) {
	return schema.parse(Object.fromEntries(Object.keys(schema.shape).map((name) => [name, fields[name] ?? null])));
}
const planSetSchema = object({
	plans: rowsSchema,
	slices: rowsSchema,
	problems: array(string()),
	graph: graphSchema
});
const snapshotSchema = object({
	projects: tuple([object({
		tasks: rowsSchema,
		progress: unknown(),
		activeCount: unknown(),
		decision: fieldsSchema.optional(),
		sources: fieldsSchema,
		slices: planSetSchema.nullable(),
		milestones: rowsSchema,
		worktrees: rowsSchema,
		poolIds: array(string())
	})]),
	pools: rowsSchema
});
function projectOf(snapshot, { id, name, planVersions, noPlansFolder, folders }) {
	const { projects: [project], pools } = snapshotSchema.parse(snapshot);
	const clean = pathRemover(folders);
	const groups = new Map(pools.map((pool) => [pool["id"], string().parse(pool["groupId"])]));
	const poolIds = (ids) => [...new Set(ids.map((pool) => groups.get(pool) ?? pool))];
	const tasks = project.tasks.map((task) => pick(taskSchema, {
		...clean(task, "title", "subscription", "rationale", "note"),
		learning: task["learning"] === void 0 ? null : filled(clean(fieldsSchema.parse(task["learning"]), "summary", "detail"), "detail"),
		state: task["status"],
		evidence: task["activityEvidence"],
		reportedAt: task["assignmentObservedAt"],
		poolIds: poolIds(array(string()).parse(task["poolIds"]))
	}));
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
			noPlans: project.sources["plans"] === "unavailable" && (typeof project.sources["plansRef"] === "string" || noPlansFolder)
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
		tasks,
		milestones: project.milestones.map((milestone) => pick(milestoneSchema, clean(milestone, "label"))),
		worktrees: project.worktrees.map((worktree) => pick(worktreeSchema, worktree)),
		poolIds: poolIds(project.poolIds)
	});
	if (section.state !== "available") throw new Error("A project that was built is available.");
	return {
		section,
		reports: reportsOf(project.tasks),
		pools: poolsOf(pools)
	};
}
function planSetOf(list) {
	const { plans, slices, problems, graph } = planSetSchema.parse(list);
	return {
		plans: plans.map((plan) => pick(planSchema, plan)),
		slices: slices.map((slice) => pick(sliceSchema, {
			...slice,
			url: slice["planUrl"]
		})),
		problems,
		graph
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
			id: row["groupId"],
			windows: []
		});
		const known = pools.get(pool.id) ?? pool;
		pools.set(pool.id, known);
		const resetAt = timeSchema.safeParse(row["resetAt"]).data;
		known.windows.push(pick(quotaWindowSchema, {
			...row,
			resetAt,
			stale: row["stale"] === true
		}));
	}
	return [...pools.values()].sort((a, b) => a.id < b.id ? -1 : 1);
}
function quotaOf(snapshot) {
	const { pools, capacitySource } = object({
		pools: rowsSchema,
		capacitySource: unknown()
	}).parse(snapshot);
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
		known: request.known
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
		const { pools } = object({ pools: array(object({ id: string() })) }).parse(capacity);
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
function buildProject({ home, registration, now, fresh, known }, path) {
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
		parts: /* @__PURE__ */ new Map(),
		plans: null,
		defaultPlans: null,
		worktrees: [],
		contents: /* @__PURE__ */ new Map()
	};
	const store = storeFolder(home);
	const { projects } = object({ projects: array(unknown()) }).parse(readObservations(store, [entry], now));
	const snapshot = buildDashboardSnapshot([entry], {
		...capacityEvidence(store, now),
		workspacePoolIds: [],
		projects
	}, id, now, {
		buildInfo: BUILD_INFO,
		taskDetails: true,
		onPlans: (plans, defaultPlans) => {
			facts.plans = plans;
			facts.defaultPlans = defaultPlans;
		},
		onWorktree: (worktree) => {
			facts.worktrees.push(worktreeFolderSchema.parse(worktree));
		},
		remember: (part, read) => {
			if (!facts.parts.has(part)) facts.parts.set(part, read());
			return structuredClone(facts.parts.get(part));
		}
	});
	const sent = before?.contents;
	const { versions, contents } = readVersions(loadedPlansSchema.nullable().parse(facts.plans), facts.worktrees, loadedPlansSchema.nullable().parse(facts.defaultPlans));
	const folders = [
		path,
		home,
		...facts.worktrees.map((worktree) => worktree.path)
	];
	const { section, reports, pools } = projectOf(snapshot, {
		id,
		name,
		planVersions: versions,
		noPlansFolder: hasNoPlansFolder(path),
		folders
	});
	facts.contents = contents;
	remembered.set(id, facts);
	return {
		section,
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

export { readerProviderSchema as A, timeSchema as B, describeReaderProblem as C, quotaReaderSchema as D, quotaPoolSchema as E, lineSchema as F, describeBuild as H, planNameSchema as I, providerSchema as L, windowName as M, countSchema as N, quotaSectionSchema as O, hashSchema as P, sliceRefSchema as R, READER_PROVIDERS as S, enableReaderSchema as T, readBuildInfo as V, planContentSchema as _, overviewSectionSchema as a, planSourceSchema as b, readRegistrations as c, versionKey as d, readPlan as f, plainText as g, paragraphSchema as h, overviewOf as i, scopeSchema as j, readerProblemSchema as k, storeFolder as l, paragraphKey as m, readPlanSet as n, projectSectionSchema as o, isSameSource as p, pathCleaner as r, isRegistered as s, answer as t, loadedPlansSchema as u, planDocumentSchema as v, disableReaderSchema as w, planTextQuerySchema as x, planReadSchema as y, textSchema as z };