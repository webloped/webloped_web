/* RSVP + finale spacing check: drives the real form in headless Chrome.
   Network is stubbed (window.fetch replaced) so no row is written to the
   live Google Sheet. Run: node .pv-check/rsvp-check.mjs */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.join(HERE, "shots-rsvp");
const PROFILE = path.join(os.tmpdir(), "pv-rsvp-profile-" + process.pid);
const PAGE_URL = "http://localhost:4173/";
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ["server.js"], {
  cwd: ROOT, env: { ...process.env, PORT: "4173" }, stdio: "ignore",
});
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=9225",
  `--user-data-dir=${PROFILE}`,
  "--window-size=430,900", "--hide-scrollbars", "about:blank",
], { stdio: "ignore" });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(PAGE_URL); if (r.ok) return; } catch (e) { /* retry */ }
    await sleep(250);
  }
  throw new Error("server did not start");
}
async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://localhost:9225/json/list")).json();
      const page = list.find((t) => t.type === "page");
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* retry */ }
    await sleep(500);
  }
  throw new Error("no CDP page target");
}

let ws, nextId = 1;
const pending = new Map();
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}
async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("eval fail: " + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(OUT, name + ".png"), Buffer.from(r.data, "base64"));
  console.log("saved", name + ".png");
}
async function setViewport(w, h, mobile) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: !!mobile });
}
async function scrollToFrac(frac) {
  await evaluate(`window.scrollTo(0, Math.floor((document.documentElement.scrollHeight - innerHeight) * ${frac}))`);
  await sleep(2500);
}
const STUB = `(() => {
  window.__rsvpCalls = [];
  window.__rsvpMode = "ok";
  window.fetch = (url, opts) => {
    window.__rsvpCalls.push({ url: String(url), opts: opts || {} });
    if (window.__rsvpMode === "fail") return Promise.reject(new TypeError("stubbed network failure"));
    return Promise.resolve({ ok: true, status: 200 });
  };
})()`;
const POST_CALL = `window.__rsvpCalls.filter(c => (c.opts.method || "GET") === "POST").pop()`;
const GET_CALL = `window.__rsvpCalls.filter(c => (c.opts.method || "GET") === "GET").pop()`;

try {
  await waitForServer();
  ws = new WebSocket(await getWs());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(JSON.stringify(msg.error))); else res(msg.result);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");

  // ---------- FILMING 430x900: finale block + overlay opens only on click ----------
  await setViewport(430, 900, true);
  await send("Page.navigate", { url: PAGE_URL });
  await sleep(6000);
  console.log("body class:", await evaluate("document.body.className"));
  await evaluate(STUB);

  // ---------- BEGINNING: load at scroll 0, hint visible, entrance plays on scroll ----------
  const begin = await evaluate(`(() => {
    const hint = document.getElementById("scrollHint");
    const r = hint.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      hintText: hint.querySelector(".scroll-hint-text").textContent.trim(),
      hintHidden: hint.classList.contains("is-hidden"),
      hintOpacity: parseFloat(getComputedStyle(hint).opacity),
      hintTop: Math.round(r.top), hintBottom: Math.round(r.bottom), vh: innerHeight,
      hintCenterX: Math.round(r.left + r.width / 2), vw: innerWidth,
    };
  })()`);
  console.log("beginning:", JSON.stringify(begin));
  check("loads at very beginning (scrollY 0)", begin.scrollY <= 2, `scrollY=${begin.scrollY}`);
  check("Scroll Slowly hint visible at start", begin.hintText === "Scroll Slowly" && !begin.hintHidden && begin.hintOpacity > 0.9);
  check("hint centered on screen", Math.abs(begin.hintCenterX - begin.vw / 2) <= 4 && begin.hintTop >= 0 && begin.hintBottom <= begin.vh, `centerX=${begin.hintCenterX}/${begin.vw}`);
  await shot("cover-start");
  await evaluate(`window.scrollTo(0, Math.floor(innerHeight * 0.8))`);
  await sleep(2000); // scrub catch-up
  const scrolled = await evaluate(`(() => {
    const hint = document.getElementById("scrollHint");
    return {
      scrollY: window.scrollY,
      hintHidden: hint.classList.contains("is-hidden"),
      hintOpacity: parseFloat(getComputedStyle(hint).opacity),
      namesOpacity: parseFloat(getComputedStyle(document.querySelector(".scene-cover .names")).opacity),
    };
  })()`);
  check("hint disappears once scrolling starts", scrolled.scrollY > 10 && scrolled.hintHidden && scrolled.hintOpacity < 0.1, JSON.stringify(scrolled));
  check("cover names animate in on slow scroll", scrolled.namesOpacity > 0.9, `opacity=${scrolled.namesOpacity}`);
  await shot("cover-scrolled");
  await evaluate(`window.scrollTo(0, 0)`);
  await sleep(1200);
  const backTop = await evaluate(`(() => {
    const hint = document.getElementById("scrollHint");
    return { scrollY: window.scrollY, hintHidden: hint.classList.contains("is-hidden"), hintOpacity: parseFloat(getComputedStyle(hint).opacity) };
  })()`);
  check("hint returns at the very top", backTop.scrollY <= 2 && !backTop.hintHidden && backTop.hintOpacity > 0.9, JSON.stringify(backTop));

  await scrollToFrac(0.95); // finale (scene 6 of 7) fully in

  const fin = await evaluate(`(() => {
    const btn = document.getElementById("finaleRsvpBtn");
    const br = btn.getBoundingClientRect();
    const map = document.querySelector(".scene-finale .map-btns").getBoundingClientRect();
    const block = document.getElementById("rsvpBlock").getBoundingClientRect();
    const closing = document.querySelector(".scene-finale .closing").getBoundingClientRect();
    return {
      scenes: document.querySelectorAll(".scene").length,
      dots: document.querySelectorAll(".chapters button").length,
      hasRsvpScene: !!document.querySelector(".scene-rsvp"),
      title: document.querySelector(".scene-finale .rsvp-title").textContent.trim(),
      msg: document.querySelector(".scene-finale .rsvp-block-msg").textContent.trim(),
      cardMsg: document.querySelector(".rsvp-card .rsvp-msg").textContent.trim(),
      btnText: btn.textContent.trim(),
      btnVisible: br.top >= 0 && br.bottom <= innerHeight + 2,
      btnBottom: Math.round(br.bottom), vh: innerHeight,
      sign: document.querySelector(".scene-finale .finale-names").textContent.trim(),
      overlayHidden: document.getElementById("rsvpOverlay").hidden,
      placeholder: document.getElementById("rsvpName").getAttribute("placeholder"),
      mapBlockGap: Math.round(block.top - map.bottom),
      btnClosingGap: Math.round(closing.top - br.bottom),
    };
  })()`);
  console.log("finale:", JSON.stringify(fin));
  check("7 scenes + 7 dots, no RSVP scroll scene", fin.scenes === 7 && fin.dots === 7 && !fin.hasRsvpScene);
  check("finale block: RSVP title kept", fin.title === "RSVP");
  check("finale msg without Kindly", fin.msg.startsWith("Let us know if you") && !fin.msg.includes("Kindly"), fin.msg);
  check("card msg without Kindly", fin.cardMsg.startsWith("Let us know if you"), fin.cardMsg.slice(0, 40));
  check("button says Confirm Your Attendance", fin.btnText === "Confirm Your Attendance");
  check("button visible without scrolling at 430x900", fin.btnVisible, `btnBottom=${fin.btnBottom} vh=${fin.vh}`);
  check("Pragati & Vinkush sign-off in finale", fin.sign.includes("Pragati") && fin.sign.includes("Vinkush"), fin.sign);
  check("form hidden before click", fin.overlayHidden === true);
  check("no example placeholder on name input", !fin.placeholder);
  check("map buttons -> RSVP block gap >= 12px", fin.mapBlockGap >= 12, `gap=${fin.mapBlockGap}px`);
  check("RSVP button -> closing gap >= 12px", fin.btnClosingGap >= 12, `gap=${fin.btnClosingGap}px`);
  await shot("finale-430x900");

  await evaluate(`document.getElementById("finaleRsvpBtn").click()`);
  await sleep(800);
  const opened = await evaluate(`(() => {
    const r = document.getElementById("rsvpSubmit").getBoundingClientRect();
    return {
      hidden: document.getElementById("rsvpOverlay").hidden,
      locked: document.body.classList.contains("rsvp-locked"),
      focused: document.activeElement && document.activeElement.id,
      submitVisible: r.top >= 0 && r.bottom <= innerHeight + 2,
      submitBottom: Math.round(r.bottom),
    };
  })()`);
  check("click opens form overlay + locks scroll + focuses name", opened.hidden === false && opened.locked && opened.focused === "rsvpName", JSON.stringify(opened));
  check("submit visible in overlay at 430x900", opened.submitVisible, `bottom=${opened.submitBottom}`);
  await shot("rsvp-overlay-430x900");

  // empty-name validation: no network at all
  await evaluate(`document.getElementById("rsvpSubmit").click()`);
  await sleep(300);
  const v1 = await evaluate(`(() => ({
    calls: window.__rsvpCalls.length,
    errShown: !document.getElementById("rsvpError").hidden,
    errText: document.getElementById("rsvpError").textContent,
  }))()`);
  check("empty name blocked, no network call", v1.calls === 0 && v1.errShown, v1.errText);

  // name + stepper to 2, submit: form-encoded POST + GET both captured
  await evaluate(`document.getElementById("rsvpName").focus()`);
  await send("Input.insertText", { text: "Test Guest Family" });
  await evaluate(`document.getElementById("rsvpPlus").click(); document.getElementById("rsvpPlus").click(); document.getElementById("rsvpMinus").click()`);
  await evaluate(`document.getElementById("rsvpSubmit").click()`);
  await sleep(600);
  const post1 = await evaluate(`${POST_CALL} || null`);
  const get1 = await evaluate(`${GET_CALL} || null`);
  console.log("POST:", JSON.stringify(post1));
  console.log("GET url:", get1 && get1.url);
  const postParams = new URLSearchParams(post1.opts.body);
  const getParams = new URL(get1.url).searchParams;
  check("POST goes to deployed endpoint, form-encoded", new URL(post1.url).pathname.includes("/AKfycbzMw-qllLwGs3RVQr6z39l8kGuy76IFdhLX7JGv9c62cXJyXRh9OdAT1QRtAcdyLE8xbw/") && (post1.opts.headers["Content-Type"] || "").includes("application/x-www-form-urlencoded"));
  check("POST body fields match sheet columns", postParams.get("Name") === "Test Guest Family" && postParams.get("Attending") === "Yes" && postParams.get("Total People") === "2", post1.opts.body);
  check("GET query fields match sheet columns", getParams.get("Name") === "Test Guest Family" && getParams.get("Attending") === "Yes" && getParams.get("Total People") === "2");
  check("Attending is exactly Yes (POST+GET)", ["Yes", "No"].includes(postParams.get("Attending")) && postParams.get("Attending") === "Yes" && getParams.get("Attending") === "Yes", `${postParams.get("Attending")} / ${getParams.get("Attending")}`);
  const done1 = await evaluate(`(() => ({
    formHidden: document.getElementById("rsvpForm").hidden,
    doneShown: !document.getElementById("rsvpDone").hidden,
    msg: document.getElementById("rsvpDoneMsg").textContent,
    cardDone: document.getElementById("rsvp").classList.contains("is-done"),
  }))()`);
  check("success state replaces form", done1.formHidden && done1.doneShown && done1.cardDone && done1.msg.includes("2 people"), done1.msg);
  await shot("rsvp-done-yes");

  // Escape closes overlay, unlocks scroll, focus returns to opener
  await evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await sleep(300);
  const closed = await evaluate(`(() => ({
    hidden: document.getElementById("rsvpOverlay").hidden,
    locked: document.body.classList.contains("rsvp-locked"),
    focused: document.activeElement && document.activeElement.id,
  }))()`);
  check("Escape closes overlay + focus back to button", closed.hidden === true && closed.locked === false && closed.focused === "finaleRsvpBtn", JSON.stringify(closed));

  // reopen, reset via Send another response, decline path, network failure
  await evaluate(`document.getElementById("finaleRsvpBtn").click()`);
  await sleep(500);
  await evaluate(`document.getElementById("rsvpAgain").click()`);
  await sleep(300);
  await evaluate(`document.querySelectorAll('input[name="Attending"]')[1].click()`);
  await sleep(200);
  const declinedUi = await evaluate(`(() => ({
    totalHidden: document.getElementById("rsvpTotalField").classList.contains("is-hidden"),
    nameCleared: document.getElementById("rsvpName").value === "",
    totalReset: document.getElementById("rsvpTotalVal").textContent,
    cardDoneOff: !document.getElementById("rsvp").classList.contains("is-done"),
    msgBack: document.querySelector(".rsvp-card .rsvp-msg").offsetParent !== null || getComputedStyle(document.querySelector(".rsvp-card .rsvp-msg")).display !== "none",
  }))()`);
  check("decline hides total-people row + form reset", declinedUi.totalHidden && declinedUi.nameCleared && declinedUi.totalReset === "1" && declinedUi.cardDoneOff && declinedUi.msgBack, JSON.stringify(declinedUi));
  await evaluate(`(() => { const i = document.getElementById("rsvpName"); i.value = "Declining Guest"; i.dispatchEvent(new Event("input", { bubbles: true })); window.__rsvpMode = "fail"; })()`);
  await evaluate(`document.getElementById("rsvpSubmit").click()`);
  await sleep(600);
  const failUi = await evaluate(`(() => ({
    formShown: !document.getElementById("rsvpForm").hidden,
    errShown: !document.getElementById("rsvpError").hidden,
    errText: document.getElementById("rsvpError").textContent,
    btnText: document.querySelector(".rsvp-submit-text").textContent,
    btnEnabled: !document.getElementById("rsvpSubmit").disabled,
  }))()`);
  check("network failure: error shown, form kept, retry possible", failUi.formShown && failUi.errShown && failUi.btnEnabled && failUi.btnText === "Send RSVP", failUi.errText);
  await shot("rsvp-error");

  await evaluate(`window.__rsvpMode = "ok"`);
  await evaluate(`document.getElementById("rsvpSubmit").click()`);
  await sleep(600);
  const post2 = await evaluate(`${POST_CALL} || null`);
  const post2Params = new URLSearchParams(post2.opts.body);
  const done2msg = await evaluate(`document.getElementById("rsvpDoneMsg").textContent`);
  check("decline payload: No / 0", post2Params.get("Attending") === "No" && post2Params.get("Total People") === "0" && post2Params.get("Name") === "Declining Guest", post2.opts.body);
  check("Attending is exactly No (POST)", post2Params.get("Attending") === "No");
  check("decline success message", done2msg.includes("We'll miss you"), done2msg);

  // close button hides overlay; stepper bounds after reopen+reset
  await evaluate(`document.getElementById("rsvpClose").click()`);
  await sleep(300);
  const afterCloseBtn = await evaluate(`document.getElementById("rsvpOverlay").hidden`);
  check("close button hides overlay", afterCloseBtn === true);
  const bounds = await evaluate(`(() => {
    document.getElementById("finaleRsvpBtn").click();
    document.getElementById("rsvpAgain").click();
    const minus = document.getElementById("rsvpMinus"), plus = document.getElementById("rsvpPlus"), out = document.getElementById("rsvpTotalVal");
    let guard = 0;
    while (!plus.disabled && guard++ < 30) plus.click();
    const atMax = out.textContent;
    guard = 0;
    while (!minus.disabled && guard++ < 30) minus.click();
    return { atMax, atMin: out.textContent, minusDisabled: minus.disabled };
  })()`);
  check("stepper bounds 1..20", bounds.atMax === "20" && bounds.atMin === "1" && bounds.minusDisabled, JSON.stringify(bounds));
  await evaluate(`document.getElementById("rsvpClose").click()`);

  // ---------- SMALL PHONE 375x667 filming ----------
  await setViewport(375, 667, true);
  await send("Page.navigate", { url: PAGE_URL });
  await sleep(5500);
  await evaluate(STUB);
  await scrollToFrac(0.95);
  const smallFin = await evaluate(`(() => {
    const r = document.getElementById("finaleRsvpBtn").getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight,
      signInFinale: !!document.querySelector(".scene-finale .finale-names") };
  })()`);
  check("375x667: Confirm button visible without scrolling", smallFin.bottom <= smallFin.vh + 2 && smallFin.top >= 0, JSON.stringify(smallFin));
  await shot("finale-375x667");
  await evaluate(`document.getElementById("finaleRsvpBtn").click()`);
  await sleep(600);
  await evaluate(`document.getElementById("rsvpOverlay").scrollTop = 99999`);
  await sleep(500);
  const smallBottom = await evaluate(`(() => {
    const r = document.getElementById("rsvpSubmit").getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight };
  })()`);
  check("375x667: submit reachable in overlay", smallBottom.top >= 0 && smallBottom.bottom <= smallBottom.vh, JSON.stringify(smallBottom));
  await shot("rsvp-overlay-375x667");

  // ---------- STATIC MODE: opener + submit work ----------
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Page.navigate", { url: PAGE_URL });
  await sleep(4500);
  console.log("static body class:", await evaluate("document.body.className"));
  await evaluate(STUB);
  await evaluate(`document.getElementById("finaleRsvpBtn").scrollIntoView()`);
  await sleep(600);
  await evaluate(`document.getElementById("finaleRsvpBtn").click()`);
  await sleep(500);
  await evaluate(`(() => {
    const i = document.getElementById("rsvpName");
    i.value = "Static Mode Guest"; i.dispatchEvent(new Event("input", { bubbles: true }));
    document.getElementById("rsvpPlus").click();
    document.getElementById("rsvpSubmit").click();
  })()`);
  await sleep(600);
  const staticPost = await evaluate(`${POST_CALL} || null`);
  const staticParams = staticPost ? new URLSearchParams(staticPost.opts.body) : null;
  const staticDone = await evaluate(`!document.getElementById("rsvpDone").hidden`);
  check("static mode: overlay submit works", staticDone && staticParams && staticParams.get("Total People") === "2" && staticParams.get("Name") === "Static Mode Guest", staticPost && staticPost.opts.body);
  await shot("rsvp-overlay-static");

  // ---------- DESKTOP 1280x800 filming ----------
  await send("Emulation.setEmulatedMedia", { features: [] });
  await setViewport(1280, 800, false);
  await send("Page.navigate", { url: PAGE_URL });
  await sleep(5500);
  await scrollToFrac(0.95);
  await shot("finale-desktop-1280x800");
  await evaluate(`document.getElementById("finaleRsvpBtn").click()`);
  await sleep(700);
  const deskSubmit = await evaluate(`(() => {
    const r = document.getElementById("rsvpSubmit").getBoundingClientRect();
    if (r.bottom > innerHeight) document.getElementById("rsvpOverlay").scrollTop = 99999;
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight };
  })()`);
  await sleep(400);
  const deskSubmit2 = await evaluate(`(() => {
    const r = document.getElementById("rsvpSubmit").getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight };
  })()`);
  check("desktop: submit reachable in overlay", deskSubmit2.top >= 0 && deskSubmit2.bottom <= deskSubmit2.vh, JSON.stringify(deskSubmit) + " -> " + JSON.stringify(deskSubmit2));
  await shot("rsvp-overlay-desktop");
} catch (e) {
  console.error("HARNESS ERROR:", e && e.stack || e);
  results.push({ name: "harness completed", ok: false, detail: String(e) });
} finally {
  try { if (ws) ws.close(); } catch (e) { /* ignore */ }
  try { chrome.kill(); } catch (e) { /* ignore */ }
  try { server.kill(); } catch (e) { /* ignore */ }
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length && results.length > 0 ? 0 : 1);
}
