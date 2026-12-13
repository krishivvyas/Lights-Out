/** Guest profile on this device: nickname, colour, outfit, and the private key that lets this browser take its seat back. */
import { cleanLook } from "../../shared/cosmetics";
import { cleanName } from "../../shared/types";

const ADJ = ["Sleepy", "Sneaky", "Wobbly", "Giggly", "Tiptoe", "Crunchy", "Fuzzy", "Jolly", "Squeaky", "Dizzy"];
const NOUN = ["Almirah", "Cushion", "Kettle", "Pillow", "Samosa", "Teapot", "Blanket", "Lantern", "Slipper", "Laddu"];

/** `look` is an outfit code, see shared/cosmetics.ts */
export interface Profile { name: string; color: number; look: string }

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export function randomName(): string {
  for (;;) { const n = `${pick(ADJ)} ${pick(NOUN)}`; if (cleanName(n)) return n; }
}

function read(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function write(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode: keep it for this visit */ } }

let cached: Profile | null = null;
export function getProfile(): Profile {
  if (cached) return cached;
  try {
    const p = JSON.parse(read("lo.profile") ?? "null") as Profile | null;
    if (p && cleanName(p.name)) return (cached = { name: p.name, color: Number.isInteger(p.color) ? p.color & 7 : 0, look: cleanLook(p.look) });
  } catch { /* broken entry: start over */ }
  saveProfile({ name: randomName(), color: Math.floor(Math.random() * 8), look: cleanLook("") });
  return cached!;
}
const listeners = new Set<() => void>();
export function saveProfile(p: Profile) { cached = p; write("lo.profile", JSON.stringify(p)); for (const f of listeners) f(); }
/** called after every change (the account sync listens) */
export function onProfileSaved(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

let key = "";
export function playerKey(): string {
  key ||= read("lo.key") ?? "";
  if (!/^[a-z0-9]{24,40}$/.test(key)) {
    key = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
    write("lo.key", key);
  }
  return key;
}
