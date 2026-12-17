import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* HashRouter: GitHub Pages has no server-side routing fallback. */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
