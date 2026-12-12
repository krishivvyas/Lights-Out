import { useEffect, useState } from "react";
import { audio } from "../audio/audio";
import { playersOnline, SERVER_HOST } from "../net/online";
import { getProfile, randomName, saveProfile } from "../profile/profile";
import { cleanName, ROOM_CODE_RE } from "../../shared/types";
import { ART } from "./art";
import Credits from "./Credits";
import SoundButton from "./SoundButton";
import { S } from "./strings";

export interface HomeActions { quickJoin: () => Promise<void>; create: () => void; join: (code: string) => void; practice: () => void; tutorial: () => void }

/** Home: layered storybook key art (sky, torch beam, house) with a gentle pointer parallax. */
export default function Home({ go, message }: { go: HomeActions; message: string }) {
  const [p, setP] = useState({ x: 0, y: 0 });
  const [me, setMe] = useState(getProfile);
  const [name, setName] = useState(me.name);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [credits, setCredits] = useState(false);
  const [err, setErr] = useState(message);
  const okName = cleanName(name) !== null;

  useEffect(() => { audio.setMusic("home", 0.3); }, []);
  useEffect(() => {
    let live = true;
    const ask = () => { if (!document.hidden) void playersOnline().then((n) => { if (live) setOnline(n); }); };
    ask();
    const t = setInterval(ask, 15000);
    return () => { live = false; clearInterval(t); };
  }, []);

  const save = (patch: Partial<typeof me>) => { const n = { ...me, ...patch }; setMe(n); saveProfile(n); };
  const rename = (v: string) => { setName(v); const c = cleanName(v); if (c) save({ name: c }); };
  const press = (fn: () => void) => () => { audio.play("click"); setErr(""); fn(); };
  const quick = press(() => { setBusy(true); go.quickJoin().catch(() => { setErr(S.offline); setBusy(false); }); });

  const layer = (src: string, depth: number, extra = "") => (
    <img src={src} alt="" draggable={false} className={`pointer-events-none absolute inset-[-3%] h-[106%] w-[106%] max-w-none object-cover ${extra}`} style={{ transform: `translate(${p.x * depth}px, ${p.y * depth}px)` }} />
  );
  return (
    <div
      className="home relative min-h-[100dvh] overflow-hidden bg-[#232d66] text-center text-white"
      onPointerMove={(e) => setP({ x: (e.clientX / innerWidth - 0.5) * -2, y: (e.clientY / innerHeight - 0.5) * -2 })}
    >
      {layer(ART.keySky, 6)}
      {layer(ART.keyFront, 14)}
      {layer(ART.keyBeam, 14, "beam-sway mix-blend-screen")}
      <div className="absolute right-3 top-3 z-20"><SoundButton align="right" /></div>
      <h1 className="home-logo relative z-10"><img src={ART.logo} alt={`${S.title} — ${S.tagline}`} className="mx-auto h-full w-auto max-w-full object-contain drop-shadow-xl" draggable={false} /></h1>

      {credits && <Credits onClose={() => setCredits(false)} />}
      <div className="home-menu relative z-10">
        <div className="flex items-center gap-2 rounded-2xl bg-[#141a33]/75 p-2">
          <button className="h-14 w-14 shrink-0" aria-label={S.changeLook} title={S.changeLook} onClick={press(() => save({ color: (me.color + 1) % 8 }))}>
            <img src={ART.portrait(me.color)} alt="" className="h-full w-full object-contain" draggable={false} />
          </button>
          <input className={`name-input min-w-0 flex-1 ${okName ? "" : "outline-2 outline-red-400"}`} value={name} maxLength={16} aria-label={S.nickname} spellCheck={false} onChange={(e) => rename(e.target.value)} />
          <button className="hud-btn" aria-label={S.newName} title={S.newName} onClick={press(() => rename(randomName()))}>🎲</button>
        </div>
        <button className="menu-btn bg-amber-400 text-xl text-[#1b1630]" disabled={busy || !okName || !SERVER_HOST} onClick={quick}>{busy ? S.finding : S.quickJoin}</button>
        {joining ? (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (ROOM_CODE_RE.test(code)) press(() => go.join(code))(); }}>
            <input autoFocus className="name-input min-w-0 flex-1 text-center font-mono text-2xl tracking-[0.4em]" placeholder="ABCD" aria-label={S.joinCode} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} />
            <button className="menu-btn bg-[#8fd0c4] text-[#1b1630]" disabled={!okName || !ROOM_CODE_RE.test(code)}>{S.go}</button>
          </form>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button className="menu-btn bg-[#cfe0ff] px-2 text-[#1b1630]" disabled={!okName || !SERVER_HOST} onClick={press(go.create)}>{S.createRoom}</button>
            <button className="menu-btn bg-[#cfe0ff] px-2 text-[#1b1630]" disabled={!okName || !SERVER_HOST} onClick={press(() => setJoining(true))}>{S.joinCode}</button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="menu-btn bg-[#f3b8a2] px-2 text-[#1b1630]" onClick={press(go.practice)}>{S.practice}</button>
          <button className="menu-btn bg-[#bfe0c0] px-2 text-[#1b1630]" onClick={press(go.tutorial)}>{S.howToPlay}</button>
        </div>
        {(err || !SERVER_HOST) && <div role="alert" className="rounded-xl bg-[#7c2f2a]/90 px-3 py-2 text-sm font-bold">{err || S.noServer}</div>}
        <footer className="mx-auto w-fit rounded-full bg-[#141a33]/70 px-3 py-1 text-xs text-blue-100/90">
          {S.signature}{online !== null && online > 0 && <> · {S.online(online)}</>}
          {" · "}<button className="underline" onClick={press(() => setCredits(true))}>{S.credits}</button>
        </footer>
      </div>
    </div>
  );
}
