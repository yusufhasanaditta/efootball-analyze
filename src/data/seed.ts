import type { Manager, PlayerCard } from "../lib/types";
import { PLAYER_ROWS } from "./players";

/**
 * Starter database built from src/data/players.ts. Overall values are
 * approximate starting points, not official card data.
 */
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export const SEED_PLAYERS: PlayerCard[] = (() => {
  const seen = new Set<string>();
  const out: PlayerCard[] = [];
  for (const [name, position, overall, club, nationality] of PLAYER_ROWS) {
    let id = "seed_" + slug(name);
    // Same name at two clubs (e.g. two "Luis Suarez"): keep both, disambiguate id.
    if (seen.has(id)) id += "_" + slug(club);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, position, overall, club, nationality, cardType: "Standard" });
  }
  return out;
})();

const M = (name: string, playstyle: string, formation: string): Manager => ({
  id: "seed_m_" + slug(name), name, playstyle, formation,
});

/** Approximate playstyle and formation for each coach, as starting points. */
export const SEED_MANAGERS: Manager[] = [
  M("Pep Guardiola", "Possession Game", "4-2-3-1"),
  M("Carlo Ancelotti", "Quick Counter", "4-3-3"),
  M("Xabi Alonso", "Possession Game", "3-4-2-1"),
  M("Hansi Flick", "Quick Counter", "4-2-3-1"),
  M("Luis Enrique", "Possession Game", "4-3-3"),
  M("Mikel Arteta", "Possession Game", "4-3-3"),
  M("Arne Slot", "Quick Counter", "4-2-3-1"),
  M("Diego Simeone", "Long Ball Counter", "4-4-2"),
  M("Simone Inzaghi", "Out Wide", "3-5-2"),
  M("Antonio Conte", "Out Wide", "3-5-2"),
  M("Vincent Kompany", "Possession Game", "4-2-3-1"),
  M("Enzo Maresca", "Possession Game", "4-2-3-1"),
  M("Ruben Amorim", "Out Wide", "3-4-3"),
  M("Unai Emery", "Quick Counter", "4-4-2"),
  M("Eddie Howe", "Quick Counter", "4-3-3"),
  M("Thomas Tuchel", "Quick Counter", "4-2-3-1"),
  M("Julian Nagelsmann", "Quick Counter", "4-2-3-1"),
  M("Didier Deschamps", "Long Ball Counter", "4-2-3-1"),
  M("Lionel Scaloni", "Quick Counter", "4-4-2"),
  M("Roberto Martinez", "Possession Game", "4-3-3"),
  M("Luis de la Fuente", "Possession Game", "4-3-3"),
  M("Massimiliano Allegri", "Long Ball Counter", "3-5-2"),
  M("Jose Mourinho", "Long Ball Counter", "4-2-3-1"),
  M("Gian Piero Gasperini", "Out Wide", "3-4-2-1"),
  M("Thiago Motta", "Possession Game", "4-2-3-1"),
  M("Jurgen Klopp", "Quick Counter", "4-3-3"),
  M("Zinedine Zidane", "Quick Counter", "4-3-3"),
  M("Erik ten Hag", "Possession Game", "4-2-3-1"),
  M("Andoni Iraola", "Quick Counter", "4-2-3-1"),
  M("Roberto De Zerbi", "Possession Game", "4-2-3-1"),
  M("Long Ball coach", "Long Ball", "3-2-4-1"),
];
