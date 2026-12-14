# Privacy policy

Last changed: December 14, 2026.

Upshot is a plugin for Claude Code and Codex. Its developer is Dylan Heyes,
who publishes it on GitHub as `octadecimal`, at
<https://github.com/octadecimal/upshot>. This page says what the plugin does
with data. It describes version 2.0.0 and changes whenever the code it
describes changes.

## In short

The developer collects no personal data. There is no Upshot server, no
account, no telemetry, and no analytics, so nothing you do with the plugin
reaches the developer.

Upshot's own code runs on your machine. The harness that runs it, Claude Code
or Codex, handles your conversation under its provider's own terms and privacy
policy, and Upshot adds no other recipient to that.

| Question | Answer |
| --- | --- |
| Categories of personal data collected | None |
| Purposes of use | None, because nothing is collected |
| Categories of recipients | The developer receives nothing. What reaches a network goes to services on your own accounts, listed under [What reaches a network](#what-reaches-a-network) |
| Data retention timelines | The developer keeps nothing. The files Upshot writes stay on your machine until you delete them, as [Files on your machine](#files-on-your-machine) describes |
| Controls offered to you | Listed under [Your controls](#your-controls) |

## What runs on your machine

- **The skills** are instructions to the agent in your harness. They are
  text, and they run nothing by themselves.
- **One hook, in Claude Code only.** At session start, a Node.js script reads
  the start skill from the plugin's own folder and prints it as context. It
  opens no network connection.
- **The mockup preview**, only when a skill starts it. A Node.js server
  listens on the loopback address, `127.0.0.1`, unless the operator chooses
  another address with `--host` or `UPSHOT_PREVIEW_HOST`. Every request needs
  the session's random key. The server serves the files in its session
  folder to a browser that holds the key, and nothing else.
- **Helper scripts and the plan tools**, which read and write files in the
  working directory. Three call Git, and one runs the test command it is
  given. None opens a network connection, and a check in this repository
  fails a helper that loads a network module.

The preview's launcher makes the plugin's one outbound request. To check or
stop a preview, it asks that preview's server for its status at the address
written in the session's own server record. That is the address the server
listens on, which is on your machine by default.

When you click a choice in a preview, the page sends the choice, the clicked
element's text and id, and the time to the preview server on your machine.
The server prints it for the agent and appends it to a file in the session
folder. The agent reads it as part of your conversation.

## What reaches a network

Upshot sends nothing by itself. Three things reach a network on your behalf,
each with your own account or your own tools:

1. **Your conversation.** The agent works in Claude Code or Codex. What it
   reads while following a skill, such as your request, files, diffs, command
   output, and preview clicks, is part of the conversation that your harness
   sends to its model provider. That provider's terms and privacy policy
   govern it.
2. **Git, `gh`, and the pinned command.** The skills direct the agent to use
   Git and your harness's own tools, such as `gh`, with your credentials. A
   push or a pull request sends your work to the Git host that your
   repository names. For a repository on GitHub, Git reaches `github.com`
   and `gh` reaches `api.github.com`. Any other Git host is the one your own
   remote names, so it cannot be listed here. A repository that keeps plans
   also runs [the pinned command](docs/adopting.md#3-the-pinned-command-and-ci),
   in which `npx` downloads the plan tools from `codeload.github.com`. npm
   also contacts `registry.npmjs.org` for its own update check and advisory
   request. Those hosts were confirmed from a run of each on December 14,
   2026.
3. **A cross-provider review, only if you choose it.** When your session can
   reach both providers, Upshot offers a
   [cross-provider review](references/cross-provider-review.md). If you
   accept, the agent sends the other provider's model the plan, or a slice's
   plan and diff, through your harness's own tools. With the independent
   approach it sends your request, the constraints, and the documents to
   read. Planning asks once for a plan. A build asks once, when its pick
   holds a slice that members will see, and that answer covers such slices
   for the whole build, including one added later. Nothing is sent unless
   you say yes or ask for the review by name.

## Files on your machine

Upshot writes these, and the developer never receives them:

- `.upshot/` in the working tree, which holds task briefs and review
  packages.
- `<git-common-dir>/upshot/`, which holds checkpoints and task plans.
- A preview's session folder. Its `content/` folder holds the screens. Its
  `state/` folder holds the port, the key, the server record, the start
  lock, the stop record, and the click events.
- Any other path a helper is told to write to: the task brief and the review
  package each accept an output path.

The preview's key is in the session's link, in the session folder's `state/`,
and, for that page, in the browser's session storage and a cookie. The click
events are deleted when a new screen is added, and the server record is
removed when the preview stops. Everything else stays where it was written
until you delete it. The plans, code, commits, and pull requests that the
agent makes for you are your own work, in your own repository.

## Your controls

- Delete any of the files above at any time. Stop a preview before deleting
  its session folder.
- A preview starts only when a skill is asked for one. Say “do not run it”
  and none is started.
- Decline the cross-provider review. It is opt-in each time it is offered.
- Say “keep it local”, “no push”, or “no PR”, and nothing is published to
  your Git host.
- Remove the plugin with your harness's own plugin command.

## Contact

Questions and requests go to the
[issues page](https://github.com/octadecimal/upshot/issues). An issue is
public, so put no personal data in it.

## Changes to this page

A pull request that changes a hook, a helper, a server, or what a skill
reaches changes this page too. Its history is in the repository.
