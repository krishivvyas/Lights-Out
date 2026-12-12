import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameController } from "../game/controller";
import { PROP_BY_ID } from "../../shared/props";
import { RULES } from "../../shared/rules";
import { ART, EMOTE_ART } from "./art";
import { EMOTES, MODIFIER_NAMES, type RosterEntry, type View } from "../../shared/types";
import { S } from "./strings";
import NoisePanel from "./NoisePanel";
import SoundButton from "./SoundButton";

const ROLE_ICON: Record<string, string> = { seeker: "🔦", hider: "🫣", ghost: "👻", spectator: "👀" };

export default function Hud({ ctl, onHome, onPlayAgain }: { ctl: GameController; onHome: () => void; onPlayAgain: () => void }) {
  const st = useSyncExternalStore(ctl.store.subscribe, ctl.store.get);
  const v = st.view;
  const [board, setBoard] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === "Tab") { e.preventDefault(); setBoard(true); } };
    const up = (e: KeyboardEvent) => { if (e.key === "Tab") setBoard(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  if (!v || v.phase === "lobby") return null;
  const name = (id: string) => st.roster.find((r) => r.id === id)?.name ?? "?";
  const you = v.you;
  const inRound = v.phase === "reveal" || v.phase === "hide" || v.phase === "seek";

  return (
    <div className="hud pointer-events-none absolute inset-0 select-none text-white">
      {/* top bar */}
      <div className="absolute left-0 right-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(12px,env(safe-area-inset-top))] pl-[max(12px,env(safe-area-inset-left))] pr-[max(12px,env(safe-area-inset-right))]">
        <div className="flex flex-col items-start gap-2">
          <div className="flex gap-2">
            <button className="hud-btn pointer-events-auto" onClick={onHome} aria-label={S.home}>←<span className="home-label"> {S.home}</span></button>
            <SoundButton ctl={ctl} />
          </div>
          <div className="feed-list flex flex-col gap-1">
            {st.feed.map((f) => (
              <div key={f.id} className="feed-item rounded-xl bg-black/60 px-3 py-1 text-sm">{f.text}</div>
            ))}
          </div>
        </div>
        {inRound && (
          <div className="flex flex-col items-center">
            <div className={`timer rounded-2xl bg-black/60 px-5 py-1 text-center ${v.phase === "seek" && v.timeLeft <= 10 ? "timer-pulse text-red-300" : ""}`}>
              <div className="text-[11px] uppercase tracking-widest text-amber-200/80">{S.phase[v.phase]} · {S.round(v.round, v.totalRounds)}</div>
              <div className="font-mono text-3xl font-black">{fmt(v.timeLeft)}</div>
            </div>
            {v.modifier !== "none" && <div className="mt-1 rounded-full bg-indigo-900/80 px-3 py-0.5 text-xs">{MODIFIER_NAMES[v.modifier]}</div>}
          </div>
        )}
        <div className="flex flex-col items-end gap-2">
          <button className="hud-btn pointer-events-auto" onClick={() => setBoard((b) => !b)}>🫣 {v.hidersLeft} {S.hidersLeft}</button>
          {you.role === "seeker" && inRound && <BatteryBar battery={you.battery} />}
          {(you.role === "hider" || (you.role === "seeker" && v.phase === "seek")) && inRound && <NoisePanel v={v} mic={ctl.mic} />}
        </div>
      </div>

      {st.notice && <div role="status" className="absolute inset-x-0 top-36 z-20 mx-auto w-fit max-w-[90vw] rounded-full bg-amber-200 px-4 py-2 text-center text-sm font-black text-[#2a2140]">{st.notice}</div>}

      {/* role hint */}
      {v.phase === "seek" && you.role === "ghost" && you.caught <= 0 && <Hint text={S.youreGhost} />}
      {you.role === "spectator" && inRound && <Hint text={S.spectating} />}

      {/* closet blackout for the seeker during HIDE */}
      {you.role === "seeker" && v.phase === "hide" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/95">
          <div className="text-xl text-blue-100/80">{S.closet}</div>
          <div className="mt-3 font-mono text-7xl font-black text-amber-200">{Math.ceil(v.timeLeft)}</div>
        </div>
      )}

      {/* role reveal */}
      {v.phase === "reveal" && <RoleCard role={you.role} modifier={MODIFIER_NAMES[v.modifier]} />}

      {/* action buttons */}
      {inRound && <Actions ctl={ctl} v={v} />}

      {/* emotes */}
      {inRound && you.role !== "spectator" && (
        <div className="emote-bar pointer-events-auto absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 gap-1">
          {EMOTES.slice(0, 4).map((em, i) => (
            <button key={i} className="emote-btn" onClick={() => ctl.transport.send({ t: "emote", e: i })} aria-label={"emote " + (i + 1)}><img src={EMOTE_ART[i]} alt={em} className="h-9 w-9" draggable={false} /></button>
          ))}
        </div>
      )}

      {/* you got caught: a big comic splash while the "!" plays */}
      {you.role === "ghost" && you.caught > 0 && (
        <div className="caught-splash absolute inset-x-0 top-[30%] text-center text-6xl font-black tracking-wide text-[#d9573f]">{S.caught}</div>
      )}

      {(board || v.phase === "roundEnd") && v.phase !== "matchEnd" && <Scoreboard ctl={ctl} roster={st.roster} you={you.id} />}
      {v.phase === "roundEnd" && st.summary && (
        <div className="absolute inset-x-0 top-[18%] mx-auto w-[min(92vw,520px)] rounded-3xl bg-[#1b2246]/95 p-5 text-center shadow-2xl panel-pop">
          <div className="text-2xl font-black text-amber-200">{st.summary.seekerWon ? S.seekerWins : S.hidersWin}</div>
          <div className="mt-2 text-sm text-blue-100/80">{S.funniest}: {st.summary.funny}</div>
          {st.summary.catches.length > 0 && (
            <div className="mt-2 text-sm">{st.summary.catches.map((c) => `🔦 ${name(c.hider)}${c.prop ? " (" + PROP_BY_ID[c.prop].name + ")" : ""}`).join(" · ")}</div>
          )}
          {st.summary.survivors.length > 0 && (
            <div className="mt-1 text-sm text-emerald-200">🫣 {st.summary.survivors.map((s) => `${name(s.id)}${s.prop ? " as " + PROP_BY_ID[s.prop].emoji : ""}`).join(" · ")}</div>
          )}
          {st.summary.nextSeeker && <div className="mt-3 text-sm text-amber-100">{S.nextSeeker}: <b>{name(st.summary.nextSeeker)}</b> 🔦</div>}
        </div>
      )}
      {v.phase === "matchEnd" && <Results ctl={ctl} roster={st.roster} onHome={onHome} onPlayAgain={onPlayAgain} />}
    </div>
  );
}

function fmt(t: number) {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function Hint({ text }: { text: string }) {
  return <div className="absolute inset-x-0 top-24 mx-auto w-fit max-w-[90vw] rounded-xl bg-black/55 px-4 py-2 text-center text-sm">{text}</div>;
}

function BatteryBar({ battery }: { battery: number }) {
  const pct = Math.max(0, Math.min(100, (battery / RULES.batterySeconds) * 100));
  const color = pct > 50 ? "bg-lime-300" : pct > 20 ? "bg-amber-300" : "bg-red-400";
  return (
    <div className="w-36 rounded-xl bg-black/60 px-2 py-1" aria-label="battery">
      <div className="flex justify-between text-[11px]"><span>🔋 {S.battery}</span><span>{Math.round(pct)}%</span></div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/15"><div className={`h-full ${color} transition-all`} style={{ width: pct + "%" }} /></div>
    </div>
  );
}

function RoleCard({ role, modifier }: { role: string; modifier: string }) {
  const seeker = role === "seeker";
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
      <div className={`role-card rounded-3xl px-10 py-8 text-center shadow-2xl ${seeker ? "bg-amber-300 text-[#1b1630]" : "bg-[#2b3a7a] text-white"}`}>
        {role === "spectator" ? <div className="text-6xl">👀</div> : <img src={ART.role(seeker ? "seeker" : role === "ghost" ? "ghost" : "hider")} alt="" className="mx-auto h-44 w-auto drop-shadow-lg" draggable={false} />}
        <div className="mt-2 text-4xl font-black tracking-wide">{seeker ? S.youAreSeeker : role === "spectator" ? "WATCHING" : S.hide}</div>
        <div className="mt-2 text-sm opacity-80">{seeker ? S.seekerHint : S.hiderHint}</div>
        {modifier && <div className="mt-3 rounded-full bg-black/25 px-3 py-1 text-sm font-bold">{modifier}</div>}
      </div>
    </div>
  );
}

function Actions({ ctl, v }: { ctl: GameController; v: View }) {
  const you = v.you;
  let main: { label: string; icon: string; disabled?: boolean } | null = null;
  let second: { label: string; icon: string; cd: number; max: number; disabled?: boolean } | null = null;
  const canAct = !you.frozen && you.caught <= 0;
  if (you.role === "hider") {
    if (you.dis) {
      main = { label: S.unhide, icon: ART.icon("transform"), disabled: you.undisguising > 0 };
      second = { label: S.hop, icon: ART.icon("hop"), cd: you.hopCd, max: RULES.hopCooldown };
    } else {
      const def = you.nextDis ? PROP_BY_ID[you.nextDis] : null;
      main = { label: def ? S.become(def.name) : "…", icon: def?.emoji ?? "❔", disabled: !def };
    }
  } else if (you.role === "seeker") {
    main = { label: S.poke, icon: ART.icon("poke"), disabled: you.stun > 0 };
    second = { label: S.listen, icon: ART.icon("listen"), cd: you.listenCd, max: RULES.listenCooldown };
  } else if (you.role === "ghost" && v.phase === "seek") {
    second = { label: you.booLeft > 0 ? S.boo : S.noBoo, icon: ART.icon("boo"), cd: 0, max: 1, disabled: you.booLeft <= 0 };
  }
  return (
    <div className="pointer-events-auto absolute bottom-[max(16px,env(safe-area-inset-bottom))] right-[max(16px,env(safe-area-inset-right))] flex flex-col items-end gap-3">
      {ctl.voice && ctl.store.state.settings?.voice === "ptt" && you.role !== "spectator" && (
        <button
          className="act-btn act-small !h-14 !w-14"
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); if (ctl.mic.state === "off" || ctl.mic.state === "muted" || ctl.mic.state === "denied") void ctl.mic.toggle(); ctl.voice?.hold(true); }}
          onPointerUp={() => ctl.voice?.hold(false)}
          onPointerCancel={() => ctl.voice?.hold(false)}
          aria-label={S.talk}
        >
          <Icon src={ART.icon("mic")} size="h-7 w-7" text="text-xl" />
          <span className="text-[10px] font-bold">{S.talk}</span>
          <kbd className="kbd">V</kbd>
        </button>
      )}
      {second && (
        <button
          className="act-btn act-small"
          disabled={!canAct || second.disabled || second.cd > 0}
          onPointerDown={(e) => { e.preventDefault(); ctl.secondary(); }}
          aria-label={second.label}
        >
          <CooldownRing frac={second.cd > 0 ? second.cd / second.max : 0} />
          <Icon src={second.icon} size="h-9 w-9" text="text-2xl" />
          <span className="text-[10px] font-bold">{second.cd > 0 ? Math.ceil(second.cd) + "s" : second.label}</span>
          <kbd className="kbd">E</kbd>
        </button>
      )}
      {main && (
        <button
          className="act-btn act-main"
          disabled={!canAct || main.disabled}
          onPointerDown={(e) => { e.preventDefault(); ctl.action(); }}
          aria-label={main.label}
        >
          <Icon src={main.icon} size="h-12 w-12" text="text-4xl" />
          <span className="max-w-[7.5rem] text-center text-[11px] font-black leading-tight">{main.label}</span>
          <kbd className="kbd">Space</kbd>
        </button>
      )}
    </div>
  );
}

/** An action icon: a painted sticker path, or an emoji (the next prop's emoji tells hiders what they'll become). */
function Icon({ src, size, text }: { src: string; size: string; text: string }) {
  return src.startsWith("/") ? <img src={src} alt="" className={`act-icon ${size}`} draggable={false} /> : <span className={text}>{src}</span>;
}

function CooldownRing({ frac }: { frac: number }) {
  if (frac <= 0) return null;
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg className="pointer-events-none absolute inset-0" viewBox="0 0 76 76">
      <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="6" strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 38 38)" />
    </svg>
  );
}

function Scoreboard({ ctl, roster, you }: { ctl: GameController; roster: RosterEntry[]; you: string }) {
  const rows = roster.slice().sort((a, b) => b.score - a.score);
  return (
    <div className="pointer-events-auto absolute right-3 top-28 z-20 w-72 rounded-2xl bg-black/70 p-3 text-sm">
      {rows.map((r) => (
        <div key={r.id} className={`flex items-center justify-between gap-2 py-0.5 ${r.id === you ? "text-amber-200" : ""}`}>
          <span className="truncate">{ROLE_ICON[r.role]} {r.name} {r.bot && <span className="text-[10px] opacity-70">🤖</span>}{r.admin && " 🛡️"}</span>
          <span className="flex items-center gap-1"><PeerTools ctl={ctl} r={r} you={you} /><span className="font-mono">{r.score}</span></span>
        </div>
      ))}
    </div>
  );
}

/** mute / report another real person */
export function PeerTools({ ctl, r, you }: { ctl: GameController; r: RosterEntry; you: string }) {
  const [told, setTold] = useState(false);
  if (!ctl.voice || r.bot || r.id === you) return null;
  const off = ctl.voice.muted.has(r.id);
  return (
    <>
      <button className="h-9 w-9" aria-pressed={off} aria-label={off ? S.unmuteVoice(r.name) : S.muteVoice(r.name)} title={off ? S.unmuteVoice(r.name) : S.muteVoice(r.name)} onClick={() => ctl.voice?.toggleMute(r.id)}>{off ? "🔇" : "🔊"}</button>
      <button className="h-9 w-9" disabled={told} aria-label={S.report(r.name)} title={S.report(r.name)} onClick={() => { setTold(true); ctl.transport.send({ t: "report", id: r.id }); ctl.notice(S.reported); }}>{told ? "✓" : "🚩"}</button>
    </>
  );
}

function Results({ ctl, roster, onHome, onPlayAgain }: { ctl: GameController; roster: RosterEntry[]; onHome: () => void; onPlayAgain: () => void }) {
  const st = useSyncExternalStore(ctl.store.subscribe, ctl.store.get);
  const m = st.match;
  const name = (id: string) => roster.find((r) => r.id === id)?.name ?? "?";
  if (!m) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/60 p-3">
      <Confetti />
      <div className="max-h-full w-[min(94vw,640px)] overflow-auto rounded-3xl bg-[#1b2246] p-5 text-center shadow-2xl panel-pop">
        <div className="flex items-center justify-center gap-2 text-3xl font-black text-amber-200"><img src={ART.icon("crown")} alt="" className="h-12 w-12" /> {name(m.final[0]?.id ?? "")} wins!</div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {m.awards.map((a, i) => (
            <div key={a.id} className="sticker rounded-2xl bg-amber-100 p-2 text-[#2a2140]" style={{ animationDelay: `${0.2 + i * 0.25}s` }}>
              <img src={ART.award(a.id)} alt="" className="mx-auto h-16 w-16" draggable={false} />
              <div className="text-sm font-black">{a.title}</div>
              <div className="text-xs">{name(a.playerId)}</div>
              <div className="text-[10px] opacity-70">{a.detail}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 text-left text-sm">
          <div className="mb-1 text-xs uppercase tracking-widest text-blue-200/70">{S.finalScores}</div>
          {m.final.map((f, i) => (
            <div key={f.id} className={`flex justify-between ${f.id === st.you ? "text-amber-200" : ""}`}><span>{i + 1}. {name(f.id)}</span><span className="font-mono">{f.score}</span></div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button className="menu-btn bg-amber-400 text-[#1b1630]" onClick={onPlayAgain}>{S.playAgain}</button>
          <button className="menu-btn bg-white/15" onClick={onHome}>{S.home}</button>
        </div>
      </div>
    </div>
  );
}

/** Paper confetti burst (CSS only; skipped with reduced motion). */
function Confetti({ n = 48 }: { n?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: n }, (_, i) => ({
      left: 50 + (Math.random() - 0.5) * 30,
      dx: (Math.random() - 0.5) * 90,
      delay: Math.random() * 0.25,
      dur: 1.6 + Math.random() * 1.2,
      rot: (Math.random() - 0.5) * 1080,
      color: ["#d9573f", "#f6cf7a", "#86a883", "#8b9bd6", "#e07a9a", "#7fd1c7"][i % 6],
      w: 6 + Math.random() * 6,
    })),
  );
  return (
    <div className="confetti pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          style={{ left: `${b.left}%`, width: b.w, height: b.w * 0.6, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, ["--dx" as string]: `${b.dx}vw`, ["--rot" as string]: `${b.rot}deg` }}
        />
      ))}
    </div>
  );
}
