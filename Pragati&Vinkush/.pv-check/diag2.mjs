import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.join(HERE, "shots");

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=9225",
  `--user-data-dir=${path.join(HERE, "profile3")}`,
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
const shot = async (name) => {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(OUT, name + ".png"), Buffer.from(r.data, "base64"));
  console.log("saved", name);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
await send("Page.navigate", { url: "http://localhost:4173/" });
await sleep(6000);

// wedding scene (index 4): S = 4*1.72 = 6.88; mid-entrance target t = S+0.9
const frac = (4 * 1.72 + 0.9) / 10.62;
await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${frac}))`);
await sleep(6000);

const state = await evaluate(`(() => {
  const sc = document.querySelector(".scene-wedding");
  const info = (sel) => {
    const el = sc.querySelector(sel);
    if (!el) return sel + ":absent";
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return sel + " op=" + cs.opacity + " vis=" + cs.visibility +
      " rect=" + [r.x, r.y, r.width, r.height].map(v => Math.round(v)).join(",") +
      " transform=" + cs.transform;
  };
  return [
    "scrollY=" + Math.round(scrollY),
    info(".ground-shadow"), info(".couple-img"), info(".solo.him"), info(".detail-card"),
  ].join("\\n");
})()`);
console.log(state);
await shot("diag2-before");

// hide ground shadow only
await evaluate(`document.querySelector(".scene-wedding .ground-shadow").style.display = "none"`);
await sleep(800);
await shot("diag2-noshadow");

// hide couple-img too (in case it is ghosting)
await evaluate(`document.querySelector(".scene-wedding .couple-img").style.display = "none"`);
await sleep(800);
await shot("diag2-noshadow-nocouple");

ws.close();
chrome.kill();
process.exit(0);
