import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { actions, getState, onDataChange } from "./store";
import { fromItems, mergeItems, toItems, type Item } from "./sync";
import type { PlayerCard, Position } from "./types";

/**
 * Optional cloud accounts + sync via Supabase. Configured at build time
 * (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) or in Settings. The anon key is
 * public by design: row-level security in supabase/schema.sql protects data.
 * The SDK is loaded lazily so the app stays small when cloud is off.
 */
const CFG_KEY = "efs.cloudConfig";

export interface CloudConfig { url: string; anonKey: string }

export function getConfig(): CloudConfig | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) ?? "null") as CloudConfig | null;
    if (saved?.url && saved.anonKey) return saved;
  } catch { /* ignore bad JSON */ }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && anonKey ? { url, anonKey } : null;
}

export function saveConfig(c: CloudConfig | null) {
  if (c) localStorage.setItem(CFG_KEY, JSON.stringify(c));
  else localStorage.removeItem(CFG_KEY);
  location.reload();
}

// ---- reactive cloud status -------------------------------------------------
export interface CloudStatus {
  configured: boolean;
  session: Session | null;
  syncing: boolean;
  lastSync: string | null;
  error: string | null;
}
let status: CloudStatus = { configured: !!getConfig(), session: null, syncing: false, lastSync: null, error: null };
const listeners = new Set<() => void>();
const setStatus = (p: Partial<CloudStatus>) => {
  status = { ...status, ...p };
  listeners.forEach((l) => l());
};
export const useCloud = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => status);

// ---- client ----------------------------------------------------------------
let clientPromise: Promise<SupabaseClient> | null = null;
function client(): Promise<SupabaseClient> {
  const cfg = getConfig();
  if (!cfg) return Promise.reject(new Error("Cloud is not configured."));
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(cfg.url, cfg.anonKey, {
      // PKCE puts ?code= in the query string, which doesn't clash with hash routes.
      auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true, autoRefreshToken: true },
    }),
  );
  return clientPromise;
}

/** Call once at startup. Restores the session, syncs, and keeps syncing on change. */
export async function initCloud() {
  if (!getConfig()) return;
  try {
    const sb = await client();
    const { data } = await sb.auth.getSession();
    setStatus({ session: data.session });
    // Drop ?code= from the URL after the magic-link sign-in.
    if (location.search.includes("code=")) history.replaceState(null, "", location.pathname + location.hash);
    sb.auth.onAuthStateChange((_e, session) => {
      const signedIn = !status.session && session;
      setStatus({ session });
      if (signedIn) void syncNow();
    });
    if (data.session) void syncNow();
    void loadCommunity();
    let t: ReturnType<typeof setTimeout> | undefined;
    onDataChange(() => {
      clearTimeout(t);
      t = setTimeout(() => void syncNow(), 2500);
    });
    addEventListener("focus", () => void syncNow());
  } catch (e) {
    setStatus({ error: msg(e) });
  }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e));

export async function signIn(email: string) {
  const sb = await client();
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

export async function signOut() {
  const sb = await client();
  await sb.auth.signOut();
  setStatus({ session: null, lastSync: null });
}

let running: Promise<void> | null = null;
export function syncNow(): Promise<void> {
  if (!status.session) return Promise.resolve();
  running ??= doSync().finally(() => { running = null; });
  return running;
}

async function doSync() {
  const userId = status.session!.user.id;
  setStatus({ syncing: true, error: null });
  try {
    const sb = await client();
    const { data, error } = await sb.from("efs_items").select("kind,id,data,updated_at,deleted").eq("user_id", userId);
    if (error) throw error;
    const remote: Item[] = (data ?? []).map((r) => ({
      kind: r.kind, id: r.id, data: r.data, updatedAt: new Date(r.updated_at).toISOString(), deleted: r.deleted,
    }));
    const s = getState();
    const { merged, push } = mergeItems(toItems(s), remote);
    if (push.length) {
      const rows = push.map((i) => ({
        user_id: userId, kind: i.kind, id: i.id, data: i.data, updated_at: i.updatedAt, deleted: i.deleted,
      }));
      for (let k = 0; k < rows.length; k += 200) {
        const { error: upErr } = await sb.from("efs_items").upsert(rows.slice(k, k + 200));
        if (upErr) throw upErr;
      }
    }
    actions.replaceSynced(fromItems(merged, s.profile));
    setStatus({ syncing: false, lastSync: new Date().toISOString() });
  } catch (e) {
    setStatus({ syncing: false, error: msg(e) });
  }
}

// ---- community cards -------------------------------------------------------
export async function loadCommunity() {
  try {
    const sb = await client();
    const { data, error } = await sb
      .from("community_cards")
      .select("id,name,position,overall,club,nationality,card_type")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) throw error;
    actions.setCommunity((data ?? []).map((r): PlayerCard => ({
      id: "cc_" + r.id, name: r.name, position: r.position as Position, overall: r.overall,
      club: r.club ?? undefined, nationality: r.nationality ?? undefined, cardType: r.card_type ?? undefined,
    })));
  } catch {
    /* community list is optional; keep the cached copy */
  }
}

export async function shareCard(c: PlayerCard) {
  if (!status.session) throw new Error("Sign in to share cards.");
  const sb = await client();
  const { error } = await sb.from("community_cards").insert({
    name: c.name, position: c.position, overall: c.overall,
    club: c.club ?? null, nationality: c.nationality ?? null, card_type: c.cardType ?? null,
  });
  if (error && error.code !== "23505") throw error; // 23505: already shared
  await loadCommunity();
}
