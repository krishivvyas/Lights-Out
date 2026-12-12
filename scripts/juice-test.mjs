// Phase 6 check: burst screenshots of the short animations (role card sweep, transform pop, hop, emote,
// getting caught, catching as the seeker, BONK). Needs `npx vite` running.
// node scripts/juice-test.mjs [w h touch prefix]
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const [, , w = "1280", h = "720", touch = "0", prefix = "juice"] = process.argv;
mkdirSync("screenshots", { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.setViewport({ width: +w, height: +h, hasTouch: touch === "1", isMobile: touch === "1" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => page.screenshot({ path: `screenshots/${prefix}-${n}.png` });
const admin = (cmd, arg) => page.evaluate((c, a) => window.__lo.transport.send({ t: "admin", cmd: c, arg: a }), cmd, arg);
const send = (m) => page.evaluate((mm) => window.__lo.transport.send(mm), m);
const phase = () => page.evaluate(() => window.__lo.transport.engine.phase);
const waitPhase = async (p, ms = 15000) => { const t0 = Date.now(); while ((await phase()) !== p && Date.now() - t0 < ms) await sleep(100); };

await page.goto(BASE + "/practice?seed=5", { waitUntil: "networkidle0" });
await sleep(700);
await shot("01-rolecard-sweep");

// ---- hider: transform pop-in ----
await admin("skip");
await waitPhase("hide");
await sleep(600);
await send({ t: "action" });
await sleep(60); await shot("02-poof-a");
await sleep(120); await shot("03-poof-b");
await sleep(500); await shot("04-poof-settled");

// ---- hop ----
await send({ t: "secondary" });
await sleep(90); await shot("05-hop-a");
await sleep(150); await shot("06-hop-b");
await sleep(250); await shot("07-hop-land");

// ---- emote ----
await send({ t: "emote", e: 0 });
await sleep(350); await shot("08-emote");

// ---- caught (as the hider) ----
if ((await phase()) === "hide") await admin("skip");
await waitPhase("seek");
await sleep(300);
await page.evaluate(() => {
  const e = window.__lo.transport.engine;
  const me = e.players.get(window.__lo.ctl.store.state.you);
  const s = [...e.players.values()].find((p) => p.role === "seeker");
  e.catchHider(me, s);
});
// wait on the real animation clock (headless rendering is slow, fixed sleeps land late)
const caughtLeft = () => page.evaluate(() => window.__lo.ctl.store.state.view.you.caught);
const waitCaught = async (below) => { const t0 = Date.now(); while ((await caughtLeft()) > below && Date.now() - t0 < 5000) await sleep(20); };
await waitCaught(1.5); await shot("09-caught-jitter");
await waitCaught(1.2); await shot("10-caught-bang");
await waitCaught(0.75); await shot("11-caught-dizzy");
await waitCaught(0.01); await sleep(300); await shot("12-caught-ghost");

// ---- seeker round ----
await admin("forceSeeker");
await admin("endRound");
await waitPhase("reveal", 20000);
await admin("skip");
await waitPhase("hide");
await admin("skip");
await waitPhase("seek");
await sleep(800);
// stand next to a disguised bot and poke it
const ok = await page.evaluate(() => {
  const e = window.__lo.transport.engine;
  const me = e.players.get(window.__lo.ctl.store.state.you);
  const h = [...e.players.values()].find((p) => p.role === "hider" && p.dis);
  if (!h) return false;
  const tx = h.x, ty = h.y;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const x = Math.floor(tx) + dx, y = Math.floor(ty) + dy;
    if (!e.grid.solid[y * e.grid.w + x]) {
      me.x = x + 0.5; me.y = y + 0.5; me.dir = Math.atan2(ty - me.y, tx - me.x);
      return true;
    }
  }
  return false;
});
console.log("placed next to hider:", ok);
await sleep(900);
await shot("13-seeker-beam");
await send({ t: "action" });
await sleep(80); await shot("14-catch-flash");
await sleep(220); await shot("15-catch-punch");
await sleep(500); await shot("16-catch-after");

// ---- BONK: poke a real prop ----
await sleep(1200);
const bonk = await page.evaluate(() => {
  const e = window.__lo.transport.engine;
  const me = e.players.get(window.__lo.ctl.store.state.you);
  me.pokeCd = 0;
  const p = e.props[0];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const x = p.x + dx, y = p.y + dy;
    if (!e.grid.solid[y * e.grid.w + x] && !e.props.some((q) => q.x === x && q.y === y)) {
      me.x = x + 0.5; me.y = y + 0.5; me.dir = Math.atan2(p.y - y, p.x - x);
      return true;
    }
  }
  return false;
});
console.log("placed next to prop:", bonk);
await sleep(700);
await send({ t: "action" });
await sleep(250); await shot("17-bonk");
await sleep(500); await shot("18-bonk-dizzy");

// ---- results confetti ----
for (let i = 0; i < 4 && (await phase()) !== "matchEnd"; i++) { await admin("endRound"); await sleep(6500); await admin("skip"); await sleep(300); }
await waitPhase("matchEnd", 20000);
await sleep(700); await shot("19-results-confetti");
console.log("errors", JSON.stringify(errors));
await browser.close();
