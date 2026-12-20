import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=9224",
  `--user-data-dir=${path.join(HERE, "profile2")}`,
  "--window-size=900,700", "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });

async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch("http://localhost:9224/json/list");
      const list = await r.json();
      const page = list.find((t) => t.type === "page");
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* retry */ }
    await sleep(500);
  }
  throw new Error("no CDP");
}

const ws = new WebSocket(await getWs());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 1;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
  }
};
const send = (method, params = {}) => {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
};
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url: "http://localhost:4173/" });
await sleep(3500);

const files = [
  "solo-hero-him.png", "solo-hero-her.png", "solo-haldi-him.png", "solo-haldi-her.png",
  "solo-cover-him.png", "solo-cover-her.png", "solo-casual-him.png", "solo-casual-her.png",
  "solo-sangeet-him.png", "solo-sangeet-her.png",
];
for (const f of files) {
  const stats = await evaluate(`(async () => {
    const img = new Image(); img.src = "assets/${f}"; await img.decode();
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const b = { a0: 0, aLow: 0, aMid: 0, aHigh: 0, a255: 0, whitePartial: 0 };
    for (let i = 3; i < d.length; i += 4) {
      const a = d[i];
      if (a === 0) b.a0++; else if (a < 64) b.aLow++; else if (a < 192) b.aMid++; else if (a < 255) b.aHigh++; else b.a255++;
      if (a > 0 && a < 255 && d[i-3] > 235 && d[i-2] > 235 && d[i-1] > 235) b.whitePartial++;
    }
    return { w: c.width, h: c.height, ...b, total: c.width * c.height };
  })()`);
  const pct = (n) => ((100 * n) / stats.total).toFixed(1) + "%";
  console.log(f, `${stats.w}x${stats.h}`, "transparent:", pct(stats.a0), "low:", pct(stats.aLow), "mid:", pct(stats.aMid), "high:", pct(stats.aHigh), "opaque:", pct(stats.a255), "whitePartial:", pct(stats.whitePartial));
}

// composite hero solos on magenta to reveal any box/fringe
await evaluate(`(() => {
  const div = document.createElement("div");
  div.id = "diagbox";
  div.style.cssText = "position:fixed;inset:0;z-index:9999;background:#ff00ff;display:flex;align-items:flex-end;justify-content:center;";
  div.innerHTML = '<img src="assets/solo-hero-him.png" style="height:640px"><img src="assets/solo-hero-her.png" style="height:640px">';
  document.body.appendChild(div);
  return true;
})()`);
await sleep(1500);
const r = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(path.join(HERE, "shots", "diag-magenta.png"), Buffer.from(r.data, "base64"));
console.log("saved diag-magenta.png");

ws.close();
chrome.kill();
process.exit(0);
