/** Everything behind the menus: the 3D house, HUD, lobby and tutorial. Loaded on its own after the home screen. */
import { NetTransport, type RoomRequest } from "../net/online";
import { getProfile, playerKey } from "../profile/profile";
import GameView, { practiceTransport } from "./GameView";
import Tutorial, { tutorialTransport } from "./Tutorial";
import { warmHudArt } from "./art";

// opened straight from a link (/practice, /r/CODE)? fetch the card and button pictures before the 3D house
warmHudArt();

export type PlayScreen = { name: "tutorial" } | { name: "practice"; seed?: number } | ({ name: "room" } & RoomRequest);

export default function Play({ screen, home, practice }: { screen: PlayScreen; home: () => void; practice: () => void }) {
  if (screen.name === "practice")
    return <GameView key="practice" makeTransport={practiceTransport({ ...getProfile(), seed: screen.seed, bots: 5 })} onExit={home} />;
  if (screen.name === "tutorial")
    return <GameView key="tutorial" makeTransport={tutorialTransport(getProfile().name, getProfile().color)} onExit={home} overlay={(ctl) => <Tutorial ctl={ctl} onHome={home} onPractice={practice} />} />;
  const { code, create, pub } = screen;
  return <GameView key={code} makeTransport={() => new NetTransport({ code, create, pub, ...getProfile(), key: playerKey() })} onExit={home} onPractice={practice} />;
}
