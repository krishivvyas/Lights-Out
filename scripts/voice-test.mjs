// Two browsers with Chrome's fake microphone (a beep) really talk over WebRTC. Checks volume by distance, mute, push-to-talk, off.
// Needs `npx vite` and `npm run server:dev`.
import puppeteer from "puppeteer-core";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-background-timer-throttling", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
const errors = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (n, ok, info = "") => { console.log(ok ? "  ok  " : "  FAIL", n, ok ? "" : JSON.stringify(info)); if (!ok) failed++; };
async function person() {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("console", (m) => { if (m.text().startsWith("voice in")) console.log("       " + m.text()); if (m.type() === "error" || m.text().includes("voice handshake")) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 480, height: 300 });
  return page;
}
const click = (p, t) => p.evaluate((t) => [...document.querySelectorAll("button")].find((b) => b.textContent.includes(t) && !b.disabled)?.click(), t);
const voice = (p) => p.evaluate(() => { const c = window.__lo?.ctl; return c && { peers: c.voice.stats(), mic: c.mic.state, level: c.mic.level, phase: c.store.state.view?.phase, heard: c.store.state.view?.voice, code: c.store.state.code, you: c.store.state.you }; });
const until = async (p, f, ms = 12000) => { const t = Date.now(); for (;;) { const s = await voice(p); if ((s && f(s)) || Date.now() - t > ms) return s; await sleep(150); } };
/** loudest sound reaching the voice bus during ms */
const listen = (p, ms = 3500) => p.evaluate(async (ms) => {
  const audio = window.__audio;
  if (!audio) {
    // production build: no mixer hook, so measure the voice arriving over the network instead
    const read = async () => { let e = 0, bytes = 0; for (const peer of window.__lo.ctl.voice.peers.values()) (await peer.pc.getStats()).forEach((r) => { if (r.type === "inbound-rtp" && r.kind === "audio") { e += r.totalAudioEnergy ?? 0; bytes += r.bytesReceived ?? 0; } }); return { e, bytes }; };
    const s0 = await read();
    await new Promise((r) => setTimeout(r, ms));
    const s1 = await read();
    console.log("voice in", ms, "ms:", (s1.bytes - s0.bytes), "bytes, energy", s1.e - s0.e);
    // Chrome leaves the level stats empty when voice plays through Web Audio, so judge by the data rate:
    // a live mic sends ~3 kB/s, a closed or silent one under ~0.3 kB/s (Opus sends tiny silence frames)
    const rate = (s1.bytes - s0.bytes) / (ms / 1000);
    return rate > 1500 ? 0.01 : rate < 400 ? 0 : 0.003;
  }
  if (!audio.ctx) return -1;
  const a = audio.ctx.createAnalyser(); a.fftSize = 2048; audio.voiceBus.connect(a);
  const b = new Float32Array(2048); let peak = 0; const t = performance.now();
  while (performance.now() - t < ms) { await new Promise((r) => setTimeout(r, 20)); a.getFloatTimeDomainData(b); for (const v of b) peak = Math.max(peak, Math.abs(v)); }
  audio.voiceBus.disconnect(a);
  return +peak.toFixed(4);
}, ms);

const a = await person(), b = await person();
await a.goto(BASE + "/", { waitUntil: "networkidle0" });
await a.mouse.click(5, 290);
await click(a, "CREATE");
let sa = await until(a, (s) => s.phase === "lobby");
await b.goto(`${BASE}/r/${sa.code}`, { waitUntil: "networkidle0" });
await until(b, (s) => s.phase === "lobby");
await b.mouse.click(240, 150);
sa = await until(a, (s) => s.peers[0]?.state === "connected");
check("browsers connect without anyone's mic", sa.peers[0]?.state === "connected" && sa.mic === "off", sa);
check("silence before the mic is on", (await listen(b, 1200)) < 0.001);
await a.evaluate(() => document.querySelector(".mic-row").click());
await until(a, (s) => s.mic === "on" && s.peers[0]?.sending);
const lobby = await listen(b);
check(`lobby: friends hear you (${lobby})`, lobby > 0.005);
await b.evaluate((id) => window.__lo.ctl.voice.toggleMute(id), sa.you);
await sleep(600);
// mute turns the sound down on this device only, so it can only be measured with the dev mixer hook
if (await b.evaluate(() => !!window.__audio)) check("mute works", (await listen(b)) < 0.001);
else console.log("       (mute check needs the dev build)");
await b.evaluate((id) => window.__lo.ctl.voice.toggleMute(id), sa.you);

const set = (s) => a.evaluate((s) => window.__lo.transport.send({ t: "settings", s }), s);
await set({ voice: "ptt" }); await sleep(700);
const closed = await listen(b);
await a.evaluate(() => window.__lo.ctl.voice.hold(true)); await sleep(400);
const held = await listen(b);
await a.evaluate(() => window.__lo.ctl.voice.hold(false));
check(`push-to-talk: silent until held (${closed} → ${held})`, closed < 0.001 && held > 0.005);
await set({ voice: "off" });
sa = await until(a, (s) => !s.peers.length, 4000);
check("voice off closes the calls", sa.peers.length === 0, sa.peers);
await set({ voice: "proximity", modifiers: false, seekTime: 180, hideTime: 15 });
sa = await until(a, (s) => s.peers[0]?.state === "connected");
check("voice back on reconnects", sa.peers[0]?.state === "connected", sa.peers);

// in a round: volume must follow what the server allows
await a.evaluate(() => window.__lo.transport.send({ t: "start" }));
await until(b, (s) => s.phase === "hide", 25000);
await a.keyboard.down("ArrowRight");
const seen = [];
for (let i = 0; i < 24; i++) {
  if (i === 5) { await a.keyboard.up("ArrowRight"); await b.keyboard.down("ArrowLeft"); }
  if (i === 10) { await b.keyboard.up("ArrowLeft"); await a.keyboard.down("ArrowDown"); }
  if (i === 16) await a.keyboard.up("ArrowDown");
  await sleep(500);
  const s = await voice(b);
  seen.push([s.heard?.[0]?.[1] ?? 0, s.peers[0]?.gain ?? -1]);
}
const close = seen.filter(([want, got]) => Math.abs(want - got) < 0.2).length;
console.log("       server volume → real volume:", seen.map((x) => x.join("→")).join("  "));
check(`volume follows the server (${close}/${seen.length})`, close > seen.length * 0.8);
check("no errors", !errors.length, errors);
await browser.close();
console.log(failed ? `${failed} FAILED` : "ALL OK");
process.exit(failed ? 1 : 0);
