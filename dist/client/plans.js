import { n as __toESM } from "./rolldown-runtime.js";
import { h as object, i as useHookstate, n as require_jsx_runtime, r as hookstate, s as array, u as int, w as uuid, y as string } from "./vendor.js";
import { A as areaMark, At as Sheet, B as dependencyArea, Br as modelName, Bt as Button, C as outcomes, Cn as useProject, Ct as EmptyState, D as Screen, E as insightsSchema, En as useQuota, Et as Notice, Fi as paragraphKey, Fn as CLOSED_BY_PERSON, Ft as StageMark, Gt as isVerifiedChild, H as narrowInbox, Hr as spanOf, Ht as buttonClass, Ii as plainText, Jr as waitingOn, Jt as useReceiverPlans, K as unplacedThings, Kt as useSliceSubagents, Li as planDocumentSchema, Lr as isRunning, Lt as providerName, M as entriesOf, Mn as ConnectionProblem, Mt as Meter, N as useProjectArea, Ni as findVersion, Nn as ask, Nt as ProviderMark, O as OpenOnPC, Ot as Popover, P as useProjectLink, Pi as isSameSource, Pt as ReplyMark, Rn as hasNoResult, Rt as stageName, S as checkView, St as Tabs, Tn as useProjects, Tt as Loading, U as narrowProject, Ur as timeOf, Ut as iconButtonClass, Vr as providerOf, Vt as IconButton, W as runningWords, Wt as Icon, X as useFirstView, Xt as receiverPlanRows, Y as projectIn, _t as clockTime, an as useAnswer, b as CHECKS_PATH, bi as bindingWindow, bn as useOverview, bt as Choice, ct as usePath, dn as useGeneral, dr as taskMachineLabel, hn as useIsConnected, j as areaName, k as ProjectFilter, kn as useSettingsVersion, ln as useDataTime, lt as useSheet, mn as useInbox, n as post, ot as useIsPhone, pt as Answered, r as sendWords, rt as linkTo, sn as useActivityNow, st as useParameters, vn as useNow, vr as currentStage, vt as longDuration, wr as runningNow, wt as ErrorState, x as checkSummaries, xt as Tab, y as needsYou, yt as shortDuration, zi as PAGE, zt as Field } from "./base.js";
import { r as require_react } from "./react-dom.js";
import { a as useSearchParams, d as useNavigationType, f as Action, l as useLocation, n as Link, u as useNavigate } from "./router.js";
// client/checks/summaries.tsx
var import_react = __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var Summaries = import_react.createContext(new Map());
var key = (project, ref) => project + "/" + ref;
function CheckSummaryProvider({ children, enabled }) {
	const connected = useIsConnected();
	const active = enabled && connected;
	const [rows, show] = import_react.useState(empty);
	import_react.useEffect(() => {
		if (!active) return;
		const stop = new AbortController();
		let timer;
		async function refresh() {
			const answer = await ask("GET", CHECKS_PATH, checkSummaries, void 0, stop.signal, "optional").catch(() => []);
			if (stop.signal.aborted) return;
			show(new Map(answer.map((row) => [key(row.project, row.ref), row])));
			timer = setTimeout(() => {
				refresh();
			}, 1e4);
		}
		refresh();
		return () => {
			stop.abort();
			clearTimeout(timer);
			show(empty);
		};
	}, [active]);
	return import_jsx_runtime.jsx(Summaries, {
		value: active ? rows : empty,
		children
	});
}
var empty = new Map();
function useCheckRefs(project) {
	return new Set([...import_react.useContext(Summaries).values()].flatMap((row) => row.project === project ? [row.ref] : []));
}
function useCheckSummaries() {
	return import_react.useContext(Summaries);
}
function CheckStatus({ project, slice }) {
	const reading = import_react.useContext(Summaries).get(key(project, slice));
	if (!reading) return null;
	const { outcomes, incomplete, stale, source } = reading;
	const { failed = 0, pending = 0, passed = 0, cancelled = 0, skipped = 0, unknown = 0 } = outcomes ?? {};
	const tone = stale ? "text-sub" : failed ? "text-rose" : pending ? "text-sky" : passed && !incomplete && !cancelled && !unknown ? "text-mint" : "text-sub";
	const counts = Object.entries({
		failed,
		pending,
		passed,
		cancelled,
		skipped,
		unknown
	}).flatMap(([outcome, count]) => count > 0 ? [String(count) + " " + outcome] : []);
	const label = [
		"CI",
		counts.length ? counts.join(" · ") : outcomes === null ? "unavailable" : incomplete ? "unknown" : "no checks",
		stale ? "stale" : null,
		incomplete ? "partial" : null,
		source === "source" ? "source read" : null
	].filter((part) => part !== null).join(" · ");
	return import_jsx_runtime.jsx("span", {
		className: `inline-flex max-w-full rounded border border-current/30 px-1 text-xs font-semibold wrap-anywhere ${tone}`,
		children: label
	});
}
// client/checks/index.tsx
function SliceChecks({ project, slice, children }) {
	return useIsConnected() ? import_jsx_runtime.jsx(Reading, {
		project,
		slice,
		children
	}, project + ":" + slice) : null;
}
function Reading({ project, slice, children }) {
	const [view, show] = import_react.useState(null);
	const now = useNow();
	import_react.useEffect(() => {
		const stop = new AbortController();
		let timer;
		async function refresh() {
			const next = await ask("POST", CHECKS_PATH, checkView, {
				project,
				ref: slice
			}, stop.signal, "optional").catch(() => null);
			if (stop.signal.aborted) return;
			show(next);
			timer = setTimeout(() => {
				refresh();
			}, 15e3);
		}
		refresh();
		return () => {
			stop.abort();
			clearTimeout(timer);
		};
	}, [project, slice]);
	if (!view) return children;
	const { result, repository, number } = view;
	const base = "https://github.com/" + repository;
	const pr = base + "/pull/" + String(number);
	const link = "text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center";
	return import_jsx_runtime.jsxs("section", {
		className: "min-w-0 space-y-1 border-t border-hair pt-2 wrap-anywhere",
		"aria-label": "GitHub checks",
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [import_jsx_runtime.jsx("h3", {
				className: "label",
				children: "Checks"
			}), import_jsx_runtime.jsxs("a", {
				href: pr,
				className: link,
				target: "_blank",
				rel: "noopener noreferrer",
				children: [
					repository,
					" #",
					number
				]
			})]
		}), !result ? import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "Checks unavailable"
		}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("p", {
			className: "text-xs text-sub",
			children: [
				view.stale ? "Stale · " : "",
				result.incomplete ? "Incomplete · " : "",
				view.source === "source" ? "Source read" : "Read",
				" ",
				clockTime(result.readAt, now),
				" · ",
				import_jsx_runtime.jsx("code", { children: result.head.slice(0, 7) })
			]
		}), !result.jobs.length ? import_jsx_runtime.jsx("p", { children: result.incomplete ? "Check list incomplete" : "No checks reported" }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", { children: outcomes.flatMap((state) => {
			const count = result.jobs.filter((job) => job.outcome === state).length;
			return count ? [String(count) + " " + state] : [];
		}).join(" · ") }), import_jsx_runtime.jsxs("details", { children: [import_jsx_runtime.jsx("summary", {
			className: "py-1 phone:min-h-11",
			children: "All checks"
		}), import_jsx_runtime.jsx("ul", {
			className: "space-y-1",
			children: result.jobs.map((job) => import_jsx_runtime.jsxs("li", { children: [
				import_jsx_runtime.jsx("a", {
					className: link,
					target: "_blank",
					rel: "noopener noreferrer",
					href: job.kind === "check" ? base + "/runs/" + String(job.id) : pr + "/checks",
					children: job.name
				}),
				" · ",
				import_jsx_runtime.jsx("span", {
					className: job.outcome === "failed" ? "text-rose" : "text-sub",
					children: job.outcome
				}),
				job.at === null ? "" : " · " + clockTime(job.at, now),
				job.duration === null ? "" : " · " + shortDuration(job.duration)
			] }, job.kind + String(job.id)))
		})] })] })] })]
	});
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
function passes(slice, filter, knowsReadiness) {
	return filter === null || (filter === "blocked" ? knowsReadiness && sliceStatus(slice) === "blocked" : slice.state === filter);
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
function filterSlices(plans, { plan, showsMerged, status: wanted, query, knowsReadiness = true }) {
	const inPlan = slicesOf(plans, plan);
	const found = inPlan.filter((slice) => showsMerged || slice.state !== "merged").filter(searchOf(plans, query));
	const status = !showsMerged && wanted === "merged" ? null : wanted;
	const counts = FILTERS.map((key) => ({
		key,
		count: found.filter((slice) => passes(slice, key, knowsReadiness)).length
	}));
	return {
		slices: found.filter((slice) => passes(slice, status, knowsReadiness)),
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
function boardLanes(plans, { plan, query, status = null, knowsReadiness = true }) {
	const inPlan = slicesOf(plans, plan);
	const found = inPlan.filter(searchOf(plans, query)).filter((slice) => passes(slice, status, knowsReadiness));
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
		].filter(({ slices }) => status === null || slices.length > 0),
		merged: lane("merged"),
		mergedCount: inPlan.filter(({ state }) => state === "merged").length
	};
}
// client/plans/marks.tsx
var STATUSES = {
	"in progress": {
		name: "In progress",
		stage: "implementation"
	},
	ready: {
		name: "Ready",
		stage: "not-started"
	},
	blocked: {
		name: "Blocked",
		stage: "waiting"
	},
	proposed: {
		name: "Proposed",
		stage: "not-started"
	},
	merged: {
		name: "Merged",
		stage: "merged"
	},
	"not kept": {
		name: "Not kept",
		stage: "not-started"
	},
	superseded: {
		name: "Superseded",
		stage: "not-started"
	}
};
function StatusTag({ slice, project, knowsReadiness = !PAGE.isReceiver }) {
	const report = project.sharing?.waits.find((wait) => wait.sliceRef === slice.ref);
	if (PAGE.isReceiver && report && slice.state === "in progress") return import_jsx_runtime.jsx(StatusMark, {
		stage: "waiting",
		name: report.state === "ci" ? "Waiting for CI" : report.state === "approval" ? "Waiting for approval" : "Waiting for a dependency"
	});
	if (!knowsReadiness) return import_jsx_runtime.jsx(StatusMark, {
		stage: slice.state === "merged" ? "merged" : "unknown",
		name: slice.state.charAt(0).toUpperCase() + slice.state.slice(1)
	});
	return import_jsx_runtime.jsx(LocalStatusTag, {
		slice,
		project
	});
}
function LocalStatusTag({ slice, project }) {
	const wait = waitingOn(useInbox()?.data ?? null, project.id, slice);
	const status = sliceStatus(slice);
	const current = currentStage(project, slice).stage;
	const phase = current === "closed" || current === "not-started" || current === "unknown" ? null : current;
	const stage = wait ? "waiting" : phase ?? STATUSES[status].stage;
	const name = wait?.label ?? (phase === null ? STATUSES[status].name : stageName(phase));
	return import_jsx_runtime.jsx(StatusMark, {
		stage,
		name
	});
}
function StatusMark({ stage, name }) {
	return import_jsx_runtime.jsxs("span", {
		"data-plan-status": stage,
		className: "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-sub phone:text-compact",
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "inline-flex",
			children: import_jsx_runtime.jsx(StageMark, { stage })
		}), import_jsx_runtime.jsx("span", { children: name })]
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
function Pips({ slices, project }) {
	const inbox = useInbox()?.data ?? null;
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "flex flex-none flex-wrap gap-0.75 empty:hidden",
		children: slices.map((slice) => {
			const wait = waitingOn(inbox, project.id, slice);
			const stage = currentStage(project, slice).stage;
			const fill = stage === "closed" || stage === "not-started" ? PIPS[sliceStatus(slice)] : {
				waiting: "hatched border border-amber",
				queued: "border border-dashed border-sub",
				unknown: "border border-dim",
				failed: "bg-rose",
				implementation: "bg-mint",
				planning: "bg-sky",
				review: "bg-violet",
				merged: "bg-merged"
			}[stage];
			return import_jsx_runtime.jsx("i", {
				className: `size-2 rounded-xs ${wait ? "hatched border border-amber" : fill}`,
				title: wait?.label
			}, slice.ref);
		})
	});
}
function Tag$1({ tone = "border-edge text-sub", children, compact = false }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-flex shrink-0 items-center rounded-full border font-semibold ${compact ? "px-1 py-0.5 text-2xs" : "px-2 py-0.5 text-xs"} ${tone}`,
		children
	});
}
function plural(count, one, many = `${one}s`) {
	return `${String(count)} ${count === 1 ? one : many}`;
}
// client/plans/evidence.tsx
function SliceBadges({ project, slice }) {
	const children = useSliceSubagents(project, slice);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(CheckStatus, {
		project: project.id,
		slice
	}), !children?.verified ? null : import_jsx_runtime.jsx("span", {
		title: `${children.complete ? "" : "At least "}${String(children.verified)} verified running subagents`,
		children: import_jsx_runtime.jsx(Tag$1, {
			compact: true,
			children: `${String(children.verified)}${children.complete ? "" : "+"} sub`
		})
	})] });
}
function EvidenceDetails({ project, slice }) {
	const children = useSliceSubagents(project, slice);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(SliceChecks, {
		project: project.id,
		slice,
		children: import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "Checks unavailable"
		})
	}), children === null ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "Subagent count unavailable"
	}) : import_jsx_runtime.jsxs("p", { children: [
		children.complete ? null : "At least ",
		import_jsx_runtime.jsx("b", { children: children.verified }),
		" verified running ",
		children.verified === 1 ? "subagent" : "subagents"
	] })] });
}
function gitHubLink(address) {
	if (address === null || !URL.canParse(address)) return null;
	const { origin, username, password, href } = new URL(address);
	return origin === "https://github.com" && username === "" && password === "" ? href : null;
}
// client/plans/place.tsx
var SHEET = "slice";
function useLinkHere() {
	const path = usePath() ?? "/list";
	const here = useParameters();
	const linkTo = useProjectLink();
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
function SliceLinks({ shown, owner, children, standalone = false }) {
	const isPhone = useIsPhone();
	const { project, area, of: chosenOwner, slice: chosenSlice } = useParameters();
	const linkHere = useLinkHere();
	const { isOpen, link, state } = useSheet(SHEET);
	const linkOf = (slice) => {
		if (standalone) return { to: linkHere({
			slice,
			plan: slice.split("/")[0] ?? null
		}) };
		const of = owner !== void 0 && project === null ? owner : null;
		if (!isPhone) {
			const crossing = area !== null && new URL(linkHere({ slice }), location.origin).searchParams.get("area") !== area;
			return {
				to: linkHere(of === null ? crossing ? {
					slice,
					plan: null,
					worktree: null
				} : { slice } : {
					slice,
					of
				}),
				replace: !crossing && (owner === void 0 || slice === chosenSlice && (of === null || of === chosenOwner))
			};
		}
		const to = new URL(link, location.origin);
		to.searchParams.set("slice", slice);
		if (of !== null) to.searchParams.set("of", of);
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
function useSelectedSlice() {
	return import_react.use(SlicesContext).shown;
}
function SliceLink({ slice, ...rest }) {
	const { shown, linkOf } = import_react.use(SlicesContext);
	return import_jsx_runtime.jsx(Link, {
		"data-slice": slice,
		...rest,
		...linkOf(slice),
		preventScrollReset: true,
		"aria-current": slice === shown ? "true" : void 0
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
// client/plans/presentation.ts
function receiverPresentation(row) {
	if (row.status !== "available" || row.project.state !== "available") return null;
	return {
		project: {
			...row.project,
			...receiverPlanRows(row)
		},
		hasPlanDetails: row.detail !== null,
		knowsReadiness: row.detail !== null,
		detailLoading: row.detailLoading,
		...row.detail === null ? {} : { excerpts: row.detail }
	};
}
// client/plans/outline.tsx
function PlanOutline(view) {
	const { project, plan, hasPlanDetails } = view;
	const planLink = useProjectLink();
	return import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [hasPlanDetails ? null : import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "Plan text and comments are available on the source PC."
		}), planProgress(project).filter((row) => plan === null || row.name === plan).map(({ name, title, merged, total }) => import_jsx_runtime.jsxs("section", {
			className: "rounded-lg border border-edge bg-surface",
			children: [import_jsx_runtime.jsxs("header", {
				className: "flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3 py-2",
				children: [
					import_jsx_runtime.jsx("h2", {
						className: "min-w-0 flex-1 font-semibold wrap-anywhere",
						children: project.projects?.length ? import_jsx_runtime.jsx(Link, {
							className: "underline-offset-2 hover:underline",
							to: planLink("/plan", {
								project: project.id,
								plan: name
							}),
							children: title
						}) : title
					}),
					import_jsx_runtime.jsxs("span", {
						className: "text-sub",
						children: [
							merged,
							" of ",
							total,
							" merged"
						]
					}),
					import_jsx_runtime.jsx(ProgressBar, {
						done: merged,
						total
					})
				]
			}), import_jsx_runtime.jsx("ol", {
				className: "divide-y divide-hair",
				children: slicesOf(project, name).map((slice) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(SliceLink, {
					className: "flex min-h-11 items-start gap-3 px-3 py-2 wrap-anywhere -outline-offset-2 hover:bg-hover aria-[current=true]:bg-mint/8 phone:flex-wrap",
					slice: slice.ref,
					children: [import_jsx_runtime.jsxs("div", {
						className: "min-w-0 flex-1",
						children: [
							import_jsx_runtime.jsx("span", {
								className: "font-mono text-xs text-dim",
								children: slice.ref
							}),
							hasPlanDetails ? import_jsx_runtime.jsx("h3", {
								className: "font-semibold",
								children: slice.title
							}) : null,
							slice.summary === "" ? null : import_jsx_runtime.jsx("p", {
								className: "mt-0.5 whitespace-pre-line text-sub",
								children: slice.summary
							})
						]
					}), import_jsx_runtime.jsxs("span", {
						className: "flex max-w-full flex-wrap gap-1",
						children: [import_jsx_runtime.jsx(StatusTag, {
							project,
							slice,
							knowsReadiness: view.knowsReadiness
						}), import_jsx_runtime.jsx(SliceBadges, {
							project: view.project,
							slice: slice.ref
						})]
					})]
				}) }, slice.ref))
			})]
		}, name))]
	});
}
function SharedPlansOverview() {
	const { project: id } = useParameters();
	const summaries = useReceiverPlans().filter((row) => id === null || row.project.id === id);
	const now = useNow();
	return import_jsx_runtime.jsx(Screen, {
		title: "Plans",
		children: summaries.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
			icon: "document",
			title: "No shared projects",
			children: "Shared projects appear here when a source is approved."
		}) : import_jsx_runtime.jsx("div", {
			className: "space-y-3",
			children: summaries.map((row) => {
				const { project, label, source, readAt, detailNotice } = row;
				const presentation = receiverPresentation(row);
				const plans = presentation === null ? [] : planProgress(presentation.project);
				return import_jsx_runtime.jsxs("section", {
					className: "space-y-2 rounded-lg border border-edge bg-surface p-3",
					children: [
						import_jsx_runtime.jsxs("header", {
							className: "flex flex-wrap items-baseline gap-x-3",
							children: [
								import_jsx_runtime.jsx("h2", {
									className: "font-semibold wrap-anywhere",
									children: project.name
								}),
								import_jsx_runtime.jsxs("p", {
									className: "text-sub",
									children: [
										label,
										source === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: source })] }),
										readAt === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Read ", clockTime(readAt, now)] })
									]
								}),
								detailNotice && import_jsx_runtime.jsx("p", {
									className: "basis-full text-sub",
									role: "status",
									children: detailNotice
								})
							]
						}),
						plans.length === 0 ? import_jsx_runtime.jsx("p", {
							className: "text-sub",
							children: "No permitted plan summary is available for this project."
						}) : import_jsx_runtime.jsx("ul", {
							className: "divide-y divide-hair",
							children: plans.map(({ name, title, merged, total }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Link, {
								className: "flex min-h-10 flex-wrap items-center gap-x-3 rounded px-2 py-1 hover:bg-hover phone:min-h-11",
								to: linkTo("/plan", {
									project: project.id,
									plan: name
								}),
								children: [
									import_jsx_runtime.jsx("strong", {
										className: "min-w-0 flex-1 wrap-anywhere",
										children: title
									}),
									import_jsx_runtime.jsxs("span", {
										className: "text-sub",
										children: [
											merged,
											" of ",
											total,
											" merged"
										]
									}),
									import_jsx_runtime.jsx(ProgressBar, {
										done: merged,
										total
									})
								]
							}) }, name))
						}),
						import_jsx_runtime.jsx(OpenOnPC, { owner: project.id })
					]
				}, project.id);
			})
		})
	});
}
// client/plans/work.ts
function runningTasks(projects) {
	return projects.flatMap((project) => project.state === "available" ? project.tasks.filter(isRunning) : []);
}
function nameOf$1(model) {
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
			name: nameOf$1(model),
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
// client/plans/inspector.tsx
var inspectorVisible = hookstate(true);
function InspectorLayout({ children, detail, hasSelection }) {
	const visibility = useHookstate(inspectorVisible);
	const visible = visibility.get();
	const toggleRef = import_react.useRef(null);
	const rail = import_react.useRef(null);
	const toggled = import_react.useRef(false);
	const followedOverview = import_react.useRef(false);
	import_react.useEffect(() => {
		if (toggled.current) toggleRef.current?.focus();
		toggled.current = false;
	}, [visible]);
	import_react.useEffect(() => {
		if (!hasSelection || !followedOverview.current) return;
		followedOverview.current = false;
		const focus = requestAnimationFrame(() => {
			rail.current?.querySelector("article h2")?.focus();
		});
		return () => {
			cancelAnimationFrame(focus);
		};
	}, [hasSelection]);
	const isPhone = useIsPhone();
	const change = useChange();
	if (isPhone || detail === null) return children;
	const toggle = import_jsx_runtime.jsx(Button, {
		ref: toggleRef,
		"aria-expanded": visible,
		tone: "quiet",
		onClick: () => {
			toggled.current = true;
			visibility.set(!visible);
		},
		children: visible ? "Hide inspector" : "Show inspector"
	});
	return import_jsx_runtime.jsxs("div", {
		className: "plan-workspace flex min-w-0 flex-col gap-2",
		children: [visible ? null : import_jsx_runtime.jsx("div", {
			className: "flex justify-end",
			children: toggle
		}), import_jsx_runtime.jsxs("div", {
			className: visible ? "grid grid-cols-[minmax(0,1fr)_268px] items-start" : "min-w-0",
			children: [children, visible ? import_jsx_runtime.jsxs("aside", {
				ref: rail,
				"aria-label": "Slice details",
				className: "sticky top-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-lg border border-edge bg-surface p-3 wrap-anywhere",
				onClickCapture: ({ target }) => {
					if (target instanceof Element && target.closest("[data-overview-slice]") !== null) followedOverview.current = true;
				},
				children: [import_jsx_runtime.jsxs("div", {
					className: "mb-1.5 flex flex-wrap justify-end gap-1",
					children: [hasSelection ? import_jsx_runtime.jsx(Button, {
						tone: "quiet",
						onClick: () => {
							change({
								slice: null,
								of: null
							});
							toggleRef.current?.focus();
						},
						children: "Close slice"
					}) : null, toggle]
				}), detail]
			}) : null]
		})]
	});
}
function PlanOverview({ views, shared = false }) {
	const inbox = useInbox()?.data ?? null;
	return import_jsx_runtime.jsxs("section", {
		className: "space-y-3",
		children: [import_jsx_runtime.jsx("h2", {
			className: "text-base font-semibold",
			children: "Plan overview"
		}), views.map(({ project, plan, knowsReadiness }) => {
			const slices = slicesOf(project, plan);
			const plans = planProgress(project).filter((row) => plan === null || row.name === plan);
			const active = slices.filter((slice) => slice.state === "in progress").map((slice) => ({ slice }));
			const sharedWaits = Map.groupBy(project.sharing?.waits ?? [], (wait) => wait.sliceRef);
			const blocked = slices.flatMap((slice) => {
				const action = waitingOn(inbox, project.id, slice)?.label;
				const waits = sharedWaits.get(slice.ref)?.map(({ state }) => state === "ci" ? "Waiting for CI" : state === "approval" ? "Waiting for approval" : "Waiting for a dependency") ?? [];
				const labels = [...new Set(action ? [action, ...waits] : waits)];
				if (!labels.length && knowsReadiness && sliceStatus(slice) === "blocked") labels.push("Blocked");
				return labels.length ? [{
					slice,
					label: labels.join(" · ")
				}] : [];
			});
			return import_jsx_runtime.jsx(SliceLinks, {
				owner: shared ? project.id : void 0,
				shown: null,
				children: import_jsx_runtime.jsxs("section", {
					className: "space-y-2 border-t border-hair pt-2",
					children: [
						plan === null ? import_jsx_runtime.jsx("h3", {
							className: "label",
							children: project.name
						}) : null,
						import_jsx_runtime.jsx(OverviewGroup, {
							title: "Blocked or waiting",
							entries: blocked
						}),
						import_jsx_runtime.jsx(OverviewGroup, {
							title: "In progress",
							entries: active
						}),
						import_jsx_runtime.jsx("ul", {
							className: "space-y-1",
							children: plans.map(({ name, title, merged, total }) => import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs("p", {
								className: "flex flex-wrap items-center justify-between gap-x-2",
								children: [import_jsx_runtime.jsx("b", { children: title }), import_jsx_runtime.jsxs("span", {
									className: "text-sub",
									children: [
										merged,
										"/",
										total,
										" merged"
									]
								})]
							}), import_jsx_runtime.jsx(ProgressBar, {
								done: merged,
								total,
								className: "w-full"
							})] }, name))
						}),
						knowsReadiness ? null : import_jsx_runtime.jsx("p", {
							className: "text-sub",
							children: "Readiness unavailable"
						})
					]
				})
			}, project.id);
		})]
	});
}
function OverviewGroup({ title, entries }) {
	if (entries.length === 0) return null;
	return import_jsx_runtime.jsxs("div", {
		className: "space-y-1",
		children: [import_jsx_runtime.jsxs("h3", {
			className: "label",
			children: [
				title,
				" · ",
				entries.length
			]
		}), import_jsx_runtime.jsx("ul", {
			className: "space-y-1",
			children: entries.map(({ slice, label }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(SliceLink, {
				className: "block rounded border border-edge px-2 py-1 hover:bg-hover",
				"data-overview-slice": "",
				"data-slice": void 0,
				slice: slice.ref,
				children: [
					import_jsx_runtime.jsx("span", {
						className: "block font-mono text-xs text-dim",
						children: slice.ref
					}),
					slice.title === slice.ref ? null : import_jsx_runtime.jsx("strong", { children: slice.title }),
					label === void 0 ? null : import_jsx_runtime.jsx("span", {
						className: "block text-xs text-amber",
						children: label
					})
				]
			}) }, slice.ref))
		})]
	});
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
// client/plans/shared-slice.tsx
function SharedSliceDetail({ owner, slice, standalone = false, showHeading = true, children }) {
	return import_jsx_runtime.jsxs("article", {
		className: "flex min-w-0 flex-col gap-2.5 wrap-anywhere",
		children: [
			import_jsx_runtime.jsxs("header", { children: [
				showHeading ? import_jsx_runtime.jsx("h2", {
					className: "font-mono text-base font-semibold",
					tabIndex: -1,
					children: slice.ref
				}) : null,
				import_jsx_runtime.jsx("p", {
					className: "mt-1 text-sub capitalize",
					children: slice.state
				}),
				slice.state === "authorized" ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Readiness unavailable"
				}) : null
			] }),
			children,
			import_jsx_runtime.jsx(SliceActivity, {
				owner,
				slice
			}),
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Plan text and dependencies are available on the source PC."
			}),
			import_jsx_runtime.jsx(SharedSliceActions, {
				owner: owner.id,
				slice,
				standalone
			})
		]
	});
}
function SharedSliceActions({ owner, slice, standalone }) {
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap gap-2",
		children: [import_jsx_runtime.jsx(Link, {
			className: buttonClass("quiet"),
			to: linkTo(standalone ? "/plan" : "/slice", {
				project: owner,
				plan: slice.plan,
				slice: slice.ref
			}),
			children: standalone ? "Plan summary" : "Slice page"
		}), standalone ? import_jsx_runtime.jsx(OpenOnPC, { owner }) : null]
	});
}
function SliceActivity({ owner, slice }) {
	const now = useNow();
	const tasks = owner.tasks?.filter((row) => row.sliceRef === slice.ref && isRunning(row)) ?? [];
	const waits = owner.sharing?.waits.filter((row) => row.sliceRef === slice.ref) ?? [];
	if (tasks.length + waits.length === 0) return null;
	return import_jsx_runtime.jsxs("section", {
		className: "space-y-1 border-y border-hair py-2",
		children: [import_jsx_runtime.jsx("h3", {
			className: "label",
			children: tasks.length === 0 ? "Waiting" : `Live work · ${plural(tasks.length, "task")}`
		}), import_jsx_runtime.jsxs("ul", {
			className: "space-y-1",
			children: [tasks.map((task) => {
				const machine = taskMachineLabel(task);
				const started = timeOf(task.startedAt);
				return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsx("p", { children: task.title }), import_jsx_runtime.jsxs("p", {
					className: "text-xs text-sub",
					children: [
						task.role,
						machine === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: machine })] }),
						started === null ? null : ` · ${shortDuration(Math.max(0, now - started))}`
					]
				})] }, task.id);
			}), waits.map((wait) => import_jsx_runtime.jsxs("li", { children: [
				"Waiting for ",
				wait.state === "dependency" ? "a dependency" : wait.state === "ci" ? "CI" : "approval",
				" · ",
				import_jsx_runtime.jsx("bdi", { children: wait.machine })
			] }, wait.id))]
		})]
	});
}
// client/plans/slice-card.tsx
var link$1 = "font-semibold text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center";
function SliceCard$1({ slice, view, isShown, standalone = false }) {
	const isPhone = useIsPhone();
	if (!view.hasPlanDetails) return import_jsx_runtime.jsxs(SharedSliceDetail, {
		owner: view.project,
		slice,
		showHeading: !isPhone,
		children: [isShown ? null : import_jsx_runtime.jsx(Hidden, {
			slice,
			view
		}), import_jsx_runtime.jsx(EvidenceDetails, {
			project: view.project,
			slice: slice.ref
		})]
	});
	return import_jsx_runtime.jsx(DetailedSliceCard, {
		slice,
		view,
		isShown,
		standalone
	});
}
function DetailedSliceCard({ slice, view, isShown, standalone = false }) {
	const { project, repository = project } = view;
	const linkTo = useProjectLink();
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
	const titles = new Map(repository.slices.map((one) => [one.ref, one.title]));
	const area = projectIn(repository, { sliceRef: ref });
	const to = (one) => {
		const other = projectIn(repository, { sliceRef: one });
		return import_jsx_runtime.jsx(SliceLink, {
			className: link$1,
			slice: one,
			children: [
				one,
				titles.get(one),
				repository.projects?.length && other !== area ? other ?? "Not in a project" : void 0
			].filter((part) => part !== void 0).join(" · ")
		});
	};
	const cycle = dependencyGraph(repository, {
		plan: null,
		showsMerged: true
	}).cycles.find((refs) => refs.includes(ref));
	const neededBy = repository.slices.filter((one) => one.dependsOn.some(({ target }) => target === ref));
	const section = gitHubLink(slice.url);
	const excerpt = view.excerpts?.find((row) => row.key === plan)?.slices.find((row) => row.id === slice.id);
	const hiddenWaits = excerpt?.waits ?? 0;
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
						slice,
						knowsReadiness: view.knowsReadiness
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
			excerpt && (excerpt.title.quality !== "full" || excerpt.summary.quality !== "full") ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-sub",
				children: "Shared excerpt"
			}) : null,
			import_jsx_runtime.jsxs("dl", {
				className: "divide-y divide-hair border-y border-hair",
				children: [
					state === "authorized" && view.knowsReadiness ? import_jsx_runtime.jsx(Fact, {
						name: "Readiness",
						children: ready ? "Ready to build" : "Blocked"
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
						children: dependsOn.length === 0 && !hiddenWaits ? "Nothing" : import_jsx_runtime.jsxs(Lines, { children: [dependsOn.map(({ text, target, resolved }) => target === null ? import_jsx_runtime.jsxs("span", { children: [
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
						] }, target)), hiddenWaits > 0 && import_jsx_runtime.jsxs("span", {
							className: "text-amber",
							children: [
								hiddenWaits,
								" ",
								hiddenWaits === 1 ? "dependency reference unavailable" : "dependency references unavailable"
							]
						})] })
					}),
					import_jsx_runtime.jsx(Fact, {
						name: "Needed by",
						children: neededBy.length === 0 ? "Nothing" : import_jsx_runtime.jsx(Lines, { children: neededBy.map((one) => import_jsx_runtime.jsx("span", { children: to(one.ref) }, one.ref)) })
					})
				]
			}),
			import_jsx_runtime.jsx(SliceActivity, {
				owner: project,
				slice
			}),
			import_jsx_runtime.jsx(EvidenceDetails, {
				project: view.project,
				slice: slice.ref
			}),
			PAGE.isReceiver ? import_jsx_runtime.jsx(SharedSliceActions, {
				owner: project.id,
				slice,
				standalone
			}) : import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap gap-x-4 gap-y-1",
				children: [
					import_jsx_runtime.jsx(Link, {
						className: link$1,
						to: linkTo("/slice", {
							project: project.id,
							slice: ref
						}),
						children: "Phases and tasks"
					}),
					import_jsx_runtime.jsx(Link, {
						className: link$1,
						to: linkTo("/plan", {
							project: project.id,
							plan,
							slice: ref
						}),
						children: "Read it in the plan"
					}),
					section === null ? null : import_jsx_runtime.jsx("a", {
						className: link$1,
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
		className: link$1,
		href: url,
		rel: "noopener noreferrer",
		target: "_blank",
		children: name
	}) });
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
				className: link$1,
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
				children: project.worktrees.map((worktree) => import_jsx_runtime.jsx(Row$3, { worktree }, worktree.id))
			})]
		})]
	});
}
function Row$3({ worktree }) {
	const { label, branch, head, detached, locked, prunable } = worktree;
	const [state, tone] = stateOf$1(worktree);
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
function stateOf$1({ dirty }) {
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
	const area = useProjectArea();
	if (PAGE.isReceiver) return import_jsx_runtime.jsx(SharedWorkspace, {
		title,
		...parts
	});
	return import_jsx_runtime.jsx(Screen, {
		place: section?.data.name ?? null,
		title,
		children: section === null ? id === null ? import_jsx_runtime.jsx(ChooseProject, {}) : import_jsx_runtime.jsx(Loading, { children: "Loading this project" }) : section.data.state === "unavailable" ? import_jsx_runtime.jsx(Unavailable, { project: section.data }) : import_jsx_runtime.jsx(LocalProject, {
			...parts,
			title,
			project: narrowProject(section.data, area),
			repository: section.data,
			staleSince: section.stale?.since ?? null
		})
	});
}
function SharedWorkspace({ title, ...parts }) {
	const { project, of, plan, slice, worktree } = useParameters();
	const now = useNow();
	const summaries = useReceiverPlans().filter((row) => project === null || row.project.id === project);
	const owner = project ?? of ?? (summaries.length === 1 ? summaries[0]?.project.id : null) ?? null;
	const isOutline = title === "Plan";
	const scoped = summaries.filter((row) => plan === null || project !== null || row.project.id === owner || row.plans.some((one) => one.key === plan));
	const available = scoped.flatMap((row) => {
		const source = receiverPresentation(row);
		return source === null || isOutline && worktree !== null ? [] : [{
			id: row.project.id,
			source
		}];
	});
	const selectedMissing = owner !== null && !summaries.some((row) => row.project.id === owner);
	const chosenSource = available.find((row) => row.id === owner)?.source;
	const scopedPlan = plan ?? (isOutline ? slice?.split("/")[0] ?? null : null);
	return import_jsx_runtime.jsx(Screen, {
		title,
		children: import_jsx_runtime.jsx(SharedLayout, {
			...parts,
			title,
			sources: available.map(({ id, source }) => ({
				source,
				plan: id === owner ? scopedPlan : plan,
				chosen: id === owner ? slice : null
			})),
			chosen: slice,
			chosenSource,
			children: import_jsx_runtime.jsxs("div", {
				className: "flex min-w-0 flex-col gap-4",
				children: [
					selectedMissing ? import_jsx_runtime.jsx(EmptyState, {
						icon: "document",
						title: "This project is unavailable",
						children: "Choose an available shared project."
					}) : null,
					summaries.length === 0 && !selectedMissing ? import_jsx_runtime.jsx(EmptyState, {
						icon: "document",
						title: "No shared projects",
						children: "Shared projects appear here when a source is approved."
					}) : null,
					scoped.map(({ project: section, status, label, source, readAt, detailNotice, detailLoading }) => {
						const chosen = owner === section.id ? slice : null;
						const unavailable = status !== "available" || section.state !== "available";
						const data = available.find((row) => row.id === section.id)?.source;
						return import_jsx_runtime.jsxs("section", {
							className: "flex min-w-0 flex-col gap-2.5",
							children: [
								import_jsx_runtime.jsxs("header", {
									className: "flex flex-wrap items-baseline gap-x-3 gap-y-1",
									children: [
										import_jsx_runtime.jsx("h2", {
											className: "font-semibold wrap-anywhere",
											children: section.name
										}),
										import_jsx_runtime.jsxs("p", {
											className: "text-compact text-sub",
											children: [
												label,
												source === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: source })] }),
												readAt === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Read ", clockTime(readAt, now)] })
											]
										}),
										detailNotice && import_jsx_runtime.jsx("p", {
											className: "basis-full text-compact text-sub",
											role: "status",
											children: detailNotice
										})
									]
								}),
								unavailable && detailLoading ? import_jsx_runtime.jsx(Loading, { children: "Loading shared plans" }) : unavailable ? import_jsx_runtime.jsx(EmptyState, {
									icon: "document",
									title: status === "off" ? "No shared plans" : chosen === null ? "Plans unavailable" : "Slice summary unavailable",
									children: status === "off" ? "Plan summary sharing is off for this project." : "No current plan summary is available for this project."
								}) : data === void 0 ? import_jsx_runtime.jsx(EmptyState, {
									icon: "document",
									title: "Plan version unavailable",
									children: "Worktree versions are available on the source PC."
								}) : import_jsx_runtime.jsx(SharedProject, {
									...parts,
									title,
									plan: section.id === owner ? scopedPlan : plan,
									source: data,
									chosen
								}),
								unavailable && chosen ? import_jsx_runtime.jsx(SliceChecks, {
									project: section.id,
									slice: chosen
								}) : null,
								import_jsx_runtime.jsx(OpenOnPC, { owner: section.id })
							]
						}, section.id);
					}),
					project === null && scoped.length === 0 && plan !== null && !selectedMissing ? import_jsx_runtime.jsx(EmptyState, {
						icon: "document",
						title: "Plan summary unavailable",
						children: "No permitted summary matches this plan."
					}) : null
				]
			})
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
function usePlanView(source, plan, isOutline) {
	const { show, status } = useParameters();
	const { openOnly } = useGeneral();
	const [query] = useSearch(source.project.id);
	const showsMerged = isOutline || (show === null ? status === "merged" || !PAGE.isReceiver && !openOnly : show === "merged");
	return {
		...source,
		plan,
		showsMerged,
		status: isOutline ? null : readFilter(status),
		query: isOutline ? "" : query
	};
}
function detailOf(view, shownIn, chosen) {
	if (chosen === null) return null;
	const slice = view.project.slices.find(({ ref }) => ref === chosen);
	if (slice === void 0) return import_jsx_runtime.jsx(MissingSlice, { chosen });
	return import_jsx_runtime.jsx(SliceCard$1, {
		isShown: shownIn(view).includes(slice),
		slice,
		view
	});
}
function MissingSlice({ chosen }) {
	return import_jsx_runtime.jsx("p", {
		className: "text-sub wrap-anywhere",
		children: PAGE.isReceiver ? `No current shared summary for ${chosen}.` : `${chosen} is not in the plans any more. It was removed, or the link is wrong.`
	});
}
function SharedLayout({ children, sources, chosen, chosenSource, shownIn, title }) {
	const selected = sources.find((row) => row.source === chosenSource);
	const overview = sources.filter(({ source, plan }) => source.project.plans.some((row) => plan === null || row.name === plan));
	const detail = chosen !== null ? selected === void 0 ? import_jsx_runtime.jsx(MissingSlice, { chosen }) : import_jsx_runtime.jsx(SharedDetail, {
		...selected,
		shownIn,
		title
	}) : overview.length === 0 ? null : import_jsx_runtime.jsx(PlanOverview, {
		shared: true,
		views: overview.map(({ source, plan }) => ({
			...source,
			plan
		}))
	});
	return import_jsx_runtime.jsx(InspectorLayout, {
		detail,
		hasSelection: chosen !== null,
		children: import_jsx_runtime.jsx("div", {
			className: "min-w-0",
			children
		})
	});
}
function SharedDetail({ source, plan, chosen, shownIn, title }) {
	const view = usePlanView(source, plan, title === "Plan");
	return import_jsx_runtime.jsx(SliceLinks, {
		owner: source.project.id,
		shown: chosen,
		children: detailOf(view, shownIn, chosen)
	});
}
function SharedProject({ source, plan, chosen, shownIn, title, filters, children }) {
	const view = usePlanView(source, plan, title === "Plan");
	const { project } = source;
	const isPhone = useIsPhone();
	const sheet = useSliceSheet();
	const hasPlan = project.plans.some((row) => plan === null || row.name === plan);
	return import_jsx_runtime.jsxs(SliceLinks, {
		owner: project.id,
		shown: chosen,
		children: [hasPlan ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [title === "Plan" ? null : import_jsx_runtime.jsx(Filters, {
			view,
			showMerged: title !== "Board" && (title !== "Graph" || plan === null || !view.hasPlanDetails),
			children: filters?.(view)
		}), children(view)] }) : import_jsx_runtime.jsx(MissingPlan, { ...view }), isPhone && sheet.isOpen && chosen !== null ? import_jsx_runtime.jsx(Sheet, {
			title: chosen,
			onClose: sheet.close,
			children: detailOf(view, shownIn, chosen)
		}) : null]
	});
}
function LocalProject({ project, repository, staleSince, shownIn, filters, children, title }) {
	const { plan, slice: chosen } = useParameters();
	const view = {
		...usePlanView({
			project,
			hasPlanDetails: true,
			knowsReadiness: true
		}, plan, title === "Plan"),
		repository
	};
	const isPhone = useIsPhone();
	const now = useNow();
	const sheet = useSliceSheet();
	const hasSlices = slicesOf(project, plan).length > 0;
	const card = detailOf(view, shownIn, chosen);
	const detail = card ?? (hasSlices ? import_jsx_runtime.jsx(PlanOverview, { views: [view] }) : null);
	return import_jsx_runtime.jsxs(SliceLinks, {
		shown: chosen,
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
				import_jsx_runtime.jsx(InspectorLayout, {
					detail,
					hasSelection: chosen !== null,
					children: import_jsx_runtime.jsxs("div", {
						className: "flex min-w-0 flex-col gap-3",
						children: [
							import_jsx_runtime.jsx(OtherVersion, { project }),
							isPhone ? import_jsx_runtime.jsx(PlanSelect, { project }) : null,
							hasSlices ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [title === "Plan" ? null : import_jsx_runtime.jsx(Filters, {
								view,
								showMerged: title !== "Board" && (title !== "Graph" || plan === null),
								children: filters?.(view)
							}), children(view)] }) : import_jsx_runtime.jsx(MissingPlan, { ...view })
						]
					})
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
	const linkTo = useProjectLink();
	const { sources, planVersions, plans } = project;
	const version = planVersions.find((one) => one.plan === plan);
	const toAll = import_jsx_runtime.jsx(Link, {
		className: buttonClass(),
		to: linkTo("/list", { project: project.id }),
		children: "All plans"
	});
	if (PAGE.isReceiver) return import_jsx_runtime.jsx(EmptyState, {
		icon: "document",
		title: plan === null ? "No shared slices" : "Plan summary unavailable",
		children: plan === null ? "The current summary contains no slices." : "No permitted slice summary matches this plan."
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
	const linkTo = useProjectLink();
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
function Filters({ view: { project, showsMerged, status }, children, showMerged }) {
	const [query, search] = useSearch(project.id);
	const change = useChange();
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center gap-2",
		children: [children, import_jsx_runtime.jsxs("div", {
			className: `ml-auto flex items-center gap-2 phone:w-full phone:flex-col phone:items-stretch${project.projects?.length ? " phone:[&_button]:min-w-0 phone:[&_button]:whitespace-normal" : ""}`,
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
			}), showMerged ? import_jsx_runtime.jsx(Choice, {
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
					change({
						show,
						...show === "open" && status === "merged" && { status: null }
					});
				}
			}) : null]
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
	const groups = overview.projects.map((row) => {
		const repository = projects.find((project) => project.id === row.id);
		return {
			whole: {
				row,
				area: null,
				needs: needsOf(row.id),
				decision: decisions.some((one) => one.id === row.id)
			},
			children: repository?.state !== "available" ? [] : entriesOf(repository, inbox).map((area) => {
				const entry = narrowProject(repository, area);
				const needs = inbox === null ? 0 : needsYou(narrowInbox(inbox, repository, area), [entry], row.id).count;
				return {
					row: {
						...row,
						name: areaName(area),
						progress: entry.progress,
						activeCount: entry.activeCount
					},
					area,
					needs,
					decision: entry.decision !== null
				};
			})
		};
	});
	const all = groups.flatMap(({ whole, children }) => [whole, ...children]);
	const rows = {
		all,
		active: all.filter(({ row }) => row.activeCount.verified > 0),
		waiting: all.filter(({ needs, decision }) => needs > 0 || decision)
	};
	const hasGroups = groups.some(({ children }) => children.length > 0);
	const projectTotal = groups.reduce((sum, { children }) => sum + (children.length === 0 ? 1 : children.filter(({ area }) => area !== "").length), 0);
	const least = overview.activeCount.coverage === "incomplete" || all.some(({ row }) => row.activeCount.coverage === "incomplete") ? "+" : "";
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
								children: hasGroups ? "All projects" : plural(overview.projects.length, "project")
							}),
							hasGroups ? import_jsx_runtime.jsxs("p", {
								className: "text-sub",
								children: [
									plural(groups.length, "repository", "repositories"),
									", ",
									plural(projectTotal, "project")
								]
							}) : null,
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
						children: groups.map(({ whole, children }) => {
							const visible = children.filter((entry) => rows[filter].includes(entry));
							const showWhole = rows[filter].includes(whole);
							if (!showWhole && visible.length === 0) return null;
							if (children.length === 0) return import_jsx_runtime.jsx(Row$2, { ...whole }, whole.row.id);
							return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs("ul", {
								"aria-label": whole.row.name,
								className: "divide-y divide-hair",
								children: [showWhole ? import_jsx_runtime.jsx(Row$2, {
									...whole,
									grouped: true
								}) : import_jsx_runtime.jsx("li", {
									className: "px-3.5 py-2 text-xs font-semibold text-sub",
									children: whole.row.name
								}), visible.map((entry) => import_jsx_runtime.jsx(Row$2, {
									...entry,
									grouped: true
								}, entry.area))]
							}) }, whole.row.id);
						})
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
function Row$2({ row: { id, name, progress, activeCount }, needs, area, grouped = false }) {
	const section = useProject(id);
	const now = useNow();
	const inbox = useInbox()?.data ?? null;
	const first = useFirstView();
	const project = section?.data.state === "available" ? narrowProject(section.data, area) : null;
	const worktrees = project === null ? null : worktreeSummary(project);
	const runningTone = activeCount.verified === 0 ? "text-sub" : "font-medium";
	return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[minmax(12rem,1.2fr)_minmax(12rem,1fr)_minmax(12rem,1.2fr)_minmax(9rem,0.7fr)] items-center gap-x-5 gap-y-1 px-3.5 py-2.5 max-[900px]:grid-cols-2",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: area === null ? "min-w-0" : "ml-3 min-w-0 border-l border-edge pl-3",
				children: [
					area === null || area === "" ? null : import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: `mr-2 ${areaMark(project?.projects?.indexOf(area) ?? -1)}`
					}),
					import_jsx_runtime.jsx(Link, {
						className: "text-sm font-semibold underline-offset-2 hover:underline",
						to: linkTo(first, {
							project: id,
							area
						}),
						children: name
					}),
					grouped && area === null ? import_jsx_runtime.jsxs("span", {
						className: "ml-2 text-xs text-dim",
						children: ["whole repository, ", plural(project?.projects?.length ?? 0, "project")]
					}) : null,
					worktrees === null ? null : import_jsx_runtime.jsx("p", {
						className: "text-xs text-dim",
						children: `${worktrees.count} linked worktree${worktrees.count === "1" ? "" : "s"}${worktrees.changed === 0 ? "" : ` · ${String(worktrees.changed)} with changes`}`
					})
				]
			}),
			import_jsx_runtime.jsx("div", { children: area === "" && project !== null && (progress?.total ?? 0) === 0 ? import_jsx_runtime.jsx("span", {
				className: "text-sub",
				children: plural(unplacedThings(project, inbox), "thing")
			}) : progress === null ? import_jsx_runtime.jsx("span", {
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
			import_jsx_runtime.jsxs("div", { children: [area === null ? import_jsx_runtime.jsx("p", {
				className: runningTone,
				children: runningWords(activeCount)
			}) : import_jsx_runtime.jsx(Link, {
				className: `underline-offset-2 hover:underline ${runningTone}`,
				to: linkTo("/running", {
					project: id,
					area
				}),
				children: runningWords(activeCount)
			}), project === null ? null : import_jsx_runtime.jsx(RunningModels, { project })] }),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-col items-start gap-0.5 text-xs",
				children: [
					needs === 0 ? null : import_jsx_runtime.jsx(Link, {
						className: "font-semibold text-amber underline-offset-2 hover:underline",
						to: linkTo("/needs-you", {
							project: id,
							area
						}),
						children: plural(needs, "thing needs you", "things need you")
					}),
					area === null ? import_jsx_runtime.jsx(Coverage, { project: section?.data ?? null }) : null,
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
			children: [import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) }), nameOf$1(task.model)]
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
var HEADER_LINK = "inline-flex min-h-11 items-center gap-1 font-semibold text-mint";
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
				className: "flex flex-wrap items-center gap-x-4",
				children: [
					import_jsx_runtime.jsx("h2", {
						className: "min-w-0 flex-auto text-lg font-bold wrap-anywhere",
						children: name
					}),
					PAGE.isPhoneListener ? import_jsx_runtime.jsxs(Link, {
						className: HEADER_LINK,
						to: linkTo("/hub", { project: id }),
						children: [
							"Hub",
							import_jsx_runtime.jsxs("span", {
								className: "sr-only",
								children: [" of ", name]
							}),
							import_jsx_runtime.jsx(Icon, { name: "forward" })
						]
					}) : null,
					project.slices.length === 0 ? null : import_jsx_runtime.jsxs(Link, {
						className: HEADER_LINK,
						to: linkTo("/list", { project: id }),
						children: [
							"Slices",
							import_jsx_runtime.jsxs("span", {
								className: "sr-only",
								children: [" of ", name]
							}),
							import_jsx_runtime.jsx(Icon, { name: "forward" })
						]
					})
				]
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
	const { count: active, isComplete } = runningNow(project, plan);
	const progress = state === "proposed" ? "Proposed · not started" : `${String(count("merged"))} of ${String(slices.length)} merged${active === 0 && isComplete ? "" : ` · ${String(active)}${isComplete ? "" : "+"} running`}`;
	const questions = needs?.questions.filter((question) => question.plan === plan).length ?? 0;
	const isNew = needs?.plans.some((one) => one.plan === plan) ?? false;
	const isQuiet = project.tasks.some((task) => isRunning(task) && task.quietSince !== null && refs.has(task.sliceRef));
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
						project,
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
					isNew ? import_jsx_runtime.jsx(Tag$1, {
						tone: "border-sky/45 text-sky",
						children: "New plan"
					}) : null,
					questions === 0 ? null : import_jsx_runtime.jsx(Tag$1, {
						tone: "border-amber/45 text-amber",
						children: plural(questions, "question")
					}),
					isQuiet ? import_jsx_runtime.jsx(Tag$1, {
						tone: "border-amber/45 text-amber",
						children: "Quiet task"
					}) : null,
					comments === 0 ? null : import_jsx_runtime.jsx(Tag$1, { children: plural(comments, "comment") }),
					source.kind === "worktree" ? import_jsx_runtime.jsx(Tag$1, { children: `Only in ${branchOf(version)}` }) : others.length === 0 ? null : import_jsx_runtime.jsx(Tag$1, { children: `Also in ${others.map(branchOf).join(", ")}` })
				]
			})
		]
	});
}
function branchOf({ source }) {
	return source.kind === "default" ? "the default branch" : source.branch ?? "a worktree";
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
	})).filter(({ plan, own }) => own.length > 0 || PAGE.isReceiver && plan.name === view.plan && plan.total === 0);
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
function Plan({ plan: { title, name, merged, total }, slices, view }) {
	const linkTo = useProjectLink();
	const { count, isComplete } = runningNow(view.project, name);
	const area = useProjectArea();
	const placement = view.project.plans.find((row) => row.name === name)?.project ?? "";
	return import_jsx_runtime.jsxs("section", {
		className: "overflow-hidden rounded-xl border border-edge bg-surface",
		children: [import_jsx_runtime.jsxs("header", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3.5 py-2.5",
			children: [
				import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 font-semibold wrap-anywhere phone:basis-full phone:text-base",
					children: PAGE.isReceiver ? import_jsx_runtime.jsx(Link, {
						className: "underline-offset-2 hover:underline phone:inline-flex phone:min-h-11 phone:items-center",
						to: linkTo("/plan", {
							project: view.project.id,
							plan: name
						}),
						children: title
					}) : title
				}),
				!PAGE.isReceiver && view.project.projects?.length && area === null ? import_jsx_runtime.jsx("span", {
					className: "text-xs text-sub",
					children: areaName(placement)
				}) : null,
				PAGE.isReceiver ? import_jsx_runtime.jsx("span", {
					className: "text-compact text-sub capitalize",
					children: view.project.plans.find((row) => row.name === name)?.state
				}) : null,
				import_jsx_runtime.jsxs("span", {
					className: "text-xs text-sub phone:text-compact",
					children: [
						merged,
						" of ",
						total,
						" merged",
						count === 0 && isComplete ? null : import_jsx_runtime.jsxs("span", {
							className: "text-mint",
							children: [" · ", area === null ? `${String(count)}${isComplete ? "" : "+"} running` : isComplete ? `${String(count)} running` : count === 0 ? "Running tasks not known" : `At least ${String(count)} running`]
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
				className: "flex min-h-[45px] items-center gap-x-3 px-2.5 py-1.5 -outline-offset-2 hover:bg-hover aria-[current=true]:bg-mint/8 aria-[current=true]:inset-ring aria-[current=true]:inset-ring-mint/40\n                phone:min-h-14 phone:flex-wrap phone:gap-y-1 phone:py-2.5",
				slice: slice.ref,
				children: [
					import_jsx_runtime.jsxs("span", {
						className: "flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere",
						children: [
							import_jsx_runtime.jsx("span", {
								className: "font-mono text-2xs text-dim",
								children: slice.ref
							}),
							" ",
							view.hasPlanDetails ? import_jsx_runtime.jsx("strong", {
								className: "text-compact leading-tight phone:text-[0.9375rem]",
								children: slice.title
							}) : null
						]
					}),
					" ",
					import_jsx_runtime.jsxs("span", {
						className: "flex flex-wrap justify-end gap-1",
						children: [import_jsx_runtime.jsx(StatusTag, {
							project: view.project,
							slice,
							knowsReadiness: view.knowsReadiness
						}), import_jsx_runtime.jsx(SliceBadges, {
							project: view.project,
							slice: slice.ref
						})]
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
// client/plans/board.tsx
function BoardScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		...PAGE.isReceiver && { filters: (view) => import_jsx_runtime.jsx(StatusChips, { ...view }) },
		shownIn: shownOnBoard,
		title: "Board",
		children: (view) => import_jsx_runtime.jsx(Board, { ...view })
	});
}
function lanesOf(view) {
	return boardLanes(view.project, {
		...view,
		status: PAGE.isReceiver ? view.status : null
	});
}
function shownOnBoard(view) {
	const { lanes, merged } = lanesOf(view);
	return [...lanes.flatMap(({ slices }) => slices), ...view.showsMerged ? merged : []];
}
function Board(view) {
	const { showsMerged, query } = view;
	const { lanes, merged, mergedCount } = lanesOf(view);
	const change = useChange();
	const [, search] = useSearch(view.project.id);
	const card = (slice) => import_jsx_runtime.jsx(Card$1, {
		slice,
		view
	}, slice.ref);
	if (lanes.length === 0 && (!showsMerged || merged.length === 0)) return import_jsx_runtime.jsx(EmptyState, {
		icon: "list",
		title: "No slice matches",
		action: import_jsx_runtime.jsx("button", {
			className: buttonClass(),
			type: "button",
			onClick: () => {
				search("");
				change({ status: null });
			},
			children: "Clear the filters"
		}),
		children: "Try other words, or another state."
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [lanes.length === 0 ? null : import_jsx_runtime.jsx("div", {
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
	}), mergedCount === 0 || PAGE.isReceiver && view.status !== null && view.status !== "merged" ? null : import_jsx_runtime.jsxs("section", {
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
					change({
						show: showsMerged ? "open" : "merged",
						...view.status === "merged" && { status: null }
					});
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
function Card$1({ slice, view }) {
	const area = useProjectArea();
	const linkTo = useProjectLink();
	const repository = view.repository ?? view.project;
	const own = projectIn(repository, { sliceRef: slice.ref });
	const outside = repository.projects?.length ? slice.dependsOn.flatMap(({ target, resolved }) => {
		if (target === null || resolved) return [];
		const other = projectIn(repository, { sliceRef: target });
		return other === own ? [] : [{
			target,
			area: other ?? ""
		}];
	}) : [];
	const card = import_jsx_runtime.jsxs(SliceLink, {
		className: "flex min-h-11 flex-col gap-0.5 rounded-lg border border-edge bg-panel px-2.5 py-1.5 wrap-anywhere -outline-offset-2 hover:border-edge-strong aria-[current=true]:border-mint aria-[current=true]:bg-mint/8 phone:text-[0.9375rem]",
		slice: slice.ref,
		children: [
			import_jsx_runtime.jsxs("span", {
				className: "font-mono text-2xs text-dim",
				children: [slice.ref, area === null && view.project.projects?.length ? ` · ${areaName(projectIn(view.project, { sliceRef: slice.ref }) ?? "")}` : ""]
			}),
			" ",
			view.hasPlanDetails ? import_jsx_runtime.jsx("strong", { children: slice.title }) : null,
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "flex flex-wrap gap-1",
				children: [import_jsx_runtime.jsx(StatusTag, {
					project: view.project,
					slice,
					knowsReadiness: view.knowsReadiness
				}), import_jsx_runtime.jsx(SliceBadges, {
					project: view.project,
					slice: slice.ref
				})]
			})
		]
	});
	return outside.length === 0 ? card : import_jsx_runtime.jsxs("div", {
		className: "flex min-w-0 flex-col rounded-lg border border-edge bg-panel",
		children: [card, outside.map(({ target, area: other }) => import_jsx_runtime.jsxs("p", {
			className: "px-2.5 py-1.5 text-xs text-sub wrap-anywhere",
			children: [
				"Waits for ",
				import_jsx_runtime.jsx(Link, {
					className: "font-semibold text-mint underline underline-offset-2",
					to: linkTo("/board", {
						project: repository.id,
						slice: target,
						area: other
					}),
					children: target
				}),
				" in ",
				areaName(other)
			]
		}, target))]
	});
}
// client/plans/graph-screen.tsx
function GraphScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		shownIn: shownInGraph,
		title: "Graph",
		children: (view) => view.hasPlanDetails ? import_jsx_runtime.jsx(Graph, { ...view }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [view.detailLoading ? null : import_jsx_runtime.jsx(Notice, {
			icon: "document",
			level: 2,
			title: "Dependency edges are unavailable",
			children: "Read the dependency graph on the source PC."
		}), import_jsx_runtime.jsx(List, { ...view })] })
	});
}
function shownInGraph(view) {
	if (!view.hasPlanDetails) return filterSlices(view.project, view).slices;
	const { columns, independent } = dependencyGraph(view.project, view);
	const refs = new Set([...columns.flat(), ...independent]);
	return slicesOf(view.project, view.plan).filter(({ ref }) => refs.has(ref));
}
function Graph(view) {
	const { project, plan, showsMerged, query } = view;
	const chosen = useSelectedSlice();
	const change = useChange();
	const graph = dependencyGraph(project, view);
	const { columns, independent, edges, hiddenPlans } = graph;
	const slices = new Map(project.slices.map((slice) => [slice.ref, slice]));
	const refs = [...columns.flat(), ...independent];
	const repository = view.repository ?? project;
	const cycles = repository.projects?.length ? dependencyGraph(repository, {
		plan: null,
		showsMerged: true
	}).cycles.filter((cycle) => cycle.some((ref) => refs.includes(ref))) : graph.cycles;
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
		if (isSearching && found.has(ref)) return "match";
		if (chain !== null) return chain.before.has(ref) ? "before" : chain.after.has(ref) ? "after" : "apart";
		return isSearching ? "apart" : null;
	};
	const nodeOf = (ref) => slices.get(ref);
	const progress = plan === null ? void 0 : planProgress(project).find(({ name }) => name === plan);
	const scope = progress?.title ?? plan ?? (showsMerged ? "All plans" : "All open plans");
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
						progress === void 0 ? null : ` · ${String(progress.merged)}/${String(progress.total)} merged`,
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
					return slice === void 0 ? null : import_jsx_runtime.jsx(Node$1, {
						external: graph.external.get(ref),
						relation: relationOf(ref),
						slice,
						view
					}, ref);
				})
			})] }),
			import_jsx_runtime.jsx(InWords, {
				graph,
				nodeOf,
				project: repository
			})
		]
	});
}
function Legend() {
	return import_jsx_runtime.jsx("p", {
		className: "flex items-center gap-4 text-xs text-sub",
		children: [[
			"Merged",
			"stroke-mint",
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
var WIDTH = 12.25;
var HEIGHT = 5.625;
var WAIT_HEIGHT = 7.75;
var GAP_X = 3;
var GAP_Y = .625;
function Columns({ graph, view, nodeOf, relationOf }) {
	const { columns, edges, external } = graph;
	const checks = useCheckRefs(view.project.id);
	const now = useActivityNow();
	const childRefs = new Set(view.project.tasks.filter((task) => isVerifiedChild(task, now)).map((task) => task.sliceRef));
	const rowHeights = [];
	for (const column of columns) column.forEach((ref, row) => {
		if (checks.has(ref) || childRefs.has(ref) || external.has(ref)) rowHeights[row] = WAIT_HEIGHT;
		else rowHeights[row] ??= HEIGHT;
	});
	const chosen = useSelectedSlice();
	const refs = columns.flat();
	const [last, setLast] = import_react.useState(null);
	const keys = import_react.useId();
	const entry = [last, chosen].find((ref) => ref !== null && refs.includes(ref)) ?? refs[0];
	const area = import_react.useRef(null);
	const grid = import_react.useRef(null);
	const [laidOutRows, setLaidOutRows] = import_react.useState([]);
	import_react.useLayoutEffect(() => {
		const element = grid.current;
		if (!element) return;
		const measure = () => {
			const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
			const heights = getComputedStyle(element).gridTemplateRows.split(" ").map((track) => Number.parseFloat(track) / rem);
			if (!heights.every(Number.isFinite)) return;
			setLaidOutRows((previous) => heights.length === previous.length && heights.every((height, row) => height === previous[row]) ? previous : heights);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		for (const cell of element.children) if (cell instanceof HTMLElement) observer.observe(cell);
		return () => {
			observer.disconnect();
		};
	}, [columns]);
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
			id: keys,
			children: "Left goes to what a slice waits for, and Right to what waits for it. Up and Down stay in the column. Enter shows the slice."
		}), import_jsx_runtime.jsxs("div", {
			ref: grid,
			"aria-describedby": keys,
			"aria-label": "Dependency graph",
			className: "relative grid w-max",
			role: "group",
			style: {
				gridTemplateColumns: `repeat(${String(columns.length)}, ${String(WIDTH)}rem)`,
				gridTemplateRows: rowHeights.map((height) => `minmax(${String(height)}rem, auto)`).join(" "),
				gap: `${String(GAP_Y)}rem ${String(GAP_X)}rem`,
				paddingRight: `${String(GAP_X)}rem`
			},
			children: [import_jsx_runtime.jsx(Links, {
				columns,
				edges,
				rowHeights: laidOutRows.length === rowHeights.length ? laidOutRows : rowHeights,
				relationOf
			}), columns.flatMap((column, x) => column.map((ref, y) => {
				const slice = nodeOf(ref);
				return slice === void 0 ? null : import_jsx_runtime.jsx("div", {
					className: "flex",
					style: { gridArea: `${String(y + 1)} / ${String(x + 1)}` },
					children: import_jsx_runtime.jsx(Node$1, {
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
function Links({ columns, edges, rowHeights, relationOf }) {
	let top = 0;
	const centers = [];
	for (const height of rowHeights) {
		centers.push(top + height / 2);
		top += height + GAP_Y;
	}
	const places = new Map(columns.flatMap((column, x) => column.map((ref, y) => [ref, {
		x: x * 15.25,
		y: centers[y] ?? 0
	}])));
	const width = columns.length * 15.25;
	const height = top - GAP_Y;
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
				className: isApart ? "stroke-edge-strong text-edge-strong" : merged ? "stroke-mint text-mint" : "stroke-amber text-amber",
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
function Node$1({ slice, view, relation, external = [], tabIndex = 0, onFocus }) {
	const area = useProjectArea();
	const repository = view.repository ?? view.project;
	const own = projectIn(repository, { sliceRef: slice.ref });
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
			import_jsx_runtime.jsxs("span", {
				className: "shrink-0 truncate font-mono text-xs text-dim",
				children: [slice.ref, area === null && repository.projects?.length ? ` · ${areaName(own ?? "")}` : ""]
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "line-clamp-2 shrink-0 text-compact/[1.25] font-semibold wrap-anywhere",
				children: slice.title
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "mt-auto flex flex-wrap items-center gap-1",
				children: [import_jsx_runtime.jsx(StatusTag, {
					project: view.project,
					slice,
					knowsReadiness: view.knowsReadiness
				}), import_jsx_runtime.jsx(SliceBadges, {
					project: view.project,
					slice: slice.ref
				})]
			}),
			external.length === 0 ? null : import_jsx_runtime.jsxs("span", {
				className: "truncate text-2xs text-sub",
				children: [
					" ",
					"Also waits for ",
					external.map(({ ref, merged }) => {
						const other = projectIn(repository, { sliceRef: ref });
						return `${ref}${repository.projects?.length && own !== other ? ` · ${areaName(other ?? "")}` : ""} (${merged ? "merged" : "waiting"})`;
					}).join(", ")
				]
			}),
			words === null ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only",
				children: [". ", words]
			})
		]
	});
}
function InWords({ graph: { columns, independent, edges, external }, nodeOf, project }) {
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
							children: all.length === 0 ? "waits for nothing." : `waits for ${all.map((one) => {
								const area = dependencyArea(project, ref, one.ref);
								return `${one.ref}${area === null ? "" : ` in ${area}`} (${one.merged ? "merged" : "not merged yet"})`;
							}).join(", ")}.`
						})
					]
				}, ref);
			})
		})]
	});
}
// client/plans/shared-slice-screen.tsx
function SharedSliceScreen() {
	const { project, of, plan, slice } = useParameters();
	const owner = useReceiverPlans().find((row) => row.project.id === (project ?? of));
	const source = owner === void 0 ? null : receiverPresentation(owner);
	const selected = source?.project.slices.find((row) => row.ref === slice && (plan === null || row.plan === plan));
	return import_jsx_runtime.jsxs(Screen, {
		place: owner?.project.name ?? null,
		title: "Slice",
		children: [owner?.detailNotice && import_jsx_runtime.jsx("p", {
			className: "mb-2 text-sub",
			role: "status",
			children: owner.detailNotice
		}), owner?.detailLoading && selected === void 0 ? import_jsx_runtime.jsx(Loading, { children: "Loading the shared slice" }) : source === null || selected === void 0 ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(OpenOnPC, {}),
			icon: "list",
			title: "Slice summary unavailable",
			children: "No permitted slice summary matches this selection."
		}), owner && slice ? import_jsx_runtime.jsx(SliceChecks, {
			project: owner.project.id,
			slice
		}) : null] }) : import_jsx_runtime.jsx("div", {
			className: "max-w-160 rounded-xl border border-edge bg-surface p-3.5",
			children: source.hasPlanDetails ? import_jsx_runtime.jsx(SliceLinks, {
				shown: selected.ref,
				standalone: true,
				children: import_jsx_runtime.jsx(SliceCard$1, {
					isShown: true,
					slice: selected,
					standalone: true,
					view: {
						...source,
						plan: selected.plan,
						showsMerged: true,
						query: "",
						status: null
					}
				})
			}) : import_jsx_runtime.jsx(SharedSliceDetail, {
				owner: source.project,
				slice: selected,
				standalone: true,
				children: import_jsx_runtime.jsx(EvidenceDetails, {
					project: source.project,
					slice: selected.ref
				})
			})
		})]
	});
}
// client/plans/index.tsx
function PlansScreen() {
	const isPhone = useIsPhone();
	if (useProjectArea() !== null) return import_jsx_runtime.jsx(PlanSummaryScreen, {});
	return PAGE.isReceiver ? import_jsx_runtime.jsx(SharedPlansOverview, {}) : isPhone ? import_jsx_runtime.jsx(PhonePlans, {}) : import_jsx_runtime.jsx(Overview, {});
}
function PlanSummaryScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		shownIn: (view) => slicesOf(view.project, view.plan),
		title: "Plan",
		children: (view) => import_jsx_runtime.jsx(PlanOutline, { ...view })
	});
}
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
function Card({ title, about, aside = null, children }) {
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
function Tag({ tone, children }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-flex flex-none items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${TONES[tone]}`,
		children
	});
}
// client/insights/learning.tsx
function LearningResults({ learning }) {
	const { enabled, chosen, total, groups, problem } = learning;
	return import_jsx_runtime.jsxs(Card, {
		about: "How often each model's work was accepted at the first try. Models are compared only within the same kind of work. This does not say which model can run now.",
		aside: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [problem !== null ? import_jsx_runtime.jsx(Tag, {
			tone: "waiting",
			children: "Cannot be read"
		}) : enabled ? import_jsx_runtime.jsx(Tag, {
			tone: "good",
			children: "Recording"
		}) : import_jsx_runtime.jsx(Tag, {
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
			import_jsx_runtime.jsx(Tag, {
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
	return import_jsx_runtime.jsx(Card, {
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
								isDefault ? import_jsx_runtime.jsx(Tag, {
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
	return import_jsx_runtime.jsxs(Card, {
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
			import_jsx_runtime.jsxs(Row$1, {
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
			import_jsx_runtime.jsx(Row$1, {
				name: "Timed rules",
				children: timed.length === 0 ? "None" : timed.map(({ from, left }) => import_jsx_runtime.jsx("p", { children: left === null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx(Tag, {
						tone: "plain",
						children: "Ended"
					}),
					" ",
					import_jsx_runtime.jsx(From, { children: from })
				] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx(Tag, {
						tone: "waiting",
						children: `${longDuration(left)} left`
					}),
					" ",
					import_jsx_runtime.jsx(From, { children: from })
				] }) }, from))
			}),
			import_jsx_runtime.jsx(Row$1, {
				name: "Must match",
				children: import_jsx_runtime.jsx(Sources, {
					none: "Nothing",
					sources: pins
				})
			}),
			import_jsx_runtime.jsx(Row$1, {
				name: "Allowed",
				children: import_jsx_runtime.jsx(Sources, {
					none: "Every route",
					sources: allowed
				})
			}),
			import_jsx_runtime.jsx(Row$1, {
				name: "Preferred",
				children: import_jsx_runtime.jsx(Sources, {
					none: "No order",
					sources: preferred
				})
			}),
			import_jsx_runtime.jsx(Row$1, {
				name: "Paid use",
				children: paid
			}),
			import_jsx_runtime.jsx(Row$1, {
				name: "Highest cost",
				children: maxCost
			})
		]
	});
}
function Row$1({ name, children }) {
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
	return import_jsx_runtime.jsx(Screen, {
		title: "Insights",
		children: PAGE.isReceiver ? import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(OpenOnPC, {}),
			icon: "insights",
			title: "Insights are available on the source PC",
			children: "Routing policy, learning and model history stay on the machine that recorded them."
		}) : import_jsx_runtime.jsx(LocalInsights, {})
	});
}
function LocalInsights() {
	const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "The insights",
		children: ({ learning, policy, profiles }) => import_jsx_runtime.jsxs("div", {
			className: "grid items-start gap-3.5 min-[1041px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]",
			children: [import_jsx_runtime.jsx(LearningResults, { learning }), import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-3.5",
				children: [import_jsx_runtime.jsx(RoutingPolicy, { policy }), import_jsx_runtime.jsx(ModelProfiles, { profiles })]
			})]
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
function headingLink({ link, address: { projectId, plan, worktree } }, anchor) {
	return link("/plan", {
		project: projectId,
		plan,
		worktree
	}) + anchorLink(anchor);
}
function planLink({ project, link, address: { worktree } }, plan, slice = null) {
	const versions = project.planVersions.filter((version) => version.plan === plan);
	if (versions.length === 0) return null;
	const isInWorktree = versions.some(({ source }) => source.kind === "worktree" && source.id === worktree);
	return link("/plan", {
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
	if (state === "not kept" || state === "superseded") return "not-started";
	if (questions.has(ref)) return "waiting";
	const slice = project.slices.find((one) => one.ref === ref);
	if (!slice) return state === "in progress" ? "unknown" : "not-started";
	const { stage } = currentStage(project, {
		...slice,
		state
	});
	return stage === "closed" ? "not-started" : stage;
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
	return nodes.map((node, index) => import_jsx_runtime.jsx(Node, {
		node,
		view
	}, index));
}
function Node({ node, view }) {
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
var link = "text-mint underline decoration-mint/40 underline-offset-2 hover:decoration-mint";
function PlanLink({ target, view, children }) {
	switch (target.to) {
		case "web": return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("a", {
				className: link,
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
		className: link,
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
		className: link,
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
			children: [import_jsx_runtime.jsxs(Row, {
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
			return header === void 0 ? import_jsx_runtime.jsx(Row, {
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
			}) : import_jsx_runtime.jsx(SliceCard, {
				block,
				header,
				view
			});
		}
		case "paragraph":
		case "item": return import_jsx_runtime.jsx(Row, {
			block,
			view,
			children: import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx(Words, {
				nodes: block.text,
				view
			}) })
		});
		case "code": return import_jsx_runtime.jsx(Row, {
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
		case "html": return import_jsx_runtime.jsxs(Row, {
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
		case "table": return import_jsx_runtime.jsx(Row, {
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
function SliceCard({ block, header, view }) {
	const linkTo = useProjectLink();
	const isPhone = useIsPhone();
	const { slice, status } = header;
	const question = view.questions.get(slice.ref);
	const project = view.project.id;
	return import_jsx_runtime.jsx(Row, {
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
						}), import_jsx_runtime.jsxs("div", {
							className: "mt-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-sub phone:mt-0 phone:w-full phone:text-compact",
							children: [import_jsx_runtime.jsx("span", { children: question?.label ?? status }), view.source.kind === "default" && import_jsx_runtime.jsx(SliceBadges, {
								project: view.project,
								slice: slice.ref
							})]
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
	const area = dependencyArea(view.project, header.slice.ref, text);
	const address = dependencyLink(view, header, text);
	if (address === null) return text;
	return import_jsx_runtime.jsxs(Link, {
		className: "text-mint hover:underline",
		preventScrollReset: address.includes("#"),
		to: address,
		children: [text, area === null ? "" : ` in ${area}`]
	});
}
var row = "group relative my-0.5 -mr-11 rounded-lg border-l-2 py-1 pr-11 scroll-mt-4 phone:-mr-4 phone:scroll-mt-32 phone:rounded-none phone:border-l-3 phone:py-1.5 phone:pr-4";
var edge = "-ml-3 pl-2.5 phone:-ml-4 phone:pl-3.25";
var bulletEdge = "-ml-8 pl-7.5 phone:-ml-9 phone:pl-8.25";
var numberEdge = "-ml-10 pl-9.5 phone:-ml-11 phone:pl-10.25";
function Row({ block, view, margin = edge, className = "", children }) {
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
function stateOf(comments, isDraft) {
	if (isDraft) return "Not sent";
	const states = new Set(comments.map(({ state }) => state));
	return Object.entries(STATES$1).find(([state]) => [...states].some((one) => one === state))?.[1] ?? null;
}
function CommentLink({ block, comments, isDraft, view }) {
	const id = paragraphId(block.paragraph);
	const state = stateOf(comments, isDraft);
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
		const text = this.#storage.getItem(nameOf(place));
		return text === null ? null : parse(text);
	}
	save(draft) {
		try {
			this.#storage.setItem(nameOf(draft), JSON.stringify(draft));
		} catch {
			return false;
		}
		this.#tell();
		return true;
	}
	delete(place, id) {
		if (this.find(place)?.id !== id) return;
		this.#storage.removeItem(nameOf(place));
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
function nameOf({ projectId, plan, worktree, paragraph }) {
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
	const linkTo = useProjectLink();
	const isPhone = useIsPhone();
	const { document } = view.outline;
	const state = document.state === null ? null : STATES[document.state];
	const merged = document.slices.filter((slice) => slice.state === "merged").length;
	const refs = new Set(view.project.slices.filter((slice) => slice.plan === view.address.plan).map((slice) => slice.ref));
	const machines = [...new Set(view.project.tasks.filter((task) => isRunning(task) && (task.planKey === view.address.plan || task.sliceRef !== null && refs.has(task.sliceRef))).map(taskMachineLabel).filter((label) => label !== null))];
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
					machines.map((machine) => import_jsx_runtime.jsx("bdi", { children: machine }, machine)),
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
	const linkTo = useProjectLink();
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
	return PAGE.isReceiver ? import_jsx_runtime.jsx(PlanSummaryScreen, {}) : import_jsx_runtime.jsx(LocalPlan, {});
}
function LocalPlan() {
	const { project: id, plan: requested, slice, worktree, comment } = useParameters();
	const location = useLocation();
	const project = useProject(id)?.data;
	const inbox = useInbox();
	if (useProjectArea() !== null && requested === null && slice === null) return import_jsx_runtime.jsx(PlanSummaryScreen, {});
	const noPlan = import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "document",
			title: "No plan is open",
			children: "Choose a project, and then one of its plans."
		})
	});
	if (id === null || requested === null && slice === null) return noPlan;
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
	const plan = requested ?? project.slices.find((row) => row.ref === slice)?.plan;
	if (plan === void 0) return noPlan;
	const versions = project.planVersions.filter((version) => version.plan === plan);
	const isKnown = inbox?.data.replies.some((reply) => reply.id === comment && reply.target.kind === "paragraph" && reply.target.projectId === id && reply.target.plan === plan) ?? false;
	const state = location.state;
	const defaultOnly = worktree === null && typeof state === "object" && state !== null && "defaultOnly" in state && state.defaultOnly === true;
	const matched = findVersion(versions, plan, worktree);
	const version = defaultOnly && matched?.source.kind !== "default" ? void 0 : matched ?? (isKnown ? versions[0] : void 0);
	if (version === void 0) return import_jsx_runtime.jsx(Gone, {
		project,
		versions: defaultOnly ? [] : versions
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
	const linkTo = useProjectLink();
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
	const link = useProjectLink();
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
		link,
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
export { GraphScreen as a, dependencyGraph as c, CheckStatus as d, CheckSummaryProvider as f, SharedSliceScreen as i, gitHubLink as l, InsightsScreen as n, BoardScreen as o, useCheckSummaries as p, PlansScreen as r, ListScreen as s, PlanScreen as t, SliceChecks as u };
