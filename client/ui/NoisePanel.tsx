import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Mic } from "../voice/mic";
import type { View } from "../../shared/types";
import { RULES } from "../../shared/rules";
import { ART } from "./art";
import { S } from "./strings";

/** Hiders: how loud you are + live mic waveform. Seekers: how much noise is around (never where). */
export default function NoisePanel({ v, mic }: { v: View; mic: Mic }) {
  const seeker = v.you.role === "seeker";
  const level = seeker ? v.you.radar : v.you.noise;
  const hot = seeker ? level > 0.35 : v.you.heard;
  return (
    <>
      {seeker && v.phase === "seek" && <div className="radar-glow" style={{ opacity: Math.min(1, level * 1.2) }} aria-hidden />}
      <div className={`noise-panel ${hot ? (seeker ? "noise-near" : "noise-heard") : ""}`} role="meter" aria-label={seeker ? S.radar : S.noise} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
        <div className="flex items-center justify-between text-xs font-extrabold">
          <span>{seeker ? (level > 0.35 ? S.radarNear : level > 0.05 ? S.radarSome : S.radarNone) : v.you.heard ? S.heard : level > 0.3 ? S.noisy : S.quiet}</span>
        </div>
        <Bars level={level} mark={seeker ? undefined : RULES.hearLevel} />
        {!seeker && <MicRow mic={mic} />}
      </div>
    </>
  );
}

const N = 16;
function Bars({ level, mark }: { level: number; mark?: number }) {
  return (
    <div className="noise-bars">
      {Array.from({ length: N }, (_, i) => {
        const at = (i + 1) / N;
        const tone = at <= 0.35 ? "#6fd08a" : at <= 0.7 ? "#f8cb50" : "#ff6a4a";
        return <i key={i} style={{ height: `${35 + at * 65}%`, background: level >= at - 0.5 / N ? tone : "rgba(255,255,255,.16)" }} />;
      })}
      {mark !== undefined && <b style={{ left: `${mark * 100}%` }} title={S.hearMark} />}
    </div>
  );
}

export function MicRow({ mic }: { mic: Mic }) {
  const state = useSyncExternalStore(mic.subscribe, mic.getState);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (state !== "on") return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ref.current, g = c?.getContext("2d");
      if (!c || !g) return;
      g.clearRect(0, 0, c.width, c.height);
      const n = mic.history.length, w = c.width / n;
      for (let i = 0; i < n; i++) {
        const l = mic.history[i], h = Math.max(2, l * c.height);
        g.fillStyle = l >= RULES.micLoudThreshold ? "#f8cb50" : "#7cb9ee";
        g.fillRect(i * w, (c.height - h) / 2, w - 1.5, h);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [state, mic]);
  return (
    <button className="mic-row pointer-events-auto" onClick={() => void mic.toggle()} aria-pressed={state === "on"}>
      <img src={ART.icon(state === "on" ? "mic" : "mic-off")} alt="" className="h-7 w-7" draggable={false} />
      {state === "on" ? <canvas ref={ref} width={192} height={28} className="h-7 min-w-0 flex-1" aria-label={S.micLive} /> : <span className="text-left text-[11px] font-bold leading-tight">{S.mic[state]}</span>}
    </button>
  );
}
