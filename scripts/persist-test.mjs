// Does the browser keep the game tag and progress between visits? BASE_URL=<site> node scripts/persist-test.mjs
import puppeteer from "puppeteer-core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const dir = mkdtempSync(join(tmpdir(), "lo-persist-"));
const open = async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, userDataDir: dir, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 1500));
  return [b, p];
};
let [b, p] = await open();
const first = await p.evaluate(() => localStorage.getItem("lo.profile"));
// pretend this player earned XP and did part of today's mission
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("lo.progress") ?? "{}"); localStorage.setItem("lo.progress", JSON.stringify({ ...s, xp: 640, matches: 5, wins: 2, count: 1 })); });
await b.close();
[b, p] = await open();
const second = await p.evaluate(() => ({ profile: localStorage.getItem("lo.profile"), progress: JSON.parse(localStorage.getItem("lo.progress") ?? "{}"), shown: [...document.querySelectorAll("input")].map((i) => i.value).join("|") + document.body.innerText }));
await b.close();
rmSync(dir, { recursive: true, force: true });
const name = JSON.parse(first).name;
const checks = {
  "same game tag after closing the browser": first === second.profile,
  "game tag shown on the home screen": second.shown.includes(name),
  "XP kept": second.progress.xp === 640,
  "mission progress kept": second.progress.count === 1,
};
for (const [k, v] of Object.entries(checks)) console.log(v ? "  ok  " : "  FAIL", k);
console.log("game tag:", name);
console.log(Object.values(checks).every(Boolean) ? "ALL OK" : "FAILED");
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
