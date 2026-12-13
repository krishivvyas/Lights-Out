import { useEffect, useRef, useState } from "react";
import type { GameController } from "../game/controller";
import { LocalTransport } from "../net/localEngine";
import { audio } from "../audio/audio";
import { getProfile } from "../profile/profile";
import { KidSprite } from "./Sprites";
import { S } from "./strings";

/** A calm practice house: two easy bots, no twists, and a clock that waits for you. */
export const tutorialTransport = (name: string, color: number) => () =>
  new LocalTransport({ name, color, seed: 5, bots: 3, difficulty: "easy", settings: { rounds: 2, modifiers: false, seekTime: 180 } });

type Step = "move" | "become" | "hop" | "noise" | "switch" | "poke" | "listen" | "done";
const ORDER: Step[] = ["move", "become", "hop", "noise", "switch", "poke", "listen", "done"];

/** Walks a new player through both roles by watching what they really do in the local game. */
export default function Tutorial({ ctl, onHome, onPractice }: { ctl: GameController; onHome: () => void; onPractice: () => void }) {
  const [step, setStep] = useState<Step>("move");
  const [arrow, setArrow] = useState<number | null>(null);
  const mem = useRef({ x: NaN, y: NaN, walked: 0, since: 0, hopped: false, entered: false });

  useEffect(() => {
    const e = (ctl.transport as LocalTransport).engine, m = mem.current;
    m.since = performance.now();
    m.hopped = m.entered = false;
    const next = () => { audio.play("pickup"); setStep(ORDER[ORDER.indexOf(step) + 1]); };
    const t = setInterval(() => {
      const me = e.players.get("me");
      if (!me) return;
      const age = performance.now() - m.since;
      // the clock waits for the player
      if (step !== "switch" && step !== "done" && (e.phase === "hide" || e.phase === "seek")) e.phaseT = Math.max(e.phaseT, 100);
      if (Number.isFinite(m.x) && step === "move" && e.phase === "hide") m.walked += Math.hypot(me.x - m.x, me.y - m.y);
      m.x = me.x; m.y = me.y;
      if (step === "move" && m.walked > 2.5) next();
      else if (step === "become" && me.dis) next();
      else if (step === "hop") { if (me.hopT > 0) m.hopped = true; else if (m.hopped) next(); }
      else if (step === "noise" && me.dis && me.moving && me.noiseLvl > 0.3 && age > 1200) next();
      else if (step === "switch") {
        if (!m.entered) {
          if (age < 1800) return;
          m.entered = true;
          e.forcedSeeker = "me";
          e.admin("me", "endRound");
          e.phaseT = 0.05;
        } else if (me.role === "seeker" && e.phase === "hide") e.phaseT = Math.min(e.phaseT, 7);
        else if (me.role === "seeker" && e.phase === "seek") next();
      } else if (step === "poke") {
        me.battery = 100;
        if (me.stats.catches > 0) next();
      } else if (step === "listen") {
        me.battery = 100;
        if (me.listenT > 0) next();
      }
      // point at the nearest hider
      if (step === "poke") {
        const h = e.livingHiders().sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
        setArrow(h ? Math.atan2(h.y - me.y, h.x - me.x) : null);
      } else setArrow(null);
    }, 100);
    return () => clearInterval(t);
  }, [step, ctl]);

  const touch = matchMedia("(pointer: coarse)").matches;
  const i = ORDER.indexOf(step);
  if (step === "done")
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center overlay p-4 text-center text-white">
        <div className="panel w-[min(92vw,440px)] p-6 panel-pop">
          <div className="flex justify-center"><KidSprite color={getProfile().color} look={getProfile().look} clip="cheer" h={130} /></div>
          <div className="text-2xl font-black text-[var(--mustard)]">{S.tut.doneTitle}</div>
          <p className="mt-2 text-sm text-blue-100/90">{S.tut.done}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button className="menu-btn btn-yellow" onClick={onPractice}>{S.practice}</button>
            <button className="menu-btn btn-night" onClick={onHome}>{S.home}</button>
          </div>
        </div>
      </div>
    );
  return (
    <div className="pointer-events-none absolute inset-0 z-30 text-white">
      <div className="tut-card paper" role="status" key={step}>
        <div className="text-base font-black leading-snug">{touch ? S.tut.touch[step] : S.tut.keys[step]}</div>
        <div className="mt-2 flex justify-center gap-1.5" aria-label={`${i + 1} / ${ORDER.length - 1}`}>
          {ORDER.slice(0, -1).map((s, j) => <i key={s} className={`h-2 w-2 rounded-full ${j <= i ? "bg-[var(--red)]" : "bg-black/20"}`} />)}
        </div>
      </div>
      {arrow !== null && <div className="tut-arrow" style={{ rotate: `${arrow}rad` }} aria-hidden><span>➜</span></div>}
    </div>
  );
}
