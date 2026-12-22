// Free, on-device screen reading: Tesseract.js runs OCR in a web worker,
// then the pure parsers in ocrParse.ts turn the text into match / squad data.
// No key, no server: screenshots never leave the phone. The language file
// (~4 MB) is fetched once from the CDN and cached by the browser.
import type { Worker } from "tesseract.js";
import { parseMatchPages, parseSquadPages, type OcrLine, type OcrPage } from "./ocrParse";
import type { ImageInput, MatchExtraction, SquadExtraction } from "./vision";

export type Progress = (msg: string) => void;

/** The screenshots were read but held no usable data (not a stats screen, too blurry). */
export class NoDataError extends Error {}

let workerP: Promise<Worker> | null = null;
let progressCb: Progress | null = null;

function getWorker(): Promise<Worker> {
  if (!workerP) {
    workerP = import("tesseract.js").then(({ createWorker }) =>
      createWorker("eng", 1, {
        logger: (m) => {
          if (m.status === "loading language traineddata" || m.status === "initializing api") progressCb?.("Loading the free reader (first time only)…");
        },
      }),
    ).catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

/** eFootball draws white text on dark panels: OCR reads dark-on-light far better. */
async function prepare(img: ImageInput): Promise<HTMLCanvasElement> {
  const blob = await (await fetch(`data:${img.mediaType};base64,${img.data}`)).blob();
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(2.5, Math.max(1, 2000 / bmp.width));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const im = ctx.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = g;
    sum += g;
  }
  const invert = sum / (d.length / 4) < 128;
  for (let i = 0; i < d.length; i += 4) {
    let g = invert ? 255 - d[i] : d[i];
    g = Math.max(0, Math.min(255, (g - 128) * 1.6 + 128)); // contrast
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}

async function readPages(images: ImageInput[], onProgress?: Progress): Promise<OcrPage[]> {
  if (images.length === 0) throw new Error("Add at least one screenshot.");
  progressCb = onProgress ?? null;
  try {
    const worker = await getWorker();
    const pages: OcrPage[] = [];
    for (const [i, img] of images.entries()) {
      onProgress?.(`Reading screenshot ${i + 1} of ${images.length} on this device…`);
      const canvas = await prepare(img);
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      const lines: OcrLine[] = [];
      for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) {
        const text = l.text.trim();
        if (text) lines.push({ text, x0: l.bbox.x0, x1: l.bbox.x1, y0: l.bbox.y0 });
      }
      pages.push({ width: canvas.width, lines });
    }
    return pages;
  } finally {
    progressCb = null;
  }
}

export async function ocrMatch(images: ImageInput[], userTeam: string, onProgress?: Progress): Promise<MatchExtraction> {
  const x = parseMatchPages(await readPages(images, onProgress), userTeam);
  const hasStats = Object.values(x.stats.home).some((v) => v != null);
  if (!hasStats && x.players.length === 0 && x.events.length === 0) {
    throw new NoDataError("The free reader found no match data. Use the post-match Stats or Player Ratings screen, sharp and full screen, or enter it by hand.");
  }
  return x;
}

export async function ocrSquad(images: ImageInput[], onProgress?: Progress): Promise<SquadExtraction> {
  const s = parseSquadPages(await readPages(images, onProgress));
  if (s.players.length === 0) throw new NoDataError("The free reader found no player cards. Try a sharper screenshot of the squad list.");
  return s;
}
