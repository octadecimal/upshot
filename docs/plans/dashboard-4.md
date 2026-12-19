# Upshot 4.0 dashboard

**Status:** proposed

Proposed on Dec 19, 2026 from the 4.0 design discussion and design study
`u4-mobile`, revision 1. It replaces
[the Timeline and shell redesign](timeline-redesign.md). No slice is authorized
until this plan merges.

[Planning index](../plans.md)

**Goal** Members open one dashboard that is always on, on their PC and on a
paired phone. It updates live, shows how much provider quota is left, lets them
read whole plans, comment on them and answer agents' questions, and works
without T3. It ships in Upshot 4.0.

## Why

- **The dashboard is not live.** The 3.x server (`server.cjs`) serves staged
  files, rebuilds a snapshot when the browser polls, collects nothing itself and
  stops after four idle hours. Quota readings appear only when a coordinator
  supplies them.
- **It only shows.** An agent that needs an answer can ask only in its own chat,
  so a person away from the PC cannot help it.
- **It does not suit a phone.** The views were drawn for a wide screen, and the
  server listens on one PC.
- **The views are hard to change.** Hand-written browser JavaScript builds every
  node by hand, with no types or shared components.
- **The sign-in cookie reaches other local servers.** A browser test for this
  plan (Edge, Dec 19, 2026) showed that a cookie set at `127.0.0.1` goes to every
  port on that address, and `SameSite=Strict` does not stop it. That matters
  more once the server runs all day and accepts input.

## Decisions

1. The server is always on from login. Windows comes first; macOS and Linux come
   later, so starting at login sits behind a small adapter (user, Dec 19, 2026).
2. The first interactive release is read and respond, on a base that lets a
   later release wake agents. No control starts a slice or an agent (user, Dec
   19, 2026).
3. 4.0 works on the PC and on paired phones over the person's private Tailscale
   network (user, Dec 19, 2026).
4. The Timeline and shell redesign becomes part of 4.0. Its visual design stays
   approved, its build is retired, and this plan replaces its slices (user, Dec
   19, 2026).
5. Everything except scripts is strict TypeScript: React with Tailwind in front,
   Fastify with Zod behind. No NestJS, no Electron and no packaged executable.
   An installable web app takes their place, and compiled files run on the
   installed Node.js (user, Dec 19, 2026).
6. The dashboard is very mobile friendly, from a phone-first study that keeps
   the approved desktop as its baseline (user, Dec 19, 2026).
7. Every slice merges on green. Gemini reviews slices without a question each
   time. No provider's credits are spent (user, Dec 19, 2026).
8. Contributor rules for this code come from the user's other projects, adapted,
   and land with this plan (user, Dec 19, 2026).
9. Carried over from the Timeline redesign (user, Dec 19, 2026): the look of
   study `tl-redesign` revision 2; the ad-hoc group sorts below the plans while
   idle and first while it runs; a single task whose title repeats its slice's
   folds into the slice row; pan arrows and `Live` replace `+`, `−` and
   `Reset zoom`, and drag to zoom stays; the telemetry strip and tab row fold
   into the top bar; the inspector has no pin or "Sticky" tag and stays until
   closed; and those fixes replace `timeline-v2/5`.

## Design choices made for the user

The user gave the coordinator authority over the rest of the design. These
choices follow from that authority. The user has not confirmed each one, and
merging this plan is what adopts them.

1. **Phone.** Four tabs: Needs you, Running, Plans, Quota (the study's direction
   A). Plans also shows each project's recent-activity strip from direction B.
   Direction B is not built.
2. **Editing a reply.** A reply can be changed until an agent picks it up. When
   both happen at once, exactly one wins and the person is told which.
3. **Comments** use the reply states. A comment is outdated when its paragraph
   changed before pickup.
4. **Needs you.** Marking a proposed plan as read clears it on every device. An
   item that must be handled in chat has its own section and is never counted.
5. **Quiet tasks** are a mark, never counted in Needs you. A task without a known
   checkpoint rhythm is never marked.
6. **PC unreachable.** A draft stays on the phone. Nothing is queued to send
   later. The last data stays visible with its time.
7. **Pairing.** The PC shows the address, a QR code of the address only, and the
   one-time code as text. The code is never in a QR code or a URL.
8. **Desktop.** A Plan tab and an "N need you" button join the bar. A capacity
   meter shows the limit that binds. The inspector links to a question instead
   of answering it there.

## Architecture

One Node.js process, started at login, serves the built React app and a small
API.

```text
dist/            built, committed files: command, server, worker, client
app/             TypeScript source with its own package.json and lockfile
  shared/        Zod contracts and pure view models, used by server and client
  server/        Fastify routes, services and stores; a worker builds snapshots
  client/        React app
  cli/           commands that tools/upshot.mjs hands to dist/
  demo/          invented Atlas, Grove and Relay data
tools/           the 3.x command and libraries, until Slices 17, 19 and 20
```

- **State.** Existing files under `~/.upshot-dashboard/` stay the record for
  projects, observations and manual capacity. Everything new goes in one private
  subfolder, `~/.upshot-dashboard/app/`. 3.x never reads it, so going back is
  safe.
- **SQLite.** Questions, replies, comments, devices and collected quota use
  `node:sqlite`, which the learning store already uses. A transaction is what
  lets a command and the server share one record without a race.
- **Snapshots run in a worker thread.** Today's builder runs Git with
  synchronous calls, which would freeze every open page while it works.
- **The client holds one live copy of server data**, filled by the event stream.
  Contracts, not raw records or file paths, cross the network.

The engineering rules are in
[engineering principles](../engineering-principles.md).

### How built files reach members

Built files are committed on `main`, in `dist/`, but only at four kinds of
moment: Slice 1 (the proof), the milestone in Slice 7, the cutover and
conversion slices (17, 19 and 20), and every release pull request. Every other
slice leaves `dist/` alone. Slices that run in parallel therefore never conflict
on it, and each commit on `main` can run.

Evidence, gathered on Dec 19, 2026:

| Question | Finding |
| --- | --- |
| Can each host install from a separate release ref? | Claude Code can: `octadecimal/upshot#v3.4.0` installed 3.4.0 in an isolated config folder. Codex 0.179.0 can: `--ref v3.4.0` did the same. Antigravity 1.6.1 installs only from a local folder, so it needs a checkout of that ref |
| Why not use a release ref, then? | Claude marketplaces, Codex clones and Antigravity checkouts follow `main` today. Each member would have to move, and each pinned `npx` commit would need a twin on another branch |
| How big is a build? | A trial server bundle (Fastify, Zod, a Markdown parser and today's snapshot code) is 1.30 MB, 349 KB compressed. The client (React, Radix, the router, Hookstate) is 522 KB, 163 KB compressed |
| How much does Git grow? | About 0.5 MB for the first build, then about 6 KB for each small rebuild after packing |
| Is a build repeatable? | Two builds on one Windows machine were identical. Windows against Linux is not proven. Slice 1 proves it |
| Would `npx` install development packages? | Yes, if the root `package.json` had a `build`, `prepare` or install script, or `workspaces`: npm 11 then installs every development package first. The toolchain therefore lives in `app/`, and the root file stays free of scripts and dependencies |

`dist/build.json` records the version, a hash of the source it was built from,
and a hash of each file. CI enforces three rules:

- Every file in `dist/` matches its hash in `build.json`, and nothing else is in
  the folder.
- A pull request that changes `dist/` must hold exactly what a fresh build of
  its own head commit produces, not a build of the merge result. A hand edit fails.
- The version in `build.json` equals the version in `package.json`. A release
  bumps the version, so it has to rebuild.

Between releases `dist/` may lag the source. Claude Code installs a new copy only
when the plugin's version changes, so those members never see the gap. Members
who follow a clone of `main` get the last coherent build. A skill or reference
must not rely on a command that `dist/` does not hold yet, which is why Slice 18
comes after the cutover.

**Fallback.** If Slice 1 cannot make the build repeatable on both systems, CI on
Ubuntu becomes the one builder and a contributor commits its artifact. If
committed files fail in some other way, releases move to a `release` branch that
holds them, and the install guide gains a ref for each host. Slice 1's pull
request records which path is in force. Later slices do not depend on the choice.

### Contracts

Slice 2 writes these as Zod schemas in `app/shared/`. Later slices add fields and
never change a meaning.

**Live sections.** State is a set of named sections: `overview`,
`project:<id>`, `quota`, `inbox`, `devices` (PC only) and `server`. Each has a
revision. `GET /api/events` is an event stream. On every connection it sends
`hello` with the server's run ID, then every section the session may see, then
`ready`. After that it sends one `section` event, holding a whole section,
whenever one changes, and a `heartbeat` every 15 seconds. There is no replay and
no partial update: a client that reconnects, or meets a new run ID or a revision
gap, starts over from the full set.

**Question.** `id`, `projectId`, an optional slice or plan, `provider`, `text`
(500 characters), `detail` (2,000), up to six `options`, `allowText`, `revision`,
`askedAt`, `answerIn` (`dashboard` or `chat`) and a state: `open`, `answered` or
`withdrawn`. Changing the text, detail or options raises the revision. Each
question belongs to an owner: a random key that the asking session keeps and
Upshot stores only as a hash.

**Reply and comment** share one record:

| Field | Meaning |
| --- | --- |
| `id` | Made by the client, so sending twice saves once |
| `target` | One question at one revision, or one plan paragraph with its heading path, text hash and a short excerpt |
| `body` | A chosen option, a note, or both. At most 4,000 characters |
| `state` | `waiting`, `picked-up`, `done` or `outdated`, with a time for each change |
| `from` | The PC, or the paired device's name |
| `delivery` | Only `checkpoint` in 4.0. Waking an agent later adds a value here and changes nothing else |
| `result` | The agent's one-line outcome, when done |

A state moves from waiting to picked up to done, or from waiting to outdated,
inside one transaction. Picking up takes the reply once. An edit names the
version it saw, and the loser gets a typed conflict. No record can carry a
command to run.

**Agent commands.** The same local commands work in every host, with or without
T3, and whether or not the server is running:

```text
upshot inbox ask      put a question up; prints its ID and owner key
upshot inbox revise   change it, which raises its revision
upshot inbox take     pick up waiting replies to your questions, or comments on
                      a named plan; --wait N keeps looking for up to 9 minutes
upshot inbox finish   mark a reply done, with a one-line result
upshot inbox withdraw drop a question, or say it was answered in chat
```

Each prints JSON and has distinct exit codes for "nothing waiting", "conflict"
and "not allowed". `--wait` lets a running agent pause on a question cheaply.
Once its turn ends, the agent reads the reply when its session next runs, and
the screens say so.

**What a reply may mean to an agent.** It answers that question, for that
question's scope, and nothing more. It never approves a merge, a release, credit
spending, a permission, or work outside the question, even when its text says
so. A question about one of those is asked with `answerIn: chat` and has no
answer form. Reply text, comments, plan text and device names are data from a
person, quoted and labeled as such in the command's output.

### Security model

The server reads real plans and accepts text that agents act on. Every write
path keeps these rules, and each slice tests the ones it touches.

**Two listeners.** Both bind `127.0.0.1` only. The **PC listener** serves the
browser on this machine. The **device listener** starts only while phone access is
on, and it is the only address Tailscale Serve forwards to. Forwarded phone
traffic and local traffic both arrive from loopback, so an address check cannot
tell them apart; a separate port can. The device listener registers only the
routes a phone may use. Pairing codes, device removal, provider access and
settings do not exist on it, so no permission mistake can expose them.

| Threat | Defense |
| --- | --- |
| A hostile web page | Exact `Host` and `Origin` checks, `Sec-Fetch-Site`, JSON bodies only, a custom header on every write, no cross-origin headers, and a content policy with no inline script and no framing |
| DNS rebinding | The PC app answers only at `upshot.localhost:<port>`, and the device listener only at its Tailscale name. Any other name gets an empty refusal |
| Other local web servers | `upshot.localhost` is its own site to the browser. In the Dec 19 test its cookie did not reach `localhost` on another port, and a request from there arrived marked cross-site |
| Another local program taking the port | Before opening the browser, the command sends a random challenge that only a server holding this installation's private key can answer. If the port is taken it chooses another and says so |
| Another user on this PC | Private folder and files, a one-time sign-in ticket, and no data without a session |
| A program running as the same user | Not defended: it can already read and change the files, as in 3.x. The privacy page says so |
| Other devices on the tailnet | Network membership grants nothing. A request needs a paired device's cookie, and the login that Serve adds must be the one that owns the PC. Requests from tagged devices, or marked as coming from Funnel, are refused |
| Guessing the pairing code | Six characters from a 32-character set (about a billion codes), one active code, two minutes, one use. Five wrong tries cancel it, and a minute must pass before a new one. Comparison takes constant time |
| A stolen phone | Removing the device on the PC ends its stream and refuses its next request at once. An unused sign-in ends after 30 days. The phone keeps one day of list data and no plan text |
| Replay | Sign-in tickets and pairing codes work once. Cookies are random, stored only as hashes, and bound to one listener. A repeated write ID returns the first result |
| Prompt injection | The meaning rule above, fixed record types, no command field, and labeled quoting. Plan text renders from a parsed tree: no raw HTML, no remote images, and only `https` links, which show their host |
| Too much input | 64 KB bodies, limits on each field, 20 streams, 200 open questions per project, and a rate limit on writes |

**PC sign-in.** The command creates a single-use ticket that lasts 30 seconds and
opens the browser with it in the URL fragment, which browsers do not send. The
page removes it from the address, then trades it for an `HttpOnly`,
`SameSite=Strict` cookie. The static page shell holds no data, so it can load
without a session.

**The server makes no outbound request.** Only fixed commands in an allowlist
reach a network, each one opted into: the three quota commands in Slice 6, and
Tailscale in Slice 16. Each starts without a shell, with a deadline, in a private
empty folder, with input Upshot wrote. Logs hold event names, counts and error
codes, never question text, replies, plan text, cookies, codes or addresses.

## What carries over from the Timeline redesign

The old plan's slices describe rows, bars, labels, cards and states in detail. For
Slices 8 and 9 that text stays the behavior specification, with these changes:

- Its notes on files, DOM building, the panel contract, `slice-view.js` staying
  unchanged, and plain JavaScript no longer apply. React components and the
  Slice 2 contracts replace them.
- "Ongoing work ends at the observation time" is replaced. Since
  [#239](https://github.com/octadecimal/upshot/pull/239) a running bar reaches
  Now, and an `in progress` slice with a start time but no recorded task draws a
  plain span. Keep both. Its moving stripes are not kept: in the approved design
  stripes mean waiting, and a pulsing cap means running. While the connection is
  down, bars stop at the last update.
- `Show only this plan` becomes the approved `Open plan`, now that a Plan tab
  exists.
- A slice with an open question reads as waiting from `askedAt` until pickup. Its
  label says "Waiting on you" or "Reply not read yet". Branch names and "blocked
  by" labels stay out, because no data supports them.
- Running counts still say when coverage is incomplete, and one Escape press
  still closes one thing.

## Building the slices

**Every slice** follows [the engineering principles](../engineering-principles.md),
keeps every `plans` command and the 3.x dashboard working until Slice 17, and
meets these conditions:

- New behavior is reachable only through `upshot dashboard next`, or through new
  commands that no skill or member guide mentions yet. Slice 17 removes the
  `next` name.
- Tests use temporary home folders, invented data and fake provider and Tailscale
  programs. No test or build step installs a login entry on a person's computer,
  changes Tailscale, opens the network, or reads a real home folder. Builders
  preview with `dashboard next --demo`, never with the user's data.
- Screens match their study screens at 360, 390 and 430 wide on a phone, and at
  1100 and 1440 on a desktop. Captures beside the study go in the pull request,
  with each difference explained. The study's dashed study controls are not part
  of the product.
- The two study files in `mockups/dashboard-4/` are shared. A slice that writes its
  summary drops its own `Mockup:` line and leaves the files. Slice 17 deletes them.
- Keyboard use, focus, names for assistive technology, measured contrast, 44px
  phone targets, 16px phone inputs, reduced motion and large text are tested, with
  an automated accessibility check in each browser journey.
- Its own documentation, its part of `PRIVACY.md` and the out-of-the-box run
  change in the same pull request.

**Order.** Each wave can start when the one before it has merged what it names:

| Wave | Slices |
| --- | --- |
| 1 | 1 |
| 2 | 2, 3 |
| 3 | 4, 5, 6, 12, 15 |
| 4 | 7, 8, 10, 11, 13, 14, 16 |
| 5 | 9 |
| 6 | 17 |
| 7 | 18, 19 |
| 8 | 20 |

**Milestone.** After Slice 7 the new server runs beside 3.x and shows live work
and quota in the new shell, from the installed plugin.

**Shared files.** The slice named here owns the file. Others add their own entry
and rebase if they merge second.

| Surface | Owner | Rule |
| --- | --- | --- |
| `dist/` | 1, 7, 17, 19, 20 | These never run at the same time. No other slice commits it |
| `app/shared/` contracts | 2 | One file per area. Others add optional fields |
| Route and command lists | 3 | One registration line per area |
| Client routes, navigation, shared components | 5 | One route file per screen. A component that two screens need goes into 5, or into the first to merge |
| Reply state marks and wording | 5 | 13 and 14 use them |
| Settings sections | 11 | Slices 15 and 16 each add their own section file. Whichever of 11 and 16 merges second connects them. Slice 15 merges before 11, so 11 adds the Startup section |
| `PRIVACY.md` | 1 | One subsection per area, under a 4.0 heading. The date line holds only a date and a short phrase |
| `tests/out_of_box.py`, the CI file | 1 | Later slices add a test file name, not a job |

**Independent Gemini review** before merge: Slices 1, 3, 6, 12, 15, 16 and 17.
They hold the packaging, sign-in, program starts, the claim race, the login
entry, phone access and the switch that reaches every member. Other slices follow
the usual review rules. On a quota warning, stop and use a separate Claude
reviewer. Never spend credits.

## Slices

### Slice 1: Toolchain and packaging proof

- **Status:** proposed
- **Merge:** on green

**Outcome** The TypeScript project exists, its build is committed, and that build
runs from Claude Code, Codex, Antigravity and pinned `npx` layouts with only
Node.js, Python and Git present.

The slice covers:

- `app/` with its own `package.json`, npm lockfile with exact versions, and
  separate strict TypeScript projects for shared, server, client and tests. Use
  the newest TypeScript that typed ESLint supports; type-aware lint matters more
  than the newest compiler. Installs use `npm ci --ignore-scripts`.
- Lint rules that enforce boundaries: the client never imports the server; areas
  meet through their entry files; only one module may start programs; `fetch`
  and other outbound calls are banned in the server and commands; `any`,
  suppressions and unchecked casts fail.
- One build command. Server, command and worker become single ES modules whose
  only imports are `node:` built-ins; the client becomes static files with a
  list of their hashes. It also writes `build.json` and a third-party license
  file. A package that is not on a reviewed list, or whose license is missing,
  fails the build.
- The check for the three `dist/` rules above, and LF line endings for `app/`
  and `dist/`.
- `tools/upshot.mjs dashboard next --version`, which loads `dist/` and prints the
  version and build. Without `dist/`, it exits with a clear message and every
  other command still works.
- `dist/` added to the package's `files`. A package test keeps the root
  `package.json` free of scripts, workspaces and dependencies.
- CI steps inside the existing `test` jobs, after the out-of-the-box run. Branch
  protection requires only those job names, and a separate job would not block
  auto-merge. Browser journeys run on Ubuntu with Chromium and as a short smoke
  test on Windows with the installed Edge.
- The out-of-the-box run gains a part for built files: it runs them on the narrow
  path and fails an import that is not built in.
- A proof page that uses React, Tailwind, Radix, the router and Hookstate, so the
  sizes are real.
- `AGENTS.md` and the contributor guide change where they say a helper imports
  only the standard library: built files may hold reviewed bundled packages.
- A 4.0 section in `PRIVACY.md`, and its "Last changed" line cut to a date and a
  short phrase. The list of changes is already in Git history.

A trial build found a trap for Slice 2: `tools/dashboard/build-hash.cjs` finds
the plugin folder from its own location, which fails inside a bundle. Pass such
values in.

**Verify** CI rebuilds on Ubuntu and Windows and gets the committed bytes. The
`npx` job runs the new command at the pull request's commit. Test layouts copied
the way each host stores a plugin run it too, in a path with a space. An edited
built file, an unlisted package and a root `build` script each fail. The pull
request reports sizes and records which distribution path is in force.

### Slice 2: Contracts, data core and demo data

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 1

**Outcome** A framework-free data core turns today's dashboard files into typed,
versioned sections, and invented data drives every screen and test.

The slice covers:

- The contracts in [Contracts](#contracts), as Zod schemas with inferred types.
- A worker that calls today's snapshot library and checks its output. Invalid
  data in one project marks that project unavailable and leaves the others.
- Change detection: file watching as a hint, plus a check every five seconds and a
  full rebuild every minute, because watching misses events on some file systems.
  Bursts merge into one rebuild. A worker that crashes or exceeds 30 seconds is
  replaced, and the last good section stays, marked with its age.
- Sections are compared by content, so an unchanged one sends nothing.
- The plan source with whole plan text: a plan becomes numbered blocks with a
  heading path and a text hash. Only Markdown files that the existing plan reader
  accepts are read.
- Quiet tasks (design choice 5). The server records when each running attempt last
  reported. A task is quiet when it has at least three earlier gaps and the
  current one exceeds both 15 minutes and three times its median gap. After an
  hour without a report the existing rule applies: the task is no longer current,
  so it is no longer called quiet.
- An optional `note` of up to 120 characters on `dashboard publish`, shown as the
  last checkpoint. A 3.5.0 reader must accept the stored record; if it does not,
  the note goes in the app folder instead.
- Demo data for every screen and state in both studies, with a fixed clock.

**Verify** Tests cover each contract's accepted and rejected input, no absolute
path or unknown field in any section, one broken project beside a good one, a
missed file event, a hung and a crashed worker, the quiet rule at its limits, and
plan blocks for tables, nested lists, code fences and duplicate headings. The main
thread stays responsive while a slow snapshot runs. The 3.x dashboard tests pass
unchanged.

### Slice 3: Server and PC sign-in

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 1

**Outcome** `upshot dashboard next` starts the Fastify server on this PC, proves
which server it reached, and opens a signed-in page.

The slice covers:

- The PC listener, the route and service structure, typed errors with no internal
  detail, security headers, body limits, and the checks in
  [Security model](#security-model) as one layer that runs before any route.
- Every route declares its audience, PC only or PC and phone. PC only is the default.
  Slice 16 registers only the second kind on the device listener.
- PC sign-in, sessions stored as hashes, a 30-day limit, sign-out, and a command
  that ends every session.
- One server per user: a lock with an owner check, the port saved so the address
  stays the same, and recovery from a stale lock. The 3.x server keeps its own
  folder and port.
- `next`, `next --demo` (its own temporary home), `next status` and `next stop`.
- A clean stop: streams close, writes finish, stores close, within five seconds.
- A test that the server makes no outbound connection, run against a fresh build.

**Verify** Tests send a wrong `Host`, a wrong, missing and `null` `Origin`, a form
post, a cross-site request, a reused and an expired ticket, an oversized body and a
request with Tailscale headers, and expect a refusal from each. Two starts at once
leave one server. A foreign program on the port is never sent a ticket. A browser
test in Chromium and Firefox repeats the cookie test: a page on another local port
gets neither the cookie nor any data. The address holds no ticket after sign-in.

### Slice 4: Live stream and connection state

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 2, Slice 3

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), the PC unreachable
states and the connection sheet

**Outcome** The client core updates itself within two seconds of a change, and
says plainly when it cannot.

The slice covers:

- The event stream in [Contracts](#contracts), filtered by what the session may
  see, closed when that session ends.
- A stream whose reader falls behind by 1 MB is closed. The client reconnects and
  gets the current state, so a slow phone cannot use up the server's memory.
- The client's one live store. A section replaces the old one whole. Components
  subscribe to what they show.
- Connection states: live, reconnecting, unreachable, signed out and updated. With
  no heartbeat for 40 seconds, or after a failed request, the page says the PC
  cannot be reached and since when. It retries with growing pauses, and at once
  when the page becomes visible or the network returns.
- When the server's build changes, the page offers a reload and never discards a
  draft.
- A manifest and a service worker, so the app installs and opens while the PC is
  asleep. The worker stores the app's own files. It never stores an API response.
- The last list data, kept in the browser for one day, with its time. It holds no
  plan text, and is deleted on sign-out, removal or a refused session.
- A plain page that shows the store and connection state until Slice 7 joins them
  to Slice 5's frame.

**Verify** Tests cover a missed event, a server restart, a revision gap, a slow
reader, a session that ends while streaming, two tabs, sleep and wake, and a
damaged stored copy. A browser journey stops the server, reads the last data with
its time, opens the app again while the server is down, starts the server and sees
fresh data without a reload.

### Slice 5: App shell and shared components

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 2

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), phone direction A's
navigation and the desktop bar; [desktop baseline](mockups/dashboard-4/8.html), its
top bar

**Outcome** The phone and desktop frames, the theme and the shared components
exist, so screens can be built side by side.

The slice covers:

- Desktop: one bar with the brand and version, the project and plan path, the
  tabs Plan, List, Board, Graph and Timeline, then "N need you", "N running",
  capacity, connection, and icon buttons for Insights and Settings. It wraps below
  about 1250px. Plan and project live in the URL.
- Phone, at 700px and below: the four tabs with badges, a back stack that the
  browser's Back button follows, project filters, and sheets that Back and Escape
  close.
- Theme tokens from the baseline with the color meanings kept, system fonts, and
  contrast measured and corrected.
- One of each shared component: button, field, dialog, sheet, popover, tabs,
  empty, loading and error states, save feedback, provider and stage marks, the
  reply state mark with its wording, and the meter.
- Screens not built yet show a short empty state. Screens receive data through one
  interface that the demo data and Slice 4's store both satisfy.
- No inline script or injected style breaks the content policy. Radix's scroll lock
  adds a style element, so give it the page's nonce or replace it.

**Verify** Browser tests at every width check navigation, deep links, Back, focus
return, keyboard order, 125% text, no sideways scroll, no content policy error and
no accessibility violation, with a long project name and no projects.

### Slice 6: Quota collection

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 2, Slice 3

**Outcome** With a member's opt-in for each provider, the server reads remaining
quota through the provider's own command about once a minute, and the routing
selector can use the same readings.

The slice covers:

- Three fixed readers, each off until enabled in the app or with
  `dashboard next quota enable <provider>`:

  | Provider | Command | Notes |
  | --- | --- | --- |
  | Codex | `codex app-server`, with the account and rate-limit reads in today's [dashboard guide](../work-dashboard.md) | Documented fields. About 0.8 seconds |
  | Claude | `claude -p /usage --output-format json` with `--safe-mode`, `--no-session-persistence` and all hooks off in `--settings` | The result is text. About 5 seconds |
  | Antigravity | `agy usage --json` | The command is documented. Its fields are not |

- **No phantom sessions.** Tested on Dec 19, 2026 with the installed Claude Code:
  a plain `claude -p /usage` runs the member's SessionStart, UserPromptSubmit and
  SessionEnd hooks and saves a session file. Either `--safe-mode` or hooks turned
  off in `--settings` stops the hooks. Use both, with Upshot's own hook variables
  set to `0`. If the installed version lacks a flag, the reader stays off and says
  which version it needs.
- **No spending.** After each Claude run the envelope must report zero cost, turns
  and tokens, or the reader turns itself off and says why. Codex credit fields are
  dropped in memory, as today. No reader logs in, refreshes a token, resets a
  limit or reads a credential file.
- **Nothing is guessed.** Text and undocumented fields go through a strict parser
  with saved, cleaned samples. Any other shape becomes "no reading" with a reason.
- Timing: every minute while a page is open or work is running, otherwise every
  five minutes. One run per provider, a 20-second deadline that ends the whole
  process tree, and pauses that grow to 15 minutes after failures.
- Windows: find the real program or the script behind an npm `.cmd` file and start
  it without a shell. Otherwise report the install as unsupported.
- Limits per pool: Codex weekly, and its short window when the account has one;
  Claude session, weekly and a separate weekly limit for one model; Antigravity
  session and weekly for each of two groups. The model limit is its own pool and
  applies only to that model's routes.
- A pool's state names the window that binds. A pool with session quota but an
  empty week cannot run. Stale and missing differ from zero.
- `upshot quota read --max-age N` prints evidence in the selector's existing input
  format. It uses a fresh stored reading, or runs the enabled readers once if the
  server is off. The 3.x capacity files and manual readings keep working, and the
  newer reading wins. An unknown credit setting stays unknown.

**Verify** Fake provider programs cover each good shape, every malformed one, a
hang with a child process, a signed-out run, a nonzero cost, an unknown version, a
path with a space and an npm `.cmd` install. The exact arguments and environment
are asserted. Tests prove a disabled provider starts nothing, hooks do not fire,
and the selector holds a pool whose week is empty. No test calls a real provider.

### Slice 7: Running work and quota screens

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5, Slice 6

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), Running, Quota and
desktop suggestion 2; [desktop baseline](mockups/dashboard-4/8.html), the running and
capacity popovers

**Outcome** Members can start the new dashboard beside 3.x from the installed
plugin and see live running work and quota on it.

The slice covers:

- Phone Running: quiet tasks first, then running, then waiting, each with its
  provider, project, slice, role, last checkpoint and elapsed time.
- Phone Quota: a card per provider with percent left and reset time for each
  window. A pool that cannot run says why. Stale readings show their age. The copy
  says that readings come from this PC's background check, which corrects the
  study's text about tasks reporting usage.
- Desktop: the "N running" list, and a meter per pool showing the limit that binds
  and naming it in the popover.
- An off provider shows how to turn it on, on the PC only.
- A `dist/` refresh, so the milestone runs from an installed plugin.

**Verify** Journeys cover zero, one and many running tasks, incomplete coverage, a
quiet task, session full with week empty, low, stale, missing and off. A file
change appears on both screens without a reload. The built server and the 3.x
server run at the same time from one test home and neither changes the other's
files.

### Slice 8: Desktop Timeline

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5

Mockup: [Desktop baseline](mockups/dashboard-4/8.html)

**Outcome** The approved Timeline works in the new app: one meaning per mark, one
header, and live bars.

The slice covers the behavior in the old plan's
[Slice 1](timeline-redesign.md#slice-1-timeline-model-helpers-for-the-redesign),
[Slice 2](timeline-redesign.md#slice-2-bars-rows-and-color-encoding),
[Slice 3](timeline-redesign.md#slice-3-plan-preview-lanes-and-ad-hoc-order) and
[Slice 4](timeline-redesign.md#slice-4-timeline-header-live-and-grid-layer), read with
[What carries over](#what-carries-over-from-the-timeline-redesign):

- A typed, pure model in `app/shared/` for segments, stages, lanes, pips,
  concurrency and ranges. Port the logic and its test cases from
  `timeline-model.js` instead of rewriting the rules.
- Rows, fills for each color mode, lifecycle rings, labels, plan preview lanes,
  the ad-hoc group's order, milestones, the navigator, the axis, the grid layer,
  panning, `Live` and drag to zoom.
- The quiet mark: a running bar's cap turns amber and stops pulsing.
- Time moves without re-rendering every row. A chart with 200 slices stays smooth.

**Verify** The ported model tests pass, with the cases from #239. Component and
journey tests cover each item in the old slices' verify lists except those about
removed files. Zoom and selection survive a live update. Color never carries a
meaning alone: every state also has a shape or a word.

### Slice 9: Timeline inspector and phone Timeline

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 8

Mockup: [Desktop baseline](mockups/dashboard-4/8.html), its inspector and overview;
[phone and desktop study](mockups/dashboard-4/5.html), the phone Timeline and slice
screens

**Outcome** Selecting anything on the Timeline explains it, on the desktop and on
the phone.

The slice covers:

- The cards, folding, close, hide and project overview from the old plan's
  [Slice 5](timeline-redesign.md#slice-5-timeline-inspector-cards) and
  [Slice 9](timeline-redesign.md#slice-9-inspector-rail-close-hide-and-overview),
  with one selection kept in the URL instead of two that must agree.
- A slice that waits on the person links to its question (design choice 8).
- Phone Timeline: ranges of 30 minutes, 2, 6 and 24 hours, plan rows with slice
  lanes, Merged, and a bottom sheet for a slice with its phases and tasks.
- The phone's slice screen: state, phases, tasks, checkpoints and a link into the
  plan.

**Verify** Journeys cover each card kind, closing and hiding, the overview with
complete and incomplete coverage, a selected slice that merges or disappears while
open, a touch drag that reads a time without scrolling the page, and the sheet's
focus and Back behavior at each phone width.

### Slice 10: Overview, List, Board and Graph

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5

Mockup: [Desktop baseline](mockups/dashboard-4/8.html), for the frame and style. The
content follows the 3.x views.

**Outcome** Nothing a member can see in the 3.x overview, List, Board or Graph is
lost in the new app.

The slice covers:

- All projects: waiting decisions, progress, active models, model allocation and
  each project's coverage.
- List, Board and Graph for one project, with plan filter, open and merged scope,
  dependencies, gates, progress and the slice card. Start from the behavior and
  tests of `slice-view.js`.
- Phone Plans: projects with their plans, progress and the recent-activity strip
  (design choice 1), from the [phone study](mockups/dashboard-4/5.html). List is the
  phone's view of slices. Board and Graph scroll inside their own area and are not
  in the phone's tabs.
- Linked Git worktrees, where the 3.x view shows them.
- A written comparison with the 3.x views in the pull request. Each removed item
  has a reason.

**Verify** The ported view tests pass. Journeys cover no projects, no plans, an
unavailable project, a dependency cycle, keyboard movement through the graph and a
text alternative to it.

### Slice 11: Insights and Settings

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5, Slice 6

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), the Settings frame on
the Devices screen. The content follows the 3.x panels.

**Outcome** Members manage everything they could in 3.x, plus provider access, from
the PC.

The slice covers:

- Insights: learning results, the policy stack and model profiles, as in 3.x.
- Settings sections: General (time zone, default view and scope), Routing
  (preferences, with the tracked project file read-only), Learning, and Providers
  (Slice 6's switches, the last result and manual readings). The shared files table
  says who adds Startup and Devices.
- The same stores, checks and revision conflicts as 3.x. A conflict keeps what was
  typed and offers reload or apply again.
- The refresh interval goes, because updates are live. The stored value is ignored
  and kept, so 3.x still reads it.
- These write routes exist only on the PC listener.

**Verify** The 3.x rules in `insights-settings.test.mjs` and
`dashboard-api.test.mjs` have equivalents, including unknown keys kept on save, two
editors, a read-only file, links refused, and two-step confirmation for a reset. A
test lists every route marked for phones and finds none of these.

### Slice 12: Questions, replies and the agent commands

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 2

**Outcome** An agent in any host can put up a question, pick up the answer exactly
once, and report what it did, through local commands alone.

The slice covers:

- The private store, its schema version, and the five commands and records in
  [Contracts](#contracts). A store written by a newer version is refused, not
  changed.
- Ownership: only the key that asked may take, finish or withdraw. Comments on a
  plan go to whichever session takes them first with `--plan`; the claim is per
  comment.
- Outdating: a new question revision outdates a waiting reply at once. A comment
  is checked when it is taken: if its paragraph's hash is no longer under the same
  heading, it becomes outdated and is not handed over.
- Answered in chat: withdrawing a question whose reply is waiting marks that reply
  outdated with the reason, so the person sees why it was not used.
- A lost agent: a reply picked up for more than two hours without a finish shows
  "picked up, no result". It is never handed out a second time by itself.
- Keeping records: finished items for 30 days. Waiting items stay until handled.
  Removing a project removes its items.
- The commands check text for control characters and length, and refuse something
  that looks like a credential, with a message naming the field and not its value.

**Verify** Tests run the race between an edit and a pickup, and between two
pickups, across separate processes many times, and exactly one wins each time. They
cover each state change and each refused one, a wrong key, a crash inside a
transaction, a full disk error, a locked store, a project removed while a question
is open, and the commands with the server on and off. The output labels person text
as data.

### Slice 13: Needs you, questions and replies

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5, Slice 12

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), Needs you, Question,
Your replies and the desktop Questions and replies screen

**Outcome** A person sees what needs them, answers it on the PC or a phone, and sees
whether the agent used the answer.

The slice covers:

- Needs you: questions, changed questions, plans to read, then items waiting in
  chat. The badge and the desktop count leave out the last group (design choice 4).
- The read mark for a proposed plan, stored on the PC for that exact text. A changed
  plan needs reading again. Slice 14 adds the same control to the reader.
- A question with its options and a note, the slice it blocks, and when the agent
  will read the answer: at its next checkpoint, or when an idle session next runs.
- All four reply states, shown by shape and word. An outdated reply shows what
  changed and keeps the earlier text.
- Editing until pickup. If the agent was first, the person sees "Claude already
  picked this up", with that agent's name, and their text is kept to copy.
- Drafts saved per question on this device. Sending needs a live connection, blocks
  a double tap and keeps the draft after a failure.
- Read and write routes marked for both listeners, through one service.

**Verify** Journeys on phone and desktop widths answer, edit, lose the edit race,
meet a changed question, send twice, lose the connection while sending, and reload
with a draft. Two sessions show the same state within two seconds. Markup in
question and reply text shows as text. A chat-only item offers no answer form and
its write is refused.

### Slice 14: Plan reader and comments

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5, Slice 12

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), the plan reader,
contents, comment thread and slice screens

**Outcome** A person reads a whole plan comfortably on either screen and comments on
a paragraph.

The slice covers:

- The plan from Slice 2's blocks: real headings, lists, tables and code, slice
  headers with state, dependencies and merge rule, contents, progress, and links
  between slices and plans.
- Safe rendering as in [Security model](#security-model). Mockup links name the
  file and do not open it.
- Comments on a block: thread, count, waiting edits and the four states. A changed
  paragraph shows the old excerpt, and an outdated comment stays near its heading.
- A plan that changes while open keeps the reading position, and says it changed.
- "Mark as read" for a proposed plan, through Slice 13's service. If this slice
  merges first it adds that service.

**Verify** Tests render every plan in this repository without error, and a hostile
plan with scripts, event handlers, `javascript:` links, remote images, HTML and
very deep nesting without running or fetching anything. Journeys comment, edit,
lose a pickup race, change the paragraph, mark as read in one session and see it in
another, and read by keyboard and in screen reader order.

### Slice 15: Always on

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 3

**Outcome** A member can turn on starting at login. The server then survives
crashes, plugin updates and the removal of old plugin folders.

The slice covers:

- **Installed copy.** Enabling copies the built files to
  `app/versions/<version>-<build>/` and checks their hashes before switching one
  pointer file. Hosts keep plugins in versioned folders that they delete, so a
  login entry must not point into one. The two newest copies stay.
- **Launcher.** A small stable file starts the current copy and restarts it after a
  crash, with growing pauses. After five crashes in ten minutes it returns to the
  previous copy once, then stops and records why.
- **Updates.** When a newer installed plugin runs a dashboard command, it offers its
  build. The server finishes writes, hands over and keeps its port. A downgrade, or
  a different build of the same version, needs an explicit flag. Several hosts with
  different versions settle on the highest.
- **Login adapter** with `enable`, `disable` and `status`. Windows uses a per-user
  method that needs no administrator and shows no window. Compare the Startup
  folder, the per-user `Run` key and a per-user scheduled task, and choose by test.
  Do not assume `conhost --headless` works: on Dec 19, 2026 it exited without
  running Node.js. Other systems report "not supported yet" and can still run the
  server by hand.
- `disable` removes the entry and stops the server. Nothing else adds the entry: not
  installing, updating or opening the dashboard.
- The service and route behind a Startup section in Settings, and status output with
  the last crash reason.

**Verify** On the Windows CI machine, which is thrown away, a test enables the
entry, starts it the way Windows does, finds a healthy server and no visible window,
then disables it and finds nothing left. It runs in a path with a space and
non-English letters. Other tests cover a crash loop, a damaged copy, a deleted
plugin folder, an update during a write, two updates at once, a refused downgrade
and Node.js missing at login. Off CI these tests refuse to touch the real login
settings.

### Slice 16: Phone access and pairing

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), Devices, pairing,
the expired code and removal

**Outcome** A member can pair a phone over their own Tailscale network, use the
dashboard there, and remove the phone at any time.

The slice covers:

- The device listener and its route list, as [Security model](#security-model)
  describes.
- Turning access on, from the PC only. Upshot shows the exact change first, then
  runs a fixed `tailscale serve` command for one HTTPS port. It reads the current
  settings, refuses a port already in use, and never runs Funnel or a reset. Turning
  access off removes only that port. Without Tailscale, or signed out, the page says
  what is missing and the PC app works as before.
- A check, at start and each minute, that the port is still private. If it is public
  through Funnel, the device listener closes and Settings says why.
- Pairing with the rules in the threat table, a name for the phone, a `__Host-`
  cookie, and a list with last-seen times. Only the latest code works.
- Removal with confirmation. It ends the phone's stream within a second, and the
  phone deletes its stored data when it is told.
- The QR code of the address only, drawn locally (design choice 7).
- Install hints for iPhone and Android in plain words.

**Verify** A fake `tailscale` program covers every state: missing, signed out, port
used, denied, Funnel on, and a name change. Tests guess codes past the limit, reuse
a code, race two phones for one, use a removed, an expired and a PC cookie on the
device listener, send another user's login, no login and a Funnel mark, and request
every PC-only route. All are refused. A journey pairs, receives a live update, is
removed, and shows the signed-out page. Logs and URLs hold no code or cookie. No test changes
real Tailscale settings.

### Slice 17: Cutover to the new dashboard

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 7, Slice 9, Slice 10, Slice 11, Slice 13, Slice 14, Slice 15, and Slice 16

**Outcome** `upshot dashboard` opens the new app, the 3.x page and its server code
are gone, and a member can return to 3.5.

**Changes for members** Asking for the dashboard opens one live page that keeps its
address. It shows the new Timeline, quotas, questions, plans and settings. Starting
at login, reading provider quota and phone access are each off until turned on.
Projects, history, preferences and learning carry over. The old refresh interval and
staged demo files are gone.

The slice covers:

- `dashboard serve`, `status` and `stop` use the new server. `serve` stops a 3.x
  dashboard server through its own stop command first, then opens the new page.
  `--open` stays. `--synthetic` becomes `--demo`, and the old name still works with
  a notice. `next` goes.
- `dashboard snapshot` still prints JSON for chat. `--stage` goes, with a message
  that names `serve`. `register`, `publish`, `capacity`, `hooks` and `t3-publish`
  keep their behavior.
- Remove `assets/work-dashboard/`, the staging code, the old API and launcher, and
  the dashboard parts of the mockup preview server. The mockup preview itself keeps
  working, with its tests.
- Going back: `dashboard disable` removes the login entry and phone access, and
  installing 3.5 reads the same files. The install guide gives the steps for each
  host.
- `docs/work-dashboard.md` is rewritten for the new app, and the old capacity steps
  that it replaces go. The privacy page's 4.0 section joins the main text.
  `docs/install.md`, the README, the site, `AGENTS.md`, the scenarios and the
  directory review text follow.
- New README and site images, captured from demo data by a script.
- The mockup files of this plan and of the old Timeline plan go, with the `Mockup:`
  lines that still link them. Git keeps them.
- `dist/` is rebuilt.

**Verify** An upgrade test starts with a home written by v3.5.0 and a running 3.x
server, runs `serve`, and checks that the old server stopped and every project,
preference, capacity reading and observation is present. A return test runs v3.5.0's
commands on the home that 4.0 used and gets the same projects and work. Every `plans`
command gives unchanged output on the sample repository. The built package passes the
out-of-the-box run, the `npx` job and the ZIP test. All journeys run against the
built files. A paired phone session answers a question end to end. No link or
document names a removed file.

### Slice 18: Agents ask through the dashboard

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 17

**Outcome** Brainstorm, Plan, Build, Review and Deliver put their questions on the
dashboard as well as in chat, and read replies and comments at set points.

**Changes for members** An agent's question can be answered from the dashboard or a
paired phone. The same question still appears in chat, and answering there works as
before.

The slice covers:

- One reference page with the rules, linked from the skills: when to ask, how to
  word a question that stands alone on a phone, the checkpoints at which to take
  replies, how long to wait, and what to do when the command is missing.
- Checkpoints: before ending a turn with an open question, after each worker result,
  before a push, and when a session resumes. The owner key is kept in the private
  checkpoint and never published.
- The same wording in Claude Code, Codex and Antigravity. Nothing depends on T3. An
  unregistered project, a blocked home folder or an older installed build means chat
  only, with no repeated warning.
- Chat and dashboard together: the first answer wins, and the agent closes the other.
- Meaning: the rule in [Contracts](#contracts), with merge, credit, release and
  permission questions asked as chat only. A comment on a merged or running plan is
  feedback to weigh, not permission to change scope.
- The provider pages use `upshot quota read` first, then today's steps when it gives
  nothing.
- A plan waiting for review appears in Needs you until it is read or merged.

**Verify** New behavior scenarios, run in each host that is available, cover an
answer by phone, an answer in chat first, a changed question, an idle session, a
reply that tries to approve a merge or run a command, a missing command and an
unregistered project. Package tests check the links and that no skill treats a reply
as merge or credit approval.

### Slice 19: Plan and routing tools in TypeScript

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 17

**Outcome** The plan and routing tools are strict TypeScript, and every command and
import that members and pinned projects use still works.

The slice covers:

- `tools/plans/` and `tools/routing/` move to `app/`, with their tests. Behavior does
  not change. Types come from the rules in the code, not from casts.
- `tools/upshot.mjs` and each `tools/plans/*.mjs` and `tools/routing/*.mjs` path that a
  reference tells agents to import stay as short files that load `dist/`. A test
  compares each one's exports with the list in the references.
- `plan-format.md` names the new source file as the source of truth.
- The contributor guide says that a change to these tools takes effect from `dist/`
  only after a build, and gives the command to run the source directly. `plans check`
  in CI runs from source and from `dist/`.
- `dist/` is rebuilt.

**Verify** Output is identical, byte for byte, to the previous commit on every plan in
this repository, on the sample repository and on the 2.0 fixture, for text, JSON and
every error case. Selector results match on every routing fixture. The `npx` job passes
with no added packages, and starts no more than 100 ms slower.

### Slice 20: Dashboard library in TypeScript

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 19

**Outcome** No application code is left in JavaScript. Only lifecycle hooks and skill
scripts stay.

The slice covers:

- The registry, observations, snapshot, plan source and history, worktrees, capacity,
  hook settings and T3 code move to `app/server/`, with their tests. The adapter that
  checked their output becomes plain typed calls.
- The hooks import `tools/dashboard/registry.mjs` and `observations.mjs`, and the
  guide names a T3 adapter import. Those paths stay as short files that load `dist/`. A
  disabled hook still loads nothing.
- Remove code that only 3.x used.
- `AGENTS.md` drops the sentence about unconverted files.
- `dist/` is rebuilt.

**Verify** Snapshots of the fixtures match the previous commit. Hook tests pass against
the built files, including the fast exit. The v3.5.0 return test from Slice 17 still
passes. A test fails any `.js`, `.mjs` or `.cjs` file outside the hooks, skill scripts,
short loading files, `dist/`, build settings and fixtures.

## Final steps for the user

These are not slices, and no slice does them:

1. **Publish 4.0.** A release pull request bumps the version and rebuilds `dist/`.
   Publishing needs separate approval. Slices 19 and 20 change nothing members see, so
   the release may come before them.
2. **Turn things on for this PC:** provider readings, starting at login, then phone
   access.
3. **Check what tests cannot.** Pair a real phone through Tailscale and answer a
   question. Sign out of Windows and back in. Compare each provider's reading with the
   provider's own screen. Antigravity needs this most, because its fields are not
   documented.

## Considered and set aside

- **Building at install time.** npm can build a Git package, but it would download
  hundreds of packages onto each member's machine and run their code there.
- **Running TypeScript directly.** Node.js refuses to strip types under
  `node_modules`, which is where pinned `npx` puts Upshot.
- **Rebuilding `dist/` in every slice.** Parallel slices would conflict on files that
  nobody can merge by hand.
- **Provider sign-in tokens** for quota. The providers' terms do not allow it.
- **WebSockets.** Updates go one way. An event stream with ordinary posts is simpler
  and reconnects by itself.
- **A replay log for missed events.** Sending current state again is smaller than
  proving that a replay is complete.
- **Telling phones from the PC by address or header.** Both arrive from loopback, and a
  header rule fails open when it is forgotten. A second listener does not.
- **Queuing replies on the phone.** A reply sent hours later could answer a question
  that has moved on.
- **Push notifications, merge approval and start buttons** are not in 4.0.

## Risks

- **Slices merge without hands-on testing.** Built-file journeys, the Gemini reviews
  and the opt-in name until cutover limit what a mistake can reach. The final steps
  list what only a person can check.
- **Claude's `/usage` text can change.** The strict parser then shows "no reading". It
  never shows a wrong number.
- **Tailscale Serve's forwarded request is only partly documented.** Its identity
  headers are. The exact `Host` it passes is not. The check fails closed, and pairing a
  real phone is a final step.
- **The server is one more thing running all day.** Slice 15 reports its memory and
  processor use at rest. Aim for under 150 MB and no measurable load with no page open
  and quota off.
- **Cutover is large.** Most of it is deletion, the views are already in use behind
  `next`, and the upgrade and return tests run against v3.5.0 itself.
- **Antigravity and thread title work is planned too.** Those plans edit skills,
  provider pages and `PRIVACY.md`. Slices 1, 17 and 18 rebase on whatever has merged.
