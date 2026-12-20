import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.join(HERE, "shots-v8");
mkdirSync(OUT, { recursive: true });
const URL = "http://localhost:4173/";

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=9225",
  `--user-data-dir=${path.join(HERE, "profile-v8")}`,
  "--window-size=430,900", "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });

async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch("http://localhost:9225/json/list");
      const list = await r.json();
      const page = list.find((t) => t.type === "page");
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* retry */ }
    await sleep(500);
  }
  throw new Error("no CDP page target");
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
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error("eval fail: " + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(OUT, name + ".png"), Buffer.from(r.data, "base64"));
  console.log("saved", name);
}
const setViewport = (w, h, mobile) =>
  send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: !!mobile });

await send("Page.enable");
await send("Runtime.enable");

const STEP = 1.72, DUR = 12.32;
const fracAt = (i, off) => (i * STEP + off) / DUR;

await setViewport(430, 900, true);
await send("Page.navigate", { url: URL });
await sleep(6000);
await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${fracAt(0, 1.45)}))`);
await sleep(2200);
await shot("film-0");
await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${fracAt(0, 0.9)}))`);
await sleep(2000);
await shot("film-mid-0");
await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${fracAt(5, 1.45)}))`);
await sleep(2200);
await shot("film-5");

// static cover + moments
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await send("Page.navigate", { url: URL });
await sleep(4500);
const tops = await evaluate(`Array.from(document.querySelectorAll('.scene')).map(s => Math.round(s.offsetTop))`);
await evaluate(`window.scrollTo(0, ${tops[0]})`);
await sleep(1200);
await shot("static-0");
await evaluate(`window.scrollTo(0, ${tops[5]})`);
await sleep(1200);
await shot("static-5");
await send("Emulation.clearDeviceMetricsOverride").catch(() => {});

// small phone moments
await send("Emulation.setEmulatedMedia", { features: [] });
await setViewport(375, 667, true);
await send("Page.navigate", { url: URL });
await sleep(5500);
await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${fracAt(5, 1.45)}))`);
await sleep(2500);
await shot("film-se-5");
await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${fracAt(6, 1.45)}))`);
await sleep(2500);
await shot("film-se-6");

ws.close();
chrome.kill();
console.log("DONE");
process.exit(0);
