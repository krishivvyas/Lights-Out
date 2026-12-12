import { S } from "./strings";

const LIBS = ["three.js", "Tone.js", "React", "Vite", "Tailwind CSS", "PartyServer + partysocket", "Vitest", "TypeScript"];

export default function Credits({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141a33]/80 p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={S.credits} className="max-h-full w-[min(94vw,460px)] overflow-auto rounded-3xl bg-[#1b2246] p-6 text-center text-white shadow-2xl panel-pop" onClick={(e) => e.stopPropagation()}>
        <div className="text-2xl font-black text-amber-200">{S.title}</div>
        <div className="mt-1 text-lg font-bold">{S.signature}</div>
        <p className="mt-4 text-sm leading-relaxed text-blue-100/90">{S.creditsArt}</p>
        <p className="mt-3 text-sm leading-relaxed text-blue-100/90">{S.creditsLibs} {LIBS.join(", ")}.</p>
        <button autoFocus className="menu-btn mt-5 bg-amber-400 text-[#1b1630]" onClick={onClose}>{S.close}</button>
      </div>
    </div>
  );
}
