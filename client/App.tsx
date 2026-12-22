import { Component, lazy, Suspense, type ReactNode, useCallback, useEffect, useState } from "react";
import { audio } from "./audio/audio";
import { quickJoin, randomCode } from "./net/online";
import { ROOM_CODE_RE } from "../shared/types";
import Home from "./ui/Home";
import type { PlayScreen } from "./ui/Play";
import { KidSprite } from "./ui/Sprites";
import { S } from "./ui/strings";
import { warmHudArt } from "./ui/art";

audio.init();

// The 3D game (Three.js and friends) is its own download. It starts loading quietly once the home screen is up,
// so pressing a button is still instant, and a service worker keeps it for offline Practice.
const loadPlay = () => import("./ui/Play");
const Play = lazy(loadPlay);

type Screen = { name: "home" } | PlayScreen;

function fromUrl(): Screen {
  const path = location.pathname, seed = new URLSearchParams(location.search).get("seed");
  if (path.startsWith("/practice")) return { name: "practice", seed: seed ? Number(seed) | 0 : undefined };
  if (path.startsWith("/tutorial")) return { name: "tutorial" };
  const code = /^\/r\/([a-z]{4})\/?$/i.exec(path)?.[1].toUpperCase();
  return code && ROOM_CODE_RE.test(code) ? { name: "room", code } : { name: "home" };
}

export function Loading() {
  return (
    <div className="loading fixed inset-0 text-lg font-black text-white" role="status">
      <KidSprite color={0} clip="torch" h={170} />
      <div>{S.loading}</div>
    </div>
  );
}

/** If the game file can't be fetched (offline, or a new version replaced it), say so instead of a blank page. */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="loading fixed inset-0 p-6 text-center text-white" role="alert">
        <KidSprite color={4} clip="sleepy" h={150} />
        <div className="max-w-xs font-bold">{S.loadFailed}</div>
        <button className="menu-btn btn-yellow mt-2" onClick={() => location.reload()}>{S.tryAgain}</button>
      </div>
    );
  }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(fromUrl);
  const go = useCallback((s: Screen) => {
    history.pushState(null, "", s.name === "home" ? "/" : s.name === "room" ? `/r/${s.code}` : "/" + s.name);
    setScreen(s);
  }, []);
  // browser back / forward
  useEffect(() => {
    const on = () => setScreen(fromUrl());
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
    idle(() => { warmHudArt(); void loadPlay().catch(() => { /* offline: tried again when needed */ }); });
  }, []);
  const home = () => go({ name: "home" }), practice = () => go({ name: "practice" });

  if (screen.name !== "home")
    return <LoadGuard><Suspense fallback={<Loading />}><Play screen={screen} home={home} practice={practice} /></Suspense></LoadGuard>;
  return (
    <Home
      message=""
      go={{
        practice,
        tutorial: () => go({ name: "tutorial" }),
        create: () => go({ name: "room", code: randomCode(), create: true }),
        join: (code) => go({ name: "room", code }),
        quickJoin: async () => { const q = await quickJoin(); go({ name: "room", code: q.roomCode, create: q.create, pub: true }); },
      }}
    />
  );
}
