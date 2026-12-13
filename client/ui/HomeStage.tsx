/** The living home picture: layered night scene, and a tiny hide-and-seek story looping on the grass in front. */
import { useEffect, useState } from "react";
import { ART } from "./art";
import { Bit, KidSprite, PoofBurst, PropSprite, useCalm } from "./Sprites";
import type { ClipName } from "../game/kid";

interface Actor { x: number; clip: ClipName; flip?: boolean; secs: number }
interface Beat { at: number; hider?: Actor | "prop"; seeker?: Actor; poof?: true; wobble?: true }
/** x = % of the picture's width; `secs` = how long the walk there takes */
const STORY: Beat[] = [
  { at: 0, hider: { x: 42, clip: "walk", secs: 0 }, seeker: { x: 34, clip: "torch", secs: 0 } },
  { at: 0.1, hider: { x: 68, clip: "walk", secs: 3.6 } },
  { at: 3.7, hider: { x: 68, clip: "shush", secs: 0 } },
  { at: 5.6, poof: true, hider: "prop" },
  { at: 6.2, seeker: { x: 59, clip: "torch", secs: 4 } },
  { at: 10.2, seeker: { x: 59, clip: "torchIdle", secs: 0 }, wobble: true },
  { at: 12.6, seeker: { x: 108, clip: "torch", secs: 7.5 } },
  { at: 19, poof: true, hider: { x: 68, clip: "cheer", secs: 0 } },
  { at: 22, hider: { x: 68, clip: "laugh", secs: 0 } },
  { at: 24, hider: { x: 32, clip: "walk", flip: true, secs: 5 } },
];
const LENGTH = 30;
const PROPS = ["potted_plant", "floor_lamp", "toy_box", "matka", "pedestal_fan", "book_pile", "gas_cylinder"];

export default function HomeStage({ tilt }: { tilt: { x: number; y: number } }) {
  const calm = useCalm();
  const [beat, setBeat] = useState(0);
  const [lap, setLap] = useState(0);
  useEffect(() => {
    if (calm) return;
    const step = STORY[beat], next = STORY[beat + 1];
    const t = setTimeout(() => { if (next) setBeat(beat + 1); else { setLap(lap + 1); setBeat(0); } }, ((next?.at ?? LENGTH) - step.at) * 1000);
    return () => clearTimeout(t);
  }, [beat, lap, calm]);

  const upTo = STORY.slice(0, beat + 1);
  const last = <T,>(get: (b: Beat) => T | undefined) => upTo.map(get).filter((v) => v !== undefined).pop()!;
  const hider = calm ? ({ x: 68, clip: "wave", secs: 0 } as Actor) : last((b) => b.hider), seeker = calm ? ({ x: 58, clip: "torchIdle", secs: 0 } as Actor) : last((b) => b.seeker);
  const spot = upTo.map((b) => b.hider).filter((h): h is Actor => !!h && h !== "prop").pop()!;
  const now = STORY[beat];
  const shift = (d: number) => ({ transform: `translate3d(${tilt.x * d}px, ${tilt.y * d}px, 0)` });
  const layer = (src: string, d: number) => <img src={src} alt="" draggable={false} style={shift(d)} />;
  return (
    <div className="stage" aria-hidden>
      <img className="stage-sky" src={ART.keySky} alt="" draggable={false} style={shift(4)} />
      {[[8, 12, 0], [22, 30, 1.2], [34, 9, 2.1], [46, 36, 0.6], [58, 14, 2.8], [88, 10, 1.7], [94, 33, 0.3]].map(([l, t, d]) => <Bit key={l} cell="spark" size={22} className="twinkle" style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${d}s` }} />)}
      <div className="stage-ground" />
      <div className="scene">
        {layer(ART.keyHills, 8)}
        {[0, 1, 2].map((i) => <Bit key={i} cell={i % 2 ? "puffA" : "puffB"} size={46} className="smoke" style={{ animationDelay: `${i * 1.6}s` }} />)}
        {layer(ART.keyHouse, 12)}
        {layer(ART.keyFront, 16)}
        <div className="actors" style={shift(16)}>
          {hider !== "prop" && <Walker a={hider} color={(lap * 3 + 5) % 8} look={["party", "marigold", "owl", "saucepan"][lap % 4]} />}
          <div className="actor" style={{ left: `${spot.x}%` }}>
            {hider === "prop" && <div className={`stage-prop ${now.wobble ? "is-nervous" : ""}`}><PropSprite kind={PROPS[lap % PROPS.length]} scale={100} /></div>}
            {now.poof && <PoofBurst key={`${lap}-${beat}`} style={["stars", "petals", "bubbles", "leaves"][lap % 4]} size={130} />}
          </div>
          <Walker a={seeker} color={lap * 5} look="nightcap" beam />
        </div>
      </div>
    </div>
  );
}

function Walker({ a, color, look, beam }: { a: Actor; color: number; look: string; beam?: boolean }) {
  return (
    <div className="actor" style={{ left: `${a.x}%`, transition: a.secs ? `left ${a.secs}s linear` : "none" }}>
      {beam && a.clip === "torch" && <div className="beam" />}
      <KidSprite color={color} look={look} clip={a.clip} flip={a.flip} h={140} />
    </div>
  );
}
