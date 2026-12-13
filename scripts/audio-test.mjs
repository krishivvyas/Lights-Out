// Renders every SFX offline (audible? clipping?) and checks that live music follows the phase. Needs `npx vite` running.
import puppeteer from "puppeteer-core";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto(BASE + "/", { waitUntil: "networkidle0" });
const rows = await page.evaluate(async () => {
  const { SFX_NAMES, playSfx } = await import("/client/audio/sfx.ts");
  const out = [];
  for (const n of SFX_NAMES) {
    const c = new OfflineAudioContext(1, 44100 * 3, 44100);
    playSfx(c, c.destination, n, 0);
    const d = (await c.startRendering()).getChannelData(0);
    let peak = 0, end = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 0.003) end = i; }
    out.push({ n, peak: +peak.toFixed(2), sec: +(end / 44100).toFixed(2) });
  }
  return out;
});
console.log(rows.map((r) => `${r.n}:${r.peak}/${r.sec}s`).join("  "));
const bad = rows.filter((r) => !(r.peak > 0.04) || r.peak > 1.1 || r.sec > 2.9);

const meter = () => page.evaluate(async () => {
  const audio = window.__audio;
  if (!audio.ctx) return { state: "none", mood: audio.want.mood, peak: 0 };
  const a = audio.ctx.createAnalyser();
  a.fftSize = 2048;
  audio.musicBus.connect(a);
  const b = new Float32Array(2048);
  let peak = 0;
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 50)); a.getFloatTimeDomainData(b); for (const v of b) peak = Math.max(peak, Math.abs(v)); }
  audio.musicBus.disconnect(a);
  return { state: audio.ctx.state, mood: audio.want.mood, peak: +peak.toFixed(3) };
});
const skipFrom = (p) => page.evaluate((ph) => { const e = window.__lo.transport.engine; if (e.phase === ph) e.phaseT = 0.01; }, p);
const music = [];
await page.mouse.click(700, 40); // empty sky: unlocks sound without pressing a button
await sleep(2500);
music.push(await meter());
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.toUpperCase().includes("PRACTICE")).click());
await sleep(1500);
music.push(await meter());
await skipFrom("reveal"); await sleep(300);
await skipFrom("hide"); await sleep(1500);
music.push(await meter());
console.log(music);
const ok = !bad.length && music.every((m) => m.state === "running" && m.peak > 0.005 && m.peak < 1) && music.map((m) => m.mood).join() === "home,hide,seek" && !errors.length;
console.log(ok ? "OK" : "FAIL", "bad", bad, "errors", errors);
await browser.close();
process.exit(ok ? 0 : 1);
