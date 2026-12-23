import { useState, useSyncExternalStore } from "react";
import type { GameController } from "../game/controller";
import type { GameState } from "../game/store";
import type { MatchSettings } from "../../shared/types";
import { RULES } from "../../shared/rules";
import { ART, COLOR_HEX } from "./art";
import Locker from "./Locker";
import { KidSprite } from "./Sprites";
import { PeerTools } from "./Hud";
import { MicRow } from "./NoisePanel";
import SoundButton from "./SoundButton";
import { S } from "./strings";
import { prefs } from "../profile/prefs";

/** Waiting room: who is here, the room code to share, and the host's settings. */
export default function Lobby({ ctl, st, onHome }: { ctl: GameController; st: GameState; onHome: () => void }) {
  const [copied, setCopied] = useState(false);
  const [locker, setLocker] = useState(false);
  const [askBots, setAskBots] = useState(false);
  const seatsPref = useSyncExternalStore(prefs.subscribe, prefs.get).emptySeats;
  const startWith = (bots: boolean) => ctl.transport.send(bots ? { t: "start" } : { t: "start", bots: false });
  const isHost = st.host === st.you;
  const me = st.roster.find((r) => r.id === st.you);
  const s = st.settings;
  const link = `${location.origin}/r/${st.code}`;
  const share = async () => {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: S.title, text: S.shareText(st.code), url: link }); return; }
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* share sheet dismissed */ }
  };
  const set = (patch: Partial<MatchSettings>) => ctl.transport.send({ t: "settings", s: patch });

  return (
    <div className="lobby absolute inset-0 overflow-y-auto text-white">
      <div className="lobby-back" aria-hidden><img src={ART.keySky} alt="" draggable={false} /><img className="lobby-hills" src={ART.keyHills} alt="" draggable={false} /><img className="lobby-front" src={ART.keyFront} alt="" draggable={false} /></div>
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col gap-3 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-2">
          <div className="flex gap-2"><button className="hud-btn" onClick={onHome}>← {S.home}</button><SoundButton ctl={ctl} />
            <button className="hud-btn !px-2" aria-label={S.locker} title={S.locker} onClick={() => setLocker(true)}><img src={ART.icon("locker")} alt="" className="h-7 w-7" draggable={false} /></button></div>
          <button className="paper px-4 py-1" onClick={() => void share()} aria-label={S.share}>
            <span className="block text-[11px] font-bold">{copied ? S.copied : S.share}</span>
            <span className="block font-mono text-2xl font-black tracking-[0.25em]">{st.code}</span>
          </button>
        </header>

        <ul className="lobby-cards">
          {st.roster.map((r, i) => (
            <li key={r.id} className={`paper lobby-card ${r.id === st.you ? "is-you" : ""} ${r.bot ? "is-bot" : ""}`}>
              <div className="lobby-kid" style={{ ["--c" as string]: COLOR_HEX[r.color % 8] }}><KidSprite color={r.color} look={r.look} clip={!r.connected ? "sleepy" : r.id === st.you ? "wave" : r.ready || r.host ? "cheer" : r.bot ? BOT_CLIPS[i % BOT_CLIPS.length] : "idle"} offset={i * 7} h={104} /></div>
              <div className="truncate text-sm font-black">{r.name}</div>
              <div className="text-[11px] font-bold opacity-80">
                {!r.connected ? S.away : r.bot ? S.bot(r.difficulty ?? "normal") : r.host ? S.hostTag : r.ready ? S.readyTag : S.waitingTag}
              </div>
              <div className="-mb-2 flex justify-center"><PeerTools ctl={ctl} r={r} you={st.you} /></div>
              {isHost && !r.bot && r.id !== st.you && <button className="kick" aria-label={S.kick(r.name)} title={S.kick(r.name)} onClick={() => ctl.transport.send({ t: "kick", id: r.id })}>✕</button>}
            </li>
          ))}
          {Array.from({ length: Math.max(0, RULES.maxPlayers - st.roster.length) }, (_, i) => <li key={"e" + i} className="lobby-card is-empty" aria-hidden>{S.freeSeat}</li>)}
        </ul>

        {s && (
          <fieldset className="lobby-settings" disabled={!isHost}>
            <Choice label={S.set.seekers} value={s.seekers ?? 1} options={[[1, "1"], [2, "2"], [3, "3"]]} onPick={(seekers) => set({ seekers })} />
            <Choice label={S.set.rounds} value={s.rounds} options={[[0, S.set.auto], [3, "3"], [5, "5"], [8, "8"]]} onPick={(rounds) => set({ rounds })} />
            <Choice label={S.set.hide} value={s.hideTime} options={[[15, "15 s"], [20, "20 s"], [30, "30 s"]]} onPick={(hideTime) => set({ hideTime })} />
            <Choice label={S.set.seek} value={s.seekTime} options={[[120, "2:00"], [150, "2:30"], [180, "3:00"]]} onPick={(seekTime) => set({ seekTime })} />
            {isHost && !s.isPublic && <Choice label={S.set.emptySeats} value={seatsPref} options={[["ask", S.set.ask], ["bots", S.set.fillBots], ["none", S.set.justUs]]} onPick={(emptySeats) => prefs.set({ emptySeats })} />}
            <Choice label={S.set.bots} value={s.botDifficulty} options={[["easy", S.set.easy], ["normal", S.set.normal], ["hard", S.set.hard]]} onPick={(botDifficulty) => set({ botDifficulty })} />
            <Choice label={S.set.twists} value={s.modifiers} options={[[true, S.set.on], [false, S.set.off]]} onPick={(modifiers) => set({ modifiers })} />
            <Choice label={S.set.voice} value={s.voice} options={[["proximity", S.set.open], ["ptt", S.set.ptt], ["off", S.set.off]]} onPick={(voice) => set({ voice })} />
            <Choice label={S.set.who} value={s.isPublic} options={[[false, S.set.friends], [true, S.set.anyone]]} onPick={(isPublic) => set({ isPublic })} />
          </fieldset>
        )}

        {ctl.voice?.blocked && <div className="text-center text-xs font-bold text-[var(--cream)]">{S.voiceBlocked}</div>}
        <div className="lobby-bar">
          <div className="w-56 px-2"><MicRow mic={ctl.mic} /></div>
          {st.startsIn > 0 && <div className="text-lg font-black text-[var(--mustard)]">{S.startsIn(st.startsIn)}</div>}
          {isHost
            ? <button className="menu-btn btn-yellow px-10 text-xl" onClick={() => {
                // friends' room with empty seats: ask about bots first, or use the answer remembered from last time
                // (public rooms are always topped up)
                if (s?.isPublic || st.roster.length >= RULES.botSeats) startWith(true);
                else if (seatsPref === "ask") setAskBots(true);
                else startWith(seatsPref === "bots");
              }}>{S.start}</button>
            : <button className={`menu-btn px-8 text-lg ${me?.ready ? "btn-teal" : "btn-yellow"}`} aria-pressed={!!me?.ready} onClick={() => ctl.transport.send({ t: "ready", v: !me?.ready })}>{me?.ready ? S.readyOn : S.readyOff}</button>}
        </div>
      </div>
      {askBots && isHost && <BotAsk people={st.roster.length} onPick={(bots) => {
        setAskBots(false);
        if (bots === null) return;
        prefs.set({ emptySeats: bots ? "bots" : "none" }); // remembered: next Start won't ask (change it under "Empty seats")
        startWith(bots);
      }} />}
      {locker && <Locker onClose={() => setLocker(false)} inRoom={{ color: me?.color ?? 0, send: (look) => ctl.transport.send({ t: "look", look }) }} />}
    </div>
  );
}

const BOT_CLIPS = ["idle", "laugh", "shush", "sleepy", "peek"] as const;

/** Start in a friends' room with empty seats: fill them with bots, or play with just the people here? */
function BotAsk({ people, onPick }: { people: number; onPick: (bots: boolean | null) => void }) {
  const empty = RULES.botSeats - people;
  const need = Math.max(0, RULES.minMatch - people);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overlay p-4 text-center text-white" onClick={() => onPick(null)}>
      <div role="dialog" aria-modal="true" aria-label={S.botAsk.title(empty)} className="panel w-[min(92vw,420px)] p-6 panel-pop" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center gap-1">
          {Array.from({ length: Math.min(empty, 5) }, (_, i) => <KidSprite key={i} color={(i * 3 + 2) % 8} look="" clip={BOT_CLIPS[i % BOT_CLIPS.length]} offset={i * 5} h={70} />)}
        </div>
        <div className="mt-2 text-xl font-black text-[var(--mustard)]">{S.botAsk.title(empty)}</div>
        <p className="mt-1 text-sm font-bold">{S.botAsk.body}</p>
        {need > 0 && <p className="mt-1 text-xs font-bold opacity-80">{S.botAsk.min(RULES.minMatch)}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button className="menu-btn btn-yellow" autoFocus onClick={() => onPick(true)}>{S.botAsk.yes(empty)}</button>
          <button className="menu-btn btn-teal" onClick={() => onPick(false)}>{need > 0 ? S.botAsk.noNeeds(need) : S.botAsk.no}</button>
        </div>
        <p className="mt-3 text-[11px] font-bold opacity-70">{S.botAsk.remember}</p>
        <button className="mt-2 text-xs font-bold underline opacity-80" onClick={() => onPick(null)}>{S.botAsk.cancel}</button>
      </div>
    </div>
  );
}

function Choice<T extends string | number | boolean>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1 text-xs font-bold opacity-90">{label}</div>
      <div className="seg">
        {options.map(([v, text]) => <button key={String(v)} type="button" aria-pressed={v === value} className={v === value ? "on" : ""} onClick={() => onPick(v)}>{text}</button>)}
      </div>
    </div>
  );
}

/** Covers the game while connecting, and when the room is gone. */
export function RoomGate({ ctl, onHome, onPractice }: { ctl: GameController; onHome: (msg?: string) => void; onPractice: () => void }) {
  const st = useSyncExternalStore(ctl.store.subscribe, ctl.store.get);
  if (st.error) {
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center overlay p-4 text-center text-white">
        <div className="panel w-[min(92vw,420px)] p-6 panel-pop">
          <div className="flex justify-center"><KidSprite color={4} look="" clip="sleepy" h={130} /></div>
          <div className="text-xl font-black text-[var(--mustard)]">{st.error.msg}</div>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button className="menu-btn btn-yellow" onClick={() => onHome()}>{S.home}</button>
            <button className="menu-btn btn-pink" onClick={onPractice}>{S.practice}</button>
          </div>
        </div>
      </div>
    );
  }
  if (!st.view) return <div className="loading absolute inset-0 z-30 text-lg font-black text-white"><KidSprite color={0} clip="torch" h={170} /><div>{S.connecting}</div></div>;
  return (
    <>
      {st.view.phase === "lobby" && <Lobby ctl={ctl} st={st} onHome={() => onHome()} />}
      {!st.connected && <div role="status" className="absolute inset-x-0 top-20 z-40 mx-auto w-fit rounded-full bg-[var(--red)] px-4 py-2 text-sm font-bold text-white">{S.reconnecting}</div>}
    </>
  );
}
