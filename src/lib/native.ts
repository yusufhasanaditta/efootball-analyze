import { Capacitor, registerPlugin } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { draftFromExtraction, finalizeDraft } from "./buildMatch";
import { groupFrames } from "./frames";
import { actions, getState, uid } from "./store";
import { extractMatch, type ImageInput } from "./vision";

/** Bridge to the Android ScreenCapture plugin (android/app/src/main/java/.../ScreenCapturePlugin.java). */
interface CaptureStatus { running: boolean; pending: number; blackFrames: number }
interface PendingFrame { name: string; time: number; data: string }
interface ScreenCapturePlugin {
  start(): Promise<CaptureStatus>;
  stop(): Promise<CaptureStatus>;
  status(): Promise<CaptureStatus>;
  getPending(o: { limit: number }): Promise<{ frames: PendingFrame[] }>;
  clear(o: { names?: string[] }): Promise<CaptureStatus>;
}

export const ScreenCapture = registerPlugin<ScreenCapturePlugin>("ScreenCapture");
export const isNativeApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

const MAX_PER_MATCH = 8;

export interface ImportResult { saved: number; skipped: number; error?: string }

/**
 * Reads every frame the phone kept, one match per time group, and saves each match
 * with source "auto". Frames are deleted only after their group was read.
 */
export async function importPending(apiKey: string): Promise<ImportResult> {
  const { frames } = await ScreenCapture.getPending({ limit: 48 });
  const res: ImportResult = { saved: 0, skipped: 0 };
  for (const group of groupFrames(frames)) {
    const imgs: ImageInput[] = group.slice(-MAX_PER_MATCH).map((f) => ({ mediaType: "image/jpeg", data: f.data }));
    try {
      const x = await extractMatch(apiKey, imgs);
      if (x.homeTeam && x.awayTeam) {
        const draft = { ...draftFromExtraction(x, getState().profile.teamName), source: "auto" as const };
        draft.date = new Date(group[group.length - 1].time).toISOString();
        actions.saveMatch(finalizeDraft(draft, uid("m")));
        res.saved++;
      } else res.skipped++;
      await ScreenCapture.clear({ names: group.map((f) => f.name) });
    } catch (e) {
      res.error = e instanceof Error ? e.message : String(e);
      break; // keep the rest for the next try
    }
  }
  return res;
}

/** Native capture state for the dashboard; imports kept frames once on open when a key is set. */
export function useNativeCapture(apiKey: string) {
  const native = isNativeApp();
  const [status, setStatus] = useState<CaptureStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const tried = useRef(false);

  const refresh = useCallback(async () => {
    if (native) setStatus(await ScreenCapture.status());
  }, [native]);

  const runImport = useCallback(async () => {
    if (!native || !apiKey) return;
    setBusy(true);
    try { setResult(await importPending(apiKey)); }
    catch (e) { setResult({ saved: 0, skipped: 0, error: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); await refresh(); }
  }, [native, apiKey, refresh]);

  useEffect(() => {
    if (!native) return;
    void (async () => {
      const s = await ScreenCapture.status();
      setStatus(s);
      if (s.pending > 0 && apiKey && !tried.current) { tried.current = true; await runImport(); }
    })();
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [native, apiKey, refresh, runImport]);

  const start = async () => {
    try { setStatus(await ScreenCapture.start()); }
    catch (e) { setResult({ saved: 0, skipped: 0, error: e instanceof Error ? e.message : String(e) }); }
  };
  const stop = async () => setStatus(await ScreenCapture.stop());
  const discard = async () => { setStatus(await ScreenCapture.clear({})); setResult(null); };

  return { native, status, busy, result, start, stop, runImport, discard };
}
