import { n as __toESM } from "./rolldown-runtime.js";
import { _ as record, d as json, h as object, n as require_jsx_runtime, t as qrcode, v as strictObject, y as string } from "./vendor.js";
import { $r as sourceConsentPath, Ai as machineSettings, Bt as Button, Ci as readerSettingsSchema, Ct as EmptyState, D as Screen, Di as machineCode, Dn as useReceiverWorkspace, E as insightsSchema, Ei as machineAnswer, En as useQuota, Et as Notice, F as useRowArea, Ft as StageMark, H as narrowInbox, Ht as buttonClass, Jt as useReceiverPlans, Lr as isRunning, Lt as providerName, Mi as summaryDisclosure, Mn as ConnectionProblem, N as useProjectArea, Nn as ask, Nt as ProviderMark, Oi as machineConsent, P as useProjectLink, Pn as enterReceiverAdmin, Qr as snapshotOwnerSettings, Ri as hashSchema, St as Tabs, T as describeBuild, Ti as windowName, Tn as useProjects, U as narrowProject, Vr as providerOf, W as runningWords, Wt as Icon, Xt as receiverPlanRows, Yt as excerptTitle, Zr as receiverConsentPath, _i as generalAnswerSchema, _n as useLastContact, _t as clockTime, an as useAnswer, ar as detailSettings, bn as useOverview, bt as Choice, ci as receiverMachinesPath, cn as useConnection, ct as usePath, di as receiverViewersPath, dr as taskMachineLabel, fi as randomTextSchema, gi as deletedSchema, gn as useIsDemo, gt as SnapshotOwner, hi as allowanceSchema, hn as useIsConnected, ji as machineSettingsPath, jt as LiveDot, k as ProjectFilter, ki as machineLabel, kn as useSettingsVersion, kt as Dialog, li as receiverViewerResult, ln as useDataTime, mi as LIMITS, mn as useInbox, nn as HISTORY_SETTINGS_PATH, oi as receiverMachineResult, ot as useIsPhone, pi as phoneStatus, pt as Answered, qt as useVerifiedChild, rn as historySettings, rr as DETAIL_SETTINGS_PATH, rt as linkTo, si as receiverMachines, st as useParameters, ui as receiverViewers, un as useDevices, vi as readingsSchema, vn as useNow, vt as longDuration, w as startupSchema, wi as scopeSchema, xi as describeReaderProblem, xt as Tab, y as needsYou, yi as routingAnswerSchema, yn as useOldProjects, zi as PAGE, zt as Field } from "./base.js";
import { n as require_react_dom, r as require_react } from "./react-dom.js";
import { a as useSearchParams, n as Link } from "./router.js";
import { d as CheckStatus } from "./plans.js";
// client/settings/parts.tsx
var import_react_dom = require_react_dom();
var import_react = __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function Part({ title, about = null, sending, children, headingRef }) {
	const id = import_react.useId();
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": id,
		className: "flex max-w-[51.25rem] flex-col gap-3.5 border-t border-edge pt-4.5",
		children: [import_jsx_runtime.jsxs("header", { children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-baseline justify-between gap-x-4",
			children: [import_jsx_runtime.jsx("h3", {
				className: "text-sm font-semibold",
				id,
				ref: headingRef,
				tabIndex: headingRef ? -1 : void 0,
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
function Outcome({ sending: { outcome }, connected }) {
	const isConnected = useIsConnected();
	const waits = outcome.kind === "none" && !(connected ?? isConnected);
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
		case "unverified":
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
// client/settings/layout.tsx
function SettingsLayout({ sections, open, address }) {
	return import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 min-[1041px]:grid-cols-[12.5rem_minmax(0,1fr)]",
		children: [import_jsx_runtime.jsxs("nav", {
			"aria-label": "Settings",
			className: "flex flex-wrap gap-0.5 rounded-xl border border-edge bg-surface px-2 py-3 min-[1041px]:flex-col",
			children: [import_jsx_runtime.jsx("p", {
				className: "label w-full px-2 pt-1 pb-1.5",
				children: "Settings"
			}), sections.map(({ id, name }) => import_jsx_runtime.jsx(Link, {
				"aria-current": id === open ? "page" : void 0,
				to: address(id),
				className: "inline-flex min-h-8 items-center rounded-[0.4375rem] px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=page]:bg-mint/10 aria-[current=page]:font-semibold aria-[current=page]:text-mint phone:min-h-11",
				children: name
			}, id))]
		}), sections.map(({ id, name, lead, content }) => import_jsx_runtime.jsxs("section", {
			"aria-labelledby": `settings-${id}`,
			hidden: id !== open,
			className: id === open ? "flex min-w-0 flex-col gap-4.5 rounded-xl border border-edge bg-surface px-6 pt-5.5 pb-6.5 phone:px-4" : void 0,
			children: [import_jsx_runtime.jsxs("header", { children: [import_jsx_runtime.jsx("h2", {
				className: "text-[1.1875rem] font-bold tracking-tight",
				id: `settings-${id}`,
				children: name
			}), import_jsx_runtime.jsx("p", {
				className: "mt-1 max-w-160 text-[0.84375rem] text-sub",
				children: lead
			})] }), content]
		}, id))]
	});
}
// client/settings/machine-forms.tsx
var field$1 = "min-h-11 w-full rounded-lg border border-control bg-bg px-3 text-ink";
function MachineCodeCard({ data, request, nameLabel = "This PC’s name", connected }) {
	const [now, setNow] = import_react.useState(Date.now);
	const sending = useSending();
	const [name, setName] = import_react.useState(data.label ?? "");
	const [shown, setShown] = import_react.useState(null);
	const [expired, setExpired] = import_react.useState(false);
	const invite = data.invitation && data.invitation.expiresAt > now ? data.invitation : null;
	const code = shown?.invitation.id === invite?.id ? shown : null;
	if (shown && code === null) {
		if (shown.invitation.expiresAt <= now) setExpired(true);
		setShown(null);
	}
	import_react.useEffect(() => {
		if (!shown) return;
		const timer = window.setTimeout(() => {
			setNow(Date.now());
			setShown(null);
			setExpired(true);
		}, Math.max(0, shown.invitation.expiresAt - Date.now()));
		const clock = window.setInterval(() => {
			setNow(Date.now());
		}, 1e3);
		return () => {
			window.clearTimeout(timer);
			window.clearInterval(clock);
		};
	}, [shown]);
	return import_jsx_runtime.jsxs("div", {
		className: "grid gap-3 rounded-xl border border-edge bg-bg p-4",
		children: [
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Share the code privately with the sender. It works once within two minutes."
			}),
			!invite ? import_jsx_runtime.jsxs("label", {
				className: "grid max-w-72 gap-1",
				children: [nameLabel, import_jsx_runtime.jsx("input", {
					className: field$1,
					value: name,
					onChange: (event) => {
						setName(event.currentTarget.value);
					},
					maxLength: 64
				})]
			}) : null,
			code ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("output", {
				"aria-label": "One-time machine code",
				className: "block select-all wrap-anywhere font-mono text-mint",
				children: code.code
			}), import_jsx_runtime.jsxs("p", {
				className: "text-sub",
				children: [
					"Expires in ",
					String(Math.ceil((code.invitation.expiresAt - now) / 1e3)),
					" seconds"
				]
			})] }) : invite ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "A code is active. Cancel it to issue another."
			}) : null,
			expired ? import_jsx_runtime.jsx("p", {
				role: "status",
				className: "text-amber",
				children: "The machine code expired. Generate a new one."
			}) : null,
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap gap-2",
				children: [invite ? import_jsx_runtime.jsx(Button, {
					pending: sending.isBusy,
					onClick: () => {
						setShown(null);
						sending.run("cancel", async () => {
							await request({
								action: "cancel",
								invitation: invite.id
							});
							return "Code cancelled.";
						});
					},
					children: "Cancel machine code"
				}) : import_jsx_runtime.jsx(Button, {
					tone: "primary",
					pending: sending.isBusy,
					disabled: !data.canHost || !machineLabel.safeParse(name).success,
					onClick: () => {
						sending.run("invite", async () => {
							setExpired(false);
							const answer = await request({
								action: "invite",
								label: name,
								revision: data.revision
							});
							if (answer.kind === "invitation") {
								setNow(Date.now());
								setShown(answer);
							}
							return "Machine code issued.";
						});
					},
					children: "Generate machine code"
				}), code ? import_jsx_runtime.jsx(Button, {
					onClick: () => {
						setShown(null);
					},
					children: "Hide code"
				}) : null]
			}),
			import_jsx_runtime.jsx(Outcome, {
				sending,
				...connected === void 0 ? {} : { connected }
			})
		]
	});
}
function MachinePairCard({ data, request, onPaired }) {
	const input = import_react.useRef(null);
	const stagedCode = import_react.useRef("");
	const expiry = import_react.useRef(void 0);
	const [name, setName] = import_react.useState(data.label ?? "");
	const [valid, setValid] = import_react.useState(false);
	const [identity, setIdentity] = import_react.useState(null);
	const [expired, setExpired] = import_react.useState(false);
	const sending = useSending();
	const staged = import_react.useRef(0);
	const clear = () => {
		staged.current += 1;
		stagedCode.current = "";
		window.clearTimeout(expiry.current);
		expiry.current = void 0;
		if (input.current) input.current.value = "";
		setValid(false);
		setIdentity(null);
	};
	const focusInput = () => {
		window.requestAnimationFrame(() => {
			input.current?.focus();
		});
	};
	const close = () => {
		clear();
		focusInput();
	};
	import_react.useEffect(() => () => {
		window.clearTimeout(expiry.current);
	}, []);
	const pair = () => {
		if (!identity) return;
		const body = {
			action: "pair",
			code: stagedCode.current,
			identity: identity.identity,
			label: name,
			revision: identity.revision
		};
		clear();
		sending.run("pair", async () => {
			try {
				await request(body);
				onPaired(body.identity, "Machine paired. Choose the projects to share.");
				return "";
			} catch (error) {
				focusInput();
				if (error instanceof ConnectionProblem && (error.reason === "unreachable" || error.reason === "unreadable")) throw new ConnectionProblem("refused", "machine-pairing-unconfirmed", "The dashboard did not confirm pairing. Check both PCs before retrying. Enter a fresh code for another attempt.");
				throw error;
			}
		});
	};
	return import_jsx_runtime.jsxs(Part, {
		title: "Pair with the receiver",
		sending,
		children: [
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Generate a machine code on the receiver and enter it here."
			}),
			import_jsx_runtime.jsxs("div", {
				className: "grid max-w-80 gap-3",
				children: [import_jsx_runtime.jsxs("label", {
					className: "grid gap-1",
					children: ["This PC’s name", import_jsx_runtime.jsx("input", {
						className: field$1,
						value: name,
						maxLength: 64,
						onChange: (event) => {
							setName(event.currentTarget.value);
						}
					})]
				}), import_jsx_runtime.jsxs("label", {
					className: "grid gap-1",
					children: ["Machine code", import_jsx_runtime.jsx("input", {
						ref: input,
						className: field$1,
						type: "password",
						autoComplete: "off",
						autoCapitalize: "none",
						spellCheck: false,
						maxLength: 1024,
						onChange: (event) => {
							setExpired(false);
							setValid(machineCode.safeParse(event.currentTarget.value.trim()).success);
							expiry.current ??= window.setTimeout(() => {
								clear();
								setExpired(true);
							}, 12e4);
						}
					})]
				})]
			}),
			expired ? import_jsx_runtime.jsx("p", {
				role: "status",
				className: "text-amber",
				children: "The code was cleared. Request a fresh one on the receiver."
			}) : null,
			import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
				tone: "primary",
				pending: sending.isBusy,
				disabled: !machineLabel.safeParse(name).success || !valid,
				onClick: () => {
					stagedCode.current = input.current?.value.trim() ?? "";
					if (input.current) input.current.value = "";
					setValid(false);
					const attempt = ++staged.current;
					sending.run("inspect", async () => {
						try {
							const info = await request({
								action: "inspect-code",
								code: stagedCode.current
							});
							if (info.kind === "identity" && attempt === staged.current) setIdentity({
								...info,
								revision: data.revision
							});
							return "";
						} catch (error) {
							clear();
							throw error;
						}
					});
				},
				children: "Review pairing"
			}) }),
			identity ? import_jsx_runtime.jsx(Dialog, {
				title: "Confirm machine identities",
				onClose: close,
				footer: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
					onClick: close,
					children: "Cancel"
				}), import_jsx_runtime.jsx(Button, {
					tone: "primary",
					onClick: pair,
					children: "Identities match · Pair"
				})] }),
				children: import_jsx_runtime.jsxs("div", {
					className: "grid gap-2 wrap-anywhere",
					children: [
						import_jsx_runtime.jsx("p", { children: "Compare each identity with Settings → Machines on that PC or in the receiver admin page." }),
						import_jsx_runtime.jsxs("p", {
							className: "text-sub",
							children: ["Receiver ", identity.origin]
						}),
						import_jsx_runtime.jsx("code", { children: identity.identity }),
						import_jsx_runtime.jsxs("p", {
							className: "text-sub",
							children: ["This PC ", import_jsx_runtime.jsx("bdi", { children: name })]
						}),
						import_jsx_runtime.jsx("code", { children: data.identity })
					]
				})
			}) : null
		]
	});
}
function ProjectApproval({ data, request, disabled, peer, grant, onSaved, saving }) {
	const sending = useSending();
	const [open, setOpen] = import_react.useState(false);
	const [project, setProject] = import_react.useState("");
	const [fingerprint, setFingerprint] = import_react.useState(null);
	const name = peer ? "Share a project" : "Review project approval";
	const chosen = data.projects.find((one) => one.id === project);
	const close = () => {
		setOpen(false);
		setProject("");
		setFingerprint(null);
		sending.forget();
	};
	const match = grant === void 0 || fingerprint === grant.fingerprint;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
		disabled,
		pending: sending.isBusy,
		onClick: () => {
			setOpen(true);
		},
		children: name
	}), open ? import_jsx_runtime.jsx(Dialog, {
		title: name,
		onClose: close,
		footer: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
			onClick: close,
			children: "Cancel"
		}), fingerprint === null ? import_jsx_runtime.jsx(Button, {
			tone: "primary",
			disabled: !chosen || disabled,
			pending: sending.isBusy,
			onClick: () => {
				sending.run("review", async () => {
					const answer = await request({
						action: "inspect-project",
						project
					});
					if (answer.kind === "project") setFingerprint(answer.fingerprint);
					return "";
				});
			},
			children: "Review disclosure"
		}) : import_jsx_runtime.jsx(Button, {
			tone: "primary",
			pending: saving.isBusy,
			disabled: !match || disabled,
			onClick: () => {
				const choice = {
					project,
					fingerprint,
					revision: data.revision,
					consentVersion: 1
				};
				saving.run("approve", async () => {
					await request(peer ? {
						action: "offer",
						receiver: peer.id,
						...choice
					} : {
						action: "approve",
						grant: grant.id,
						...choice
					});
					close();
					onSaved();
					return "Project approval saved.";
				});
			},
			children: peer ? "Request sharing" : "Approve project"
		})] }),
		children: import_jsx_runtime.jsxs("div", {
			className: "grid gap-3 wrap-anywhere",
			children: [
				data.projects.length > 0 ? import_jsx_runtime.jsxs("label", {
					className: "grid gap-1",
					children: ["Registered project", import_jsx_runtime.jsxs("select", {
						value: project,
						className: field$1,
						disabled: sending.isBusy,
						onChange: (event) => {
							setProject(event.currentTarget.value);
							setFingerprint(null);
							sending.forget();
						},
						children: [import_jsx_runtime.jsx("option", {
							value: "",
							children: "Choose a project"
						}), data.projects.map(({ id, name: projectName }) => import_jsx_runtime.jsx("option", {
							value: id,
							children: projectName
						}, id))]
					})]
				}) : import_jsx_runtime.jsx("p", { children: "Register a project on this PC before granting access." }),
				fingerprint !== null ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx("p", { children: machineConsent }),
					peer ? import_jsx_runtime.jsxs("p", { children: [
						"The project starts sharing after ",
						import_jsx_runtime.jsx("bdi", { children: peer.label }),
						" approves it on the receiver."
					] }) : null,
					import_jsx_runtime.jsxs("p", {
						className: "text-sub",
						children: ["This PC’s origin fingerprint ", import_jsx_runtime.jsx("code", { children: fingerprint })]
					}),
					!match ? import_jsx_runtime.jsxs("p", {
						role: "alert",
						className: "text-amber",
						children: ["The fingerprints differ. Choose the corresponding repository or check the registered origins on both PCs. Sender fingerprint ", import_jsx_runtime.jsx("code", { children: grant.fingerprint })]
					}) : null
				] }) : null,
				import_jsx_runtime.jsx(Outcome, { sending })
			]
		})
	}) : null] });
}
// client/settings/machines.tsx
var modes = {
	standalone: "Standalone",
	host: "Host on this desktop",
	send: "Send to a receiver"
};
var health = {
	"first-contact": "First contact pending",
	"since-restart": "Awaiting contact since restart",
	connected: "Connected",
	retrying: "Retrying connection",
	offline: "Offline",
	"lost-trust": "Lost trust",
	"update-required": "Update required",
	revoked: "Removed"
};
var grants = {
	"awaiting-contact": "Waiting to send the request",
	"approve-here": "Approve on this PC",
	"receiver-approval": "Waiting for approval on the receiver",
	approved: "Approved on both machines",
	"renew-approval": "Renew project approval",
	"project-unavailable": "Project unavailable",
	"update-required": "Update required",
	revoked: "Removed"
};
var activity = {
	"awaiting-report": "Waiting for a fresh activity report",
	idle: "Idle",
	active: "Activity reported",
	"read-incomplete": "Activity read incomplete"
};
var devices = linkTo("/settings", { section: "devices" });
function MachinesSettings() {
	const answer = useAnswer(machineSettingsPath, machineSettings, 0);
	const { reload } = answer;
	const connected = useIsConnected();
	const sending = useSending();
	const writing = import_react.useRef(false);
	import_react.useEffect(() => {
		if (!connected) return;
		const timer = window.setInterval(() => {
			if (!writing.current && !document.hidden) reload();
		}, 5e3);
		return () => {
			window.clearInterval(timer);
		};
	}, [connected, reload]);
	const request = async (body) => {
		writing.current = true;
		try {
			return await ask("POST", machineSettingsPath, machineAnswer, body);
		} finally {
			try {
				await reload();
			} finally {
				writing.current = false;
			}
		}
	};
	if (answer.problem?.code === "machine-sharing-unreadable") return import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		title: "Machine sharing needs attention",
		children: answer.problem.message
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Answered, {
		answer,
		title: "Machine sharing",
		children: (data) => import_jsx_runtime.jsx(MachineSettingsForm, {
			data,
			disabled: !connected || answer.problem !== null,
			request,
			sending
		})
	}), import_jsx_runtime.jsx(SourceSnapshots, { connected })] });
}
function SourceSnapshots({ connected }) {
	const answer = useAnswer(sourceConsentPath, snapshotOwnerSettings, 0);
	const { reload } = answer;
	import_react.useEffect(() => {
		if (!connected) return;
		const refresh = window.setInterval(() => {
			if (!document.hidden) reload();
		}, 5e3);
		return () => {
			window.clearInterval(refresh);
		};
	}, [connected, reload]);
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "Snapshot sharing",
		children: (data) => import_jsx_runtime.jsx(SnapshotOwner, {
			data,
			disabled: !connected || answer.problem !== null,
			write: async (body) => {
				try {
					await ask("POST", sourceConsentPath, strictObject({}), body);
				} finally {
					await reload();
				}
			}
		})
	});
}
function MachineSettingsForm({ data, request, sending, disabled }) {
	const [visible, setVisible] = import_react.useState(() => !document.hidden);
	const [pairingStatus, setPairingStatus] = import_react.useState(null);
	const [focus, setFocus] = import_react.useState(null);
	const modeHeading = import_react.useRef(null);
	const hostHeading = import_react.useRef(null);
	const receiverHeading = import_react.useRef(null);
	import_react.useLayoutEffect(() => {
		if (!focus) return;
		((focus.section === "host" ? hostHeading.current : focus.section === "receiver" ? receiverHeading.current : modeHeading.current) ?? modeHeading.current)?.focus();
	}, [focus]);
	const focusHost = () => {
		setFocus({ section: "host" });
	};
	const focusReceiver = () => {
		setFocus({ section: "receiver" });
	};
	const receiverRemoved = () => {
		setPairingStatus(null);
		setFocus({ section: "mode" });
	};
	import_react.useEffect(() => {
		const visibility = () => {
			import_react_dom.flushSync(() => {
				setVisible(!document.hidden);
			});
		};
		const leaving = () => {
			import_react_dom.flushSync(() => {
				setVisible(false);
			});
		};
		document.addEventListener("visibilitychange", visibility);
		window.addEventListener("pagehide", leaving);
		window.addEventListener("pageshow", visibility);
		return () => {
			document.removeEventListener("visibilitychange", visibility);
			window.removeEventListener("pagehide", leaving);
			window.removeEventListener("pageshow", visibility);
		};
	}, []);
	const busy = disabled || sending.isBusy;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs(Part, {
			title: "Sharing mode",
			sending,
			headingRef: modeHeading,
			children: [
				import_jsx_runtime.jsx("div", {
					className: "flex flex-wrap gap-2",
					role: "group",
					"aria-label": "Sharing mode",
					children: Object.entries(modes).map(([id, label]) => {
						const mode = id === "host" || id === "send" ? id : "standalone";
						return import_jsx_runtime.jsx(Button, {
							"aria-pressed": data.mode === mode,
							tone: data.mode === mode ? "primary" : "secondary",
							disabled: busy,
							onClick: () => {
								if (data.mode === mode) return;
								setPairingStatus(null);
								sending.run("mode", async () => {
									await request({
										action: "mode",
										mode,
										revision: data.revision
									});
									return "Sharing mode saved.";
								});
							},
							children: label
						}, id);
					})
				}),
				import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: ["This PC’s identity ", data.label ? import_jsx_runtime.jsxs("bdi", { children: [" · ", data.label] }) : null]
				}),
				import_jsx_runtime.jsx("code", {
					className: "wrap-anywhere text-xs",
					children: data.identity
				}),
				data.otherPendingRemovals ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Other removals are saved locally and will be sent on contact."
				}) : null,
				data.demo ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Demo codes use a sample address. Pairing requires two local installations."
				}) : null,
				import_jsx_runtime.jsx("p", {
					role: "status",
					className: "text-sm text-mint",
					children: pairingStatus?.identity === data.receiver?.id && data.receiver?.health !== "revoked" ? pairingStatus?.message : null
				}),
				import_jsx_runtime.jsxs("details", {
					className: "text-sub",
					children: [import_jsx_runtime.jsx("summary", {
						className: "cursor-pointer font-semibold text-ink",
						children: "Switch hosts or return to the old host"
					}), import_jsx_runtime.jsxs("ol", {
						className: "list-decimal space-y-1 pl-5",
						children: [
							import_jsx_runtime.jsx("li", { children: "On each sender, remove its current receiver. Offline removals stay pending on that PC until contact." }),
							import_jsx_runtime.jsx("li", { children: "Choose desktop hosting or a private VPS. Pair with the new receiver, compare identities and approve each project again. A desktop uses its own checkout." }),
							import_jsx_runtime.jsx("li", { children: "Pair browsers separately on the new host. Remove their old access in Devices or in the VPS admin page when the previous host is reachable." }),
							import_jsx_runtime.jsx("li", { children: "To switch back, repeat these steps with fresh codes and approvals." })
						]
					})]
				})
			]
		}),
		data.mode === "host" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs(Part, {
			title: "Pair a computer",
			children: [import_jsx_runtime.jsxs("p", {
				className: "text-sub",
				children: [
					"Hosting uses private phone access. Set it up under ",
					import_jsx_runtime.jsx(Link, {
						className: "text-mint underline",
						to: devices,
						children: "Devices"
					}),
					"."
				]
			}), visible && !disabled ? import_jsx_runtime.jsx(MachineCodeCard, {
				data,
				request
			}) : null]
		}), import_jsx_runtime.jsx(Part, {
			title: "Paired computers",
			headingRef: hostHeading,
			children: data.peers.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "No computers are paired."
			}) : data.peers.map((peer) => import_jsx_runtime.jsx(PeerCard, {
				peer,
				data,
				request,
				sending,
				disabled: busy,
				focusPeers: focusHost
			}, peer.id + data.revision))
		})] }) : null,
		data.mode === "send" && (!data.receiver || data.receiver.health === "revoked") && visible && !disabled ? import_jsx_runtime.jsx(MachinePairCard, {
			data,
			request,
			onPaired: (identity, message) => {
				setPairingStatus({
					identity,
					message
				});
				focusReceiver();
			}
		}) : null,
		data.receiver ? import_jsx_runtime.jsxs(Part, {
			title: "Receiver",
			headingRef: receiverHeading,
			children: [import_jsx_runtime.jsx(PeerCard, {
				peer: data.receiver,
				data,
				request,
				sending,
				disabled: busy,
				focusPeers: focusReceiver,
				onRemoved: receiverRemoved
			}, data.receiver.id + data.revision), data.receiver.health !== "revoked" && data.receiver.grants.some((grant) => grant.state !== "revoked") ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(SenderDetails, {
				grants: data.receiver.grants,
				disabled
			}), import_jsx_runtime.jsx(SenderHistory, {
				grants: data.receiver.grants,
				disabled
			})] }) : null]
		}) : null
	] });
}
function SenderDetails({ grants, disabled }) {
	const answer = useAnswer(DETAIL_SETTINGS_PATH, detailSettings, 0);
	const { reload } = answer;
	const sending = useSending();
	import_react.useEffect(() => {
		if (disabled || sending.isBusy) return;
		const timer = window.setInterval(() => {
			if (!document.hidden) reload();
		}, 5e3);
		return () => {
			window.clearInterval(timer);
		};
	}, [
		disabled,
		reload,
		sending.isBusy
	]);
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "Plan details",
		children: (data) => data.projects.length ? import_jsx_runtime.jsxs(Part, {
			title: "Plan details",
			sending,
			children: [
				import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "When this PC is the selected plan source, all paired viewers can read titles, outcomes, dependencies, readiness, gate presence and merge policies for one minute. Excerpts may reveal sensitive information. Approved saved-plan viewers can see the last copy for up to 72 hours. Turning this off keeps summaries and withdraws details on contact. Offline copies expire at their original deadlines."
				}),
				import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "This also shares linked GitHub pull requests and checks. The receiver can refresh while this PC sleeps. Paired viewers at publication can see the repository, number, job names and results until access ends or 24 hours pass without confirmation that the request is open."
				}),
				data.projects.map(({ grant, enabled, status }) => {
					const project = grants.find((one) => one.id === grant);
					if (!project) return null;
					const name = project.project ?? "Shared project";
					return import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [
							import_jsx_runtime.jsx("bdi", { children: name }),
							import_jsx_runtime.jsx(Switch, {
								label: `Share plan details for ${name}`,
								isOn: enabled,
								pending: sending.outcome.kind === "busy" && sending.outcome.what === grant,
								disabled: disabled || sending.isBusy || answer.problem !== null,
								onChange: (next) => {
									sending.run(grant, async () => {
										try {
											await ask("POST", DETAIL_SETTINGS_PATH, strictObject({}), {
												grant,
												enabled: next,
												revision: data.revision
											});
										} finally {
											await reload();
										}
										return next ? "Plan details enabled for approved sharing." : "Plan details turned off on this PC.";
									});
								}
							}),
							import_jsx_runtime.jsx("span", {
								className: "text-sub",
								children: !enabled && status === "incompatible" ? "Off locally · no compatible receiver connected" : !enabled && status !== "off" ? "Off locally · withdrawal pending" : !project.summary?.allowed ? "Plan summaries off" : detailStatus[status]
							})
						]
					}, grant);
				})
			]
		}) : null
	});
}
var detailStatus = {
	waiting: "Waiting for plan source selection",
	off: "Off",
	pending: "Withdrawal pending",
	current: "Last refresh sent",
	delayed: "Refresh delayed",
	failed: "Read failed",
	capacity: "Receiver at capacity",
	"too-large": "Plan details exceed the size limit",
	incompatible: "Waiting for a compatible receiver"
};
function SenderHistory({ grants, disabled }) {
	const answer = useAnswer(HISTORY_SETTINGS_PATH, historySettings, 0);
	const { reload } = answer;
	const sending = useSending();
	import_react.useEffect(() => {
		if (disabled || sending.isBusy) return;
		const timer = window.setInterval(() => {
			if (!document.hidden) reload();
		}, 5e3);
		return () => {
			window.clearInterval(timer);
		};
	}, [
		disabled,
		reload,
		sending.isBusy
	]);
	return import_jsx_runtime.jsx(Answered, {
		answer,
		title: "Timeline history",
		children: (data) => data.projects.length > 0 ? import_jsx_runtime.jsxs(Part, {
			title: "Timeline history",
			sending,
			children: [
				data.compatibility === "incompatible" ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Update the receiver to share Timeline history."
				}) : null,
				import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Share up to 72 hours of recorded work, including plan and slice titles. An offline receiver clears its copy when it receives the change or when it expires."
				}),
				data.projects.map(({ grant, enabled, capacity }) => {
					const project = grants.find((one) => one.id === grant);
					if (!project) return null;
					return import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [
							import_jsx_runtime.jsx("bdi", { children: project.project ?? "Shared project" }),
							import_jsx_runtime.jsx(Switch, {
								label: `Share Timeline history for ${project.project ?? "shared project"}`,
								isOn: enabled,
								pending: sending.outcome.kind === "busy" && sending.outcome.what === grant,
								disabled: disabled || sending.isBusy || answer.problem !== null,
								onChange: (next) => {
									sending.run(grant, async () => {
										try {
											await ask("POST", HISTORY_SETTINGS_PATH, strictObject({}), {
												grant,
												enabled: next,
												revision: data.revision
											});
										} finally {
											await reload();
										}
										return next ? "Timeline history turned on." : "Timeline history turned off on this PC.";
									});
								}
							}),
							capacity ? import_jsx_runtime.jsx("span", {
								className: "text-sub",
								children: "The receiver is at capacity."
							}) : null
						]
					}, grant);
				})
			]
		}) : null
	});
}
function PeerCard({ peer, data, request, sending, disabled, focusPeers, onRemoved = focusPeers }) {
	const now = useNow();
	const outbound = peer.destination !== null;
	const canRemove = peer.health !== "revoked";
	const revoke = (id) => async () => {
		await request({
			action: "revoke",
			id,
			revision: data.revision
		});
		if (id === peer.id) onRemoved();
		else focusPeers();
		return "Removed locally. The other machine is notified on contact.";
	};
	const viewers = outbound ? "Paired browsers keep their access. Remove them in Devices on a desktop receiver or in Paired viewers on the VPS admin page." : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"Paired browsers keep their access. Manage them separately under ",
		import_jsx_runtime.jsx(Link, {
			className: "text-mint underline",
			to: devices,
			children: "Devices"
		}),
		"."
	] });
	const affected = peer.grants.filter((grant) => grant.state !== "revoked");
	return import_jsx_runtime.jsxs("article", {
		className: "grid gap-3 rounded-xl border border-edge bg-bg p-4 wrap-anywhere",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-start justify-between gap-3",
				children: [import_jsx_runtime.jsxs("div", {
					className: "min-w-0",
					children: [
						import_jsx_runtime.jsx("h4", {
							className: "font-semibold",
							children: import_jsx_runtime.jsx("bdi", { children: peer.label })
						}),
						peer.destination ? import_jsx_runtime.jsx("p", {
							className: "text-sub",
							children: peer.destination
						}) : null,
						import_jsx_runtime.jsx("code", {
							className: "text-xs text-sub",
							children: peer.id
						}),
						import_jsx_runtime.jsx("p", { children: peer.notify ? "Removed locally · notification pending" : health[peer.health] }),
						peer.lastContact === null ? null : import_jsx_runtime.jsxs("p", {
							className: "text-sub",
							children: ["Last authenticated contact ", clockTime(peer.lastContact, now)]
						}),
						peer.health === "lost-trust" ? import_jsx_runtime.jsx("p", {
							className: "text-sub",
							children: "Check the receiver’s identity on that PC. Remove the old relationship before pairing again."
						}) : null
					]
				}), canRemove ? import_jsx_runtime.jsx(AskedFirst, {
					name: `Remove ${peer.label}`,
					confirm: "Remove machine",
					sending,
					disabled,
					work: revoke(peer.id),
					question: import_jsx_runtime.jsxs("div", {
						className: "grid gap-2",
						children: [
							import_jsx_runtime.jsx("p", { children: "Activity sharing stops on this PC. The other machine is notified on contact." }),
							affected.length ? import_jsx_runtime.jsx("ul", {
								"aria-label": "Affected projects",
								className: "list-disc pl-5",
								children: affected.map((grant) => import_jsx_runtime.jsxs("li", { children: [grant.project ?? "Pending project " + grant.fingerprint.slice(0, 8), grant.summary?.allowed ? " · includes plan summary consent" : ""] }, grant.id))
							}) : import_jsx_runtime.jsx("p", { children: "No project grants will be removed." }),
							import_jsx_runtime.jsx("p", { children: viewers })
						]
					})
				}) : null]
			}),
			peer.grants.map((grant) => import_jsx_runtime.jsxs("div", {
				className: "grid gap-2 border-t border-edge pt-3",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "font-semibold",
						children: import_jsx_runtime.jsx("bdi", { children: grant.project ?? "Pending project" })
					}),
					import_jsx_runtime.jsxs("p", {
						className: "text-sub",
						children: [grant.notify ? "Removed locally · notification pending" : grant.state === "renew-approval" ? outbound ? "Revoke this grant and request sharing again" : "Renew approval on this PC" : grants[grant.state], grant.state === "approved" ? " · " + activity[grant.activity] : null]
					}),
					import_jsx_runtime.jsxs("p", {
						className: "text-xs text-sub",
						children: ["Origin fingerprint ", import_jsx_runtime.jsx("code", { children: grant.fingerprint })]
					}),
					outbound && grant.summary ? import_jsx_runtime.jsx(SenderSummary, {
						grant,
						revision: data.revision,
						request,
						sending,
						disabled: disabled || data.demo,
						onSaved: focusPeers,
						canEnable: grant.state === "approved" && ![
							"offline",
							"lost-trust",
							"retrying",
							"update-required"
						].includes(peer.health)
					}) : null,
					grant.state !== "revoked" && canRemove ? import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap gap-2",
						children: [!outbound && (grant.state === "approve-here" || grant.state === "renew-approval") && !data.demo ? import_jsx_runtime.jsx(ProjectApproval, {
							data,
							grant,
							request,
							disabled,
							onSaved: focusPeers,
							saving: sending
						}) : null, import_jsx_runtime.jsx(AskedFirst, {
							name: `Revoke ${grant.project ?? "pending project"}`,
							confirm: "Revoke project",
							sending,
							disabled,
							work: revoke(grant.id),
							question: import_jsx_runtime.jsxs("div", {
								className: "grid gap-2",
								children: [
									import_jsx_runtime.jsxs("p", { children: [
										"Stop sharing ",
										grant.project ?? `the pending project with fingerprint ${grant.fingerprint}`,
										" with ",
										import_jsx_runtime.jsx("bdi", { children: peer.label }),
										". The other machine is notified on contact."
									] }),
									grant.summary?.allowed ? import_jsx_runtime.jsx("p", { children: "This also stops sending this project’s optional plan summary." }) : null,
									import_jsx_runtime.jsx("p", { children: viewers })
								]
							})
						})]
					}) : null
				]
			}, grant.id)),
			outbound && canRemove && !data.demo ? import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(ProjectApproval, {
				data,
				peer,
				request,
				disabled,
				onSaved: focusPeers,
				saving: sending
			}) }) : null
		]
	});
}
var summaryStates = {
	off: "Off",
	"awaiting-selection": "Consent saved · waiting for this receiver to select this PC",
	selected: "This PC is selected",
	offline: "Receiver offline · current selection unknown",
	"update-required": "The receiver needs an update",
	"consent-required": "Fresh consent required",
	"grant-inactive": "Project approval required",
	"project-unavailable": "Local project unavailable",
	"summary-unsupported": "This receiver uses its own checkout",
	"summary-unavailable": "Last summary read unavailable",
	"withdrawal-pending": "Withdrawn locally · receiver acknowledgement pending"
};
function SenderSummary({ grant, revision, request, sending, disabled, canEnable, onSaved }) {
	const summary = grant.summary;
	if (!summary) return null;
	const change = (enabled) => async () => {
		await request(enabled ? {
			action: "summary-enable",
			grant: grant.id,
			revision,
			consentVersion: 1
		} : {
			action: "summary-revoke",
			grant: grant.id,
			revision
		});
		onSaved();
		return enabled ? "Plan summary consent saved on this PC." : "Plan summary consent withdrawn on this PC.";
	};
	const allow = summary.allowed ? "Renew plan summary consent" : "Allow plan summaries";
	return import_jsx_runtime.jsxs("div", {
		className: "grid gap-2",
		children: [import_jsx_runtime.jsxs("p", {
			className: "text-sub",
			children: ["Plan summaries · ", summaryStates[summary.status]]
		}), import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap gap-2",
			children: [summary.allowed ? import_jsx_runtime.jsx(AskedFirst, {
				name: "Withdraw plan summary consent",
				confirm: "Withdraw consent",
				disabled,
				sending,
				question: "This PC stops sending summaries for this grant now. The receiver may display the latest summary until it expires or receives the withdrawal.",
				work: change(false)
			}) : null, !summary.allowed || summary.status === "consent-required" ? import_jsx_runtime.jsx(AskedFirst, {
				name: allow,
				confirm: allow,
				disabled: disabled || !canEnable,
				sending,
				question: summaryDisclosure,
				work: change(true)
			}) : null]
		})]
	});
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
// client/settings/retriever.tsx
function RetrieverLink() {
	const place = useParameters();
	const path = usePath();
	const connected = useIsConnected();
	const statusId = import_react.useId();
	return import_jsx_runtime.jsxs(Link, {
		className: "inline-flex min-h-7.5 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sub hover:bg-hover hover:text-ink aria-[current=page]:bg-mint/10 aria-[current=page]:text-mint phone:min-h-11",
		to: linkTo("/settings", {
			...timelinePlace(place),
			section: "machines"
		}),
		"aria-current": path === "/settings" ? "page" : void 0,
		"aria-label": "Retriever module settings",
		"aria-describedby": statusId,
		title: "Retriever module settings",
		children: [import_jsx_runtime.jsx(Icon, { name: "settings" }), import_jsx_runtime.jsxs("span", {
			className: "text-compact compact:sr-only",
			children: ["Retriever ", import_jsx_runtime.jsxs("span", {
				className: connected ? "text-sub" : "text-amber",
				children: [import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					children: "· "
				}), import_jsx_runtime.jsx("span", {
					id: statusId,
					children: connected ? "Connected" : "Reconnecting"
				})]
			})]
		})]
	});
}
function RetrieverSettings() {
	const place = useParameters();
	const projects = useProjects().filter((project) => place.project === null || project.id === place.project);
	const workspace = useReceiverWorkspace();
	const now = useNow();
	const contact = useLastContact();
	if (!useIsConnected()) return import_jsx_runtime.jsx("p", {
		role: "status",
		className: "text-amber",
		children: "Reconnecting to verify viewer access."
	});
	const [onlyProject] = projects.length === 1 ? projects : [];
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs(Part, {
			title: onlyProject ? `${onlyProject.name} · Reporting sources` : "Reporting sources",
			children: [projects.every((project) => !project.sharing?.sources.some((row) => row.status !== "sharing off")) ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "No reporting sources are available to this viewer."
			}) : null, projects.map((project) => {
				const sources = project.sharing?.sources.filter((row) => row.status !== "sharing off") ?? [];
				if (sources.length === 0) return null;
				const coverage = project.sharing?.activityCoverage;
				return import_jsx_runtime.jsxs("div", {
					className: "grid gap-2",
					children: [
						projects.length > 1 ? import_jsx_runtime.jsx("h4", {
							className: "font-semibold",
							children: import_jsx_runtime.jsx("bdi", { children: project.name })
						}) : null,
						import_jsx_runtime.jsx("p", {
							className: "text-compact text-sub",
							children: coverage === "complete" ? "Complete coverage" : coverage === "partial" ? "Partial coverage" : "Current coverage unknown"
						}),
						import_jsx_runtime.jsx("ul", {
							className: "grid gap-2",
							children: sources.map((row, index) => import_jsx_runtime.jsxs("li", {
								className: "rounded-lg border border-edge bg-bg px-3 py-2.5",
								children: [import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap justify-between gap-x-3",
									children: [import_jsx_runtime.jsx("bdi", {
										className: "break-words font-semibold",
										children: row.name
									}), import_jsx_runtime.jsx("span", {
										className: row.status === "current" ? "text-mint" : "text-amber",
										children: row.status === "current" ? "Reporting" : row.status === "no report" || row.status === "offline" ? "No current report" : row.status
									})]
								}), import_jsx_runtime.jsxs("p", {
									className: "text-compact text-sub",
									children: ["Last read ", row.lastRead == null ? "unknown" : clockTime(row.lastRead, now)]
								})]
							}, index))
						})
					]
				}, project.id);
			})]
		}),
		import_jsx_runtime.jsxs(Part, {
			title: "Sharing on this device",
			about: "This paired browser can read approved work. Machine owners manage pairing and sharing.",
			children: [
				import_jsx_runtime.jsxs("p", {
					className: "text-compact text-sub",
					children: ["Connected", contact === null ? null : ` · Last contact ${clockTime(contact, now)}`]
				}),
				import_jsx_runtime.jsx("dl", {
					className: "grid gap-1 text-compact",
					children: [
						["plans", "Plan snapshots"],
						["questions", "Question snapshots"],
						["quota", "Quota snapshots"]
					].map(([feed, label]) => {
						const state = workspace?.availability[feed];
						return import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap justify-between gap-x-3",
							children: [import_jsx_runtime.jsx("dt", { children: label }), import_jsx_runtime.jsx("dd", {
								className: "text-sub",
								children: state === "off" ? "Off" : state === "last-known" ? "Available" : "Unknown"
							})]
						}, feed);
					})
				}),
				import_jsx_runtime.jsx("p", {
					className: "text-compact text-sub",
					children: "Timeline history is managed on each source PC."
				})
			]
		}),
		import_jsx_runtime.jsx(Link, {
			className: `${buttonClass("quiet")} self-start`,
			to: linkTo("/timeline", timelinePlace(place)),
			children: "Back to Timeline"
		})
	] });
}
function timelinePlace({ project, plan, slice, item, of, show, status }) {
	return {
		project,
		plan,
		slice,
		item,
		of,
		show,
		status
	};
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
				import_jsx_runtime.jsx(Row$1, {
					name: "Starts at login",
					children: installed === null ? "Nothing is installed for it." : describeBuild({
						...installed,
						ready: true
					})
				}),
				import_jsx_runtime.jsx(Row$1, {
					name: "This server",
					children: restarts ? "It starts again after a crash." : "It was started by hand, so it does not start again after a crash."
				}),
				import_jsx_runtime.jsx(Row$1, {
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
				failedBuilds.length === 0 ? null : import_jsx_runtime.jsx(Row$1, {
					name: "Not started again",
					children: `These builds kept crashing: ${failedBuilds.join(", ")}.`
				}),
				ended === null ? null : import_jsx_runtime.jsx(Row$1, {
					name: "Gave up",
					children: `${at(ended.at)}. ${ENDS[ended.reason]}`
				})
			]
		})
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
	},
	{
		id: "machines",
		name: "Machines",
		lead: "Retriever module · Source owner",
		Content: MachinesSettings
	}
];
function SettingsScreen() {
	const place = useParameters();
	if (PAGE.isReceiver) return import_jsx_runtime.jsx(Screen, {
		title: "Settings",
		children: import_jsx_runtime.jsx(SettingsLayout, {
			open: "machines",
			address: (section) => linkTo("/settings", {
				...timelinePlace(place),
				section
			}),
			sections: [{
				id: "machines",
				name: "Machines",
				lead: "Retriever module · Paired viewer",
				content: import_jsx_runtime.jsx(RetrieverSettings, {})
			}]
		})
	});
	if (PAGE.isPhoneListener) return import_jsx_runtime.jsx(Screen, {
		title: "Settings",
		children: import_jsx_runtime.jsx("p", {
			className: "text-sub",
			children: "Manage settings on the source PC."
		})
	});
	const open = SECTIONS.find(({ id }) => id === place.section)?.id ?? "general";
	return import_jsx_runtime.jsx(Screen, {
		title: "Settings",
		children: import_jsx_runtime.jsx(SettingsLayout, {
			open,
			address: (section) => linkTo("/settings", { section }),
			sections: SECTIONS.map(({ id, name, lead, Content }) => ({
				id,
				name,
				lead,
				content: id !== "machines" || open === id ? import_jsx_runtime.jsx(Content, {}) : null
			}))
		})
	});
}
// client/receiver-admin/machines.tsx
var field = "min-h-11 w-full rounded-lg border border-control bg-bg px-3 text-ink";
var time = (at) => new Date(at).toLocaleString();
var summaryState = {
	off: "Off",
	available: "Current",
	stale: "Expired",
	unavailable: "Waiting for a successful source read",
	"consent-required": "Fresh consent required"
};
var senderHealth = {
	waiting: "Waiting for authenticated contact",
	connected: "Connected",
	offline: "Offline",
	removed: "Removed"
};
function Machines({ data, shown, viewViewers, ...controls }) {
	const { access, revision } = data;
	const activePeers = data.peers.filter((peer) => !peer.revoked);
	return import_jsx_runtime.jsxs("div", {
		className: "grid gap-5",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "grid gap-1",
				children: [
					import_jsx_runtime.jsxs("p", {
						className: "font-semibold",
						children: ["Private VPS receiver ", data.label ? import_jsx_runtime.jsxs("bdi", { children: ["· ", data.label] }) : null]
					}),
					import_jsx_runtime.jsx("code", {
						className: "wrap-anywhere text-xs text-sub",
						children: data.identity
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: access.address ?? (access.enabled ? "Private access paused" : "Private access is off")
					}),
					access.problem ? import_jsx_runtime.jsx("p", {
						className: "text-amber",
						children: access.problem
					}) : null,
					access.cleanup ? import_jsx_runtime.jsx("p", {
						className: "text-amber",
						children: access.cleanup
					}) : null,
					import_jsx_runtime.jsxs("details", {
						className: "text-sub",
						children: [import_jsx_runtime.jsx("summary", {
							className: "cursor-pointer font-semibold text-ink",
							children: "Switch hosts or roll back"
						}), import_jsx_runtime.jsxs("ol", {
							className: "list-decimal space-y-1 pl-5",
							children: [
								import_jsx_runtime.jsx("li", { children: "Remove the old receiver on each sender in Settings → Machines. Check there for any offline removal still pending." }),
								import_jsx_runtime.jsx("li", { children: "Pair each sender here with a fresh code. Select the expected senders, approve each grant and choose a plan source again if needed." }),
								import_jsx_runtime.jsx("li", { children: "Pair viewers separately. On the old host, manually remove paired browsers and check for a remaining Serve rule." }),
								import_jsx_runtime.jsx("li", { children: "To switch back, repeat the process on the old host. A desktop host reads its own checkout." })
							]
						})]
					})
				]
			}),
			import_jsx_runtime.jsx(Part, {
				title: "Pair a sender",
				about: access.address ? void 0 : "Verify private access from the receiver terminal before generating codes.",
				children: shown ? import_jsx_runtime.jsx(MachineCodeCard, {
					data: {
						label: data.label,
						invitation: data.invitation,
						revision,
						canHost: Boolean(access.address) && !controls.busy
					},
					nameLabel: "Receiver name",
					connected: true,
					request: async (body) => {
						const answer = await controls.request(body.action === "cancel" ? {
							action: "invite-cancel",
							invitation: body.invitation
						} : body);
						return answer.code && answer.invitation ? {
							kind: "invitation",
							code: answer.code,
							invitation: answer.invitation
						} : { kind: "ok" };
					}
				}) : null
			}),
			import_jsx_runtime.jsx(Part, {
				title: "Senders",
				children: data.peers.length ? data.peers.map((peer) => import_jsx_runtime.jsx(SenderCard, {
					peer,
					data,
					viewViewers,
					...controls
				}, peer.id)) : import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "No senders have paired."
				})
			}),
			import_jsx_runtime.jsxs(Part, {
				title: "Receiver projects",
				children: [data.projects.length ? data.projects.map((project) => import_jsx_runtime.jsx(ProjectCard, {
					project,
					data,
					...controls
				}, project.id)) : import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "No receiver projects."
				}), activePeers.length ? import_jsx_runtime.jsx(ProjectForm, {
					peers: data.peers,
					revision,
					...controls
				}) : import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Pair a sender before adding a project."
				})]
			})
		]
	});
}
function SenderCard({ peer, data, busy, confirm, request, viewViewers }) {
	const revoke = (id, name, affected, projectNames) => {
		confirm({
			title: `Remove ${name}`,
			label: "Remove sharing",
			danger: true,
			body: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				import_jsx_runtime.jsx("p", { children: "Sharing stops on this receiver. The sender is notified on contact." }),
				projectNames.length ? import_jsx_runtime.jsx(NameList, {
					title: "Affected project grants",
					names: projectNames
				}) : null,
				affected.length ? import_jsx_runtime.jsx(NameList, {
					title: "Plan summaries that will be cleared",
					names: affected
				}) : null,
				import_jsx_runtime.jsxs("p", { children: [
					"Paired browsers retain access. Remove them separately in ",
					import_jsx_runtime.jsx("a", {
						className: "text-mint underline",
						href: "#receiver-viewers",
						onClick: (event) => {
							event.preventDefault();
							viewViewers();
						},
						children: "Paired viewers"
					}),
					"."
				] })
			] }),
			work: async () => {
				await request({
					action: "revoke",
					id,
					revision: data.revision
				});
				return "Sharing removed on this receiver. Notification is sent on contact.";
			}
		});
	};
	const summaryNames = (ids) => data.projects.filter((project) => project.source && ids.includes(project.source.grant)).map((project) => project.label);
	const active = peer.grants.filter((grant) => grant.state !== "revoked");
	return import_jsx_runtime.jsxs("article", {
		className: "grid gap-3 rounded-xl border border-edge bg-bg p-4 wrap-anywhere",
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-start justify-between gap-3",
			children: [import_jsx_runtime.jsxs("div", { children: [
				import_jsx_runtime.jsx("h4", {
					className: "font-semibold",
					children: import_jsx_runtime.jsx("bdi", { children: peer.label })
				}),
				import_jsx_runtime.jsx("code", {
					className: "text-xs text-sub",
					children: peer.id
				}),
				import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: peer.notify ? "Removed here · notification pending" : senderHealth[peer.health]
				}),
				peer.lastContact !== null ? import_jsx_runtime.jsxs("p", {
					className: "text-sub",
					children: ["Last authenticated contact ", time(peer.lastContact)]
				}) : null
			] }), !peer.revoked ? import_jsx_runtime.jsx(Button, {
				tone: "danger",
				disabled: busy,
				onClick: () => {
					revoke(peer.id, peer.label, summaryNames(active.map((grant) => grant.id)), active.map((grant) => grant.project ?? "Pending project " + grant.fingerprint.slice(0, 8)));
				},
				children: "Remove sender"
			}) : null]
		}), peer.grants.map((grant) => {
			const matching = data.projects.find((project) => project.fingerprint === grant.fingerprint && project.senders.includes(peer.id));
			const pending = grant.state === "approve-here" || grant.state === "renew-approval";
			return import_jsx_runtime.jsxs("div", {
				className: "grid gap-2 border-t border-edge pt-3",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "font-semibold",
						children: import_jsx_runtime.jsx("bdi", { children: grant.project ?? matching?.label ?? "Pending project" })
					}),
					import_jsx_runtime.jsxs("p", {
						className: "text-sub",
						children: [grant.notify ? "Removed here · notification pending" : pending ? "Receiver approval required" : grants[grant.state], grant.state === "approved" ? ` · ${activity[grant.activity]}` : ""]
					}),
					import_jsx_runtime.jsxs("p", {
						className: "text-xs text-sub",
						children: ["Origin fingerprint ", import_jsx_runtime.jsx("code", { children: grant.fingerprint })]
					}),
					grant.state === "approved" ? import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: grant.summaryConsent ? "Sender consented to plan summaries" : "Sender has not granted current plan summary consent"
					}) : null,
					pending && !matching ? import_jsx_runtime.jsx("p", {
						className: "text-amber",
						children: "Add a receiver project with this fingerprint and include this sender."
					}) : null,
					grant.state !== "revoked" && !peer.revoked ? import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap gap-2",
						children: [pending && matching ? import_jsx_runtime.jsx(Button, {
							disabled: busy,
							onClick: () => {
								confirm({
									title: `Approve ${matching.label}`,
									label: "Approve activity",
									body: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
										import_jsx_runtime.jsxs("p", { children: ["Sender ", import_jsx_runtime.jsx("bdi", { children: peer.label })] }),
										import_jsx_runtime.jsx("code", {
											className: "wrap-anywhere",
											children: peer.id
										}),
										import_jsx_runtime.jsxs("p", { children: ["Project ", import_jsx_runtime.jsx("bdi", { children: matching.label })] }),
										import_jsx_runtime.jsx("code", {
											className: "wrap-anywhere",
											children: grant.fingerprint
										}),
										import_jsx_runtime.jsx("p", { children: machineConsent })
									] }),
									work: async () => {
										await request({
											action: "approve",
											grant: grant.id,
											project: matching.id,
											fingerprint: grant.fingerprint,
											consentVersion: 1,
											revision: data.revision
										});
										return "Project activity approved.";
									}
								});
							},
							children: "Review project approval"
						}) : null, import_jsx_runtime.jsx(Button, {
							tone: "danger",
							disabled: busy,
							onClick: () => {
								revoke(grant.id, grant.project ?? "pending grant", summaryNames([grant.id]), []);
							},
							children: "Revoke project grant"
						})]
					}) : null
				]
			}, grant.id);
		})]
	});
}
function NameList({ title, names }) {
	return import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("p", {
		className: "font-semibold",
		children: title
	}), import_jsx_runtime.jsx("ul", {
		className: "list-disc pl-5",
		children: names.map((name, index) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx("bdi", { children: name }) }, name + String(index)))
	})] });
}
function ProjectCard({ project, data, busy, confirm, request }) {
	const { revision, peers } = data;
	const eligible = peers.flatMap((peer) => peer.grants.filter((grant) => project.eligible.includes(grant.id)).map((grant) => ({
		grant: grant.id,
		from: peer
	})));
	const [choose, setChoose] = import_react.useState("");
	const selected = eligible.find((option) => option.grant === choose);
	const previous = project.source?.generation ?? null;
	const from = project.summary.source;
	const title = `Plan summaries for ${project.label}`;
	return import_jsx_runtime.jsxs("article", {
		className: "grid gap-3 rounded-xl border border-edge bg-bg p-4 wrap-anywhere",
		children: [
			import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("h4", {
				className: "font-semibold",
				children: import_jsx_runtime.jsx("bdi", { children: project.label })
			}), import_jsx_runtime.jsxs("p", {
				className: "text-xs text-sub",
				children: ["Origin fingerprint ", import_jsx_runtime.jsx("code", { children: project.fingerprint })]
			})] }),
			import_jsx_runtime.jsxs("div", {
				className: "grid gap-2 border-y border-edge py-3",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "font-semibold",
						children: "Plan summary"
					}),
					import_jsx_runtime.jsxs("p", {
						className: "text-sub",
						children: [
							summaryState[project.summary.coverage],
							from ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: from })] }) : null,
							project.summary.lastRead !== null ? ` · last successful read ${time(project.summary.lastRead)}` : ""
						]
					}),
					eligible.length === 0 ? import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: "No approved sender with current summary consent. Activity can continue without a plan source."
					}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("label", {
						className: "grid max-w-xs gap-1",
						children: [
							"Plan source for ",
							project.label,
							import_jsx_runtime.jsxs("select", {
								className: field,
								value: selected ? choose : "",
								onChange: (event) => {
									setChoose(event.currentTarget.value);
								},
								children: [import_jsx_runtime.jsx("option", {
									value: "",
									children: "Choose a sender"
								}), eligible.map((option) => import_jsx_runtime.jsxs("option", {
									value: option.grant,
									children: [
										option.from.label,
										" · ",
										option.from.id.slice(0, 8)
									]
								}, option.grant))]
							})
						]
					}), import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
						disabled: busy || !selected || project.source?.grant === selected.grant && project.summary.coverage !== "consent-required",
						onClick: () => {
							if (!selected) return;
							confirm({
								title,
								label: "Confirm plan source",
								body: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
									import_jsx_runtime.jsxs("p", { children: [
										"Source ",
										import_jsx_runtime.jsx("bdi", { children: selected.from.label }),
										" · project ",
										import_jsx_runtime.jsx("bdi", { children: project.label })
									] }),
									import_jsx_runtime.jsx("code", {
										className: "wrap-anywhere",
										children: selected.from.id
									}),
									import_jsx_runtime.jsx("p", { children: summaryDisclosure }),
									previous ? import_jsx_runtime.jsx("p", { children: "The previous summary is cleared immediately." }) : null
								] }),
								work: async () => {
									await request({
										action: "summary-select",
										project: project.id,
										grant: selected.grant,
										previous,
										consentVersion: 1,
										revision
									});
									setChoose("");
									return "Plan source saved. Waiting for a fresh summary.";
								}
							});
						},
						children: "Review plan source"
					}) })] }),
					previous ? import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
						tone: "danger",
						disabled: busy,
						onClick: () => {
							confirm({
								title,
								label: "Turn off summaries",
								danger: true,
								body: import_jsx_runtime.jsx("p", { children: "Clear this project’s summary and source. Activity sharing continues." }),
								work: async () => {
									await request({
										action: "summary-revoke",
										project: project.id,
										previous,
										revision
									});
									return "Plan summaries turned off.";
								}
							});
						},
						children: "Turn off plan summaries"
					}) }) : null
				]
			}),
			import_jsx_runtime.jsxs("details", { children: [import_jsx_runtime.jsx("summary", {
				className: "cursor-pointer font-semibold",
				children: "Expected senders"
			}), import_jsx_runtime.jsx(ProjectForm, {
				project,
				revision,
				request,
				confirm,
				busy,
				peers
			})] }),
			import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
				tone: "danger",
				disabled: busy,
				onClick: () => {
					confirm({
						title: `Remove ${project.label}`,
						label: "Remove project",
						danger: true,
						body: import_jsx_runtime.jsxs("p", { children: [
							"This removes the project and its grants from the receiver. ",
							previous ? "The selected plan source and its summary will be cleared. " : "",
							"Senders are notified on contact. Adding it again requires fresh grants."
						] }),
						work: async () => {
							await request({
								action: "project-remove",
								id: project.id,
								revision
							});
							return "Receiver project removed.";
						}
					});
				},
				children: "Remove receiver project"
			}) })
		]
	});
}
function ProjectForm({ project, peers, revision, confirm, request, busy }) {
	const [label, setLabel] = import_react.useState("");
	const [fingerprint, setFingerprint] = import_react.useState("");
	const [draft, setDraft] = import_react.useState(null);
	const expected = project?.senders ?? [];
	const senders = draft?.selected ?? expected;
	const active = peers.filter((peer) => !peer.revoked);
	const selected = active.filter((peer) => senders.includes(peer.id));
	const chosen = selected.map((peer) => peer.id);
	const unavailable = [...new Set([...expected, ...senders])].filter((id) => !active.some((peer) => peer.id === id));
	const conflict = draft !== null && !sameSenders(draft.original, expected);
	const canSave = !conflict && chosen.length > 0 && (project ? !sameSenders(chosen, expected) : machineLabel.safeParse(label).success && hashSchema.safeParse(fingerprint).success);
	const title = project ? `Update expected senders for ${project.label}` : "Add receiver project";
	return import_jsx_runtime.jsxs("form", {
		className: "mt-3 grid max-w-lg gap-3",
		onSubmit: (event) => {
			event.preventDefault();
			if (!canSave || busy) return;
			const removedSource = project?.source && peers.find((peer) => peer.grants.some((grant) => grant.id === project.source?.grant));
			confirm({
				title,
				label: "Save project",
				body: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(NameList, {
					title: "Expected senders",
					names: selected.map((peer) => peer.label)
				}), project ? import_jsx_runtime.jsxs("p", { children: ["Removing a sender from this project revokes its project grants. ", removedSource && !chosen.includes(removedSource.id) ? "Its plan summary will be cleared." : ""] }) : import_jsx_runtime.jsxs("p", { children: [
					import_jsx_runtime.jsx("bdi", { children: label }),
					" · origin fingerprint ",
					import_jsx_runtime.jsx("code", { children: fingerprint })
				] })] }),
				work: async () => {
					await request(project ? {
						action: "project-expect",
						id: project.id,
						senders: chosen,
						revision
					} : {
						action: "project-add",
						label,
						fingerprint,
						senders: chosen,
						revision
					});
					setDraft(null);
					setLabel("");
					setFingerprint("");
					return "Receiver project saved.";
				}
			});
		},
		children: [
			!project ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("label", {
				className: "grid gap-1",
				children: ["Project name", import_jsx_runtime.jsx("input", {
					className: field,
					maxLength: 64,
					value: label,
					onChange: (event) => {
						setLabel(event.currentTarget.value);
					}
				})]
			}), import_jsx_runtime.jsxs("label", {
				className: "grid gap-1",
				children: ["Origin fingerprint", import_jsx_runtime.jsx("input", {
					className: field,
					maxLength: 64,
					value: fingerprint,
					onChange: (event) => {
						setFingerprint(event.currentTarget.value.trim());
					}
				})]
			})] }) : null,
			import_jsx_runtime.jsxs("fieldset", {
				className: "grid gap-2",
				children: [
					import_jsx_runtime.jsx("legend", {
						className: "font-semibold",
						children: "Choose expected senders"
					}),
					active.length ? active.map((peer) => import_jsx_runtime.jsxs("label", {
						className: "flex items-center gap-2",
						children: [
							import_jsx_runtime.jsx("input", {
								type: "checkbox",
								checked: senders.includes(peer.id),
								onChange: (event) => {
									const selected = event.currentTarget.checked ? [...senders, peer.id] : senders.filter((id) => id !== peer.id);
									setDraft({
										original: draft?.original ?? expected,
										selected
									});
								}
							}),
							" ",
							import_jsx_runtime.jsx("bdi", { children: peer.label }),
							import_jsx_runtime.jsx("span", {
								className: "text-sub",
								children: peer.id.slice(0, 8)
							})
						]
					}, peer.id)) : import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: "No active senders."
					}),
					unavailable.length ? import_jsx_runtime.jsxs("div", {
						className: "text-sub",
						children: [import_jsx_runtime.jsx(NameList, {
							title: "Unavailable senders",
							names: unavailable.map((id) => {
								const peer = peers.find((one) => one.id === id);
								return peer ? `${peer.label} · removed` : `${id} · missing`;
							})
						}), import_jsx_runtime.jsx("p", { children: "Saving the active selection drops these senders from this project." })]
					}) : null
				]
			}),
			conflict ? import_jsx_runtime.jsxs("div", {
				className: "grid justify-items-start gap-2",
				children: [import_jsx_runtime.jsx("p", {
					role: "alert",
					className: "text-amber",
					children: "Expected senders changed. Review the current selection before saving."
				}), import_jsx_runtime.jsx(Button, {
					onClick: () => {
						setDraft(null);
					},
					children: "Use current expected senders"
				})]
			}) : null,
			import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
				type: "submit",
				disabled: !canSave || busy,
				children: title
			}) })
		]
	});
}
function sameSenders(left, right) {
	return left.length === right.length && left.every((id) => right.includes(id));
}
// client/receiver-admin/viewers.tsx
function Viewers({ data, busy, shown, request, confirm, onOutcome }) {
	return import_jsx_runtime.jsxs("section", {
		className: "grid max-w-[51.25rem] gap-3 border-t border-edge pt-4",
		"aria-labelledby": "receiver-viewers",
		children: [
			import_jsx_runtime.jsx("h2", {
				id: "receiver-viewers",
				tabIndex: -1,
				className: "text-xl font-semibold",
				children: "Paired viewers"
			}),
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Viewers can see the combined activity and available plan summaries. Pair each browser on the private viewer address."
			}),
			data.address ? import_jsx_runtime.jsx("p", {
				className: "wrap-anywhere text-mint",
				children: data.address
			}) : import_jsx_runtime.jsx("p", {
				className: "text-amber",
				children: "Private viewer access is unavailable."
			}),
			shown ? import_jsx_runtime.jsx(ViewerCode, {
				data,
				busy,
				request,
				onOutcome
			}) : null,
			data.viewers.length ? import_jsx_runtime.jsx("ul", {
				"aria-label": "Paired browsers",
				className: "grid gap-3",
				children: data.viewers.map((viewer) => import_jsx_runtime.jsxs("li", {
					className: "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge p-3",
					children: [import_jsx_runtime.jsxs("div", {
						className: "min-w-0 wrap-anywhere",
						children: [import_jsx_runtime.jsx("p", {
							className: "font-semibold",
							children: import_jsx_runtime.jsx("bdi", { children: viewer.name })
						}), import_jsx_runtime.jsx("p", {
							className: "text-sub",
							children: viewer.seenAt ? "Last seen " + new Date(viewer.seenAt).toLocaleString() : "No recorded contact"
						})]
					}), import_jsx_runtime.jsx(Button, {
						tone: "danger",
						disabled: busy,
						onClick: () => {
							confirm({
								title: `Remove viewer ${viewer.name}`,
								label: "Remove viewer",
								danger: true,
								body: import_jsx_runtime.jsx("p", { children: "This browser loses access immediately and needs a fresh viewer code. Sender grants and plan sources stay active." }),
								work: async () => {
									await request({
										action: "viewer-revoke",
										id: viewer.id
									});
									return "Viewer removed.";
								}
							});
						},
						children: "Remove viewer"
					})]
				}, viewer.id))
			}) : import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "No browsers are paired."
			})
		]
	});
}
function ViewerCode({ data, busy, request, onOutcome }) {
	const [issued, setIssued] = import_react.useState(null);
	const visible = issued?.revision === data.revision;
	import_react.useEffect(() => {
		if (!issued) return;
		const timer = window.setTimeout(() => {
			setIssued(null);
		}, Math.max(0, issued.expiresAt - Date.now()));
		return () => {
			window.clearTimeout(timer);
		};
	}, [issued]);
	return import_jsx_runtime.jsxs("div", {
		className: "grid justify-items-start gap-2",
		children: [
			visible ? import_jsx_runtime.jsx("output", {
				"aria-label": "One-time viewer code",
				className: "select-all font-mono text-xl text-mint",
				children: issued.code
			}) : null,
			data.expiresAt ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: visible ? "This code works once within two minutes." : "A viewer code is active."
			}) : null,
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap gap-2",
				children: [import_jsx_runtime.jsx(Button, {
					disabled: busy || !data.address && data.expiresAt === null,
					onClick: () => {
						const action = data.expiresAt === null ? "viewer-code" : "viewer-cancel";
						setIssued(null);
						request({
							action,
							revision: data.revision
						}).then((result) => {
							if (result.code && result.revision !== void 0 && result.expiresAt !== void 0) setIssued({
								code: result.code,
								revision: result.revision,
								expiresAt: result.expiresAt
							});
							onOutcome({
								kind: "success",
								text: action === "viewer-code" ? "Viewer code issued." : "Viewer code cancelled."
							});
						}).catch(() => {
							onOutcome({
								kind: "error",
								text: "The receiver did not confirm the code change. Review its current status."
							});
						});
					},
					children: data.expiresAt === null ? "Generate viewer code" : "Cancel viewer code"
				}), visible ? import_jsx_runtime.jsx(Button, {
					onClick: () => {
						setIssued(null);
					},
					children: "Hide viewer code"
				}) : null]
			})
		]
	});
}
// client/receiver-admin/index.tsx
function ReceiverAdmin() {
	const [active, setActive] = import_react.useState(null);
	const [status, setStatus] = import_react.useState("");
	const [opening, setOpening] = import_react.useState(false);
	const attempt = import_react.useRef(null);
	const input = import_react.useRef(null);
	const heading = import_react.useRef(null);
	import_react.useEffect(() => {
		const leave = () => {
			const current = attempt.current;
			attempt.current = null;
			current?.abort();
			import_react_dom.flushSync(() => {
				setActive(null);
				setOpening(false);
				setStatus("The admin session ended. Issue a fresh ticket to sign in.");
			});
			if (input.current) input.current.value = "";
		};
		window.addEventListener("pagehide", leave);
		return () => {
			window.removeEventListener("pagehide", leave);
		};
	}, []);
	async function signIn(ticket) {
		if (attempt.current) return;
		if (!randomTextSchema.safeParse(ticket).success) {
			setStatus("Enter the ticket from the private receiver terminal.");
			input.current?.focus();
			return;
		}
		const leave = new AbortController();
		attempt.current = leave;
		setOpening(true);
		setStatus("");
		try {
			const { connection, lost } = await enterReceiverAdmin(ticket, leave);
			if (attempt.current !== leave) return;
			setActive(connection);
			window.requestAnimationFrame(() => {
				heading.current?.focus();
			});
			lost.then(() => {
				if (attempt.current !== leave) return;
				attempt.current = null;
				setActive(null);
				setStatus("The admin session ended. Check the SSH forward and issue a fresh ticket.");
				window.requestAnimationFrame(() => {
					input.current?.focus();
				});
			});
		} catch (error) {
			if (attempt.current !== leave) return;
			attempt.current = null;
			setStatus(error instanceof ConnectionProblem && error.reason === "refused" ? error.message : "The receiver could not be verified. Check the SSH forward, then issue a fresh ticket.");
			window.requestAnimationFrame(() => {
				input.current?.focus();
			});
		} finally {
			setOpening(false);
		}
	}
	async function signOut(connection) {
		const current = attempt.current;
		attempt.current = null;
		setActive(null);
		setStatus("Signed out of receiver administration.");
		window.requestAnimationFrame(() => {
			input.current?.focus();
		});
		try {
			await connection.signOut();
		} catch {} finally {
			current?.abort();
		}
	}
	return import_jsx_runtime.jsxs("main", {
		className: "grid gap-5 px-3.5 py-3 text-ink",
		children: [import_jsx_runtime.jsxs("header", {
			className: "flex flex-wrap items-center justify-between gap-3",
			children: [import_jsx_runtime.jsx("h1", {
				ref: heading,
				tabIndex: -1,
				className: "text-2xl font-semibold",
				children: active ? "Settings" : "Private receiver administration"
			}), active ? import_jsx_runtime.jsx(Button, {
				onClick: () => {
					signOut(active);
				},
				children: "Sign out"
			}) : null]
		}), active ? import_jsx_runtime.jsx(AdminSettings, { connection: active }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsxs("p", {
				className: "max-w-prose text-sub",
				children: [
					"Use a fresh private browser window only after verifying the SSH host key and the exclusive loopback bind. Run ",
					import_jsx_runtime.jsx("code", { children: "upshot dashboard receiver admin-ticket" }),
					" in the receiver’s private terminal and enter the ticket within 30 seconds."
				]
			}),
			import_jsx_runtime.jsxs("form", {
				className: "grid max-w-sm justify-items-start gap-3",
				onSubmit: (event) => {
					event.preventDefault();
					const ticket = input.current?.value.trim() ?? "";
					if (input.current) input.current.value = "";
					signIn(ticket);
				},
				children: [import_jsx_runtime.jsxs("label", {
					className: "grid w-full gap-1",
					children: ["Receiver admin ticket", import_jsx_runtime.jsx("input", {
						ref: input,
						type: "password",
						autoComplete: "off",
						autoCapitalize: "none",
						spellCheck: false,
						maxLength: 43,
						disabled: opening,
						className: field
					})]
				}), import_jsx_runtime.jsx(Button, {
					type: "submit",
					tone: "primary",
					pending: opening,
					children: "Sign in"
				})]
			}),
			import_jsx_runtime.jsx("p", {
				role: "status",
				className: "min-h-5 text-amber",
				children: status
			})
		] })]
	});
}
function AdminSettings({ connection }) {
	const [search, setSearch] = useSearchParams();
	const open = search.get("section") === "devices" ? "devices" : "machines";
	const [data, setData] = import_react.useState(null);
	const [outcome, setOutcome] = import_react.useState(null);
	const [refreshProblem, setRefreshProblem] = import_react.useState("");
	const [busy, setBusy] = import_react.useState(false);
	const [question, setQuestion] = import_react.useState(null);
	const [shown, setShown] = import_react.useState(!document.hidden);
	const writing = import_react.useRef(false);
	const sequence = import_react.useRef(0);
	const result = import_react.useRef(null);
	const pendingFocus = import_react.useRef(null);
	import_react.useLayoutEffect(() => {
		const target = pendingFocus.current === "result" ? result.current : pendingFocus.current === "viewers" && open === "devices" ? document.getElementById("receiver-viewers") : null;
		if (target === null) return;
		pendingFocus.current = null;
		target.focus();
	});
	const load = import_react.useCallback(async () => {
		const current = ++sequence.current;
		try {
			const [machines, viewers, snapshots] = await Promise.all([
				connection.ask("GET", receiverMachinesPath, receiverMachines),
				connection.ask("GET", receiverViewersPath, receiverViewers),
				connection.ask("GET", receiverConsentPath, snapshotOwnerSettings)
			]);
			if (sequence.current === current) {
				setData({
					machines,
					viewers,
					snapshots
				});
				setRefreshProblem("");
			}
		} catch (error) {
			if (sequence.current === current) setRefreshProblem(error instanceof ConnectionProblem && error.reason === "refused" ? error.message : "The receiver settings could not be refreshed.");
		}
	}, [connection]);
	import_react.useEffect(() => {
		const refresh = () => {
			if (!writing.current && !document.hidden) load();
		};
		refresh();
		const timer = window.setInterval(refresh, 5e3);
		const visibility = () => {
			import_react_dom.flushSync(() => {
				setShown(!document.hidden);
			});
		};
		document.addEventListener("visibilitychange", visibility);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", visibility);
			sequence.current += 1;
		};
	}, [load]);
	const change = async (send) => {
		if (writing.current) throw new ConnectionProblem("refused", "busy", "Wait for the current change to finish.");
		if (refreshProblem) throw new ConnectionProblem("refused", "settings-unavailable", "Wait for the receiver settings to refresh.");
		writing.current = true;
		sequence.current += 1;
		setBusy(true);
		try {
			return await send();
		} finally {
			try {
				await load();
			} finally {
				setBusy(false);
				writing.current = false;
			}
		}
	};
	const machine = (body) => change(() => connection.ask("POST", receiverMachinesPath, receiverMachineResult, body));
	const viewer = (body) => change(() => connection.ask("POST", receiverViewersPath, receiverViewerResult, body));
	const confirm = (choice) => {
		setOutcome(null);
		setQuestion(choice);
	};
	const apply = async (choice) => {
		setQuestion(null);
		let next;
		try {
			next = {
				kind: "success",
				text: await choice.work()
			};
		} catch (error) {
			next = {
				kind: "error",
				text: messageOf(error)
			};
		}
		pendingFocus.current = "result";
		setOutcome(next);
	};
	const blocked = busy || Boolean(refreshProblem);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("div", {
			ref: result,
			tabIndex: -1,
			className: "text-sm",
			children: [
				import_jsx_runtime.jsx("p", {
					role: "status",
					className: "text-mint",
					children: outcome?.kind === "success" ? outcome.text : !data && !refreshProblem ? "Loading receiver settings…" : ""
				}),
				outcome?.kind === "error" ? import_jsx_runtime.jsx("p", {
					role: "alert",
					className: "text-amber",
					children: outcome.text
				}) : null,
				refreshProblem ? import_jsx_runtime.jsxs("p", {
					role: "alert",
					className: "text-amber",
					children: [refreshProblem, " Editing resumes after settings refresh."]
				}) : null
			]
		}),
		import_jsx_runtime.jsx(SettingsLayout, {
			open,
			address: (section) => `?section=${section}`,
			sections: [{
				id: "devices",
				name: "Devices",
				lead: "Pair viewers and manage their access to shared snapshots.",
				content: data && import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Viewers, {
					data: data.viewers,
					request: viewer,
					busy: blocked,
					confirm,
					shown: shown && open === "devices",
					onOutcome: setOutcome
				}), import_jsx_runtime.jsx(SnapshotOwner, {
					data: data.snapshots,
					disabled: blocked || !shown || open !== "devices",
					write: async (body) => {
						await change(() => connection.ask("POST", "/api/receiver-admin/machines/snapshots", strictObject({}), body));
					}
				})] })
			}, {
				id: "machines",
				name: "Machines",
				lead: "Retriever module · Verified host owner",
				content: data && import_jsx_runtime.jsx(Machines, {
					data: data.machines,
					request: machine,
					busy: blocked,
					confirm,
					shown: shown && open === "machines",
					viewViewers: () => {
						setQuestion(null);
						pendingFocus.current = "viewers";
						setSearch({ section: "devices" });
					}
				})
			}]
		}),
		question ? import_jsx_runtime.jsx(Dialog, {
			title: question.title,
			onClose: () => {
				setQuestion(null);
			},
			footer: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
				onClick: () => {
					setQuestion(null);
				},
				children: "Cancel"
			}), import_jsx_runtime.jsx(Button, {
				tone: question.danger ? "danger" : "primary",
				disabled: blocked,
				onClick: () => {
					apply(question);
				},
				children: question.label
			})] }),
			children: question.body
		}) : null
	] });
}
function messageOf(error) {
	return error instanceof ConnectionProblem && error.reason === "refused" ? error.message : "The receiver did not confirm the result. Check the saved settings before retrying.";
}
// client/running/tasks.ts
function runningSubagents(listed, projects, stale) {
	const current = listed.map(({ id }) => {
		const report = projects.find((one) => one.id === id)?.subagents;
		return stale.has(id) || report?.expiresAt == null ? void 0 : report;
	});
	const verified = current.reduce((sum, report) => sum + (report?.coverage === "unknown" ? 0 : report?.verified ?? 0), 0);
	return {
		coverage: current.length > 0 && current.every((report) => report?.coverage === "complete") ? "complete" : verified > 0 ? "partial" : "unknown",
		verified
	};
}
function runningWork({ listed, projects, inbox, projectId }) {
	const isWanted = ({ id }) => projectId === null || id === projectId;
	const available = projects.filter((project) => project.state === "available").filter(isWanted);
	const waits = inbox === null ? new Map() : waitsOf(inbox, projects);
	const all = projects.filter(isWanted).map((project) => workOf(project, waits));
	const work = all.flatMap((one) => one.work);
	const active = work.filter(({ wait }) => wait === null).sort((a, b) => timeOf(a.task?.startedAt) - timeOf(b.task?.startedAt));
	return {
		quiet: active.filter(({ task }) => task?.quietSince != null).sort((a, b) => timeOf(a.task?.quietSince) - timeOf(b.task?.quietSince)),
		running: active.filter(({ task }) => task?.quietSince == null),
		waiting: work.filter(({ wait }) => wait !== null).sort((a, b) => orderOf(a.wait) - orderOf(b.wait) || timeOf(a.wait?.question.askedAt) - timeOf(b.wait?.question.askedAt)),
		unconfirmed: all.reduce((sum, one) => sum + one.unconfirmed, 0),
		gaps: listed.filter(isWanted).flatMap(({ id, name }) => {
			const project = available.find((one) => one.id === id);
			const sources = project?.sources ?? null;
			return project?.activeCount.coverage === "complete" && sources?.assignments === "available" && sources.assignmentsReadFailed !== true ? [] : [{
				id,
				name,
				sources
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
	return new Map(waits.sort((a, b) => orderOf(b) - orderOf(a) || timeOf(b.question.askedAt) - timeOf(a.question.askedAt)).flatMap((wait) => wait.question.sliceRef === null ? [] : [[placeOf(wait.question.projectId, wait.question.sliceRef), wait]]));
}
function workOf(project, waits) {
	const { id, name } = project;
	const tasks = project.tasks ?? [];
	const { slices, plans } = project.state === "available" ? project : {
		slices: [],
		plans: []
	};
	const running = tasks.filter(isRunning);
	const describe = (key, task, sliceRef, runs) => {
		const slice = slices.find(({ ref }) => ref === sliceRef) ?? null;
		const isShared = sliceRef !== null && running.filter((one) => one.sliceRef === sliceRef).length > 1;
		return {
			key: `${id} ${key}`,
			project: {
				id,
				name
			},
			task,
			isRunning: runs,
			slice,
			title: (isShared ? task?.title : slice?.title) ?? task?.title ?? "",
			planTitle: plans.find((plan) => plan.name === (slice?.plan ?? task?.planKey))?.title ?? null,
			wait: slice === null || runs && task?.machine !== void 0 ? null : waits.get(placeOf(id, slice.ref)) ?? null
		};
	};
	const busy = new Set(running.filter((task) => task.machine === void 0).map(({ sliceRef }) => sliceRef));
	const paused = slices.filter(({ ref, state }) => !busy.has(ref) && state !== "merged" && waits.has(placeOf(id, ref)));
	return {
		work: [...running.map((task) => describe(`task ${task.id}`, task, task.sliceRef, true)), ...paused.map(({ ref }) => describe(`slice ${ref}`, lastTask(tasks, ref), ref, false))],
		unconfirmed: tasks.filter((task) => task.state === "started" && task.active && !isRunning(task) && !paused.some(({ ref }) => ref === task.sliceRef)).length
	};
}
function lastTask(tasks, sliceRef) {
	return tasks.filter((task) => task.sliceRef === sliceRef).sort((a, b) => timeOf(b.startedAt) - timeOf(a.startedAt))[0] ?? null;
}
function placeOf(projectId, sliceRef) {
	return `${projectId} ${sliceRef}`;
}
function timeOf(time) {
	return time == null ? 0 : Date.parse(time);
}
function providerOfWork({ task, wait }) {
	return task === null ? wait?.question.provider ?? "other" : providerOf(task);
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
function useAddress({ project, slice, wait }, global = false) {
	const linkTo = useProjectLink();
	const isPhone = useIsPhone();
	const place = {
		project: project.id,
		...global && { area: null }
	};
	if (wait?.on === "you") return linkTo("/question", {
		...place,
		question: wait.question.id
	});
	if (slice === null) return null;
	return isPhone ? linkTo("/slice", {
		...place,
		slice: slice.ref
	}) : linkTo("/timeline", {
		...place,
		plan: slice.plan,
		slice: slice.ref
	});
}
function Row({ work, className, children, global = false }) {
	const address = useAddress(work, global);
	return address === null ? import_jsx_runtime.jsx("div", {
		className,
		children
	}) : import_jsx_runtime.jsx(Link, {
		className: `${className} -outline-offset-2 hover:bg-hover`,
		to: address,
		children
	});
}
function usePlace({ project, planTitle, slice, task }) {
	const area = useRowArea(slice?.plan ?? task?.planKey ?? null, slice?.ref ?? task?.sliceRef ?? null, task?.project, project.id);
	const label = slice === null ? planTitle ?? task?.sliceRef ?? task?.planKey : `${planTitle ?? slice.plan} #${slice.id}`;
	return [
		project.name,
		area,
		label
	].filter(Boolean).join(" · ");
}
function QuietCard({ work }) {
	const { ago, lasting, clock } = useTimes();
	const { task, title } = work;
	const place = usePlace(work);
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
					import_jsx_runtime.jsx(ProviderMark, { provider: providerOfWork(work) }),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							place,
							" · ",
							task.role,
							machineOf(task)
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
	const place = usePlace(work);
	const child = useVerifiedChild(task);
	const ref = work.slice?.ref ?? task?.sliceRef;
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
								import_jsx_runtime.jsx(ProviderMark, { provider: providerOfWork(work) }),
								" ",
								place,
								role === null ? null : ` · ${role}`,
								machineOf(task)
							]
						}),
						child || ref ? import_jsx_runtime.jsxs("span", {
							className: "flex flex-wrap items-center gap-1.5 text-compact text-sub",
							children: [child ? import_jsx_runtime.jsx("span", { children: "Verified subagent" }) : null, ref ? import_jsx_runtime.jsx(CheckStatus, {
								project: work.project.id,
								slice: ref
							}) : null]
						}) : null,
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
	const child = useVerifiedChild(task);
	const ref = work.slice?.ref ?? task?.sliceRef;
	const since = wait?.question.askedAt ?? task?.quietSince ?? task?.startedAt ?? null;
	const state = wait !== null ? "waits" : task?.quietSince != null ? "quiet" : null;
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Row, {
		global: true,
		className: "flex min-h-7.5 items-center gap-2 rounded-lg border border-edge bg-panel px-2 py-1",
		work,
		children: [
			import_jsx_runtime.jsx(ProviderMark, { provider: providerOfWork(work) }),
			import_jsx_runtime.jsxs("span", {
				className: "min-w-0 flex-1 truncate text-ink",
				title,
				children: [
					import_jsx_runtime.jsxs("span", {
						className: "sr-only",
						children: [project.name, ": "]
					}),
					title,
					machineOf(task)
				]
			}),
			child && import_jsx_runtime.jsx("span", {
				className: "text-2xs text-sub",
				children: "Subagent"
			}),
			ref && import_jsx_runtime.jsx(CheckStatus, {
				project: project.id,
				slice: ref
			}),
			import_jsx_runtime.jsxs("span", {
				className: `flex-none font-mono text-2xs font-medium ${state === null ? "text-sub" : "text-amber"}`,
				children: [state === null ? null : `${state} `, since === null ? "–" : lasting(since)]
			})
		]
	}) });
}
function machineOf(task) {
	const label = task === null ? null : taskMachineLabel(task);
	return label === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("bdi", { children: label })] });
}
// client/running/summary.tsx
var key = (projectId, ref) => projectId + "/" + ref;
function placeSummaryRows(summaries, work, waits) {
	const places = new Map();
	for (const { project: { id }, plans } of summaries) for (const plan of plans) {
		places.set(key(id, plan.key), []);
		for (const slice of plan.slices) places.set(key(id, plan.key + "/" + slice.id), []);
	}
	const attachedWork = new Set();
	const attachedWaits = new Set();
	for (const one of work) {
		const ref = one.task?.sliceRef ?? one.task?.planKey?.slice(0, -3);
		const rows = ref === void 0 ? void 0 : places.get(key(one.project.id, ref));
		if (!rows) continue;
		rows.push({
			kind: "work",
			work: one
		});
		attachedWork.add(one.key);
	}
	for (const wait of waits) {
		const rows = places.get(key(wait.projectId, wait.sliceRef));
		if (!rows) continue;
		rows.push({
			kind: "wait",
			wait
		});
		attachedWaits.add(wait);
	}
	return {
		summaries,
		places,
		attachedWork,
		attachedWaits
	};
}
function SummaryPlans({ summaries, places }) {
	const now = useNow();
	return summaries.map(({ project: { id, name }, plans, detail, label, source, readAt, status, detailNotice }) => import_jsx_runtime.jsxs("section", {
		className: "mt-5",
		children: [
			import_jsx_runtime.jsxs("h2", {
				className: "label",
				children: [name, " plans"]
			}),
			import_jsx_runtime.jsxs("p", {
				className: "mt-1 text-compact text-sub",
				children: [
					label,
					source === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Source ", import_jsx_runtime.jsx("bdi", { children: source })] }),
					readAt === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · Last read at ", clockTime(readAt, now)] })
				]
			}),
			PAGE.isReceiver && detailNotice && import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				role: "status",
				children: detailNotice
			}),
			status === "available" && plans.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "mt-2 text-sm",
				children: "No plans"
			}) : null,
			plans.length === 0 ? null : import_jsx_runtime.jsx("ul", {
				className: "mt-2 rounded-2xl border border-edge bg-surface",
				children: plans.map((plan) => {
					const excerpts = detail?.find((row) => row.key === plan.key);
					return import_jsx_runtime.jsxs("li", {
						className: "border-hair px-3.5 py-2.75 not-first:border-t",
						children: [
							import_jsx_runtime.jsxs("p", {
								className: "flex flex-wrap items-baseline justify-between gap-x-3 text-sm",
								children: [import_jsx_runtime.jsx("b", {
									className: "min-w-0 wrap-anywhere",
									children: excerptTitle(excerpts?.title.text, plan.key)
								}), import_jsx_runtime.jsx("span", {
									className: "text-sub",
									children: plan.state
								})]
							}),
							import_jsx_runtime.jsx(SummaryRows, { rows: places.get(key(id, plan.key)) }),
							plan.slices.length === 0 ? null : import_jsx_runtime.jsx("ul", {
								className: "mt-1 border-l border-edge pl-3",
								children: plan.slices.map((slice) => import_jsx_runtime.jsxs("li", {
									className: "py-1",
									children: [import_jsx_runtime.jsxs("p", {
										className: "flex flex-wrap items-baseline justify-between gap-x-3 text-compact",
										children: [
											import_jsx_runtime.jsxs("b", {
												className: "min-w-0 wrap-anywhere",
												children: [
													slice.id,
													" ",
													excerpts?.slices.find((one) => one.id === slice.id)?.title.text
												]
											}),
											import_jsx_runtime.jsx("span", {
												className: "text-sub",
												children: slice.state
											}),
											import_jsx_runtime.jsx(CheckStatus, {
												project: id,
												slice: plan.key + "/" + slice.id
											})
										]
									}), import_jsx_runtime.jsx(SummaryRows, { rows: places.get(key(id, plan.key + "/" + slice.id)) })]
								}, slice.id))
							})
						]
					}, plan.key);
				})
			})
		]
	}, id));
}
function SummaryRows({ rows }) {
	if (!rows?.length) return null;
	return import_jsx_runtime.jsx("ul", { children: rows.map((row) => row.kind === "wait" ? import_jsx_runtime.jsx(MachineWaitRow, { wait: row.wait }, row.wait.id) : row.work.task?.quietSince == null ? import_jsx_runtime.jsx(WorkRow, { work: row.work }, row.work.key) : import_jsx_runtime.jsx(QuietCard, { work: row.work }, row.work.key)) });
}
function MachineWaitRow({ wait }) {
	return import_jsx_runtime.jsxs("li", {
		className: "border-hair px-3.5 py-2.75 text-sm not-first:border-t",
		children: [
			import_jsx_runtime.jsx("b", { children: wait.state === "ci" ? "Waiting for CI" : wait.state === "approval" ? "Waiting for approval" : "Waiting for a dependency" }),
			import_jsx_runtime.jsxs("p", {
				className: "text-compact text-sub",
				children: [
					wait.project,
					" · ",
					wait.sliceRef,
					" · ",
					import_jsx_runtime.jsx("bdi", { children: wait.machine })
				]
			}),
			import_jsx_runtime.jsx(CheckStatus, {
				project: wait.projectId,
				slice: wait.sliceRef
			})
		]
	});
}
// client/running/subagents.ts
function useRunningSubagents(projectId) {
	const listed = useOverview()?.data.projects ?? [];
	const projects = useProjects();
	const stale = useOldProjects();
	const connected = useIsConnected();
	return runningSubagents(listed.filter(({ id }) => projectId === null || id === projectId), connected ? projects : [], new Set(stale.map(({ id }) => id)));
}
function subagentWords({ coverage, verified }) {
	if (coverage === "unknown") return "Running subagent count unknown";
	return `${coverage === "partial" ? "At least " : ""}${String(verified)} running ${verified === 1 ? "subagent" : "subagents"}`;
}
// client/running/index.tsx
function useWork(projectId, area = null) {
	const listed = useOverview()?.data.projects ?? [];
	const local = useProjects();
	const shared = useReceiverPlans();
	const projects = PAGE.isReceiver ? shared.map((row) => row.project.state === "available" ? {
		...row.project,
		...receiverPlanRows(row)
	} : row.project) : local;
	const inbox = useInbox()?.data ?? null;
	const repository = projects.find(({ id }) => id === projectId);
	return runningWork({
		listed,
		projectId,
		projects: repository?.state === "available" && area !== null ? [narrowProject(repository, area)] : projects,
		inbox: repository?.state === "available" && inbox !== null ? narrowInbox(inbox, repository, area) : inbox
	});
}
function useOld(projectId) {
	return useOldProjects().filter(({ id }) => projectId === null || id === projectId);
}
function useIsComplete({ gaps, unconfirmed }, projectId) {
	const old = useOld(projectId);
	return useOverview() !== null && old.length === 0 && gaps.length === 0 && unconfirmed === 0;
}
function useCachedTime() {
	const isConnected = useIsConnected();
	const overview = useOverview();
	const contact = useLastContact();
	const now = useNow();
	return isConnected || overview === null || contact === null ? null : clockTime(contact, now);
}
function emptyTitle(isCertain, cachedAt) {
	if (cachedAt === null) return isCertain ? "Nothing is running" : "No running task is known";
	return isCertain ? `Nothing ran at ${cachedAt}` : `No running task was known at ${cachedAt}`;
}
function RunningScreen() {
	const overview = useOverview();
	const isPhone = useIsPhone();
	const { project } = useParameters();
	const area = useProjectArea();
	const work = useWork(project, area);
	const subagents = useRunningSubagents(project);
	const isCertain = useIsComplete(work, project);
	const cachedAt = useCachedTime();
	const countOf = (id) => {
		const count = (id === null ? overview?.data : overview?.data.projects.find((one) => one.id === id))?.activeCount;
		return PAGE.isReceiver && count?.coverage !== "complete" ? 0 : count?.verified ?? 0;
	};
	const showCounts = !PAGE.isReceiver && area === null || isCertain;
	const projects = useProjects().filter(({ id }) => project === null || id === project).map((one) => one.state === "available" ? narrowProject(one, area) : one);
	const plans = useReceiverPlans().filter((row) => (project === null || row.project.id === project) && row.project.state === "available" && (row.project.summary !== void 0 || row.detail !== null || row.saved));
	const active = area === null ? void 0 : projects.find((one) => one.state === "available")?.activeCount;
	const unknown = PAGE.isReceiver && projects.every((one) => one.sharing?.activityCoverage === "unknown");
	const machineWaits = projects.flatMap((one) => (one.sharing?.waits ?? []).filter((wait) => one.state !== "available" || !one.slices.some((slice) => slice.ref === wait.sliceRef && [
		"merged",
		"superseded",
		"not kept"
	].includes(slice.state))).map((wait) => ({
		...wait,
		project: one.name,
		projectId: one.id
	})));
	const placements = placeSummaryRows(plans, [
		...work.quiet,
		...work.running,
		...work.waiting
	], machineWaits);
	const outside = (row) => !placements.attachedWork.has(row.key);
	const quiet = work.quiet.filter(outside);
	const running = work.running.filter(outside);
	const waiting = work.waiting.filter(outside);
	const outsideWaits = machineWaits.filter((row) => !placements.attachedWaits.has(row));
	return import_jsx_runtime.jsxs(Screen, {
		title: "Running",
		top: isPhone && !PAGE.isReceiver ? import_jsx_runtime.jsx(RunningTabs, { current: "/running" }) : null,
		children: [isPhone && !PAGE.isReceiver ? import_jsx_runtime.jsx(ProjectFilter, {
			countOf,
			path: "/running"
		}) : null, import_jsx_runtime.jsxs("div", {
			className: "max-w-3xl",
			children: [
				area === null ? import_jsx_runtime.jsx("p", {
					className: "mt-2 text-compact text-sub",
					children: subagentWords(subagents)
				}) : active !== void 0 && active.verified > 0 ? import_jsx_runtime.jsx("p", {
					className: "mt-2 text-compact text-sub",
					children: runningWords(active)
				}) : null,
				import_jsx_runtime.jsx(MachineStatus, { projectId: project }),
				(!PAGE.isReceiver || overview !== null) && work.quiet.length + work.running.length + work.waiting.length + machineWaits.length === 0 ? import_jsx_runtime.jsx("div", {
					className: "mt-4",
					children: area === null && subagents.verified > 0 ? import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: "No running assignments are listed."
					}) : import_jsx_runtime.jsx(Nothing, {
						hasProjects: overview?.data.projects.length !== 0,
						isCertain,
						cachedAt,
						unknown
					})
				}) : null,
				import_jsx_runtime.jsx(SummaryPlans, { ...placements }),
				quiet.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: showCounts ? quiet.length : null,
					title: "Quiet too long",
					children: import_jsx_runtime.jsx("ul", {
						className: "flex flex-col gap-2.5",
						children: quiet.map((one) => import_jsx_runtime.jsx(QuietCard, { work: one }, one.key))
					})
				}),
				running.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: showCounts ? running.length : null,
					title: cachedAt === null ? "Running" : `Running at ${cachedAt}`,
					children: import_jsx_runtime.jsx(List, { children: running.map((one) => import_jsx_runtime.jsx(WorkRow, { work: one }, one.key)) })
				}),
				waiting.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: showCounts ? waiting.length : null,
					title: "Waiting",
					children: import_jsx_runtime.jsx(List, { children: waiting.map((one) => import_jsx_runtime.jsx(WorkRow, { work: one }, one.key)) })
				}),
				outsideWaits.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: showCounts ? outsideWaits.length : null,
					title: "Machine waits",
					children: import_jsx_runtime.jsx(List, { children: outsideWaits.map((wait) => import_jsx_runtime.jsx(MachineWaitRow, { wait }, wait.projectId + wait.id)) })
				}),
				import_jsx_runtime.jsx(Missing, {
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
		children: [title, count === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" ", import_jsx_runtime.jsx("b", {
			className: "text-sub",
			children: count
		})] })]
	}), children] });
}
function List({ children }) {
	return import_jsx_runtime.jsx("ul", {
		className: "overflow-hidden rounded-2xl border border-edge bg-surface",
		children
	});
}
function Nothing({ hasProjects, isCertain, cachedAt, unknown }) {
	if (!hasProjects && cachedAt === null) return import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: "No projects yet",
		children: "The tasks of your projects will be listed here once a project is on the dashboard."
	});
	return import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: unknown ? "Activity unknown" : emptyTitle(isCertain, cachedAt),
		children: isCertain ? "A task is listed here from its start to its end, with its last checkpoint." : "Some tasks may be missing from this list."
	});
}
var names = new Intl.ListFormat("en");
function Missing({ work: { gaps, unconfirmed }, projectId }) {
	const old = useOld(projectId);
	const now = useNow();
	const cachedAt = useCachedTime();
	const partial = names.format(gaps.filter(({ sources }) => sources !== null && sources.assignmentsReadFailed !== true && (sources.assignments === "partial" || sources.assignments === "available")).map(({ name }) => name));
	const unavailable = names.format(gaps.filter(({ sources }) => sources === null).map(({ name }) => name));
	const absent = names.format(gaps.filter(({ sources }) => sources?.assignments === "unavailable" && sources.assignmentsReadFailed !== true).map(({ name }) => name));
	const failed = names.format(gaps.filter(({ sources }) => sources?.assignmentsReadFailed === true).map(({ name }) => name));
	return import_jsx_runtime.jsxs("div", {
		className: "mt-4 flex flex-col gap-1.5 text-compact text-sub empty:hidden",
		children: [
			cachedAt === null ? null : import_jsx_runtime.jsxs("p", { children: [
				"Disconnected. Showing activity as of ",
				cachedAt,
				"."
			] }),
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
			unavailable === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Project unavailable:"
				}),
				" ",
				unavailable,
				". Some activity may be missing."
			] }),
			partial === "" ? null : import_jsx_runtime.jsxs("p", { children: [partial, ". Only reported tasks are shown."] }),
			absent === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				"No task reports from ",
				absent,
				"."
			] }),
			gaps.map(({ id, name, sources }) => sources?.assignments === "stale" ? import_jsx_runtime.jsx("p", { children: sources.assignmentsObservedAt === null ? `Task reports from ${name} are out of date.` : `Last task report from ${name} at ${clockTime(Date.parse(sources.assignmentsObservedAt), now)}.` }, id) : null),
			failed === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				"Some task reports from ",
				failed,
				" could not be read."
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
function RunningPanel({ projectId = null }) {
	const work = useWork(projectId);
	const isCertain = useIsComplete(work, projectId);
	const cachedAt = useCachedTime();
	const subagents = useRunningSubagents(projectId);
	const rows = [
		...work.quiet,
		...work.running,
		...work.waiting.filter(({ isRunning }) => isRunning)
	];
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("p", { children: subagentWords(subagents) }),
		rows.length === 0 ? import_jsx_runtime.jsxs("p", { children: [subagents.verified > 0 ? "No running assignments are listed" : emptyTitle(isCertain, cachedAt), "."] }) : import_jsx_runtime.jsx("ul", {
			className: "flex flex-col gap-1.5",
			children: rows.map((one) => import_jsx_runtime.jsx(PanelRow, { work: one }, one.key))
		}),
		PAGE.isReceiver ? import_jsx_runtime.jsx(MachineStatus, { projectId }) : null,
		import_jsx_runtime.jsx(Missing, {
			projectId,
			work
		})
	] });
}
function MachineStatus({ projectId }) {
	const now = useNow();
	const away = useProjects().filter(({ id }) => projectId === null || id === projectId).flatMap(({ id, name, sharing }) => (sharing?.sources ?? []).filter((row) => PAGE.isReceiver || row.status !== "current").map((row) => ({
		...row,
		project: name,
		id
	})));
	if (!away.length) return null;
	return import_jsx_runtime.jsx("div", {
		className: "mt-3 flex flex-col gap-1.5 text-compact wrap-anywhere text-sub",
		children: away.map((row, index) => import_jsx_runtime.jsxs("p", { children: [
			import_jsx_runtime.jsx("bdi", { children: row.name }),
			projectId === null ? ` · ${row.project}` : "",
			" · ",
			row.status,
			row.lastContact === null ? "" : ` · Last contact ${clockTime(row.lastContact, now)}`,
			row.lastRead == null ? "" : ` · Last successful read ${clockTime(row.lastRead, now)}`
		] }, row.id + String(index)))
	});
}
export { subagentWords as a, SettingsScreen as c, useCachedTime as i, RetrieverLink as l, RunningScreen as n, useRunningSubagents as o, RunningTabs as r, ReceiverAdmin as s, RunningPanel as t };
