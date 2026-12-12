import { useCallback, useEffect, useState } from "react";
import { audio } from "./audio/audio";
import { NetTransport, quickJoin, randomCode, type RoomRequest } from "./net/online";
import { getProfile, playerKey } from "./profile/profile";
import { ROOM_CODE_RE } from "../shared/types";
import GameView, { practiceTransport } from "./ui/GameView";
import Home from "./ui/Home";
import Tutorial, { tutorialTransport } from "./ui/Tutorial";

audio.init();

type Screen = { name: "home" } | { name: "tutorial" } | { name: "practice"; seed?: number } | ({ name: "room" } & RoomRequest);

function fromUrl(): Screen {
  const path = location.pathname, seed = new URLSearchParams(location.search).get("seed");
  if (path.startsWith("/practice")) return { name: "practice", seed: seed ? Number(seed) | 0 : undefined };
  if (path.startsWith("/tutorial")) return { name: "tutorial" };
  const code = /^\/r\/([a-z]{4})\/?$/i.exec(path)?.[1].toUpperCase();
  return code && ROOM_CODE_RE.test(code) ? { name: "room", code } : { name: "home" };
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
  const home = () => go({ name: "home" }), practice = () => go({ name: "practice" });

  if (screen.name === "practice")
    return <GameView key="practice" makeTransport={practiceTransport({ name: getProfile().name, color: getProfile().color, seed: screen.seed, bots: 5 })} onExit={home} />;
  if (screen.name === "tutorial")
    return <GameView key="tutorial" makeTransport={tutorialTransport(getProfile().name, getProfile().color)} onExit={home} overlay={(ctl) => <Tutorial ctl={ctl} onHome={home} onPractice={practice} />} />;
  if (screen.name === "room") {
    const { code, create, pub } = screen;
    return <GameView key={code} makeTransport={() => new NetTransport({ code, create, pub, ...getProfile(), key: playerKey() })} onExit={home} onPractice={practice} />;
  }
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
