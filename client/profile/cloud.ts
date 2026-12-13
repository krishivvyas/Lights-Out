/**
 * Optional "Sign in with Google" (Supabase) that keeps XP, the daily challenge, nickname and outfit
 * the same on every device. Guests never need it, and without VITE_SUPABASE_* everything stays on this device.
 *
 * The Supabase library is only downloaded when someone signs in (or has before), so the home screen stays small.
 * Only public values live here: the project URL and its public "anon" key. Row-level security
 * (supabase/schema.sql) lets each player read and change only their own row.
 */
import type { SupabaseClient, Session } from "@supabase/supabase-js";
import { cleanLook } from "../../shared/cosmetics";
import { mergeProgress, type SavedProgress } from "../../shared/progress";
import { cleanName } from "../../shared/types";
import { getProfile, onProfileSaved, saveProfile } from "./profile";
import { progress } from "./progress";

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
/** is sign-in set up for this copy of the game? */
export const cloudConfigured = !!(URL_ && KEY);

export type CloudStatus = "off" | "out" | "busy" | "in" | "error";
export interface CloudState { status: CloudStatus; /** the Google account's name or email, shown so you know which account */ who: string; err: string }

/** remembers that this browser signed in, so the library is loaded on the next visit */
const FLAG = "lo.cloud";
const flag = { get: () => { try { return localStorage.getItem(FLAG) === "1"; } catch { return false; } }, set: (on: boolean) => { try { if (on) localStorage.setItem(FLAG, "1"); else localStorage.removeItem(FLAG); } catch { /* private mode */ } } };

interface Row { id: string; nickname: string; xp: number; equipped: { look?: string; color?: number }; stats: Partial<SavedProgress> }

class Cloud {
  private s: CloudState = { status: cloudConfigured ? "out" : "off", who: "", err: "" };
  private fns = new Set<() => void>();
  private client: Promise<SupabaseClient> | null = null;
  private uid = "";
  private timer: ReturnType<typeof setTimeout> | undefined;
  private started = false;

  get = () => this.s;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private set(p: Partial<CloudState>) { this.s = { ...this.s, ...p }; for (const f of this.fns) f(); }

  private lib(): Promise<SupabaseClient> {
    this.client ??= import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } }),
    );
    return this.client;
  }

  /** On start: only wakes up if this browser signed in before, or is coming back from Google. */
  async init() {
    if (!cloudConfigured || this.started) return;
    const q = new URLSearchParams(location.search);
    const returning = q.has("code") || q.has("error_description");
    if (!flag.get() && !returning) return;
    this.started = true;
    if (q.has("error_description")) this.set({ status: "error", err: q.get("error_description") ?? "" });
    try {
      const sb = await this.lib();
      sb.auth.onAuthStateChange((ev, session) => {
        if (ev === "SIGNED_OUT") this.signedOut();
        else if (session && session.user.id !== this.uid) void this.signedIn(session);
      });
      const { data } = await sb.auth.getSession();
      if (returning) history.replaceState(null, "", location.pathname + location.hash); // drop ?code= from the address bar
      if (data.session) await this.signedIn(data.session);
      else if (this.s.status !== "error") { flag.set(false); this.set({ status: "out" }); }
    } catch (e) {
      this.set({ status: "error", err: String((e as Error)?.message ?? e) });
    }
  }

  /** Off to Google; the page comes back here signed in. */
  async signIn() {
    if (!cloudConfigured) return;
    this.set({ status: "busy", err: "" });
    try {
      const sb = await this.lib();
      flag.set(true);
      const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + "/" } });
      if (error) throw error;
    } catch (e) {
      flag.set(false);
      this.set({ status: "error", err: String((e as Error)?.message ?? e) });
    }
  }

  /** Progress stays on this device too; it just stops syncing. */
  async signOut() {
    clearTimeout(this.timer);
    flag.set(false);
    try { await (await this.lib()).auth.signOut(); } catch { /* already gone */ }
    this.signedOut();
  }

  private signedOut() {
    this.uid = "";
    this.set({ status: cloudConfigured ? "out" : "off", who: "" });
  }

  private async signedIn(session: Session) {
    this.uid = session.user.id;
    flag.set(true);
    const m = session.user.user_metadata ?? {};
    this.set({ status: "busy", who: String(m.full_name ?? m.name ?? session.user.email ?? ""), err: "" });
    try {
      await this.pull();
      if (!this.started) this.started = true;
      this.watch();
      this.set({ status: "in" });
    } catch (e) {
      this.set({ status: "error", err: String((e as Error)?.message ?? e) });
    }
  }

  /** account + this device → one save, kept in both places */
  private async pull() {
    const sb = await this.lib();
    const { data, error } = await sb.from("profiles").select("id, nickname, xp, equipped, stats").eq("id", this.uid).maybeSingle<Row>();
    if (error) throw error;
    if (data) {
      const st = data.stats ?? {};
      const remote: SavedProgress = {
        xp: data.xp, matches: st.matches ?? 0, wins: st.wins ?? 0, lastMatch: st.lastMatch ?? "",
        day: st.day ?? "", count: st.count ?? 0, done: !!st.done, seen: st.seen ?? 1,
      };
      progress.adopt(mergeProgress(progress.saved(), remote));
      // the account's name and outfit follow you to this device
      const p = getProfile(), name = cleanName(data.nickname ?? "");
      const color = Number.isInteger(data.equipped?.color) ? data.equipped.color! & 7 : p.color;
      saveProfile({ name: name || p.name, color, look: data.equipped?.look ? cleanLook(data.equipped.look) : p.look });
    }
    await this.push();
  }

  private async push() {
    if (!this.uid) return;
    const sb = await this.lib();
    const p = getProfile(), s = progress.saved();
    const { error } = await sb.from("profiles").upsert({
      id: this.uid, nickname: p.name, xp: s.xp, equipped: { look: p.look, color: p.color },
      stats: { matches: s.matches, wins: s.wins, lastMatch: s.lastMatch, day: s.day, count: s.count, done: s.done, seen: s.seen },
    });
    if (error) throw error;
    if (this.s.status === "error") this.set({ status: "in", err: "" });
  }

  private watching = false;
  /** save a few seconds after anything changes */
  private watch() {
    if (this.watching) return;
    this.watching = true;
    const later = () => {
      if (!this.uid) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.push().catch((e) => this.set({ status: "error", err: String((e as Error)?.message ?? e) })); }, 3000);
    };
    progress.subscribe(later);
    onProfileSaved(later);
    // a tab being closed right after a match: save now
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.uid) { clearTimeout(this.timer); void this.push().catch(() => {}); } });
  }
}

export const cloud = new Cloud();
