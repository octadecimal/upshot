import { n as __toESM } from "./rolldown-runtime.js";
import { n as string, r as config, t as object } from "./zod.js";
import { r as require_react, t as require_client } from "./react-dom.js";
import { i as RouterProvider, n as createBrowserRouter, r as Outlet, t as NavLink } from "./router.js";
import { a as DialogOverlay, c as DialogTrigger, d as useHookstate, i as DialogDescription, l as require_jsx_runtime, n as DialogClose, o as DialogPortal, r as DialogContent, s as DialogTitle, t as Dialog, u as hookstate } from "./vendor.js";
// client/setup.ts
config({ jitless: true });
// client/proof/index.tsx
var import_client = require_client();
var import_react = __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var taps = hookstate(0);
var buildSchema = object({
	build: string(),
	version: string()
});
var button = "min-h-11 rounded-lg bg-emerald-800 px-4 font-medium text-white focus-visible:outline-2";
var link = "inline-flex min-h-11 items-center underline aria-[current=page]:font-semibold";
function ProofLayout() {
	return import_jsx_runtime.jsxs("div", {
		className: "mx-auto max-w-xl p-6 text-slate-900",
		children: [
			import_jsx_runtime.jsx("h1", {
				className: "text-2xl font-semibold",
				children: "Upshot 4.0 preview"
			}),
			import_jsx_runtime.jsxs("nav", {
				"aria-label": "Pages",
				className: "my-4 flex gap-4",
				children: [import_jsx_runtime.jsx(NavLink, {
					className: link,
					to: "/",
					end: true,
					children: "First page"
				}), import_jsx_runtime.jsx(NavLink, {
					className: link,
					to: "/second",
					children: "Second page"
				})]
			}),
			import_jsx_runtime.jsx("main", { children: import_jsx_runtime.jsx(Outlet, {}) })
		]
	});
}
function ProofPage() {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", {
		className: "mb-4",
		children: "This page shows that the built files run. The dashboard itself is not here yet."
	}), import_jsx_runtime.jsxs(Dialog, { children: [import_jsx_runtime.jsx(DialogTrigger, {
		className: button,
		children: "Show the build"
	}), import_jsx_runtime.jsxs(DialogPortal, { children: [import_jsx_runtime.jsx(DialogOverlay, { className: "fixed inset-0 bg-slate-950/60" }), import_jsx_runtime.jsxs(DialogContent, {
		className: "fixed inset-x-4 top-1/4 mx-auto max-w-sm rounded-xl bg-white p-6 text-slate-900",
		children: [
			import_jsx_runtime.jsx(DialogTitle, {
				className: "text-lg font-semibold",
				children: "Build"
			}),
			import_jsx_runtime.jsx(DialogDescription, {
				asChild: true,
				children: import_jsx_runtime.jsx(BuildLine, {})
			}),
			import_jsx_runtime.jsx(DialogClose, {
				className: button,
				children: "Close"
			})
		]
	})] })] })] });
}
function SecondPage() {
	const count = useHookstate(taps);
	return import_jsx_runtime.jsxs("button", {
		className: button,
		type: "button",
		onClick: () => {
			count.set((value) => value + 1);
		},
		children: [
			"Pressed ",
			count.get(),
			" times"
		]
	});
}
function BuildLine(props) {
	const [text, setText] = import_react.useState("Reading the build");
	import_react.useEffect(() => {
		const leaving = new AbortController();
		fetch("/api/build", { signal: leaving.signal }).then(async (response) => buildSchema.parse(await response.json())).then(({ version, build }) => {
			setText(`${version}, build ${build}`);
		}).catch(() => {
			if (!leaving.signal.aborted) setText("The build could not be read. Close this and try again.");
		});
		return () => {
			leaving.abort();
		};
	}, []);
	return import_jsx_runtime.jsx("p", {
		...props,
		className: "my-4",
		children: text
	});
}
// client/main.tsx
var router = createBrowserRouter([{
	path: "/",
	Component: ProofLayout,
	children: [{
		index: true,
		Component: ProofPage
	}, {
		path: "second",
		Component: SecondPage
	}]
}]);
var root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
import_client.createRoot(root).render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(RouterProvider, { router }) }));
