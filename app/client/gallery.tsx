/** Every shared component in every state, at `/gallery.html` on the development page. No build that people get has it. */
import "./setup.ts";

import { type ReactNode, StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";

import {
  Button, buttonClass, Choice, Dialog, EmptyState, ErrorState, Field, IconButton, LiveDot, Loading, Meter, Notice, Popover, type Provider, ProviderMark, ReplyMark,
  type SaveState, SaveStatus, Sheet, type Stage, StageMark, stageName, Tab, Tabs,
} from "./ui/index.ts";
import "./styles.css";

const PROVIDERS: readonly Provider[] = ["claude", "codex", "antigravity", "other"];
const STAGES: readonly Stage[] = ["not-started", "planning", "implementation", "review", "waiting", "merged"];
const REPLIES = ["waiting", "picked-up", "done", "outdated"] as const;
const RANGES = [{ value: "day", label: "Day" }, { value: "week", label: "Week" }] as const;

function Gallery() {
  const [overlay, setOverlay] = useState<"dialog" | "sheet" | null>(null);
  const [range, setRange] = useState<"day" | "week">("day");
  const close = () => { setOverlay(null); };
  return (
    <main className="flex flex-col gap-5 px-4 py-5">
      <h1 className="text-base font-bold">Shared components</h1>
      <Group title="Buttons">
        <Button tone="primary">Primary</Button><Button>Secondary</Button><Button tone="quiet">Quiet</Button><Button tone="danger">Danger</Button>
        <Button disabled>Disabled</Button><IconButton icon="settings" label="An icon" />
      </Group>
      <Group title="Saving"><SavingForm /></Group>
      <Group title="Fields">
        <Field error="Write a name." hint="Only you see it." label="Name">{(control) => <input {...control} type="text" />}</Field>
        <Field label="Note">{(control) => <textarea {...control} />}</Field>
      </Group>
      <Group title="Overlays">
        <Button onClick={() => { setOverlay("dialog"); }}>Open the dialog</Button>
        <Button onClick={() => { setOverlay("sheet"); }}>Open the sheet</Button>
        <Popover button="Open the popover" buttonClass={buttonClass()} label="The popover"><a className="text-mint underline" href="#buttons">A link inside</a></Popover>
      </Group>
      <Group title="Tabs">
        <Tabs label="Places"><Tab isCurrent to="/">One</Tab><Tab isCurrent={false} to="/two">Two</Tab></Tabs>
        <Choice label="Range" options={RANGES} value={range} onChange={setRange} />
      </Group>
      <Group title="States">
        <EmptyState action={<Button>Do something</Button>} icon="inbox" title="Nothing here">This says what would put something here.</EmptyState>
        <ErrorState title="It failed" onRetry={() => { setRange("day"); }}>Nothing was changed.</ErrorState>
        <Notice icon="offline" title="Old data">This is from an hour ago.</Notice>
        <Loading>Loading the list</Loading>
      </Group>
      <Group title="Marks">
        {PROVIDERS.map((provider) => <ProviderMark key={provider} provider={provider} />)}
        {STAGES.map((stage) => <span key={stage} className="inline-flex items-center gap-1.5"><StageMark stage={stage} />{stageName(stage)}</span>)}
        {REPLIES.map((state) => <ReplyMark key={state} state={state} />)}
        <LiveDot /><LiveDot isLive={false} />
      </Group>
      <Group title="Meters">
        {[100, 12, 0, null].map((left) => <Meter key={left} label={`Limit ${String(left)}`} left={left} />)}
        <Meter isStale label="Old reading" left={60} />
      </Group>
      {overlay === "dialog" ? <Dialog footer={<Button tone="danger" onClick={close}>Delete it</Button>} title="Delete the draft?" onClose={close}>This cannot be undone.</Dialog> : null}
      {overlay === "sheet" ? <Sheet title="Details" onClose={close}>{Array.from({ length: 60 }, (_, row) => <p key={row}>Row {row}</p>)}</Sheet> : null}
    </main>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="label mb-2" id={title.toLowerCase()}>{title}</h2><div className="flex flex-wrap items-center gap-2">{children}</div></section>;
}

/** Counts how often it was sent. The other button makes the save end. */
function SavingForm() {
  const [sent, setSent] = useState(0);
  const [save, setSave] = useState<SaveState>({ state: "idle" });
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        setSent((count) => count + 1);
        setSave({ state: "saving" });
      }}
    >
      <Button pending={save.state === "saving"} tone="primary" type="submit">Save</Button>
      <Button onClick={() => { setSave({ state: "saved" }); }}>Let it succeed</Button>
      <Button onClick={() => { setSave({ state: "failed", reason: "Not saved. Your text is still here." }); }}>Let it fail</Button>
      <SaveStatus save={save} />
      <p>Sent {sent} times</p>
    </form>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
createRoot(root).render(<StrictMode><MemoryRouter><Gallery /></MemoryRouter></StrictMode>);
