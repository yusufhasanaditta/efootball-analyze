// Picks the screen reader the user chose in Settings.
// Default "ocr" is free and fully on-device, so reading always works without any key.
import { getState, type Reader } from "./store";
import { ocrMatch, ocrSquad, type Progress } from "./ocr";
import { claudeMatch, claudeSquad, geminiMatch, geminiSquad, type ImageInput, type MatchExtraction, type SquadExtraction } from "./vision";

export const READER_LABEL: Record<Reader, string> = {
  ocr: "On this phone (free)",
  gemini: "Gemini (free key)",
  claude: "Claude (paid key)",
};

/** The reader actually used: falls back to free OCR when the chosen one has no key. */
export function activeReader(s = getState()): Reader {
  if (s.reader === "gemini" && s.geminiKey) return "gemini";
  if (s.reader === "claude" && s.apiKey) return "claude";
  return "ocr";
}

export async function extractMatch(images: ImageInput[], onProgress?: Progress): Promise<MatchExtraction> {
  const s = getState();
  const r = activeReader(s);
  if (r === "gemini") { onProgress?.("Reading with Gemini…"); return geminiMatch(s.geminiKey, images); }
  if (r === "claude") { onProgress?.("Reading with Claude…"); return claudeMatch(s.apiKey, images); }
  return ocrMatch(images, s.profile.teamName || "My Team", onProgress);
}

export async function extractSquad(images: ImageInput[], onProgress?: Progress): Promise<SquadExtraction> {
  const s = getState();
  const r = activeReader(s);
  if (r === "gemini") { onProgress?.("Reading with Gemini…"); return geminiSquad(s.geminiKey, images); }
  if (r === "claude") { onProgress?.("Reading with Claude…"); return claudeSquad(s.apiKey, images); }
  return ocrSquad(images, onProgress);
}
