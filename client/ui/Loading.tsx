/** "Finding the torch…": shown while the game code downloads, and kept up (as a curtain over the game) until the
 *  house is fully painted, then it fades away. The bob and the torch glow are CSS animations, so they keep moving
 *  even while the phone is busy setting up the 3D house. */
import { useEffect, useState } from "react";
import { KidSprite } from "./Sprites";
import { S } from "./strings";

/** when the last loading screen went away: the game's curtain replaces the download one without fading in again */
let goneAt = -1e9;

export default function Loading({ leaving = false }: { leaving?: boolean }) {
  const [handover] = useState(() => performance.now() - goneAt < 250);
  useEffect(() => () => { goneAt = performance.now(); }, []);
  return (
    <div className={`loading fixed inset-0 z-40 text-lg font-black text-white ${handover ? "no-fade" : ""} ${leaving ? "is-leaving" : ""}`} role="status" aria-hidden={leaving}>
      <div className="loading-glow" aria-hidden />
      <div className="loading-kid"><KidSprite color={0} clip="torch" h={170} /></div>
      <div className="loading-text">{S.loading}</div>
    </div>
  );
}
