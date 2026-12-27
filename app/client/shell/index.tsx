import { type ComponentType, type ReactNode, useEffect } from "react";
import { Link, Navigate, Outlet, type RouteObject, ScrollRestoration, useLocation } from "react-router";

import { CheckSummaryProvider } from "../checks/index.tsx";
import { Companion } from "../companion/index.tsx";
import { setHistoryProject, useInbox, useOverview, useProgress, useProject } from "../data/index.ts";
import { areaName, ConnectionSheet, ConnectionStatus, isCompanionPath, isReceiverPath, linkTo, PARENTS, RECEIVER_PARENTS, type ReceiverPath, replacingState, Screen, useIsPhone, useParameters, usePath } from "../frame/index.ts";
import { HubScreen } from "../hub/index.tsx";
import { InsightsScreen } from "../insights/index.tsx";
import { NeedsYouScreen, QuestionScreen, RepliesScreen } from "../needs-you/index.tsx";
import { areaForPlan, areaForQuestion, areaForTimelineItem, listedArea, slicePlan } from "../../shared/project-entry.ts";
import { PAGE } from "../page/index.ts";
import { BoardScreen, GraphScreen, ListScreen, PlansScreen } from "../plans/index.tsx";
import { QuotaScreen } from "../quota/index.tsx";
import { RunningScreen } from "../running/index.tsx";
import { SettingsScreen } from "../settings/index.tsx";
import { SignInGate } from "../sign-in/index.tsx";
import { SliceScreen, TimelineScreen } from "../timeline/index.tsx";
import { buttonClass, EmptyState, ErrorState, Loading } from "../ui/index.ts";
import { DesktopBar } from "./desktop-bar.tsx";
import { useFocusAfterNavigation } from "./focus.ts";
import { PhoneTabs } from "./phone-tabs.tsx";
import { PlanTabScreen } from "./plan-tab.tsx";
import { OpenOnPCScreen } from "./receiver.tsx";

/** Every screen, under its address. The type asks for one component for each. */
const SHARED_SCREENS: Readonly<Record<keyof typeof PARENTS & keyof typeof RECEIVER_PARENTS, ComponentType>> = {
  "/needs-you": NeedsYouScreen,
  "/question": QuestionScreen,
  "/replies": RepliesScreen,
  "/running": RunningScreen,
  "/timeline": TimelineScreen,
  "/plans": PlansScreen,
  "/plan": PlanTabScreen,
  "/slice": SliceScreen,
  "/list": ListScreen,
  "/board": BoardScreen,
  "/graph": GraphScreen,
  "/quota": QuotaScreen,
  "/insights": InsightsScreen,
  "/settings": SettingsScreen,
};

const SCREENS: Readonly<Record<keyof typeof PARENTS, ComponentType>> = {
  ...SHARED_SCREENS,
  "/hub": HubScreen,
};

const RECEIVER_SCREENS: Readonly<Record<ReceiverPath, ComponentType>> = {
  ...SHARED_SCREENS,
  "/open-on-pc": OpenOnPCScreen,
  "/companion": Companion,
  "/companion/running": Companion,
  "/companion/plans": Companion,
  "/companion/needs-you": Companion,
  "/companion/quota": Companion,
  "/companion/receiver": Companion,
};

export const routes: RouteObject[] = [
  {
    path: "/",
    Component: Shell,
    ErrorBoundary: Broken,
    children: [
      { index: true, Component: FirstScreen },
      ...(PAGE.isReceiver ? Object.keys(RECEIVER_PARENTS).map((path) => ({ path, Component: BoundReceiverScreen }))
        : Object.entries(SCREENS).map(([path, Component]) => ({ path, Component }))),
      { path: "*", Component: UnknownAddress },
    ],
  },
];

function BoundReceiverScreen() {
  const path = usePath();
  const { project } = useParameters();
  useEffect(() => {
    if (path !== "/timeline") return;
    setHistoryProject(project);
    return () => setHistoryProject(undefined);
  }, [path, project]);
  if (path === null || !isReceiverPath(path)) return <UnknownAddress />;
  const Component = RECEIVER_SCREENS[path];
  return <Component />;
}

function Shell() {
  const isPhone = useIsPhone();
  const path = usePath();
  const rememberLink = useFocusAfterNavigation();
  const companion = PAGE.isReceiver && isCompanionPath(path);
  const showBar = PAGE.isReceiver ? !companion : !isPhone;
  return (
    <SignInGate keepReceiverShell={companion}>
      <CheckSummaryProvider enabled={companion || path !== null && ["/running", "/timeline", "/plan", "/slice", "/list", "/board", "/graph"].includes(path)}>
        <div className="flex min-h-dvh flex-col" onClickCapture={rememberLink}>
          {showBar ? <DesktopBar /> : null}
          <Content />
          {isPhone ? <>{PAGE.isReceiver ? null : <PhoneTabs />}<ConnectionSheet /></> : null}
          <ConnectionStatus />
          <ScrollRestoration storageKey="upshot.scroll" />
        </div>
      </CheckSummaryProvider>
    </SignInGate>
  );
}

function Content() {
  const progress = useProgress();
  const overview = useOverview();
  const { project } = useParameters();
  const path = usePath();
  const { pathname } = useLocation();
  // The first address only leads on to a screen. It does so at once, so that the tabs are there if the projects are not.
  if (pathname === "/" || (PAGE.isReceiver && isCompanionPath(path))) return <Outlet />;
  if (progress === "loading") {
    // Not a `Screen`: its header would go with it, under the finger of a person who was about to press something there.
    return <main className="flex-1"><h1 className="sr-only" tabIndex={-1}>Upshot</h1><Loading>Loading your projects</Loading></main>;
  }
  if (progress === "failed") {
    return (
      <Screen title="Upshot">
        <ErrorState title="Your projects could not be loaded">The dashboard could not read any of them. It tries again by itself, and nothing was changed.</ErrorState>
      </Screen>
    );
  }
  if (project !== null && overview !== null && !overview.data.projects.some(({ id }) => id === project)) {
    return <Missing title="This project is not on the dashboard">It was removed, or the link is wrong.</Missing>;
  }
  return <ProjectAddress><Outlet /></ProjectAddress>;
}

function ProjectAddress({ children }: { children: ReactNode }) {
  const { project, area, plan, slice, question, item } = useParameters();
  const section = useProject(project)?.data;
  const isPhone = useIsPhone();
  const path = usePath();
  const location = useLocation();
  const inbox = useInbox()?.data;
  if (area === null || project === null || PAGE.isReceiver || path === null) return children;
  const repository = section?.name ?? "the repository";
  const phone = isPhone || PAGE.isPhoneListener;
  const known = section?.state === "available" && listedArea(section, area);
  if (!phone && section?.state === "available" && path !== "/hub") {
    const selected = inbox?.questions.find(row => row.id === question && row.projectId === project);
    const itemArea = path === "/timeline" && slice === null ? areaForTimelineItem(section, item) : undefined;
    const corrected = selected ? areaForQuestion(section, selected) : itemArea ?? areaForPlan(section, plan, slice);
    const targetPlan = selected || slice === null ? null : slicePlan(slice);
    const planArea = areaForPlan(section, plan, null);
    const clearPlan = !selected && (targetPlan !== null || itemArea !== undefined)
      && planArea !== undefined && planArea !== corrected;
    if (section.projects?.length && corrected !== undefined && (corrected !== area || clearPlan)) {
      const search = new URLSearchParams(location.search);
      search.set("area", corrected);
      if (clearPlan) {
        search.delete("plan");
        search.delete("worktree");
      }
      const worktreePlan = targetPlan !== null && (plan === null || clearPlan) && !section.plans.some(({ name }) => name === targetPlan)
        ? section.planVersions.find(version => version.plan === targetPlan) : undefined;
      if (worktreePlan?.source.kind === "worktree") {
        search.set("plan", worktreePlan.plan);
        search.set("worktree", worktreePlan.source.id);
      }
      return <Navigate replace state={replacingState(location, location.state)} to={{ ...location, search: search.toString() }} />;
    }
  }
  const message = phone ? `Showing the whole repository, ${repository}. Project views are available on the PC.`
    : section?.state === "available" && !known ? `${areaName(area)} is unavailable. Showing the whole repository, ${repository}.`
    : known && path === "/hub" ? `Showing the whole repository’s Hub for ${repository}.` : null;
  return <>{message === null ? null : <p role="status" className="border-b border-edge bg-surface px-4 py-2 text-sub">{message}</p>}{children}</>;
}

/** A phone starts with what needs the person. A wide page shows that in its bar, so it starts with the projects. */
function FirstScreen() {
  const isPhone = useIsPhone();
  const { search, hash } = useLocation();
  const pathname = PAGE.isReceiver ? "/plans" : isPhone ? "/needs-you" : "/plans";
  return <Navigate replace to={PAGE.isReceiver ? { pathname, search, hash } : pathname} />;
}

function UnknownAddress() {
  return <Missing title="There is nothing at this address">The link may be wrong, or from another version.</Missing>;
}

function Missing({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Screen title="Not found">
      <EmptyState action={<Link className={buttonClass()} to={linkTo("/plans")}>All projects</Link>} icon="warning" title={title}>{children}</EmptyState>
    </Screen>
  );
}

/** Stands in for the page when a part of it fails while it draws. */
function Broken() {
  return (
    <main className="mx-auto w-full max-w-xl p-4">
      <h1 className="sr-only">Upshot</h1>
      <ErrorState title="This page stopped working" onRetry={() => { location.reload(); }}>Your projects are not affected. Load the page again.</ErrorState>
    </main>
  );
}
