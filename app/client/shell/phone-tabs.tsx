import type { ReactNode } from "react";
import { Link } from "react-router";

import { needsYou } from "../../shared/attention.ts";
import { bindingWindow } from "../../shared/quota.ts";
import { questionCountLabel, useInbox, useProjects, useQuota, useReceiverQuestions } from "../data/index.ts";
import { RECEIVER_PARENTS, type Path, usePath } from "../frame/index.ts";
import { Icon, type IconName } from "../ui/index.ts";
import { PAGE } from "../page/index.ts";
import { useRunningCount } from "./counts.ts";

/** The phone's four places, at the bottom of each of them. A screen that one of them led to has Back instead. */
export function PhoneTabs() {
  const path = usePath();
  const inbox = useInbox();
  const projects = useProjects();
  const running = useRunningCount();
  const quota = useQuota();
  const shared = useReceiverQuestions(null);
  const needs = PAGE.isReceiver ? shared.count : inbox === null ? 0 : needsYou(inbox.data, projects).count;
  const needsNote = needs === 0 ? null : PAGE.isReceiver ? questionCountLabel(needs, shared.coverage) : String(needs);
  const isUsedUp = quota?.data.pools.some((pool) => bindingWindow(pool)?.remaining === 0) ?? false;
  if (path === null || RECEIVER_PARENTS[path] !== null) return null;
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-10 grid grid-cols-4 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)]">
      <PhoneTab badge={needs === 0 ? null : <Badge className="bg-amber">{needs}{PAGE.isReceiver && shared.coverage !== "complete" ? " known" : ""}</Badge>} current={path === "/needs-you"} icon="inbox" name="Needs you"
        note={PAGE.isReceiver ? null : needsNote} description={PAGE.isReceiver ? needsNote ?? undefined : undefined} to="/needs-you" />
      <PhoneTab badge={running.phoneNote === null ? null : <Badge className={running.isCached ? "bg-amber" : "bg-mint"}>{running.text}{running.isCached ? "?" : ""}</Badge>} current={path === "/running" || path === "/timeline"} icon="pulse" name="Running" note={running.phoneNote} to="/running" />
      <PhoneTab badge={null} current={path === "/plans"} icon="document" name="Plans" note={null} to="/plans" />
      <PhoneTab badge={isUsedUp ? <span className="absolute -top-1 -right-1 size-2.25 rounded-full bg-rose ring-2 ring-surface" /> : null} current={path === "/quota"} icon="gauge" name="Quota" note={isUsedUp ? "a limit is used up" : null} to="/quota" />
    </nav>
  );
}

interface PhoneTabProps {
  to: Path;
  name: string;
  icon: IconName;
  current: boolean;
  badge: ReactNode;
  /** What the badge says, in words. */
  note: string | null;
  description?: string | undefined;
}

function PhoneTab({ to, name, icon, current, badge, note, description }: PhoneTabProps) {
  return (
    <Link aria-current={current ? "page" : undefined} aria-description={description} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-sub aria-[current=page]:text-mint" to={to}>
      <span aria-hidden="true" className="relative"><Icon className="size-6" name={icon} />{badge}</span>
      <span className="text-xs font-semibold">{name}{note === null ? null : <span className="sr-only"> {note}</span>}</span>
    </Link>
  );
}

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`absolute -top-1.5 left-3.5 min-w-4.5 rounded-full px-1 text-center font-mono text-2xs/4.5 font-bold whitespace-nowrap text-on-fill ring-2 ring-surface ${className}`}>{children}</span>;
}
