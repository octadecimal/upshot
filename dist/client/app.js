import { n as __toESM } from "./rolldown-runtime.js";
import { $ as ConnectionStatus, $n as startKindSchema, $t as useReceiverQuestions, A as areaMark, An as useTimelineHistory, Ar as isLongWait, At as Sheet, B as dependencyArea, Bi as installWorker, Bn as replySchema, Br as modelName, Bt as Button, Cn as useProject, Cr as previewLanes, Ct as EmptyState, D as Screen, Dn as useReceiverWorkspace, Dr as workIn, Dt as SaveStatus, En as useQuota, Er as viewOf, Et as Notice$1, Fn as CLOSED_BY_PERSON, Ft as StageMark, G as slicePlan, Gn as choiceKindSchema, Gr as workSpansOf, H as narrowInbox, Hi as unsubscribeAlerts, Hn as LONGEST_TEXT, Hr as spanOf, Ht as buttonClass, In as closeRequestSchema, Ir as MINUTE, It as isLow, J as placingOf, Jn as hubThreadsSchema, Jt as useReceiverPlans, K as unplacedThings, Kn as demoT3Schema, Kr as openQuestions, Kt as useSliceSubagents, L as areaForPlan, Ln as dismissRequestSchema, Lr as isRunning, Lt as providerName, M as entriesOf, Mn as ConnectionProblem, Mr as phaseOf, Mt as Meter, N as useProjectArea, Ni as findVersion, Nn as ask, Nr as waitedFor, Nt as ProviderMark, O as OpenOnPC, On as useServer, Or as foldedTask, Ot as Popover, P as useProjectLink, Pr as DAY, Pt as ReplyMark, Q as ConnectionSheet, Qn as startAnswerSchema, Qt as receiverQuestions, R as areaForQuestion, Rn as hasNoResult, Rr as isSession, Si as poolState, Sn as useProgress, Sr as isInside, St as Tabs, Ti as windowName, Tn as useProjects, Tr as timelineOf, Tt as Loading, U as narrowProject, Un as THREADS_PATH, Ur as timeOf, Ut as iconButtonClass, V as listedArea, Vi as loadNewVersion, Vn as buildableSlice, Vr as providerOf, Vt as IconButton, Wn as buildSentence, Wr as uniteSpans, Wt as Icon, X as useFirstView, Xn as lookAnswerSchema, Xr as milestonesIn, Xt as receiverPlanRows, Yn as inThreadRepository, Yr as cluster, Yt as excerptTitle, Z as ConnectionButton, Zn as pressAnswerSchema, Zt as questionCountLabel, _ as quietHours, _n as useLastContact, _r as rightNow, _t as clockTime, a as approvalWords, ai as isCurrentMemberBlocker, an as useAnswer$1, at as replacingState, bi as bindingWindow, bn as useOverview, br as flatSlices, bt as Choice, c as ITEMS_PATH, cn as useConnection, cr as changePage, ct as usePath, d as attachAnswerSchema, dn as useGeneral, dr as taskMachineLabel, dt as SignInGate, ei as questionSourceKey, en as setHistoryProject, er as threadMessagesSchema, et as RECEIVER_PARENTS, f as hubItemsSchema, fn as useHistorySources, fr as concurrencyIn, ft as startSignIn, g as alertTarget, gn as useIsDemo, gr as zoomedTo, h as alertSettings, hn as useIsConnected, hr as windowOf, ht as SnapshotReadAt, i as REPLIES_PATH, ii as actionLabel, in as unpackHistory, ir as detailGraph, it as parentOf, j as areaName, jn as shownZone, jr as phaseDuration, jt as LiveDot, k as ProjectFilter, kr as isClosed, kt as Dialog, ln as useDataTime, lr as changeRead, lt as useSheet, m as ALERT_PATH, mn as useInbox, mr as ticksIn, mt as QuestionCoverage, n as post, ni as snapshotViewKey, nr as titleOf$2, nt as isReceiverPath, o as replyAnswerSchema, on as onForget, or as COMPANION_CHANGES, ot as useIsPhone, p as keptAnswerSchema, pn as useHub, pr as panned, q as placeByEvidence, qn as hubStartsSchema, qr as waitingLabel, qt as useVerifiedChild, r as sendWords, ri as withoutActionCopies, rt as linkTo, s as replyPressSchema, sn as useActivityNow, sr as COMPANION_POSITION_PREFIX, st as useParameters, t as isSame, ti as reportIsRecent, tn as HISTORY_AGE, tr as threadsSwitchSchema, tt as isCompanionPath, ur as receiverActivityCoverage, ut as OpenCommand, v as subscription, vn as useNow, vt as longDuration, wn as useProjectSnapshot, wr as runningNow, wt as ErrorState, xi as describeReaderProblem, xn as usePhoneHub, xr as isAtWork, xt as Tab, y as needsYou, yn as useOldProjects, yr as earliestIn, yt as shortDuration, z as areaForTimelineItem, zi as PAGE, zn as replyBodySchema, zr as lastNote, zt as Field } from "./base.js";
import { r as require_react, t as require_client } from "./react-dom.js";
import { a as useSearchParams, c as RouterProvider, d as useNavigationType, f as Action, i as createBrowserRouter, l as useLocation, n as Link, o as Navigate, r as ScrollRestoration, s as Outlet, t as BrowserRouter, u as useNavigate } from "./router.js";
import { a as subagentWords, c as SettingsScreen, i as useCachedTime, l as RetrieverLink, n as RunningScreen, o as useRunningSubagents, r as RunningTabs, s as ReceiverAdmin, t as RunningPanel } from "./settings.js";
import { a as GraphScreen, c as dependencyGraph, d as CheckStatus, f as CheckSummaryProvider, i as SharedSliceScreen, l as gitHubLink, n as InsightsScreen, o as BoardScreen, p as useCheckSummaries, r as PlansScreen, s as ListScreen, t as PlanScreen, u as SliceChecks } from "./plans.js";
import { h as object, i as useHookstate, n as require_jsx_runtime, r as hookstate, s as array, u as int, w as uuid, y as string } from "./vendor.js";
// client/companion/activity.ts
var import_react = __toESM(require_react(), 1);
var import_client = require_client();
function companionActivity(projects) {
	const groups = projects.map((project) => ({
		project,
		tasks: project.tasks?.filter(isRunning) ?? [],
		waits: project.sharing?.waits ?? [],
		complete: project.state === "available" && project.activeCount.coverage === "complete"
	}));
	const sources = projects.flatMap((project) => (project.sharing?.sources ?? []).map((source) => ({
		...source,
		project
	})));
	const complete = groups.length > 0 && groups.every((group) => group.complete);
	return {
		groups,
		sources,
		complete,
		current: projects.some((project) => project.sharing?.activityCoverage === "complete" || project.sharing?.activityCoverage === "partial"),
		count: complete ? groups.reduce((count, row) => count + row.tasks.length, 0) : null,
		off: sources.length > 0 && sources.every((row) => row.status === "sharing off")
	};
}
// client/companion/alerts.tsx
var import_jsx_runtime = require_jsx_runtime();
var denied = "Notifications are blocked. Allow them in browser settings before enabling alerts.";
var unavailable = "Alerts are unavailable in this browser. Try a supported browser or install Companion on your home screen.";
var problem = "Could not update alerts. Check your connection and try again.";
var supported = () => location.protocol === "https:" && "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;
async function manager() {
	return (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager;
}
function save$1(change) {
	return ask("POST", ALERT_PATH, alertSettings, change, void 0, "optional");
}
async function enable(settings) {
	if (Notification.permission === "denied" || await Notification.requestPermission() !== "granted") return null;
	const push = await manager();
	if (!push) throw new Error();
	const key = Uint8Array.from(atob(settings.publicKey.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
	const previous = await push.getSubscription();
	if (previous) {
		const priorKey = new Uint8Array(previous.options.applicationServerKey ?? new ArrayBuffer(0));
		if (settings.status === "expired" || priorKey.length !== key.length || priorKey.some((byte, i) => byte !== key[i])) await previous.unsubscribe();
	}
	const current = await push.subscribe({
		userVisibleOnly: true,
		applicationServerKey: key
	});
	const parsed = subscription.safeParse(current.toJSON());
	if (!parsed.success) {
		await current.unsubscribe();
		throw new Error(unavailable);
	}
	return save$1({
		action: "enable",
		subscription: parsed.data
	});
}
async function disable() {
	const saved = await save$1({ action: "disable" });
	await unsubscribeAlerts();
	return saved;
}
function useAlerts() {
	const [settings, setSettings] = import_react.useState();
	const [message, setMessage] = import_react.useState("");
	const [pending, setPending] = import_react.useState(false);
	import_react.useEffect(() => {
		const controller = new AbortController();
		ask("GET", ALERT_PATH, alertSettings, void 0, controller.signal, "optional").then(async (saved) => {
			const active = supported() && saved.status === "enabled" ? await (await manager())?.getSubscription() : null;
			if (controller.signal.aborted) return;
			if (saved.status === "enabled" && (!active || (active.expirationTime ?? 1e400) <= Date.now())) setSettings({
				...saved,
				status: "expired"
			});
			else setSettings(saved);
		}).catch(() => {
			if (!controller.signal.aborted) setMessage("Could not check alerts. Reopen Receiver to retry.");
		});
		return () => {
			controller.abort();
		};
	}, []);
	function run(work) {
		if (pending) return;
		setPending(true);
		setMessage("");
		work().then((result) => {
			if (result) {
				setSettings(result);
				setMessage(result.status === "enabled" ? "Alert settings saved." : "Alerts disabled.");
			} else setMessage("Permission was not granted. Alerts are off.");
		}).catch((error) => {
			setMessage(error instanceof Error && error.message === unavailable ? unavailable : problem);
		}).finally(() => {
			setPending(false);
		});
	}
	return {
		settings,
		message,
		pending,
		run,
		setMessage
	};
}
function AlertSettingsCard() {
	if (PAGE.isReceiverDemo) return null;
	return import_jsx_runtime.jsx(DeviceAlerts, {});
}
function DeviceAlerts() {
	const { settings, message, pending, run, setMessage } = useAlerts();
	const enabled = settings?.status === "enabled";
	const blocked = !supported() ? unavailable : Notification.permission === "denied" ? denied : null;
	return import_jsx_runtime.jsxs("section", {
		className: "comp-card comp-pad flex flex-col gap-3",
		"aria-label": "Blocker alerts",
		children: [
			import_jsx_runtime.jsxs("h2", { children: ["Blocker alerts · ", settings ? enabled ? "On" : settings.status === "expired" ? "Expired" : "Off" : "Checking"] }),
			import_jsx_runtime.jsx("p", { children: "Get alerts on this device for new blockers. Existing requests stay in Needs you. Your browser’s external push service delivers a generic alert. Work details stay private. Delivery can be late or missed. Sent alerts cannot reliably be recalled." }),
			blocked ? import_jsx_runtime.jsx("p", { children: blocked }) : null,
			settings?.status === "expired" ? import_jsx_runtime.jsx("p", { children: "Enable alerts again to renew this subscription." }) : null,
			settings && !enabled && !blocked ? import_jsx_runtime.jsx(Button, {
				tone: "primary",
				pending,
				onClick: () => {
					run(() => enable(settings));
				},
				children: "Enable alerts"
			}) : null,
			settings && settings.status !== "off" ? import_jsx_runtime.jsx(Button, {
				pending,
				onClick: () => {
					run(disable);
				},
				children: "Disable alerts"
			}) : null,
			settings && enabled ? import_jsx_runtime.jsx("form", {
				className: "flex flex-col gap-2",
				onSubmit: (event) => {
					event.preventDefault();
					const fields = new FormData(event.currentTarget);
					const parsed = quietHours.safeParse(Object.fromEntries(fields));
					if (!parsed.success) {
						setMessage("Choose different start and end times and a valid time zone.");
						return;
					}
					run(() => save$1({
						action: "quiet",
						quiet: parsed.data
					}));
				},
				children: import_jsx_runtime.jsxs("details", {
					open: settings.quiet !== null,
					children: [import_jsx_runtime.jsxs("summary", {
						className: "cursor-pointer py-3",
						children: ["Quiet hours · ", settings.quiet ? "On" : "Off"]
					}), import_jsx_runtime.jsxs("div", {
						className: "flex flex-col gap-2",
						children: [
							import_jsx_runtime.jsxs("label", { children: ["From ", import_jsx_runtime.jsx("input", {
								className: "min-h-11",
								type: "time",
								name: "start",
								required: true,
								defaultValue: settings.quiet?.start ?? "22:00"
							})] }),
							import_jsx_runtime.jsxs("label", { children: ["Until ", import_jsx_runtime.jsx("input", {
								className: "min-h-11",
								type: "time",
								name: "end",
								required: true,
								defaultValue: settings.quiet?.end ?? "07:00"
							})] }),
							import_jsx_runtime.jsxs("label", { children: ["Time zone ", import_jsx_runtime.jsx("select", {
								className: "min-h-11 max-w-full bg-panel",
								name: "zone",
								defaultValue: settings.quiet?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
								children: [...new Set([
									settings.quiet?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
									"UTC",
									...Intl.supportedValuesOf("timeZone")
								])].map((zone) => import_jsx_runtime.jsx("option", { children: zone }, zone))
							})] }),
							import_jsx_runtime.jsx(Button, {
								type: "submit",
								pending,
								children: "Save quiet hours"
							}),
							settings.quiet ? import_jsx_runtime.jsx(Button, {
								pending,
								onClick: () => {
									run(() => save$1({
										action: "quiet",
										quiet: null
									}));
								},
								children: "Turn off quiet hours"
							}) : null
						]
					})]
				})
			}) : import_jsx_runtime.jsx("p", { children: "Quiet hours are optional and off by default." }),
			import_jsx_runtime.jsx("p", {
				role: "status",
				children: message
			})
		]
	});
}
function AlertLink({ connected }) {
	const [search] = useSearchParams();
	const ref = search.get("alert");
	if (!ref || PAGE.isReceiverDemo) return null;
	return connected ? import_jsx_runtime.jsx(Target, { token: ref }, ref) : import_jsx_runtime.jsx("p", {
		role: "status",
		children: "Offline or disconnected. Reconnect to check this alert."
	});
}
function Target({ token }) {
	const workspace = useReceiverWorkspace();
	const [target, setTarget] = import_react.useState();
	import_react.useEffect(() => {
		const controller = new AbortController();
		ask("POST", ALERT_PATH, alertTarget, {
			action: "resolve",
			ref: token
		}, controller.signal, "optional").then((result) => {
			if (!controller.signal.aborted) setTarget(result);
		}).catch(() => {
			if (!controller.signal.aborted) setTarget("failed");
		});
		return () => {
			controller.abort();
		};
	}, [token, workspace]);
	if (target === "failed") return import_jsx_runtime.jsx("p", {
		role: "status",
		children: "Could not check this alert. Check your connection. Companion will retry."
	});
	const row = workspace?.actions?.find((row) => row.id === target?.id && row.project === target.project);
	const resolved = target?.state === "resolved" || row && row.revision === target?.revision && row.state !== "open";
	const current = target?.state === "open" && row && isCurrentMemberBlocker(row, workspace?.now ?? 1e400);
	return import_jsx_runtime.jsx("section", {
		className: "comp-card comp-pad mb-3 wrap-anywhere",
		role: "status",
		children: target === void 0 ? "Checking this alert…" : resolved ? "This request has been resolved." : target && !workspace?.actions ? "Checking this alert…" : row?.request.actor !== "member" || !row.request.blocks ? "This request is unavailable." : row.revision !== target?.revision ? "Checking this alert…" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsxs("h2", { children: [
				current ? "Blocked on you" : "Open at last report",
				" · ",
				row.text
			] }),
			current ? null : import_jsx_runtime.jsx("p", { children: "The source may be offline. This request is unconfirmed." }),
			import_jsx_runtime.jsx("p", { children: row.request.reason }),
			import_jsx_runtime.jsxs("p", { children: ["Revision ", import_jsx_runtime.jsx("bdi", { children: row.request.revision })] }),
			import_jsx_runtime.jsxs("p", { children: [
				"Respond in the ",
				row.replyIn === "chat" ? "original chat" : "Dashboard inbox",
				" on ",
				import_jsx_runtime.jsx("bdi", { children: row.source }),
				"."
			] })
		] })
	});
}
// client/companion/blockers.tsx
function actionKey(row) {
	return row.project + "/" + row.id;
}
function selectActions(rows, workspace, now) {
	const deadlines = new Map(workspace?.snapshots.flatMap((row) => row.kind === "questions" && row.expiresAt > now ? row.questions.map((question) => [row.project + "/" + row.source + "/" + question.id, question.deadline]) : []));
	const all = [...Map.groupBy(rows, actionKey).values()].flatMap((group) => {
		const row = group.toSorted((a, b) => b.revision - a.revision || b.confirmedUntil - a.confirmedUntil)[0];
		if (!row || row.expiresAt <= now) return [];
		return [{
			row,
			deadline: deadlines.get(row.project + "/" + row.source + "/" + row.legacyId) ?? null
		}];
	});
	const blockers = all.filter(({ row }) => isCurrentMemberBlocker(row, now)).sort((a, b) => (a.deadline ?? Number.MAX_SAFE_INTEGER) - (b.deadline ?? Number.MAX_SAFE_INTEGER) || a.row.askedAt - b.row.askedAt);
	const blocked = new Set(blockers.map(({ row }) => actionKey(row)));
	return {
		blockers,
		others: all.filter(({ row }) => !blocked.has(actionKey(row)))
	};
}
function projectNames(projects, plans) {
	const byId = new Map(plans.map((row) => [row.project.id, row]));
	return new Map(projects.map((project) => {
		const row = byId.get(project.id);
		return [project.id, {
			name: project.name,
			titles: new Map(row ? receiverPlanRows(row).slices.map((slice) => [slice.ref, slice.title]) : [])
		}];
	}));
}
function ActionCards({ rows, names, now, urgent = false }) {
	if (!rows.length) return null;
	return import_jsx_runtime.jsxs("section", {
		className: "comp-group",
		"aria-label": urgent ? "Blocked on you" : "Other action requests",
		children: [import_jsx_runtime.jsx("h2", {
			className: urgent ? "label text-amber" : "label",
			children: urgent ? `Blocked on you · ${String(rows.length)}` : "Other action requests"
		}), rows.map(({ row, deadline }) => {
			const project = names.get(row.project);
			const kind = row.request.kind === "test" ? "Hands-on test" : row.request.kind === "approval" ? "Approval" : "Decision";
			const first = row.request.slices[0];
			return import_jsx_runtime.jsxs("article", {
				className: `comp-card comp-work${urgent ? " comp-attention comp-blocker" : ""}`,
				children: [
					import_jsx_runtime.jsxs("div", {
						className: "comp-meta",
						children: [
							import_jsx_runtime.jsx("span", {
								className: urgent ? "text-amber" : void 0,
								children: urgent ? kind : actionLabel(row.state, false, row.confirmedUntil > now)
							}),
							project && import_jsx_runtime.jsx("bdi", { children: project.name }),
							import_jsx_runtime.jsxs("span", {
								className: "comp-time",
								children: [shortDuration(Math.max(0, now - row.askedAt)), " ago"]
							})
						]
					}),
					import_jsx_runtime.jsx("h3", {
						className: "comp-workname",
						children: row.text
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: row.request.reason
					}),
					import_jsx_runtime.jsxs("p", {
						className: "comp-small",
						children: [
							import_jsx_runtime.jsx("bdi", { children: row.source }),
							first === void 0 ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: project?.titles.get(first) ?? first })] }),
							deadline === null ? null : ` · Due ${clockTime(deadline, now)}`
						]
					}),
					first === void 0 ? null : import_jsx_runtime.jsx("div", {
						className: "comp-check",
						children: import_jsx_runtime.jsx(CheckStatus, {
							project: row.project,
							slice: first
						})
					}),
					import_jsx_runtime.jsxs("details", {
						className: "comp-action-details",
						children: [
							import_jsx_runtime.jsx("summary", { children: "What’s waiting?" }),
							import_jsx_runtime.jsx("p", { children: row.request.unlocks }),
							import_jsx_runtime.jsxs("p", {
								className: "comp-small",
								children: [
									kind,
									" · ",
									row.request.actor === "member" ? "You" : row.request.actor === "reviewer" ? "Reviewer" : "Another participant",
									" · ",
									import_jsx_runtime.jsx("bdi", { children: row.request.revision })
								]
							}),
							row.request.slices.length > 0 ? import_jsx_runtime.jsx("ul", { children: row.request.slices.map((ref) => import_jsx_runtime.jsxs("li", { children: [project?.titles.has(ref) ? import_jsx_runtime.jsxs(Link, {
								className: "comp-jump",
								to: linkTo("/slice", {
									project: row.project,
									slice: ref
								}),
								children: [
									project.titles.get(ref),
									" ",
									import_jsx_runtime.jsx(Icon, { name: "forward" })
								]
							}) : import_jsx_runtime.jsx("bdi", { children: ref }), import_jsx_runtime.jsx(CheckStatus, {
								project: row.project,
								slice: ref
							})] }, ref)) }) : null
						]
					}),
					row.state !== "open" || row.confirmedUntil <= now ? null : row.replyIn === "chat" ? import_jsx_runtime.jsx(CopyDirections, { row }) : import_jsx_runtime.jsxs(Link, {
						className: "comp-jump",
						to: linkTo("/question", {
							project: row.project,
							question: row.id
						}),
						children: [
							"View ",
							kind.toLowerCase(),
							import_jsx_runtime.jsx(Icon, { name: "forward" })
						]
					})
				]
			}, actionKey(row));
		})]
	});
}
function CopyDirections({ row }) {
	const directions = `On ${row.source}, open the original chat containing “${row.text}” (${row.request.revision}).`;
	const [copied, setCopied] = import_react.useState(false);
	return import_jsx_runtime.jsxs("details", {
		className: "comp-action-details",
		children: [
			import_jsx_runtime.jsx("summary", { children: "Original conversation" }),
			import_jsx_runtime.jsx("p", { children: directions }),
			window.isSecureContext ? import_jsx_runtime.jsx("button", {
				className: "comp-jump",
				type: "button",
				onClick: () => {
					navigator.clipboard.writeText(directions).then(() => setCopied(true), () => setCopied(false));
				},
				children: copied ? "Directions copied" : "Copy directions"
			}) : null
		]
	});
}
function FailedChecks({ names }) {
	const failed = [...useCheckSummaries().values()].filter((row) => names.has(row.project) && (row.outcomes?.failed ?? 0) > 0);
	if (!failed.length) return null;
	return import_jsx_runtime.jsxs("section", {
		className: "comp-group",
		"aria-label": "Failed checks",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Failed checks"
		}), failed.map((row) => import_jsx_runtime.jsxs("article", {
			className: "comp-card comp-work",
			children: [
				import_jsx_runtime.jsx("p", {
					className: "comp-small",
					children: import_jsx_runtime.jsx("bdi", { children: names.get(row.project)?.name })
				}),
				import_jsx_runtime.jsxs(Link, {
					className: "comp-jump",
					to: linkTo("/slice", {
						project: row.project,
						slice: row.ref
					}),
					children: [names.get(row.project)?.titles.get(row.ref) ?? row.ref, import_jsx_runtime.jsx(Icon, { name: "forward" })]
				}),
				import_jsx_runtime.jsx("div", {
					className: "comp-check",
					children: import_jsx_runtime.jsx(CheckStatus, {
						project: row.project,
						slice: row.ref
					})
				})
			]
		}, row.project + "/" + row.ref))]
	});
}
// client/companion/changes.tsx
var storageKey = (project) => COMPANION_POSITION_PREFIX + project;
function position(project) {
	try {
		return changeRead.shape.cursor.safeParse(localStorage.getItem(storageKey(project))).data ?? null;
	} catch {
		return null;
	}
}
function advancePosition(project, previous, cursor) {
	const stored = position(project);
	if (stored !== null && stored !== previous) return stored;
	try {
		localStorage.setItem(storageKey(project), cursor);
	} catch {}
	return cursor;
}
function description(row) {
	switch (row.kind) {
		case "request": return "New request";
		case "answered": return "Answered · Awaiting pickup";
		case "picked-up": return "Picked up";
		case "resumed": return "Work resumed";
		case "slice": return `${row.from} → ${row.to}`;
		case "checks": return row.state === "other" ? "Checks changed" : "Checks " + row.state;
	}
}
function SinceLastLook({ projects, now }) {
	const [counts, show] = import_react.useState(() => new Map());
	const update = import_react.useCallback((id, count, more) => {
		show((previous) => {
			const previousCount = previous.get(id);
			return previousCount?.count === count && previousCount.more === more ? previous : new Map(previous).set(id, {
				count,
				more
			});
		});
	}, []);
	if (!projects.size) return null;
	const readings = [...projects.keys()].flatMap((id) => counts.get(id) ?? []);
	const unread = readings.reduce((total, row) => total + row.count, 0);
	const more = readings.some((row) => row.more);
	return import_jsx_runtime.jsx("section", {
		className: "comp-card comp-pad comp-changes",
		"aria-label": "Since your last look",
		children: import_jsx_runtime.jsxs("details", { children: [
			import_jsx_runtime.jsxs("summary", { children: ["Since your last look", unread > 0 ? ` · ${String(unread)}${more ? "+" : ""}` : ""] }),
			import_jsx_runtime.jsx("p", {
				className: "comp-small",
				children: "Shared changes stay in receiver memory for up to 24 hours. Your place is saved on this device."
			}),
			[...projects].map(([id, project]) => import_jsx_runtime.jsx(ProjectChanges, {
				id,
				project,
				now,
				report: update
			}, id))
		] })
	});
}
function ProjectChanges({ id, project, now, report }) {
	const [cursor, move] = import_react.useState(() => position(id));
	const [response, show] = import_react.useState();
	import_react.useEffect(() => {
		let read;
		let timer;
		function stop() {
			read?.abort();
			clearTimeout(timer);
		}
		async function refresh() {
			stop();
			if (document.hidden) {
				show(void 0);
				report(id, 0, false);
				return;
			}
			const current = read = new AbortController();
			const page = await ask("POST", COMPANION_CHANGES, changePage.nullable(), {
				project: id,
				cursor
			}, current.signal, "optional").catch(() => null);
			if (current.signal.aborted) return;
			show({
				cursor,
				page
			});
			report(id, page?.rows.length ?? 0, page?.more ?? false);
			if (cursor === null && page) move(advancePosition(id, cursor, page.cursor));
			else timer = setTimeout(() => {
				refresh();
			}, 1e4);
		}
		const wake = () => {
			refresh();
		};
		const sync = (event) => {
			if (event.key === storageKey(id)) move(position(id));
		};
		wake();
		document.addEventListener("visibilitychange", wake);
		addEventListener("storage", sync);
		return () => {
			stop();
			document.removeEventListener("visibilitychange", wake);
			removeEventListener("storage", sync);
		};
	}, [
		id,
		cursor,
		report
	]);
	const page = response?.cursor === cursor ? response.page : void 0;
	return import_jsx_runtime.jsxs("div", {
		className: "comp-reading mt-3",
		children: [import_jsx_runtime.jsx("h3", { children: import_jsx_runtime.jsx("bdi", { children: project.name }) }), page === void 0 ? import_jsx_runtime.jsx("p", {
			className: "comp-small",
			children: "Checking for changes"
		}) : page === null ? import_jsx_runtime.jsx("p", {
			className: "comp-small",
			children: "Changes are unavailable."
		}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			page.gap ? import_jsx_runtime.jsx("p", {
				className: "comp-small text-amber",
				children: "Some changes are missing after a restart, a retention limit or a coverage gap."
			}) : null,
			page.partial ? import_jsx_runtime.jsx("p", {
				className: "comp-small text-amber",
				children: "Some sources could not report changes."
			}) : null,
			page.rows.length === 0 && !page.gap && !page.partial ? import_jsx_runtime.jsx("p", {
				className: "comp-small",
				children: "No changes since your last look."
			}) : null,
			page.rows.length > 0 ? import_jsx_runtime.jsx("ol", {
				className: "comp-divided",
				children: page.rows.map((row, index) => import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs("p", { children: [
					description(row),
					" · ",
					import_jsx_runtime.jsx("span", {
						className: "comp-small",
						children: clockTime(row.at, now)
					})
				] }), row.ref === null ? "action" in row ? import_jsx_runtime.jsx(Link, {
					className: "comp-jump",
					to: linkTo("/companion/needs-you", { project: id }),
					children: "Open project requests"
				}) : null : import_jsx_runtime.jsx(Link, {
					className: "comp-jump",
					to: linkTo("/slice", {
						project: id,
						slice: row.ref
					}),
					children: import_jsx_runtime.jsx("bdi", { children: project.titles.get(row.ref) ?? row.ref })
				})] }, index))
			}) : null,
			page.cursor !== cursor ? import_jsx_runtime.jsx("button", {
				className: "comp-jump",
				type: "button",
				onClick: () => {
					move(advancePosition(id, cursor, page.cursor));
				},
				children: page.more ? "Mark these seen and show more" : "Mark these changes seen"
			}) : null
		] })]
	});
}
// client/companion/cards.tsx
var FEEDS = [
	"plans",
	"questions",
	"quota"
];
var FEED_NAV = {
	plans: {
		path: "/companion/plans",
		name: "Plans",
		icon: "document"
	},
	questions: {
		path: "/companion/needs-you",
		name: "Needs you",
		icon: "inbox"
	},
	quota: {
		path: "/companion/quota",
		name: "Quota",
		icon: "gauge"
	}
};
var EMPTY_FEED = {
	plans: ["Plan summaries", "No shared plan summaries are available for this selection."],
	questions: ["Questions", "No unexpired question snapshot is available. Current questions are unknown."],
	quota: ["Quota readings", "No unexpired quota readings are available. Current capacity is unknown."]
};
function Jump({ to, project, children }) {
	return import_jsx_runtime.jsxs(Link, {
		className: "comp-jump",
		to: linkTo(to, { project }),
		children: [children, import_jsx_runtime.jsx(Icon, { name: "forward" })]
	});
}
function FeedHeading({ feed, project, count }) {
	const { path, name, icon } = FEED_NAV[feed];
	return import_jsx_runtime.jsx("h2", { children: import_jsx_runtime.jsxs(Link, {
		className: "comp-card-link",
		to: linkTo(path, { project }),
		children: [import_jsx_runtime.jsxs("span", {
			className: "comp-line",
			children: [
				import_jsx_runtime.jsx(Icon, { name: icon }),
				name,
				count === void 0 || count === 0 ? null : import_jsx_runtime.jsx("span", {
					className: "comp-badge",
					children: count
				})
			]
		}), import_jsx_runtime.jsx(Icon, { name: "forward" })]
	}) });
}
function ReadOnly({ children, project }) {
	return import_jsx_runtime.jsxs("aside", {
		className: "comp-card comp-pad",
		children: [
			import_jsx_runtime.jsxs("h2", {
				className: "comp-line",
				children: [import_jsx_runtime.jsx(Icon, { name: "lock" }), "Read-only view"]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-2",
				children
			}),
			import_jsx_runtime.jsx(Jump, {
				to: "/companion/receiver",
				project,
				children: "View sharing status"
			})
		]
	});
}
function Blank({ icon, title, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "comp-card comp-blank",
		children: [
			import_jsx_runtime.jsx(Icon, { name: icon }),
			import_jsx_runtime.jsx("h2", { children: title }),
			import_jsx_runtime.jsx("p", { children })
		]
	});
}
function Notice({ icon = "clock", title, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "comp-notice",
		children: [import_jsx_runtime.jsx(Icon, { name: icon }), import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("h2", { children: title }), import_jsx_runtime.jsx("p", { children })] })]
	});
}
function FeedEmpty({ feed, workspace, project, off = workspace?.availability[feed] === "off" }) {
	const [name, message] = EMPTY_FEED[feed];
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Blank, {
		icon: off ? "lock" : FEED_NAV[feed].icon,
		title: off ? `${name} are not shared` : `${name} unavailable`,
		children: off ? "This feed requires its own permission. No saved copy is available to this viewer." : workspace === null ? "The receiver has not verified access to this feed." : message
	}), import_jsx_runtime.jsx(Jump, {
		to: "/companion/receiver",
		project,
		children: "View sharing status"
	})] });
}
function SourceTime({ source, at, saved, now, refresh }) {
	return import_jsx_runtime.jsxs("p", {
		className: `comp-source ${saved ? "text-amber" : ""}`,
		children: [import_jsx_runtime.jsx(Icon, { name: "clock" }), import_jsx_runtime.jsxs("span", { children: [
			import_jsx_runtime.jsx("bdi", { children: source }),
			" · ",
			saved ? "Last known at" : "Read at",
			" ",
			clockTime(at, now),
			refresh === "unknown" ? " · Refresh unknown" : null
		] })]
	});
}
function Questions({ reports, project, now, overview = false, badge }) {
	return import_jsx_runtime.jsxs("section", {
		className: "comp-card",
		children: [overview ? import_jsx_runtime.jsx(FeedHeading, {
			feed: "questions",
			project,
			count: badge
		}) : null, import_jsx_runtime.jsx("div", {
			className: overview ? "comp-sidebody" : "comp-pad",
			children: import_jsx_runtime.jsx("div", {
				className: "comp-divided",
				children: reports.map(({ snapshot, name }, index) => import_jsx_runtime.jsxs("div", {
					className: "comp-reading",
					children: [
						snapshot.questions.length === 0 ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx("bdi", { children: name }) }), import_jsx_runtime.jsx("p", { children: "No open questions in this snapshot." })] }) : import_jsx_runtime.jsx("ul", {
							className: "comp-divided",
							children: snapshot.questions.map((question) => import_jsx_runtime.jsxs("li", {
								className: "comp-reading",
								children: [
									import_jsx_runtime.jsxs("p", {
										className: "comp-small text-amber",
										children: ["Open at last report · ", import_jsx_runtime.jsx("bdi", { children: name })]
									}),
									import_jsx_runtime.jsx("p", {
										className: "comp-question",
										children: question.text
									}),
									!overview && question.deadline !== null ? import_jsx_runtime.jsxs("p", {
										className: "comp-small",
										children: ["Due ", clockTime(question.deadline, now)]
									}) : null
								]
							}, question.id))
						}),
						import_jsx_runtime.jsx(SourceTime, {
							source: snapshot.source,
							at: snapshot.lastRead,
							saved: true,
							now,
							refresh: snapshot.refresh
						}),
						!overview && snapshot.questions.length > 0 ? import_jsx_runtime.jsxs("p", {
							className: "comp-note",
							children: [
								"Open the original conversation on ",
								import_jsx_runtime.jsx("bdi", { children: snapshot.source }),
								" to check and reply."
							]
						}) : null
					]
				}, index))
			})
		})]
	});
}
function PhoneQuestions({ reports, project, now, overview = false, badge }) {
	return import_jsx_runtime.jsxs("section", {
		className: "comp-group",
		"aria-label": "Shared questions",
		children: [overview ? import_jsx_runtime.jsx(FeedHeading, {
			feed: "questions",
			project,
			count: badge
		}) : import_jsx_runtime.jsxs("h2", {
			className: "label",
			children: ["Questions", badge === void 0 ? "" : ` · ${String(badge)}`]
		}), import_jsx_runtime.jsx("div", {
			className: "comp-group",
			children: reports.map(({ snapshot, name }) => snapshot.questions.length === 0 ? import_jsx_runtime.jsxs("div", {
				className: "comp-card comp-pad",
				children: [
					import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx("bdi", { children: name }) }),
					import_jsx_runtime.jsx("p", { children: "No open questions in this snapshot." }),
					import_jsx_runtime.jsx(SourceTime, {
						source: snapshot.source,
						at: snapshot.lastRead,
						saved: true,
						now,
						refresh: snapshot.refresh
					})
				]
			}, `${snapshot.project}/${snapshot.source}`) : import_jsx_runtime.jsx("ul", {
				className: "comp-group",
				children: snapshot.questions.map((question) => import_jsx_runtime.jsxs("li", {
					className: "comp-card comp-work comp-attention",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "comp-meta",
							children: [import_jsx_runtime.jsxs("span", {
								className: "comp-line",
								children: [import_jsx_runtime.jsx(Icon, {
									name: "inbox",
									className: "text-amber"
								}), import_jsx_runtime.jsx("bdi", { children: name })]
							}), question.askedAt === void 0 ? null : import_jsx_runtime.jsxs("span", {
								className: "comp-time",
								children: [shortDuration(Math.max(0, now - question.askedAt)), " ago"]
							})]
						}),
						import_jsx_runtime.jsx("p", {
							className: "comp-question",
							children: question.text
						}),
						import_jsx_runtime.jsxs("div", {
							className: "comp-meta",
							children: [
								import_jsx_runtime.jsx("span", {
									className: "text-amber",
									children: "Open at last report"
								}),
								question.plan === void 0 ? null : import_jsx_runtime.jsxs("bdi", { children: [question.plan, question.slice === void 0 ? "" : ` #${question.slice}`] }),
								!overview && question.deadline !== null ? import_jsx_runtime.jsxs("span", { children: ["Due ", clockTime(question.deadline, now)] }) : null
							]
						}),
						import_jsx_runtime.jsx(SourceTime, {
							source: snapshot.source,
							at: snapshot.lastRead,
							saved: true,
							now,
							refresh: snapshot.refresh
						}),
						!overview ? import_jsx_runtime.jsxs("p", {
							className: "comp-small",
							children: [
								"Open the original conversation on ",
								import_jsx_runtime.jsx("bdi", { children: snapshot.source }),
								" to check and reply."
							]
						}) : null
					]
				}, question.id))
			}, `${snapshot.project}/${snapshot.source}`))
		})]
	});
}
function Quota({ rows, project, overview = false, now }) {
	const first = rows[0];
	const commonSource = overview && first !== void 0 && rows.every((row) => row.source === first.source && row.lastRead === first.lastRead && row.refresh === first.refresh) ? first : null;
	const commonWindow = first !== void 0 && rows.every((row) => row.window === first.window) ? first.window : null;
	return import_jsx_runtime.jsxs("section", {
		className: "comp-card",
		children: [overview ? import_jsx_runtime.jsx(FeedHeading, {
			feed: "quota",
			project
		}) : null, import_jsx_runtime.jsxs("div", {
			className: overview ? "comp-sidebody" : "comp-pad",
			children: [
				import_jsx_runtime.jsxs("div", {
					className: "comp-between label mb-3.5",
					children: [import_jsx_runtime.jsxs("span", { children: ["Last known", commonWindow === null ? null : ` · ${commonWindow}`] }), import_jsx_runtime.jsx("span", { children: "Remaining" })]
				}),
				import_jsx_runtime.jsx("div", {
					className: "comp-pools",
					children: rows.map((row) => {
						const provider = providerName(row.reading.provider);
						const remaining = row.reading.remainingPercent;
						return import_jsx_runtime.jsxs("div", {
							className: "comp-pool",
							children: [
								import_jsx_runtime.jsxs("div", {
									className: "comp-between",
									children: [import_jsx_runtime.jsxs("b", { children: [provider, commonWindow !== null ? "" : ` · ${row.window}`] }), import_jsx_runtime.jsxs("span", {
										className: "font-mono text-amber",
										children: [remaining, "%"]
									})]
								}),
								import_jsx_runtime.jsx("progress", {
									className: "comp-meter",
									"aria-label": `${provider} · ${row.window} remaining at last report`,
									max: 100,
									value: remaining
								}),
								!overview || row.reading.resetAt === null ? import_jsx_runtime.jsx("p", {
									className: "comp-small",
									children: row.reading.resetAt === null ? "Reset unknown" : `Reported reset · ${clockTime(row.reading.resetAt, now)}`
								}) : null,
								commonSource === null ? import_jsx_runtime.jsx(SourceTime, {
									source: row.source,
									at: row.lastRead,
									saved: true,
									now,
									refresh: row.refresh
								}) : null
							]
						}, `${row.pool}/${row.window}`);
					})
				}),
				commonSource === null ? null : import_jsx_runtime.jsx("div", {
					className: "mt-4",
					children: import_jsx_runtime.jsx(SourceTime, {
						source: commonSource.source,
						at: commonSource.lastRead,
						saved: true,
						now,
						refresh: commonSource.refresh
					})
				})
			]
		})]
	});
}
// client/companion/plans.tsx
var tone = (state) => state === "merged" ? "text-mint" : state === "in progress" ? "text-sky" : "text-sub";
function PlanCards({ rows, overview = false, now }) {
	return rows.map(({ project, plans, detail, detailNotice, source, readAt, saved, refresh }) => {
		if (!plans.length) return null;
		const graph = detail ? detailGraph(detail) : null;
		const byRef = new Map(graph?.slices.map((slice) => [slice.ref, slice]));
		return import_jsx_runtime.jsxs("div", {
			className: "comp-group",
			children: [detailNotice ? import_jsx_runtime.jsx("p", {
				className: "comp-small",
				children: detailNotice
			}) : null, plans.map((plan) => {
				const merged = plan.slices.filter((row) => row.state === "merged").length;
				const progress = plan.slices.filter((row) => row.state === "in progress").length;
				const proposed = plan.slices.filter((row) => row.state === "proposed").length;
				const title = graph?.plans.find((row) => row.key === plan.key)?.title.text;
				return import_jsx_runtime.jsxs("section", {
					className: "comp-card comp-plan",
					children: [
						import_jsx_runtime.jsxs("div", {
							className: "comp-between",
							children: [import_jsx_runtime.jsxs("p", {
								className: "comp-line",
								children: [import_jsx_runtime.jsx(Icon, { name: "document" }), import_jsx_runtime.jsx("bdi", { children: project.name })]
							}), import_jsx_runtime.jsxs("span", {
								className: "comp-small",
								children: [
									merged,
									" of ",
									plan.slices.length,
									" merged"
								]
							})]
						}),
						import_jsx_runtime.jsx("h2", {
							className: "mt-2",
							children: import_jsx_runtime.jsxs(Link, {
								className: "comp-jump",
								to: linkTo("/plan", {
									project: project.id,
									plan: plan.key
								}),
								children: [import_jsx_runtime.jsx("bdi", { children: excerptTitle(title, plan.key) }), import_jsx_runtime.jsx(Icon, { name: "forward" })]
							})
						}),
						import_jsx_runtime.jsx("div", {
							className: "comp-slice-bar",
							"aria-hidden": "true",
							children: plan.slices.map((slice) => import_jsx_runtime.jsx("i", { className: tone(slice.state) }, slice.id))
						}),
						import_jsx_runtime.jsxs("p", {
							className: "comp-small",
							children: [
								progress,
								" in progress · ",
								proposed,
								" proposed"
							]
						}),
						source !== null && readAt !== null ? import_jsx_runtime.jsx(SourceTime, {
							source,
							at: readAt,
							now,
							saved,
							refresh
						}) : null,
						!overview && plan.slices.length > 0 ? import_jsx_runtime.jsxs("details", { children: [import_jsx_runtime.jsx("summary", { children: detail ? "Slices and dependencies" : "Slice states" }), import_jsx_runtime.jsx("ul", {
							className: "comp-divided",
							children: plan.slices.map((slice) => {
								const ref = plan.key + "/" + slice.id;
								return import_jsx_runtime.jsx(SliceItem, {
									project,
									refId: ref,
									id: slice.id,
									state: slice.state,
									detail: byRef.get(ref)
								}, slice.id);
							})
						})] }) : null
					]
				}, plan.key);
			})]
		}, project.id);
	});
}
function SliceItem({ project, refId, id, state, detail }) {
	const title = excerptTitle(detail?.title.text, "#" + id);
	const [open, setOpen] = import_react.useState(false);
	return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs("details", {
		className: "comp-slice-details",
		onToggle: (event) => setOpen(event.currentTarget.open),
		children: [
			import_jsx_runtime.jsxs("summary", { children: [
				import_jsx_runtime.jsx("bdi", { children: title }),
				" ",
				import_jsx_runtime.jsx("span", {
					className: tone(state),
					children: state
				})
			] }),
			detail?.summary.text ? import_jsx_runtime.jsx("p", { children: detail.summary.text }) : null,
			detail ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				import_jsx_runtime.jsx("p", { children: detail.ready ? "Ready" : detail.gated ? "Additional requirement" : detail.waits > 0 ? `${String(detail.waits)} waiting` : null }),
				import_jsx_runtime.jsx(References, {
					project: project.id,
					label: "Prerequisites",
					refs: detail.dependsOn
				}),
				import_jsx_runtime.jsx(References, {
					project: project.id,
					label: "Dependents",
					refs: detail.dependents.map((target) => ({
						target,
						resolved: true
					}))
				})
			] }) : null,
			import_jsx_runtime.jsxs(Link, {
				className: "comp-jump",
				to: linkTo("/slice", {
					project: project.id,
					slice: refId
				}),
				children: ["Open slice ", import_jsx_runtime.jsx(Icon, { name: "forward" })]
			}),
			open ? import_jsx_runtime.jsx(SliceEvidence, {
				project,
				refId
			}) : null
		]
	}), import_jsx_runtime.jsx(CheckStatus, {
		project: project.id,
		slice: refId
	})] });
}
function SliceEvidence({ project, refId }) {
	const subagents = useSliceSubagents(project, refId);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [subagents === null ? import_jsx_runtime.jsx("p", { children: "Subagent coverage unavailable" }) : import_jsx_runtime.jsxs("p", { children: [
		subagents.verified,
		" verified ",
		subagents.verified === 1 ? "subagent" : "subagents",
		subagents.complete ? "" : " · Partial"
	] }), import_jsx_runtime.jsx(SliceChecks, {
		project: project.id,
		slice: refId
	})] });
}
function References({ project, label, refs }) {
	if (!refs.length) return null;
	return import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("p", {
		className: "label",
		children: label
	}), import_jsx_runtime.jsx("ul", { children: refs.map(({ target, resolved }) => import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs(Link, {
		className: "comp-jump",
		to: linkTo("/slice", {
			project,
			slice: target
		}),
		children: [import_jsx_runtime.jsx("bdi", { children: target }), import_jsx_runtime.jsx(Icon, { name: "forward" })]
	}), resolved ? null : " · Waiting"] }, target)) })] });
}
// client/companion/index.tsx
var RUNNING = {
	path: "/companion",
	name: "Running",
	icon: "pulse"
};
var NAV = [RUNNING, ...Object.values(FEED_NAV)];
var PHONE_NAV = [
	FEED_NAV.questions,
	RUNNING,
	FEED_NAV.plans,
	FEED_NAV.quota
];
var HEALTH = "/companion/receiver";
var ROLE$1 = {
	Implementation: {
		name: "Building",
		icon: "build",
		color: "text-mint"
	},
	Review: {
		name: "Reviewing",
		icon: "review",
		color: "text-sky"
	},
	Planning: {
		name: "Planning",
		icon: "pencil",
		color: "text-sub"
	},
	Session: {
		name: "Session",
		icon: "pulse",
		color: "text-sub"
	}
};
var WAIT$1 = {
	ci: "Waiting for CI",
	approval: "Waiting for approval",
	dependency: "Waiting for a dependency"
};
function Companion() {
	const path = usePath();
	const { project } = useParameters();
	const view = path === HEALTH ? HEALTH : NAV.find((tab) => tab.path === path)?.path ?? RUNNING.path;
	const connected = useIsConnected();
	const connection = useConnection();
	const overview = useOverview();
	const projects = useProjects();
	const summaries = useReceiverPlans(view === RUNNING.path || view === FEED_NAV.plans.path || view === FEED_NAV.questions.path);
	const workspace = useReceiverWorkspace();
	const now = useNow();
	const activityNow = useActivityNow();
	const compact = useIsPhone();
	const navigate = useNavigate();
	const heading = import_react.useRef(null);
	const main = import_react.useRef(null);
	const previousView = import_react.useRef(view);
	import_react.useEffect(() => {
		if (previousView.current === view) return;
		previousView.current = view;
		main.current?.scrollTo(0, 0);
		heading.current?.focus({ preventScroll: true });
	}, [view]);
	const ready = connected && overview !== null;
	const listed = ready ? projects : [];
	const chosen = listed.filter((row) => project === null || row.id === project);
	const activity = companionActivity(chosen);
	const subagents = useRunningSubagents(project);
	const allActivity = project === null ? activity : companionActivity(listed);
	const unavailableSelection = ready && project !== null && !overview.data.projects.some((row) => row.id === project);
	const snapshots = ready ? workspace?.snapshots ?? [] : [];
	const plans = ready ? summaries.filter((row) => chosen.some((one) => one.id === row.project.id)) : [];
	const selection = receiverQuestions(ready ? workspace : null, listed, project, activityNow);
	const { reports: questions, actions, count: questionCount } = selection;
	const hasActions = actions.length > 0;
	const { blockers, others } = selectActions(actions, workspace, activityNow);
	const allBlockers = project === null ? blockers : selectActions(receiverQuestions(ready ? workspace : null, listed, null, activityNow).actions, workspace, activityNow).blockers;
	const outside = allBlockers.length - blockers.length;
	const names = projectNames(chosen, plans);
	const shownQuestions = hasActions ? questions.filter((row) => row.snapshot.questions.length > 0) : questions;
	const quota = snapshots.filter((row) => row.kind === "quota");
	const badge = questionCount > 0 ? questionCount : void 0;
	const QuestionCards = compact ? PhoneQuestions : Questions;
	const phoneProjects = [{
		id: null,
		name: "All projects"
	}, ...listed];
	const prioritize = compact && !activity.current && questionCount > 0;
	const offFeeds = FEEDS.filter((feed) => workspace?.availability[feed] === "off" && (feed !== "plans" || (view === HEALTH ? summaries : plans).every((row) => row.source === null)));
	const activityOff = allActivity.off || listed.length === 0 && offFeeds.length === FEEDS.length;
	const allOff = activityOff && offFeeds.length === FEEDS.length;
	const full = linkTo("/plans", { project: ready && !unavailableSelection ? project : null });
	const status = connected ? "Receiver online" : connection === "unreachable" ? "Receiver unreachable" : connection === "sign-in-needed" || connection === "signed-out" ? "Signed out" : connection === "connecting" || connection === "reconnecting" ? "Connecting to receiver" : "Receiver unavailable";
	const title = view === HEALTH ? "Receiver" : NAV.find((tab) => tab.path === view)?.name ?? "Running";
	const projectPicker = ready && !allOff && !unavailableSelection && (view === RUNNING.path && (activity.sources.length > 0 || project !== null || blockers.length > 0) || view === FEED_NAV.plans.path && (plans.some((row) => row.source !== null) || project !== null) || view === FEED_NAV.questions.path && listed.length > 0);
	const chipCount = (id) => {
		if (view === RUNNING.path) {
			const group = allActivity.groups.find((row) => row.project.id === id);
			return id === null ? allActivity.count : group?.complete ? group.tasks.length : null;
		}
		if (view === FEED_NAV.plans.path) {
			const rows = summaries.filter((row) => id === null ? listed.some((project) => project.id === row.project.id) : row.project.id === id);
			if (rows.length > 0 && rows.every((row) => row.status === "available")) return rows.reduce((count, row) => count + row.plans.length, 0);
		}
		if (view === FEED_NAV.questions.path) {
			if (allBlockers.length > 0) return allBlockers.filter(({ row }) => id === null || row.project === id).length || null;
			const selected = receiverQuestions(workspace, listed, id, activityNow);
			if (selected.coverage === "complete") return selected.count;
			if (selected.count > 0) return `${String(selected.count)} known`;
		}
		return null;
	};
	const subtitles = {
		"/companion/plans": "Shared plans, progress and dependencies.",
		...compact ? {} : { "/companion/needs-you": "Questions shared by your computers." },
		"/companion/quota": "Shared allowances and their observation times.",
		"/companion/receiver": "Private connection · Paired viewer"
	};
	const receiverLink = import_jsx_runtime.jsxs(Link, {
		className: "comp-status",
		"aria-current": view === HEALTH ? "page" : void 0,
		to: linkTo(HEALTH, { project }),
		children: [
			import_jsx_runtime.jsx("span", {
				className: `comp-dot ${connected ? "text-mint" : compact ? "text-amber" : "text-rose"}`,
				"aria-hidden": "true"
			}),
			status,
			compact ? null : import_jsx_runtime.jsx(Icon, { name: "forward" })
		]
	});
	const nav = (compactNav) => import_jsx_runtime.jsx("nav", {
		className: compactNav ? "comp-bottom" : "comp-upper",
		"aria-label": "Workspace",
		children: (compactNav ? PHONE_NAV : NAV).map((tab) => import_jsx_runtime.jsxs(Link, {
			"aria-current": tab.path === view ? "page" : void 0,
			to: linkTo(tab.path, { project }),
			children: [import_jsx_runtime.jsxs("span", {
				className: "comp-tab-icon",
				children: [import_jsx_runtime.jsx(Icon, { name: tab.icon }), tab.path === FEED_NAV.questions.path && allBlockers.length > 0 ? import_jsx_runtime.jsx("span", {
					className: "comp-badge",
					"aria-label": `${String(allBlockers.length)} blocked on you`,
					children: allBlockers.length
				}) : tab.path === FEED_NAV.questions.path && badge ? import_jsx_runtime.jsxs("span", {
					className: "comp-badge comp-question-badge",
					"aria-label": questionCountLabel(badge, selection.coverage),
					children: [badge, selection.coverage === "complete" ? "" : " known"]
				}) : null]
			}), tab.name]
		}, tab.path))
	});
	const elsewhere = outside > 0 ? import_jsx_runtime.jsxs(Jump, {
		to: "/companion/needs-you",
		project: null,
		children: [
			outside,
			" blocked on you in other ",
			outside === 1 ? "project" : "projects",
			" · View"
		]
	}) : null;
	let body;
	if (!connected) {
		const pending = connection === "connecting" || connection === "reconnecting";
		body = import_jsx_runtime.jsx("div", {
			className: "comp-offline",
			children: import_jsx_runtime.jsx(Blank, {
				icon: pending ? "clock" : "offline",
				title: pending ? "Verifying viewer access" : connection === "unreachable" ? "Cannot reach the receiver" : status,
				children: pending ? "Workspace data will appear after the receiver verifies this browser." : "Check your private connection. Computer status and saved workspace data cannot be verified from this browser."
			})
		});
	} else if (!ready) body = import_jsx_runtime.jsx(Blank, {
		icon: "clock",
		title: "Waiting for reports",
		children: "The receiver has connected. Workspace coverage is still unknown."
	});
	else if (view === HEALTH) body = import_jsx_runtime.jsx(ReceiverHealth, {
		activity: allActivity,
		activityOff,
		offFeeds,
		now,
		workspace,
		questionCoverage: receiverQuestions(workspace, listed, null, activityNow).coverage,
		planStatus: summaries.some((row) => row.status === "available") ? "Summary available" : summaries.some((row) => row.status === "consent-required") ? "Consent required" : "Unknown"
	});
	else if (allOff) body = import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Blank, {
		icon: "lock",
		title: "Sharing is off",
		children: "The receiver is reachable. No activity or snapshots are shared with this viewer."
	}), import_jsx_runtime.jsx("div", {
		className: "comp-centered",
		children: import_jsx_runtime.jsx(Jump, {
			to: HEALTH,
			project: null,
			children: "View sharing status"
		})
	})] });
	else if (unavailableSelection && view !== FEED_NAV.quota.path) body = import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Blank, {
		icon: "document",
		title: "Project unavailable",
		children: "This project is no longer listed on the receiver."
	}), import_jsx_runtime.jsx(Jump, {
		to: view,
		project: null,
		children: "All projects"
	})] });
	else if (view === RUNNING.path) body = import_jsx_runtime.jsxs("div", {
		className: "comp-grid",
		children: [import_jsx_runtime.jsxs("div", {
			className: "comp-column",
			children: [
				import_jsx_runtime.jsx(ActionCards, {
					rows: blockers,
					names,
					now: activityNow,
					urgent: true
				}),
				elsewhere,
				import_jsx_runtime.jsx(SinceLastLook, {
					projects: names,
					now
				}),
				!activity.current ? import_jsx_runtime.jsx(Notice, {
					icon: activity.off ? "lock" : "offline",
					title: activity.off ? "Activity sharing is off" : "Current activity unknown",
					children: activity.off ? "No activity is shared for this selection." : "No sources are reporting current activity for this selection. The receiver is online."
				}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [subagents.coverage !== "unknown" ? import_jsx_runtime.jsx("p", {
					className: "comp-small",
					children: subagentWords(subagents)
				}) : null, import_jsx_runtime.jsx(Running$1, {
					activity,
					now,
					compact,
					names
				})] }),
				prioritize ? import_jsx_runtime.jsx(ActionCards, {
					rows: others,
					names,
					now: activityNow
				}) : null,
				prioritize && shownQuestions.some((row) => row.snapshot.questions.length > 0) ? import_jsx_runtime.jsx(QuestionCards, {
					reports: shownQuestions.filter((row) => row.snapshot.questions.length > 0),
					project,
					now,
					overview: true
				}) : null,
				!activity.current && plans.some((row) => row.saved && row.plans.length > 0) ? import_jsx_runtime.jsxs("section", {
					className: "comp-group",
					children: [import_jsx_runtime.jsxs("div", {
						className: "comp-between",
						children: [import_jsx_runtime.jsx("h2", {
							className: "label",
							children: "Last known plans"
						}), import_jsx_runtime.jsx(Jump, {
							to: "/companion/plans",
							project,
							children: "View all slices"
						})]
					}), import_jsx_runtime.jsx(PlanCards, {
						rows: plans.filter((row) => row.saved),
						now,
						overview: true
					})]
				}) : null,
				import_jsx_runtime.jsx(ActivityGaps, {
					sources: activity.sources,
					now
				})
			]
		}), import_jsx_runtime.jsxs("aside", {
			className: "comp-side",
			"aria-label": "Workspace overview",
			children: [
				!prioritize ? import_jsx_runtime.jsx(ActionCards, {
					rows: others,
					names,
					now: activityNow
				}) : null,
				import_jsx_runtime.jsx(FailedChecks, { names }),
				!prioritize && shownQuestions.length > 0 ? import_jsx_runtime.jsx(QuestionCards, {
					reports: shownQuestions,
					project,
					now,
					overview: true,
					...badge === void 0 ? {} : { badge }
				}) : null,
				workspace?.actionGaps?.some((id) => project === null || id === project) ? import_jsx_runtime.jsx(Notice, {
					title: "Action coverage is incomplete",
					children: "Some requests could not be confirmed."
				}) : null,
				selection.coverage === "incomplete" || selection.coverage === "unknown" && questionCount > 0 ? import_jsx_runtime.jsx(QuestionCoverage, {
					selection,
					className: "comp-card comp-pad"
				}) : null,
				selection.coverage === "unknown" && !hasActions && questions.length === 0 && workspace?.availability.questions === "unknown" ? import_jsx_runtime.jsxs("section", {
					className: "comp-card",
					children: [import_jsx_runtime.jsx(FeedHeading, {
						feed: "questions",
						project
					}), import_jsx_runtime.jsx("p", {
						className: "comp-sidebody",
						children: "No unexpired question snapshot is available. Current questions are unknown."
					})]
				}) : null,
				quota.length > 0 ? import_jsx_runtime.jsx(Quota, {
					rows: quota,
					project,
					now,
					overview: true
				}) : null,
				offFeeds.length === 0 ? null : import_jsx_runtime.jsxs("section", {
					className: "comp-card comp-pad",
					children: [
						import_jsx_runtime.jsxs("h2", {
							className: "comp-line",
							children: [import_jsx_runtime.jsx(Icon, { name: "lock" }), "Sharing off"]
						}),
						import_jsx_runtime.jsx("p", {
							className: "mt-2",
							children: offFeeds.map((feed) => FEED_NAV[feed].name).join(" · ")
						}),
						import_jsx_runtime.jsx("p", {
							className: "comp-small mt-2",
							children: "Each feed needs separate permission to save a copy on the receiver."
						}),
						import_jsx_runtime.jsx(Jump, {
							to: HEALTH,
							project,
							children: "View sharing status"
						})
					]
				})
			]
		})]
	});
	else if (view === FEED_NAV.plans.path) {
		const hasSummary = plans.some((row) => row.status === "available");
		const unavailable = plans.filter((row) => row.status === "consent-required" || row.status === "read-failed" || row.status === "unavailable" && (row.source !== null || hasSummary));
		body = !hasSummary && unavailable.length === 0 ? import_jsx_runtime.jsx(FeedEmpty, {
			feed: "plans",
			workspace,
			project
		}) : import_jsx_runtime.jsxs("div", {
			className: "comp-grid",
			children: [import_jsx_runtime.jsxs("div", {
				className: "comp-column",
				children: [
					hasSummary && plans.every((row) => row.status !== "available" || row.saved) ? import_jsx_runtime.jsx(Notice, {
						title: "Last known plans",
						children: "Plan states may have changed since the times shown."
					}) : null,
					import_jsx_runtime.jsx(PlanCards, {
						rows: plans,
						now
					}),
					unavailable.map(({ project, label, source }) => import_jsx_runtime.jsxs("section", {
						className: "comp-card comp-pad",
						children: [
							import_jsx_runtime.jsx(ProjectTitle, { project }),
							import_jsx_runtime.jsx("p", {
								className: "comp-small",
								children: label
							}),
							source === null ? null : import_jsx_runtime.jsxs("p", {
								className: "comp-small",
								children: ["Source ", import_jsx_runtime.jsx("bdi", { children: source })]
							})
						]
					}, project.id)),
					hasSummary && plans.every((row) => row.plans.length === 0) ? import_jsx_runtime.jsx(Blank, {
						icon: "document",
						title: "No shared plan keys",
						children: "The available summaries contain no plan keys for this selection."
					}) : null
				]
			}), import_jsx_runtime.jsx(ReadOnly, {
				project,
				children: "Plan details are shown when permitted. A slice marked in progress may have no running worker."
			})]
		});
	} else if (view === FEED_NAV.questions.path) {
		const actionGap = workspace?.actionGaps?.some((id) => project === null || id === project) ?? false;
		body = import_jsx_runtime.jsxs("div", {
			className: "comp-grid",
			children: [import_jsx_runtime.jsxs("div", {
				className: "comp-column",
				children: [
					import_jsx_runtime.jsx(ActionCards, {
						rows: blockers,
						names,
						now: activityNow,
						urgent: true
					}),
					elsewhere,
					import_jsx_runtime.jsx(AlertLink, { connected }),
					import_jsx_runtime.jsx(SinceLastLook, {
						projects: names,
						now
					}),
					actionGap ? import_jsx_runtime.jsx(Notice, {
						title: "Action coverage is incomplete",
						children: "Some requests could not be confirmed."
					}) : null,
					import_jsx_runtime.jsx(ActionCards, {
						rows: others,
						names,
						now: activityNow
					}),
					shownQuestions.length === 0 && !hasActions && !actionGap && selection.coverage !== "incomplete" ? import_jsx_runtime.jsx(FeedEmpty, {
						feed: "questions",
						workspace,
						project,
						off: selection.coverage === "off"
					}) : null,
					shownQuestions.some(({ snapshot }) => snapshot.questions.length > 0 && !reportIsRecent(snapshot, activityNow)) ? import_jsx_runtime.jsx(Notice, {
						title: "Last known questions",
						children: "These questions may already have been answered."
					}) : null,
					!compact || selection.coverage !== "complete" ? import_jsx_runtime.jsx(QuestionCoverage, {
						selection,
						className: "comp-card comp-pad"
					}) : null,
					shownQuestions.length > 0 ? import_jsx_runtime.jsx(QuestionCards, {
						reports: shownQuestions,
						project,
						now,
						...compact && selection.coverage === "complete" && { badge: questionCount }
					}) : null,
					import_jsx_runtime.jsx(FailedChecks, { names }),
					import_jsx_runtime.jsx(ExplicitWaits, {
						activity,
						now,
						compact
					})
				]
			}), import_jsx_runtime.jsx(ReadOnly, {
				project,
				children: "Reply on the source computer."
			})]
		});
	} else body = quota.length === 0 ? import_jsx_runtime.jsx(FeedEmpty, {
		feed: "quota",
		workspace,
		project
	}) : import_jsx_runtime.jsxs("div", {
		className: "comp-grid",
		children: [import_jsx_runtime.jsxs("div", {
			className: "comp-column",
			children: [!activity.current ? import_jsx_runtime.jsx(Notice, {
				title: "Last known quota",
				children: "These percentages may have changed. Current capacity is unknown."
			}) : null, import_jsx_runtime.jsx(Quota, {
				rows: quota,
				project,
				now
			})]
		}), import_jsx_runtime.jsx(ReadOnly, {
			project,
			children: "Each allowance shows its source and observation time. Provider settings stay on the source computer."
		})]
	});
	return import_jsx_runtime.jsxs("div", {
		className: "companion",
		children: [
			import_jsx_runtime.jsx("a", {
				href: "#companion-title",
				className: "comp-skip",
				children: "Skip to the content"
			}),
			import_jsx_runtime.jsx("header", {
				className: "comp-header",
				children: import_jsx_runtime.jsxs("div", {
					className: "comp-bar",
					children: [
						import_jsx_runtime.jsxs(Link, {
							className: "comp-brand",
							to: full,
							"aria-label": "Upshot, full dashboard",
							children: [import_jsx_runtime.jsxs("svg", {
								"aria-hidden": "true",
								viewBox: "0 0 512 512",
								children: [import_jsx_runtime.jsx("path", {
									d: "M152 214V306a104 104 0 0 0 208 0V236",
									fill: "none",
									stroke: "currentColor",
									strokeWidth: "48",
									strokeLinecap: "round"
								}), import_jsx_runtime.jsx("circle", {
									className: "fill-amber",
									cx: "360",
									cy: "132",
									r: "54"
								})]
							}), "Upshot"]
						}),
						nav(false),
						receiverLink
					]
				})
			}),
			import_jsx_runtime.jsxs("main", {
				className: "comp-main",
				ref: main,
				children: [
					import_jsx_runtime.jsxs("div", {
						className: "comp-heading",
						children: [
							import_jsx_runtime.jsxs("div", {
								className: "comp-title-row",
								children: [import_jsx_runtime.jsxs("div", {
									className: "comp-line",
									children: [import_jsx_runtime.jsx("h1", {
										id: "companion-title",
										tabIndex: -1,
										ref: heading,
										children: title
									}), view === RUNNING.path && activity.count !== null ? import_jsx_runtime.jsx("span", {
										className: "comp-count",
										"aria-label": `${String(activity.count)} running`,
										children: activity.count
									}) : null]
								}), import_jsx_runtime.jsx("div", {
									className: "comp-phone-status",
									children: receiverLink
								})]
							}),
							projectPicker ? compact ? import_jsx_runtime.jsx("div", {
								className: "comp-filters",
								role: "group",
								"aria-label": "Filter by project",
								"aria-description": view === FEED_NAV.questions.path && allBlockers.length > 0 ? "Counts are confirmed blockers." : void 0,
								children: phoneProjects.map((row) => {
									const count = chipCount(row.id);
									return import_jsx_runtime.jsxs(Link, {
										to: linkTo(view, { project: row.id }),
										"aria-current": project === row.id ? "true" : void 0,
										children: [row.name, count === null ? null : import_jsx_runtime.jsx("span", {
											className: "comp-chip-count",
											children: count
										})]
									}, row.id ?? "all");
								})
							}) : import_jsx_runtime.jsxs("select", {
								className: "comp-filter",
								"aria-label": "Filter by project",
								value: project ?? "",
								onChange: (event) => {
									navigate(linkTo(view, { project: event.target.value || null }));
								},
								children: [import_jsx_runtime.jsx("option", {
									value: "",
									children: "All projects"
								}), listed.map((row) => import_jsx_runtime.jsx("option", {
									value: row.id,
									children: row.name
								}, row.id))]
							}) : null,
							ready && !allOff && !unavailableSelection ? view === RUNNING.path ? blockers.length === 0 ? import_jsx_runtime.jsx(ReportingSources, {
								sources: activity.sources,
								now
							}) : null : subtitles[view] === void 0 ? null : import_jsx_runtime.jsx("p", {
								className: "comp-subtitle",
								children: subtitles[view]
							}) : null
						]
					}),
					view === FEED_NAV.questions.path && (!ready || allOff || unavailableSelection) ? import_jsx_runtime.jsx(AlertLink, { connected }) : null,
					view === RUNNING.path || view === FEED_NAV.questions.path ? null : allBlockers.length > 0 ? import_jsx_runtime.jsxs(Jump, {
						to: "/companion/needs-you",
						project: null,
						children: [allBlockers.length, " blocked on you"]
					}) : null,
					body,
					import_jsx_runtime.jsxs("footer", {
						className: "comp-footer",
						children: [import_jsx_runtime.jsxs("span", {
							className: "comp-line",
							children: [import_jsx_runtime.jsx(Icon, { name: "lock" }), "Paired viewer · Read only"]
						}), import_jsx_runtime.jsx(Jump, {
							to: "/plans",
							project: ready && !unavailableSelection ? project : null,
							children: "Full dashboard"
						})]
					})
				]
			}),
			nav(true)
		]
	});
}
function Machine({ name }) {
	return import_jsx_runtime.jsxs("span", {
		className: "comp-line comp-machine",
		children: [import_jsx_runtime.jsx(Icon, { name: "computer" }), import_jsx_runtime.jsx("bdi", { children: name })]
	});
}
function sourceStatus(source, now) {
	const { status, lastRead, lastContact } = source;
	const current = status === "current";
	const read = current || [
		"incomplete report",
		"T3 read failed",
		"T3 read pending"
	].includes(status) ? lastRead ?? null : null;
	const time = read ?? (current ? lastContact : null);
	if (time === null) {
		if (current) return "Reporting";
		return lastContact === null ? status : `${status} · Last contact ${clockTime(lastContact, now)}`;
	}
	const age = Math.max(0, now - time);
	const elapsed = age < 6e4 ? `${String(Math.floor(age / 1e3))}s` : shortDuration(age);
	if (!current) return `${status} · Last read ${elapsed} ago`;
	return `${read === null ? "Contact" : "Read"} ${elapsed} ago`;
}
function ReportingSources({ sources, now }) {
	const reporting = [...Map.groupBy(sources.filter((row) => row.status === "current"), (row) => row.name).values()].map((rows) => rows.reduce((latest, row) => (row.lastRead ?? row.lastContact ?? 0) > (latest.lastRead ?? latest.lastContact ?? 0) ? row : latest));
	return reporting.length === 0 ? null : import_jsx_runtime.jsx("div", {
		className: "comp-health",
		children: reporting.map((row) => import_jsx_runtime.jsxs("div", {
			className: "comp-computer",
			children: [import_jsx_runtime.jsx(Machine, { name: row.name }), import_jsx_runtime.jsx("span", {
				className: "comp-small",
				children: sourceStatus(row, now)
			})]
		}, row.name))
	});
}
function ActivityGaps({ sources, now }) {
	const gaps = sources.filter((row) => row.status !== "current");
	return gaps.length === 0 ? null : import_jsx_runtime.jsxs("section", {
		className: "comp-card comp-pad",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Activity coverage"
		}), import_jsx_runtime.jsx("ul", {
			className: "comp-group comp-small mt-2 wrap-anywhere",
			"aria-label": "Activity coverage by project and computer",
			children: gaps.map((row, index) => import_jsx_runtime.jsxs("li", { children: [
				import_jsx_runtime.jsx("bdi", { children: row.project.name }),
				" · ",
				import_jsx_runtime.jsx("bdi", { children: row.name }),
				" · ",
				import_jsx_runtime.jsx("span", {
					className: "text-amber",
					children: sourceStatus(row, now)
				})
			] }, index))
		})]
	});
}
function Running$1({ activity, now, compact, names }) {
	const tasks = activity.groups.filter((row) => row.tasks.length > 0);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		!activity.complete ? import_jsx_runtime.jsx(Notice, {
			title: "Activity coverage is partial",
			children: "The receiver shows verified reports. Some work may be missing."
		}) : null,
		tasks.length === 0 ? import_jsx_runtime.jsx(Blank, {
			icon: "pulse",
			title: activity.complete ? "Nothing is running" : "No running tasks were verified",
			children: "Explicit waits appear separately."
		}) : null,
		compact ? import_jsx_runtime.jsx(PhoneRunning, {
			tasks,
			complete: activity.complete,
			now,
			names
		}) : tasks.map((row) => import_jsx_runtime.jsxs("section", {
			className: "comp-card",
			children: [import_jsx_runtime.jsxs("div", {
				className: "comp-cap",
				children: [import_jsx_runtime.jsx(ProjectTitle, { project: row.project }), row.complete ? import_jsx_runtime.jsxs("span", {
					className: "comp-small",
					children: [row.tasks.length, " running"]
				}) : null]
			}), import_jsx_runtime.jsx("ul", {
				className: "comp-divided",
				children: row.tasks.map((task) => import_jsx_runtime.jsx(WorkRow, {
					project: row.project.id,
					task,
					now,
					title: task.sliceRef === null ? void 0 : names.get(row.project.id)?.titles.get(task.sliceRef)
				}, task.id))
			})]
		}, row.project.id)),
		import_jsx_runtime.jsx(ExplicitWaits, {
			activity,
			now,
			compact
		})
	] });
}
function ExplicitWaits({ activity, now, compact }) {
	const waits = activity.groups.flatMap((row) => row.waits.map((wait) => ({
		project: row.project,
		wait
	})));
	return waits.length === 0 ? null : import_jsx_runtime.jsxs("section", {
		className: "comp-group",
		children: [import_jsx_runtime.jsxs("h2", {
			className: "label",
			children: ["Waiting", activity.complete ? ` · ${String(waits.length)}` : ""]
		}), compact ? waits.map(({ project, wait }) => import_jsx_runtime.jsxs("div", {
			className: "comp-card comp-work comp-attention",
			children: [
				import_jsx_runtime.jsxs("div", {
					className: "comp-meta",
					children: [import_jsx_runtime.jsx("bdi", { children: project.name }), import_jsx_runtime.jsx("span", {
						className: "comp-time",
						children: reportAge(wait.at, now)
					})]
				}),
				import_jsx_runtime.jsx("b", {
					className: "comp-workname",
					children: import_jsx_runtime.jsx(Reference, { value: wait.sliceRef })
				}),
				import_jsx_runtime.jsxs("div", {
					className: "comp-meta",
					children: [import_jsx_runtime.jsxs("span", {
						className: "comp-line comp-role text-amber",
						children: [import_jsx_runtime.jsx(Icon, { name: "clock" }), WAIT$1[wait.state]]
					}), import_jsx_runtime.jsx(Machine, { name: wait.machine })]
				})
			]
		}, `${project.id}/${wait.id}`)) : waits.map(({ project, wait }) => import_jsx_runtime.jsxs("div", {
			className: "comp-card comp-wait",
			children: [
				import_jsx_runtime.jsx("span", {
					className: "hatched",
					"aria-hidden": "true"
				}),
				import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsxs("b", { children: [
					import_jsx_runtime.jsx("bdi", { children: project.name }),
					" · ",
					import_jsx_runtime.jsx(Reference, { value: wait.sliceRef })
				] }), import_jsx_runtime.jsx("p", {
					className: "comp-small text-amber",
					children: WAIT$1[wait.state]
				})] }),
				import_jsx_runtime.jsx(Machine, { name: wait.machine })
			]
		}, `${project.id}/${wait.id}`))]
	});
}
function PhoneRunning({ tasks, complete, now, names }) {
	const rows = tasks.flatMap((row) => row.tasks.map((task) => ({
		project: row.project,
		task
	})));
	return [{
		label: "Quiet too long",
		rows: rows.filter((row) => row.task.quietSince !== null)
	}, {
		label: "Running",
		rows: rows.filter((row) => row.task.quietSince === null)
	}].filter((section) => section.rows.length > 0).map((section) => import_jsx_runtime.jsxs("section", {
		className: "comp-group",
		children: [import_jsx_runtime.jsxs("h2", {
			className: "label",
			children: [section.label, complete ? ` · ${String(section.rows.length)}` : ""]
		}), import_jsx_runtime.jsx("ul", {
			className: "comp-task-list",
			"aria-label": section.label === "Running" ? "Running tasks" : "Quiet tasks",
			children: section.rows.map(({ project, task }) => import_jsx_runtime.jsx(WorkCard, {
				project,
				task,
				now,
				title: task.sliceRef === null ? void 0 : names.get(project.id)?.titles.get(task.sliceRef)
			}, `${project.id}/${task.id}`))
		})]
	}, section.label));
}
function Reference({ value }) {
	const split = value.lastIndexOf("/");
	return split < 0 ? import_jsx_runtime.jsx("bdi", { children: value }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("bdi", { children: value.slice(0, split) }), import_jsx_runtime.jsxs("span", {
		className: "comp-ref",
		children: ["#", value.slice(split + 1)]
	})] });
}
function reportAge(at, now) {
	return now - at < 6e4 ? "<1m ago" : `${shortDuration(now - at)} ago`;
}
function WorkCard({ project, task, now, title }) {
	const child = useVerifiedChild(task);
	const role = ROLE$1[task.role];
	const machine = taskMachineLabel(task);
	const quiet = task.quietSince === null ? null : Date.parse(task.quietSince);
	return import_jsx_runtime.jsxs("li", {
		className: `comp-card comp-work${quiet === null ? "" : " comp-attention"}`,
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "comp-meta",
				children: [
					import_jsx_runtime.jsxs("span", {
						className: "comp-line",
						children: [import_jsx_runtime.jsx(Icon, {
							name: role.icon,
							className: role.color
						}), import_jsx_runtime.jsx("bdi", { children: project.name })]
					}),
					task.sliceRef === null ? null : import_jsx_runtime.jsx("span", {
						className: `comp-role ${role.color}`,
						children: role.name
					}),
					import_jsx_runtime.jsx("span", {
						className: `comp-time${quiet === null ? "" : " text-amber"}`,
						children: task.startedAt === null ? "Start unknown" : reportAge(Date.parse(task.startedAt), now)
					})
				]
			}),
			import_jsx_runtime.jsx("b", {
				className: "comp-workname",
				children: title ?? (task.sliceRef === null ? task.title : import_jsx_runtime.jsx(Reference, { value: task.sliceRef }))
			}),
			machine === null ? import_jsx_runtime.jsx("span", {
				className: "comp-machine",
				children: "Machine unknown"
			}) : import_jsx_runtime.jsx(Machine, { name: machine }),
			child ? import_jsx_runtime.jsx("p", {
				className: "comp-small",
				children: "Verified subagent"
			}) : null,
			task.sliceRef === null ? null : import_jsx_runtime.jsx("div", {
				className: "comp-check",
				children: import_jsx_runtime.jsx(CheckStatus, {
					project: project.id,
					slice: task.sliceRef
				})
			}),
			quiet === null ? null : import_jsx_runtime.jsxs("p", {
				className: "comp-small text-amber",
				children: ["Last checkpoint ", reportAge(quiet, now)]
			})
		]
	});
}
function WorkRow({ project, task, now, title }) {
	const child = useVerifiedChild(task);
	const role = ROLE$1[task.role];
	const machine = taskMachineLabel(task);
	return import_jsx_runtime.jsxs("li", {
		className: "comp-row",
		children: [
			import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("p", {
				className: "comp-workname",
				children: title ?? (task.sliceRef === null ? import_jsx_runtime.jsx("bdi", { children: task.title }) : import_jsx_runtime.jsx(Reference, { value: task.sliceRef }))
			}), task.sliceRef === null ? null : import_jsx_runtime.jsx(CheckStatus, {
				project,
				slice: task.sliceRef
			})] }),
			import_jsx_runtime.jsxs("span", {
				className: `comp-line comp-role ${role.color}`,
				children: [
					import_jsx_runtime.jsx(Icon, { name: role.icon }),
					role.name,
					child ? " · Subagent" : null
				]
			}),
			machine === null ? import_jsx_runtime.jsx("span", {
				className: "comp-machine",
				children: "Machine unknown"
			}) : import_jsx_runtime.jsx(Machine, { name: machine }),
			import_jsx_runtime.jsx("span", {
				className: "comp-time",
				children: task.startedAt === null ? "Start unknown" : shortDuration(Math.max(0, now - Date.parse(task.startedAt)))
			})
		]
	});
}
function ProjectTitle({ project }) {
	return import_jsx_runtime.jsxs("h2", {
		className: "comp-line",
		children: [import_jsx_runtime.jsx("span", {
			className: "comp-symbol",
			children: import_jsx_runtime.jsx(Icon, { name: "document" })
		}), import_jsx_runtime.jsx("bdi", { children: project.name })]
	});
}
function ReceiverHealth({ activity, activityOff, offFeeds, workspace, now, questionCoverage, planStatus }) {
	const sources = activity.sources;
	return import_jsx_runtime.jsxs("div", {
		className: "comp-grid",
		children: [import_jsx_runtime.jsxs("div", {
			className: "comp-column",
			children: [
				import_jsx_runtime.jsxs("section", {
					className: "comp-card comp-pad",
					children: [import_jsx_runtime.jsxs("h2", {
						className: "comp-line",
						children: [import_jsx_runtime.jsx(Icon, { name: "computer" }), "Private receiver"]
					}), import_jsx_runtime.jsxs("dl", {
						className: "comp-divided mt-2.5",
						children: [
							import_jsx_runtime.jsx(Status, {
								label: "This browser",
								children: import_jsx_runtime.jsx("span", {
									className: "text-mint",
									children: "Connected"
								})
							}),
							import_jsx_runtime.jsx(Status, {
								label: "Access",
								children: "Read-only viewer"
							}),
							import_jsx_runtime.jsx(Status, {
								label: "Network",
								children: location.protocol === "https:" ? "Private HTTPS" : "Local HTTP"
							})
						]
					})]
				}),
				import_jsx_runtime.jsx(AlertSettingsCard, {}),
				import_jsx_runtime.jsxs("section", {
					className: "comp-card comp-pad",
					children: [import_jsx_runtime.jsx("h2", { children: "Source computers" }), sources.length === 0 ? import_jsx_runtime.jsx("p", {
						className: "mt-2.5",
						children: activityOff ? "Activity sharing is off." : "No source reports are available."
					}) : import_jsx_runtime.jsx("dl", {
						className: "comp-divided mt-2.5",
						children: sources.map((row, index) => import_jsx_runtime.jsx(Status, {
							label: import_jsx_runtime.jsxs("span", { children: [import_jsx_runtime.jsx("bdi", { children: row.project.name }), import_jsx_runtime.jsx(Machine, { name: row.name })] }),
							children: sourceStatus(row, now)
						}, index))
					})]
				}),
				import_jsx_runtime.jsxs("section", {
					className: "comp-card comp-pad",
					children: [import_jsx_runtime.jsxs("h2", {
						className: "comp-line",
						children: [import_jsx_runtime.jsx(Icon, { name: "lock" }), "Receiver administration"]
					}), import_jsx_runtime.jsx("p", {
						className: "mt-2.5",
						children: "Use the owner session through a verified SSH forward to manage paired viewers, machine grants and plan sources. Manage sharing on each PC in Settings → Machines."
					})]
				})
			]
		}), import_jsx_runtime.jsxs("aside", {
			className: "comp-card comp-pad",
			children: [
				import_jsx_runtime.jsx("h2", { children: "Shared with this viewer" }),
				import_jsx_runtime.jsxs("dl", {
					className: "comp-divided mt-2.5",
					children: [import_jsx_runtime.jsx(Status, {
						label: "Activity",
						children: activityOff ? "Off" : activity.complete ? "Live" : activity.current ? "Partial" : "No current reports"
					}), FEEDS.map((feed) => import_jsx_runtime.jsx(Status, {
						label: FEED_NAV[feed].name,
						children: offFeeds.includes(feed) ? "Off" : feed === "questions" && questionCoverage === "incomplete" ? "Incomplete" : workspace?.availability[feed] === "last-known" ? "Snapshot available" : feed === "plans" ? planStatus : "Unknown"
					}, feed))]
				}),
				import_jsx_runtime.jsx("p", {
					className: "comp-note",
					children: "Each optional feed has separate permission. Saved snapshots and live activity expire independently."
				})
			]
		})]
	});
}
function Status({ label, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "comp-between comp-info",
		children: [import_jsx_runtime.jsx("dt", { children: label }), import_jsx_runtime.jsx("dd", { children })]
	});
}
// client/hub/links.ts
var HubLinks = import_react.createContext(linkTo);
function useHubLink() {
	return import_react.useContext(HubLinks);
}
function useHubLinkResolver(section, area, isPhone) {
	return import_react.useMemo(() => (path, next) => {
		if (section?.state !== "available" || !section.projects?.length || next?.project !== section.id) return linkTo(path, next);
		const entry = next.area === void 0 ? area : next.area;
		const destination = entry !== null && !isPhone && !PAGE.isPhoneListener ? areaForPlan(section, next.plan ?? null, next.slice ?? null) ?? entry : entry;
		return linkTo(path, {
			...next,
			area: destination
		});
	}, [
		section,
		area,
		isPhone
	]);
}
// client/hub/same-session.ts
function threadOf(sessions, list, rows) {
	if (list?.state !== "read") return void 0;
	const isShown = (session) => rows.some(({ key }) => key === session);
	const listed = new Set([...list.moreThreads ?? [], ...sessions.filter(isShown)]);
	const [only, ...others] = sessions.filter((session) => listed.has(session));
	return only !== void 0 && others.length === 0 && isShown(only) ? only : void 0;
}
function withoutThreadRows(activity, list, rows) {
	if (list?.state !== "read") return activity;
	return activity.filter(({ sessions = [] }) => threadOf(sessions, list, rows) === void 0);
}
// client/hub/keep-work.ts
function suggestionFor(item, held, evidence) {
	const { list, plans, slices, partial, origin } = evidence;
	if (partial || item.plan !== null || item.declined === "all" || held.length === 0 || held.some((one) => one.notFound !== null)) return void 0;
	const branches = held.flatMap(({ branches = [] }) => branches);
	const rows = list?.state === "read" ? list.threads : [];
	const key = threadOf(sessionsOf(item, held), list, rows);
	const pulls = rows.find((one) => one.key === key)?.pulls ?? [];
	if (branches.length === 0 && pulls.length === 0) return void 0;
	const reasons = [];
	let name;
	for (const { id, plan, ref, prs } of slices) {
		const branch = branches.find((one) => one.split("/").at(-1) === ref.replace("/", "-"));
		const pull = pulls.find((one) => inThreadRepository(one, origin) && prs.some((pr) => pr.number === one.number));
		if (branch === void 0 && pull === void 0) continue;
		if (name !== void 0 && name !== plan) return void 0;
		name = plan;
		if (branch !== void 0) reasons.push({
			slice: id,
			branch
		});
		if (pull !== void 0) reasons.push({
			slice: id,
			pull: pull.number
		});
	}
	const plan = plans.find((one) => one.name === name);
	if (plan === void 0 || item.declined?.includes(plan.name) === true) return void 0;
	return {
		plan,
		reasons
	};
}
function sessionsOf(item, held) {
	return [...new Set([...item.sessions, ...held.flatMap(({ sessions = [] }) => sessions)])];
}
function keptWork(items, activity, evidence) {
	const oneOffs = items.map((item) => {
		const held = heldBy(item, items, activity);
		return {
			item,
			held,
			...evidence === void 0 ? {} : { suggestion: suggestionFor(item, held, evidence) }
		};
	});
	const kept = new Set(oneOffs.flatMap(({ held }) => held));
	return {
		oneOffs,
		rest: activity.filter((one) => !kept.has(one))
	};
}
function heldBy(item, items, activity) {
	const named = activity.find((one) => one.id === item.id);
	if (named !== void 0) return [named];
	const shares = ({ sessions }, one) => one.sessions?.some((session) => sessions.includes(session)) === true;
	const shared = activity.filter((one) => shares(item, one));
	const bare = shared.filter(({ role }) => role === "Session");
	const [only, ...others] = bare.length > 0 ? bare : item.type === "Session" ? shared : [];
	if (only === void 0 || others.length > 0) return [];
	return items.some((other) => other !== item && shares(other, only)) ? [] : [only];
}
function stillApplies(choice, items, activity, canRemove) {
	const { oneOffs, rest } = keptWork(items, activity);
	if (choice.action === "keep") return rest.some(({ id }) => id === choice.id);
	const found = oneOffs.find(({ item }) => item.id === choice.id);
	if (found === void 0) return false;
	const { plan, declined } = found.item;
	const isWhereSeen = plan === (choice.was ?? null);
	if (choice.action === "attach") {
		const same = (answer) => JSON.stringify(declined) === JSON.stringify(answer);
		const { suggestions } = choice;
		return isWhereSeen && (suggestions === void 0 || same(suggestions.before)) || choice.isUndo !== true && plan === (choice.plan ?? null) && (suggestions === void 0 || same(suggestions.after));
	}
	if (!isWhereSeen || JSON.stringify(declined) !== JSON.stringify(choice.declined ?? null)) return false;
	return choice.isRemoval === true ? canRemove : found.held.length > 0;
}
function menuHints(work, timeZone) {
	const hints = work.map(({ title, type }) => `${title} \u00b7 ${type}`);
	const date = new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone
	});
	return work.map(({ startedAt }, index) => {
		const hint = hints[index] ?? "";
		if (hints.indexOf(hint) === hints.lastIndexOf(hint)) return hint;
		return `${hint} \u00b7 ${startedAt === null ? "start date unknown" : date.format(new Date(startedAt))}`;
	});
}
function threadWork(oneOffs, activity, list, rows) {
	const work = new Map();
	const of = (thread) => {
		const found = work.get(thread) ?? {
			activity: [],
			oneOffs: []
		};
		work.set(thread, found);
		return found;
	};
	for (const one of activity) {
		const thread = threadOf(one.sessions ?? [], list, rows);
		if (thread !== void 0) of(thread).activity.push(one);
	}
	for (const oneOff of oneOffs) {
		const thread = threadOf(sessionsOf(oneOff.item, oneOff.held), list, rows);
		if (thread !== void 0) of(thread).oneOffs.push(oneOff);
	}
	return work;
}
var workRow = (id) => `work:${id}`;
var threadRow = (key) => `thread:${key}`;
// client/hub/held-places.ts
function useHeldPlaces(area, places, kept, replies, projects, work, picking, confirming) {
	const [previous, setPrevious] = import_react.useState(() => new Map(replies.boxes.draftPlaces));
	const [menu, setMenu] = import_react.useState(null);
	import_react.useEffect(() => {
		const onToggle = (event) => {
			if (!(event instanceof ToggleEvent) || !(event.target instanceof HTMLElement) || !event.target.matches("[popover]")) return;
			const row = event.target.closest("main [data-hub-row]")?.dataset["hubRow"];
			if (row !== void 0) setMenu((open) => event.newState === "open" ? row : open === row ? null : open);
		};
		document.addEventListener("toggle", onToggle, true);
		return () => {
			document.removeEventListener("toggle", onToggle, true);
		};
	}, []);
	const groups = import_react.useMemo(() => {
		const byRow = new Map();
		for (const [key, { activity, oneOffs }] of work) {
			const rows = [
				threadRow(key),
				...activity.map(({ id }) => workRow(id)),
				...oneOffs.map(({ item }) => workRow(item.id))
			];
			for (const row of rows) byRow.set(row, rows);
		}
		return byRow;
	}, [work]);
	const valid = (name) => name === "" || projects.some((project) => project.name === name);
	const marked = [...replies.marks.keys()].map(threadRow);
	const held = [
		...marked,
		...kept.stays.keys(),
		...kept.pending ?? [],
		...kept.left
	];
	if (menu !== null) held.push(menu);
	if (picking !== null) held.push(picking);
	if (confirming !== null) held.push(confirming);
	const pins = new Map();
	if (places !== null) for (const row of held) {
		const was = previous.get(row);
		if (!valid(was) || !places.has(row) || pins.has(row)) continue;
		for (const part of groups.get(row) ?? [row]) pins.set(part, was);
	}
	const placed = places !== null && [...pins].some(([row, at]) => places.get(row) !== at) ? new Map([...places, ...pins]) : places;
	import_react.useLayoutEffect(() => {
		const visible = new Map();
		if (placed !== null) {
			for (const [row, was] of pins) visible.set(row, was);
			if (area !== null) for (const element of document.querySelectorAll("main [data-hub-row]")) {
				const row = element.dataset["hubRow"];
				if (row !== void 0 && placed.get(row) === area) for (const part of groups.get(row) ?? [row]) visible.set(part, area);
			}
		}
		replies.boxes.draftPlaces.clear();
		for (const row of marked) {
			const was = visible.get(row);
			if (was !== void 0) replies.boxes.draftPlaces.set(row, was);
		}
		if (visible.size === previous.size && [...visible].every(([row, at]) => previous.get(row) === at)) return;
		let current = true;
		queueMicrotask(() => {
			if (current) setPrevious(visible);
		});
		return () => {
			current = false;
		};
	});
	return placed;
}
// client/hub/archive-model.ts
var planRow = (name) => `plan:${name}`;
var rowOf$1 = (what) => "plan" in what ? planRow(what.plan) : workRow(what.item);
var archivedRows = (archived) => new Set(archived.map(rowOf$1));
var ARCHIVE_WORDS = {
	archive: "Archived. Nothing is deleted.",
	"bring-back": "Back at its place in the timeline."
};
var choiceKey = (choice) => "what" in choice ? rowOf$1(choice.what) : workRow(choice.id);
function archiveApplies({ action, what }, { archived, items, plans }) {
	const isArchived = archivedRows(archived).has(rowOf$1(what));
	if (action === "bring-back") return isArchived;
	return ("plan" in what ? plans === null || plans.some(({ name }) => name === what.plan) : items.some(({ id }) => id === what.item)) && !isArchived;
}
function remember(memory, view, archived) {
	if (memory?.view === view && memory.archived === archived) return memory;
	const now = archivedRows(archived ?? []);
	if (memory?.view !== view || memory.archived === null || archived === null) return {
		view,
		archived,
		always: now,
		ever: now
	};
	return {
		view,
		archived,
		always: new Set([...memory.always].filter((row) => now.has(row))),
		ever: new Set([...memory.ever, ...now])
	};
}
function movedRows({ archived, always, ever }, isArchive) {
	const now = archivedRows(archived ?? []);
	return new Set(isArchive ? [...ever].filter((row) => !now.has(row)) : [...now].filter((row) => !always.has(row)));
}
function ofView(all, rowOfItem, archived, isArchive, left) {
	const isHere = (item) => archived.has(rowOfItem(item)) === isArchive;
	return {
		here: all.filter(isHere),
		shown: all.filter((item) => isHere(item) || left.has(rowOfItem(item)))
	};
}
// client/hub/project-rows.ts
function planLine(names, plans, labels = []) {
	const known = names.filter((name) => plans.has(name)).map((name) => plans.get(name));
	return labels.length === 0 && known.length > 0 && known.every((area) => area === void 0) ? [""] : [...known, ...labels];
}
function placeHubRows(hub, oneOffs, activity, list, threads, otherPlans = new Map(), archived = new Set()) {
	const placed = new Map();
	const byPlan = new Map(hub.plans.map(({ name, project }) => [name, project]));
	const bySession = new Map(hub.sessionPlans?.map(({ session, plans }) => [session, plans]));
	const knownPlans = new Map([...otherPlans, ...byPlan]);
	const { ofBranch } = placingOf([], knownPlans, hub.slices.map(({ ref }) => ref));
	const work = threadWork(oneOffs.filter(({ item }) => !archived.has(workRow(item.id))), activity, list, threads);
	const ofWork = (kept, recent, thread) => {
		const records = [...recent, ...kept.flatMap(({ held }) => held)];
		const linked = records.filter(({ sessions }) => (sessions?.length ?? 0) > 0);
		const sessions = [...kept.flatMap(({ item }) => item.sessions), ...linked.flatMap(({ sessions }) => sessions ?? [])];
		const labels = records.flatMap(({ sessions, project }) => !sessions?.length && project !== void 0 ? [project] : []);
		if (thread !== void 0) sessions.push(thread.key);
		const pulled = new Set(thread?.pulls?.filter((pull) => inThreadRepository(pull, hub.origin)).map(({ number }) => number));
		return placeByEvidence(planLine(kept.flatMap(({ item }) => item.plan === null ? [] : [item.plan]), byPlan), planLine(sessions.flatMap((session) => bySession.get(session) ?? []), knownPlans, labels), pulled.size === 0 ? [] : hub.slices.filter(({ prs }) => prs.some(({ number }) => pulled.has(number))).map(({ plan }) => byPlan.get(plan)), linked.flatMap(({ branches = [] }) => branches.map(ofBranch))) ?? "";
	};
	for (const plan of hub.plans) placed.set(planRow(plan.name), plan.project ?? "");
	for (const thread of threads) {
		const { oneOffs: kept = [], activity: recent = [] } = work.get(thread.key) ?? {};
		const area = ofWork(kept, recent, thread);
		placed.set(threadRow(thread.key), area);
		for (const { item } of kept) placed.set(workRow(item.id), area);
		for (const item of recent) placed.set(workRow(item.id), area);
	}
	for (const one of oneOffs) {
		const key = workRow(one.item.id);
		if (!placed.has(key)) placed.set(key, ofWork([one], []));
	}
	for (const item of activity) {
		const key = workRow(item.id);
		if (!placed.has(key)) placed.set(key, item.project ?? "");
	}
	return placed;
}
// client/hub/area-model.ts
var AREA_COLORS = [
	"text-area-1",
	"text-area-2",
	"text-area-3",
	"text-area-4",
	"text-area-5",
	"text-area-6"
];
function areaOf(plan, areas) {
	const index = plan.area === void 0 ? -1 : areas.indexOf(plan.area);
	const color = index < 0 ? null : AREA_COLORS[index % AREA_COLORS.length] ?? null;
	return color === null || plan.area === void 0 ? {
		name: "No area",
		color: null
	} : {
		name: plan.area,
		color
	};
}
function lineageOf(plan, plans) {
	const followed = plan.follows;
	return {
		follows: followed === void 0 ? null : {
			name: followed,
			title: plans.find((one) => one.name === followed)?.title ?? null
		},
		followedBy: plans.filter((one) => one.follows === plan.name).sort((a, b) => Date.parse(b.firstSeenAt ?? "1970-01-01") - Date.parse(a.firstSeenAt ?? "1970-01-01") || (a.name < b.name ? -1 : 1)).map(({ name, title }) => ({
			name,
			title
		}))
	};
}
var KEY$1 = "upshot.hub-color";
function readHubColor(storage) {
	try {
		return storage.getItem(KEY$1) === "area" ? "area" : "type";
	} catch {
		return "type";
	}
}
function writeHubColor(color, storage) {
	try {
		storage.setItem(KEY$1, color);
	} catch {}
}
// client/hub/model.ts
var OPEN_STATES = new Set([
	"proposed",
	"authorized",
	"in progress"
]);
var CLOSED_WITHOUT_BUILD_STATES = new Set(["not kept", "superseded"]);
function countHubPlanSlices(plan, slices) {
	let merged = 0;
	let open = 0;
	let closedWithoutBuild = 0;
	let total = 0;
	for (const slice of slices) {
		if (slice.plan !== plan.name) continue;
		total += 1;
		if (slice.state === "merged") merged += 1;
		else if (OPEN_STATES.has(slice.state)) open += 1;
		else if (CLOSED_WITHOUT_BUILD_STATES.has(slice.state)) closedWithoutBuild += 1;
	}
	const isReplaced = plan.state === "superseded";
	return {
		total,
		merged,
		open,
		closedWithoutBuild,
		unreadable: plan.unreadableSlices,
		isReplaced,
		isContradictory: plan.state === "complete" && open > 0,
		countsTowardProjectOpen: !isReplaced
	};
}
function hubOpenWords(counts) {
	if (counts.total === 0 && counts.unreadable === 0) return "No slices";
	const prefix = counts.unreadable > 0 ? "at least " : "";
	if (counts.isReplaced) {
		if (counts.open === 0 && counts.unreadable === 0) return null;
		return `${prefix}${String(counts.open)} left open in a replaced plan`;
	}
	if (counts.open > 0 || counts.unreadable > 0) return `${prefix}${String(counts.open)} still open`;
	return null;
}
function hubProjectOpenSummary(plans) {
	let open = 0;
	let atLeast = false;
	for (const { counts } of plans) {
		if (!counts.countsTowardProjectOpen) continue;
		open += counts.open;
		if (counts.unreadable > 0) atLeast = true;
	}
	return {
		open,
		atLeast
	};
}
function compareNames(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
function orderHubPlans(plans) {
	const dated = [];
	const undated = [];
	for (const plan of plans) if (plan.firstSeenAt === null) undated.push(plan);
	else dated.push(plan);
	dated.sort((a, b) => {
		const timeA = a.firstSeenAt === null ? 0 : Date.parse(a.firstSeenAt);
		const timeB = b.firstSeenAt === null ? 0 : Date.parse(b.firstSeenAt);
		if (timeB !== timeA) return timeB - timeA;
		return compareNames(a.name, b.name);
	});
	undated.sort((a, b) => compareNames(a.name, b.name));
	return {
		dated,
		undated
	};
}
function groupByDay(items, timeOf, timeZone, now) {
	const keyFmt = new Intl.DateTimeFormat("en-CA", {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		timeZone
	});
	const labelFmt = new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone
	});
	const todayKey = keyFmt.format(new Date(now));
	const groups = [];
	const byKey = new Map();
	for (const item of items) {
		const time = timeOf(item);
		if (time === null) continue;
		const date = new Date(time);
		const key = keyFmt.format(date);
		let group = byKey.get(key);
		if (group === void 0) {
			group = {
				key,
				label: key === todayKey ? "Today" : labelFmt.format(date),
				items: []
			};
			byKey.set(key, group);
			groups.push(group);
		}
		group.items.push(item);
	}
	return groups;
}
function unavailableHubMessage(reason) {
	switch (reason) {
		case "no-default-branch": return "No verified default branch was found as last fetched (repositories with remotes require a verified origin/HEAD; local-only repositories require main or master).";
		case "unreadable": return "Plans could not be read from the verified default-branch commit (for example, the commit or planning index could not be read).";
		case "invalid-data": return "The Hub snapshot could not be read.";
		case "no-answer": return "The worker did not answer in time.";
		case "missing-folder": return "This project's registered folder is missing. If you moved or renamed it, run this command with the new folder, and the project keeps its records. It says first what it would do.";
	}
}
function hubAffectsWords(affects) {
	if (affects === void 0) return "Affected areas not recorded";
	return [affects.areas.length > 0 ? `Affects ${affects.areas.join(", ")}` : null, affects.unknown.length > 0 ? `Not a declared area: ${affects.unknown.join(", ")}` : null].filter((part) => part !== null).join(" · ");
}
function historyMessage(status) {
	switch (status) {
		case "shallow": return "This is a shallow clone, so plan first appearances on the default branch could not be read.";
		case "limit": return "The commit history search reached its limit, so older plans may appear under Start date unknown.";
		case "unavailable": return "Commit history could not be read, so plan first appearances are unknown.";
	}
}
function staleReason(reason) {
	switch (reason) {
		case "timeout": return "timed out";
		case "crash": return "reader exited";
		case "error": return "read failed";
	}
}
function stateTone(state) {
	switch (state) {
		case "active": return "border-mint/60 text-mint";
		case "complete": return "border-edge-strong text-ink";
		case "proposed": return "border-amber/60 text-amber";
		case "superseded": return "border-edge text-dim";
		case null: return "border-edge text-dim";
	}
}
// client/hub/attach-model.ts
var planKey = (name) => name.replace(/\.md$/, "");
function findPlans(plans, words, current) {
	const wanted = words.toLowerCase().split(/\s+/).filter((word) => word !== "");
	const { dated, undated } = orderHubPlans(plans);
	return [...dated, ...undated].filter(({ name, title }) => name !== current && wanted.every((word) => `${title} ${planKey(name)}`.toLowerCase().includes(word))).sort((a, b) => Number(a.state === "superseded") - Number(b.state === "superseded"));
}
function planFacts(plan, isArchived, timeZone, now) {
	return [
		plan.state ?? "state unknown",
		...isArchived ? ["archived"] : [],
		shortDay(plan.firstSeenAt, timeZone, now)
	].join(" · ");
}
function shortDay(time, timeZone, now) {
	if (time === null) return "start date unknown";
	const day = (at, withYear) => new Date(at).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		...withYear ? { year: "numeric" } : {},
		timeZone
	});
	const at = Date.parse(time);
	const full = day(at, true);
	if (full === day(now, true)) return "Today";
	const yearOf = (date) => new Date(date).toLocaleDateString("en-US", {
		year: "numeric",
		timeZone
	});
	return yearOf(at) === yearOf(now) ? day(at, false) : full;
}
function attachedByPlan(items, archived) {
	const byPlan = new Map();
	for (const item of items) {
		if (item.plan === null || archived.has(workRow(item.id))) continue;
		byPlan.set(item.plan, [...byPlan.get(item.plan) ?? [], item]);
	}
	const time = ({ startedAt }) => startedAt === null ? -1e400 : Date.parse(startedAt);
	for (const own of byPlan.values()) own.sort((a, b) => time(a) === time(b) ? 0 : time(b) - time(a));
	return byPlan;
}
// client/hub/threads-words.ts
var STATE_WORDS = {
	working: "working",
	answered: "answered",
	waiting: "waiting on you",
	stopped: "not working",
	unknown: "state not known"
};
var AUTHORS = {
	sent: "Sent to the thread",
	agent: "Agent",
	t3: "T3 Code"
};
var UNREAD_WORDS = {
	closed: "T3 Code isn't running on this PC. Open it, and the threads appear here.",
	unsupported: "T3 actions work only with the T3 Code desktop app on Windows, and it was not found on this PC.",
	unreadable: "T3 Code gave no list that can be read. This repository may not be a project there, T3 Code may be slow, or the list may be too long."
};
function waitingWords(row, answer) {
	if (answer !== null && answer.state !== "read" && answer.state !== "unreadable") return null;
	if (answer?.state !== "read" || answer.waiting === null) return row === "waiting" ? "This thread is waiting on you. Open it in T3 Code to see what it needs." : null;
	const { questions, permissions } = answer.waiting;
	const requests = permissions === 1 ? "A permission request" : `${String(permissions)} permission requests`;
	if (questions === 0) return permissions === 0 ? null : `${requests} ${permissions === 1 ? "waits" : "wait"} in T3 Code. Open the thread there to decide.`;
	const also = permissions === 0 ? "" : ` ${requests} also ${permissions === 1 ? "waits" : "wait"} there.`;
	if (questions > 1) return `This thread is waiting on your answer to ${String(questions)} questions.${also} Read them in T3 Code.`;
	return `This thread is waiting on your answer.${also} The Hub can't show the question's choices. If the messages below don't have it, read it in T3 Code.`;
}
function contradicts(row, answer) {
	if (answer === null || answer.state === "unreadable") return false;
	if (answer.state !== "read") return true;
	return answer.waiting !== null && answer.waiting.questions + answer.waiting.permissions > 0 !== (row === "waiting");
}
function unreadMessagesWords(state) {
	switch (state) {
		case "gone": return "This thread is no longer in the project's list in T3 Code.";
		case "off": return "T3 actions are off.";
		case "closed": return "T3 Code isn't running on this PC, so its messages can't be read.";
		case "unsupported": return UNREAD_WORDS.unsupported;
		case "unreadable": return "The messages are not readable here. They may be too long, or T3 Code took too long.";
	}
}
function moreWords(more) {
	if (more === 0) return null;
	return `These are the 50 newest threads, and any older one that works or waits. T3 Code has ${String(more)} more.`;
}
// client/hub/threads-model.ts
var PERIOD$1 = 3e4;
function useLook(reload) {
	import_react.useEffect(() => {
		const look = () => {
			if (document.visibilityState === "visible") reload();
		};
		const timer = setInterval(look, PERIOD$1);
		addEventListener("focus", look);
		document.addEventListener("visibilitychange", look);
		return () => {
			clearInterval(timer);
			removeEventListener("focus", look);
			document.removeEventListener("visibilitychange", look);
		};
	}, [reload]);
}
function useHubThreads(project) {
	const { data, problem, reload, accept } = useAnswer$1(`${THREADS_PATH}?project=${project}`, hubThreadsSchema, 0);
	const [isSwitching, setSwitching] = import_react.useState(false);
	const [switchProblem, setSwitchProblem] = import_react.useState(null);
	useLook(reload);
	const turn = async (isOn) => {
		setSwitching(true);
		setSwitchProblem(null);
		try {
			if ((await ask("PUT", `/api/hub-threads/switch`, threadsSwitchSchema, { isOn })).isOn) await reload();
			else accept({ state: "off" });
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			setSwitchProblem(error.reason === "refused" ? error.message : "Your PC did not answer, so the switch may not have changed.");
		}
		setSwitching(false);
	};
	return {
		list: data,
		isStale: problem !== null,
		isSwitching,
		switchProblem,
		turn: (isOn) => {
			if (!isSwitching) turn(isOn);
		},
		reload: () => {
			reload();
		}
	};
}
function useThreadMessages(project, thread) {
	const answer = useAnswer$1(`${THREADS_PATH}/messages?project=${project}&thread=${thread.key}`, threadMessagesSchema, Date.parse(thread.changedAt));
	const { data, reload } = answer;
	const held = import_react.useRef(null);
	import_react.useEffect(() => {
		held.current = data;
	}, [data]);
	import_react.useEffect(() => {
		if (contradicts(thread.state, held.current)) reload();
	}, [thread, reload]);
	return answer;
}
function useDemoT3(changed) {
	const { data, accept } = useAnswer$1(`${THREADS_PATH}/demo`, demoT3Schema, 0);
	const pressed = import_react.useRef(0);
	return {
		t3: data?.t3 ?? null,
		behave: (t3) => {
			pressed.current += 1;
			const own = pressed.current;
			ask("PUT", `${THREADS_PATH}/demo`, demoT3Schema, { t3 }).then((saved) => {
				if (own !== pressed.current) return;
				accept(saved);
				changed();
			}, () => void 0);
		}
	};
}
// client/hub/keep-model.ts
var CHOICE_WORDS = {
	keep: "Kept. It stays here when its session record is gone.",
	back: "Back in recent activity. It goes when its session record goes.",
	detach: "Detached. It is a one-off again."
};
function useKept(project, view, isArchive, changed, records) {
	const { data, problem, reload, accept } = useAnswer$1(`${ITEMS_PATH}?project=${project}`, hubItemsSchema, 0, "optional");
	const finished = import_react.useRef(0);
	const look = import_react.useCallback(async () => {
		const answer = await reload();
		finished.current += 1;
		return answer;
	}, [reload]);
	useLook(look);
	import_react.useEffect(() => {
		if (changed !== null) look();
	}, [changed, look]);
	const latest = import_react.useRef(records);
	import_react.useLayoutEffect(() => {
		latest.current = records;
	});
	const [held, setMemory] = import_react.useState(null);
	const memory = remember(held, view, data?.archived ?? null);
	if (memory !== held) setMemory(memory);
	const [lines, setLines] = import_react.useState(new Map());
	const [said, setSaid] = import_react.useState("");
	const shownView = import_react.useRef(0);
	const busy = import_react.useRef(new Set());
	const [pending, setPending] = import_react.useState(new Set());
	const [focus, setFocus] = import_react.useState(null);
	import_react.useLayoutEffect(() => () => {
		shownView.current += 1;
		setLines((before) => new Map([...before].flatMap(([row, line]) => line.kind === "unsaved" ? [[row, {
			...line,
			moved: true
		}]] : [])));
	}, [view]);
	import_react.useEffect(() => {
		if (focus !== null) focusAfter(focus.row, focus.next);
	}, [focus]);
	const show = import_react.useCallback((row, line, from) => {
		setLines((before) => {
			const next = new Map(before);
			if (from !== void 0) next.delete(from);
			if (line === null) next.delete(row);
			else next.set(row, line);
			return next;
		});
	}, []);
	const save = async (choice) => {
		const { title, row, words, next, from } = choice;
		const key = choiceKey(choice);
		if (busy.current.has(key)) return;
		busy.current.add(key);
		setPending((before) => new Set(before).add(row));
		const own = shownView.current;
		const unsaved = (why) => {
			show(row, {
				kind: "unsaved",
				words: `Not saved. ${why}`,
				retry: choice,
				moved: own !== shownView.current
			});
			setSaid(`${title}: not saved. ${why}`);
			setFocus({ row });
		};
		const drop = () => {
			show(row, null);
			setSaid(`${title} changed meanwhile, so nothing was done.`);
			setFocus({ row });
		};
		let after = row;
		let undo;
		try {
			const known = choice.isUndo === true || choice.action === "attach" || choice.action === "forget" && choice.isRemoval !== true && from !== choice.id ? await look() : data ?? NOTHING$1;
			if (known === null) {
				unsaved("Your PC did not answer.");
				return;
			}
			if (!applies(choice, known, latest.current)) {
				drop();
				return;
			}
			const since = finished.current;
			let answer;
			if ("what" in choice) {
				const { action, what } = choice;
				answer = await ask("POST", `${ITEMS_PATH}/${action}`, hubItemsSchema, {
					project,
					what
				});
				undo = {
					action: action === "archive" ? "bring-back" : "archive",
					what,
					title,
					row,
					isUndo: true
				};
			} else if (choice.action === "keep") {
				const { id, plan = null } = choice;
				const kept = await ask("POST", `${ITEMS_PATH}/keep`, keptAnswerSchema, plan === null ? {
					project,
					id,
					restore: choice.declined
				} : {
					project,
					id,
					plan
				});
				if (row.startsWith("work:")) after = workRow(kept.kept);
				undo = kept.did === "nothing" ? void 0 : plan !== null && kept.did === "attached" ? {
					action: "attach",
					id: kept.kept,
					plan: null,
					was: plan,
					title,
					row: after,
					isUndo: true
				} : {
					action: "forget",
					id: kept.kept,
					was: plan,
					title,
					row: after,
					from: id,
					isUndo: true
				};
				answer = kept;
			} else if (choice.action === "attach") {
				const { action, id, plan = null, was = null } = choice;
				const { suggestions } = choice;
				const saved = await ask("POST", `${ITEMS_PATH}/attach`, attachAnswerSchema, {
					project,
					id,
					plan,
					was,
					suggestions,
					isUndo: choice.isUndo
				});
				answer = saved;
				if (saved.changed) undo = {
					action,
					id,
					plan: was,
					was: plan,
					title,
					row,
					isUndo: true,
					suggestions: suggestions === void 0 ? void 0 : {
						before: suggestions.after,
						after: suggestions.before
					}
				};
			} else {
				answer = await ask("POST", `${ITEMS_PATH}/forget`, hubItemsSchema, {
					project,
					id: choice.id,
					was: choice.was ?? null,
					declined: choice.declined
				});
				if (row.startsWith("work:") && from !== void 0) after = workRow(from);
				if (from !== void 0) undo = {
					action: "keep",
					id: from,
					declined: choice.declined,
					title,
					row: after,
					isUndo: true
				};
			}
			const isNewest = finished.current === since;
			finished.current += 1;
			if (isNewest) accept(answer);
			else await look();
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			const now = error.code === "item-changed" || error.code === "plan-not-in-hub" ? await look() : null;
			if (now !== null && !applies(choice, now, latest.current)) {
				drop();
				return;
			}
			if (error.code === "plan-not-in-hub" || error.code === "item-changed") {
				show(row, {
					kind: "refused",
					words: error.message,
					choice,
					moved: own !== shownView.current
				});
				setSaid(`${title}: ${error.message}`);
				setFocus({ row });
				return;
			}
			unsaved(error.reason === "refused" ? error.message : "Your PC did not answer.");
			return;
		} finally {
			busy.current.delete(key);
			setPending((before) => new Set([...before].filter((one) => one !== row)));
		}
		const line = words === void 0 || undo === void 0 || own !== shownView.current ? null : {
			kind: "done",
			words,
			undo
		};
		show(after, line, row);
		setSaid(words === void 0 ? next === void 0 ? `Undone. ${title} is as it was.` : `${title} was removed.` : `${title}: ${words}`);
		setFocus({
			row: after,
			next
		});
	};
	const items = data?.items ?? null;
	const archived = archivedRows(data?.archived ?? []);
	const own = new Map([...lines].filter(([, line]) => {
		const choice = choiceOf(line);
		if (line.kind !== "unsaved") return data !== null && applies(choice, data, records);
		if (data === null) return true;
		return applies({
			...choice,
			isUndo: true
		}, data, records) && ("what" in choice || !archived.has(choiceKey(choice)));
	}));
	const isArchiveLine = (line) => line !== void 0 && "what" in choiceOf(line);
	const moved = movedRows(memory, isArchive);
	const stays = new Map([...own].filter(([, line]) => line.moved !== true));
	const others = placesOf(records.plans ?? [], items ?? []).filter(({ row }) => moved.has(row) && !isArchiveLine(stays.get(row))).map(({ what, row, title }) => [row, {
		kind: "done",
		words: ARCHIVE_WORDS[isArchive ? "bring-back" : "archive"],
		undo: {
			action: isArchive ? "archive" : "bring-back",
			what,
			row,
			title,
			isUndo: true
		}
	}]);
	const shown = new Map([...own, ...others]);
	return {
		items,
		isUnread: data === null && problem !== null,
		archived,
		left: new Set([...shown].filter(([row, line]) => isArchiveLine(line) && archived.has(row) !== isArchive && line.moved !== true).map(([row]) => row)),
		reload: () => {
			look();
		},
		lines: shown,
		stays,
		pending,
		canRemove: records.canRemove,
		said,
		choose: (choice) => {
			save(choice);
		},
		undo: (row) => {
			const line = shown.get(row);
			if (line?.kind === "done") save(line.undo);
		}
	};
}
var NOTHING$1 = {
	items: [],
	archived: []
};
var choiceOf = (line) => line.kind === "done" ? line.undo : line.kind === "unsaved" ? line.retry : line.choice;
var isAbout = (line, id) => {
	const choice = choiceOf(line);
	return !("what" in choice) && choice.id === id;
};
function applies(choice, { items, archived }, { activity, canRemove, plans }) {
	if (choice.action === "attach" && archived.some((what) => "item" in what && what.item === choice.id)) return false;
	return "what" in choice ? archiveApplies(choice, {
		archived,
		items,
		plans
	}) : stillApplies(choice, items, activity, canRemove);
}
function placesOf(plans, items) {
	return [...plans.map(({ name, title }) => ({
		what: { plan: name },
		row: planRow(name),
		title
	})), ...items.map(({ id, title }) => ({
		what: { item: id },
		row: workRow(id),
		title
	}))];
}
function rowElement(row) {
	return document.querySelector(`main [data-hub-row="${CSS.escape(row)}"]`);
}
function focusAfter(row, next) {
	const found = rowElement(row);
	const active = document.activeElement;
	if (active !== null && active !== document.body && found?.contains(active) !== true) return;
	(found?.querySelector("[data-hub-line]") ?? found?.querySelector("[data-hub-stop]") ?? (next?.isConnected === true ? next : null))?.focus();
}
function neighbourStop(row) {
	const stops = [...document.querySelectorAll("main [data-hub-stop]")];
	const inRow = (stop) => stop.closest("[data-hub-row]")?.getAttribute("data-hub-row") === row;
	const at = stops.findIndex(inRow);
	if (at < 0) return null;
	return stops.slice(at + 1).find((stop) => !inRow(stop)) ?? stops[at - 1] ?? null;
}
// client/hub/keys-model.ts
var MEANINGS = {
	j: "next",
	k: "previous",
	escape: "close",
	"/": "filters",
	n: "box"
};
function keyMeans({ key, repeat, isComposing, ctrlKey, altKey, metaKey, shiftKey, defaultPrevented }, lettersOn = true) {
	if (isComposing || ctrlKey || altKey || metaKey || shiftKey || defaultPrevented) return null;
	const means = MEANINGS[key.toLowerCase()] ?? null;
	if (!lettersOn && means !== "close") return null;
	return repeat && means !== "next" && means !== "previous" ? null : means;
}
var KEY = "upshot.hub-keys";
function readHubKeys(storage) {
	try {
		return storage.getItem(KEY) !== "off";
	} catch {
		return true;
	}
}
function writeHubKeys(on, storage) {
	try {
		storage.setItem(KEY, on ? "on" : "off");
	} catch {}
}
// client/hub/activity.tsx
function HubTypeFilter({ projectId, selectedPlan, type, planCount, activityCount, oneOffCount, mergedCount, threads, byArea = false, compact = false }) {
	const projectLink = useHubLink();
	const threadChoice = threads.isOffered ? [{
		value: "thread",
		label: "Threads",
		count: threads.isSure ? threads.rows : null
	}] : [];
	const choices = [
		{
			value: null,
			label: "All",
			count: threads.isSure && oneOffCount !== null && activityCount !== null ? planCount + activityCount + oneOffCount - mergedCount + threads.rows : null
		},
		{
			value: "plan",
			label: "Plans",
			count: planCount
		},
		...compact ? threadChoice : [],
		{
			value: "oneoff",
			label: "One-offs",
			count: oneOffCount
		},
		{
			value: "activity",
			label: "Recent activity",
			count: activityCount
		},
		...compact ? [] : threadChoice
	];
	return import_jsx_runtime.jsx("nav", {
		"aria-label": "Filter by type",
		className: "flex flex-wrap gap-1.5",
		"data-hub-filter": true,
		children: choices.filter(({ value, count }) => !compact || value === null || value === type || count !== 0).map((choice) => import_jsx_runtime.jsxs(Link, {
			"aria-current": choice.value === type ? "true" : void 0,
			className: "inline-flex min-h-7 items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 text-xs font-medium text-sub hover:text-ink aria-[current]:border-edge-strong aria-[current]:bg-elev aria-[current]:text-ink",
			to: projectLink("/hub", {
				project: projectId,
				plan: selectedPlan,
				type: choice.value
			}),
			children: [
				choice.value === null ? null : import_jsx_runtime.jsx(TypeMark, {
					byArea,
					type: choice.value
				}),
				choice.label,
				choice.count === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [compact ? " " : null, import_jsx_runtime.jsx("b", {
					className: "font-mono font-semibold text-dim",
					children: choice.count
				})] })
			]
		}, choice.label))
	});
}
var THREAD_SHAPE = "block size-2.25 rounded-full rounded-bl-none";
function TypeMark({ type, byArea }) {
	switch (type) {
		case "plan": return import_jsx_runtime.jsx("i", {
			"aria-hidden": "true",
			className: `block size-2.25 rounded-[2.5px] ${byArea ? "bg-sub" : "bg-sky"}`
		});
		case "activity": return import_jsx_runtime.jsx("i", {
			"aria-hidden": "true",
			className: "block h-1 w-2.75 rounded-xs bg-dim"
		});
		case "oneoff": return import_jsx_runtime.jsx(OneOffMark, { byArea });
		case "thread": return import_jsx_runtime.jsx("i", {
			"aria-hidden": "true",
			className: `${THREAD_SHAPE} ${byArea ? "bg-sub" : "bg-violet"}`
		});
	}
}
function HubActivityLimits({ activity, showRecent }) {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [activity.partial ? import_jsx_runtime.jsx(Notice$1, {
		icon: "warning",
		title: "Some activity could not be read",
		children: "At least one session record on this PC could not be read, so the Hub suggests no plans. You can still attach work yourself."
	}) : null, showRecent ? import_jsx_runtime.jsx("p", {
		className: "text-xs text-dim",
		children: "Recent activity comes from the session records that Upshot still holds, so older activity may be missing. Upshot keeps at most 200 finished sessions for each run file, and a session not seen for seven days counts as ended. Keep an item to make it stay."
	}) : null] });
}
// client/hub/start-words.ts
var KIND_WORDS = {
	idea: "Idea",
	fix: "Fix",
	question: "Question",
	build: "Build"
};
function kindOf(kind) {
	return startKindSchema.safeParse(kind).data ?? null;
}
function guessKind(text) {
	const words = text.trim();
	if (/\?|^(?:why|how|what|where|when|does|is|can)\b/i.test(words)) return "question";
	return /bug|fail|broken|crash|fix|error|wrong|flaky|stuck/i.test(words) ? "fix" : "idea";
}
function kindOfBox({ text, chosen, request }) {
	return request !== null && text === buildSentence(request) ? "build" : chosen ?? guessKind(text);
}
function blockedWords(text, kind, hub, request = null) {
	if (text.length > 8e3) return `This is ${text.length.toLocaleString("en-US")} characters long, and the Hub sends at most ${LONGEST_TEXT.toLocaleString("en-US")}. Shorten it to start a thread.`;
	if (kind !== "fix" && kind !== "build") return null;
	const what = kind === "fix" ? "A fix" : "A build";
	if (hub.status !== "available") return hub.reason === "no-default-branch" ? `${what} can't start here. It needs its own worktree, and this project has no verified default branch to start it from.` : `${what} can't start now. It needs its own worktree, and the Hub could not read the default branch to start it from.`;
	if (kind === "fix" || request === null || buildableSlice(hub, request) !== null) return null;
	return `The Hub no longer shows ${request} as proposed or authorized, so this request can't be sent with a code. Change the text to send it as an ordinary message.`;
}
function buildCaution(hub, request) {
	const slice = hub.status === "available" ? buildableSlice(hub, request) : null;
	const facts = slice === null ? [] : [
		...slice.state === "proposed" ? ["is only proposed"] : [],
		...slice.gates === null ? [] : ["has a gate"],
		...slice.dependsOn.some(({ resolved }) => !resolved) ? ["waits for another slice"] : []
	];
	return `${facts.length === 0 ? "" : `${request} ${facts.length === 3 ? `${facts[0] ?? ""}, ${facts[1] ?? ""} and ${facts[2] ?? ""}` : facts.join(" and ")}. `}The build checks by its own rules whether it may work on this slice, so this does not promise that work starts.`;
}
function editedWords(request) {
	return `This is no longer the exact request to build ${request}, so it goes as an ordinary message, without a code.`;
}
function enterMeans(event) {
	if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return "other";
	return event.repeat ? "held" : "send";
}
var NOT_SENT = "This was not sent, and nothing started. Your text is still here, so you can try again.";
var OFF = "T3 actions are off, so nothing started. Your text is still here.";
var LOST = "Your PC did not say whether this started, so a thread may be running. Look for it in T3 Code before you send this again.";
var ASKING = "Your PC did not answer. Checking whether it got your text…";
function earlierWords(title) {
	return `An earlier press had arrived after all, and that text was used: “${title}”. What is here now was not sent.`;
}
var START_WORDS = {
	starting: "starting…",
	"not-started": "not started",
	started: "started",
	unclear: "may have started"
};
function startNote({ state, reason }, isKept, isUnlisted = false) {
	switch (state) {
		case "starting": return null;
		case "started": return !isUnlisted ? null : "The Hub started this thread. T3 Code does not list it for this project now.";
		case "unclear": return "T3 Code didn't confirm the start. The thread may be running, so the Hub won't start it again by itself.";
		case "not-started": return `${notStarted(reason)} ${isKept ? "Your text is kept in this page." : "This page has only its title, not the whole text."}`;
	}
}
function notStarted(reason) {
	switch (reason) {
		case "closed": return "T3 Code isn't running, so nothing started.";
		case "unsupported": return `${UNREAD_WORDS.unsupported} Nothing started.`;
		case "unreadable": return "T3 Code gave no list for this project, so nothing started. This repository may not be a project there, or T3 Code may be slow.";
		case "off": return "T3 actions were turned off first, so nothing started.";
		case "stopped": return "The dashboard's server stopped first, so nothing started.";
		case "failed": return "T3 Code's command could not be run, so nothing started.";
		case "no-code": return "The Hub could not give this request its code just before the start, so nothing started. The slice may have changed, so look at its plan.";
		case null: return "Nothing started.";
	}
}
function ownStarts(starts, list) {
	const listed = new Set(list?.state === "read" ? [...list.moreStarts ?? [], ...list.threads.flatMap(({ start }) => start === void 0 ? [] : [start.press])] : []);
	return starts.filter(({ state, press }) => state !== "started" || list?.state === "read" && !listed.has(press));
}
// client/hub/start-parts.tsx
var RAIL_PLUS = "absolute -left-[2.03125rem] grid size-4.25 place-items-center rounded-full border border-dim bg-bg text-xs leading-none text-sub";
var QUIET_LINK = "cursor-pointer underline decoration-edge-strong underline-offset-4 hover:text-ink";
function KindMark({ kind, byArea = false }) {
	const color = byArea ? "text-sub" : {
		idea: "text-amber",
		fix: "text-rose",
		question: "text-mint",
		build: "text-sky"
	}[kind];
	const shape = {
		idea: "size-2.25 rounded-full bg-current",
		fix: "size-2 rotate-45 rounded-[1.5px] bg-current",
		question: "size-2.25 rounded-full border-2 border-current bg-bg",
		build: "size-2.25 rounded-[2.5px] border-2 border-current bg-bg"
	}[kind];
	return import_jsx_runtime.jsx("i", {
		"aria-hidden": "true",
		className: `block shrink-0 ${shape} ${color}`
	});
}
function ThreadMark({ kind, byArea }) {
	if (kind === null) return import_jsx_runtime.jsx("i", { className: `${THREAD_SHAPE} ring-[3px] ring-bg ${byArea ? "bg-sub" : "bg-violet"}` });
	return import_jsx_runtime.jsx("span", {
		className: "rounded-full bg-bg p-[3px]",
		children: import_jsx_runtime.jsx(KindMark, {
			byArea,
			kind
		})
	});
}
function KindWord({ kind }) {
	return import_jsx_runtime.jsx("span", {
		className: "shrink-0 text-2xs font-medium text-sub",
		children: KIND_WORDS[kind]
	});
}
function RemoveStart({ starts, press, focusNext, children }) {
	const [isRemoving, setRemoving] = import_react.useState(false);
	const [problem, setProblem] = import_react.useState(null);
	const remove = async () => {
		setRemoving(true);
		const why = await starts.remove(press);
		setRemoving(false);
		setProblem(why);
		if (why === null) focusNext();
	};
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-baseline gap-x-3 gap-y-1 px-2.5 pb-3 text-compact text-sub",
		children: [
			children === void 0 ? null : import_jsx_runtime.jsx("span", {
				className: "max-w-[64ch]",
				children
			}),
			import_jsx_runtime.jsx("button", {
				"aria-disabled": isRemoving,
				className: QUIET_LINK,
				type: "button",
				onClick: () => {
					if (!isRemoving) remove();
				},
				children: "Remove"
			}),
			problem === null ? null : import_jsx_runtime.jsx("span", {
				className: "text-rose",
				role: "alert",
				children: problem
			})
		]
	});
}
// client/hub/keys.tsx
var TYPING = "input, textarea, select, [role=textbox], [role=combobox], [role=listbox], [role=menu]";
var OVER_THE_PAGE = "dialog[open], :popover-open";
function useHubKeys(lettersOn) {
	import_react.useEffect(() => {
		const press = (event) => {
			const means = keyMeans(event, lettersOn);
			if (means === null || document.querySelector(OVER_THE_PAGE) !== null) return;
			const { target } = event;
			if (!(target instanceof HTMLElement) || target.isContentEditable || target.closest(TYPING) !== null) return;
			if (act(means, target)) event.preventDefault();
		};
		document.addEventListener("keydown", press);
		return () => {
			document.removeEventListener("keydown", press);
		};
	}, [lettersOn]);
}
function act(means, from) {
	switch (means) {
		case "next": return focusOn(stops().find((stop) => !stop.contains(from) && follows(from, stop)));
		case "previous": return focusOn(stops().findLast((stop) => !stop.contains(from) && !follows(from, stop)));
		case "close": return close(from);
		case "filters": return focusOn(find("[data-hub-filter] [aria-current]") ?? find("[data-hub-filter] a") ?? find("[data-hub-still]"));
		case "box": {
			const box = find("[data-hub-box]");
			box?.focus({ preventScroll: true });
			box?.scrollIntoView({ block: "center" });
			return box !== null;
		}
	}
}
function close(from) {
	const open = stops().filter((stop) => stop.getAttribute("aria-expanded") === "true");
	const row = from.closest("li[data-plan], li[data-thread]");
	const here = open.find((stop) => stop.closest("li") === row);
	const [only] = open;
	const chosen = here ?? (open.length === 1 ? only : void 0);
	if (chosen === void 0) return false;
	focusOn(chosen);
	chosen.click();
	return true;
}
function focusOn(element) {
	if (element === null || element === void 0) return false;
	element.focus({ preventScroll: true });
	element.scrollIntoView({ block: "nearest" });
	return true;
}
var find = (selector) => document.querySelector(`main ${selector}`);
var stops = () => [...document.querySelectorAll("main [data-hub-stop]")];
var follows = (from, stop) => (from.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
function KeyLine({ hasFilters, hasBox }) {
	const [isOn, setOn] = import_react.useState(() => readHubKeys(localStorage));
	useHubKeys(isOn);
	return import_jsx_runtime.jsxs("p", {
		className: "flex flex-wrap gap-x-3 gap-y-1 text-xs text-dim",
		"data-hub-keys": true,
		children: [isOn ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsxs("span", { children: [
				import_jsx_runtime.jsx(Kbd, { children: "J" }),
				" and ",
				import_jsx_runtime.jsx(Kbd, { children: "K" }),
				" move"
			] }),
			import_jsx_runtime.jsxs("span", { children: [import_jsx_runtime.jsx(Kbd, { children: "Enter" }), " opens"] }),
			import_jsx_runtime.jsxs("span", { children: [import_jsx_runtime.jsx(Kbd, { children: "Esc" }), " closes"] }),
			hasFilters ? import_jsx_runtime.jsxs("span", { children: [import_jsx_runtime.jsx(Kbd, { children: "/" }), " goes to the filters"] }) : null,
			hasBox ? import_jsx_runtime.jsxs("span", { children: [import_jsx_runtime.jsx(Kbd, { children: "N" }), " goes to the box"] }) : null
		] }) : import_jsx_runtime.jsx("span", { children: "Letter keys are off." }), import_jsx_runtime.jsx("button", {
			className: QUIET_LINK,
			type: "button",
			onClick: () => {
				setOn(!isOn);
				writeHubKeys(!isOn, localStorage);
			},
			children: isOn ? "Turn keys off" : "Turn on"
		})]
	});
}
function Kbd({ children }) {
	return import_jsx_runtime.jsx("kbd", {
		className: "rounded border border-edge-strong px-1.5 font-mono text-2xs",
		children
	});
}
// client/hub/replacement-model.ts
var CLOSED = new Set(["not kept", "superseded"]);
function describeReplacement(plan, slices, replacements) {
	const own = slices.filter((slice) => slice.plan === plan.name);
	const byRef = new Map(replacements.map((one) => [one.slice, one]));
	const successors = new Map();
	const within = [];
	const unclear = [];
	let replacedSlices = 0;
	for (const slice of own) {
		const replacement = slice.state === "superseded" ? byRef.get(slice.ref) : void 0;
		if (replacement === void 0) continue;
		if (replacement.targets.length === 0) {
			unclear.push({
				slice,
				text: replacement.text
			});
			continue;
		}
		replacedSlices += 1;
		for (const target of replacement.targets) {
			const move = {
				from: slice,
				to: target.slice
			};
			if (target.plan === plan.name) within.push(move);
			else successors.set(target.plan, [...successors.get(target.plan) ?? [], move]);
		}
	}
	const all = own.length + plan.unreadableSlices;
	const replaced = plan.state === "superseded";
	const nothingBuilt = own.length > 0 && plan.unreadableSlices === 0 && own.every((slice) => CLOSED.has(slice.state));
	const part = replacedSlices > 0 && replacedSlices < all ? `${String(replacedSlices)} of ${String(all)} slices replaced` : null;
	const header = plan.replacedBy?.targets ?? [];
	const headerUnclear = plan.replacedBy && header.length === 0 ? plan.replacedBy.text : null;
	const retired = plan.retired ?? null;
	const named = new Set(header.map((target) => target.plan));
	return {
		header,
		headerUnclear,
		retired,
		unnamed: header.length === 0 ? [] : [...successors.keys()].filter((name) => !named.has(name)),
		replaced,
		nothingBuilt,
		part,
		replacedSlices,
		successors: [...successors].map(([name, moves]) => ({
			plan: name,
			moves
		})),
		within,
		unclear,
		noSlices: all === 0,
		unreadable: plan.unreadableSlices,
		noneRecorded: !replaced && !nothingBuilt && replacedSlices === 0 && unclear.length === 0 && !plan.replacedBy && retired === null
	};
}
// client/hub/replacement.tsx
var outcomeOf$1 = ({ hub, plan }) => describeReplacement(plan, hub.slices, hub.replacements ?? []);
var titleOf$1 = (hub, name) => hub.plans.find((one) => one.name === name)?.title ?? name;
var CHIP$1 = "inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub";
var LINKED$1 = "underline-offset-2 hover:underline";
function ReplacedMark() {
	return import_jsx_runtime.jsx("span", {
		className: CHIP$1,
		children: "Replaced"
	});
}
function ReplacementMarks({ hub, plan }) {
	const { replaced, nothingBuilt, part, successors, unclear, header, headerUnclear, retired, unnamed } = outcomeOf$1({
		hub,
		plan
	});
	if (!replaced && !nothingBuilt && part === null && unclear.length === 0 && retired === null && headerUnclear === null) return null;
	const derived = successors.map((one) => one.plan);
	return import_jsx_runtime.jsxs("div", {
		className: "flex basis-full flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-sub",
		"data-replacement": plan.name,
		children: [
			replaced ? import_jsx_runtime.jsx(ReplacedMark, {}) : null,
			retired === null ? null : import_jsx_runtime.jsx("span", {
				className: CHIP$1,
				children: "Retired"
			}),
			nothingBuilt ? import_jsx_runtime.jsx("span", {
				className: CHIP$1,
				children: "Nothing built"
			}) : null,
			part === null ? null : import_jsx_runtime.jsx("span", {
				className: CHIP$1,
				children: part
			}),
			unclear.length === 0 && headerUnclear === null ? null : import_jsx_runtime.jsx("span", {
				className: CHIP$1,
				children: "Replacement unclear"
			}),
			retired === null ? null : import_jsx_runtime.jsx("span", {
				className: "wrap-anywhere",
				children: retired
			}),
			header.length > 0 ? import_jsx_runtime.jsxs("span", { children: ["by ", import_jsx_runtime.jsx(TargetLinks, {
				hub,
				targets: header
			})] }) : derived.length > 0 ? import_jsx_runtime.jsxs("span", { children: [replaced ? "by " : "moved to ", import_jsx_runtime.jsx(PlanLinks, {
				hub,
				plans: derived
			})] }) : replaced ? import_jsx_runtime.jsx(PlanTextLink, {
				hub: hub.id,
				plan: plan.name,
				words: "See its text"
			}) : null,
			unnamed.length === 0 ? null : import_jsx_runtime.jsxs("span", { children: ["slices also name ", import_jsx_runtime.jsx(PlanLinks, {
				hub,
				plans: unnamed
			})] })
		]
	});
}
function PlanLinks({ hub, plans }) {
	return plans.map((name, index) => import_jsx_runtime.jsxs("span", { children: [index === 0 ? null : ", ", import_jsx_runtime.jsx(PlanTextLink, {
		hub: hub.id,
		plan: name,
		words: titleOf$1(hub, name)
	})] }, name));
}
function TargetLinks({ hub, targets }) {
	const projectLink = useHubLink();
	return targets.map((target, index) => import_jsx_runtime.jsxs("span", { children: [index === 0 ? null : ", ", import_jsx_runtime.jsx(Link, {
		className: `text-ink ${LINKED$1}`,
		state: { defaultOnly: true },
		to: projectLink("/plan", {
			project: hub.id,
			plan: target.plan,
			slice: target.slice
		}),
		children: target.slice ?? titleOf$1(hub, target.plan)
	})] }, index));
}
function ReplacementDetails({ hub, plan, showsRetired = true }) {
	const outcome = outcomeOf$1({
		hub,
		plan
	});
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Replacement",
		className: "flex flex-col gap-1.5 text-compact text-sub",
		children: [
			import_jsx_runtime.jsx("p", { children: summary(outcome) }),
			outcome.retired === null || !showsRetired ? null : import_jsx_runtime.jsxs("p", {
				className: "wrap-anywhere",
				children: ["Retired: ", outcome.retired]
			}),
			outcome.header.length === 0 ? null : import_jsx_runtime.jsxs("p", { children: ["This plan names ", import_jsx_runtime.jsx(TargetLinks, {
				hub,
				targets: outcome.header
			})] }),
			outcome.headerUnclear === null ? null : import_jsx_runtime.jsxs("p", {
				className: "wrap-anywhere",
				children: ["Replacement unclear, written as ", import_jsx_runtime.jsx("q", {
					className: "font-mono text-xs",
					children: outcome.headerUnclear
				})]
			}),
			outcome.unnamed.length === 0 ? null : import_jsx_runtime.jsxs("p", { children: ["Its slices also name ", import_jsx_runtime.jsx(PlanLinks, {
				hub,
				plans: outcome.unnamed
			})] }),
			outcome.successors.map((successor) => import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-1 border-l border-edge pl-3",
				children: [import_jsx_runtime.jsx(PlanTextLink, {
					hub: hub.id,
					plan: successor.plan,
					words: titleOf$1(hub, successor.plan)
				}), import_jsx_runtime.jsx(Moves, {
					hub,
					moves: successor.moves,
					plan: successor.plan
				})]
			}, successor.plan)),
			outcome.within.length === 0 ? null : import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-1 border-l border-edge pl-3",
				children: [import_jsx_runtime.jsx("span", { children: "Within this plan" }), import_jsx_runtime.jsx(Moves, {
					hub,
					moves: outcome.within,
					plan: plan.name
				})]
			}),
			outcome.unclear.map(({ slice, text }) => import_jsx_runtime.jsxs("p", {
				className: "wrap-anywhere",
				children: [
					"Replacement unclear for slice ",
					import_jsx_runtime.jsx("span", {
						className: "font-mono",
						children: slice.id
					}),
					", written as ",
					import_jsx_runtime.jsx("q", {
						className: "font-mono text-xs",
						children: text
					})
				]
			}, slice.ref)),
			outcome.replaced && outcome.successors.length === 0 && outcome.header.length === 0 ? import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx(PlanTextLink, {
				hub: hub.id,
				plan: plan.name,
				words: "Its own text may say what replaced it"
			}) }) : null
		]
	});
}
function summary(outcome) {
	const marks = [
		outcome.replaced ? "Replaced" : null,
		outcome.retired === null ? null : "Retired",
		outcome.nothingBuilt ? "Nothing built" : null,
		outcome.part,
		outcome.noneRecorded ? "No replacement recorded" : null,
		outcome.noSlices ? "No slices" : null,
		outcome.unreadable > 0 ? "Some slices could not be read" : null
	].filter((mark) => mark !== null);
	return marks.length === 0 ? "Replacement" : marks.join(" · ");
}
function Moves({ hub, plan, moves }) {
	const projectLink = useHubLink();
	const byTarget = new Map();
	for (const { from, to } of moves) byTarget.set(to, [...byTarget.get(to) ?? [], from.id]);
	return import_jsx_runtime.jsx("ul", {
		className: "flex flex-col gap-0.5 text-xs",
		children: [...byTarget].map(([ref, ids]) => {
			const target = ref === null ? null : hub.slices.find((slice) => slice.ref === ref);
			return import_jsx_runtime.jsxs("li", { children: [
				ids.length === 1 ? "Slice " : "Slices ",
				import_jsx_runtime.jsx("span", {
					className: "font-mono",
					children: ids.join(", ")
				}),
				" → ",
				target ? import_jsx_runtime.jsxs(Link, {
					className: `text-ink ${LINKED$1}`,
					state: { defaultOnly: true },
					to: projectLink("/plan", {
						project: hub.id,
						plan,
						slice: target.ref
					}),
					children: [
						import_jsx_runtime.jsx("span", {
							className: "font-mono",
							children: target.id
						}),
						" ",
						target.title
					]
				}) : "the whole plan"
			] }, ref ?? "");
		})
	});
}
function PlanTextLink({ hub, plan, words }) {
	const projectLink = useHubLink();
	return import_jsx_runtime.jsx(Link, {
		className: `text-ink ${LINKED$1}`,
		state: { defaultOnly: true },
		to: projectLink("/plan", {
			project: hub,
			plan
		}),
		children: words
	});
}
function SliceReplacement({ hub, slice }) {
	if (slice.state !== "superseded") return null;
	const replacement = hub.replacements?.find((one) => one.slice === slice.ref);
	if (replacement === void 0) return null;
	return import_jsx_runtime.jsx("span", { children: import_jsx_runtime.jsx("span", {
		className: "relative z-10 inline-block text-2xs text-sub wrap-anywhere",
		children: replacement.targets.length === 0 ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: ["Replacement unclear: ", replacement.text] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			"Replaced by",
			" ",
			import_jsx_runtime.jsx(TargetLinks, {
				hub,
				targets: replacement.targets
			})
		] })
	}) });
}
// client/hub/waves.ts
function planWaves(graph, slices) {
	return [new Set([...graph.columns[0] ?? [], ...graph.independent]), ...graph.columns.slice(1).map((column) => new Set(column))].map((refs) => slices.filter(({ ref }) => refs.has(ref))).filter((wave) => wave.length > 0);
}
var WAITING = new Set([
	"proposed",
	"authorized",
	"in progress"
]);
function waitsElsewhere({ state, dependsOn }, own) {
	if (!WAITING.has(state)) return [];
	return dependsOn.filter(({ resolved, target }) => !resolved && (target === null || !own.has(target)));
}
function dependencyWords(text) {
	return text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
}
// client/hub/plan-waves.tsx
var OPENED_HERE = { openedHubPlan: true };
var openedHere = (state) => typeof state === "object" && state !== null && "openedHubPlan" in state;
function usePlanToggle(projectId, plan, isOpen, anotherIsOpen) {
	const projectLink = useHubLink();
	const location = useLocation();
	const { key } = location;
	const state = location.state;
	const { type, still, only } = useParameters();
	const navigate = useNavigate();
	const closing = import_react.useRef(false);
	import_react.useEffect(() => {
		closing.current = false;
	}, [key]);
	const shared = {
		preventScrollReset: true,
		"aria-expanded": isOpen
	};
	if (!isOpen) {
		const to = projectLink("/hub", {
			project: projectId,
			plan,
			type,
			still,
			only
		});
		return {
			...shared,
			to,
			replace: anotherIsOpen,
			state: anotherIsOpen ? replacingState(location, state) : OPENED_HERE
		};
	}
	return {
		...shared,
		to: projectLink("/hub", {
			project: projectId,
			type,
			still,
			only
		}),
		replace: true,
		state: replacingState(location, null),
		onClick: (event) => {
			if (!openedHere(state) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			event.preventDefault();
			if (closing.current) return;
			closing.current = true;
			navigate(-1);
		}
	};
}
function PlanWaves({ hub, plan, starts }) {
	const projectLink = useHubLink();
	const slices = hub.slices.filter((slice) => slice.plan === plan.name);
	const graph = dependencyGraph(hub, {
		plan: plan.name,
		showsMerged: true
	});
	const waves = planWaves(graph, slices);
	const own = new Set(slices.map(({ ref }) => ref));
	const targets = new Map(hub.slices.map((slice) => [slice.ref, slice]));
	const projects = hub.projects?.length ? new Map(hub.plans.map(({ name, project }) => [name, project ?? ""])) : null;
	const unreadable = plan.unreadableSlices;
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3 px-2.5 pt-1 pb-3",
		children: [
			unreadable === 0 ? null : import_jsx_runtime.jsx(Notice$1, {
				icon: "warning",
				title: "This grid is incomplete",
				children: unreadable === 1 ? "1 slice of this plan could not be read." : `${String(unreadable)} slices of this plan could not be read.`
			}),
			graph.cycles.length === 0 ? null : import_jsx_runtime.jsxs(Notice$1, {
				icon: "warning",
				title: "Some slices wait on each other",
				children: [graph.cycles.map((cycle) => cycle.length === 1 ? `${cycle.join("")} waits on itself` : `${cycle.join(", ")} wait on each other`).join("; "), "."]
			}),
			import_jsx_runtime.jsx(ReplacementDetails, {
				hub,
				plan
			}),
			waves.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: unreadable === 0 ? "This plan has no slices." : "No slice of this plan could be read."
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim",
				children: "A wave is a slice's depth in the plan's dependencies. It does not say what is authorized, running or next."
			}), waves.map((wave, index) => {
				const label = waves.length > 1 ? `Wave ${String(index + 1)}` : "Slices";
				return import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3",
					children: [import_jsx_runtime.jsx("h4", {
						className: "label pt-1.5 text-sub",
						children: label
					}), import_jsx_runtime.jsx("ul", {
						"aria-label": label,
						className: "grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2",
						children: wave.map((slice) => import_jsx_runtime.jsx(SliceCell, {
							section: hub,
							own,
							slice,
							starts,
							targets,
							projects
						}, slice.ref))
					})]
				}, label);
			})] }),
			import_jsx_runtime.jsx("p", {
				className: "text-compact",
				children: import_jsx_runtime.jsx(Link, {
					className: "text-mint underline-offset-2 hover:underline",
					state: { defaultOnly: true },
					to: projectLink("/plan", {
						project: hub.id,
						plan: plan.name
					}),
					children: "Read the plan"
				})
			})
		]
	});
}
function BuildThis({ slice, starts }) {
	const { text, phase } = useHookstate(starts.box.state).get({ noproxy: true });
	const [asked, setAsked] = import_react.useState(null);
	if (asked !== null && asked !== text) setAsked(null);
	const sentence = buildSentence(slice);
	const isAsking = asked === text && titleOf$2(text) !== "" && text !== sentence;
	const replace = import_react.useRef(null);
	const button = import_react.useRef(null);
	const next = import_react.useRef(null);
	import_react.useEffect(() => {
		(next.current === "question" ? replace : next.current === "button" ? button : null)?.current?.focus();
		next.current = null;
	}, [isAsking]);
	const fill = () => {
		setAsked(null);
		if (!starts.box.fill(slice)) return;
		starts.field.current?.focus();
		starts.field.current?.scrollIntoView({ block: "center" });
	};
	if (isAsking) return import_jsx_runtime.jsxs("span", {
		className: "relative z-10 flex flex-col items-start gap-1 text-2xs text-ink",
		role: "group",
		"aria-label": `Replace the text in the box with the request to build ${slice}?`,
		children: ["The box already holds text. Replace it?", import_jsx_runtime.jsxs("span", {
			className: "flex gap-2.5",
			children: [import_jsx_runtime.jsx("button", {
				ref: replace,
				className: QUIET_LINK,
				type: "button",
				onClick: fill,
				children: "Replace it"
			}), import_jsx_runtime.jsx("button", {
				className: QUIET_LINK,
				type: "button",
				onClick: () => {
					next.current = "button";
					setAsked(null);
				},
				children: "Keep it"
			})]
		})]
	});
	return import_jsx_runtime.jsx("button", {
		ref: button,
		"aria-disabled": phase !== "ready",
		className: `relative z-10 self-start text-2xs text-mint aria-disabled:opacity-40 ${QUIET_LINK}`,
		type: "button",
		onClick: () => {
			if (phase !== "ready") return;
			if (titleOf$2(text) === "" || text === sentence) fill();
			else {
				next.current = "question";
				setAsked(text);
			}
		},
		children: "Build this slice"
	});
}
function SliceCell({ section, slice, own, targets, starts, projects }) {
	const projectLink = useHubLink();
	const hub = section.id;
	const waits = waitsElsewhere(slice, own);
	const linkOf = (one) => projectLink("/plan", {
		project: hub,
		plan: one.plan,
		slice: one.ref
	});
	return import_jsx_runtime.jsxs("li", {
		className: `relative flex min-w-0 flex-col gap-1 rounded-lg border px-2 py-1.5 text-xs wrap-anywhere ${cellTone(slice.state)}`,
		"data-slice": slice.ref,
		children: [
			import_jsx_runtime.jsx(Link, {
				className: "after:absolute after:inset-0 after:rounded-lg hover:underline",
				"data-hub-stop": true,
				state: { defaultOnly: true },
				title: slice.title,
				to: linkOf(slice),
				children: import_jsx_runtime.jsxs("span", {
					className: "line-clamp-2",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "mr-0.5 font-mono font-medium text-sky",
							children: slice.id
						}),
						" ",
						slice.title
					]
				})
			}),
			import_jsx_runtime.jsx("span", {
				className: "text-2xs text-sub",
				children: slice.state
			}),
			import_jsx_runtime.jsx(SliceReplacement, {
				hub: section,
				slice
			}),
			starts === void 0 || buildableSlice(section, slice.ref) === null ? null : import_jsx_runtime.jsx(BuildThis, {
				slice: slice.ref,
				starts
			}),
			import_jsx_runtime.jsx("span", {
				className: "flex flex-wrap gap-x-1.5 font-mono text-2xs text-sub",
				children: slice.prs.length === 0 ? import_jsx_runtime.jsx("span", {
					className: "font-sans",
					children: "No pull request named"
				}) : slice.prs.map(({ number, url }, index) => {
					const address = gitHubLink(url);
					const name = `#${String(number)}`;
					return address === null ? import_jsx_runtime.jsx("span", { children: name }, index) : import_jsx_runtime.jsx("a", {
						className: "relative z-10 text-mint underline underline-offset-2",
						href: address,
						rel: "noreferrer",
						target: "_blank",
						children: name
					}, index);
				})
			}),
			waits.length === 0 ? null : import_jsx_runtime.jsxs("span", {
				className: "text-2xs text-amber",
				children: ["Also waits for ", waits.map(({ text, target }, index) => {
					const found = target === null ? void 0 : targets.get(target);
					const other = found === void 0 ? void 0 : projects?.get(found.plan);
					const words = dependencyWords(text);
					return import_jsx_runtime.jsxs("span", { children: [
						index === 0 ? null : ", ",
						found === void 0 ? words : import_jsx_runtime.jsx(Link, {
							className: "relative z-10 underline underline-offset-2",
							state: { defaultOnly: true },
							to: linkOf(found),
							children: words
						}),
						other === void 0 || other === projects?.get(slice.plan) ? null : ` in ${areaName(other)}`
					] }, index);
				})]
			})
		]
	});
}
function cellTone(state) {
	switch (state) {
		case "merged": return "border-sky/40 bg-sky/10 text-ink";
		case "in progress": return "border-mint/60 bg-mint/10 text-ink";
		case "authorized": return "border-sky/40 text-ink";
		case "proposed": return "border-dashed border-edge-strong text-ink";
		case "not kept":
		case "superseded": return "border-edge text-dim line-through";
	}
}
// client/hub/attach.tsx
var LINKED = "text-left font-medium text-ink underline-offset-2 hover:underline";
function attachChoices(attach, kept, { id, title, plan, declined = null }, row, hint) {
	return [
		...attach.plans?.some(({ name }) => name !== plan) !== true ? [] : [{
			id: `attach:${id}`,
			label: plan === null ? "Attach to a plan…" : "Attach to another plan…",
			hint,
			choose: () => {
				attach.open(row, id, plan);
			}
		}],
		...plan !== null || declined === null ? [] : [{
			id: `again:${id}`,
			label: "Suggest a plan again",
			hint,
			choose: () => {
				kept.choose({
					action: "attach",
					id,
					title,
					row,
					suggestions: {
						before: declined,
						after: null
					},
					words: "The Hub can suggest a plan for this again."
				});
			}
		}],
		...plan === null ? [] : [{
			id: `detach:${id}`,
			label: "Detach",
			hint,
			choose: () => {
				kept.choose({
					action: "attach",
					id,
					plan: null,
					was: plan,
					title,
					row,
					suggestions: {
						before: declined,
						after: "all"
					},
					words: CHOICE_WORDS.detach
				});
			}
		}]
	];
}
function AttachField({ attach, row }) {
	return attach.picking?.row === row && attach.plans !== null ? import_jsx_runtime.jsx(OpenField, {
		attach,
		picking: attach.picking,
		plans: attach.plans
	}) : null;
}
function OpenField({ attach, picking, plans }) {
	const id = import_react.useId();
	const now = useNow();
	const section = import_react.useRef(null);
	const field = import_react.useRef(null);
	const found = findPlans(plans, picking.words, picking.plan);
	const at = Math.max(0, found.findIndex(({ name }) => name === picking.marked));
	const marked = found[at];
	import_react.useLayoutEffect(() => {
		const active = document.activeElement;
		if (active !== null && active !== document.body && section.current?.closest("li")?.contains(active) !== true) return;
		field.current?.focus({ preventScroll: true });
		section.current?.scrollIntoView({ block: "nearest" });
	}, []);
	const move = (step) => {
		const next = found[(at + step + found.length) % found.length];
		if (next === void 0) return;
		attach.mark(next.name);
		document.getElementById(optionId(id, found.indexOf(next)))?.scrollIntoView({ block: "nearest" });
	};
	return import_jsx_runtime.jsxs("section", {
		ref: section,
		"aria-label": `Attach ${picking.title} to a plan`,
		className: "flex flex-col gap-2 px-2.5 pt-0.5 pb-3 text-compact",
		onKeyDown: (event) => {
			if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
			event.preventDefault();
			attach.cancel();
		},
		children: [
			import_jsx_runtime.jsx(Field, {
				isLabelHidden: true,
				label: "Find a plan to attach to",
				children: (control) => import_jsx_runtime.jsx("input", {
					...control,
					ref: field,
					"aria-activedescendant": marked === void 0 ? void 0 : optionId(id, at),
					"aria-autocomplete": "list",
					"aria-controls": `${id}-plans`,
					"aria-describedby": `${id}-keys`,
					"aria-expanded": true,
					autoComplete: "off",
					placeholder: "Find a plan…",
					role: "combobox",
					value: picking.words,
					onChange: ({ target }) => {
						attach.write(target.value);
					},
					onKeyDown: (event) => {
						if (event.nativeEvent.isComposing) return;
						const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
						if (step !== 0) {
							event.preventDefault();
							move(step);
						} else if (event.key === "Enter") {
							event.preventDefault();
							if (!event.repeat && marked !== void 0) attach.attach(marked);
						}
					}
				})
			}),
			import_jsx_runtime.jsx("ul", {
				"aria-label": "Plans",
				className: "flex max-h-53 flex-col overflow-y-auto overscroll-contain rounded-lg border border-edge bg-bg p-1",
				id: `${id}-plans`,
				role: "listbox",
				children: found.length === 0 ? import_jsx_runtime.jsxs("li", {
					"aria-disabled": "true",
					"aria-selected": "false",
					className: "px-2.5 py-2 wrap-anywhere text-sub",
					role: "option",
					children: [
						"No plan has “",
						picking.words,
						"” in its name."
					]
				}) : found.map((plan, index) => import_jsx_runtime.jsxs("li", {
					"aria-selected": index === at,
					className: "flex min-h-8 shrink-0 cursor-pointer flex-wrap items-baseline gap-x-2.5 rounded-md px-2.5 py-1.5 hover:bg-hover aria-selected:bg-elev",
					id: optionId(id, index),
					role: "option",
					onClick: () => {
						attach.attach(plan);
					},
					onMouseDown: (event) => {
						event.preventDefault();
					},
					children: [
						import_jsx_runtime.jsx("i", {
							"aria-hidden": "true",
							className: `size-2 shrink-0 rounded-[2px] ${plan.state === "superseded" ? "border-[1.5px] border-dim" : "bg-sky"}`
						}),
						import_jsx_runtime.jsx("span", {
							className: `min-w-0 flex-1 basis-40 wrap-anywhere ${plan.state === "superseded" ? "text-sub" : "font-medium text-ink"}`,
							children: plan.title
						}),
						import_jsx_runtime.jsx("span", {
							className: "text-xs text-sub",
							children: planFacts(plan, attach.isArchived(plan.name), shownZone(), now)
						})
					]
				}, plan.name))
			}),
			import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-sub",
				children: [import_jsx_runtime.jsxs("span", {
					id: `${id}-keys`,
					children: [import_jsx_runtime.jsx(Kbd, { children: "Enter" }), " attaches it to the marked plan. You can undo that."]
				}), import_jsx_runtime.jsx("button", {
					className: QUIET_LINK,
					type: "button",
					onClick: attach.cancel,
					children: "Cancel"
				})]
			})
		]
	});
}
var optionId = (id, index) => `${id}-plan-${String(index)}`;
function AttachedTo({ attach, name }) {
	const plan = attach.plans?.find((one) => one.name === name);
	if (attach.plans !== null && plan === void 0) return import_jsx_runtime.jsxs("span", { children: ["Plan not found: ", import_jsx_runtime.jsx("span", {
		className: "font-mono wrap-anywhere",
		children: planKey(name)
	})] });
	return import_jsx_runtime.jsxs("span", {
		className: "inline-flex flex-wrap gap-x-1.5",
		children: [import_jsx_runtime.jsx("span", { children: "Attached to" }), plan === void 0 ? import_jsx_runtime.jsx("span", {
			className: "font-mono wrap-anywhere",
			children: planKey(name)
		}) : import_jsx_runtime.jsx(PlanLink, {
			attach,
			plan
		})]
	});
}
function PlanLink({ attach, plan }) {
	const projectLink = useHubLink();
	const location = useLocation();
	const state = location.state;
	const { projectId, type, selectedPlan, areas, goToPlan } = attach;
	const isArchived = attach.isArchived(plan.name);
	const shownIn = type === "plan" && !isArchived ? type : null;
	const to = projectLink("/hub", {
		project: projectId,
		plan: plan.name,
		type: shownIn,
		only: isArchived ? "archived" : null
	});
	const history = new URLSearchParams(location.search).get("area") !== new URLSearchParams(to.split("?")[1]).get("area") || isArchived || shownIn !== type ? {} : selectedPlan === plan.name ? {
		replace: true,
		state
	} : attach.plans?.some(({ name }) => name === selectedPlan) === true ? {
		replace: true,
		state: replacingState(location, state)
	} : { state: OPENED_HERE };
	return import_jsx_runtime.jsxs(Link, {
		...history,
		className: `${LINKED} wrap-anywhere`,
		preventScrollReset: true,
		to,
		onClick: ({ button, metaKey, ctrlKey, shiftKey, altKey }) => {
			if (button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey) goToPlan(plan.name);
		},
		children: [import_jsx_runtime.jsx("i", {
			"aria-hidden": "true",
			className: `mr-1.5 inline-block size-2 rounded-[2px] ${areas === null ? "bg-sky" : `bg-current ${areaOf(plan, areas).color ?? "text-dim"}`}`
		}), plan.title]
	});
}
function AttachedList({ attach, plan }) {
	const now = useNow();
	const items = attach.attachedTo(plan);
	if (items.length === 0) return null;
	return import_jsx_runtime.jsxs("details", {
		className: "pt-0.5 text-xs text-sub open:basis-full",
		"data-hub-attached": true,
		children: [import_jsx_runtime.jsxs("summary", {
			className: "cursor-pointer rounded select-none hover:text-ink",
			children: [
				String(items.length),
				" ",
				items.length === 1 ? "one-off" : "one-offs",
				" attached"
			]
		}), import_jsx_runtime.jsx("ul", {
			className: "mt-1.5 mb-1 flex flex-col gap-1 border-l border-edge pl-3",
			children: items.map(({ id, title, startedAt }) => import_jsx_runtime.jsxs("li", {
				className: "flex flex-wrap items-baseline gap-x-2",
				children: [import_jsx_runtime.jsx("button", {
					className: `inline cursor-pointer wrap-anywhere ${LINKED}`,
					type: "button",
					onClick: () => {
						attach.goToItem(id);
					},
					children: title
				}), import_jsx_runtime.jsx("span", { children: shortDay(startedAt, shownZone(), now) })]
			}, id))
		})]
	});
}
// client/hub/row-menu.tsx
function RowMenu({ name, choices }) {
	const list = import_react.useRef(null);
	const held = import_react.useRef(null);
	import_react.useLayoutEffect(() => {
		const focused = held.current;
		if (focused === null || choices.some(({ id }) => id === focused.id)) return;
		held.current = null;
		const panel = list.current?.closest("[popover]");
		if (panel?.matches(":popover-open") === true) {
			panel.hidePopover();
			document.querySelector(`[popovertarget="${CSS.escape(panel.id)}"]`)?.focus();
		} else if (choices.length === 0 && (document.activeElement === null || document.activeElement === document.body)) focused.row?.querySelector("[data-hub-stop]")?.focus();
	});
	if (choices.length === 0) return null;
	const label = `Choices for ${name}`;
	return import_jsx_runtime.jsx(Popover, {
		button: import_jsx_runtime.jsx(Icon, {
			className: "size-4",
			name: "more"
		}),
		buttonClass: "absolute top-1.25 right-1.5 inline-grid size-7 cursor-pointer place-items-center rounded-md text-dim hover:bg-hover hover:text-ink aria-expanded:bg-hover aria-expanded:text-ink",
		buttonLabel: label,
		label,
		panelClass: "w-60 p-1.5 text-compact text-ink",
		onClosed: () => {
			held.current = null;
		},
		onOpened: (panel) => {
			panel.querySelector("button")?.focus();
		},
		children: import_jsx_runtime.jsx("div", {
			ref: list,
			className: "contents",
			onKeyDown: move,
			children: choices.map((choice) => import_jsx_runtime.jsxs("button", {
				className: "flex min-h-8 cursor-pointer flex-col items-start justify-center rounded-md px-2.5 py-1 text-left hover:bg-hover",
				type: "button",
				onFocus: (event) => {
					held.current = {
						id: choice.id,
						row: event.currentTarget.closest("[data-hub-row]")
					};
				},
				onClick: (event) => {
					held.current = null;
					event.currentTarget.closest("[popover]")?.hidePopover();
					choice.choose();
				},
				children: [choice.label, choice.hint === void 0 ? null : import_jsx_runtime.jsx("small", {
					className: "text-2xs wrap-anywhere text-sub",
					children: choice.hint
				})]
			}, choice.id))
		})
	});
}
function move(event) {
	const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
	if (step === 0) return;
	event.preventDefault();
	const all = [...event.currentTarget.querySelectorAll("button")];
	all[(all.findIndex((button) => button === event.target) + step + all.length) % all.length]?.focus();
}
// client/hub/keep.tsx
var MARK_PLACE = "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center";
var FACE = "flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl py-2 pr-10.5 pl-2.5";
var CHIP = "inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub";
var TAG$1 = "inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium";
function OneOffMark({ byArea }) {
	return import_jsx_runtime.jsx("i", {
		"aria-hidden": "true",
		className: `block size-2.5 [clip-path:polygon(50%_4%,100%_96%,0_96%)] ${byArea ? "bg-sub" : "bg-silver"}`
	});
}
function keep(kept, item, row) {
	kept.choose({
		action: "keep",
		id: item.id,
		title: item.title,
		row,
		words: CHOICE_WORDS.keep
	});
}
function rowLook(attach, row, rest = "hover:bg-hover", suggesting = false) {
	return `relative rounded-xl transition-colors ${suggesting || attach.picking?.row === row ? "my-1 bg-hover ring-1 ring-edge-strong" : attach.found?.row === row && attach.found.isLit ? "bg-sky/10 ring-1 ring-sky/40" : rest}`;
}
function ActivityRow$1({ item, kept, attach, unplaced = false, project }) {
	const row = workRow(item.id);
	const choices = [{
		id: `keep:${item.id}`,
		label: "Keep as one-off",
		choose: () => {
			keep(kept, item, row);
		}
	}, ...attachChoices(attach, kept, {
		...item,
		plan: null
	}, row)];
	return import_jsx_runtime.jsxs("li", {
		className: rowLook(attach, row),
		"data-activity": item.id,
		"data-hub-row": row,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: MARK_PLACE,
				children: import_jsx_runtime.jsx("i", { className: "block h-1 w-2.75 rounded-xs bg-dim ring-[3px] ring-bg" })
			}),
			import_jsx_runtime.jsxs("div", {
				className: FACE,
				children: [
					import_jsx_runtime.jsx("span", {
						className: `${TAG$1} text-sub`,
						children: "Recent activity"
					}),
					import_jsx_runtime.jsx("span", {
						className: "min-w-0 rounded text-sm font-medium break-words text-ink",
						"data-hub-stop": true,
						tabIndex: -1,
						children: item.title
					}),
					import_jsx_runtime.jsx("span", {
						className: CHIP,
						children: item.role
					}),
					project === void 0 ? null : import_jsx_runtime.jsx("span", {
						className: "text-xs text-sub",
						children: project
					}),
					import_jsx_runtime.jsxs("span", {
						className: "ml-auto min-w-0 text-xs break-words text-sub",
						children: [item.notFound === null ? unplaced ? "No project in its records or worktree" : "No plan recorded" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: ["Plan not found: ", import_jsx_runtime.jsx("span", {
							className: "font-mono",
							children: item.notFound
						})] }), import_jsx_runtime.jsx("button", {
							"aria-label": `Keep ${item.title} as a one-off`,
							className: `ml-3 text-ink ${QUIET_LINK}`,
							type: "button",
							onClick: () => {
								keep(kept, item, row);
							},
							children: "Keep"
						})]
					}),
					import_jsx_runtime.jsx(ResultLine, {
						kept,
						row
					})
				]
			}),
			import_jsx_runtime.jsx(RowMenu, {
				choices,
				name: item.title
			}),
			import_jsx_runtime.jsx(AttachField, {
				attach,
				row
			})
		]
	});
}
function OneOffRow({ oneOff, kept, attach, byArea, unplaced = false, project }) {
	const { item, held: [activity] } = oneOff;
	const row = workRow(item.id);
	const line = kept.lines.get(row);
	const what = { item: item.id };
	const isArchived = kept.archived.has(row);
	return import_jsx_runtime.jsxs("li", {
		className: rowLook(attach, row, void 0, oneOff.suggestion !== void 0),
		"data-hub-row": row,
		"data-oneoff": item.id,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: MARK_PLACE,
				children: import_jsx_runtime.jsx("span", {
					className: "rounded-sm bg-bg p-[3px]",
					children: import_jsx_runtime.jsx(OneOffMark, { byArea })
				})
			}),
			import_jsx_runtime.jsxs("div", {
				className: FACE,
				children: [
					import_jsx_runtime.jsx("span", {
						className: `${TAG$1} ${byArea ? "text-sub" : "text-silver"}`,
						children: "One-off"
					}),
					import_jsx_runtime.jsx("span", {
						className: "min-w-0 rounded text-sm font-medium break-words text-ink",
						"data-hub-stop": true,
						tabIndex: -1,
						children: item.title
					}),
					import_jsx_runtime.jsx("span", {
						className: CHIP,
						children: item.type
					}),
					project === void 0 ? null : import_jsx_runtime.jsx("span", {
						className: "text-xs text-sub",
						children: project
					}),
					isArchived ? import_jsx_runtime.jsx(ArchivedChip, {}) : null,
					import_jsx_runtime.jsxs("span", {
						className: "ml-auto min-w-0 text-xs break-words text-sub",
						children: [
							isArchived || item.plan !== null ? null : activity === void 0 || activity.notFound === null ? "No plan" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: ["Plan not found: ", import_jsx_runtime.jsx("span", {
								className: "font-mono",
								children: activity.notFound
							})] }),
							item.link === null ? null : import_jsx_runtime.jsxs("a", {
								"aria-label": `Open in T3 Code: ${item.title}`,
								className: `ml-3 text-ink ${QUIET_LINK}`,
								href: item.link,
								rel: "noreferrer",
								target: "_blank",
								children: ["Open in T3 Code ", import_jsx_runtime.jsx("span", {
									"aria-hidden": "true",
									children: "↗"
								})]
							}),
							isArchived ? import_jsx_runtime.jsx(BringBack, {
								className: "ml-3",
								kept,
								title: item.title,
								what
							}) : null
						]
					}),
					isArchived || line?.kind === "unsaved" ? null : import_jsx_runtime.jsx(AttachedLine, {
						attach,
						item,
						kept,
						row
					}),
					unplaced && item.plan === null ? import_jsx_runtime.jsx("span", {
						className: "basis-full text-xs text-sub",
						children: "No attached plan or other evidence places this one-off."
					}) : null,
					item.plan !== null && line?.kind === "done" ? null : import_jsx_runtime.jsx(ResultLine, {
						kept,
						row
					})
				]
			}),
			isArchived ? null : import_jsx_runtime.jsx(OneOffMenu, {
				after: [archiveChoice(kept, what, item.title)],
				attach,
				kept,
				name: item.title,
				oneOffs: [oneOff],
				row
			}),
			import_jsx_runtime.jsx(Suggestion, {
				attach,
				kept,
				oneOff,
				row
			}),
			import_jsx_runtime.jsx(AttachField, {
				attach,
				row
			})
		]
	});
}
function Suggestion({ oneOff: { item, suggestion }, row, attach, kept, named = false }) {
	if (suggestion === void 0 || attach.picking?.row === row || kept.archived.has(workRow(item.id))) return null;
	const { plan, reasons } = suggestion;
	const { id, title, declined } = item;
	const answer = (after, words, to = null) => {
		kept.choose({
			action: "attach",
			id,
			title,
			row,
			plan: to,
			was: null,
			suggestions: {
				before: declined,
				after
			},
			words
		});
	};
	return import_jsx_runtime.jsxs("section", {
		"aria-label": `Suggested plan for ${title}`,
		className: "flex flex-col gap-2 px-2.5 pt-0.5 pb-3 text-compact wrap-anywhere text-sub",
		children: [
			import_jsx_runtime.jsxs("p", { children: [
				named ? import_jsx_runtime.jsx("span", {
					className: "block font-medium text-ink",
					children: title
				}) : null,
				import_jsx_runtime.jsx("span", {
					className: "block pb-0.5",
					children: "Part of this plan?"
				}),
				import_jsx_runtime.jsx(PlanLink, {
					attach,
					plan
				})
			] }),
			import_jsx_runtime.jsxs("ul", {
				"aria-label": "Why",
				className: "flex max-w-[84ch] list-disc flex-col gap-0.5 pl-4 marker:text-dim",
				children: [reasons.map((reason) => "branch" in reason ? import_jsx_runtime.jsxs("li", { children: [
					"It ran on branch ",
					import_jsx_runtime.jsx("span", {
						className: "font-mono text-xs",
						children: reason.branch
					}),
					", which is named after slice ",
					reason.slice,
					" of this plan."
				] }, `branch:${reason.branch}`) : import_jsx_runtime.jsxs("li", { children: [
					"T3 Code lists pull request #",
					reason.pull,
					" for this work. Slice ",
					reason.slice,
					" of this plan names it."
				] }, `pull:${reason.slice}`)), import_jsx_runtime.jsx("li", { children: "Every session record of this project could be read, and none of this work names a plan." })]
			}),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap gap-2 pt-1",
				children: [
					import_jsx_runtime.jsx(Button, {
						onClick: () => {
							answer(declined, `Attached to ${plan.title}.`, plan.name);
						},
						children: "Attach"
					}),
					import_jsx_runtime.jsx(Button, {
						onClick: () => {
							answer("all", "Kept as a one-off. The Hub won’t suggest a plan for it.");
						},
						children: "Keep as one-off"
					}),
					import_jsx_runtime.jsx(Button, {
						tone: "quiet",
						onClick: () => {
							answer([...Array.isArray(declined) ? declined : [], plan.name], "The Hub won’t suggest that plan for this again.");
						},
						children: import_jsx_runtime.jsx("span", {
							className: "text-sub hover:text-ink",
							children: "Not this plan"
						})
					})
				]
			})
		]
	});
}
function ThreadMenu({ thread, name, work, kept, attach }) {
	const row = threadRow(thread);
	const hints = !(work.activity.length + work.oneOffs.length > 1) ? [] : menuHints([...work.activity.map(({ title, role, startedAt }) => ({
		title,
		type: role,
		startedAt
	})), ...work.oneOffs.map(({ item }) => item)], shownZone());
	const keeps = work.activity.flatMap((item, index) => [{
		id: `keep:${item.id}`,
		label: "Keep as one-off",
		hint: hints[index],
		choose: () => {
			keep(kept, item, row);
		}
	}, ...attachChoices(attach, kept, {
		...item,
		plan: null
	}, row, hints[index])]);
	return import_jsx_runtime.jsx(OneOffMenu, {
		attach,
		before: keeps,
		hints: hints.slice(work.activity.length),
		kept,
		name,
		oneOffs: work.oneOffs,
		row
	});
}
function ThreadLines({ thread, work, kept, attach }) {
	const row = threadRow(thread);
	const line = kept.lines.get(row);
	const attached = work?.oneOffs.filter(({ item }) => item.plan !== null) ?? [];
	const isSaid = line?.kind === "done" && attached.some(({ item }) => isAbout(line, item.id));
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		work?.oneOffs.map((oneOff) => import_jsx_runtime.jsx(Suggestion, {
			named: true,
			attach,
			kept,
			oneOff,
			row
		}, oneOff.item.id)),
		attached.map(({ item }) => import_jsx_runtime.jsx(AttachedLine, {
			named: true,
			attach,
			className: "px-2.5 pb-2",
			item,
			kept,
			row
		}, item.id)),
		isSaid ? null : import_jsx_runtime.jsx(ResultLine, {
			named: true,
			className: "px-2.5 pb-2",
			kept,
			row
		})
	] });
}
function OneOffMenu({ before = [], after = [], oneOffs, name, row, kept, attach, hints = [] }) {
	const [removing, setRemoving] = import_react.useState(null);
	const close = () => {
		setRemoving(null);
		attach.confirm(null);
	};
	const choices = oneOffs.flatMap(({ item, held: [activity] }, index) => {
		const hint = hints[index];
		const plans = attachChoices(attach, kept, item, row, hint);
		if (activity !== void 0) return item.plan !== null ? plans : [...plans, {
			id: `back:${item.id}`,
			label: "Back to recent activity",
			hint,
			choose: () => {
				kept.choose({
					action: "forget",
					id: item.id,
					declined: item.declined,
					from: activity.id,
					title: item.title,
					row,
					words: CHOICE_WORDS.back
				});
			}
		}];
		return kept.canRemove ? [...plans, {
			id: `remove:${item.id}`,
			label: "Remove…",
			hint,
			choose: () => {
				setRemoving(item);
				attach.confirm(row);
			}
		}] : plans;
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(RowMenu, {
		choices: [
			...before,
			...choices,
			...after
		],
		name
	}), removing === null || attach.confirming !== row ? null : import_jsx_runtime.jsxs(Dialog, {
		footer: import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap justify-end gap-2",
			children: [import_jsx_runtime.jsx(Button, {
				onClick: close,
				children: "Cancel"
			}), import_jsx_runtime.jsx(Button, {
				tone: "danger",
				onClick: () => {
					close();
					kept.choose({
						action: "forget",
						id: removing.id,
						declined: removing.declined,
						was: removing.plan,
						isRemoval: true,
						title: removing.title,
						row,
						next: neighbourStop(row)
					});
				},
				children: "Remove"
			})]
		}),
		title: "Remove this one-off?",
		onClose: close,
		children: [import_jsx_runtime.jsx("p", {
			className: "font-medium wrap-anywhere",
			children: removing.title
		}), import_jsx_runtime.jsx("p", {
			className: "mt-2 text-sub",
			children: "This deletes only the Hub's record of it. With no session record, it then leaves the Hub for good. Nothing in T3 Code changes."
		})]
	})] });
}
var LINE = "flex basis-full flex-wrap items-baseline gap-x-2.5 text-xs text-sub";
function AttachedLine({ attach, kept, item, row, named = false, className = "" }) {
	const line = kept.lines.get(row);
	return item.plan === null ? null : import_jsx_runtime.jsxs("p", {
		className: `${LINE} ${className}`,
		"data-hub-plan": item.plan,
		children: [
			named ? import_jsx_runtime.jsx("span", {
				className: "font-medium wrap-anywhere text-ink",
				children: item.title
			}) : null,
			import_jsx_runtime.jsx(AttachedTo, {
				attach,
				name: item.plan
			}),
			line?.kind === "done" && isAbout(line, item.id) ? import_jsx_runtime.jsx(LineButton, {
				kept,
				line,
				row
			}) : null
		]
	});
}
function LineButton({ kept, line, row, isStop = false }) {
	const [words, press] = line.kind === "done" ? ["Undo", () => {
		kept.undo(row);
	}] : ["Try again", () => {
		kept.choose(line.retry);
	}];
	return import_jsx_runtime.jsx("button", {
		"aria-label": `${words} for ${choiceOf(line).title}`,
		className: `text-ink ${QUIET_LINK}`,
		"data-hub-line": true,
		"data-hub-stop": isStop ? true : void 0,
		type: "button",
		onClick: press,
		children: words
	});
}
function ResultLine({ kept, row, named = false, isPlace = false, className = "" }) {
	const line = kept.lines.get(row);
	if (line === void 0) return null;
	const { title } = choiceOf(line);
	return import_jsx_runtime.jsxs("p", {
		className: `flex basis-full flex-wrap items-baseline gap-x-2.5 ${isPlace ? "text-compact" : "text-xs"} text-sub ${className}`,
		children: [
			named ? import_jsx_runtime.jsx("span", {
				className: "font-medium wrap-anywhere text-ink",
				children: title
			}) : null,
			import_jsx_runtime.jsxs("span", {
				className: "min-w-0 wrap-anywhere",
				children: [isPlace ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("b", {
					className: "font-medium text-ink",
					children: title
				}), " · "] }) : null, line.kind === "done" ? line.words : import_jsx_runtime.jsx("span", {
					className: "text-rose",
					children: line.words
				})]
			}),
			line.kind === "refused" ? null : import_jsx_runtime.jsx(LineButton, {
				isStop: isPlace,
				kept,
				line,
				row
			})
		]
	});
}
// client/hub/archive.tsx
function choose(kept, action, what, title) {
	kept.choose({
		action,
		what,
		row: rowOf$1(what),
		title,
		words: ARCHIVE_WORDS[action]
	});
}
function archiveChoice(kept, what, title) {
	return {
		id: `archive:${rowOf$1(what)}`,
		label: "Archive",
		hint: "Hides it here. Deletes nothing.",
		choose: () => {
			choose(kept, "archive", what, title);
		}
	};
}
function ArchivedChip() {
	return import_jsx_runtime.jsx("span", {
		className: "inline-flex shrink-0 items-center rounded-full border border-edge px-2 py-px text-2xs leading-4 text-sub",
		children: "Archived"
	});
}
function BringBack({ kept, what, title, className = "" }) {
	return import_jsx_runtime.jsx("button", {
		"aria-label": `Bring back ${title}`,
		className: `text-ink ${QUIET_LINK} ${className}`,
		type: "button",
		onClick: () => {
			choose(kept, "bring-back", what, title);
		},
		children: "Bring back"
	});
}
function LeftRow({ kept, row, isSelected }) {
	const place = import_react.useRef(null);
	const wasSelected = import_react.useRef(isSelected);
	import_react.useEffect(() => {
		if (wasSelected.current && !isSelected && place.current?.contains(document.activeElement) === true) place.current.scrollIntoView({ block: "nearest" });
		wasSelected.current = isSelected;
	}, [isSelected]);
	return import_jsx_runtime.jsx("li", {
		ref: place,
		className: "relative rounded-xl px-2.5 py-2",
		"data-hub-left": kept.stays.has(row) || isSelected ? "here" : "elsewhere",
		"data-hub-row": row,
		children: import_jsx_runtime.jsx(ResultLine, {
			isPlace: true,
			kept,
			row
		})
	});
}
var hasChoice = ({ isOn, count, atLeast = false }) => isOn || atLeast || (count ?? 0) > 0;
function ArchivedChoice(props) {
	const projectLink = useHubLink();
	const { projectId, type, isOn, count, atLeast = false } = props;
	if (!hasChoice(props)) return null;
	return import_jsx_runtime.jsx(Link, {
		"aria-current": isOn ? "true" : void 0,
		className: "inline-flex min-h-7 items-baseline gap-1.5 border-b border-transparent pt-1 text-sub hover:text-ink aria-[current]:border-ink aria-[current]:text-ink",
		"data-hub-still": true,
		to: projectLink("/hub", {
			project: projectId,
			type,
			only: isOn ? null : "archived"
		}),
		children: count === null || atLeast && count === 0 ? "Archived" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			atLeast ? "at least " : null,
			import_jsx_runtime.jsx("b", {
				className: "font-medium text-ink tabular-nums",
				children: count
			}),
			" archived"
		] })
	});
}
function ArchivedNarrow(props) {
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3",
		"data-hub-narrow": true,
		children: [import_jsx_runtime.jsx("div", {
			className: "min-h-7",
			children: hasChoice(props) ? import_jsx_runtime.jsx("nav", {
				"aria-label": "Narrow the Hub",
				className: "flex flex-wrap gap-x-5 text-compact",
				children: import_jsx_runtime.jsx(ArchivedChoice, { ...props })
			}) : null
		}), props.isOn ? import_jsx_runtime.jsx(ArchivedNote, { projectId: props.projectId }) : null]
	});
}
function ArchivedNote({ projectId }) {
	const projectLink = useHubLink();
	return import_jsx_runtime.jsxs("p", {
		className: "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-hover px-3.5 py-2 text-compact text-sub",
		children: [import_jsx_runtime.jsx("span", { children: "Only what you archived. It is out of the timeline, and nothing else about it changed." }), import_jsx_runtime.jsx(Link, {
			className: "underline decoration-edge-strong underline-offset-4 hover:text-ink",
			to: projectLink("/hub", { project: projectId }),
			children: "Show everything"
		})]
	});
}
function NothingArchived({ kept, hidesPlans = false }) {
	if (kept.items === null) return kept.isUnread ? null : import_jsx_runtime.jsx(Loading, { children: "Reading what you archived" });
	return hidesPlans ? null : import_jsx_runtime.jsx(EmptyState, {
		icon: "list",
		title: "Nothing is archived",
		children: "Archive a plan or a one-off from its menu to put it out of the way."
	});
}
function usePlanPlace(projectId, plan, isMisplaced, isArchive) {
	const projectLink = useHubLink();
	const location = useLocation();
	const navigate = useNavigate();
	const looked = import_react.useRef(null);
	const leaving = import_react.useRef(null);
	const { key } = location;
	const destination = projectLink("/hub", {
		project: projectId,
		plan,
		only: isArchive ? null : "archived"
	});
	import_react.useEffect(() => {
		if (leaving.current !== key) leaving.current = null;
		if (isMisplaced === null) return;
		const isArrival = looked.current !== key;
		looked.current = key;
		if (!isMisplaced || plan === null || leaving.current === key) return;
		leaving.current = key;
		const replace = {
			replace: true,
			preventScrollReset: true,
			state: replacingState(location, null)
		};
		if (isArrival) navigate(destination, replace);
		else if (openedHere(location.state)) navigate(-1);
		else {
			const search = new URLSearchParams(location.search);
			search.delete("plan");
			navigate(`${location.pathname}?${search.toString()}`, replace);
		}
	}, [
		key,
		location,
		navigate,
		destination,
		plan,
		isMisplaced
	]);
}
// client/hub/choose-project.tsx
function ChooseProject() {
	const projects = useOverview()?.data.projects ?? [];
	if (projects.length === 0) return import_jsx_runtime.jsx(Screen, {
		title: "Hub",
		children: import_jsx_runtime.jsxs(EmptyState, {
			icon: "document",
			title: "No projects yet",
			children: [
				"Register a project on ",
				PAGE.isPhoneListener ? "your" : "this",
				" PC to see its Hub."
			]
		})
	});
	return import_jsx_runtime.jsx(Screen, {
		title: "Hub",
		children: import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx("div", {
				className: "flex flex-wrap justify-center gap-2",
				children: projects.map(({ id, name }) => import_jsx_runtime.jsx(Link, {
					className: buttonClass(),
					to: linkTo("/hub", { project: id }),
					children: name
				}, id))
			}),
			icon: "list",
			title: "Choose a project",
			children: "Choose a project to open its Hub."
		})
	});
}
// client/hub/activity-model.ts
function hubTimeline(plans, activity, type, timeZone, now, threads = [], starts = [], marked = new Map(), oneOffs = [], stays = new Map()) {
	const { dated, undated } = orderHubPlans(plans);
	const entries = [
		...type !== null && type !== "plan" ? [] : [...dated, ...undated].map((plan) => ({
			kind: "plan",
			key: `plan:${plan.name}`,
			time: plan.firstSeenAt,
			name: plan.name,
			plan
		})),
		...activity.map((item) => ({
			kind: "activity",
			key: workRow(item.id),
			time: item.startedAt,
			name: item.title,
			item
		})).filter(({ key }) => type === null || type === "activity" || stays.has(key)),
		...oneOffs.map((oneOff) => ({
			kind: "oneoff",
			key: workRow(oneOff.item.id),
			time: oneOff.item.startedAt,
			name: oneOff.item.title,
			oneOff
		})).filter(({ key }) => type === null || type === "oneoff" || stays.has(key)),
		...threads.filter(({ key }) => type === null || type === "thread" || marked.has(key)).map((thread) => ({
			kind: "thread",
			key: `thread:${thread.key}`,
			time: thread.startedAt,
			name: thread.title,
			thread
		})),
		...starts.filter(({ state }) => type === null || type === "thread" || state !== "started").map((start) => ({
			kind: "start",
			key: `start:${start.press}`,
			time: start.pressedAt,
			name: start.title,
			start
		}))
	];
	const byName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
	return {
		days: groupByDay(entries.filter((entry) => entry.time !== null).sort((a, b) => Date.parse(b.time ?? "") - Date.parse(a.time ?? "") || byName(a, b)), (entry) => entry.time, timeZone, now),
		undated: entries.filter((entry) => entry.time === null).sort(byName)
	};
}
function hubEntryWords(entries) {
	const plans = entries.filter((entry) => entry.kind === "plan").length;
	const oneOffs = entries.filter((entry) => entry.kind === "oneoff").length;
	const threads = entries.filter((entry) => entry.kind === "thread" || entry.kind === "start").length;
	const activity = entries.length - plans - oneOffs - threads;
	return [
		...plans === 0 ? [] : [`${String(plans)} ${plans === 1 ? "plan" : "plans"}`],
		...oneOffs === 0 ? [] : [`${String(oneOffs)} ${oneOffs === 1 ? "one-off" : "one-offs"}`],
		...threads === 0 ? [] : [`${String(threads)} ${threads === 1 ? "thread" : "threads"}`],
		...activity === 0 ? [] : [`${String(activity)} recent`]
	].join(" · ");
}
function shownType(type, list, isStale) {
	const hasNone = list === null ? isStale : list.state === "off";
	return type === "thread" && hasNone ? null : type;
}
// client/hub/area.tsx
var CHOICES = [["type", "Type"], ["area", "Area"]];
function ColorByChoice({ color, onChoose }) {
	return import_jsx_runtime.jsxs("div", {
		"aria-label": "Color by",
		className: "ml-auto flex items-center gap-2 text-xs text-sub",
		role: "group",
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			children: "Color by"
		}), import_jsx_runtime.jsx("span", {
			className: "inline-flex rounded-lg border border-edge p-0.5",
			children: CHOICES.map(([value, words]) => import_jsx_runtime.jsx("button", {
				"aria-pressed": color === value,
				className: "min-h-6 cursor-pointer rounded-md px-2.5 hover:text-ink aria-pressed:bg-elev aria-pressed:text-ink",
				type: "button",
				onClick: () => {
					onChoose(value);
				},
				children: words
			}, value))
		})]
	});
}
function AreaName({ area }) {
	return import_jsx_runtime.jsxs("span", {
		className: "inline-flex items-center gap-1.5",
		"data-area": area.name,
		children: [import_jsx_runtime.jsx("i", {
			"aria-hidden": "true",
			className: `block size-2 rounded-full bg-current ${area.color ?? "text-dim"}`
		}), area.name]
	});
}
function PlanAncestry({ hub, plan }) {
	const projectLink = useHubLink();
	const { follows, followedBy } = lineageOf(plan, hub.plans);
	if (follows === null && followedBy.length === 0) return null;
	const linkOf = (name, title) => import_jsx_runtime.jsx(Link, {
		className: "text-ink underline-offset-2 hover:underline",
		state: { defaultOnly: true },
		to: projectLink("/plan", {
			project: hub.id,
			plan: name
		}),
		children: title
	});
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Ancestry",
		className: "flex flex-col gap-1 px-2.5 pt-1 pb-2 text-compact text-sub",
		children: [follows === null ? null : import_jsx_runtime.jsxs("p", {
			className: "wrap-anywhere",
			children: ["Follows ", follows.title === null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
				className: "font-mono text-xs",
				children: follows.name
			}), ", which this commit does not have"] }) : linkOf(follows.name, follows.title)]
		}), followedBy.length === 0 ? null : import_jsx_runtime.jsxs("p", {
			className: "wrap-anywhere",
			children: ["Followed by ", followedBy.map(({ name, title }, index) => import_jsx_runtime.jsxs("span", { children: [index === 0 ? null : ", ", linkOf(name, title)] }, name))]
		})]
	});
}
// client/hub/dependency-reach.ts
function targetPlanOf(target) {
	const slash = target.indexOf("/");
	if (slash <= 0) return null;
	const raw = target.slice(0, slash);
	return raw.endsWith(".md") ? raw : `${raw}.md`;
}
function formatReachSummary({ sliceCount, planCount, openCount, partialCoverage }) {
	if (sliceCount === 0) return partialCoverage ? "Relied on by at least 0 slices (some slices could not be read)" : "No other plan depends on this";
	const sliceWord = sliceCount === 1 ? "slice" : "slices";
	const planWord = planCount === 1 ? "plan" : "plans";
	const prefix = partialCoverage ? "at least " : "";
	const openText = openCount > 0 ? `${prefix}${String(openCount)} still open` : partialCoverage ? "at least 0 still open" : "none still open";
	return `Relied on by ${prefix}${String(sliceCount)} ${sliceWord} in ${prefix}${String(planCount)} ${planWord}, ${openText}`;
}
function computeHubDependencyReach(plans, slices) {
	const partialCoverage = plans.some((plan) => plan.unreadableSlices > 0);
	const planByName = new Map(plans.map((plan) => [plan.name, plan]));
	const dependentsByTargetPlan = new Map();
	for (const plan of plans) dependentsByTargetPlan.set(plan.name, new Map());
	for (const slice of slices) {
		const sourcePlan = planByName.get(slice.plan);
		const sourcePlanTitle = sourcePlan?.title ?? slice.plan;
		const open = sourcePlan?.state !== "superseded" && OPEN_STATES.has(slice.state);
		for (const dep of slice.dependsOn) {
			if (dep.target === null) continue;
			const targetPlan = targetPlanOf(dep.target);
			if (targetPlan === null || targetPlan === slice.plan) continue;
			const bucket = dependentsByTargetPlan.get(targetPlan);
			if (bucket === void 0 || bucket.has(slice.ref)) continue;
			bucket.set(slice.ref, {
				ref: slice.ref,
				id: slice.id,
				title: slice.title,
				plan: slice.plan,
				planTitle: sourcePlanTitle,
				state: slice.state,
				open
			});
		}
	}
	const result = new Map();
	for (const plan of plans) {
		const bucket = dependentsByTargetPlan.get(plan.name);
		const links = bucket === void 0 ? [] : [...bucket.values()];
		const groupsMap = new Map();
		let openCount = 0;
		for (const link of links) {
			if (link.open) openCount += 1;
			let group = groupsMap.get(link.plan);
			if (group === void 0) {
				const sourcePlan = planByName.get(link.plan);
				group = {
					plan: link.plan,
					planTitle: link.planTitle,
					planState: sourcePlan?.state ?? null,
					slices: [],
					openCount: 0
				};
				groupsMap.set(link.plan, group);
			}
			group.slices.push(link);
			if (link.open) group.openCount += 1;
		}
		const byPlan = [...groupsMap.values()];
		const sliceCount = links.length;
		const planCount = byPlan.length;
		result.set(plan.name, {
			sliceCount,
			planCount,
			openCount,
			partialCoverage,
			byPlan,
			summary: formatReachSummary({
				sliceCount,
				planCount,
				openCount,
				partialCoverage
			})
		});
	}
	return result;
}
// client/hub/attach-state.ts
var SEEK_FOR = 3e3;
var NOTHING = [];
function useAttach({ projectId, kept, plans, areas, recent, work, type, isNarrowed, selectedPlan, itemArea }) {
	const projectLink = useHubLink();
	const { area } = useParameters();
	const navigate = useNavigate();
	const view = JSON.stringify([
		area,
		type,
		isNarrowed
	]);
	const [held, setHeld] = import_react.useState(null);
	const [confirmation, setConfirmation] = import_react.useState(null);
	if (confirmation !== null && confirmation.view !== view) setConfirmation(null);
	const [found, setFound] = import_react.useState(null);
	const isTimeline = type === null && !isNarrowed;
	const threadOfWork = (id) => [...work].find(([, { activity, oneOffs }]) => activity.some((one) => one.id === id) || oneOffs.some(({ item }) => item.id === id))?.[0];
	const rowOf = (id) => {
		const thread = isTimeline ? threadOfWork(id) : void 0;
		return thread === void 0 ? workRow(id) : threadRow(thread);
	};
	const subject = held?.view !== view || rowOf(held.id) !== held.row || kept.archived.has(workRow(held.id)) ? null : subjectOf$1(held.id, kept.items ?? [], recent);
	if (held !== null && (subject === null || plans === null)) setHeld(null);
	const picking = held === null || subject === null || plans === null ? null : {
		...held,
		...subject
	};
	const sought = import_react.useRef(null);
	import_react.useLayoutEffect(() => {
		if (sought.current === null) return;
		if (performance.now() - sought.current.since > SEEK_FOR) {
			sought.current = null;
			return;
		}
		if ("item" in sought.current && !isTimeline) return;
		const row = rowElement("plan" in sought.current ? planRow(sought.current.plan) : rowOf(sought.current.item));
		if (row === null || row.dataset["hubLeft"] !== void 0) return;
		const list = "plan" in sought.current ? row.querySelector("details[data-hub-attached]") : null;
		if (list !== null) list.open = true;
		sought.current = null;
		row.querySelector("[data-hub-stop]")?.focus({ preventScroll: true });
		row.scrollIntoView({ block: "center" });
	});
	const isLit = found?.isLit === true;
	import_react.useEffect(() => {
		if (!isLit) return;
		const dim = () => {
			setFound((before) => before === null ? null : {
				...before,
				isLit: false
			});
		};
		document.addEventListener("click", dim, {
			capture: true,
			once: true
		});
		return () => {
			document.removeEventListener("click", dim, { capture: true });
		};
	}, [isLit]);
	const byPlan = attachedByPlan(kept.items ?? [], kept.archived);
	const isArchived = (plan) => kept.archived.has(planRow(plan));
	const first = (words, current) => findPlans(plans ?? [], words, current)[0]?.name ?? null;
	return {
		projectId,
		plans,
		areas,
		type,
		selectedPlan,
		picking,
		confirming: confirmation?.view === view && kept.canRemove ? confirmation.row : null,
		confirm: (row) => {
			setConfirmation(row === null ? null : {
				row,
				view
			});
		},
		found: found === null ? null : {
			row: rowOf(found.id),
			isLit: found.isLit
		},
		isArchived,
		attachedTo: (plan) => byPlan.get(plan) ?? NOTHING,
		open: (row, id, current) => {
			setHeld({
				row,
				id,
				words: "",
				marked: first("", current),
				view
			});
		},
		write: (words) => {
			if (picking !== null) setHeld({
				...picking,
				words,
				marked: first(words, picking.plan)
			});
		},
		mark: (marked) => {
			if (picking !== null) setHeld({
				...picking,
				marked
			});
		},
		cancel: () => {
			setHeld(null);
			if (picking !== null) focusMenu(picking.row);
		},
		attach: ({ name, title }) => {
			if (picking === null) return;
			const { row, id, plan: was, isKept } = picking;
			setHeld(null);
			focusMenu(row);
			const words = `Attached to ${title}.`;
			const suggestions = {
				before: picking.declined,
				after: picking.declined
			};
			kept.choose(isKept ? {
				action: "attach",
				suggestions,
				id,
				plan: name,
				was,
				title: picking.title,
				row,
				words
			} : {
				action: "keep",
				id,
				plan: name,
				title: picking.title,
				row,
				words
			});
		},
		goToItem: (id) => {
			sought.current = {
				item: id,
				since: performance.now()
			};
			setFound({
				id,
				isLit: true
			});
			const plan = selectedPlan !== null && isArchived(selectedPlan) ? null : selectedPlan;
			const destination = itemArea?.(id);
			if (!isTimeline || destination !== void 0 && destination !== area) navigate(projectLink("/hub", {
				project: projectId,
				plan: destination === void 0 || destination === area ? plan : null,
				...destination !== void 0 && { area: destination }
			}), { preventScrollReset: true });
		},
		goToPlan: (plan) => {
			sought.current = {
				plan,
				since: performance.now()
			};
		}
	};
}
function subjectOf$1(id, items, recent) {
	const item = items.find((one) => one.id === id);
	if (item !== void 0) return {
		title: item.title,
		plan: item.plan,
		declined: item.declined,
		isKept: true
	};
	const activity = recent.find((one) => one.id === id);
	return activity === void 0 ? null : {
		title: activity.title,
		plan: null,
		declined: null,
		isKept: false
	};
}
function focusMenu(row) {
	const found = rowElement(row);
	(found?.querySelector("[popovertarget]") ?? found?.querySelector("[data-hub-stop]"))?.focus({ preventScroll: true });
}
// client/hub/keep-late.ts
var WAIT = 200;
var PERSON = [
	"wheel",
	"touchstart",
	"pointerdown",
	"keydown",
	"focusin"
];
function useFirstWait(isAwaited) {
	const [isOver, setOver] = import_react.useState(false);
	import_react.useEffect(() => {
		const timer = setTimeout(() => {
			setOver(true);
		}, WAIT);
		return () => {
			clearTimeout(timer);
		};
	}, []);
	return isAwaited && !isOver;
}
function useShowAgain(row, isSelected, isPending) {
	const watch = import_react.useRef(null);
	import_react.useEffect(() => {
		if (isSelected && isPending) {
			watch.current ??= watchPerson();
			return;
		}
		const isTouched = watch.current?.();
		watch.current = null;
		if (isSelected && isTouched === false) row.current?.scrollIntoView({ block: "nearest" });
	}, [
		row,
		isSelected,
		isPending
	]);
	import_react.useEffect(() => () => {
		watch.current?.();
		watch.current = null;
	}, []);
}
function watchPerson() {
	let isTouched = false;
	const touch = () => {
		isTouched = true;
	};
	for (const name of PERSON) addEventListener(name, touch, {
		capture: true,
		passive: true
	});
	return () => {
		for (const name of PERSON) removeEventListener(name, touch, { capture: true });
		return isTouched;
	};
}
// client/hub/plan-reach.tsx
function PlanReach({ projectId, reach }) {
	const projectLink = useHubLink();
	return import_jsx_runtime.jsxs("details", {
		className: "pt-0.5 text-xs text-sub open:basis-full",
		children: [import_jsx_runtime.jsx("summary", {
			className: "cursor-pointer select-none rounded text-xs text-sub hover:text-ink",
			children: reach.summary
		}), import_jsx_runtime.jsxs("div", {
			className: "mt-1.5 flex flex-col gap-1.5 border-l border-edge pl-3",
			children: [reach.byPlan.length > 0 ? import_jsx_runtime.jsx("ul", {
				className: "flex flex-col gap-1",
				children: reach.byPlan.map((group) => import_jsx_runtime.jsxs("li", {
					className: "flex flex-wrap items-baseline gap-x-2 gap-y-1",
					children: [
						import_jsx_runtime.jsx(Link, {
							className: "font-medium text-ink underline-offset-2 hover:underline",
							state: { defaultOnly: true },
							to: projectLink("/plan", {
								project: projectId,
								plan: group.plan
							}),
							children: group.planTitle
						}),
						group.planState === "superseded" ? import_jsx_runtime.jsx(ReplacedMark, {}) : null,
						import_jsx_runtime.jsx("span", {
							className: "flex flex-wrap items-center gap-1.5",
							children: group.slices.map((slice) => import_jsx_runtime.jsxs(Link, {
								className: "inline-flex items-center gap-1 rounded border border-edge px-1.5 py-px text-2xs text-sub hover:border-edge-strong hover:text-ink",
								state: { defaultOnly: true },
								to: projectLink("/plan", {
									project: projectId,
									plan: group.plan,
									slice: slice.ref
								}),
								children: [
									import_jsx_runtime.jsx("span", {
										className: "font-mono",
										children: slice.id
									}),
									import_jsx_runtime.jsx("span", { children: slice.title }),
									import_jsx_runtime.jsxs("span", {
										className: "text-dim",
										children: [
											"(",
											slice.state,
											")"
										]
									})
								]
							}, slice.ref))
						})
					]
				}, group.plan))
			}) : null, import_jsx_runtime.jsxs("p", {
				className: "text-2xs text-dim",
				children: ["Only resolved links to a slice are counted; dependencies in plain text or missing targets are not counted.", reach.partialCoverage ? " Some slices could not be read, so these counts may be incomplete." : null]
			})]
		})]
	});
}
function PlanAffects({ affects }) {
	return import_jsx_runtime.jsx("span", {
		className: "pt-0.5 text-xs text-sub wrap-anywhere",
		children: hubAffectsWords(affects)
	});
}
// client/hub/row-focus.ts
var rowOf = (element) => element.closest("[data-hub-row]")?.getAttribute("data-hub-row") ?? null;
function useRowFocus() {
	const held = import_react.useRef(null);
	const before = import_react.useRef(new Map());
	import_react.useEffect(() => {
		const take = ({ target }) => {
			held.current = target instanceof Element ? {
				element: target,
				row: rowOf(target),
				isNarrow: target.closest("[data-hub-narrow]") !== null
			} : null;
		};
		const drop = ({ target }) => {
			if (!(target instanceof Node) || held.current?.element.contains(target) !== true) held.current = null;
		};
		document.addEventListener("focusin", take);
		document.addEventListener("pointerdown", drop, true);
		return () => {
			document.removeEventListener("focusin", take);
			document.removeEventListener("pointerdown", drop, true);
		};
	}, []);
	import_react.useLayoutEffect(() => {
		const rows = new Map([...document.querySelectorAll("main [data-hub-row]")].map((row) => [row.getAttribute("data-hub-row") ?? "", row]));
		for (const [row, element] of rows) {
			const height = before.current.get(row);
			if (element.dataset["hubLeft"] === "elsewhere" && height !== void 0) element.style.minHeight = `${String(height)}px`;
		}
		const was = held.current;
		if (was !== null && !was.element.isConnected) {
			held.current = null;
			if (document.activeElement === null || document.activeElement === document.body) targetOf(was, rows, [...before.current.keys()])?.focus();
		}
		before.current = new Map([...rows].map(([row, element]) => [row, element.offsetHeight]));
	});
}
function targetOf({ row, isNarrow }, rows, order) {
	const find = (selector) => document.querySelector(`main ${selector}`);
	const filters = () => find("[data-hub-filter] [aria-current]") ?? find("[data-hub-filter] a") ?? find("[data-hub-still]");
	if (isNarrow) return filters();
	if (row === null) return null;
	const at = order.indexOf(row);
	const next = [
		row,
		...order.slice(at + 1),
		...order.slice(0, Math.max(at, 0)).toReversed()
	].find((one) => rows.has(one));
	if (next === void 0) return filters();
	const found = rows.get(next);
	return found?.querySelector("[data-hub-line]") ?? found?.querySelector("[data-hub-stop]") ?? null;
}
// client/hub/reply-words.ts
var MARK_WORDS = {
	draft: "reply not sent yet",
	sending: "sending a reply…",
	other: "reply sent, please check",
	"not-sent": "reply not sent",
	unclear: "reply may not have arrived"
};
function enterWords(state, waiting) {
	if (waiting.questions > 0) return `sends this as your answer.${waiting.permissions > 0 ? " It doesn't decide the permission request." : ""}`;
	if (waiting.permissions > 0) return "sends it for the next turn. It doesn't decide the permission request.";
	switch (state) {
		case "working": return "sends it for the next turn. It doesn't interrupt the thread.";
		case "answered":
		case "stopped": return "starts a new turn.";
		case "waiting":
		case "unknown": return "sends it for the next turn, or starts one.";
	}
}
function cannotReply(answer) {
	switch (answer?.state) {
		case void 0: return "The Hub sends nothing until it has read this thread.";
		case "read":
			if (answer.waiting === null) return "T3 Code did not say clearly what waits in this thread, so the Hub can't send a reply. Open it in T3 Code.";
			return answer.waiting.questions > 1 ? "The Hub can answer only when one question waits. Open the thread in T3 Code to answer these." : null;
		case "unreadable": return "Without them the Hub can't send a reply. Open the thread in T3 Code.";
		case "gone": return "So the Hub can't send a reply.";
		case "off":
		case "closed":
		case "unsupported": return "The Hub can't send a reply now.";
	}
}
function tooLong(text) {
	if (text.length <= 8e3) return null;
	return `This is ${text.length.toLocaleString("en-US")} characters long, and the Hub sends at most ${LONGEST_TEXT.toLocaleString("en-US")}. Shorten it to send it.`;
}
var KEPT = "Your text is still here.";
var CHANGED_MEANWHILE = `What waits in this thread changed while you wrote, so nothing was sent. ${KEPT} Read the thread again. Then Enter sends it.`;
var UNREAD_BEFORE = `You began to write before the Hub knew what waits in this thread, and a question does. Nothing was sent. ${KEPT} Read the thread. Then Enter sends it as your answer.`;
var REPLY_NOT_SENT = `This was not sent. ${KEPT} You can try again.`;
var REPLY_LOST = `Your PC did not say what became of this, so it may not have arrived. ${KEPT} Look at the thread before you send it again.`;
var NOT_TAKEN = `The same question still waits, so your answer was not taken. ${KEPT} The question may need one of its choices, or it may be more than one. Open the thread in T3 Code to answer.`;
var REPLY_ASKING = "Your PC did not answer. Checking what became of your text…";
var REPLY_OFF = `T3 actions are off, so nothing was sent. ${KEPT}`;
function outcomeOf({ state, reason, isOther }, hadQuestion) {
	switch (state) {
		case "sending":
		case "unclear": return {
			kind: "unclear",
			words: `T3 Code didn't confirm this, so it may not have arrived. ${KEPT} The Hub won't send it again by itself. Look at the thread before you do.`
		};
		case "not-sent": return {
			kind: "not-sent",
			words: `${notSent(reason)} ${KEPT}`
		};
		case "sent": return isOther ? {
			kind: "other",
			words: "The question was gone by then, so T3 Code took your text as a message."
		} : {
			kind: "sent",
			words: "Sent."
		};
		case "answered":
			if (!isOther) return {
				kind: "sent",
				words: "T3 Code took your answer."
			};
			return {
				kind: "other",
				words: `${hadQuestion ? "Another question took the place of the one here" : "A question came up in the last moment"}, and T3 Code took your text as its answer. Check it in T3 Code.`
			};
	}
}
function earlierOutcome(earlier) {
	const end = {
		sent: "and it was sent",
		other: "and it was sent",
		"not-sent": "but it was not sent",
		unclear: "but T3 Code didn't confirm it"
	}[earlier.kind];
	return {
		kind: earlier.kind === "unclear" ? "unclear" : "not-sent",
		words: `An earlier press had arrived after all, with what you had written then, ${end}. What is here now was not sent.`
	};
}
function notSent(reason) {
	switch (reason) {
		case "closed": return "T3 Code isn't running, so nothing was sent.";
		case "unsupported": return `${UNREAD_WORDS.unsupported} Nothing was sent.`;
		case "unreadable": return "T3 Code did not say clearly what waits in this thread, so nothing was sent. It may be slow.";
		case "gone": return "This thread is no longer in the project's list in T3 Code, so nothing was sent.";
		case "changed": return "Something else waits in this thread than this page showed, so nothing was sent. Read the thread again. Then Enter sends your text.";
		case "several": return "More than one question waits in this thread, so nothing was sent. Open it in T3 Code to answer.";
		case "off": return "T3 actions were turned off first, so nothing was sent.";
		case "stopped": return "The dashboard's server stopped first, so nothing was sent.";
		case "failed": return "T3 Code's command could not be run, so nothing was sent.";
		case "not-open": return "T3 Code does not list this pull request as open for this thread now, so nothing was sent.";
		case "waiting": return "A question or a permission request waits in this thread, so nothing was sent. Otherwise the approval could be taken as an answer to it.";
		case "new-messages": return "This thread has newer messages than this page showed, so nothing was sent. Read them, and press again if it still holds.";
		case "no-code": return "The Hub could not record the code for this, so nothing was sent.";
		case null: return "Nothing was sent.";
	}
}
function pullKey({ host, repository, number }) {
	return `${host}/${repository}#${String(number)}`;
}
function cannotApprove(answer) {
	if (answer === null) return "The Hub sends nothing until it has read this thread.";
	if (answer.state !== "read") return "The Hub can't send an approval now.";
	if (answer.waiting === null || answer.seen === void 0) return "T3 Code did not say clearly what waits in this thread, so the Hub can't send an approval. Open it in T3 Code.";
	const { questions, permissions } = answer.waiting;
	if (questions + permissions === 0) return null;
	return `${questions > 0 && permissions > 0 ? "A question and a permission request wait" : questions > 0 ? "A question waits" : "A permission request waits"} in this thread, so the Hub sends no approval: it could be taken as an answer, or wait behind the request. Settle that first.`;
}
var APPROVAL_NOT_SENT = "This was not sent. You can press again.";
var APPROVAL_LOST = "Your PC did not say what became of this, so it may not have arrived. Look at the thread before you press again.";
var APPROVAL_OFF = "T3 actions are off, so nothing was sent.";
function approvalOutcome({ state, reason }) {
	switch (state) {
		case "sending":
		case "unclear": return {
			kind: "unclear",
			words: "T3 Code didn't confirm this, so the approval may not have arrived. The Hub won't send it again by itself. Look at the thread before you press again."
		};
		case "not-sent": return {
			kind: "not-sent",
			words: reason === "changed" ? "Something else waits in this thread than this page showed, so nothing was sent. Read the thread again before you press." : notSent(reason)
		};
		case "sent": return {
			kind: "sent",
			words: "Sent. What the thread does with it shows in T3 Code."
		};
		case "answered": return {
			kind: "other",
			words: "A question came up in the last moment, and this went to the thread as its answer. It does not count as an approval: the Hub deleted its code. Look at the thread in T3 Code."
		};
	}
}
// client/hub/reply-box.ts
var PERIOD = 1e3;
var ASK_AGAIN$1 = 3e3;
var UNREAD = "unread";
function isApproving({ phase, approval }) {
	return phase !== "ready" && approval?.outcome === null;
}
var ReplyBox = class {
	state = hookstate({
		text: "",
		phase: "ready",
		outcome: null,
		approval: null,
		ended: 0
	});
	thread;
	#project;
	#shared;
	#seen = null;
	#isToldToRead = false;
	#question = null;
	#unsent = null;
	#unsentApprovals = new Map();
	#changedAfter = 0;
	#isForgotten = false;
	#isOpen = false;
	#isHeld = false;
	constructor(project, thread, shared) {
		this.#project = project;
		this.thread = thread;
		this.#shared = shared;
	}
	get now() {
		return this.state.get({ noproxy: true });
	}
	get mark() {
		const { text, phase, outcome, approval } = this.now;
		if (phase !== "ready") return "sending";
		if (outcome !== null && outcome.kind !== "sent") return outcome.kind;
		if (approval?.outcome != null && approval.outcome.kind !== "sent") return approval.outcome.kind;
		return titleOf$2(text) === "" ? null : "draft";
	}
	get isHeld() {
		return this.#isHeld;
	}
	write(text, waiting) {
		if (this.now.phase !== "ready") return;
		this.#changedAfter = this.#unsent?.attempt ?? 0;
		this.#seen = titleOf$2(text) === "" ? null : this.#seen ?? waiting?.digest ?? UNREAD;
		this.#isToldToRead = false;
		this.#change({
			text,
			outcome: null
		});
	}
	async press(answer, run) {
		const { phase, text } = this.now;
		if (phase !== "ready" || titleOf$2(text) === "" || tooLong(text) !== null || cannotReply(answer) !== null) return;
		if (answer?.state !== "read" || answer.waiting === null) return;
		const { digest, questions } = answer.waiting;
		const seen = this.#seen;
		this.#seen = digest;
		this.#isToldToRead = false;
		if (seen === UNREAD ? questions > 0 : seen !== digest) {
			this.#change({ outcome: {
				kind: "not-sent",
				words: seen === UNREAD ? UNREAD_BEFORE : CHANGED_MEANWHILE
			} });
			return;
		}
		const press = this.#unsent?.press ?? crypto.randomUUID();
		const attempt = (this.#unsent?.attempt ?? 0) + 1;
		this.#change({
			phase: "sending",
			outcome: null
		});
		const result = await this.#resultOf(REPLIES_PATH, {
			project: this.#project,
			thread: this.thread.key,
			press,
			run,
			attempt,
			shown: digest,
			text
		}, {
			off: REPLY_OFF,
			notSent: REPLY_NOT_SENT
		});
		if (this.#isForgotten) return;
		if (result.state === "never") {
			this.#unsent = {
				press,
				attempt
			};
			this.#change({
				phase: "ready",
				outcome: {
					kind: "not-sent",
					words: REPLY_NOT_SENT
				}
			});
			return;
		}
		if (result.state === "refused") {
			this.#change({
				phase: "ready",
				outcome: {
					kind: "not-sent",
					words: result.why
				}
			});
			return;
		}
		const isEarlier = result.state === "known" && result.reply.attempt <= this.#changedAfter;
		this.#unsent = null;
		this.#changedAfter = 0;
		const outcome = result.state === "known" ? outcomeOf(result.reply, questions === 1) : {
			kind: "unclear",
			words: REPLY_LOST
		};
		const isOwn = result.state === "known" && result.reply.attempt === attempt;
		this.#question = isOwn && outcome.kind === "unclear" && questions === 1 ? {
			digest,
			unclear: outcome
		} : null;
		this.#isToldToRead = !isEarlier && (outcome.kind === "unclear" || result.state === "known" && result.reply.reason === "changed");
		const isGone = !isEarlier && (outcome.kind === "sent" || outcome.kind === "other");
		if (isGone) this.#seen = null;
		this.#change({
			phase: "ready",
			outcome: isEarlier ? earlierOutcome(outcome) : outcome,
			ended: this.now.ended + 1,
			...isGone ? { text: "" } : {}
		});
		this.#shared.ended();
	}
	async approve(pull, answer, run) {
		if (this.now.phase !== "ready" || cannotApprove(answer) !== null || answer?.state !== "read" || answer.waiting === null || answer.seen === void 0) return;
		const key = pullKey(pull);
		const unsent = this.#unsentApprovals.get(key);
		const press = unsent?.press ?? crypto.randomUUID();
		const attempt = (unsent?.attempt ?? 0) + 1;
		this.#change({
			phase: "sending",
			approval: {
				pull: key,
				outcome: null
			}
		});
		const { host, repository, number } = pull;
		const request = {
			project: this.#project,
			thread: this.thread.key,
			press,
			run,
			attempt,
			shown: answer.waiting.digest,
			seen: answer.seen,
			host,
			repository,
			number
		};
		const result = await this.#resultOf(`${REPLIES_PATH}/approval`, request, {
			off: APPROVAL_OFF,
			notSent: APPROVAL_NOT_SENT
		});
		if (this.#isForgotten) return;
		const end = (outcome, hasEnded) => {
			this.#change({
				phase: "ready",
				approval: {
					pull: key,
					outcome
				},
				...hasEnded ? { ended: this.now.ended + 1 } : {}
			});
		};
		if (result.state === "never") {
			this.#unsentApprovals.set(key, {
				press,
				attempt
			});
			end({
				kind: "not-sent",
				words: APPROVAL_NOT_SENT
			}, false);
			return;
		}
		if (result.state === "refused") {
			end({
				kind: "not-sent",
				words: result.why
			}, false);
			return;
		}
		this.#unsentApprovals.delete(key);
		end(result.state === "known" ? approvalOutcome(result.reply) : {
			kind: "unclear",
			words: APPROVAL_LOST
		}, true);
		this.#shared.ended();
	}
	reread(ended, answer) {
		const { phase, outcome, ended: newest } = this.now;
		if (phase !== "ready" || ended !== newest || answer === null) return;
		const digest = answer.state === "read" ? answer.waiting?.digest ?? null : null;
		if (digest !== null) {
			if (this.#isToldToRead) this.#seen = digest;
			this.#isToldToRead = false;
		}
		if (this.#question === null || outcome?.kind !== "unclear" && outcome?.words !== "The same question still waits, so your answer was not taken. Your text is still here. The question may need one of its choices, or it may be more than one. Open the thread in T3 Code to answer.") return;
		const next = digest === this.#question.digest ? {
			kind: "not-sent",
			words: NOT_TAKEN
		} : this.#question.unclear;
		if (next.kind !== outcome.kind) this.#change({ outcome: next });
	}
	open() {
		this.#isOpen = true;
		this.release();
	}
	leave() {
		this.#isOpen = false;
		const { outcome, approval } = this.now;
		const isRead = (one) => one?.kind === "sent" || one?.kind === "other";
		if (isRead(outcome) || isRead(approval?.outcome)) this.#change({
			...isRead(outcome) ? { outcome: null } : {},
			...isRead(approval?.outcome) ? { approval: null } : {}
		});
		this.release();
	}
	release() {
		this.#isHeld = this.#isOpen && this.mark !== null;
		this.#shared.changed();
	}
	forget() {
		this.#isForgotten = true;
		this.#unsent = null;
		this.#unsentApprovals.clear();
		this.#change({
			text: "",
			phase: "ready",
			outcome: null,
			approval: null
		});
	}
	async #resultOf(path, request, words) {
		const { project, thread, press, run } = request;
		let reply = null;
		try {
			const answer = await this.#shared.ask("POST", path, replyAnswerSchema, request);
			if (answer.state === "off") return {
				state: "refused",
				why: words.off
			};
			reply = answer.reply;
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			if (error.reason !== "unreachable" && error.reason !== "unreadable") return error.code === "press-used" ? { state: "lost" } : {
				state: "refused",
				why: error.reason === "refused" ? error.message : words.notSent
			};
			this.#change({ phase: "asking" });
		}
		const query = new URLSearchParams({
			project,
			thread,
			press,
			run
		}).toString();
		for (let isFirst = reply === null;; isFirst = false) {
			if (reply !== null && reply.state !== "sending") return {
				state: "known",
				reply
			};
			if (!isFirst) await this.#shared.pause(this.now.phase === "asking" ? ASK_AGAIN$1 : PERIOD);
			if (this.#isForgotten) return { state: "lost" };
			try {
				const known = await this.#shared.ask("GET", `${REPLIES_PATH}/press?${query}`, replyPressSchema);
				if (known.state !== "known") return { state: known.state === "never" && reply === null ? "never" : "lost" };
				reply = known.reply;
				this.#change({ phase: "sending" });
			} catch (error) {
				if (!(error instanceof ConnectionProblem)) throw error;
				if (error.reason !== "unreachable") return { state: "lost" };
				this.#change({ phase: "asking" });
			}
		}
	}
	#change(changes) {
		this.state.set({
			...this.now,
			...this.#isForgotten ? {
				text: "",
				phase: "ready",
				outcome: null,
				approval: null
			} : changes
		});
		this.#isHeld ||= this.#isOpen && this.mark !== null;
		this.#shared.changed();
	}
};
function rowsWith(marked, list, isStale) {
	const listed = list?.state === "read" ? list.threads : [];
	if (list === null ? !isStale : list.state === "off") return [];
	const others = marked.filter(({ thread }) => !listed.some(({ key }) => key === thread.key));
	return [...listed, ...others.map(({ thread }) => ({
		...thread,
		state: "unknown"
	}))];
}
var ReplyBoxes = class {
	marked = hookstate([]);
	draftPlaces = new Map();
	ended = hookstate(0);
	#project;
	#shared;
	#boxes = new Map();
	constructor(project, askServer = ask, pause = (ms) => new Promise((resolve) => {
		setTimeout(resolve, ms);
	})) {
		this.#project = project;
		this.#shared = {
			ask: askServer,
			pause,
			changed: () => {
				this.#mark();
			},
			ended: () => {
				this.ended.set((before) => before + 1);
			}
		};
	}
	of(thread) {
		const box = this.#boxes.get(thread.key) ?? new ReplyBox(this.#project, thread, this.#shared);
		this.#boxes.set(thread.key, box);
		return box;
	}
	release() {
		for (const box of this.#boxes.values()) box.release();
	}
	forget() {
		const boxes = [...this.#boxes.values()];
		this.#boxes.clear();
		this.draftPlaces.clear();
		for (const box of boxes) box.forget();
		this.#mark();
	}
	#mark() {
		const marked = [...this.#boxes.values()].flatMap(({ thread, mark, isHeld }) => mark === null && !isHeld ? [] : [{
			thread,
			mark
		}]);
		const before = this.marked.get({ noproxy: true });
		if (marked.length === before.length && marked.every(({ thread, mark }, index) => before[index]?.mark === mark && before[index].thread.key === thread.key)) return;
		this.marked.set(marked);
	}
};
// client/hub/replies-model.ts
var projects = new Map();
onForget(() => {
	for (const boxes of projects.values()) boxes.forget();
});
function replyBoxesOf(project) {
	const boxes = projects.get(project) ?? new ReplyBoxes(project);
	projects.set(project, boxes);
	return boxes;
}
function useReplies(project, { list, isStale, reload }) {
	const boxes = replyBoxesOf(project);
	const marked = useHookstate(boxes.marked).get({ noproxy: true });
	const ended = useHookstate(boxes.ended).get();
	const known = import_react.useRef(ended);
	import_react.useEffect(() => {
		if (known.current === ended) return;
		known.current = ended;
		reload();
	}, [ended, reload]);
	return import_react.useMemo(() => ({
		boxes,
		marks: new Map(marked.map(({ thread, mark }) => [thread.key, mark])),
		rows: rowsWith(marked, list, isStale)
	}), [
		boxes,
		marked,
		list,
		isStale
	]);
}
function useReply(boxes, thread, { data, reload }) {
	const box = boxes.of(thread);
	const state = useHookstate(box.state).get({ noproxy: true });
	const run = useServer()?.data.runId ?? "";
	const { ended } = state;
	const before = import_react.useRef({
		ended: 0,
		data: null
	});
	import_react.useLayoutEffect(() => {
		if (before.current.ended !== ended) {
			before.current = {
				ended,
				data
			};
			if (ended > 0) reload();
		} else if (data !== before.current.data) box.reread(ended, data);
	}, [
		box,
		ended,
		data,
		reload
	]);
	import_react.useEffect(() => {
		box.open();
		return () => {
			box.leave();
		};
	}, [box]);
	return {
		box,
		state,
		press: () => {
			box.press(data, run);
		},
		approve: (pull) => {
			box.approve(pull, data, run);
		}
	};
}
// client/hub/already-here.ts
var MOST$1 = 3;
var COMMON = new Set([
	"the",
	"and",
	"for",
	"with",
	"that",
	"this",
	"these",
	"from",
	"into",
	"not",
	"but",
	"are",
	"was",
	"were",
	"can",
	"could",
	"should",
	"does",
	"did",
	"has",
	"have",
	"had",
	"its",
	"how",
	"why",
	"what",
	"when",
	"where",
	"which",
	"all",
	"any",
	"one",
	"out",
	"our",
	"you",
	"add",
	"new",
	"make",
	"use",
	"get",
	"let"
]);
var segmenter = new Intl.Segmenter("en", { granularity: "word" });
function wordsOf(text) {
	const words = new Set();
	for (const { segment, isWordLike } of segmenter.segment(text.toLowerCase())) if (isWordLike === true && Array.from(segment).length >= (/^[\p{ASCII}]+$/u.test(segment) ? 3 : 2) && !COMMON.has(segment)) words.add(segment);
	return words;
}
function alreadyHere(text, known) {
	const typed = wordsOf(text);
	if (typed.size === 0) return [];
	return known.map((one) => ({
		one,
		shared: [...wordsOf(one.title)].filter((word) => typed.has(word)).length
	})).filter(({ shared }) => shared > 0).sort((a, b) => b.shared - a.shared || Date.parse(b.one.time ?? "1970-01-01") - Date.parse(a.one.time ?? "1970-01-01")).slice(0, MOST$1).map(({ one }) => one);
}
// client/hub/already-here-line.tsx
function AlreadyHere({ projectId, text, known, onThread }) {
	const projectLink = useHubLink();
	const found = alreadyHere(text, known);
	if (found.length === 0) return null;
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center gap-1.5",
		children: [import_jsx_runtime.jsx("span", {
			id: "hub-already-here",
			children: "Already here:"
		}), import_jsx_runtime.jsx("ul", {
			"aria-labelledby": "hub-already-here",
			className: "contents",
			children: found.map(({ kind, key, title, time }) => import_jsx_runtime.jsx("li", {
				className: "min-w-0",
				children: import_jsx_runtime.jsxs(Link, {
					className: "inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-full border border-edge px-2.5 text-xs text-ink hover:bg-hover",
					to: projectLink("/hub", {
						project: projectId,
						plan: kind === "plan" ? key : null
					}),
					onClick: kind === "thread" ? () => {
						onThread(key);
					} : void 0,
					children: [
						import_jsx_runtime.jsx("i", {
							"aria-hidden": "true",
							className: `block shrink-0 size-2.25 ${kind === "plan" ? "rounded-[2.5px] bg-sky" : "rounded-full rounded-bl-none bg-violet"}`
						}),
						import_jsx_runtime.jsx("span", {
							className: "sr-only",
							children: kind === "plan" ? "Plan:" : "Thread:"
						}),
						import_jsx_runtime.jsx("bdi", {
							className: "min-w-0 wrap-anywhere",
							children: title
						}),
						time === null ? null : import_jsx_runtime.jsx("small", {
							className: "shrink-0 text-dim",
							children: new Intl.DateTimeFormat("en-US", {
								month: "short",
								day: "numeric",
								timeZone: shownZone()
							}).format(new Date(time))
						})
					]
				})
			}, `${kind}:${key}`))
		})]
	});
}
// client/hub/look.tsx
function LookFor({ press, handle, children }) {
	const [looked, setLooked] = import_react.useState(null);
	const [isLooking, setLooking] = import_react.useState(false);
	const look = async (thread) => {
		if (isLooking) return;
		setLooking(true);
		let answer;
		try {
			answer = await ask("POST", `${THREADS_PATH}/starts/look`, lookAnswerSchema, {
				project: handle.project,
				press,
				...thread === void 0 ? {} : { thread }
			});
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			answer = error.reason === "refused" ? {
				state: "refused",
				why: error.message
			} : { state: "lost" };
		}
		setLooking(false);
		setLooked(answer);
		if (answer.state === "record") {
			handle.found(answer.start);
			if (answer.start.state === "started") {
				handle.box.say("Found the thread, and linked it to that start.");
				handle.field.current?.focus();
			}
		}
		if (answer.state === "gone") {
			handle.box.drop(press);
			handle.refresh();
		}
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx(Button, {
			className: "mb-3 ml-2.5",
			pending: isLooking,
			onClick: () => {
				look();
			},
			children: "Look for it in T3 Code"
		}),
		children,
		import_jsx_runtime.jsx("div", {
			className: "flex basis-full flex-col gap-2 px-2.5 pb-3 empty:hidden",
			role: "status",
			children: looked === null || looked.state === "record" ? null : looked.state === "several" ? import_jsx_runtime.jsx(Choices, {
				matches: looked.matches,
				onChoose: (key) => {
					look(key);
				}
			}) : import_jsx_runtime.jsx("p", {
				className: "max-w-[64ch] text-amber",
				children: looked.state === "refused" ? looked.why : words(looked.state)
			})
		})
	] });
}
function words(state) {
	switch (state) {
		case "none": return "No such thread was found. T3 Code lists none for this project with this title, made since you pressed Enter, that another start doesn't have. That doesn't show that nothing started.";
		case "gone": return "This start is no longer remembered.";
		case "lost": return "Your PC did not answer. Look again.";
		case "off": return "T3 actions are off, so the Hub didn't look.";
		case "closed": return "T3 Code isn't running on this PC, so the Hub couldn't look.";
		case "unsupported": return UNREAD_WORDS.unsupported;
		case "unreadable": return "T3 Code gave no list that can be read, so the Hub couldn't look.";
	}
}
function Choices({ matches, onChoose }) {
	const now = useNow();
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", {
		className: "max-w-[64ch]",
		children: matches.length === 1 ? "This thread has the same title, but another start here could have made it. Choose it only if it is this one's." : "These threads could each be from this start. Choose the one that is."
	}), import_jsx_runtime.jsx("ul", {
		"aria-label": "Threads that could be from this start",
		className: "flex flex-col gap-1.5",
		children: matches.map(({ key, title, state, startedAt, link }) => import_jsx_runtime.jsxs("li", {
			className: "flex flex-wrap items-baseline gap-x-3 gap-y-1",
			children: [
				import_jsx_runtime.jsx("bdi", {
					className: "min-w-0 font-medium wrap-anywhere",
					children: title
				}),
				import_jsx_runtime.jsxs("span", {
					className: "text-xs text-sub",
					children: [
						"made ",
						clockTime(Date.parse(startedAt), now),
						" · ",
						STATE_WORDS[state]
					]
				}),
				link === null ? null : import_jsx_runtime.jsxs("a", {
					className: `text-xs text-sub ${QUIET_LINK}`,
					href: link,
					rel: "noreferrer",
					target: "_blank",
					children: ["Open in T3 Code ", import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						children: "↗"
					})]
				}),
				import_jsx_runtime.jsx("button", {
					className: `text-xs ${QUIET_LINK}`,
					type: "button",
					onClick: () => {
						onChoose(key);
					},
					children: "This is it"
				})
			]
		}, key))
	})] });
}
// client/hub/start.tsx
function StartField({ hub, handle, known, onThread }) {
	const { box, field, press, starts } = handle;
	const { text, chosen, request, phase, from, notice } = useHookstate(box.state).get({ noproxy: true });
	const id = import_react.useId();
	const kind = kindOfBox({
		text,
		chosen,
		request
	});
	const isEmpty = titleOf$2(text) === "";
	const blocked = isEmpty ? null : blockedWords(text, kind, hub, request);
	const newest = starts?.[0];
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Start a thread",
		className: "relative mb-6 px-2.5",
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: `top-1.5 ${RAIL_PLUS}`,
				children: "+"
			}),
			import_jsx_runtime.jsx("textarea", {
				ref: field,
				"aria-describedby": `${id}-enter`,
				"aria-label": "An idea, a fix or a question that starts a thread",
				"data-hub-box": true,
				autoComplete: "off",
				className: "peer block field-sizing-content max-h-80 min-h-8 w-full resize-none bg-transparent pb-2 text-xl leading-snug text-ink outline-none placeholder:text-dim read-only:text-sub",
				placeholder: "Add an idea, a bug, a question…",
				readOnly: phase !== "ready",
				rows: 1,
				value: text,
				onChange: ({ currentTarget: { value } }) => {
					box.write(value);
				},
				onKeyDown: (event) => {
					const means = enterMeans(event.nativeEvent);
					if (means === "other") return;
					event.preventDefault();
					if (means === "send" && blocked === null) press();
				}
			}),
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "block h-px bg-edge-strong"
			}),
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "-mt-px block h-0.5 origin-left scale-x-0 bg-mint transition-transform duration-300 peer-focus:scale-x-100 motion-reduce:transition-none"
			}),
			import_jsx_runtime.jsxs("div", {
				className: "mt-2.5 flex flex-col gap-2 text-compact text-sub",
				children: [
					isEmpty ? null : kind === "build" ? import_jsx_runtime.jsxs("p", {
						className: "flex items-center gap-1.5 self-start rounded-full border border-sky bg-sky/14 px-2.5 text-xs leading-6 text-ink",
						children: [import_jsx_runtime.jsx(KindMark, { kind: "build" }), KIND_WORDS.build]
					}) : import_jsx_runtime.jsx(Kinds, {
						kind,
						onChoose: (next) => {
							box.choose(next);
							field.current?.focus();
						}
					}),
					import_jsx_runtime.jsxs("p", {
						className: blocked === null ? void 0 : "text-amber",
						id: `${id}-enter`,
						children: [blocked ?? (isEmpty ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Key, {}), " starts a thread in this project."] }) : import_jsx_runtime.jsx(WhatEnterDoes, {
							hub,
							kind
						})), blocked !== null || isEmpty || request === null ? null : kind === "build" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
							" The Hub adds a code, so that the thread can check that you pressed this. ",
							buildCaution(hub, request),
							" Any change makes it an ordinary message, without a code."
						] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" ", editedWords(request)] })]
					}),
					isEmpty ? null : import_jsx_runtime.jsx(AlreadyHere, {
						known,
						projectId: hub.id,
						text,
						onThread
					}),
					import_jsx_runtime.jsx("p", {
						className: `-mt-2 not-empty:mt-0 ${phase === "ready" ? "text-amber" : ""}`,
						role: "status",
						children: from !== null ? null : phase === "sending" ? "Sending…" : phase === "asking" ? ASKING : notice
					})
				]
			}),
			import_jsx_runtime.jsx("p", {
				className: "sr-only",
				role: "status",
				children: newest === void 0 ? null : `${newest.title}: ${START_WORDS[newest.state]}`
			})
		]
	});
}
function Key() {
	return import_jsx_runtime.jsx("kbd", {
		className: "rounded border border-edge-strong px-1.5 font-mono text-2xs",
		children: "Enter"
	});
}
var CHOSEN = {
	idea: "aria-pressed:border-amber aria-pressed:bg-amber/14",
	fix: "aria-pressed:border-rose aria-pressed:bg-rose/14",
	question: "aria-pressed:border-mint aria-pressed:bg-mint/14"
};
function Kinds({ kind, onChoose }) {
	return import_jsx_runtime.jsx("div", {
		"aria-label": "Kind",
		className: "flex flex-wrap gap-1.5",
		role: "group",
		children: choiceKindSchema.options.map((one) => import_jsx_runtime.jsxs("button", {
			"aria-pressed": one === kind,
			className: `inline-flex min-h-6 cursor-pointer items-center gap-1.5 rounded-full border border-edge px-2.5 text-xs hover:text-ink aria-pressed:text-ink ${CHOSEN[one]}`,
			type: "button",
			onClick: () => {
				onChoose(one);
			},
			children: [import_jsx_runtime.jsx(KindMark, { kind: one }), KIND_WORDS[one]]
		}, one))
	});
}
function WhatEnterDoes({ hub, kind }) {
	const strong = "font-medium text-ink";
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx(Key, {}),
		" starts it now in",
		" ",
		(kind === "fix" || kind === "build") && hub.status === "available" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("b", {
				className: strong,
				children: "its own worktree"
			}),
			" from ",
			import_jsx_runtime.jsx("span", {
				className: "font-mono text-xs",
				children: hub.branch
			}),
			", as last fetched"
		] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("b", {
			className: strong,
			children: "the project folder"
		}), ", or in a new worktree if T3 Code is set to that"] }),
		", with the project's default model and ",
		import_jsx_runtime.jsx("b", {
			className: strong,
			children: "full access"
		}),
		"."
	] });
}
function StartRow({ start, byArea, handle, list }) {
	const { press, title, state } = start;
	const { kept, phase, from, notice } = useHookstate(handle.box.state).get({ noproxy: true });
	const kind = kindOf(start.kind);
	const isKept = press in kept;
	const isOwn = from === press;
	const isHeld = isOwn && phase !== "ready" || handle.starts?.some((one) => one.state === "starting") === true;
	const note = startNote(start, isKept, list?.state === "read" && list.unlisted?.includes(press) === true);
	const isTrouble = state === "not-started" || state === "unclear";
	const again = () => {
		handle.again(press);
	};
	const choices = import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		state === "not-started" && isKept ? import_jsx_runtime.jsx(Button, {
			className: "mb-3 ml-2.5",
			pending: isOwn && phase !== "ready",
			onClick: again,
			children: "Try again"
		}) : null,
		state === "unclear" && isKept ? import_jsx_runtime.jsx("button", {
			"aria-disabled": isHeld,
			className: `mb-3 ml-2.5 text-compact text-sub aria-disabled:opacity-40 ${QUIET_LINK}`,
			type: "button",
			onClick: () => {
				if (!isHeld) handle.another(press);
			},
			onKeyDown: (event) => {
				if (event.repeat) event.preventDefault();
			},
			children: "Start another anyway"
		}) : null,
		import_jsx_runtime.jsx(RemoveStart, {
			focusNext: () => {
				handle.field.current?.focus();
			},
			press,
			starts: handle
		})
	] });
	return import_jsx_runtime.jsxs("li", {
		className: `relative rounded-xl ${isTrouble ? "" : "transition-colors hover:bg-hover"}`,
		"data-start": press,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center",
				children: import_jsx_runtime.jsx(ThreadMark, {
					byArea,
					kind
				})
			}),
			import_jsx_runtime.jsxs("div", {
				className: "flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl px-2.5 py-2",
				"data-hub-stop": true,
				tabIndex: -1,
				children: [
					import_jsx_runtime.jsx("span", {
						className: `inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium ${byArea ? "text-sub" : "text-violet"}`,
						children: "Thread"
					}),
					kind === null ? null : import_jsx_runtime.jsx(KindWord, { kind }),
					import_jsx_runtime.jsx("bdi", {
						className: "min-w-0 text-sm font-medium wrap-anywhere text-ink",
						children: title
					}),
					import_jsx_runtime.jsxs("span", {
						className: `ml-auto inline-flex items-baseline gap-1.5 text-xs ${isTrouble ? "text-amber" : "text-sub"}`,
						children: [state === "starting" ? import_jsx_runtime.jsx("i", {
							"aria-hidden": "true",
							className: "block size-1.5 self-center rounded-full bg-sky motion-safe:animate-live"
						}) : null, START_WORDS[state]]
					})
				]
			}),
			note === null ? null : isTrouble ? import_jsx_runtime.jsxs("div", {
				className: "mx-2.5 mb-2.5 flex flex-col gap-2.5 rounded-lg bg-amber/8 pt-2.5 text-compact text-ink ring-1 ring-amber/40",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "max-w-[64ch] px-3.5",
						children: note
					}),
					import_jsx_runtime.jsx("div", {
						className: "flex flex-wrap items-baseline gap-x-1 px-1",
						children: state === "unclear" ? import_jsx_runtime.jsx(LookFor, {
							handle,
							press,
							children: choices
						}) : choices
					}),
					isOwn && (phase === "asking" || notice !== null) ? import_jsx_runtime.jsx("p", {
						className: "max-w-[64ch] px-3.5 pb-3 text-amber",
						role: "status",
						children: phase === "asking" ? ASKING : notice
					}) : null
				]
			}) : import_jsx_runtime.jsx(RemoveStart, {
				focusNext: () => {
					handle.field.current?.focus();
				},
				press,
				starts: handle,
				children: note
			})
		]
	});
}
// client/hub/start-box.ts
var ASK_AGAIN = 3e3;
var empty = () => ({
	text: "",
	chosen: null,
	request: null,
	phase: "ready",
	from: null,
	notice: null,
	kept: {}
});
var StartBox = class {
	state = hookstate(empty());
	#project;
	#ask;
	#pause;
	#unsent = new Map();
	constructor(project, askServer = ask, pause = () => new Promise((resolve) => {
		setTimeout(resolve, ASK_AGAIN);
	})) {
		this.#project = project;
		this.#ask = askServer;
		this.#pause = pause;
	}
	get now() {
		return this.state.get({ noproxy: true });
	}
	write(text) {
		const { phase, chosen, request, from, notice } = this.now;
		if (phase !== "ready") return;
		const isEmpty = titleOf$2(text) === "";
		this.#change({
			text,
			chosen: isEmpty ? null : chosen,
			request: isEmpty ? null : request,
			notice: from === null ? null : notice
		});
	}
	fill(slice) {
		if (this.now.phase !== "ready") return false;
		this.#change({
			text: buildSentence(slice),
			chosen: null,
			request: slice,
			...this.now.from === null ? { notice: null } : {}
		});
		return true;
	}
	choose(kind) {
		if (this.now.phase === "ready") this.#change({ chosen: kind });
	}
	async press(page) {
		const { text } = this.now;
		if (titleOf$2(text) !== "") await this.#send({
			text,
			kind: kindOfBox(this.now)
		}, null, page);
	}
	async again(failed, page) {
		const words = this.now.kept[failed];
		if (words !== void 0) await this.#send(words, failed, page);
	}
	async another(unclear, page) {
		const words = this.now.kept[unclear];
		if (words !== void 0) await this.#send(words, unclear, page, false);
	}
	say(notice) {
		if (this.now.phase === "ready") this.#change({
			from: null,
			notice
		});
	}
	drop(press) {
		this.#unsent.delete(press);
		if (press in this.now.kept) this.#change({ kept: this.#keptWithout(press) });
	}
	async settle(starts, readAgain) {
		for (const { press, state } of starts) if (state === "started") this.drop(press);
		const gone = Object.keys(this.now.kept).filter((kept) => !starts.some(({ press }) => press === kept));
		if (gone.length === 0) return;
		const newest = await readAgain();
		if (newest?.state !== "read") return;
		for (const kept of gone) if (!newest.starts.some(({ press }) => press === kept)) this.drop(kept);
	}
	async #send(words, from, { run, accepted }, isReplacing = from !== null) {
		if (this.now.phase !== "ready") return;
		const earlier = this.#unsent.get(from);
		const press = earlier?.press ?? crypto.randomUUID();
		this.#change({
			phase: "sending",
			from,
			notice: null
		});
		const replaced = isReplacing ? from : null;
		const result = await this.#resultOf({
			project: this.#project,
			press,
			run,
			...words,
			...replaced === null ? {} : { replaces: replaced }
		});
		if (result.state === "never") {
			if (from === null || from in this.now.kept) this.#unsent.set(from, {
				press,
				words
			});
			this.#change({
				phase: "ready",
				notice: NOT_SENT
			});
			return;
		}
		if (result.state !== "refused") this.#unsent.delete(from);
		if (result.state !== "accepted") {
			this.#change({
				phase: "ready",
				notice: result.why
			});
			return;
		}
		const { start, isNew } = result;
		const keep = (sent) => start.state === "started" ? {} : { [press]: sent };
		if (!isNew && earlier !== void 0 && (earlier.words.text !== words.text || earlier.words.kind !== words.kind)) {
			this.#change({
				phase: "ready",
				notice: earlierWords(start.title),
				kept: {
					...this.now.kept,
					...keep(earlier.words)
				}
			});
			accepted(start, null);
			return;
		}
		const kept = {
			...replaced === null ? this.now.kept : this.#keptWithout(replaced),
			...keep(words)
		};
		this.#change({
			phase: "ready",
			kept,
			...from === null ? {
				text: "",
				chosen: null,
				request: null
			} : {}
		});
		accepted(start, replaced);
	}
	async #resultOf(request) {
		try {
			const answer = await this.#ask("POST", `${THREADS_PATH}/starts`, startAnswerSchema, request);
			return answer.state === "off" ? {
				state: "refused",
				why: OFF
			} : answer;
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			if (error.reason !== "unreachable" && error.reason !== "unreadable") return {
				state: error.code === "press-used" ? "used" : "refused",
				why: error.reason === "refused" ? error.message : NOT_SENT
			};
		}
		this.#change({ phase: "asking" });
		for (;;) {
			try {
				const known = await this.#ask("GET", `${THREADS_PATH}/starts/press?project=${request.project}&press=${request.press}&run=${encodeURIComponent(request.run)}`, pressAnswerSchema);
				if (known.state === "known") return {
					state: "accepted",
					isNew: false,
					start: known.start
				};
				return known.state === "never" ? { state: "never" } : {
					state: "used",
					why: LOST
				};
			} catch (error) {
				if (!(error instanceof ConnectionProblem)) throw error;
				if (error.reason !== "unreachable") return {
					state: "used",
					why: LOST
				};
			}
			await this.#pause();
		}
	}
	#keptWithout(press) {
		return Object.fromEntries(Object.entries(this.now.kept).filter(([one]) => one !== press));
	}
	#change(changes) {
		this.state.set({
			...this.now,
			...changes
		});
	}
};
// client/hub/starts-model.ts
var boxes = new Map();
onForget(() => {
	boxes.clear();
});
function startBoxOf(project) {
	const box = boxes.get(project) ?? new StartBox(project);
	boxes.set(project, box);
	return box;
}
var STARTING_PERIOD = 1e3;
function useHubStarts(project, { list, reload: reloadThreads }) {
	const isOff = list?.state === "off";
	const { data, reload, accept } = useAnswer$1(`${THREADS_PATH}/starts?project=${project}`, hubStartsSchema, isOff ? 0 : 1);
	const run = useServer()?.data.runId ?? "";
	const box = startBoxOf(project);
	const field = import_react.useRef(null);
	const starts = !isOff && data?.state === "read" ? data.starts : null;
	const isStarting = starts?.some(({ state }) => state === "starting") === true;
	useLook(reload);
	import_react.useEffect(() => {
		if (!isStarting) return;
		let timer;
		const askSoon = () => {
			timer = setTimeout(() => {
				reload().then(() => {
					if (isWatching) askSoon();
				});
			}, STARTING_PERIOD);
		};
		let isWatching = true;
		askSoon();
		return () => {
			isWatching = false;
			clearTimeout(timer);
		};
	}, [isStarting, reload]);
	const wasStarting = import_react.useRef(false);
	import_react.useEffect(() => {
		if (wasStarting.current && !isStarting) reloadThreads();
		wasStarting.current = isStarting;
	}, [isStarting, reloadThreads]);
	import_react.useEffect(() => {
		if (starts !== null) box.settle(starts, reload);
	}, [
		starts,
		box,
		reload
	]);
	const newest = import_react.useRef([]);
	import_react.useEffect(() => {
		newest.current = starts ?? [];
	}, [starts]);
	const page = {
		run,
		accepted: (start, replaced) => {
			accept({
				state: "read",
				starts: [start, ...newest.current.filter(({ press }) => press !== start.press && press !== replaced)]
			});
			if (start.state !== "starting") reloadThreads();
			if (replaced !== null) field.current?.focus();
		}
	};
	return {
		project,
		starts,
		box,
		field,
		refresh: () => {
			reload();
		},
		press: () => {
			box.press(page);
		},
		again: (press) => {
			box.again(press, page);
		},
		another: (press) => {
			box.another(press, page);
		},
		found: (start) => {
			accept({
				state: "read",
				starts: newest.current.map((one) => one.press === start.press ? start : one)
			});
			reloadThreads();
		},
		remove: async (press) => {
			try {
				accept(await ask("POST", `${THREADS_PATH}/starts/remove`, hubStartsSchema, {
					project,
					press
				}));
				box.drop(press);
				reloadThreads();
				return null;
			} catch (error) {
				if (!(error instanceof ConnectionProblem)) throw error;
				return error.reason === "refused" ? error.message : "Your PC did not answer, so this may not be removed.";
			}
		}
	};
}
// client/hub/still-open-model.ts
function stillOpenPlans(plans, counts) {
	return plans.filter((plan) => {
		const one = counts.get(plan.name);
		return one !== void 0 && !one.isReplaced && (one.open > 0 || one.unreadable > 0);
	});
}
function openPlanCount(open, counts) {
	const openCount = open.filter((plan) => (counts.get(plan.name)?.open ?? 0) > 0).length;
	return {
		openCount,
		atLeast: openCount < open.length
	};
}
function hiddenWords(plans, activity, threads = 0, oneOffs = 0) {
	const others = [
		...oneOffs === 0 ? [] : [oneOffs === 1 ? "1 one-off" : `${String(oneOffs)} one-offs`],
		...activity === 0 ? [] : [activity === 1 ? "1 recent activity item" : `${String(activity)} recent activity items`],
		...threads === 0 ? [] : [threads === 1 ? "1 thread" : `${String(threads)} threads`]
	];
	if (others.length === 0) return hiddenPlansWords(plans);
	const listed = others.length > 2 ? `${others.slice(0, -1).join(", ")} and ${others.at(-1) ?? ""}` : others.join(" and ");
	return `${hiddenPlansWords(plans)} ${listed} ${oneOffs + activity + threads === 1 ? "is" : "are"} hidden too.`;
}
function hiddenPlansWords(hidden) {
	if (hidden === 0) return "No plans are hidden.";
	return hidden === 1 ? "1 plan is hidden: it has nothing still open, or it was replaced." : `${String(hidden)} plans are hidden: they have nothing still open, or were replaced.`;
}
// client/hub/phone-slice.tsx
var MERGE_WORDS = {
	"on green": "When its checks pass",
	"after testing": "After you test it"
};
function PhoneSliceCell({ slice }) {
	const { link, state } = useSheet(slice.ref);
	return import_jsx_runtime.jsx("li", {
		className: "flex",
		"data-slice": slice.ref,
		children: import_jsx_runtime.jsxs(Link, {
			className: `flex min-h-14 w-full min-w-0 flex-col gap-1 rounded-lg border px-2.5 py-2 text-sm ${cellTone(slice.state)}`,
			preventScrollReset: true,
			state,
			to: link,
			children: [import_jsx_runtime.jsxs("span", { children: [import_jsx_runtime.jsx("b", {
				className: "mr-1 font-mono font-medium text-sky",
				children: slice.id
			}), slice.title] }), import_jsx_runtime.jsxs("span", {
				className: "mt-auto text-xs text-sub",
				children: [slice.state, slice.prs.map(({ number }) => import_jsx_runtime.jsxs("span", { children: [" · ", import_jsx_runtime.jsxs("span", {
					className: "font-mono",
					children: ["#", number]
				})] }, number))]
			})]
		})
	});
}
function PhoneSliceSheet({ hub }) {
	const [search] = useSearchParams();
	const ref = search.get("sheet");
	const slice = hub.slices.find((one) => one.ref === ref);
	return slice === void 0 ? null : import_jsx_runtime.jsx(SliceDetails, {
		hub,
		slice
	});
}
function SliceDetails({ hub, slice }) {
	const projectLink = useHubLink();
	const { close } = useSheet(slice.ref);
	const content = import_react.useRef(null);
	const shown = import_react.useRef(slice.ref);
	import_react.useLayoutEffect(() => {
		if (shown.current === slice.ref) return;
		shown.current = slice.ref;
		const body = content.current?.parentElement;
		body?.scrollTo({ top: 0 });
		body?.focus();
	}, [slice.ref]);
	const waves = planWaves(dependencyGraph(hub, {
		plan: slice.plan,
		showsMerged: true
	}), hub.slices.filter((one) => one.plan === slice.plan));
	const wave = waves.findIndex((one) => one.some(({ ref }) => ref === slice.ref)) + 1;
	const neededBy = hub.slices.filter((one) => one.dependsOn.some(({ target }) => target === slice.ref));
	const needs = slice.dependsOn.map(({ text, target }) => ({
		text,
		found: hub.slices.find((one) => one.ref === target)
	}));
	return import_jsx_runtime.jsx(Sheet, {
		title: slice.ref,
		onClose: close,
		children: import_jsx_runtime.jsxs("div", {
			ref: content,
			className: "flex flex-col gap-3 text-base wrap-anywhere",
			children: [
				import_jsx_runtime.jsxs("div", {
					className: "flex flex-col gap-1.5",
					children: [import_jsx_runtime.jsx("h3", {
						className: "font-semibold",
						children: slice.title
					}), import_jsx_runtime.jsxs("p", {
						className: "flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] text-sub",
						children: [import_jsx_runtime.jsx("span", {
							className: `inline-flex items-center rounded-md border px-2 text-sm leading-6 ${cellTone(slice.state).replace("line-through", "")}`,
							children: slice.state
						}), import_jsx_runtime.jsx("span", { children: hub.plans.find((one) => one.name === slice.plan)?.title ?? slice.plan })]
					})]
				}),
				import_jsx_runtime.jsxs("dl", {
					className: "divide-y divide-hair border-y border-hair text-[0.9375rem]",
					children: [
						import_jsx_runtime.jsx(Fact$1, {
							name: "Wave",
							children: wave === 0 ? "Unknown" : `${String(wave)} of ${String(waves.length)}`
						}),
						import_jsx_runtime.jsx(Fact$1, {
							name: "Pull request",
							children: slice.prs.length === 0 ? "None named" : import_jsx_runtime.jsx("span", {
								className: "font-mono text-sm",
								children: slice.prs.map(({ number }) => `#${String(number)}`).join(", ")
							})
						}),
						slice.merge === null ? null : import_jsx_runtime.jsx(Fact$1, {
							name: "Merge",
							children: MERGE_WORDS[slice.merge]
						}),
						slice.gates === null ? null : import_jsx_runtime.jsx(Fact$1, {
							name: "Gates",
							children: slice.gates
						}),
						import_jsx_runtime.jsx(Fact$1, {
							name: "Depends on",
							children: needs.length === 0 ? "Nothing" : import_jsx_runtime.jsx("span", {
								className: "flex flex-col gap-1.5",
								children: needs.map(({ text, found }, index) => found === void 0 ? import_jsx_runtime.jsx("span", { children: dependencyWords(text) }, index) : import_jsx_runtime.jsx(Other, { slice: found }, index))
							})
						}),
						import_jsx_runtime.jsx(Fact$1, {
							name: "Needed by",
							children: neededBy.length === 0 ? "Nothing" : import_jsx_runtime.jsx("span", {
								className: "flex flex-col gap-1.5",
								children: neededBy.map((one) => import_jsx_runtime.jsx(Other, { slice: one }, one.ref))
							})
						})
					]
				}),
				import_jsx_runtime.jsx(Link, {
					className: buttonClass(),
					state: { defaultOnly: true },
					to: projectLink("/plan", {
						project: hub.id,
						plan: slice.plan,
						slice: slice.ref
					}),
					children: "Read it in the plan"
				})
			]
		})
	});
}
function Other({ slice }) {
	const { link } = useSheet(slice.ref);
	const location = useLocation();
	return import_jsx_runtime.jsxs("span", {
		className: "block",
		children: [
			import_jsx_runtime.jsxs(Link, {
				className: "inline-block min-h-6 text-mint underline underline-offset-2",
				preventScrollReset: true,
				replace: true,
				state: replacingState(location, location.state),
				to: link,
				children: [
					slice.ref,
					" · ",
					slice.title
				]
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "text-sub",
				children: slice.state
			})
		]
	});
}
function Fact$1({ name, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-[minmax(0,6.25rem)_minmax(0,1fr)] gap-x-2 py-2 max-[21rem]:grid-cols-1",
		children: [import_jsx_runtime.jsx("dt", {
			className: "text-sub",
			children: name
		}), import_jsx_runtime.jsx("dd", { children })]
	});
}
// client/hub/phone-plan.tsx
function PhonePlanRow({ hub, plan, counts, reach, selected, anotherIsOpen }) {
	const toggle = usePlanToggle(hub.id, plan.name, selected, anotherIsOpen);
	const row = import_react.useRef(null);
	const wasSelected = import_react.useRef(null);
	import_react.useEffect(() => {
		if (selected) row.current?.scrollIntoView({ block: wasSelected.current === false ? "start" : "nearest" });
		else if (wasSelected.current === true) row.current?.scrollIntoView({ block: "nearest" });
		wasSelected.current = selected;
	}, [selected]);
	const openWords = hubOpenWords(counts);
	return import_jsx_runtime.jsxs("li", {
		ref: row,
		className: `relative scroll-mt-16 rounded-xl transition-colors ${selected ? "bg-sky/10 ring-1 ring-sky/40" : ""}`,
		"data-plan": plan.name,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-10 w-5 place-items-center",
				children: import_jsx_runtime.jsx("i", { className: `block size-2.25 rounded-[2.5px] ring-[3px] ring-bg ${counts.isReplaced ? "border-[1.5px] border-dim bg-bg" : "bg-sky"}` })
			}),
			import_jsx_runtime.jsxs(Link, {
				...toggle,
				"aria-current": selected ? "true" : void 0,
				className: "flex min-h-11 items-start gap-2 rounded-xl px-2.5 py-2",
				children: [import_jsx_runtime.jsxs("span", {
					className: "flex min-w-0 flex-1 flex-col gap-1",
					children: [
						import_jsx_runtime.jsx("span", {
							className: `text-base/snug ${counts.isReplaced ? "text-sub" : "font-medium text-ink"}`,
							children: plan.title
						}),
						import_jsx_runtime.jsxs("span", {
							className: "flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-sub",
							children: [
								import_jsx_runtime.jsx("span", {
									className: "text-sky",
									children: "Plan"
								}),
								import_jsx_runtime.jsx("span", {
									className: `inline-flex min-w-0 items-center rounded-full border px-2 py-px text-xs leading-5 ${stateTone(plan.state)}`,
									children: plan.state ?? "state unknown"
								}),
								counts.total > 0 || counts.unreadable > 0 ? import_jsx_runtime.jsxs("span", { children: [
									String(counts.merged),
									" merged",
									openWords === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("span", {
										className: counts.isContradictory ? "text-amber" : void 0,
										children: openWords
									})] })
								] }) : import_jsx_runtime.jsx("span", { children: "No slices" })
							]
						}),
						import_jsx_runtime.jsx(Outcome, {
							hub,
							plan
						})
					]
				}), import_jsx_runtime.jsx(Icon, {
					className: `mt-px size-5 flex-none text-dim transition-transform ${selected ? "rotate-180" : ""}`,
					name: "down"
				})]
			}),
			selected ? import_jsx_runtime.jsx(OpenPlan, {
				hub,
				plan,
				reach
			}) : null
		]
	});
}
function Outcome({ hub, plan }) {
	const { replaced, retired, header, successors } = describeReplacement(plan, hub.slices, hub.replacements);
	if (retired !== null) return import_jsx_runtime.jsxs("span", {
		className: "text-compact text-sub",
		children: ["Retired: ", retired]
	});
	if (!replaced) return null;
	const named = header.length > 0 ? header.map((target) => target.slice ?? titleOf(hub, target.plan)) : successors.map((one) => titleOf(hub, one.plan));
	return import_jsx_runtime.jsx("span", {
		className: "text-compact text-sub",
		children: named.length === 0 ? "Replaced" : `Replaced by ${named.join(", ")}`
	});
}
function titleOf(hub, name) {
	return hub.plans.find((one) => one.name === name)?.title ?? name;
}
function OpenPlan({ hub, plan, reach }) {
	const projectLink = useHubLink();
	const slices = hub.slices.filter((slice) => slice.plan === plan.name);
	const graph = dependencyGraph(hub, {
		plan: plan.name,
		showsMerged: true
	});
	const waves = planWaves(graph, slices);
	const unreadable = plan.unreadableSlices;
	const { follows, followedBy } = lineageOf(plan, hub.plans);
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-4 px-2.5 pt-1 pb-3",
		children: [
			unreadable === 0 ? null : import_jsx_runtime.jsx(Notice$1, {
				icon: "warning",
				title: "These waves are incomplete",
				children: unreadable === 1 ? "1 slice of this plan could not be read." : `${String(unreadable)} slices of this plan could not be read.`
			}),
			graph.cycles.length === 0 ? null : import_jsx_runtime.jsxs(Notice$1, {
				icon: "warning",
				title: "Some slices wait on each other",
				children: [graph.cycles.map((cycle) => cycle.length === 1 ? `${cycle.join("")} waits on itself` : `${cycle.join(", ")} wait on each other`).join("; "), "."]
			}),
			waves.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sm text-sub",
				children: unreadable === 0 ? "This plan has no slices." : "No slice of this plan could be read."
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [waves.map((wave, index) => {
				const label = `Wave ${String(index + 1)}`;
				return import_jsx_runtime.jsxs("div", {
					className: "flex flex-col gap-2",
					children: [import_jsx_runtime.jsx("h3", {
						className: "label text-sub",
						children: label
					}), import_jsx_runtime.jsx("ul", {
						"aria-label": label,
						className: "grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-2",
						children: wave.map((slice) => import_jsx_runtime.jsx(PhoneSliceCell, { slice }, slice.ref))
					})]
				}, label);
			}), import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: "A wave is a slice's depth in the plan's dependencies. It does not say what is authorized, running or next."
			})] }),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-1.5 border-t border-edge pt-3 text-compact text-sub",
				children: [
					follows === null ? null : import_jsx_runtime.jsxs("p", { children: ["Follows ", follows.title ?? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
						className: "font-mono text-xs",
						children: follows.name
					}), ", which this commit does not have"] })] }),
					followedBy.length === 0 ? null : import_jsx_runtime.jsxs("p", { children: ["Followed by ", followedBy.map(({ title }) => title).join(", ")] }),
					import_jsx_runtime.jsx("div", {
						className: "[&_a]:inline-block [&_a]:min-h-6 [&_a]:text-mint [&_a]:underline [&_a]:underline-offset-2",
						children: import_jsx_runtime.jsx(ReplacementDetails, {
							hub,
							plan,
							showsRetired: false
						})
					}),
					reach === null ? null : import_jsx_runtime.jsx("p", { children: reach }),
					import_jsx_runtime.jsx("p", { children: hubAffectsWords(plan.affects) })
				]
			}),
			import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				state: { defaultOnly: true },
				to: projectLink("/plan", {
					project: hub.id,
					plan: plan.name
				}),
				children: "Read the plan"
			})
		]
	});
}
// client/hub/phone-hub.tsx
function PhoneHubScreen() {
	const projectLink = useHubLink();
	const { project: id, plan, type: named } = useParameters();
	const type = named === "thread" || named === "oneoff" ? null : named;
	const section = usePhoneHub(id);
	const listed = useOverview()?.data.projects.find((one) => one.id === id)?.name ?? null;
	const connection = useConnection();
	if (id === null) return import_jsx_runtime.jsx(ChooseProject, {});
	const hub = section?.data;
	const showsPlan = hub?.status === "available" && type !== "activity" && hub.plans.some(({ name }) => name === plan);
	return import_jsx_runtime.jsx(Screen, {
		openPlan: showsPlan,
		place: hub?.name ?? listed,
		title: "Hub",
		children: import_jsx_runtime.jsx("div", {
			className: "mx-auto flex w-full max-w-140 flex-col gap-4 pt-1.5 wrap-anywhere",
			children: hub === void 0 ? connection === "updated" ? import_jsx_runtime.jsx(Updated, {}) : connection === "unreachable" ? import_jsx_runtime.jsx(EmptyState, {
				action: import_jsx_runtime.jsx(Link, {
					className: buttonClass(),
					to: projectLink("/plans", { project: id }),
					children: "Plans"
				}),
				icon: "offline",
				title: "The Hub is not kept on this phone",
				children: "It opens by itself when your PC answers again."
			}) : import_jsx_runtime.jsx(Loading, { children: "Loading this project" }) : hub.status === "unavailable" ? import_jsx_runtime.jsx(EmptyState, {
				icon: "warning",
				title: "Plans unavailable",
				children: unavailableHubMessage(hub.reason)
			}) : import_jsx_runtime.jsx(Timeline, {
				hub,
				stale: section?.stale ?? null,
				type
			})
		})
	});
}
function Updated() {
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			tone: "primary",
			onClick: () => {
				loadNewVersion();
			},
			children: "Reload the page"
		}),
		icon: "retry",
		title: "Upshot was updated",
		children: "This page is from another version than its server. Reload it to use the server's version. Drafts stay."
	});
}
function keyed(items) {
	const seen = new Map();
	return items.map((item) => {
		const facts = JSON.stringify([
			item.title,
			item.role,
			item.startedAt
		]);
		const count = seen.get(facts) ?? 0;
		seen.set(facts, count + 1);
		return {
			...item,
			id: `${facts}${String(count)}`
		};
	});
}
function Timeline({ hub, stale, type }) {
	const { plan: selected } = useParameters();
	const isPhone = useIsPhone();
	const now = useNow();
	useGeneral();
	const activity = keyed(hub.activity.items);
	const { days, undated } = hubTimeline(hub.plans, activity, type, shownZone(), now);
	const groups = [...days, ...undated.length === 0 ? [] : [{
		key: "undated",
		label: "Start date unknown",
		items: undated
	}]];
	const counts = new Map(hub.plans.map((plan) => [plan.name, countHubPlanSlices(plan, hub.slices)]));
	const reach = computeHubDependencyReach(hub.plans, hub.slices);
	const open = hubProjectOpenSummary([...counts.values()].map((one) => ({ counts: one })));
	const planCount = hub.plans.length;
	const openShown = groups.some(({ items }) => items.some((entry) => entry.kind === "plan" && entry.plan.name === selected));
	const openWords = open.open > 0 || open.atLeast ? `${open.atLeast ? "at least " : ""}${String(open.open)} ${open.open === 1 ? "slice" : "slices"} still open` : planCount > 0 ? "none still open" : null;
	const rowOf = (entry) => {
		if (entry.kind === "plan") {
			const { name } = entry.plan;
			return import_jsx_runtime.jsx(PhonePlanRow, {
				anotherIsOpen: openShown && selected !== name,
				counts: counts.get(name) ?? countHubPlanSlices(entry.plan, hub.slices),
				hub,
				plan: entry.plan,
				reach: reach.get(name)?.summary ?? null,
				selected: selected === name
			}, entry.key);
		}
		return entry.kind === "activity" ? import_jsx_runtime.jsx(ActivityRow, { item: entry.item }, entry.key) : null;
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("p", {
			className: "text-compact text-sub",
			children: [
				isPhone ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("b", {
					className: "text-ink",
					children: hub.name
				}), " · "] }),
				String(planCount),
				" ",
				planCount === 1 ? "plan" : "plans",
				openWords === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", openWords] }),
				import_jsx_runtime.jsx("br", {}),
				import_jsx_runtime.jsxs("span", {
					className: "font-mono text-xs text-dim",
					children: [
						hub.branch,
						" @ ",
						hub.commit.slice(0, 7)
					]
				}),
				" · as last fetched"
			]
		}),
		stale === null ? null : import_jsx_runtime.jsxs(Notice$1, {
			icon: "warning",
			level: 2,
			title: "Showing an earlier read",
			children: [
				"The latest Hub snapshot could not be read (",
				staleReason(stale.reason),
				"), so this view is from ",
				clockTime(Date.parse(stale.since), now),
				"."
			]
		}),
		hub.history === "available" ? null : import_jsx_runtime.jsx(Notice$1, {
			icon: "clock",
			level: 2,
			title: "Some start dates are unknown",
			children: historyMessage(hub.history)
		}),
		import_jsx_runtime.jsx(TypeFilter, {
			activityCount: activity.length,
			planCount,
			projectId: hub.id,
			type
		}),
		import_jsx_runtime.jsxs("p", {
			className: "text-compact text-sub",
			children: ["T3 threads show only on your PC, so none are listed or counted here.", type === "plan" ? null : " Older recent activity may be missing."]
		}),
		groups.length === 0 ? null : import_jsx_runtime.jsx("div", {
			className: "relative ml-1.5 border-l border-edge pl-6",
			children: groups.map(({ key, label, items }) => import_jsx_runtime.jsxs("section", {
				"aria-label": label,
				className: "mb-6 last:mb-0",
				children: [import_jsx_runtime.jsxs("div", {
					className: "relative mb-1.5 flex flex-wrap items-center gap-x-3 px-2.5",
					children: [
						import_jsx_runtime.jsx("span", {
							"aria-hidden": "true",
							className: "absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim"
						}),
						import_jsx_runtime.jsx("h2", {
							className: `label ${key === "undated" ? "text-sub" : "text-ink"}`,
							children: label
						}),
						import_jsx_runtime.jsx("span", {
							className: "text-xs text-dim",
							children: hubEntryWords(items)
						})
					]
				}), import_jsx_runtime.jsx("ul", {
					className: "flex flex-col gap-1",
					children: items.map(rowOf)
				})]
			}, key))
		}),
		planCount === 0 && (type === "plan" || type === null && activity.length === 0) ? import_jsx_runtime.jsxs(EmptyState, {
			icon: "document",
			title: "This project has no plans",
			children: [
				"No plans were found on ",
				import_jsx_runtime.jsx("span", {
					className: "font-mono",
					children: hub.branch
				}),
				" as last fetched."
			]
		}) : groups.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
			icon: "list",
			title: "No recent activity",
			children: "No record that reaches this phone is without a plan of this commit."
		}) : null,
		import_jsx_runtime.jsx(PhoneSliceSheet, { hub })
	] });
}
function TypeFilter({ projectId, type, planCount, activityCount }) {
	const projectLink = useHubLink();
	const choices = [
		{
			value: null,
			label: "All",
			count: planCount + activityCount
		},
		{
			value: "plan",
			label: "Plans",
			count: planCount
		},
		{
			value: "activity",
			label: "Recent activity",
			count: activityCount
		}
	];
	const { plan } = useParameters();
	const location = useLocation();
	const close = usePlanToggle(projectId, plan ?? "", true, false);
	const stay = (event) => {
		if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) event.preventDefault();
	};
	return import_jsx_runtime.jsx("nav", {
		"aria-label": "Filter by type",
		className: "flex flex-wrap gap-2",
		children: choices.map(({ value, label, count }) => import_jsx_runtime.jsxs(Link, {
			"aria-current": value === type ? "true" : void 0,
			className: "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub aria-[current]:border-edge-strong aria-[current]:bg-elev aria-[current]:text-ink",
			preventScrollReset: true,
			onClick: value !== type ? void 0 : plan === null ? stay : "onClick" in close ? close.onClick : void 0,
			replace: value === type,
			state: value === type ? replacingState(location, null) : void 0,
			to: projectLink("/hub", {
				project: projectId,
				type: value
			}),
			children: [
				value === null ? null : import_jsx_runtime.jsx(TypeMark, {
					byArea: false,
					type: value
				}),
				label,
				import_jsx_runtime.jsx("b", {
					className: "font-mono text-xs font-semibold text-dim",
					children: count
				})
			]
		}, label))
	});
}
function ActivityRow({ item }) {
	return import_jsx_runtime.jsxs("li", {
		className: "relative rounded-xl",
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-10 w-5 place-items-center",
			children: import_jsx_runtime.jsx("i", { className: "block h-1 w-2.75 rounded-xs bg-dim ring-[3px] ring-bg" })
		}), import_jsx_runtime.jsxs("div", {
			className: "flex min-h-11 flex-col gap-1 px-2.5 py-2",
			children: [import_jsx_runtime.jsx("span", {
				className: "text-base/snug font-medium text-ink",
				children: item.title
			}), import_jsx_runtime.jsxs("span", {
				className: "flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-sub",
				children: [
					import_jsx_runtime.jsx("span", { children: "Recent activity" }),
					import_jsx_runtime.jsx("span", {
						className: "inline-flex min-w-0 items-center rounded-full border border-edge px-2 py-px text-xs leading-5",
						children: item.role
					}),
					import_jsx_runtime.jsx("span", { children: item.notFound === null ? "No plan recorded" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: ["Plan not found: ", import_jsx_runtime.jsx("span", {
						className: "font-mono text-xs",
						children: item.notFound
					})] }) })
				]
			})]
		})]
	});
}
// client/hub/still-open.tsx
function StillOpenChoice({ projectId, selectedPlan, type, isOn, openCount, atLeast, hiddenPlans, hiddenActivity, hiddenThreads, hiddenOneOffs, isArchive, beside, note, aside }) {
	const projectLink = useHubLink();
	const address = (still) => projectLink("/hub", {
		project: projectId,
		plan: isArchive ? null : selectedPlan,
		type,
		still
	});
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3",
		"data-hub-narrow": true,
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
			children: [import_jsx_runtime.jsxs("nav", {
				"aria-label": "Narrow the Hub",
				className: "flex flex-wrap gap-x-5 text-compact",
				children: [import_jsx_runtime.jsxs(Link, {
					"aria-current": isOn ? "true" : void 0,
					"data-hub-still": true,
					className: "inline-flex min-h-7 items-baseline gap-1.5 border-b border-transparent pt-1 text-sub hover:text-ink aria-[current]:border-ink aria-[current]:text-ink",
					to: address(isOn ? null : "open"),
					children: [
						atLeast ? "at least " : null,
						import_jsx_runtime.jsx("b", {
							className: "font-medium text-ink tabular-nums",
							children: openCount
						}),
						" ",
						openCount === 1 ? "plan still open" : "plans still open"
					]
				}), beside]
			}), aside]
		}), isOn ? import_jsx_runtime.jsxs("p", {
			className: "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl bg-hover px-3.5 py-2 text-compact text-sub",
			children: [import_jsx_runtime.jsx("span", { children: hiddenWords(hiddenPlans, hiddenActivity, hiddenThreads, hiddenOneOffs) }), import_jsx_runtime.jsx(Link, {
				className: "underline decoration-edge-strong underline-offset-4 hover:text-ink",
				to: projectLink("/hub", {
					project: projectId,
					plan: selectedPlan
				}),
				children: "Show everything"
			})]
		}) : note]
	});
}
// client/hub/approval.tsx
function Approvals({ projectId, thread, answer, handle, rows, hasMore, onOpen, threadArea }) {
	const open = (thread.pulls ?? []).filter(({ state }) => state === "open");
	if (open.length === 0) return null;
	const cannot = cannotApprove(answer);
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Approve a tested pull request",
		className: "flex max-w-[64ch] flex-col gap-3 rounded-lg border border-edge px-3.5 py-3 text-compact text-sub",
		children: [open.map((pull) => import_jsx_runtime.jsx(Approval, {
			cannot,
			handle,
			hasMore,
			projectId,
			pull,
			rows,
			thread,
			onOpen,
			threadArea
		}, pullKey(pull))), import_jsx_runtime.jsxs("p", {
			className: "text-xs",
			children: [
				"T3 Code last saw ",
				open.length === 1 ? "this pull request" : "these pull requests",
				" as open. The Hub has not looked at the commit or at any check, and does not ask GitHub. Each press sends the text shown, with a code that the thread can check, as a reply to this thread."
			]
		})]
	});
}
function Approval({ projectId, pull, thread, cannot, handle, rows, hasMore, onOpen, threadArea }) {
	const projectLink = useHubLink();
	const { state, approve } = handle;
	const key = pullKey(pull);
	const id = import_react.useId();
	const isOwn = state.approval?.pull === key;
	const isSending = isOwn && isApproving(state);
	const outcome = isOwn ? state.approval?.outcome ?? null : null;
	const isHeld = cannot !== null || state.phase !== "ready";
	const others = rows.filter((one) => one.key !== thread.key && one.pulls?.some((theirs) => pullKey(theirs) === key) === true);
	const name = `#${String(pull.number)}`;
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col items-start gap-2",
		"data-pull": key,
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "text-ink",
				dir: "auto",
				children: [
					"“",
					approvalWords(pull.repository, pull.number),
					"”"
				]
			}),
			import_jsx_runtime.jsxs("button", {
				"aria-busy": isSending,
				"aria-describedby": cannot === null ? void 0 : id,
				"aria-disabled": isHeld,
				className: `relative ${buttonClass()} ${isHeld && !isSending ? "opacity-50" : ""}`,
				type: "button",
				onClick: () => {
					if (!isHeld) approve(pull);
				},
				onKeyDown: (event) => {
					if (event.repeat) event.preventDefault();
				},
				children: [import_jsx_runtime.jsxs("span", {
					className: isSending ? "opacity-40" : "",
					children: ["Tested, merge ", name]
				}), isSending ? import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					className: "absolute size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
				}) : null]
			}),
			cannot === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-amber",
				id,
				children: cannot
			}),
			others.length === 0 && !hasMore ? null : import_jsx_runtime.jsxs("p", { children: [others.length === 0 ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				others.length === 1 ? "Another thread listed here has" : "Other threads listed here have",
				" ",
				name,
				" too:",
				" ",
				others.map((one, index) => import_jsx_runtime.jsxs("span", { children: [index === 0 ? null : ", ", import_jsx_runtime.jsx(Link, {
					className: QUIET_LINK,
					to: projectLink("/hub", {
						project: projectId,
						...threadArea !== void 0 && { area: threadArea(one.key) }
					}),
					onClick: () => {
						onOpen(one.key);
					},
					children: import_jsx_runtime.jsx("bdi", { children: one.title === "" ? "Untitled thread" : one.title })
				})] }, one.key)),
				". The Hub chooses none of them: this button sends to the thread that is open here.",
				" "
			] }), hasMore ? `T3 Code has more threads than the Hub lists, and one of those may have ${name} too.` : null] }),
			import_jsx_runtime.jsx("p", {
				className: `-mt-2 not-empty:mt-0 ${outcome?.kind === "sent" ? "" : "text-amber"}`,
				role: "status",
				children: isSending ? state.phase === "asking" ? REPLY_ASKING.replace("your text", "this") : "Sending…" : outcome?.words
			})
		]
	});
}
// client/hub/reply.tsx
function ReplyField({ thread, answer, handle }) {
	const { box, state, press } = handle;
	const { text, outcome } = state;
	const phase = isApproving(state) ? "ready" : state.phase;
	const id = import_react.useId();
	const isReady = state.phase === "ready";
	const isEmpty = titleOf$2(text) === "";
	const cannot = cannotReply(answer);
	if (cannot !== null && isEmpty && phase === "ready" && outcome === null && !box.isHeld) return answer?.state === "read" || answer?.state === "unreadable" ? import_jsx_runtime.jsx("p", {
		className: "max-w-[64ch] text-compact text-sub",
		children: cannot
	}) : null;
	const waiting = answer?.state === "read" ? answer.waiting : null;
	const isAnswer = waiting !== null && waiting.questions > 0;
	const blocked = cannot ?? tooLong(text);
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Reply",
		children: [
			import_jsx_runtime.jsx("textarea", {
				"aria-describedby": `${id}-enter`,
				"aria-label": isAnswer ? "Your answer to this thread" : "Reply to this thread",
				autoComplete: "off",
				className: "peer block field-sizing-content max-h-80 min-h-7 w-full resize-none bg-transparent pb-1.5 text-[1.0625rem] leading-snug text-ink outline-none placeholder:text-dim read-only:text-sub",
				placeholder: isAnswer ? "Answer in your own words…" : "Reply…",
				readOnly: !isReady,
				rows: 1,
				value: text,
				onChange: ({ currentTarget: { value } }) => {
					box.write(value, waiting);
				},
				onKeyDown: (event) => {
					const means = enterMeans(event.nativeEvent);
					if (means === "other") return;
					event.preventDefault();
					if (means === "send" && blocked === null) press();
				}
			}),
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "block h-px bg-edge-strong"
			}),
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "-mt-px block h-0.5 origin-left scale-x-0 bg-mint transition-transform duration-300 peer-focus:scale-x-100 motion-reduce:transition-none"
			}),
			import_jsx_runtime.jsxs("div", {
				className: "mt-2 flex max-w-[64ch] flex-col gap-1.5 text-compact text-sub",
				children: [
					import_jsx_runtime.jsx("p", {
						className: blocked === null ? void 0 : "text-amber",
						id: `${id}-enter`,
						children: blocked ?? (waiting === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
							import_jsx_runtime.jsx(Key, {}),
							" ",
							enterWords(thread.state, waiting)
						] }))
					}),
					import_jsx_runtime.jsx("p", {
						className: `-mt-1.5 not-empty:mt-0 ${phase === "ready" && outcome?.kind !== "sent" ? "text-amber" : ""}`,
						role: "status",
						children: phase === "sending" ? "Sending…" : phase === "asking" ? REPLY_ASKING : outcome?.words
					}),
					import_jsx_runtime.jsxs("p", {
						className: "text-xs",
						children: [
							"T3 Code may tell the agent that this was not typed in its chat, so the agent may ask you there again for an approval. A question from Upshot's inbox is not here but in ",
							import_jsx_runtime.jsx(Link, {
								className: QUIET_LINK,
								to: linkTo("/needs-you"),
								children: "Needs you"
							}),
							"."
						]
					})
				]
			})
		]
	});
}
// client/hub/threads.tsx
function ThreadsSwitch({ handle, showsThreads, isBelowBox }) {
	const { list, isStale, isSwitching, switchProblem, turn, reload } = handle;
	const isDemo = useIsDemo();
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "T3 actions",
		className: "relative mb-6 px-2.5 text-compact text-sub",
		children: [
			isBelowBox ? null : import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: `top-0.5 ${RAIL_PLUS}`,
				children: "+"
			}),
			list === null ? import_jsx_runtime.jsx("p", {
				className: "min-h-5",
				children: isStale ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: ["Your PC did not say whether T3 actions are on. ", import_jsx_runtime.jsx("button", {
					className: QUIET_LINK,
					type: "button",
					onClick: reload,
					children: "Try again"
				})] }) : null
			}) : list.state === "off" ? import_jsx_runtime.jsxs("div", {
				className: "flex flex-col items-start gap-2.5",
				children: [
					import_jsx_runtime.jsx("h3", {
						className: "text-sm font-semibold text-ink",
						children: "T3 actions are off"
					}),
					import_jsx_runtime.jsxs("p", {
						className: "max-w-[64ch]",
						children: [
							"With them on, the Hub can show this PC's T3 Code threads and their messages, start threads with ",
							import_jsx_runtime.jsx("b", {
								className: "font-medium text-ink",
								children: "full access"
							}),
							", and send replies and approvals to them. That is for every project here, and only on this PC's own page. It is separate from local T3 sync."
						]
					}),
					import_jsx_runtime.jsx(Button, {
						pending: isSwitching,
						onClick: () => {
							turn(true);
						},
						children: "Turn on T3 actions"
					})
				]
			}) : import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-1.5",
				children: [
					import_jsx_runtime.jsxs("p", {
						className: "flex flex-wrap gap-x-3 gap-y-1",
						children: [import_jsx_runtime.jsx("span", { children: "T3 actions are on." }), import_jsx_runtime.jsx("button", {
							"aria-disabled": isSwitching,
							className: QUIET_LINK,
							type: "button",
							onClick: () => {
								turn(false);
							},
							children: "Turn off"
						})]
					}),
					list.state === "read" ? null : import_jsx_runtime.jsx("p", {
						className: "max-w-[64ch] text-amber",
						role: "status",
						children: UNREAD_WORDS[list.state]
					}),
					showsThreads && list.state === "read" && moreWords(list.more) !== null ? import_jsx_runtime.jsx("p", {
						className: "max-w-[64ch]",
						children: moreWords(list.more)
					}) : null,
					isStale ? import_jsx_runtime.jsx("p", {
						className: "text-amber",
						role: "status",
						children: "Your PC did not answer, so this is from an earlier read."
					}) : null,
					isDemo ? import_jsx_runtime.jsx(DemoBehavior, { changed: reload }) : null
				]
			}),
			switchProblem === null ? null : import_jsx_runtime.jsx("p", {
				className: "mt-2 text-rose",
				role: "alert",
				children: switchProblem
			})
		]
	});
}
var BEHAVIORS = [
	["answers", "answers"],
	["closed", "is closed"],
	["quiet", "goes quiet"],
	["unsure", "confirms no start"],
	["lost", "loses a start's answer"]
];
function DemoBehavior({ changed }) {
	const { t3, behave } = useDemoT3(changed);
	return import_jsx_runtime.jsxs("div", {
		"aria-label": "How the invented T3 Code behaves",
		className: "mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 self-start rounded-lg border border-dashed border-edge-strong px-2.5 py-1.5 text-xs",
		role: "group",
		children: [import_jsx_runtime.jsx("span", { children: "Demo. These threads are invented, and T3 Code" }), import_jsx_runtime.jsx("span", {
			className: "inline-flex rounded-lg border border-edge p-0.5",
			children: BEHAVIORS.map(([value, words]) => import_jsx_runtime.jsx("button", {
				"aria-pressed": t3 === value,
				className: "min-h-6 cursor-pointer rounded-md px-2.5 hover:text-ink aria-pressed:bg-elev aria-pressed:text-ink",
				type: "button",
				onClick: () => {
					behave(value);
				},
				children: words
			}, value))
		})]
	});
}
function ThreadRow({ projectId, thread, isOpen, onToggle, byArea, starts, sought, onSought, replies, hasMore, onOpen, kept, attach, work, unplaced = false, project }) {
	const toggle = import_react.useRef(null);
	import_react.useEffect(() => {
		if (sought === null) return;
		toggle.current?.focus();
		onSought();
	}, [sought, onSought]);
	const kind = thread.start === void 0 ? null : kindOf(thread.start.kind);
	const mark = isOpen ? null : replies.marks.get(thread.key) ?? null;
	const title = thread.title === "" ? "Untitled thread" : thread.title;
	return import_jsx_runtime.jsxs("li", {
		className: rowLook(attach, threadRow(thread.key), isOpen ? "bg-violet/5 ring-1 ring-violet/40" : void 0, work?.oneOffs.some((one) => one.suggestion !== void 0)),
		"data-hub-row": threadRow(thread.key),
		"data-thread": thread.key,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center",
				children: import_jsx_runtime.jsx(ThreadMark, {
					byArea,
					kind
				})
			}),
			import_jsx_runtime.jsxs("button", {
				ref: toggle,
				"aria-expanded": isOpen,
				"data-hub-stop": true,
				className: `flex min-h-9.5 w-full cursor-pointer flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl py-2 pl-2.5 text-left ${work === void 0 ? "pr-2.5" : "pr-10.5"}`,
				type: "button",
				onClick: onToggle,
				children: [
					import_jsx_runtime.jsx("span", {
						className: `inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium ${byArea ? "text-sub" : "text-violet"}`,
						children: "Thread"
					}),
					kind === null ? null : import_jsx_runtime.jsx(KindWord, { kind }),
					import_jsx_runtime.jsx("bdi", {
						className: "min-w-0 text-sm font-medium wrap-anywhere text-ink",
						children: title
					}),
					project === void 0 ? null : import_jsx_runtime.jsx("span", {
						className: "text-xs text-sub",
						children: project
					}),
					mark === null ? null : import_jsx_runtime.jsx("span", {
						className: `text-xs ${mark === "draft" || mark === "sending" ? "text-sub" : "text-amber"}`,
						children: MARK_WORDS[mark]
					}),
					import_jsx_runtime.jsxs("span", {
						className: `ml-auto inline-flex items-baseline gap-1.5 text-xs ${thread.state === "waiting" ? "text-amber" : "text-sub"}`,
						children: [thread.state === "working" ? import_jsx_runtime.jsx("i", {
							"aria-hidden": "true",
							className: "block size-1.5 self-center rounded-full bg-sky motion-safe:animate-live"
						}) : null, STATE_WORDS[thread.state]]
					}),
					unplaced ? import_jsx_runtime.jsx("span", {
						className: "basis-full text-xs text-sub",
						children: "No single project from its plans, pull requests or activity."
					}) : null
				]
			}),
			work === void 0 ? null : import_jsx_runtime.jsx(ThreadMenu, {
				attach,
				kept,
				name: title,
				thread: thread.key,
				work
			}),
			import_jsx_runtime.jsx(ThreadLines, {
				attach,
				kept,
				thread: thread.key,
				work
			}),
			import_jsx_runtime.jsx(AttachField, {
				attach,
				row: threadRow(thread.key)
			}),
			isOpen ? import_jsx_runtime.jsx(OpenedThread, {
				hasMore,
				projectId,
				replies,
				thread,
				onOpen
			}) : null,
			isOpen && thread.start !== void 0 ? import_jsx_runtime.jsx(RemoveStart, {
				focusNext: () => {
					toggle.current?.focus();
				},
				press: thread.start.press,
				starts,
				children: "The Hub started this thread and remembers that. Removing the record leaves the thread alone."
			}) : null
		]
	});
}
function OpenedThread({ projectId, thread, replies, hasMore, onOpen }) {
	const answer = useThreadMessages(projectId, thread);
	const { data, problem, reload } = answer;
	const reply = useReply(replies.boxes, thread, answer);
	const waiting = waitingWords(thread.state, data);
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3 px-2.5 pt-1 pb-3.5 text-sm",
		children: [
			waiting === null ? null : import_jsx_runtime.jsx("p", {
				className: "rounded-lg bg-amber/8 px-3.5 py-2.5 text-ink ring-1 ring-amber/40",
				children: waiting
			}),
			data === null ? problem === null ? import_jsx_runtime.jsx(Loading, { children: "Reading the last messages" }) : null : data.state === "read" ? import_jsx_runtime.jsx(Messages, { messages: data.messages }) : import_jsx_runtime.jsx("p", {
				className: "text-sub",
				role: "status",
				children: unreadMessagesWords(data.state)
			}),
			problem === null ? null : import_jsx_runtime.jsxs("p", {
				className: "text-amber",
				role: "status",
				children: [
					"Your PC did not answer",
					data === null ? "" : ", so these are from an earlier read",
					".",
					" ",
					import_jsx_runtime.jsx("button", {
						className: QUIET_LINK,
						type: "button",
						onClick: () => {
							reload();
						},
						children: "Try again"
					})
				]
			}),
			import_jsx_runtime.jsx(Approvals, {
				answer: data,
				handle: reply,
				hasMore,
				projectId,
				rows: replies.rows,
				thread,
				onOpen,
				threadArea: replies.threadArea
			}),
			import_jsx_runtime.jsx(ReplyField, {
				answer: data,
				handle: reply,
				thread
			}),
			thread.link === null ? import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: "T3 Code gave no link for this thread that can be used here."
			}) : import_jsx_runtime.jsxs("a", {
				className: `inline-flex items-center gap-1.5 self-start text-compact text-sub ${QUIET_LINK}`,
				href: thread.link,
				rel: "noreferrer",
				target: "_blank",
				children: [
					thread.state === "working" ? "Open in T3 Code, also to stop it" : "Open in T3 Code",
					" ",
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						children: "↗"
					})
				]
			})
		]
	});
}
function Messages({ messages }) {
	if (messages.length === 0) return import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "This thread has no messages yet."
	});
	return import_jsx_runtime.jsx("ol", {
		"aria-label": "Last messages",
		className: "flex flex-col gap-3",
		children: messages.map(({ from, text }, index) => import_jsx_runtime.jsxs("li", {
			className: `max-w-[64ch] border-l-2 pl-3 ${from === "sent" ? "border-violet" : "border-edge-strong"}`,
			children: [import_jsx_runtime.jsx("p", {
				className: "text-2xs text-sub",
				children: AUTHORS[from]
			}), import_jsx_runtime.jsx("p", {
				className: "whitespace-pre-wrap wrap-anywhere text-ink",
				dir: "auto",
				children: text
			})]
		}, index))
	});
}
// client/hub/hub-screen.tsx
function HubScreen() {
	const { project: projectId, area: requestedArea, plan: selectedPlan, type, still, only } = useParameters();
	const isPhone = useIsPhone();
	const overview = useOverview();
	const projectSection = useProjectSnapshot(projectId);
	const projectLink = useHubLinkResolver(projectSection?.data, requestedArea, isPhone);
	const hubSection = useHub(projectId);
	const connection = useConnection();
	const now = useNow();
	useGeneral();
	const timeZone = shownZone();
	const trouble = isConnectionTrouble(connection);
	const listedName = overview?.data.projects.find(({ id }) => id === projectId)?.name ?? null;
	const placeName = hubSection?.data.name ?? projectSection?.data.name ?? listedName;
	const area = !isPhone && projectSection?.data.state === "available" && projectSection.data.projects?.length && (requestedArea === "" || requestedArea !== null && projectSection.data.projects.includes(requestedArea)) ? requestedArea : null;
	const versions = projectSection?.data.state === "available" ? projectSection.data.planVersions : null;
	const worktreeVersions = import_react.useMemo(() => versions?.filter((version) => version.source.kind === "worktree") ?? [], [versions]);
	if (PAGE.isPhoneListener) return import_jsx_runtime.jsx(HubLinks, {
		value: projectLink,
		children: import_jsx_runtime.jsx(PhoneHubScreen, {})
	});
	if (isPhone) return import_jsx_runtime.jsx(Screen, {
		place: placeName,
		title: "Hub",
		children: import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: projectLink("/plans", projectId === null ? {} : { project: projectId }),
				children: "Plans"
			}),
			icon: "document",
			title: "Open the Hub on your PC",
			children: "The Hub opens on the PC in a wider window."
		})
	});
	if (projectId === null) return import_jsx_runtime.jsx(ChooseProject, {});
	if (hubSection === null) {
		if (trouble) return import_jsx_runtime.jsx(Screen, {
			place: placeName,
			title: "Hub",
			children: import_jsx_runtime.jsx("div", {
				className: "mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2",
				children: import_jsx_runtime.jsx(ConnectionNotice, {
					connection,
					hasSnapshot: false
				})
			})
		});
		return import_jsx_runtime.jsx(Screen, {
			place: placeName,
			title: "Hub",
			children: import_jsx_runtime.jsx(Loading, { children: "Loading this project" })
		});
	}
	return import_jsx_runtime.jsx(HubLinks, {
		value: projectLink,
		children: import_jsx_runtime.jsx(Screen, {
			place: hubSection.data.name,
			title: "Hub",
			children: import_jsx_runtime.jsx(HubProject, {
				area: hubSection.data.status === "available" && hubSection.data.projects?.length ? area : null,
				connection,
				hub: hubSection.data,
				isArchive: only === "archived",
				now,
				selectedPlan,
				stale: hubSection.stale,
				stillOpen: still === "open",
				timeZone,
				type,
				worktreeVersions
			}, projectId)
		})
	});
}
function HubProject({ hub, type, ...rest }) {
	const threads = useHubThreads(hub.id);
	const activity = hub.status === "available" ? hub.activity : void 0;
	const { isArchive, stillOpen } = rest;
	const kept = useKept(hub.id, JSON.stringify([
		rest.area,
		type,
		stillOpen,
		isArchive
	]), isArchive, threads.list?.state === "read" ? threads.list : null, {
		activity: activity?.items ?? [],
		canRemove: activity !== void 0 && !activity.partial,
		plans: hub.status === "available" ? hub.plans : null
	});
	const starts = useHubStarts(hub.id, threads);
	const replies = useReplies(hub.id, threads);
	const awaitsKept = (type === null || type === "plan" || stillOpen || isArchive) && kept.items === null && !kept.isUnread;
	const awaitsThreads = type === "oneoff" && !stillOpen && !isArchive && threads.list === null && !threads.isStale;
	if (useFirstWait((awaitsKept || awaitsThreads) && !isConnectionTrouble(rest.connection))) return import_jsx_runtime.jsx(Loading, { children: "Loading this project" });
	return hub.status === "available" ? import_jsx_runtime.jsx(HubTimeline, {
		...rest,
		hub,
		kept,
		replies,
		starts,
		threads,
		type: shownType(type, threads.list, threads.isStale)
	}) : import_jsx_runtime.jsx(UnavailablePlans, {
		connection: rest.connection,
		hub,
		kept,
		now: rest.now,
		isArchive,
		replies,
		starts,
		threads,
		timeZone: rest.timeZone,
		type
	});
}
function UnavailablePlans({ hub, connection, now, timeZone, threads, starts, replies, kept, isArchive, type }) {
	useRowFocus();
	const { oneOffs } = keptWork(kept.items ?? [], []);
	const sides = ofView(oneOffs, oneOffRow, kept.archived, isArchive, kept.left);
	const work = threadWork(sides.here, [], threads.list, replies.rows);
	const attach = useAttach({
		projectId: hub.id,
		kept,
		plans: null,
		areas: null,
		recent: [],
		work,
		type: null,
		isNarrowed: isArchive,
		selectedPlan: null
	});
	const oneOffList = useListedOneOffs(isArchive ? sides.shown : withoutWorkOfThreads(sides.shown, threadWork(sides.shown, [], threads.list, replies.rows)), kept, attach);
	const { days, undated } = isArchive ? hubTimeline([], [], null, timeZone, now, [], [], new Map(), oneOffList.shown) : hubTimeline([], [], null, timeZone, now, replies.rows, ownStarts(starts.starts ?? [], threads.list), replies.marks, oneOffList.shown);
	const isEmpty = days.length === 0 && undated.length === 0;
	const archivedCount = kept.items === null ? null : oneOffs.filter((one) => kept.archived.has(oneOffRow(one))).length;
	const hidesPlans = [...kept.archived].some((row) => row.startsWith(planRow("")));
	const { openThread, toggleThread, showThread, sought, clearSought } = useOpenThread();
	return import_jsx_runtime.jsxs("div", {
		className: "mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2",
		children: [
			import_jsx_runtime.jsx("header", {
				className: "flex flex-wrap items-baseline gap-x-4 gap-y-1",
				children: import_jsx_runtime.jsx("h2", {
					className: "text-2xl font-semibold tracking-tight text-ink",
					children: hub.name
				})
			}),
			isConnectionTrouble(connection) ? import_jsx_runtime.jsx(ConnectionNotice, {
				connection,
				hasSnapshot: true
			}) : null,
			import_jsx_runtime.jsx(KeptUnread, { kept }),
			import_jsx_runtime.jsx(KeptStatus, { kept }),
			isArchive || hidesPlans || oneOffs.length > 0 ? import_jsx_runtime.jsx(ArchivedNarrow, {
				atLeast: hidesPlans,
				count: archivedCount,
				isOn: isArchive,
				projectId: hub.id,
				type
			}) : null,
			isArchive && hidesPlans ? import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: "Archived plans are listed here once the plans can be read again."
			}) : null,
			isArchive && isEmpty ? import_jsx_runtime.jsx(NothingArchived, {
				hidesPlans,
				kept
			}) : import_jsx_runtime.jsx(Rail, {
				days,
				hub,
				isBare: isArchive,
				left: kept.left,
				showsThreads: true,
				starts,
				threads,
				known: knownOf([], replies.rows),
				onThread: showThread,
				undated,
				rowOf: (entry) => kept.left.has(entry.key) ? import_jsx_runtime.jsx(LeftRow, {
					isSelected: false,
					kept,
					row: entry.key
				}, entry.key) : entry.kind === "start" ? import_jsx_runtime.jsx(StartRow, {
					byArea: false,
					handle: starts,
					list: threads.list,
					start: entry.start
				}, entry.key) : entry.kind === "oneoff" ? import_jsx_runtime.jsx(OneOffRow, {
					attach,
					byArea: false,
					kept,
					oneOff: entry.oneOff
				}, entry.key) : entry.kind !== "thread" ? null : import_jsx_runtime.jsx(ThreadRow, {
					byArea: false,
					hasMore: hasMoreThreads(threads),
					isOpen: openThread === entry.thread.key,
					projectId: hub.id,
					replies,
					starts,
					thread: entry.thread,
					sought: sought?.key === entry.thread.key ? sought.time : null,
					attach,
					kept,
					work: work.get(entry.thread.key),
					onOpen: showThread,
					onSought: clearSought,
					onToggle: () => {
						toggleThread(entry.thread.key);
					}
				}, entry.key)
			}),
			import_jsx_runtime.jsx(OlderOneOffs, {
				count: oneOffList.older,
				onShowAll: oneOffList.showAll
			}),
			import_jsx_runtime.jsxs(EmptyState, {
				icon: "warning",
				title: hub.reason === "missing-folder" ? "Folder missing" : "Plans unavailable",
				children: [unavailableHubMessage(hub.reason), hub.reason === "missing-folder" ? import_jsx_runtime.jsxs("code", {
					className: "mt-3 block font-mono text-sm wrap-anywhere text-ink",
					children: [
						"upshot dashboard move ",
						hub.id,
						" NEW_FOLDER"
					]
				}) : null]
			}),
			import_jsx_runtime.jsx(KeyLine, {
				hasBox: !isArchive && hasBoxOf(threads, starts),
				hasFilters: isArchive || hidesPlans || (archivedCount ?? 0) > 0
			})
		]
	});
}
var oneOffRow = ({ item }) => workRow(item.id);
function withoutWorkOfThreads(oneOffs, work) {
	const inThreads = new Set([...work.values()].flatMap((one) => one.oneOffs));
	return oneOffs.filter((one) => !inThreads.has(one));
}
function KeptUnread({ kept }) {
	return kept.isUnread ? import_jsx_runtime.jsxs("p", {
		className: "text-compact text-amber",
		role: "status",
		children: ["Your PC did not say what you kept or archived. ", import_jsx_runtime.jsx("button", {
			className: QUIET_LINK,
			type: "button",
			onClick: kept.reload,
			children: "Try again"
		})]
	}) : null;
}
var ONE_OFFS_AT_ONCE = 50;
function useListedOneOffs(listed, kept, attach) {
	const [showsAll, setShowsAll] = import_react.useState(false);
	const time = ({ item }) => Date.parse(item.startedAt ?? "1970-01-01");
	const newest = new Set([...listed].sort((a, b) => time(b) - time(a)).slice(0, ONE_OFFS_AT_ONCE));
	const shown = showsAll ? listed : listed.filter((one) => newest.has(one) || kept.lines.has(workRow(one.item.id)) || attach.found?.row === workRow(one.item.id));
	return {
		shown,
		older: listed.length - shown.length,
		showAll: () => {
			setShowsAll(true);
		}
	};
}
function OlderOneOffs({ count, onShowAll }) {
	return count === 0 ? null : import_jsx_runtime.jsxs("p", {
		className: "text-compact text-sub",
		children: [
			String(count),
			" older ",
			count === 1 ? "one-off is" : "one-offs are",
			" not listed here.",
			" ",
			import_jsx_runtime.jsx("button", {
				className: QUIET_LINK,
				type: "button",
				onClick: onShowAll,
				children: "Show all"
			})
		]
	});
}
function KeptStatus({ kept }) {
	return import_jsx_runtime.jsx("p", {
		className: "sr-only",
		role: "status",
		children: kept.said
	});
}
function useOpenThread() {
	const [openThread, setOpenThread] = import_react.useState(null);
	const [sought, setSought] = import_react.useState(null);
	return {
		openThread,
		sought,
		clearSought: import_react.useCallback(() => {
			setSought(null);
		}, []),
		toggleThread: (key) => {
			setSought(null);
			setOpenThread((open) => open === key ? null : key);
		},
		showThread: (key) => {
			setOpenThread(key);
			setSought({
				key,
				time: performance.now()
			});
		}
	};
}
function hasBoxOf(threads, starts) {
	return starts.starts !== null && threads.list?.state !== "unsupported";
}
function hasMoreThreads({ list }) {
	return list?.state === "read" && list.more > 0;
}
function knownOf(plans, threads) {
	return [...plans.map(({ name, title, firstSeenAt }) => ({
		kind: "plan",
		key: name,
		title,
		time: firstSeenAt
	})), ...threads.map(({ key, title, startedAt }) => ({
		kind: "thread",
		key,
		title,
		time: startedAt
	}))];
}
function Rail({ hub, area = null, days, undated = [], threads, starts, known, onThread, showsThreads, isBare = false, left, rowOf }) {
	const projectLink = useHubLink();
	const hasBox = area === null && hasBoxOf(threads, starts);
	return import_jsx_runtime.jsxs("div", {
		className: "relative ml-1.5 border-l border-edge pl-6",
		children: [
			hasBox && !isBare ? import_jsx_runtime.jsx(StartField, {
				handle: starts,
				hub,
				known,
				onThread
			}) : null,
			isBare || !area || !hasBoxOf(threads, starts) ? null : import_jsx_runtime.jsx("p", {
				className: "mb-4 px-2.5 text-compact text-sub",
				children: import_jsx_runtime.jsxs(Link, {
					className: QUIET_LINK,
					to: projectLink("/hub", {
						project: hub.id,
						area: null
					}),
					children: [
						"Open ",
						hub.name,
						"’s Hub to start a thread"
					]
				})
			}),
			isBare ? null : import_jsx_runtime.jsx(ThreadsSwitch, {
				handle: threads,
				isBelowBox: hasBox,
				showsThreads
			}),
			days.map((group) => import_jsx_runtime.jsxs("section", {
				"aria-label": group.label,
				className: "mb-6 last:mb-0",
				children: [import_jsx_runtime.jsxs("div", {
					className: "relative mb-1.5 flex items-center gap-3 px-2.5",
					children: [
						import_jsx_runtime.jsx("span", {
							"aria-hidden": "true",
							className: "absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim"
						}),
						import_jsx_runtime.jsx("h3", {
							className: "label text-ink",
							children: group.label
						}),
						import_jsx_runtime.jsx("span", {
							className: "min-h-4 text-xs text-dim",
							children: hubEntryWords(group.items.filter(({ key }) => !left.has(key)))
						})
					]
				}), import_jsx_runtime.jsx("ul", {
					className: "flex flex-col gap-0.5",
					children: group.items.map(rowOf)
				})]
			}, group.key)),
			undated.length > 0 ? import_jsx_runtime.jsxs("section", {
				"aria-label": "Start date unknown",
				className: "mb-2",
				children: [import_jsx_runtime.jsxs("div", {
					className: "relative mb-1.5 flex items-center gap-3 px-2.5",
					children: [
						import_jsx_runtime.jsx("span", {
							"aria-hidden": "true",
							className: "absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim"
						}),
						import_jsx_runtime.jsx("h3", {
							className: "label text-sub",
							children: "Start date unknown"
						}),
						import_jsx_runtime.jsx("span", {
							className: "min-h-4 text-xs text-dim",
							children: hubEntryWords(undated.filter(({ key }) => !left.has(key)))
						})
					]
				}), import_jsx_runtime.jsx("ul", {
					className: "flex flex-col gap-0.5",
					children: undated.map(rowOf)
				})]
			}) : null
		]
	});
}
var NO_RECENT = [];
function HubTimeline({ hub, area, stale, connection, now, timeZone, selectedPlan, stillOpen, isArchive, type, worktreeVersions, threads, starts, replies, kept }) {
	useRowFocus();
	const trouble = isConnectionTrouble(connection);
	const [color, setColor] = import_react.useState(() => readHubColor(localStorage));
	const areas = hub.areas ?? [];
	const byArea = color === "area" && areas.length > 0;
	const activity = hub.activity?.items;
	const projectLink = useHubLink();
	const allThreads = replies.rows;
	const allStarts = ownStarts(starts.starts ?? [], threads.list);
	const hasThreads = threads.list?.state === "read";
	const { openThread, toggleThread, showThread, sought, clearSought } = useOpenThread();
	const { items } = kept;
	const { list, isStale } = threads;
	const { oneOffs, rest } = import_react.useMemo(() => keptWork(items ?? [], activity ?? [], {
		origin: hub.origin,
		plans: hub.plans,
		slices: hub.slices,
		partial: hub.activity?.partial !== false || isArchive || stale !== null || trouble,
		list: isStale ? null : list
	}), [
		items,
		activity,
		hub,
		isArchive,
		stale,
		trouble,
		isStale,
		list
	]);
	const waits = kept.items === null && !kept.isUnread && !trouble;
	const { archived } = kept;
	const visibleOneOffs = import_react.useMemo(() => oneOffs.filter((one) => !archived.has(oneOffRow(one))), [oneOffs, archived]);
	const allRecent = waits ? NO_RECENT : rest;
	const placement = import_react.useMemo(() => hub.projects?.length ? placeHubRows(hub, oneOffs, allRecent, list, allThreads, new Map(worktreeVersions.map(({ plan, project }) => [plan, project])), archived) : null, [
		hub,
		oneOffs,
		allRecent,
		list,
		allThreads,
		worktreeVersions,
		archived
	]);
	const work = import_react.useMemo(() => threadWork(isArchive && placement === null ? oneOffs.filter((one) => archived.has(oneOffRow(one))) : visibleOneOffs, allRecent, list, allThreads), [
		isArchive,
		placement,
		oneOffs,
		archived,
		visibleOneOffs,
		allRecent,
		list,
		allThreads
	]);
	const isStill = stillOpen && !isArchive && hub.plans.some(({ project }) => area === null || (project ?? "") === area);
	const narrowed = isStill || isArchive;
	const placesRef = import_react.useRef(null);
	const attach = useAttach({
		projectId: hub.id,
		kept,
		plans: hub.plans,
		areas: byArea ? areas : null,
		recent: allRecent,
		work,
		type,
		isNarrowed: narrowed,
		selectedPlan,
		itemArea: area === null ? void 0 : (id) => placesRef.current?.get(workRow(id)) ?? ""
	});
	const places = useHeldPlaces(area, placement, kept, replies, hub.projects ?? [], work, attach.picking?.row ?? null, attach.confirming);
	import_react.useLayoutEffect(() => {
		placesRef.current = places;
	}, [places]);
	const { entryPlans, entryOneOffs, recent, threadRows } = import_react.useMemo(() => {
		const inEntry = (row) => area === null || (places?.get(row) ?? "") === area;
		return {
			entryPlans: hub.plans.filter(({ name }) => inEntry(planRow(name))),
			entryOneOffs: oneOffs.filter((one) => inEntry(oneOffRow(one))),
			recent: waits ? [] : rest.filter(({ id }) => inEntry(workRow(id))),
			threadRows: allThreads.filter(({ key }) => inEntry(threadRow(key)))
		};
	}, [
		area,
		places,
		hub.plans,
		oneOffs,
		waits,
		rest,
		allThreads
	]);
	const startRows = area ? [] : allStarts;
	const threadCount = threadRows.length + startRows.length;
	const planSides = ofView(entryPlans, ({ name }) => planRow(name), kept.archived, isArchive, kept.left);
	const oneOffSides = ofView(entryOneOffs, oneOffRow, kept.archived, isArchive, kept.left);
	const menuWork = type === null && !narrowed ? work : void 0;
	const apart = withoutThreadRows(recent, threads.list, allThreads);
	const apartOneOffs = withoutWorkOfThreads(oneOffSides.here, work);
	const oneOffList = useListedOneOffs(isArchive || type !== null ? oneOffSides.shown : withoutWorkOfThreads(oneOffSides.shown, threadWork(oneOffSides.shown, allRecent, threads.list, allThreads)), kept, attach);
	const olderOneOffs = isArchive ? oneOffList.older : isStill || type !== null && type !== "oneoff" ? 0 : oneOffList.older;
	const countsByPlan = new Map(entryPlans.map((plan) => [plan.name, countHubPlanSlices(plan, hub.slices)]));
	const active = isArchive ? entryPlans.filter(({ name }) => !kept.archived.has(planRow(name))) : planSides.here;
	const openPlans = stillOpenPlans(active, countsByPlan);
	const archivedCount = kept.items === null ? null : entryPlans.length - active.length + entryOneOffs.filter((one) => kept.archived.has(oneOffRow(one))).length;
	const unplacedCount = area && places !== null && items !== null && !isStale && (hasThreads || list?.state === "off") ? [
		...hub.plans.filter(({ name }) => !kept.archived.has(planRow(name))).map(({ name }) => planRow(name)),
		...withoutWorkOfThreads(visibleOneOffs, work).map(oneOffRow),
		...withoutThreadRows(allRecent, threads.list, allThreads).map(({ id }) => workRow(id)),
		...allThreads.map(({ key }) => threadRow(key))
	].filter((key) => places.get(key) === "").length + allStarts.length : null;
	const openStarts = startRows.filter(({ state }) => state !== "started");
	const markedRows = threadRows.filter(({ key }) => replies.marks.has(key));
	const { boxes } = replies;
	import_react.useLayoutEffect(() => () => {
		boxes.release();
	}, [
		boxes,
		area,
		isStill,
		isArchive,
		type
	]);
	const isListed = hub.plans.some(({ name }) => name === selectedPlan);
	usePlanPlace(hub.id, selectedPlan, kept.items === null ? null : isListed && kept.archived.has(planRow(selectedPlan ?? "")) !== isArchive, isArchive);
	const { days, undated } = isArchive ? hubTimeline(planSides.shown, [], null, timeZone, now, [], [], new Map(), oneOffList.shown) : hubTimeline(narrowed ? stillOpenPlans(planSides.shown, countsByPlan) : planSides.shown, narrowed ? [] : type === null ? apart : recent, narrowed ? null : type, timeZone, now, narrowed ? markedRows : threadRows, narrowed ? openStarts : startRows, replies.marks, narrowed ? [] : oneOffList.shown, kept.stays);
	const openShown = [...days.flatMap((day) => day.items), ...undated].some((entry) => entry.kind === "plan" && entry.plan.name === selectedPlan && !kept.left.has(entry.key));
	const reachByPlan = computeHubDependencyReach(hub.plans, hub.slices);
	const projectOpen = hubProjectOpenSummary([...countsByPlan.values()].map((counts) => ({ counts })));
	const planCount = entryPlans.length;
	const showsTypes = !narrowed && (area !== null || (activity?.length ?? 0) > 0 || oneOffs.length > 0 || threadCount > 0 || type !== null);
	const hasBox = area === null && !isArchive && hasBoxOf(threads, starts);
	const openSummary = projectOpen.open > 0 || projectOpen.atLeast ? `${projectOpen.atLeast ? "at least " : ""}${String(projectOpen.open)} ${projectOpen.open === 1 ? "slice" : "slices"} still open` : planCount > 0 ? "none still open" : null;
	const entryName = area === null ? null : areaName(area);
	const projectOf = (row) => {
		const name = area === null ? places?.get(row) : void 0;
		return name === "" ? void 0 : name;
	};
	const rowOf = (entry) => kept.left.has(entry.key) ? import_jsx_runtime.jsx(LeftRow, {
		isSelected: entry.kind === "plan" && entry.plan.name === selectedPlan,
		kept,
		row: entry.key
	}, entry.key) : entry.kind === "activity" ? import_jsx_runtime.jsx(ActivityRow$1, {
		attach,
		item: entry.item,
		kept,
		project: projectOf(entry.key),
		unplaced: area === ""
	}, entry.key) : entry.kind === "oneoff" ? import_jsx_runtime.jsx(OneOffRow, {
		attach,
		byArea,
		kept,
		oneOff: entry.oneOff,
		project: projectOf(entry.key),
		unplaced: area === ""
	}, entry.key) : entry.kind === "start" ? import_jsx_runtime.jsx(StartRow, {
		byArea,
		handle: starts,
		list: threads.list,
		start: entry.start
	}, entry.key) : entry.kind === "thread" ? import_jsx_runtime.jsx(ThreadRow, {
		byArea,
		hasMore: hasMoreThreads(threads),
		isOpen: openThread === entry.thread.key,
		projectId: hub.id,
		replies: area === null ? replies : {
			...replies,
			threadArea: (key) => places?.get(threadRow(key)) ?? ""
		},
		starts,
		sought: sought?.key === entry.thread.key ? sought.time : null,
		attach,
		kept,
		work: menuWork?.get(entry.thread.key),
		onOpen: showThread,
		onSought: clearSought,
		thread: entry.thread,
		project: projectOf(entry.key),
		unplaced: area === "",
		onToggle: () => {
			toggleThread(entry.thread.key);
		}
	}, entry.key) : import_jsx_runtime.jsx(PlanRow, {
		area: byArea ? areaOf(entry.plan, areas) : void 0,
		attach,
		counts: countsByPlan.get(entry.plan.name) ?? countHubPlanSlices(entry.plan, hub.slices),
		hub,
		plan: entry.plan,
		project: projectOf(entry.key),
		reach: reachByPlan.get(entry.plan.name),
		selected: selectedPlan === entry.plan.name,
		starts: hasBox ? starts : void 0,
		kept,
		anotherIsOpen: openShown && selectedPlan !== entry.plan.name,
		isPending: kept.items === null,
		worktrees: worktreeVersions.filter((version) => version.plan === entry.plan.name)
	}, entry.key);
	return import_jsx_runtime.jsxs("div", {
		className: "mx-auto flex w-full max-w-[45rem] flex-col gap-4 py-2",
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1",
				children: [area === null ? import_jsx_runtime.jsx("h2", {
					className: "text-2xl font-semibold tracking-tight text-ink",
					children: hub.name
				}) : import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-baseline gap-x-3 gap-y-1",
					children: [import_jsx_runtime.jsx("h2", {
						className: "text-2xl font-semibold tracking-tight text-ink",
						children: areaName(area)
					}), import_jsx_runtime.jsxs("span", {
						className: "text-compact text-sub",
						children: ["in ", import_jsx_runtime.jsx(Link, {
							className: QUIET_LINK,
							to: projectLink("/hub", {
								project: hub.id,
								area: null
							}),
							children: hub.name
						})]
					})]
				}), area === null ? import_jsx_runtime.jsxs("p", {
					className: "text-compact text-sub",
					children: [
						String(planCount),
						" ",
						planCount === 1 ? "plan" : "plans",
						openSummary === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", openSummary] }),
						" · ",
						import_jsx_runtime.jsxs("span", {
							className: "font-mono text-xs text-dim",
							children: [
								hub.branch,
								" @ ",
								hub.commit.slice(0, 7)
							]
						}),
						" · ",
						"as last fetched"
					]
				}) : openSummary === null ? null : import_jsx_runtime.jsx("p", {
					className: "text-compact text-sub",
					children: openSummary
				})]
			}),
			trouble ? import_jsx_runtime.jsx(ConnectionNotice, {
				connection,
				hasSnapshot: true
			}) : null,
			stale === null ? null : import_jsx_runtime.jsxs(Notice$1, {
				icon: "warning",
				level: 2,
				title: "Showing an earlier read",
				children: [
					"The latest Hub snapshot could not be read (",
					staleReason(stale.reason),
					"), so this view is from ",
					clockTime(Date.parse(stale.since), now),
					"."
				]
			}),
			hub.history === "available" ? null : import_jsx_runtime.jsx(Notice$1, {
				icon: "clock",
				level: 2,
				title: "Some start dates are unknown",
				children: historyMessage(hub.history)
			}),
			entryPlans.length === 0 ? isArchive || entryOneOffs.length > 0 ? import_jsx_runtime.jsx(ArchivedNarrow, {
				count: archivedCount,
				isOn: isArchive,
				projectId: hub.id,
				type
			}) : null : import_jsx_runtime.jsx(StillOpenChoice, {
				beside: import_jsx_runtime.jsx(ArchivedChoice, {
					count: archivedCount,
					isOn: isArchive,
					projectId: hub.id,
					type
				}),
				isArchive,
				note: isArchive ? import_jsx_runtime.jsx(ArchivedNote, { projectId: hub.id }) : null,
				aside: areas.length === 0 ? null : import_jsx_runtime.jsx(ColorByChoice, {
					color,
					onChoose: (next) => {
						setColor(next);
						writeHubColor(next, localStorage);
					}
				}),
				hiddenActivity: apart.length,
				hiddenOneOffs: apartOneOffs.length,
				hiddenThreads: threadCount - openStarts.length - markedRows.length,
				hiddenPlans: active.length - openPlans.length,
				isOn: isStill,
				...openPlanCount(openPlans, countsByPlan),
				projectId: hub.id,
				selectedPlan,
				type
			}),
			!showsTypes ? null : import_jsx_runtime.jsx(HubTypeFilter, {
				activityCount: waits ? null : recent.length,
				oneOffCount: kept.items === null ? null : oneOffSides.here.length,
				mergedCount: recent.length - apart.length + oneOffSides.here.length - apartOneOffs.length,
				byArea,
				planCount: active.length,
				projectId: hub.id,
				selectedPlan,
				threads: {
					rows: threadCount,
					isSure: !threads.isStale && (hasThreads || threads.list?.state === "off"),
					isOffered: hasThreads || threadCount > 0 || type === "thread"
				},
				type,
				compact: area !== null
			}),
			area !== "" ? null : import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: "Nothing says which project these belong to, so Upshot does not guess. Attach a one-off to a plan to place it."
			}),
			narrowed || hub.activity === void 0 || type === "plan" || type === "thread" ? null : import_jsx_runtime.jsx(HubActivityLimits, {
				activity: hub.activity,
				showRecent: type !== "oneoff"
			}),
			import_jsx_runtime.jsx(KeptUnread, { kept }),
			import_jsx_runtime.jsx(KeptStatus, { kept }),
			isArchive && days.length === 0 && undated.length === 0 ? null : import_jsx_runtime.jsx(Rail, {
				area,
				days,
				hub,
				isBare: isArchive,
				known: knownOf(hub.plans, allThreads),
				left: kept.left,
				onThread: showThread,
				rowOf,
				showsThreads: !narrowed && (type === null || type === "thread"),
				starts,
				threads,
				undated
			}),
			import_jsx_runtime.jsx(OlderOneOffs, {
				count: olderOneOffs,
				onShowAll: oneOffList.showAll
			}),
			isArchive ? days.length > 0 || undated.length > 0 ? null : import_jsx_runtime.jsx(NothingArchived, { kept }) : isStill && openPlans.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
				icon: "check",
				title: "Nothing still open",
				children: stillOpenPlans(entryPlans, countsByPlan).length > 0 ? "Every plan with a slice left to build is archived." : entryName === null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					"No plan on ",
					import_jsx_runtime.jsx("span", {
						className: "font-mono",
						children: hub.branch
					}),
					" has a slice left to build."
				] }) : `No plan in ${entryName} has a slice left to build.`
			}) : planCount === 0 && (type === "plan" || !waits && type === null && (area === null ? activity?.length ?? 0 : recent.length) === 0 && entryOneOffs.length === 0 && threadCount === 0) ? import_jsx_runtime.jsx(EmptyState, {
				icon: "document",
				title: entryName === null ? "This project has no plans" : `No plans in ${entryName}.`,
				children: entryName === null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					"No plans were found on ",
					import_jsx_runtime.jsx("span", {
						className: "font-mono",
						children: hub.branch
					}),
					" as last fetched."
				] }) : null
			}) : days.length > 0 || undated.length > 0 ? null : waits && type !== "thread" && type !== "plan" ? import_jsx_runtime.jsx(Loading, { children: "Reading what you kept" }) : type === "plan" ? import_jsx_runtime.jsx(EmptyState, {
				icon: "document",
				title: "Every plan is archived",
				children: "You can bring them back from what is archived."
			}) : type === "oneoff" && entryOneOffs.length > 0 ? import_jsx_runtime.jsx(EmptyState, {
				icon: "list",
				title: "Every one-off is archived",
				children: "You can bring them back from what is archived."
			}) : type === null && (archivedCount ?? 0) > 0 ? import_jsx_runtime.jsx(EmptyState, {
				icon: "list",
				title: "Everything here is archived",
				children: "You can bring it back from what is archived."
			}) : type === "oneoff" ? kept.items === null ? null : import_jsx_runtime.jsx(EmptyState, {
				icon: "list",
				title: "No one-offs yet",
				children: "Keep something from recent activity to make one."
			}) : type === "thread" ? hasThreads ? import_jsx_runtime.jsx(EmptyState, {
				icon: "message",
				title: "No threads yet",
				children: entryName === null ? "T3 Code has no thread in this project." : `No threads in ${entryName}.`
			}) : threads.list === null ? import_jsx_runtime.jsx(Loading, { children: "Reading the threads" }) : null : import_jsx_runtime.jsx(EmptyState, {
				icon: "list",
				title: "No recent activity",
				children: entryName === null ? "No record that Upshot still holds is without a plan of this commit." : `No recent activity in ${entryName}.`
			}),
			unplacedCount === null || unplacedCount === 0 || isArchive ? null : import_jsx_runtime.jsxs("p", {
				className: "border-t border-edge pt-3 text-compact text-sub",
				children: [
					unplacedCount,
					" other ",
					unplacedCount === 1 ? "thing" : "things",
					" in ",
					hub.name,
					" ",
					unplacedCount === 1 ? "belongs" : "belong",
					" to no project.",
					" ",
					import_jsx_runtime.jsx(Link, {
						className: QUIET_LINK,
						to: projectLink("/hub", {
							project: hub.id,
							area: ""
						}),
						children: "Show them"
					})
				]
			}),
			import_jsx_runtime.jsx(KeyLine, {
				hasBox,
				hasFilters: showsTypes || planCount > 0 || isArchive
			})
		]
	});
}
function PlanRow({ hub, attach, area, plan, project, counts, reach, selected, anotherIsOpen, isPending, worktrees, starts, kept }) {
	const projectLink = useHubLink();
	const projectId = hub.id;
	const toggle = usePlanToggle(projectId, plan.name, selected, anotherIsOpen);
	const rowRef = import_react.useRef(null);
	const wasSelected = import_react.useRef(selected);
	import_react.useEffect(() => {
		const closedHere = wasSelected.current && !selected && rowRef.current?.contains(document.activeElement) === true;
		wasSelected.current = selected;
		if (selected || closedHere) rowRef.current?.scrollIntoView({ block: "nearest" });
	}, [selected]);
	useShowAgain(rowRef, selected, isPending);
	const openText = hubOpenWords(counts);
	const isReplaced = counts.isReplaced;
	const stateLabel = plan.state ?? "state unknown";
	const row = planRow(plan.name);
	const what = { plan: plan.name };
	const isArchived = kept.archived.has(row);
	return import_jsx_runtime.jsxs("li", {
		className: `relative rounded-xl transition-colors ${selected ? "bg-sky/10 ring-1 ring-sky/40" : "hover:bg-hover"}`,
		"data-hub-row": row,
		"data-plan": plan.name,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center",
				children: import_jsx_runtime.jsx("i", { className: `block size-2.25 rounded-[2.5px] ring-[3px] ring-bg ${area === void 0 ? isReplaced ? "border-[1.5px] border-dim bg-bg" : "bg-sky" : `${area.color ?? "text-dim"} ${isReplaced ? "border-[1.5px] border-current bg-bg" : "bg-current"}`}` })
			}),
			import_jsx_runtime.jsxs("div", {
				ref: rowRef,
				className: "flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 py-2 pr-10.5 pl-2.5",
				children: [
					import_jsx_runtime.jsx("span", {
						className: `inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium ${area === void 0 ? "text-sky" : "text-sub"}`,
						children: "Plan"
					}),
					import_jsx_runtime.jsx(Link, {
						...toggle,
						"aria-current": selected ? "true" : void 0,
						"data-hub-stop": true,
						className: `min-w-0 text-sm underline-offset-2 hover:underline ${isReplaced ? "font-normal text-sub" : "font-medium text-ink"}`,
						children: plan.title
					}),
					import_jsx_runtime.jsx("span", {
						className: `inline-flex shrink-0 items-center rounded-full border px-2 py-px text-2xs leading-4 ${stateTone(plan.state)}`,
						children: stateLabel
					}),
					isArchived ? import_jsx_runtime.jsx(ArchivedChip, {}) : null,
					import_jsx_runtime.jsxs("span", {
						className: "ml-auto flex flex-wrap items-baseline gap-x-2 text-xs text-sub",
						children: [
							counts.total > 0 || counts.unreadable > 0 ? import_jsx_runtime.jsxs("span", { children: [
								String(counts.merged),
								" merged",
								openText === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("span", {
									className: counts.isContradictory ? "text-amber" : void 0,
									children: openText
								})] })
							] }) : import_jsx_runtime.jsx("span", { children: "No slices" }),
							area === void 0 ? null : import_jsx_runtime.jsx(AreaName, { area }),
							project === void 0 || project === area?.name ? null : import_jsx_runtime.jsx("span", { children: project }),
							isArchived ? import_jsx_runtime.jsx(BringBack, {
								kept,
								title: plan.title,
								what
							}) : null
						]
					}),
					import_jsx_runtime.jsx(ReplacementMarks, {
						hub,
						plan
					}),
					import_jsx_runtime.jsxs("div", {
						className: "flex basis-full flex-wrap items-baseline gap-x-4 gap-y-1.5",
						children: [
							reach === void 0 ? null : import_jsx_runtime.jsx(PlanReach, {
								projectId,
								reach
							}),
							import_jsx_runtime.jsx(PlanAffects, { affects: plan.affects }),
							import_jsx_runtime.jsx(AttachedList, {
								attach,
								plan: plan.name
							})
						]
					}),
					worktrees.length > 0 ? import_jsx_runtime.jsx("span", {
						className: "flex flex-wrap items-center gap-1.5 basis-full pl-0 text-xs text-dim",
						children: worktrees.map((version) => import_jsx_runtime.jsx(Link, {
							className: "inline-flex items-center gap-1 rounded-md border border-edge px-1.5 py-0.5 font-mono text-2xs text-sub hover:border-edge-strong hover:text-ink",
							to: projectLink("/plan", {
								project: projectId,
								plan: plan.name,
								worktree: version.source.kind === "worktree" ? version.source.id : null
							}),
							children: version.source.kind === "worktree" ? version.source.branch ?? "another worktree" : "worktree"
						}, version.source.kind === "worktree" ? version.source.id : version.plan))
					}) : null,
					import_jsx_runtime.jsx(ResultLine, {
						kept,
						row
					})
				]
			}),
			isArchived ? null : import_jsx_runtime.jsx(RowMenu, {
				choices: [archiveChoice(kept, what, plan.title)],
				name: plan.title
			}),
			selected ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(PlanAncestry, {
				hub,
				plan
			}), import_jsx_runtime.jsx(PlanWaves, {
				hub,
				plan,
				starts
			})] }) : null
		]
	});
}
function isConnectionTrouble(connection) {
	return connection === "unreachable" || connection === "updated";
}
function ConnectionNotice({ connection, hasSnapshot }) {
	if (connection === "updated") return import_jsx_runtime.jsx(Notice$1, {
		icon: "retry",
		level: 2,
		title: "Upshot was updated",
		children: "Reload this page to open the Hub on the current version."
	});
	return import_jsx_runtime.jsx(Notice$1, {
		icon: "offline",
		level: 2,
		title: hasSnapshot ? "Can't reach Upshot" : "Can't reach the PC",
		children: hasSnapshot ? "Showing the last Hub snapshot received by this session while reconnecting." : "The Hub cannot load while the server is unreachable. It will load automatically when the connection returns."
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
function placeOf({ projectId, plan, sliceRef }, projects) {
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
function commentLink({ id, target }, to = linkTo) {
	if (target.kind !== "paragraph") return linkTo("/plans");
	const { projectId, plan, source } = target;
	return to("/plan", {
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
function useFocusKept$1(target, shown) {
	const last = import_react.useRef(shown);
	import_react.useEffect(() => {
		if (last.current === shown) return;
		last.current = shown;
		if (document.activeElement === document.body) target.current?.focus();
	}, [shown, target]);
}
// client/needs-you/confirm.tsx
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
	const { id, revision, version, sent } = draft;
	await sendWords(post, {
		kind: "question",
		questionId,
		revision
	}, {
		id,
		version,
		body: bodyOf(draft),
		sent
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
	return questions.toSorted((a, b) => rank(a) - rank(b) || Date.parse(a.askedAt) - Date.parse(b.askedAt));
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
	const linkTo = useProjectLink();
	const now = useNow();
	const ofQuestion = (question) => {
		const { id, provider, previous, text, answerIn } = question;
		const agent = agentName(provider);
		const isIdle = agentPresence(question, projects.find((project) => project.id === question.projectId)) === "idle";
		const age = now - Date.parse(question.askedAt);
		const common = {
			key: id,
			to: linkOf(question),
			text,
			time: age < 6e4 ? "now" : shortDuration(age),
			where: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(ProviderMark, { provider }), import_jsx_runtime.jsx(Where, { place: placeOf(question, projects) })] })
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
		const { project } = placeOf({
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
			children: needs.map(({ key, to, kind, where, text, time, isUrgent, foot }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(NeedRow, {
				to,
				kind,
				where,
				text,
				time,
				isUrgent,
				foot,
				selected: key === selected
			}) }, key))
		})
	}, title));
}
function NeedRow({ to, kind, where, text, time, isUrgent, foot, selected }) {
	return import_jsx_runtime.jsxs(Link, {
		preventScrollReset: true,
		"aria-current": selected ? "true" : void 0,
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
						className: "line-clamp-3 font-semibold wrap-anywhere",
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
	});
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
	const linkTo = useProjectLink();
	const now = useNow();
	return import_jsx_runtime.jsx("ul", {
		className: "divide-y divide-edge overflow-hidden phone:rounded-2xl phone:border phone:border-edge phone:bg-surface",
		children: listed.map(({ reply, question }) => {
			const { target, state } = reply;
			const { title } = replyText(reply);
			const isStuck = hasNoResult(reply, now);
			const about = target.kind === "paragraph" ? `On: ${target.excerpt}` : `You: ${title}`;
			const place = question !== null ? placeOf(question, projects) : target.kind === "paragraph" ? placeOf({
				...target,
				sliceRef: null
			}, projects) : null;
			return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs(Link, {
				preventScrollReset: question !== null,
				"aria-current": question?.id === selected ? "true" : void 0,
				className: ROW,
				to: question === null ? commentLink(reply, linkTo) : linkOf(question),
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
	useFocusKept$1(outcome, `${show} ${reply?.state ?? ""}`);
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
	"in progress": ["unknown", "In progress"],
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
		const time = shortDuration(now - Date.parse(question.askedAt));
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
function SliceCard$1(props) {
	const linkTo = useProjectLink();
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
	const linkTo = useProjectLink();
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
	const linkTo = useProjectLink();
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
									children: ["Needs you ", import_jsx_runtime.jsx(Count$1, { children: needs.count })]
								}),
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/replies",
									to: linkTo("/replies", { project }),
									children: ["Replied ", import_jsx_runtime.jsx(Count$1, { children: replied.length })]
								}),
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/question",
									to: linkTo("/question", { project }),
									children: ["All ", import_jsx_runtime.jsx(Count$1, { children: waiting + replied.length })]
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
					path === "/needs-you" && waiting === 0 ? import_jsx_runtime.jsx(Nothing, { children: "No agent waits for you, and you have read every proposed plan." }) : null,
					path !== "/needs-you" && replied.length > 0 ? import_jsx_runtime.jsx(RowGroup, {
						title: "Replied",
						children: import_jsx_runtime.jsx(ReplyRows, {
							linkOf,
							listed: replied,
							projects,
							selected
						})
					}) : null,
					path === "/replies" && replied.length === 0 ? import_jsx_runtime.jsx(Nothing, { children: "What you answer or comment is listed here, with what became of it." }) : null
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
			}) : import_jsx_runtime.jsx(Detail$1, {
				inbox,
				projects,
				question
			}, question.id)]
		})
	});
}
function Nothing({ children }) {
	return import_jsx_runtime.jsx("p", {
		className: "border-t border-edge p-3.5 text-sub",
		children
	});
}
function Count$1({ children }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-xs text-dim",
		children
	});
}
function Detail$1({ question, inbox, projects }) {
	const formId = import_react.useId();
	const answer = useAnswer(question, inbox.replies);
	const place = placeOf(question, projects);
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
	const place = placeOf(question, projects);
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
			children: [import_jsx_runtime.jsx(SliceCard$1, {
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
// client/needs-you/actions.tsx
function SharedActions({ project }) {
	const workspace = useReceiverWorkspace();
	const connected = useIsConnected();
	const projects = useProjects();
	const now = workspace?.now ?? 0;
	const rows = workspace?.actions?.filter((row) => project === null || row.project === project) ?? [];
	const gap = workspace?.actionGaps?.some((id) => project === null || id === project);
	if (!rows.length && !gap) return null;
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-2.5 wrap-anywhere",
		"aria-label": "Shared action requests",
		children: [gap ? import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "Some action requests could not be confirmed."
		}) : null, rows.map((row) => {
			const fresh = connected && row.confirmedUntil > now;
			const blocked = connected && isCurrentMemberBlocker(row, now);
			const name = projects.find((project) => project.id === row.project)?.name;
			return import_jsx_runtime.jsxs("article", {
				className: "rounded-xl border border-edge bg-surface p-3.5",
				children: [
					import_jsx_runtime.jsx("p", {
						className: blocked ? "text-amber" : "text-sub",
						children: actionLabel(row.state, blocked, fresh)
					}),
					import_jsx_runtime.jsx("h2", {
						className: "font-semibold",
						children: row.text
					}),
					import_jsx_runtime.jsx("p", { children: row.request.reason }),
					import_jsx_runtime.jsxs("dl", {
						className: "mt-2 grid grid-cols-[auto_1fr] gap-x-2",
						children: [
							name === void 0 ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("dt", { children: "Project" }), import_jsx_runtime.jsx("dd", { children: import_jsx_runtime.jsx("bdi", { children: name }) })] }),
							import_jsx_runtime.jsx("dt", { children: "Who" }),
							import_jsx_runtime.jsx("dd", { children: row.request.actor === "member" ? "You" : row.request.actor === "reviewer" ? "Reviewer" : "Another participant" }),
							import_jsx_runtime.jsx("dt", { children: "Action" }),
							import_jsx_runtime.jsx("dd", { children: row.request.kind === "test" ? "Hands-on test" : row.request.kind === "approval" ? "Approval" : "Decision" }),
							import_jsx_runtime.jsx("dt", { children: "Unlocks" }),
							import_jsx_runtime.jsx("dd", { children: row.request.unlocks }),
							row.request.slices.length > 0 ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("dt", { children: "Slices" }), import_jsx_runtime.jsx("dd", { children: import_jsx_runtime.jsx("bdi", { children: row.request.slices.join(", ") }) })] }) : null,
							import_jsx_runtime.jsx("dt", { children: "Revision" }),
							import_jsx_runtime.jsx("dd", { children: import_jsx_runtime.jsx("bdi", { children: row.request.revision }) }),
							import_jsx_runtime.jsx("dt", { children: "Asked" }),
							import_jsx_runtime.jsx("dd", { children: clockTime(row.askedAt, now) }),
							row.state === "open" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("dt", { children: "Respond in" }), import_jsx_runtime.jsxs("dd", { children: [
								row.replyIn === "chat" ? "Original chat" : "Dashboard inbox",
								" on ",
								import_jsx_runtime.jsx("bdi", { children: row.source })
							] })] }) : null,
							row.state === "open" ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("dt", { children: "Source" }), import_jsx_runtime.jsx("dd", { children: import_jsx_runtime.jsx("bdi", { children: row.source }) })] })
						]
					})
				]
			}, `${row.project}/${row.id}`);
		})]
	});
}
// client/needs-you/shared.tsx
function SharedNeedsYou() {
	const now = useNow();
	const { project } = useParameters();
	const selection = useReceiverQuestions(project);
	const { actions, coverage } = selection;
	const reports = actions.length > 0 ? selection.reports.filter(({ snapshot }) => snapshot.questions.length > 0) : selection.reports;
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3",
		children: [
			import_jsx_runtime.jsx(SharedActions, { project }),
			import_jsx_runtime.jsx(QuestionCoverage, {
				selection,
				className: "rounded-xl border border-edge bg-surface p-3.5"
			}),
			reports.length === 0 && actions.length === 0 && coverage !== "incomplete" ? import_jsx_runtime.jsx(EmptyState, {
				icon: "inbox",
				title: "No shared question reports",
				children: coverage === "off" ? "Question sharing is off for this selection." : "No permitted, unexpired question report is available."
			}) : null,
			reports.map(({ snapshot: row, name }) => import_jsx_runtime.jsxs("div", {
				className: "overflow-hidden rounded-xl border border-edge bg-surface",
				children: [import_jsx_runtime.jsx("div", {
					className: "px-3.5 pt-2.5 pb-2",
					children: import_jsx_runtime.jsx(SnapshotReadAt, { row })
				}), import_jsx_runtime.jsx(RowGroup, {
					title: name,
					children: row.questions.length === 0 ? import_jsx_runtime.jsx("p", {
						className: "px-3.5 pb-3 text-sub",
						children: "No open questions in this snapshot."
					}) : import_jsx_runtime.jsx("ul", {
						className: "divide-y divide-edge",
						children: row.questions.map((question) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(NeedRow, {
							to: linkTo("/question", {
								project: row.project,
								question: question.id
							}),
							kind: "question",
							selected: false,
							where: question.askedAt === void 0 ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: ["Asked ", clockTime(question.askedAt, now)] }),
							text: question.text,
							time: null,
							isUrgent: false,
							foot: questionStatus(question, now)
						}) }, question.id))
					})
				})]
			}, questionSourceKey(row))),
			import_jsx_runtime.jsx(OpenOnPC, {})
		]
	});
}
function SharedQuestion() {
	const { project, of, question: id } = useParameters();
	const now = useNow();
	const activityNow = useActivityNow();
	const { reports, actions } = useReceiverQuestions(project ?? of);
	const action = actions.find((row) => row.id === id && row.project === (project ?? of) && row.replyIn === "dashboard");
	const fresh = !!action && action.confirmedUntil > activityNow;
	if (action) return import_jsx_runtime.jsx(Screen, {
		title: "Question",
		children: import_jsx_runtime.jsxs("article", {
			className: "flex max-w-176 flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 wrap-anywhere",
			children: [
				import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: [fresh || action.state === "open" ? null : "Last known · ", actionLabel(action.state, isCurrentMemberBlocker(action, activityNow), fresh)]
				}),
				import_jsx_runtime.jsx("h2", {
					className: "font-semibold",
					children: action.text
				}),
				import_jsx_runtime.jsx("p", { children: action.request.reason }),
				import_jsx_runtime.jsx("p", { children: action.request.unlocks }),
				import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: [
						"Asked ",
						clockTime(action.askedAt, now),
						" · Revision ",
						import_jsx_runtime.jsx("bdi", { children: action.request.revision })
					]
				}),
				action.state === "open" && fresh ? import_jsx_runtime.jsxs("p", { children: [
					"Open the Dashboard inbox on ",
					import_jsx_runtime.jsx("bdi", { children: action.source }),
					" to check and reply."
				] }) : import_jsx_runtime.jsxs("p", { children: ["Reported by ", import_jsx_runtime.jsx("bdi", { children: action.source })] }),
				import_jsx_runtime.jsx(OpenOnPC, { owner: action.project })
			]
		})
	});
	const report = reports.find(({ snapshot }) => snapshot.questions.some((row) => row.id === id));
	const question = report?.snapshot.questions.find((row) => row.id === id);
	return import_jsx_runtime.jsx(Screen, {
		title: "Question",
		place: report?.name ?? null,
		children: report === void 0 || question === void 0 ? import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(OpenOnPC, {}),
			icon: "inbox",
			title: "Question unavailable",
			children: "No permitted, unexpired report matches this question."
		}) : import_jsx_runtime.jsxs("article", {
			className: "flex max-w-176 flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 wrap-anywhere",
			children: [
				import_jsx_runtime.jsx("h2", {
					className: "font-semibold",
					children: question.text
				}),
				import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: [questionStatus(question, now), question.askedAt === void 0 ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Asked ", clockTime(question.askedAt, now)] })]
				}),
				question.detail === void 0 ? null : import_jsx_runtime.jsx("p", {
					className: "whitespace-pre-line",
					children: question.detail
				}),
				question.plan === void 0 ? null : import_jsx_runtime.jsxs("p", {
					className: "font-mono text-sub",
					children: [question.plan, question.slice === void 0 ? null : "/" + question.slice]
				}),
				import_jsx_runtime.jsx(SnapshotReadAt, { row: report.snapshot }),
				import_jsx_runtime.jsx(OpenOnPC, { owner: report.snapshot.project })
			]
		})
	});
}
function questionStatus(question, now) {
	return "Open at last report" + (question.deadline === null ? "" : " · Due " + clockTime(question.deadline, now));
}
// client/needs-you/index.tsx
function NeedsYouScreen() {
	if (PAGE.isReceiver) return import_jsx_runtime.jsx(Screen, {
		title: "Needs you",
		children: import_jsx_runtime.jsx(SharedNeedsYou, {})
	});
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/needs-you",
		phone: NeedsYouOnPhone,
		title: "Needs you"
	});
}
function QuestionScreen() {
	if (PAGE.isReceiver) return import_jsx_runtime.jsx(SharedQuestion, {});
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/question",
		phone: QuestionOnPhone,
		title: "Question"
	});
}
function RepliesScreen() {
	if (PAGE.isReceiver) return import_jsx_runtime.jsx(Screen, {
		title: "Your replies",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "inbox",
			title: "Replies are available on the source PC",
			action: import_jsx_runtime.jsx(OpenOnPC, {}),
			children: "Sent replies and comments stay with the original project."
		})
	});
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
	const area = useProjectArea();
	useTidyDrafts(inbox);
	if (inbox === null) return import_jsx_runtime.jsx(Screen, {
		title,
		children: import_jsx_runtime.jsx(NoInbox, {})
	});
	if (isPhone) return import_jsx_runtime.jsx(Phone, {
		inbox,
		projects
	});
	const repository = projects.find(({ id }) => id === project);
	if (repository?.state !== "available" || area === null) return import_jsx_runtime.jsx(Desk, {
		inbox,
		path,
		projects
	}, project);
	return import_jsx_runtime.jsx(Desk, {
		inbox: narrowInbox(inbox, repository, area),
		path,
		projects: [narrowProject(repository, area)]
	}, JSON.stringify([project, area]));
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
		import_jsx_runtime.jsx(HowToTurnOn, {})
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
		state === "stopped" ? import_jsx_runtime.jsx(HowToTurnOn, { again: true }) : null,
		state === "on" && triedAt !== null ? `Last tried ${longDuration(now - Date.parse(triedAt))} ago. Upshot tries again by itself.` : null
	] });
}
function HowToTurnOn({ again = false }) {
	const isDemo = useIsDemo();
	const goal = again ? "turn it on again" : "turn it on";
	if (PAGE.isPhoneListener) return `Only your PC can ${goal}.`;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		isDemo ? "The demo checks no provider. On your own dashboard, you" : "You",
		" can ",
		goal,
		" in",
		" ",
		import_jsx_runtime.jsx(Link, {
			className: "font-semibold text-mint underline underline-offset-2",
			to: linkTo("/settings", { section: "providers" }),
			children: "Settings"
		}),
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
		children: PAGE.isReceiver ? import_jsx_runtime.jsx(SharedCapacity, {}) : quota === null ? import_jsx_runtime.jsx(NoReadings, { title: "Quota has not arrived yet" }) : import_jsx_runtime.jsx(Providers, {
			pools: quota.data.pools,
			providers: quotaByProvider(quota.data)
		})
	});
}
function SharedCapacity() {
	const workspace = useReceiverWorkspace();
	const now = useNow();
	const snapshots = workspace?.snapshots.filter((row) => row.kind === "quota") ?? [];
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3.5",
		children: [snapshots.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
			icon: "gauge",
			title: "No shared quota readings",
			children: workspace?.availability.quota === "off" ? "Sharing is off for this viewer." : "No permitted, unexpired quota reading is available."
		}) : import_jsx_runtime.jsx(CapacityGrid, { children: snapshots.map((row) => import_jsx_runtime.jsxs(QuotaCard, {
			provider: row.reading.provider,
			children: [import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-[1fr_2fr_auto] items-center gap-2",
				children: [
					import_jsx_runtime.jsx("h3", {
						className: "font-semibold wrap-anywhere",
						children: row.window
					}),
					import_jsx_runtime.jsx(Meter, {
						className: "w-full",
						isStale: row.refresh === "unknown",
						label: providerName(row.reading.provider) + " " + row.window,
						left: row.reading.remainingPercent
					}),
					import_jsx_runtime.jsxs("span", {
						className: "font-mono font-semibold",
						children: [
							row.reading.remainingPercent,
							"% ",
							import_jsx_runtime.jsx("small", {
								className: "font-sans text-sub",
								children: "left"
							})
						]
					})
				]
			}), import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx(SnapshotReadAt, { row }), import_jsx_runtime.jsxs("p", {
				className: "text-compact text-sub",
				children: [
					row.reading.resetAt === null ? "Reset unknown" : `Resets ${clockTime(row.reading.resetAt, now)}`,
					" · ",
					"Reading expires ",
					clockTime(row.expiresAt, now)
				]
			})] })]
		}, snapshotViewKey(row))) }), import_jsx_runtime.jsx(OpenOnPC, {})]
	});
}
function CapacityGrid({ children }) {
	return import_jsx_runtime.jsx("div", {
		className: "grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-2.5",
		children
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
			import_jsx_runtime.jsx(CapacityGrid, { children: providers.map((one) => import_jsx_runtime.jsx(ProviderCard, { quota: one }, one.provider)) }),
			import_jsx_runtime.jsx(Source, {})
		]
	});
}
var names = new Intl.ListFormat("en");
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
			children: [names.format(empty.map(nameOf)), " can't run tasks."]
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
	return import_jsx_runtime.jsxs(QuotaCard, {
		provider,
		age: readAt === null ? null : capitalized(readAge(readAt, now)),
		children: [pools.map((pool) => import_jsx_runtime.jsx(Pool, { pool }, pool.id)), reader === null ? null : import_jsx_runtime.jsx("div", {
			className: "text-compact text-sub empty:hidden",
			children: import_jsx_runtime.jsx(ReaderNote, {
				hasPools: pools.length > 0,
				reader
			})
		})]
	});
}
function QuotaCard({ provider, age = null, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-3.5 rounded-2xl border border-edge bg-surface p-3.5",
		children: [import_jsx_runtime.jsxs("header", {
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
				age === null ? null : import_jsx_runtime.jsx("span", {
					className: "ml-auto text-xs text-dim",
					children: age
				})
			]
		}), children]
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
// client/timeline/moving.tsx
var Moving = class {
	#origin;
	#listeners = new Set();
	#moment;
	constructor(moment) {
		this.#moment = moment;
		this.#origin = Math.floor(moment.now / DAY) * DAY;
	}
	get = () => this.#moment;
	subscribe = (listener) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};
	set(moment) {
		this.#moment = moment;
		for (const listener of this.#listeners) listener();
	}
	minute(time) {
		return (time - this.#origin) / MINUTE;
	}
};
var MovingContext = import_react.createContext(null);
function useMovingStore() {
	const moving = import_react.use(MovingContext);
	if (moving === null) throw new Error("This part of the Timeline is outside its window.");
	return moving;
}
function MovingWindow({ choice, starts, className = "", ref, children, confirmedThrough }) {
	const now = useNow();
	const at = Math.min(useDataTime(), confirmedThrough ?? 1e400);
	const paused = !useIsConnected() || confirmedThrough !== void 0;
	const moment = import_react.useMemo(() => ({
		window: windowOf(choice, now, starts),
		now,
		at,
		paused
	}), [
		choice,
		starts,
		now,
		at,
		paused
	]);
	const [moving] = import_react.useState(() => new Moving(moment));
	import_react.useLayoutEffect(() => {
		moving.set(moment);
	}, [moving, moment]);
	const { from, to } = moment.window;
	const style = {
		"--from": moving.minute(from),
		"--span": (to - from) / MINUTE,
		"--now": moving.minute(now),
		"--data": moving.minute(at)
	};
	return import_jsx_runtime.jsx(MovingContext, {
		value: moving,
		children: import_jsx_runtime.jsx("div", {
			ref,
			className: `tl ${className}`,
			"data-paused": paused,
			style,
			children
		})
	});
}
function useMoment() {
	const moving = useMovingStore();
	return import_react.useSyncExternalStore(moving.subscribe, moving.get);
}
function useMomentNow() {
	const moving = useMovingStore();
	return import_react.useCallback(() => ({
		...moving.get(),
		minute: (time) => moving.minute(time)
	}), [moving]);
}
function useMoving(select) {
	const moving = useMovingStore();
	return import_react.useSyncExternalStore(moving.subscribe, () => select(moving.get()));
}
function usePlace() {
	const moving = useMovingStore();
	return {
		span: ({ from, to }) => ({
			"--a": moving.minute(from),
			...to === 1e400 ? {} : { "--b": moving.minute(to) }
		}),
		point: (time) => ({ "--a": moving.minute(time) })
	};
}
// client/timeline/selection.ts
var ITEM = /^(?:(?:plan|task|milestone):.+|sessions)$/;
function isSelection(text) {
	return ITEM.test(text) || /^slice:.+$/.test(text);
}
function nameIn(selection, kind) {
	return selection?.startsWith(`${kind}:`) === true ? selection.slice(kind.length + 1) : null;
}
function selectionIn(search) {
	const slice = search.get("slice");
	if (slice !== null && slice !== "") return `slice:${slice}`;
	const item = search.get("item");
	return item !== null && ITEM.test(item) && isSelection(item) ? item : null;
}
function withSelection(search, selection, of = null) {
	const next = new URLSearchParams(search);
	for (const name of [
		"slice",
		"item",
		"of"
	]) next.delete(name);
	const slice = nameIn(selection, "slice");
	if (slice !== null) next.set("slice", slice);
	else if (selection !== null) next.set("item", selection);
	if (selection !== null && of !== null) next.set("of", of);
	return next;
}
function useSelection() {
	const [search] = useSearchParams();
	const location = useLocation();
	const navigate = useNavigate();
	const selected = selectionIn(search);
	return [selected, (selection, of = null) => {
		navigate({ search: withSelection(search, selection, of).toString() }, {
			replace: selected !== null,
			preventScrollReset: true,
			state: selected === null || wasSelectedHere(location.state) ? SELECTED_HERE : null
		});
	}];
}
var SELECTED_HERE = { selectedHere: true };
function useLeaveSelection() {
	const location = useLocation();
	const navigate = useNavigate();
	const isLeaving = import_react.useRef(false);
	import_react.useEffect(() => {
		isLeaving.current = false;
	}, [location.key]);
	return () => {
		if (isLeaving.current) return;
		isLeaving.current = true;
		if (wasSelectedHere(location.state)) navigate(-1);
		else navigate({ search: withSelection(new URLSearchParams(location.search), null).toString() }, {
			replace: true,
			preventScrollReset: true
		});
	};
}
function wasSelectedHere(state) {
	return typeof state === "object" && state !== null && "selectedHere" in state;
}
// client/timeline/words.ts
function offsetIn(zone) {
	return zone === "utc" ? () => 0 : (time) => -new Date(time).getTimezoneOffset() * MINUTE;
}
var DAYS = [
	"Sun",
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat"
];
var MONTHS = [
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
function onClock(time, zone) {
	return new Date(time + offsetIn(zone)(time));
}
function clock(time, zone, withSeconds = false) {
	return onClock(time, zone).toISOString().slice(11, withSeconds ? 19 : 16);
}
function date$1(time, zone) {
	const day = onClock(time, zone);
	return `${String(day.getUTCDate())} ${MONTHS[day.getUTCMonth()] ?? ""}`;
}
function day(time, zone) {
	return `${DAYS[onClock(time, zone).getUTCDay()] ?? ""} ${date$1(time, zone)}`;
}
function moment(time, zone, withSeconds = false) {
	return `${day(time, zone)}, ${clock(time, zone, withSeconds)}`;
}
function duration(milliseconds) {
	return longDuration(milliseconds, true);
}
function windowWords({ from, to, isLive }, now, zone) {
	const end = isLive ? now : to;
	const withSeconds = end - from < 5 * MINUTE;
	if (day(from, zone) !== day(end, zone)) return `${moment(from, zone, withSeconds)} – ${moment(end, zone, withSeconds)}`;
	return `${clock(from, zone, withSeconds)} – ${clock(end, zone, withSeconds)} · ${day(end, zone)}`;
}
function axisWords({ time, isMidnight }, step, zone) {
	return isMidnight ? date$1(time, zone) : clock(time, zone, step < MINUTE);
}
function phaseWord(phase, waitsFor) {
	switch (phase) {
		case "planning": return "Planning";
		case "implementation": return "Building";
		case "review": return "Reviewing";
		case "failed": return "Failed";
		case "merged": return "Merged";
		case "queued": return "Queued";
		case "waiting":
			if (waitsFor === "ci") return "Waiting on CI";
			if (waitsFor === "dependency") return "Waiting on dependency";
			if (waitsFor === "approval") return "Waiting on approval";
			return waitsFor === null ? "Waiting" : waitingLabel(waitsFor);
	}
}
function stageWord({ stage, waitsFor, slice }) {
	if (stage === "not-started") return "Not started";
	if (stage === "closed") return slice.state === "superseded" ? "Superseded" : "Not kept";
	return stage === "unknown" ? "Unknown" : phaseWord(stage, waitsFor);
}
function breakdown({ counts }) {
	return [
		"implementation",
		"review",
		"planning",
		"queued",
		"waiting",
		"failed",
		"unknown",
		"not-started",
		"closed",
		"merged"
	].flatMap((stage) => {
		const count = counts[stage];
		const name = stage === "not-started" ? "not started" : stage === "unknown" || stage === "closed" ? stage : phaseWord(stage, null).toLowerCase();
		return count === void 0 ? [] : [String(count) + " " + name];
	}).join(" · ");
}
function statusDetail({ stage, segments, mergedAt, since, live }, at) {
	const last = segments.at(-1);
	if (stage === "merged") return mergedAt === null ? "–" : `${duration(at - mergedAt)} ago`;
	if (stage === "failed") return since === null ? "–" : `${duration(at - since)} ago`;
	if (live) return since === null ? "–" : duration(at - since);
	if (stage === "closed" && last !== void 0) return `${duration(at - last.to)} ago`;
	const start = stage === "unknown" ? null : segments[0]?.from ?? null;
	return start === null ? "–" : duration(at - start);
}
function hintOf(node, window, at) {
	const { segments, mergedAt, slice } = node;
	const pr = slice.mergePr === null ? "" : ` · PR #${String(slice.mergePr)}`;
	if (segments.some((segment) => isInside(segment, window, at))) return null;
	if (mergedAt !== null && mergedAt >= window.from && mergedAt <= window.to) return null;
	const last = segments.at(-1);
	const end = mergedAt ?? last?.to ?? null;
	if (end === null) return {
		side: "now",
		text: slice.state === "merged" ? `Merged${pr}` : stageWord(node)
	};
	const isEarlier = Math.min(end, at) <= window.from;
	if (mergedAt !== null) return isEarlier ? {
		side: "start",
		text: `‹ merged ${duration(at - mergedAt)} ago${pr}`
	} : {
		side: "end",
		text: `merged later${pr} ›`
	};
	return isEarlier ? {
		side: "start",
		text: "‹ Outside this window"
	} : {
		side: "end",
		text: "Outside this window ›"
	};
}
function timeWords(time, now, zone) {
	return day(time, zone) === day(now, zone) ? clock(time, zone) : moment(time, zone);
}
function spanWords({ from, to }, at, zone, isConnected) {
	const start = timeWords(from, at, zone);
	if (to === 1e400 && isConnected) return `${start} to now`;
	const end = Math.min(to, at);
	return `${start} to ${day(from, zone) === day(end, zone) ? clock(end, zone) : moment(end, zone)}`;
}
function phasesInWords({ segments }, zone) {
	return segments.map(({ phase, waitsFor, from, to }) => {
		const start = `${phaseWord(phase, waitsFor)} ${to === 1e400 ? "since" : "from"} ${moment(from, zone)}`;
		if (to === 1e400) return `${start}.`;
		return `${start} to ${day(from, zone) === day(to, zone) ? clock(to, zone) : moment(to, zone)}.`;
	}).join(" ");
}
function pinName({ kind, prNumber }) {
	const pr = prNumber === null ? "PR" : `PR #${String(prNumber)}`;
	return {
		"pr-opened": `${pr} opened`,
		"ci-green": `Checks of ${pr} passed`,
		"pr-merged": `${pr} merged`,
		"plan-finished": "Plan finished"
	}[kind];
}
function pinWords(pin, zone) {
	const { sliceRef, plan, time } = pin;
	return [
		pinName(pin),
		...[sliceRef ?? plan].filter((place) => place !== null),
		moment(time, zone)
	].join(", ");
}
function milestoneWords({ items }, zone) {
	const words = items.map((pin) => pinWords(pin, zone));
	return words.length === 1 ? words.join("") : `${String(words.length)} milestones: ${words.join("; ")}`;
}
function taskStatus(task, at) {
	if (task.recorded && !task.active) return taskState(task, at).word;
	const span = spanOf(task);
	const length = span === null ? null : duration(Math.max(0, Math.min(span.to, at) - span.from));
	if (task.state === "reserved" || task.state === "pending") return "Queued";
	if (task.state === "failed" || task.state === "cancelled") return `${task.state === "failed" ? "Failed" : "Cancelled"}${length === null ? "" : ` · ${length}`}`;
	if (!task.active || isRunning(task)) return length ?? (task.active ? "Not started" : "–");
	return task.reportedAt === null || task.evidence === "unverified" ? "Not verified" : `Last seen ${duration(at - Date.parse(task.reportedAt))} ago`;
}
function taskState(task, at) {
	const { state, active, evidence, reportedAt } = task;
	const span = spanOf(task);
	const detail = span === null ? null : duration(Math.max(0, Math.min(span.to, at) - span.from));
	if (task.recorded && !active) {
		if (state === "failed" || state === "cancelled" || state === "completed") return {
			word: {
				failed: "Failed",
				cancelled: "Cancelled",
				completed: "Completed"
			}[state],
			detail: null
		};
		return {
			word: "Last confirmed observation",
			detail: null
		};
	}
	if (state === "reserved" || state === "pending") return {
		word: "Queued",
		detail: null
	};
	if (state === "failed") return {
		word: "Failed",
		detail
	};
	if (state === "cancelled") return {
		word: "Cancelled",
		detail
	};
	if (!active) return {
		word: "Finished",
		detail
	};
	if (isRunning(task)) return {
		word: "Running",
		detail
	};
	return {
		word: "Not verified",
		detail: reportedAt === null || evidence === "unverified" ? null : `last seen ${duration(at - Date.parse(reportedAt))} ago`
	};
}
function countWords(count) {
	return count === null ? "–" : `${String(count.count)}${count.isAtLeast ? "+" : ""}`;
}
function gapWords({ what, state }) {
	return `its ${what} ${{
		partial: "were read only in part",
		stale: "are out of date",
		unavailable: "could not be read"
	}[state]}`;
}
function quietWords(tasks, at) {
	const running = tasks.filter(isRunning);
	const last = Math.max(...running.map(({ quietSince }) => quietSince === null ? 1e400 : Date.parse(quietSince)));
	return running.length === 0 || last === 1e400 ? null : `quiet for ${duration(at - last)}`;
}
function machineWaitWord(state) {
	return state === "ci" ? "Waiting for CI" : state === "approval" ? "Waiting for approval" : "Waiting for a dependency";
}
function columnOf(panel) {
	return panel.querySelector("[data-column]")?.getBoundingClientRect() ?? null;
}
function timeUnder(x, { left, width }, { window: { from, to } }) {
	return from + (to - from) * Math.min(1, Math.max(0, (x - left) / width));
}
function swallowClick(root) {
	const guard = new AbortController();
	root.addEventListener("click", (event) => {
		if (event.detail === 0) return;
		event.preventDefault();
		event.stopPropagation();
	}, {
		capture: true,
		signal: guard.signal
	});
	setTimeout(() => {
		guard.abort();
	}, 0);
}
function useDragToZoom(panel, isZoomed, onZoom) {
	const momentNow = useMomentNow();
	const zoom = import_react.useEffectEvent(onZoom);
	const isZoomedNow = import_react.useEffectEvent(() => isZoomed);
	import_react.useEffect(() => {
		const root = panel.current;
		if (root === null) return void 0;
		const stop = new AbortController();
		const { signal } = stop;
		let drag = null;
		const draw = (span) => {
			if (span === null) {
				root.removeAttribute("data-dragging");
				return;
			}
			root.setAttribute("data-dragging", "");
			for (const mark of root.querySelectorAll(".tl-drag")) {
				mark.style.setProperty("--drag-a", String(Math.min(span.a, span.b)));
				mark.style.setProperty("--drag-b", String(Math.max(span.a, span.b)));
			}
		};
		root.addEventListener("pointerdown", (event) => {
			const column = columnOf(root);
			const isPlain = event.button === 0 && event.isPrimary && event.pointerType !== "touch";
			if (drag !== null || column === null || !isPlain || !(event.target instanceof Element)) return;
			if (event.target.closest("[data-track]") === null || event.target.closest("[data-pin]") !== null) return;
			const moment = momentNow();
			const isShortest = moment.window.to - moment.window.from <= MINUTE;
			if (event.clientX < column.left || event.clientX > column.right || isShortest) return;
			drag = {
				pointer: event.pointerId,
				x: event.clientX,
				start: timeUnder(event.clientX, column, moment),
				state: "pressed"
			};
		}, { signal });
		window.addEventListener("pointermove", (event) => {
			const column = columnOf(root);
			if (drag?.pointer !== event.pointerId || drag.state === "cancelled" || column === null) return;
			if (drag.state === "pressed" && Math.abs(event.clientX - drag.x) < 6) return;
			drag.state = "dragging";
			draw({
				a: momentNow().minute(drag.start),
				b: momentNow().minute(timeUnder(event.clientX, column, momentNow()))
			});
		}, { signal });
		window.addEventListener("pointerup", (event) => {
			if (drag?.pointer !== event.pointerId) return;
			const { state, start } = drag;
			const column = columnOf(root);
			drag = null;
			draw(null);
			if (state === "pressed") return;
			swallowClick(root);
			if (state === "cancelled" || column === null) return;
			const moment = momentNow();
			zoom(zoomedTo(moment.window, start, timeUnder(event.clientX, column, moment), moment.now));
		}, { signal });
		window.addEventListener("pointercancel", () => {
			drag = null;
			draw(null);
		}, { signal });
		root.addEventListener("dblclick", (event) => {
			if (event.target instanceof Element && event.target.closest("[data-axis]") !== null && event.target.closest("[data-pin]") === null) zoom(null);
		}, { signal });
		document.addEventListener("keydown", (event) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (!(event.target === document.body || event.target instanceof Node && root.contains(event.target)) || document.querySelector(":popover-open, dialog[open]") !== null) return;
			if (drag?.state === "dragging") {
				drag.state = "cancelled";
				draw(null);
			} else if (isZoomedNow()) zoom(null);
			else return;
			event.preventDefault();
		}, { signal });
		return () => {
			draw(null);
			stop.abort();
		};
	}, [panel, momentNow]);
}
// client/timeline/axis.tsx
var HEIGHT = 44;
function Spark({ work, className, live = false }) {
	const { window, at } = useMoment();
	const { counts, peak } = concurrencyIn(work, window, at);
	const top = Math.max(peak, 4) + .6;
	const y = (value) => HEIGHT - value / top * HEIGHT;
	const known = Math.max(0, Math.min(1, (Math.min(window.to, at) - window.from) / (window.to - window.from)) * 100);
	const x = (step) => step / counts.length * known;
	const line = counts.map((value, step) => `${step === 0 ? "M0 " : "V"}${y(value).toFixed(2)}H${x(step + 1).toFixed(3)}`).join("");
	return import_jsx_runtime.jsxs("svg", {
		"aria-label": live ? `Timed reports: ${String(peak)} verified at once in this window` : `Work side by side: up to ${String(peak)} at once in this window`,
		className,
		preserveAspectRatio: "none",
		role: "img",
		viewBox: `0 0 100 ${String(HEIGHT)}`,
		children: [
			[
				2,
				4,
				6,
				8
			].filter((value) => value < top).map((value) => import_jsx_runtime.jsx("line", {
				className: "tl-level",
				x1: "0",
				x2: "100",
				y1: y(value),
				y2: y(value)
			}, value)),
			import_jsx_runtime.jsx("path", {
				className: "tl-area",
				d: `${line}V${String(HEIGHT)}H0Z`
			}),
			import_jsx_runtime.jsx("path", {
				className: "tl-line",
				d: line
			})
		]
	});
}
function usePeak(work) {
	return useMoving(({ window, at }) => concurrencyIn(work, window, at).peak);
}
function Navigator({ work, count, isComplete, live = false, zone }) {
	const peak = usePeak(work);
	const time = useMoving(({ at, paused }) => paused ? clock(at, zone) : null);
	const unknown = live && !isComplete && count === 0;
	const asOf = time === null ? "now" : `at ${time}`;
	const description = unknown ? "running total unknown" : isComplete ? `running ${asOf}` : `running ${asOf} at least, because not everything could be read`;
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid items-end pt-0.5",
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-2 pb-1.5",
			children: [import_jsx_runtime.jsx("b", {
				className: "font-mono text-[1.375rem]/none font-semibold tracking-tight",
				children: unknown ? "–" : `${String(count)}${isComplete ? "" : "+"}`
			}), import_jsx_runtime.jsxs("span", {
				className: "text-2xs/tight text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "block",
					children: description
				}), import_jsx_runtime.jsxs("span", {
					className: "block font-semibold text-sky",
					children: [
						live ? "verified peak" : "peak",
						" ",
						peak,
						" in window"
					]
				})]
			})]
		}), import_jsx_runtime.jsxs("div", {
			className: "relative h-11 select-none",
			"data-track": "",
			children: [import_jsx_runtime.jsx(Spark, {
				className: "absolute inset-0 size-full",
				work,
				live
			}), import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "tl-drag"
			})]
		})]
	});
}
var ROOM_FOR_NOW = .06;
function AxisTimes({ zone, mostTicks, roomForNow = ROOM_FOR_NOW, edge = 0, title, children = null }) {
	const { window, now } = useMoment();
	const place = usePlace();
	const ticks = ticksIn(window, offsetIn(zone), mostTicks);
	const step = (ticks[1]?.time ?? window.to) - (ticks[0]?.time ?? window.from);
	const isNowInside = now >= window.from && now <= window.to;
	const margin = (window.to - window.from) * edge;
	return import_jsx_runtime.jsxs("div", {
		className: "relative h-full select-none",
		"data-axis": "",
		"data-column": "",
		"data-track": "",
		title,
		children: [
			import_jsx_runtime.jsx("div", {
				"aria-hidden": "true",
				className: "absolute inset-0 overflow-x-clip font-mono text-2xs text-dim",
				children: ticks.filter(({ time }) => time >= window.from + margin && time <= window.to - margin && (!isNowInside || Math.abs(time - now) > (window.to - window.from) * roomForNow)).map((tick) => import_jsx_runtime.jsx("span", {
					className: "tl-tick",
					style: place.point(tick.time),
					children: axisWords(tick, step, zone)
				}, tick.time))
			}),
			isNowInside ? import_jsx_runtime.jsxs("span", {
				className: "tl-now-mark",
				children: [import_jsx_runtime.jsx("span", {
					className: "sr-only",
					children: "Now: "
				}), clock(now, zone)]
			}) : null,
			children
		]
	});
}
function Axis({ milestones, plan, zone, selected, mostTicks, narrow = false, shared = false, children }) {
	const { window } = useMoment();
	const marks = cluster(milestonesIn(milestones, window, plan), window);
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid tl-axis",
		children: [
			import_jsx_runtime.jsx("div", {
				className: "flex items-center gap-1",
				children
			}),
			import_jsx_runtime.jsxs(AxisTimes, {
				title: "Drag to zoom",
				zone,
				mostTicks,
				edge: shared ? narrow ? .12 : .04 : 0,
				roomForNow: shared && narrow ? .18 : void 0,
				children: [marks.length === 0 ? null : import_jsx_runtime.jsx("ul", {
					"aria-label": "Milestones",
					children: marks.map((mark) => import_jsx_runtime.jsx("li", {
						className: "contents",
						children: import_jsx_runtime.jsx(PinButton, {
							isSelected: mark.items.some(({ id }) => id === nameIn(selected, "milestone")),
							mark,
							zone
						})
					}, mark.primary.id))
				}), import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					className: "tl-drag"
				})]
			}),
			import_jsx_runtime.jsx("div", {
				className: "label text-right",
				children: "Progress"
			})
		]
	});
}
var PINS = {
	"pr-opened": {
		color: "text-sky",
		shape: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
			cx: "6",
			cy: "6",
			fill: "none",
			r: "4",
			stroke: "currentColor",
			strokeWidth: "1.8"
		}), import_jsx_runtime.jsx("circle", {
			cx: "6",
			cy: "6",
			fill: "currentColor",
			r: "1.4"
		})] })
	},
	"ci-green": {
		color: "text-mint",
		shape: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
			cx: "6",
			cy: "6",
			fill: "currentColor",
			r: "5"
		}), import_jsx_runtime.jsx("path", {
			className: "stroke-bg",
			d: "M3.5 6.1 5.2 7.8 8.6 4.3",
			fill: "none",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			strokeWidth: "1.6"
		})] })
	},
	"pr-merged": {
		color: "text-merged",
		shape: import_jsx_runtime.jsx("path", {
			d: "M6 1l5 5-5 5-5-5z",
			fill: "currentColor"
		})
	},
	"plan-finished": {
		color: "text-merged",
		shape: import_jsx_runtime.jsx("path", {
			d: "M2.8 10.5v-9l7.8 2.6-7.8 2.7",
			fill: "currentColor",
			stroke: "currentColor",
			strokeLinecap: "round",
			strokeWidth: "1.4"
		})
	}
};
function PinMark({ kind }) {
	const { color, shape } = PINS[kind];
	return import_jsx_runtime.jsx("svg", {
		"aria-hidden": "true",
		className: `size-3 flex-none ${color}`,
		viewBox: "0 0 12 12",
		children: shape
	});
}
function PinButton({ mark, zone, isSelected }) {
	const place = usePlace();
	const { primary, items, time } = mark;
	const words = milestoneWords(mark, zone);
	const item = `milestone:${primary.id}`;
	return import_jsx_runtime.jsxs("button", {
		"aria-label": words,
		"aria-pressed": isSelected,
		className: `tl-pin ${PINS[primary.kind].color}`,
		"data-pin": "",
		"data-select": item,
		style: place.point(time),
		title: words,
		type: "button",
		children: [import_jsx_runtime.jsx(PinMark, { kind: primary.kind }), items.length === 1 ? null : import_jsx_runtime.jsx("span", {
			className: "font-mono text-2xs font-semibold text-ink",
			children: items.length
		})]
	});
}
function GridLayer({ zone, mostTicks, children = null }) {
	const { window } = useMoment();
	const place = usePlace();
	const ticks = import_react.useMemo(() => ticksIn(window, offsetIn(zone), mostTicks), [
		window,
		zone,
		mostTicks
	]);
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-grid tl-layer",
		children: import_jsx_runtime.jsxs("div", {
			className: "tl-layer-column",
			children: [
				ticks.map(({ time }) => import_jsx_runtime.jsx("i", {
					className: "tl-grid-line",
					style: place.point(time)
				}, time)),
				import_jsx_runtime.jsx("i", { className: "tl-future" }),
				import_jsx_runtime.jsx("i", { className: "tl-now-line" }),
				children
			]
		})
	});
}
var ROOM_FOR_TIME = .12;
function hiddenBy(panel) {
	const [head, rows] = [columnOf(panel), panel.querySelector("[data-rows]")?.getBoundingClientRect()];
	return head === null || rows === void 0 ? 0 : Math.max(0, head.bottom - rows.top);
}
function Crosshair({ zone, panel }) {
	const momentNow = useMomentNow();
	const place = usePlace();
	const [pointer, setPointer] = import_react.useState(null);
	import_react.useEffect(() => {
		const root = panel.current;
		if (root === null) return void 0;
		const stop = new AbortController();
		const { signal } = stop;
		let finger = null;
		const isInRows = (target) => target instanceof Element && target.closest("[data-rows]") !== null;
		const show = (x, column) => {
			setPointer({
				time: timeUnder(x, column, momentNow()),
				top: hiddenBy(root)
			});
		};
		root.addEventListener("pointerdown", ({ pointerId, pointerType, clientX, isPrimary, target }) => {
			if (pointerType === "touch" && isPrimary && isInRows(target)) finger = {
				id: pointerId,
				x: clientX,
				isReading: false
			};
		}, { signal });
		root.addEventListener("pointermove", ({ pointerId, pointerType, clientX, target }) => {
			const column = columnOf(root);
			if (pointerType === "touch") {
				if (finger?.id !== pointerId || column === null) return;
				finger.isReading ||= Math.abs(clientX - finger.x) >= 6;
				if (finger.isReading) show(clientX, column);
			} else if (column !== null && clientX >= column.left && clientX <= column.right && isInRows(target)) show(clientX, column);
			else setPointer(null);
		}, { signal });
		const lift = ({ pointerId }) => {
			if (finger?.id !== pointerId) return;
			if (finger.isReading) swallowClick(root);
			finger = null;
			setPointer(null);
		};
		root.addEventListener("pointerup", lift, { signal });
		root.addEventListener("pointercancel", lift, { signal });
		root.addEventListener("pointerleave", () => {
			if (finger === null) setPointer(null);
		}, { signal });
		return () => {
			stop.abort();
		};
	}, [panel, momentNow]);
	if (pointer === null) return null;
	const { time, top } = pointer;
	const { from, to } = momentNow().window;
	return import_jsx_runtime.jsx("i", {
		className: "tl-cross",
		"data-side": time > to - (to - from) * ROOM_FOR_TIME ? "end" : "start",
		style: place.point(time),
		children: import_jsx_runtime.jsx("b", {
			style: { marginTop: `${String(top)}px` },
			children: clock(time, zone, true)
		})
	});
}
// client/timeline/colors.ts
var PHASE_COLORS = {
	planning: "var(--color-sky)",
	implementation: "var(--color-mint)",
	review: "var(--color-violet)",
	failed: "var(--color-rose)",
	waiting: "var(--color-amber)",
	merged: "var(--color-merged)",
	queued: "var(--color-sub)"
};
var SESSION_COLOR = "var(--color-violet)";
var UNKNOWN_COLOR = "var(--color-dim)";
var PROVIDER_COLORS = {
	claude: "var(--color-amber)",
	codex: "var(--color-sky)",
	antigravity: "var(--color-violet)",
	other: UNKNOWN_COLOR
};
function taskColor(task, mode, planColor) {
	if (phaseOf(task) === "failed") return PHASE_COLORS.failed;
	if (mode === "model") return PROVIDER_COLORS[providerOf(task)];
	if (isSession(task)) return SESSION_COLOR;
	return mode === "plan" ? planColor : PHASE_COLORS[phaseOf(task)];
}
function planColors(names) {
	const used = new Set();
	return new Map(names.toSorted().map((name) => {
		const first = hash(name) % 10;
		const free = Array.from({ length: 10 }, (_, step) => (first + step) % 10).find((hue) => !used.has(hue)) ?? first;
		used.add(free);
		return [name, `var(--tl-plan-${String(free + 1)})`];
	}));
}
function hash(text) {
	return Array.from(text, (letter) => letter.codePointAt(0) ?? 0).reduce((sum, code) => Math.imul(sum ^ code, 16777619), 0x811c9dc5) >>> 0;
}
// client/timeline/marks.tsx
var STAGE_COLORS = {
	...PHASE_COLORS,
	unknown: UNKNOWN_COLOR,
	"not-started": UNKNOWN_COLOR,
	closed: UNKNOWN_COLOR
};
function Pips({ slices }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "flex flex-wrap justify-end gap-[2.5px]",
		children: slices.map((node) => import_jsx_runtime.jsx("i", {
			className: "tl-pip",
			"data-stage": node.stage,
			style: { "--c": STAGE_COLORS[node.stage] },
			title: `${node.slice.id}: ${stageWord(node)}`
		}, node.slice.ref))
	});
}
function Ring({ stage }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "inline-flex flex-none",
		"data-ring": stage,
		children: stage !== "failed" && stage !== "closed" ? import_jsx_runtime.jsx(StageMark, { stage }) : import_jsx_runtime.jsx("i", {
			className: "size-3.25 rounded-full border-[1.5px]",
			style: { borderColor: STAGE_COLORS[stage] }
		})
	});
}
// client/timeline/pieces.ts
function piecesOf({ slice, segments }, mode, planColor) {
	const isTinted = slice.state === "merged" && mode === "status";
	return segments.flatMap((segment, index) => {
		const { phase, from, to } = segment;
		const isLast = index === segments.length - 1;
		const cap = !segment.isGrowing ? null : segment.isQuiet ? "quiet" : "live";
		const piece = {
			phase,
			from,
			to,
			since: from,
			cap,
			isFirst: index === 0,
			isLast,
			look: lookOf(phase, isTinted),
			color: PHASE_COLORS[phase]
		};
		if (phase === "queued" || phase === "waiting" || phase === "failed") return [piece];
		if (isTinted) return [{
			...piece,
			color: PHASE_COLORS.merged
		}];
		if (mode === "plan") return [{
			...piece,
			color: planColor
		}];
		if (mode === "status" || phase === "merged") return [piece];
		const parts = [];
		for (const run of segment.runs) {
			const color = PROVIDER_COLORS[run.provider];
			const last = parts.at(-1);
			if (last?.color === color) last.to = run.to;
			else parts.push({
				...piece,
				from: run.from,
				to: run.to,
				color
			});
		}
		return parts.map((part, place) => {
			const isEnd = place === parts.length - 1;
			return {
				...part,
				isFirst: piece.isFirst && place === 0,
				isLast: isLast && isEnd,
				cap: isEnd ? cap : null
			};
		});
	});
}
function lookOf(phase, isTinted) {
	if (phase === "waiting") return "hatched";
	if (phase === "failed") return "low";
	if (phase === "queued") return "dashed";
	return isTinted || phase === "merged" ? "tinted" : "solid";
}
function cutOf(span, window, at) {
	if (!isInside(span, window, at)) return "outside";
	return [...span.from < window.from ? ["start"] : [], ...Math.min(span.to, at) > window.to ? ["end"] : []].join(" ");
}
var ROOM_FOR = {
	wide: {
		last: .09,
		time: .09,
		phase: .12
	},
	narrow: {
		last: .42,
		time: .14,
		phase: .32
	}
};
function labelOf({ slice, segments }, { phase, from, to, since, isLast }, window, at, room = "wide") {
	const share = (Math.min(to, at, window.to) - Math.max(from, window.from)) / (window.to - window.from);
	const needed = ROOM_FOR[room];
	if (!isLast) return share < needed.phase ? "" : phaseWord(phase, null);
	if (share < needed.time) return "";
	const isWhole = share >= needed.last;
	if (slice.state === "merged") return isWhole ? `Merged${slice.mergePr === null ? "" : ` · PR #${String(slice.mergePr)}`}` : "";
	const took = duration(Math.min(to, at) - since);
	return isWhole ? `${phaseWord(phase, segments.at(-1)?.waitsFor ?? null)} · ${took}` : took;
}
// client/timeline/card.tsx
function Group({ title, count = null, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-1.5 phone:gap-2",
		children: [import_jsx_runtime.jsxs("h3", {
			className: "label",
			children: [title, count === null ? null : ` · ${String(count)}`]
		}), children]
	});
}
function StateLine({ node }) {
	const at = useDataTime();
	const queued = phaseDuration(node.segments, at, "queued");
	const built = phaseDuration(node.segments, at, "implementation");
	const [first, last] = [node.segments[0], node.segments.at(-1)];
	const took = node.stage === "unknown" || first === void 0 || last === void 0 ? null : `${duration(Math.min(last.to, at) - first.from)} ${last.to === 1e400 ? "so far" : "in all"}`;
	return import_jsx_runtime.jsxs("p", {
		className: "flex flex-wrap items-center gap-x-1.5 phone:text-[0.9375rem]",
		children: [
			import_jsx_runtime.jsx(Ring, { stage: node.stage }),
			import_jsx_runtime.jsx("b", {
				className: "font-semibold",
				style: { color: STAGE_COLORS[node.stage] },
				children: stageWord(node)
			}),
			took === null ? null : import_jsx_runtime.jsxs("span", {
				className: "font-mono text-xs text-sub phone:text-compact",
				children: ["· ", took]
			}),
			node.live ? null : import_jsx_runtime.jsxs("span", {
				className: "basis-full text-xs text-sub phone:text-compact",
				children: [
					"Queued ",
					queued === null ? "–" : duration(queued),
					" · Built ",
					built === null ? "–" : duration(built),
					node.reportedAt === null ? null : ` · Coordinator reported ${duration(at - node.reportedAt)} ago`
				]
			})
		]
	});
}
function Callout({ title, children = null, action = null }) {
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col items-start gap-1 rounded-xl border border-amber/40 bg-amber/8 px-3 py-2.5 phone:px-3.5 phone:py-3 phone:text-[0.9375rem]",
		children: [
			import_jsx_runtime.jsx("h3", {
				className: "font-semibold text-amber",
				children: title
			}),
			children,
			action
		]
	});
}
var NEXT = {
	answer: {
		title: (agent) => `${agent} asked a question`,
		link: "Answer",
		tone: "primary"
	},
	"answer-again": {
		title: (agent) => `${agent} changed a question after you answered`,
		link: "Answer again",
		tone: "primary"
	},
	chat: {
		title: (agent) => `${agent} asked a question in its own chat`,
		link: "See the question",
		tone: "secondary"
	},
	wait: {
		title: (agent) => `${agent} has not read your reply yet`,
		link: "See your reply",
		tone: "secondary"
	}
};
function QuestionCallout({ open: { question, next } }) {
	const linkTo = useProjectLink();
	const { title, link, tone } = NEXT[next];
	return import_jsx_runtime.jsx(Callout, {
		action: import_jsx_runtime.jsx(Link, {
			className: `mt-1 ${buttonClass(tone)}`,
			to: linkTo("/question", {
				project: question.projectId,
				question: question.id
			}),
			children: link
		}),
		title: title(question.provider === "other" ? "The agent" : providerName(question.provider)),
		children: import_jsx_runtime.jsx("p", { children: question.text })
	});
}
function Callouts({ node, projectId, inbox, zone }) {
	const at = useDataTime();
	const { slice, tasks, stage, segments } = node;
	const questions = openQuestions(inbox, projectId, slice.ref);
	const isLeft = questions.length === 0 && stage === "waiting" && isLongWait(segments, at);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		questions.map((open) => import_jsx_runtime.jsx(QuestionCallout, { open }, open.question.id)),
		node.machineWaits?.length ? import_jsx_runtime.jsx("ul", {
			className: "flex flex-col gap-1 text-compact text-sub",
			children: node.machineWaits.map((wait) => import_jsx_runtime.jsxs("li", { children: [
				import_jsx_runtime.jsx("bdi", { children: wait.machine }),
				" · ",
				wait.state === "ci" ? "Waiting for CI" : wait.state === "approval" ? "Waiting for approval" : "Waiting for a dependency"
			] }, wait.id))
		}) : null,
		import_jsx_runtime.jsx(QuietCallout, {
			tasks,
			zone
		}),
		isLeft ? import_jsx_runtime.jsx(Callout, {
			title: "A long wait",
			children: import_jsx_runtime.jsxs("p", { children: [
				stageWord(node),
				" for ",
				duration(waitedFor(segments, at)),
				"."
			] })
		}) : null
	] });
}
function QuietCallout({ tasks, zone }) {
	const words = quietWords(tasks, useDataTime());
	const last = lastNote(tasks.filter(({ quietSince }) => quietSince !== null));
	if (words === null) return null;
	return import_jsx_runtime.jsxs(Callout, {
		title: `${words.charAt(0).toUpperCase()}${words.slice(1)}`,
		children: [import_jsx_runtime.jsx("p", { children: "That is much longer than usual. The agent may have stopped, or it waits in its own chat." }), last === null ? null : import_jsx_runtime.jsxs("p", {
			className: "text-sub",
			children: ["Last checkpoint: ", import_jsx_runtime.jsx(Checkpoint, {
				task: last,
				zone
			})]
		})]
	});
}
function Checkpoint({ task: { note, noteAt }, zone }) {
	const now = useNow();
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [note, noteAt === null ? null : import_jsx_runtime.jsxs("span", {
		className: "whitespace-nowrap text-dim",
		children: [" · ", timeWords(Date.parse(noteAt), now, zone)]
	})] });
}
function Phases({ node: { segments }, zone }) {
	const at = useDataTime();
	const isConnected = useIsConnected();
	if (segments.length === 0) return null;
	const phases = segments.map(({ phase, waitsFor, from, to }) => ({
		phase,
		waitsFor,
		from,
		to,
		look: lookOf(phase, false),
		style: { "--c": PHASE_COLORS[phase] },
		length: Math.max(0, Math.min(to, at) - from)
	}));
	return import_jsx_runtime.jsxs("div", {
		className: "rounded-xl border border-edge bg-bg px-2.5 py-2.5 phone:px-3",
		children: [import_jsx_runtime.jsx("div", {
			"aria-hidden": "true",
			className: "tl-parts",
			children: phases.map(({ from, look, style, length }) => import_jsx_runtime.jsx("i", {
				"data-look": look,
				style: {
					...style,
					flexGrow: length
				}
			}, from))
		}), import_jsx_runtime.jsx("ul", {
			"aria-label": "Phases",
			className: "mt-2 flex flex-col gap-1.5",
			children: phases.map(({ from, to, look, style, length, phase, waitsFor }) => import_jsx_runtime.jsxs("li", {
				className: "flex items-baseline gap-x-1.5",
				children: [
					import_jsx_runtime.jsx("i", {
						"aria-hidden": "true",
						className: "tl-swatch self-center",
						"data-look": look,
						style
					}),
					import_jsx_runtime.jsx("span", {
						className: "phone:text-[0.9375rem]",
						children: phaseWord(phase, waitsFor)
					}),
					import_jsx_runtime.jsx("span", {
						className: "min-w-0 flex-1 text-xs text-dim phone:text-compact",
						children: spanWords({
							from,
							to
						}, at, zone, isConnected)
					}),
					import_jsx_runtime.jsx("span", {
						className: "flex-none font-mono text-xs font-semibold phone:text-compact",
						children: duration(length)
					})
				]
			}, from))
		})]
	});
}
function Facts({ children }) {
	return import_jsx_runtime.jsx("dl", {
		className: "flex flex-col gap-1.5 phone:gap-2.5 phone:text-[0.9375rem]",
		children
	});
}
function Fact({ name, children }) {
	if (children === null) return null;
	return import_jsx_runtime.jsxs("div", {
		className: "flex items-baseline justify-between gap-3",
		children: [import_jsx_runtime.jsx("dt", {
			className: "flex-none text-dim",
			children: name
		}), import_jsx_runtime.jsx("dd", {
			className: "min-w-0 text-right",
			children
		})]
	});
}
var MERGES = {
	"on green": "When its checks pass",
	"after testing": "After your test"
};
function SliceFacts({ node: { slice, tasks, segments, mergedAt }, zone, projectId }) {
	const now = useNow();
	const project = useProject(projectId)?.data;
	const start = slice.startedAt === null ? segments[0]?.from ?? null : Date.parse(slice.startedAt);
	const models = new Set(tasks.flatMap(({ model }) => model === null ? [] : [modelName(model)]));
	return import_jsx_runtime.jsxs(Facts, { children: [
		import_jsx_runtime.jsx(Fact, {
			name: "Plan start",
			children: start === null ? null : timeWords(start, now, zone)
		}),
		import_jsx_runtime.jsx(Fact, {
			name: "Merged",
			children: mergedAt === null ? null : timeWords(mergedAt, now, zone)
		}),
		import_jsx_runtime.jsx(Fact, {
			name: models.size === 1 ? "Model" : "Models",
			children: models.size === 0 ? null : [...models].join(", ")
		}),
		import_jsx_runtime.jsx(Fact, {
			name: "Depends on",
			children: slice.dependsOn.length === 0 ? null : slice.dependsOn.map(({ text, target, resolved }) => {
				const area = project?.state === "available" ? dependencyArea(project, slice.ref, target) : null;
				return `${text}${area === null ? "" : ` in ${area}`}${resolved ? "" : " (not merged)"}`;
			}).join(", ")
		}),
		import_jsx_runtime.jsx(Fact, {
			name: "Merge",
			children: slice.merge === null || slice.state === "merged" ? null : MERGES[slice.merge]
		}),
		import_jsx_runtime.jsx(Fact, {
			name: slice.prs.length === 1 ? "Pull request" : "Pull requests",
			children: slice.prs.length === 0 ? null : import_jsx_runtime.jsx("span", {
				className: "flex flex-wrap justify-end gap-x-2",
				children: slice.prs.map((pr) => import_jsx_runtime.jsx(PullRequest, { ...pr }, pr.number))
			})
		})
	] });
}
function PullRequest({ number, url }) {
	const name = `#${String(number)}`;
	if (url?.startsWith("https://github.com/") !== true) return import_jsx_runtime.jsx("span", { children: name });
	return import_jsx_runtime.jsx("a", {
		className: "font-semibold text-mint underline-offset-2 hover:underline phone:inline-flex phone:min-h-11 phone:items-center",
		href: url,
		rel: "noopener noreferrer",
		target: "_blank",
		children: name
	});
}
function PickRow({ mark, title, detail, onPick }) {
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs("button", {
		className: "flex min-h-8 w-full items-center gap-2 rounded-lg border border-edge bg-panel px-2 py-1 text-left hover:border-edge-strong hover:bg-elev",
		type: "button",
		onClick: onPick,
		children: [
			mark,
			import_jsx_runtime.jsx("span", {
				className: "min-w-0 flex-1 truncate font-medium",
				title,
				children: title
			}),
			detail === null ? null : import_jsx_runtime.jsx("span", {
				className: "flex-none font-mono text-2xs text-dim",
				children: detail
			})
		]
	}) });
}
function taskName(task, slice) {
	return task.title === slice?.title ? task.role : task.title;
}
function TaskPicks({ tasks, slice, onPick }) {
	const at = useDataTime();
	return import_jsx_runtime.jsx("ul", {
		"aria-label": "Tasks",
		className: "flex flex-col gap-1.5",
		children: tasks.map((task) => {
			const { word, detail } = taskState(task, at);
			const title = [
				taskName(task, slice),
				...task.model === null ? [] : [modelName(task.model)],
				taskMachineLabel(task)
			].filter(Boolean).join(" · ");
			return import_jsx_runtime.jsx(PickRow, {
				detail: detail ?? word,
				mark: import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) }),
				title,
				onPick: () => {
					onPick(task);
				}
			}, task.id);
		})
	});
}
function TaskList({ tasks, slice, zone }) {
	const at = useDataTime();
	return import_jsx_runtime.jsx("ul", {
		"aria-label": "Tasks",
		className: "flex flex-col gap-2",
		children: tasks.map((task) => {
			const name = taskName(task, slice);
			const { word, detail } = taskState(task, at);
			const about = [
				word,
				...name === task.role ? [] : [task.role],
				...task.model === null ? [] : [modelName(task.model)],
				taskMachineLabel(task)
			].filter(Boolean).join(" · ");
			return import_jsx_runtime.jsxs("li", {
				className: "flex gap-3 rounded-2xl border border-edge bg-surface px-3.5 py-2.5",
				children: [import_jsx_runtime.jsx("span", {
					className: "pt-0.5",
					children: import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) })
				}), import_jsx_runtime.jsxs("div", {
					className: "min-w-0 flex-1",
					children: [
						import_jsx_runtime.jsxs("p", {
							className: "flex items-baseline gap-2",
							children: [import_jsx_runtime.jsx("b", {
								className: "min-w-0 flex-1 font-semibold",
								children: name
							}), import_jsx_runtime.jsx("span", {
								className: "flex-none font-mono text-compact text-dim",
								children: detail
							})]
						}),
						import_jsx_runtime.jsx("p", {
							className: "text-sm text-sub",
							children: about
						}),
						task.note === null ? null : import_jsx_runtime.jsxs("p", {
							className: "mt-0.5 text-sm",
							children: ["Last checkpoint: ", import_jsx_runtime.jsx(Checkpoint, {
								task,
								zone
							})]
						})
					]
				})]
			}, task.id);
		})
	});
}
function CopyReference({ text }) {
	const [state, setState] = import_react.useState("idle");
	const look = "inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-edge px-2.5 font-mono text-xs text-sub";
	if (!("clipboard" in navigator)) return import_jsx_runtime.jsx("span", {
		className: `select-all ${look}`,
		children: text
	});
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text);
			setState("copied");
		} catch {
			setState("failed");
		}
	};
	return import_jsx_runtime.jsxs("span", {
		className: "inline-flex items-center gap-2",
		children: [import_jsx_runtime.jsxs("button", {
			className: `hover:border-edge-strong hover:text-ink ${look}`,
			title: "Copy the reference",
			type: "button",
			onClick: () => {
				copy();
			},
			children: [
				state === "copied" ? import_jsx_runtime.jsx(Icon, {
					className: "size-3.5 text-mint",
					name: "check"
				}) : null,
				import_jsx_runtime.jsx("span", {
					className: "sr-only",
					children: "Copy"
				}),
				" ",
				text
			]
		}), import_jsx_runtime.jsx("span", {
			className: state === "failed" ? "text-xs text-rose" : "sr-only",
			role: "status",
			children: {
				idle: "",
				copied: "Copied",
				failed: "Copying failed"
			}[state]
		})]
	});
}
// client/timeline/subject.ts
function subjectOf(selected, { plans, others }, pins) {
	if (selected === null) return null;
	const places = plans.flatMap((plan) => plan.slices.map((node) => ({
		plan,
		node
	})));
	const ref = nameIn(selected, "slice");
	if (ref !== null) {
		const place = places.find(({ node }) => node.slice.ref === ref);
		return place === void 0 ? {
			kind: "gone",
			what: "slice",
			name: ref
		} : {
			kind: "slice",
			...place
		};
	}
	const name = nameIn(selected, "plan");
	if (name !== null) {
		const plan = plans.find((one) => one.name === name);
		return plan === void 0 ? {
			kind: "gone",
			what: "plan",
			name
		} : {
			kind: "plan",
			plan
		};
	}
	const id = nameIn(selected, "task");
	if (id !== null) {
		const isIt = (task) => task.id === id;
		const place = places.find(({ node }) => node.tasks.some(isIt));
		const direct = plans.find((plan) => plan.tasks?.some(isIt));
		const task = (place?.node.tasks ?? direct?.tasks ?? others?.tasks)?.find(isIt);
		return task === void 0 ? {
			kind: "gone",
			what: "task",
			name: null
		} : {
			kind: "task",
			task,
			slice: place?.node ?? null,
			plan: place?.plan ?? direct ?? null
		};
	}
	const milestone = nameIn(selected, "milestone");
	if (milestone !== null) {
		const pin = pins.find((one) => one.id === milestone);
		return pin === void 0 ? {
			kind: "gone",
			what: "milestone",
			name: null
		} : {
			kind: "milestone",
			pin
		};
	}
	return others === null ? {
		kind: "gone",
		what: "sessions",
		name: null
	} : {
		kind: "sessions",
		others
	};
}
function keptBy(selected, { slices, tasks }) {
	const plan = nameIn(selected, "plan");
	if (plan !== null) return {
		plan,
		slice: null
	};
	const ref = nameIn(selected, "slice") ?? tasks.find(({ id }) => id === nameIn(selected, "task"))?.sliceRef ?? null;
	return ref === null ? null : {
		plan: slices.find((slice) => slice.ref === ref)?.plan ?? null,
		slice: ref
	};
}
// client/timeline/inspector.tsx
var EVER = {
	from: -1e400,
	to: 1e400
};
function Inspector(props) {
	const { project, timeline, selected, onClose } = props;
	const rail = import_react.useRef(null);
	const pins = import_react.useMemo(() => milestonesIn(project.milestones, EVER, null), [project]);
	const subject = subjectOf(selected, timeline, pins);
	useFocusKept(rail, `${subject?.kind ?? "overview"} ${selected ?? ""}`);
	import_react.useEffect(() => {
		rail.current?.scrollTo({ top: 0 });
	}, [selected]);
	useEscape(rail, subject !== null, onClose);
	return import_jsx_runtime.jsxs("aside", {
		ref: rail,
		"aria-label": "Inspector",
		className: "tl-rail",
		tabIndex: -1,
		children: [import_jsx_runtime.jsx("span", {
			className: "sr-only",
			role: "status",
			children: subject === null ? "" : subjectWords(subject)
		}), subject === null ? import_jsx_runtime.jsx(Overview, { ...props }) : import_jsx_runtime.jsx(Card, {
			...props,
			pins,
			subject
		})]
	});
}
function useFocusKept(rail, card) {
	const last = import_react.useRef(card);
	import_react.useEffect(() => {
		if (last.current === card) return;
		last.current = card;
		if (document.activeElement === document.body) rail.current?.focus({ preventScroll: true });
	}, [card, rail]);
}
function useEscape(rail, isCard, onClose) {
	const close = import_react.useEffectEvent(onClose);
	import_react.useEffect(() => {
		if (!isCard) return void 0;
		const press = (event) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (!(event.target === document.body || event.target instanceof Node && rail.current?.closest(".tl")?.contains(event.target) === true) || document.querySelector(":popover-open, dialog[open]") !== null) return;
			event.preventDefault();
			close();
		};
		window.addEventListener("keydown", press);
		return () => {
			window.removeEventListener("keydown", press);
		};
	}, [isCard, rail]);
}
function subjectWords(subject) {
	switch (subject.kind) {
		case "slice": return `${subject.node.slice.title}: ${stageWord(subject.node)}`;
		case "plan": return `${subject.plan.plan.title}: ${mergedWords(subject.plan)}`;
		case "task": return taskName(subject.task, subject.slice?.slice ?? null);
		case "milestone": return pinName(subject.pin);
		case "sessions": return "Ad-hoc sessions";
		case "gone": return GONE[subject.what].title;
	}
}
function mergedWords({ merged, slices }) {
	return `${String(merged)} of ${String(slices.length)} ${slices.length === 1 ? "slice" : "slices"} merged`;
}
function Card({ subject, ...props }) {
	switch (subject.kind) {
		case "slice": return import_jsx_runtime.jsx(SliceCard, {
			...props,
			subject
		});
		case "plan": return import_jsx_runtime.jsx(PlanCard, {
			...props,
			subject
		});
		case "task": return import_jsx_runtime.jsx(TaskCard, {
			...props,
			subject
		});
		case "milestone": return import_jsx_runtime.jsx(MilestoneCard, {
			...props,
			subject
		});
		case "sessions": return import_jsx_runtime.jsx(SessionsCard, {
			...props,
			subject
		});
		case "gone": return import_jsx_runtime.jsx(GoneCard, {
			...props,
			subject
		});
	}
}
function Frame({ place, title, onClose, children }) {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("div", {
			className: "flex items-start gap-2",
			children: [import_jsx_runtime.jsx("div", {
				className: "flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-xs text-sub",
				children: place
			}), import_jsx_runtime.jsx(IconButton, {
				icon: "close",
				label: "Close",
				onClick: onClose
			})]
		}),
		import_jsx_runtime.jsx("h2", {
			className: "-mt-1 line-clamp-3 text-[0.9375rem]/snug font-bold",
			title,
			children: title
		}),
		children
	] });
}
function Crumb({ children, onPress }) {
	return import_jsx_runtime.jsx("button", {
		className: "min-h-6 max-w-full truncate rounded-sm text-left underline-offset-2 hover:text-ink hover:underline",
		type: "button",
		onClick: onPress,
		children
	});
}
var step = import_jsx_runtime.jsx("span", {
	"aria-hidden": "true",
	children: "›"
});
function SliceCard({ subject: { node, plan }, project, inbox, zone, plan: only, showsMerged, onSelect, onClose, liveLabel, hasSummaryReference }) {
	const linkTo = useProjectLink();
	const { slice, tasks, stage } = node;
	const subagents = useSliceSubagents(project, slice.ref);
	const isElsewhere = only !== null && only !== plan.name;
	return import_jsx_runtime.jsxs(Frame, {
		place: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(Crumb, {
				onPress: () => {
					onSelect(`plan:${plan.name}`);
				},
				children: plan.plan.title
			}),
			step,
			import_jsx_runtime.jsxs("span", {
				className: "rounded-md border border-edge px-1.5 py-0.5 font-mono text-2xs font-semibold text-ink",
				children: ["#", slice.id]
			})
		] }),
		title: slice.title,
		onClose,
		children: [
			import_jsx_runtime.jsx(StateLine, { node }),
			stage === "merged" && !showsMerged && !isElsewhere ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim",
				children: "Merged slices are hidden. Its row stays until you close this."
			}) : null,
			isElsewhere ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim",
				children: "The chart shows another plan, so this slice has no row there."
			}) : null,
			import_jsx_runtime.jsx(Callouts, {
				inbox,
				node,
				projectId: project.id,
				zone
			}),
			import_jsx_runtime.jsx(SliceChecks, {
				project: project.id,
				slice: slice.ref
			}),
			subagents && import_jsx_runtime.jsxs("p", {
				className: "text-xs text-sub",
				children: [
					subagents.complete ? null : "At least ",
					subagents.verified,
					" verified running ",
					subagents.verified === 1 ? "subagent" : "subagents"
				]
			}),
			slice.summary === "" ? null : import_jsx_runtime.jsx("p", {
				className: "line-clamp-4 text-sub",
				children: slice.summary
			}),
			import_jsx_runtime.jsx(Phases, {
				node,
				zone
			}),
			liveLabel === void 0 ? import_jsx_runtime.jsx(SliceFacts, {
				projectId: project.id,
				node,
				zone
			}) : null,
			tasks.length === 0 ? null : import_jsx_runtime.jsx(Group, {
				count: tasks.length,
				title: "Tasks",
				children: import_jsx_runtime.jsx(TaskPicks, {
					slice,
					tasks,
					onPick: ({ id }) => {
						onSelect(`task:${id}`);
					}
				})
			}),
			hasSummaryReference?.(`slice:${slice.ref}`) === false ? null : import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx(Link, {
						className: `basis-full ${buttonClass()}`,
						to: linkTo("/list", {
							project: project.id,
							plan: plan.name,
							slice: slice.ref
						}),
						children: "Open slice in List"
					}),
					import_jsx_runtime.jsx(Link, {
						className: `flex-1 ${buttonClass()}`,
						to: linkTo("/plan", {
							project: project.id,
							plan: plan.name,
							slice: slice.ref
						}),
						children: "Read the plan"
					}),
					import_jsx_runtime.jsx(CopyReference, { text: slice.ref }, slice.ref)
				]
			})
		]
	});
}
function PlanCard({ subject: { plan: node }, project, onSelect, onClose, hasSummaryReference }) {
	const linkTo = useProjectLink();
	const { plan, slices, isComplete } = node;
	return import_jsx_runtime.jsxs(Frame, {
		place: isComplete ? "Plan · complete" : "Plan",
		title: plan.title,
		onClose,
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-1.5 rounded-xl border border-edge bg-bg px-2.5 py-2",
				children: [import_jsx_runtime.jsx(Pips, { slices }), import_jsx_runtime.jsxs("p", {
					className: "flex flex-col gap-1 text-sub",
					children: [mergedWords(node), import_jsx_runtime.jsx("span", {
						className: "font-mono text-xs font-semibold text-ink",
						children: breakdown(node)
					})]
				})]
			}),
			slices.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "This plan has no slices yet."
			}) : import_jsx_runtime.jsx(Group, {
				title: "Slices",
				children: import_jsx_runtime.jsx("ul", {
					"aria-label": "Slices",
					className: "flex flex-col gap-1.5",
					children: slices.map((one) => import_jsx_runtime.jsx(PickRow, {
						detail: stageWord(one),
						mark: import_jsx_runtime.jsx(Ring, { stage: one.stage }),
						title: `#${one.slice.id} ${one.slice.title}`,
						onPick: () => {
							onSelect(`slice:${one.slice.ref}`);
						}
					}, one.slice.ref))
				})
			}),
			node.tasks?.length ? import_jsx_runtime.jsx(Group, {
				count: node.tasks.length,
				title: "Tasks",
				children: import_jsx_runtime.jsx(TaskPicks, {
					slice: null,
					tasks: node.tasks,
					onPick: ({ id }) => {
						onSelect(`task:${id}`);
					}
				})
			}) : null,
			hasSummaryReference?.(`plan:${node.name}`) === false ? null : import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/plan", {
					project: project.id,
					plan: node.name
				}),
				children: "Open plan"
			})
		]
	});
}
function TaskCard({ subject: { task, slice, plan }, zone, onSelect, onClose, liveLabel }) {
	const { at, now } = useMoment();
	const child = useVerifiedChild(task);
	const { word, detail } = taskState(task, at);
	const [start, end] = [timeOf(task.startedAt), timeOf(task.endedAt)];
	const provider = providerOf(task);
	return import_jsx_runtime.jsxs(Frame, {
		place: plan === null ? import_jsx_runtime.jsx(Crumb, {
			onPress: () => {
				onSelect("sessions");
			},
			children: liveLabel === void 0 ? "Ad-hoc sessions" : "Project-level reports"
		}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Crumb, {
			onPress: () => {
				onSelect(`plan:${plan.name}`);
			},
			children: plan.plan.title
		}), slice === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [step, import_jsx_runtime.jsx(Crumb, {
			onPress: () => {
				onSelect(`slice:${slice.slice.ref}`);
			},
			children: `#${slice.slice.id}${liveLabel === void 0 ? " " + slice.slice.title : ""}`
		})] })] }),
		title: taskName(task, slice?.slice ?? null),
		onClose,
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "flex items-center gap-1.5",
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider }),
					import_jsx_runtime.jsx("b", {
						className: "font-semibold",
						children: word
					}),
					detail === null ? null : import_jsx_runtime.jsxs("span", {
						className: "font-mono text-xs text-sub",
						children: ["· ", detail]
					})
				]
			}),
			child && import_jsx_runtime.jsx("p", {
				className: "text-xs text-sub",
				children: "Verified subagent"
			}),
			import_jsx_runtime.jsx(QuietCallout, {
				tasks: [task],
				zone
			}),
			task.evidence === "unverified" ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim",
				children: "Nothing confirms what this task says, so it does not count as running."
			}) : null,
			task.note === null ? null : import_jsx_runtime.jsx(Group, {
				title: "Last checkpoint",
				children: import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx(Checkpoint, {
					task,
					zone
				}) })
			}),
			import_jsx_runtime.jsxs(Facts, { children: [
				import_jsx_runtime.jsx(Fact, {
					name: "Role",
					children: task.role
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Model",
					children: task.model === null ? null : modelName(task.model)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Agent",
					children: provider === "other" ? null : providerName(provider)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Machine",
					children: liveLabel === void 0 ? null : taskMachineLabel(task)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Started",
					children: start === null ? liveLabel === void 0 || word !== "Running" ? null : "Unknown" : timeWords(start, now, zone)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Ended",
					children: end === null ? null : timeWords(end, now, zone)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Reported by",
					children: task.recorded && task.reporter !== task.machine ? task.reporter ?? null : null
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Last confirmed",
					children: task.recorded && end === null ? timeWords(task.recorded.lastAt, now, zone) : null
				})
			] }),
			task.rationale === null ? null : import_jsx_runtime.jsx(Group, {
				title: "Why this model",
				children: import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: task.rationale
				})
			}),
			task.learning === null ? null : import_jsx_runtime.jsxs(Group, {
				title: "Learned",
				children: [import_jsx_runtime.jsx("p", { children: task.learning.summary }), task.learning.detail === null ? null : import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: task.learning.detail
				})]
			})
		]
	});
}
function MilestoneCard({ subject: { pin }, pins, timeline, plan: only, zone, onSelect, onClose }) {
	const now = useMoving(({ now }) => now);
	const others = useMoving(({ window }) => cluster(milestonesIn(pins, window, only), window).find(({ items }) => items.some(({ id }) => id === pin.id))?.items.map(({ id }) => id).join("\n") ?? "").split("\n").flatMap((id) => id === pin.id ? [] : pins.find((one) => one.id === id) ?? []);
	const plan = timeline.plans.find(({ name }) => name === pin.plan);
	const node = timeline.plans.flatMap(({ slices }) => slices).find(({ slice }) => slice.ref === pin.sliceRef);
	const pr = node?.slice.prs.find(({ number }) => number === pin.prNumber);
	return import_jsx_runtime.jsxs(Frame, {
		place: "Milestone",
		title: pinName(pin),
		onClose,
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "flex items-center gap-1.5 text-sub",
				children: [import_jsx_runtime.jsx(PinMark, { kind: pin.kind }), timeWords(pin.time, now, zone)]
			}),
			pr === void 0 ? null : import_jsx_runtime.jsx(Facts, { children: import_jsx_runtime.jsx(Fact, {
				name: "Pull request",
				children: import_jsx_runtime.jsx(PullRequest, { ...pr })
			}) }),
			node === void 0 ? null : import_jsx_runtime.jsx(Group, {
				title: "Slice",
				children: import_jsx_runtime.jsx("ul", { children: import_jsx_runtime.jsx(PickRow, {
					detail: stageWord(node),
					mark: import_jsx_runtime.jsx(Ring, { stage: node.stage }),
					title: `#${node.slice.id} ${node.slice.title}`,
					onPick: () => {
						onSelect(`slice:${node.slice.ref}`);
					}
				}) })
			}),
			plan === void 0 ? null : import_jsx_runtime.jsx(Group, {
				title: "Plan",
				children: import_jsx_runtime.jsx("ul", { children: import_jsx_runtime.jsx(PickRow, {
					detail: null,
					mark: null,
					title: plan.plan.title,
					onPick: () => {
						onSelect(`plan:${plan.name}`);
					}
				}) })
			}),
			others.length === 0 ? null : import_jsx_runtime.jsx(Group, {
				count: others.length,
				title: "At the same mark",
				children: import_jsx_runtime.jsx("ul", {
					"aria-label": "At the same mark",
					className: "flex flex-col gap-1.5",
					children: others.map((one) => import_jsx_runtime.jsx(PickRow, {
						detail: timeWords(one.time, now, zone),
						mark: import_jsx_runtime.jsx(PinMark, { kind: one.kind }),
						title: pinName(one),
						onPick: () => {
							onSelect(`milestone:${one.id}`);
						}
					}, one.id))
				})
			})
		]
	});
}
var MOST = 8;
function More({ count }) {
	return count <= 0 ? null : import_jsx_runtime.jsxs("p", {
		className: "text-xs text-dim",
		children: [
			"And ",
			count,
			" more in the chart."
		]
	});
}
function SessionsCard({ subject: { others: { tasks, sessions, unlinked, running, providers, lastAt, waits } }, onSelect, onClose, liveLabel, zone }) {
	const at = useMoving(({ at }) => at);
	return import_jsx_runtime.jsxs(Frame, {
		place: "Outside the plans",
		title: liveLabel === void 0 ? "Ad-hoc sessions" : "Project-level reports",
		onClose,
		children: [
			liveLabel !== void 0 ? null : import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Work that belongs to no slice: sessions that were only observed, and tasks that name no slice of this project."
			}),
			import_jsx_runtime.jsxs(Facts, { children: [
				import_jsx_runtime.jsx(Fact, {
					name: liveLabel === void 0 ? "Running now" : "Verified running",
					children: running
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Sessions",
					children: sessions
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Tasks without a slice",
					children: unlinked
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Agents",
					children: providers.map(providerName).join(", ")
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Last one ended",
					children: lastAt === null ? null : `${duration(at - lastAt)} ago`
				})
			] }),
			waits?.length ? import_jsx_runtime.jsx(Group, {
				title: "Reported waits",
				children: import_jsx_runtime.jsx("ul", { children: waits.map((wait) => import_jsx_runtime.jsxs("li", {
					className: "text-sub",
					children: [
						machineWaitWord(wait.state),
						" · ",
						wait.sliceRef,
						" · ",
						import_jsx_runtime.jsx("bdi", { children: wait.machine }),
						" · ",
						timeWords(wait.at, at, zone)
					]
				}, wait.id)) })
			}) : null,
			tasks.length === 0 ? null : import_jsx_runtime.jsxs(Group, {
				title: liveLabel === void 0 ? "Latest" : "Current work",
				children: [import_jsx_runtime.jsx(TaskPicks, {
					slice: null,
					tasks: tasks.slice(0, MOST),
					onPick: ({ id }) => {
						onSelect(`task:${id}`);
					}
				}), import_jsx_runtime.jsx(More, { count: tasks.length - MOST })]
			})
		]
	});
}
var GONE = {
	slice: {
		title: "This slice is not in the project",
		why: "It was removed or renamed in its plan, or the link is wrong."
	},
	plan: {
		title: "This plan is not in the project",
		why: "It was removed or renamed, or the link is wrong."
	},
	task: {
		title: "This task is not on the dashboard",
		why: "Old tasks are cleared after a while, or the link is wrong."
	},
	milestone: {
		title: "This milestone is not in the project",
		why: "Its pull request or its plan changed, or the link is wrong."
	},
	sessions: {
		title: "There are no ad-hoc sessions",
		why: "Old ones are cleared after a while."
	}
};
function GoneCard({ subject: { what, name }, onClose }) {
	const { title, why } = GONE[what];
	return import_jsx_runtime.jsx(Frame, {
		place: name === null ? "Nothing to show" : import_jsx_runtime.jsx("span", {
			className: "font-mono",
			children: name
		}),
		title,
		onClose,
		children: import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: why
		})
	});
}
var TILES = [
	[
		"running",
		"text-mint",
		"running"
	],
	[
		"waiting",
		"text-amber",
		"waiting"
	],
	[
		"inReview",
		"text-violet",
		"in review"
	],
	[
		"merged",
		"text-merged",
		"merged"
	]
];
function Overview({ project, timeline, inbox, plan, zone, onSelect, liveLabel }) {
	const { at, now, paused } = useMoment();
	const { counts, gaps, needsAttention, latestMerges } = import_react.useMemo(() => rightNow(project, timeline, inbox, plan, liveLabel !== void 0), [
		project,
		timeline,
		inbox,
		plan,
		liveLabel
	]);
	const pick = ({ slice }) => () => {
		onSelect(`slice:${slice.ref}`);
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("p", {
			className: "text-xs text-sub",
			children: [project.plans.find(({ name }) => name === plan)?.title ?? project.name, " · overview"]
		}),
		import_jsx_runtime.jsx("h2", {
			className: "text-[0.9375rem]/snug font-bold",
			children: paused ? `At ${timeWords(at, now, zone)}` : "Right now"
		}),
		import_jsx_runtime.jsx("ul", {
			"aria-label": "Counts",
			className: "grid grid-cols-4 gap-1.5",
			children: TILES.map(([name, color, words]) => import_jsx_runtime.jsxs("li", {
				className: "flex flex-col rounded-lg border border-edge bg-panel px-2 py-1.5",
				children: [import_jsx_runtime.jsx("b", {
					className: `font-mono text-base font-bold ${color}`,
					children: counts[name] === null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						children: countWords(null)
					}), import_jsx_runtime.jsx("span", {
						className: "sr-only",
						children: "Unknown number"
					})] }) : countWords(counts[name])
				}), import_jsx_runtime.jsx("span", {
					className: "text-2xs text-sub",
					children: words
				})]
			}, name))
		}),
		liveLabel === void 0 ? null : import_jsx_runtime.jsx("p", {
			className: "text-xs text-sub",
			children: liveLabel
		}),
		gaps.length === 0 ? null : import_jsx_runtime.jsxs("p", {
			className: "text-xs text-amber",
			children: [
				"There may be more in ",
				project.name,
				": ",
				sentence(gaps.map(gapWords)),
				"."
			]
		}),
		needsAttention.length === 0 ? null : import_jsx_runtime.jsxs(Group, {
			title: "Needs attention",
			children: [import_jsx_runtime.jsx("ul", {
				"aria-label": "Needs attention",
				className: "flex flex-col gap-1.5",
				children: needsAttention.slice(0, MOST).map((node) => import_jsx_runtime.jsx(PickRow, {
					detail: [node.stage === "review" ? "review" : "waiting", ...node.since === null ? [] : [duration(at - node.since)]].join(" "),
					mark: import_jsx_runtime.jsx(Ring, { stage: node.stage }),
					title: node.slice.title,
					onPick: pick(node)
				}, node.slice.ref))
			}), import_jsx_runtime.jsx(More, { count: needsAttention.length - MOST })]
		}),
		latestMerges.length === 0 ? null : import_jsx_runtime.jsx(Group, {
			title: "Recent merges",
			children: import_jsx_runtime.jsx("ul", {
				"aria-label": "Recent merges",
				className: "flex flex-col gap-1.5",
				children: latestMerges.map((node) => import_jsx_runtime.jsx(PickRow, {
					detail: node.mergedAt === null ? null : `${duration(at - node.mergedAt)} ago`,
					mark: import_jsx_runtime.jsx(Ring, { stage: node.stage }),
					title: node.slice.title,
					onPick: pick(node)
				}, node.slice.ref))
			})
		}),
		import_jsx_runtime.jsx("p", {
			className: "text-xs text-dim",
			children: "Select any row to inspect it."
		})
	] });
}
function sentence(parts) {
	return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`;
}
// client/timeline/legend.ts
var PROVIDERS = [
	"claude",
	"codex",
	"antigravity"
];
function legendOf({ plans, others }, mode, colors, nameOf) {
	const segments = plans.flatMap(({ slices }) => slices.flatMap((slice) => slice.segments));
	const phases = new Set(segments.map(({ phase }) => phase));
	const solid = (name, color) => ({
		name,
		color,
		look: "solid"
	});
	const some = (entry, isThere) => isThere ? [entry] : [];
	const has = (phase) => phases.has(phase);
	const byMode = () => {
		if (mode === "status") return [
			solid("Planning", PHASE_COLORS.planning),
			solid("Building", PHASE_COLORS.implementation),
			solid("Reviewing", PHASE_COLORS.review)
		];
		if (mode === "plan") return plans.map(({ node }) => solid(node.plan.title, colors.get(node.name) ?? "var(--color-dim)"));
		const used = new Set([...segments.filter(({ phase }) => phase !== "failed").flatMap(({ runs }) => runs.map(({ provider }) => provider)), ...others?.providers ?? []]);
		return [...PROVIDERS.filter((provider) => used.has(provider)).map((provider) => solid(nameOf(provider), PROVIDER_COLORS[provider])), ...some(solid("Not known", UNKNOWN_COLOR), used.has("other"))];
	};
	return [
		...byMode(),
		...some({
			name: "Queued",
			color: PHASE_COLORS.queued,
			look: "dashed"
		}, has("queued")),
		...some({
			name: "Unknown",
			color: UNKNOWN_COLOR,
			look: "outlined"
		}, plans.some((plan) => plan.slices.some((slice) => slice.stage === "unknown"))),
		...some({
			name: "Failed",
			color: PHASE_COLORS.failed,
			look: "low"
		}, has("failed")),
		...some({
			name: "Ad-hoc session",
			color: SESSION_COLOR,
			look: "dot"
		}, mode !== "model" && (others?.sessions ?? 0) > 0),
		...some(solid("No plan", UNKNOWN_COLOR), mode === "plan" && (others?.unlinked ?? 0) > 0),
		{
			name: "Waiting",
			color: PHASE_COLORS.waiting,
			look: "hatched"
		},
		{
			name: "Merged",
			color: PHASE_COLORS.merged,
			look: "diamond"
		},
		{
			name: "Running now",
			color: PHASE_COLORS.implementation,
			look: "live"
		},
		...some({
			name: "Quiet for long",
			color: PHASE_COLORS.waiting,
			look: "quiet"
		}, segments.some(({ isQuiet }) => isQuiet))
	];
}
// client/timeline/bars.tsx
function SliceLane({ node, mode, planColor, room = "wide" }) {
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [
			piecesOf(node, mode, planColor).map((piece) => import_jsx_runtime.jsx(Bar, {
				node,
				piece,
				room
			}, piece.from)),
			node.mergedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: node.mergedAt }),
			import_jsx_runtime.jsx(LaneHint, { node })
		]
	});
}
function Bar({ piece, node = null, room = "wide", size = null, lane }) {
	const { span } = usePlace();
	const cut = useMoving(({ window, at }) => cutOf(piece, window, at));
	if (cut === "outside") return null;
	const cap = cut.includes("end") ? null : piece.cap;
	return import_jsx_runtime.jsx("i", {
		className: `tl-bar tl-${piece.look} ${size === null ? "" : `tl-${size}`}`,
		"data-cap": cap,
		"data-cut": cut,
		"data-ends": `${piece.isFirst ? "first" : ""} ${piece.isLast ? "last" : ""}`,
		"data-phase": piece.phase,
		style: {
			"--c": piece.color,
			...span(piece),
			...lane
		},
		children: node === null ? null : import_jsx_runtime.jsx(BarLabel, {
			node,
			piece,
			room
		})
	});
}
function BarLabel({ node, piece, room }) {
	const label = useMoving(({ window, at }) => labelOf(node, piece, window, at, room));
	return label === "" ? null : import_jsx_runtime.jsx("b", { children: label });
}
function Diamond({ time }) {
	const { point } = usePlace();
	return useMoving(({ window }) => time >= window.from && time <= window.to) ? import_jsx_runtime.jsx("i", {
		className: "tl-diamond",
		style: point(time)
	}) : null;
}
function LaneHint({ node }) {
	const side = useMoving(({ window, at }) => hintOf(node, window, at)?.side ?? null);
	const text = useMoving(({ window, at }) => hintOf(node, window, at)?.text ?? null);
	return side === null ? null : import_jsx_runtime.jsx("span", {
		className: "tl-hint",
		"data-unknown": node.stage === "unknown",
		"data-side": side,
		children: text
	});
}
function PlanPreview({ slices, completedAt, mode, planColor }) {
	const lanes = useMoving(({ window, at }) => previewLanes(slices, window, at).lanes.map(({ slice }) => slice.ref).join(" ")).split(" ").flatMap((ref) => slices.find(({ slice }) => slice.ref === ref) ?? []);
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [
			lanes.map((node, index) => piecesOf(node, mode, planColor).map((piece) => import_jsx_runtime.jsx(Bar, {
				lane: { "--lane": index - (lanes.length - 1) / 2 },
				piece,
				size: "mini"
			}, `${node.slice.ref} ${String(piece.from)}`))),
			completedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: completedAt }),
			lanes.length === 0 && completedAt === null ? import_jsx_runtime.jsx("span", {
				className: "tl-hint",
				"data-side": "start",
				children: "No activity in this window"
			}) : null
		]
	});
}
function PlanLine({ slices, completedAt, live = false }) {
	const segments = slices.flatMap((node) => node.segments);
	const spans = live ? uniteSpans(segments) : [{
		from: Math.min(...segments.map(({ from }) => from)),
		to: Math.max(...segments.map(({ to }) => to))
	}];
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [spans.map((span) => import_jsx_runtime.jsx(Hairline, { span }, span.from)), completedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: completedAt })]
	});
}
function Hairline({ span }) {
	const { span: place } = usePlace();
	return useMoving(({ window, at }) => isInside(span, window, at)) ? import_jsx_runtime.jsx("i", {
		className: "tl-bar tl-hairline",
		style: place(span)
	}) : null;
}
function TaskLane({ task, mode, planColor }) {
	const phase = phaseOf(task);
	const cap = !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
	const work = workSpansOf(task);
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [
			work.map((span) => import_jsx_runtime.jsx(Bar, {
				piece: {
					...span,
					phase,
					cap: span.to === 1e400 ? cap : null,
					color: taskColor(task, mode, planColor),
					look: phase === "failed" ? "low" : "solid",
					isFirst: true,
					isLast: true,
					since: span.from
				},
				size: "thin"
			}, span.from)),
			task.recorded?.waits.map((wait) => import_jsx_runtime.jsx(Bar, {
				size: "thin",
				piece: {
					...wait,
					phase: wait.state === "queued" ? "queued" : "waiting",
					cap: null,
					color: wait.state === "queued" ? PHASE_COLORS.queued : PHASE_COLORS.waiting,
					look: wait.state === "queued" ? "dashed" : "hatched",
					isFirst: true,
					isLast: true,
					since: wait.from
				}
			}, `wait-${String(wait.from)}`)),
			task.recorded?.points.filter((time) => !work.some((span) => span.from <= time && time <= span.to)).map((time) => import_jsx_runtime.jsx(Observation, { time }, time))
		]
	});
}
function Observation({ time }) {
	const { point } = usePlace();
	return useMoving(({ window, at }) => time >= window.from && time <= Math.min(window.to, at)) ? import_jsx_runtime.jsx("i", {
		className: "tl-observation",
		style: point(time)
	}) : null;
}
function BlipLane({ tasks, mode }) {
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: tasks.map((task) => import_jsx_runtime.jsx(Blip, {
			mode,
			task
		}, task.id))
	});
}
function Blip({ task, mode }) {
	return workSpansOf(task).map((span) => import_jsx_runtime.jsx(WorkBlip, {
		task,
		mode,
		span
	}, span.from));
}
function WorkBlip({ task, mode, span }) {
	const { span: place } = usePlace();
	if (!useMoving(({ window, at }) => isInside(span, window, at))) return null;
	const cap = span.to !== 1e400 || !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
	return import_jsx_runtime.jsx("i", {
		className: "tl-bar tl-blip",
		"data-cap": cap,
		"data-kind": isSession(task) ? "session" : "task",
		style: {
			"--c": taskColor(task, mode, UNKNOWN_COLOR),
			...place(span)
		}
	});
}
function WaitLane({ from }) {
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: import_jsx_runtime.jsx(Bar, {
			piece: {
				from,
				to: 1e400,
				phase: "waiting",
				cap: null,
				color: "var(--color-amber)",
				look: "hatched",
				isFirst: true,
				isLast: true,
				since: from
			},
			size: "thin"
		})
	});
}
// client/timeline/rows.tsx
var Rows = import_react.memo(function Rows({ shown, opened, selected, color, zone, layout, planColors, projectLabels, live = false }) {
	const { others, plans } = shown;
	const colorOf = (plan) => planColors.get(plan) ?? "var(--color-dim)";
	const group = others === null ? null : import_jsx_runtime.jsx(OthersGroup, {
		live,
		isOpen: opened["sessions"] ?? (live || others.running > 0),
		mode: color,
		others,
		selected,
		zone
	}, "others");
	const isFirst = !live && others !== null && others.running > 0;
	const sliceRows = (nodes, isFlat) => nodes.map((node) => import_jsx_runtime.jsx(SliceRow$1, {
		isFlat,
		isOpen: opened[`slice:${node.slice.ref}`] ?? isOpenAtFirst(node),
		isSelected: nameIn(selected, "slice") === node.slice.ref,
		mode: color,
		node,
		planColor: colorOf(node.slice.plan),
		area: isFlat ? projectLabels?.get(node.slice.plan) ?? null : null,
		selectedTask: node.tasks.find(({ id }) => id === nameIn(selected, "task"))?.id ?? null,
		zone
	}, node.slice.ref));
	const planGroup = (plan, includeSlices) => import_jsx_runtime.jsxs(PlanGroup$1, {
		live,
		isOpen: opened[`plan:${plan.node.name}`] ?? true,
		isSelected: nameIn(selected, "plan") === plan.node.name,
		mode: color,
		plan,
		planColor: colorOf(plan.node.name),
		area: projectLabels?.get(plan.node.name) ?? null,
		children: [includeSlices ? sliceRows(plan.slices, false) : null, plan.node.tasks?.map((task) => import_jsx_runtime.jsx(TaskRow, {
			live,
			task,
			depth: 1,
			isSelected: nameIn(selected, "task") === task.id,
			mode: color,
			planColor: colorOf(plan.node.name),
			sliceTitle: null
		}, task.id))]
	}, plan.node.name);
	return import_jsx_runtime.jsxs("ul", {
		"aria-label": layout === "flat" ? "Slices" : "Plans",
		className: "relative",
		children: [
			isFirst ? group : null,
			layout === "flat" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [sliceRows(flatSlices(shown), true), plans.filter((plan) => plan.node.tasks?.length).map((plan) => planGroup(plan, false))] }) : plans.map((plan) => planGroup(plan, true)),
			isFirst ? null : group
		]
	});
});
function isOpenAtFirst(node) {
	return (node.live === true || node.isRunning) && hasSliceRows(node);
}
function foldedIn({ live, slice, tasks }) {
	return live && slice.title === slice.ref ? null : foldedTask(slice, tasks);
}
function hasSliceRows(node) {
	return node.tasks.length > 0 && foldedIn(node) === null || node.live === true && (node.machineWaits?.length ?? 0) > 0;
}
function openable({ plans, others }) {
	return [...plans.flatMap(({ node, slices }) => [`plan:${node.name}`, ...slices.filter(hasSliceRows).map(({ slice }) => `slice:${slice.ref}`)]), ...others === null ? [] : ["sessions"]];
}
function rowWith(task, { plans, others }) {
	const isIt = ({ id }) => id === task;
	if (others?.tasks.some(isIt) === true) return "sessions";
	const plan = plans.find(({ node }) => node.tasks?.some(isIt));
	if (plan) return `plan:${plan.node.name}`;
	const node = plans.flatMap(({ slices }) => slices).find((node) => node.tasks.some(isIt) && foldedIn(node) === null);
	return node === void 0 ? null : `slice:${node.slice.ref}`;
}
function Row({ item, isSelected, isMarked = isSelected, title, below, mark = null, depth, look, toggle = null, lane, status, children = null }) {
	const id = import_react.useId();
	const isTask = look === "task";
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid tl-row",
		"data-look": look,
		"data-selected": isMarked,
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex min-w-0 items-center gap-2",
				style: { paddingLeft: `calc(${String(depth)} * var(--tl-indent, 1.25rem))` },
				children: [
					toggle === null ? import_jsx_runtime.jsx("span", { className: "w-5 flex-none" }) : import_jsx_runtime.jsx("button", {
						"aria-controls": toggle.isOpen ? toggle.controls : void 0,
						"aria-expanded": toggle.isOpen,
						"aria-label": toggle.name,
						className: "tl-chevron",
						"data-toggle": item,
						type: "button",
						children: import_jsx_runtime.jsx("svg", {
							"aria-hidden": "true",
							viewBox: "0 0 10 10",
							children: import_jsx_runtime.jsx("path", { d: "M3.5 1.5 7 5 3.5 8.5" })
						})
					}),
					mark,
					import_jsx_runtime.jsxs("div", {
						className: isTask ? "flex min-w-0 items-baseline gap-1.5" : "min-w-0 flex-1",
						children: [import_jsx_runtime.jsx("button", {
							"aria-describedby": `${id}-status`,
							"aria-pressed": isSelected,
							className: "tl-select",
							"data-select": item,
							title,
							type: "button",
							children: title
						}), import_jsx_runtime.jsx("div", {
							className: look === "plan" ? "text-2xs text-sub" : "truncate text-2xs text-dim",
							children: below
						})]
					})
				]
			}),
			lane,
			import_jsx_runtime.jsx("div", {
				className: "flex min-w-0 flex-col items-end gap-0.5 pr-0.5 text-right",
				id: `${id}-status`,
				children: status
			}),
			children
		]
	});
}
function PlanGroup$1({ plan: { node, slices }, isOpen, isSelected, mode, planColor, live, children, area }) {
	const id = import_react.useId();
	const { plan, name, isComplete, completedAt, merged } = node;
	const total = node.slices.length;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-group",
		children: [import_jsx_runtime.jsx(Row, {
			below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				area === null ? null : import_jsx_runtime.jsxs("span", { children: [area, " · "] }),
				breakdown(node),
				isOpen ? null : import_jsx_runtime.jsx(LeftOut, { slices })
			] }),
			depth: 0,
			isSelected,
			item: `plan:${name}`,
			lane: isOpen ? import_jsx_runtime.jsx(PlanLine, {
				completedAt,
				slices,
				live
			}) : import_jsx_runtime.jsx(PlanPreview, {
				completedAt,
				mode,
				planColor,
				slices
			}),
			look: "plan",
			status: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Pips, { slices: node.slices }), import_jsx_runtime.jsxs("span", {
				className: "text-2xs text-dim",
				children: [
					isComplete ? "Complete · " : "",
					merged,
					"/",
					total,
					" merged"
				]
			})] }),
			title: plan.title,
			toggle: {
				name: `Slices of ${plan.title}`,
				isOpen,
				controls: id
			}
		}), isOpen ? import_jsx_runtime.jsx("ul", {
			"aria-label": `Slices of ${plan.title}`,
			id,
			children
		}) : null]
	});
}
function LeftOut({ slices }) {
	const left = useMoving(({ window, at }) => previewLanes(slices, window, at).left);
	return left === 0 ? null : ` · ${String(left)} more not drawn`;
}
var SliceRow$1 = import_react.memo(function SliceRow({ node, isFlat, isOpen, isSelected, selectedTask, mode, planColor, zone, area }) {
	const id = import_react.useId();
	const { slice, stage, tasks } = node;
	const depth = isFlat ? 0 : 1;
	const folded = foldedIn(node);
	const taskRows = folded === null ? tasks : [];
	const hasRows = taskRows.length > 0 || node.live === true && (node.machineWaits?.length ?? 0) > 0;
	return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsx(Row, {
		below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsxs("span", {
				className: "font-mono text-sub",
				children: [isFlat ? slice.ref : `#${slice.id}`, isFlat && area !== null ? ` · ${area}` : ""]
			}),
			taskRows.length > 0 ? ` · ${String(taskRows.length)} ${taskRows.length === 1 ? "task" : "tasks"}` : null,
			[...new Set(taskRows.map(taskMachineLabel).filter((label) => label !== null))].map((machine) => import_jsx_runtime.jsxs("span", { children: [" · ", import_jsx_runtime.jsx("bdi", { children: machine })] }, machine)),
			folded === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				" · ",
				import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(folded) }),
				" ",
				[
					folded.model === null ? null : modelName(folded.model),
					folded.role,
					taskMachineLabel(folded)
				].filter((part) => part !== null).join(" · ")
			] }),
			import_jsx_runtime.jsx(Alarm, { node })
		] }),
		depth,
		isMarked: isSelected || selectedTask !== null && folded?.id === selectedTask,
		isSelected,
		item: `slice:${slice.ref}`,
		lane: import_jsx_runtime.jsx(SliceLane, {
			mode,
			node,
			planColor
		}),
		look: "slice",
		mark: import_jsx_runtime.jsx(Ring, { stage }),
		status: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
			className: "text-2xs font-semibold",
			style: { color: STAGE_COLORS[stage] },
			children: stageWord(node)
		}), import_jsx_runtime.jsx(Detail, { node })] }),
		title: slice.title,
		toggle: !hasRows ? null : {
			name: `Tasks of ${slice.title}`,
			isOpen,
			controls: id
		},
		children: import_jsx_runtime.jsx("span", {
			className: "sr-only",
			children: phasesInWords(node, zone)
		})
	}), isOpen && hasRows ? import_jsx_runtime.jsxs("ul", {
		"aria-label": `Tasks of ${slice.title}`,
		id,
		children: [taskRows.map((task) => import_jsx_runtime.jsx(TaskRow, {
			live: node.live === true,
			depth: isFlat ? 1 : 2,
			isSelected: task.id === selectedTask,
			mode,
			planColor,
			sliceTitle: node.live ? null : slice.title,
			task
		}, task.id)), node.live ? import_jsx_runtime.jsx(WaitRows, {
			waits: node.machineWaits,
			depth: isFlat ? 1 : 2
		}) : null]
	}) : null] });
});
function Detail({ node }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: useMoving(({ at }) => statusDetail(node, at))
	});
}
function Alarm({ node }) {
	const words = useMoving(({ at }) => quietWords(node.tasks, at) ?? (node.stage === "waiting" && isLongWait(node.segments, at) ? "a long wait" : null));
	return words === null ? null : import_jsx_runtime.jsxs("span", {
		className: "font-semibold text-amber",
		children: [" · ", words]
	});
}
var TaskRow = import_react.memo(function TaskRow({ task, sliceTitle, depth, isSelected, mode, planColor, live = false }) {
	const model = task.model === null ? null : modelName(task.model);
	const isNamed = task.title !== sliceTitle;
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(Row, {
		below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [[
			model,
			isNamed ? task.role : null,
			taskMachineLabel(task)
		].filter((part) => part !== null).join(" · "), import_jsx_runtime.jsx(TaskAlarm, { task })] }),
		depth,
		isSelected,
		item: `task:${task.id}`,
		lane: import_jsx_runtime.jsx(TaskLane, {
			mode,
			planColor,
			task
		}),
		look: "task",
		mark: import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) }),
		status: import_jsx_runtime.jsx(TaskDetail, {
			task,
			live
		}),
		title: isNamed ? task.title : task.role
	}) });
});
function TaskDetail({ task, live }) {
	const text = useMoving(({ at }) => taskStatus(task, at));
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: live && isRunning(task) && task.startedAt === null ? "Start time unknown" : text
	});
}
function TaskAlarm({ task }) {
	const words = useMoving(({ at }) => quietWords([task], at));
	return words === null ? null : import_jsx_runtime.jsxs("span", {
		className: "font-semibold text-amber",
		children: [" · ", words]
	});
}
function OthersGroup({ others, isOpen, selected, mode, live }) {
	const id = import_react.useId();
	const { tasks, sessions, unlinked, running } = others;
	const waits = others.waits?.length ?? 0;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-group",
		children: [import_jsx_runtime.jsx(Row, {
			below: live ? `${String(tasks.length)} work ${tasks.length === 1 ? "report" : "reports"} · ${String(waits)} ${waits === 1 ? "wait" : "waits"}` : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				sessions,
				" ",
				sessions === 1 ? "session" : "sessions",
				unlinked === 0 ? null : ` · ${String(unlinked)} unlinked`
			] }),
			depth: 0,
			isSelected: selected === "sessions",
			item: "sessions",
			lane: import_jsx_runtime.jsx(BlipLane, {
				mode,
				tasks
			}),
			look: "plan",
			status: live ? import_jsx_runtime.jsx("span", {
				className: "text-2xs text-sub",
				children: "Project-level"
			}) : running > 0 ? import_jsx_runtime.jsxs("span", {
				className: "text-2xs font-semibold text-mint",
				children: ["Active · ", running]
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
				className: "text-2xs font-semibold text-dim",
				children: "Idle"
			}), import_jsx_runtime.jsx(LastUse, { at: others.lastAt })] }),
			title: live ? "Project-level reports" : "Ad-hoc sessions",
			toggle: {
				name: live ? "Project-level work and waits" : "Ad-hoc sessions and tasks",
				isOpen,
				controls: id
			}
		}), isOpen ? import_jsx_runtime.jsxs("ul", {
			"aria-label": "Ad-hoc sessions and tasks",
			id,
			children: [import_jsx_runtime.jsx(TaskRows, {
				depth: 1,
				live,
				mode,
				selected,
				tasks
			}), import_jsx_runtime.jsx(WaitRows, {
				waits: others.waits,
				depth: 1
			})]
		}) : null]
	});
}
function LastUse({ at: last }) {
	const words = useMoving(({ at }) => last === null ? null : `last ${duration(at - last)} ago`);
	return words === null ? null : import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: words
	});
}
function TaskRows({ tasks, depth, mode, selected, live = false }) {
	return tasks.map((task) => import_jsx_runtime.jsx(TaskRow, {
		live,
		depth,
		isSelected: nameIn(selected, "task") === task.id,
		mode,
		planColor: UNKNOWN_COLOR,
		sliceTitle: null,
		task
	}, task.id));
}
var TasksOnly = import_react.memo(function TasksOnly({ tasks, mode, selected }) {
	const running = tasks.filter(isRunning);
	const earlier = tasks.filter((task) => !isRunning(task));
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [running.length === 0 ? import_jsx_runtime.jsx("p", {
		className: "relative px-3 py-3 text-sub",
		children: "Nothing runs right now."
	}) : import_jsx_runtime.jsx("ul", {
		"aria-label": "Running",
		className: "relative",
		children: import_jsx_runtime.jsx(TaskRows, {
			depth: 0,
			mode,
			selected,
			tasks: running
		})
	}), earlier.length === 0 ? null : import_jsx_runtime.jsxs("details", {
		className: "relative border-t border-edge",
		open: earlier.some(({ id }) => id === nameIn(selected, "task")) || void 0,
		children: [import_jsx_runtime.jsxs("summary", {
			className: "px-3 py-2 font-medium text-sub hover:text-ink",
			children: [
				"Earlier (",
				earlier.length,
				")"
			]
		}), import_jsx_runtime.jsx("ul", {
			"aria-label": "Earlier",
			children: import_jsx_runtime.jsx(TaskRows, {
				depth: 0,
				mode,
				selected,
				tasks: earlier
			})
		})]
	})] });
});
function WaitRows({ waits, depth }) {
	return waits?.map((wait) => import_jsx_runtime.jsxs("li", {
		className: "tl-grid tl-row",
		"data-look": "task",
		children: [import_jsx_runtime.jsxs("div", {
			className: "min-w-0 truncate text-compact",
			style: { paddingLeft: `calc(${String(depth)} * var(--tl-indent, 1.25rem) + 1.75rem)` },
			children: [import_jsx_runtime.jsx("span", {
				className: "font-semibold text-amber",
				children: machineWaitWord(wait.state)
			}), import_jsx_runtime.jsxs("span", {
				className: "text-dim",
				children: [
					" · ",
					wait.sliceRef,
					" · ",
					import_jsx_runtime.jsx("bdi", { children: wait.machine })
				]
			})]
		}), import_jsx_runtime.jsx(WaitLane, { from: wait.at })]
	}, wait.id));
}
// client/timeline/toolbar.tsx
var RANGES$1 = [
	{
		value: "30m",
		label: "30m"
	},
	{
		value: "2h",
		label: "2h"
	},
	{
		value: "6h",
		label: "6h"
	},
	{
		value: "24h",
		label: "24h"
	}
];
var ZONES = [{
	value: "local",
	label: "Local"
}, {
	value: "utc",
	label: "UTC"
}];
var LAYOUTS = [{
	value: "plans",
	label: "By plan"
}, {
	value: "flat",
	label: "Flat"
}];
var COLORS = [
	{
		value: "status",
		label: "Status"
	},
	{
		value: "model",
		label: "Model"
	},
	{
		value: "plan",
		label: "Plan"
	}
];
function Toolbar({ view, onChange, onPan, merged, legend, notice, hasInspector, onInspector, sharedRanges }) {
	const { range, custom, zone, layout, color, showsMerged } = view;
	const isLive = custom === null;
	const ranges = sharedRanges === "recent" ? RANGES$1 : [...RANGES$1, sharedRanges === "with-72h" ? {
		value: "72h",
		label: "72h"
	} : {
		value: "all",
		label: "All"
	}];
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-2",
			children: [
				import_jsx_runtime.jsx(Choice, {
					label: "Range of time",
					options: ranges,
					value: range,
					onChange: (value) => {
						onChange({
							range: value,
							custom: null
						});
					}
				}),
				import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-0.5",
					children: [
						import_jsx_runtime.jsx(IconButton, {
							icon: "back",
							label: "Earlier",
							onClick: () => {
								onPan(-1);
							}
						}),
						import_jsx_runtime.jsx(Readout, { zone }),
						import_jsx_runtime.jsx(IconButton, {
							"aria-disabled": isLive,
							className: "aria-disabled:opacity-40",
							icon: "forward",
							label: "Later",
							onClick: () => {
								if (!isLive) onPan(1);
							}
						})
					]
				}),
				import_jsx_runtime.jsx(Choice, {
					label: "Time zone",
					options: ZONES,
					value: zone,
					onChange: (value) => {
						onChange({ zone: value });
					}
				}),
				import_jsx_runtime.jsx(LivePill, {
					isLive,
					onPress: () => {
						onChange({ custom: null });
					}
				}),
				import_jsx_runtime.jsxs("div", {
					className: "ml-auto flex flex-wrap items-center gap-2",
					children: [
						merged === null ? null : import_jsx_runtime.jsx(Choice, {
							label: "Order",
							options: LAYOUTS,
							value: layout,
							onChange: (value) => {
								onChange({ layout: value });
							}
						}),
						merged === null ? null : import_jsx_runtime.jsx(MergedToggle, {
							isPressed: showsMerged,
							onPress: () => {
								onChange({ showsMerged: !showsMerged });
							},
							children: merged
						}),
						import_jsx_runtime.jsx("button", {
							"aria-label": "Inspector",
							"aria-pressed": hasInspector,
							className: `${iconButtonClass} border border-edge aria-pressed:border-mint/30 aria-pressed:bg-mint/10 aria-pressed:text-mint`,
							title: hasInspector ? "Hide the inspector" : "Show the inspector",
							type: "button",
							onClick: () => {
								onInspector(!hasInspector);
							},
							children: import_jsx_runtime.jsxs("svg", {
								"aria-hidden": "true",
								className: "size-4 fill-none stroke-current stroke-[1.6]",
								viewBox: "0 0 16 16",
								children: [import_jsx_runtime.jsx("rect", {
									height: "11",
									rx: "2",
									width: "12",
									x: "2",
									y: "2.5"
								}), import_jsx_runtime.jsx("path", { d: "M10 2.5v11" })]
							})
						})
					]
				})
			]
		}),
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 pb-2 text-2xs text-sub",
			children: [
				import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					className: "label",
					children: "Color"
				}),
				import_jsx_runtime.jsx(Choice, {
					label: "Color",
					options: merged === null ? COLORS.slice(0, 2) : COLORS,
					value: color,
					onChange: (value) => {
						onChange({ color: value });
					}
				}),
				import_jsx_runtime.jsx(Legend, { entries: legend })
			]
		}),
		notice === null ? null : import_jsx_runtime.jsx("p", {
			className: "px-3 pb-2 text-2xs text-sub",
			children: notice
		})
	] });
}
function Legend({ entries }) {
	return import_jsx_runtime.jsx("ul", {
		"aria-label": "Legend",
		className: "flex flex-wrap items-center gap-x-3.5 gap-y-1",
		children: entries.map(({ name, color, look }) => import_jsx_runtime.jsxs("li", {
			className: "inline-flex items-center gap-1.5",
			children: [import_jsx_runtime.jsx("i", {
				"aria-hidden": "true",
				className: "tl-swatch",
				"data-look": look,
				style: { "--c": color }
			}), import_jsx_runtime.jsx("span", {
				className: "max-w-44 truncate",
				children: name
			})]
		}, `${look} ${name}`))
	});
}
function MergedToggle({ isPressed, onPress, children }) {
	return import_jsx_runtime.jsxs("button", {
		"aria-pressed": isPressed,
		className: "group inline-flex min-h-7.5 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-sub hover:border-edge-strong hover:text-ink\n        aria-pressed:border-merged/40 aria-pressed:bg-merged/12 aria-pressed:text-merged phone:min-h-12 phone:rounded-xl phone:bg-surface phone:text-sm phone:font-medium",
		type: "button",
		onClick: onPress,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "size-2 flex-none rotate-45 rounded-[1.5px] border-[1.5px] border-merged group-aria-pressed:bg-merged"
			}),
			"Merged ",
			import_jsx_runtime.jsx("span", {
				className: "font-mono text-2xs font-semibold phone:text-xs",
				children
			})
		]
	});
}
function Readout({ zone }) {
	const words = useMoving(({ window, now }) => windowWords(window, now, zone));
	const isLive = useMoving(({ window }) => window.isLive);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
		className: "px-1 font-mono text-xs",
		"data-readout": "",
		children: words
	}), import_jsx_runtime.jsx("span", {
		className: "sr-only",
		role: "status",
		children: isLive ? "" : words
	})] });
}
function LivePill({ isLive, onPress }) {
	const paused = useMoving(({ paused }) => paused);
	return import_jsx_runtime.jsxs("button", {
		"aria-pressed": isLive,
		className: `inline-flex min-h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${paused ? "border-edge bg-panel text-sub" : isLive ? "border-mint/30 bg-mint/10 text-mint" : "border-edge text-sub hover:text-ink"}`,
		title: paused ? "The bars stopped at the last update" : "Follow now",
		type: "button",
		onClick: onPress,
		children: [import_jsx_runtime.jsx(LiveDot, { isLive: isLive && !paused }), paused ? "Paused" : "Live"]
	});
}
function OpenAll({ onOpen, children }) {
	const look = "inline-grid size-5.5 place-items-center rounded-md text-sub hover:bg-hover hover:text-ink";
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("span", {
			className: "label",
			children
		}),
		import_jsx_runtime.jsx("button", {
			"aria-label": "Open all rows",
			className: look,
			title: "Open all rows",
			type: "button",
			onClick: () => {
				onOpen(true);
			},
			children: import_jsx_runtime.jsx("svg", {
				"aria-hidden": "true",
				className: "size-3.5 fill-none stroke-current stroke-[1.6]",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				viewBox: "0 0 14 14",
				children: import_jsx_runtime.jsx("path", { d: "M4 5.5 7 2.5l3 3M4 8.5l3 3 3-3" })
			})
		}),
		import_jsx_runtime.jsx("button", {
			"aria-label": "Close all rows",
			className: look,
			title: "Close all rows",
			type: "button",
			onClick: () => {
				onOpen(false);
			},
			children: import_jsx_runtime.jsx("svg", {
				"aria-hidden": "true",
				className: "size-3.5 fill-none stroke-current stroke-[1.6]",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				viewBox: "0 0 14 14",
				children: import_jsx_runtime.jsx("path", { d: "M4 2.5l3 3 3-3M4 11.5l3-3 3 3" })
			})
		})
	] });
}
// client/timeline/view.ts
var FIRST = {
	range: "30m",
	custom: null,
	layout: "plans",
	color: "status"
};
var views = hookstate({});
function useZone() {
	return useGeneral().timeZone;
}
var inspector = hookstate(true);
function useInspectorShown() {
	return [useHookstate(inspector).get(), (isShown) => {
		inspector.set(isShown);
	}];
}
var phone = hookstate({});
function usePhoneView() {
	const { openOnly } = useGeneral();
	return [{
		range: "2h",
		showsMerged: !openOnly,
		...useHookstate(phone).get({ noproxy: true })
	}, (changes) => {
		phone.merge(changes);
	}];
}
function useView$1(projectId, receiver = false) {
	const state = useHookstate(views);
	const { timeZone, openOnly } = useGeneral();
	const key = receiver ? "receiver:" + projectId : projectId;
	return [{
		...FIRST,
		...receiver && { range: "6h" },
		zone: timeZone,
		showsMerged: !openOnly,
		...state.nested(key).get({ noproxy: true })
	}, (changes) => {
		views.merge((all) => ({ [key]: {
			...all[key],
			...changes
		} }));
	}];
}
// client/timeline/chart.tsx
function Chart({ project: fullProject, inbox, plan, live, confirmedThrough, showProjectLabels = false }) {
	const isLive = live !== void 0;
	const narrow = useIsPhone();
	const [chosen, setView] = useView$1(fullProject.id, isLive);
	const [item, choose] = useSelection();
	const requested = live ? live.selected : item;
	const [opened, setOpened] = import_react.useState({});
	const [hasInspector, showInspector] = useInspectorShown();
	const panel = import_react.useRef(null);
	const hasPlans = fullProject.plans.length > 0;
	const rangeChoice = live && !live.longer && chosen.range === "72h" ? {
		...chosen,
		range: "6h",
		custom: null
	} : chosen;
	const view = hasPlans ? rangeChoice : {
		...rangeChoice,
		layout: "plans",
		color: chosen.color === "plan" ? "status" : chosen.color
	};
	const { range, custom, layout, color, zone, showsMerged } = view;
	const mostTicks = isLive ? narrow ? 3 : range === "72h" || custom && custom.to - custom.from > 864e5 ? 4 : void 0 : void 0;
	const choice = import_react.useMemo(() => ({
		range,
		custom
	}), [range, custom]);
	const now = live?.now;
	const project = import_react.useMemo(() => {
		if (now === void 0 || !fullProject.tasks.some((task) => task.recorded)) return fullProject;
		const window = windowOf(choice, now, {
			tasks: [],
			others: []
		});
		const tasks = fullProject.tasks.flatMap((task) => {
			const { recorded } = task;
			if (!recorded) return [task];
			if (recorded.points.some((at) => at >= window.from && at <= Math.min(now, window.to)) || [...recorded.work, ...recorded.waits].some(({ from, to }) => to >= window.from && from <= Math.min(now, window.to))) return [task];
			if (!task.active) return [];
			return [{
				...task,
				recorded: void 0
			}];
		});
		return {
			...fullProject,
			tasks
		};
	}, [
		fullProject,
		now,
		choice
	]);
	const timeline = import_react.useMemo(() => timelineOf(project, inbox, isLive), [
		project,
		inbox,
		isLive
	]);
	const subject = isLive ? subjectOf(requested, timeline, []) : null;
	const subjectPlan = subject?.kind === "plan" ? subject.plan.name : subject?.kind === "task" ? subject.plan?.name : subject?.kind === "slice" ? subject.plan.name : void 0;
	const invalid = live?.privatePick === true && (subject?.kind === "gone" || plan !== null && subjectPlan !== void 0 && subjectPlan !== plan || !hasRecordedSubject(subject, fullProject));
	const privateSubject = (selection, picked) => (picked?.kind === "plan" || picked?.kind === "slice") && live?.hasSummaryReference(selection) === false || picked?.kind === "task" && !picked.task.active;
	const addressNamesPrivateSubject = live && !live.privatePick && requested !== null && privateSubject(requested, subject);
	const selected = invalid || addressNamesPrivateSubject ? null : requested;
	const dismissPrivate = live?.dismissPrivate;
	import_react.useEffect(() => {
		if (invalid) dismissPrivate?.();
	}, [invalid, dismissPrivate]);
	const select = (selection) => {
		if (!live) choose(selection);
		else live.select(selection, selection !== null && privateSubject(selection, subjectOf(selection, timeline, [])));
	};
	const keep = import_react.useMemo(() => keptBy(selected, project), [selected, project]);
	const shown = import_react.useMemo(() => viewOf(timeline, {
		plan,
		showsMerged,
		keep
	}, isLive), [
		timeline,
		plan,
		showsMerged,
		keep,
		isLive
	]);
	const starts = import_react.useMemo(() => earliestIn(project, shown, { plan }), [
		project,
		shown,
		plan
	]);
	const work = import_react.useMemo(() => workIn(isLive && plan !== null ? {
		...shown,
		others: null
	} : shown), [
		shown,
		plan,
		isLive
	]);
	const projectLabels = import_react.useMemo(() => showProjectLabels && fullProject.projects?.length ? new Map(fullProject.plans.map(({ name, project }) => [name, project ?? "Not in a project"])) : null, [fullProject, showProjectLabels]);
	const colors = import_react.useMemo(() => planColors(project.plans.map(({ name }) => name)), [project]);
	const legend = import_react.useMemo(() => legendOf(shown, color, colors, providerName), [
		shown,
		color,
		colors
	]);
	const [seen, setSeen] = import_react.useState(null);
	const task = nameIn(selected, "task");
	const row = import_react.useMemo(() => task === null ? null : rowWith(task, shown), [task, shown]);
	const found = row === null ? null : task;
	if (found !== seen) {
		setSeen(found);
		if (row !== null) setOpened((all) => ({
			...all,
			[row]: true
		}));
	}
	const press = ({ target }) => {
		if (!(target instanceof Element)) return;
		const button = target.closest("[data-select], [data-toggle]") ?? target.closest(".tl-row")?.querySelector("[data-select]") ?? null;
		const item = button?.getAttribute("data-select") ?? null;
		const row = button?.getAttribute("data-toggle") ?? null;
		if (row !== null) setOpened((all) => ({
			...all,
			[row]: button?.getAttribute("aria-expanded") !== "true"
		}));
		if (item !== null && isSelection(item)) select(item === selected ? null : item);
	};
	const close = () => {
		panel.current?.querySelector("[data-selected=true] [data-select], [data-pin][aria-pressed=true]")?.focus({ preventScroll: true });
		select(null);
	};
	const isEmpty = layout === "flat" ? flatSlices(shown).length === 0 : shown.plans.length === 0;
	return import_jsx_runtime.jsxs(MovingWindow, {
		choice,
		className: [hasInspector ? "tl-beside" : "", isLive ? "tl-receiver" : ""].join(" "),
		starts,
		confirmedThrough,
		children: [import_jsx_runtime.jsxs("section", {
			ref: panel,
			"aria-label": "Timeline",
			className: "min-w-0 rounded-xl border border-edge bg-surface",
			onClick: press,
			children: [
				import_jsx_runtime.jsx(DragToZoom, {
					isZoomed: custom !== null,
					panel,
					onZoom: (window) => {
						setView({ custom: window });
					}
				}),
				import_jsx_runtime.jsxs("div", {
					className: "tl-head",
					children: [
						live?.header,
						import_jsx_runtime.jsx("div", {
							className: "tl-toolbar",
							children: import_jsx_runtime.jsx(TimeToolbar, {
								hasInspector,
								legend,
								merged: hasPlans ? shown.mergedSlices : null,
								starts,
								view,
								sharedRanges: live ? live.longer ? "with-72h" : "recent" : void 0,
								onChange: setView,
								onInspector: showInspector
							})
						}),
						import_jsx_runtime.jsx(Navigator, {
							work,
							...runningNow(project, plan, isLive),
							live: isLive,
							zone
						}),
						import_jsx_runtime.jsx(Axis, {
							milestones: project.milestones,
							plan,
							selected,
							zone,
							mostTicks,
							narrow,
							shared: isLive,
							children: hasPlans ? import_jsx_runtime.jsx(OpenAll, {
								onOpen: (isOpen) => {
									setOpened(Object.fromEntries(openable(shown).map((name) => [name, isOpen])));
								},
								children: "Work"
							}) : import_jsx_runtime.jsx("span", {
								className: "label",
								children: "Tasks"
							})
						})
					]
				}),
				import_jsx_runtime.jsxs("div", {
					className: "relative pb-1.5 select-none",
					"data-rows": "",
					"data-track": "",
					children: [
						import_jsx_runtime.jsxs(GridLayer, {
							zone,
							mostTicks,
							children: [import_jsx_runtime.jsx("span", { className: "tl-drag" }), import_jsx_runtime.jsx(Crosshair, {
								panel,
								zone
							})]
						}),
						!isLive && hasPlans && isEmpty ? import_jsx_runtime.jsx(NothingShown, {
							mergedSlices: shown.mergedSlices,
							showsMerged,
							onShowMerged: () => {
								setView({ showsMerged: true });
							}
						}) : null,
						isLive && shown.others === null && shown.plans.length === 0 ? import_jsx_runtime.jsx("p", {
							className: "relative px-3 py-3 text-sub",
							children: project.activeCount.coverage === "complete" ? "No current work or waits." : "No verified work or waits in this view."
						}) : null,
						live?.hasHistory && !project.tasks.some((task) => task.recorded) ? import_jsx_runtime.jsx("p", {
							role: "status",
							className: "relative px-3 py-2 text-compact text-sub",
							children: "No recorded activity in this time window."
						}) : null,
						hasPlans || isLive ? import_jsx_runtime.jsx(Rows, {
							live: isLive,
							color,
							layout,
							opened,
							planColors: colors,
							projectLabels,
							selected,
							shown,
							zone
						}) : import_jsx_runtime.jsx(TasksOnly, {
							mode: color,
							selected,
							tasks: shown.others?.tasks ?? []
						})
					]
				})
			]
		}), hasInspector ? import_jsx_runtime.jsx(Inspector, {
			liveLabel: live?.label,
			hasSummaryReference: live?.hasSummaryReference,
			inbox,
			plan,
			project,
			selected,
			showsMerged,
			timeline,
			zone,
			onClose: close,
			onSelect: select
		}) : null]
	});
}
function hasRecordedSubject(subject, project) {
	switch (subject?.kind) {
		case "task": return subject.task.recorded !== void 0;
		case "slice": return project.tasks.some((task) => task.recorded && task.sliceRef === subject.node.slice.ref);
		case "plan": {
			const slices = new Set(subject.plan.slices.map((node) => node.slice.ref));
			return project.tasks.some((task) => task.recorded && (task.sliceRef === null ? task.planKey === subject.plan.name : slices.has(task.sliceRef)));
		}
		case "gone":
		case "milestone":
		case "sessions":
		case void 0: return false;
	}
}
function DragToZoom({ panel, isZoomed, onZoom }) {
	useDragToZoom(panel, isZoomed, onZoom);
	return null;
}
function TimeToolbar({ starts, ...rest }) {
	const momentNow = useMomentNow();
	const notice = useMoving(({ window }) => window.notice);
	const { view, onChange } = rest;
	return import_jsx_runtime.jsx(Toolbar, {
		...rest,
		notice,
		onPan: (direction) => {
			const { now } = momentNow();
			const custom = panned(view, now, starts, direction);
			if (rest.sharedRanges && custom && custom.from < now - 2592e5) {
				const width = custom.to - custom.from;
				custom.from = now - HISTORY_AGE;
				custom.to = custom.from + width;
			}
			onChange({ custom });
		}
	});
}
function NothingShown({ mergedSlices, showsMerged, onShowMerged }) {
	const isHidden = !showsMerged && mergedSlices > 0;
	return import_jsx_runtime.jsxs("div", {
		className: "relative flex flex-col items-center gap-2 px-4 py-8 text-center text-sub select-text",
		children: [import_jsx_runtime.jsx("p", { children: isHidden ? `Nothing is open here. ${String(mergedSlices)} merged ${mergedSlices === 1 ? "slice is" : "slices are"} hidden.` : "No slice was started yet." }), isHidden ? import_jsx_runtime.jsx(Button, {
			onClick: onShowMerged,
			children: "Show what merged"
		}) : null]
	});
}
// client/timeline/notes.tsx
var REASONS = {
	timeout: "reading it takes too long",
	crash: "reading it stopped",
	error: "reading it failed"
};
function StaleLine({ name, stale }) {
	const now = useNow();
	return import_jsx_runtime.jsxs("p", {
		className: "mb-2 text-xs text-amber phone:text-compact",
		role: "status",
		children: [
			name,
			" has been out of date since ",
			clockTime(Date.parse(stale.since), now),
			", because ",
			REASONS[stale.reason],
			"."
		]
	});
}
function Unreadable({ project: { name, reason } }) {
	return import_jsx_runtime.jsxs(ErrorState, {
		title: `${name} could not be read`,
		children: [reason === "no-answer" ? "Reading it took too long." : "Its files are not in a form that the dashboard knows.", " The dashboard tries again by itself, and nothing was changed."]
	});
}
// client/timeline/phone.tsx
var RANGES = [
	{
		value: "30m",
		label: "30m"
	},
	{
		value: "2h",
		label: "2h"
	},
	{
		value: "6h",
		label: "6h"
	},
	{
		value: "24h",
		label: "24h"
	}
];
var NO_STARTS = {
	tasks: [],
	others: []
};
var MOST_TICKS = 6;
function PhoneTimeline() {
	const { project: only, plan, of } = useParameters();
	const listed = (useOverview()?.data.projects ?? []).filter(({ id }) => only === null || id === only);
	const projects = useProjects();
	const inbox = useInbox()?.data ?? null;
	const [{ range, showsMerged }, setView] = usePhoneView();
	const [selected, select] = useSelection();
	const zone = useZone();
	const panel = import_react.useRef(null);
	const owner = of ?? only;
	const parts = projects.flatMap((project) => {
		if (project.state === "unavailable" || !listed.some(({ id }) => id === project.id)) return [];
		const keep = project.id === owner ? keptBy(selected, project) : null;
		const timeline = timelineOf(project, inbox);
		return [{
			project,
			timeline,
			shown: viewOf(timeline, {
				plan,
				showsMerged,
				keep
			})
		}];
	});
	const all = {
		plans: parts.flatMap(({ shown }) => shown.plans),
		mergedSlices: 0,
		others: null
	};
	const work = parts.flatMap(({ shown }) => workIn(shown));
	const choice = import_react.useMemo(() => ({
		range,
		custom: null
	}), [range]);
	const press = ({ target }) => {
		const row = target instanceof Element ? target.closest("[data-project]") : null;
		const item = row?.querySelector("[data-select]")?.getAttribute("data-select") ?? null;
		if (item !== null && isSelection(item)) select(item, only === null ? row?.getAttribute("data-project") : null);
	};
	return import_jsx_runtime.jsxs(MovingWindow, {
		ref: panel,
		choice,
		className: "tl-phone flex flex-1 flex-col",
		starts: NO_STARTS,
		children: [import_jsx_runtime.jsxs(Screen, {
			title: "Running",
			top: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-2 [@media(max-height:520px)]:flex-row",
				children: [import_jsx_runtime.jsx("div", {
					className: "flex-1",
					children: import_jsx_runtime.jsx(RunningTabs, { current: "/timeline" })
				}), import_jsx_runtime.jsxs("div", {
					className: "flex flex-1 gap-2",
					children: [import_jsx_runtime.jsx("div", {
						className: "flex-1",
						children: import_jsx_runtime.jsx(Choice, {
							label: "Range of time",
							options: RANGES,
							value: range,
							onChange: (value) => {
								setView({ range: value });
							}
						})
					}), import_jsx_runtime.jsx(MergedToggle, {
						isPressed: showsMerged,
						onPress: () => {
							setView({ showsMerged: !showsMerged });
						},
						children: import_jsx_runtime.jsx(MergedInside, { nodes: mergedIn(parts, plan) })
					})]
				})]
			}), import_jsx_runtime.jsx("div", {
				className: "tl-axis mt-2",
				children: import_jsx_runtime.jsx(AxisTimes, {
					mostTicks: MOST_TICKS,
					roomForNow: .17,
					zone
				})
			})] }),
			children: [
				listed.map(({ id }) => import_jsx_runtime.jsx(ProjectNote, { id }, id)),
				import_jsx_runtime.jsx(Count, {
					only,
					parts,
					plan,
					range,
					work
				}),
				import_jsx_runtime.jsxs("div", {
					className: "relative -mx-4 select-none",
					"data-rows": "",
					onClick: press,
					children: [
						import_jsx_runtime.jsx(GridLayer, {
							mostTicks: MOST_TICKS,
							zone
						}),
						parts.map(({ project, shown }) => shown.plans.map((one) => import_jsx_runtime.jsx(PlanGroup, {
							plan: one,
							project,
							selected: project.id === owner ? keptBy(selected, project)?.slice ?? null : null
						}, `${project.id} ${one.node.name}`))),
						parts.map(({ project, shown }) => shown.others === null ? null : import_jsx_runtime.jsx(OthersRow, {
							others: shown.others,
							projectName: project.name
						}, project.id)),
						import_jsx_runtime.jsx("div", {
							"aria-hidden": "true",
							className: "tl-grid tl-layer",
							children: import_jsx_runtime.jsx("div", {
								className: "tl-layer-column",
								children: import_jsx_runtime.jsx(Crosshair, {
									panel,
									zone
								})
							})
						})
					]
				}),
				parts.length === 0 ? null : import_jsx_runtime.jsx(Below, {
					all,
					showsMerged,
					children: only === null && plan === null ? null : import_jsx_runtime.jsx(Link, {
						className: `mt-3 w-full ${buttonClass()}`,
						to: linkTo("/timeline"),
						children: "Show every project"
					})
				})
			]
		}), owner === null ? null : import_jsx_runtime.jsx(SelectionSheet, {
			projectId: owner,
			selected
		})]
	});
}
function mergedIn(parts, plan) {
	return parts.flatMap(({ timeline }) => timeline.plans).filter(({ name }) => plan === null || name === plan).flatMap(({ slices }) => slices.filter(({ stage }) => stage === "merged"));
}
function MergedInside({ nodes }) {
	return useMoving(({ window }) => nodes.filter((node) => isAtWork(node, window)).length);
}
function ProjectNote({ id }) {
	const section = useProject(id);
	if (section === null) return import_jsx_runtime.jsx(Loading, { children: "Loading the Timeline" });
	if (section.data.state === "unavailable") return import_jsx_runtime.jsx("div", {
		className: "mb-2",
		children: import_jsx_runtime.jsx(Unreadable, { project: section.data })
	});
	return section.stale === null ? null : import_jsx_runtime.jsx(StaleLine, {
		name: section.data.name,
		stale: section.stale
	});
}
function Count({ parts, only, plan, range, work }) {
	const zone = useZone();
	const overview = useOverview();
	const isConnected = useIsConnected();
	const at = useDataTime();
	const peak = usePeak(work);
	const counts = parts.map(({ project }) => runningNow(project, plan));
	const { verified: count, coverage } = only === null && plan === null && overview !== null ? overview.data.activeCount : {
		verified: counts.reduce((sum, one) => sum + one.count, 0),
		coverage: counts.length > 0 && counts.every(({ isComplete }) => isComplete) ? "complete" : "incomplete"
	};
	const isComplete = coverage === "complete";
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Work side by side",
		className: "pt-1 pb-2.5",
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap items-baseline gap-x-2 pb-1 text-sm text-sub",
				children: [
					import_jsx_runtime.jsxs("b", {
						className: "font-mono text-2xl/none font-semibold text-ink",
						children: [count, isComplete ? "" : "+"]
					}),
					import_jsx_runtime.jsx("span", {
						className: "flex-1",
						children: isConnected ? "running now" : `running at ${clock(at, zone)}`
					}),
					import_jsx_runtime.jsxs("span", {
						className: "font-semibold text-sky",
						children: [
							"peak ",
							peak,
							" in ",
							range
						]
					})
				]
			}),
			isComplete ? null : import_jsx_runtime.jsx("p", {
				className: "pb-1 text-compact text-amber",
				children: "There may be more, because not everything could be read."
			}),
			import_jsx_runtime.jsx(Spark, {
				className: "h-11 w-full",
				work
			})
		]
	});
}
var PlanGroup = import_react.memo(function PlanGroup({ plan: { node, slices }, project, selected }) {
	const id = import_react.useId();
	const [isOpen, setOpen] = import_react.useState(true);
	const refs = useMoving(({ window }) => slices.filter((one) => isAtWork(one, window) || one.slice.ref === selected).map(({ slice }) => slice.ref).join(" "));
	if (refs === "") return null;
	const rows = refs.split(" ").flatMap((ref) => slices.find(({ slice }) => slice.ref === ref) ?? []);
	return import_jsx_runtime.jsxs("section", {
		"aria-label": node.plan.title,
		children: [import_jsx_runtime.jsxs("button", {
			"aria-controls": isOpen ? id : void 0,
			"aria-expanded": isOpen,
			className: "tl-plan-head",
			type: "button",
			onClick: () => {
				setOpen(!isOpen);
			},
			children: [
				import_jsx_runtime.jsx("svg", {
					"aria-hidden": "true",
					className: `size-3 flex-none fill-none stroke-dim stroke-2 ${isOpen ? "rotate-90" : ""}`,
					strokeLinecap: "round",
					strokeLinejoin: "round",
					viewBox: "0 0 10 10",
					children: import_jsx_runtime.jsx("path", { d: "M3.5 1.5 7 5 3.5 8.5" })
				}),
				import_jsx_runtime.jsxs("span", {
					className: "min-w-0 flex-1",
					children: [import_jsx_runtime.jsx("span", {
						className: "block truncate text-[0.9375rem] font-semibold",
						children: node.plan.title
					}), import_jsx_runtime.jsxs("span", {
						className: "block text-compact text-sub",
						children: [
							project.name,
							" · ",
							breakdown(node)
						]
					})]
				}),
				import_jsx_runtime.jsx("span", {
					className: "max-w-24 flex-none",
					children: import_jsx_runtime.jsx(Pips, { slices: node.slices })
				})
			]
		}), isOpen ? import_jsx_runtime.jsx("ul", {
			"aria-label": `Slices of ${node.plan.title}`,
			id,
			children: rows.map((one) => import_jsx_runtime.jsx(SliceRow, {
				isSelected: one.slice.ref === selected,
				node: one,
				projectId: project.id
			}, one.slice.ref))
		}) : null]
	});
});
var SliceRow = import_react.memo(function SliceRow({ node, projectId, isSelected }) {
	const zone = useZone();
	const id = import_react.useId();
	const { slice, stage } = node;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-row",
		"data-look": "slice",
		"data-project": projectId,
		"data-selected": isSelected,
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "tl-words",
				children: [
					import_jsx_runtime.jsx(Ring, { stage }),
					import_jsx_runtime.jsxs("span", {
						className: "flex-none font-mono text-compact text-sub",
						children: ["#", slice.id]
					}),
					import_jsx_runtime.jsx("button", {
						"aria-describedby": id,
						"aria-haspopup": "dialog",
						className: "tl-select",
						"data-select": `slice:${slice.ref}`,
						type: "button",
						children: slice.title
					}),
					import_jsx_runtime.jsx(StateWord, {
						id,
						node
					})
				]
			}),
			import_jsx_runtime.jsx(SliceLane, {
				mode: "status",
				node,
				planColor: UNKNOWN_COLOR,
				room: "narrow"
			}),
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: phasesInWords(node, zone)
			})
		]
	});
});
function StateWord({ node, id }) {
	const quiet = useMoving(({ at }) => quietWords(node.tasks, at));
	return import_jsx_runtime.jsx("span", {
		className: `ml-auto flex-none text-compact font-semibold ${quiet === null ? "" : "text-amber"}`,
		id,
		style: quiet === null ? { color: STAGE_COLORS[node.stage] } : {},
		children: quiet ?? stageWord(node)
	});
}
var OthersRow = import_react.memo(function OthersRow({ others, projectName }) {
	const { tasks, running } = others;
	if (!useMoving(({ window, at }) => tasks.some((task) => {
		const span = spanOf(task);
		return span !== null && isInside(span, window, at);
	}))) return null;
	return import_jsx_runtime.jsxs("section", {
		"aria-label": `Ad-hoc sessions in ${projectName}`,
		className: "tl-row tl-others",
		children: [import_jsx_runtime.jsxs("p", {
			className: "tl-words",
			children: [
				import_jsx_runtime.jsx("span", {
					className: "min-w-0 truncate font-semibold",
					children: "Ad-hoc sessions"
				}),
				import_jsx_runtime.jsx("span", {
					className: "text-compact text-sub",
					children: projectName
				}),
				import_jsx_runtime.jsx("span", {
					className: "ml-auto flex-none text-compact font-semibold text-sub",
					children: running === 0 ? "Idle" : `Active · ${String(running)}`
				})
			]
		}), import_jsx_runtime.jsx(BlipLane, {
			mode: "status",
			tasks
		})]
	});
});
function Below({ all, showsMerged, children }) {
	const isEmpty = useMoving(({ window }) => !all.plans.some(({ slices }) => slices.some((node) => isAtWork(node, window))));
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [isEmpty ? import_jsx_runtime.jsx("div", {
		className: "mt-3",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "clock",
			title: "Nothing is being worked on",
			children: showsMerged ? "No slice is open, and none merged in this time." : "No slice is open. Merged shows those that merged in this time."
		})
	}) : import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-2.5 pt-3 text-compact text-sub",
		children: [import_jsx_runtime.jsx(Legend, { entries: legendOf(all, "status", new Map(), String) }), import_jsx_runtime.jsx("p", { children: "Tap a slice to see its phases and tasks. Slide a finger across the rows to read a time." })]
	}), children] });
}
function SelectionSheet({ projectId, selected }) {
	const project = useProject(projectId)?.data;
	const inbox = useInbox()?.data ?? null;
	const zone = useZone();
	const leave = useLeaveSelection();
	const available = project?.state === "available" ? project : null;
	const timeline = import_react.useMemo(() => available === null ? null : timelineOf(available, inbox), [available, inbox]);
	if (nameIn(selected, "slice") === null && nameIn(selected, "task") === null) return null;
	const subject = timeline === null ? null : subjectOf(selected, timeline, []);
	if (subject === null) return import_jsx_runtime.jsx(Sheet, {
		title: "Slice",
		onClose: leave,
		children: import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: project?.state === "unavailable" ? `${project.name} could not be read.` : "Its project is not here yet."
		})
	});
	const node = subject.kind === "slice" ? subject.node : subject.kind === "task" ? subject.slice : null;
	if (node !== null) {
		const { slice, tasks } = node;
		const plan = available?.plans.find(({ name }) => name === slice.plan)?.title;
		return import_jsx_runtime.jsx(Sheet, {
			footer: import_jsx_runtime.jsx(Link, {
				className: `w-full ${buttonClass()}`,
				to: linkTo("/slice", {
					project: projectId,
					slice: slice.ref
				}),
				children: "Open slice"
			}),
			title: `#${slice.id} ${slice.title}`,
			onClose: leave,
			children: import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-3",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "text-sm text-dim",
						children: [project?.name, plan].filter((part) => part !== void 0).join(" · ")
					}),
					import_jsx_runtime.jsx("div", {
						role: "status",
						children: import_jsx_runtime.jsx(StateLine, { node })
					}),
					import_jsx_runtime.jsx(Callouts, {
						inbox,
						node,
						projectId,
						zone
					}),
					import_jsx_runtime.jsx(Phases, {
						node,
						zone
					}),
					tasks.length === 0 ? null : import_jsx_runtime.jsx(TaskList, {
						slice,
						tasks,
						zone
					})
				]
			})
		});
	}
	if (subject.kind === "task") return import_jsx_runtime.jsx(Sheet, {
		title: taskName(subject.task, null),
		onClose: leave,
		children: import_jsx_runtime.jsx(TaskList, {
			slice: null,
			tasks: [subject.task],
			zone
		})
	});
	return import_jsx_runtime.jsx(Sheet, {
		title: nameIn(selected, "slice") === null ? "This task is not on the dashboard" : "This slice is not in the project",
		onClose: leave,
		children: import_jsx_runtime.jsx("p", {
			className: "text-sub",
			role: "status",
			children: nameIn(selected, "slice") === null ? "Old tasks are cleared after a while, or the link is wrong." : "It was removed or renamed in its plan, or the link is wrong."
		})
	});
}
// client/timeline/recorded.ts
var ROLE = {
	implementation: "Implementation",
	review: "Review",
	planning: "Planning",
	session: "Session",
	coordinator: "Planning"
};
var date = (at) => new Date(at).toISOString();
function recordedTiming({ events }) {
	const start = events.find((event) => event[0] === "start");
	const end = events.find((event) => event[0] === "end");
	const samples = events.filter((event) => event[0] === "sample" && event[3] === "started");
	const work = [];
	const waits = [];
	const points = [];
	if (samples.length === 0 && start && end && start[1] < end[1]) work.push({
		from: start[1],
		to: end[1]
	});
	for (const [index, event] of events.entries()) {
		const [kind, from] = event;
		if (kind === "sample" && event[3] === "started" && event[2] > from) work.push({
			from,
			to: event[2]
		});
		else if (kind === "sample" && event[3] === "pending" && event[2] > from) waits.push({
			from,
			to: event[2],
			state: "queued"
		});
		else if (kind === "transition") {
			const state = event[2];
			if (state === "queued" || state === "dependency" || state === "approval" || state === "ci") {
				const next = events.slice(index + 1).find((next) => next[0] === "transition" || next[0] === "start" || next[0] === "end");
				if (next && next[1] > from) waits.push({
					from,
					to: next[1],
					state
				});
				else points.push(from);
			} else points.push(from);
		} else points.push(from);
	}
	return {
		work,
		waits,
		points: [...new Set(points)],
		lastAt: Math.max(...events.map((item) => item[0] === "sample" ? item[2] : item[1])),
		outcome: end?.[0] === "end" ? end[2] : null
	};
}
function titles(rows, keyOf) {
	const known = new Map();
	for (const row of rows) {
		const item = keyOf(row);
		if (!item) continue;
		const [key, title] = item;
		const values = known.get(key) ?? new Set();
		if (title !== null) values.add(title);
		known.set(key, values);
	}
	return known;
}
function recordedProject(project, copies, status, plan, hasDetails = false) {
	const liveSources = new Map(status.flatMap((row) => row.scope === null || row.project !== project.id ? [] : [[row.scope, row.liveSource]]));
	const rows = copies.filter((copy) => copy.scope.project === project.id).flatMap(({ scope, records }) => unpackHistory(records).filter((row) => plan === null || row.plan?.[0] === plan).map((row) => ({
		row,
		scope
	})));
	const evidence = rows.map(({ row }) => row);
	const planTitles = titles(evidence, (row) => row.plan);
	const sliceTitles = titles(evidence, (row) => row.plan && row.slice && [row.plan[0] + "/" + row.slice[0], row.slice[1]]);
	const plans = new Map(project.plans.map((row) => [row.name, row]));
	const slices = new Map(project.slices.map((row) => [row.ref, row]));
	for (const [name, titles] of planTitles) {
		const title = titles.size === 1 ? [...titles][0] ?? name : name;
		const existing = plans.get(name);
		plans.set(name, {
			...existing,
			name,
			title: hasDetails && existing ? existing.title : title,
			state: existing?.state ?? null,
			startedAt: null,
			completedAt: null
		});
	}
	for (const [ref, titles] of sliceTitles) {
		const [name, id] = ref.split("/");
		if (!name || !id) continue;
		const title = titles.size === 1 ? [...titles][0] ?? ref : ref;
		const existing = slices.get(ref);
		slices.set(ref, existing ? {
			...existing,
			title: hasDetails ? existing.title : title
		} : {
			id,
			ref,
			plan: name,
			title,
			state: "proposed",
			anchor: "",
			authorizedOn: null,
			merge: null,
			gates: null,
			dependsOn: [],
			summary: "",
			url: null,
			prs: [],
			ready: false,
			authorizedAt: null,
			startedAt: null,
			mergedAt: null,
			mergePr: null
		});
	}
	const live = Map.groupBy(project.tasks, (task) => task.id);
	const matched = new Map();
	const recorded = [];
	for (const { row, scope } of rows) {
		const timing = recordedTiming(row);
		const planKey = row.plan?.[0];
		const sliceRef = planKey !== void 0 && row.slice ? planKey + "/" + row.slice[0] : null;
		const liveSource = liveSources.get(scope.scope);
		const liveId = liveSource === void 0 ? null : project.id + ":work:" + liveSource + ":" + row.attempt;
		const candidates = liveId === null ? void 0 : live.get(liveId);
		const task = candidates?.length === 1 ? candidates[0] : void 0;
		const role = ROLE[row.role];
		if (task && liveId && task.role === role) {
			matched.set(liveId, {
				...task,
				sliceRef: task.sliceRef ?? sliceRef,
				planKey: task.planKey ?? (sliceRef === null ? planKey : void 0),
				recorded: timing
			});
			continue;
		}
		const title = row.role === "coordinator" ? "Coordinator transition" : "Recorded " + role.toLowerCase();
		recorded.push({
			id: `recorded:${scope.scope}:${row.run}:${row.attempt}`,
			title,
			role,
			sliceRef,
			planKey: sliceRef === null ? planKey : void 0,
			source: null,
			active: false,
			evidence: "stale",
			state: timing.outcome ?? "started",
			startedAt: null,
			endedAt: timing.outcome === null ? null : date(row.events.find((event) => event[0] === "end")?.[1] ?? timing.lastAt),
			reportedAt: date(timing.lastAt),
			recorded: timing,
			reporter: scope.source,
			machine: row.execution === "reporter" ? scope.source : null,
			note: null,
			noteAt: null,
			quietSince: null,
			prOpenedAt: null,
			ciGreenAt: null,
			harness: null,
			model: null,
			subscription: null,
			rationale: null,
			learning: null,
			poolIds: []
		});
	}
	return {
		...project,
		plans: [...plans.values()],
		slices: [...slices.values()],
		tasks: [...project.tasks.map((task) => matched.get(task.id) ?? task), ...recorded]
	};
}
// client/timeline/receiver-rows.ts
function reportingSource(task) {
	return task.reporter ?? task.machine ?? null;
}
function liveTimelineProject(project, rows, source, plan) {
	const { plans, slices } = rows;
	const slicePlans = new Map(slices.map((slice) => [slice.ref, slice.plan]));
	const open = new Map(slices.filter((slice) => slice.state !== "merged" && !isClosed(slice)).map((slice) => [slice.ref, slice.plan]));
	const known = new Set(plans.map(({ name }) => name));
	const sharing = project.sharing;
	const sources = (sharing?.sources ?? []).filter((row) => source === null || row.name === source);
	const waits = (sharing?.waits ?? []).filter((wait) => (source === null || wait.machine === source) && (plan === null || !open.has(wait.sliceRef) || open.get(wait.sliceRef) === plan));
	const activityCoverage = source === null ? sharing?.activityCoverage ?? "unknown" : receiverActivityCoverage(sources);
	const tasks = project.tasks.flatMap((task) => {
		if (!task.active || task.evidence !== "current" || source !== null && reportingSource(task) !== source) return [];
		const candidate = task.planKey?.slice(0, -3);
		const sliceRef = task.sliceRef !== null && open.has(task.sliceRef) ? task.sliceRef : null;
		const planKey = task.sliceRef === null ? candidate !== void 0 && known.has(candidate) ? candidate : void 0 : sliceRef === null ? slicePlans.get(task.sliceRef) : void 0;
		const owner = sliceRef === null ? planKey : open.get(sliceRef);
		if (plan !== null && owner !== void 0 && owner !== plan) return [];
		const start = timeOf(task.startedAt);
		const read = timeOf(task.reportedAt);
		const startedAt = isRunning(task) && start !== null && read !== null && start <= read ? task.startedAt : null;
		return [{
			...task,
			id: project.id + ":work:" + task.id,
			sliceRef,
			planKey,
			startedAt,
			endedAt: null,
			queuedAt: null
		}];
	});
	const visibleSharing = {
		localOnly: false,
		receiver: null,
		localWaitsProjected: true,
		activityCoverage,
		sources,
		waits
	};
	return {
		...project,
		plans,
		slices,
		tasks,
		sharing: visibleSharing,
		history: [],
		reports: [],
		milestones: [],
		planVersions: [],
		activeCount: {
			coverage: activityCoverage === "complete" ? "complete" : "incomplete",
			verified: tasks.filter(isRunning).length
		},
		sources: {
			...project.sources,
			plans: plans.length ? "available" : "unavailable",
			assignments: activityCoverage === "complete" ? "available" : activityCoverage === "partial" ? "partial" : "unavailable"
		}
	};
}
// client/timeline/receiver.tsx
function ReceiverReportTimeline() {
	const { project, plan, of, item } = useParameters();
	const { key: locationKey } = useLocation();
	const [address, chooseAddress] = useSelection();
	const [pick, setPick] = import_react.useState(null);
	const overview = useOverview();
	const copies = useTimelineHistory();
	const statuses = useHistorySources();
	const summaries = useReceiverPlans().filter((row) => project === null || row.project.id === project);
	const charts = summaries.filter((row) => row.project.state === "available");
	if (pick !== null && (pick.location !== locationKey || !charts.some((row) => row.project.id === pick.project))) setPick(null);
	const legacyOwner = charts.find(({ project }) => item?.startsWith(`task:${project.id}:work:`))?.project.id;
	const selectedProject = project ?? of ?? legacyOwner ?? charts[0]?.project.id;
	const selectedMissing = of !== null && project === null && summaries.every((row) => row.project.id !== of);
	return import_jsx_runtime.jsx(Screen, {
		title: "Timeline",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex min-w-0 flex-col gap-3",
			children: [
				import_jsx_runtime.jsx("div", {
					className: "flex flex-wrap items-center gap-x-4 gap-y-1 text-sm",
					children: import_jsx_runtime.jsx(Link, {
						className: "text-sub underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center",
						to: linkTo("/open-on-pc", { project }),
						children: "Open on this PC"
					})
				}),
				overview === null ? import_jsx_runtime.jsx(Loading, { children: "Loading the Timeline" }) : charts.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
					icon: "clock",
					title: project === null ? "No shared projects" : "This project is unavailable",
					children: "Choose an available shared project to see its Timeline."
				}) : null,
				selectedMissing && overview !== null ? import_jsx_runtime.jsx("p", {
					role: "status",
					className: "text-sub",
					children: "The selected project is unavailable."
				}) : null,
				charts.map((row) => row.project.state === "available" ? import_jsx_runtime.jsx(ProjectChart, {
					section: row.project,
					read: row,
					plan,
					copies: copies.filter((copy) => copy.scope.project === row.project.id),
					statuses: statuses?.filter((status) => status.project === row.project.id) ?? null,
					selected: pick?.project === row.project.id ? pick.item : pick === null && selectedProject === row.project.id ? address : null,
					privatePick: pick?.project === row.project.id,
					dismissPrivate: () => {
						setPick(null);
					},
					select: (item, privateItem) => {
						if (privateItem && item !== null) setPick({
							project: row.project.id,
							item,
							location: locationKey
						});
						else {
							setPick(null);
							if (address !== null || item !== null) chooseAddress(item, project === null ? row.project.id : null);
						}
					},
					showName: charts.length > 1
				}, row.project.id) : null)
			]
		})
	});
}
function ProjectChart({ section, read, plan, copies, statuses, selected, privatePick, dismissPrivate, select, showName }) {
	const now = useNow();
	const zone = useZone();
	const [source, setSource] = import_react.useState(null);
	const sources = [...new Set([
		...section.sharing?.sources.map((row) => row.name) ?? [],
		...section.tasks.flatMap((task) => reportingSource(task) ?? []),
		...section.sharing?.waits.map((wait) => wait.machine) ?? [],
		...copies.map((copy) => copy.scope.source),
		...statuses?.map((row) => row.source) ?? []
	])];
	const chosen = source !== null && sources.includes(source) ? source : null;
	if (chosen !== source) setSource(chosen);
	const visibleCopies = copies.filter((copy) => chosen === null || copy.scope.source === chosen);
	const visibleStatus = (statuses ?? []).filter((row) => chosen === null || row.source === chosen);
	const liveProject = liveTimelineProject(section, receiverPlanRows(read), chosen, plan);
	const project = recordedProject(liveProject, visibleCopies, visibleStatus, plan, read.detail !== null);
	const hasSummaryReference = (item) => {
		const plan = nameIn(item, "plan");
		if (plan !== null) return liveProject.plans.some((row) => row.name === plan);
		return liveProject.slices.some((row) => row.ref === nameIn(item, "slice"));
	};
	const longer = project.tasks.some((task) => task.recorded && [
		...task.recorded.work.map((span) => span.from),
		...task.recorded.waits.map((span) => span.from),
		...task.recorded.points
	].some((at) => at < now - 216e5)) || visibleCopies.some(({ records }) => records.coverage.omittedGroups > 0 || records.coverage.omittedEvents > 0);
	const coverage = project.sharing?.activityCoverage;
	const status = coverage === "complete" ? "Current activity reports" : coverage === "partial" ? "Partial activity coverage" : "Activity unknown";
	return import_jsx_runtime.jsxs("section", {
		"aria-label": section.name,
		className: "flex min-w-0 flex-col gap-2",
		children: [
			showName ? import_jsx_runtime.jsx("h2", {
				className: "font-semibold",
				children: section.name
			}) : null,
			import_jsx_runtime.jsxs("div", {
				role: "group",
				className: "flex flex-wrap items-baseline gap-x-3 gap-y-1 text-compact text-sub",
				"aria-label": "Plan data",
				children: [import_jsx_runtime.jsxs("p", { children: [
					read.label,
					read.source === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: read.source })] }),
					read.readAt === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Read ", clockTime(read.readAt, now)] })
				] }), read.detailNotice && import_jsx_runtime.jsx("p", {
					role: "status",
					children: read.detailNotice
				})]
			}),
			!read.detailLoading && plan !== null && !project.plans.some((row) => row.name === plan) ? import_jsx_runtime.jsx("p", {
				role: "status",
				className: "text-sub",
				children: "This plan is unavailable. Project-level reports are shown below."
			}) : null,
			import_jsx_runtime.jsx(Chart, {
				project,
				inbox: null,
				plan,
				live: {
					selected,
					privatePick,
					dismissPrivate,
					hasSummaryReference,
					select,
					label: read.label,
					now,
					longer,
					hasHistory: visibleCopies.some((copy) => !visibleStatus.some((row) => row.scope === copy.scope.scope && row.state === "expired")),
					header: import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2 text-compact text-sub",
						children: [
							import_jsx_runtime.jsx("span", {
								role: "status",
								className: "font-semibold",
								children: status
							}),
							sources.length < 2 ? null : import_jsx_runtime.jsxs("label", {
								className: "flex items-center gap-1.5",
								children: ["Reporting source", import_jsx_runtime.jsxs("select", {
									className: "rounded border border-edge bg-panel px-1.5 py-0.5 phone:min-h-11",
									value: chosen ?? "",
									onChange: (event) => {
										setSource(event.target.value || null);
										if (selected !== null) select(null, false);
									},
									children: [import_jsx_runtime.jsx("option", {
										value: "",
										children: "All sources"
									}), sources.map((name) => import_jsx_runtime.jsx("option", { children: name }, name))]
								})]
							}),
							project.sharing?.sources.filter((row) => row.status !== "current").map((row, index) => import_jsx_runtime.jsxs("span", { children: [
								import_jsx_runtime.jsx("bdi", { children: row.name }),
								" · ",
								row.status
							] }, index)),
							import_jsx_runtime.jsxs("div", {
								role: "status",
								className: "flex basis-full flex-wrap gap-x-3 gap-y-1",
								children: [
									visibleStatus.filter((row) => row.state !== "available" || !visibleCopies.some((copy) => copy.scope.scope === row.scope)).map(({ liveSource, source, state }) => import_jsx_runtime.jsxs("span", { children: [
										import_jsx_runtime.jsx("bdi", { children: source }),
										" · ",
										{
											available: "Loading recorded history",
											off: "Timeline history is off",
											expired: "Recorded history expired",
											waiting: "Waiting for recorded history"
										}[state]
									] }, liveSource)),
									visibleCopies.map(({ scope, records }) => {
										const { earliest, missing, rejected, omittedGroups, omittedEvents } = records.coverage;
										const stale = scope.refresh === "stale" || project.sharing?.sources.some((row) => row.name === scope.source && [
											"no report",
											"report expired",
											"project unavailable",
											"update required"
										].includes(row.status));
										const limited = missing + rejected + omittedGroups + omittedEvents > 0;
										if (!stale && !limited) return null;
										return import_jsx_runtime.jsxs("span", { children: [
											import_jsx_runtime.jsx("bdi", { children: scope.source }),
											stale ? ` · Last known history · Read ${timeWords(scope.readAt, now, zone)}` : "",
											limited ? ` · Limited history${earliest === null ? "" : ` · Earliest retained ${timeWords(earliest, now, zone)}`}` : "",
											omittedGroups ? ` · ${String(omittedGroups)} attempts omitted` : "",
											omittedEvents ? ` · ${String(omittedEvents)} events omitted` : "",
											missing ? ` · ${String(missing)} missing` : "",
											rejected ? ` · ${String(rejected)} rejected` : ""
										] }, scope.scope);
									}),
									visibleStatus.length === 0 && visibleCopies.length === 0 ? import_jsx_runtime.jsx("span", { children: "Recorded history is unavailable" }) : null
								]
							})
						]
					})
				}
			})
		]
	});
}
// client/timeline/slice.tsx
function SliceScreen() {
	return PAGE.isReceiver ? import_jsx_runtime.jsx(SharedSliceScreen, {}) : import_jsx_runtime.jsx(LocalSlice, {});
}
function LocalSlice() {
	const { project: id, slice: ref } = useParameters();
	const section = useProject(id);
	const project = section?.data.state === "available" ? section.data : null;
	const slice = project?.slices.find((one) => one.ref === ref);
	const plan = project?.plans.find(({ name }) => name === slice?.plan);
	const place = [section?.data.name, plan?.title].filter((part) => part !== void 0).join(" · ");
	return import_jsx_runtime.jsx(Screen, {
		place: place === "" ? null : place,
		title: slice === void 0 ? "Slice" : `Slice ${slice.id}`,
		children: import_jsx_runtime.jsxs("div", {
			className: "mx-auto flex w-full max-w-160 flex-col gap-3.5 pt-2",
			children: [section !== null && section.stale !== null ? import_jsx_runtime.jsx(StaleLine, {
				name: section.data.name,
				stale: section.stale
			}) : null, id === null ? import_jsx_runtime.jsx(Unnamed, {}) : section === null ? import_jsx_runtime.jsx(Loading, { children: "Loading the slice" }) : section.data.state === "unavailable" ? import_jsx_runtime.jsx(Unreadable, { project: section.data }) : import_jsx_runtime.jsx(SliceContent, {
				project: section.data,
				sliceRef: ref
			})]
		})
	});
}
function Unnamed() {
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Link, {
			className: buttonClass(),
			to: linkTo("/plans"),
			children: "All projects"
		}),
		icon: "warning",
		title: "No slice is chosen",
		children: "The link names no project and slice."
	});
}
function SliceContent({ project, sliceRef }) {
	const linkTo = useProjectLink();
	const zone = useZone();
	const subagents = useSliceSubagents(project, sliceRef ?? "");
	const inbox = useInbox()?.data ?? null;
	const node = import_react.useMemo(() => timelineOf(project, inbox), [project, inbox]).plans.flatMap(({ slices }) => slices).find(({ slice }) => slice.ref === sliceRef);
	if (node === void 0) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Link, {
			className: buttonClass(),
			to: linkTo("/timeline", { project: project.id }),
			children: "Open the Timeline"
		}),
		icon: "warning",
		title: "This slice is not in the project",
		children: "It was removed or renamed in its plan, or the link is wrong."
	});
	const { slice, tasks } = node;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-1.5",
			children: [import_jsx_runtime.jsx("h2", {
				className: "text-xl/snug font-bold tracking-tight",
				children: slice.title
			}), import_jsx_runtime.jsx(StateLine, { node })]
		}),
		import_jsx_runtime.jsx(Callouts, {
			inbox,
			node,
			projectId: project.id,
			zone
		}),
		import_jsx_runtime.jsx(SliceChecks, {
			project: project.id,
			slice: slice.ref
		}),
		import_jsx_runtime.jsx(Phases, {
			node,
			zone
		}),
		import_jsx_runtime.jsxs(Group, {
			count: tasks.length,
			title: "Tasks",
			children: [subagents && import_jsx_runtime.jsxs("p", {
				className: "text-sm text-sub",
				children: [
					subagents.complete ? null : "At least ",
					subagents.verified,
					" verified running ",
					subagents.verified === 1 ? "subagent" : "subagents"
				]
			}), tasks.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sm text-sub",
				children: "No agent reported a task for this slice."
			}) : import_jsx_runtime.jsx(TaskList, {
				slice,
				tasks,
				zone
			})]
		}),
		import_jsx_runtime.jsx(Group, {
			title: "Details",
			children: import_jsx_runtime.jsx("div", {
				className: "rounded-2xl border border-edge bg-surface px-3.5 py-3",
				children: import_jsx_runtime.jsx(SliceFacts, {
					projectId: project.id,
					node,
					zone
				})
			})
		}),
		import_jsx_runtime.jsxs(Group, {
			title: "In the plan",
			children: [slice.summary === "" ? null : import_jsx_runtime.jsx("p", {
				className: "rounded-2xl border border-edge bg-surface px-3.5 py-3 phone:text-[0.9375rem]",
				children: slice.summary
			}), import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/plan", {
					project: project.id,
					plan: slice.plan,
					slice: slice.ref
				}),
				children: "Read it in the plan"
			})]
		})
	] });
}
// client/timeline/index.tsx
function TimelineScreen() {
	const isPhone = useIsPhone();
	return PAGE.isReceiver ? import_jsx_runtime.jsx(ReceiverReportTimeline, {}) : isPhone ? import_jsx_runtime.jsx(PhoneTimeline, {}) : import_jsx_runtime.jsx(Screen, {
		title: "Timeline",
		children: import_jsx_runtime.jsx(DesktopTimeline, {})
	});
}
function DesktopTimeline() {
	const { project: id, plan } = useParameters();
	const section = useProject(id);
	const area = useProjectArea();
	const inbox = useInbox()?.data ?? null;
	const repository = section?.data;
	const project = import_react.useMemo(() => repository?.state === "available" ? narrowProject(repository, area) : repository, [repository, area]);
	if (id === null) return import_jsx_runtime.jsx(ProjectList, {});
	if (section === null || project === void 0) return import_jsx_runtime.jsx(Loading, { children: "Loading the Timeline" });
	const { stale } = section;
	if (project.state === "unavailable") return import_jsx_runtime.jsx(Unreadable, { project });
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [stale === null ? null : import_jsx_runtime.jsx(StaleLine, {
		name: project.name,
		stale
	}), import_jsx_runtime.jsx(ProjectTimeline, {
		inbox,
		plan,
		project,
		showProjectLabels: area === null,
		confirmedThrough: stale === null ? void 0 : Date.parse(stale.since)
	}, project.id)] });
}
function ProjectTimeline({ project, plan, inbox, confirmedThrough, showProjectLabels }) {
	if (plan !== null && !project.plans.some(({ name }) => name === plan)) return import_jsx_runtime.jsx(PlanElsewhere, {
		plan,
		project
	});
	if (project.plans.length === 0 && project.tasks.length === 0) return import_jsx_runtime.jsx(EmptyState, {
		icon: "clock",
		title: "Nothing happened here yet",
		children: "A slice appears when someone authorizes or starts it, and a task when an agent reports it."
	});
	return import_jsx_runtime.jsx(Chart, {
		inbox,
		plan,
		project,
		confirmedThrough,
		showProjectLabels
	});
}
function PlanElsewhere({ project: { id, planVersions }, plan }) {
	const version = findVersion(planVersions, plan, null);
	const scopedLink = useProjectLink();
	const action = import_jsx_runtime.jsx(Link, {
		className: buttonClass(),
		to: scopedLink("/timeline", { project: id }),
		children: "Show all plans"
	});
	return version === void 0 ? import_jsx_runtime.jsx(EmptyState, {
		action,
		icon: "warning",
		title: "This plan is not in the project",
		children: "It was renamed or removed, or the link is wrong."
	}) : import_jsx_runtime.jsx(EmptyState, {
		action,
		icon: "clock",
		title: `${version.title} is not on the default branch yet`,
		children: "Its slices get a Timeline when the plan merges."
	});
}
function ProjectList() {
	const projects = useOverview()?.data.projects ?? [];
	if (projects.length === 0) return import_jsx_runtime.jsx(EmptyState, {
		icon: "clock",
		title: "No projects yet",
		children: "A project that you add to the dashboard gets a Timeline here."
	});
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx("ul", {
			"aria-label": "Projects",
			className: "flex flex-wrap justify-center gap-2",
			children: projects.map(({ id, name }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/timeline", { project: id }),
				children: name
			}) }, id))
		}),
		icon: "clock",
		title: "Choose a project",
		children: "The Timeline shows one project at a time."
	});
}
// client/shell/counts.ts
function useRunningCount(projectId = null) {
	const overview = useOverview();
	const cachedAt = useCachedTime();
	const hasOldProjects = useOldProjects().some(({ id }) => projectId === null || id === projectId);
	const scope = projectId === null ? overview?.data : overview?.data.projects.find(({ id }) => id === projectId);
	if (scope === void 0) return {
		text: "–",
		words: "Running tasks not known yet",
		phoneNote: null,
		label: "running",
		isCached: false,
		isSome: false,
		verified: 0
	};
	const { coverage, verified } = scope.activeCount;
	const isPartial = coverage !== "complete" && (overview?.data.projects.length ?? 0) > 0;
	const isCached = cachedAt !== null || hasOldProjects;
	const count = String(verified);
	const unknown = PAGE.isReceiver && isPartial && verified === 0;
	const text = unknown ? "–" : isPartial ? `${count}+` : count;
	const qualifier = cachedAt !== null ? ` at ${cachedAt}` : hasOldProjects ? " with cached data" : "";
	return {
		text,
		words: unknown ? `Running total unknown${qualifier}` : `${isPartial ? "At least " : ""}${count} running${qualifier}`,
		phoneNote: isCached || isPartial || verified > 0 ? text + qualifier : null,
		isCached,
		label: cachedAt !== null ? `at ${cachedAt}` : hasOldProjects ? "cached" : "running",
		isSome: verified > 0,
		verified
	};
}
// client/shell/plan-tab.tsx
var PLAN_TAB = { resolvePlan: true };
function usePlanChoices() {
	const { project, area, of, plan, worktree, slice, show, status } = useParameters();
	const connection = useConnection();
	const projects = useProjects();
	const summaries = useReceiverPlans(PAGE.isReceiver && slice !== null && (project === null || plan === null));
	if (slice === null || project !== null && plan !== null) return [];
	const owner = project ?? of;
	const owns = (id) => owner === null || id === owner;
	if (PAGE.isReceiver) return summaries.flatMap(({ project: section, plans, detail, status: availability }) => {
		if (!owns(section.id) || section.state !== "available" || availability !== "available") return [];
		return plans.flatMap(({ key, slices }) => (plan === null || plan === key) && slices.some(({ id }) => slice === key + "/" + id) ? [{
			name: section.name,
			title: excerptTitle(detail?.find((row) => row.key === key)?.title.text, key),
			place: {
				project: section.id,
				plan: key,
				slice,
				show,
				status
			}
		}] : []);
	});
	if (owner === null && (connection === "connecting" || connection === "reconnecting")) return null;
	const choices = projects.flatMap((section) => {
		if (!owns(section.id) || section.state !== "available") return [];
		const matched = section.slices.find((row) => row.ref === slice && (plan === null || row.plan === plan));
		if (matched === void 0) return [];
		const version = findVersion(section.planVersions, matched.plan, worktree) ?? findVersion(section.planVersions, matched.plan, null);
		if (version === void 0) return [];
		return [{
			name: section.name,
			title: version.title,
			place: {
				project: section.id,
				plan: version.plan,
				worktree: version.source.kind === "worktree" ? version.source.id : null,
				slice,
				show,
				status,
				area
			}
		}];
	});
	return owner === null && connection === "unreachable" && choices.length === 1 ? [] : choices;
}
function PlanTabScreen() {
	const { slice } = useParameters();
	const location = useLocation();
	const state = location.state;
	const fromTab = typeof state === "object" && state !== null && "resolvePlan" in state && state.resolvePlan === true;
	const choices = usePlanChoices();
	if (choices === null) return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(Loading, { children: "Checking which project owns this slice" })
	});
	const [only] = choices;
	if (only && choices.length === 1 && (!PAGE.isReceiver || fromTab || location.key === "default")) return import_jsx_runtime.jsx(Navigate, {
		replace: true,
		to: linkTo("/plan", only.place)
	});
	if (choices.length < 2) return import_jsx_runtime.jsx(PlanScreen, {});
	return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsxs(EmptyState, {
			icon: "document",
			title: "Choose the project for this slice",
			action: import_jsx_runtime.jsx("div", {
				className: "flex flex-wrap justify-center gap-2",
				children: choices.map(({ name, title, place }) => import_jsx_runtime.jsxs(Link, {
					className: buttonClass(),
					replace: true,
					to: linkTo("/plan", place),
					children: [
						name,
						" · ",
						title
					]
				}, place.project))
			}),
			children: [slice, " appears in more than one project."]
		})
	});
}
// client/shell/receiver-telemetry.ts
function sourceAway(report, sources) {
	const matching = sources.filter(({ name }) => name === report.source);
	return matching.length > 0 && matching.every(({ status }) => status !== "current");
}
function questionBadge(reports, projects, now, sources, actions = []) {
	const selected = new Set(projects.map(({ id }) => id));
	const open = actions.filter((row) => row.state === "open" && row.expiresAt > now && selected.has(row.project));
	const recent = open.filter((row) => row.confirmedUntil > now);
	const authorized = sources?.filter((row) => selected.has(row.project));
	if (authorized?.length === 0 && open.length === 0) return {
		text: "–",
		label: "Question sharing is off for this selection"
	};
	const authorizedKeys = authorized && new Set(authorized.map(questionSourceKey));
	const usable = reports.filter((report) => report.expiresAt > now && selected.has(report.project) && (authorizedKeys === void 0 || authorizedKeys.has(questionSourceKey(report))));
	const current = usable.filter((report) => reportIsRecent(report, now));
	const countOf = (rows, requests) => new Set([...rows.flatMap((row) => row.questions.flatMap(({ id, deadline }) => deadline === null || deadline > now ? [`${row.project}/${id}`] : [])), ...requests.map((row) => `${row.project}/${row.id}`)]).size;
	const count = countOf(current, recent);
	const recentKeys = new Set(current.map(questionSourceKey));
	if (open.length === recent.length && authorized && authorized.length > 0 && authorized.every((row) => (row.status === "available" || row.status === "empty") && recentKeys.has(questionSourceKey(row)))) return {
		text: String(count),
		label: `${String(count)} open at last report`
	};
	const last = countOf(usable, open);
	if (last > count) return {
		text: `${String(last)}?`,
		label: `${String(last)} open at last report. Current total unknown.`
	};
	if (count > 0) return {
		text: `${String(count)}+`,
		label: `At least ${String(count)} open in recent reports. Question coverage is incomplete or unknown.`
	};
	return {
		text: "–",
		label: "Open question total unknown"
	};
}
function bindingSnapshot(readings, now) {
	return readings.filter((row) => row.expiresAt > now).toSorted((a, b) => a.reading.remainingPercent - b.reading.remainingPercent || b.lastRead - a.lastRead)[0];
}
// client/shell/receiver-capacity.tsx
function ReceiverCapacity({ project }) {
	const workspace = useReceiverWorkspace();
	const sources = useProjects().flatMap(({ sharing }) => sharing?.sources ?? []);
	const now = useNow();
	const activityNow = useActivityNow();
	const rows = workspace?.snapshots.filter((row) => row.kind === "quota").filter((row) => row.expiresAt > activityNow) ?? [];
	const providers = [
		"claude",
		"codex",
		"antigravity",
		"other"
	].filter((provider) => rows.some((row) => row.reading.provider === provider));
	return import_jsx_runtime.jsxs(Popover, {
		label: "Capacity",
		buttonClass: "inline-flex min-h-7.5 items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-xs text-sub hover:bg-hover aria-expanded:bg-hover",
		button: providers.length === 0 ? import_jsx_runtime.jsxs("span", { children: [
			"Quota ",
			import_jsx_runtime.jsx("b", { children: "–" }),
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: " · No shared quota readings"
			})
		] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
			className: "sr-only",
			children: "Shared capacity left:"
		}), providers.map((provider) => {
			const reading = bindingSnapshot(rows.filter((row) => row.reading.provider === provider), activityNow);
			if (reading === void 0) return null;
			const percent = reading.reading.remainingPercent;
			const stale = !reportIsRecent(reading, activityNow) || sourceAway(reading, sources);
			return import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-center gap-1",
				title: `${providerName(provider)} · Read ${clockTime(reading.lastRead, now)}`,
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "inline-flex",
						children: import_jsx_runtime.jsx(ProviderMark, { provider })
					}),
					import_jsx_runtime.jsxs("span", {
						"aria-hidden": "true",
						className: "grid gap-0.5",
						children: [import_jsx_runtime.jsxs("b", {
							className: "font-mono leading-none",
							children: [
								percent,
								"%",
								stale ? "?" : ""
							]
						}), import_jsx_runtime.jsx(Meter, {
							className: "w-full",
							isStale: stale,
							label: "",
							left: percent
						})]
					}),
					import_jsx_runtime.jsxs("span", {
						className: "sr-only",
						children: [
							providerName(provider),
							" ",
							percent,
							"%",
							stale ? " at its last reading" : "",
							"."
						]
					})
				]
			}, provider);
		})] }),
		children: [
			import_jsx_runtime.jsx("h2", {
				className: "label",
				children: "Shared capacity left"
			}),
			rows.length === 0 ? import_jsx_runtime.jsx("p", { children: workspace?.availability.quota === "off" ? "Quota sharing is off for this viewer." : "No permitted, unexpired quota reading is available." }) : null,
			rows.map((row) => import_jsx_runtime.jsxs("div", {
				className: "rounded-lg border border-edge bg-panel px-2 py-1.5",
				children: [
					import_jsx_runtime.jsxs("p", {
						className: "flex items-center gap-1.5 text-ink",
						children: [
							import_jsx_runtime.jsx(ProviderMark, { provider: row.reading.provider }),
							providerName(row.reading.provider),
							" · ",
							row.window,
							import_jsx_runtime.jsxs("b", {
								className: "ml-auto font-mono",
								children: [row.reading.remainingPercent, "%"]
							})
						]
					}),
					import_jsx_runtime.jsx(SnapshotReadAt, { row }),
					import_jsx_runtime.jsx("p", { children: row.reading.resetAt === null ? "Reset unknown" : `Resets ${clockTime(row.reading.resetAt, now)}` })
				]
			}, snapshotViewKey(row))),
			import_jsx_runtime.jsx(Link, {
				className: "rounded-lg px-2 py-1.5 hover:bg-hover hover:text-ink",
				to: linkTo("/quota", { project }),
				children: "Open Quota"
			})
		]
	});
}
// client/shell/desktop-bar.tsx
var BASE_VIEWS = [
	["/plan", "Plan"],
	["/list", "List"],
	["/board", "Board"],
	["/graph", "Graph"],
	["/timeline", "Timeline"]
];
var VIEWS = PAGE.isReceiver || PAGE.isPhoneListener ? BASE_VIEWS : [...BASE_VIEWS, ["/hub", "Hub"]];
function DesktopBar() {
	const bar = import_react.useRef(null);
	const path = usePath();
	const server = useServer();
	const { project, area, plan, worktree, slice, show, status, item, of } = useParameters();
	const place = {
		project,
		area: PAGE.isReceiver ? null : area,
		plan,
		worktree: PAGE.isReceiver ? null : worktree,
		slice,
		show,
		status,
		of
	};
	const planChoices = usePlanChoices();
	const planPlace = planChoices?.length === 1 ? planChoices[0]?.place ?? place : place;
	const viewerLink = (to) => linkTo(to, { project });
	const showPlanPicker = !PAGE.isReceiver || path === "/plans" || path === "/slice" || VIEWS.some(([view]) => view === path);
	import_react.useLayoutEffect(() => {
		const header = bar.current;
		if (!header) return;
		const root = document.documentElement;
		const measure = () => {
			root.style.setProperty("--dashboard-bar-height", `${String(header.getBoundingClientRect().height)}px`);
		};
		const observer = new ResizeObserver(measure);
		measure();
		observer.observe(header);
		return () => {
			observer.disconnect();
			root.style.removeProperty("--dashboard-bar-height");
		};
	}, []);
	return import_jsx_runtime.jsxs("header", {
		ref: bar,
		className: "dashboard-bar relative flex min-h-11.5 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-edge bg-surface px-3 py-1 compact:gap-x-1",
		children: [
			import_jsx_runtime.jsx("button", {
				className: "sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded-lg focus:bg-mint focus:px-3 focus:py-1.5 focus:font-semibold focus:text-on-fill",
				type: "button",
				onClick: () => {
					document.querySelector("h1")?.focus();
				},
				children: "Skip to the content"
			}),
			import_jsx_runtime.jsxs(Link, {
				className: "inline-flex min-h-7.5 shrink-0 items-center gap-1.5 text-sm font-bold tracking-tight",
				to: "/plans",
				children: [
					import_jsx_runtime.jsxs("svg", {
						"aria-hidden": "true",
						className: "size-[17px] shrink-0",
						viewBox: "0 0 512 512",
						children: [import_jsx_runtime.jsx("path", {
							d: "M152 214V306a104 104 0 0 0 208 0V236",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: "48",
							strokeLinecap: "round",
							strokeLinejoin: "round"
						}), import_jsx_runtime.jsx("circle", {
							className: "fill-amber",
							cx: "360",
							cy: "132",
							r: "54"
						})]
					}),
					"Upshot",
					server === null ? null : import_jsx_runtime.jsxs("span", {
						className: "rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim phone:hidden",
						children: ["v", server.data.version.replace(/-.*/, "")]
					})
				]
			}),
			import_jsx_runtime.jsxs("nav", {
				"aria-label": "Project and plan",
				className: "flex min-w-0 items-center gap-1",
				children: [import_jsx_runtime.jsx(ProjectPicker, {}), showPlanPicker ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					className: "text-dim",
					children: "/"
				}), import_jsx_runtime.jsx(PlanPicker, {})] }) : null]
			}),
			import_jsx_runtime.jsx(Tabs, {
				className: "shrink-0",
				label: "Views",
				children: VIEWS.map(([to, name]) => import_jsx_runtime.jsx(Tab, {
					isCurrent: to === path,
					state: to === "/plan" ? PLAN_TAB : void 0,
					to: linkTo(to, to === "/timeline" ? {
						...place,
						item
					} : to === "/plan" ? planPlace : place),
					children: name
				}, to))
			}),
			import_jsx_runtime.jsxs("div", {
				className: "dashboard-telemetry ml-auto flex min-w-0 flex-wrap items-center gap-1",
				children: [
					import_jsx_runtime.jsx(NeedsYouLink, {
						isCurrent: path === "/needs-you",
						project
					}),
					import_jsx_runtime.jsx(Running, { project }),
					PAGE.isReceiver ? import_jsx_runtime.jsx(ReceiverCapacity, { project }) : import_jsx_runtime.jsx(Capacity, {}),
					import_jsx_runtime.jsx(ConnectionButton, {}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/insights" ? "page" : void 0,
						"aria-label": "Insights",
						className: iconButtonClass,
						title: "Insights",
						to: PAGE.isReceiver ? viewerLink("/insights") : "/insights",
						children: import_jsx_runtime.jsx(Icon, { name: "insights" })
					}),
					PAGE.isReceiver ? import_jsx_runtime.jsx(RetrieverLink, {}) : import_jsx_runtime.jsx(Link, {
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
var bare = "inline-flex min-h-7.5 items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-1.5 text-sub hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
var picker = "inline-flex min-h-7.5 min-w-0 items-center gap-1 rounded-lg border border-transparent px-1.5 font-semibold hover:border-edge hover:bg-hover aria-expanded:border-edge aria-expanded:bg-hover";
var choice = "flex min-h-8 items-center gap-2 rounded-lg px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=true]:bg-mint/10 aria-[current=true]:font-semibold aria-[current=true]:text-mint";
function ProjectPicker() {
	const overview = useOverview();
	const sections = useProjects();
	const inbox = useInbox()?.data ?? null;
	const selectedArea = useProjectArea();
	const path = usePath();
	const view = useView();
	const first = useFirstView();
	const { project, show, status, section } = useParameters();
	const receiverPlace = {
		show,
		status,
		section: path === "/settings" ? section : null
	};
	const projects = overview?.data.projects ?? [];
	const name = selectedArea === null ? projects.find(({ id }) => id === project)?.name ?? "All projects" : areaName(selectedArea);
	const attention = path === "/running" ? path : path === "/needs-you" || path === "/replies" || path === "/question" ? "/needs-you" : null;
	const destination = PAGE.isReceiver ? path === "/slice" ? "/list" : path ?? "/plans" : view ?? first;
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "label shrink-0 whitespace-nowrap max-[1600px]:sr-only",
				children: "Project"
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "min-w-0 max-w-36 truncate",
				title: name,
				children: name
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-3 shrink-0 text-dim",
				name: "down"
			})
		] }),
		buttonClass: `${picker} shrink-[3]`,
		label: "Choose a project",
		children: [import_jsx_runtime.jsx(Link, {
			"aria-current": project === null ? "true" : void 0,
			className: choice,
			to: PAGE.isReceiver ? linkTo(destination, receiverPlace) : "/plans",
			children: "All projects"
		}), projects.map(({ id, name: one }) => {
			const section = sections.find((row) => row.id === id);
			const entries = PAGE.isReceiver || section?.state !== "available" ? [] : entriesOf(section, inbox);
			if (entries.length === 0) return import_jsx_runtime.jsx(Link, {
				"aria-current": id === project ? "true" : void 0,
				className: choice,
				to: linkTo(destination, PAGE.isReceiver ? {
					project: id,
					...receiverPlace
				} : { project: id }),
				children: one
			}, id);
			const open = (area) => section?.state === "available" ? narrowProject(section, area).slices.filter((slice) => slice.state !== "merged").length : 0;
			const to = attention ?? destination;
			return import_jsx_runtime.jsxs("div", {
				className: "shrink-0",
				children: [import_jsx_runtime.jsxs(Link, {
					"aria-current": id === project && selectedArea === null ? "true" : void 0,
					className: choice,
					to: linkTo(to, { project: id }),
					children: [
						one,
						" ",
						import_jsx_runtime.jsx("span", {
							className: "text-xs text-dim",
							children: "whole repository"
						}),
						" ",
						import_jsx_runtime.jsxs("span", {
							className: "ml-auto shrink-0 text-xs text-dim",
							children: [open(null), " open"]
						})
					]
				}), import_jsx_runtime.jsx("div", {
					role: "group",
					"aria-label": one,
					className: "ml-3 border-l border-edge pl-1",
					children: entries.map((area, index) => import_jsx_runtime.jsxs(Link, {
						"aria-current": id === project && area === selectedArea ? "true" : void 0,
						className: choice + " wrap-anywhere",
						to: linkTo(to, {
							project: id,
							area
						}),
						children: [
							area === "" ? null : import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: areaMark(index)
							}),
							import_jsx_runtime.jsx("span", {
								className: "min-w-0",
								children: areaName(area)
							}),
							" ",
							import_jsx_runtime.jsx("span", {
								className: "ml-auto shrink-0 text-xs text-dim",
								children: area === "" && section?.state === "available" ? thingCount(unplacedThings(section, inbox)) : `${String(open(area))} open`
							})
						]
					}, area))
				})]
			}, id);
		})]
	});
}
function thingCount(count) {
	return `${String(count)} ${count === 1 ? "thing" : "things"}`;
}
function PlanPicker() {
	return PAGE.isReceiver ? import_jsx_runtime.jsx(SharedPlanPicker, {}) : import_jsx_runtime.jsx(LocalPlanPicker, {});
}
function SharedPlanPicker() {
	const { project, of, plan, show, status } = useParameters();
	const path = usePath();
	const owner = project ?? of;
	const summary = useReceiverPlans().find((row) => row.project.id === owner);
	const plans = summary?.plans ?? [];
	if (plans.length === 0) return import_jsx_runtime.jsx("span", {
		className: "truncate px-1.5 text-dim",
		children: owner === null ? "No project chosen" : summary?.detailLoading ? "Loading plans" : summary?.status === "off" || summary?.status === "available" ? "No shared plans" : "Plans unavailable"
	});
	const to = path === "/slice" || path === "/plans" ? "/plan" : path ?? "/plan";
	const selected = plans.find((row) => row.key === plan);
	const titleFor = (key) => excerptTitle(summary?.detail?.find((row) => row.key === key)?.title.text, key);
	const progress = selected === void 0 ? `${String(plans.filter((row) => row.slices.some((slice) => slice.state !== "merged")).length)} open` : mergedProgress(selected.slices);
	return import_jsx_runtime.jsx(Popover, {
		buttonClass: picker,
		label: "Choose a plan",
		button: import_jsx_runtime.jsx(import_jsx_runtime.Fragment, { children: import_jsx_runtime.jsx(PickerLabel, {
			title: selected ? titleFor(selected.key) : "All plans",
			progress,
			cached: summary?.saved === true
		}) }),
		children: [null, ...plans.map((row) => row.key)].map((key) => import_jsx_runtime.jsx(Link, {
			"aria-current": key === plan ? "true" : void 0,
			className: choice + " wrap-anywhere",
			to: linkTo(to, {
				project,
				of,
				plan: key,
				show,
				status
			}),
			children: key === null ? "All plans" : titleFor(key)
		}, key ?? ""))
	});
}
function LocalPlanPicker() {
	const view = useView();
	const first = useFirstView();
	const { project: id, plan, worktree, show } = useParameters();
	const section = useProject(id);
	const area = useProjectArea();
	const data = section?.data;
	const project = data?.state === "available" ? narrowProject(data, area) : data;
	if (project?.state !== "available" || project.planVersions.length === 0) return import_jsx_runtime.jsx("span", {
		className: "truncate px-1.5 text-dim",
		children: id === null ? "No project chosen" : "No plans"
	});
	const open = findVersion(project.planVersions, plan, worktree);
	const title = open?.title ?? "All plans";
	const progress = open === void 0 ? `${String(new Set(project.slices.filter((row) => row.state !== "merged").map((row) => row.plan)).size)} open` : open.source.kind === "default" ? mergedProgress(project.slices.filter((row) => row.plan === open.plan)) : null;
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsx(PickerLabel, {
			title,
			progress,
			cached: section?.stale != null
		}),
		buttonClass: picker,
		label: "Choose a plan",
		children: [import_jsx_runtime.jsx(Link, {
			"aria-current": plan === null ? "true" : void 0,
			className: choice,
			to: linkTo(view ?? first, {
				project: id,
				area,
				show
			}),
			children: "All plans"
		}), project.planVersions.map((version) => {
			const { source } = version;
			const worktreeId = source.kind === "default" ? null : source.id;
			return import_jsx_runtime.jsxs(Link, {
				"aria-current": version === open ? "true" : void 0,
				className: choice,
				to: linkTo(view ?? "/plan", {
					project: id,
					area,
					plan: version.plan,
					worktree: worktreeId,
					show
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
function mergedProgress(slices) {
	return `${String(slices.filter((row) => row.state === "merged").length)}/${String(slices.length)} merged`;
}
function PickerLabel({ title, progress, cached }) {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("span", {
			className: "sr-only",
			children: "Plan"
		}),
		import_jsx_runtime.jsx("span", {
			className: "min-w-0 max-w-40 truncate",
			title,
			children: title
		}),
		progress === null ? null : import_jsx_runtime.jsxs("small", {
			className: "shrink-0 whitespace-nowrap font-mono font-medium text-dim",
			title: progress + (cached ? " · saved" : ""),
			children: [import_jsx_runtime.jsxs("span", {
				className: "max-[1600px]:sr-only",
				children: [progress, cached ? " · saved" : ""]
			}), import_jsx_runtime.jsxs("span", {
				"aria-hidden": "true",
				className: "min-[1601px]:hidden",
				children: [
					progress.split(" ")[0],
					progress.endsWith(" open") ? " open" : "",
					cached ? "?" : ""
				]
			})]
		}),
		import_jsx_runtime.jsx(Icon, {
			className: "size-3 shrink-0 text-dim",
			name: "down"
		})
	] });
}
function useView() {
	const path = usePath();
	return VIEWS.find(([view]) => view === path)?.[0] ?? null;
}
function NeedsYouLink({ isCurrent, project }) {
	const summaryId = import_react.useId();
	const inbox = useInbox();
	const projects = useProjects();
	const workspace = useReceiverWorkspace();
	const overview = useOverview();
	const now = useActivityNow();
	if (PAGE.isReceiver) {
		const reports = withoutActionCopies(workspace).filter((row) => row.kind === "questions");
		const scope = overview?.data.projects.filter(({ id }) => project === null || project === id) ?? [];
		const { text, label } = workspace?.availability.questions === "off" ? {
			text: "–",
			label: "Question sharing is off"
		} : questionBadge(reports, scope, now, workspace?.questionSources, workspace?.actions);
		return import_jsx_runtime.jsxs(Link, {
			"aria-current": isCurrent ? "page" : void 0,
			"aria-label": "Needs you",
			"aria-describedby": summaryId,
			title: label,
			className: bare + " phone:min-w-11 phone:justify-center",
			to: linkTo("/needs-you", { project }),
			children: [
				import_jsx_runtime.jsx(Icon, {
					className: "size-3.5",
					name: "inbox"
				}),
				import_jsx_runtime.jsx("span", {
					className: "phone:sr-only",
					children: "Needs you"
				}),
				import_jsx_runtime.jsx("b", {
					className: "font-mono text-amber",
					children: text
				}),
				import_jsx_runtime.jsx("span", {
					className: "sr-only",
					id: summaryId,
					children: label
				})
			]
		});
	}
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
function Running({ project }) {
	const scope = PAGE.isReceiver ? project : null;
	const { text, words, label, isCached, isSome, verified } = useRunningCount(scope);
	const subagents = useRunningSubagents(scope);
	const isConnected = useIsConnected();
	const separateProofs = subagents.verified > verified;
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(LiveDot, { isLive: (isSome || subagents.verified > 0) && isConnected && !isCached }),
			import_jsx_runtime.jsxs("span", {
				className: "sr-only",
				children: [separateProofs ? "Running assignments. " : null, words]
			}),
			import_jsx_runtime.jsxs("span", {
				"aria-hidden": "true",
				className: "inline-flex gap-1",
				children: [import_jsx_runtime.jsx("b", {
					className: "font-mono font-semibold text-ink",
					children: text
				}), import_jsx_runtime.jsx("span", { children: separateProofs ? verified === 1 ? "task" : "tasks" : label })]
			}),
			subagents.verified > 0 || subagents.coverage === "complete" ? import_jsx_runtime.jsxs("small", {
				className: "rounded border border-edge px-1 text-dim",
				title: subagentWords(subagents),
				children: [
					subagents.verified,
					subagents.coverage === "partial" ? "+" : "",
					" sub"
				]
			}) : null
		] }),
		buttonClass: bare,
		label: "Running tasks",
		children: [
			import_jsx_runtime.jsx("h2", {
				className: "label",
				children: isCached ? `Running ${label === "cached" ? "with cached data" : label}` : "Running now"
			}),
			import_jsx_runtime.jsx(RunningPanel, { projectId: scope }),
			import_jsx_runtime.jsx(Link, {
				className: choice,
				to: linkTo("/running", { project: scope }),
				children: "Open Running"
			})
		]
	});
}
function Capacity() {
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsx(CapacityMeters, {}),
		buttonClass: bare,
		label: "Capacity",
		children: [
			import_jsx_runtime.jsx("h2", {
				className: "label",
				children: "Capacity left"
			}),
			import_jsx_runtime.jsx(CapacityPanel, {}),
			import_jsx_runtime.jsx(Link, {
				className: choice,
				to: "/quota",
				children: "Open Quota"
			})
		]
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
	const running = useRunningCount();
	const quota = useQuota();
	const shared = useReceiverQuestions(null);
	const needs = PAGE.isReceiver ? shared.count : inbox === null ? 0 : needsYou(inbox.data, projects).count;
	const needsNote = needs === 0 ? null : PAGE.isReceiver ? questionCountLabel(needs, shared.coverage) : String(needs);
	const isUsedUp = quota?.data.pools.some((pool) => bindingWindow(pool)?.remaining === 0) ?? false;
	if (path === null || parentOf(path) !== null) return null;
	return import_jsx_runtime.jsxs("nav", {
		"aria-label": "Main",
		className: "sticky bottom-0 z-10 grid grid-cols-4 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)]",
		children: [
			import_jsx_runtime.jsx(PhoneTab, {
				badge: needs === 0 ? null : import_jsx_runtime.jsxs(Badge, {
					className: "bg-amber",
					children: [needs, PAGE.isReceiver && shared.coverage !== "complete" ? " known" : ""]
				}),
				current: path === "/needs-you",
				icon: "inbox",
				name: "Needs you",
				note: PAGE.isReceiver ? null : needsNote,
				description: PAGE.isReceiver ? needsNote ?? void 0 : void 0,
				to: "/needs-you"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: running.phoneNote === null ? null : import_jsx_runtime.jsxs(Badge, {
					className: running.isCached ? "bg-amber" : "bg-mint",
					children: [running.text, running.isCached ? "?" : ""]
				}),
				current: path === "/running" || path === "/timeline",
				icon: "pulse",
				name: "Running",
				note: running.phoneNote,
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
function PhoneTab({ to, name, icon, current, badge, note, description }) {
	return import_jsx_runtime.jsxs(Link, {
		"aria-current": current ? "page" : void 0,
		"aria-description": description,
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
		className: `absolute -top-1.5 left-3.5 min-w-4.5 rounded-full px-1 text-center font-mono text-2xs/4.5 font-bold whitespace-nowrap text-on-fill ring-2 ring-surface ${className}`,
		children
	});
}
// client/shell/receiver.tsx
function OpenOnPCScreen() {
	const { project } = useParameters();
	return import_jsx_runtime.jsx(Screen, {
		title: "Open on this PC",
		children: import_jsx_runtime.jsxs("section", {
			className: "max-w-3xl rounded-xl border border-edge bg-surface p-3.5",
			children: [
				import_jsx_runtime.jsx("h2", {
					className: "font-semibold",
					children: "Open the local dashboard"
				}),
				import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: [
						"On the PC that holds the original data, run ",
						import_jsx_runtime.jsx(OpenCommand, {}),
						". Select the project and view after the dashboard opens."
					]
				}),
				import_jsx_runtime.jsx(Link, {
					className: buttonClass("quiet") + " mt-2",
					to: linkTo("/plans", { project }),
					children: "Full dashboard"
				})
			]
		})
	});
}
// client/shell/index.tsx
var SHARED_SCREENS = {
	"/needs-you": NeedsYouScreen,
	"/question": QuestionScreen,
	"/replies": RepliesScreen,
	"/running": RunningScreen,
	"/timeline": TimelineScreen,
	"/plans": PlansScreen,
	"/plan": PlanTabScreen,
	"/slice": SliceScreen,
	"/list": ListScreen,
	"/board": BoardScreen,
	"/graph": GraphScreen,
	"/quota": QuotaScreen,
	"/insights": InsightsScreen,
	"/settings": SettingsScreen
};
var SCREENS = {
	...SHARED_SCREENS,
	"/hub": HubScreen
};
var RECEIVER_SCREENS = {
	...SHARED_SCREENS,
	"/open-on-pc": OpenOnPCScreen,
	"/companion": Companion,
	"/companion/running": Companion,
	"/companion/plans": Companion,
	"/companion/needs-you": Companion,
	"/companion/quota": Companion,
	"/companion/receiver": Companion
};
var routes = [{
	path: "/",
	Component: Shell,
	ErrorBoundary: Broken,
	children: [
		{
			index: true,
			Component: FirstScreen
		},
		...PAGE.isReceiver ? Object.keys(RECEIVER_PARENTS).map((path) => ({
			path,
			Component: BoundReceiverScreen
		})) : Object.entries(SCREENS).map(([path, Component]) => ({
			path,
			Component
		})),
		{
			path: "*",
			Component: UnknownAddress
		}
	]
}];
function BoundReceiverScreen() {
	const path = usePath();
	const { project } = useParameters();
	import_react.useEffect(() => {
		if (path !== "/timeline") return;
		setHistoryProject(project);
		return () => setHistoryProject(void 0);
	}, [path, project]);
	if (path === null || !isReceiverPath(path)) return import_jsx_runtime.jsx(UnknownAddress, {});
	const Component = RECEIVER_SCREENS[path];
	return import_jsx_runtime.jsx(Component, {});
}
function Shell() {
	const isPhone = useIsPhone();
	const path = usePath();
	const rememberLink = useFocusAfterNavigation();
	const companion = PAGE.isReceiver && isCompanionPath(path);
	const showBar = PAGE.isReceiver ? !companion : !isPhone;
	return import_jsx_runtime.jsx(SignInGate, {
		keepReceiverShell: companion,
		children: import_jsx_runtime.jsx(CheckSummaryProvider, {
			enabled: companion || path !== null && [
				"/running",
				"/timeline",
				"/plan",
				"/slice",
				"/list",
				"/board",
				"/graph"
			].includes(path),
			children: import_jsx_runtime.jsxs("div", {
				className: "flex min-h-dvh flex-col",
				onClickCapture: rememberLink,
				children: [
					showBar ? import_jsx_runtime.jsx(DesktopBar, {}) : null,
					import_jsx_runtime.jsx(Content, {}),
					isPhone ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [PAGE.isReceiver ? null : import_jsx_runtime.jsx(PhoneTabs, {}), import_jsx_runtime.jsx(ConnectionSheet, {})] }) : null,
					import_jsx_runtime.jsx(ConnectionStatus, {}),
					import_jsx_runtime.jsx(ScrollRestoration, { storageKey: "upshot.scroll" })
				]
			})
		})
	});
}
function Content() {
	const progress = useProgress();
	const overview = useOverview();
	const { project } = useParameters();
	const path = usePath();
	const { pathname } = useLocation();
	if (pathname === "/" || PAGE.isReceiver && isCompanionPath(path)) return import_jsx_runtime.jsx(Outlet, {});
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
	return import_jsx_runtime.jsx(ProjectAddress, { children: import_jsx_runtime.jsx(Outlet, {}) });
}
function ProjectAddress({ children }) {
	const { project, area, plan, slice, question, item } = useParameters();
	const section = useProject(project)?.data;
	const isPhone = useIsPhone();
	const path = usePath();
	const location = useLocation();
	const inbox = useInbox()?.data;
	if (area === null || project === null || PAGE.isReceiver || path === null) return children;
	const repository = section?.name ?? "the repository";
	const phone = isPhone || PAGE.isPhoneListener;
	const known = section?.state === "available" && listedArea(section, area);
	if (!phone && section?.state === "available") {
		const selected = inbox?.questions.find((row) => row.id === question && row.projectId === project);
		const itemArea = path === "/timeline" && slice === null ? areaForTimelineItem(section, item) : void 0;
		const corrected = selected ? areaForQuestion(section, selected) : itemArea ?? areaForPlan(section, plan, slice);
		const targetPlan = selected || slice === null ? null : slicePlan(slice);
		const planArea = areaForPlan(section, plan, null);
		const clearPlan = !selected && (targetPlan !== null || itemArea !== void 0) && planArea !== void 0 && planArea !== corrected;
		if (section.projects?.length && corrected !== void 0 && (corrected !== area || clearPlan)) {
			const search = new URLSearchParams(location.search);
			search.set("area", corrected);
			if (clearPlan) {
				search.delete("plan");
				search.delete("worktree");
			}
			const worktreePlan = targetPlan !== null && (plan === null || clearPlan) && !section.plans.some(({ name }) => name === targetPlan) ? section.planVersions.find((version) => version.plan === targetPlan) : void 0;
			if (worktreePlan?.source.kind === "worktree") {
				search.set("plan", worktreePlan.plan);
				search.set("worktree", worktreePlan.source.id);
			}
			return import_jsx_runtime.jsx(Navigate, {
				replace: true,
				state: replacingState(location, location.state),
				to: {
					...location,
					search: search.toString()
				}
			});
		}
	}
	const message = phone ? `Showing the whole repository, ${repository}. Project views are available on the PC.` : section?.state === "available" && !known ? `${areaName(area)} is unavailable. Showing the whole repository, ${repository}.` : null;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [message === null ? null : import_jsx_runtime.jsx("p", {
		role: "status",
		className: "border-b border-edge bg-surface px-4 py-2 text-sub",
		children: message
	}), children] });
}
function FirstScreen() {
	const isPhone = useIsPhone();
	const { search, hash } = useLocation();
	const pathname = PAGE.isReceiver ? "/plans" : isPhone ? "/needs-you" : "/plans";
	return import_jsx_runtime.jsx(Navigate, {
		replace: true,
		to: PAGE.isReceiver ? {
			pathname,
			search,
			hash
		} : pathname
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
var root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
var app = import_client.createRoot(root);
if (PAGE.isReceiverAdmin) app.render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(BrowserRouter, { children: import_jsx_runtime.jsx(ReceiverAdmin, {}) }) }));
else {
	startSignIn();
	installWorker();
	const router = createBrowserRouter(routes);
	app.render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(RouterProvider, { router }) }));
}
