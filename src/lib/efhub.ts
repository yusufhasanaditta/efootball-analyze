/**
 * efHub (efhub.com) is a fan site with eFootball mobile player and manager cards.
 * It has no public API and reserves its rights, so eFScore only links to it:
 * a search link for any name, or a card link the user pastes in.
 */
const ORIGIN = "https://efhub.com";

export type EfhubKind = "players" | "managers";

export function efhubSearchUrl(name: string, kind: EfhubKind = "players"): string {
  return `${ORIGIN}/${kind}?search=${encodeURIComponent(name.trim())}`;
}

/**
 * Accepts a pasted efHub card link and returns its canonical form, or null if it
 * is not one. Only https://efhub.com/players/<id> and /managers/<id> pass, so a
 * stored link can never point anywhere else.
 */
export function parseEfhubUrl(input: string, kind?: EfhubKind): string | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || (u.hostname !== "efhub.com" && u.hostname !== "www.efhub.com")) return null;
  const m = /^\/(players|managers)\/(\d{4,20})\/?$/.exec(u.pathname);
  if (!m || (kind && m[1] !== kind)) return null;
  return `${ORIGIN}/${m[1]}/${m[2]}`;
}

/** The card link if the user attached one, else a search for the name. */
export const efhubLink = (name: string, url: string | undefined, kind: EfhubKind = "players") =>
  (url && parseEfhubUrl(url, kind)) || efhubSearchUrl(name, kind);
