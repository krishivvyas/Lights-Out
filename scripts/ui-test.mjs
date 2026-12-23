// Home → credits → settings → the whole tutorial → practice with the test tools. Needs `npx vite` running.
// node scripts/ui-test.mjs [w h touch prefix]
import puppeteer from "puppeteer-core";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:5173";
const [, , w = "1280", h = "720", touch = "0", prefix = "ui"] = process.argv;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
const errors = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
page.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION_REFUSED/.test(m.text())) errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.setViewport({ width: +w, height: +h, hasTouch: touch === "1", isMobile: touch === "1" });
let failed = 0;
const check = (n, ok, info = "") => { console.log(ok ? "  ok  " : "  FAIL", n, ok ? "" : JSON.stringify(info)); if (!ok) failed++; };
const click = (t) => page.evaluate((t) => { const b = [...document.querySelectorAll("button")].find((x) => (x.textContent + (x.ariaLabel ?? "")).includes(t) && !x.disabled); b?.click(); return !!b; }, t);
const shot = (n) => page.screenshot({ path: `screenshots/${prefix}-${n}.png` });
const card = () => page.evaluate(() => document.querySelector(".tut-card")?.textContent ?? (document.body.textContent.includes("You've got it") ? "DONE" : ""));
const until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(120); } return false; };
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

await page.goto(BASE + "/", { waitUntil: "networkidle0" });
await sleep(500); await shot("home");
check("home fits the width", !(await overflow()));
await click("Credits"); await sleep(400); await shot("credits");
check("credits show the signature", await page.evaluate(() => document.querySelector("[role=dialog]")?.textContent.includes("LaughingHermit")));
await click("Close");
await click("Settings"); await sleep(300); await shot("settings");
check("settings open", await page.evaluate(() => !!document.querySelector(".settings-panel select")));
await click("Settings");

await click("HOW TO PLAY");
check("tutorial starts", await until(async () => (await card()) !== ""));
await until(() => page.evaluate(() => window.__lo?.ctl.store.state.view?.phase === "hide"));
await sleep(300); await shot("tut-1");
const word = (re) => async () => re.test(await card());
for (const k of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowRight"]) { await page.keyboard.down(k); await sleep(800); await page.keyboard.up(k); }
check("step: move", await until(word(/become it/), 4000), await card());
// stand next to a real object, like a player would
await page.evaluate(() => { const e = window.__lo.transport.engine, me = e.players.get("me"); for (const q of e.props) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { me.x = q.x + dx + 0.5; me.y = q.y + dy + 0.5; const i = Math.floor(me.y) * e.grid.w + Math.floor(me.x); if (!e.grid.solid[i] && !e.tileOccupied(Math.floor(me.x), Math.floor(me.y), me) && e.nextDisguise(me)) return; } });
await sleep(400); await page.keyboard.press("Space");
check("step: become", await until(word(/hop/i), 5000), await card());
await sleep(1200);
for (const k of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) { if (!(await word(/hop/i)())) break; await page.keyboard.down(k); await sleep(350); await page.keyboard.up(k); await page.keyboard.press("e"); await sleep(1600); }
check("step: hop", await until(word(/noise meter/), 5000), await card()); await shot("tut-4");
for (const k of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) { if (!(await word(/noise meter/)())) break; await page.keyboard.down(k); await sleep(1700); await page.keyboard.up(k); }
check("step: creep", await until(word(/your turn/), 5000), await card());
check("step: become the seeker", await until(word(/pretending/), 40000), await card());
await sleep(800); await shot("tut-6");
await page.evaluate(() => { const e = window.__lo.transport.engine, me = e.players.get("me"), hid = e.livingHiders()[0]; for (const [dx, dy] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) { const x = hid.x + dx, y = hid.y + dy; if (!e.grid.solid[Math.floor(y) * e.grid.w + Math.floor(x)]) { me.x = x; me.y = y; me.dir = Math.atan2(-dy, -dx); return; } } });
for (let i = 0; i < 6 && (await word(/pretending/)()); i++) { await page.keyboard.press("Space"); await sleep(1500); }
check("step: poke", await until(word(/listen/i), 5000), await card());
await page.keyboard.press("e");
check("step: listen → done", await until(word(/DONE/), 5000), await card());
await sleep(300); await shot("tut-done");

await click("PRACTICE");
await until(() => page.evaluate(() => !!window.__lo?.ctl.store.state.view && !document.querySelector(".loading"))); // the buttons appear when the loading screen lifts
// sprint: hold Shift while walking (make sure we're a hider for this)
await page.evaluate(() => { const me = window.__lo.transport.engine.players.get("me"); me.role = "hider"; me.dis = null; });
await sleep(300);
check("sprint button shows for hiders", await until(() => page.evaluate(() => !!document.querySelector('[aria-label="Sprint"]')), 3000));
const dirs = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"];
let sprinted = false;
await page.keyboard.down("Shift");
for (const k of dirs) {
  await page.keyboard.down(k); await sleep(450);
  const r = await page.evaluate(() => { const me = window.__lo.transport.engine.players.get("me"); return { s: me.sprinting, st: me.stamina, lit: !!document.querySelector(".act-sprint.is-on") }; });
  await page.keyboard.up(k);
  if (r.s && r.st < 1) { sprinted = r; break; }
}
await page.keyboard.up("Shift");
check("Shift sprints and drains the bar", !!sprinted, sprinted);
await shot("sprint");
await sleep(400);
check("let go of Shift: walking again", await page.evaluate(() => !window.__lo.transport.engine.players.get("me").sprinting));
await click("Settings"); await sleep(200); await click("Test tools"); await sleep(300);
await click("Skip phase"); await sleep(600);
check("test tools answer", await page.evaluate(() => document.querySelector(".settings-panel [role=status]")?.textContent.includes("skipped")));
await shot("admin");
const q = await page.evaluate(() => { const s = document.querySelector(".settings-panel select"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "low"); s.dispatchEvent(new Event("change", { bubbles: true })); return window.__lo.ctl.scene.lighting.quality; });
check("picture quality applies at once", q === "low", q);
check("no console errors", !errors.length, errors);
await browser.close();
console.log(failed ? `${failed} FAILED` : "ALL OK");
process.exit(failed ? 1 : 0);
