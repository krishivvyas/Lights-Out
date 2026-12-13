/** Everything in the Locker. Looks only: nothing here changes how the game plays. Earned by level, never bought. */
export type CosmeticKind = "hat" | "beam" | "poof" | "trail";
export interface Cosmetic { kind: CosmeticKind; id: string; name: string; level: number }
export const KINDS: CosmeticKind[] = ["hat", "beam", "poof", "trail"];

const c = (kind: CosmeticKind, id: string, name: string, level: number): Cosmetic => ({ kind, id, name, level });

/** The first entry of each kind is what everybody starts with. */
export const COSMETICS: Cosmetic[] = [
  c("hat", "nightcap", "Nightcap", 1),
  c("hat", "paperboat", "Paper boat", 1),
  c("hat", "marigold", "Marigold crown", 2),
  c("hat", "cap", "Star cap", 3),
  c("hat", "chef", "Chef's hat", 5),
  c("hat", "turban", "Festive turban", 7),
  c("hat", "party", "Party cone", 9),
  c("hat", "saucepan", "Saucepan", 11),
  c("hat", "moonband", "Moon band", 13),
  c("hat", "owl", "Night owl", 16),
  c("hat", "crown", "Crown", 20),
  c("beam", "warm", "Warm torch", 1),
  c("beam", "peach", "Peach torch", 4),
  c("beam", "mint", "Mint torch", 8),
  c("beam", "sky", "Sky torch", 12),
  c("beam", "rose", "Rose torch", 15),
  c("beam", "violet", "Violet torch", 18),
  c("poof", "dust", "Dust puff", 1),
  c("poof", "stars", "Starburst", 2),
  c("poof", "petals", "Petals", 4),
  c("poof", "bubbles", "Bubbles", 6),
  c("poof", "leaves", "Leaf pile", 10),
  c("poof", "hearts", "Hearts", 14),
  c("poof", "confetti", "Confetti", 17),
  c("trail", "wisp", "Wisps", 1),
  c("trail", "stars", "Star trail", 3),
  c("trail", "bubbles", "Bubble trail", 6),
  c("trail", "moons", "Moon trail", 9),
  c("trail", "notes", "Song trail", 12),
  c("trail", "hearts", "Heart trail", 19),
];

/** torch tints, all equally bright so no colour helps the seeker */
export const BEAM_COLORS: Record<string, number> = { warm: 0xfff1c9, peach: 0xffdcc2, mint: 0xd9f7d8, sky: 0xd6ecff, rose: 0xffdbe8, violet: 0xe8defe };

export type Look = Record<CosmeticKind, string>;
export const ofKind = (k: CosmeticKind) => COSMETICS.filter((x) => x.kind === k);
export const DEFAULT_LOOK = Object.fromEntries(KINDS.map((k) => [k, ofKind(k)[0].id])) as Look;

/** A look travels as one short string, "hat.beam.poof.trail". Anything unknown (or above `level`) becomes the default. */
export function parseLook(raw: unknown, level = Infinity): Look {
  const parts = typeof raw === "string" && raw.length <= 60 ? raw.split(".") : [];
  return Object.fromEntries(KINDS.map((k, i) => [k, COSMETICS.some((x) => x.kind === k && x.id === parts[i] && x.level <= level) ? parts[i] : DEFAULT_LOOK[k]])) as Look;
}
export const lookCode = (l: Look) => KINDS.map((k) => l[k]).join(".");
export const cleanLook = (raw: unknown) => lookCode(parseLook(raw));

/** Bots dress up too: always the same outfit for the same name, so it doesn't touch the game's random numbers. */
export function botLook(name: string): string {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return lookCode(Object.fromEntries(KINDS.map((k, i) => { const o = ofKind(k); return [k, k === "hat" && h % 3 === 0 ? o[0].id : o[(h >>> (i * 4 + 2)) % o.length].id]; })) as Look);
}
