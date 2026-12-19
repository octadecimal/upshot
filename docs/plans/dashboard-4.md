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
  more once the server runs all day and accepts input, so 4.0 uses no cookie.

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
- **SQLite.** Questions, replies, comments, read marks, devices and collected quota
  share one database, through `node:sqlite`, which the learning store already uses.
  A transaction is what lets a command and the server share one record without a
  race. Slice 2 owns the database module, and each area numbers its own migrations,
  so slices that merge side by side cannot claim the same schema version.
- **Snapshots run in a worker thread.** Today's builder runs Git with
  synchronous calls, which would freeze every open page while it works.
- **The client holds one live copy of server data**, filled by the event stream.
  Contracts, not raw records or file paths, cross the network.

The engineering rules are in
[engineering principles](../engineering-principles.md).

### How built files reach members

Built files are committed on `main`, in `dist/`, but only at four kinds of
moment: Slice 1 (the proof), the milestone in Slice 7, the cutover and
conversion slices (17, 19 and 20), and every release from 4.0.0 on. Every other
slice leaves `dist/` alone. Slices that run in parallel therefore never conflict
on it, and each commit on `main` can run.

Evidence, gathered on Dec 19, 2026:

| Question | Finding |
| --- | --- |
| Can each host install from a separate release ref? | Claude Code can: `octadecimal/upshot#v3.4.0` installed 3.4.0 in an isolated config folder. Codex 0.179.0 can: `--ref v3.4.0` did the same. Antigravity 1.6.1 installs only from a local folder, so it needs a checkout of that ref |
| Why not use a release ref, then? | Claude marketplaces, Codex clones and Antigravity checkouts follow `main` today. Each member would have to move, and each pinned `npx` commit would need a twin on another branch |
| How big is a readable build? | A trial without minification, split into modules, gave 2.0 MB for the server (Fastify, Zod, a Markdown parser and today's snapshot code) and 1.3 MB for the client, about 440 KB and 280 KB compressed. Only React DOM is over 256 KiB: one module of 550 KB |
| How much does Git grow? | In a trial of the minified form, about 0.5 MB for the first build, then about 6 KB for each small rebuild after packing. Slice 1 measures the readable form |
| Is a build repeatable? | Two builds on one Windows machine were identical. Windows against Linux is not proven. Slice 1 proves it |
| Would `npx` install development packages? | Yes, if the root `package.json` had a `build`, `prepare` or install script, or `workspaces`: npm 11 then installs every development package first. The toolchain therefore lives in `app/`, and the root file stays free of scripts and dependencies |

**Readable and small enough.** Anthropic's plugin checklist asks for at most 512
files, each under 256 KiB, and for readable source instead of minified code.
Crossing either limit holds a submission for a reviewer. It does not block it.

- `dist/` is not minified. It is split into modules below 256 KiB, with names that
  do not change from build to build. The server compresses files as it sends them.
- Two files join `tests/baseline-line-hashes.txt` on the package test's list of
  large files: the React DOM module, which no bundler can split, and
  `app/package-lock.json`, about 277 KB with the lint and browser test tools.
  Minifying React DOM would meet the size limit and hide code from the scan, which
  is worse.
- A package test holds the file budget: `dist/` at most 40, `app/` with its tests at
  most 450, and 800 in all. The user chose 450 and 800 on Dec 19, 2026. A directory
  submission past 512 files waits for a reviewer and is not blocked. A slice that
  would pass a limit merges or removes files. Raising a limit needs the user's
  review.
- The ZIP for OpenAI's directory leaves out `app/`, because the built files in it are
  readable and run without it. No Markdown page links into `app/`, or the ZIP would
  hold a dead link.

`dist/build.json` records a build ID, a version, a `ready` mark, a hash of the
source, and a hash of each file. CI checks:

| When | Check |
| --- | --- |
| Every run, also on `main` | Each file in `dist/` matches its hash, and nothing else is in the folder |
| A pull request that changes `dist/` | It equals a fresh build of the pull request's own head commit, not of the merge result. A hand edit fails |
| A pull request that changes the version in `package.json`, once `ready` is true | `build.json` has the same version, so the release had to rebuild |

`main` never compares `dist/` with its own source, so a rebuild that merges beside
another slice leaves `main` green and `dist/` a little behind. That is allowed
until the next rebuild.

**Releases before the cutover.** Until Slice 17, `ready` is false and the version is
`4.0.0-preview.<slice>`. A 3.x release then changes nothing in `dist/`. It ships the
last preview build, which only `dashboard next` starts, and which says that it is a
preview. Slice 17 sets `ready`. From then on the next release from `main` is 4.0.0.

A skill or reference must not rely on a command that `dist/` does not hold yet,
which is why Slice 18 comes after the cutover.

**Fallback.** If Slice 1 cannot make the build repeatable on both systems, CI on
Ubuntu becomes the one builder and a contributor commits its artifact. Nothing else
changes. If committed files fail in some other way, built files move to a `release`
branch. That changes how members install and what the `npx` job pins, so Slice 1
stops there and this plan is revised before another slice starts.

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
`askedAt` and `answerIn` (`dashboard` or `chat`). Its state is one of these:

| State | How it gets there | Where it shows |
| --- | --- | --- |
| `open`, with no reply | Asked, or revised | Needs you. The Timeline says "Waiting on you" |
| `open`, with a waiting reply | The person sends a reply | Your replies. The Timeline says "Reply not read yet" |
| `answered` | The agent picks the reply up | Your replies |
| `withdrawn` | The agent drops it, or says it was answered in chat | Your replies, if a reply was waiting |
| `dismissed` | The person dismisses it, for example when its agent is gone | Nowhere. The agent's next `take` says so |

Only an open question can be revised. Revising the text, detail or options raises
the revision, and a waiting reply to the old revision becomes outdated.

**Plan version.** A plan can exist on the default branch and, changed, in a linked
Git worktree, which is where Upshot writes new plans. Each version has a source:
`default`, or the worktree's ID with its branch name. Slice 2 says which versions
are listed.

**Reply and comment** share one record:

| Field | Meaning |
| --- | --- |
| `id` | Made by the client, so sending twice saves once |
| `target` | One question at one revision, or one paragraph of one plan version |
| `body` | A chosen option, a note, or both. At most 4,000 characters |
| `state` | `waiting`, `picked-up`, `done` or `outdated`, with a time for each change |
| `from` | The PC, or the paired device's name |
| `delivery` | Only `checkpoint` in 4.0. Waking an agent later adds a value here and changes nothing else |
| `result` | The agent's one-line outcome, or "Closed by you" |

A paragraph is known by its heading path, a number for a repeated heading, the hash
of its text, and a number when the same text repeats under one heading. A short
excerpt is kept to show later.

A state moves from waiting to picked up to done, or from waiting to outdated,
inside one transaction. Picking up takes the reply once. An edit names the
version it saw, and the loser gets a typed conflict. No record can carry a
command to run.

**Agent commands.** The same local commands work in every host, with or without
T3, and whether or not the server is running:

```text
upshot inbox ask      put a question up
upshot inbox revise   change it, which raises its revision
upshot inbox take     pick up waiting replies to your questions, or comments on
                      a named plan; --wait N keeps looking for up to 9 minutes
upshot inbox finish   mark what you took as done, with a one-line result
upshot inbox withdraw drop a question, or say it was answered in chat
```

Each prints JSON and has distinct exit codes for "nothing waiting", "conflict"
and "not allowed". `--wait` lets a running agent pause on a question cheaply.
Once its turn ends, the agent reads the reply when its session next runs, and
the screens say so.

**Session key.** One key stands for one agent session. The session's first `ask` or
`take` writes a random key to a file in Upshot's private folder and prints the file's
path. Later commands name that file with `--key`, so the key itself is never in a
process list. The database stores only its hash. A session may revise, take from and
withdraw the questions its key asked, and finish the replies and comments its key
took. The key keeps sessions from mixing up their work. It is no defense against
another program of the same user.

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

**Sign-in without cookies.** A browser sends a cookie to every port of a host, also
on the Tailscale name, where a person may serve other things. Page storage belongs
to one scheme, host and port. So each client keeps a random token in storage and
sends it in a header, and reads the event stream with `fetch`, which can send one.
The server keeps only a hash. No page elsewhere can make a browser send the token.

- **PC.** The command creates a single-use ticket that lasts 30 seconds and opens the
  browser with it in the URL fragment, which browsers do not send. The page removes
  it from the address, then trades it for a token. PC sign-ins live only in the
  server's memory, so each one ends when that server process ends. The person opens
  the dashboard again with the command, or with Slice 15's Start menu entry.
- **Phone.** Pairing gives a token that the PC can remove at any time and that ends
  after 30 days without use.

**Proving which server answers.** The installation has a private key in its private
folder. A server proves itself by signing a random challenge together with the
address it serves. The command checks this before it opens a browser. A page, which
got the public key at sign-in, checks it on every reconnect, before it sends the
token or any text. If another program took the port while a tab was open, the page
sends it nothing and says that it found a different server.

| Threat | Defense |
| --- | --- |
| A hostile web page | It has no token and cannot make the browser send one. Exact `Host`, `Origin` and `Sec-Fetch-Site` checks, JSON bodies only, no cross-origin headers, and a content policy with no inline script and no framing back that up |
| DNS rebinding | The PC listener answers only to `127.0.0.1:<port>`, and the device listener only to its Tailscale name. Any other `Host` gets an empty refusal |
| Another local program on the saved port | The proof above. If the port is held at start by a program that cannot give the proof, the server moves to another port, keeps it, and ends every sign-in made through the old one. When it was the device port, phone access also turns off until the person turns it on again |
| Another user of this PC | Files and folders are private, and both listeners need a token or a live pairing code. Not defended: while the server is stopped, that user can take the saved port. If this person then loads the old address, the false page is that site to the browser. It can read a phone's token or leave code behind that reads the next PC sign-in. The guide says not to turn this on for a PC shared with people you do not trust |
| A program running as the same user | Not defended: it can already read and change the files, as in 3.x. The privacy page says so |
| Other devices on the tailnet | Network membership grants nothing. A request needs a paired device's token. As a second check, the login that Serve adds must be the one that owns the PC. Serve removes a client's own identity headers and adds none for tagged devices or Funnel, so those requests are refused |
| Forged Tailscale headers | Any local program can send them straight to the device listener. That passes only the second check. It still needs a token, or the code while one is shown. What forgery can do is use up the tries for a code |
| Guessing the pairing code | Six characters from a 32-character set, about a billion codes. One active code, two minutes, one use, and constant-time comparison. Five wrong tries cancel it, and the PC says so and offers a new one. With no active code the pairing route does not answer |
| Funnel makes the port public | The server checks at start and every minute. A public port, or a status that is missing, late or unreadable, closes the device listener until a check passes |
| A stolen phone | Removing the device on the PC ends its stream and refuses its next request at once. The phone keeps one day of list data and no plan text |
| Replay | Tickets and pairing codes work once. Tokens are bound to one listener. A repeated write ID returns the first result |
| Script injected into the page | It could read the token, so the content policy and safe rendering matter. Plan text renders from a parsed tree: no raw HTML, no remote images, and only `https` links, which show their host |
| Prompt injection | The meaning rule above, fixed record types, no command field, and labeled quoting |
| Too much input | 64 KB bodies, limits on each field, 20 streams, 200 open questions per project, and a rate limit on writes |

**Outside programs and requests.** The server starts only programs in an allowlist:
Git, as today, the three quota commands in Slice 6, Tailscale in Slice 16, and the
Windows programs that Slices 6 and 15 name by their full path in the system folder.
Each starts without a shell, with a deadline, in a private empty folder, with input
Upshot wrote. The server itself makes one kind of request: Slice 16's check of its own
Tailscale address. Logs hold event names, counts and error codes, never question text,
replies, plan text, tokens, codes or addresses.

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
- A slice with an open question reads as waiting from `askedAt` until pickup, with the
  labels in [Contracts](#contracts). Branch names and "blocked by" labels stay out of
  slices, because no data supports them.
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
  preview with demo data, never with the user's: the development page until Slice 4,
  then `dashboard next --demo`.
- Screens match their study screens at 360, 390 and 430 wide on a phone, and at
  1100 and 1440 on a desktop. Captures beside the study go in the pull request,
  with each difference explained. The study's dashed study controls are not part
  of the product.
- The two study files in `mockups/dashboard-4/` are shared. A slice that writes its
  summary drops its own `Mockup:` line and leaves the files. Slice 17 deletes them.
- Keyboard use, focus, names for assistive technology, measured contrast, 44px
  phone targets, 16px phone inputs, reduced motion and large text are tested, with
  an automated accessibility check in each browser journey.
- No folder is named `hooks`, because the package checks treat one as host hooks.
  A React hook is a `use-` file beside the feature it serves.
- Its own documentation, its part of `PRIVACY.md` and the out-of-the-box run
  change in the same pull request.

**Order.** Each wave can start when the one before it has merged what it names:

| Wave | Slices |
| --- | --- |
| 1 | 1 |
| 2 | 2, 3 |
| 3 | 5, 6, 12, 15 |
| 4 | 4 |
| 5 | 7, 8, 10, 11, 13, 14 |
| 6 | 9, 16 |
| 7 | 17 |
| 8 | 18, 19 |
| 9 | 20 |

Slice 4 joins the live data to the shell before any screen starts, so each screen
slice adds only its own files.

**Milestone.** After Slice 7 the new server runs beside 3.x and shows live work
and quota in the new shell, from the installed plugin.

**Shared files.** Auto-merge does not need a branch to be up to date, so two slices
that pass alone can still break each other. Each shared file therefore has one owner,
and the owner leaves a separate empty module for every later slice to fill.

| Surface | Owner | What others do |
| --- | --- | --- |
| `dist/` | 1, 7, 17, 19, 20 | These never run at the same time. No other slice commits it |
| `tools/upshot.mjs` | 1, then 17 | Slice 1 sends `dashboard next`, `inbox` and `quota` to `dist/`. A command that the build lacks says so |
| `app/shared/` contracts | 2 | One file per area. Others add optional fields to their own area |
| Database module, change signal | 2 | Each area adds its own numbered migrations |
| Server routes and commands | 3 | It creates and registers an empty module for each area: quota, inbox, settings, startup, devices |
| Navigation, screens, shared components, reply state marks | 5 | It creates and registers a placeholder for each screen. A component that two screens need goes in here, or stays in both |
| Joining live data to the shell | 4 | Screens read through its store |
| Questions, replies, comments, read marks: rules, routes and the `inbox` section | 12 | 13 and 14 add only screens |
| Settings frame, and the Startup section | 11 | 15 provides the startup service. 16 adds the Devices section after 11 |
| `PRIVACY.md` | 1 | It adds a 4.0 heading with an empty part per area. The date line holds only a date and a short phrase |
| `tests/out_of_box.py`, the CI file, the file budget | 1 | Tests are found by folder, so later slices edit none of them, except to name a program they start |

**Independent Gemini review** before merge: Slices 1, 3, 6, 12, 15, 16 and 17.
They hold the packaging, sign-in, program starts, the claim race, the login
entry, phone access and the switch that reaches every member. Other slices follow
the usual review rules. On a quota warning, stop and use a separate Claude
reviewer. Never spend credits.

## Slices

### Slice 1: Toolchain and packaging proof

- **Status:** merged in #246
- **Merge:** on green

Added the TypeScript project in `app/` with its lint, type, unit and browser checks, and its
committed build in `dist/`. `upshot dashboard next --version` runs that build from Claude
Code, Codex, Antigravity and `npx` layouts with only Node.js, Python and Git present. The
build is identical on Windows and Ubuntu, so built files stay committed on `main` and the
fallback is not used.

Rules:

- `npm run build` in `app/` writes to the ignored `app/.build/`. `npm run build -- --dist`
  replaces `dist/`, and only Slices 7, 17, 19 and 20 and releases from 4.0.0 on commit it.
- Set the preview number, and later `ready`, in `app/build/release.ts`.
- `app/` has the layers `shared`, `demo`, `client`, `server` and `cli`. An area is a folder
  inside one, and others import it only through its `index.ts`. `app/build/boundaries.ts`
  holds the rule and its table.
- Only `app/server/programs/index.ts` may start a program. A built module that does is also
  named in `MAY_START_PROGRAMS` in `tests/built_files.py`.
- A package whose code is bundled is listed with its license in `app/build/packages.ts`.
- Every built module sits directly in `dist/`, so `import.meta.dirname` is the build's folder
  in each of them.
- `app/client/setup.ts` stays the first import of the client. It turns off Zod's code
  generation, which the content policy blocks.
- Unit tests are found in `app/tests/unit/` and browser journeys in `app/tests/journeys/`. A
  journey marked `@smoke` also runs on Windows.
- `createServer` in `app/server/index.ts` has no sign-in or request checks. No command may
  start it until Slice 3 adds them.

### Slice 2: Contracts, data core and demo data

- **Status:** merged in #249
- **Merge:** on green
- **Depends on:** Slice 1

Added the contracts in `app/shared/`, a data core in `app/server/` that turns today's dashboard
files into typed sections, and invented data in `app/demo/` for both studies. A worker runs the
3.x snapshot library, so Git never holds up the server. The core watches for changes, keeps the
last good section when a worker fails, reads the whole text of every plan version, and marks
quiet tasks. `dashboard publish` takes a `--note`, and Upshot 3.5.0 accepts the stored record.
Nothing starts the core yet.

Rules:

- `openDataCore` in `app/server/data/index.ts` opens everything, and whoever opens it also
  closes it. Slice 3 does that when the server starts and stops. `openDemoCore` gives the same
  interface over a demo scenario whose clock stands still.
- State reaches a page only through `SectionStore.set`, which checks the contract, drops unknown
  fields and sends nothing when the content is the same. Set a section again after
  `database.watch` reports a change to the area it comes from.
- Each area adds its migrations to its own file in `app/server/database/migrations/`. Add a step
  at the end of the list, and never edit, move or remove a released one.
- Write to the database only through `write(area, ...)`, which is what tells other processes.
  `DatabaseRefused` with the reason `newer` means that the file was left as it is.
- The 3.x libraries are imported only through `app/server/library/index.ts`. They become the
  built file `library.mjs`, the one module that may start Git.
- `app/server/builder/`, `app/server/plans/` and `app/server/library/` run in the worker, apart
  from pure helpers. An error in the worker answers without its text, which may hold a path.
- Text that an agent wrote goes through `pathRemover` in `app/server/builder/projection.ts`
  before it is in a section. A new text field needs it too.
- A worktree's version of a plan that already reached the default branch, for example by a squash
  merge, is not listed.
- The demo's plans are Markdown that the real reader reads, so a new screen's state is added to
  the plan texts and lists in `app/demo/`, not to a copy of a section.

### Slice 3: Server and PC sign-in

- **Status:** merged in #248
- **Merge:** on green
- **Depends on:** Slice 1

`upshot dashboard next` starts this person's one server, makes it prove itself and opens a
signed-in page. `--no-open` prints the link, and `status`, `stop` and `sign-out` manage the
server. Every request passes one layer of checks before any route. The server opens the data
core from Slice 2 when it starts and closes it in its clean stop. No route shows that data yet.

Rules:

- An area fills its own `app/server/<area>/index.ts` and `app/cli/<area>/index.ts`. The lists
  that register them do not change.
- Make a route with `route` in `app/server/http`. It needs a session and is PC only unless it
  says `audience: "pc-and-phone"`. Only proving, signing in and Upshot's commands use
  `routeWithoutSession`. Refuse with a `Problem`, whose message the person may read.
- The page calls the server only through `ask` in `app/client/connection`, which checks the
  proof before each request. Save data in the browser under a name that starts with
  `upshot.`, so that a sign-out deletes it.
- `SESSION_ENDED` and `SIGNED_OUT` in `app/shared/sign-in.ts` differ: only the second clears drafts.
- An area gets the open database as `data.database` and the sections as `data.sections` in its
  `AreaContext`. Only `startServer` opens and closes the core. `run` in a proof is the same ID
  as `runId` in the server's section and stream.
- Give the stop each thing to close with `stop.add("streams" | "writes" | "database", close)`,
  also for a write that begins while the server stops. A whole stop takes less than five seconds.
- Once a stop begins, every request gets status 503 with the code `SERVER_STOPPING`. A page
  treats that as unreachable, and a command waits for the next server.
- A proof holds for one connection. A command sends its key only over the `Loopback` that
  carried the proof, and never opens a second one for it.
- A server's process finds the command's home folder through `homedir()`. Start one only with
  `startServerProcess`, and give a test its own home folder.
- When a start can fail for a reason that a person can act on, give it a code in `EXIT_CODES`
  and a message in `app/cli/next`.
- Files go in `openPrivateFolder`. SQLite holds `server.lock` while a server runs, so a crash
  leaves no stale lock. Never replace that file.
- Only `app/cli/loopback` may call a server, and it takes a port and no host. Only
  `app/server/port` may open a connection from the server, to see whether a port is taken. Log
  event names, counts and codes only.
- A process test uses `Installation` in `app/tests/journeys/built-server.ts`, which has a home
  folder of its own.

### Slice 4: Live stream and connection state

- **Status:** merged in #256
- **Merge:** on green
- **Depends on:** Slice 2, Slice 3, and Slice 5

The page runs on the server's data through `GET /api/events` and says plainly when it cannot.
While the server is away the app stays on the page, with the last data and its time, which the
browser keeps for one day. `upshot dashboard next --demo` runs the same server over invented
data in a temporary home. The manifest is on both listeners, and the service worker waits for
the device listener of Slice 16.

Rules:

- A screen reads data through the hooks in `app/client/data/index.ts`. Each gives a whole section
  or null, and draws again when that section changes. A screen opens no stream and has no timer.
- A screen writes with `ask` from `app/client/connection/`. Trouble with the connection shows on
  the page by itself. Only a `refused` problem is for the screen, with the server's code and words.
  A change shows when the stream brings it, not when the request ends.
- While the server is away, the hooks give the last data. Send nothing while `useIsConnected` is
  false: keep what the person typed and say that it waits.
- Ages count from `useNow`, the server's clock, which stands still in the demo. What runs is
  drawn up to `useDataTime`, so that it stops growing while the server is away.
- Everything that the browser saves has a name that starts with `upshot.`, so that a sign-out
  deletes it. The last data is `upshot.last-data`. A new kind of section stays only in the
  page until `saved.ts` names it, and no plan text goes in there.
- A section goes to the page when the server calls `sections.set`. A server area needs no code of
  its own for the stream. `maySee` decides which sections a phone gets.
- The page never reloads by itself. Use `loadNewVersion` from `app/client/page/` for a reload that
  the person asked for, because it gets the new service worker first.
- Slice 16 starts `createServer` with `listener: "phone"`. That alone gives out the service worker,
  which the page then registers, and the words for a phone. Its sessions set `audience` to
  `"phone"`, and they implement `isOpen` and `onEnd`, which close the stream when a device is removed.
- The service worker keeps the files that `build.json` lists under `client/`, and answers nothing
  under `/api/`. Keep it so when it learns something new.
- A server area takes the time from `now` in its context, which is the demo's clock in the demo.
- Journeys over invented data use `demo` and `startDemo` in `app/tests/journeys/demo-site.ts`. A
  test changes a section with `demo.data.sections.set`, and the open page follows.

### Slice 5: App shell and shared components

- **Status:** merged in #251
- **Merge:** on green
- **Depends on:** Slice 2

Added the phone and desktop frames, the theme and the shared components, inside Slice 3's
sign-in gate. Every screen has its own address and a placeholder in its own folder. The
project, plan, worktree, slice and open sheet live in the address, so Back, a reload and a
copied link work. The built page shows invented projects from `demo.json`. The browser's own
`<dialog>` and `popover` took the place of Radix, which is no longer a dependency.

Rules:

- A screen is a component in its own folder under `app/client/`, drawn inside `Screen` from
  `app/client/frame/`. The shell has the address, the parent for Back and the navigation of
  every screen already, so a screen's slice fills its folder and edits no shared list.
- Links come from `linkTo`, and `useParameters` reads what the address names. A selection that a
  person may share or go back from goes in the address, through `Params`.
- Screens read data only through the hooks in `app/client/data/index.ts`. Slice 4 puts live data
  into `store.ts` with `replaceAll`, deletes `data/demo.ts` and `app/build/demo.ts`, and adds its
  states to `Connection`.
- A control, mark or state that two screens need goes in `app/client/ui/` and into
  `app/client/gallery.tsx`, which is checked at every width. `npm run dev` shows it at
  `/gallery.html`.
- A modal is `Dialog` or `Sheet`, and a small panel is `Popover`. A sheet that Back closes uses
  `useSheet`. None of them adds a style element, which the content policy would block.
- The theme has only colors with a meaning, and a test measures their contrast. Tailwind's own
  palette is off, so a class such as `bg-slate-900` does nothing.
- A phone is what `PHONE` in `frame/links.ts` says, and the `phone:` variant has the same words.
  Below 1400px the `compact:` variant leaves out words in the desktop's bar.
- Tests use `expectSound` in `app/tests/journeys/checks.ts` for accessibility and sideways scroll.
  Its `test` fails on anything the page reports, such as a content policy error.
- `needsYou`, `bindingWindow` and `findVersion` in `app/shared/` decide what counts, which limit
  binds and which plan version a link means. No screen decides that again.

### Slice 6: Quota collection

- **Status:** merged in #255
- **Merge:** on green
- **Depends on:** Slice 2, Slice 3

With an opt-in for each provider, the server reads the remaining quota through `codex app-server`,
`claude -p /usage` and `agy usage --json`. `upshot quota` and `upshot dashboard next quota` have
`status`, `enable`, `disable` and `read`, and `read` prints pools, observations and costs for the
routing selector. A reply in another form gives no reading and a reason. A Claude run that cost
something turns its reader off.

Rules:

- Only `runProgram` in `app/server/programs` runs a provider's program: without a shell, with an
  environment that the caller lists, and with a signal that ends the whole process tree.
- A reader is off until the person turns it on. Nothing else may start a provider's program, and a
  demo never does: check `data.isDemo`.
- Read quota through the section `quota`. `poolState` in `app/shared/quota.ts` names the window that
  binds, and `describeReaderProblem` puts a reader's problem in words. `readers` is optional there.
- `GET /api/quota/readers` has each reader's scope and the answer about Claude's credits with its
  date. `POST /api/quota/enable` refuses with `scope-needed` when the person must choose a scope.
- Listen to the section store only while a page is open. The collector reads every minute while
  `sections.isFollowed` is true.
- A new limit, field or window needs a reader change. Never turn an unknown one into a number, and
  never turn a missing reading into zero.
- A pool's cost comes from its provider's 3.x rule. Null means unknown and is never read as included.
- What is known about credits belongs to one scope and counts only while its reader is on. Turning a
  reader off keeps only the person's answer about Claude, which counts again once the reader is on.
- A reading or an answer from after `now` has no age. It is not fresh and proves no cost.
- Give a new window its length and check its reset with `canReset`. One stored value that cannot be
  used must never keep the other readings from the section.
- `findProgram` accepts a `.cmd` file only when the whole file is one that npm writes.
- Test a reader with `fakeProviders` in `app/tests/unit/provider-fixture.ts`. Commit only invented
  samples, and never call a real provider.

### Slice 7: Running work and quota screens

- **Status:** merged in #261
- **Merge:** on green
- **Depends on:** Slice 4, Slice 6

Members can start the new dashboard beside 3.x from the installed plugin with
`upshot dashboard next`. Running lists quiet tasks, then running ones, then slices that wait
for an answer. Quota has a card for each provider, with what is left of each limit, when it
resets, and why a pool cannot run. The desktop's bar lists the running tasks and has a meter for
each pool at the limit that binds. A provider that is off shows the command that turns it on, on
the PC only. `dist/` holds preview 7.

Rules:

- Say that nothing runs only when every project was read completely, none is old, and no task
  lacks a recent report. `runningWork` in `app/client/running/tasks.ts` gives what is missing.
- A task that waits for an answer still runs and is counted. It is never called quiet.
- What a pool shows comes from `limitOf` in `app/client/quota/pools.ts`, which joins `poolState`
  and `bindingWindow`. A number from an old reading has a mark, and a missing one is a dash.
- `windowName` in `app/shared/quota.ts` names a limit, for the page and the commands.
- `providerOf` in `app/shared/timeline` names the provider of a task on every screen. Only a slice
  without a task goes by its question.
- The desktop's bar stays one line at 1100 and wider. A journey checks it with six pools from 1250.
- Until Settings can turn a reader on, the page gives only the command. Slice 11, or the one
  that adds the control, changes `app/client/quota/reader.tsx`.
- A journey over invented data that checks for errors on the page uses `watched` in
  `app/tests/journeys/demo-site.ts`, which closes the page before its server stops.
- `beside-processes.spec.ts` runs both servers from a copy of the tracked files. Keep it until
  3.x is gone.
- `app/build/client.config.ts` splits the page's own code into `base.js`, `plans.js` and `app.js`,
  each under 256 KiB. `base.js` imports no screen. `dist/` now holds 40 files, which is its limit,
  so a slice that adds a built file joins two others or asks the user.
- `tests/built_files.py` reads text. Declare there the exact text that names a program, also
  when nothing starts it.

### Slice 8: Desktop Timeline

- **Status:** merged in #259
- **Merge:** on green
- **Depends on:** Slice 4

The wide page has the approved Timeline over live data: plans, slices, tasks and ad-hoc sessions
in rows, with one grid, one header and one meaning per mark. Its rules are a typed model in
`app/shared/timeline/`, ported from 3.x with the test cases. The browser places the bars from
times in their styles, so a moment that passes draws no row again. A phone keeps its placeholder,
and a selection marks its row or milestone until Slice 9 adds the inspector.

Rules:

- `app/shared/timeline/` decides what a project's history means, and a screen only draws it.
  `timelineOf` gives a project's whole history, `viewOf` what a choice shows of it, and neither
  knows the time. `summaryOf` has the counts, the attention list and the latest merges for the
  inspector's overview. An open span ends at `Infinity`.
- The selection is in the address, and `useSelection` in `app/client/timeline/selection.ts` is the
  only way to read or change it. A slice is `slice=sync/3`, as on every screen. Anything else is
  `item=`, with `plan:sync.md`, `task:<id>`, `milestone:<id>` or `sessions`. The first selection
  adds one entry to the history and a later one replaces it, so one step back leaves them all.
  A name that the project no longer has stays in the address and marks nothing.
- `useView` holds the range, an own window, the zone, the order, the color and Merged for each
  project while the page is open. A window is never in the address. `windowOf` turns the range or
  own window into times, and `panned` and `zoomedTo` change it. `null` means that it is live again.
- What changes with time reads the moment through `useMoving` with one plain value, inside
  `MovingWindow`. `useNow` in a row would draw that row every ten seconds. A journey counts this
  with 200 slices.
- A mark stands at a time through `usePlace` and `timeline.css`. A bar without an end stops at
  `useDataTime`, and its cap rests while the server is away.
- Stripes mean waiting, a cap means that a bar grows, an outline means that no task was recorded,
  and a low bar failed. A color never says this alone. A new state needs a shape or a word too.
- Rows get no callback. One listener on the chart reads `data-select` and `data-toggle`, so a new
  control in a row names what it does with one of them.
- Escape closes one thing. The chart takes it only while no popover or dialog is open, the focus
  is in the chart or nowhere, and a drag or an own window is there to end. It then calls
  `preventDefault`, and the inspector must look at `defaultPrevented` before it closes.
- Which rows are open stays in the chart's own state until the page leaves the Timeline. A task that
  becomes the selection opens its slice's row or the ad-hoc group once. The person can close it
  again, and the task stays selected.

### Slice 9: Timeline inspector and phone Timeline

- **Status:** merged in #263
- **Merge:** on green
- **Depends on:** Slice 8

The inspector beside the desktop's chart explains what is selected: a slice, plan, task, milestone
or the ad-hoc sessions. Without a selection it counts what goes on right now and names what could
not be read. A phone has its own Timeline over every project, a sheet for a slice, and a screen for
it at `/slice`. A slice that waits on the person links to its question on each of them.

Rules:

- The selection in the address is all that decides which card or sheet is open. Nothing is pinned.
  Closing a card takes the selection away and keeps the place on the page. `subjectOf` in
  `app/client/timeline/subject.ts` says what a selection means, and `gone` is a name that the
  project does not have. A new kind of selection needs a card there.
- Where a phone's address shows every project, `of` names the project of the selection. With
  `project` in the address it is left out.
- A sheet opens as a new entry in the history, and `useLeaveSelection` goes back from it, so Back,
  Escape and its button do the same. A sheet that a link opened goes from the address instead.
- Besides the selection, the inspector remembers one thing: whether it is hidden. `useInspectorShown`
  in `view.ts` holds that for every project while the page is open, and nothing is saved. The phone's
  range and Merged are beside it, in `usePhoneView`.
- `useZone` in `view.ts` is the zone of every time on the phone's Timeline, its sheet and the slice
  screen. A setting for the zone changes that one function.
- `card.tsx` has the parts that explain a slice. The inspector, the sheet and the slice screen share
  them, so a new fact about a slice goes there once. They follow the clock, and no row uses them.
- `rightNow` counts for the overview. A count that rests on something missing is "at least", and one
  that nobody could read is unknown, never 0. Each gap is named beside the counts.
- `openQuestions` decides what an open question needs next. What its slice waits for uses the same
  replies, so a card and its bar agree.
- A slice whose one task has its title shows that task in its own row (`foldedTask`). A selected task
  without a row of its own marks that row.
- A finger that moves across the phone's rows reads a time, and one that moves up or down scrolls.
  `touch-action` on `[data-rows]` decides it, so nothing in a row may set one that allows `pan-x`.
- Focus goes to the inspector only when the control that had it is gone.

### Slice 10: Overview, List, Board and Graph

- **Status:** merged in #257
- **Merge:** on green
- **Depends on:** Slice 4

Added the overview of all projects, List, Board and Graph, the card of one slice, and the
phone's Plans with its strip of recent work. They keep what the 3.x views show, and the pull
request compares them item by item. The graph has arrow keys and a list that says the same in
words. The 3.x view tests are ported to `app/tests/unit/plans-*.test.ts`, and
`app/tests/journeys/plans.spec.ts` covers the screens.

Rules:

- The address holds the plan, the slice, `show=merged` and the `status` filter, so a tab, a
  reload and a copied link keep them. What a person searches for is not in the address. List,
  Board and Graph share it for one project until a reload.
- What to show is decided by plain functions in `slices.ts`, `graph.ts` and `work.ts`, which
  have unit tests. The screens only draw it.
- `Workspace` is the frame of List, Board and Graph. It holds the filters, the card and every
  state without slices. A new view of slices gives it `shownIn` and draws the rest.
- A link to a slice inside these views is a `SliceLink`. On a wide page it changes the card
  beside the view, and on a phone it opens the card in a sheet that Back closes.
- The graph is laid out in rem, so it grows with the text. Its lines are hidden from a screen
  reader, so a new kind of link also goes into "Dependencies in words".
- A slice is blocked when it is authorized and not `ready`. `sliceStatus` decides that.
- A missing capacity reading is "No reading", never zero. A worktree never counts as a running
  task.
- An address from a project's data becomes a link only when it leads to `https://github.com`.

### Slice 11: Insights and Settings

- **Status:** merged in #262
- **Merge:** on green
- **Depends on:** Slice 4, Slice 6, and Slice 15

On the PC, Insights shows the learning results, the rules that choose a model, and the model
profiles. Settings has General, Routing, Learning, Providers and Startup. They use the 3.x stores
and checks, so 3.x and 4.0 can be used side by side. When somebody else changed the same file, what
was typed stays, and the person reloads or applies it again. The refresh interval is gone.

`ui-prefs.json` holds only what 3.5 accepts. Plan as the default view is in the app's database,
which wins when both are set.

Rules:

- A settings section is one entry in `SECTIONS` in `app/client/settings/index.tsx`: the `section` in
  the address, a name, a lead and a component. All sections stay mounted, so a draft survives a look
  at another one. Build a section from `Part`, `Line`, `Switch` and `AskedFirst` in `parts.tsx`.
- Read what a section needs with `useAnswer` and show it with `Answered`, which has the words for
  loading, an error, a PC that does not answer, and a device that may not see it. Send with
  `useSending`. A form that two people can edit uses `useDraft` and `SaveBar`.
- `useGeneral` has the zone, the default view and whether lists begin without what is merged. A
  choice on a screen goes before it: in the address, `show` is `merged` or `open`, and without it the
  settings count. A clock goes through `clockTime`, which knows the zone, or takes the zone from
  `useView` or `useZone` in the Timeline. A link that opens a project goes to `useFirstView`.
- A new preference goes in the `preferences` table. `ui-prefs.json` never gets a key or value that
  v3.5.0 refuses. A test runs that version's reader.
- Change a 3.x file only through `app/server/library`, with the revision that the page read. The 3.x
  check has the last word, and a refused save leaves the file as it was.
- `routesOf` in `app/server/listener` lists every route. A route of the settings, the insights, the
  quota or the startup is never for phones, and a test lists them.
- `sections.subscribe` is for a page only, because the quota readers and the look at the files follow
  `isFollowed`. An area of the server that listens uses `sections.watch`.
- The server looks at the settings' files only while a page is open. A new file goes in
  `watchedFiles`.
- The demo's settings are files in its temporary home, written by `app/server/settings/demo.ts`.
- `plans.js` in the build also holds Insights and Settings, so that each file stays under 256 KiB.
  The quota screens link to the Providers section, on the PC only.

### Slice 12: Questions, replies and the agent commands

- **Status:** merged in #254
- **Merge:** on green
- **Depends on:** Slice 2, Slice 3

`upshot inbox ask`, `revise`, `take`, `finish` and `withdraw` let an agent in any host ask a
question, take the answer once and report what it did, with the server on or off. One service
in `app/server/inbox/` holds every rule, and the routes under `/api/inbox/` and the live `inbox`
section offer the same records to the PC and phones. The server outdates or moves waiting
comments as plan versions change. The demo has an inbox of its own. No screen shows it yet.

Rules:

- Every change to a question, reply, comment or read mark goes through `Inbox` in
  `app/server/inbox/service.ts`. It decides in one database transaction, so never check a
  record first and change it in another step. A refusal is a `Refused` with a code from its list.
- `write` wakes every process that watches the area. Look in a `read` first, and write only when
  there is something to change.
- A screen sends the request schemas in `app/shared/inbox.ts` to `POST /api/inbox/send`, `edit`,
  `close`, `dismiss` and `read`. The client makes the ID of a reply, and sending the same one
  again saves it once. An edit names the version that the person saw.
- A refused request answers with a code and a message for the person: 409 for a conflict such as
  `picked-up`, and 503 when nothing was saved. Keep the person's text on the page for both.
- `hasNoResult` says when a reply shows "picked up, no result". `outdatedBecause` says why a
  reply or comment was not used.
- `Session.device` is null on the PC. Slice 16 sets the phone's name there, and a reply then says
  which device sent it.
- The commands print JSON, and exit with 0 done, 1 not saved or failed, 2 wrong call, 3 nothing
  waiting, 4 conflict or 5 not allowed for this key. Agents rely on these, so only add to them.
- Words that a person wrote are printed only under `quotedFromPerson` and `quotedFromPlan`, with
  the limits of a reply beside them. A new field with such words goes there too.
- A session's key is in `inbox-<id>.key` in the private folder. A command takes and prints only
  the path of that file, never the key.
- `take --wait` takes seconds, at most 540, and `--folder` names another checkout.
- A plan version that is missing while its checkout still exists counts as gone only after two
  minutes, so that a rebase or a branch switch outdates nothing. The project's own checkout is
  one too. A version whose worktree is gone counts as gone at once.
- A comment is given up only when the default version is known. `sources.noPlans` in a project's
  section tells "there is no plans folder" from "the plans could not be read".
- `take` looks a comment's own version up, also in another worktree and with the server off. When
  that version cannot be read, the comment stays waiting: it is not outdated and not handed out.
- An agent's text is checked again after paths are taken out of it, because `[path]` can be longer.
  `sliceRefSchema` stays as loose as plan headings are, and the commands check a slice further.
- A demo server passes the demo's clock to the inbox. With the real clock, the rule that deletes
  ended items after 30 days would empty the demo.

### Slice 13: Needs you, questions and replies

- **Status:** merged in #258
- **Merge:** on green
- **Depends on:** Slice 4, Slice 12

A person sees what needs them, answers it, and follows the reply until the agent used it or says
why not. A phone has a screen for each of Needs you, a question and the replies. A wide page shows
the same three addresses as tabs of one screen. Drafts are kept in the browser, per question. A
reply now also keeps the words of the chosen option, because a revision may change them.

Rules:

- `situationOf` in `app/client/needs-you/situation.ts` decides what a question's screen shows. Add
  a case there, not in a component.
- The page makes the ID of a reply with the first letter and keeps it with the draft. Keep what is
  sent in the draft before it leaves the page, so that a lost answer never leads to a second reply.
- A draft's name in storage starts with `upshot.`, so that a sign-out deletes it. Nothing else
  deletes text that was not sent, apart from the person and the end of the question itself.
- When the agent or another device was first, the text stays to copy. No screen overwrites a reply
  that the person has not seen.
- The server sets `optionLabel` when a reply is sent or edited. A reply from before has none, and
  the page then says that it was an option of the earlier question.
- A comment is linked as `/plan` with its `project`, `plan`, `worktree` and `comment`, which is the
  comment's ID. The plan reader shows its paragraph.
- A 503 means that the server is away only when its code is `stopping`, or when it has no reason
  that can be read. Any other 503 is a refusal with words for the person.

### Slice 14: Plan reader and comments

- **Status:** merged in #260
- **Merge:** on green
- **Depends on:** Slice 4, Slice 12

`/plan` shows the whole text of a plan on a phone or a PC, with its contents, its progress, the
header of each slice and links between slices and plans. A person comments on a paragraph, edits
the comment while it waits, and sees what became of it. The page names the version shown, says
when its text changed, and marks a proposed plan as read. The text comes from
`GET /api/plan-text`, because the live sections hold only what a list shows.

Rules:

- A plan is hostile text. The reader draws the server's blocks as React elements and never sets
  HTML. A mockup or an image is only named. A new kind of block needs the same care, and a case
  in the hostile plan of `app/tests/journeys/plan-site.ts`.
- Plan text stays in the page. The browser keeps only a person's own unsent comments and, for
  each tab, how far down they read.
- A link to a comment is `linkTo("/plan", { project, plan, worktree, comment })` with the ID of
  the reply. It opens the comment at its paragraph, or at the nearest heading once the text
  changed. An unknown ID opens the plan as if it was not there.
- A comment on a version that is gone shows on the first version of the plan.
- `paragraphId` gives a paragraph's ID in the page. It holds none of the plan's words, so that
  an address holds none either.
- `useDocument` asks for the text again when the plan's `hash` in the live section changes. Each
  change of the text or its marks goes through `keepPlace`, so that the line being read stays.
- An unsent comment keeps its ID until the server has it. Its text leaves the browser only when
  the server has it or the person discards it.
- Replies and comments are sent with `sendWords` from `app/client/sending/`. After a lost answer
  it saves them once, and never replaces words that another device wrote since.

### Slice 15: Always on

- **Status:** merged in #253
- **Merge:** on green
- **Depends on:** Slice 3

`upshot dashboard next startup enable` starts the server at every login on Windows, from a
checked copy of the built files. A small launcher starts it again after a crash, switches to a
newer build at the same address, and goes back once from a build that keeps crashing.
`disable` removes everything and stops the server. `status` and `GET /api/startup` say what is
on, the last crash, and what is missing. Other systems say "not supported yet".

Turning it off tries every part and names the ones that stayed. The entry can also go another
way: on the page, or in Windows. The next server that stops cleanly then removes the copies.

Windows starts it from one value in the person's `Run` key. A test on the CI machine compared the
methods. The `Run` key needs no administrator and keeps every letter of a path. A standard user
was refused a login task from the plain `schtasks` command, and a shortcut in the Startup folder
that the usual script object wrote did not start from a path with letters of another language.

At rest, with no page open, the server used 104 MB and 0.4 % of one processor core with three
projects. The launcher used 65 MB more.

Rules:

- `bringUp` in `app/cli/server` is the only way to start a server or to offer a build to one.
  Only opening the dashboard and `startup enable` call it. Other commands use `findServer`.
- What is installed is `startup.json`, changed only through `changeState` in
  `app/server/installed`, which holds `startup.lock`. Its `current` is the one pointer.
- A link in place of the `versions` folder or of a copy is refused. Nothing behind it is read,
  written or deleted.
- Whoever holds `launcher.lock` starts every next server, and records why it gave up before it
  lets go. No other launcher waits for that lock, and `bringUp` starts one only while it is free.
- `startup.json` can hold a later version's fields and reasons. Keep them, and show a reason that
  this version does not know as `unknown`.
- Delete with `removeFile` or `fs.promises.rm`. On Windows a failing `rmSync` ends the process
  when the path has letters that the system's code page lacks.
- `app/server/installed` and `app/server/launcher` are part of the launcher's one file, so they
  use `zod/mini` and import nothing large.
- A server ends with a code from `app/server/ending`. Stop it with `process.stop` of the
  `AreaContext`. It also prints that code for the launcher, because a stuck worker can keep the
  process alive after everything is closed.
- A data file that is newer, unreadable or unsafe is never blamed on a build.
- `LoginEntry` in `app/server/login` is the adapter for another system. It refuses a home folder
  that is not the account's own, so a test with its own home folder cannot reach the real
  settings. Give a command or `startServer` a stand-in as `login`, and `windowsLoginEntry` a
  stand-in for the Windows tools.
- Only `windows-login-processes.spec.ts` changes real login settings, and only on the Windows CI
  machine.
- `WINDOWS_PROGRAMS` in `tests/built_files.py` lists each Windows program that a built module may
  name.
- `PUT /api/startup` turns the entry on or off and leaves the server that answers running. `restarts`
  says whether it starts again after a crash, which needs the launcher.

### Slice 16: Phone access and pairing

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 4, Slice 11

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/244
(cd8c24eb8c93cf4744823daa5807b603e6ad9c14) on 2026-12-19.

Mockup: [Phone and desktop study](mockups/dashboard-4/5.html), Devices, pairing,
the expired code and removal

**Outcome** A member can pair a phone over their own Tailscale network, use the
dashboard there, and remove the phone at any time.

The slice covers:

- The device listener and its route list, as [Security model](#security-model)
  describes, and `dashboard next phone on`, `off` and `status`.
- Turning access on, from the PC only. Upshot shows the exact change first, then
  runs a fixed `tailscale serve` command for one HTTPS port. It reads the current
  settings, refuses a port already in use, and never runs Funnel or a reset. Turning
  access off removes only that port. When Tailscale is missing, signed out, has no
  HTTPS names, or runs this PC as a tagged device with no owner, the page says which,
  and the PC app works as before.
- **A check of the real path.** Before access counts as on, the server requests its own
  Tailscale address once and reads what arrived at the device listener. Tailscale
  1.106.4's source keeps the original `Host` and adds the login, but its
  documentation does not promise the first. If the name, the login or the proof is
  wrong, access stays off and the page shows what was expected and what came. `phone
  status` runs the check again.
- The Funnel check in the threat table. A failed check retries after 5 and 15 seconds,
  then each minute, with the reason in Settings.
- Pairing with the rules in the threat table, a name for the phone, its token, and a
  list with last-seen times. Only the latest code works.
- Removal with confirmation. It ends the phone's stream within a second, and the
  phone deletes its stored data when it is told.
- The QR code of the address only, drawn locally (design choice 7).
- The Devices section in Settings, and install hints for iPhone and Android in plain
  words.

**Verify** A fake `tailscale` program covers every state: missing, signed out, tagged,
port used, denied, Funnel on, a name change, a status that hangs and one that cannot
be read. A stand-in for Serve forwards with the right name, with a changed `Host` and
without a login, and the check passes only the first. Tests guess codes past the
limit, reuse a code, race two phones for one, pair with no active code, use a removed,
an expired and a PC token on the device listener, send another user's login, no login
and a Funnel mark, forge the right login without a token, and request every PC-only
route. All are refused. A journey pairs, receives a live update, is removed, and shows
the signed-out page. Logs and URLs hold no code or token. No test changes real
Tailscale settings.

### Slice 17: Cutover to the new dashboard

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 7, Slice 9, Slice 10, Slice 13, Slice 14, and Slice 16

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/244
(cd8c24eb8c93cf4744823daa5807b603e6ad9c14) on 2026-12-19.

**Outcome** `upshot dashboard` opens the new app, the 3.x page and its server code
are gone, and a member can return to 3.5.

**Changes for members** Asking for the dashboard opens one live page that keeps its
address. It shows the new Timeline, quotas, questions, plans and settings. Starting
at login, reading provider quota and phone access are each off until turned on.
Projects, history, preferences and learning carry over. The old refresh interval and
staged demo files are gone.

The slice covers:

- `dashboard serve`, `status` and `stop` use the new server, and `startup`, `phone`
  and `quota` move under `dashboard`. `--open` stays. `--synthetic` becomes `--demo`,
  and the old name still works with a notice. `next` goes.
- `serve` first stops a running 3.x dashboard server. The new code reads that server's
  record and sends its keyed stop request, because an installed copy has no 3.x
  scripts to run. If the old server does not stop, it says so and starts nothing.
- `dashboard snapshot` still prints JSON for chat. `--stage` goes, with a message
  that names `serve`. `register`, `publish`, `capacity`, `hooks` and `t3-publish`
  keep their behavior.
- Remove `assets/work-dashboard/`, the staging code, the old API and launcher, and
  the dashboard parts of the mockup preview server. Both of its scripts load
  `tools/dashboard/build-hash.cjs` only to compare dashboard builds, so that use goes,
  then the file. The mockup preview itself keeps working, with its tests.
- Going back: `dashboard phone off`, `dashboard startup disable` and `dashboard stop`,
  then install 3.5, which reads the same files. The install guide gives the steps for
  each host.
- `ready` becomes true in `build.json`. `AGENTS.md`, the contributor guide and the
  repository's release skill say that a release rebuilds `dist/` after it bumps the
  version.
- `docs/work-dashboard.md` is rewritten for the new app, and the old capacity steps
  that it replaces go. The privacy page's 4.0 section joins the main text.
  `docs/install.md`, the README, the site, `AGENTS.md`, the scenarios and the
  directory review text follow.
- New README and site images, captured from demo data by a script.
- The two mockup files of this plan go, with the `Mockup:` lines here and in the old
  Timeline plan that still link them. Git keeps them.
- `dist/` is rebuilt.

**Verify** An upgrade test starts with a home written by v3.5.0 and a running 3.x
server, runs `serve`, and checks that the old server stopped and every project,
preference, capacity reading and observation is present. It runs from the plugin and
from an installed copy. A return test runs v3.5.0's commands and server on the home
that 4.0 used, with Plan as the saved view, and gets the same projects, preferences
and work. A release test bumps the version without a rebuild and fails. Every `plans`
command gives unchanged output on the sample repository. The built package passes the
out-of-the-box run, the `npx` job and the ZIP test. All journeys run against the
built files. A paired phone session answers a question end to end. No link or
document names a removed file.

### Slice 18: Agents ask through the dashboard

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 17

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/244
(cd8c24eb8c93cf4744823daa5807b603e6ad9c14) on 2026-12-19.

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
  before a push, and when a session resumes. The private checkpoint keeps the path of
  the session's key file, never the key.
- The same wording in Claude Code, Codex and Antigravity. Nothing depends on T3. An
  unregistered project, a blocked home folder or an older installed build means chat
  only, with no repeated warning.
- Chat and dashboard together: the first answer wins, and the agent closes the other.
- Meaning: the rule in [Contracts](#contracts), with merge, credit, release and
  permission questions asked as chat only. A comment on a merged or running plan is
  feedback to weigh, not permission to change scope.
- The provider pages use `upshot quota read` first, with its pools and costs as
  printed, then today's steps when it gives nothing.
- A plan waiting for review appears in Needs you until it is read or merged.

**Verify** New behavior scenarios, run in each host that is available, cover an
answer by phone, an answer in chat first, a changed question, an idle session, a
reply that tries to approve a merge or run a command, a missing command and an
unregistered project. Package tests check the links and that no skill treats a reply
as merge or credit approval.

### Slice 19: Plan and routing tools in TypeScript

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 17

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/244
(cd8c24eb8c93cf4744823daa5807b603e6ad9c14) on 2026-12-19.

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

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 19

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/244
(cd8c24eb8c93cf4744823daa5807b603e6ad9c14) on 2026-12-19.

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
- **A sign-in cookie**, also at a name of its own such as `upshot.localhost`. A cookie
  ignores the port, so any program on another port of that name receives it.
- **Keeping PC sign-ins across restarts.** A program that took the port while the server
  was stopped could then use a token it had collected.
- **Minified built files.** They are smaller, but a reviewer or a scan cannot read them.
- **Queuing replies on the phone.** A reply sent hours later could answer a question
  that has moved on.
- **Push notifications, merge approval and start buttons** are not in 4.0.

## Risks

- **Slices merge without hands-on testing.** Built-file journeys, the Gemini reviews
  and the opt-in name until cutover limit what a mistake can reach. The final steps
  list what only a person can check.
- **Claude's `/usage` text can change.** The strict parser then shows "no reading". It
  never shows a wrong number.
- **Tailscale Serve can change what it forwards.** Slice 16 checks the real path each
  time access is turned on, and says what is wrong instead of refusing in silence.
  Pairing a real phone is still a final step.
- **A PC shared with someone untrusted** is only partly protected, as the threat table
  says. A stopped server cannot hold its port.
- **The repository passes 512 files.** By the user's decision of Dec 19, 2026 the
  limit is 800 in all and 450 in `app/`. A directory submission past 512 files waits
  for a reviewer and is not blocked.
- **The server is one more thing running all day.** Slice 15 reports its memory and
  processor use at rest. Aim for under 150 MB and no measurable load with no page open
  and quota off.
- **Cutover is large.** Most of it is deletion, the views are already in use behind
  `next`, and the upgrade and return tests run against v3.5.0 itself.
- **Antigravity and thread title work is planned too.** Those plans edit skills,
  provider pages and `PRIVACY.md`. Slices 1, 17 and 18 rebase on whatever has merged.
