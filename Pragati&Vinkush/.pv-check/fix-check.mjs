import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://localhost:4319/";

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=9225",
  `--user-data-dir=${path.join(HERE, "profile-fix")}`,
  "--hide-scrollbars", "about:blank",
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

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setUserAgentOverride", {
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36",
});
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
const setMetrics = (h) => send("Emulation.setDeviceMetricsOverride", {
  width: 390, height: h, deviceScaleFactor: 2, mobile: true,
});
await setMetrics(844);
await send("Page.navigate", { url: BASE });
await sleep(4000);

const out = {};
out.mobile = await evaluate(`({
  innerW: innerWidth, innerH: innerHeight,
  filming: document.body.classList.contains("filming"),
  staticMode: document.body.classList.contains("static"),
  coverText: document.querySelector(".cover-story")?.textContent.trim(),
})`);

out.momentImg = await evaluate(`(async () => {
  const img = document.querySelector(".scene-moments .moment-pol.wide img");
  if (!img) return { found: false };
  try { await img.decode(); } catch (e) {}
  return { found: true, src: img.getAttribute("src"), complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight };
})()`);

out.scrollFix = await evaluate(`(() => {
  const pin = document.querySelector("#stagePin");
  const spacer = pin?.parentElement;
  let cfg = "no ScrollTrigger (CDN?)";
  if (window.ScrollTrigger) {
    try { cfg = ScrollTrigger.config().ignoreMobileResize; }
    catch (e) { cfg = "config() read threw: " + e.message; }
  }
  return {
    ignoreMobileResize: cfg,
    stageH: pin ? Math.round(pin.getBoundingClientRect().height) : null,
    spacerH: spacer ? Math.round(spacer.getBoundingClientRect().height) : null,
    stageCSSHeight: pin ? getComputedStyle(pin).height : null,
  };
})()`);

/* scroll into the film, then simulate the URL bar hiding (viewport height grows, width same) */
await evaluate(`window.scrollTo(0, 900)`);
await sleep(1200);
out.beforeBarHide = await evaluate(`(() => {
  const pin = document.querySelector("#stagePin");
  const r = pin.getBoundingClientRect();
  const spacer = pin.parentElement;
  return { scrollY: Math.round(scrollY), innerH: innerHeight, stageTop: Math.round(r.top), stageBottom: Math.round(r.bottom), stageH: Math.round(r.height), spacerH: Math.round(spacer.getBoundingClientRect().height) };
})()`);
await setMetrics(920);
await sleep(1500);
out.afterBarHide = await evaluate(`(() => {
  const pin = document.querySelector("#stagePin");
  const r = pin.getBoundingClientRect();
  const spacer = pin.parentElement;
  return { scrollY: Math.round(scrollY), innerH: innerHeight, stageTop: Math.round(r.top), stageBottom: Math.round(r.bottom), stageH: Math.round(r.height), spacerH: Math.round(spacer.getBoundingClientRect().height) };
})()`);

await setMetrics(844);
await sleep(800);
await evaluate(`(() => {
  const st = ScrollTrigger.getAll()[0];
  const tl = st.animation;
  const frac = tl.labels["scene0"] / tl.duration();
  window.scrollTo(0, st.start + frac * (st.end - st.start));
})()`);
await sleep(2500);
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(path.join(HERE, "shots", "fix-cover.png"), Buffer.from(shot.data, "base64"));
console.log(JSON.stringify(out, null, 2));
console.log("saved fix-cover.png");

ws.close();
chrome.kill();
process.exit(0);
