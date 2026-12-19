(function() {

// client/service-worker/index.ts
	const BUILD = "{{build}}";
	const FILES = "{{files}}".split(" ");
	const STORE = "upshot-app-";
	const PAGE = "/";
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