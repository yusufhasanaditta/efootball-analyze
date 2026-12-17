import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "@fontsource-variable/geist";
import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* HashRouter: GitHub Pages has no server-side routing fallback. */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);

// Installable app + offline shell. Production only, so dev reloads stay fresh.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
