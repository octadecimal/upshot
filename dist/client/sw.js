(function() {

// client/service-worker/index.ts
	const BUILD = "{{build}}";
	const FILES = "{{files}}".split(" ");
	const STORE = "upshot-app-";
	const PAGE = "/";
	function reference(data) {
		if (data && typeof data === "object" && "ref" in data && typeof data.ref === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(data.ref)) return data.ref;
		return null;
	}
	self.addEventListener("push", (event) => {
		const ref = reference(event.data?.json());
		if (ref) event.waitUntil(self.registration.showNotification("Upshot", {
			body: "Work needs your attention. Open Companion to check.",
			tag: ref,
			data: { ref }
		}));
	});
	self.addEventListener("notificationclick", (event) => {
		event.notification.close();
		const ref = reference(event.notification.data);
		if (ref) event.waitUntil(openAlert(ref));
	});
	async function openAlert(ref) {
		const url = new URL("/companion/needs-you?alert=" + ref, self.location.origin);
		const current = (await self.clients.matchAll({ type: "window" })).find((client) => new URL(client.url).pathname.startsWith("/companion"));
		if (current) {
			const navigated = await current.navigate(url.href).catch(() => null);
			if (navigated) {
				await navigated.focus();
				return;
			}
		}
		await self.clients.openWindow(url.href);
	}
	self.addEventListener("install", (event) => {
		event.waitUntil(keepFiles());
	});
	self.addEventListener("activate", (event) => {
		event.waitUntil(takeOver());
	});
	self.addEventListener("fetch", (event) => {
		const { request } = event;
		const { origin, pathname } = new URL(request.url);
		if (request.method !== "GET" || origin !== self.location.origin || pathname.startsWith("/api/")) return;
		const file = request.mode === "navigate" ? PAGE : pathname;
		if (FILES.includes(file)) event.respondWith(answer(file, request));
	});
	async function keepFiles() {
		const store = await caches.open(STORE + BUILD);
		await store.addAll(FILES.map((file) => new Request(file, {
			cache: "no-cache",
			credentials: "omit"
		})));
		if (!(await (await store.match(PAGE, { ignoreVary: true }))?.text() ?? "").includes(BUILD)) {
			await caches.delete(STORE + BUILD);
			throw new Error("The files are not from this build.");
		}
		await self.skipWaiting();
	}
	async function takeOver() {
		const old = (await caches.keys()).filter((name) => name.startsWith(STORE) && name !== STORE + BUILD);
		await Promise.all(old.map((name) => caches.delete(name)));
		await self.clients.claim();
	}
	async function answer(file, request) {
		return await (await caches.open(STORE + BUILD)).match(file, { ignoreVary: true }) ?? fetch(request);
	}

})();