/** The global scope of a service worker. The library types only the one that every worker has. */
declare const self: ServiceWorkerGlobalScope;

// The server fills these in when it sends this file, so each build has a worker, and a store, of its own.
const BUILD = "{{build}}";
const FILES = "{{files}}".split(" ");

const STORE = "upshot-app-";
const PAGE = "/";

/**
 * Lets the phone app open while the PC is away. It keeps the app's own files, and it never sees to a request for
 * data: the page itself asks the server, and shows what the browser kept when there is no answer.
 */
self.addEventListener("install", (event) => { event.waitUntil(keepFiles()); });
self.addEventListener("activate", (event) => { event.waitUntil(takeOver()); });
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin || pathname.startsWith("/api/")) return;
  // Every address of the app is the same page, which then reads the address.
  const file = request.mode === "navigate" ? PAGE : pathname;
  if (FILES.includes(file)) event.respondWith(answer(file, request));
});

async function keepFiles(): Promise<void> {
  const store = await caches.open(STORE + BUILD);
  await store.addAll(FILES.map((file) => new Request(file, { cache: "no-cache", credentials: "omit" })));
  // A server that was replaced in this moment would leave files of two builds here. The browser tries again later.
  const page = await store.match(PAGE, { ignoreVary: true });
  if (!(await page?.text() ?? "").includes(BUILD)) {
    await caches.delete(STORE + BUILD);
    throw new Error("The files are not from this build.");
  }
  await self.skipWaiting();
}

async function takeOver(): Promise<void> {
  const old = (await caches.keys()).filter((name) => name.startsWith(STORE) && name !== STORE + BUILD);
  await Promise.all(old.map((name) => caches.delete(name)));
  await self.clients.claim();
}

/** The kept file first, so that the app opens at once, also on a network that does not answer. */
async function answer(file: string, request: Request): Promise<Response> {
  const store = await caches.open(STORE + BUILD);
  return await store.match(file, { ignoreVary: true }) ?? fetch(request);
}

export {};
