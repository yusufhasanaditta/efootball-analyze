import { lazy, Suspense, useEffect } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Icon, type IconName } from "./components/icons";
import { initCloud, useCloud } from "./lib/cloud";
import { actions, useStore } from "./lib/store";
import Database from "./pages/Database";
import Home from "./pages/Home";
import MatchEditor from "./pages/MatchEditor";
import MatchPage from "./pages/MatchPage";
import PlayerPage from "./pages/PlayerPage";
import Settings from "./pages/Settings";
import Squad from "./pages/Squad";

// Capture pulls in the Anthropic SDK + zod; load it only when opened.
const Capture = lazy(() => import("./pages/Capture"));

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Matches", icon: "matches" },
  { to: "/capture", label: "Capture", icon: "capture" },
  { to: "/squad", label: "My Squad", icon: "squad" },
  { to: "/database", label: "Database", icon: "database" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

function CloudButton() {
  const c = useCloud();
  const state = !c.configured || !c.session ? "off" : c.error ? "err" : "";
  const label = !c.configured ? "Local only" : !c.session ? "Sign in" : c.syncing ? "Syncing…" : c.error ? "Sync error" : "Synced";
  return (
    <Link to="/settings" className="header-btn" title={c.error ?? label}>
      <Icon name={c.syncing ? "sync" : "cloud"} size={18} />
      <span className="label">{label}</span>
      <span className={`sync-dot ${state}`} aria-hidden="true" />
    </Link>
  );
}

export default function App() {
  const { theme } = useStore();
  const loc = useLocation();

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { void initCloud(); }, []);
  // New page: start at the top and move focus to the content for screen readers.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [loc.pathname]);

  return (
    <>
      <a href="#main" className="skip" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
        Skip to content
      </a>
      <header className="header">
        <Link to="/" className="brand" aria-label="eFScore home">
          <span className="brand-mark" aria-hidden="true">eF</span>
          eFScore
        </Link>
        <span className="header-spacer" />
        <CloudButton />
        <button className="header-btn" onClick={() => actions.setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
          <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
        </button>
      </header>
      <div className="layout">
        <nav className="sidebar" aria-label="Main">
          <div className="side-label">Menu</div>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"} className="nav-link">
              <Icon name={n.icon} />{n.label}
            </NavLink>
          ))}
          <div className="side-foot">Ratings are estimates from on-screen stats. Not affiliated with Konami.</div>
        </nav>
        <main id="main" className="main" tabIndex={-1}>
          <div className="container">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/capture" element={<Suspense fallback={<p className="muted">Loading…</p>}><Capture /></Suspense>} />
              <Route path="/match/new" element={<MatchEditor />} />
              <Route path="/match/:id" element={<MatchPage />} />
              <Route path="/match/:id/edit" element={<MatchEditor />} />
              <Route path="/player/:name" element={<PlayerPage />} />
              <Route path="/squad" element={<Squad />} />
              <Route path="/database" element={<Database />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </div>
        </main>
      </div>
      <nav className="tabbar" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"}>
            <Icon name={n.icon} size={22} />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
