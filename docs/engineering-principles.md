# Engineering principles

These principles cover Upshot's application code: the dashboard app, its server,
the contracts they share, and the tools written in TypeScript. The binding rules
on types, scope and mockups are in
[AGENTS.md](../AGENTS.md#application-code). Hooks and skill scripts stay plain
JavaScript and follow only the parts that fit them.

## Components

- Components own presentation and interaction. Hooks own behavior. Services own
  operations and rules.
- Split a component when it holds several independent state machines, not when it
  reaches a line count.
- Prefer small components that compose to one component with many flags.
- Extract shared code when it shortens at least three callers. Two similar pieces
  can stay apart.
- Keep one implementation each of the button, field, dialog, sheet, empty state,
  save feedback and error feedback. Use theme tokens, not one-off colors.
- Limit re-renders by composition: keep state near its use and subscribe to the
  smallest part you show. Add memoization only when profiling shows that it helps.

## State

Each piece of state has one owner:

| Owner | What it holds |
| --- | --- |
| Server | Saved and observed data |
| URL | Navigation, selection and filters that a person may share or return to |
| Component | Temporary interface state, such as an open menu |
| Hookstate | Client state that several screens share, including the one live copy of server data that the event stream updates |

- Keep no second copy of server data, and add no query cache beside the live one.
- Compute derived values where they are used. Do not store them.
- Say what happens after a missed event or a reconnect before writing the first
  subscription. The answer is usually to take the current state again.
- Clear a device's client state, its saved data and its drafts when the person signs
  out or removes it. Keep drafts when only the server restarted.

## Contracts and the server

- Server and client share Zod schemas and infer their types from them. Outside
  input includes files, command output, browser storage and the database.
- Return an explicit projection. Never send a raw record, an unknown field or a
  path on the person's computer.
- A route handler checks input, calls a service and returns its result. It holds
  no rules of its own.
- Feature modules meet only through their entry files. Lint enforces this, because
  Fastify does not.
- One module starts other programs. Each command is fixed in code, runs without a
  shell, and has a deadline.
- Two writers are normal here: a command and the server, or two browsers. Make the
  check and the change one transaction.
- Two pull requests can merge without seeing each other. Give each shared file one
  owner, and add to it through a module of your own.

## Failure and interaction

- Design the failure with the success. Keep the person's draft, block a double
  submit, make a retry safe, and give each error something to do next.
- Show what is known and how old it is. Missing, stale and zero are different.
- Put pending indicators in the control itself or in a fixed slot, so nothing moves
  when data arrives. Show a skeleton only after a short delay.
- Keyboard use, focus, labels, contrast, 44px touch targets, phone widths, large
  text and reduced motion are part of done. Color never carries a meaning alone.

## Tests

- Test behavior and boundaries: rules, authorization, concurrent writes and
  failure paths.
- Keep a few whole browser journeys, at phone and desktop widths, for what only a
  browser can show.
- Do not write a test that only repeats the implementation.
- Use a temporary home folder, invented data and stand-ins for outside programs. A
  test never reads a person's dashboard data or contacts another machine.
