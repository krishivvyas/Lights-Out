/** Display preferences on this device. */
export interface Prefs {
  quality: "auto" | "low" | "medium" | "high"; calm: boolean; safeColors: boolean;
  /** hosting a friends' room: on Start, ask about bots for the empty seats, or use the last answer */
  emptySeats: "ask" | "bots" | "none";
}

const KEY = "lo.prefs";
const osCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

class PrefStore {
  private v: Prefs;
  private fns = new Set<() => void>();
  constructor() {
    this.v = { quality: "auto", calm: osCalm(), safeColors: false, emptySeats: "ask" };
    try { this.v = { ...this.v, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { /* keep defaults */ }
    this.paint();
  }
  get = () => this.v;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  set(p: Partial<Prefs>) {
    this.v = { ...this.v, ...p };
    try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* private mode */ }
    this.paint();
    for (const f of this.fns) f();
  }
  /** CSS animations follow the switch too */
  private paint() { document.documentElement.classList.toggle("calm", this.v.calm); }
}
export const prefs = new PrefStore();
