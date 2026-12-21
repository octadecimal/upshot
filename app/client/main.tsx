import "./setup.ts";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";

import { installWorker, PAGE } from "./page/index.ts";
import { ReceiverAdmin } from "./receiver-admin/index.tsx";
import { routes } from "./shell/index.tsx";
import { SignInGate, startSignIn } from "./sign-in/index.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
const app = createRoot(root);
if (PAGE.isReceiverAdmin) {
  app.render(<StrictMode><ReceiverAdmin /></StrictMode>);
} else {
  // This takes the ticket out of the address before the router reads it.
  void startSignIn();
  installWorker();
  const router = createBrowserRouter(routes);
  app.render(<StrictMode>
    <SignInGate>
      <RouterProvider router={router} />
    </SignInGate>
  </StrictMode>);
}
