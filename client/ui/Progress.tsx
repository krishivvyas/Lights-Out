import { useEffect, useState, useSyncExternalStore } from "react";
import { audio } from "../audio/audio";
import { getProfile } from "../profile/profile";
import { progress } from "../profile/progress";
import { parseLook } from "../../shared/cosmetics";
import { levelOf } from "../../shared/progress";
import { ART } from "./art";
import { ItemPicture } from "./Locker";
import { Bit, useCalm } from "./Sprites";
import { S } from "./strings";

/** Level badge + bar. */
export function LevelBar({ xp, shine }: { xp: number; shine?: boolean }) {
  const { level, into, need } = levelOf(xp);
  return (
    <div className="level" aria-label={S.levelLong(level, Math.round(into), need)} role="img">
      <span className="level-badge" key={level}><img src={ART.icon("star")} alt="" draggable={false} /><b>{level}</b></span>
      <span className="level-track"><i style={{ width: `${(into / need) * 100}%` }}>{shine && <Bit cell="spark" size={26} className="level-spark" />}</i></span>
      <span className="text-[11px] font-extrabold opacity-80">{Math.round(into)}/{need}</span>
    </div>
  );
}

/** Today's challenge, the same for everyone. Missing a day costs nothing. */
export function DailyCard({ className = "" }: { className?: string }) {
  const st = useSyncExternalStore(progress.subscribe, progress.get);
  useEffect(() => { progress.refreshDay(); }, []);
  const { challenge: c, count, done } = st;
  return (
    <div className={`paper daily ${className}`}>
      <img src={ART.icon("daily")} alt="" className="h-10 w-10" draggable={false} />
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[11px] font-bold opacity-70">{S.today}</span>
        <span className="block text-sm font-black leading-tight">{c.text}</span>
      </span>
      <span className={`daily-count ${done ? "is-done" : ""}`}>{done ? "✓" : `${count}/${c.goal}`}</span>
    </div>
  );
}

/** After a match: XP ticks up, the bar fills, new things pop out of their box. */
export function XpPanel({ onWear }: { onWear: (look: string) => void }) {
  const { gain } = useSyncExternalStore(progress.subscribe, progress.get);
  const calm = useCalm();
  const [k, setK] = useState(0);
  const [worn, setWorn] = useState<string[]>([]);
  useEffect(() => {
    if (!gain) return;
    if (calm) { setK(1); return; }
    let raf = 0, lvl = levelOf(gain.from).level;
    const t0 = performance.now() + 900;
    const run = (now: number) => {
      const u = Math.max(0, Math.min(1, (now - t0) / 1800)), e = 1 - (1 - u) ** 3;
      setK(e);
      const l = levelOf(gain.from + (gain.to - gain.from) * e).level;
      if (l > lvl) { lvl = l; audio.play("levelUp"); }
      if (u < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [gain, calm]);
  if (!gain) return null;
  const color = getProfile().color;
  return (
    <div className="xp-panel">
      <ul className="xp-lines">
        {gain.lines.map((l, i) => <li key={l.label} style={{ animationDelay: `${0.3 + i * 0.15}s` }}>{l.label} <b>+{l.xp}</b></li>)}
      </ul>
      <LevelBar xp={gain.from + (gain.to - gain.from) * k} shine={k > 0 && k < 1} />
      {k === 1 && gain.unlocked.length > 0 && (
        <div className="mt-2">
          <div className="text-sm font-black text-[var(--mustard)]">{S.unlocked}</div>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {gain.unlocked.map((c, i) => {
              const on = worn.includes(c.id + c.kind) && parseLook(getProfile().look)[c.kind] === c.id;
              return (
                <button key={c.kind + c.id} className={`paper locker-item unlock ${on ? "is-on" : ""}`} style={{ animationDelay: `${i * 0.25}s` }} onClick={() => { progress.equip(c.kind, c.id); onWear(getProfile().look); setWorn((w) => [...w, c.id + c.kind]); audio.play("pickup", 0.6); }}>
                  <ItemPicture kind={c.kind} id={c.id} color={color} />
                  <span className="block truncate text-xs font-black">{c.name}</span>
                  <span className="block text-[10px] font-bold opacity-70">{on ? S.wearing : S.wear}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
