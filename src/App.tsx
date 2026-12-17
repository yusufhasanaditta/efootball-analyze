import { lazy, Suspense } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import Database from "./pages/Database";
import Home from "./pages/Home";
import MatchEditor from "./pages/MatchEditor";
import MatchPage from "./pages/MatchPage";
import PlayerPage from "./pages/PlayerPage";
import Settings from "./pages/Settings";
import Squad from "./pages/Squad";

// Capture pulls in the Anthropic SDK + zod; load it only when opened.
const Capture = lazy(() => import("./pages/Capture"));

const NAV = [
  { to: "/", label: "Matches", icon: "▦" },
  { to: "/capture", label: "Capture", icon: "◉" },
  { to: "/squad", label: "My Squad", icon: "♟" },
  { to: "/database", label: "Database", icon: "☰" },
  { to: "/settings", label: "Settings", icon: "⚙" },
];

export default function App() {
  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">eF<span>Score</span></NavLink>
        <nav className="topnav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"}>{n.label}</NavLink>
          ))}
        </nav>
      </header>
      <main className="content">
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
      </main>
      <nav className="tabbar" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"}>
            <span aria-hidden>{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
