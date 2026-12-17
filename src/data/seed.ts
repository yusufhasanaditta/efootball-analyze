import type { Manager, PlayerCard, Position } from "../lib/types";

/**
 * Starter database. Overall values are approximate starting points, not
 * official card data: users edit them or add their own cards.
 */
const P = (name: string, position: Position, overall: number, club: string, nationality: string): PlayerCard => ({
  id: "seed_" + name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_"),
  name, position, overall, club, nationality, cardType: "Standard",
});

export const SEED_PLAYERS: PlayerCard[] = [
  P("Thibaut Courtois", "GK", 89, "Real Madrid", "Belgium"),
  P("Alisson", "GK", 88, "Liverpool", "Brazil"),
  P("Gianluigi Donnarumma", "GK", 87, "Manchester City", "Italy"),
  P("Virgil van Dijk", "CB", 89, "Liverpool", "Netherlands"),
  P("William Saliba", "CB", 88, "Arsenal", "France"),
  P("Ruben Dias", "CB", 88, "Manchester City", "Portugal"),
  P("Antonio Rudiger", "CB", 87, "Real Madrid", "Germany"),
  P("Achraf Hakimi", "RB", 88, "Paris Saint-Germain", "Morocco"),
  P("Trent Alexander-Arnold", "RB", 87, "Real Madrid", "England"),
  P("Alphonso Davies", "LB", 86, "Bayern Munchen", "Canada"),
  P("Nuno Mendes", "LB", 87, "Paris Saint-Germain", "Portugal"),
  P("Rodri", "DMF", 90, "Manchester City", "Spain"),
  P("Declan Rice", "DMF", 88, "Arsenal", "England"),
  P("Pedri", "CMF", 89, "FC Barcelona", "Spain"),
  P("Federico Valverde", "CMF", 88, "Real Madrid", "Uruguay"),
  P("Vitinha", "CMF", 88, "Paris Saint-Germain", "Portugal"),
  P("Kevin De Bruyne", "CMF", 87, "Napoli", "Belgium"),
  P("Jude Bellingham", "AMF", 89, "Real Madrid", "England"),
  P("Martin Odegaard", "AMF", 88, "Arsenal", "Norway"),
  P("Jamal Musiala", "AMF", 88, "Bayern Munchen", "Germany"),
  P("Bruno Fernandes", "AMF", 87, "Manchester United", "Portugal"),
  P("Vinicius Junior", "LWF", 90, "Real Madrid", "Brazil"),
  P("Raphinha", "LWF", 88, "FC Barcelona", "Brazil"),
  P("Khvicha Kvaratskhelia", "LWF", 87, "Paris Saint-Germain", "Georgia"),
  P("Mohamed Salah", "RWF", 90, "Liverpool", "Egypt"),
  P("Lamine Yamal", "RWF", 89, "FC Barcelona", "Spain"),
  P("Bukayo Saka", "RWF", 88, "Arsenal", "England"),
  P("Ousmane Dembele", "RWF", 89, "Paris Saint-Germain", "France"),
  P("Kylian Mbappe", "CF", 91, "Real Madrid", "France"),
  P("Erling Haaland", "CF", 91, "Manchester City", "Norway"),
  P("Harry Kane", "CF", 90, "Bayern Munchen", "England"),
  P("Robert Lewandowski", "CF", 87, "FC Barcelona", "Poland"),
  P("Lautaro Martinez", "CF", 88, "Inter", "Argentina"),
  P("Lionel Messi", "SS", 88, "Inter Miami", "Argentina"),
];

export const SEED_MANAGERS: Manager[] = [
  { id: "seed_m_quick", name: "Quick Counter coach", playstyle: "Quick Counter", formation: "4-3-3" },
  { id: "seed_m_possession", name: "Possession Game coach", playstyle: "Possession Game", formation: "4-2-1-3" },
  { id: "seed_m_lbc", name: "Long Ball Counter coach", playstyle: "Long Ball Counter", formation: "4-4-2" },
  { id: "seed_m_wide", name: "Out Wide coach", playstyle: "Out Wide", formation: "4-1-2-3" },
  { id: "seed_m_long", name: "Long Ball coach", playstyle: "Long Ball", formation: "3-2-4-1" },
];
