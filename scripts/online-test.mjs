// Two separate browsers in one room: create, join by link, play, drop + rejoin, quick join. Needs `npx vite` and `npm run server:dev`.
// node scripts/online-test.mjs
import puppeteer from "puppeteer-core";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", ...(process.env.CHROME_EXTRA ? [process.env.CHROME_EXTRA] : [])] });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (n, ok, info = "") => { console.log(ok ? "  ok  " : "  FAIL", n, ok ? "" : JSON.stringify(info)); if (!ok) failed++; };
async function person(w, h, touch) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: w, height: h, hasTouch: touch, isMobile: touch });
  return page;
}
const click = (p, text) => p.evaluate((t) => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes(t) && !x.disabled); b?.click(); return !!b; }, text);
const st = (p) => p.evaluate(() => { const s = window.__lo?.ctl.store.state; return s && { code: s.code, you: s.you, host: s.host, err: s.error, up: s.connected, phase: s.view?.phase, me: s.view?.you, roster: s.roster.map((r) => ({ id: r.id, bot: r.bot, on: r.connected })) }; });
const until = async (p, f, ms = 12000) => { const t = Date.now(); for (;;) { const s = await st(p); if (s && f(s)) return s; if (Date.now() - t > ms) return s; await sleep(150); } };
const shot = (p, n) => p.screenshot({ path: `screenshots/on-${n}.png` });

const a = await person(1280, 720, false), b = await person(844, 390, true);
await a.goto(BASE + "/", { waitUntil: "networkidle0" });
await sleep(600); await shot(a, "home");
await click(a, "CREATE");
let sa = await until(a, (s) => s.phase === "lobby" && s.roster.length === 1 && !!s.code);
check("create a room", sa?.phase === "lobby", sa);
await b.goto(`${BASE}/r/${sa.code}`, { waitUntil: "networkidle0" });
let sb = await until(b, (s) => s.phase === "lobby");
sa = await until(a, (s) => s.roster.filter((r) => !r.bot).length === 2);
check("join by link", sa.roster.filter((r) => !r.bot).length === 2 && sb.host === sa.you, [sa, sb]);
await click(b, "READY"); await sleep(700);
await shot(a, "lobby"); await shot(b, "lobby-phone");
// two software-rendered pages share this CPU: keep them light, this test is about the network
for (const p of [a, b]) await p.evaluate(() => { const s = window.__lo.ctl.scene; s.qualityMgr.auto = false; s.lighting.setQuality("low"); });
await a.setViewport({ width: 640, height: 360 });
check("friends' lobby has no bots yet", (await st(a)).roster.every((r) => !r.bot));
await click(a, "START");
check("Start asks about the empty seats", await a.waitForSelector('[role=dialog]', { timeout: 10000 }).then(() => true, () => false));
await shot(a, "bot-ask");
await click(a, "Add "); // "Add N bots"
check("the answer is remembered for next time", await a.evaluate(() => JSON.parse(localStorage.getItem("lo.prefs") ?? "{}").emptySeats === "bots"));
const t0 = Date.now();
sa = await until(a, (s) => s.phase === "hide", 20000);
const left = await a.evaluate(() => { const l = window.__lo; return { left: l.ctl.store.state.view.timeLeft, tick: l.ctl.store.state.view.tick, rtt: +l.transport.rtt.toFixed(2) }; });
console.log("       reveal took", ((Date.now() - t0) / 1000).toFixed(1), "s", JSON.stringify(left));
check("host starts", sa.phase === "hide", sa.phase);
const runner = sa.me.role === "hider" ? a : b;
const p0 = (await st(runner)).me;
let worst = 0, far = 0;
for (const k of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
  await runner.keyboard.down(k); await sleep(1200); await runner.keyboard.up(k);
  await sleep(1300);
  const q = (await st(runner)).me;
  far = Math.max(far, Math.hypot(q.x - p0.x, q.y - p0.y));
  const gap = await runner.evaluate(() => { const lo = window.__lo, y = lo.ctl.store.state.view.you, e = lo.ctl.scene.entityPos(y.id); return e ? Math.hypot(e.x - y.x, e.z - y.y) : 0; });
  worst = Math.max(worst, gap);
}
const p1 = (await st(runner)).me;
check("walking works online", far > 0.5, [p0, p1]);
check(`prediction settles on the server position (${worst.toFixed(2)} tiles off)`, worst < 0.3);
await shot(a, "play"); await shot(b, "play-phone");
// b's browser reloads: a bot covers, then the same seat comes back
const idb = (await st(b)).you;
await b.goto("about:blank"); await sleep(1500);
sa = await st(a);
check("bot covers for the missing player", sa.roster.find((r) => r.id === idb)?.bot === true, sa.roster);
await b.goto(`${BASE}/r/${sa.code}`, { waitUntil: "networkidle0" });
sb = await until(b, (s) => !!s.phase);
check("reload gets the seat back", sb.you === idb, sb);
// wrong code, then quick join for both
await b.goto(`${BASE}/r/ZQZQ`, { waitUntil: "networkidle0" });
sb = await until(b, (s) => !!s.err);
check("friendly message for a wrong code", sb?.err?.code === 4005, sb); await shot(b, "wrong-code");
await Promise.all([a, b].map((p) => p.goto(BASE + "/", { waitUntil: "networkidle0" })));
await click(a, "QUICK"); await click(b, "QUICK");
[sa, sb] = await Promise.all([a, b].map((p) => until(p, (s) => !!s.phase)));
check("quick join puts both in one room", !!sa?.code && sa.code === sb?.code, [sa, sb]);
sa = await until(a, (s) => s.phase === "reveal" || s.phase === "hide", 15000);
check("public room starts by itself", sa.phase === "reveal" || sa.phase === "hide", sa.phase);
// a new friends' room made by the same host (same browser storage): Start uses the remembered answer (bots), no question
await a.goto(BASE + "/", { waitUntil: "networkidle0" });
await click(a, "CREATE");
sa = await until(a, (s) => s.phase === "lobby" && !!s.code && s.host === s.you);
await click(a, "START");
sa = await until(a, (s) => s.phase === "reveal" || s.phase === "hide", 15000);
check("remembered answer: starts without asking, seats filled", sa?.phase !== "lobby" && sa?.roster?.length === 6 && !(await a.$("[role=dialog]")), { phase: sa?.phase, n: sa?.roster?.length });
check("no console errors", !errors.length, errors);
await browser.close();
console.log(failed ? `${failed} FAILED` : "ALL OK");
process.exit(failed ? 1 : 0);
