import { type DemoPlan, merged, task } from "./describe.ts";

/* The plans of the phone study, at 14:32. Their text is what the study's reader shows. */

/** Paragraphs that a comment is on. The earlier one is what a comment saw before the plan changed. */
export const CONFLICT_RULES = "Defines what happens for each kind of conflict. Field against field uses the later change. Edit against delete is not decided yet and waits for an answer.";
export const EARLIER_CONFLICT_RULES = "Defines what happens for each kind of conflict.";
export const BADGES = "The header shows one sync state for the whole app. Each record shows a small badge while it is saved here only or sending.";
export const RETRY_LIMIT = "Retries stop 24 hours after the first attempt, not after a fixed number of tries.";
export const RETRY_SCHEDULE = "A worker picks up failed deliveries and tries again on a growing schedule: 30 seconds, 2 minutes, 10 minutes, then every hour until the 24 hour limit.";

/** The sync plan with another text for its conflict rules. */
export function syncPlan(conflictRules: string): DemoPlan {
  return {
    name: "sync",
    title: "Offline sync and conflict handling",
    state: "active",
    body: `## Goal

Atlas should keep working with no connection. Changes made offline are saved on the device, sent when the connection returns, and merged without losing anyone's work.

## Decisions

- Every change is stored as an entry in a local log and sent in order.
- When two devices change the same field, the later change wins.
- People always see whether a record is saved here only, sending, or synced.

## Out of scope

- Live editing by two people at once.
- Syncing attachments larger than 25 MB.`,
    slices: [
      { ...merged("Local change log and outbox queue", 212, -300, 80), text: "A local log records each change, and an outbox sends entries in order when a connection is available." },
      {
        title: "Conflict detection on reconnect",
        state: "active", from: -150, dependsOn: [1], merge: "after testing",
        tasks: [
          task("Sol", "codex", "Implementation", -150, -26),
          task("Sonnet 5.5", "claude", "Review", -26, 0, { said: [-2, "Reading the diff for missed conflict cases"] }),
        ],
        text: "On reconnect, the server compares incoming entries with what changed since the device was last seen and marks each one clean or in conflict.",
        done: ["Conflicts are found for edits to the same field and for edits to a deleted record.", "Clean entries apply without any prompt."],
      },
      {
        title: "Merge rules for records edited and deleted at once",
        state: "active", from: -70, dependsOn: [2], merge: "after testing",
        tasks: [
          task("Opus 5.5", "claude", "Planning", -70, -58),
          task("Opus 5.5", "claude", "Implementation", -58, 0, { said: [-23, "Stopped before the rule for edit against delete"], rationale: "The rules touch every record type, so the strongest model writes them." }),
        ],
        text: conflictRules,
        done: ["Every conflict kind has one rule and a test.", "No rule drops a change without leaving a way to get it back."],
      },
      {
        title: "Sync status in the header and per-record badges",
        state: "active", from: -44, dependsOn: [1], merge: "on green",
        tasks: [task("Gemini 3", "antigravity", "Implementation", -44, 0, { said: [-1, "Wiring the per-record badge states"] })],
        text: BADGES,
        done: ["The header state is correct after going offline and back.", "Badges clear within a second of a successful sync."],
      },
      {
        title: "Background retry with backoff and battery limits",
        state: "authorized", dependsOn: [3], merge: "after testing",
        text: "Failed sends are retried with growing gaps. Retries pause on low battery and resume when charging.",
      },
    ],
  };
}

function cartsPlan(quiet: boolean): DemoPlan {
  return {
    name: "carts",
    title: "Saved carts and express checkout",
    state: "active",
    body: "## Goal\n\nPeople can save a cart, come back later and pay in two taps.",
    slices: [
      merged("Cart model and persistence", 198, -900),
      merged("Save for later and restore", 203, -700),
      merged("Express checkout button and sheet", 219, -420),
      merged("Address and payment prefill", 224, -190),
      {
        title: "Saved cart expiry and cleanup",
        state: quiet ? "merged" : "active", from: -160, ...(quiet ? { to: -20 } : {}), pr: 231, dependsOn: [1], merge: "after testing",
        tasks: [task("Sol", "codex", "Implementation", -160, -48), task("Sonnet 5.5", "claude", "Review", -48, -40)],
        text: "Saved carts are removed after a set time, with a nightly cleanup job.",
      },
    ],
  };
}

const MEDIA: DemoPlan = {
  name: "media",
  title: "Media library uploads",
  state: "active",
  body: "## Goal\n\nTeams upload images to a shared library with clear limits.",
  slices: [
    merged("Upload endpoint and storage layout", 228, -200, 60),
    {
      title: "Upload limits and quota messages",
      state: "active", from: -66, dependsOn: [1], merge: "on green",
      tasks: [task("Sol", "codex", "Implementation", -66, 0, { said: [-9, "Asked about the limit for video too"] })],
      text: "Uploads over the limit are refused with a message that says what the limit is.",
    },
    { title: "Video uploads and thumbnails", state: "authorized", dependsOn: [2], merge: "after testing" },
  ],
};

const SEARCH: DemoPlan = {
  name: "search",
  title: "Search index rebuild without downtime",
  state: "active",
  body: `## Goal

Rebuild the search index on a new layout while search stays up.

## Steps

1. Write every change to both indexes.
2. Copy the existing documents, shard by shard:
   - A shard ends with a checkpoint, so a stop costs *one shard* at most.
   - The copy slows down when search gets slower.
3. Switch reads to the new index. The [cutover slice](#slice-3-cutover-switch-and-rollback-check) holds the steps.

| Index | Shards | Size |
| --- | ---: | ---: |
| Old | 4 | 38 GB |
| New | 8 | 31 GB |

The job can be stopped and started again:

\`\`\`text
grove index backfill --from-checkpoint
\`\`\`

The [layout notes](https://example.com/grove/index-layout) explain the fields.`,
  slices: [
    merged("Shadow index and dual writes", 87, -420, 80),
    {
      title: "Backfill job with checkpoints",
      state: "active", from: -131, dependsOn: [1], merge: "on green",
      tasks: [task("Sol", "codex", "Implementation", -131, 0, { said: [-48, "Backfilled 3 of 8 shards"], quiet: true })],
      text: "Copies existing documents into the new index in batches, saving a checkpoint after each shard.",
    },
    {
      title: "Cutover switch and rollback check",
      state: "active", from: -62, dependsOn: [2], merge: "after testing",
      tasks: [task("Opus 5.5", "claude", "Planning", -62, -35)],
      text: "Switches reads to the new index and checks that the old one can be restored.",
    },
    { title: "Remove the old index", state: "authorized", dependsOn: [3], merge: "after testing" },
  ],
};

const ONBOARD: DemoPlan = {
  name: "onboard",
  title: "Onboarding checklist",
  state: "active",
  body: "## Goal\n\nA short checklist walks new teams through setup.",
  slices: [
    {
      title: "Checklist model and progress API",
      state: "active", from: -31, merge: "on green",
      tasks: [task("Sonnet 5.5", "claude", "Implementation", -31, 0, { said: [-9, "Asked what a finished checklist does"] })],
      text: "Stores checklist steps and each team's progress.",
    },
    { title: "Checklist panel on the home screen", state: "authorized", dependsOn: [1], merge: "after testing" },
    { title: "Nudges for unfinished steps", state: "proposed", dependsOn: [2], merge: "after testing" },
  ],
};

const KEYS: DemoPlan = {
  name: "keys",
  title: "Scoped API keys",
  state: "active",
  body: "## Goal\n\nAPI keys carry only the permissions their owner chooses.",
  slices: [
    merged("Key scopes and permission checks", 54, -240, 60),
    {
      title: "Key rotation with an overlap window",
      state: "active", from: -52, reports: [[-62, "queued"]], dependsOn: [1], merge: "after testing",
      tasks: [task("Sol", "codex", "Implementation", -52, 0, { said: [-3, "Writing the overlap expiry test"] })],
      text: "A new key can be issued while the old one keeps working for a set time.",
    },
    { title: "Usage log per key", state: "active", from: -15, reports: [[-15, "queued"]], dependsOn: [1], merge: "on green" },
  ],
};

/** A test that only the person can do, so the agent that asked for it waits in its chat. */
export const KEY_TEST = {
  title: "Test key scopes before slice 2 goes on",
  detail: "Slice 1 is merged and runs in the preview. The overlap window builds on it.",
  checklist: ["Create a key that can only read.", "Try to write with it. It should be refused."],
};

/** A new plan, which is still only in the worktree where it was written. */
export const HOOKS: DemoPlan = {
  name: "hooks",
  title: "Webhook delivery retries",
  state: "proposed",
  body: `## Goal

When a customer's server is down, Relay tries a webhook once and then gives up, so the event is lost. This plan adds retries with growing gaps, a place to see what failed, and a way to send a delivery again by hand.

## Why now

Three of the last five support threads were about missing events. Scoped API keys ships first, so retries can sign with the new keys from day one.

## Decisions

- ${RETRY_LIMIT}
- Gaps grow from 30 seconds to 1 hour, with a little randomness so retries do not arrive in bursts.
- An endpoint that fails for the full 24 hours is paused, and its owner is told once.
- Every attempt is recorded: time, status code, and how long it took.

## Out of scope

- Changing the payload format.
- Delivery order. Events can still arrive out of order.
- Email alerts. Owners see paused endpoints in Relay only.`,
  slices: [
    {
      title: "Attempt log and delivery states", state: "proposed", merge: "on green",
      text: "Adds a record for each delivery attempt and gives every delivery a state: pending, delivered, retrying or failed. Nothing retries yet. This slice only makes failures visible.",
      done: ["Each attempt stores its time, status code and duration.", "A delivery's state can be read through the API.", "Existing deliveries are migrated as delivered or failed."],
    },
    {
      title: "Retry schedule with backoff", state: "proposed", dependsOn: [1], merge: "after testing",
      text: `${RETRY_SCHEDULE}\n\nEach retry is signed with the key that is current when it is sent, so a rotated key does not break older deliveries.`,
      done: ["A failed delivery is retried on the schedule without manual action.", "Retries stop at 24 hours and the delivery is marked failed.", "Two workers never send the same retry."],
    },
    {
      title: "Endpoint pause and owner notice", state: "proposed", dependsOn: [2], merge: "after testing",
      text: "When every retry for an endpoint has failed for 24 hours, Relay stops sending to it and shows the owner a notice with the last error. The owner turns it back on with one action.",
      done: ["A paused endpoint receives nothing until it is resumed.", "The notice appears once, not once per event."],
    },
    {
      title: "Failed deliveries view and manual resend", state: "proposed", dependsOn: [1], merge: "after testing",
      text: "A list of failed deliveries with their attempts, filtered by endpoint and time. Any delivery can be sent again by hand, and that attempt is recorded like the others.",
      done: ["An owner can find a failed delivery and read why it failed.", "Resend works for one delivery and for a selected group."],
    },
  ],
};

/** Atlas's plans. On the quiet day the last slice of the saved carts is merged too. */
export function atlasPlans(quiet: boolean): DemoPlan[] {
  return [syncPlan(CONFLICT_RULES), cartsPlan(quiet), MEDIA];
}
export const GROVE_PLANS = [SEARCH, ONBOARD];
export const RELAY_PLANS = [KEYS];
