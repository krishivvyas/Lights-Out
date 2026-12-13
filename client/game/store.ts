/** Tiny observable store bridging the game loop and React HUD (useSyncExternalStore). */
import type { Award, MatchSettings, RosterEntry, RoundSummary, View } from "../../shared/types";

export interface FeedItem { id: number; text: string; t: number }

export interface GameState {
  view: View | null;
  roster: RosterEntry[];
  host: string;
  code: string;
  settings: MatchSettings | null;
  summary: RoundSummary | null;
  match: { awards: Award[]; final: { id: string; score: number }[]; matchId: string } | null;
  feed: FeedItem[];
  notice: string;
  adminMsg: string;
  fps: number;
  ping: number;
  you: string;
  /** seconds until a public room starts by itself */
  startsIn: number;
  /** the room is gone for good */
  error: { msg: string; code: number } | null;
  /** false while reconnecting */
  connected: boolean;
  /** bumps when voice connections or mutes change */
  voiceRev: number;
  /** the Teleporter is choosing where to land */
  picking: boolean;
}

export class Store {
  state: GameState = {
    view: null, roster: [], host: "", code: "", settings: null, summary: null, match: null, feed: [], notice: "", adminMsg: "", fps: 0, ping: 0, you: "", startsIn: 0, error: null, connected: true, voiceRev: 0, picking: false,
  };
  private fns = new Set<() => void>();
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  get = () => this.state;
  set(patch: Partial<GameState>) {
    this.state = { ...this.state, ...patch };
    for (const f of this.fns) f();
  }
}
