// Scripted Practice play-through with screenshots. Needs `npm run dev`.
// node scripts/play-test.mjs [w h touch prefix]
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const [, , w = "1280", h = "720", touch = "0", prefix = "play"] = process.argv;
mkdirSync("screenshots", { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.setViewport({ width: +w, height: +h, hasTouch: touch === "1", isMobile: touch === "1" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (n) => page.screenshot({ path: `screenshots/${prefix}-${n}.png` });
const admin = (cmd, arg) => page.evaluate((c, a) => window.__lo.transport.send({ t: "admin", cmd: c, arg: a }), cmd, arg);
const state = () => page.evaluate(() => {
  const v = window.__lo.ctl.store.state.view;
  return v && { phase: v.phase, role: v.you.role, dis: v.you.dis, x: v.you.x, y: v.you.y, props: v.props.length, players: v.players.length, fps: window.__lo.ctl.scene.stats() };
});

await page.goto(BASE + "/practice?seed=5", { waitUntil: "networkidle0" });
await sleep(1200);
await shot("1-reveal");
console.log("reveal", await state());
// make sure I hide this round: if I'm the seeker, end the round
await sleep(2500);
let s = await state();
console.log("hide", s);
await shot("2-hide");
if (s.role === "hider") {
  await page.keyboard.down("ArrowRight"); await sleep(700); await page.keyboard.up("ArrowRight");
  await page.keyboard.press("Space");
  await sleep(600);
  await shot("3-disguised");
  console.log("after transform", await state());
}
await admin("skip");
await sleep(1500);
await shot("4-seek");
console.log("seek", await state());
// next round as seeker
await admin("forceSeeker");
await admin("endRound");
await sleep(1500);
await shot("5-roundend");
await sleep(6000);
console.log("next", await state());
await admin("skip"); // reveal → hide
await sleep(800);
await shot("6-closet");
await admin("skip"); // hide → seek
await sleep(1500);
await page.keyboard.down("ArrowUp"); await sleep(900); await page.keyboard.up("ArrowUp");
await shot("7-seeker");
await page.keyboard.press("e");
await sleep(400);
await shot("8-listen");
console.log("seeker", await state());
// finish match quickly
for (let i = 0; i < 4; i++) { await admin("endRound"); await sleep(6500); await admin("skip"); await sleep(300); }
await sleep(1500);
await shot("9-results");
console.log("final", await state());
console.log("errors", JSON.stringify(errors));
await browser.close();
