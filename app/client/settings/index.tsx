import type { ComponentType } from "react";
import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { DevicesSettings } from "./devices.tsx";
import { GeneralSettings } from "./general.tsx";
import { LearningSettings } from "./learning.tsx";
import { SettingsLayout } from "./layout.tsx";
import { MachinesSettings } from "./machines.tsx";
import { ProviderSettings } from "./providers.tsx";
import { RoutingSettings } from "./routing.tsx";
import { RetrieverSettings, timelinePlace } from "./retriever.tsx";
import { StartupSettings } from "./startup.tsx";

interface Section {
  /** The `section` in the address. */
  id: string;
  name: string;
  lead: string;
  Content: ComponentType;
}

/** The sections in the order of the list. A new one, such as Devices, is one more entry with a component of its own. */
const SECTIONS: readonly Section[] = [
  { id: "general", name: "General", lead: "How the dashboard shows things, on every screen and in each of your browsers.", Content: GeneralSettings },
  { id: "routing", name: "Routing", lead: "Which models do your tasks. Agents read these rules before each task.", Content: RoutingSettings },
  { id: "learning", name: "Learning", lead: "Upshot can record how tasks went on this PC, and compare models by it.", Content: LearningSettings },
  { id: "providers", name: "Providers", lead: "Where the quota on your dashboard comes from.", Content: ProviderSettings },
  { id: "startup", name: "Startup", lead: "How the dashboard's server starts on this PC.", Content: StartupSettings },
  { id: "devices", name: "Devices", lead: "Paired phones and tablets can read plans, comment and answer questions over your private network. They can’t change settings, start work or approve a merge.", Content: DevicesSettings },
  { id: "machines", name: "Machines", lead: "Retriever module · Source owner", Content: MachinesSettings },
];

export function SettingsScreen() {
  const place = useParameters();
  if (PAGE.isReceiver) return <Screen title="Settings">
    <SettingsLayout open="machines" address={section => linkTo("/settings", { ...timelinePlace(place), section })}
      sections={[{ id: "machines", name: "Machines", lead: "Retriever module · Paired viewer", content: <RetrieverSettings /> }]} />
  </Screen>;
  if (PAGE.isPhoneListener) return <Screen title="Settings"><p className="text-sub">Manage settings on the source PC.</p></Screen>;
  const open = SECTIONS.find(({ id }) => id === place.section)?.id ?? "general";
  return <Screen title="Settings">
    <SettingsLayout open={open} address={section => linkTo("/settings", { section })}
      sections={SECTIONS.map(({ id, name, lead, Content }) => ({
        id, name, lead,
        // Keep local drafts when switching sections. Machines only polls while open.
        content: id !== "machines" || open === id ? <Content /> : null,
      }))} />
  </Screen>;
}
export { SettingsLayout } from "./layout.tsx";
export { RetrieverLink } from "./retriever.tsx";
export { MachineCodeCard } from "./machine-forms.tsx";
export { activity, grants } from "./machines.tsx";
export { Part } from "./parts.tsx";
