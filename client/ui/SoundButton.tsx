import { useState, useSyncExternalStore } from "react";
import { audio } from "../audio/audio";
import { S } from "./strings";

/** 🔊 button with a small volume panel (remembered on this device). */
export default function SoundButton({ align = "left" }: { align?: "left" | "right" }) {
  const v = useSyncExternalStore(audio.subscribe, audio.getVol);
  const [open, setOpen] = useState(false);
  return (
    <div className="pointer-events-auto relative">
      <button className="hud-btn" aria-expanded={open} aria-label={S.sound.title} onClick={() => { setOpen(!open); audio.play("click"); }}>{v.muted ? "🔇" : "🔊"}</button>
      {open && (
        <div className={`absolute top-12 z-30 w-60 rounded-2xl bg-[#1b2246]/95 p-4 text-left text-sm text-white shadow-2xl panel-pop ${align === "left" ? "left-0" : "right-0"}`}>
          {(["master", "music", "sfx", "voice"] as const).map((k) => (
            <label key={k} className="mb-2 flex items-center gap-2">
              <span className="w-16 text-xs font-bold">{S.sound[k]}</span>
              <input type="range" min={0} max={1} step={0.05} value={v[k]} className="h-8 min-w-0 flex-1 accent-amber-400" onChange={(e) => audio.setVol({ [k]: +e.target.value })} />
            </label>
          ))}
          <button className="hud-btn w-full" onClick={() => audio.setVol({ muted: !v.muted })}>{v.muted ? S.sound.unmute : S.sound.mute}</button>
        </div>
      )}
    </div>
  );
}
