import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameController } from "../game/controller";
import { S } from "./strings";

const TOOLS: [cmd: string, label: string][] = [
  ["skip", "Skip phase"], ["plus30", "+30 s"], ["minus30", "−30 s"], ["forceSeeker", "Seek next round"],
  ["spawnBot", "Add bot"], ["removeBot", "Remove bot"], ["reveal", "Show hiders"], ["battery", "Fill battery"],
  ["modifier", "Random twist"], ["endRound", "End round"],
];

/** 🛡️ Test tools. Free in Practice; online they need the server's ADMIN_KEY. */
export default function AdminPanel({ ctl }: { ctl: GameController }) {
  const st = useSyncExternalStore(ctl.store.subscribe, ctl.store.get);
  const [key, setKey] = useState("");
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const ok = ctl.transport.kind === "local" || st.roster.find((r) => r.id === st.you)?.admin;
  const s = ctl.scene.stats();
  return (
    <div className="mt-2 border-t border-white/15 pt-2">
      {ok ? (
        <div className="grid grid-cols-2 gap-1">
          {TOOLS.map(([cmd, label]) => <button key={cmd} className="rounded-lg bg-white/10 px-1 py-2 text-xs font-bold" onClick={() => ctl.transport.send({ t: "admin", cmd })}>{label}</button>)}
        </div>
      ) : (
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); ctl.transport.send({ t: "admin", cmd: "login", key }); setKey(""); }}>
          <input type="password" className="name-input min-w-0 flex-1 !text-sm" aria-label={S.adminKey} placeholder={S.adminKey} autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          <button className="hud-btn">OK</button>
        </form>
      )}
      <div className="mt-1 text-[11px] opacity-80" role="status">{st.adminMsg && <b>{st.adminMsg} · </b>}{s.fps} fps · {s.calls} draws · {s.quality}{ctl.transport.rtt ? ` · ${Math.round(ctl.transport.rtt * 1000)} ms` : ""}</div>
    </div>
  );
}
