// On a slow phone connection, the reveal card ("HIDE!" / "SEEK!") must show its pictures, not empty frames.
// BASE_URL=<site> node scripts/slow-phone-test.mjs   (production build: `npx vite preview --port 4173`, or the live site)
import puppeteer from "puppeteer-core";
const BASE = process.env.BASE_URL || "http://localhost:4173";
const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", ...(process.env.CHROME_EXTRA ? [process.env.CHROME_EXTRA] : [])] });
const p = await b.newPage();
await p.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const cdp = await p.createCDPSession();
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
await p.evaluateOnNewDocument(() => { navigator.serviceWorker && Object.defineProperty(navigator, "serviceWorker", { value: undefined }); });
// a slow phone connection: 1.6 Mbit/s, 150 ms
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });
const failed = [];
p.on("requestfailed", (r) => failed.push(`${r.url().split("/").pop()} ${r.failure()?.errorText}`));
p.on("response", (r) => { if (r.status() >= 400) failed.push(`${r.url().split("/").pop()} HTTP ${r.status()}`); });
await p.goto(BASE + "/practice", { waitUntil: "domcontentloaded" });
await p.waitForSelector(".role-art", { timeout: 90000 });
const samples = [];
for (let i = 0; i < 8; i++) {
  samples.push(await p.evaluate(() => { const a = document.querySelector(".role-art"), w = document.querySelector(".role-word"); return a ? `${a.complete && a.naturalWidth > 0 ? "art✓" : "art✗"} ${w?.complete && w.naturalWidth > 0 ? "word✓" : "word✗"}` : "card gone"; }));
  await new Promise((r) => setTimeout(r, 400));
}
console.log("  card over time:", samples.join(" | "));
if (failed.length) console.log("  failed downloads:", failed.slice(0, 8).join(", "));
await b.close();
const ok = samples[0] === "art✓ word✓";
console.log(ok ? "ALL OK" : "FAILED: the card showed before its pictures");
process.exit(ok ? 0 : 1);
