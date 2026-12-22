import type { InboxSection, Question, Reply } from "../shared/inbox.ts";
import type { Inline, PlanDocument } from "../shared/plan.ts";
import type { Minutes, Provider } from "./describe.ts";
import { BADGES, RETRY_LIMIT, RETRY_SCHEDULE } from "./phone-plans.ts";
import { timeAt } from "./project.ts";

/** An ID in the form of a random one that is the same in every run. */
function uuid(kind: "question" | "reply" | "answer", number: number): string {
  return `00000000-0000-4000-8000-${{ question: "1", reply: "2", answer: "3" }[kind]}${String(number).padStart(11, "0")}`;
}

interface DemoQuestion {
  number: number;
  ref: string;
  provider: Provider;
  asked: Minutes;
  text: string;
  detail: string;
  options: readonly (readonly [label: string, effect?: string])[];
  /** The place of the option that the agent suggests. */
  suggested?: number;
  more?: Partial<Question>;
}

const QUESTIONS: readonly DemoQuestion[] = [
  {
    number: 1, ref: "sync/3", provider: "claude", asked: -23, suggested: 0,
    text: "A record was edited on one device and deleted on another. Which change wins?",
    detail: "The plan says the later change wins, but a delete has no content to compare. I stopped before writing the rule because the choice changes what people see after they reconnect.",
    options: [
      ["Keep the edit", "The record comes back on the device that deleted it. Nothing is lost."],
      ["Keep the delete", "The edit is dropped. The record stays in Recently deleted for 30 days."],
      ["Ask the person", "They choose the next time they open the record. Adds one screen and about a day of work."],
    ],
  },
  {
    number: 5, ref: "media/2", provider: "codex", asked: -41, suggested: 1,
    text: "What is the largest upload we accept, and should video have a higher limit?",
    detail: "I need the numbers to write the limit check and the message people see when a file is refused.",
    options: [
      ["25 MB for everything", "Simplest. Most video will be refused until slice 3 changes it."],
      ["25 MB images, 200 MB video", "Two limits and two messages. Fits what slice 3 plans."],
      ["25 MB images, no video yet", "Video is refused with a message that it is coming."],
    ],
  },
  {
    number: 2, ref: "search/3", provider: "claude", asked: -35, suggested: 0,
    text: "The cutover needs search to be read-only for about 40 minutes. When should it run?",
    detail: "Nothing happens until the backfill finishes. I need the window now so I can write the cutover steps and the rollback check.",
    options: [
      ["Tonight after 22:00", "Lowest traffic. I schedule it and write the rollback check."],
      ["As soon as the backfill finishes", "Could land during working hours."],
      ["Two shorter windows", "Two 20-minute windows on different days. Needs one more slice."],
    ],
  },
  {
    number: 6, ref: "onboard/1", provider: "claude", asked: -9,
    text: "Should a finished checklist hide itself or stay with a done mark?",
    detail: "The plan does not say. It changes one field in the progress API.",
    options: [["Hide it"], ["Stay, with a done mark"]],
  },
  {
    number: 3, ref: "keys/2", provider: "codex", asked: -27, more: { state: "answered" },
    text: "Should old keys keep working during rotation?",
    detail: "If they stop at once, anything still using the old key fails until it is updated.",
    options: [["Yes, for 24 hours"], ["Yes, until the owner turns them off"], ["No, switch at once"]],
  },
  {
    number: 4, ref: "carts/5", provider: "codex", asked: -95, more: { state: "answered" },
    text: "How long should a saved cart be kept?",
    detail: "The plan says saved carts expire but gives no time.",
    options: [["30 days"], ["90 days"], ["Until the person removes it"]],
  },
  {
    number: 7, ref: "carts/5", provider: "codex", asked: -40, more: { answerIn: "chat", allowText: false },
    text: "Saved cart expiry is ready for your test. Shall I merge it?",
    detail: "The test steps are in the chat of this session. A merge needs your answer there.",
    options: [],
  },
  {
    number: 8, ref: "search/2", provider: "codex", asked: -125, more: { state: "withdrawn" },
    text: "May the backfill use four workers?",
    detail: "Two were fast enough in the end.",
    options: [["Yes"], ["No"]],
  },
  {
    number: 9, ref: "media/1", provider: "codex", asked: -230, more: { state: "dismissed" },
    text: "Should uploads keep their original file name?",
    detail: "The session that asked this has ended.",
    options: [["Yes"], ["No"]],
  },
];

/** The phone study's open questions, projected to the fields shared with viewers. */
export function phoneStudyQuestions(now: number) {
  return QUESTIONS.filter(({ number }) => number === 1 || number === 2 || number === 5)
    .map(({ number, ref, asked, text }) => ({
      number, ref, text, askedAt: Date.parse(timeAt(now)(number === 5 ? -9 : asked)),
    }));
}

export interface InboxOptions {
  now: number;
  documents: readonly PlanDocument[];
  /** Which project has a plan. */
  projectOf: (plan: string) => string;
  /** The paragraph about conflicts as the comment on it saw it, with the version of the plan that has it. */
  conflictRules: { document: PlanDocument; text: string };
}

/** Every question, reply and comment of the phone study. */
export function busyInbox({ now, documents, projectOf, conflictRules }: InboxOptions): InboxSection {
  const at = timeAt(now);
  const questions = QUESTIONS.map(({ number, ref, provider, asked, text, detail, options, suggested, more }): Question => {
    const plan = `${ref.split("/")[0] ?? ""}.md`;
    return {
      id: uuid("question", number), projectId: projectOf(plan), plan, sliceRef: ref, provider, text, detail,
      options: options.map(([label, effect = null], index) => ({ id: "abc".charAt(index), label, effect, suggested: index === suggested })),
      allowText: true, revision: 1, previous: null, askedAt: at(asked), answerIn: "dashboard", state: "open",
      ...(number === 5 ? {
        revision: 2,
        previous: { text: "What is the largest upload we accept?", reason: "Slice 3 adds video. One limit will not fit both, so I widened the question before going on.", changedAt: at(-9) },
      } : {}),
      ...more,
    };
  });

  const reply = (number: number, sent: Minutes, more: Partial<Reply> & Pick<Reply, "target" | "body">): Reply => ({
    id: uuid("reply", number), version: 1, state: "waiting", from: { kind: "device", name: "Pocket phone" }, delivery: "checkpoint",
    sentAt: at(sent), pickedUpAt: null, pickedUpBy: null, doneAt: null, outdatedAt: null, result: null, ...more,
  });
  const toQuestion = (number: number): Reply["target"] => ({ kind: "question", questionId: uuid("question", number), revision: 1 });
  /** An option of a question, with what it says. */
  const choice = (number: number, option: string, text: string | null = null): Pick<Reply, "body" | "optionLabel"> => {
    const label = questions.find(({ id }) => id === uuid("question", number))?.options.find(({ id }) => id === option)?.label;
    if (label === undefined) throw new Error(`The demo's question ${String(number)} has no option ${option}.`);
    return { body: { option, note: text }, optionLabel: label };
  };
  const note = (text: string): Reply["body"] => ({ option: null, note: text });
  return {
    questions,
    replies: [
      reply(6, -4, { target: toQuestion(6), ...choice(6, "b") }),
      reply(3, -21, {
        target: toQuestion(3), ...choice(3, "a", "Show the time left on the key list."), version: 2,
        state: "picked-up", pickedUpAt: at(-6), pickedUpBy: "codex",
      }),
      reply(4, -90, {
        target: toQuestion(4), ...choice(4, "a"), from: { kind: "pc" },
        state: "done", pickedUpAt: at(-78), pickedUpBy: "codex", doneAt: at(-72),
        result: "Used 30 days. Added a nightly cleanup job and a test for it. The slice is ready for you to test.",
      }),
      reply(5, -27, { target: toQuestion(5), body: note("25 MB"), state: "outdated", outdatedAt: at(-9), outdatedBecause: "question-changed" }),
      reply(11, -58, {
        target: paragraphIn(find(documents, "hooks.md"), RETRY_LIMIT), from: { kind: "pc" },
        body: note("A fixed count is hard to explain to customers. Can retries stop after a time limit instead?"),
        state: "done", pickedUpAt: at(-52), pickedUpBy: "claude", doneAt: at(-41),
        result: "Changed. Retries now stop 24 hours after the first attempt. Slices 2 and 3 use the same limit.",
      }),
      reply(12, -12, {
        target: paragraphIn(find(documents, "hooks.md"), RETRY_SCHEDULE),
        body: note("Hourly for a day is a lot of attempts against a dead endpoint. Can the gap keep growing to 4 hours?"),
      }),
      reply(13, -30, {
        target: paragraphIn(find(documents, "sync.md"), BADGES), body: note("Use the same colors for badges as the header state."),
        state: "picked-up", pickedUpAt: at(-12), pickedUpBy: "antigravity",
      }),
      reply(14, -75, {
        target: paragraphIn(conflictRules.document, conflictRules.text), body: note("Keep it simple here: the later change wins."),
        state: "outdated", outdatedAt: at(-23), outdatedBecause: "paragraph-changed",
      }),
    ],
    readPlans: [],
  };
}

/** The same inbox after every question was answered and every comment was taken in. */
export function quietInbox(options: InboxOptions): InboxSection {
  const at = timeAt(options.now);
  const { questions, replies } = busyInbox(options);
  const finish = (reply: Reply): Reply => reply.state === "done" ? reply : {
    ...reply, state: "done", outdatedAt: null, outdatedBecause: undefined, pickedUpAt: reply.pickedUpAt ?? at(-3), pickedUpBy: reply.pickedUpBy ?? "claude", doneAt: at(-2),
    result: "Done. The text follows your comment now.",
  };
  const open = questions.filter(({ state }) => state === "open");
  return {
    questions: questions.map((question) => question.state === "open" ? { ...question, state: "answered", revision: 1, previous: null } : question),
    replies: [
      ...open.filter(({ answerIn }) => answerIn === "dashboard").map((question, index): Reply => ({
        id: uuid("answer", index + 1), target: { kind: "question", questionId: question.id, revision: 1 },
        ...chosen(question.options.find(({ suggested }) => suggested) ?? question.options[0]),
        version: 1, state: "done", from: { kind: "pc" }, delivery: "checkpoint",
        sentAt: at(-5), pickedUpAt: at(-4), pickedUpBy: question.provider, doneAt: at(-2), outdatedAt: null,
        result: "Used your reply and went on with the slice.",
      })),
      ...replies.filter(({ target }) => target.kind === "paragraph" || !open.some(({ id }) => id === target.questionId)).map(finish),
    ],
    readPlans: options.documents.filter(({ state }) => state === "proposed").map(({ projectId, plan, hash }) => ({ projectId, plan, hash, readAt: at(-3) })),
  };
}

function chosen(option: Question["options"][number] | undefined): Pick<Reply, "body" | "optionLabel"> {
  return option === undefined ? { body: { option: null, note: "Yes" } } : { body: { option: option.id, note: null }, optionLabel: option.label };
}

function find(documents: readonly PlanDocument[], plan: string): PlanDocument {
  const found = documents.find((document) => document.plan === plan);
  if (found === undefined) throw new Error(`The demo has no plan ${plan}.`);
  return found;
}

function paragraphIn({ projectId, plan, source, blocks }: PlanDocument, text: string): Reply["target"] {
  const block = blocks.find((one) => (one.type === "paragraph" || one.type === "item") && plainText(one.text) === text);
  if (block === undefined) throw new Error(`The demo plan ${plan} has no paragraph "${text}".`);
  return { kind: "paragraph", projectId, plan, source, paragraph: block.paragraph, excerpt: text };
}

function plainText(nodes: readonly Inline[]): string {
  return nodes.map((node) => "children" in node ? plainText(node.children) : "text" in node ? node.text : " ").join("");
}
