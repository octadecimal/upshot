import { n as __toESM } from "./rolldown-runtime.js";
import { $ as ErrorState, $t as providerOf, A as useGeneral, An as bindingWindow, At as rightNow, B as useProjects, Bt as workIn, C as startSignIn, Ct as taskMachineLabel, D as useConnection, Dt as ticksIn, Et as panned, F as useNow, Fn as windowName, Ft as isInside, Gt as phaseOf, H as useReceiverWorkspace, Ht as showsTasks, I as useOldProjects, It as previewLanes, J as shortDuration, Jn as sliceStateSchema, Jt as MINUTE, K as clockTime, Kt as waitedFor, L as useOverview, Lt as runningNow, M as useIsConnected, Mn as poolState, Mt as earliestIn, N as useIsDemo, Nt as flatSlices, O as useDataTime, Ot as windowOf, P as useLastContact, Pt as isAtWork, Q as EmptyState, Qt as modelName, R as useProgress, Rt as timelineOf, S as SignInGate, T as useReceiverSummaries, Tt as concurrencyIn, U as useServer, Un as findVersion, Ut as isLongWait, V as useQuota, Vt as foldedTask, Wt as phaseDuration, X as Tab, Xn as PAGE, Xt as isSession, Y as Choice, Yt as isRunning, Z as Tabs, Zn as installWorker, Zt as lastNote, _ as useIsPhone, _t as buttonClass, an as cluster, at as Sheet, bt as ConnectionProblem, c as Screen, cn as closeRequestSchema, ct as ProviderMark, d as ConnectionButton, dn as replyBodySchema, dt as isLow, en as spanOf, et as Loading, f as ConnectionSheet, fn as replySchema, ft as providerName, g as linkTo, gt as IconButton, h as isCompanionPath, ht as Button, i as sendWords, it as Dialog, j as useInbox, jn as describeReaderProblem, kt as zoomedTo, l as ProjectFilter, ln as dismissRequestSchema, lt as ReplyMark, m as RECEIVER_PARENTS, mt as Field, n as isSame, nn as openQuestions, nt as SaveStatus, on as milestonesIn, ot as LiveDot, p as ConnectionStatus, q as longDuration, qt as DAY, r as post, rn as waitingLabel, rt as Popover, sn as CLOSED_BY_PERSON, st as Meter, t as needsYou, tn as timeOf, u as useFirstView, un as hasNoResult, ut as StageMark, v as useParameters, vt as iconButtonClass, wt as RANGES$2, x as OpenCommand, y as usePath, yt as Icon, z as useProject, zt as viewOf } from "./base.js";
import { r as require_react, t as require_client } from "./react-dom.js";
import { a as Navigate, c as useLocation, d as Action, i as useSearchParams, l as useNavigate, n as ScrollRestoration, o as Outlet, r as createBrowserRouter, s as RouterProvider, t as Link, u as useNavigationType } from "./router.js";
import { a as ReceiverAdmin, i as useCachedTime, n as RunningScreen, o as SettingsScreen, r as RunningTabs, t as RunningPanel } from "./settings.js";
import { S as uuid, h as object, i as require_jsx_runtime, n as hookstate, r as useHookstate, s as array, u as int, v as string } from "./vendor.js";
import { a as PlanScreen, i as BoardScreen, n as ListScreen, o as InsightsScreen, r as GraphScreen, t as PlansScreen } from "./plans.js";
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
	const reports = projects.flatMap((project) => project.sharing?.sources ?? []);
	const sources = Array.from(Map.groupBy(reports, (row) => row.name).values(), (rows) => {
		const newest = rows.reduce((latest, row) => (row.lastContact ?? 0) > (latest.lastContact ?? 0) ? row : latest);
		const status = rows.every((row) => row.status === newest.status) ? newest.status : "partial coverage";
		const lastRead = rows.reduce((latest, row) => Math.max(latest ?? 0, row.lastRead ?? 0) || null, null);
		return {
			...newest,
			status,
			lastRead
		};
	});
	const complete = groups.length > 0 && groups.every((group) => group.complete);
	return {
		groups,
		sources,
		complete,
		current: projects.some((project) => project.sharing?.activityCoverage === "complete" || project.sharing?.activityCoverage === "partial"),
		count: complete ? groups.reduce((count, row) => count + row.tasks.length, 0) : null,
		off: reports.length > 0 && reports.every((row) => row.status === "sharing off")
	};
}
// client/companion/cards.tsx
var import_jsx_runtime = require_jsx_runtime();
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
function FeedEmpty({ feed, workspace, project }) {
	const [name, message] = EMPTY_FEED[feed];
	const off = workspace?.availability[feed] === "off";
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
						snapshot.questions.length === 0 ? import_jsx_runtime.jsx("p", { children: "No open questions in this snapshot." }) : import_jsx_runtime.jsx("ul", {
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
// client/companion/index.tsx
var RUNNING = {
	path: "/companion",
	name: "Running",
	icon: "pulse"
};
var NAV = [RUNNING, ...Object.values(FEED_NAV)];
var HEALTH = "/companion/receiver";
var ROLE = {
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
var WAIT = {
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
	const summaries = useReceiverSummaries();
	const workspace = useReceiverWorkspace();
	const now = useNow();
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
	const allActivity = project === null ? activity : companionActivity(listed);
	const unavailableSelection = ready && project !== null && !overview.data.projects.some((row) => row.id === project);
	const snapshots = ready ? workspace?.snapshots ?? [] : [];
	const plans = ready ? summaries.filter((row) => chosen.some((one) => one.id === row.project.id)) : [];
	const questions = snapshots.flatMap((snapshot) => {
		if (snapshot.kind !== "questions") return [];
		const owner = chosen.find((row) => row.id === snapshot.project);
		return owner === void 0 ? [] : [{
			snapshot,
			name: owner.name
		}];
	});
	const quota = snapshots.filter((row) => row.kind === "quota");
	const questionCount = questions.reduce((total, row) => total + row.snapshot.questions.length, 0);
	const badge = activity.complete ? questionCount : void 0;
	const prioritize = compact && !allActivity.current && questionCount > 0;
	const offFeeds = FEEDS.filter((feed) => workspace?.availability[feed] === "off" && (feed !== "plans" || plans.every((row) => row.source === null)));
	const activityOff = allActivity.off || listed.length === 0 && offFeeds.length === FEEDS.length;
	const allOff = activityOff && offFeeds.length === FEEDS.length;
	const full = linkTo("/plans", { project: ready && !unavailableSelection ? project : null });
	const status = connected ? "Receiver online" : connection === "unreachable" ? "Receiver unreachable" : connection === "sign-in-needed" || connection === "signed-out" ? "Signed out" : connection === "connecting" || connection === "reconnecting" ? "Connecting to receiver" : "Receiver unavailable";
	const title = view === HEALTH ? "Receiver" : NAV.find((tab) => tab.path === view)?.name ?? "Running";
	const projectPicker = ready && !allOff && !unavailableSelection && (view === RUNNING.path && (activity.current || project !== null) || view === FEED_NAV.plans.path && (plans.some((row) => row.source !== null) || project !== null));
	const subtitles = {
		"/companion/plans": "Shared plan keys, slice IDs and states.",
		"/companion/needs-you": "Questions shared by your computers.",
		"/companion/quota": "Shared allowances and their observation times.",
		"/companion/receiver": "Private connection · Paired viewer"
	};
	const nav = (compactNav) => import_jsx_runtime.jsx("nav", {
		className: compactNav ? "comp-bottom" : "comp-upper",
		"aria-label": "Workspace",
		children: NAV.map((tab) => import_jsx_runtime.jsxs(Link, {
			"aria-current": tab.path === view ? "page" : void 0,
			to: linkTo(tab.path, { project }),
			children: [
				import_jsx_runtime.jsx(Icon, { name: tab.icon }),
				tab.name,
				tab.path === FEED_NAV.questions.path && badge ? import_jsx_runtime.jsx("span", {
					className: "comp-badge",
					"aria-label": `${String(badge)} shared ${badge === 1 ? "question" : "questions"}`,
					children: badge
				}) : null
			]
		}, tab.path))
	});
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
		hasPlanSummary: summaries.some((row) => row.source !== null)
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
				!activity.current ? import_jsx_runtime.jsx(Notice, {
					icon: activity.off ? "lock" : "offline",
					title: activity.off ? "Activity sharing is off" : "Current activity unknown",
					children: activity.off ? "No activity is shared for this selection." : "No sources are reporting current activity for this selection. The receiver is online."
				}) : import_jsx_runtime.jsx(Running$1, {
					activity,
					now
				}),
				prioritize ? import_jsx_runtime.jsx(Questions, {
					reports: questions.filter((row) => row.snapshot.questions.length > 0),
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
				}) : null
			]
		}), import_jsx_runtime.jsxs("aside", {
			className: "comp-side",
			"aria-label": "Workspace overview",
			children: [
				!prioritize && questions.length > 0 ? import_jsx_runtime.jsx(Questions, {
					reports: questions,
					project,
					now,
					overview: true,
					...badge === void 0 ? {} : { badge }
				}) : null,
				!prioritize && questions.length === 0 && workspace?.availability.questions === "unknown" ? import_jsx_runtime.jsxs("section", {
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
		const unavailable = plans.filter((row) => row.status === "read-failed" || hasSummary && row.status === "unavailable");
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
					unavailable.map(({ project, label }) => import_jsx_runtime.jsxs("section", {
						className: "comp-card comp-pad",
						children: [import_jsx_runtime.jsx(ProjectTitle, { project }), import_jsx_runtime.jsx("p", {
							className: "comp-small",
							children: label
						})]
					}, project.id)),
					hasSummary && plans.every((row) => row.plans.length === 0) ? import_jsx_runtime.jsx(Blank, {
						icon: "document",
						title: "No shared plan keys",
						children: "The available summaries contain no plan keys for this selection."
					}) : null
				]
			}), import_jsx_runtime.jsx(ReadOnly, {
				project,
				children: "Only plan keys, slice IDs and states are shared. A slice marked in progress may have no running worker."
			})]
		});
	} else if (view === FEED_NAV.questions.path) body = questions.length === 0 ? import_jsx_runtime.jsx(FeedEmpty, {
		feed: "questions",
		workspace,
		project
	}) : import_jsx_runtime.jsxs("div", {
		className: "comp-grid",
		children: [import_jsx_runtime.jsxs("div", {
			className: "comp-column",
			children: [!activity.current && questionCount > 0 ? import_jsx_runtime.jsx(Notice, {
				title: "Last known questions",
				children: "These questions may already have been answered."
			}) : null, import_jsx_runtime.jsx(Questions, {
				reports: questions,
				project,
				now
			})]
		}), import_jsx_runtime.jsx(ReadOnly, {
			project,
			children: "Only shared questions appear here. A wait for CI or approval alone does not create a question."
		})]
	});
	else body = quota.length === 0 ? import_jsx_runtime.jsx(FeedEmpty, {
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
						import_jsx_runtime.jsxs(Link, {
							className: "comp-status",
							"aria-current": view === HEALTH ? "page" : void 0,
							to: linkTo(HEALTH, { project }),
							children: [
								import_jsx_runtime.jsx("span", {
									className: `comp-dot ${connected ? "text-mint" : "text-rose"}`,
									"aria-hidden": "true"
								}),
								status,
								import_jsx_runtime.jsx(Icon, { name: "forward" })
							]
						})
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
							}),
							projectPicker ? import_jsx_runtime.jsxs("select", {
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
							ready && !allOff && !unavailableSelection ? view === RUNNING.path ? import_jsx_runtime.jsx(SourceSummary, {
								sources: activity.sources,
								now,
								current: activity.current
							}) : import_jsx_runtime.jsx("p", {
								className: "comp-subtitle",
								children: subtitles[view]
							}) : null
						]
					}),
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
	if (source.status === "sharing off") return "Sharing off";
	if (source.status === "current" || source.status === "incomplete report" || source.status === "partial coverage") {
		const report = source.lastRead ?? source.lastContact;
		const prefix = source.status === "current" ? "" : "Partial · ";
		if (report === null) return `${prefix}Reporting`;
		const age = Math.max(0, now - report);
		const elapsed = age < 6e4 ? `${String(Math.floor(age / 1e3))}s` : shortDuration(age);
		return `${prefix}${source.lastRead == null ? "Contact" : "Read"} ${elapsed} ago`;
	}
	return source.lastContact === null ? "No report" : `Last contact ${clockTime(source.lastContact, now)}`;
}
function SourceSummary({ sources, now, current }) {
	const shown = sources.filter((row) => row.status !== "sharing off");
	return shown.length === 0 ? null : import_jsx_runtime.jsxs("div", {
		className: "comp-health",
		children: [!current ? import_jsx_runtime.jsx("span", {
			className: "comp-small comp-contact-label",
			children: "Last contact"
		}) : null, shown.map((row) => import_jsx_runtime.jsxs("div", {
			className: "comp-computer",
			children: [import_jsx_runtime.jsx(Machine, { name: row.name }), import_jsx_runtime.jsx("span", {
				className: `comp-small ${current && row.status === "current" ? "" : "text-amber"}`,
				children: !current && row.lastContact !== null ? clockTime(row.lastContact, now) : sourceStatus(row, now)
			})]
		}, row.name))]
	});
}
function Running$1({ activity, now }) {
	const waits = activity.groups.flatMap((row) => row.waits.map((wait) => ({
		project: row.project,
		wait
	})));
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
		tasks.map((row) => import_jsx_runtime.jsxs("section", {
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
					task,
					now
				}, task.id))
			})]
		}, row.project.id)),
		waits.length > 0 ? import_jsx_runtime.jsxs("section", {
			className: "comp-group",
			children: [import_jsx_runtime.jsxs("h2", {
				className: "label",
				children: ["Waiting", activity.complete ? ` · ${String(waits.length)}` : ""]
			}), waits.map(({ project, wait }) => import_jsx_runtime.jsxs("div", {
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
						children: WAIT[wait.state]
					})] }),
					import_jsx_runtime.jsx(Machine, { name: wait.machine })
				]
			}, `${project.id}/${wait.id}`))]
		}) : null
	] });
}
function Reference({ value }) {
	const split = value.lastIndexOf("/");
	return split < 0 ? import_jsx_runtime.jsx("bdi", { children: value }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("bdi", { children: value.slice(0, split) }), import_jsx_runtime.jsxs("span", {
		className: "comp-ref",
		children: ["#", value.slice(split + 1)]
	})] });
}
function WorkRow({ task, now }) {
	const role = ROLE[task.role];
	const machine = taskMachineLabel(task);
	return import_jsx_runtime.jsxs("li", {
		className: "comp-row",
		children: [
			import_jsx_runtime.jsx("span", {
				className: "comp-workname",
				children: task.sliceRef === null ? import_jsx_runtime.jsx("bdi", { children: task.title }) : import_jsx_runtime.jsx(Reference, { value: task.sliceRef })
			}),
			import_jsx_runtime.jsxs("span", {
				className: `comp-line comp-role ${role.color}`,
				children: [import_jsx_runtime.jsx(Icon, { name: role.icon }), role.name]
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
function PlanCards({ rows, overview = false, now }) {
	return rows.flatMap(({ project, plans, source, readAt, saved, refresh }) => plans.map((plan) => {
		const merged = plan.slices.filter((row) => row.state === "merged").length;
		const progress = plan.slices.filter((row) => row.state === "in progress").length;
		const proposed = plan.slices.filter((row) => row.state === "proposed").length;
		const tone = (state) => state === "merged" ? "text-mint" : state === "in progress" ? "text-sky" : "text-sub";
		return import_jsx_runtime.jsxs("section", {
			className: "comp-card comp-plan",
			children: [
				import_jsx_runtime.jsxs("div", {
					className: "comp-between",
					children: [import_jsx_runtime.jsx(ProjectTitle, { project }), import_jsx_runtime.jsxs("span", {
						className: "comp-small",
						children: [
							merged,
							" of ",
							plan.slices.length,
							" merged"
						]
					})]
				}),
				import_jsx_runtime.jsx("h3", { children: import_jsx_runtime.jsx("bdi", { children: plan.key }) }),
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
				!overview && plan.slices.length > 0 ? import_jsx_runtime.jsxs("details", { children: [import_jsx_runtime.jsx("summary", { children: "Slice states" }), import_jsx_runtime.jsx("ul", {
					className: "comp-divided",
					children: plan.slices.map((slice) => import_jsx_runtime.jsxs("li", {
						className: "comp-between",
						children: [import_jsx_runtime.jsxs("span", {
							className: "font-mono",
							children: ["#", slice.id]
						}), import_jsx_runtime.jsx("span", {
							className: `capitalize ${tone(slice.state)}`,
							children: slice.state
						})]
					}, slice.id))
				})] }) : null
			]
		}, `${project.id}/${plan.key}`);
	}));
}
function ReceiverHealth({ activity, activityOff, offFeeds, workspace, now, hasPlanSummary }) {
	const sources = activity.sources.filter((row) => row.status !== "sharing off");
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
				import_jsx_runtime.jsxs("section", {
					className: "comp-card comp-pad",
					children: [import_jsx_runtime.jsx("h2", { children: "Source computers" }), sources.length === 0 ? import_jsx_runtime.jsx("p", {
						className: "mt-2.5",
						children: activityOff ? "Activity sharing is off." : "No source reports are available."
					}) : import_jsx_runtime.jsx("dl", {
						className: "comp-divided mt-2.5",
						children: sources.map((row) => import_jsx_runtime.jsxs(Status, {
							label: import_jsx_runtime.jsx(Machine, { name: row.name }),
							children: [sourceStatus(row, now), row.lastRead != null && row.status !== "current" ? ` · Last read ${clockTime(row.lastRead, now)}` : ""]
						}, row.name))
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
						children: offFeeds.includes(feed) ? "Off" : workspace?.availability[feed] === "last-known" ? "Snapshot available" : feed === "plans" && hasPlanSummary ? "Summary available" : "Unknown"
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
			const place = question !== null ? placeOf(question, projects) : target.kind === "paragraph" ? placeOf({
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
function MovingWindow({ choice, starts, className = "", ref, children }) {
	const now = useNow();
	const at = useDataTime();
	const isConnected = useIsConnected();
	const moment = import_react.useMemo(() => ({
		window: windowOf(choice, now, starts),
		now,
		at
	}), [
		choice,
		starts,
		now,
		at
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
			"data-paused": !isConnected,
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
function date(time, zone) {
	const day = onClock(time, zone);
	return `${String(day.getUTCDate())} ${MONTHS[day.getUTCMonth()] ?? ""}`;
}
function day(time, zone) {
	return `${DAYS[onClock(time, zone).getUTCDay()] ?? ""} ${date(time, zone)}`;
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
	return isMidnight ? date(time, zone) : clock(time, zone, step < MINUTE);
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
function statusDetail({ stage, segments, mergedAt, since }, at) {
	const last = segments.at(-1);
	if (stage === "merged") return mergedAt === null ? "–" : `${duration(at - mergedAt)} ago`;
	if (stage === "failed") return since === null ? "–" : `${duration(at - since)} ago`;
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
function Spark({ work, className }) {
	const { window, at } = useMoment();
	const { counts, peak } = concurrencyIn(work, window, at);
	const top = Math.max(peak, 4) + .6;
	const y = (value) => HEIGHT - value / top * HEIGHT;
	const known = Math.max(0, Math.min(1, (Math.min(window.to, at) - window.from) / (window.to - window.from)) * 100);
	const x = (step) => step / counts.length * known;
	const line = counts.map((value, step) => `${step === 0 ? "M0 " : "V"}${y(value).toFixed(2)}H${x(step + 1).toFixed(3)}`).join("");
	return import_jsx_runtime.jsxs("svg", {
		"aria-label": `Work side by side: up to ${String(peak)} at once in this window`,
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
function Navigator({ work, count, isComplete }) {
	const peak = usePeak(work);
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid items-end pt-0.5",
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-2 pb-1.5",
			children: [import_jsx_runtime.jsxs("b", {
				className: "font-mono text-[1.375rem]/none font-semibold tracking-tight",
				children: [count, isComplete ? "" : "+"]
			}), import_jsx_runtime.jsxs("span", {
				className: "text-2xs/tight text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "block",
					children: isComplete ? "running now" : "running now at least, because not everything could be read"
				}), import_jsx_runtime.jsxs("span", {
					className: "block font-semibold text-sky",
					children: [
						"peak ",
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
				work
			}), import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "tl-drag"
			})]
		})]
	});
}
var ROOM_FOR_NOW = .06;
function AxisTimes({ zone, mostTicks, roomForNow = ROOM_FOR_NOW, title, children = null }) {
	const { window, now } = useMoment();
	const place = usePlace();
	const ticks = ticksIn(window, offsetIn(zone), mostTicks);
	const step = (ticks[1]?.time ?? window.to) - (ticks[0]?.time ?? window.from);
	const isNowInside = now >= window.from && now <= window.to;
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
				children: ticks.filter(({ time }) => !isNowInside || Math.abs(time - now) > (window.to - window.from) * roomForNow).map((tick) => import_jsx_runtime.jsx("span", {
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
function Axis({ milestones, plan, zone, selected, children }) {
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
	planning: "var(--color-silver)",
	implementation: "var(--color-mint)",
	review: "var(--color-sky)",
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
			import_jsx_runtime.jsxs("span", {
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
function SliceFacts({ node: { slice, tasks, segments, mergedAt }, zone }) {
	const now = useNow();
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
			children: slice.dependsOn.length === 0 ? null : slice.dependsOn.map(({ text, resolved }) => `${text}${resolved ? "" : " (not merged)"}`).join(", ")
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
		const task = (place?.node.tasks ?? others?.tasks)?.find(isIt);
		return task === void 0 ? {
			kind: "gone",
			what: "task",
			name: null
		} : {
			kind: "task",
			task,
			slice: place?.node ?? null,
			plan: place?.plan ?? null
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
function SliceCard({ subject: { node, plan }, project, inbox, zone, plan: only, showsMerged, onSelect, onClose }) {
	const { slice, tasks, stage } = node;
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
			slice.summary === "" ? null : import_jsx_runtime.jsx("p", {
				className: "line-clamp-4 text-sub",
				children: slice.summary
			}),
			import_jsx_runtime.jsx(Phases, {
				node,
				zone
			}),
			import_jsx_runtime.jsx(SliceFacts, {
				node,
				zone
			}),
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
			import_jsx_runtime.jsxs("div", {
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
function PlanCard({ subject: { plan: node }, project, onSelect, onClose }) {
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
			import_jsx_runtime.jsx(Link, {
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
function TaskCard({ subject: { task, slice, plan }, zone, onSelect, onClose }) {
	const now = useNow();
	const { word, detail } = taskState(task, useDataTime());
	const [start, end] = [timeOf(task.startedAt), timeOf(task.endedAt)];
	const provider = providerOf(task);
	return import_jsx_runtime.jsxs(Frame, {
		place: slice === null || plan === null ? import_jsx_runtime.jsx(Crumb, {
			onPress: () => {
				onSelect("sessions");
			},
			children: "Ad-hoc sessions"
		}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(Crumb, {
				onPress: () => {
					onSelect(`plan:${plan.name}`);
				},
				children: plan.plan.title
			}),
			step,
			import_jsx_runtime.jsx(Crumb, {
				onPress: () => {
					onSelect(`slice:${slice.slice.ref}`);
				},
				children: `#${slice.slice.id} ${slice.slice.title}`
			})
		] }),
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
					name: "Started",
					children: start === null ? null : timeWords(start, now, zone)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Ended",
					children: end === null ? null : timeWords(end, now, zone)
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
	const now = useNow();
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
function SessionsCard({ subject: { others: { tasks, sessions, unlinked, running, providers, lastAt } }, onSelect, onClose }) {
	const at = useDataTime();
	return import_jsx_runtime.jsxs(Frame, {
		place: "Outside the plans",
		title: "Ad-hoc sessions",
		onClose,
		children: [
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Work that belongs to no slice: sessions that were only observed, and tasks that name no slice of this project."
			}),
			import_jsx_runtime.jsxs(Facts, { children: [
				import_jsx_runtime.jsx(Fact, {
					name: "Running now",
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
			import_jsx_runtime.jsxs(Group, {
				title: "Latest",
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
		"text-sky",
		"in review"
	],
	[
		"merged",
		"text-merged",
		"merged"
	]
];
function Overview({ project, timeline, inbox, plan, zone, onSelect }) {
	const at = useDataTime();
	const now = useNow();
	const isConnected = useIsConnected();
	const { counts, gaps, needsAttention, latestMerges } = import_react.useMemo(() => rightNow(project, timeline, inbox, plan), [
		project,
		timeline,
		inbox,
		plan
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
			children: isConnected ? "Right now" : `At ${timeWords(at, now, zone)}`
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
		...some(solid("Ad-hoc session", SESSION_COLOR), mode !== "model" && (others?.sessions ?? 0) > 0),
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
function PlanLine({ slices, completedAt }) {
	const { span } = usePlace();
	const segments = slices.flatMap((node) => node.segments);
	const whole = {
		from: Math.min(...segments.map(({ from }) => from)),
		to: Math.max(...segments.map(({ to }) => to))
	};
	const isShown = useMoving(({ window, at }) => isInside(whole, window, at));
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [isShown ? import_jsx_runtime.jsx("i", {
			className: "tl-bar tl-hairline",
			style: span(whole)
		}) : null, completedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: completedAt })]
	});
}
function TaskLane({ task, mode, planColor }) {
	const span = spanOf(task);
	const phase = phaseOf(task);
	const cap = !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: span === null ? null : import_jsx_runtime.jsx(Bar, {
			piece: {
				...span,
				phase,
				cap,
				color: taskColor(task, mode, planColor),
				look: phase === "failed" ? "low" : "solid",
				isFirst: true,
				isLast: true,
				since: span.from
			},
			size: "thin"
		})
	});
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
	const { span: place } = usePlace();
	const span = spanOf(task);
	const isShown = useMoving(({ window, at }) => span !== null && isInside(span, window, at));
	if (span === null || !isShown) return null;
	const cap = !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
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
// client/timeline/rows.tsx
var Rows = import_react.memo(function Rows({ shown, opened, selected, color, zone, layout, planColors }) {
	const { others, plans } = shown;
	const colorOf = (plan) => planColors.get(plan) ?? "var(--color-dim)";
	const group = others === null ? null : import_jsx_runtime.jsx(OthersGroup, {
		isOpen: opened["sessions"] ?? others.running > 0,
		mode: color,
		others,
		selected,
		zone
	}, "others");
	const isFirst = others !== null && others.running > 0;
	const sliceRows = (nodes, isFlat) => nodes.map((node) => import_jsx_runtime.jsx(SliceRow$1, {
		isFlat,
		isOpen: opened[`slice:${node.slice.ref}`] ?? isOpenAtFirst(node),
		isSelected: nameIn(selected, "slice") === node.slice.ref,
		mode: color,
		node,
		planColor: colorOf(node.slice.plan),
		selectedTask: node.tasks.find(({ id }) => id === nameIn(selected, "task"))?.id ?? null,
		zone
	}, node.slice.ref));
	return import_jsx_runtime.jsxs("ul", {
		"aria-label": layout === "flat" ? "Slices" : "Plans",
		className: "relative",
		children: [
			isFirst ? group : null,
			layout === "flat" ? sliceRows(flatSlices(shown), true) : plans.map((plan) => import_jsx_runtime.jsx(PlanGroup$1, {
				isOpen: opened[`plan:${plan.node.name}`] ?? true,
				isSelected: nameIn(selected, "plan") === plan.node.name,
				mode: color,
				plan,
				planColor: colorOf(plan.node.name),
				children: sliceRows(plan.slices, false)
			}, plan.node.name)),
			isFirst ? null : group
		]
	});
});
function isOpenAtFirst({ slice, tasks, isRunning: runs }) {
	return runs && showsTasks(slice, tasks);
}
function openable({ plans, others }) {
	return [...plans.flatMap(({ node, slices }) => [`plan:${node.name}`, ...slices.filter(({ slice, tasks }) => showsTasks(slice, tasks)).map(({ slice }) => `slice:${slice.ref}`)]), ...others === null ? [] : ["sessions"]];
}
function rowWith(task, { plans, others }) {
	const isIt = ({ id }) => id === task;
	if (others?.tasks.some(isIt) === true) return "sessions";
	const node = plans.flatMap(({ slices }) => slices).find(({ slice, tasks }) => tasks.some(isIt) && showsTasks(slice, tasks));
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
				style: { paddingLeft: `${String(depth * 1.25)}rem` },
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
function PlanGroup$1({ plan: { node, slices }, isOpen, isSelected, mode, planColor, children }) {
	const id = import_react.useId();
	const { plan, name, isComplete, completedAt, merged } = node;
	const total = node.slices.length;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-group",
		children: [import_jsx_runtime.jsx(Row, {
			below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [breakdown(node), isOpen ? null : import_jsx_runtime.jsx(LeftOut, { slices })] }),
			depth: 0,
			isSelected,
			item: `plan:${name}`,
			lane: isOpen ? import_jsx_runtime.jsx(PlanLine, {
				completedAt,
				slices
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
var SliceRow$1 = import_react.memo(function SliceRow({ node, isFlat, isOpen, isSelected, selectedTask, mode, planColor, zone }) {
	const id = import_react.useId();
	const { slice, stage, tasks } = node;
	const depth = isFlat ? 0 : 1;
	const folded = foldedTask(slice, tasks);
	const hasRows = tasks.length > 0 && folded === null;
	return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsx(Row, {
		below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "font-mono text-sub",
				children: isFlat ? slice.ref : `#${slice.id}`
			}),
			hasRows ? ` · ${String(tasks.length)} ${tasks.length === 1 ? "task" : "tasks"}` : null,
			hasRows ? [...new Set(tasks.map(taskMachineLabel).filter((label) => label !== null))].map((machine) => import_jsx_runtime.jsxs("span", { children: [" · ", import_jsx_runtime.jsx("bdi", { children: machine })] }, machine)) : null,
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
	}), isOpen && hasRows ? import_jsx_runtime.jsx("ul", {
		"aria-label": `Tasks of ${slice.title}`,
		id,
		children: tasks.map((task) => import_jsx_runtime.jsx(TaskRow, {
			depth: isFlat ? 1 : 2,
			isSelected: task.id === selectedTask,
			mode,
			planColor,
			sliceTitle: slice.title,
			task
		}, task.id))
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
var TaskRow = import_react.memo(function TaskRow({ task, sliceTitle, depth, isSelected, mode, planColor }) {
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
		status: import_jsx_runtime.jsx(TaskDetail, { task }),
		title: isNamed ? task.title : task.role
	}) });
});
function TaskDetail({ task }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: useMoving(({ at }) => taskStatus(task, at))
	});
}
function TaskAlarm({ task }) {
	const words = useMoving(({ at }) => quietWords([task], at));
	return words === null ? null : import_jsx_runtime.jsxs("span", {
		className: "font-semibold text-amber",
		children: [" · ", words]
	});
}
function OthersGroup({ others, isOpen, selected, mode }) {
	const id = import_react.useId();
	const { tasks, sessions, unlinked, running } = others;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-group",
		children: [import_jsx_runtime.jsx(Row, {
			below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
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
			status: running > 0 ? import_jsx_runtime.jsxs("span", {
				className: "text-2xs font-semibold text-mint",
				children: ["Active · ", running]
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
				className: "text-2xs font-semibold text-dim",
				children: "Idle"
			}), import_jsx_runtime.jsx(LastUse, { at: others.lastAt })] }),
			title: "Ad-hoc sessions",
			toggle: {
				name: "Ad-hoc sessions and tasks",
				isOpen,
				controls: id
			}
		}), isOpen ? import_jsx_runtime.jsx("ul", {
			"aria-label": "Ad-hoc sessions and tasks",
			id,
			children: import_jsx_runtime.jsx(TaskRows, {
				depth: 1,
				mode,
				selected,
				tasks
			})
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
function TaskRows({ tasks, depth, mode, selected }) {
	return tasks.map((task) => import_jsx_runtime.jsx(TaskRow, {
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
	},
	{
		value: "all",
		label: "All"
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
function Toolbar({ view, onChange, onPan, merged, legend, notice, hasInspector, onInspector }) {
	const { range, custom, zone, layout, color, showsMerged } = view;
	const isLive = custom === null;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-2",
			children: [
				import_jsx_runtime.jsx(Choice, {
					label: "Range of time",
					options: RANGES$1,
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
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs("button", {
		"aria-pressed": isLive,
		className: `inline-flex min-h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${!isConnected ? "border-edge bg-panel text-sub" : isLive ? "border-mint/30 bg-mint/10 text-mint" : "border-edge text-sub hover:text-ink"}`,
		title: isConnected ? "Follow now" : "The bars stopped at the last update",
		type: "button",
		onClick: onPress,
		children: [import_jsx_runtime.jsx(LiveDot, { isLive: isLive && isConnected }), isConnected ? "Live" : "Paused"]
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
function useView$1(projectId) {
	const state = useHookstate(views);
	const { timeZone, openOnly } = useGeneral();
	return [{
		...FIRST,
		zone: timeZone,
		showsMerged: !openOnly,
		...state.nested(projectId).get({ noproxy: true })
	}, (changes) => {
		views.merge((all) => ({ [projectId]: {
			...all[projectId],
			...changes
		} }));
	}];
}
// client/timeline/chart.tsx
function Chart({ project, inbox, plan }) {
	const [chosen, setView] = useView$1(project.id);
	const [selected, select] = useSelection();
	const [opened, setOpened] = import_react.useState({});
	const [hasInspector, showInspector] = useInspectorShown();
	const panel = import_react.useRef(null);
	const hasPlans = project.plans.length > 0;
	const view = hasPlans ? chosen : {
		...chosen,
		layout: "plans",
		color: chosen.color === "plan" ? "status" : chosen.color
	};
	const { range, custom, layout, color, zone, showsMerged } = view;
	const timeline = import_react.useMemo(() => timelineOf(project, inbox), [project, inbox]);
	const keep = import_react.useMemo(() => keptBy(selected, project), [selected, project]);
	const shown = import_react.useMemo(() => viewOf(timeline, {
		plan,
		showsMerged,
		keep
	}), [
		timeline,
		plan,
		showsMerged,
		keep
	]);
	const starts = import_react.useMemo(() => earliestIn(project, shown, { plan }), [
		project,
		shown,
		plan
	]);
	const choice = import_react.useMemo(() => ({
		range,
		custom
	}), [range, custom]);
	const work = import_react.useMemo(() => workIn(shown), [shown]);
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
		className: hasInspector ? "tl-beside" : "",
		starts,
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
						import_jsx_runtime.jsx(TimeToolbar, {
							hasInspector,
							legend,
							merged: hasPlans ? shown.mergedSlices : null,
							starts,
							view,
							onChange: setView,
							onInspector: showInspector
						}),
						import_jsx_runtime.jsx(Navigator, {
							work,
							...runningNow(project, plan)
						}),
						import_jsx_runtime.jsx(Axis, {
							milestones: project.milestones,
							plan,
							selected,
							zone,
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
							children: [import_jsx_runtime.jsx("span", { className: "tl-drag" }), import_jsx_runtime.jsx(Crosshair, {
								panel,
								zone
							})]
						}),
						hasPlans && isEmpty ? import_jsx_runtime.jsx(NothingShown, {
							mergedSlices: shown.mergedSlices,
							showsMerged,
							onShowMerged: () => {
								setView({ showsMerged: true });
							}
						}) : null,
						hasPlans ? import_jsx_runtime.jsx(Rows, {
							color,
							layout,
							opened,
							planColors: colors,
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
			onChange({ custom: panned(view, momentNow().now, starts, direction) });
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
// client/timeline/slice.tsx
function SliceScreen() {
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
	const zone = useZone();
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
		import_jsx_runtime.jsx(Phases, {
			node,
			zone
		}),
		import_jsx_runtime.jsx(Group, {
			count: tasks.length,
			title: "Tasks",
			children: tasks.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sm text-sub",
				children: "No agent reported a task for this slice."
			}) : import_jsx_runtime.jsx(TaskList, {
				slice,
				tasks,
				zone
			})
		}),
		import_jsx_runtime.jsx(Group, {
			title: "Details",
			children: import_jsx_runtime.jsx("div", {
				className: "rounded-2xl border border-edge bg-surface px-3.5 py-3",
				children: import_jsx_runtime.jsx(SliceFacts, {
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
// client/timeline/receiver-rows.ts
function receiverReports(project, snapshots, only) {
	const live = project.state === "available" ? project.summary : void 0;
	const saved = snapshots.find((row) => row.kind === "plans" && row.project === project.id);
	const plans = live?.coverage === "available" ? live.plans : saved?.kind === "plans" ? saved.plans : [];
	const planKeys = new Set(plans.map((plan) => plan.key));
	const slices = new Set(plans.flatMap((plan) => plan.slices.map((slice) => plan.key + "/" + slice.id)));
	const placement = (ref, planKey) => {
		const plan = ref?.split("/")[0] ?? planKey?.slice(0, -3);
		return {
			plan: plan !== void 0 && planKeys.has(plan) ? plan : null,
			slice: ref !== null && slices.has(ref) ? ref : null
		};
	};
	const work = (project.tasks ?? []).filter((task) => task.active && task.evidence === "current").map((task) => {
		const start = timeOf(task.startedAt);
		const read = timeOf(task.reportedAt);
		const at = isRunning(task) && start !== null && read !== null && start <= read ? start : null;
		return {
			kind: "work",
			id: project.id + ":work:" + task.id,
			task,
			at,
			...placement(task.sliceRef, task.planKey)
		};
	});
	const waits = (project.sharing?.waits ?? []).map((wait) => ({
		kind: "wait",
		id: project.id + ":wait:" + wait.id,
		wait,
		at: wait.at,
		...placement(wait.sliceRef, null)
	}));
	return [...work, ...waits].filter((row) => only === null || row.plan === null || row.plan === only);
}
// client/timeline/receiver.tsx
var labels = {
	"30m": "30 minutes",
	"2h": "2 hours",
	"6h": "6 hours",
	"24h": "24 hours",
	all: "All reported time"
};
var ranges = RANGES$2.map((value) => ({
	value,
	label: labels[value]
}));
function ReceiverReportTimeline() {
	const { project, plan } = useParameters();
	const projects = useProjects().filter((row) => project === null || row.id === project);
	const overview = useOverview();
	const connection = useConnection();
	const workspace = useReceiverWorkspace();
	const [selection, select] = useSelection();
	const [range, setRange] = import_react.useState("30m");
	const zone = useZone();
	const isPhone = useIsPhone();
	const panel = import_react.useRef(null);
	const status = import_react.useRef(null);
	const lastFocus = import_react.useRef(null);
	const groups = projects.map((row) => ({
		project: row,
		reports: receiverReports(row, workspace?.snapshots ?? [], plan)
	}));
	const reports = groups.flatMap((row) => row.reports);
	const selected = reports.find((row) => selection === `task:${row.id}`);
	const canCheck = connection === "reconnecting" || connection === "unreachable" || overview?.data.projects.filter((row) => project === null || row.id === project).every((row) => projects.some((section) => section.id === row.id)) === true;
	import_react.useEffect(() => {
		if (canCheck && selection !== null && selected === void 0) {
			if (document.activeElement === document.body && lastFocus.current?.isConnected === false) status.current?.focus();
			select(null);
		}
	}, [
		canCheck,
		select,
		selected,
		selection
	]);
	const close = () => {
		panel.current?.querySelector("button[data-report][aria-pressed=true]")?.focus();
		select(null);
	};
	const coverage = projects.map((row) => row.sharing?.activityCoverage);
	const activity = coverage.every((value) => value === void 0 || value === "unknown") ? "Activity unknown" : coverage.every((value) => value === "complete") ? "Current activity reports" : "Partial activity coverage";
	const times = reports.flatMap((row) => row.at ?? []);
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3",
		onFocusCapture: (event) => {
			if (event.target instanceof HTMLElement) lastFocus.current = event.target;
		},
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-baseline gap-x-3 gap-y-1",
				children: [import_jsx_runtime.jsx("p", {
					ref: status,
					role: "status",
					tabIndex: -1,
					className: "font-semibold",
					children: activity
				}), import_jsx_runtime.jsx(Link, {
					className: "text-sub underline underline-offset-2",
					to: linkTo("/running", { project }),
					children: "Running"
				})]
			}),
			import_jsx_runtime.jsx("span", {
				role: "status",
				className: "sr-only",
				children: selected === void 0 ? null : `${reportName(selected)} · ${machineOf(selected)}`
			}),
			reports.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "No current work reports match this view."
			}) : import_jsx_runtime.jsxs(MovingWindow, {
				choice: {
					range,
					custom: null
				},
				starts: {
					tasks: times,
					others: []
				},
				className: "tl-beside",
				children: [import_jsx_runtime.jsxs("section", {
					ref: panel,
					"aria-label": "Reported work",
					className: "min-w-0 rounded-xl border border-edge bg-surface",
					children: [
						import_jsx_runtime.jsx("div", {
							className: "border-b border-hair p-2",
							children: import_jsx_runtime.jsx(Choice, {
								label: "Range of time",
								options: ranges,
								value: range,
								onChange: setRange
							})
						}),
						import_jsx_runtime.jsx("div", {
							className: "h-8 px-3",
							children: import_jsx_runtime.jsx(AxisTimes, {
								zone,
								mostTicks: isPhone ? 4 : 8
							})
						}),
						groups.filter((group) => group.reports.length > 0).map((group) => import_jsx_runtime.jsxs("section", {
							className: "border-t border-hair px-3 py-2",
							children: [import_jsx_runtime.jsx("h2", {
								className: "break-words font-semibold",
								children: group.project.name
							}), [...Map.groupBy(group.reports, (row) => row.plan)].map(([name, rows]) => import_jsx_runtime.jsxs("div", {
								className: "mt-2",
								children: [import_jsx_runtime.jsx("h3", {
									className: "break-all text-sm font-medium text-sub",
									children: name ?? "Project-level reports"
								}), [...Map.groupBy(rows, (row) => row.slice)].map(([slice, items]) => import_jsx_runtime.jsxs("div", { children: [slice === null ? null : import_jsx_runtime.jsx("h4", {
									className: "mt-1 break-all text-compact text-sub",
									children: slice
								}), import_jsx_runtime.jsx("ul", { children: items.map((row) => import_jsx_runtime.jsx(ReportRow, {
									row,
									selected: row === selected,
									onSelect: () => {
										select(row === selected ? null : `task:${row.id}`);
									}
								}, row.id)) })] }, slice ?? ""))]
							}, name ?? ""))]
						}, group.project.id))
					]
				}), selected === void 0 ? null : import_jsx_runtime.jsx(ReportInspector, {
					row: selected,
					onClose: close
				}, selected.id)]
			})
		]
	});
}
function reportName(row) {
	if (row.kind === "work") return row.task.title;
	return row.wait.state === "ci" ? "Waiting for CI" : row.wait.state === "approval" ? "Waiting for approval" : "Waiting for a dependency";
}
function machineOf(row) {
	return (row.kind === "wait" ? row.wait.machine : taskMachineLabel(row.task)) ?? "Reporting machine unknown";
}
function stateOf(row) {
	if (row.kind === "wait") return "Reported wait";
	if (isRunning(row.task)) return row.at === null ? "Running · Start time unknown" : "Running";
	return row.task.state === "pending" || row.task.state === "reserved" ? "Queued" : "Reported activity";
}
function ReportRow({ row, selected, onSelect }) {
	return import_jsx_runtime.jsxs("li", {
		className: "border-b border-hair last:border-b-0",
		children: [import_jsx_runtime.jsxs("button", {
			className: "w-full min-h-11 rounded px-1 py-1 text-left hover:bg-panel aria-pressed:bg-panel",
			type: "button",
			"data-report": "",
			"aria-pressed": selected,
			onClick: onSelect,
			children: [import_jsx_runtime.jsx("span", {
				className: "block break-words text-sm font-medium",
				children: reportName(row)
			}), import_jsx_runtime.jsxs("span", {
				className: "block break-words text-compact text-sub",
				children: [
					stateOf(row),
					" · ",
					import_jsx_runtime.jsx("bdi", { children: machineOf(row) })
				]
			})]
		}), row.kind === "wait" ? import_jsx_runtime.jsx(WaitMark, { at: row.at }) : row.at === null ? null : import_jsx_runtime.jsx("div", {
			className: "overflow-hidden",
			children: import_jsx_runtime.jsx("div", {
				className: "[&>.tl-lane]:h-5",
				children: import_jsx_runtime.jsx(TaskLane, {
					task: row.task,
					mode: "status",
					planColor: UNKNOWN_COLOR
				})
			})
		})]
	});
}
function WaitMark({ at }) {
	const place = usePlace();
	const inside = useMoving(({ window }) => at >= window.from && at <= window.to);
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-lane h-5 overflow-hidden",
		children: inside ? import_jsx_runtime.jsx("i", {
			className: "tl-tick size-2 rounded-full bg-amber",
			"data-wait-mark": "",
			style: place.point(at)
		}) : null
	});
}
function ReportInspector({ row, onClose }) {
	const rail = import_react.useRef(null);
	const now = useNow();
	const zone = useZone();
	const read = row.kind === "work" ? timeOf(row.task.reportedAt) : null;
	import_react.useEffect(() => {
		rail.current?.focus();
	}, []);
	useEscape(rail, true, onClose);
	return import_jsx_runtime.jsx("aside", {
		ref: rail,
		className: "tl-rail",
		"aria-label": "Inspector",
		tabIndex: -1,
		children: import_jsx_runtime.jsx(Frame, {
			title: reportName(row),
			place: stateOf(row),
			onClose,
			children: import_jsx_runtime.jsxs(Facts, { children: [
				import_jsx_runtime.jsx(Fact, {
					name: "Machine",
					children: import_jsx_runtime.jsx("bdi", { children: machineOf(row) })
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Reference",
					children: row.kind === "wait" ? row.wait.sliceRef : row.task.sliceRef ?? row.plan
				}),
				import_jsx_runtime.jsx(Fact, {
					name: row.kind === "wait" ? "Wait reported at" : "Started",
					children: row.at === null ? null : timeWords(row.at, now, zone)
				}),
				import_jsx_runtime.jsx(Fact, {
					name: "Last read",
					children: read === null ? null : timeWords(read, now, zone)
				})
			] })
		})
	});
}
// client/timeline/index.tsx
function TimelineScreen() {
	return useIsPhone() ? import_jsx_runtime.jsx(PhoneTimeline, {}) : import_jsx_runtime.jsx(Screen, {
		title: "Timeline",
		children: import_jsx_runtime.jsx(DesktopTimeline, {})
	});
}
function DesktopTimeline() {
	const { project: id, plan } = useParameters();
	const section = useProject(id);
	const inbox = useInbox()?.data ?? null;
	if (id === null) return import_jsx_runtime.jsx(ProjectList, {});
	if (section === null) return import_jsx_runtime.jsx(Loading, { children: "Loading the Timeline" });
	const { data: project, stale } = section;
	if (project.state === "unavailable") return import_jsx_runtime.jsx(Unreadable, { project });
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [stale === null ? null : import_jsx_runtime.jsx(StaleLine, {
		name: project.name,
		stale
	}), import_jsx_runtime.jsx(ProjectTimeline, {
		inbox,
		plan,
		project
	}, project.id)] });
}
function ProjectTimeline({ project, plan, inbox }) {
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
		project
	});
}
function PlanElsewhere({ project: { id, planVersions }, plan }) {
	const version = findVersion(planVersions, plan, null);
	const action = import_jsx_runtime.jsx(Link, {
		className: buttonClass(),
		to: linkTo("/timeline", { project: id }),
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
function useRunningCount() {
	const overview = useOverview();
	const cachedAt = useCachedTime();
	const hasOldProjects = useOldProjects().length > 0;
	if (overview === null) return {
		text: "–",
		words: "Running tasks not known yet",
		phoneNote: null,
		label: "running",
		isCached: false,
		isSome: false
	};
	const { coverage, verified } = overview.data.activeCount;
	const isPartial = coverage !== "complete" && overview.data.projects.length > 0;
	const isCached = cachedAt !== null || hasOldProjects;
	const count = String(verified);
	const text = isPartial ? `${count}+` : count;
	const qualifier = cachedAt !== null ? ` at ${cachedAt}` : hasOldProjects ? " with cached data" : "";
	return {
		text,
		words: `${isPartial ? "At least " : ""}${count} running${qualifier}`,
		phoneNote: isCached || isPartial || verified > 0 ? text + qualifier : null,
		isCached,
		label: cachedAt !== null ? `at ${cachedAt}` : hasOldProjects ? "cached" : "running",
		isSome: verified > 0
	};
}
// client/shell/receiver.tsx
function OpenOnPC() {
	const { project } = useParameters();
	return import_jsx_runtime.jsx(Link, {
		className: buttonClass("quiet") + " self-start",
		to: linkTo("/open-on-pc", { project }),
		children: "Open on this PC"
	});
}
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
function ReceiverTimeline() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Timeline",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-3",
			children: [import_jsx_runtime.jsxs("section", {
				className: "flex flex-col items-start gap-1",
				children: [
					import_jsx_runtime.jsx("h2", {
						className: "font-semibold",
						children: "Timeline history is unavailable"
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: "See current reports and waits here. Open Timeline on the source PC for recorded history and milestones."
					}),
					import_jsx_runtime.jsx(OpenOnPC, {})
				]
			}), import_jsx_runtime.jsx(ReceiverReportTimeline, {})]
		})
	});
}
function ReceiverInsights() {
	return import_jsx_runtime.jsx(Coverage, {
		title: "Insights",
		heading: "Insights are available on the source PC",
		children: "Routing policy, learning and model history stay on the machine that recorded them."
	});
}
function ReceiverSettings() {
	const contact = useLastContact();
	const now = useNow();
	return import_jsx_runtime.jsxs(Coverage, {
		title: "Settings",
		heading: "Receiver health",
		children: [
			"Connected with read-only viewer access.",
			contact === null ? null : ` Last contact ${clockTime(contact, now)}.`,
			" Receiver administration uses the private owner channel."
		]
	});
}
function ReceiverNeedsYou() {
	const { project } = useParameters();
	const projects = useProjects();
	const workspace = useReceiverWorkspace();
	const now = useNow();
	const snapshots = workspace?.snapshots.flatMap((row) => {
		if (row.kind !== "questions" || project !== null && row.project !== project) return [];
		const owner = projects.find((one) => one.id === row.project);
		return owner ? [{
			row,
			owner
		}] : [];
	}) ?? [];
	return import_jsx_runtime.jsx(Screen, {
		title: "Needs you",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex max-w-3xl flex-col gap-3",
			children: [
				snapshots.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
					icon: "inbox",
					title: "No shared question reports",
					children: availability(workspace?.availability.questions)
				}) : null,
				snapshots.map(({ row, owner }, index) => import_jsx_runtime.jsxs("section", {
					className: "rounded-xl border border-edge bg-surface p-3.5",
					children: [
						import_jsx_runtime.jsx("h2", {
							className: "font-semibold",
							children: owner.name
						}),
						import_jsx_runtime.jsx(ReadAt, { row }),
						row.questions.length === 0 ? import_jsx_runtime.jsx("p", {
							className: "mt-1",
							children: "No open questions in this snapshot."
						}) : import_jsx_runtime.jsx("ul", {
							className: "mt-1 space-y-2",
							children: row.questions.map((question) => import_jsx_runtime.jsxs("li", {
								className: "border-t border-hair pt-2",
								children: [import_jsx_runtime.jsx("p", {
									className: "break-words",
									children: question.text
								}), import_jsx_runtime.jsxs("p", {
									className: "text-compact text-sub",
									children: ["Open at last report", question.deadline === null ? null : ` · Due ${clockTime(question.deadline, now)}`]
								})]
							}, question.id))
						})
					]
				}, index)),
				import_jsx_runtime.jsx(OpenOnPC, {})
			]
		})
	});
}
function ReceiverQuota() {
	const workspace = useReceiverWorkspace();
	const now = useNow();
	const snapshots = workspace?.snapshots.filter((row) => row.kind === "quota") ?? [];
	return import_jsx_runtime.jsx(Screen, {
		title: "Quota",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex max-w-3xl flex-col gap-3",
			children: [
				snapshots.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
					icon: "gauge",
					title: "No shared quota readings",
					children: availability(workspace?.availability.quota)
				}) : null,
				snapshots.map((row, index) => import_jsx_runtime.jsxs("section", {
					className: "rounded-xl border border-edge bg-surface p-3.5",
					children: [
						import_jsx_runtime.jsxs("h2", {
							className: "break-words font-semibold",
							children: [
								providerName(row.reading.provider),
								" · ",
								row.window
							]
						}),
						import_jsx_runtime.jsxs("p", { children: [
							import_jsx_runtime.jsxs("b", {
								className: "font-mono",
								children: [row.reading.remainingPercent, "%"]
							}),
							" left at last report · ",
							import_jsx_runtime.jsx("span", { children: row.reading.resetAt === null ? "Reset unknown" : `Resets ${clockTime(row.reading.resetAt, now)}` })
						] }),
						import_jsx_runtime.jsx(ReadAt, { row })
					]
				}, index)),
				import_jsx_runtime.jsx(OpenOnPC, {})
			]
		})
	});
}
function ReadAt({ row }) {
	const now = useNow();
	return import_jsx_runtime.jsxs("p", {
		className: "text-compact text-sub",
		children: [
			"Last known · ",
			import_jsx_runtime.jsx("bdi", { children: row.source }),
			" · Read ",
			clockTime(row.lastRead, now),
			row.refresh === "unknown" ? " · Refresh unknown" : null
		]
	});
}
function availability(state) {
	if (state === "off") return "Sharing is off for this viewer.";
	return "No permitted, unexpired data is available for this view.";
}
function Coverage({ title, heading, children }) {
	return import_jsx_runtime.jsx(Screen, {
		title,
		children: import_jsx_runtime.jsxs("div", {
			className: "flex max-w-3xl flex-col gap-3",
			children: [import_jsx_runtime.jsx(EmptyState, {
				icon: "computer",
				title: heading,
				children
			}), import_jsx_runtime.jsx(OpenOnPC, {})]
		})
	});
}
// client/shell/receiver-plans.tsx
function ReceiverPlanPicker({ buttonClass: picker, choiceClass }) {
	const { project, plan, show, status } = useParameters();
	const path = usePath();
	const plans = useReceiverSummaries().find((row) => row.project.id === project)?.plans ?? [];
	if (plans.length === 0) return import_jsx_runtime.jsx("span", {
		className: "px-1.5 text-dim",
		children: project === null ? "No project chosen" : "No shared plans"
	});
	const to = path === "/slice" || path === "/plans" ? "/plan" : path ?? "/plan";
	const choices = [{
		key: null,
		label: "All plans"
	}, ...plans.map((row) => ({
		key: row.key,
		label: row.key
	}))];
	return import_jsx_runtime.jsx(Popover, {
		buttonClass: picker,
		label: "Choose a plan",
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
			className: "max-w-72 truncate compact:max-w-44",
			children: plans.find((row) => row.key === plan)?.key ?? "All plans"
		}), import_jsx_runtime.jsx(Icon, {
			className: "size-3.5 text-dim",
			name: "down"
		})] }),
		children: choices.map(({ key, label }) => import_jsx_runtime.jsx(Link, {
			"aria-current": key === plan ? "true" : void 0,
			className: choiceClass,
			to: linkTo(to, {
				project,
				plan: key,
				show,
				status
			}),
			children: label
		}, label))
	});
}
var TITLES = new Map([
	["/plans", "Plans"],
	["/plan", "Plan"],
	["/graph", "Graph"],
	["/list", "List"],
	["/board", "Board"],
	["/slice", "Slice"]
]);
function ReceiverPlans() {
	const path = usePath();
	const { project, plan, slice, status, show } = useParameters();
	const summaries = useReceiverSummaries().filter((row) => project === null || row.project.id === project);
	const now = useNow();
	const title = TITLES.get(path ?? "") ?? "Plans";
	const selectedPlan = plan ?? (slice === null ? null : slice.split("/")[0] ?? null);
	const matching = summaries.flatMap((summary) => summary.plans.filter((row) => selectedPlan === null || selectedPlan === row.key).map((row) => ({
		...summary,
		plan: row
	})));
	const slices = matching.flatMap(({ project: owner, plan: row }) => row.slices.map((item) => ({
		owner,
		plan: row.key,
		slice: item,
		sliceRef: `${row.key}/${item.id}`
	})));
	const inspected = path === "/slice" && project !== null ? slices.find((row) => row.sliceRef === slice) : void 0;
	const isListing = path === "/list" || path === "/board";
	const visible = slices.filter((row) => (status === null || row.slice.state === status) && (show === "merged" || status === "merged" || row.slice.state !== "merged"));
	const states = path === "/board" ? sliceStateSchema.options.filter((state) => status === null || state === status) : [null];
	return import_jsx_runtime.jsx(Screen, {
		title,
		children: import_jsx_runtime.jsxs("div", {
			className: "flex max-w-5xl flex-col gap-3",
			children: [
				path === "/plan" ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "The receiver has plan summaries. Open the local reader for plan text and comments."
				}) : null,
				path === "/graph" ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Dependency edges are unavailable here. Open Graph on the source PC."
				}) : null,
				summaries.map((row) => import_jsx_runtime.jsxs("p", {
					className: "text-compact text-sub",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "text-ink",
							children: row.project.name
						}),
						" · ",
						row.label,
						row.source === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: row.source })] }),
						row.readAt === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Read ", clockTime(row.readAt, now)] })
					]
				}, row.project.id)),
				isListing && matching.length > 0 ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(SliceFilters, {}), visible.length === 0 ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "No shared slices match these filters."
				}) : import_jsx_runtime.jsx("div", {
					className: path === "/board" ? "flex gap-3 overflow-x-auto" : "",
					children: states.map((state) => import_jsx_runtime.jsxs("section", {
						className: path === "/board" ? "min-w-40 rounded-xl border border-edge bg-surface p-2.5" : "",
						children: [state === null ? null : import_jsx_runtime.jsx("h2", {
							className: "px-1 pb-2 font-semibold capitalize",
							children: state
						}), import_jsx_runtime.jsx("ul", {
							className: "space-y-1",
							children: visible.filter((row) => state === null || row.slice.state === state).map((row) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(SliceLink, { ...row }) }, row.owner.id + row.sliceRef))
						})]
					}, state ?? "all"))
				})] }) : null,
				path === "/slice" ? inspected === void 0 ? import_jsx_runtime.jsx(EmptyState, {
					icon: "list",
					title: "Slice summary unavailable",
					children: "The selected slice has no current shared summary."
				}) : import_jsx_runtime.jsx(SliceDetail, { ...inspected }) : null,
				!isListing && path !== "/slice" ? matching.map((row) => import_jsx_runtime.jsxs("section", {
					className: "rounded-xl border border-edge bg-surface p-3.5",
					children: [
						import_jsx_runtime.jsx("h2", {
							className: "font-semibold",
							children: import_jsx_runtime.jsx(Link, {
								className: "break-all underline-offset-2 hover:underline",
								to: linkTo("/list", {
									project: row.project.id,
									plan: row.plan.key
								}),
								children: row.plan.key
							})
						}),
						import_jsx_runtime.jsxs("p", {
							className: "text-compact text-sub",
							children: [row.project.name, row.plan.state === null ? null : ` · ${row.plan.state}`]
						}),
						import_jsx_runtime.jsx("ul", {
							className: "mt-2 space-y-1 empty:hidden",
							children: row.plan.slices.map((item) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(SliceLink, {
								owner: row.project,
								plan: row.plan.key,
								slice: item,
								sliceRef: `${row.plan.key}/${item.id}`
							}) }, item.id))
						})
					]
				}, row.project.id + row.plan.key)) : null,
				path !== "/slice" && matching.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
					icon: "document",
					title: "No shared plans",
					children: "The receiver has no plan summary for this selection."
				}) : null,
				import_jsx_runtime.jsx(OpenOnPC, {})
			]
		})
	});
}
function SliceFilters() {
	const { project, plan, show, status } = useParameters();
	const path = usePath() === "/board" ? "/board" : "/list";
	const choice = (selected) => buttonClass(selected ? "primary" : "quiet");
	return import_jsx_runtime.jsxs("nav", {
		"aria-label": "Slice filters",
		className: "flex flex-wrap gap-1",
		children: [[null, ...sliceStateSchema.options].map((state) => import_jsx_runtime.jsx(Link, {
			"aria-current": status === state ? "true" : void 0,
			className: `${choice(status === state)} capitalize`,
			to: linkTo(path, {
				project,
				plan,
				show,
				status: state
			}),
			children: state ?? "All states"
		}, state ?? "all")), import_jsx_runtime.jsx(Link, {
			className: choice(show === "merged"),
			to: linkTo(path, {
				project,
				plan,
				show: show === "merged" ? "open" : "merged",
				status
			}),
			children: show === "merged" ? "Hide merged" : "Include merged"
		})]
	});
}
function SliceLink({ owner, plan, slice, sliceRef }) {
	return import_jsx_runtime.jsxs(Link, {
		className: "flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-edge bg-panel px-2.5 py-2 hover:border-edge-strong",
		to: linkTo("/slice", {
			project: owner.id,
			plan,
			slice: sliceRef
		}),
		children: [import_jsx_runtime.jsx("span", {
			className: "min-w-0 break-all font-mono text-sm",
			children: sliceRef
		}), import_jsx_runtime.jsx("span", {
			className: "text-compact capitalize text-sub",
			children: slice.state
		})]
	});
}
function SliceDetail({ owner, slice, sliceRef }) {
	const tasks = owner.tasks?.filter((row) => row.sliceRef === sliceRef && isRunning(row)) ?? [];
	const waits = owner.sharing?.waits.filter((row) => row.sliceRef === sliceRef) ?? [];
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge bg-surface p-3.5",
		children: [
			import_jsx_runtime.jsx("h2", {
				className: "font-semibold",
				children: sliceRef
			}),
			import_jsx_runtime.jsxs("p", {
				className: "text-sub",
				children: [
					owner.name,
					" · ",
					slice.state
				]
			}),
			import_jsx_runtime.jsxs("ul", {
				className: "my-2 space-y-1 empty:hidden",
				children: [tasks.map((task) => import_jsx_runtime.jsxs("li", { children: [task.title, taskMachineLabel(task) === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: taskMachineLabel(task) })] })] }, task.id)), waits.map((wait) => import_jsx_runtime.jsxs("li", { children: [
					"Waiting for ",
					wait.state === "dependency" ? "a dependency" : wait.state === "ci" ? "CI" : "approval",
					" · ",
					import_jsx_runtime.jsx("bdi", { children: wait.machine })
				] }, wait.id))]
			}),
			import_jsx_runtime.jsx(Link, {
				className: buttonClass("quiet"),
				to: linkTo("/running", { project: owner.id }),
				children: "View running work"
			})
		]
	});
}
// client/shell/desktop-bar.tsx
var VIEWS = [
	["/plan", "Plan"],
	["/list", "List"],
	["/board", "Board"],
	["/graph", "Graph"],
	["/timeline", "Timeline"]
];
function DesktopBar({ hasCompanion }) {
	const path = usePath();
	const server = useServer();
	const { project, plan, worktree, slice, show, status, item } = useParameters();
	const place = {
		project,
		plan,
		worktree: PAGE.isReceiver ? null : worktree,
		slice,
		show,
		status
	};
	const viewerLink = (to) => linkTo(to, { project });
	const showPlanPicker = !PAGE.isReceiver || path === "/plans" || path === "/slice" || VIEWS.some(([view]) => view === path);
	return import_jsx_runtime.jsxs("header", {
		className: "flex min-h-11.5 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-edge bg-surface px-3.5 py-1.5 compact:gap-x-1 compact:px-2.5",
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
						className: "rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim compact:hidden",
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
				}), PAGE.isReceiver ? import_jsx_runtime.jsx(ReceiverPlanPicker, {
					buttonClass: picker,
					choiceClass: choice
				}) : import_jsx_runtime.jsx(PlanPicker, {})] }) : null]
			}),
			import_jsx_runtime.jsx(Tabs, {
				label: "Views",
				children: VIEWS.map(([to, name]) => import_jsx_runtime.jsx(Tab, {
					isCurrent: to === path,
					to: linkTo(to, {
						...place,
						item: to === "/timeline" ? item : null
					}),
					children: name
				}, to))
			}),
			import_jsx_runtime.jsxs("div", {
				className: "ml-auto flex flex-wrap items-center gap-2 compact:gap-1",
				children: [
					PAGE.isReceiver ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						import_jsx_runtime.jsx(Tab, {
							isCurrent: path === "/needs-you",
							to: viewerLink("/needs-you"),
							children: "Needs you"
						}),
						import_jsx_runtime.jsx(Tab, {
							isCurrent: path === "/running",
							to: viewerLink("/running"),
							children: "Running"
						}),
						import_jsx_runtime.jsx(Tab, {
							isCurrent: path === "/quota",
							to: viewerLink("/quota"),
							children: "Quota"
						}),
						hasCompanion ? import_jsx_runtime.jsx(Tab, {
							isCurrent: false,
							to: viewerLink("/companion"),
							children: "Companion"
						}) : null
					] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						import_jsx_runtime.jsx(NeedsYouLink, { isCurrent: path === "/needs-you" }),
						import_jsx_runtime.jsx(Running, {}),
						import_jsx_runtime.jsx(Capacity, {})
					] }),
					import_jsx_runtime.jsx(ConnectionButton, {}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/insights" ? "page" : void 0,
						"aria-label": "Insights",
						className: iconButtonClass,
						title: "Insights",
						to: PAGE.isReceiver ? viewerLink("/insights") : "/insights",
						children: import_jsx_runtime.jsx(Icon, { name: "insights" })
					}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/settings" ? "page" : void 0,
						"aria-label": "Settings",
						className: iconButtonClass,
						title: "Settings",
						to: PAGE.isReceiver ? viewerLink("/settings") : "/settings",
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
	const path = usePath();
	const view = useView();
	const first = useFirstView();
	const { project, show, status } = useParameters();
	const projects = overview?.data.projects ?? [];
	const name = projects.find(({ id }) => id === project)?.name ?? "All projects";
	const destination = PAGE.isReceiver ? path === "/slice" ? "/list" : path ?? "/plans" : view ?? first;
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
			to: PAGE.isReceiver ? linkTo(destination, {
				show,
				status
			}) : "/plans",
			children: "All projects"
		}), projects.map(({ id, name: one }) => import_jsx_runtime.jsx(Link, {
			"aria-current": id === project ? "true" : void 0,
			className: choice,
			to: linkTo(destination, PAGE.isReceiver ? {
				project: id,
				show,
				status
			} : { project: id }),
			children: one
		}, id))]
	});
}
function PlanPicker() {
	const view = useView();
	const first = useFirstView();
	const { project: id, plan, worktree, show } = useParameters();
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
			to: linkTo(view ?? first, {
				project: id,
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
	const { text, words, label, isCached, isSome } = useRunningCount();
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(LiveDot, { isLive: isSome && isConnected && !isCached }),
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
					className: isCached ? "" : "compact:hidden",
					children: label
				})]
			})
		] }),
		buttonClass: bare,
		label: "Running tasks",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: isCached ? `Running ${label === "cached" ? "with cached data" : label}` : "Running now"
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
	const running = useRunningCount();
	const quota = useQuota();
	const needs = inbox === null ? 0 : needsYou(inbox.data, projects).count;
	const isUsedUp = quota?.data.pools.some((pool) => bindingWindow(pool)?.remaining === 0) ?? false;
	if (path === null || RECEIVER_PARENTS[path] !== null) return null;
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
// client/shell/index.tsx
var SCREENS = {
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
};
var RECEIVER_SCREENS = {
	"/needs-you": ReceiverNeedsYou,
	"/running": RunningScreen,
	"/timeline": ReceiverTimeline,
	"/plans": ReceiverPlans,
	"/plan": ReceiverPlans,
	"/slice": ReceiverPlans,
	"/list": ReceiverPlans,
	"/board": ReceiverPlans,
	"/graph": ReceiverPlans,
	"/quota": ReceiverQuota,
	"/insights": ReceiverInsights,
	"/settings": ReceiverSettings,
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
	if (path === null) return import_jsx_runtime.jsx(UnknownAddress, {});
	const Component = RECEIVER_SCREENS[path];
	if (Component) return import_jsx_runtime.jsx(Component, {});
	return import_jsx_runtime.jsx(OpenOnPCScreen, {});
}
function Shell() {
	const isPhone = useIsPhone();
	const path = usePath();
	const rememberLink = useFocusAfterNavigation();
	const companion = PAGE.isReceiver && isCompanionPath(path);
	const showBar = PAGE.isReceiver ? !companion : !isPhone;
	return import_jsx_runtime.jsx(SignInGate, {
		keepReceiverShell: companion,
		children: import_jsx_runtime.jsxs("div", {
			className: "flex min-h-dvh flex-col",
			onClickCapture: rememberLink,
			children: [
				showBar ? import_jsx_runtime.jsx(DesktopBar, { hasCompanion: PAGE.isReceiver }) : null,
				import_jsx_runtime.jsx(Content, {}),
				isPhone ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [PAGE.isReceiver ? null : import_jsx_runtime.jsx(PhoneTabs, {}), import_jsx_runtime.jsx(ConnectionSheet, {})] }) : null,
				import_jsx_runtime.jsx(ConnectionStatus, {}),
				import_jsx_runtime.jsx(ScrollRestoration, { storageKey: "upshot.scroll" })
			]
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
	return import_jsx_runtime.jsx(Outlet, {});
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
if (PAGE.isReceiverAdmin) app.render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(ReceiverAdmin, {}) }));
else {
	startSignIn();
	installWorker();
	const router = createBrowserRouter(routes);
	app.render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(RouterProvider, { router }) }));
}
