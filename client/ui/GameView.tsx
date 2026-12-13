import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameController } from "../game/controller";
import { LocalTransport, type LocalOptions } from "../net/localEngine";
import type { Transport } from "../net/transport";
import { audio } from "../audio/audio";
import { ProgressTracker } from "../profile/progress";
import Hud from "./Hud";
import { PhoneHelp, useWakeLock } from "./phone";
import { RoomGate } from "./Lobby";
import { S } from "./strings";

/** Hosts the Three.js game + HUD for any transport. */
export default function GameView({ makeTransport, onExit, onPractice, overlay }: { overlay?: (ctl: GameController) => ReactNode; makeTransport: () => Transport; onExit: () => void; onPractice?: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ctl, setCtl] = useState<GameController | null>(null);
  useWakeLock();

  useEffect(() => {
    const transport = makeTransport();
    const c = new GameController(hostRef.current!, transport, "auto");
    setCtl(c);
    // XP and the daily challenge (the tutorial doesn't count)
    const tracker = overlay ? null : new ProgressTracker(() => c.store.state.you, (d) => { c.notice(S.dailyDone(d.xp)); audio.play("levelUp"); });
    const untrack = tracker && transport.subscribe(tracker.onMsg);
    (window as unknown as { __lo: unknown }).__lo = { ctl: c, transport };
    return () => {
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
      {ctl && <Hud ctl={ctl} onHome={onExit} onPlayAgain={() => ctl.transport.send({ t: "playAgain" })} />}
      {ctl && overlay?.(ctl)}
      <PhoneHelp />
      {ctl && onPractice && <RoomGate ctl={ctl} onHome={onExit} onPractice={onPractice} />}
    </div>
  );
}

export function practiceTransport(opts: LocalOptions) {
  return () => new LocalTransport(opts);
}
