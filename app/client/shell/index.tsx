import type { ComponentType, ReactNode } from "react";
import { Link, Navigate, Outlet, type RouteObject, ScrollRestoration, useLocation } from "react-router";

import { useOverview, useProgress } from "../data/index.ts";
import { ConnectionSheet, ConnectionStatus, linkTo, type Path, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { InsightsScreen } from "../insights/index.tsx";
import { NeedsYouScreen, QuestionScreen, RepliesScreen } from "../needs-you/index.tsx";
import { PlanScreen } from "../plan-reader/index.tsx";
import { PAGE } from "../page/index.ts";
import { BoardScreen, GraphScreen, ListScreen, PlansScreen } from "../plans/index.tsx";
import { QuotaScreen } from "../quota/index.tsx";
import { RunningScreen } from "../running/index.tsx";
import { SettingsScreen } from "../settings/index.tsx";
import { SliceScreen, TimelineScreen } from "../timeline/index.tsx";
import { buttonClass, EmptyState, ErrorState, Loading } from "../ui/index.ts";
import { DesktopBar } from "./desktop-bar.tsx";
import { useFocusAfterNavigation } from "./focus.ts";
import { PhoneTabs } from "./phone-tabs.tsx";

/** Every screen, under its address. The type asks for one component for each. */
const SCREENS: Readonly<Record<Path, ComponentType>> = {
  "/needs-you": NeedsYouScreen,
  "/question": QuestionScreen,
  "/replies": RepliesScreen,
  "/running": RunningScreen,
  "/timeline": TimelineScreen,
  "/plans": PlansScreen,
  "/plan": PlanScreen,
  "/slice": SliceScreen,
  "/list": ListScreen,
  "/board": BoardScreen,
  "/graph": GraphScreen,
  "/quota": QuotaScreen,
  "/insights": InsightsScreen,
  "/settings": SettingsScreen,
};

export const routes: RouteObject[] = [
  {
    path: "/",
    Component: Shell,
    ErrorBoundary: Broken,
    children: [
      { index: true, Component: FirstScreen },
      ...Object.entries(SCREENS).map(([path, Component]) => ({ path, Component })),
      { path: "*", Component: UnknownAddress },
    ],
  },
];

function Shell() {
  const isPhone = useIsPhone();
  const rememberLink = useFocusAfterNavigation();
  return (
    <div className="flex min-h-dvh flex-col" onClickCapture={rememberLink}>
      {isPhone || PAGE.isReceiver ? null : <DesktopBar />}
      <Content />
      {isPhone ? <>{PAGE.isReceiver ? null : <PhoneTabs />}<ConnectionSheet /></> : null}
      <ConnectionStatus />
      <ScrollRestoration storageKey="upshot.scroll" />
    </div>
  );
}

function Content() {
  const progress = useProgress();
  const overview = useOverview();
  const { project } = useParameters();
  const { pathname } = useLocation();
  // The first address only leads on to a screen. It does so at once, so that the tabs are there if the projects are not.
  if (PAGE.isReceiver && pathname !== "/running") return <Navigate replace to="/running" />;
  if (pathname === "/") return <Outlet />;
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
  return <Outlet />;
}

/** A phone starts with what needs the person. A wide page shows that in its bar, so it starts with the projects. */
function FirstScreen() {
  return <Navigate replace to={useIsPhone() ? "/needs-you" : "/plans"} />;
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
