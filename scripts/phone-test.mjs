// Phone checks on the PRODUCTION build: layout fits, taps are big enough, the 3D code is not in the first download,
// the "turn sideways" hint, the service worker, and Practice with no network at all.
// Needs `npm run build` and `npx vite preview --port 4173` running.  node scripts/phone-test.mjs
import puppeteer from "puppeteer-core";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:4173";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = "") => { results.push(ok); console.log(`  ${ok ? "ok  " : "FAIL"} ${name} ${extra}`); };
const errors = [];

const page = await browser.newPage();
page.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED|WebSocket/.test(m.text())) errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
const scripts = [];
page.on("request", (r) => { if (r.resourceType() === "script") scripts.push({ url: r.url(), t: Date.now() }); });

/** buttons a finger should hit: visible, and smaller than 40 px on the short side */
const smallTaps = () => page.evaluate(() => [...document.querySelectorAll("button, input, select")]
  .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== "hidden" && Math.min(r.width, r.height) < 40 && r.bottom > 0 && r.top < innerHeight; })
  .map((b) => `${(b.textContent || b.getAttribute("aria-label") || b.tagName).trim().slice(0, 18)}:${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`));
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const click = (t) => page.evaluate((t) => { const b = [...document.querySelectorAll("button")].find((x) => (x.textContent + (x.ariaLabel ?? "")).toUpperCase().includes(t)); b?.click(); return !!b; }, t);

for (const [w, h, name] of [[390, 844, "portrait"], [844, 390, "landscape"], [360, 640, "small"]]) {
  await page.setViewport({ width: w, height: h, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const t0 = Date.now(); scripts.length = 0;
  await page.goto(BASE + "/", { waitUntil: "load" });
  const firstScripts = scripts.filter((s) => s.t - t0 < 300).map((s) => s.url.split("/").pop());
  if (name === "portrait") check("home starts without the 3D code", !firstScripts.some((s) => s.startsWith("Play")), firstScripts.join(" "));
  await sleep(1200);
  check(`${name}: home fits the width`, (await overflow()) <= 0);
  const small = await smallTaps();
  check(`${name}: home taps ≥ 40 px`, small.length === 0, small.join(" "));
  await click("LOCKER"); await sleep(600);
  check(`${name}: locker fits`, (await overflow()) <= 0);
  const lockSmall = await smallTaps();
  check(`${name}: locker taps ≥ 40 px`, lockSmall.length === 0, lockSmall.join(" "));
}

// the game in portrait: the hint shows and closes
await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
await page.goto(BASE + "/practice", { waitUntil: "load" });
await page.waitForSelector(".game-surface canvas", { timeout: 20000 });
await sleep(1500);
check("portrait game shows the sideways hint", !!(await page.$(".phone-help")));
const hudSmall = await smallTaps();
check("game taps ≥ 40 px", hudSmall.length === 0, hudSmall.join(" "));
await page.click(".phone-help .hud-btn");
await sleep(300);
check("hint closes", !(await page.$(".phone-help")));

// service worker, then no network at all
await page.goto(BASE + "/", { waitUntil: "load" });
const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
await sleep(4000); // the idle prefetch of the game file lands in the cache
check("service worker is running", sw);
await page.setOfflineMode(true);
await page.goto(BASE + "/practice", { waitUntil: "load" }).catch(() => {});
let tick0 = 0, tick1 = 0;
try {
  await page.waitForSelector(".game-surface canvas", { timeout: 20000 });
  tick0 = await page.evaluate(() => window.__lo.ctl.store.state.view?.tick ?? 0);
  await sleep(2500);
  tick1 = await page.evaluate(() => window.__lo.ctl.store.state.view?.tick ?? 0);
} catch (e) { console.log("   ", String(e).slice(0, 160)); }
check("Practice runs offline", tick1 > tick0, `tick ${tick0} → ${tick1}`);
const home = await page.goto(BASE + "/", { waitUntil: "load" }).then(() => page.$(".home")).catch(() => null);
check("home opens offline", !!home);
await page.setOfflineMode(false);

check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
const ok = results.every(Boolean);
console.log(ok ? "ALL OK" : "SOME FAILED");
process.exit(ok ? 0 : 1);
