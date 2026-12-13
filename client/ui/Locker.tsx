import { useEffect, useState, useSyncExternalStore } from "react";
import { audio } from "../audio/audio";
import { getProfile, saveProfile } from "../profile/profile";
import { progress } from "../profile/progress";
import { BEAM_COLORS, KINDS, ofKind, parseLook, type CosmeticKind } from "../../shared/cosmetics";
import { HAT_COLS, hatColumn } from "../game/kid";
import { ART, COLOR_HEX } from "./art";
import { Bit, KidSprite, PoofBurst, STYLE_BITS } from "./Sprites";
import { LevelBar } from "./Progress";
import AccountCard from "./Account";
import { S } from "./strings";

/** Dress up your kid. Everything is earned by playing; nothing is sold. */
export default function Locker({ onClose, inRoom }: { onClose: () => void; /** tell the room about a new outfit (your colour stays what the room gave you) */ inRoom?: { color: number; send: (look: string) => void } }) {
  const st = useSyncExternalStore(progress.subscribe, progress.get);
  const [me, setMe] = useState(getProfile);
  const [tab, setTab] = useState<CosmeticKind>("hat");
  const [again, setAgain] = useState(0);
  const look = parseLook(me.look), level = progress.level;
  useEffect(() => { progress.markSeen(); }, []);
  // the poof preview plays again now and then
  useEffect(() => {
    if (tab !== "poof") return;
    const t = setInterval(() => setAgain((n) => n + 1), 2200);
    return () => clearInterval(t);
  }, [tab]);

  const wear = (id: string) => { progress.equip(tab, id); const p = getProfile(); setMe(p); inRoom?.send(p.look); setAgain((n) => n + 1); audio.play(tab === "poof" ? "poof" : "pickup", 0.6); };
  const paint = (color: number) => { const p = { ...getProfile(), color }; saveProfile(p); setMe(p); audio.play("click"); };
  const color = inRoom?.color ?? me.color;
  const beam = "#" + BEAM_COLORS[look.beam].toString(16).padStart(6, "0");

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overlay p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={S.locker} className="panel locker panel-pop" onClick={(e) => e.stopPropagation()}>
        <div className="locker-kid">
          <div className={`locker-stage is-${tab}`}>
            {tab === "beam" && <div className="locker-beam" style={{ ["--beam" as string]: beam }} />}
            {tab === "trail" && STYLE_BITS[look.trail]?.concat(STYLE_BITS[look.trail], STYLE_BITS[look.trail], STYLE_BITS[look.trail]).map((c, i) => <Bit key={look.trail + i} cell={c} size={30} className="trail-bit" style={{ animationDelay: `${i * 0.45}s`, left: `${30 + (i % 4) * 11}%` }} />)}
            <KidSprite color={color} look={me.look} clip={tab === "beam" ? "torch" : tab === "trail" ? "ghost" : tab === "poof" ? "cheer" : "wave"} h={190} />
            {tab === "poof" && <div className="locker-poof"><PoofBurst key={look.poof + again} style={look.poof} size={170} /></div>}
          </div>
          {!inRoom && <div className="swatches" role="group" aria-label={S.changeLook}>
            {COLOR_HEX.map((c, i) => <button key={c} style={{ background: c }} aria-label={S.colourName[i]} title={S.colourName[i]} aria-pressed={me.color === i} onClick={() => paint(i)} />)}
          </div>}
          <LevelBar xp={st.xp} />
          {!inRoom && <AccountCard />}
        </div>
        <div className="locker-shelf">
          <div className="flex items-center justify-between gap-2">
            <div className="seg" role="tablist">
              {KINDS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); audio.play("click"); }}>{S.kinds[k]}</button>)}
            </div>
            <button autoFocus className="hud-btn" aria-label={S.close} onClick={onClose}>✕</button>
          </div>
          <div className="locker-grid">
            {ofKind(tab).map((c) => {
              const locked = c.level > level;
              return (
                <button key={c.id} className={`paper locker-item ${look[tab] === c.id ? "is-on" : ""}`} disabled={locked} aria-pressed={look[tab] === c.id} onClick={() => wear(c.id)}>
                  <ItemPicture kind={tab} id={c.id} color={color} />
                  <span className="block truncate text-xs font-black">{c.name}</span>
                  {locked && <span className="locker-lock"><img src={ART.icon("lock")} alt="" className="h-9 w-9" draggable={false} />{S.level(c.level)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ItemPicture({ kind, id, color }: { kind: CosmeticKind; id: string; color: number }) {
  if (kind === "hat") return <i className="item-pic" style={{ backgroundImage: "url(/art/hats.webp)", backgroundSize: `${HAT_COLS * 100}% 300%`, backgroundPosition: `${(hatColumn(id, color) / (HAT_COLS - 1)) * 100}% 0` }} aria-hidden />;
  if (kind === "beam") return <i className="item-pic item-beam" style={{ ["--beam" as string]: "#" + BEAM_COLORS[id].toString(16).padStart(6, "0") }} aria-hidden />;
  const cells = STYLE_BITS[id] ?? ["star"];
  return <span className="item-pic item-bits" aria-hidden><Bit cell={cells[0]} size={40} /><Bit cell={cells[cells.length - 1]} size={28} /><Bit cell={kind === "poof" ? "puffA" : cells[0]} size={24} /></span>;
}
