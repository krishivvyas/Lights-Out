// Walk around while disguised (keyboard), with Chrome's fake microphone on. Needs `npx vite` running.
// node scripts/creep-test.mjs [w h touch prefix]
import puppeteer from "puppeteer-core";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const [, , w = "1280", h = "720", touch = "0", prefix = "creep"] = process.argv;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.setViewport({ width: +w, height: +h, hasTouch: touch === "1", isMobile: touch === "1" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const admin = (cmd) => page.evaluate((c) => window.__lo.transport.send({ t: "admin", cmd: c }), cmd);
const st = () => page.evaluate(() => {
  const lo = window.__lo, y = lo.ctl.store.state.view.you, v = lo.ctl.store.state.view;
  const pid = v.players.find((p) => p.id === y.id)?.pid, d = pid && lo.ctl.scene.propWorld(pid);
  return { phase: v.phase, dis: y.dis, x: y.x, y: y.y, drawn: d && [+d.x.toFixed(2), +d.z.toFixed(2)], noise: y.noise, mic: lo.ctl.mic.state, level: +lo.ctl.mic.level.toFixed(2) };
});
await page.goto(BASE + "/practice?seed=5", { waitUntil: "networkidle0" });
await sleep(500);
await admin("skip"); await sleep(600);
await page.keyboard.press("Space"); await sleep(700);
await admin("skip"); await sleep(500);
// hold the bot seeker still so it cannot catch us mid-test
await page.evaluate(() => { const e = window.__lo.transport.engine; setInterval(() => { for (const p of e.players.values()) if (p.role === "seeker") p.stunT = 1; }, 50); });
const a = await st(); console.log("start", a);
for (const [k, ms] of [["ArrowRight", 1500], ["ArrowDown", 900]]) {
  await page.keyboard.down(k); await sleep(ms);
  await page.screenshot({ path: `screenshots/${prefix}-${k}.png` });
  console.log(k, await st());
  await page.keyboard.up(k);
}
await sleep(1500);
const b = await st(); console.log("parked", b);
await page.evaluate(() => [...document.querySelectorAll(".mic-row")][0]?.click()); await sleep(1600);
console.log("mic", await st());
await page.screenshot({ path: `screenshots/${prefix}-mic.png` });
const moved = Math.hypot(b.x - a.x, b.y - a.y) > 0.9 && b.dis === a.dis && b.x % 1 === 0.5 && b.y % 1 === 0.5;
console.log(moved ? "OK moved while disguised and parked on a tile" : "FAIL", "errors", JSON.stringify(errors));
await browser.close();
process.exit(moved && !errors.length ? 0 : 1);
