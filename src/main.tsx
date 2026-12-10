import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createBrowserRouter } from "react-router-dom";
// Order matters: tokens first, then base. The UI kit css is imported by src/ui/index.ts.
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/app.css";
// Mira's visual overhaul (2026-12-10): loaded last so it can refine app.css.
import "./styles/overhaul.css";
import { routes } from "./app/routes.tsx";
import { registerServiceWorker } from "./pwa/register.ts";
import { AuthProvider } from "./auth/AuthProvider.tsx";

const container = document.getElementById("root");
if (!container) throw new Error("Root element #root is missing from index.html");

const router = createBrowserRouter(routes);

createRoot(container).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);

// A no-op in dev and tests. In production the Shell shows the update banner.
registerServiceWorker();
