import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { refusalToTell } from "./lib/queryErrors";
import { adoptWorkspaceFromUrl, setEmbeddedSession } from "./api/session";
import { Plan3DEmbed, toApp } from "./pages/map/Plan3DEmbed";
import { ToastHost, showToast } from "./components/Toast";
import { DialogHost } from "./lib/dialogs";
import "./index.css";

function handleError(error: unknown, meta?: Record<string, unknown>) {
  if (refusalToTell(error, meta)) showToast("You don't have permission to do that.");
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 10_000 },
  },
  queryCache: new QueryCache({ onError: (error, query) => handleError(error, query.meta) }),
  mutationCache: new MutationCache({ onError: (error) => handleError(error) }),
});

const root = ReactDOM.createRoot(document.getElementById("root")!);

if (window.location.pathname.startsWith("/embed/")) {
  // Inside ARGUS Field: the app hands over its sign-in, then the page shows (pages/map/Plan3DEmbed).
  const path = window.location.pathname.slice("/embed".length) + window.location.search;
  (window as unknown as { argusEmbed: (cfg: { baseUrl: string; token: string; workspaceId?: string }) => void }).argusEmbed = (cfg) => {
    setEmbeddedSession(cfg);
    root.render(
      <QueryClientProvider client={queryClient}>
        <Plan3DEmbed path={path} />
        <ToastHost />
      </QueryClientProvider>,
    );
  };
  toApp({ ready: true });
} else {
adoptWorkspaceFromUrl();

root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
      <ToastHost />
      <DialogHost />
    </QueryClientProvider>
  </React.StrictMode>,
);
}
