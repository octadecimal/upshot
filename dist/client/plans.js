import { n as __toESM } from "./rolldown-runtime.js";
import { S as uuid, d as json, g as record, h as object, i as useHookstate, n as require_jsx_runtime, r as hookstate, s as array, t as qrcode, u as int, v as string } from "./vendor.js";
import { $ as usePath, $t as allowanceSchema, A as isRunning, At as Icon, Bt as useNow, Dt as IconButton, Et as Button, F as spanOf, Ft as useGeneral, G as useFirstView, Gt as useProjects, H as insightsSchema, Ht as useOverview, It as useInbox, Jt as useSettingsVersion, Kt as useQuota, Lt as useIsConnected, N as modelName, Nt as useDataTime, Ot as buttonClass, P as providerOf, Pt as useDevices, Q as useParameters, Qt as LIMITS, Rt as useIsDemo, St as StageMark, Tt as Field, U as Screen, W as ProjectFilter, Wt as useProject, X as linkTo, Xt as ask, Yt as ConnectionProblem, Z as useIsPhone, Zt as phoneStatus, _n as isSameSource, _t as Sheet, a as post, an as describeReaderProblem, at as longDuration, bn as planDocumentSchema, bt as ProviderMark, cn as scopeSchema, ct as Tab, dt as ErrorState, en as deletedSchema, et as useSheet, ft as Loading, gn as findVersion, gt as Dialog, ht as Popover, in as bindingWindow, it as clockTime, jt as useAnswer, kt as iconButtonClass, ln as windowName, lt as Tabs, n as describeBuild, nn as readingsSchema, o as sendWords, ot as shortDuration, pn as hasNoResult, pt as Notice, r as needsYou, rn as routingAnswerSchema, rt as Answered, sn as readerSettingsSchema, st as Choice, t as startupSchema, tn as generalAnswerSchema, un as CLOSED_BY_PERSON, ut as EmptyState, vn as paragraphKey, wt as providerName, xn as PAGE, xt as ReplyMark, yn as plainText, yt as Meter, z as waitingOn } from "./base.js";
import { n as require_react } from "./react-dom.js";
import { c as useLocation, d as Action, i as useSearchParams, l as useNavigate, t as Link, u as useNavigationType } from "./router.js";
// client/insights/names.ts
var HOSTS = new Map([
	["claude-code", "Claude Code"],
	["codex", "Codex"],
	["antigravity", "Antigravity"]
]);
var ROLES = new Map([
	["planner", "Planner"],
	["planner.deep", "Deep planner"],
	["worker.narrow", "Narrow worker"],
	["worker.routine", "Routine worker"],
	["worker.difficult", "Difficult worker"]
]);
var HOST_ORDER = [...HOSTS.keys()];
var ROLE_ORDER = [...ROLES.keys()];
function capitalized(text) {
	return `${text.slice(0, 1).toUpperCase()}${text.slice(1)}`;
}
function modelProvider(model) {
	return providerOf({
		poolIds: [],
		harness: null,
		subscription: null,
		model,
		source: null
	});
}
function hostName(host) {
	return HOSTS.get(host) ?? host;
}
function roleName(key) {
	return ROLES.get(key) ?? key;
}
// client/insights/candidates.ts
function describeCandidate(candidate, group, learning) {
	const { samples, accepted, interval } = candidate;
	return {
		...judge(candidate, group, learning),
		share: samples === 0 ? "No finished task" : `${String(accepted)} of ${String(samples)} accepted at the first try (${percent(accepted / samples)})`,
		range: interval === null ? null : `${percent(interval.lower)} to ${percent(interval.upper)}`
	};
}
function judge({ model, samples }, { preferred, reason }, { enabled, minSamples }) {
	const missing = Math.max(0, minSamples - samples);
	const more = `${String(missing)} more finished ${missing === 1 ? "task" : "tasks"}`;
	if (!enabled) return {
		label: "Paused",
		tone: "plain",
		note: "Nothing is compared while recording is off."
	};
	if (samples === 0) return {
		label: "No finished task",
		tone: "waiting",
		note: "Its tasks were cancelled, or a broken tool ended them."
	};
	if (preferred === model) return {
		label: "Preferred",
		tone: "good",
		note: "Better than every other model here by more than chance explains."
	};
	if (preferred !== null) return {
		label: "Outranked",
		tone: "plain",
		note: "The preferred model did better by more than chance explains."
	};
	if (reason === "fewer-than-two-candidates") return {
		label: "Single model",
		tone: "plain",
		note: missing === 0 ? "Another model has to do this kind of work before they can be compared." : `Another model has to do this kind of work, and this one needs ${more}.`
	};
	if (missing > 0) return {
		label: `Needs ${String(minSamples)} tasks`,
		tone: "waiting",
		note: `${more} until it is compared.`
	};
	if (reason === "insufficient-samples") return {
		label: "Waiting",
		tone: "plain",
		note: "It has enough finished tasks. Another model here needs more."
	};
	return {
		label: "Overlapping",
		tone: "waiting",
		note: "The ranges overlap, so none of them is clearly better."
	};
}
function groupName({ difficulty, role, taskClass }) {
	return capitalized(`${difficulty} ${role}, ${taskClass}`);
}
function percent(share) {
	return `${String(Math.round(share * 100))}%`;
}
// client/insights/card.tsx
var import_react = __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function Card$1({ title, about, aside = null, children }) {
	const id = import_react.useId();
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": id,
		className: "flex flex-col gap-4 rounded-xl border border-edge bg-surface px-5 pt-4.5 pb-5 phone:px-4",
		children: [import_jsx_runtime.jsxs("header", { children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1",
			children: [import_jsx_runtime.jsx("h2", {
				className: "text-base font-bold tracking-tight",
				id,
				children: title
			}), aside]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 max-w-[90ch] text-sub",
			children: about
		})] }), children]
	});
}
var TONES = {
	good: "border-mint/40 bg-mint/10 text-mint",
	waiting: "border-amber/40 bg-amber/10 text-amber",
	plain: "border-edge-strong text-sub"
};
function Tag$1({ tone, children }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-flex flex-none items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${TONES[tone]}`,
		children
	});
}
// client/insights/learning.tsx
function LearningResults({ learning }) {
	const { enabled, chosen, total, groups, problem } = learning;
	return import_jsx_runtime.jsxs(Card$1, {
		about: "How often each model's work was accepted at the first try. Models are compared only within the same kind of work. This does not say which model can run now.",
		aside: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [problem !== null ? import_jsx_runtime.jsx(Tag$1, {
			tone: "waiting",
			children: "Cannot be read"
		}) : enabled ? import_jsx_runtime.jsx(Tag$1, {
			tone: "good",
			children: "Recording"
		}) : import_jsx_runtime.jsx(Tag$1, {
			tone: "plain",
			children: chosen ? "Paused" : "Not turned on"
		}), import_jsx_runtime.jsx("span", {
			className: "text-xs text-dim",
			children: total === 1 ? "1 result" : `${String(total)} results`
		})] }),
		title: "Learning results",
		children: [
			problem === null ? null : import_jsx_runtime.jsx(Notice, {
				icon: "warning",
				title: "The results could not be read",
				children: problem
			}),
			groups.map((group) => import_jsx_runtime.jsx(Group, {
				group,
				learning
			}, [
				group.role,
				group.taskClass,
				group.difficulty,
				group.host ?? ""
			].join("\n"))),
			groups.length === 0 && problem === null ? import_jsx_runtime.jsx(NoResults, { enabled }) : null
		]
	});
}
function NoResults({ enabled }) {
	return import_jsx_runtime.jsx(EmptyState, {
		action: enabled ? null : import_jsx_runtime.jsx(Link, {
			className: buttonClass(),
			to: linkTo("/settings", { section: "learning" }),
			children: "Open the learning settings"
		}),
		icon: "insights",
		title: "No results yet",
		children: enabled ? "They appear here once agents finish tasks and say how those went." : "Nothing is recorded until you turn it on. The results stay on this PC."
	});
}
function Group({ group, learning }) {
	return import_jsx_runtime.jsxs("section", {
		className: "border-t border-edge pt-3.5",
		children: [import_jsx_runtime.jsxs("h3", {
			className: "flex flex-wrap items-baseline gap-x-2 font-semibold",
			children: [groupName(group), group.host === null ? null : import_jsx_runtime.jsx("span", {
				className: "text-xs font-normal text-dim",
				children: hostName(group.host)
			})]
		}), import_jsx_runtime.jsx("ul", {
			className: "mt-1 divide-y divide-hair",
			children: group.candidates.map((candidate) => import_jsx_runtime.jsx(Model, {
				candidate,
				group,
				learning
			}, candidate.model))
		})]
	});
}
function Model({ candidate, group, learning }) {
	const { model, samples, accepted, interval, cancelled, broken } = candidate;
	const { label, tone, note, share, range } = describeCandidate(candidate, group, learning);
	const others = [...cancelled === 0 ? [] : [`${String(cancelled)} cancelled`], ...broken === 0 ? [] : [`${String(broken)} ended by a broken tool`]].join(", ");
	return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[minmax(0,1fr)_[verdict]_auto] items-center gap-x-4 gap-y-1.5 py-3",
		children: [
			import_jsx_runtime.jsxs("span", {
				className: "flex min-w-0 items-center gap-2 font-semibold",
				title: model,
				children: [import_jsx_runtime.jsx(ProviderMark, { provider: modelProvider(model) }), import_jsx_runtime.jsx("span", {
					className: "min-w-0",
					children: modelName(model)
				})]
			}),
			import_jsx_runtime.jsx(Tag$1, {
				tone,
				children: label
			}),
			interval === null ? null : import_jsx_runtime.jsxs("svg", {
				"aria-hidden": "true",
				className: "col-span-2 h-3 w-full overflow-visible",
				preserveAspectRatio: "none",
				viewBox: "0 0 100 12",
				children: [
					import_jsx_runtime.jsx("rect", {
						className: "fill-edge",
						height: "4",
						rx: "1",
						width: "100",
						x: "0",
						y: "4"
					}),
					import_jsx_runtime.jsx("rect", {
						className: tone === "good" ? "fill-mint/55" : "fill-dim/55",
						height: "8",
						width: Math.max(.5, (interval.upper - interval.lower) * 100),
						x: interval.lower * 100,
						y: "2"
					}),
					import_jsx_runtime.jsx("rect", {
						className: "fill-ink",
						height: "12",
						width: "0.6",
						x: Math.min(99.4, accepted / samples * 100),
						y: "0"
					})
				]
			}),
			import_jsx_runtime.jsxs("p", {
				className: "col-span-2 flex flex-wrap gap-x-3 text-xs text-sub",
				children: [
					import_jsx_runtime.jsx("span", { children: share }),
					range === null ? null : import_jsx_runtime.jsxs("span", {
						title: "A 95% confidence interval",
						children: ["The true share is likely between ", range.replace(" to ", " and ")]
					}),
					others === "" ? null : import_jsx_runtime.jsx("span", {
						className: "text-dim",
						children: others
					})
				]
			}),
			import_jsx_runtime.jsx("p", {
				className: "col-span-2 text-xs text-dim",
				children: note
			})
		]
	});
}
// client/insights/models.tsx
function ModelProfiles({ profiles }) {
	return import_jsx_runtime.jsx(Card$1, {
		about: "The models that Upshot suggests for each role. A higher quality number is better. Your rules and the quota left decide which one is used.",
		title: "Model profiles",
		children: grouped(profiles, ({ host }) => host, HOST_ORDER).map(([host, ofHost]) => import_jsx_runtime.jsxs("section", {
			className: "border-t border-edge pt-3.5",
			children: [import_jsx_runtime.jsx("h3", {
				className: "font-semibold",
				children: hostName(host)
			}), import_jsx_runtime.jsx("dl", {
				className: "mt-2 grid gap-x-4 gap-y-2.5 min-[480px]:grid-cols-[7.5rem_minmax(0,1fr)]",
				children: grouped(ofHost, ({ role }) => role, ROLE_ORDER).map(([role, ofRole]) => import_jsx_runtime.jsxs("div", {
					className: "contents max-[479px]:block",
					children: [import_jsx_runtime.jsx("dt", {
						className: "text-sub",
						children: roleName(role)
					}), import_jsx_runtime.jsx("dd", {
						className: "flex min-w-0 flex-col gap-1.5",
						children: [...ofRole].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.quality - a.quality).map(({ family, provider, quality, isDefault }) => import_jsx_runtime.jsxs("span", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								import_jsx_runtime.jsx(ProviderMark, { provider }),
								modelName(family),
								import_jsx_runtime.jsxs("span", {
									className: "text-xs text-dim",
									children: ["Quality ", quality]
								}),
								isDefault ? import_jsx_runtime.jsx(Tag$1, {
									tone: "good",
									children: "Default"
								}) : null
							]
						}, `${provider} ${family}`))
					})]
				}, role))
			})]
		}, host))
	});
}
function grouped(items, keyOf, order) {
	const place = (key) => order.includes(key) ? order.indexOf(key) : order.length;
	return [...Map.groupBy(items, keyOf)].sort(([a], [b]) => place(a) - place(b) || a.localeCompare(b));
}
// client/insights/policy.ts
function policyFor({ personal, projects }, projectId, now) {
	const project = projects.find(({ id }) => id === projectId) ?? (projectId === null && projects.length === 1 ? projects[0] : void 0) ?? null;
	const files = [{
		layer: project?.layer ?? null,
		whose: "the project's"
	}, {
		layer: personal.layer,
		whose: "your"
	}];
	const layers = files.flatMap(({ layer, whose }) => {
		if (layer === null) return [];
		const { override } = layer;
		return [...override !== null && Date.parse(override.expiresAt) > now ? [{
			...override,
			from: `${whose} timed rules`
		}] : [], {
			...layer,
			from: `${whose} rules`
		}];
	});
	const sources = (rulesOf) => layers.flatMap((layer) => {
		const rules = rulesOf(layer).map(filterText);
		return rules.length === 0 ? [] : [{
			from: layer.from,
			rules
		}];
	});
	const chosen = layers.find(({ strategy }) => strategy !== null);
	const limits = project?.limits ?? personal.layer?.limits;
	const hasTwoCurrencies = project?.hasTwoCurrencies ?? false;
	const maxCost = limits?.maxCost ?? null;
	return {
		project,
		strategy: {
			name: chosen?.strategy ?? "balanced",
			from: chosen?.from ?? "nobody chose one"
		},
		pins: sources(({ pin }) => pin === null ? [] : [pin]),
		allowed: sources(({ allow }) => allow),
		preferred: sources(({ prefer }) => prefer),
		timed: files.flatMap(({ layer, whose }) => {
			const override = layer?.override ?? null;
			if (override === null) return [];
			const left = Date.parse(override.expiresAt) - now;
			return [{
				from: `${whose} timed rules`,
				left: left > 0 ? left : null
			}];
		}),
		paid: hasTwoCurrencies ? "Blocked, because the two files name their highest cost in different currencies." : limits?.allowMetered === true ? "Allowed" : "Blocked. Only what a subscription includes is used.",
		maxCost: hasTwoCurrencies ? "Two currencies" : maxCost === null ? "No limit set" : `${String(maxCost.amount)} ${maxCost.currency} for each task`
	};
}
function filterText(filter) {
	return Object.entries(filter).map(([name, value]) => `${name}=${value}`).join(", ");
}
// client/insights/policy-card.tsx
function RoutingPolicy({ policy }) {
	const { project: chosen } = useParameters();
	const effective = policyFor(policy, chosen, useNow());
	const { project } = effective;
	return import_jsx_runtime.jsxs(Card$1, {
		about: project === null ? "Your own rules. Choose a project to see its rules with them." : `What counts in ${project.name}: the project's rules, then yours.`,
		title: "Routing policy",
		children: [
			policy.projects.length < 2 ? null : import_jsx_runtime.jsxs(Tabs, {
				className: "flex-wrap self-start",
				label: "Rules of",
				children: [import_jsx_runtime.jsx(Tab, {
					isCurrent: project === null,
					to: linkTo("/insights"),
					children: "Only yours"
				}), policy.projects.map(({ id, name }) => import_jsx_runtime.jsx(Tab, {
					isCurrent: id === project?.id,
					to: linkTo("/insights", { project: id }),
					children: import_jsx_runtime.jsx("span", {
						className: "max-w-[min(16rem,60vw)] truncate",
						title: name,
						children: name
					})
				}, id))]
			}),
			policy.personal.problem === null ? null : import_jsx_runtime.jsx(Notice, {
				icon: "warning",
				title: "Your rules count for nothing now",
				children: policy.personal.problem
			}),
			project === null || project.problem === null ? null : import_jsx_runtime.jsx(Notice, {
				icon: "warning",
				title: "The project's rules count for nothing now",
				children: project.problem
			}),
			import_jsx_runtime.jsx(Rules, { effective }),
			import_jsx_runtime.jsxs("p", {
				className: "text-xs text-dim",
				children: [project === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					project.layer === null ? "The project has no" : "The project's rules are in its",
					" ",
					import_jsx_runtime.jsx("code", {
						className: "font-mono",
						children: ".upshot-routing.json"
					}),
					". "
				] }), policy.personal.layer === null ? "You have no rules of your own." : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					"Yours are in ",
					import_jsx_runtime.jsx("code", {
						className: "font-mono",
						children: "~/.upshot-routing/preferences.json"
					}),
					"."
				] })]
			})
		]
	});
}
function Rules({ effective: { strategy, pins, allowed, preferred, timed, paid, maxCost } }) {
	return import_jsx_runtime.jsxs("dl", {
		className: "grid gap-x-4 gap-y-2.5 min-[480px]:grid-cols-[7.5rem_minmax(0,1fr)]",
		children: [
			import_jsx_runtime.jsxs(Row$4, {
				name: "Strategy",
				children: [
					import_jsx_runtime.jsx("b", {
						className: "font-semibold",
						children: strategy.name
					}),
					" ",
					import_jsx_runtime.jsx(From, { children: strategy.from })
				]
			}),
			import_jsx_runtime.jsx(Row$4, {
				name: "Timed rules",
				children: timed.length === 0 ? "None" : timed.map(({ from, left }) => import_jsx_runtime.jsx("p", { children: left === null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx(Tag$1, {
						tone: "plain",
						children: "Ended"
					}),
					" ",
					import_jsx_runtime.jsx(From, { children: from })
				] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx(Tag$1, {
						tone: "waiting",
						children: `${longDuration(left)} left`
					}),
					" ",
					import_jsx_runtime.jsx(From, { children: from })
				] }) }, from))
			}),
			import_jsx_runtime.jsx(Row$4, {
				name: "Must match",
				children: import_jsx_runtime.jsx(Sources, {
					none: "Nothing",
					sources: pins
				})
			}),
			import_jsx_runtime.jsx(Row$4, {
				name: "Allowed",
				children: import_jsx_runtime.jsx(Sources, {
					none: "Every route",
					sources: allowed
				})
			}),
			import_jsx_runtime.jsx(Row$4, {
				name: "Preferred",
				children: import_jsx_runtime.jsx(Sources, {
					none: "No order",
					sources: preferred
				})
			}),
			import_jsx_runtime.jsx(Row$4, {
				name: "Paid use",
				children: paid
			}),
			import_jsx_runtime.jsx(Row$4, {
				name: "Highest cost",
				children: maxCost
			})
		]
	});
}
function Row$4({ name, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "contents max-[479px]:block",
		children: [import_jsx_runtime.jsx("dt", {
			className: "text-sub",
			children: name
		}), import_jsx_runtime.jsx("dd", {
			className: "min-w-0",
			children
		})]
	});
}
function Sources({ sources, none }) {
	if (sources.length === 0) return none;
	return sources.map(({ from, rules }) => import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("ol", {
		className: "font-mono text-xs/[1.7]",
		children: rules.map((rule, number) => import_jsx_runtime.jsx("li", { children: rule }, number))
	}), import_jsx_runtime.jsx(From, { children: from })] }, from));
}
function From({ children }) {
	return import_jsx_runtime.jsx("span", {
		className: "text-xs text-dim",
		children
	});
}
// client/insights/index.tsx
function InsightsScreen() {
	const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
	return import_jsx_runtime.jsx(Screen, {
		title: "Insights",
		children: import_jsx_runtime.jsx(Answered, {
			answer,
			title: "The insights",
			children: ({ learning, policy, profiles }) => import_jsx_runtime.jsxs("div", {
				className: "grid items-start gap-3.5 min-[1041px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]",
				children: [import_jsx_runtime.jsx(LearningResults, { learning }), import_jsx_runtime.jsxs("div", {
					className: "flex flex-col gap-3.5",
					children: [import_jsx_runtime.jsx(RoutingPolicy, { policy }), import_jsx_runtime.jsx(ModelProfiles, { profiles })]
				})]
			})
		})
	});
}
// client/plan-reader/outline.ts
function nest(blocks) {
	let at = 0;
	const read = (depth, quote) => {
		const parts = [];
		for (let block = blocks[at]; block !== void 0 && block.depth >= depth && block.quote >= quote; block = blocks[at]) {
			if (block.type === "item" && block.depth === depth && block.quote === quote) break;
			if (block.quote > quote) parts.push({
				type: "quote",
				parts: read(depth, quote + 1)
			});
			else if (block.type === "item") parts.push(readList(block));
			else {
				at += 1;
				parts.push({
					type: "block",
					block
				});
			}
		}
		return parts;
	};
	const readList = (first) => {
		const items = [];
		const isNext = (block) => block?.type === "item" && block.depth === first.depth && block.quote === first.quote && (block === first || !block.first);
		for (let block = blocks[at]; block?.type === "item" && isNext(block); block = blocks[at]) {
			at += 1;
			items.push({
				block,
				parts: read(block.depth, block.quote)
			});
		}
		return {
			type: "list",
			start: first.number,
			items
		};
	};
	return read(0, 0);
}
function paragraphId(paragraph) {
	let [high, low] = [0x9e3779b9, 0x85ebca6b];
	for (const character of paragraphKey(paragraph)) {
		const code = character.codePointAt(0) ?? 0;
		high = Math.imul(high ^ code, 0x5bd1e995);
		low = Math.imul(low ^ code, 16777619) ^ high >>> 15;
	}
	return (high >>> 0).toString(36) + (low >>> 0).toString(36).padStart(7, "0");
}
var FIELDS = [
	"Status",
	"Merge",
	"Depends on"
];
function outlineOf(document) {
	const { blocks } = document;
	const title = blocks.find((block) => block.type === "heading");
	const outline = {
		document,
		title: title?.level === 1 ? title : null,
		shown: [],
		ids: new Map(),
		entries: [],
		slices: new Map(),
		levels: new Map()
	};
	const hidden = new Set();
	let last = 0;
	for (const [index, block] of blocks.entries()) {
		if (outline.entries.length === 0 && block.type === "paragraph" && document.state !== null && wordsOf(block).toLowerCase() === `status: ${document.state}`) hidden.add(block);
		if (block.type !== "heading") continue;
		const slice = document.slices.find(({ ref }) => ref === block.slice) ?? null;
		last = Math.min(block === outline.title ? 1 : Math.max(2, block.level), last + 1);
		outline.levels.set(block, last);
		if (slice !== null) {
			const fields = fieldsAfter(blocks, index);
			for (const field of fields.values()) hidden.add(field.block);
			outline.slices.set(block, {
				slice,
				status: capital(fields.get("Status")?.value ?? slice.state)
			});
		}
		if (block !== outline.title && block.level <= 3) outline.entries.push({
			id: paragraphId(block.paragraph),
			anchor: block.anchor,
			slice,
			isInside: block.level > 2,
			title: slice === null ? plainText(block.text) : `${slice.id}. ${slice.title}`
		});
	}
	outline.shown = blocks.filter((block) => block !== outline.title && !hidden.has(block));
	outline.ids = new Map([...outline.title === null ? [] : [outline.title], ...outline.shown].map((block) => [paragraphId(block.paragraph), block]));
	return outline;
}
function fieldsAfter(blocks, heading) {
	const found = new Map();
	for (let at = heading + 1;; at += 1) {
		const block = blocks[at];
		if (block === void 0 || block.depth === 0 || block.quote > 0 || block.type === "item" && block.first && at > heading + 1 && block.depth === 1) return found;
		if (block.type !== "item" || block.depth !== 1 || (blocks[at + 1]?.depth ?? 0) > 1) continue;
		const [label, ...value] = block.text;
		const name = FIELDS.find((one) => label?.type === "strong" && plainText(label.children) === `${one}:`);
		if (name === void 0 || found.has(name)) continue;
		found.set(name, {
			block,
			value: plainText(value)
		});
	}
}
function capital(text) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}
function headingFinder({ document, title }) {
	const places = new Map();
	for (const block of document.blocks) {
		if (block.type !== "heading" || block === title) continue;
		const key = JSON.stringify([...block.paragraph.headings, plainText(block.text)]);
		places.set(key, [...places.get(key) ?? [], block]);
	}
	return ({ headings, heading }) => {
		for (let length = headings.length; length > 0; length -= 1) {
			const same = places.get(JSON.stringify(headings.slice(0, length)));
			const found = length === headings.length ? same?.[heading] ?? same?.at(-1) : same?.[0];
			if (found !== void 0) return found;
		}
		return title;
	};
}
function headingElement(anchor) {
	return `plan-${anchor}`;
}
function anchorLink(anchor) {
	return `#${encodeURIComponent(anchor)}`;
}
var WORDS_A_MINUTE = 220;
function minutesToRead({ blocks }) {
	const words = blocks.reduce((sum, block) => sum + wordsOf(block).split(/\s+/).filter((word) => word !== "").length, 0);
	return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}
function wordsOf(block) {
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
// client/plan-reader/view.ts
function commentsAt({ placed, outline }, id) {
	if (outline.title !== null && paragraphId(outline.title.paragraph) === id) return placed.whole;
	return [...placed.beside.get(id) ?? [], ...placed.near.get(id) ?? []];
}
function blockOf({ outline }, id) {
	return outline.ids.get(id ?? "") ?? null;
}
function headingLink({ address: { projectId, plan, worktree } }, anchor) {
	return linkTo("/plan", {
		project: projectId,
		plan,
		worktree
	}) + anchorLink(anchor);
}
function planLink({ project, address: { worktree } }, plan, slice = null) {
	const versions = project.planVersions.filter((version) => version.plan === plan);
	if (versions.length === 0) return null;
	const isInWorktree = versions.some(({ source }) => source.kind === "worktree" && source.id === worktree);
	return linkTo("/plan", {
		project: project.id,
		plan,
		worktree: isInWorktree ? worktree : null,
		slice
	});
}
function dependencyLink(view, { slice }, text) {
	const id = /^Slice (\S+)$/.exec(text)?.[1];
	const ref = id === void 0 ? text : `${slice.ref.slice(0, slice.ref.lastIndexOf("/"))}/${id}`;
	const here = view.outline.document.slices.find((one) => one.ref === ref);
	if (here !== void 0) return headingLink(view, here.anchor);
	const plan = view.project.slices.find((one) => one.ref === ref)?.plan;
	return plan === void 0 ? null : planLink(view, plan, ref);
}
function stageOf({ project, questions }, { ref, state }) {
	if (state === "merged") return "merged";
	if (questions.has(ref)) return "waiting";
	const roles = new Set(project.tasks.filter((task) => task.sliceRef === ref && task.active && task.evidence === "current").map(({ role }) => role));
	if (roles.has("Review")) return "review";
	if (roles.has("Implementation") || state === "in progress") return "implementation";
	return roles.has("Planning") ? "planning" : "not-started";
}
function aimOf(view, { hash, slice, isComment }) {
	if (view === null) return null;
	if (hash !== "") return headingElement(decoded(hash.slice(1)));
	const { outline, selection: { open } } = view;
	const block = blockOf(view, open);
	if (block !== null && (isComment || slice === null)) return paragraphElement(paragraphId(block.paragraph));
	const anchor = slice === null ? void 0 : outline.document.slices.find(({ ref }) => ref === slice)?.anchor;
	return anchor === void 0 ? null : headingElement(anchor);
}
function paragraphElement(id) {
	return `paragraph-${id}`;
}
function decoded(text) {
	try {
		return decodeURIComponent(text);
	} catch {
		return "";
	}
}
var LONGEST$1 = 60;
function firstWords(text) {
	const words = text.replace(/\s+/g, " ").trim();
	return words.length <= LONGEST$1 ? words : `${words.slice(0, LONGEST$1).replace(/\s\S*$/, "")}…`;
}
// client/plan-reader/inline.tsx
function Words({ nodes, view }) {
	return nodes.map((node, index) => import_jsx_runtime.jsx(Node$1, {
		node,
		view
	}, index));
}
function Node$1({ node, view }) {
	switch (node.type) {
		case "text": return node.text;
		case "code": return import_jsx_runtime.jsx("code", {
			className: "rounded bg-elev px-1 py-px font-mono text-[0.88em]",
			children: node.text
		});
		case "image": return import_jsx_runtime.jsxs("span", {
			className: "rounded border border-dashed border-edge-strong px-1 text-sub",
			children: ["Image: ", node.text === "" ? "no description" : node.text]
		});
		case "break": return import_jsx_runtime.jsx("br", {});
		case "strong": return import_jsx_runtime.jsx("strong", {
			className: "font-semibold text-ink",
			children: import_jsx_runtime.jsx(Words, {
				nodes: node.children,
				view
			})
		});
		case "emphasis": return import_jsx_runtime.jsx("em", { children: import_jsx_runtime.jsx(Words, {
			nodes: node.children,
			view
		}) });
		case "deleted": return import_jsx_runtime.jsx("del", {
			className: "text-sub",
			children: import_jsx_runtime.jsx(Words, {
				nodes: node.children,
				view
			})
		});
		case "link": return import_jsx_runtime.jsx(PlanLink, {
			target: node.target,
			view,
			children: import_jsx_runtime.jsx(Words, {
				nodes: node.children,
				view
			})
		});
	}
}
var link$1 = "text-mint underline decoration-mint/40 underline-offset-2 hover:decoration-mint";
function PlanLink({ target, view, children }) {
	switch (target.to) {
		case "web": return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("a", {
				className: link$1,
				href: target.url,
				rel: "noopener noreferrer",
				target: "_blank",
				children: import_jsx_runtime.jsx("bdi", { children })
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "text-[0.85em] text-dim",
				children: [
					"(",
					import_jsx_runtime.jsx("bdi", { children: target.host }),
					")"
				]
			})
		] });
		case "plan": return import_jsx_runtime.jsx(ToPlan, {
			target,
			view,
			children
		});
		case "file": return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("bdi", { children }),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "text-[0.85em] text-dim",
				children: [
					"(file ",
					import_jsx_runtime.jsx("bdi", { children: target.name }),
					")"
				]
			})
		] });
		case "nowhere": return import_jsx_runtime.jsx("bdi", { children });
	}
}
function ToPlan({ target: { plan, anchor }, view, children }) {
	if (plan === view.address.plan && anchor !== null) return import_jsx_runtime.jsx(Link, {
		preventScrollReset: true,
		className: link$1,
		to: headingLink(view, anchor),
		children
	});
	const address = planLink(view, plan);
	if (address === null) return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("bdi", { children }),
		" ",
		import_jsx_runtime.jsxs("span", {
			className: "text-[0.85em] text-dim",
			children: [
				"(plan ",
				import_jsx_runtime.jsx("bdi", { children: plan }),
				", which is not here)"
			]
		})
	] });
	return import_jsx_runtime.jsx(Link, {
		className: link$1,
		to: anchor === null ? address : address + anchorLink(anchor),
		children
	});
}
// client/plan-reader/blocks.tsx
var DEEPEST_INDENT = 6;
function Parts({ parts, view, level = 1 }) {
	const isFlat = level > DEEPEST_INDENT;
	return parts.map((part, index) => {
		if (part.type === "block") return import_jsx_runtime.jsx(BlockRow, {
			block: part.block,
			view
		}, paragraphId(part.block.paragraph));
		const key = `${part.type} ${firstId(part) ?? String(index)}`;
		if (part.type === "quote") return import_jsx_runtime.jsx("blockquote", {
			className: isFlat ? "text-sub" : "my-2 border-l-2 border-edge-strong pl-4 text-sub",
			children: import_jsx_runtime.jsx(Parts, {
				level: level + 1,
				parts: part.parts,
				view
			})
		}, key);
		const items = part.items.map(({ block, parts: inside }) => import_jsx_runtime.jsxs("li", {
			className: "marker:text-dim",
			children: [import_jsx_runtime.jsxs(Row$3, {
				block,
				margin: isFlat ? edge : part.start === null ? bulletEdge : numberEdge,
				view,
				children: [block.checked === null ? null : import_jsx_runtime.jsx("span", {
					className: "mr-1.5 inline-block align-[-0.15em]",
					children: import_jsx_runtime.jsx(Check, { isDone: block.checked })
				}), import_jsx_runtime.jsx(Words, {
					nodes: block.text,
					view
				})]
			}), inside.length === 0 ? null : import_jsx_runtime.jsx(Parts, {
				level: level + 1,
				parts: inside,
				view
			})]
		}, paragraphId(block.paragraph)));
		return part.start === null ? import_jsx_runtime.jsx("ul", {
			className: isFlat ? "list-inside" : "list-disc pl-5",
			children: items
		}, key) : import_jsx_runtime.jsx("ol", {
			className: isFlat ? "list-inside" : "list-decimal pl-7",
			start: part.start,
			children: items
		}, key);
	});
}
function firstId(part) {
	if (part.type === "block") return paragraphId(part.block.paragraph);
	if (part.type === "list") return part.items[0] === void 0 ? null : paragraphId(part.items[0].block.paragraph);
	return part.parts[0] === void 0 ? null : firstId(part.parts[0]);
}
function Check({ isDone }) {
	return import_jsx_runtime.jsx("span", {
		"aria-label": isDone ? "Done" : "Not done",
		className: `grid size-4 place-items-center rounded border ${isDone ? "border-mint text-mint" : "border-control"}`,
		role: "img",
		children: isDone ? import_jsx_runtime.jsx(Icon, {
			className: "size-3",
			name: "check"
		}) : null
	});
}
var scroller = "overflow-x-auto rounded-lg border border-edge bg-bg";
var code = "w-max min-w-full px-3.5 py-2.5 font-mono text-xs/[1.6] phone:text-compact/[1.6]";
function BlockRow({ block, view }) {
	switch (block.type) {
		case "heading": {
			const header = view.outline.slices.get(block);
			return header === void 0 ? import_jsx_runtime.jsx(Row$3, {
				block,
				className: "mt-5 phone:mt-4",
				view,
				children: import_jsx_runtime.jsx(Heading, {
					block,
					view,
					children: import_jsx_runtime.jsx(Words, {
						nodes: block.text,
						view
					})
				})
			}) : import_jsx_runtime.jsx(SliceCard$1, {
				block,
				header,
				view
			});
		}
		case "paragraph":
		case "item": return import_jsx_runtime.jsx(Row$3, {
			block,
			view,
			children: import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx(Words, {
				nodes: block.text,
				view
			}) })
		});
		case "code": return import_jsx_runtime.jsx(Row$3, {
			block,
			view,
			children: import_jsx_runtime.jsx("div", {
				"aria-label": block.language === null ? "Code" : `Code, ${block.language}`,
				className: scroller,
				role: "group",
				tabIndex: 0,
				children: import_jsx_runtime.jsx("pre", {
					className: code,
					children: import_jsx_runtime.jsx("code", { children: block.text })
				})
			})
		});
		case "html": return import_jsx_runtime.jsxs(Row$3, {
			block,
			view,
			children: [import_jsx_runtime.jsx("p", {
				className: "label mb-1",
				children: "HTML, shown as text"
			}), import_jsx_runtime.jsx("div", {
				"aria-label": "HTML, shown as text",
				className: scroller,
				role: "group",
				tabIndex: 0,
				children: import_jsx_runtime.jsx("pre", {
					className: code,
					children: import_jsx_runtime.jsx("code", { children: block.text })
				})
			})]
		});
		case "table": return import_jsx_runtime.jsx(Row$3, {
			block,
			view,
			children: import_jsx_runtime.jsx(Table, {
				block,
				view
			})
		});
		case "rule": return import_jsx_runtime.jsx("hr", { className: "my-6 border-edge" });
	}
}
var ALIGN = {
	left: "text-left",
	center: "text-center",
	right: "text-right"
};
function Table({ block: { align, header, rows }, view }) {
	const side = (column) => ALIGN[align[column] ?? "left"];
	return import_jsx_runtime.jsx("div", {
		"aria-label": "Table",
		className: scroller,
		role: "group",
		tabIndex: 0,
		children: import_jsx_runtime.jsxs("table", {
			className: "w-full border-collapse text-compact phone:min-w-max phone:text-[0.9375rem]",
			children: [import_jsx_runtime.jsx("thead", { children: import_jsx_runtime.jsx("tr", { children: header.map((cell, column) => import_jsx_runtime.jsx("th", {
				className: `border-b border-edge-strong px-3 py-2 font-semibold ${side(column)}`,
				scope: "col",
				children: import_jsx_runtime.jsx(Words, {
					nodes: cell,
					view
				})
			}, column)) }) }), import_jsx_runtime.jsx("tbody", { children: rows.map((row, line) => import_jsx_runtime.jsx("tr", {
				className: "not-last:border-b not-last:border-hair",
				children: row.map((cell, column) => import_jsx_runtime.jsx("td", {
					className: `max-w-96 px-3 py-2 align-top ${side(column)}`,
					children: import_jsx_runtime.jsx(Words, {
						nodes: cell,
						view
					})
				}, column))
			}, line)) })]
		})
	});
}
var HEADINGS = {
	2: "text-[1.0625rem]/[1.35] phone:text-[1.1875rem]/[1.3]",
	3: "text-[0.9375rem]/[1.4] phone:text-base",
	4: "text-sm phone:text-[0.9375rem]"
};
function Heading({ block, view, children, className }) {
	const level = view.outline.levels.get(block) ?? 2;
	const props = {
		id: headingElement(block.anchor),
		tabIndex: -1,
		children,
		className: `scroll-mt-4 font-bold tracking-tight text-ink outline-none phone:scroll-mt-32 ${className ?? HEADINGS[level <= 2 ? 2 : level === 3 ? 3 : 4]}`
	};
	switch (level) {
		case 1:
		case 2: return import_jsx_runtime.jsx("h2", { ...props });
		case 3: return import_jsx_runtime.jsx("h3", { ...props });
		case 4: return import_jsx_runtime.jsx("h4", { ...props });
		case 5: return import_jsx_runtime.jsx("h5", { ...props });
		default: return import_jsx_runtime.jsx("h6", { ...props });
	}
}
function SliceCard$1({ block, header, view }) {
	const isPhone = useIsPhone();
	const { slice, status } = header;
	const question = view.questions.get(slice.ref);
	const project = view.project.id;
	return import_jsx_runtime.jsx(Row$3, {
		block,
		className: "mt-6 mb-1",
		view,
		children: import_jsx_runtime.jsxs("div", {
			className: "flex items-start gap-3 rounded-xl border border-edge bg-bg px-3.5 py-3",
			children: [import_jsx_runtime.jsx("span", {
				className: "mt-4 flex-none",
				children: import_jsx_runtime.jsx(StageMark, { stage: stageOf(view, slice) })
			}), import_jsx_runtime.jsxs("div", {
				className: "min-w-0 flex-1",
				children: [
					import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-start justify-between gap-x-4",
						children: [import_jsx_runtime.jsxs(Heading, {
							block,
							className: "min-w-0 flex-1 text-[0.9375rem]/[1.4] phone:text-[1.0625rem]/[1.35]",
							view,
							children: [import_jsx_runtime.jsxs("span", {
								className: "label block",
								children: [
									"Slice ",
									slice.id,
									" "
								]
							}), slice.title]
						}), import_jsx_runtime.jsx("p", {
							className: "mt-3 text-xs font-semibold text-sub phone:mt-0 phone:w-full phone:text-compact",
							children: question?.label ?? status
						})]
					}),
					import_jsx_runtime.jsxs("dl", {
						className: "mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs phone:text-compact",
						children: [import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap gap-x-1.5",
							children: [import_jsx_runtime.jsx("dt", {
								className: "text-dim",
								children: "Depends on"
							}), slice.dependsOn.length === 0 ? import_jsx_runtime.jsx("dd", { children: "Nothing" }) : slice.dependsOn.map((text) => import_jsx_runtime.jsx("dd", { children: import_jsx_runtime.jsx(Dependency, {
								header,
								text,
								view
							}) }, text))]
						}), slice.merge === null ? null : import_jsx_runtime.jsxs("div", {
							className: "flex gap-x-1.5",
							children: [import_jsx_runtime.jsx("dt", {
								className: "text-dim",
								children: "Merge"
							}), import_jsx_runtime.jsx("dd", { children: slice.merge === "on green" ? "When checks pass" : "After your test" })]
						})]
					}),
					question === void 0 && !isPhone ? null : import_jsx_runtime.jsxs("p", {
						className: "mt-1.5 flex flex-wrap gap-x-4 text-xs font-semibold phone:mt-1 phone:text-compact",
						children: [question === void 0 ? null : import_jsx_runtime.jsxs(Link, {
							className: `${action} text-amber`,
							to: linkTo("/question", {
								project,
								question: question.id
							}),
							children: [import_jsx_runtime.jsx(Icon, { name: "inbox" }), "Open question"]
						}), isPhone ? import_jsx_runtime.jsxs(Link, {
							className: `${action} text-mint`,
							to: linkTo("/slice", {
								project,
								slice: slice.ref
							}),
							children: [import_jsx_runtime.jsx(Icon, { name: "pulse" }), "Live status of this slice"]
						}) : null]
					})
				]
			})]
		})
	});
}
var action = "inline-flex items-center gap-1.5 hover:underline phone:min-h-11";
function Dependency({ header, text, view }) {
	const address = dependencyLink(view, header, text);
	if (address === null) return text;
	return import_jsx_runtime.jsx(Link, {
		className: "text-mint hover:underline",
		preventScrollReset: address.includes("#"),
		to: address,
		children: text
	});
}
var row = "group relative my-0.5 -mr-11 rounded-lg border-l-2 py-1 pr-11 scroll-mt-4 phone:-mr-4 phone:scroll-mt-32 phone:rounded-none phone:border-l-3 phone:py-1.5 phone:pr-4";
var edge = "-ml-3 pl-2.5 phone:-ml-4 phone:pl-3.25";
var bulletEdge = "-ml-8 pl-7.5 phone:-ml-9 phone:pl-8.25";
var numberEdge = "-ml-10 pl-9.5 phone:-ml-11 phone:pl-10.25";
function Row$3({ block, view, margin = edge, className = "", children }) {
	const id = paragraphId(block.paragraph);
	const comments = commentsAt(view, id);
	const isDraft = view.drafts.some(({ paragraph }) => paragraph === id);
	const look = view.selection.open === id || view.tapped === id ? "border-mint bg-mint/10" : comments.length > 0 || isDraft ? "border-amber bg-linear-to-r from-amber/7 to-transparent to-70%" : "border-transparent hover:bg-hair phone:hover:bg-transparent";
	const tap = ({ target }) => {
		if (!(target instanceof Element && target.closest("a, button, [tabindex='0']") !== null) && getSelection()?.isCollapsed !== false) view.tap?.(id);
	};
	return import_jsx_runtime.jsxs("div", {
		className: `${row} ${margin} ${look} ${className}`,
		"data-paragraph": id,
		id: paragraphElement(id),
		onClick: view.tap === null ? void 0 : tap,
		children: [
			children,
			view.changed?.has(id) === true ? import_jsx_runtime.jsx("p", {
				className: "label mt-1 w-max rounded border border-edge-strong px-1.5 py-0.5 text-sky",
				children: "Changed"
			}) : null,
			import_jsx_runtime.jsx(CommentLink, {
				block,
				comments,
				isDraft,
				view
			})
		]
	});
}
var STATES$1 = {
	waiting: "Waiting",
	"picked-up": "Picked up",
	outdated: "Outdated",
	done: "Done"
};
function stateOf$1(comments, isDraft) {
	if (isDraft) return "Not sent";
	const states = new Set(comments.map(({ state }) => state));
	return Object.entries(STATES$1).find(([state]) => [...states].some((one) => one === state))?.[1] ?? null;
}
function CommentLink({ block, comments, isDraft, view }) {
	const id = paragraphId(block.paragraph);
	const state = stateOf$1(comments, isDraft);
	const isSelected = view.selection.open === id;
	const count = comments.length === 0 ? "Comment" : comments.length === 1 ? "1 comment" : `${String(comments.length)} comments`;
	const name = state === null ? "Comment" : `${count} · ${state}`;
	const isQuiet = state === null;
	const isOver = state === "Done" || state === "Outdated";
	return import_jsx_runtime.jsx(Link, {
		...view.selection.linkTo(id),
		"aria-current": isSelected ? "true" : void 0,
		"aria-label": `${name} on “${firstWords(wordsOf(block))}”`,
		className: `absolute top-1 right-1.5 inline-flex h-7 min-w-8 items-center justify-center gap-1 rounded-md px-1.5 font-mono text-xs font-semibold hover:bg-hover hover:text-ink pointer-coarse:opacity-100
        ${isSelected ? "text-mint" : isQuiet ? "text-dim opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : isOver ? "text-sub" : "text-amber"}
        ${isQuiet ? "phone:sr-only phone:min-w-0 phone:focus-visible:not-sr-only phone:focus-visible:absolute phone:focus-visible:bg-elev phone:focus-visible:p-3" : "phone:relative phone:inset-auto phone:mt-0.5 phone:flex phone:h-11 phone:w-max phone:px-0 phone:font-sans phone:text-compact phone:hover:bg-transparent"}`,
		"data-thread": id,
		children: import_jsx_runtime.jsxs("span", {
			className: `inline-flex items-center gap-1 ${isQuiet ? "" : "phone:min-h-7.5 phone:rounded-full phone:border phone:border-edge-strong phone:bg-bg phone:px-2.5"}`,
			children: [
				import_jsx_runtime.jsx(Icon, { name: "message" }),
				comments.length === 0 ? null : import_jsx_runtime.jsx("span", {
					className: "phone:hidden",
					children: comments.length
				}),
				isQuiet ? null : import_jsx_runtime.jsx("span", {
					className: "hidden phone:inline",
					children: name
				}),
				isDraft ? import_jsx_runtime.jsx("span", {
					className: "phone:hidden",
					children: "…"
				}) : null
			]
		})
	});
}
// client/plan-reader/drafts.ts
var PREFIX = "upshot.comment-draft.";
var draftSchema = object({
	projectId: string(),
	plan: string(),
	worktree: string().nullable(),
	paragraph: string(),
	id: uuid(),
	version: int().positive().nullable(),
	text: string(),
	sent: array(string())
});
var Drafts = class {
	#storage;
	#listeners = new Set();
	constructor(storage) {
		this.#storage = storage;
	}
	find(place) {
		const text = this.#storage.getItem(nameOf$1(place));
		return text === null ? null : parse(text);
	}
	save(draft) {
		try {
			this.#storage.setItem(nameOf$1(draft), JSON.stringify(draft));
		} catch {
			return false;
		}
		this.#tell();
		return true;
	}
	delete(place, id) {
		if (this.find(place)?.id !== id) return;
		this.#storage.removeItem(nameOf$1(place));
		this.#tell();
	}
	listOf({ projectId, plan }) {
		return Array.from({ length: this.#storage.length }, (_, index) => this.#storage.key(index) ?? "").filter((name) => name.startsWith(PREFIX)).sort().flatMap((name) => {
			const draft = parse(this.#storage.getItem(name) ?? "");
			return draft?.version === null && draft.projectId === projectId && draft.plan === plan ? [draft] : [];
		});
	}
	subscribe(changed) {
		this.#listeners.add(changed);
		return () => {
			this.#listeners.delete(changed);
		};
	}
	#tell() {
		for (const changed of this.#listeners) changed();
	}
};
function nameOf$1({ projectId, plan, worktree, paragraph }) {
	return PREFIX + JSON.stringify([
		projectId,
		plan,
		worktree,
		paragraph
	]);
}
function parse(text) {
	try {
		const value = JSON.parse(text);
		return draftSchema.parse(value);
	} catch {
		return null;
	}
}
// client/plan-reader/use-drafts.ts
var drafts = new Drafts(localStorage);
function worktreeOf(source) {
	return source.kind === "worktree" ? source.id : null;
}
function useDrafts(version, versions, comments) {
	const sources = versions.filter(({ plan }) => plan === version.plan).map(({ source }) => source);
	const isFirst = sources[0] !== void 0 && isSameSource(sources[0], version.source);
	const worktrees = sources.map(worktreeOf);
	const list = () => drafts.listOf(version).filter(({ id, worktree }) => !comments.some((comment) => comment.id === id) && (worktree === worktreeOf(version.source) || isFirst && !worktrees.includes(worktree)));
	import_react.useSyncExternalStore((changed) => drafts.subscribe(changed), () => list().map(({ id }) => id).join(" "));
	return list();
}
// client/plan-reader/use-composer.ts
var LONGEST = 4e3;
var OVER = new Set([
	"picked-up",
	"finished",
	"outdated"
]);
function useComposer({ place, target, comment, comments, onSent }) {
	const [kept, setKept] = import_react.useState(() => drafts.find(place) ?? begin(place, comment));
	const [progress, setProgress] = import_react.useState({ state: "idle" });
	const [isOnlyHere, setOnlyHere] = import_react.useState(false);
	const isSaved = kept.version === null && comments.some(({ id, body }) => id === kept.id && body.note === kept.text.trim());
	import_react.useEffect(() => {
		if (isSaved) drafts.delete(place, kept.id);
	}, [
		isSaved,
		place,
		kept.id
	]);
	const isSending = progress.state === "sending";
	const text = isSaved && !isSending ? "" : kept.text;
	const note = text.trim();
	const isNew = comment === null || kept.version === null || comment.state !== "waiting";
	const keep = (draft) => {
		setKept(draft);
		if (draft.version === null && draft.text.trim() === "") drafts.delete(place, draft.id);
		else setOnlyHere(!drafts.save(draft));
	};
	const send = async () => {
		if (isSending || note === "") return;
		const draft = isNew && kept.version !== null ? {
			...kept,
			id: crypto.randomUUID(),
			version: null,
			sent: []
		} : kept;
		keep({
			...draft,
			sent: [...new Set([...draft.sent, note])]
		});
		setProgress({ state: "sending" });
		try {
			await sendWords(post, target, {
				id: draft.id,
				version: isNew ? null : comment.version,
				body: bodyOf(note),
				sent: draft.sent.map(bodyOf)
			});
			drafts.delete(place, draft.id);
			setKept(begin(place, null));
			setProgress({ state: "sent" });
			onSent();
		} catch (error) {
			const refusal = error instanceof ConnectionProblem && error.reason === "refused" ? error : null;
			if (refusal !== null && (OVER.has(refusal.code) || isNew && refusal.code === "edited")) keep({
				...draft,
				id: crypto.randomUUID(),
				version: null,
				sent: []
			});
			setProgress({
				state: "failed",
				reason: refusal?.message ?? "This was not sent, or the answer was lost. Your text is still here, and sending it again saves it once."
			});
		}
	};
	return {
		text,
		send,
		isOnlyHere,
		drop: () => {
			drafts.delete(place, kept.id);
		},
		progress: isSaved && progress.state === "failed" ? { state: "sent" } : progress,
		isEmpty: note === "" || !isNew && note === comment.body.note,
		problem: note.length > LONGEST ? `A comment has room for ${String(LONGEST)} characters, and this has ${String(note.length)}.` : null,
		action: !isNew ? comment.version === kept.version || comment.body.note === note ? "save" : "replace" : comment === null ? "send" : "send-new",
		write: (typed) => {
			keep({
				...isSaved ? begin(place, null) : kept,
				text: typed.replace(/(?![\t\n\r])\p{Cc}/gu, "")
			});
			setProgress({ state: "idle" });
		}
	};
}
function begin(place, comment) {
	return {
		...place,
		id: comment?.id ?? crypto.randomUUID(),
		version: comment?.version ?? null,
		text: comment?.body.note ?? "",
		sent: []
	};
}
function bodyOf(note) {
	return {
		option: null,
		note
	};
}
// client/plan-reader/comment-form.tsx
var BUTTONS = {
	send: "Send",
	"send-new": "Send as a new comment",
	save: "Save",
	replace: "Replace it"
};
function CommentForm({ view, place, comment = null, onCancel = null, onSent = () => void 0 }) {
	const isConnected = useIsConnected();
	const isPhone = useIsPhone();
	const { address: { projectId, plan }, source, outline } = view;
	const block = blockOf(view, place.paragraph) ?? blockOf(view, view.selection.open) ?? outline.title ?? outline.document.blocks[0] ?? null;
	const paragraph = comment?.state === "waiting" ? comment.target.paragraph : block?.paragraph ?? EMPTY;
	const composer = useComposer({
		place,
		comment,
		comments: view.comments,
		onSent,
		target: {
			kind: "paragraph",
			projectId,
			plan,
			source,
			paragraph
		}
	});
	const { action, isEmpty, isOnlyHere, problem, progress, text } = composer;
	const isWhole = outline.title !== null && block === outline.title;
	return import_jsx_runtime.jsxs("form", {
		className: "flex w-full flex-col gap-2",
		onSubmit: (event) => {
			event.preventDefault();
			if (isConnected && !isEmpty && problem === null) composer.send();
		},
		children: [
			action === "replace" && comment !== null ? import_jsx_runtime.jsxs("p", {
				className: "rounded-lg border border-amber/40 bg-amber/8 px-2.5 py-2",
				children: ["This was changed somewhere else since. It says now: ", import_jsx_runtime.jsx("q", {
					className: "whitespace-pre-wrap",
					children: comment.body.note
				})]
			}) : null,
			import_jsx_runtime.jsx(Field, {
				error: progress.state === "failed" ? progress.reason : problem,
				label: comment !== null ? "Change your comment" : isWhole ? "Comment on the whole plan" : "Write a comment",
				children: (control) => import_jsx_runtime.jsx("textarea", {
					...control,
					className: `${control.className} max-h-[40dvh] min-h-19 field-sizing-content`,
					readOnly: progress.state === "sending",
					rows: 3,
					value: text,
					onChange: ({ target }) => {
						composer.write(target.value);
					},
					onKeyDown: (event) => {
						if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
						event.preventDefault();
						event.currentTarget.form?.requestSubmit();
					}
				})
			}),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "min-w-0 flex-1 basis-40 text-xs text-sub phone:text-compact",
						role: "status",
						children: isConnected ? hintFor(progress.state, isOnlyHere, isPhone) : `You can't send this until ${PAGE.isPhoneListener ? "your PC" : "the server"} is back. The draft stays ${PAGE.isPhoneListener ? "on this phone" : "in this browser"}.`
					}),
					onCancel === null ? null : import_jsx_runtime.jsx(Button, {
						onClick: () => {
							composer.drop();
							onCancel();
						},
						children: "Cancel"
					}),
					import_jsx_runtime.jsx(Button, {
						disabled: isEmpty || problem !== null || !isConnected,
						pending: progress.state === "sending",
						tone: "primary",
						type: "submit",
						children: BUTTONS[action]
					})
				]
			})
		]
	});
}
var EMPTY = {
	headings: [],
	heading: 0,
	hash: "0".repeat(64),
	copy: 0
};
function hintFor(state, isOnlyHere, isPhone) {
	if (state === "sending") return "Sending";
	if (state === "sent") return "Sent. An agent reads it when it next checks for comments.";
	if (isOnlyHere) return "This browser has no room to keep the draft. It is lost when you leave this page.";
	return `${isPhone ? "" : "Ctrl+Enter sends it. "}Agents see it when they next check for comments.`;
}
function placeOf({ address, outline }, id) {
	const paragraph = id ?? (outline.title === null ? null : paragraphId(outline.title.paragraph));
	return paragraph === null ? null : {
		...address,
		paragraph
	};
}
// client/plan-reader/comment-item.tsx
function CommentItem({ comment, view, about }) {
	const now = useNow();
	const place = {
		...view.address,
		paragraph: comment.id
	};
	const [isEditing, setEditing] = import_react.useState(() => drafts.find(place) !== null);
	const { body, from, pickedUpBy, result, sentAt, state } = comment;
	return import_jsx_runtime.jsxs("li", {
		className: "flex flex-col gap-1.5 border-b border-edge py-3 last:border-b-0",
		children: [
			about,
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1",
				children: [import_jsx_runtime.jsxs("p", {
					className: "min-w-0",
					children: [
						import_jsx_runtime.jsx("b", { children: "You" }),
						from.kind === "device" ? import_jsx_runtime.jsxs("span", {
							className: "text-sub",
							children: [" on ", import_jsx_runtime.jsx("bdi", { children: from.name })]
						}) : null,
						" ",
						import_jsx_runtime.jsx("time", {
							className: "text-dim",
							dateTime: sentAt,
							children: clockTime(Date.parse(sentAt), now)
						})
					]
				}), import_jsx_runtime.jsx(ReplyMark, { state })]
			}),
			isEditing ? null : import_jsx_runtime.jsx("p", {
				className: "whitespace-pre-wrap phone:text-base",
				children: body.note
			}),
			import_jsx_runtime.jsx("p", {
				className: "text-xs text-sub phone:text-compact",
				children: stateText(comment, now)
			}),
			result === null || result === "Closed by you" ? null : import_jsx_runtime.jsxs("div", {
				className: "ml-3.5 rounded-lg border border-edge bg-bg px-2.5 py-2",
				children: [import_jsx_runtime.jsxs("p", {
					className: "flex items-center gap-1.5 font-semibold",
					children: [import_jsx_runtime.jsx(ProviderMark, { provider: pickedUpBy ?? "other" }), providerName(pickedUpBy ?? "other")]
				}), import_jsx_runtime.jsx("p", {
					className: "mt-0.5 phone:text-[0.9375rem]",
					children: result
				})]
			}),
			isEditing ? import_jsx_runtime.jsx(CommentForm, {
				comment,
				place,
				view,
				onCancel: () => {
					setEditing(false);
				},
				onSent: () => {
					setEditing(false);
				}
			}) : state === "waiting" ? import_jsx_runtime.jsx(Button, {
				className: "self-start",
				onClick: () => {
					setEditing(true);
				},
				children: "Edit"
			}) : null
		]
	});
}
function stateText(comment, now) {
	const { state, pickedUpAt, pickedUpBy, doneAt, outdatedBecause, result } = comment;
	const ago = (time) => time === null ? "" : ` ${shortDuration(Math.max(0, now - Date.parse(time)))} ago`;
	switch (state) {
		case "waiting": return "Saved. An agent reads it when it next checks for comments. Until then you can edit it.";
		case "picked-up": return hasNoResult(comment, now) ? `${providerName(pickedUpBy ?? "other")} picked it up${ago(pickedUpAt)} and has not said what it did.` : `${providerName(pickedUpBy ?? "other")} picked it up${ago(pickedUpAt)}.`;
		case "done": return result === "Closed by you" ? `${CLOSED_BY_PERSON}${ago(doneAt)}. No agent said what it did.` : `Finished${ago(doneAt)}.`;
		case "outdated": return outdatedBecause === "version-gone" ? "The version of the plan that this was on is gone. No agent read it." : "The text changed before an agent read this.";
	}
}
function Quote({ comment, view, linkTo = null }) {
	const { excerpt } = comment.target;
	const text = excerpt === "" ? "A part of the plan without words" : excerpt;
	const isGone = comment.state === "outdated" && comment.outdatedBecause !== "version-gone";
	return import_jsx_runtime.jsxs("div", {
		className: "border-l-2 border-amber pl-2.5 text-sub",
		children: [isGone ? import_jsx_runtime.jsx("p", {
			className: "text-xs text-dim",
			children: "The text was"
		}) : null, import_jsx_runtime.jsx("p", {
			className: "line-clamp-4 phone:text-[0.9375rem]",
			children: linkTo === null ? text : import_jsx_runtime.jsx(Link, {
				...view.selection.linkTo(linkTo),
				className: "hover:text-ink hover:underline",
				children: text
			})
		})]
	});
}
// client/plan-reader/comments-panel.tsx
function CommentsRail({ view }) {
	const block = blockOf(view, view.selection.open);
	return import_jsx_runtime.jsx("aside", {
		"aria-label": "Comments",
		className: "sticky top-3 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-2 overflow-y-auto rounded-xl border border-edge bg-surface p-3.5",
		children: block === null || isTitle(view, block) ? import_jsx_runtime.jsx(AllInRail, { view }) : import_jsx_runtime.jsx(ThreadInRail, {
			block,
			view
		}, paragraphId(block.paragraph))
	});
}
function AllInRail({ view }) {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("h2", {
			className: "text-sm font-bold",
			children: allTitle(view)
		}),
		import_jsx_runtime.jsx(AllComments, { view }),
		import_jsx_runtime.jsx(WholeForm, { view })
	] });
}
function ThreadInRail({ block, view }) {
	const panel = import_react.useRef(null);
	const hasComments = commentsAt(view, paragraphId(block.paragraph)).length > 0;
	const start = import_react.useRef(hasComments ? "h2" : "textarea");
	import_react.useEffect(() => {
		panel.current?.querySelector(start.current)?.focus({ preventScroll: true });
	}, []);
	return import_jsx_runtime.jsxs("div", {
		ref: panel,
		className: "flex flex-col gap-2",
		onKeyDown: (event) => {
			if (event.key === "Escape") view.selection.close();
		},
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex items-center justify-between gap-2",
				children: [import_jsx_runtime.jsx("h2", {
					className: "font-semibold text-sub outline-none",
					tabIndex: -1,
					children: threadTitle(block)
				}), import_jsx_runtime.jsx(IconButton, {
					icon: "close",
					label: "Close these comments",
					onClick: view.selection.close
				})]
			}),
			import_jsx_runtime.jsx(Thread, {
				block,
				view
			}),
			import_jsx_runtime.jsx(ThreadForm, {
				block,
				view
			})
		]
	});
}
function CommentsSheet({ view }) {
	const { open, close } = view.selection;
	if (open === null) return null;
	const block = blockOf(view, open);
	if (block === null || isTitle(view, block)) return import_jsx_runtime.jsx(Sheet, {
		footer: import_jsx_runtime.jsx(WholeForm, { view }),
		title: allTitle(view),
		onClose: close,
		children: import_jsx_runtime.jsx(AllComments, { view })
	});
	return import_jsx_runtime.jsx(Sheet, {
		footer: import_jsx_runtime.jsx(ThreadForm, {
			block,
			view
		}),
		title: threadTitle(block),
		onClose: close,
		children: import_jsx_runtime.jsx(Thread, {
			block,
			view
		})
	}, open);
}
function isTitle({ outline }, block) {
	return block === outline.title;
}
function threadTitle({ type }) {
	return `Comments on this ${type === "heading" ? "section" : type === "table" || type === "code" ? type : "paragraph"}`;
}
function allTitle({ comments }) {
	return comments.length === 0 ? "Comments on this plan" : `Comments on this plan · ${String(comments.length)}`;
}
function Thread({ block, view }) {
	const id = paragraphId(block.paragraph);
	const comments = commentsAt(view, id);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", {
		className: "line-clamp-4 border-l-2 border-mint pl-2.5 text-sub phone:text-[0.9375rem]",
		children: wordsOf(block)
	}), comments.length === 0 ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "No comments yet."
	}) : import_jsx_runtime.jsx("ul", {
		className: "flex flex-col",
		children: comments.map((comment) => import_jsx_runtime.jsx(CommentItem, {
			about: paragraphId(comment.target.paragraph) === id ? null : import_jsx_runtime.jsx(Quote, {
				comment,
				view
			}),
			comment,
			view
		}, comment.id))
	})] });
}
function ThreadForm({ block, view }) {
	const place = placeOf(view, paragraphId(block.paragraph));
	return place === null ? null : import_jsx_runtime.jsx(CommentForm, {
		place,
		view
	});
}
function WholeForm({ view }) {
	const place = placeOf(view, null);
	return place === null ? null : import_jsx_runtime.jsx(CommentForm, {
		place,
		view
	});
}
function AllComments({ view }) {
	const inText = view.outline.ids;
	const lost = view.drafts.filter(({ paragraph, worktree }) => !inText.has(paragraph) || worktree !== view.address.worktree);
	const placed = [...inText.keys()].flatMap((id) => commentsAt(view, id).map((comment) => ({
		id,
		comment
	})));
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [lost.length === 0 ? null : import_jsx_runtime.jsxs("section", {
		"aria-label": "Not sent",
		className: "flex flex-col gap-3 rounded-lg border border-amber/40 bg-amber/8 p-2.5",
		children: [import_jsx_runtime.jsx("p", { children: "The text that you wrote this about changed before you sent it. You can send it about the whole plan." }), lost.map((draft) => import_jsx_runtime.jsxs("div", {
			className: "flex flex-col items-start gap-2",
			children: [import_jsx_runtime.jsx(CommentForm, {
				place: draft,
				view
			}), import_jsx_runtime.jsx(Button, {
				onClick: () => {
					drafts.delete(draft, draft.id);
				},
				children: "Delete this draft"
			})]
		}, draft.id))]
	}), placed.length === 0 ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "Nobody commented yet."
	}) : import_jsx_runtime.jsx("ul", {
		className: "flex flex-col",
		children: placed.map(({ id, comment }) => import_jsx_runtime.jsx(CommentItem, {
			about: view.placed.whole.includes(comment) && comment.outdatedBecause === void 0 ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim",
				children: "On the whole plan"
			}) : import_jsx_runtime.jsx(Quote, {
				comment,
				linkTo: id,
				view
			}),
			comment,
			view
		}, comment.id))
	})] });
}
// client/plan-reader/comments.ts
function commentsOn(replies, { projectId, plan, source }, versions) {
	const sources = versions.filter((version) => version.plan === plan).map((version) => version.source);
	const isFirst = sources[0] !== void 0 && isSameSource(sources[0], source);
	return replies.flatMap(({ target, ...reply }) => {
		if (target.kind !== "paragraph" || target.projectId !== projectId || target.plan !== plan) return [];
		return isSameSource(target.source, source) || isFirst && !sources.some((one) => isSameSource(one, target.source)) ? [{
			...reply,
			target
		}] : [];
	});
}
function placeComments(comments, outline) {
	const placed = {
		beside: new Map(),
		near: new Map(),
		whole: []
	};
	const add = (map, id, comment) => {
		map.set(id, [...map.get(id) ?? [], comment]);
	};
	const inText = new Set(outline.shown.filter(({ type }) => type !== "heading").map(({ paragraph }) => paragraphId(paragraph)));
	const title = outline.title === null ? null : paragraphId(outline.title.paragraph);
	const headingOf = headingFinder(outline);
	for (const comment of comments) {
		const id = paragraphId(comment.target.paragraph);
		const heading = headingOf(comment.target.paragraph);
		if (id === title) placed.whole.push(comment);
		else if (inText.has(id)) add(placed.beside, id, comment);
		else if (heading === null) placed.whole.push(comment);
		else add(placed.near, paragraphId(heading.paragraph), comment);
	}
	return placed;
}
// client/plan-reader/contents.tsx
function Contents({ view, replace = false }) {
	const counts = openComments(view);
	return import_jsx_runtime.jsx("ul", {
		className: "flex flex-col gap-0.5 phone:gap-0 phone:overflow-hidden phone:rounded-xl phone:border phone:border-edge phone:bg-surface",
		children: view.outline.entries.map(({ id, anchor, slice, title, isInside }) => {
			const count = counts.get(id) ?? 0;
			return import_jsx_runtime.jsx("li", {
				className: "phone:not-last:border-b phone:not-last:border-hair",
				children: import_jsx_runtime.jsxs(Link, {
					preventScrollReset: true,
					className: `flex min-h-8 items-center gap-2 rounded-lg px-2 py-1 text-sub hover:bg-hover hover:text-ink phone:min-h-12 phone:rounded-none phone:px-4 phone:py-2.5 phone:text-[0.9375rem] phone:text-ink ${isInside && slice === null ? "pl-5 phone:pl-8" : ""}`,
					replace,
					to: headingLink(view, anchor),
					children: [
						slice === null ? null : import_jsx_runtime.jsx(StageMark, { stage: stageOf(view, slice) }),
						import_jsx_runtime.jsxs("span", {
							className: "min-w-0 flex-1 truncate phone:whitespace-normal",
							children: [title, slice === null ? null : import_jsx_runtime.jsx("span", {
								className: "hidden text-compact text-sub phone:block",
								children: view.questions.get(slice.ref)?.label ?? capital(slice.state)
							})]
						}),
						count === 0 ? null : import_jsx_runtime.jsxs("b", {
							className: "font-mono text-xs text-amber",
							children: [import_jsx_runtime.jsx("span", {
								className: "sr-only",
								children: ", open comments: "
							}), count]
						})
					]
				})
			}, id);
		})
	});
}
function openComments(view) {
	const counts = new Map();
	const ids = new Map(view.outline.entries.map(({ anchor, id }) => [anchor, id]));
	let entry = null;
	for (const [id, block] of view.outline.ids) {
		if (block.type === "heading") entry = ids.get(block.anchor) ?? entry;
		if (entry === null) continue;
		const open = commentsAt(view, id).filter(({ state }) => state === "waiting" || state === "picked-up").length;
		counts.set(entry, (counts.get(entry) ?? 0) + open);
	}
	return counts;
}
// client/plan-reader/plan-header.tsx
var STATES = {
	proposed: {
		name: "Proposed",
		color: "border-sky/50 text-sky"
	},
	active: {
		name: "Active",
		color: "border-mint/50 text-mint"
	},
	complete: {
		name: "Complete",
		color: "border-merged/50 text-merged"
	},
	superseded: {
		name: "Superseded",
		color: "border-edge-strong text-sub"
	}
};
function PlanHeader({ view, versions, isRead }) {
	const isPhone = useIsPhone();
	const { document } = view.outline;
	const state = document.state === null ? null : STATES[document.state];
	const merged = document.slices.filter((slice) => slice.state === "merged").length;
	return import_jsx_runtime.jsxs("header", {
		className: "flex flex-col gap-2",
		children: [
			isPhone ? null : import_jsx_runtime.jsxs("p", {
				className: "text-xs text-sub",
				children: [
					view.project.name,
					" ",
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "text-dim",
						children: "›"
					}),
					" ",
					import_jsx_runtime.jsx(Link, {
						className: "hover:text-ink hover:underline",
						to: linkTo("/plans", { project: view.project.id }),
						children: "Plans"
					})
				]
			}),
			import_jsx_runtime.jsx("p", {
				"aria-hidden": "true",
				className: "text-2xl/[1.25] font-bold tracking-tight phone:text-[1.625rem]/[1.2]",
				children: document.title
			}),
			import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sub phone:text-sm",
				children: [
					state === null ? null : import_jsx_runtime.jsx("span", {
						className: `rounded border px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase ${state.color}`,
						children: state.name
					}),
					document.slices.length === 0 ? null : import_jsx_runtime.jsxs("span", {
						className: "inline-flex flex-wrap items-center gap-x-2 gap-y-1",
						children: [
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "inline-flex flex-wrap gap-1",
								children: document.slices.map((slice) => import_jsx_runtime.jsx("span", {
									title: view.questions.get(slice.ref)?.label,
									className: `size-2 rounded-xs border ${view.questions.has(slice.ref) ? "hatched border-amber" : slice.state === "merged" ? "border-merged bg-merged" : slice.state === "in progress" ? "border-mint bg-mint/40" : "border-control"}`
								}, slice.ref))
							}),
							merged,
							" of ",
							document.slices.length,
							" ",
							document.slices.length === 1 ? "slice" : "slices",
							" merged"
						]
					}),
					import_jsx_runtime.jsxs("span", { children: [
						"About ",
						minutesToRead(document),
						" min"
					] }),
					isRead ? import_jsx_runtime.jsxs("span", {
						className: "inline-flex items-center gap-1 text-mint",
						children: [import_jsx_runtime.jsx(Icon, { name: "check" }), "Read"]
					}) : null
				]
			}),
			versions.length > 1 || view.source.kind === "worktree" ? import_jsx_runtime.jsx(Versions, {
				versions,
				view
			}) : null,
			document.state === "proposed" ? import_jsx_runtime.jsxs("p", {
				className: "mt-1 rounded-xl border border-edge bg-bg px-3.5 py-3 text-sub phone:bg-surface phone:text-[0.9375rem]",
				children: [
					import_jsx_runtime.jsx("b", {
						className: "text-ink",
						children: "Read and comment here."
					}),
					" The go-ahead to build stays in chat. ",
					isPhone ? "Tap a paragraph to comment on it." : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						"Use the ",
						import_jsx_runtime.jsx(Icon, {
							className: "inline size-4 align-text-bottom",
							name: "message"
						}),
						" button beside a paragraph to comment on it."
					] }),
					" Agents see comments when they next check for them."
				]
			}) : null
		]
	});
}
function versionName(source) {
	return source.kind === "default" ? "Default branch" : source.branch ?? "A worktree without a branch";
}
function VersionLinks({ projectId, versions, current }) {
	return import_jsx_runtime.jsx("ul", {
		className: "flex flex-wrap gap-1.5",
		children: versions.map(({ plan, source }) => {
			const worktree = worktreeOf(source);
			const isCurrent = current !== null && worktreeOf(current) === worktree;
			return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(Link, {
				"aria-current": isCurrent ? "true" : void 0,
				className: "inline-flex min-h-7.5 items-center rounded-lg border border-edge bg-bg px-2.5 text-sub hover:bg-hover hover:text-ink aria-current:border-mint/40 aria-current:bg-mint/10 aria-current:font-semibold aria-current:text-mint phone:min-h-11 phone:px-3.5 phone:text-sm",
				to: linkTo("/plan", {
					project: projectId,
					plan,
					worktree
				}),
				children: import_jsx_runtime.jsx("bdi", { children: versionName(source) })
			}) }, worktree ?? "default");
		})
	});
}
function Versions({ view, versions }) {
	return import_jsx_runtime.jsxs("nav", {
		"aria-label": "Versions of this plan",
		className: "mt-1 flex flex-col gap-1.5",
		children: [import_jsx_runtime.jsxs("p", {
			className: "text-sub phone:text-sm",
			children: [
				versions.length === 1 ? "This plan is not on the default branch yet. You are reading" : `This plan has ${String(versions.length)} versions. You are reading`,
				" ",
				import_jsx_runtime.jsx("b", {
					className: "text-ink",
					children: import_jsx_runtime.jsx("bdi", { children: versionName(view.source) })
				}),
				"."
			]
		}), versions.length === 1 ? null : import_jsx_runtime.jsx(VersionLinks, {
			current: view.source,
			projectId: view.project.id,
			versions
		})]
	});
}
// client/plan-reader/read-mark.tsx
function ReadMark({ document: { projectId, plan, hash }, isRead }) {
	const isConnected = useIsConnected();
	const [progress, setProgress] = import_react.useState("idle");
	const [problem, setProblem] = import_react.useState(null);
	const status = import_react.useRef(null);
	const isDone = isRead || progress === "sent";
	const mark = async () => {
		setProgress("sending");
		setProblem(null);
		const request = {
			projectId,
			plan,
			hash
		};
		try {
			await ask("POST", "/api/inbox/read", object({}), request);
			status.current?.focus({ preventScroll: true });
			setProgress("sent");
		} catch (error) {
			setProgress("idle");
			setProblem(error instanceof ConnectionProblem && error.reason === "refused" ? error.message : "This was not saved, or the answer was lost. Try again.");
		}
	};
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "The end of the plan",
		className: "mt-8 flex flex-col items-start gap-2 border-t border-edge pt-5",
		children: [
			import_jsx_runtime.jsx("p", {
				ref: status,
				className: "flex items-center gap-1.5 outline-none phone:text-base",
				role: "status",
				tabIndex: -1,
				children: isDone ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Icon, {
					className: "size-4 text-mint",
					name: "check"
				}), "You marked this plan as read. The go-ahead to build stays in chat."] }) : "You reached the end of this plan."
			}),
			isDone ? null : import_jsx_runtime.jsx(Button, {
				disabled: !isConnected,
				pending: progress === "sending",
				tone: "primary",
				onClick: () => {
					mark();
				},
				children: "Mark as read"
			}),
			isConnected || isDone ? null : import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "You can mark it once the connection is back."
			}),
			problem === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-rose",
				role: "alert",
				children: problem
			})
		]
	});
}
// client/plan-reader/reading-line.tsx
function ReadingLine() {
	const line = import_react.useRef(null);
	import_react.useEffect(() => {
		const draw = () => {
			const { scrollHeight, clientHeight } = document.documentElement;
			const part = scrollHeight <= clientHeight ? 1 : Math.min(1, Math.max(0, scrollY / (scrollHeight - clientHeight)));
			line.current?.style.setProperty("transform", `scaleX(${String(part)})`);
		};
		draw();
		addEventListener("scroll", draw, { passive: true });
		return () => {
			removeEventListener("scroll", draw);
		};
	}, []);
	return import_jsx_runtime.jsx("span", {
		ref: line,
		"aria-hidden": "true",
		className: "absolute inset-x-0 -bottom-px h-0.5 origin-left bg-mint"
	});
}
// client/plan-reader/use-arrival.ts
function useArrival(isReady, aim) {
	const { key, hash } = useLocation();
	const type = useNavigationType();
	const last = import_react.useRef(null);
	useSavedPlace(isReady, key);
	import_react.useEffect(() => {
		const earlier = last.current;
		if (!isReady || earlier?.key === key) return;
		last.current = {
			key,
			aim
		};
		if (type === Action.Pop) {
			const saved = earlier === null ? savedPlace(key) : null;
			if (saved !== null) scrollTo({
				top: saved,
				behavior: "instant"
			});
			if (saved !== null || earlier !== null) return;
		}
		if (aim === null || aim === earlier?.aim && hash === "") return;
		const target = document.getElementById(aim);
		target?.scrollIntoView({
			block: "start",
			behavior: "instant"
		});
		if (target?.tabIndex === -1) target.focus({ preventScroll: true });
	}, [
		isReady,
		key,
		hash,
		aim,
		type
	]);
}
var name = (key) => `upshot.reading.${key} ${location.pathname}${location.search}`;
var [opening] = performance.getEntriesByType("navigation");
if (opening instanceof PerformanceNavigationTiming && opening.type === "navigate") sessionStorage.removeItem(name("default"));
function savedPlace(key) {
	const saved = sessionStorage.getItem(name(key));
	return saved === null ? null : Number(saved);
}
function useSavedPlace(isReady, key) {
	import_react.useLayoutEffect(() => {
		if (!isReady) return;
		const item = name(key);
		let place = scrollY;
		const note = () => {
			place = scrollY;
		};
		const save = () => {
			try {
				sessionStorage.setItem(item, String(place));
			} catch {}
		};
		addEventListener("scroll", note, { passive: true });
		addEventListener("pagehide", save);
		return () => {
			removeEventListener("scroll", note);
			removeEventListener("pagehide", save);
			save();
		};
	}, [isReady, key]);
}
// client/plan-reader/place.ts
function placesIn(article) {
	return new Map([...article?.querySelectorAll("[data-paragraph]") ?? []].map((row) => [row.dataset["paragraph"] ?? "", row.getBoundingClientRect().top]));
}
function keepPlace(article, before) {
	if (scrollY === 0) return;
	const after = placesIn(article);
	const line = innerHeight / 3;
	const [id, top] = [...before].filter(([id]) => after.has(id)).sort(([, a], [, b]) => Math.abs(a - line) - Math.abs(b - line))[0] ?? ["", 0];
	const now = after.get(id);
	if (now !== void 0) scrollBy({
		top: now - top,
		behavior: "instant"
	});
}
// client/plan-reader/use-document.ts
function useDocument({ projectId, plan, worktree }, hash, article) {
	const isConnected = useIsConnected();
	const [held, setHeld] = import_react.useState(null);
	const [problem, setProblem] = import_react.useState(null);
	const [attempt, setAttempt] = import_react.useState(0);
	const before = import_react.useRef(null);
	const isNewest = (held?.document ?? null)?.hash === hash;
	import_react.useEffect(() => {
		if (!isConnected || isNewest) return;
		let isLeft = false;
		const query = new URLSearchParams({
			project: projectId,
			plan,
			...worktree === null ? {} : { worktree }
		});
		ask("GET", `/api/plan-text?${query.toString()}`, planDocumentSchema).then((next) => {
			if (isLeft) return;
			before.current = placesIn(article.current);
			setProblem(null);
			setHeld((earlier) => ({
				document: next,
				outline: outlineOf(next),
				changed: earlier === null ? null : changedSince(earlier, next)
			}));
		}, (error) => {
			if (!isLeft) setProblem({ message: error instanceof ConnectionProblem && error.reason === "refused" ? error.message : null });
		});
		return () => {
			isLeft = true;
		};
	}, [
		isConnected,
		isNewest,
		projectId,
		plan,
		worktree,
		hash,
		attempt,
		article
	]);
	import_react.useLayoutEffect(() => {
		if (article.current !== null && before.current !== null) keepPlace(article.current, before.current);
		before.current = null;
	}, [held, article]);
	return {
		held,
		problem,
		retry: () => {
			setProblem(null);
			setAttempt((count) => count + 1);
		},
		dismissChange: () => {
			before.current = placesIn(article.current);
			setHeld((earlier) => earlier === null ? null : {
				...earlier,
				changed: null
			});
		}
	};
}
function changedSince({ document, changed }, next) {
	if (next.hash === document.hash) return changed;
	const known = new Set(document.blocks.map(({ paragraph }) => paragraphId(paragraph)));
	const ids = next.blocks.map(({ paragraph }) => paragraphId(paragraph));
	return new Set(ids.filter((id) => !known.has(id) || changed?.has(id) === true));
}
// client/plan-reader/use-selection.ts
var PARAGRAPH = "paragraph";
function useSelection(hasRail, fromComment) {
	const location = useLocation();
	const openedHere = wasOpenedHere(location.state) ? OPENED_HERE : null;
	const navigate = useNavigate();
	const [search] = useSearchParams();
	const closing = import_react.useRef(false);
	import_react.useEffect(() => {
		closing.current = false;
	}, [location.key]);
	const open = search.get(PARAGRAPH) ?? fromComment;
	const addressWith = (id) => {
		const next = new URLSearchParams(search);
		next.delete("comment");
		if (id === null) next.delete(PARAGRAPH);
		else next.set(PARAGRAPH, id);
		return `${location.pathname}?${next.toString()}`;
	};
	return {
		open,
		linkTo: (id) => ({
			to: addressWith(id),
			preventScrollReset: true,
			replace: hasRail || open !== null,
			state: hasRail ? null : open === null ? OPENED_HERE : openedHere
		}),
		close: () => {
			if (closing.current) return;
			closing.current = true;
			if (openedHere !== null) navigate(-1);
			else navigate(addressWith(null), {
				replace: true,
				preventScrollReset: true
			});
		}
	};
}
var OPENED_HERE = { openedThread: true };
function wasOpenedHere(state) {
	return typeof state === "object" && state !== null && "openedThread" in state;
}
// client/plan-reader/index.tsx
function PlanScreen() {
	const { project: id, plan, worktree, comment } = useParameters();
	const project = useProject(id)?.data;
	const inbox = useInbox();
	if (id === null || plan === null) return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "document",
			title: "No plan is open",
			children: "Choose a project, and then one of its plans."
		})
	});
	if (project === void 0) return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(Loading, { children: "Loading the project" })
	});
	if (project.state === "unavailable") return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(ErrorState, {
			title: `${project.name} could not be read`,
			children: "The dashboard tries again by itself, and nothing was changed."
		})
	});
	const versions = project.planVersions.filter((version) => version.plan === plan);
	const isKnown = inbox?.data.replies.some((reply) => reply.id === comment && reply.target.kind === "paragraph" && reply.target.projectId === id && reply.target.plan === plan) ?? false;
	const version = findVersion(versions, plan, worktree) ?? (isKnown ? versions[0] : void 0);
	if (version === void 0) return import_jsx_runtime.jsx(Gone, {
		project,
		versions
	});
	return import_jsx_runtime.jsx(Reader, {
		project,
		version,
		versions
	}, JSON.stringify([
		id,
		plan,
		worktreeOf(version.source)
	]));
}
function Gone({ project, versions }) {
	const all = import_jsx_runtime.jsxs(Link, {
		className: buttonClass(),
		to: linkTo("/plans", { project: project.id }),
		children: ["All plans of ", project.name]
	});
	return import_jsx_runtime.jsx(Screen, {
		place: project.name,
		title: "Plan",
		children: versions.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
			action: all,
			icon: "document",
			title: "This plan is not here",
			children: "It may have another name now, or its branch is gone."
		}) : import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(VersionLinks, {
				current: null,
				projectId: project.id,
				versions
			}),
			icon: "document",
			title: "This version is gone",
			children: "Its worktree was removed, or it has the same text as the default branch now. These versions are left:"
		})
	});
}
var NO_REPLIES = [];
function Reader({ project, version, versions }) {
	const article = import_react.useRef(null);
	const isPhone = useIsPhone();
	const hasRail = useHasRoom(RAIL) && !isPhone;
	const inbox = useInbox()?.data;
	const { hash } = useLocation();
	const { slice, comment: commentId } = useParameters();
	const address = {
		projectId: project.id,
		plan: version.plan,
		worktree: worktreeOf(version.source)
	};
	const reading = useDocument(address, version.hash, article);
	const outline = reading.held?.outline ?? null;
	const place = {
		projectId: project.id,
		plan: version.plan,
		source: version.source
	};
	const comments = commentsOn(inbox?.replies ?? NO_REPLIES, place, versions);
	const placed = outline === null ? null : placeComments(comments, outline);
	const fromComment = outline === null || placed === null ? null : placeOfComment(commentId, placed, outline.title === null ? "all" : paragraphId(outline.title.paragraph));
	const selection = useSelection(hasRail, fromComment);
	const drafts = useDrafts(place, versions, comments);
	const [tapped, setTapped] = import_react.useState(null);
	const questions = new Map((outline?.document.slices ?? []).flatMap((slice) => {
		const wait = waitingOn(inbox ?? null, project.id, slice);
		return wait === null ? [] : [[slice.ref, wait]];
	}));
	const view = outline === null || placed === null ? null : {
		project,
		address,
		source: version.source,
		outline,
		comments,
		placed,
		drafts,
		questions,
		selection,
		tapped,
		changed: reading.held?.changed ?? null,
		tap: isPhone ? setTapped : null
	};
	useArrival(view !== null, aimOf(view, {
		hash,
		slice,
		isComment: fromComment !== null
	}));
	useFocusAfterClosing(selection.open);
	const screen = {
		title: version.title,
		place: `${project.name} · ${version.source.kind === "default" ? "Plan" : versionName(version.source)}`
	};
	if (view === null || reading.held === null) return import_jsx_runtime.jsx(Screen, {
		...screen,
		children: import_jsx_runtime.jsx(NoText, {
			reading,
			versions
		})
	});
	const isRead = inbox?.readPlans.some((read) => read.projectId === project.id && read.plan === version.plan && read.hash === reading.held?.document.hash) ?? false;
	const text = import_jsx_runtime.jsxs("article", {
		ref: article,
		children: [
			import_jsx_runtime.jsx(PlanHeader, {
				isRead,
				versions,
				view
			}),
			import_jsx_runtime.jsx(Changes, { reading }),
			import_jsx_runtime.jsx("div", {
				className: "mt-3 text-[0.9375rem]/[1.65] text-ink/92 phone:text-[1.0625rem]/[1.6]",
				children: import_jsx_runtime.jsx(Parts, {
					parts: nest(view.outline.shown),
					view
				})
			}),
			reading.held.document.state === "proposed" ? import_jsx_runtime.jsx(ReadMark, {
				document: reading.held.document,
				isRead
			}, reading.held.document.hash) : null
		]
	});
	if (isPhone) return import_jsx_runtime.jsxs(Screen, {
		...screen,
		actions: import_jsx_runtime.jsx(PhoneActions, { view }),
		bottom: import_jsx_runtime.jsx(PhoneBar, {
			view,
			onClear: () => {
				setTapped(null);
			}
		}),
		children: [
			text,
			import_jsx_runtime.jsx(ContentsSheet, { view }),
			import_jsx_runtime.jsx(CommentsSheet, { view })
		]
	});
	return import_jsx_runtime.jsxs(Screen, {
		...screen,
		children: [import_jsx_runtime.jsxs("div", {
			className: `grid items-start gap-3.5 ${hasRail ? "grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[14.375rem_minmax(0,1fr)_21.5rem]" : "grid-cols-1"}`,
			children: [
				hasRail ? import_jsx_runtime.jsxs("nav", {
					"aria-label": "Contents",
					className: "sticky top-3 hidden max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border border-edge bg-surface p-2 xl:block",
					children: [import_jsx_runtime.jsx("h2", {
						className: "label px-2 py-1.5",
						children: "Contents"
					}), import_jsx_runtime.jsx(Contents, { view })]
				}) : null,
				import_jsx_runtime.jsx("div", {
					className: "rounded-xl border border-edge bg-surface pt-5 pr-13 pb-10 pl-7",
					children: import_jsx_runtime.jsxs("div", {
						className: "mx-auto max-w-176",
						children: [import_jsx_runtime.jsxs("div", {
							className: `-mb-6 flex justify-end gap-1.5 ${hasRail ? "xl:hidden" : ""}`,
							children: [hasRail ? null : import_jsx_runtime.jsxs(Link, {
								...selection.linkTo("all"),
								className: toolbar,
								children: [
									import_jsx_runtime.jsx(Icon, { name: "message" }),
									"Comments",
									comments.length === 0 ? "" : ` · ${String(comments.length)}`
								]
							}), import_jsx_runtime.jsx(Popover, {
								button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Icon, { name: "list" }), "Contents"] }),
								buttonClass: toolbar,
								label: "Contents",
								children: import_jsx_runtime.jsx("nav", {
									"aria-label": "Contents",
									children: import_jsx_runtime.jsx(Contents, { view })
								})
							})]
						}), text]
					})
				}),
				hasRail ? import_jsx_runtime.jsx(CommentsRail, { view }) : null
			]
		}), hasRail ? null : import_jsx_runtime.jsx(CommentsSheet, { view })]
	});
}
var toolbar = "relative z-1 inline-flex min-h-7.5 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-xs text-sub hover:bg-hover hover:text-ink";
function placeOfComment(id, { beside, near, whole }, title) {
	if (whole.some((comment) => comment.id === id)) return title;
	return [...beside, ...near].find(([, comments]) => comments.some((comment) => comment.id === id))?.[0] ?? null;
}
function NoText({ reading: { problem, retry }, versions }) {
	if (!useIsConnected()) return import_jsx_runtime.jsx(EmptyState, {
		icon: "offline",
		title: "This plan is not open yet",
		children: PAGE.isPhoneListener ? "The text of a plan is not kept on this phone. It opens by itself when your PC answers again." : "The text of a plan is not kept in this browser. It opens by itself when the server answers again."
	});
	if (problem === null) return import_jsx_runtime.jsx(Loading, { children: "Loading the plan" });
	return import_jsx_runtime.jsxs(ErrorState, {
		title: "The plan could not be loaded",
		onRetry: retry,
		children: [problem.message ?? "The answer did not arrive. Nothing was changed.", versions.length > 1 ? " Another version of it may open." : ""]
	});
}
function Changes({ reading: { held, problem, retry, dismissChange } }) {
	const isPhone = useIsPhone();
	const changed = held?.changed ?? null;
	const name = `pointer-events-auto flex items-center gap-2 rounded-xl border bg-elev py-1.5 pr-1.5 pl-3 shadow-2xl ${problem === null ? "border-sky/50" : "border-rose/50"}`;
	return import_jsx_runtime.jsx("div", {
		className: `pointer-events-none sticky z-5 flex h-0 justify-center ${isPhone ? "top-16" : "top-3"}`,
		role: "status",
		children: problem !== null ? import_jsx_runtime.jsxs("div", {
			className: name,
			children: [import_jsx_runtime.jsx("span", { children: "The newest text could not be loaded." }), import_jsx_runtime.jsx(Button, {
				onClick: retry,
				children: "Try again"
			})]
		}) : changed === null ? null : import_jsx_runtime.jsxs("div", {
			className: `${name} h-max`,
			children: [import_jsx_runtime.jsxs("span", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-sky",
					children: "This plan changed."
				}),
				" ",
				changed.size === 0 ? "Some of its text is gone." : `${String(changed.size)} ${changed.size === 1 ? "part is" : "parts are"} new and marked.`
			] }), import_jsx_runtime.jsx(IconButton, {
				icon: "close",
				label: "Hide this and the marks",
				onClick: dismissChange
			})]
		})
	});
}
function PhoneActions({ view }) {
	const { link, state } = useSheet("contents");
	const count = view.comments.length;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs(Link, {
			...view.selection.linkTo("all"),
			"aria-label": count === 0 ? "Comments" : `Comments, ${String(count)}`,
			className: `${iconButtonClass} relative`,
			"data-thread": "all",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-5.5",
				name: "message"
			}), count === 0 ? null : import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-mint px-1 font-mono text-2xs font-bold text-on-fill",
				children: count
			})]
		}),
		import_jsx_runtime.jsx(Link, {
			preventScrollReset: true,
			"aria-label": "Contents",
			className: iconButtonClass,
			state,
			to: link,
			children: import_jsx_runtime.jsx(Icon, {
				className: "size-5.5",
				name: "list"
			})
		}),
		import_jsx_runtime.jsx(ReadingLine, {})
	] });
}
function ContentsSheet({ view }) {
	const { isOpen, close } = useSheet("contents");
	return isOpen ? import_jsx_runtime.jsx(Sheet, {
		title: "Contents",
		onClose: close,
		children: import_jsx_runtime.jsx(Contents, {
			replace: true,
			view
		})
	}) : null;
}
function PhoneBar({ view, onClear }) {
	const block = blockOf(view, view.tapped);
	if (block === null) {
		const { title } = view.outline;
		return import_jsx_runtime.jsxs(Link, {
			...view.selection.linkTo(title === null ? "all" : paragraphId(title.paragraph)),
			className: "flex min-h-11 items-center gap-2.5 rounded-full border border-control bg-bg px-4 text-sub",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-5",
				name: "message"
			}), "Comment on this plan"]
		});
	}
	return import_jsx_runtime.jsxs("div", {
		className: "flex items-center gap-2",
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "min-w-0 flex-1 truncate text-sm text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "sr-only",
					children: "Chosen: "
				}), firstWords(wordsOf(block))]
			}),
			import_jsx_runtime.jsxs(Link, {
				...view.selection.linkTo(paragraphId(block.paragraph)),
				className: buttonClass("primary"),
				children: [import_jsx_runtime.jsx(Icon, { name: "message" }), "Comment"]
			}),
			import_jsx_runtime.jsx(IconButton, {
				icon: "close",
				label: "Choose nothing",
				onClick: onClear
			})
		]
	});
}
function useFocusAfterClosing(open) {
	const last = import_react.useRef(open);
	import_react.useEffect(() => {
		const before = last.current;
		last.current = open;
		if (before === null || open !== null || document.activeElement !== document.body) return;
		document.querySelector(`[data-thread="${CSS.escape(before)}"]`)?.focus({ preventScroll: true });
	}, [open]);
}
var RAIL = "(min-width: 1041px)";
function useHasRoom(query) {
	return import_react.useSyncExternalStore((changed) => {
		const media = matchMedia(query);
		media.addEventListener("change", changed);
		return () => {
			media.removeEventListener("change", changed);
		};
	}, () => matchMedia(query).matches);
}
// client/plans/slices.ts
function sliceStatus({ state, ready }) {
	if (state !== "authorized") return state;
	return ready ? "ready" : "blocked";
}
var FILTERS = [
	"in progress",
	"authorized",
	"blocked",
	"proposed",
	"merged",
	"not kept",
	"superseded"
];
function readFilter(text) {
	return FILTERS.find((filter) => filter === text) ?? null;
}
function passes(slice, filter) {
	return filter === null || (filter === "blocked" ? sliceStatus(slice) === "blocked" : slice.state === filter);
}
function planProgress({ plans, slices }) {
	return plans.map(({ name, title }) => {
		const own = slices.filter(({ plan }) => plan === name);
		const count = (status) => own.filter((slice) => sliceStatus(slice) === status).length;
		const merged = count("merged");
		return {
			name,
			title,
			total: own.length,
			merged,
			inProgress: count("in progress"),
			blocked: count("blocked"),
			open: own.length - merged
		};
	});
}
function searchOf({ plans }, query) {
	const words = query.toLowerCase().split(/\s+/).filter((word) => word !== "");
	const titles = new Map(plans.map(({ name, title }) => [name, title]));
	return ({ ref, title, summary, plan }) => {
		const text = [
			ref,
			title,
			summary,
			titles.get(plan)
		].join(" ").toLowerCase();
		return words.every((word) => text.includes(word));
	};
}
function filterSlices(plans, { plan, showsMerged, status: wanted, query }) {
	const inPlan = slicesOf(plans, plan);
	const found = inPlan.filter((slice) => showsMerged || slice.state !== "merged").filter(searchOf(plans, query));
	const status = !showsMerged && wanted === "merged" ? null : wanted;
	const counts = FILTERS.map((key) => ({
		key,
		count: found.filter((slice) => passes(slice, key)).length
	}));
	return {
		slices: found.filter((slice) => passes(slice, status)),
		status,
		chips: [{
			key: null,
			count: found.length
		}, ...counts.filter(({ key, count }) => count > 0 || key === status)],
		mergedCount: inPlan.filter(({ state }) => state === "merged").length
	};
}
function slicesOf({ slices }, plan) {
	return plan === null ? slices : slices.filter((slice) => slice.plan === plan);
}
function boardLanes(plans, { plan, query }) {
	const inPlan = slicesOf(plans, plan);
	const found = inPlan.filter(searchOf(plans, query));
	const lane = (state) => found.filter((slice) => slice.state === state);
	const [notKept, superseded] = [lane("not kept"), lane("superseded")];
	const ended = notKept.length === 0 ? "Superseded" : superseded.length === 0 ? "Not kept" : "Not kept or superseded";
	return {
		lanes: [
			{
				title: "In progress",
				slices: lane("in progress")
			},
			{
				title: "Authorized",
				slices: lane("authorized")
			},
			{
				title: "Proposed",
				slices: lane("proposed")
			},
			...notKept.length + superseded.length === 0 ? [] : [{
				title: ended,
				slices: [...notKept, ...superseded]
			}]
		],
		merged: lane("merged"),
		mergedCount: inPlan.filter(({ state }) => state === "merged").length
	};
}
function defaultSlice(slices) {
	const first = (status) => slices.find((slice) => sliceStatus(slice) === status);
	return first("in progress") ?? first("blocked") ?? first("ready") ?? slices[0] ?? null;
}
// client/plans/marks.tsx
var STATUSES = {
	"in progress": {
		name: "In progress",
		color: "text-mint",
		stage: "implementation"
	},
	ready: {
		name: "Ready",
		color: "text-ink",
		stage: "not-started"
	},
	blocked: {
		name: "Blocked",
		color: "text-amber",
		stage: "waiting"
	},
	proposed: {
		name: "Proposed",
		color: "text-sub",
		stage: "not-started"
	},
	merged: {
		name: "Merged",
		color: "text-merged",
		stage: "merged"
	},
	"not kept": {
		name: "Not kept",
		color: "text-dim",
		stage: "not-started"
	},
	superseded: {
		name: "Superseded",
		color: "text-dim",
		stage: "not-started"
	}
};
var PHASES = {
	Planning: {
		stage: "planning",
		name: "planning"
	},
	Implementation: {
		stage: "implementation",
		name: "implementation"
	},
	Review: {
		stage: "review",
		name: "review"
	},
	Session: null
};
function StatusTag({ slice, project, isShort = false }) {
	const wait = waitingOn(useInbox()?.data ?? null, project.id, slice);
	const { tasks } = project;
	const status = sliceStatus(slice);
	const { name, color, stage } = wait === null ? STATUSES[status] : {
		name: wait.label,
		color: "text-amber",
		stage: "waiting"
	};
	const running = wait === null && status === "in progress" ? tasks.findLast((task) => task.sliceRef === slice.ref && isRunning(task)) : void 0;
	const phase = running === void 0 ? null : PHASES[running.role];
	return import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold phone:text-compact ${color}`,
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "inline-flex",
			children: import_jsx_runtime.jsx(StageMark, { stage: phase?.stage ?? stage })
		}), import_jsx_runtime.jsxs("span", { children: [name, phase === null ? null : import_jsx_runtime.jsxs("span", {
			className: isShort ? "sr-only" : void 0,
			children: [" · ", phase.name]
		})] })]
	});
}
function ProgressBar({ done, total, className = "w-24" }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: `inline-block h-1 flex-none overflow-hidden rounded-full bg-edge-strong ${className}`,
		children: import_jsx_runtime.jsx("span", {
			className: "block h-full bg-merged",
			style: { width: `${String(total === 0 ? 0 : 100 * done / total)}%` }
		})
	});
}
var PIPS = {
	merged: "bg-merged",
	"in progress": "bg-mint",
	blocked: "hatched inset-ring inset-ring-amber/70",
	ready: "inset-ring inset-ring-sub",
	proposed: "inset-ring inset-ring-edge-strong",
	"not kept": "inset-ring inset-ring-edge",
	superseded: "inset-ring inset-ring-edge"
};
function Pips({ slices, projectId }) {
	const inbox = useInbox()?.data ?? null;
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "flex flex-none flex-wrap gap-0.75 empty:hidden",
		children: slices.map((slice) => {
			const wait = waitingOn(inbox, projectId, slice);
			return import_jsx_runtime.jsx("i", {
				className: `size-2 rounded-xs ${wait ? "hatched border border-amber" : PIPS[sliceStatus(slice)]}`,
				title: wait?.label
			}, slice.ref);
		})
	});
}
function Tag({ tone = "border-edge text-sub", children }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${tone}`,
		children
	});
}
function plural(count, one, many = `${one}s`) {
	return `${String(count)} ${count === 1 ? one : many}`;
}
// client/plans/work.ts
function runningTasks(projects) {
	return projects.flatMap((project) => project.state === "available" ? project.tasks.filter(isRunning) : []);
}
function nameOf(model) {
	const name = modelName(model ?? "");
	return name === "" ? "Unknown model" : name;
}
function allocation(tasks, pools) {
	return [...Map.groupBy(tasks, ({ model }) => model)].map(([model, own]) => {
		const used = new Set(own.flatMap(({ poolIds }) => poolIds));
		const tightest = pools.filter(({ id }) => used.has(id)).flatMap((pool) => bindingWindow(pool) ?? []).filter(({ unit }) => unit === "%" || unit === "percent").sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))[0];
		const [first] = own;
		return {
			model,
			count: own.length,
			name: nameOf(model),
			provider: first === void 0 ? "other" : providerOf(first),
			left: tightest?.remaining ?? null,
			isStale: tightest?.stale ?? false
		};
	}).sort((a, b) => b.count - a.count);
}
function coverageOf({ sources, activeCount }) {
	const gaps = [];
	if (sources.plans === "partial") gaps.push("Some plans could not be read");
	else if (sources.plans === "stale") gaps.push("The plans are from an earlier read");
	else if (sources.plans === "unavailable" && !sources.noPlans) gaps.push("The plans could not be read");
	if (sources.assignments === "stale") gaps.push("The last word about its tasks is old");
	else if (sources.assignments === "unavailable") gaps.push("No task has reported yet");
	else if (sources.assignments === "partial" || activeCount.coverage === "incomplete") gaps.push("More tasks may be running than Upshot knows of");
	return {
		isComplete: gaps.length === 0,
		gaps
	};
}
function worktreeSummary({ worktrees, sources }) {
	const { length } = worktrees;
	if (length === 0) return null;
	return {
		count: sources.worktreesTotal !== null && sources.worktreesTotal > length ? `${String(length)} of ${String(sources.worktreesTotal)}` : String(length),
		changed: worktrees.filter(({ dirty }) => dirty === true).length
	};
}
var RECENT = 72e5;
function recentWork({ tasks }, now) {
	const start = now - RECENT;
	const lanes = new Map();
	for (const task of tasks) {
		const { id, sliceRef, role } = task;
		const span = spanOf(task);
		if (span === null) continue;
		const from = Math.max(start, span.from);
		const to = Math.min(now, span.to);
		if (to <= from) continue;
		const lane = lanes.get(sliceRef ?? id) ?? [];
		lanes.set(sliceRef ?? id, lane);
		lane.push({
			role,
			from: 100 * (from - start) / RECENT,
			to: 100 * (to - start) / RECENT
		});
	}
	const starts = (lane) => Math.min(...lane.map(({ from }) => from));
	return [...lanes.values()].sort((a, b) => starts(a) - starts(b));
}
// client/plans/place.tsx
var SHEET = "slice";
function useLinkHere() {
	const path = usePath() ?? "/list";
	const here = useParameters();
	return (changes) => linkTo(path, {
		...here,
		...changes
	});
}
function useChange() {
	const linkHere = useLinkHere();
	const navigate = useNavigate();
	return (changes) => {
		navigate(linkHere(changes), {
			replace: true,
			preventScrollReset: true
		});
	};
}
var SlicesContext = import_react.createContext({
	shown: null,
	linkOf: () => ({ to: "" })
});
function SliceLinks({ shown, children }) {
	const isPhone = useIsPhone();
	const linkHere = useLinkHere();
	const { isOpen, link, state } = useSheet(SHEET);
	const linkOf = (slice) => {
		if (!isPhone) return {
			to: linkHere({ slice }),
			replace: true
		};
		const to = new URL(link, location.origin);
		to.searchParams.set("slice", slice);
		return {
			to: `${to.pathname}${to.search}`,
			state,
			replace: isOpen
		};
	};
	return import_jsx_runtime.jsx(SlicesContext, {
		value: {
			shown,
			linkOf
		},
		children
	});
}
function useSliceSheet() {
	return useSheet(SHEET);
}
function SliceLink({ slice, ...rest }) {
	const { shown, linkOf } = import_react.use(SlicesContext);
	return import_jsx_runtime.jsx(Link, {
		...rest,
		...linkOf(slice),
		preventScrollReset: true,
		"aria-current": slice === shown ? "true" : void 0,
		"data-slice": slice
	});
}
var search = hookstate({
	project: null,
	text: ""
});
function useSearch(project) {
	const { project: of, text } = useHookstate(search).get();
	return [of === project ? text : "", (next) => {
		search.set({
			project,
			text: next
		});
	}];
}
// client/plans/graph.ts
function dependencyGraph(plans, { plan, showsMerged }) {
	const finished = new Set(plan === null && !showsMerged ? planProgress(plans).filter(({ open }) => open === 0).map(({ name }) => name) : []);
	const slices = slicesOf(plans, plan).filter((slice) => !finished.has(slice.plan));
	const after = new Map(slices.map(({ ref }) => [ref, new Set()]));
	const before = new Map(slices.map(({ ref }) => [ref, new Set()]));
	const edges = [];
	const external = new Map();
	for (const { ref, dependsOn } of slices) for (const { target, resolved } of dependsOn) {
		if (target === null) continue;
		const next = after.get(target);
		if (next === void 0) external.set(ref, [...external.get(ref) ?? [], {
			ref: target,
			merged: resolved
		}]);
		else if (!next.has(ref)) {
			next.add(ref);
			before.get(ref)?.add(target);
			edges.push({
				from: target,
				to: ref,
				merged: resolved
			});
		}
	}
	const groups = groupsOf([...after.keys()], after, before);
	const groupOf = new Map(groups.flatMap((group) => group.map((ref) => [ref, group])));
	const depths = new Map(groups.map((group) => [group, 0]));
	for (const group of groups) for (const next of group.flatMap((ref) => [...after.get(ref) ?? []])) {
		const other = groupOf.get(next);
		if (other !== void 0 && other !== group) depths.set(other, Math.max(depths.get(other) ?? 0, (depths.get(group) ?? 0) + 1));
	}
	const columns = [];
	const independent = [];
	for (const { ref } of slices) {
		const group = groupOf.get(ref);
		if (group === void 0 || after.get(ref)?.size === 0 && before.get(ref)?.size === 0) independent.push(ref);
		else (columns[depths.get(group) ?? 0] ??= []).push(ref);
	}
	return {
		columns,
		independent,
		edges,
		external,
		hiddenPlans: finished.size,
		cycles: groups.filter((group) => group.length > 1 || group.some((ref) => after.get(ref)?.has(ref)))
	};
}
function groupsOf(refs, after, before) {
	const seen = new Set();
	const finished = [];
	for (const start of refs) {
		if (seen.has(start)) continue;
		seen.add(start);
		const stack = [{
			ref: start,
			next: [...after.get(start) ?? []]
		}];
		for (let top = stack.at(-1); top !== void 0; top = stack.at(-1)) {
			const ref = top.next.shift();
			if (ref === void 0) {
				finished.push(top.ref);
				stack.pop();
			} else if (!seen.has(ref)) {
				seen.add(ref);
				stack.push({
					ref,
					next: [...after.get(ref) ?? []]
				});
			}
		}
	}
	const grouped = new Set();
	return finished.reverse().flatMap((start) => {
		if (grouped.has(start)) return [];
		return [reach([start], before, grouped)];
	});
}
function reach(from, links, seen) {
	const found = [...from];
	for (const ref of from) seen.add(ref);
	for (const ref of found) for (const next of links.get(ref) ?? []) {
		if (seen.has(next)) continue;
		seen.add(next);
		found.push(next);
	}
	return found;
}
function dependencyChain(edges, ref) {
	const links = (key, other) => {
		const map = new Map();
		for (const edge of edges) map.set(edge[key], (map.get(edge[key]) ?? new Set()).add(edge[other]));
		return map;
	};
	const other = (one) => new Set(reach([ref], one, new Set()).slice(1));
	return {
		before: other(links("to", "from")),
		after: other(links("from", "to"))
	};
}
function nextInGraph({ columns, edges }, ref, key) {
	const column = columns.findIndex((refs) => refs.includes(ref));
	const row = columns[column]?.indexOf(ref) ?? 0;
	const rowOf = (one) => columns.find((refs) => refs.includes(one))?.indexOf(one) ?? 0;
	const nearest = (refs) => refs.filter((one) => one !== ref).sort((a, b) => Math.abs(rowOf(a) - row) - Math.abs(rowOf(b) - row))[0] ?? null;
	switch (key) {
		case "ArrowRight": return nearest(edges.filter(({ from }) => from === ref).map(({ to }) => to));
		case "ArrowLeft": return nearest(edges.filter(({ to }) => to === ref).map(({ from }) => from));
		case "ArrowDown": return columns[column]?.[row + 1] ?? null;
		case "ArrowUp": return columns[column]?.[row - 1] ?? null;
		case "Home": return columns[0]?.[0] ?? null;
		case "End": return columns.at(-1)?.at(-1) ?? null;
		default: return null;
	}
}
// client/plans/slice-card.tsx
var link = "font-semibold text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center";
function SliceCard({ slice, view, isShown }) {
	const { project } = view;
	const { ref, title, plan, summary, state, ready, authorizedOn, gates, merge, dependsOn, prs } = slice;
	const heading = import_react.useRef(null);
	const isFollowing = import_react.useRef(false);
	import_react.useEffect(() => {
		if (isFollowing.current) heading.current?.focus();
		isFollowing.current = false;
	}, [ref]);
	const follow = ({ target }) => {
		if (target instanceof Element && target.closest("[data-slice]") !== null) isFollowing.current = true;
	};
	const titles = new Map(project.slices.map((one) => [one.ref, one.title]));
	const to = (one) => import_jsx_runtime.jsx(SliceLink, {
		className: link,
		slice: one,
		children: [one, titles.get(one)].filter((part) => part !== void 0).join(" · ")
	});
	const cycle = dependencyGraph(project, {
		plan: null,
		showsMerged: true
	}).cycles.find((refs) => refs.includes(ref));
	const neededBy = project.slices.filter((one) => one.dependsOn.some(({ target }) => target === ref));
	const section = gitHubLink(slice.url);
	return import_jsx_runtime.jsxs("article", {
		className: "flex flex-col gap-2.5",
		onClickCapture: follow,
		children: [
			import_jsx_runtime.jsxs("header", { children: [
				import_jsx_runtime.jsx("p", {
					className: "font-mono text-xs text-dim phone:hidden",
					children: ref
				}),
				import_jsx_runtime.jsx("h2", {
					ref: heading,
					className: "mt-0.5 text-base/snug font-semibold",
					tabIndex: -1,
					children: title
				}),
				import_jsx_runtime.jsxs("p", {
					className: "mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1",
					children: [import_jsx_runtime.jsx(StatusTag, {
						project,
						slice
					}), import_jsx_runtime.jsx("span", {
						className: "text-sub",
						children: project.plans.find(({ name }) => name === plan)?.title ?? plan
					})]
				})
			] }),
			isShown ? null : import_jsx_runtime.jsx(Hidden, {
				slice,
				view
			}),
			summary === "" ? null : import_jsx_runtime.jsx("p", {
				className: "whitespace-pre-line",
				children: summary
			}),
			import_jsx_runtime.jsxs("dl", {
				className: "divide-y divide-hair border-y border-hair",
				children: [
					state === "authorized" ? import_jsx_runtime.jsx(Fact, {
						name: "Readiness",
						children: ready ? "Ready to build" : "Blocked by what it depends on"
					}) : null,
					authorizedOn === null ? null : import_jsx_runtime.jsx(Fact, {
						name: "Authorized",
						children: authorizedOn
					}),
					gates === null ? null : import_jsx_runtime.jsx(Fact, {
						name: "Gates",
						children: gates
					}),
					merge === null ? null : import_jsx_runtime.jsx(Fact, {
						name: "Merge",
						children: merge === "on green" ? "When its checks pass" : "After you test it"
					}),
					prs.length === 0 ? null : import_jsx_runtime.jsx(Fact, {
						name: "Delivered in",
						children: import_jsx_runtime.jsx(Lines, { children: prs.map(({ number, url }) => import_jsx_runtime.jsx(PullRequest, {
							number,
							url: gitHubLink(url)
						}, number)) })
					}),
					cycle === void 0 ? null : import_jsx_runtime.jsx(Fact, {
						name: "Cycle",
						children: import_jsx_runtime.jsx(Lines, { children: cycle.map((one) => import_jsx_runtime.jsx("span", { children: one !== ref ? to(one) : cycle.length === 1 ? "It waits for itself" : "This slice" }, one)) })
					}),
					import_jsx_runtime.jsx(Fact, {
						name: "Depends on",
						children: dependsOn.length === 0 ? "Nothing" : import_jsx_runtime.jsx(Lines, { children: dependsOn.map(({ text, target, resolved }) => target === null ? import_jsx_runtime.jsxs("span", { children: [
							text,
							" ",
							import_jsx_runtime.jsx("span", {
								className: "text-amber",
								children: "Not found"
							})
						] }, text) : import_jsx_runtime.jsxs("span", { children: [
							to(target),
							" ",
							import_jsx_runtime.jsx("span", {
								className: resolved ? "text-merged" : "text-amber",
								children: resolved ? "Merged" : "Waiting"
							})
						] }, target)) })
					}),
					import_jsx_runtime.jsx(Fact, {
						name: "Needed by",
						children: neededBy.length === 0 ? "Nothing" : import_jsx_runtime.jsx(Lines, { children: neededBy.map((one) => import_jsx_runtime.jsx("span", { children: to(one.ref) }, one.ref)) })
					})
				]
			}),
			import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap gap-x-4 gap-y-1",
				children: [
					import_jsx_runtime.jsx(Link, {
						className: link,
						to: linkTo("/slice", {
							project: project.id,
							slice: ref
						}),
						children: "Phases and tasks"
					}),
					import_jsx_runtime.jsx(Link, {
						className: link,
						to: linkTo("/plan", {
							project: project.id,
							plan,
							slice: ref
						}),
						children: "Read it in the plan"
					}),
					section === null ? null : import_jsx_runtime.jsx("a", {
						className: link,
						href: section,
						rel: "noopener noreferrer",
						target: "_blank",
						children: "On GitHub"
					})
				]
			})
		]
	});
}
function Fact({ name, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap gap-x-3 gap-y-0.5 py-1.5",
		children: [import_jsx_runtime.jsx("dt", {
			className: "w-22 flex-none text-sub",
			children: name
		}), import_jsx_runtime.jsx("dd", {
			className: "min-w-32 flex-1",
			children
		})]
	});
}
function Lines({ children }) {
	return import_jsx_runtime.jsx("span", {
		className: "flex flex-col gap-1",
		children
	});
}
function PullRequest({ number, url }) {
	const name = `PR #${String(number)}`;
	return import_jsx_runtime.jsx("span", { children: url === null ? name : import_jsx_runtime.jsx("a", {
		className: link,
		href: url,
		rel: "noopener noreferrer",
		target: "_blank",
		children: name
	}) });
}
function gitHubLink(address) {
	if (address === null || !URL.canParse(address)) return null;
	const { origin, username, password, href } = new URL(address);
	return origin === "https://github.com" && username === "" && password === "" ? href : null;
}
function Hidden({ slice, view: { project, plan, showsMerged } }) {
	const linkHere = useLinkHere();
	const { show } = useParameters();
	const [, search] = useSearch(project.id);
	const isElsewhere = plan !== null && slice.plan !== plan;
	const isMerged = slice.state === "merged" && !showsMerged;
	const why = isElsewhere ? "This slice is in another plan" : isMerged ? "Merged slices are hidden" : "The filters hide this slice";
	const shown = {
		slice: slice.ref,
		plan: isElsewhere ? slice.plan : plan,
		worktree: null,
		status: null,
		show: isMerged ? "merged" : show
	};
	return import_jsx_runtime.jsxs("p", {
		className: "rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-sub",
		children: [
			why,
			". ",
			import_jsx_runtime.jsx(Link, {
				preventScrollReset: true,
				replace: true,
				className: link,
				to: linkHere(shown),
				onClick: () => {
					search("");
				},
				children: "Show it"
			})
		]
	});
}
// client/plans/worktrees.tsx
function Worktrees({ project }) {
	const summary = worktreeSummary(project);
	if (summary === null) return null;
	return import_jsx_runtime.jsxs("details", {
		className: "rounded-xl border border-edge bg-surface",
		children: [import_jsx_runtime.jsxs("summary", {
			className: "px-3.5 py-2.5 phone:min-h-11",
			children: [import_jsx_runtime.jsxs("span", {
				className: "font-semibold",
				children: [
					"Linked worktrees (",
					summary.count,
					")"
				]
			}), summary.changed === 0 ? null : import_jsx_runtime.jsx("span", {
				className: "ml-2 text-amber",
				children: plural(summary.changed, "has changes", "have changes")
			})]
		}), import_jsx_runtime.jsxs("div", {
			className: "border-t border-hair px-3.5 py-2.5",
			children: [import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Other folders on your PC with this project's files. They do not count as running tasks."
			}), import_jsx_runtime.jsx("ul", {
				className: "mt-1.5 divide-y divide-hair",
				children: project.worktrees.map((worktree) => import_jsx_runtime.jsx(Row$2, { worktree }, worktree.id))
			})]
		})]
	});
}
function Row$2({ worktree }) {
	const { label, branch, head, detached, locked, prunable } = worktree;
	const [state, tone] = stateOf(worktree);
	return import_jsx_runtime.jsxs("li", {
		className: "flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5",
		children: [
			import_jsx_runtime.jsx("b", {
				className: "font-semibold",
				children: label
			}),
			import_jsx_runtime.jsxs("span", {
				className: "font-mono text-xs text-sub",
				children: [detached || branch === null ? "Detached" : branch, head === null ? null : import_jsx_runtime.jsxs("span", {
					className: "text-dim",
					children: [" ", head.slice(0, 8)]
				})]
			}),
			import_jsx_runtime.jsxs("span", {
				className: "ml-auto flex flex-wrap gap-x-3 text-xs",
				children: [
					distance(worktree),
					import_jsx_runtime.jsx("span", {
						className: tone,
						children: state
					}),
					locked ? import_jsx_runtime.jsx("span", {
						className: "text-sub",
						children: "Locked"
					}) : null,
					prunable ? import_jsx_runtime.jsx("span", {
						className: "text-amber",
						children: "Folder is gone"
					}) : null
				]
			})
		]
	});
}
function stateOf({ dirty }) {
	if (dirty === null) return ["Changes not known", "text-dim"];
	return dirty ? ["Has changes", "text-amber"] : ["No changes", "text-sub"];
}
function distance({ ahead, behind }) {
	const parts = [...ahead === null || ahead === 0 ? [] : [`${String(ahead)} ahead`], ...behind === null || behind === 0 ? [] : [`${String(behind)} behind`]];
	return parts.length === 0 ? null : parts.join(", ");
}
// client/plans/workspace.tsx
function Workspace({ title, ...parts }) {
	const { project: id } = useParameters();
	const section = useProject(id);
	return import_jsx_runtime.jsx(Screen, {
		place: section?.data.name ?? null,
		title,
		children: section === null ? id === null ? import_jsx_runtime.jsx(ChooseProject, {}) : import_jsx_runtime.jsx(Loading, { children: "Loading this project" }) : section.data.state === "unavailable" ? import_jsx_runtime.jsx(Unavailable, { project: section.data }) : import_jsx_runtime.jsx(Project$1, {
			...parts,
			project: section.data,
			staleSince: section.stale?.since ?? null
		})
	});
}
function ChooseProject() {
	const projects = useOverview()?.data.projects ?? [];
	const linkHere = useLinkHere();
	if (projects.length === 0) return import_jsx_runtime.jsx(NoProjects, {});
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx("div", {
			className: "flex flex-wrap justify-center gap-2",
			children: projects.map(({ id, name }) => import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkHere({ project: id }),
				children: name
			}, id))
		}),
		icon: "list",
		title: "Choose a project",
		children: "Slices belong to the plans of one project."
	});
}
function NoProjects() {
	return import_jsx_runtime.jsxs(EmptyState, {
		icon: "document",
		title: "No projects yet",
		children: [
			"Run ",
			import_jsx_runtime.jsx("code", {
				className: "font-mono text-ink",
				children: "upshot dashboard register"
			}),
			" with a project's folder on your PC, and it shows here."
		]
	});
}
var REASONS = {
	"invalid-data": "Its data could not be understood.",
	"no-answer": "It did not answer in time."
};
function unavailableReason({ reason }) {
	return `${REASONS[reason]} The dashboard tries again by itself.`;
}
function Unavailable({ project }) {
	return import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		level: 2,
		title: `${project.name} could not be read`,
		children: unavailableReason(project)
	});
}
function Project$1({ project, staleSince, shownIn, filters, children }) {
	const { plan, show, status, slice: chosen } = useParameters();
	const { openOnly } = useGeneral();
	const isPhone = useIsPhone();
	const now = useNow();
	const [query] = useSearch(project.id);
	const sheet = useSliceSheet();
	const view = {
		project,
		plan,
		showsMerged: show === null ? !openOnly : show === "merged",
		status: readFilter(status),
		query
	};
	const missing = import_jsx_runtime.jsx(MissingPlan, { ...view });
	const hasSlices = project.slices.length > 0 && (plan === null || project.plans.some(({ name }) => name === plan));
	const shown = hasSlices ? shownIn(view) : [];
	const explained = chosen === null ? isPhone ? null : defaultSlice(shown) : project.slices.find(({ ref }) => ref === chosen) ?? null;
	const card = explained === null ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: chosen === null ? "Choose a slice to read about it here." : `${chosen} is not in the plans any more. It was removed, or the link is wrong.`
	}) : import_jsx_runtime.jsx(SliceCard, {
		isShown: shown.includes(explained),
		slice: explained,
		view
	});
	return import_jsx_runtime.jsxs(SliceLinks, {
		shown: explained?.ref ?? null,
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-3",
			children: [
				staleSince === null ? null : import_jsx_runtime.jsx(Notice, {
					icon: "clock",
					level: 2,
					title: "These plans are old",
					children: `The project could not be read since ${clockTime(Date.parse(staleSince), now)}. This is what it held before.`
				}),
				project.decision === null ? null : import_jsx_runtime.jsx(Decision, { decision: project.decision }),
				import_jsx_runtime.jsx(Problems, { problems: project.problems }),
				import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-[minmax(0,1fr)_clamp(15rem,28%,22rem)] items-start gap-3 phone:block",
					children: [import_jsx_runtime.jsxs("div", {
						className: "flex min-w-0 flex-col gap-3",
						children: [
							import_jsx_runtime.jsx(OtherVersion, { project }),
							isPhone ? import_jsx_runtime.jsx(PlanSelect, { project }) : null,
							hasSlices ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Filters, {
								view,
								children: filters?.(view)
							}), children(view)] }) : missing
						]
					}), isPhone ? null : import_jsx_runtime.jsx("aside", {
						"aria-label": "Slice details",
						className: "sticky top-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border border-edge bg-surface p-3.5",
						children: card
					})]
				}),
				import_jsx_runtime.jsx(Worktrees, { project })
			]
		}), isPhone && sheet.isOpen && chosen !== null ? import_jsx_runtime.jsx(Sheet, {
			title: chosen,
			onClose: sheet.close,
			children: card
		}) : null]
	});
}
function MissingPlan({ project, plan }) {
	const { sources, planVersions, plans } = project;
	const version = planVersions.find((one) => one.plan === plan);
	const toAll = import_jsx_runtime.jsx(Link, {
		className: buttonClass(),
		to: linkTo("/list", { project: project.id }),
		children: "All plans"
	});
	if (version?.source.kind === "worktree" && !plans.some(({ name }) => name === plan)) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Link, {
			className: buttonClass(),
			to: linkTo("/plan", {
				project: project.id,
				plan,
				worktree: version.source.id
			}),
			children: "Read the plan"
		}),
		icon: "document",
		title: "This plan is still in its worktree",
		children: `${version.title} is only in ${version.source.branch ?? "another worktree"}. Its slices show here once it reaches the default branch.`
	});
	if (plan !== null && !plans.some(({ name }) => name === plan)) return import_jsx_runtime.jsx(EmptyState, {
		action: toAll,
		icon: "document",
		title: "This plan is not in the project",
		children: "It was removed, or the link is wrong."
	});
	if (plans.length > 0) return import_jsx_runtime.jsxs(EmptyState, {
		icon: "document",
		title: "No slices yet",
		children: [
			"The plans of ",
			project.name,
			" have no slices."
		]
	});
	if (sources.plans === "unavailable" && !sources.noPlans) return import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		level: 2,
		title: "The plans could not be read",
		children: "The dashboard tries again by itself."
	});
	return import_jsx_runtime.jsxs(EmptyState, {
		icon: "document",
		title: "No plans yet",
		children: [project.name, " has no plans on its default branch. Its running tasks and worktrees show all the same."]
	});
}
function OtherVersion({ project }) {
	const { plan, worktree } = useParameters();
	const version = project.planVersions.find(({ plan: name, source }) => name === plan && source.kind === "worktree" && source.id === worktree);
	if (version?.source.kind !== "worktree" || !project.plans.some(({ name }) => name === plan)) return null;
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub",
		children: ["These are the slices on the default branch. ", import_jsx_runtime.jsxs(Link, {
			className: "font-semibold text-mint underline underline-offset-2",
			to: linkTo("/plan", {
				project: project.id,
				plan,
				worktree
			}),
			children: ["Read the version in ", version.source.branch ?? "the worktree"]
		})]
	});
}
function PlanSelect({ project }) {
	const { plan } = useParameters();
	const change = useChange();
	if (project.plans.length < 2) return null;
	return import_jsx_runtime.jsx(Field, {
		isLabelHidden: true,
		label: "Plan",
		children: (control) => import_jsx_runtime.jsxs("select", {
			...control,
			value: plan ?? "",
			onChange: ({ target }) => {
				change({
					plan: target.value === "" ? null : target.value,
					worktree: null,
					slice: null
				});
			},
			children: [import_jsx_runtime.jsx("option", {
				value: "",
				children: "All plans"
			}), planProgress(project).map(({ name, title, merged, total }) => import_jsx_runtime.jsx("option", {
				value: name,
				children: `${title} (${String(merged)} of ${String(total)} merged)`
			}, name))]
		})
	});
}
function Filters({ view: { project, showsMerged }, children }) {
	const [query, search] = useSearch(project.id);
	const change = useChange();
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center gap-2",
		children: [children, import_jsx_runtime.jsxs("div", {
			className: "ml-auto flex items-center gap-2 phone:w-full phone:flex-col phone:items-stretch",
			children: [import_jsx_runtime.jsx("div", {
				className: "w-40 min-[1401px]:w-56 phone:w-full",
				children: import_jsx_runtime.jsx(Field, {
					isLabelHidden: true,
					label: "Search slices",
					children: (control) => import_jsx_runtime.jsx("input", {
						...control,
						autoCapitalize: "none",
						autoComplete: "off",
						enterKeyHint: "search",
						placeholder: "Search slices",
						spellCheck: false,
						type: "search",
						value: query,
						onChange: ({ target }) => {
							search(target.value);
						}
					})
				})
			}), import_jsx_runtime.jsx(Choice, {
				label: "Merged slices",
				options: [{
					value: "open",
					label: "Open only"
				}, {
					value: "merged",
					label: "Include merged"
				}],
				value: showsMerged ? "merged" : "open",
				onChange: (show) => {
					change({ show });
				}
			})]
		})]
	});
}
function Decision({ decision: { title, detail, checklist }, name = null, to = null }) {
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3",
		children: [
			import_jsx_runtime.jsx("p", {
				className: "label text-amber",
				children: name === null ? "Waiting for you" : `${name} waits for you`
			}),
			import_jsx_runtime.jsx("h2", {
				className: "mt-1 text-sm font-semibold phone:text-base",
				children: title
			}),
			detail === null ? null : import_jsx_runtime.jsx("p", {
				className: "mt-0.5 whitespace-pre-line text-sub",
				children: detail
			}),
			checklist.length === 0 ? null : import_jsx_runtime.jsx("ol", {
				className: "mt-1.5 list-decimal pl-5",
				children: checklist.map((step) => import_jsx_runtime.jsx("li", { children: step }, step))
			}),
			import_jsx_runtime.jsxs("p", {
				className: "mt-1.5 text-sub",
				children: ["Answer in the project's chat.", to === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" ", import_jsx_runtime.jsxs(Link, {
					className: "inline-flex items-center font-semibold text-mint underline underline-offset-2 phone:min-h-11",
					to,
					children: ["Open ", name]
				})] })]
			})
		]
	});
}
function Problems({ problems }) {
	if (problems.length === 0) return null;
	return import_jsx_runtime.jsxs("details", {
		className: "rounded-xl border border-amber/40 bg-amber/8 px-3.5",
		children: [import_jsx_runtime.jsx("summary", {
			className: "py-2.5 font-semibold text-amber phone:min-h-11",
			children: plural(problems.length, "plan issue")
		}), import_jsx_runtime.jsx("ul", {
			className: "list-disc pb-3 pl-5",
			children: problems.map((problem) => import_jsx_runtime.jsx("li", { children: problem }, problem))
		})]
	});
}
// client/plans/overview.tsx
var box = "rounded-xl border border-edge bg-surface";
function Overview() {
	const overview = useOverview()?.data;
	const projects = useProjects();
	const inbox = useInbox()?.data ?? null;
	const [filter, setFilter] = import_react.useState("all");
	if (overview === void 0 || overview.projects.length === 0) return import_jsx_runtime.jsx(Screen, {
		title: "All projects",
		children: import_jsx_runtime.jsx(NoProjects, {})
	});
	const needsOf = (id) => inbox === null ? 0 : needsYou(inbox, projects, id).count;
	const decisions = projects.flatMap((project) => project.state === "available" && project.decision !== null ? [{
		id: project.id,
		name: project.name,
		decision: project.decision
	}] : []);
	const rows = {
		all: overview.projects,
		active: overview.projects.filter(({ activeCount }) => activeCount.verified > 0),
		waiting: overview.projects.filter(({ id }) => needsOf(id) > 0 || decisions.some((one) => one.id === id))
	};
	const least = overview.activeCount.coverage === "incomplete" ? "+" : "";
	return import_jsx_runtime.jsx(Screen, {
		title: "All projects",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-3",
			children: [
				decisions.map(({ id, name, decision }) => import_jsx_runtime.jsx(Decision, {
					decision,
					name,
					to: linkTo("/list", { project: id })
				}, id)),
				import_jsx_runtime.jsxs("section", {
					"aria-labelledby": "projects",
					className: box,
					children: [import_jsx_runtime.jsxs("header", {
						className: "flex flex-wrap items-center gap-3 border-b border-hair px-3.5 py-2.5",
						children: [
							import_jsx_runtime.jsx("h2", {
								className: "text-sm font-semibold",
								id: "projects",
								children: plural(overview.projects.length, "project")
							}),
							import_jsx_runtime.jsx("p", {
								className: "flex-1 text-sub",
								children: runningWords(overview.activeCount)
							}),
							import_jsx_runtime.jsx(Choice, {
								label: "Which projects",
								options: [
									{
										value: "all",
										label: `All ${String(rows.all.length)}`
									},
									{
										value: "active",
										label: `Active ${String(rows.active.length)}${least}`
									},
									{
										value: "waiting",
										label: `Waiting ${String(rows.waiting.length)}`
									}
								],
								value: filter,
								onChange: setFilter
							})
						]
					}), rows[filter].length === 0 ? import_jsx_runtime.jsx("p", {
						className: "px-3.5 py-6 text-center text-sub",
						children: filter === "active" ? "No project has a task that surely runs." : "Nothing waits for you."
					}) : import_jsx_runtime.jsx("ul", {
						className: "divide-y divide-hair",
						children: rows[filter].map((row) => import_jsx_runtime.jsx(Row$1, {
							needs: needsOf(row.id),
							row
						}, row.id))
					})]
				}),
				import_jsx_runtime.jsx(Models, {
					projects,
					running: overview.activeCount
				})
			]
		})
	});
}
function runningWords({ coverage, verified }) {
	if (coverage === "complete") return verified === 0 ? "Nothing running" : `${String(verified)} running`;
	return verified === 0 ? "Running tasks not known" : `At least ${String(verified)} running`;
}
function Row$1({ row: { id, name, progress, activeCount }, needs }) {
	const section = useProject(id);
	const now = useNow();
	const first = useFirstView();
	const project = section?.data.state === "available" ? section.data : null;
	const worktrees = project === null ? null : worktreeSummary(project);
	return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[minmax(12rem,1.2fr)_minmax(12rem,1fr)_minmax(12rem,1.2fr)_minmax(9rem,0.7fr)] items-center gap-x-5 gap-y-1 px-3.5 py-2.5 max-[900px]:grid-cols-2",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "min-w-0",
				children: [import_jsx_runtime.jsx(Link, {
					className: "text-sm font-semibold underline-offset-2 hover:underline",
					to: linkTo(first, { project: id }),
					children: name
				}), worktrees === null ? null : import_jsx_runtime.jsx("p", {
					className: "text-xs text-dim",
					children: `${worktrees.count} linked worktree${worktrees.count === "1" ? "" : "s"}${worktrees.changed === 0 ? "" : ` · ${String(worktrees.changed)} with changes`}`
				})]
			}),
			import_jsx_runtime.jsx("div", { children: progress === null ? import_jsx_runtime.jsx("span", {
				className: "text-sub",
				children: project === null ? "Progress not known" : "No plans"
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap items-center gap-x-2.5",
				children: [import_jsx_runtime.jsx(ProgressBar, {
					done: progress.completed,
					total: progress.total
				}), `${String(progress.completed)} of ${String(progress.total)} merged`]
			}), progress.inProgress === 0 ? null : import_jsx_runtime.jsxs("p", {
				className: "text-xs text-mint",
				children: [plural(progress.inProgress, "slice"), " in progress"]
			})] }) }),
			import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("p", {
				className: activeCount.verified === 0 ? "text-sub" : "font-medium",
				children: runningWords(activeCount)
			}), project === null ? null : import_jsx_runtime.jsx(RunningModels, { project })] }),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-col items-start gap-0.5 text-xs",
				children: [
					needs === 0 ? null : import_jsx_runtime.jsx(Link, {
						className: "font-semibold text-amber underline-offset-2 hover:underline",
						to: linkTo("/needs-you", { project: id }),
						children: plural(needs, "thing needs you", "things need you")
					}),
					import_jsx_runtime.jsx(Coverage, { project: section?.data ?? null }),
					section === null || section.stale === null ? null : import_jsx_runtime.jsx("span", {
						className: "text-amber",
						children: `Not read since ${clockTime(Date.parse(section.stale.since), now)}`
					})
				]
			})
		]
	});
}
function RunningModels({ project }) {
	const models = [...new Map(runningTasks([project]).map((task) => [task.model, task])).values()];
	if (models.length === 0) return null;
	return import_jsx_runtime.jsx("ul", {
		className: "mt-0.5 flex flex-wrap gap-x-3 text-xs text-sub",
		children: models.map((task) => import_jsx_runtime.jsxs("li", {
			className: "inline-flex items-center gap-1.25",
			title: task.model ?? void 0,
			children: [import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) }), nameOf(task.model)]
		}, task.model))
	});
}
function Coverage({ project }) {
	if (project === null) return import_jsx_runtime.jsx("span", {
		className: "text-dim",
		children: "Not read yet"
	});
	const gaps = project.state === "unavailable" ? [unavailableReason(project)] : coverageOf(project).gaps.map((gap) => `${gap}.`);
	if (gaps.length === 0) return import_jsx_runtime.jsx("span", {
		className: "text-dim",
		children: "Everything read"
	});
	return import_jsx_runtime.jsx(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [project.state === "unavailable" ? "Could not be read" : "Not everything is known", import_jsx_runtime.jsxs("span", {
			className: "sr-only",
			children: [" about ", project.name]
		})] }),
		buttonClass: "min-h-6 text-left font-semibold text-amber underline decoration-dotted underline-offset-2",
		label: `What is not known about ${project.name}`,
		children: gaps.map((gap) => import_jsx_runtime.jsx("p", { children: gap }, gap))
	});
}
var COLORS$1 = {
	claude: "bg-amber",
	codex: "bg-sky",
	antigravity: "bg-violet",
	other: "bg-sub"
};
function Models({ projects, running }) {
	const models = allocation(runningTasks(projects), useQuota()?.data.pools ?? []);
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": "models",
		className: `${box} px-3.5 py-2.5`,
		children: [import_jsx_runtime.jsxs("header", {
			className: "flex flex-wrap items-baseline gap-3",
			children: [import_jsx_runtime.jsx("h2", {
				className: "text-sm font-semibold",
				id: "models",
				children: "Models at work"
			}), import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: runningWords(running)
			})]
		}), models.length === 0 ? import_jsx_runtime.jsx("p", {
			className: "mt-2 text-sub",
			children: "No running task has reported its model."
		}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("div", {
			"aria-hidden": "true",
			className: "mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full",
			children: models.map(({ model, provider, count }) => import_jsx_runtime.jsx("i", {
				className: COLORS$1[provider],
				style: { flexGrow: count }
			}, model))
		}), import_jsx_runtime.jsx("ul", {
			className: "mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-x-6 gap-y-1.5",
			children: models.map(({ model, name, provider, count, left, isStale }) => import_jsx_runtime.jsxs("li", {
				className: "flex items-center gap-2",
				title: model ?? void 0,
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider }),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							import_jsx_runtime.jsx("b", {
								className: "font-semibold",
								children: name
							}),
							" ",
							import_jsx_runtime.jsx("span", {
								className: "text-sub",
								children: plural(count, "task")
							})
						]
					}),
					import_jsx_runtime.jsx(Meter, {
						isStale,
						label: `Capacity for ${name}`,
						left
					}),
					import_jsx_runtime.jsx("span", {
						className: "w-24 text-right text-xs text-sub",
						children: left === null ? "No reading" : `${String(Math.round(left))}% left${isStale ? ", old" : ""}`
					})
				]
			}, model))
		})] })]
	});
}
// client/plans/recent.tsx
var COLORS = {
	Planning: "bg-sky",
	Implementation: "bg-mint",
	Review: "bg-violet",
	Session: "bg-sub"
};
function RecentStrip({ project }) {
	const lanes = recentWork(project, useDataTime());
	const hours = `the last ${String(2)} hours`;
	return import_jsx_runtime.jsxs("div", {
		className: "rounded-xl border border-edge bg-surface px-3.5 py-2.5",
		children: [lanes.length === 0 ? null : import_jsx_runtime.jsx("div", {
			"aria-hidden": "true",
			className: "mb-1.5 flex flex-col gap-0.75 border-r border-sub",
			children: lanes.map((lane, index) => import_jsx_runtime.jsx("div", {
				className: "relative h-1 rounded-full bg-hair",
				children: lane.map(({ role, from, to }) => import_jsx_runtime.jsx("i", {
					className: `absolute h-full min-w-0.5 rounded-full ${COLORS[role]}`,
					style: {
						left: `${String(from)}%`,
						width: `${String(to - from)}%`
					}
				}, `${role} ${String(from)}`))
			}, index))
		}), import_jsx_runtime.jsx("p", {
			className: "text-compact text-sub",
			children: lanes.length === 0 ? `Nothing ran in ${hours}` : `${plural(lanes.length, "piece")} of work in ${hours}`
		})]
	});
}
// client/plans/phone-plans.tsx
function PhonePlans() {
	const projects = useProjects();
	const { project: chosen } = useParameters();
	const countOf = (id) => projects.reduce((sum, project) => project.state === "available" && (id === null || id === project.id) ? sum + plansOf(project).length : sum, 0);
	return import_jsx_runtime.jsxs(Screen, {
		title: "Plans",
		children: [import_jsx_runtime.jsx(ProjectFilter, {
			countOf,
			path: "/plans"
		}), import_jsx_runtime.jsx("div", {
			className: "mt-3 flex flex-col gap-6",
			children: projects.length === 0 ? import_jsx_runtime.jsx(NoProjects, {}) : projects.filter(({ id }) => chosen === null || id === chosen).map((project) => import_jsx_runtime.jsx(Project, { project }, project.id))
		})]
	});
}
function plansOf({ planVersions }) {
	return [...Map.groupBy(planVersions, ({ plan }) => plan).values()].flatMap(([first, ...others]) => first === void 0 ? [] : [[first, ...others]]);
}
function Project({ project }) {
	const { id, name } = project;
	if (project.state === "unavailable") return import_jsx_runtime.jsxs("section", { children: [import_jsx_runtime.jsx("h2", {
		className: "mb-2 text-lg font-bold",
		children: name
	}), import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		title: "Could not be read",
		children: unavailableReason(project)
	})] });
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-2.5",
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex items-center gap-3",
				children: [import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 text-lg font-bold",
					children: name
				}), project.slices.length === 0 ? null : import_jsx_runtime.jsxs(Link, {
					className: "inline-flex min-h-11 items-center gap-1 font-semibold text-mint",
					to: linkTo("/list", { project: id }),
					children: [
						"Slices",
						import_jsx_runtime.jsxs("span", {
							className: "sr-only",
							children: [" of ", name]
						}),
						import_jsx_runtime.jsx(Icon, { name: "forward" })
					]
				})]
			}),
			project.decision === null ? null : import_jsx_runtime.jsx(Decision, { decision: project.decision }),
			import_jsx_runtime.jsx(RecentStrip, { project }),
			coverageOf(project).gaps.map((gap) => import_jsx_runtime.jsxs("p", {
				className: "text-compact text-amber",
				children: [gap, "."]
			}, gap)),
			import_jsx_runtime.jsx(Plans, { project })
		]
	});
}
function Plans({ project }) {
	const inbox = useInbox()?.data;
	const needs = inbox === void 0 ? null : needsYou(inbox, [project], project.id);
	const commentsOn = (plan) => inbox?.replies.filter(({ target }) => target.kind === "paragraph" && target.projectId === project.id && target.plan === plan).length ?? 0;
	const all = plansOf(project);
	const over = all.filter(([{ state }]) => state === "complete" || state === "superseded");
	const card = (versions) => import_jsx_runtime.jsx(PlanCard, {
		comments: commentsOn(versions[0].plan),
		needs,
		project,
		versions
	}, versions[0].plan);
	if (all.length === 0) return import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "No plans yet."
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [all.filter((versions) => !over.includes(versions)).map(card), over.length === 0 ? null : import_jsx_runtime.jsxs("details", { children: [import_jsx_runtime.jsx("summary", {
		className: "min-h-11 py-2.5 font-semibold text-sub",
		children: plural(over.length, "finished plan")
	}), import_jsx_runtime.jsx("div", {
		className: "flex flex-col gap-2.5",
		children: over.map(card)
	})] })] });
}
function PlanCard({ project, versions: [version, ...others], needs, comments }) {
	const { plan, title, state, source } = version;
	const slices = source.kind === "default" ? project.slices.filter((slice) => slice.plan === plan) : [];
	const refs = new Set(slices.map(({ ref }) => ref));
	const count = (status) => slices.filter((slice) => sliceStatus(slice) === status).length;
	const active = count("in progress");
	const progress = state === "proposed" ? "Proposed · not started" : `${String(count("merged"))} of ${String(slices.length)} merged${active === 0 ? "" : ` · ${String(active)} active`}`;
	const questions = needs?.questions.filter((question) => question.plan === plan).length ?? 0;
	const isNew = needs?.plans.some((one) => one.plan === plan) ?? false;
	const isQuiet = project.tasks.some((task) => task.active && task.quietSince !== null && refs.has(task.sliceRef));
	return import_jsx_runtime.jsxs(Link, {
		className: "flex flex-col gap-2 rounded-[1.25rem] border border-edge bg-surface px-4 py-3.5",
		to: linkTo("/plan", {
			project: project.id,
			plan,
			worktree: source.kind === "worktree" ? source.id : null
		}),
		children: [
			import_jsx_runtime.jsx("h3", {
				className: "font-semibold",
				children: title
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "flex items-center gap-2.5 text-compact text-sub",
				children: [
					import_jsx_runtime.jsx(Pips, {
						projectId: project.id,
						slices
					}),
					import_jsx_runtime.jsx("span", {
						className: "flex-1",
						children: progress
					}),
					import_jsx_runtime.jsx(Icon, {
						className: "size-4 text-dim",
						name: "forward"
					})
				]
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "flex flex-wrap gap-1.5 empty:hidden",
				children: [
					isNew ? import_jsx_runtime.jsx(Tag, {
						tone: "border-sky/45 text-sky",
						children: "New plan"
					}) : null,
					questions === 0 ? null : import_jsx_runtime.jsx(Tag, {
						tone: "border-amber/45 text-amber",
						children: plural(questions, "question")
					}),
					isQuiet ? import_jsx_runtime.jsx(Tag, {
						tone: "border-amber/45 text-amber",
						children: "Quiet task"
					}) : null,
					comments === 0 ? null : import_jsx_runtime.jsx(Tag, { children: plural(comments, "comment") }),
					source.kind === "worktree" ? import_jsx_runtime.jsx(Tag, { children: `Only in ${branchOf(version)}` }) : others.length === 0 ? null : import_jsx_runtime.jsx(Tag, { children: `Also in ${others.map(branchOf).join(", ")}` })
				]
			})
		]
	});
}
function branchOf({ source }) {
	return source.kind === "default" ? "the default branch" : source.branch ?? "a worktree";
}
// client/plans/board.tsx
function BoardScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		shownIn: shownOnBoard,
		title: "Board",
		children: (view) => import_jsx_runtime.jsx(Board, { ...view })
	});
}
function shownOnBoard(view) {
	const { lanes, merged } = boardLanes(view.project, view);
	return [...lanes.flatMap(({ slices }) => slices), ...view.showsMerged ? merged : []];
}
function Board(view) {
	const { project, showsMerged, query } = view;
	const { lanes, merged, mergedCount } = boardLanes(project, view);
	const change = useChange();
	const card = (slice) => import_jsx_runtime.jsx(Card, {
		slice,
		view
	}, slice.ref);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("div", {
		"aria-label": "Board",
		className: "overflow-x-auto",
		role: "region",
		tabIndex: 0,
		children: import_jsx_runtime.jsx("div", {
			className: "grid auto-cols-[minmax(12rem,1fr)] grid-flow-col items-start gap-3 phone:auto-cols-[16rem]",
			children: lanes.map(({ title, slices }) => import_jsx_runtime.jsx(Lane, {
				count: String(slices.length),
				title,
				children: slices.length === 0 ? import_jsx_runtime.jsx("p", {
					className: "px-1 py-2 text-dim",
					children: "None"
				}) : slices.map(card)
			}, title))
		})
	}), mergedCount === 0 ? null : import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge bg-surface p-2.5",
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2 px-1",
			children: [import_jsx_runtime.jsxs("h2", {
				className: "flex-1 font-semibold",
				children: ["Merged ", import_jsx_runtime.jsx("span", {
					className: "font-mono text-xs text-dim",
					children: query.trim() === "" ? mergedCount : `${String(merged.length)} of ${String(mergedCount)}`
				})]
			}), import_jsx_runtime.jsx("button", {
				"aria-expanded": showsMerged,
				className: buttonClass("quiet"),
				type: "button",
				onClick: () => {
					change({ show: showsMerged ? "open" : "merged" });
				},
				children: showsMerged ? "Hide merged" : "Show merged"
			})]
		}), showsMerged ? import_jsx_runtime.jsx("div", {
			className: "mt-2 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2",
			children: merged.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "px-1 text-dim",
				children: "No merged slice matches."
			}) : merged.map(card)
		}) : null]
	})] });
}
function Lane({ title, count, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge bg-surface p-2.5",
		children: [import_jsx_runtime.jsxs("h2", {
			className: "flex items-center justify-between gap-2 px-1 pb-2 font-semibold",
			children: [
				title,
				" ",
				import_jsx_runtime.jsx("span", {
					className: "font-mono text-xs text-dim",
					children: count
				})
			]
		}), import_jsx_runtime.jsx("div", {
			className: "flex flex-col gap-2",
			children
		})]
	});
}
function Card({ slice, view: { project } }) {
	return import_jsx_runtime.jsxs(SliceLink, {
		className: "flex flex-col gap-1 rounded-lg border border-edge bg-panel px-2.5 py-2 -outline-offset-2 hover:border-edge-strong aria-[current=true]:border-mint phone:text-[0.9375rem]",
		slice: slice.ref,
		children: [
			import_jsx_runtime.jsx("span", {
				className: "font-mono text-xs text-dim",
				children: slice.ref
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "font-medium",
				children: slice.title
			}),
			" ",
			import_jsx_runtime.jsx(StatusTag, {
				project,
				slice
			})
		]
	});
}
// client/plans/graph-screen.tsx
function GraphScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		shownIn: shownInGraph,
		title: "Graph",
		children: (view) => import_jsx_runtime.jsx(Graph, { ...view })
	});
}
function shownInGraph(view) {
	const { columns, independent } = dependencyGraph(view.project, view);
	const refs = new Set([...columns.flat(), ...independent]);
	return slicesOf(view.project, view.plan).filter(({ ref }) => refs.has(ref));
}
function Graph(view) {
	const { project, plan, showsMerged, query } = view;
	const { slice: chosen } = useParameters();
	const change = useChange();
	const graph = dependencyGraph(project, view);
	const { columns, independent, edges, cycles, hiddenPlans } = graph;
	const slices = new Map(project.slices.map((slice) => [slice.ref, slice]));
	const refs = [...columns.flat(), ...independent];
	if (refs.length === 0) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			onClick: () => {
				change({ show: "merged" });
			},
			children: "Include merged"
		}),
		icon: "check",
		title: "No plan is under way",
		children: "Every plan of this project is finished."
	});
	const isSearching = query.trim() !== "";
	const found = new Set(project.slices.filter(searchOf(project, query)).map(({ ref }) => ref));
	const matches = refs.filter((ref) => found.has(ref)).length;
	const chain = chosen !== null && columns.some((column) => column.includes(chosen)) ? dependencyChain(edges, chosen) : null;
	const relationOf = (ref) => {
		if (ref === chosen) return "chosen";
		if (chain !== null) return chain.before.has(ref) ? "before" : chain.after.has(ref) ? "after" : "apart";
		if (!isSearching) return null;
		return found.has(ref) ? "match" : "apart";
	};
	const nodeOf = (ref) => slices.get(ref);
	const scope = plan === null ? showsMerged ? "All plans" : "All open plans" : project.plans.find(({ name }) => name === plan)?.title ?? plan;
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-3 rounded-xl border border-edge bg-surface p-3.5",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-x-4 gap-y-1",
				children: [import_jsx_runtime.jsxs("p", {
					className: "flex-1 text-sub",
					role: "status",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "text-ink",
							children: scope
						}),
						hiddenPlans === 0 ? null : ` · ${plural(hiddenPlans, "finished plan")} hidden`,
						isSearching ? ` · ${matches === 0 ? "No slice matches" : plural(matches, "match", "matches")}` : null
					]
				}), import_jsx_runtime.jsx(Legend, {})]
			}),
			cycles.length === 0 ? null : import_jsx_runtime.jsx(Notice, {
				icon: "warning",
				level: 2,
				title: "Some slices wait on each other",
				children: `None of them can start until one link is removed: ${cycles.map((cycle) => cycle.join(", ")).join("; ")}.`
			}),
			columns.length === 0 ? null : import_jsx_runtime.jsx(Columns, {
				graph,
				nodeOf,
				relationOf,
				view
			}),
			independent.length === 0 ? null : import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("h2", {
				className: "label mb-2",
				children: columns.length === 0 ? "No slice here waits on another" : "Slices without a link"
			}), import_jsx_runtime.jsx("div", {
				className: "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3",
				children: independent.map((ref) => {
					const slice = nodeOf(ref);
					return slice === void 0 ? null : import_jsx_runtime.jsx(Node, {
						external: graph.external.get(ref),
						relation: relationOf(ref),
						slice,
						view
					}, ref);
				})
			})] }),
			import_jsx_runtime.jsx(InWords, {
				graph,
				nodeOf
			})
		]
	});
}
function Legend() {
	return import_jsx_runtime.jsx("p", {
		className: "flex items-center gap-4 text-xs text-sub",
		children: [[
			"Merged",
			"stroke-merged",
			void 0
		], [
			"Still waiting",
			"stroke-amber",
			"4 3"
		]].map(([name, color, dashes]) => import_jsx_runtime.jsxs("span", {
			className: "inline-flex items-center gap-1.5",
			children: [import_jsx_runtime.jsx("svg", {
				"aria-hidden": "true",
				className: `h-2 w-6 stroke-[1.5] ${color}`,
				viewBox: "0 0 24 8",
				children: import_jsx_runtime.jsx("path", {
					d: "M0 4h24",
					strokeDasharray: dashes
				})
			}), name]
		}, name))
	});
}
var WIDTH = 13;
var HEIGHT = 7;
var GAP_X = 3.25;
var GAP_Y = .75;
function Columns({ graph, view, nodeOf, relationOf }) {
	const { columns, edges, external } = graph;
	const { slice: chosen } = useParameters();
	const refs = columns.flat();
	const [last, setLast] = import_react.useState(null);
	const entry = [last, chosen].find((ref) => ref !== null && refs.includes(ref)) ?? refs[0];
	const area = import_react.useRef(null);
	import_react.useEffect(() => {
		if (chosen !== null && area.current !== null) nodeIn(area.current, chosen)?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	}, [chosen]);
	const move = (event) => {
		const ref = event.target instanceof HTMLElement ? event.target.dataset["slice"] : void 0;
		if (ref === void 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const next = nextInGraph(graph, ref, event.key);
		if (next !== null || event.key.startsWith("Arrow")) event.preventDefault();
		const node = next === null ? void 0 : nodeIn(event.currentTarget, next);
		node?.focus({ preventScroll: true });
		node?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	};
	return import_jsx_runtime.jsxs("div", {
		ref: area,
		className: "max-h-[70dvh] overflow-auto overscroll-x-contain p-1",
		onKeyDown: move,
		children: [import_jsx_runtime.jsx("p", {
			className: "sr-only",
			id: "graph-keys",
			children: "Left goes to what a slice waits for, and Right to what waits for it. Up and Down stay in the column. Enter shows the slice."
		}), import_jsx_runtime.jsxs("div", {
			"aria-describedby": "graph-keys",
			"aria-label": "Dependency graph",
			className: "relative grid w-max",
			role: "group",
			style: {
				gridTemplateColumns: `repeat(${String(columns.length)}, ${String(WIDTH)}rem)`,
				gridAutoRows: `${String(HEIGHT)}rem`,
				gap: `${String(GAP_Y)}rem ${String(GAP_X)}rem`,
				paddingRight: `${String(GAP_X)}rem`
			},
			children: [import_jsx_runtime.jsx(Links, {
				columns,
				edges,
				relationOf
			}), columns.flatMap((column, x) => column.map((ref, y) => {
				const slice = nodeOf(ref);
				return slice === void 0 ? null : import_jsx_runtime.jsx("div", {
					className: "flex",
					style: { gridArea: `${String(y + 1)} / ${String(x + 1)}` },
					children: import_jsx_runtime.jsx(Node, {
						external: external.get(ref),
						relation: relationOf(ref),
						slice,
						tabIndex: ref === entry ? 0 : -1,
						view,
						onFocus: () => {
							setLast(ref);
						}
					})
				}, ref);
			}))]
		})]
	});
}
function nodeIn(area, ref) {
	return [...area.querySelectorAll("[data-slice]")].find((node) => node.dataset["slice"] === ref);
}
function Links({ columns, edges, relationOf }) {
	const places = new Map(columns.flatMap((column, x) => column.map((ref, y) => [ref, {
		x: x * 16.25,
		y: y * 7.75 + HEIGHT / 2
	}])));
	const width = columns.length * 16.25;
	const height = Math.max(...columns.map(({ length }) => length)) * 7.75 - GAP_Y;
	return import_jsx_runtime.jsx("svg", {
		"aria-hidden": "true",
		className: "pointer-events-none absolute top-0 left-0",
		style: {
			width: `${String(width)}rem`,
			height: `${String(height)}rem`
		},
		viewBox: `0 0 ${String(width)} ${String(height)}`,
		children: edges.map(({ from, to, merged }) => {
			const [start, end] = [places.get(from), places.get(to)];
			if (start === void 0 || end === void 0) return null;
			const isApart = relationOf(from) === "apart" || relationOf(to) === "apart";
			return import_jsx_runtime.jsxs("g", {
				className: isApart ? "stroke-edge-strong text-edge-strong" : merged ? "stroke-merged text-merged" : "stroke-amber text-amber",
				"data-edge": `${from} ${to}`,
				children: [import_jsx_runtime.jsx("path", {
					d: curve(start, end),
					fill: "none",
					strokeDasharray: merged ? void 0 : "0.35 0.25",
					strokeWidth: isApart ? .07 : .12
				}), import_jsx_runtime.jsx("path", {
					d: tip(start, end),
					fill: "currentColor",
					stroke: "none"
				})]
			}, `${from} ${to}`);
		})
	});
}
function curve(start, end) {
	const x = start.x + WIDTH;
	const y = endY(start, end);
	const isAhead = end.x > start.x;
	const last = isAhead ? end.x - .5 : end.x + WIDTH + .5;
	const bends = isAhead ? [(x + end.x) / 2, (x + end.x) / 2] : [x + GAP_X * .7, end.x + WIDTH + GAP_X * .7];
	return `M${[x, start.y].join(" ")}C${[
		bends[0],
		start.y,
		bends[1],
		y,
		last,
		y
	].join(" ")}`;
}
function tip(start, end) {
	const y = endY(start, end);
	return end.x > start.x ? `M${[end.x - .05, y].join(" ")}l-0.55 -0.3v0.6z` : `M${[end.x + WIDTH + .05, y].join(" ")}l0.55 -0.3v0.6z`;
}
function endY(start, end) {
	return start.x === end.x && start.y === end.y ? end.y + 1.25 : end.y;
}
var RELATIONS = {
	chosen: {
		look: "border-mint bg-mint/8",
		words: "Chosen"
	},
	before: {
		look: "border-merged/60 bg-panel",
		words: "Comes before the chosen slice"
	},
	after: {
		look: "border-amber/60 bg-panel",
		words: "Waits for the chosen slice"
	},
	match: {
		look: "border-sky bg-panel",
		words: "Matches the search"
	},
	apart: {
		look: "border-hair bg-surface text-dim",
		words: null
	}
};
function Node({ slice, view, relation, external = [], tabIndex = 0, onFocus }) {
	const { look, words } = relation === null ? {
		look: "border-edge bg-panel",
		words: null
	} : RELATIONS[relation];
	return import_jsx_runtime.jsxs(SliceLink, {
		className: `relative flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg border px-2.5 py-2 hover:border-edge-strong ${look}`,
		slice: slice.ref,
		tabIndex,
		title: slice.title,
		onFocus: () => {
			onFocus?.();
		},
		children: [
			import_jsx_runtime.jsx("span", {
				className: "truncate font-mono text-xs text-dim",
				children: slice.ref
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "line-clamp-2 text-compact/[1.35] font-medium",
				children: slice.title
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "mt-auto flex items-center gap-2 overflow-hidden",
				children: import_jsx_runtime.jsx(StatusTag, {
					isShort: true,
					project: view.project,
					slice
				})
			}),
			external.length === 0 ? null : import_jsx_runtime.jsxs("span", {
				className: "truncate text-2xs text-sub",
				children: [
					" ",
					"Also waits for ",
					external.map(({ ref, merged }) => `${ref} (${merged ? "merged" : "waiting"})`).join(", ")
				]
			}),
			words === null ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only",
				children: [". ", words]
			})
		]
	});
}
function InWords({ graph: { columns, independent, edges, external }, nodeOf }) {
	const before = Map.groupBy(edges, ({ to }) => to);
	return import_jsx_runtime.jsxs("details", {
		className: "rounded-lg border border-edge",
		children: [import_jsx_runtime.jsxs("summary", {
			className: "px-3 py-2 font-semibold phone:min-h-11",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "mr-1.5 inline size-3.5 text-dim",
				name: "list"
			}), "Dependencies in words"]
		}), import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-hair border-t border-hair px-3",
			children: [...columns.flat(), ...independent].map((ref) => {
				const all = [...(before.get(ref) ?? []).map(({ from, merged }) => ({
					ref: from,
					merged
				})), ...external.get(ref) ?? []];
				return import_jsx_runtime.jsxs("li", {
					className: "py-1.5",
					children: [
						import_jsx_runtime.jsxs(SliceLink, {
							className: "font-semibold underline decoration-edge-strong underline-offset-2 hover:decoration-current phone:inline-flex phone:min-h-11 phone:items-center",
							slice: ref,
							children: [
								ref,
								" ",
								nodeOf(ref)?.title
							]
						}),
						" ",
						import_jsx_runtime.jsx("span", {
							className: "text-sub",
							children: all.length === 0 ? "waits for nothing." : `waits for ${all.map((one) => `${one.ref} (${one.merged ? "merged" : "not merged yet"})`).join(", ")}.`
						})
					]
				}, ref);
			})
		})]
	});
}
// client/plans/list.tsx
function ListScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		filters: (view) => import_jsx_runtime.jsx(StatusChips, { ...view }),
		shownIn: (view) => filterSlices(view.project, view).slices,
		title: "List",
		children: (view) => import_jsx_runtime.jsx(List, { ...view })
	});
}
var CHIPS = {
	"in progress": "In progress",
	authorized: "Authorized",
	blocked: "Blocked",
	proposed: "Proposed",
	merged: "Merged",
	"not kept": "Not kept",
	superseded: "Superseded"
};
function StatusChips(view) {
	const { chips, status } = filterSlices(view.project, view);
	const change = useChange();
	return import_jsx_runtime.jsx("div", {
		"aria-label": "State",
		className: "flex flex-wrap gap-1.5 phone:-mx-4 phone:flex-nowrap phone:gap-2 phone:overflow-x-auto phone:px-4 phone:py-1 phone:[scrollbar-width:none]",
		role: "group",
		children: chips.map(({ key, count }) => import_jsx_runtime.jsx("button", {
			"aria-pressed": key === status,
			className: "group inline-flex flex-none items-center phone:min-h-11",
			type: "button",
			onClick: () => {
				change({ status: key });
			},
			children: import_jsx_runtime.jsxs("span", {
				className: "inline-flex min-h-7 items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 font-medium text-sub group-hover:text-ink group-aria-pressed:border-edge-strong group-aria-pressed:bg-elev group-aria-pressed:text-ink phone:min-h-9 phone:px-3.5 phone:text-sm",
				children: [key === null ? "All" : CHIPS[key], import_jsx_runtime.jsx("b", {
					className: "font-mono text-xs font-semibold text-dim group-aria-pressed:text-ink",
					children: count
				})]
			})
		}, key))
	});
}
function List(view) {
	const { slices, mergedCount } = filterSlices(view.project, view);
	const groups = planProgress(view.project).map((plan) => ({
		plan,
		own: slices.filter((slice) => slice.plan === plan.name)
	})).filter(({ own }) => own.length > 0);
	if (groups.length === 0) return import_jsx_runtime.jsx(Nothing, {
		mergedCount,
		view
	});
	return import_jsx_runtime.jsx("div", {
		className: "flex flex-col gap-3",
		children: groups.map(({ plan, own }) => import_jsx_runtime.jsx(Plan, {
			plan,
			slices: own,
			view
		}, plan.name))
	});
}
function Plan({ plan: { title, merged, total, inProgress }, slices, view }) {
	return import_jsx_runtime.jsxs("section", {
		className: "overflow-hidden rounded-xl border border-edge bg-surface",
		children: [import_jsx_runtime.jsxs("header", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3.5 py-2.5",
			children: [
				import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 font-semibold phone:basis-full phone:text-base",
					children: title
				}),
				import_jsx_runtime.jsxs("span", {
					className: "text-xs text-sub phone:text-compact",
					children: [
						merged,
						" of ",
						total,
						" merged",
						inProgress === 0 ? null : import_jsx_runtime.jsxs("span", {
							className: "text-mint",
							children: [
								" · ",
								inProgress,
								" in progress"
							]
						})
					]
				}),
				import_jsx_runtime.jsx(ProgressBar, {
					done: merged,
					total
				})
			]
		}), import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-hair",
			children: slices.map((slice) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(SliceLink, {
				className: "flex min-h-9 items-center gap-x-3 px-3.5 py-1.5 -outline-offset-2 hover:bg-hover aria-[current=true]:bg-mint/8 aria-[current=true]:inset-ring aria-[current=true]:inset-ring-mint/40\n                phone:min-h-14 phone:flex-wrap phone:gap-y-1 phone:py-2.5",
				slice: slice.ref,
				children: [
					import_jsx_runtime.jsx("span", {
						className: "w-28 flex-none font-mono text-xs text-dim phone:w-auto phone:flex-1",
						children: slice.ref
					}),
					" ",
					import_jsx_runtime.jsx("span", {
						className: "min-w-0 flex-1 phone:order-last phone:basis-full phone:text-[0.9375rem]",
						children: slice.title
					}),
					" ",
					import_jsx_runtime.jsx(StatusTag, {
						project: view.project,
						slice
					})
				]
			}) }, slice.ref))
		})]
	});
}
function Nothing({ view: { project, showsMerged, query, status, plan }, mergedCount }) {
	const change = useChange();
	const [, search] = useSearch(project.id);
	if (!showsMerged && mergedCount > 0 && query.trim() === "" && status === null) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			onClick: () => {
				change({ show: "merged" });
			},
			children: "Include merged"
		}),
		icon: "check",
		title: "Everything is merged",
		children: `All ${String(mergedCount)} slices ${plan === null ? "of this project" : "of this plan"} are merged.`
	});
	if (query.trim() === "" && status === null) return import_jsx_runtime.jsx(EmptyState, {
		icon: "list",
		title: "No slices yet",
		children: "This plan has no slices."
	});
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			onClick: () => {
				search("");
				change({ status: null });
			},
			children: "Clear the filters"
		}),
		icon: "list",
		title: "No slice matches",
		children: "Try other words, or another state."
	});
}
// client/plans/index.tsx
function PlansScreen() {
	return useIsPhone() ? import_jsx_runtime.jsx(PhonePlans, {}) : import_jsx_runtime.jsx(Overview, {});
}
// client/settings/parts.tsx
function Part({ title, about = null, sending, children }) {
	const id = import_react.useId();
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": id,
		className: "flex max-w-[51.25rem] flex-col gap-3.5 border-t border-edge pt-4.5",
		children: [import_jsx_runtime.jsxs("header", { children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-baseline justify-between gap-x-4",
			children: [import_jsx_runtime.jsx("h3", {
				className: "text-sm font-semibold",
				id,
				children: title
			}), sending === void 0 ? null : import_jsx_runtime.jsx(Outcome, { sending })]
		}), about === null ? null : import_jsx_runtime.jsx("p", {
			className: "mt-0.5 max-w-[84ch] text-sub",
			children: about
		})] }), children]
	});
}
function Line({ name, about = null, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center justify-between gap-x-6 gap-y-2",
		children: [import_jsx_runtime.jsxs("div", {
			className: "min-w-0 flex-[1_1_16rem]",
			children: [import_jsx_runtime.jsx("p", {
				className: "font-semibold",
				children: name
			}), about === null ? null : import_jsx_runtime.jsx("p", {
				className: "max-w-[76ch] text-xs text-dim",
				children: about
			})]
		}), children]
	});
}
function Switch({ label, isOn, pending, disabled = false, onChange }) {
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs("button", {
		"aria-busy": pending,
		"aria-checked": isOn,
		"aria-label": label,
		className: "inline-flex min-h-8 flex-none items-center gap-2 rounded-lg px-1.5 font-semibold text-sub hover:text-ink disabled:text-dim phone:min-h-11",
		disabled: disabled || !isConnected,
		role: "switch",
		type: "button",
		onClick: () => {
			if (!pending) onChange(!isOn);
		},
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			children: isOn ? "On" : "Off"
		}), import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: `flex h-5 w-9 items-center rounded-full border px-0.5 ${isOn ? "justify-end border-mint bg-mint/25" : "border-control bg-bg"} ${pending ? "animate-live" : ""}`,
			children: import_jsx_runtime.jsx("span", { className: `size-3.5 rounded-full ${isOn ? "bg-mint" : "bg-control"}` })
		})]
	});
}
function Outcome({ sending: { outcome } }) {
	const isConnected = useIsConnected();
	const waits = outcome.kind === "none" && !isConnected;
	return import_jsx_runtime.jsxs("p", {
		className: "flex min-h-5 min-w-0 items-start gap-1.5 text-xs",
		role: "status",
		children: [
			waits ? import_jsx_runtime.jsx("span", {
				className: "text-amber",
				children: "Your PC does not answer, so nothing can be saved now."
			}) : null,
			outcome.kind === "done" ? import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-start gap-1 text-mint",
				children: [import_jsx_runtime.jsx(Icon, {
					className: "mt-0.5",
					name: "check"
				}), outcome.text]
			}) : null,
			outcome.kind === "failed" ? import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-start gap-1 text-rose",
				children: [import_jsx_runtime.jsx(Icon, {
					className: "mt-0.5",
					name: "warning"
				}), outcome.text]
			}) : null
		]
	});
}
function SaveBar({ draft, children = null }) {
	const isConnected = useIsConnected();
	const { isChanged, isConflict, sending, save, takeTheirs, applyMine } = draft;
	const isBusy = (what) => sending.outcome.kind === "busy" && sending.outcome.what === what;
	if (isConflict) return import_jsx_runtime.jsxs("section", {
		className: "max-w-[51.25rem] rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3",
		role: "alert",
		children: [
			import_jsx_runtime.jsxs("h3", {
				className: "flex items-center gap-2 font-semibold text-amber",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), "This was changed somewhere else"]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1",
				children: "What you entered is still here, and nothing of it is saved. You can drop it and look at what is saved now, or save yours over it."
			}),
			import_jsx_runtime.jsxs("div", {
				className: "mt-2.5 flex flex-wrap items-center gap-2",
				children: [import_jsx_runtime.jsx(Button, {
					disabled: !isConnected,
					pending: isBusy("reload"),
					onClick: takeTheirs,
					children: "Reload"
				}), import_jsx_runtime.jsx(Button, {
					disabled: !isConnected,
					pending: isBusy("save"),
					tone: "primary",
					onClick: applyMine,
					children: "Apply mine again"
				})]
			})
		]
	});
	return import_jsx_runtime.jsxs("div", {
		className: "flex max-w-[51.25rem] flex-wrap items-center gap-2",
		children: [
			import_jsx_runtime.jsx(Button, {
				disabled: !isConnected || !isChanged,
				pending: isBusy("save"),
				tone: "primary",
				onClick: save,
				children: "Save"
			}),
			children,
			import_jsx_runtime.jsx(Outcome, { sending })
		]
	});
}
function AskedFirst({ name, question, confirm, sending, work, disabled = false }) {
	const isConnected = useIsConnected();
	const [isAsking, setAsking] = import_react.useState(false);
	const { outcome } = sending;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
		disabled: !isConnected || disabled,
		pending: outcome.kind === "busy" && outcome.what === name,
		tone: "danger",
		onClick: () => {
			setAsking(true);
		},
		children: name
	}), isAsking ? import_jsx_runtime.jsx(Dialog, {
		footer: import_jsx_runtime.jsxs("div", {
			className: "flex justify-end gap-2",
			children: [import_jsx_runtime.jsx(Button, {
				onClick: () => {
					setAsking(false);
				},
				children: "Cancel"
			}), import_jsx_runtime.jsx(Button, {
				disabled: !isConnected,
				tone: "danger",
				onClick: () => {
					setAsking(false);
					sending.run(name, work);
				},
				children: confirm
			})]
		}),
		title: name,
		onClose: () => {
			setAsking(false);
		},
		children: question
	}) : null] });
}
// client/settings/sending.ts
function useSending() {
	const [outcome, setOutcome] = import_react.useState({ kind: "none" });
	const isBusy = outcome.kind === "busy";
	return {
		outcome,
		isBusy,
		run: async (what, work) => {
			if (isBusy) return;
			setOutcome({
				kind: "busy",
				what
			});
			try {
				setOutcome({
					kind: "done",
					text: await work()
				});
			} catch (error) {
				setOutcome({
					kind: "failed",
					text: failureText(error)
				});
			}
		},
		forget: () => {
			setOutcome((now) => now.kind === "busy" ? now : { kind: "none" });
		}
	};
}
function failureText(error) {
	if (!(error instanceof ConnectionProblem)) throw error;
	switch (error.reason) {
		case "refused": return error.message;
		case "unreachable": return "Your PC did not answer, so this may or may not have arrived. What you entered is still here.";
		case "unreadable": return "The answer is in a form that this page does not know. Reload the page to see what is saved.";
		case "different-server":
		case "sign-in-needed":
		case "signed-out": return "This was not sent. What you entered is still here.";
	}
}
// client/settings/devices.tsx
function Address({ address }) {
	const image = import_react.useMemo(() => {
		const qr = qrcode(0, "M");
		qr.addData(address);
		qr.make();
		return qr.createDataURL(4);
	}, [address]);
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center gap-4",
		children: [import_jsx_runtime.jsx("img", {
			width: "136",
			height: "136",
			src: image,
			alt: "QR code for the dashboard address"
		}), import_jsx_runtime.jsxs("div", {
			className: "min-w-0 flex-1 basis-52",
			children: [
				import_jsx_runtime.jsx("p", {
					className: "font-semibold",
					children: "On your phone, connect to Tailscale"
				}),
				import_jsx_runtime.jsx("p", {
					className: "mt-1 text-sub",
					children: "Scan the address or open it in your browser, then enter the code separately."
				}),
				import_jsx_runtime.jsx("code", {
					className: "mt-2 block break-all text-mint",
					children: address
				})
			]
		})]
	});
}
function Access({ phone }) {
	const connected = useIsConnected();
	const sending = useSending();
	const action = phone.enabled ? "off" : "on";
	const confirm = /:(\d+)(?: off)?$/.exec(phone.change ?? "")?.[1];
	const send = (what, port) => {
		sending.run(what, async () => {
			const status = await ask("POST", "/api/devices/access", phoneStatus, {
				action: what,
				...port ? { confirm: Number(port) } : {}
			});
			return what === "cancel" ? "Change cancelled" : status.problem || status.change ? "" : status.online ? "Phone access is on" : "Phone access is off";
		});
	};
	return import_jsx_runtime.jsxs(Part, {
		title: "Phone access",
		sending,
		children: [
			import_jsx_runtime.jsx(Line, {
				name: phone.online ? "On over Tailscale" : phone.enabled ? "Access paused" : "Off",
				about: "Use only on a PC you trust. Other users of this PC could take its address while Upshot is stopped.",
				children: import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap gap-2",
					children: [phone.enabled ? import_jsx_runtime.jsx(Button, {
						disabled: !connected,
						pending: sending.isBusy,
						onClick: () => {
							send("status");
						},
						children: "Check again"
					}) : null, !phone.change ? import_jsx_runtime.jsxs(Button, {
						disabled: !connected,
						pending: sending.isBusy,
						onClick: () => {
							send(action);
						},
						children: [
							"Turn ",
							action,
							" phone access"
						]
					}) : null]
				})
			}),
			phone.problem ? import_jsx_runtime.jsx("p", {
				role: "alert",
				className: "text-amber wrap-anywhere",
				children: phone.problem
			}) : null,
			phone.change && confirm ? import_jsx_runtime.jsxs("div", {
				className: "grid justify-items-start gap-2 rounded-lg border border-edge bg-bg p-3",
				children: [
					import_jsx_runtime.jsxs("p", { children: [
						"Upshot will ",
						action === "on" ? "forward one private HTTPS port to the phone listener" : "disconnect phones now and remove this rule only if it still matches",
						"."
					] }),
					import_jsx_runtime.jsx("code", {
						className: "break-all",
						children: phone.change
					}),
					action === "on" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", { children: "If setup is interrupted or another program takes the device port, Upshot will remove its rule with this command." }), import_jsx_runtime.jsxs("code", {
						className: "break-all",
						children: [phone.change, " off"]
					})] }) : null,
					import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap gap-2",
						children: [import_jsx_runtime.jsx(Button, {
							tone: "primary",
							disabled: !connected,
							pending: sending.isBusy,
							onClick: () => {
								send(action, confirm);
							},
							children: "Confirm change"
						}), import_jsx_runtime.jsx(Button, {
							disabled: !connected || sending.isBusy,
							onClick: () => {
								send("cancel");
							},
							children: "Cancel"
						})]
					})
				]
			}) : null,
			phone.address ? import_jsx_runtime.jsx(Address, { address: phone.address }) : null
		]
	});
}
function PairCard({ pairing }) {
	const now = useNow();
	const connected = useIsConnected();
	const sending = useSending();
	const active = pairing?.kind === "active" && Date.parse(pairing.expires) > now ? pairing : null;
	const seconds = active ? Math.ceil((Date.parse(active.expires) - now) / 1e3) : 0;
	const expired = pairing?.kind === "expired" || pairing?.kind === "active" && !active;
	const cancelled = pairing?.kind === "cancelled";
	const title = expired ? "The code expired" : cancelled ? "Five wrong attempts cancelled the code" : pairing?.kind === "paired" ? `Paired ${pairing.name}` : "Pair a phone or tablet";
	const work = () => {
		sending.run("pair", async () => {
			await ask("POST", active ? "/api/devices/cancel" : "/api/devices/code", object({}), {});
			return active ? "Code cancelled" : "";
		});
	};
	return import_jsx_runtime.jsx(Part, {
		title,
		sending,
		children: import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center justify-between gap-4 rounded-xl border border-edge bg-bg p-4",
			children: [import_jsx_runtime.jsxs("div", {
				className: "min-w-0 flex-1 basis-56",
				children: [import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "A code works once and lasts 2 minutes. A phone stays paired until you remove it or it goes unused for 30 days."
				}), active && connected ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("output", {
					"aria-label": "One-time code",
					className: "mt-2 block font-mono text-2xl font-semibold tracking-widest text-mint",
					children: [
						active.code.slice(0, 3),
						" ",
						active.code.slice(3)
					]
				}), import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: [
						"Expires in ",
						Math.floor(seconds / 60),
						":",
						String(seconds % 60).padStart(2, "0")
					]
				})] }) : null]
			}), import_jsx_runtime.jsx(Button, {
				disabled: !connected,
				pending: sending.isBusy,
				tone: active ? "secondary" : "primary",
				onClick: work,
				children: active ? "Cancel this code" : expired || cancelled ? "Show a new code" : pairing?.kind === "paired" ? "Pair another device" : "Pair a device"
			})]
		})
	});
}
function DevicesSettings() {
	const section = useDevices();
	const now = useNow();
	const sending = useSending();
	if (PAGE.isPhoneListener) return import_jsx_runtime.jsx("p", { children: "Manage paired devices on your PC." });
	if (!section?.data.phone) return import_jsx_runtime.jsx(Notice, {
		icon: "computer",
		title: "Waiting for device information",
		children: "Your PC sends it when connected."
	});
	const { phone, pairing, devices } = section.data;
	return import_jsx_runtime.jsxs("div", {
		className: "contents [&_[role=status]_svg]:size-4",
		children: [
			import_jsx_runtime.jsx(Access, { phone }),
			phone.online ? import_jsx_runtime.jsx(PairCard, { pairing }) : null,
			import_jsx_runtime.jsxs(Part, {
				title: `Paired devices · ${String(devices.length)}`,
				sending,
				children: [devices.length === 0 ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "No devices are paired."
				}) : null, devices.map(({ id, name, pairedAt, seenAt }) => import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-3 border-t border-edge py-2 wrap-anywhere",
					children: [
						import_jsx_runtime.jsx(Icon, { name: "computer" }),
						import_jsx_runtime.jsx("bdi", {
							className: "min-w-0 flex-1 basis-24 font-semibold",
							children: name
						}),
						import_jsx_runtime.jsxs("span", {
							className: "text-xs text-sub",
							children: ["Paired ", clockTime(Date.parse(pairedAt), now)]
						}),
						import_jsx_runtime.jsx("span", {
							className: "text-xs text-sub",
							children: seenAt ? "Last seen " + clockTime(Date.parse(seenAt), now) : "Not seen yet"
						}),
						import_jsx_runtime.jsx(AskedFirst, {
							name: `Remove ${name}`,
							confirm: "Remove",
							sending,
							question: "It loses access at once and needs a new code to pair again. Replies it already sent are kept.",
							work: async () => {
								await ask("POST", "/api/devices/remove", object({}), { id });
								return `Removed ${name}. It needs a new code to pair again.`;
							}
						})
					]
				}, id))]
			})
		]
	});
}
// client/settings/draft.ts
function useDraft(answer, data, formOf, send) {
	const [typed, setTyped] = import_react.useState(null);
	const [isConflict, setConflict] = import_react.useState(false);
	const sending = useSending();
	const now = typed ?? {
		form: formOf(data),
		revision: data.revision
	};
	const attempt = async (from) => {
		try {
			const saved = await send(from.form, from.revision);
			answer.accept(saved);
			setConflict(false);
			setTyped((latest) => latest === null || latest.form === from.form ? null : {
				form: latest.form,
				revision: saved.revision
			});
			return "Saved";
		} catch (error) {
			if (error instanceof ConnectionProblem && error.code === "changed-elsewhere") setConflict(true);
			throw error;
		}
	};
	const readLatest = async () => {
		const latest = await answer.reload();
		if (latest === null) throw new ConnectionProblem("unreachable");
		return latest;
	};
	return {
		form: now.form,
		isChanged: typed !== null,
		isConflict,
		sending,
		edit: (changes) => {
			setTyped({
				form: {
					...now.form,
					...changes
				},
				revision: now.revision
			});
			sending.forget();
		},
		save: () => {
			sending.run("save", () => attempt(now));
		},
		forget: () => {
			setTyped(null);
			setConflict(false);
		},
		takeTheirs: () => {
			sending.run("reload", async () => {
				await readLatest();
				setTyped(null);
				setConflict(false);
				return "This is what is saved now";
			});
		},
		applyMine: () => {
			sending.run("save", async () => attempt({
				form: now.form,
				revision: (await readLatest()).revision
			}));
		}
	};
}
// client/settings/general.tsx
var PATH$3 = "/api/settings/general";
function GeneralSettings() {
	const answer = useAnswer(PATH$3, generalAnswerSchema, useSettingsVersion());
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "The general settings",
		children: (data) => import_jsx_runtime.jsx(GeneralForm, {
			answer,
			data
		})
	});
}
function GeneralForm({ answer, data }) {
	const draft = useDraft(answer, data, ({ general }) => general, (general, revision) => ask("PUT", PATH$3, generalAnswerSchema, {
		general,
		revision
	}));
	const { form: { timeZone, view, openOnly }, edit } = draft;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		data.problem === null ? null : import_jsx_runtime.jsx(Notice, {
			icon: "warning",
			title: "The saved choices cannot be used",
			children: data.problem
		}),
		import_jsx_runtime.jsxs(Part, {
			title: "What you see first",
			children: [
				import_jsx_runtime.jsx(Line, {
					about: "A project opens in this view until you choose another one.",
					name: "Default view",
					children: import_jsx_runtime.jsx(Choice, {
						label: "Default view",
						value: view,
						options: [
							{
								value: "plan",
								label: "Plan"
							},
							{
								value: "list",
								label: "List"
							},
							{
								value: "board",
								label: "Board"
							},
							{
								value: "graph",
								label: "Graph"
							},
							{
								value: "timeline",
								label: "Timeline"
							}
						],
						onChange: (chosen) => {
							edit({ view: chosen });
						}
					})
				}),
				import_jsx_runtime.jsx(Line, {
					about: "Whether lists begin with the slices that are already merged.",
					name: "Slices",
					children: import_jsx_runtime.jsx(Choice, {
						label: "Slices",
						options: [{
							value: "open",
							label: "Open only"
						}, {
							value: "all",
							label: "Include merged"
						}],
						value: openOnly ? "open" : "all",
						onChange: (chosen) => {
							edit({ openOnly: chosen === "open" });
						}
					})
				}),
				import_jsx_runtime.jsx(Line, {
					about: "The zone of every time. The Timeline can show another one for a while.",
					name: "Time zone",
					children: import_jsx_runtime.jsx(Choice, {
						label: "Time zone",
						options: [{
							value: "local",
							label: "This computer's"
						}, {
							value: "utc",
							label: "UTC"
						}],
						value: timeZone,
						onChange: (chosen) => {
							edit({ timeZone: chosen });
						}
					})
				})
			]
		}),
		import_jsx_runtime.jsx(SaveBar, { draft })
	] });
}
// client/settings/learning.tsx
function LearningSettings() {
	const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "The learning settings",
		children: ({ learning }) => import_jsx_runtime.jsx(LearningFields, {
			learning,
			reload: async () => {
				await answer.reload();
			}
		})
	});
}
function LearningFields({ learning, reload }) {
	const recording = useSending();
	const deleting = useSending();
	const { enabled, total, projects, problem } = learning;
	const [picked, setPicked] = import_react.useState(null);
	const project = projects.find(({ id }) => id === picked) ?? projects[0] ?? null;
	const record = (on) => recording.run("record", async () => {
		await ask("PUT", "/api/settings/learning", insightsSchema.shape.learning, { enabled: on });
		await reload();
		return on ? "Results are recorded from now on." : "Nothing is recorded any more. The results so far stay.";
	});
	const forget = async (id) => {
		const { deleted } = await ask("POST", "/api/settings/learning/forget", deletedSchema, { project: id });
		await reload();
		return `Deleted ${resultsOf(deleted)} of ${id}.`;
	};
	const reset = async () => {
		const { deleted } = await ask("POST", "/api/settings/learning/reset", deletedSchema, { confirm: true });
		await reload();
		return `Deleted ${resultsOf(deleted)}.`;
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		problem === null ? null : import_jsx_runtime.jsx(Notice, {
			icon: "warning",
			title: "The results could not be read",
			children: problem
		}),
		import_jsx_runtime.jsx(Part, {
			sending: recording,
			title: "Recording",
			children: import_jsx_runtime.jsx(Line, {
				about: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					"How tasks went, without any text of them. It stays in ",
					import_jsx_runtime.jsx("code", {
						className: "font-mono",
						children: "~/.upshot-learning/"
					}),
					" on this PC. Recorded so far: ",
					resultsOf(total),
					"."
				] }),
				name: "Record how models do their work",
				children: import_jsx_runtime.jsx(Switch, {
					isOn: enabled,
					label: "Record how models do their work",
					pending: recording.isBusy,
					onChange: (on) => {
						record(on);
					}
				})
			})
		}),
		import_jsx_runtime.jsxs(Part, {
			about: "Deleted results cannot be brought back. Whether new ones are recorded stays as it is.",
			title: "Delete results",
			children: [project === null ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "No results are recorded."
			}) : import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-end gap-2",
				children: [import_jsx_runtime.jsx("div", {
					className: "min-w-0 flex-[1_1_16rem]",
					children: import_jsx_runtime.jsx(Field, {
						label: "Project",
						children: (control) => import_jsx_runtime.jsx("select", {
							...control,
							value: project.id,
							onChange: ({ target }) => {
								setPicked(target.value);
							},
							children: projects.map(({ id, count }) => import_jsx_runtime.jsx("option", {
								value: id,
								children: `${id} (${resultsOf(count)})`
							}, id))
						})
					})
				}), import_jsx_runtime.jsx(AskedFirst, {
					confirm: "Delete them",
					name: "Delete this project's results",
					sending: deleting,
					work: () => forget(project.id),
					question: `This deletes ${resultsOf(project.count)} of ${project.id} for good.`
				})]
			}), import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [import_jsx_runtime.jsx(AskedFirst, {
					confirm: "Delete all",
					disabled: total === 0,
					name: "Delete all results",
					sending: deleting,
					work: reset,
					question: `This deletes ${resultsOf(total)} of every project for good. Upshot then begins to compare models from nothing.`
				}), import_jsx_runtime.jsx(Outcome, { sending: deleting })]
			})]
		})
	] });
}
function resultsOf(count) {
	return count === 1 ? "1 result" : `${String(count)} results`;
}
// client/settings/reading-form.ts
var UNITS = {
	m: 6e4,
	h: 36e5,
	d: 864e5
};
var WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;
function momentOf(text, now) {
	const typed = text.trim();
	const [, count, unit] = /^\+(\d+)([mhd])$/.exec(typed) ?? [];
	const time = count !== void 0 && unit !== void 0 ? now + Number(count) * (UNITS[unit] ?? 0) : WITH_ZONE.test(typed) ? Date.parse(typed) : NaN;
	const moment = new Date(Math.floor(time / 1e3) * 1e3);
	return Number.isNaN(moment.getTime()) ? null : moment.toISOString();
}
function readingOf(allowance, typed, now) {
	for (const [field, value] of Object.entries(allowance)) if (field !== "provider" && !scopeSchema.safeParse(value).success) return {
		field,
		problem: "Use letters, digits, dots, dashes and underscores, and begin with a letter or digit."
	};
	const windows = [];
	for (const [window, { left, reset }] of Object.entries(typed)) {
		if (left.trim() === "" && reset.trim() === "") continue;
		const remaining = left.trim() === "" ? NaN : Number(left);
		if (!(remaining >= 0 && remaining <= 100)) return {
			field: `left ${window}`,
			problem: "Type a number from 0 to 100."
		};
		const resetAt = reset.trim() === "" ? null : momentOf(reset, now);
		if (resetAt === null && reset.trim() !== "") return {
			field: `reset ${window}`,
			problem: "Type a time with its zone, such as 2026-12-19T18:00Z, or how long from now, such as +4h."
		};
		if (resetAt !== null && Date.parse(resetAt) <= now) return {
			field: `reset ${window}`,
			problem: "This moment has passed."
		};
		windows.push({
			window,
			remaining,
			resetAt
		});
	}
	return windows.length === 0 ? {
		field: null,
		problem: "Type what is left of at least one limit."
	} : { reading: {
		allowance,
		windows
	} };
}
function allowancesOf(readings) {
	return [...new Set(readings.flatMap(({ pools }) => pools.map(({ id }) => id)))].flatMap((id) => {
		const allowance = allowanceOf(id);
		return allowance === null ? [] : [{
			id,
			allowance
		}];
	});
}
function allowanceOf(id) {
	const [kind, scope, part, ...more] = id.split(":");
	if (more.length > 0) return null;
	const said = kind === "codex-chatgpt" ? {
		provider: "codex",
		scope,
		limit: part
	} : kind === "claude-subscription" && part === void 0 ? {
		provider: "claude",
		scope
	} : kind === "antigravity" ? {
		provider: "antigravity",
		scope,
		group: part
	} : null;
	return allowanceSchema.safeParse(said).data ?? null;
}
// client/settings/readings.tsx
var PATH$2 = "/api/settings/readings";
function ReadingSettings() {
	const answer = useAnswer(PATH$2, readingsSchema, useSettingsVersion());
	const isDemo = useIsDemo();
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "The stored readings",
		children: (data) => import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs(Part, {
			about: "What you read in a provider's own page, for a provider that Upshot does not read.",
			title: "Type a reading",
			children: [isDemo ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "The demo's quota is invented. What you type is stored, and the quota on the other pages stays as it is."
			}) : null, import_jsx_runtime.jsx(ReadingForm, {
				answer,
				readings: data.readings
			})]
		}), import_jsx_runtime.jsx(Part, {
			about: "Readings that you typed or that a command saved. What Upshot read by itself is not among them.",
			title: "Stored readings",
			children: import_jsx_runtime.jsx(StoredReadings, {
				answer,
				data
			})
		})] })
	});
}
var FIRST = {
	codex: {
		provider: "codex",
		scope: "",
		limit: "codex"
	},
	claude: {
		provider: "claude",
		scope: ""
	},
	antigravity: {
		provider: "antigravity",
		scope: "",
		group: "gemini"
	}
};
var PROVIDERS = allowanceSchema.options.map(({ shape }) => shape.provider.value).map((value) => ({
	value,
	label: providerName(value)
}));
var NEW = "new";
function ReadingForm({ answer, readings }) {
	const [picked, setPicked] = import_react.useState(NEW);
	const [own, setOwn] = import_react.useState(FIRST.codex);
	const [typed, setTyped] = import_react.useState({});
	const [problem, setProblem] = import_react.useState(null);
	const isConnected = useIsConnected();
	const sending = useSending();
	const now = useNow();
	const known = allowancesOf(readings);
	const chosen = known.find(({ id }) => id === picked)?.allowance ?? null;
	const allowance = chosen ?? own;
	const changed = () => {
		setProblem(null);
		sending.forget();
	};
	const save = () => {
		const read = readingOf(allowance, typed, now);
		if ("problem" in read) {
			setProblem(read);
			return;
		}
		sending.run("save", async () => {
			answer.accept(await ask("POST", PATH$2, readingsSchema, read.reading));
			setTyped({});
			return "Saved. A limit that you left empty has no reading now.";
		});
	};
	const errorOf = (field) => problem?.field === field ? problem.problem : null;
	return import_jsx_runtime.jsxs("form", {
		noValidate: true,
		className: "flex flex-col gap-3.5",
		onSubmit: (event) => {
			event.preventDefault();
			save();
		},
		children: [
			known.length === 0 ? null : import_jsx_runtime.jsx(Field, {
				label: "Allowance",
				children: (control) => import_jsx_runtime.jsxs("select", {
					...control,
					value: chosen === null ? NEW : picked,
					onChange: ({ target }) => {
						setPicked(target.value);
						setTyped({});
						changed();
					},
					children: [import_jsx_runtime.jsx("option", {
						value: NEW,
						children: "Another one"
					}), known.map(({ id }) => import_jsx_runtime.jsx("option", {
						value: id,
						children: id
					}, id))]
				})
			}),
			chosen !== null ? null : import_jsx_runtime.jsx(NewAllowance, {
				allowance: own,
				errorOf,
				onChange: (next) => {
					setOwn(next);
					if (next.provider !== own.provider) setTyped({});
					changed();
				}
			}),
			import_jsx_runtime.jsx("div", {
				className: "grid gap-3 min-[560px]:grid-cols-2",
				children: LIMITS[allowance.provider].map((window) => {
					const { left, reset } = typed[window] ?? {
						left: "",
						reset: ""
					};
					const change = (changes) => {
						setTyped({
							...typed,
							[window]: {
								left,
								reset,
								...changes
							}
						});
						changed();
					};
					return import_jsx_runtime.jsxs("fieldset", {
						className: "flex min-w-0 flex-col gap-3 rounded-lg border border-edge px-3 pt-1 pb-3",
						children: [
							import_jsx_runtime.jsx("legend", {
								className: "px-1 font-semibold first-letter:uppercase",
								children: windowName(window)
							}),
							import_jsx_runtime.jsx(Field, {
								error: errorOf(`left ${window}`),
								label: "Percent left",
								children: (control) => import_jsx_runtime.jsx("input", {
									...control,
									autoComplete: "off",
									inputMode: "decimal",
									type: "text",
									value: left,
									onChange: ({ target }) => {
										change({ left: target.value });
									}
								})
							}),
							import_jsx_runtime.jsx(Field, {
								error: errorOf(`reset ${window}`),
								hint: "For example +4h, or 2026-12-19T18:00Z. You can leave it empty.",
								label: "Resets",
								children: (control) => import_jsx_runtime.jsx("input", {
									...control,
									autoComplete: "off",
									type: "text",
									value: reset,
									onChange: ({ target }) => {
										change({ reset: target.value });
									}
								})
							})
						]
					}, window);
				})
			}),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [import_jsx_runtime.jsx(Button, {
					disabled: !isConnected,
					pending: sending.isBusy,
					tone: "primary",
					type: "submit",
					children: "Save the reading"
				}), problem?.field === null ? import_jsx_runtime.jsx("p", {
					className: "text-xs text-rose",
					role: "alert",
					children: problem.problem
				}) : import_jsx_runtime.jsx(Outcome, { sending })]
			})
		]
	});
}
function NewAllowance({ allowance, errorOf, onChange }) {
	const { provider, scope } = allowance;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("div", {
		className: "flex",
		children: import_jsx_runtime.jsx(Choice, {
			label: "Provider",
			options: PROVIDERS,
			value: provider,
			onChange: (next) => {
				onChange({
					...FIRST[next],
					scope
				});
			}
		})
	}), import_jsx_runtime.jsxs("div", {
		className: "grid gap-3 min-[560px]:grid-cols-2",
		children: [
			import_jsx_runtime.jsx(Field, {
				error: errorOf("scope"),
				hint: "A name of your own for it, such as default.",
				label: "Subscription",
				children: (control) => import_jsx_runtime.jsx("input", {
					...control,
					autoComplete: "off",
					spellCheck: false,
					type: "text",
					value: scope,
					onChange: ({ target }) => {
						onChange({
							...allowance,
							scope: target.value.trim()
						});
					}
				})
			}),
			allowance.provider === "codex" ? import_jsx_runtime.jsx(Field, {
				error: errorOf("limit"),
				hint: "The limit's name, which is usually codex.",
				label: "Codex limit",
				children: (control) => import_jsx_runtime.jsx("input", {
					...control,
					autoComplete: "off",
					spellCheck: false,
					type: "text",
					value: allowance.limit,
					onChange: ({ target }) => {
						onChange({
							...allowance,
							limit: target.value.trim()
						});
					}
				})
			}) : null,
			allowance.provider === "antigravity" ? import_jsx_runtime.jsxs("div", {
				className: "flex flex-col items-start gap-1.5",
				children: [import_jsx_runtime.jsx("p", {
					className: "font-semibold text-sub",
					children: "Models"
				}), import_jsx_runtime.jsx(Choice, {
					label: "Models",
					options: [{
						value: "gemini",
						label: "Gemini"
					}, {
						value: "claude_gpt",
						label: "Claude and GPT"
					}],
					value: allowance.group,
					onChange: (group) => {
						onChange({
							...allowance,
							group
						});
					}
				})]
			}) : null
		]
	})] });
}
function StoredReadings({ answer, data: { readings, problem } }) {
	const sending = useSending();
	const remove = async (body, done) => {
		answer.accept(await ask("POST", `${PATH$2}/remove`, readingsSchema, body));
		return done;
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		problem === null ? null : import_jsx_runtime.jsx(Notice, {
			icon: "warning",
			title: "The stored readings could not be read",
			children: problem
		}),
		readings.length === 0 && problem === null ? import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "None are stored."
		}) : null,
		readings.length === 0 ? null : import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-hair rounded-xl border border-edge",
			children: readings.map((reading) => import_jsx_runtime.jsx(StoredReading, {
				reading,
				remove,
				sending
			}, `${reading.source} ${reading.scope}`))
		}),
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2",
			children: [import_jsx_runtime.jsx(AskedFirst, {
				confirm: "Remove all",
				disabled: readings.length === 0 && problem === null,
				name: "Remove all readings",
				sending,
				question: "This removes every stored reading, also those that a command saved. What the readers took by themselves stays.",
				work: () => remove({ all: true }, "Every stored reading is gone.")
			}), import_jsx_runtime.jsx(Outcome, { sending })]
		})
	] });
}
function StoredReading({ reading: { source, scope, observedAt, isStale, pools }, remove, sending }) {
	const now = useNow();
	const isConnected = useIsConnected();
	const name = pools.map(({ id }) => id).join(", ");
	const key = `remove ${source} ${scope}`;
	const work = () => remove({
		source,
		scope
	}, `The reading of ${name} is gone.`);
	return import_jsx_runtime.jsxs("li", {
		className: "flex flex-wrap items-start gap-x-4 gap-y-2 px-3.5 py-3",
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex min-w-0 flex-[1_1_18rem] flex-col gap-2",
			children: [pools.map(({ id, provider, name: own, windows }) => import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsxs("p", {
				className: "flex min-w-0 flex-wrap items-center gap-x-2 font-semibold",
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider }),
					import_jsx_runtime.jsx("span", {
						className: "min-w-0",
						children: own ?? id
					}),
					own === null ? null : import_jsx_runtime.jsx("span", {
						className: "font-mono text-xs font-normal text-dim",
						children: id
					})
				]
			}), import_jsx_runtime.jsx("ul", {
				className: "mt-0.5 text-sub",
				children: windows.map(({ window, remaining, resetAt }) => import_jsx_runtime.jsxs("li", {
					className: "first-letter:uppercase",
					children: [
						windowName(window),
						": ",
						Math.round(remaining),
						"% left",
						resetText(resetAt, now)
					]
				}, window))
			})] }, id)), import_jsx_runtime.jsxs("p", {
				className: `text-xs ${isStale ? "text-amber" : "text-dim"}`,
				children: [
					source === "manual" ? "Typed" : "Saved by a command",
					" ",
					clockTime(Date.parse(observedAt), now),
					".",
					isStale ? " It is too old to count." : null
				]
			})]
		}), source === "manual" ? import_jsx_runtime.jsx(Button, {
			"aria-label": `Remove the reading of ${name}`,
			disabled: !isConnected,
			pending: sending.outcome.kind === "busy" && sending.outcome.what === key,
			onClick: () => {
				sending.run(key, work);
			},
			children: "Remove"
		}) : import_jsx_runtime.jsx(AskedFirst, {
			confirm: "Remove it",
			name: "Remove a saved reading",
			sending,
			work,
			question: `This removes what a command saved for the subscription “${scope}” (${name}), and the readings that you typed for the same subscription.`
		})]
	});
}
function resetText(resetAt, now) {
	if (resetAt === null) return "";
	const time = Date.parse(resetAt);
	return time <= now ? ", and it has reset since" : `, resets ${clockTime(time, now)}`;
}
// client/settings/providers.tsx
function ProviderSettings() {
	const answer = useAnswer("/api/quota/readers", readerSettingsSchema, useQuota()?.revision ?? 0);
	const isDemo = useIsDemo();
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs(Part, {
		about: "Upshot can ask each provider's own program on this PC how much of your subscription is left. It reads no password or token, and it never uses the model for it.",
		title: "Read the quota",
		children: [isDemo ? import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "The demo reads no provider. Its quota is invented, so no reader can be turned on here."
		}) : null, import_jsx_runtime.jsx(Answered, {
			answer,
			title: "The provider settings",
			children: ({ readers }) => import_jsx_runtime.jsx("ul", {
				className: "divide-y divide-hair rounded-xl border border-edge",
				children: readers.map((reader) => import_jsx_runtime.jsx(ProviderReader, {
					answer,
					reader
				}, reader.provider))
			})
		})]
	}), import_jsx_runtime.jsx(ReadingSettings, {})] });
}
function ProviderReader({ reader, answer }) {
	const { provider, state, problem, scope, scopes, credits } = reader;
	const sending = useSending();
	const [picked, setPicked] = import_react.useState(null);
	const isDemo = useIsDemo();
	const name = providerName(provider);
	const chosen = picked ?? scope ?? (scopes.length === 1 ? scopes[0] : void 0) ?? "";
	const enable = (changes, done) => sending.run("change", async () => {
		answer.accept(await ask("POST", "/api/quota/enable", readerSettingsSchema, {
			provider,
			...chosen === "" ? {} : { scope: chosen },
			...changes
		}));
		return done;
	});
	const disable = () => sending.run("change", async () => {
		answer.accept(await ask("POST", "/api/quota/disable", readerSettingsSchema, { provider }));
		return `${name}'s quota is no longer read, and its last reading is gone.`;
	});
	return import_jsx_runtime.jsxs("li", {
		className: "flex flex-col gap-2 px-3.5 py-3",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-x-3 gap-y-1",
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider }),
					import_jsx_runtime.jsx("h4", {
						className: "min-w-0 flex-1 font-semibold",
						children: name
					}),
					import_jsx_runtime.jsx(Switch, {
						disabled: isDemo,
						isOn: state === "on",
						label: `Read the quota of ${name}`,
						pending: sending.isBusy,
						onChange: (on) => {
							on ? enable({}, `${name}'s quota is read from now on.`) : disable();
						}
					})
				]
			}),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap justify-between gap-x-4",
				children: [import_jsx_runtime.jsx(LastResult, { reader }), import_jsx_runtime.jsx(Outcome, { sending })]
			}),
			problem === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-amber",
				children: describeReaderProblem({
					...reader,
					problem
				})
			}),
			scopes.length > 1 && state !== "on" ? import_jsx_runtime.jsx(Field, {
				hint: "Readings of several subscriptions are stored. Choose the one that this PC is signed in to, then turn the reader on.",
				label: "Subscription",
				children: (control) => import_jsx_runtime.jsxs("select", {
					...control,
					value: chosen,
					onChange: ({ target }) => {
						setPicked(target.value);
					},
					children: [chosen === "" ? import_jsx_runtime.jsx("option", {
						value: "",
						children: "Choose one"
					}) : null, scopes.map((one) => import_jsx_runtime.jsx("option", {
						value: one,
						children: one
					}, one))]
				})
			}) : null,
			provider === "claude" && state === "on" ? import_jsx_runtime.jsx(CreditsQuestion, {
				reader,
				onAnswer: (canSpendCredits) => {
					enable({ canSpendCredits }, "Your answer is saved.");
				}
			}) : null,
			provider === "claude" || credits === null || state === "off" ? null : import_jsx_runtime.jsxs("p", {
				className: "text-sub",
				children: [
					"Credits are ",
					credits.canSpend ? "on" : "off",
					", as its settings say."
				]
			})
		]
	});
}
function LastResult({ reader: { state, scope, readAt, triedAt } }) {
	const now = useNow();
	if (state === "off") return import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "Upshot does not read it."
	});
	const read = readAt === null ? "Nothing was read yet." : `Last read ${clockTime(Date.parse(readAt), now)}.`;
	const tried = triedAt === null || triedAt === readAt ? "" : ` Last tried ${clockTime(Date.parse(triedAt), now)}.`;
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub",
		children: [
			state === "stopped" ? "It turned itself off. " : null,
			scope === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				"Subscription ",
				import_jsx_runtime.jsx("code", {
					className: "font-mono",
					children: scope
				}),
				". "
			] }),
			read,
			tried
		]
	});
}
function CreditsQuestion({ reader: { credits, scope }, onAnswer }) {
	const now = useNow();
	const isOld = credits !== null && Date.parse(credits.until) <= now;
	const isAhead = credits !== null && Date.parse(credits.at) > now;
	const counted = isOld || isAhead ? null : credits;
	const question = "Does your account spend usage credits once a limit is reached?";
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col items-start gap-2 rounded-lg border border-edge bg-bg px-3 py-2.5",
		children: [
			import_jsx_runtime.jsx("p", {
				className: "font-semibold",
				children: question
			}),
			import_jsx_runtime.jsx(Choice, {
				label: question,
				value: counted === null ? "open" : counted.canSpend ? "yes" : "no",
				options: [
					{
						value: "no",
						label: "No"
					},
					{
						value: "yes",
						label: "Yes"
					},
					...counted === null ? [{
						value: "open",
						label: "Not answered"
					}] : []
				],
				onChange: (value) => {
					if (value !== "open") onAnswer(value === "yes");
				}
			}),
			import_jsx_runtime.jsxs("p", {
				className: "text-xs text-dim",
				children: [
					"Claude Code does not tell Upshot. Your answer counts for 30 days, and only for the subscription ",
					import_jsx_runtime.jsx("code", {
						className: "font-mono",
						children: scope ?? "default"
					}),
					".",
					" ",
					counted === null ? null : `You answered ${clockTime(Date.parse(counted.at), now)}, and it counts until ${clockTime(Date.parse(counted.until), now)}.`,
					isOld ? "Your last answer is too old to count. " : null,
					isAhead ? "Your last answer has a time that this PC's clock has not reached, so it does not count. " : null,
					counted === null ? "Until you answer, a used-up limit holds work, because what it would cost is not known." : null
				]
			})
		]
	});
}
// client/settings/routing-form.ts
function formOf({ strategy, pin, allow, prefer, allowMetered, maxCost, override }) {
	return {
		strategy,
		pin: ruleText(pin),
		allow: rulesText(allow),
		prefer: rulesText(prefer),
		allowMetered,
		maxCost: maxCost === null ? "" : String(maxCost.amount),
		currency: maxCost?.currency ?? "USD",
		timedStrategy: override?.strategy ?? null,
		timedPin: ruleText(override?.pin ?? null),
		timedAllow: rulesText(override?.allow ?? null),
		timedPrefer: rulesText(override?.prefer ?? null),
		expiresAt: override?.expiresAt ?? ""
	};
}
function valuesOf(form) {
	try {
		const timed = {
			strategy: form.timedStrategy,
			pin: readField("timedPin", form.timedPin, readRule),
			allow: readField("timedAllow", form.timedAllow, readRules),
			prefer: readField("timedPrefer", form.timedPrefer, readRules),
			expiresAt: form.expiresAt.trim() === "" ? null : form.expiresAt.trim()
		};
		const amount = form.maxCost.trim();
		return { values: {
			strategy: form.strategy,
			pin: readField("pin", form.pin, readRule),
			allow: readField("allow", form.allow, readRules),
			prefer: readField("prefer", form.prefer, readRules),
			allowMetered: form.allowMetered,
			maxCost: amount === "" ? null : {
				amount: Number.isFinite(Number(amount)) ? Number(amount) : amount,
				currency: form.currency.trim().toUpperCase()
			},
			override: Object.values(timed).every((value) => value === null) ? null : timed
		} };
	} catch (error) {
		if (error instanceof BadField) return {
			field: error.field,
			problem: "This starts like JSON, and is not valid JSON."
		};
		throw error;
	}
}
var BadField = class extends Error {
	field;
	constructor(field) {
		super();
		this.field = field;
	}
};
function readField(field, text, read) {
	try {
		return text.trim() === "" ? null : read(text.trim());
	} catch {
		throw new BadField(field);
	}
}
function readRule(text) {
	if (/^[[{"]/.test(text)) return json().parse(JSON.parse(text));
	return Object.fromEntries(text.split(",").map((pair) => pair.trim()).filter((pair) => pair !== "").map((pair) => {
		const [name = "", ...value] = pair.split("=");
		return [name.trim(), value.join("=").trim()];
	}));
}
function readRules(text) {
	if (/^[["]/.test(text)) return json().parse(JSON.parse(text));
	return text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "").map(readRule);
}
var pairsSchema = record(string(), string());
function ruleText(value) {
	if (value === null) return "";
	const pairs = pairsSchema.safeParse(value).data;
	const text = pairs === void 0 ? "" : Object.entries(pairs).map(([name, one]) => `${name}=${one}`).join(", ");
	return text !== "" && isSame(text, readRule, value) ? text : JSON.stringify(value);
}
function rulesText(value) {
	if (value === null) return "";
	const text = Array.isArray(value) ? value.map(ruleText).join("\n") : "";
	return text !== "" && isSame(text, readRules, value) ? text : JSON.stringify(value);
}
function isSame(text, read, value) {
	try {
		return JSON.stringify(read(text)) === JSON.stringify(value);
	} catch {
		return false;
	}
}
// client/settings/routing.tsx
var PATH$1 = "/api/settings/routing";
var UNSET = "unset";
var STRATEGIES = [
	"balanced",
	"quality",
	"conserve",
	"utilize",
	"manual"
].map((name) => ({
	value: name,
	label: name
}));
var HOUR = 36e5;
function RoutingSettings() {
	const answer = useAnswer(PATH$1, routingAnswerSchema, useSettingsVersion());
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Answered, {
		answer,
		title: "Your routing preferences",
		children: (data) => import_jsx_runtime.jsx(RoutingFields, {
			answer,
			data
		})
	}), import_jsx_runtime.jsx(ProjectFiles, {})] });
}
function RoutingFields({ answer, data }) {
	const [problem, setProblem] = import_react.useState(null);
	const isConnected = useIsConnected();
	const draft = useDraft(answer, data, ({ values }) => formOf(values), (form, revision) => {
		const read = valuesOf(form);
		if ("problem" in read) throw new Error("The form was read before it was sent.");
		return ask("PUT", PATH$1, routingAnswerSchema, {
			values: read.values,
			revision
		});
	});
	const { form, sending } = draft;
	const edit = (changes) => {
		setProblem(null);
		draft.edit(changes);
	};
	const whenReadable = (go) => () => {
		const read = valuesOf(form);
		if ("problem" in read) setProblem(read);
		else go();
	};
	const check = () => {
		const read = valuesOf(form);
		if ("values" in read) sending.run("check", async () => {
			await ask("POST", `${PATH$1}/check`, object({}), { values: read.values });
			return "These rules are valid. They are not saved yet.";
		});
	};
	const clear = async () => {
		answer.accept(await ask("POST", `${PATH$1}/clear`, routingAnswerSchema, { revision: data.revision }));
		draft.forget();
		return "Your preferences are gone. The defaults and each project's own rules count now.";
	};
	const errorOf = (field) => problem?.field === field ? problem.problem : null;
	const rule = (field, label, hint, isList) => import_jsx_runtime.jsx(Field, {
		error: errorOf(field),
		hint,
		label,
		children: (control) => {
			const props = {
				...control,
				className: `${control.className} font-mono text-xs`,
				value: form[field],
				spellCheck: false,
				autoComplete: "off"
			};
			return isList ? import_jsx_runtime.jsx("textarea", {
				...props,
				rows: 3,
				onChange: ({ target }) => {
					edit({ [field]: target.value });
				}
			}) : import_jsx_runtime.jsx("input", {
				...props,
				type: "text",
				onChange: ({ target }) => {
					edit({ [field]: target.value });
				}
			});
		}
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		data.problem === null ? null : import_jsx_runtime.jsx(Notice, {
			icon: "warning",
			title: "Routing does not use your preferences now",
			children: data.problem
		}),
		import_jsx_runtime.jsxs(Part, {
			about: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				"These are in ",
				import_jsx_runtime.jsx("code", {
					className: "font-mono",
					children: "~/.upshot-routing/preferences.json"
				}),
				" and count in every project. A rule names a route by its fields, such as ",
				import_jsx_runtime.jsx("code", {
					className: "font-mono",
					children: "modelProvider=openai, host=codex"
				}),
				"."
			] }),
			title: "Your preferences",
			children: [
				import_jsx_runtime.jsx(Strategy, {
					label: "Strategy",
					value: form.strategy,
					onChange: (strategy) => {
						edit({ strategy });
					}
				}),
				rule("pin", "Must match", "Only routes that match this one rule are used.", false),
				rule("allow", "Allowed", "Only routes that match one of these are used. Write one rule on each line.", true),
				rule("prefer", "Preferred", "These are tried first, from top to bottom. Write one rule on each line.", true)
			]
		}),
		import_jsx_runtime.jsxs(Part, {
			title: "Use that costs money",
			children: [import_jsx_runtime.jsx(Line, {
				about: "Whether a route may be used when a subscription does not include it.",
				name: "Paid use",
				children: import_jsx_runtime.jsx(Choice, {
					label: "Paid use",
					options: [
						{
							value: UNSET,
							label: "Not set"
						},
						{
							value: "yes",
							label: "Allow"
						},
						{
							value: "no",
							label: "Block"
						}
					],
					value: form.allowMetered === null ? UNSET : form.allowMetered ? "yes" : "no",
					onChange: (chosen) => {
						edit({ allowMetered: chosen === UNSET ? null : chosen === "yes" });
					}
				})
			}), import_jsx_runtime.jsxs("div", {
				className: "grid gap-3 min-[480px]:grid-cols-[minmax(0,1fr)_9rem]",
				children: [import_jsx_runtime.jsx(Field, {
					hint: "Leave it empty for no limit.",
					label: "Highest cost of a task",
					children: (control) => import_jsx_runtime.jsx("input", {
						...control,
						inputMode: "decimal",
						type: "text",
						value: form.maxCost,
						onChange: ({ target }) => {
							edit({ maxCost: target.value });
						}
					})
				}), import_jsx_runtime.jsx(Field, {
					hint: "Three letters",
					label: "Currency",
					children: (control) => import_jsx_runtime.jsx("input", {
						...control,
						maxLength: 3,
						type: "text",
						value: form.currency,
						onChange: ({ target }) => {
							edit({ currency: target.value });
						}
					})
				})]
			})]
		}),
		import_jsx_runtime.jsxs(Part, {
			about: "These go before your other rules until a moment that you choose. Then they count for nothing.",
			title: "Timed rules",
			children: [
				import_jsx_runtime.jsx(Strategy, {
					label: "Timed strategy",
					value: form.timedStrategy,
					onChange: (timedStrategy) => {
						edit({ timedStrategy });
					}
				}),
				rule("timedPin", "Timed: must match", "One rule.", false),
				rule("timedAllow", "Timed: allowed", "One rule on each line.", true),
				rule("timedPrefer", "Timed: preferred", "One rule on each line.", true),
				import_jsx_runtime.jsx(Until, {
					text: form.expiresAt,
					onChange: (expiresAt) => {
						edit({ expiresAt });
					}
				})
			]
		}),
		import_jsx_runtime.jsxs(SaveBar, {
			draft: {
				...draft,
				save: whenReadable(draft.save),
				applyMine: whenReadable(draft.applyMine)
			},
			children: [import_jsx_runtime.jsx(Button, {
				disabled: !isConnected,
				pending: sending.outcome.kind === "busy" && sending.outcome.what === "check",
				onClick: whenReadable(check),
				children: "Check"
			}), import_jsx_runtime.jsx(AskedFirst, {
				confirm: "Clear them",
				disabled: !data.exists,
				name: "Clear my preferences",
				sending,
				work: clear,
				question: "This deletes your own preferences file, and with it every rule on this page. Routing then uses its defaults and each project's own rules."
			})]
		})
	] });
}
function Strategy({ label, value, onChange }) {
	const known = value === null || STRATEGIES.some((one) => one.value === value) ? STRATEGIES : [...STRATEGIES, {
		value,
		label: value
	}];
	return import_jsx_runtime.jsx(Line, {
		name: label,
		children: import_jsx_runtime.jsx(Choice, {
			label,
			options: [{
				value: UNSET,
				label: "Not set"
			}, ...known],
			value: value ?? UNSET,
			onChange: (chosen) => {
				onChange(chosen === UNSET ? null : chosen);
			}
		})
	});
}
function Until({ text, onChange }) {
	const now = useNow();
	const time = Date.parse(text);
	const said = Number.isNaN(time) ? null : time <= now ? `This ended ${clockTime(time, now)}.` : `They end ${clockTime(time, now)}, in ${longDuration(time - now)}.`;
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-2",
		children: [import_jsx_runtime.jsx(Field, {
			hint: said ?? "A time with its zone, such as 2026-12-19T18:00Z.",
			label: "They count until",
			children: (control) => import_jsx_runtime.jsx("input", {
				...control,
				className: `${control.className} font-mono text-xs`,
				type: "text",
				value: text,
				onChange: ({ target }) => {
					onChange(target.value);
				}
			})
		}), import_jsx_runtime.jsxs("div", {
			"aria-label": "Set how long",
			className: "flex flex-wrap gap-2",
			role: "group",
			children: [[
				["1 hour", 1],
				["6 hours", 6],
				["1 day", 24],
				["7 days", 168]
			].map(([name, hours]) => import_jsx_runtime.jsx(Button, {
				onClick: () => {
					onChange(new Date(now + hours * HOUR).toISOString().replace(/\.\d+Z$/, "Z"));
				},
				children: name
			}, name)), import_jsx_runtime.jsx(Button, {
				tone: "quiet",
				onClick: () => {
					onChange("");
				},
				children: "No time"
			})]
		})]
	});
}
function ProjectFiles() {
	const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
	return import_jsx_runtime.jsx(Part, {
		about: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			"A project's rules are in its ",
			import_jsx_runtime.jsx("code", {
				className: "font-mono",
				children: ".upshot-routing.json"
			}),
			", which everyone in the project shares. They can only be read here. Change them with a pull request."
		] }),
		title: "Each project's rules",
		children: import_jsx_runtime.jsx(Answered, {
			answer,
			title: "The projects' rules",
			children: ({ policy: { projects } }) => projects.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "No project is registered."
			}) : import_jsx_runtime.jsx("ul", {
				className: "divide-y divide-hair rounded-xl border border-edge",
				children: projects.map(({ id, name, layer, problem }) => import_jsx_runtime.jsxs("li", {
					className: "flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2.5",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "min-w-0 flex-1 font-semibold",
							children: name
						}),
						import_jsx_runtime.jsx("span", {
							className: problem === null ? "text-sub" : "text-amber",
							children: problem ?? (layer === null ? "No rules of its own" : `Strategy ${layer.strategy ?? "not set"}`)
						}),
						import_jsx_runtime.jsx(Link, {
							className: "inline-flex min-h-8 items-center font-semibold text-mint",
							to: linkTo("/insights", { project: id }),
							children: "See what counts"
						})
					]
				}, id))
			})
		})
	});
}
// client/settings/startup-words.ts
var UNAVAILABLE = {
	unsupported: "Upshot starts the dashboard at login on Windows only. On this PC you start it yourself.",
	"other-home": "This server uses another home folder than your login, so it cannot start at login."
};
var LOGIN = {
	blocked: "It was turned off in Windows, under Settings, Apps, Startup. Turn it on there, or with the switch here.",
	broken: "It is turned on, and a part that it needs is gone."
};
var PROBLEMS = {
	"python-missing": "The Python that starts it was removed or moved.",
	"node-missing": "The Node.js that runs it was removed or moved.",
	"files-missing": "Its installed files were removed."
};
var ENDS = {
	crashed: "Every installed build kept crashing.",
	damaged: "The installed copy is damaged.",
	"other-server": "Another server of yours kept running.",
	"data-newer": "Its data was written by a newer version of Upshot.",
	"data-unreadable": "Its data file cannot be read.",
	"data-unsafe": "Its data file is not a private file of its own.",
	unknown: "The reason comes from another version of Upshot, so this page does not know it."
};
// client/settings/startup.tsx
var PATH = "/api/startup";
function StartupSettings() {
	const answer = useAnswer(PATH, startupSchema, 0);
	const sending = useSending();
	const change = (login) => {
		sending.run("change", async () => {
			answer.accept(await ask("PUT", PATH, startupSchema, { login }));
			return login === "on" ? "The dashboard starts at your next login." : "The dashboard does not start at login any more. This server goes on until it stops.";
		});
	};
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "The startup settings",
		children: (startup) => import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Part, {
			sending,
			title: "Start at login",
			children: startup.unavailable === null ? import_jsx_runtime.jsx(LoginSwitch, {
				change,
				pending: sending.isBusy,
				startup
			}) : import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: UNAVAILABLE[startup.unavailable]
			})
		}), import_jsx_runtime.jsx(Status, { startup })] })
	});
}
function LoginSwitch({ startup: { login, problem }, change, pending }) {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx(Line, {
			about: "The server starts when you log in to this PC, without a window, and starts again after a crash.",
			name: "Start the dashboard at login",
			children: import_jsx_runtime.jsx(Switch, {
				isOn: login === "on" || login === "broken",
				label: "Start the dashboard at login",
				pending,
				onChange: (on) => {
					change(on ? "on" : "off");
				}
			})
		}),
		login === "on" || login === "off" ? null : import_jsx_runtime.jsxs(Notice, {
			icon: "warning",
			title: login === "blocked" ? "Windows does not start it" : "It cannot start",
			children: [
				LOGIN[login],
				" ",
				problem === null ? null : PROBLEMS[problem]
			]
		}),
		login === "broken" ? import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
			pending,
			onClick: () => {
				change("on");
			},
			children: "Repair it"
		}) }) : null
	] });
}
function Status({ startup: { installed, restarts, lastCrash, failedBuilds, ended } }) {
	const now = useNow();
	const at = (time) => clockTime(Date.parse(time), now);
	return import_jsx_runtime.jsx(Part, {
		title: "Status",
		children: import_jsx_runtime.jsxs("dl", {
			className: "grid gap-x-4 gap-y-2.5 min-[480px]:grid-cols-[9rem_minmax(0,1fr)]",
			children: [
				import_jsx_runtime.jsx(Row, {
					name: "Starts at login",
					children: installed === null ? "Nothing is installed for it." : describeBuild({
						...installed,
						ready: true
					})
				}),
				import_jsx_runtime.jsx(Row, {
					name: "This server",
					children: restarts ? "It starts again after a crash." : "It was started by hand, so it does not start again after a crash."
				}),
				import_jsx_runtime.jsx(Row, {
					name: "Last crash",
					children: lastCrash === null ? "None is known." : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						at(lastCrash.at),
						", build ",
						lastCrash.build,
						", ",
						import_jsx_runtime.jsx("code", {
							className: "font-mono",
							children: lastCrash.reason
						})
					] })
				}),
				failedBuilds.length === 0 ? null : import_jsx_runtime.jsx(Row, {
					name: "Not started again",
					children: `These builds kept crashing: ${failedBuilds.join(", ")}.`
				}),
				ended === null ? null : import_jsx_runtime.jsx(Row, {
					name: "Gave up",
					children: `${at(ended.at)}. ${ENDS[ended.reason]}`
				})
			]
		})
	});
}
function Row({ name, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "contents max-[479px]:block",
		children: [import_jsx_runtime.jsx("dt", {
			className: "text-sub",
			children: name
		}), import_jsx_runtime.jsx("dd", {
			className: "min-w-0",
			children
		})]
	});
}
// client/settings/index.tsx
var SECTIONS = [
	{
		id: "general",
		name: "General",
		lead: "How the dashboard shows things, on every screen and in each of your browsers.",
		Content: GeneralSettings
	},
	{
		id: "routing",
		name: "Routing",
		lead: "Which models do your tasks. Agents read these rules before each task.",
		Content: RoutingSettings
	},
	{
		id: "learning",
		name: "Learning",
		lead: "Upshot can record how tasks went on this PC, and compare models by it.",
		Content: LearningSettings
	},
	{
		id: "providers",
		name: "Providers",
		lead: "Where the quota on your dashboard comes from.",
		Content: ProviderSettings
	},
	{
		id: "startup",
		name: "Startup",
		lead: "How the dashboard's server starts on this PC.",
		Content: StartupSettings
	},
	{
		id: "devices",
		name: "Devices",
		lead: "Paired phones and tablets can read plans, comment and answer questions over your private network. They can’t change settings, start work or approve a merge.",
		Content: DevicesSettings
	}
];
function SettingsScreen() {
	const { section } = useParameters();
	const open = SECTIONS.find(({ id }) => id === section)?.id ?? "general";
	return import_jsx_runtime.jsx(Screen, {
		title: "Settings",
		children: import_jsx_runtime.jsxs("div", {
			className: "grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 min-[1041px]:grid-cols-[12.5rem_minmax(0,1fr)]",
			children: [import_jsx_runtime.jsxs("nav", {
				"aria-label": "Settings",
				className: "flex flex-wrap gap-0.5 rounded-xl border border-edge bg-surface px-2 py-3 min-[1041px]:flex-col",
				children: [import_jsx_runtime.jsx("p", {
					className: "label w-full px-2 pt-1 pb-1.5",
					children: "Settings"
				}), SECTIONS.map(({ id, name }) => import_jsx_runtime.jsx(Link, {
					"aria-current": id === open ? "page" : void 0,
					to: linkTo("/settings", { section: id }),
					className: "inline-flex min-h-8 items-center rounded-[0.4375rem] px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=page]:bg-mint/10 aria-[current=page]:font-semibold aria-[current=page]:text-mint phone:min-h-11",
					children: name
				}, id))]
			}), SECTIONS.map(({ id, name, lead, Content }) => import_jsx_runtime.jsxs("section", {
				"aria-labelledby": `settings-${id}`,
				className: id === open ? "flex min-w-0 flex-col gap-4.5 rounded-xl border border-edge bg-surface px-6 pt-5.5 pb-6.5 phone:px-4" : "hidden",
				children: [import_jsx_runtime.jsxs("header", { children: [import_jsx_runtime.jsx("h2", {
					className: "text-[1.1875rem] font-bold tracking-tight",
					id: `settings-${id}`,
					children: name
				}), import_jsx_runtime.jsx("p", {
					className: "mt-1 max-w-160 text-[0.84375rem] text-sub",
					children: lead
				})] }), import_jsx_runtime.jsx(Content, {})]
			}, id))]
		})
	});
}
export { BoardScreen as a, GraphScreen as i, PlansScreen as n, PlanScreen as o, ListScreen as r, InsightsScreen as s, SettingsScreen as t };
