import { useEffect, useRef, useState } from "react";
import { GameController } from "../game/controller";
import { LocalTransport, type LocalOptions } from "../net/localEngine";
import type { Transport } from "../net/transport";
import Hud from "./Hud";

/** Hosts the Three.js game + HUD for any transport. */
export default function GameView({ makeTransport, onExit }: { makeTransport: () => Transport; onExit: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ctl, setCtl] = useState<GameController | null>(null);

  useEffect(() => {
    const transport = makeTransport();
    const c = new GameController(hostRef.current!, transport, "auto");
    setCtl(c);
    (window as unknown as { __lo: unknown }).__lo = { ctl: c, transport };
    return () => {
      c.dispose();
      transport.close();
      setCtl(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0b0f22]">
      <div ref={hostRef} className="game-surface absolute inset-0" />
      {ctl && <Hud ctl={ctl} onHome={onExit} onPlayAgain={() => ctl.transport.send({ t: "playAgain" })} />}
    </div>
  );
}

export function practiceTransport(opts: LocalOptions) {
  return () => new LocalTransport(opts);
}
