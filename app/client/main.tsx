import "./setup.ts";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";

import { installWorker } from "./page/index.ts";
import { routes } from "./shell/index.tsx";
import { SignInGate, startSignIn } from "./sign-in/index.tsx";
import "./styles.css";

// First of all, because this takes the ticket out of the address before the router reads it.
void startSignIn();
installWorker();

const router = createBrowserRouter(routes);

const root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
createRoot(root).render(
  <StrictMode>
    <SignInGate>
      <RouterProvider router={router} />
    </SignInGate>
  </StrictMode>,
);
