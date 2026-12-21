import type { ComponentType } from "react";
import { Link } from "react-router";

import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { DevicesSettings } from "./devices.tsx";
import { GeneralSettings } from "./general.tsx";
import { LearningSettings } from "./learning.tsx";
import { MachinesSettings } from "./machines.tsx";
import { ProviderSettings } from "./providers.tsx";
import { RoutingSettings } from "./routing.tsx";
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
  { id: "machines", name: "Machines", lead: "Pair computers and choose which projects can share live activity.", Content: MachinesSettings },
];

/** Everything that the person can change. It is on the PC only. */
export function SettingsScreen() {
  const { section } = useParameters();
  const open = SECTIONS.find(({ id }) => id === section)?.id ?? "general";
  return (
    <Screen title="Settings">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 min-[1041px]:grid-cols-[12.5rem_minmax(0,1fr)]">
        <nav aria-label="Settings" className="flex flex-wrap gap-0.5 rounded-xl border border-edge bg-surface px-2 py-3 min-[1041px]:flex-col">
          <p className="label w-full px-2 pt-1 pb-1.5">Settings</p>
          {SECTIONS.map(({ id, name }) => (
            <Link
              key={id} aria-current={id === open ? "page" : undefined} to={linkTo("/settings", { section: id })}
              className="inline-flex min-h-8 items-center rounded-[0.4375rem] px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=page]:bg-mint/10 aria-[current=page]:font-semibold aria-[current=page]:text-mint phone:min-h-11"
            >
              {name}
            </Link>
          ))}
        </nav>
        {/* All of them stay, so that what was typed in one is still there after a look at another. */}
        {SECTIONS.map(({ id, name, lead, Content }) => (
          <section key={id} aria-labelledby={`settings-${id}`} className={id === open ? "flex min-w-0 flex-col gap-4.5 rounded-xl border border-edge bg-surface px-6 pt-5.5 pb-6.5 phone:px-4" : "hidden"}>
            <header>
              <h2 className="text-[1.1875rem] font-bold tracking-tight" id={`settings-${id}`}>{name}</h2>
              <p className="mt-1 max-w-160 text-[0.84375rem] text-sub">{lead}</p>
            </header>
            {id !== "machines" || open === id ? <Content /> : null}
          </section>
        ))}
      </div>
    </Screen>
  );
}
export { MachineCodeCard } from "./machine-forms.tsx";
export { activity, grants } from "./machines.tsx";
export { Part } from "./parts.tsx";
