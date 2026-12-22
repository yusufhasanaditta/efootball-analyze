import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MATCH_MODES, POSITIONS, TEAM_PLAYSTYLES } from "./types";

/**
 * Reads eFootball screenshots with Claude vision and returns structured JSON.
 * Runs in the browser with the user's own API key (static site, no backend).
 */
const MODEL = "claude-opus-5-5";

const num = z.number().nullable();
const pos = z.enum(POSITIONS as [string, ...string[]]);

const TeamStatsSchema = z.object({
  possession: num, shots: num, shotsOnTarget: num, passes: num, successfulPasses: num,
  crosses: num, interceptions: num, tackles: num, saves: num, fouls: num,
  offsides: num, corners: num, freeKicks: num,
});

export const MatchExtractionSchema = z.object({
  mode: z.enum(MATCH_MODES as unknown as [string, ...string[]]).nullable(),
  homeTeam: z.string(),
  awayTeam: z.string(),
  homeScore: z.number(),
  awayScore: z.number(),
  stats: z.object({ home: TeamStatsSchema, away: TeamStatsSchema }),
  players: z.array(z.object({
    name: z.string(),
    position: pos,
    side: z.enum(["home", "away"]),
    minutes: num,
    goals: z.number(),
    assists: z.number(),
    gameRating: num,
    passes: num, accuratePasses: num, keyPasses: num, shots: num, shotsOnTarget: num,
    tackles: num, interceptions: num, saves: num,
    yellow: z.boolean(),
    red: z.boolean(),
  })),
  events: z.array(z.object({
    minute: z.number(),
    type: z.enum(["goal", "own_goal", "yellow", "red"]),
    side: z.enum(["home", "away"]),
    player: z.string(),
    assist: z.string().nullable(),
  })),
});
export type MatchExtraction = z.infer<typeof MatchExtractionSchema>;

export const SquadExtractionSchema = z.object({
  teamName: z.string().nullable(),
  managerName: z.string().nullable(),
  formation: z.string().nullable(),
  /** Manager team playstyle proficiency, when the manager card is visible. */
  managerProficiency: z.array(z.object({
    playstyle: z.enum(TEAM_PLAYSTYLES as unknown as [string, ...string[]]),
    value: z.number(),
  })),
  players: z.array(z.object({
    name: z.string(),
    position: pos,
    overall: num,
    cardType: z.string().nullable(),
    playstyle: z.string().nullable(),
    level: num,
    maxLevel: num,
    skills: z.array(z.string()),
  })),
});
export type SquadExtraction = z.infer<typeof SquadExtractionSchema>;

const MATCH_PROMPT = `These are screenshots from one eFootball match (post-match stats screen, player ratings screen, match summary, or gameplay frames).
Extract everything visible into the schema.
- Team stats: copy the numbers exactly. Use null for any stat not visible in any screenshot.
- Players: list every player whose name is visible, with position abbreviation as eFootball shows it (GK, CB, LB, RB, DMF, CMF, LMF, RMF, AMF, LWF, RWF, SS, CF), the side they played for, and their match rating if shown.
- Per-player numbers (passes, shots, tackles…) are usually NOT shown by eFootball: use null unless you can read them. Never guess numbers.
- minutes: null if unknown. goals/assists: count from the scorer list / summary; 0 if none.
- events: goals and cards with minute, from the match summary if visible.
- mode: the game mode if a screen shows it (Division = eFootball League / division match, Event, Friendly, Co-op, Tour); else null.
If a screenshot is not from eFootball or is unreadable, still return the schema with what you can read.`;

const SQUAD_PROMPT = `These are screenshots of an eFootball squad / team / player list screen.
Extract every player card visible: name, position abbreviation (GK, CB, LB, RB, DMF, CMF, LMF, RMF, AMF, LWF, RWF, SS, CF), overall rating if shown (else null), card type if shown (Standard, Epic, Highlight, Show Time, POTW, Big Time…; else null).
For each player, if shown: playstyle (e.g. Goal Poacher, Orchestrator, Box-to-Box), level and max level (e.g. "Lv 32/50" gives 32 and 50), and listed skills; else null or an empty list.
Also the team name, manager name and formation if visible (else null), and the manager's team playstyle proficiency numbers (Possession Game, Quick Counter, Long Ball Counter, Out Wide, Long Ball, Overload) if a manager card is shown; else an empty list. Never invent players or numbers.`;

export interface ImageInput {
  mediaType: "image/png" | "image/jpeg" | "image/webp";
  data: string; // base64, no prefix
}

async function extract<S extends z.ZodType>(apiKey: string, images: ImageInput[], prompt: string, schema: S): Promise<z.infer<S>> {
  if (!apiKey) throw new Error("Add your Anthropic API key in Settings first.");
  if (images.length === 0) throw new Error("Add at least one screenshot.");

  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const format = zodOutputFormat(schema);
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format },
    messages: [{
      role: "user",
      content: [
        ...images.map((img) => ({
          type: "image" as const,
          source: { type: "base64" as const, media_type: img.mediaType, data: img.data },
        })),
        { type: "text" as const, text: prompt },
      ],
    }],
  });

  if (response.stop_reason === "refusal") throw new Error("The model declined to read these images.");
  if (response.stop_reason === "max_tokens") throw new Error("Response was cut off. Try fewer screenshots at once.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = schema.safeParse(JSON.parse(text));
  if (!parsed.success) throw new Error("Could not parse the extracted data. Try clearer screenshots.");
  return parsed.data;
}

export const claudeMatch = (apiKey: string, images: ImageInput[]) =>
  extract(apiKey, images, MATCH_PROMPT, MatchExtractionSchema);

export const claudeSquad = (apiKey: string, images: ImageInput[]) =>
  extract(apiKey, images, SQUAD_PROMPT, SquadExtractionSchema);

// ---------- Google Gemini (free tier, user's own key from aistudio.google.com) ----------
const GEMINI_MODELS = ["gemini-flash-latest", "gemini-2.5-flash"];

function jsonSchemaFor(schema: z.ZodType) {
  const js = z.toJSONSchema(schema) as Record<string, unknown>;
  delete js.$schema;
  return js;
}

async function extractGemini<S extends z.ZodType>(apiKey: string, images: ImageInput[], prompt: string, schema: S): Promise<z.infer<S>> {
  if (!apiKey) throw new Error("Add your free Gemini key in Settings first.");
  if (images.length === 0) throw new Error("Add at least one screenshot.");
  const body = JSON.stringify({
    contents: [{
      role: "user",
      parts: [
        ...images.map((img) => ({ inline_data: { mime_type: img.mediaType, data: img.data } })),
        { text: prompt },
      ],
    }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: jsonSchemaFor(schema), temperature: 0 },
  });

  let lastErr = "";
  for (const model of GEMINI_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body,
    });
    if (res.status === 404) { lastErr = `Model ${model} not found`; continue; }
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      const msg = await res.text();
      if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) throw new Error("Gemini rejected the key. Check it in Settings.");
      throw new Error(`Gemini error ${res.status}. Try fewer or clearer screenshots.`);
    }
    if (res.status === 429) throw new Error("Gemini free limit reached for now. Wait a minute, or switch to the free on-device reader in Settings.");
    if (!res.ok) throw new Error(`Gemini error ${res.status}. Try again in a moment.`);
    const data = await res.json() as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };
    if (data.promptFeedback?.blockReason) throw new Error("Gemini declined to read these images.");
    const cand = data.candidates?.[0];
    if (cand?.finishReason === "MAX_TOKENS") throw new Error("Response was cut off. Try fewer screenshots at once.");
    const text = cand?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    let json: unknown;
    try { json = JSON.parse(text); } catch { throw new Error("Could not parse Gemini's answer. Try clearer screenshots."); }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new Error("Could not parse the extracted data. Try clearer screenshots.");
    return parsed.data;
  }
  throw new Error(lastErr || "No Gemini model available.");
}

export const geminiMatch = (apiKey: string, images: ImageInput[]) =>
  extractGemini(apiKey, images, MATCH_PROMPT, MatchExtractionSchema);

export const geminiSquad = (apiKey: string, images: ImageInput[]) =>
  extractGemini(apiKey, images, SQUAD_PROMPT, SquadExtractionSchema);

/** Shrink big screenshots before upload: cheaper and faster, still readable. */
export async function toImageInput(src: Blob | HTMLCanvasElement, maxSide = 1600): Promise<ImageInput> {
  const bitmap = src instanceof HTMLCanvasElement ? src : await createImageBitmap(src);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  return { mediaType: "image/jpeg", data: dataUrl.slice(dataUrl.indexOf(",") + 1) };
}
