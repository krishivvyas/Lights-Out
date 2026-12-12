import { useEffect, useState } from "react";
import GameView, { practiceTransport } from "./ui/GameView";
import { S } from "./ui/strings";
import { ART } from "./ui/art";
import { audio } from "./audio/audio";
import SoundButton from "./ui/SoundButton";

audio.init();

type Screen = { name: "home" } | { name: "practice"; seed?: number };

export default function App() {
  const [screen, setScreen] = useState<Screen>(() =>
    location.pathname.startsWith("/practice") ? { name: "practice", seed: seedFromUrl() } : { name: "home" },
  );
  const go = (path: string, s: Screen) => { history.pushState(null, "", path); setScreen(s); };

  if (screen.name === "practice")
    return <GameView makeTransport={practiceTransport({ name: "You", seed: screen.seed, bots: 5 })} onExit={() => go("/", { name: "home" })} />;

  return <Home onPractice={() => go("/practice", { name: "practice" })} />;
}

/** Home: layered storybook key art (sky, torch beam, house) with a gentle pointer parallax. */
function Home({ onPractice }: { onPractice: () => void }) {
  const [p, setP] = useState({ x: 0, y: 0 });
  useEffect(() => { audio.setMusic("home", 0.3); }, []);
  const layer = (src: string, depth: number, extra = "") => (
    <img
      src={src}
      alt=""
      draggable={false}
      className={`pointer-events-none absolute inset-[-3%] h-[106%] w-[106%] max-w-none object-cover ${extra}`}
      style={{ transform: `translate(${p.x * depth}px, ${p.y * depth}px)` }}
    />
  );
  return (
    <div
      className="relative flex min-h-[100dvh] flex-col items-center justify-between overflow-hidden bg-[#232d66] p-6 text-center text-white"
      onPointerMove={(e) => setP({ x: (e.clientX / innerWidth - 0.5) * -2, y: (e.clientY / innerHeight - 0.5) * -2 })}
    >
      {layer(ART.keySky, 6)}
      {layer(ART.keyFront, 14)}
      {layer(ART.keyBeam, 14, "beam-sway mix-blend-screen")}
      <div className="absolute right-3 top-3 z-20"><SoundButton align="right" /></div>
      <h1 className="relative z-10 mt-[4vh] w-[min(88vw,720px)]">
        <img src={ART.logo} alt={`${S.title} — ${S.tagline}`} className="w-full drop-shadow-xl" draggable={false} />
      </h1>
      <div className="relative z-10 mb-[6vh] flex flex-col items-center gap-3">
        <button className="menu-btn bg-amber-400 px-10 text-xl text-[#1b1630] shadow-xl" onClick={() => { audio.play("click"); onPractice(); }}>
          {S.practice}
        </button>
        <footer className="rounded-full bg-[#141a33]/60 px-3 py-1 text-sm text-blue-100/80">{S.signature}</footer>
      </div>
    </div>
  );
}

function seedFromUrl(): number | undefined {
  const s = new URLSearchParams(location.search).get("seed");
  return s ? Number(s) | 0 : undefined;
}
