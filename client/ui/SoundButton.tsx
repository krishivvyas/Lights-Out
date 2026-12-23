import { useEffect, useState, useSyncExternalStore } from "react";
import { audio } from "../audio/audio";
import type { GameController } from "../game/controller";
import { prefs, type Prefs } from "../profile/prefs";
import AdminPanel from "./AdminPanel";
import { ART } from "./art";
import { S } from "./strings";

/** ⚙️ One settings panel for every screen: sound, picture quality, comfort. Remembered on this device. */
export default function SettingsButton({ align = "left", ctl }: { align?: "left" | "right"; ctl?: GameController }) {
  const v = useSyncExternalStore(audio.subscribe, audio.getVol);
  const p = useSyncExternalStore(prefs.subscribe, prefs.get);
  const [open, setOpen] = useState(false);
  const [admin, setAdmin] = useState(false);
  return (
    <div className="pointer-events-auto relative">
      <button className="hud-btn !px-2" aria-expanded={open} aria-label={S.settings} title={S.settings} onClick={() => { setOpen(!open); audio.play("click"); }}>
        <img src={ART.icon("settings")} alt="" className="h-7 w-7" draggable={false} />
      </button>
      {open && (
        <div className={`settings-panel panel-pop ${align === "left" ? "left-0" : "right-0"}`} role="dialog" aria-label={S.settings}>
          {(["master", "music", "sfx", "voice"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2">
              <span className="w-16 text-xs font-bold">{S.sound[k]}</span>
              <input type="range" min={0} max={1} step={0.05} value={v[k]} className="h-8 min-w-0 flex-1 accent-amber-400" onChange={(e) => audio.setVol({ [k]: +e.target.value })} />
            </label>
          ))}
          <Check label={S.sound.mute} on={v.muted} set={(muted) => audio.setVol({ muted })} />
          <label className="mt-2 flex items-center justify-between gap-2 text-xs font-bold">
            {S.picture}
            <select className="rounded-lg bg-[var(--cream)] px-2 py-2 text-[var(--ink)]" value={p.quality} onChange={(e) => prefs.set({ quality: e.target.value as Prefs["quality"] })}>
              {(["auto", "low", "medium", "high"] as const).map((q) => <option key={q} value={q}>{S.quality[q]}</option>)}
            </select>
          </label>
          <Check label={S.calm} on={p.calm} set={(calm) => prefs.set({ calm })} />
          <Check label={S.safeColors} on={p.safeColors} set={(safeColors) => prefs.set({ safeColors })} />
          {ctl && <SpeedInfo ctl={ctl} />}
          {ctl && <button className="hud-btn mt-2 w-full" onClick={() => setAdmin(!admin)}>🛡️ {S.admin}</button>}
          {ctl && admin && <AdminPanel ctl={ctl} />}
        </div>
      )}
    </div>
  );
}

/** frames per second and (online) the delay to the server, so a player can tell a slow phone from a slow network */
function SpeedInfo({ ctl }: { ctl: GameController }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const s = ctl.scene.stats(), rtt = ctl.transport.kind === "online" ? Math.round((ctl.transport.rtt ?? 0) * 1000) : null;
  const slow = s.fps < 40 || (rtt ?? 0) > 250;
  return <div className={`mt-2 rounded-lg px-2 py-1 text-xs font-bold ${slow ? "bg-[var(--red-deep)]" : "bg-black/20"}`} aria-live="off">{S.speedInfo(s.fps, rtt)}</div>;
}

function Check({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex min-h-[38px] items-center justify-between gap-2 text-xs font-bold">
      {label}
      <input type="checkbox" className="h-5 w-5 accent-amber-400" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}
