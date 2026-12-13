// Hider class powers in Practice: role card, power button, Teleport map, toys, landing light, Saint halo + revive.
// Needs `npm run dev`. node scripts/powers-test.mjs [w h touch prefix]
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const [, , w = "1280", h = "720", touch = "0", prefix = "powers"] = process.argv;
mkdirSync("screenshots", { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.setViewport({ width: +w, height: +h, hasTouch: touch === "1", isMobile: touch === "1" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (n) => page.screenshot({ path: `screenshots/${prefix}-${n}.png` });
let failed = false;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed = true; };
const me = () => page.evaluate(() => {
  const v = window.__lo.ctl.store.state.view, e = window.__lo.transport.engine, p = e.players.get(v.you.id);
  return { phase: v.phase, role: v.you.role, cls: v.you.cls, uses: v.you.uses, x: p.x, y: p.y, toys: v.toys.length, beacons: v.beacons.length };
});
/** make me a hider with this class, the round in SEEK */
const become = (cls) => page.evaluate((cls) => {
  const t = window.__lo.transport, e = t.engine, id = window.__lo.ctl.store.state.you;
  const mine = e.players.get(id);
  if (mine.role !== "hider") { // swap roles with a bot hider
    const b = [...e.players.values()].find((q) => q.role === "hider" && q.id !== id);
    b.role = "seeker"; b.x = mine.x; b.y = mine.y; mine.role = "hider";
    const spot = e.layout.hiderSpawns[0]; mine.x = spot.x + 0.5; mine.y = spot.y + 0.5;
  }
  for (const q of e.players.values()) if (q.cls === cls) { q.cls = "normal"; q.uses = 0; }
  mine.cls = cls; mine.uses = cls === "taunter" ? 3 : 1; mine.powerCd = 0;
}, cls);

// the role card names the class
await page.goto(BASE + "/practice?seed=7", { waitUntil: "networkidle0" });
await page.evaluate(() => { const e = window.__lo.transport.engine, id = window.__lo.ctl.store.state.you; for (const q of e.players.values()) if (q.cls === "taunter") { q.cls = "normal"; q.uses = 0; } const m = e.players.get(id); m.cls = "taunter"; m.uses = 3; });
await sleep(300);
let s = await me();
console.log("start", JSON.stringify(s));
if (s.role === "hider") {
  const txt = await page.waitForFunction(() => document.querySelector(".class-line")?.textContent, { timeout: 3000 }).then((h) => h.jsonValue(), () => "");
  await shot("1-rolecard");
  check(/Taunter/.test(txt), "role card says Taunter: " + txt.slice(0, 40));
} else console.log("(seeker this round, no class line)");

// skip to SEEK and be the Taunter
for (let i = 0; i < 6 && (await me()).phase !== "seek"; i++) {
  await page.evaluate(() => window.__lo.transport.send({ t: "admin", cmd: "skip" }));
  await sleep(500);
}
await page.evaluate(() => window.__lo.transport.send({ t: "admin", cmd: "plus30" }));
await become("taunter");
await sleep(500);
s = await me();
check(s.phase === "seek" && s.role === "hider" && s.cls === "taunter", "seek as Taunter " + JSON.stringify(s));
const btn = await page.$(".act-power");
check(!!btn, "power button shown");
await page.keyboard.press("q");
await sleep(900);
s = await me();
check(s.uses === 2 && s.toys === 1, "Q throws a toy, 2 left " + JSON.stringify(s));
await shot("2-toy");
const pip = await page.evaluate(() => document.querySelector(".uses-pip")?.textContent);
check(pip === "2", "uses pip shows 2");

// Teleporter: the map, tap a room far away
await become("teleporter");
await sleep(400);
await page.keyboard.press("q");
await sleep(500);
check(!!(await page.$(".teleport-map")), "Q opens the teleport map");
await shot("3-map");
const before = await me();
const target = await page.evaluate((x0, y0) => {
  const e = window.__lo.transport.engine, L = e.layout;
  let best = null, bd = -1;
  for (const r of L.rooms) { const cx = r.x + r.w / 2, cy = r.y + r.h / 2, d = Math.hypot(cx - x0, cy - y0); if (d > bd && e.teleportSpot(cx, cy)) { bd = d; best = { cx, cy }; } }
  const svg = document.querySelector(".teleport-map").getBoundingClientRect();
  return { x: svg.left + (best.cx / L.w) * svg.width, y: svg.top + (best.cy / L.h) * svg.height, tx: best.cx, ty: best.cy };
}, before.x, before.y);
if (touch === "1") await page.touchscreen.tap(target.x, target.y); else await page.mouse.click(target.x, target.y);
await sleep(700);
s = await me();
check(Math.hypot(s.x - target.tx, s.y - target.ty) < 2.5 && s.uses === 0, `teleported ${before.x.toFixed(1)},${before.y.toFixed(1)} → ${s.x.toFixed(1)},${s.y.toFixed(1)}`);
check(!(await page.$(".teleport-map")), "map closes");
check(s.beacons === 1, "landing light in view");
await shot("4-landed");

// Saint: a caught bot's ghost floats next to me, Q revives it
await become("saint");
const ghostId = await page.evaluate(() => {
  const e = window.__lo.transport.engine, id = window.__lo.ctl.store.state.you, m = e.players.get(id);
  const g = [...e.players.values()].find((q) => q.role === "hider" && q.id !== id);
  g.role = "ghost"; g.caughtT = 0; g.dis = null; g.x = m.x + 0.9; g.y = m.y;
  return g.id;
});
await sleep(500);
await shot("5-halo");
await page.keyboard.press("q");
await sleep(500);
const role = await page.evaluate((gid) => window.__lo.transport.engine.players.get(gid).role, ghostId);
check(role === "hider", "Saint revived the ghost");
await shot("6-revive");

check(errors.length === 0, "no console errors " + errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failed ? "FAILED" : "ALL OK");
process.exit(failed ? 1 : 0);
