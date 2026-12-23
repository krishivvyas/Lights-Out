/** Wire types, constants and hand-written validators (no zod). Shared by server and browser. */
import { cleanLook } from "./cosmetics";
import type { Difficulty } from "./rules";
import type { HouseLayout } from "./housegen";

export type Role = "hider" | "seeker" | "ghost" | "spectator";
export type Phase = "lobby" | "reveal" | "hide" | "seek" | "roundEnd" | "matchEnd";
export type Modifier = "none" | "thunderstorm" | "tiny" | "twoSeekers" | "decoyParty" | "deadBatteries" | "whisperNight";
export type VoiceMode = "proximity" | "ptt" | "off";
/** Dealt at the start of each match: one Teleporter, one Taunter, sometimes a Saint, everyone else plain. */
export type HiderClass = "normal" | "teleporter" | "taunter" | "saint";

export const MODIFIERS: Exclude<Modifier, "none">[] = ["thunderstorm", "tiny", "twoSeekers", "decoyParty", "deadBatteries", "whisperNight"];
export const MODIFIER_NAMES: Record<Modifier, string> = {
  none: "",
  thunderstorm: "⛈️ Thunderstorm",
  tiny: "🐭 Tiny Mode",
  twoSeekers: "🔦🔦 Two Seekers",
  decoyParty: "🎭 Decoy Party",
  deadBatteries: "🪫 Dead Batteries",
  whisperNight: "🤫 Whisper Night",
};

export interface MatchSettings {
  /** 0 = auto (everyone seeks once, 3..8) */
  rounds: number;
  hideTime: number;
  seekTime: number;
  botDifficulty: Difficulty;
  modifiers: boolean;
  isPublic: boolean;
  voice: VoiceMode;
  /** seekers per round, 1..3 (always leaves at least two hiders) */
  seekers: number;
}

export const DEFAULT_SETTINGS: MatchSettings = {
  rounds: 0,
  hideTime: 20,
  seekTime: 150,
  botDifficulty: "normal",
  modifiers: true,
  isPublic: false,
  voice: "proximity",
  seekers: 1,
};

export const EMOTES = ["😂", "🤫", "👀", "👻", "👍", "😠", "😴", "🥳"] as const;

/** Inputs a client may send during play. */
export type GameInput =
  /** `s: 1` = sprinting (hiders) */
  | { t: "move"; x: number; y: number; s?: 1 }
  | { t: "action" }
  | { t: "secondary" }
  /** class power; the Teleporter also sends where to (tile coordinates) */
  | { t: "power"; x?: number; y?: number }
  | { t: "emote"; e: number }
  | { t: "mic"; v: number };

export type SoundKind =
  | "poof" | "unpoof" | "hop" | "bonk" | "whiff" | "catch" | "giggle" | "pickup" | "listen" | "thunder"
  | "boo_thump" | "boo_giggle" | "boo_pan" | "last30" | "roundStart" | "seekStart" | "denied" | "scrape"
  | "teleport" | "toy" | "revive" | "patter";

/** Positional sound / feedback event as delivered to one viewer. */
export interface ViewEvent {
  k: SoundKind | "feed" | "emote" | "caughtYou" | "stunned";
  x?: number;
  y?: number;
  /** public text (kill feed) */
  text?: string;
  /** actor id: only present when the viewer may know it */
  a?: string;
  /** emote index */
  e?: number;
}

/** A visible player (body) in a view. */
export interface PlayerView {
  id: string;
  x: number;
  y: number;
  dir: number;
  role: Role;
  /** disguise kind + its prop id, if the viewer may know it */
  dis?: string;
  pid?: string;
  moving?: boolean;
  /** 0..1 talking level (only if the viewer can hear them) */
  talk?: number;
  /** seconds remaining of a hop / caught / stun animation */
  hop?: number;
  caught?: number;
  stun?: number;
  lit?: number;
}

/** Prop on the wire: [id, kindId, tileX, tileY, rot, wobble 0|1] — identical format for real props and disguised hiders. */
export type PropTuple = [string, string, number, number, number, number];

export interface RosterEntry {
  id: string;
  name: string;
  color: number;
  /** outfit code, see cosmetics.ts (never tied to a disguise: views don't carry it) */
  look: string;
  bot: boolean;
  difficulty?: Difficulty;
  /** public status: seeker, hider (alive), ghost (caught), spectator */
  role: Role;
  score: number;
  connected: boolean;
  admin?: boolean;
  host?: boolean;
  ready?: boolean;
}

export interface YouView {
  id: string;
  role: Role;
  x: number;
  y: number;
  dir: number;
  dis: string | null;
  undisguising: number;
  battery: number;
  hopCd: number;
  listenCd: number;
  listenT: number;
  pokeCd: number;
  stun: number;
  booLeft: number;
  /** 0..1 how loud you are, and whether a seeker can hear you */
  loud: number;
  heard: boolean;
  /** 0..1 everything you're making noise with (voice, moving, hops, poofs) — drives the noise meter */
  noise: number;
  /** seekers only: 0..1 how much noise is around you (no direction) */
  radar: number;
  /** kind you'd become if you pressed transform now, and the real prop it copies */
  nextDis: string | null;
  nextDisFrom: string | null;
  caught: number;
  frozen: boolean;
  flashRange: number;
  /** your class this match, uses left, and seconds until the power is ready again */
  cls: HiderClass;
  uses: number;
  powerCd: number;
  /** sprint bar, 0..1 (hiders) */
  stamina: number;
  /** sprinting right now */
  sprinting: boolean;
}

export interface RoundSummary {
  round: number;
  seekerIds: string[];
  seekerWon: boolean;
  catches: { seeker: string; hider: string; prop: string | null; t: number }[];
  survivors: { id: string; prop: string | null }[];
  funny: string;
  nextSeeker: string | null;
}

export interface Award {
  id: "lamp" | "laugh" | "sniper" | "poker" | "chaos" | "ninja";
  title: string;
  playerId: string;
  detail: string;
}

export interface View {
  tick: number;
  phase: Phase;
  timeLeft: number;
  round: number;
  totalRounds: number;
  modifier: Modifier;
  hidersLeft: number;
  you: YouView;
  players: PlayerView[];
  props: PropTuple[];
  batteries: [number, number][];
  /** listen ripples: [x, y, age] — only for a seeker with Listen active */
  ripples: [number, number, number][];
  /** bot-only: fuzzed positions of voices the seeker could hear (equivalent to what a human hears) */
  voices?: [number, number, number][];
  /**
   * Voices this viewer hears: [player id, volume 0..1, walls between (9 = through the closet door), pan -1..1, talking 0|1].
   * Seekers only get people who are making sound right now, so silence never gives away that somebody is near.
   */
  voice?: [string, number, number, number, number][];
  /** who may hear this viewer ("*" = everyone, always used for seekers so no hider id is ever listed); the browser sends its microphone to nobody else */
  voiceTo?: string[] | "*";
  events: ViewEvent[];
  /** seconds since last thunder flash (-1 if none) */
  thunder: number;
  houseVersion: number;
  /** thrown toys you can perceive: [x, y] */
  toys: [number, number][];
  /** where a Teleporter landed, shown to everybody for a few seconds: [x, y, age] */
  beacons: [number, number, number][];
  /** classes of your team (hiders and ghosts only; seekers never learn who is who): [player id, class, uses left] */
  team?: [string, HiderClass, number][];
}

/** same shape as the browser's RTCIceServer (shared/ has no DOM types) */
export interface IceServer { urls: string | string[]; username?: string; credential?: string }

/** Messages server → client. */
export type ServerMsg =
  | { t: "welcome"; you: string; code: string; host: string; settings: MatchSettings; key: string; iceServers?: IceServer[] }
  | { t: "roster"; roster: RosterEntry[]; host: string; settings: MatchSettings; phase: Phase; code: string; startsIn?: number }
  | { t: "house"; version: number; layout: HouseLayout }
  | { t: "view"; v: View }
  | { t: "round"; summary: RoundSummary }
  | { t: "match"; awards: Award[]; final: { id: string; score: number }[]; matchId: string }
  | { t: "error"; msg: string; fatal?: boolean; code?: number }
  | { t: "notice"; msg: string }
  | { t: "signal"; from: string; data: unknown }
  | { t: "admin"; ok: boolean; msg?: string }
  | { t: "pong"; ts: number };

/** Messages client → server. */
export type ClientMsg =
  | GameInput
  | { t: "hello"; name: string; key: string; look?: string; color?: number; create?: boolean; pub?: boolean }
  | { t: "settings"; s: Partial<MatchSettings> }
  /** host starts the match; `bots: false` = no bots in the empty seats (only as many as the game needs). Missing = bots. */
  | { t: "start"; bots?: boolean }
  | { t: "ready"; v: boolean }
  | { t: "kick"; id: string }
  | { t: "report"; id: string }
  | { t: "signal"; to: string; data: unknown }
  | { t: "admin"; cmd: string; key?: string; arg?: string }
  | { t: "playAgain" }
  | { t: "look"; look: string }
  | { t: "ping"; ts: number };

// ---------------- validators ----------------

export const MAX_MSG_BYTES = 8192;
export const ROOM_CODE_RE = /^[A-Z]{4}$/;

const BAD_WORDS = ["fuck", "shit", "bitch", "cunt", "nigg", "fag", "retard", "rape", "whore", "slut", "chutiya", "madarchod", "bhenchod", "behenchod", "gandu", "randi"];

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 16) return null;
  const low = s.toLowerCase().replace(/[^a-z]/g, "");
  if (BAD_WORDS.some((w) => low.includes(w))) return null;
  return s;
}

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** Parse + validate a raw client message. Returns null for anything malformed. */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (typeof raw !== "string" || raw.length > MAX_MSG_BYTES) return null;
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case "move":
      if (!num(o.x, -1.01, 1.01) || !num(o.y, -1.01, 1.01)) return null;
      return o.s === 1 ? { t: "move", x: o.x, y: o.y, s: 1 } : { t: "move", x: o.x, y: o.y };
    case "start":
      return o.bots === false ? { t: "start", bots: false } : { t: "start" };
    case "action": case "secondary": case "playAgain":
      return { t: o.t } as ClientMsg;
    case "emote":
      if (!num(o.e, 0, EMOTES.length - 1) || !Number.isInteger(o.e)) return null;
      return { t: "emote", e: o.e };
    case "mic":
      if (!num(o.v, 0, 1)) return null;
      return { t: "mic", v: Math.round(o.v * 20) / 20 };
    case "hello": {
      const name = cleanName(o.name);
      if (!name || typeof o.key !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(o.key)) return null;
      const look = typeof o.look === "string" ? cleanLook(o.look) : undefined;
      const color = num(o.color, 0, 7) && Number.isInteger(o.color) ? o.color : undefined;
      return { t: "hello", name, key: o.key, look, color, create: o.create === true, pub: o.pub === true };
    }
    case "settings": {
      if (!o.s || typeof o.s !== "object") return null;
      const s = o.s as Record<string, unknown>;
      const out: Partial<MatchSettings> = {};
      if (s.rounds !== undefined) { if (!num(s.rounds, 0, 8) || !Number.isInteger(s.rounds)) return null; out.rounds = s.rounds; }
      if (s.hideTime !== undefined) { if (![15, 20, 30].includes(s.hideTime as number)) return null; out.hideTime = s.hideTime as number; }
      if (s.seekTime !== undefined) { if (![120, 150, 180].includes(s.seekTime as number)) return null; out.seekTime = s.seekTime as number; }
      if (s.botDifficulty !== undefined) { if (!["easy", "normal", "hard"].includes(s.botDifficulty as string)) return null; out.botDifficulty = s.botDifficulty as Difficulty; }
      if (s.modifiers !== undefined) { if (typeof s.modifiers !== "boolean") return null; out.modifiers = s.modifiers; }
      if (s.isPublic !== undefined) { if (typeof s.isPublic !== "boolean") return null; out.isPublic = s.isPublic; }
      if (s.voice !== undefined) { if (!["proximity", "ptt", "off"].includes(s.voice as string)) return null; out.voice = s.voice as VoiceMode; }
      if (s.seekers !== undefined) { if (!num(s.seekers, 1, 3) || !Number.isInteger(s.seekers)) return null; out.seekers = s.seekers; }
      return { t: "settings", s: out };
    }
    case "power": {
      if (o.x === undefined && o.y === undefined) return { t: "power" };
      if (!num(o.x, 0, 200) || !num(o.y, 0, 200)) return null;
      return { t: "power", x: Math.round(o.x * 100) / 100, y: Math.round(o.y * 100) / 100 };
    }
    case "look":
      return typeof o.look === "string" ? { t: "look", look: cleanLook(o.look) } : null;
    case "ready":
      if (typeof o.v !== "boolean") return null;
      return { t: "ready", v: o.v };
    case "kick": case "report":
      if (typeof o.id !== "string" || o.id.length > 40) return null;
      return { t: o.t, id: o.id } as ClientMsg;
    case "signal":
      if (typeof o.to !== "string" || o.to.length > 40 || o.data === undefined) return null;
      return { t: "signal", to: o.to, data: o.data };
    case "admin":
      if (typeof o.cmd !== "string" || o.cmd.length > 24) return null;
      if (o.key !== undefined && (typeof o.key !== "string" || o.key.length > 128)) return null;
      if (o.arg !== undefined && (typeof o.arg !== "string" || o.arg.length > 40)) return null;
      return { t: "admin", cmd: o.cmd, key: o.key as string | undefined, arg: o.arg as string | undefined };
    case "ping":
      if (!num(o.ts, 0, Number.MAX_SAFE_INTEGER)) return null;
      return { t: "ping", ts: o.ts };
    default:
      return null;
  }
}
