import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameController } from "../game/controller";
import { PROP_BY_ID } from "../../shared/props";
import { RULES } from "../../shared/rules";
import { ART, EMOTE_ART, WORD_ART, artReady } from "./art";
import { XpPanel } from "./Progress";
import { KidSprite, PropSprite } from "./Sprites";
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
  const meR = st.roster.find((r) => r.id === st.you);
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
              <div key={f.id} className="feed-item">{f.text}</div>
            ))}
          </div>
        </div>
        {inRound && (
          <div className="flex flex-col items-center">
            <div className={`timer ${v.phase === "seek" && v.timeLeft <= 10 ? "timer-pulse is-late" : ""}`}>
              <div className="text-[11px] uppercase tracking-widest opacity-80">{S.phase[v.phase]} · {S.round(v.round, v.totalRounds)}</div>
              <div className="timer-num">{fmt(v.timeLeft)}</div>
            </div>
            {v.modifier !== "none" && <div className="twist">{MODIFIER_NAMES[v.modifier]}</div>}
          </div>
        )}
        <div className="flex flex-col items-end gap-2">
          <button className="hud-btn pointer-events-auto" onClick={() => setBoard((b) => !b)}>🫣 {v.hidersLeft} {S.hidersLeft}</button>
          {you.role === "seeker" && inRound && <BatteryBar battery={you.battery} />}
          {(you.role === "hider" || (you.role === "seeker" && v.phase === "seek")) && inRound && <NoisePanel v={v} mic={ctl.mic} />}
        </div>
      </div>

      {st.notice && <div role="status" className="absolute inset-x-0 top-36 z-20 mx-auto w-fit max-w-[90vw] paper notice-pop px-4 py-2 text-center text-sm font-black">{st.notice}</div>}

      {/* role hint */}
      {v.phase === "seek" && you.role === "ghost" && you.caught <= 0 && <Hint text={S.youreGhost} />}
      {you.role === "spectator" && inRound && <Hint text={S.spectating} />}

      {/* closet blackout for the seeker during HIDE */}
      {you.role === "seeker" && v.phase === "hide" && (
        <div className="closet absolute inset-0">
          <div className="closet-doors" aria-hidden><i /><i /></div>
          <div className="relative flex flex-col items-center">
            <div className="text-lg font-black">{S.closet}</div>
            <div key={Math.ceil(v.timeLeft)} className="closet-num">{Math.ceil(v.timeLeft)}</div>
            <KidSprite color={meR?.color ?? 0} look={meR?.look} clip="sleepy" h={170} />
          </div>
        </div>
      )}

      {/* role reveal */}
      {v.phase === "reveal" && <RoleCard role={you.role} cls={you.cls} modifier={MODIFIER_NAMES[v.modifier]} />}
      {st.picking && <TeleportMap ctl={ctl} v={v} />}

      {/* action buttons */}
      {inRound && <Actions ctl={ctl} v={v} />}

      {/* emotes */}
      {inRound && v.phase !== "reveal" && you.role !== "spectator" && (
        <div className="emote-bar pointer-events-auto absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 gap-1">
          {EMOTES.slice(0, 4).map((em, i) => (
            <button key={i} className="emote-btn" onClick={() => ctl.transport.send({ t: "emote", e: i })} aria-label={"emote " + (i + 1)}><img src={EMOTE_ART[i]} alt={em} className="h-9 w-9" draggable={false} /></button>
          ))}
        </div>
      )}

      {/* you got caught: a big comic splash while the "!" plays */}
      {you.role === "ghost" && you.caught > 0 && (
        <div className="caught-splash absolute inset-x-0 top-[26%]"><img src={WORD_ART.caught.src} alt={S.caught} className="mx-auto w-[min(86vw,560px)]" draggable={false} /></div>
      )}

      {(board || v.phase === "roundEnd") && v.phase !== "matchEnd" && <Scoreboard ctl={ctl} roster={st.roster} you={you.id} />}
      {v.phase === "roundEnd" && st.summary && (
        <div className="absolute inset-x-0 top-[18%] mx-auto panel w-[min(92vw,520px)] p-5 text-center panel-pop">
          <div className="cheer-row">
            {(st.summary.seekerWon ? st.summary.seekerIds : st.summary.survivors.map((x) => x.id)).slice(0, 5).map((id, i) => { const p = st.roster.find((x) => x.id === id); return p && <KidSprite key={id} color={p.color} look={p.look} clip="cheer" offset={i * 2} h={96} />; })}
          </div>
          <div className="text-2xl font-black text-[var(--mustard)]">{st.summary.seekerWon ? S.seekerWins : S.hidersWin}</div>
          <div className="mt-2 text-sm opacity-85">{S.funniest}: {st.summary.funny}</div>
          {st.summary.catches.length > 0 && (
            <div className="mt-2 text-sm">{st.summary.catches.map((c) => `🔦 ${name(c.hider)}${c.prop ? " (" + PROP_BY_ID[c.prop].name + ")" : ""}`).join(" · ")}</div>
          )}
          {st.summary.survivors.length > 0 && (
            <div className="mt-1 text-sm text-[#9ff0c0]">🫣 {st.summary.survivors.map((s) => `${name(s.id)}${s.prop ? " as " + PROP_BY_ID[s.prop].emoji : ""}`).join(" · ")}</div>
          )}
          {st.summary.nextSeeker && <div className="mt-3 text-sm text-[var(--cream)]">{S.nextSeeker}: <b>{name(st.summary.nextSeeker)}</b> 🔦</div>}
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
  return <div className="absolute inset-x-0 top-24 hint mx-auto">{text}</div>;
}

function BatteryBar({ battery }: { battery: number }) {
  const pct = Math.max(0, Math.min(100, (battery / RULES.batterySeconds) * 100));
  const color = pct > 50 ? "bg-[#6fd08a]" : pct > 20 ? "bg-[var(--mustard)]" : "bg-[#ff6a4a] batt-low";
  return (
    <div className="chip w-36 px-2 py-1" aria-label="battery">
      <div className="flex justify-between text-[11px]"><span className="flex items-center gap-1"><img src={ART.icon("battery")} alt="" className="h-4 w-4" draggable={false} />{S.battery}</span><span>{Math.round(pct)}%</span></div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/15"><div className={`h-full ${color} transition-all`} style={{ width: pct + "%" }} /></div>
    </div>
  );
}

/** The role reveal: a painted card tumbles in, shows its back, and flips. */
function RoleCard({ role, cls, modifier }: { role: string; cls: string; modifier: string }) {
  const power = role === "hider" && cls !== "normal" ? S.cls[cls] : null;
  const seeker = role === "seeker", w = seeker ? WORD_ART.seek : WORD_ART.hide;
  const art = ART.role(seeker ? "seeker" : "hider");
  // on a slow phone, flip the card once its pictures are in rather than show an empty frame
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([artReady(art), artReady(w.src)]).then(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [art, w.src]);
  return (
    <div className="role-overlay absolute inset-0 z-20 flex flex-col items-center justify-center overlay">
      {role === "spectator" ? (
        <div className="panel panel-pop p-8 text-center"><KidSprite color={6} clip="ghost" h={150} className="mx-auto" /><div className="text-2xl font-black">{S.spectating}</div></div>
      ) : !ready ? (
        <div className="role-wait" aria-hidden />
      ) : (
        <div className="role-flip">
          <div className="role-face role-back"><img src={ART.icon("star")} alt="" draggable={false} /></div>
          <div className={`role-face role-card ${seeker ? "is-seeker" : ""}`}>
            <img src={art} alt="" className="role-art" draggable={false} />
            <img src={w.src} alt={seeker ? S.youAreSeeker : S.hide} className="role-word" draggable={false} />
          </div>
        </div>
      )}
      <div className="role-tip paper">
        {seeker ? S.seekerHint : S.hiderHint}
        {power && <div className="class-line"><img src={ART.icon(CLASS_ICON[cls])} alt="" draggable={false} /><span><b>{S.youAreClass(power.name)}</b> {power.hint}</span></div>}
        {modifier && <div className="mt-1 text-[var(--red)]">{modifier}</div>}
      </div>
    </div>
  );
}

const CLASS_ICON: Record<string, string> = { teleporter: "teleport", taunter: "toy", saint: "saint" };

/** The Teleporter's map: the house from above; tap a room to land there. */
function TeleportMap({ ctl, v }: { ctl: GameController; v: View }) {
  const L = ctl.houseLayout;
  if (!L) return null;
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * L.w, y = ((e.clientY - r.top) / r.height) * L.h;
    if (L.roomOf[Math.floor(y) * L.w + Math.floor(x)] >= 0) ctl.teleportTo(x, y);
  };
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) ctl.store.set({ picking: false }); }}>
      <div className="text-xl font-black text-[var(--mustard)]">{S.pickSpot}</div>
      <div className="panel p-3">
        <svg className="teleport-map" viewBox={`0 0 ${L.w} ${L.h}`} style={{ aspectRatio: `${L.w} / ${L.h}` }} onPointerDown={pick} role="img" aria-label={S.pickSpot}>
          {L.rooms.map((r) => <rect key={r.id} x={r.x} y={r.y} width={r.w} height={r.h} rx={0.3} className="tm-room" />)}
          {L.doors.map((d, i) => <rect key={"d" + i} x={d.x + 0.1} y={d.y + 0.1} width={0.8} height={0.8} className="tm-door" />)}
          {v.players.filter((p) => p.role === "seeker").map((p) => <circle key={p.id} cx={p.x} cy={p.y} r={0.55} className="tm-seeker" />)}
          <circle cx={v.you.x} cy={v.you.y} r={0.55} className="tm-you" />
        </svg>
      </div>
      <button className="menu-btn px-6" onClick={() => ctl.store.set({ picking: false })}>{S.cancel}</button>
    </div>
  );
}

function Actions({ ctl, v }: { ctl: GameController; v: View }) {
  const you = v.you;
  const st = useSyncExternalStore(ctl.store.subscribe, ctl.store.get);
  let main: { label: string; icon: string; disabled?: boolean } | null = null;
  let second: { label: string; icon: string; cd: number; max: number; disabled?: boolean } | null = null;
  const power = you.role === "hider" && you.cls !== "normal" && (v.phase === "hide" || v.phase === "seek") ? S.cls[you.cls] : null;
  const canAct = !you.frozen && you.caught <= 0;
  if (you.role === "hider") {
    if (you.dis) {
      main = { label: S.unhide, icon: ART.icon("transform"), disabled: you.undisguising > 0 };
      second = { label: S.hop, icon: ART.icon("hop"), cd: you.hopCd, max: RULES.hopCooldown };
    } else {
      const def = you.nextDis ? PROP_BY_ID[you.nextDis] : null;
      main = { label: def ? S.become(def.name) : "…", icon: you.nextDis ? "prop:" + you.nextDis : "❔", disabled: !def };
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
      <div className="act-smalls">
      {power && (
        <button
          className={`act-btn act-small act-power ${st.picking ? "is-on" : ""}`}
          disabled={!canAct || v.phase !== "seek" || you.uses <= 0 || you.powerCd > 0}
          onPointerDown={(e) => { e.preventDefault(); ctl.power(); }}
          aria-label={power.power}
        >
          <CooldownRing frac={you.powerCd > 0 ? you.powerCd / RULES.powerCooldown : 0} />
          <Icon src={ART.icon(CLASS_ICON[you.cls])} size="h-9 w-9" text="text-2xl" />
          <span className="text-[10px] font-bold">{you.uses > 0 ? power.power : S.usedUp}</span>
          {you.uses > 0 && <span className="uses-pip">{you.uses}</span>}
          <kbd className="kbd">Q</kbd>
        </button>
      )}
      {you.role === "hider" && !you.dis && (v.phase === "hide" || v.phase === "seek") && (
        <button
          className={`act-btn act-small act-sprint ${you.sprinting ? "is-on" : ""}`}
          disabled={!canAct}
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); ctl.setSprint(true); }}
          onPointerUp={() => ctl.setSprint(false)}
          onPointerCancel={() => ctl.setSprint(false)}
          onLostPointerCapture={() => ctl.setSprint(false)}
          aria-label={S.sprint}
        >
          <StaminaRing frac={you.stamina} low={!you.sprinting && you.stamina < RULES.sprintMinStart} />
          <Icon src={ART.icon("sprint")} size="h-9 w-9" text="text-2xl" />
          <span className="text-[10px] font-bold">{S.sprint}</span>
          <kbd className="kbd">Shift</kbd>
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
      </div>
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
  if (src.startsWith("prop:")) { const kind = src.slice(5); return <span className="act-icon next-prop" key={kind}><PropSprite kind={kind} scale={46 / Math.max(0.6, PROP_BY_ID[kind].height)} /></span>; }
  return src.startsWith("/") ? <img src={src} alt="" className={`act-icon ${size}`} draggable={false} /> : <span className={text}>{src}</span>;
}

/** how much sprint is left, as a ring around the button (red when there isn't enough to start) */
function StaminaRing({ frac, low }: { frac: number; low: boolean }) {
  if (frac >= 1) return null;
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg className="pointer-events-none absolute inset-0" viewBox="0 0 76 76">
      <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(10, 31, 77, 0.45)" strokeWidth="6" />
      <circle cx="38" cy="38" r={r} fill="none" stroke={low ? "#ec3f22" : "#5fd16b"} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 38 38)" />
    </svg>
  );
}

function CooldownRing({ frac }: { frac: number }) {
  if (frac <= 0) return null;
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg className="pointer-events-none absolute inset-0" viewBox="0 0 76 76">
      <circle cx="38" cy="38" r={r} fill="none" stroke="#0a1f4d" strokeWidth="6" strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 38 38)" />
    </svg>
  );
}

function Scoreboard({ ctl, roster, you }: { ctl: GameController; roster: RosterEntry[]; you: string }) {
  const rows = roster.slice().sort((a, b) => b.score - a.score);
  return (
    <div className="pointer-events-auto panel absolute right-3 top-28 z-20 w-72 p-3 text-sm">
      {rows.map((r) => (
        <div key={r.id} className={`flex items-center justify-between gap-2 py-0.5 ${r.id === you ? "text-[var(--mustard)]" : ""}`}>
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
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center overlay p-3">
      <Confetti />
      <div className="panel results max-h-full w-[min(94vw,680px)] overflow-auto p-5 text-center panel-pop">
        <div className="podium">
          {[1, 0, 2].map((i) => {
            const p = roster.find((r) => r.id === m.final[i]?.id);
            return p && (
              <div key={i} className={`podium-spot is-${i + 1}`}>
                {i === 0 && <img src={ART.icon("crown")} alt="" className="podium-crown" draggable={false} />}
                <KidSprite color={p.color} look={p.look} clip={i === 0 ? "cheer" : i === 1 ? "laugh" : "wave"} offset={i * 3} h={i === 0 ? 136 : 112} />
                <div className="podium-block"><b>{i + 1}</b><span className="truncate">{p.name}</span></div>
              </div>
            );
          })}
        </div>
        <div className="mt-2 text-2xl font-black text-[var(--mustard)]">{S.winner(name(m.final[0]?.id ?? ""))}</div>
        <XpPanel onWear={(look) => ctl.transport.send({ t: "look", look })} />
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
        <div className="grid flex-1 grid-cols-2 content-start gap-2">
          {m.awards.map((a, i) => (
            <div key={a.id} className="sticker paper p-2" style={{ animationDelay: `${0.2 + i * 0.25}s` }}>
              <img src={ART.award(a.id)} alt="" className="mx-auto h-16 w-16" draggable={false} />
              <div className="text-sm font-black">{a.title}</div>
              <div className="text-xs">{name(a.playerId)}</div>
              <div className="text-[10px] opacity-70">{a.detail}</div>
            </div>
          ))}
        </div>
        <div className="min-w-52 flex-1 text-left text-sm">
          <div className="mb-1 text-xs font-bold opacity-70">{S.finalScores}</div>
          {m.final.map((f, i) => (
            <div key={f.id} className={`flex justify-between ${f.id === st.you ? "text-[var(--mustard)]" : ""}`}><span>{i + 1}. {name(f.id)}</span><span className="font-mono">{f.score}</span></div>
          ))}
        </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button className="menu-btn btn-yellow" onClick={onPlayAgain}>{S.playAgain}</button>
          <button className="menu-btn btn-night" onClick={onHome}>{S.home}</button>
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
      color: ["#ec3f22", "#f8cb50", "#12b0a2", "#2590ee", "#ef5d8c", "#fbf0d6"][i % 6],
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
