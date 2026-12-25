import { hookstate, useHookstate } from "@hookstate/core";
import { type ReactNode, useState } from "react";

import { ConnectionProblem, isSignedIn, onSignInChange, onSignOut, signIn, signOut, takeTicket } from "../connection/index.ts";
import { endData, forgetData, startLive, tryAgain, useConnection, useHasData, useIsDemo } from "../data/index.ts";
import { loadNewVersion, PAGE, unsubscribeAlerts } from "../page/index.ts";
import { PairPhone } from "./pair.tsx";
import { Button, EmptyState, ErrorState, type IconName } from "../ui/index.ts";

/** Set when the link in the address did not sign this browser in, and nothing else did. */
const isLinkRefused = hookstate(false);

/** Signs in with the ticket in the address, or with what this browser saved. Call it once, before the page draws. */
export async function startSignIn(): Promise<void> {
  onSignInChange(() => {
    if (isSignedIn()) {
      isLinkRefused.set(false);
      startLive();
    } else {
      endData();
    }
  });
  onSignOut(forgetData);
  const ticket = takeTicket();
  if (ticket !== null && !PAGE.isPhoneListener) {
    try {
      await signIn(ticket);
    } catch (error) {
      // An earlier sign-in of this browser may still work.
      if (!isSignedIn() && !(error instanceof ConnectionProblem && error.reason === "unreachable")) {
        isLinkRefused.set(true);
        return;
      }
    }
  }
  startLive();
}

export async function endSignIn(): Promise<void> {
  await Promise.all([signOut(), unsubscribeAlerts()]);
  forgetData();
}

/** Shows the app to a signed-in browser, and otherwise says what to do. The app stays while its server is away. */
export function SignInGate({ children, keepReceiverShell }: { children: ReactNode; keepReceiverShell: boolean }) {
  const connection = useConnection();
  const hasData = useHasData();
  const isRefused = useHookstate(isLinkRefused).get();
  if (isRefused) return <SignInAgain icon="clock" title="This link no longer works">A sign-in link works once, for 30 seconds.</SignInAgain>;
  switch (connection) {
    case "sign-in-needed":
      if (PAGE.isPhoneListener) return <PairPhone />;
      return <SignInAgain icon="computer" title="Open the dashboard again">A sign-in ends when the dashboard&apos;s server stops. Drafts stay in this browser.</SignInAgain>;
    case "signed-out":
      return <SignInAgain icon="check" title="You are signed out">This browser keeps none of your data.</SignInAgain>;
    case "different-server":
      return (
        <Problem title="This is a different server" onRetry={tryAgain}>
          Another program answers at this address, so the page sent it nothing. <HowToOpen />
        </Problem>
      );
    case "unverified":
      return <Problem title="Server identity could not be verified" onRetry={tryAgain}>
        The server did not provide a readable identity proof. Try again to check this connection.
      </Problem>;
    case "live":
    case "demo":
    case "updated":
      if (hasData) return children;
      break;
    case "connecting":
    case "reconnecting":
    case "unreachable":
      if (hasData || (keepReceiverShell && isSignedIn())) return children;
  }
  if (connection === "updated") return <OldPage />;
  if (PAGE.isReceiver && connection === "unreachable") {
    return <Problem title="Receiver unreachable" onRetry={tryAgain}>Check your private network connection.</Problem>;
  }
  if (PAGE.isReceiver && (connection === "connecting" || connection === "reconnecting")) {
    return <p className="p-6" role="status">Checking the receiver</p>;
  }
  if (connection === "unreachable") {
    return <Problem title="The dashboard is not answering" onRetry={tryAgain}>{PAGE.isPhoneListener ? "Your PC may be asleep, switched off, or off the private network." : "Its server may have stopped."} <HowToOpen /></Problem>;
  }
  return <p className="p-6" role="status">Opening the dashboard</p>;
}

function SignInAgain({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return <Alone><EmptyState icon={icon} title={title}>{children} <HowToOpen /></EmptyState></Alone>;
}

function Problem({ title, children, onRetry }: { title: string; children: ReactNode; onRetry: () => Promise<void> }) {
  return <Alone><ErrorState title={title} onRetry={onRetry}>{children}</ErrorState></Alone>;
}

/** The server's data is in a form that this page does not know, and there is nothing older to show. */
function OldPage() {
  const [isLoading, setLoading] = useState(false);
  const reload = () => {
    setLoading(true);
    void loadNewVersion();
  };
  return (
    <Alone>
      <EmptyState action={<Button pending={isLoading} tone="primary" onClick={reload}>Reload the page</Button>} icon="retry" title="Upshot was updated">
        This page is from another version than its server. Drafts stay.
      </EmptyState>
    </Alone>
  );
}

function Alone({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-xl p-4"><h1 className="sr-only">Upshot</h1>{children}</main>;
}

function HowToOpen() {
  if (PAGE.isReceiver) return "Ask the receiver operator if you need a new pairing code.";
  if (PAGE.isPhoneListener) return "Open it again from the dashboard on your PC.";
  return <>On this PC, run <OpenCommand /> to open it.</>;
}

/** The command that opens this server's page. The demo has a server of its own. */
export function OpenCommand() {
  return <code className="font-mono whitespace-nowrap text-ink">{useIsDemo() ? "upshot dashboard --demo" : "upshot dashboard"}</code>;
}
