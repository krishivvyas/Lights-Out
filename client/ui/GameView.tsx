import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameController } from "../game/controller";
import { picturesLoading } from "../game/loading";
import { LocalTransport, type LocalOptions } from "../net/localEngine";
import type { Transport } from "../net/transport";
import { audio } from "../audio/audio";
import { ProgressTracker } from "../profile/progress";
import Hud from "./Hud";
import { PhoneHelp, useWakeLock } from "./phone";
import Loading from "./Loading";
import { RoomGate } from "./Lobby";
import { S } from "./strings";

/** Hosts the Three.js game + HUD for any transport. */
export default function GameView({ makeTransport, onExit, onPractice, overlay }: { overlay?: (ctl: GameController) => ReactNode; makeTransport: () => Transport; onExit: () => void; onPractice?: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ctl, setCtl] = useState<GameController | null>(null);
  /** the loading screen stays up until the house is painted; "leaving" while it fades, then gone */
  const [curtain, setCurtain] = useState<"up" | "leaving" | "gone">("up");
  useWakeLock();

  useEffect(() => {
    const transport = makeTransport();
    // Practice and the tutorial: time stands still until the player can see the house
    if (transport instanceof LocalTransport) transport.paused = true;
    const c = new GameController(hostRef.current!, transport, "auto");
    setCtl(c);
    // XP and the daily challenge (the tutorial doesn't count)
    const tracker = overlay ? null : new ProgressTracker(() => c.store.state.you, (d) => { c.notice(S.dailyDone(d.xp)); audio.play("levelUp"); });
    const untrack = tracker && transport.subscribe(tracker.onMsg);
    (window as unknown as { __lo: unknown }).__lo = { ctl: c, transport };
    // lift the curtain once every picture is in and a few frames have been drawn with them (that's when the
    // phone uploads them to the GPU, the slow part); never wait more than 10 s
    const t0 = performance.now();
    let calm = -1, fade: ReturnType<typeof setTimeout> | undefined;
    const watch = setInterval(() => {
      const ready = c.framesDrawn > 0 && !picturesLoading();
      if (ready && calm < 0) calm = c.framesDrawn;
      if (!ready) calm = -1;
      if ((calm >= 0 && c.framesDrawn - calm >= 3) || performance.now() - t0 > 10000) {
        clearInterval(watch);
        setCurtain("leaving");
        if (transport instanceof LocalTransport) transport.paused = false;
        fade = setTimeout(() => setCurtain("gone"), 500);
      }
    }, 80);
    return () => {
      clearInterval(watch);
      clearTimeout(fade);
      untrack?.();
      c.dispose();
      transport.close();
      setCtl(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0a1a3c]">
      <div ref={hostRef} className="game-surface absolute inset-0" />
      {/* the HUD (and the role card's entrance) waits for the curtain, so it plays where you can see it */}
      {ctl && curtain !== "up" && <Hud ctl={ctl} onHome={onExit} onPlayAgain={() => ctl.transport.send({ t: "playAgain" })} />}
      {ctl && curtain !== "up" && overlay?.(ctl)}
      {curtain !== "gone" && <Loading leaving={curtain === "leaving"} />}
      <PhoneHelp />
      {ctl && onPractice && <RoomGate ctl={ctl} onHome={onExit} onPractice={onPractice} />}
    </div>
  );
}

export function practiceTransport(opts: LocalOptions) {
  return () => new LocalTransport(opts);
}
