// Quick screenshot helper: node scripts/shot.mjs <path> <name> [w h touch] [holdKey ms]
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const [, , path = "/", name = "shot", w = "1280", h = "720", touch = "0", key = "", ms = "0"] = process.argv;

mkdirSync("screenshots", { recursive: true });
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"],
});
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.setViewport({ width: +w, height: +h, hasTouch: touch === "1", isMobile: touch === "1", deviceScaleFactor: 1 });
await page.goto(BASE + path, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 1500));
if (key) {
  await page.keyboard.down(key);
  await new Promise((r) => setTimeout(r, +ms));
  await page.keyboard.up(key);
  await new Promise((r) => setTimeout(r, 600));
}
await page.screenshot({ path: `screenshots/${name}.png` });
const info = await page.evaluate(() => {
  const lo = window.__lo;
  if (!lo) return null;
  const me = lo.engine.players.get("me");
  return { x: me.x, y: me.y };
});
console.log(JSON.stringify({ name, info, errors }));
await browser.close();
