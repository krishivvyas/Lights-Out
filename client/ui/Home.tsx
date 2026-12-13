import { useEffect, useState, useSyncExternalStore } from "react";
import { audio } from "../audio/audio";
import { playersOnline, SERVER_HOST } from "../net/online";
import { progress } from "../profile/progress";
import { getProfile, randomName, saveProfile } from "../profile/profile";
import { cleanName, ROOM_CODE_RE } from "../../shared/types";
import { ART } from "./art";
import Credits from "./Credits";
import HomeStage from "./HomeStage";
import Locker from "./Locker";
import { DailyCard, LevelBar } from "./Progress";
import { KidSprite, Wordmark } from "./Sprites";
import SoundButton from "./SoundButton";
import { S } from "./strings";

export interface HomeActions { quickJoin: () => Promise<void>; create: () => void; join: (code: string) => void; practice: () => void; tutorial: () => void }

/** Home: the living picture (HomeStage) with the wordmark and the menu in front. */
export default function Home({ go, message }: { go: HomeActions; message: string }) {
  const [p, setP] = useState({ x: 0, y: 0 });
  const [me, setMe] = useState(getProfile);
  const [name, setName] = useState(me.name);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [credits, setCredits] = useState(false);
  const [locker, setLocker] = useState(false);
  const st = useSyncExternalStore(progress.subscribe, progress.get);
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

  return (
    <div className="home text-center text-white" onPointerMove={(e) => setP({ x: (e.clientX / innerWidth - 0.5) * -2, y: (e.clientY / innerHeight - 0.5) * -2 })}>
      <HomeStage tilt={p} />
      <div className="absolute right-3 top-3 z-20"><SoundButton align="right" /></div>
      <div className="home-side">
        <h1 className="home-logo"><Wordmark label={`${S.title} — ${S.tagline}`} /></h1>
        <div className="home-menu">
          <div className="home-me">
            <button className="home-face" aria-label={S.locker} title={S.locker} onClick={press(() => setLocker(true))}>
              <KidSprite color={me.color} look={me.look} clip="idle" h={84} />
              {progress.fresh > 0 && <i className="dot">{progress.fresh}</i>}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex gap-2">
                <input className={`name-input min-w-0 flex-1 ${okName ? "" : "is-bad"}`} value={name} maxLength={16} aria-label={S.nickname} spellCheck={false} onChange={(e) => rename(e.target.value)} />
                <button className="hud-btn" aria-label={S.newName} title={S.newName} onClick={press(() => rename(randomName()))}>🎲</button>
              </div>
              <div className="mt-1.5 flex items-center gap-2"><div className="min-w-0 flex-1"><LevelBar xp={st.xp} /></div><button className="locker-btn" onClick={press(() => setLocker(true))}><img src={ART.icon("locker")} alt="" draggable={false} />{S.locker}</button></div>
            </div>
          </div>
          <button className="menu-btn btn-yellow is-big" disabled={busy || !okName || !SERVER_HOST} onClick={quick}>{busy ? S.finding : S.quickJoin}</button>
          {joining ? (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (ROOM_CODE_RE.test(code)) press(() => go.join(code))(); }}>
              <input autoFocus className="name-input min-w-0 flex-1 text-center font-mono text-2xl tracking-[0.4em]" placeholder="ABCD" aria-label={S.joinCode} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} />
              <button className="menu-btn btn-teal" disabled={!okName || !ROOM_CODE_RE.test(code)}>{S.go}</button>
            </form>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button className="menu-btn btn-sky px-2" disabled={!okName || !SERVER_HOST} onClick={press(go.create)}>{S.createRoom}</button>
              <button className="menu-btn btn-sky px-2" disabled={!okName || !SERVER_HOST} onClick={press(() => setJoining(true))}>{S.joinCode}</button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button className="menu-btn btn-pink px-2" onClick={press(go.practice)}>{S.practice}</button>
            <button className="menu-btn btn-teal px-2" onClick={press(go.tutorial)}>{S.howToPlay}</button>
          </div>
          <DailyCard />
          {(err || !SERVER_HOST) && <div role="alert" className="rounded-xl bg-[var(--red-deep)] px-3 py-2 text-sm font-bold">{err || S.noServer}</div>}
          <footer className="home-foot">
            {S.signature}{online !== null && online > 0 && <> · {S.online(online)}</>}
            {" · "}<button className="underline" onClick={press(() => setCredits(true))}>{S.credits}</button>
          </footer>
        </div>
      </div>
      {credits && <Credits onClose={() => setCredits(false)} />}
      {locker && <Locker onClose={() => { setLocker(false); setMe(getProfile()); }} />}
    </div>
  );
}
