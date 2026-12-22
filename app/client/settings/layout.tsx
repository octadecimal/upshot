import type { ReactNode } from "react";
import { Link } from "react-router";

export interface SettingsSection {
  id: string;
  name: string;
  lead: string;
  content: ReactNode;
}

export function SettingsLayout({ sections, open, address }: {
  sections: readonly SettingsSection[];
  open: string;
  address: (section: string) => string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 min-[1041px]:grid-cols-[12.5rem_minmax(0,1fr)]">
      <nav aria-label="Settings" className="flex flex-wrap gap-0.5 rounded-xl border border-edge bg-surface px-2 py-3 min-[1041px]:flex-col">
        <p className="label w-full px-2 pt-1 pb-1.5">Settings</p>
        {sections.map(({ id, name }) => (
          <Link
            key={id} aria-current={id === open ? "page" : undefined} to={address(id)}
            className="inline-flex min-h-8 items-center rounded-[0.4375rem] px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=page]:bg-mint/10 aria-[current=page]:font-semibold aria-[current=page]:text-mint phone:min-h-11"
          >
            {name}
          </Link>
        ))}
      </nav>
      {sections.map(({ id, name, lead, content }) => (
        <section key={id} aria-labelledby={`settings-${id}`} hidden={id !== open}
          className={id === open ? "flex min-w-0 flex-col gap-4.5 rounded-xl border border-edge bg-surface px-6 pt-5.5 pb-6.5 phone:px-4" : undefined}>
          <header>
            <h2 className="text-[1.1875rem] font-bold tracking-tight" id={`settings-${id}`}>{name}</h2>
            <p className="mt-1 max-w-160 text-[0.84375rem] text-sub">{lead}</p>
          </header>
          {content}
        </section>
      ))}
    </div>
  );
}
