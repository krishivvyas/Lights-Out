/** npm run sim — headless bot-vs-bot matches: invariants, anti-cheat leak test, balance report. */
import { simulateMatch } from "../shared/simcore";
import type { Difficulty } from "../shared/rules";

const ROUNDS_TARGET = Number(process.argv[2] ?? 1000);
/** optional second argument: only these difficulties, e.g. `npm run sim -- 300 normal` */
const diffs = (process.argv[3]?.split(",") ?? ["easy", "normal", "hard"]) as Difficulty[];
let failed = false;

for (const d of diffs) {
  const t0 = Date.now();
  let rounds = 0, wins = 0, catches = 0, hiders = 0, wrong = 0, boos = 0, secs = 0;
  const violations: string[] = [];
  const leaks: string[] = [];
  let seed = 1;
  while (rounds < ROUNDS_TARGET) {
    const players = 4 + (seed % 5); // 4..8 players
    const r = simulateMatch(seed * 7919 + d.length, d, { players, checkLeaks: true });
    rounds += r.rounds; wins += r.seekerWins; catches += r.catches; hiders += r.hidersTotal; wrong += r.wrongPokes; boos += r.boos;
    secs += r.avgRoundSeconds * r.rounds;
    violations.push(...r.violations);
    leaks.push(...r.leaks);
    seed++;
  }
  const rate = (100 * wins) / rounds;
  console.log(
    `${d.padEnd(6)} rounds=${rounds} seekerWin=${rate.toFixed(1)}% catchRate=${((100 * catches) / hiders).toFixed(1)}% ` +
      `avgSeek=${(secs / rounds).toFixed(0)}s wrongPokes/round=${(wrong / rounds).toFixed(1)} boos/round=${(boos / rounds).toFixed(2)} ` +
      `violations=${violations.length} leaks=${leaks.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
  );
  if (violations.length) { console.log("  first violations:", [...new Set(violations)].slice(0, 5)); failed = true; }
  if (leaks.length) { console.log("  first leaks:", [...new Set(leaks)].slice(0, 5)); failed = true; }
  if (d === "normal" && (rate < 45 || rate > 55)) console.log("  ⚠ Normal seeker win rate outside 45–55% target");
}
process.exit(failed ? 1 : 0);
