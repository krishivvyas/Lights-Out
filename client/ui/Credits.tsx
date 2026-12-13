import type { ClipName } from "../game/kid";
import { ART } from "./art";
import { KidSprite } from "./Sprites";
import { S } from "./strings";

const LIBS = ["three.js", "Tone.js", "React", "Vite", "Tailwind CSS", "PartyServer + partysocket", "Vitest", "TypeScript"];

export default function Credits({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overlay p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={S.credits} className="panel max-h-full w-[min(94vw,460px)] overflow-auto p-6 text-center text-white panel-pop" onClick={(e) => e.stopPropagation()}>
        <img src={ART.logoSmall} alt={S.title} className="mx-auto w-64" draggable={false} />
        <div className="my-2 flex justify-center">{["cheer", "laugh", "wave"].map((c, i) => <KidSprite key={c} color={i * 2} look={["party", "nightcap", "owl"][i]} clip={c as ClipName} h={90} offset={i * 2} />)}</div>
        <div className="mt-1 text-lg font-bold">{S.signature}</div>
        <p className="mt-4 text-sm leading-relaxed text-blue-100/90">{S.creditsArt}</p>
        <p className="mt-3 text-sm leading-relaxed text-blue-100/90">{S.creditsLibs} {LIBS.join(", ")}.</p>
        <button autoFocus className="menu-btn btn-yellow mt-5" onClick={onClose}>{S.close}</button>
      </div>
    </div>
  );
}
