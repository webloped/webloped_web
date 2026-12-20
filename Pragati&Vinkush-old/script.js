/* Pragati & Vinkush — MVP2: one pinned stage, five scrubbed film scenes */
(function () {
  "use strict";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* always start at the very beginning, even on reload / back-forward */
  try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch (e) {}
  window.scrollTo(0, 0);

  /* ---------- marigold torans (generated garland swags) ---------- */
  function buildToran(svg) {
    const spec = svg.getAttribute("data-colors") || "#f39c12,#e67e22,#f7b733 center:#9a5b00";
    const parts = spec.split("center:");
    const cols = parts[0].split(",").map(function (c) { return c.trim(); });
    const center = (parts[1] || "#9a5b00").trim();
    let html = "";
    for (let s = 0; s < 3; s++) {
      const x0 = s * 160;
      html += '<path d="M' + x0 + ',-2 Q' + (x0 + 80) + ',66 ' + (x0 + 160) + ',-2" fill="none" stroke="#6d7c33" stroke-width="2.4" opacity=".75"/>';
      const steps = 9;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x0 + t * 160;
        const y = (1 - t) * (1 - t) * -2 + 2 * (1 - t) * t * 66 + t * t * -2;
        const r = 6.5 + Math.sin(i * 1.7 + s) * 1.6;
        const col = cols[(i + s) % cols.length];
        let petals = "";
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 + i * 0.4;
          petals += '<circle cx="' + (x + Math.cos(a) * r * 0.62).toFixed(1) + '" cy="' + (y + Math.sin(a) * r * 0.62).toFixed(1) + '" r="' + (r * 0.58).toFixed(1) + '" fill="' + col + '"/>';
        }
        html += petals + '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (r * 0.42).toFixed(1) + '" fill="' + center + '"/>';
        if (i % 3 === 1) {
          html += '<ellipse cx="' + (x + 9).toFixed(1) + '" cy="' + (y - 4).toFixed(1) + '" rx="6" ry="3" fill="#7d8f3d" transform="rotate(-32 ' + (x + 9).toFixed(1) + ' ' + (y - 4).toFixed(1) + ')"/>';
        }
      }
      const hx = x0 + 80, hy = 31;
      html += '<line x1="' + hx + '" y1="' + hy + '" x2="' + hx + '" y2="' + (hy + 13) + '" stroke="#6d7c33" stroke-width="2"/>';
      html += '<circle cx="' + hx + '" cy="' + (hy + 19) + '" r="7.5" fill="' + cols[s % cols.length] + '"/>';
      html += '<circle cx="' + hx + '" cy="' + (hy + 19) + '" r="3.4" fill="' + center + '"/>';
    }
    svg.innerHTML = html;
  }
  document.querySelectorAll(".toran").forEach(buildToran);

  /* ---------- countdown to Phoolon Ki Haldi ---------- */
  const target = new Date("2027-02-27T13:00:00+05:30").getTime();
  const cd = {
    d: document.getElementById("cd-d"), h: document.getElementById("cd-h"),
    m: document.getElementById("cd-m"), s: document.getElementById("cd-s")
  };
  function tick() {
    let diff = Math.max(0, target - Date.now());
    const d = Math.floor(diff / 864e5); diff -= d * 864e5;
    const h = Math.floor(diff / 36e5); diff -= h * 36e5;
    const m = Math.floor(diff / 6e4); diff -= m * 6e4;
    const s = Math.floor(diff / 1e3);
    if (cd.d) {
      cd.d.textContent = d; cd.h.textContent = String(h).padStart(2, "0");
      cd.m.textContent = String(m).padStart(2, "0"); cd.s.textContent = String(s).padStart(2, "0");
    }
  }
  tick(); setInterval(tick, 1000);

  /* ---------- film progress (bar + petal colour) ---------- */
  const filmbar = document.getElementById("filmbar");
  let scrollP = 0;
  function onScrollProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    scrollP = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (filmbar) filmbar.style.transform = "scaleX(" + scrollP.toFixed(4) + ")";
  }
  window.addEventListener("scroll", onScrollProgress, { passive: true });
  onScrollProgress();

  /* ---------- "scroll slowly" hint: visible only at the very start ---------- */
  const scrollSlowly = document.getElementById("scrollSlowly");
  function updateScrollSlowly() {
    if (scrollSlowly) scrollSlowly.classList.toggle("gone", window.scrollY > 32);
  }
  window.addEventListener("scroll", updateScrollSlowly, { passive: true });
  updateScrollSlowly();

  /* ---------- falling petals, recoloured per scene ---------- */
  const canvas = document.getElementById("petals");
  const ctx = canvas.getContext("2d");
  const stops = [
    [255, 150, 170], /* hero rose */
    [243, 156, 18],  /* haldi marigold */
    [255, 143, 171], /* sangeet pink */
    [231, 84, 128],  /* wedding rose */
    [255, 209, 102]  /* finale gold */
  ];
  function petalColor(p) {
    const seg = Math.min(stops.length - 2, Math.floor(p * (stops.length - 1)));
    const t = p * (stops.length - 1) - seg;
    const a = stops[seg], b = stops[seg + 1];
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }
  let W = 0, H = 0, petals = [];
  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = W < 480 ? 28 : 40;
    petals = [];
    for (let i = 0; i < count; i++) {
      petals.push({
        x: Math.random() * W, y: Math.random() * H,
        s: 4 + Math.random() * 6,
        vy: 0.35 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        sway: 0.4 + Math.random() * 0.9,
        rot: Math.random() * Math.PI * 2,
        vr: -0.02 + Math.random() * 0.04,
        a: 0.4 + Math.random() * 0.5
      });
    }
  }
  function drawPetal(pt, rgb, t) {
    const x = pt.x + Math.sin(t * 0.001 * pt.sway + pt.phase) * 18;
    ctx.save();
    ctx.translate(x, pt.y); ctx.rotate(pt.rot);
    ctx.fillStyle = "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + pt.a + ")";
    ctx.beginPath();
    ctx.moveTo(0, -pt.s);
    ctx.bezierCurveTo(pt.s * 0.85, -pt.s * 0.4, pt.s * 0.7, pt.s * 0.6, 0, pt.s);
    ctx.bezierCurveTo(-pt.s * 0.7, pt.s * 0.6, -pt.s * 0.85, -pt.s * 0.4, 0, -pt.s);
    ctx.fill();
    ctx.restore();
  }
  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    const rgb = petalColor(scrollP);
    for (const pt of petals) {
      pt.y += pt.vy; pt.rot += pt.vr;
      if (pt.y > H + 20) { pt.y = -20; pt.x = Math.random() * W; }
      drawPetal(pt, rgb, t);
    }
    if (!reduced && !document.hidden) requestAnimationFrame(frame);
  }
  sizeCanvas();
  if (reduced) frame(0); else requestAnimationFrame(frame);
  window.addEventListener("resize", function () { sizeCanvas(); if (reduced) frame(0); });

  /* ---------- mode: pinned film, or calm static stack ---------- */
  const scenes = Array.prototype.slice.call(document.querySelectorAll(".scene"));
  const dots = document.querySelectorAll(".chapters button");
  const hasGsap = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  let filmTl = null, filmST = null;

  function setActiveDot(i) {
    dots.forEach(function (d, j) { d.classList.toggle("active", j === i); });
  }

  if (hasGsap && !reduced) {
    document.body.classList.add("filming");
    gsap.registerPlugin(ScrollTrigger);
    /* mobile URL-bar show/hide changes height only: do not refresh (no jump) */
    ScrollTrigger.config({ ignoreMobileResize: true });

    const STEP = 1.72, SEG = 2.0, N = scenes.length;
    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: "#stagePin",
        start: "top top",
        end: "+=850%",
        scrub: 1,
        pin: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: function (self) {
          setActiveDot(Math.min(N - 1, Math.floor(self.progress * N)));
        }
      }
    });
    filmTl = tl; filmST = tl.scrollTrigger;

    scenes.forEach(function (scene, i) {
      const S = i * STEP;
      const last = i === N - 1;
      tl.addLabel("scene" + i, S + 1.5);

      /* scenery layer: slow camera pan + gentle push-in through the whole scene */
      const bgImg = scene.querySelector(".bgimg img");
      if (bgImg) {
        tl.fromTo(bgImg, { scale: 1.18, xPercent: -2.5 },
          { scale: 1.05, xPercent: 2.5, duration: SEG, ease: "none" }, S);
      }

      /* scene container crossfade into the next scene */
      if (i > 0) {
        tl.fromTo(scene, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.34, ease: "none" }, S + 0.02);
      }
      if (!last) {
        tl.to(scene, { autoAlpha: 0, duration: 0.34, ease: "none" }, S + 1.68);
      }

      /* toran drops in, leaves with the scene (hero toran stays put) */
      const toran = scene.querySelector(".toran");
      if (toran && i > 0) {
        tl.fromTo(toran, { y: -34, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.5, ease: "power2.out" }, S + 0.04);
      }

      /* separate characters: slide in apart, meet, then blend into the couple image */
      const soloHim = scene.querySelector(".solo.him");
      const soloHer = scene.querySelector(".solo.her");
      const coupleImg = scene.querySelector(".couple-img");
      const soloHeart = scene.querySelector(".chars .meet-heart");
      if (soloHim && soloHer && coupleImg) {
        gsap.set(coupleImg, { xPercent: -50, yPercent: -50 });
        const herScale = scene.classList.contains("scene-haldi") ? 1.18 : 1;
        /* cover + sangeet + wedding: shrink back together in the middle, exit inwards.
           haldi only: shrink back apart, exit upwards. */
        const inward = i !== 1;
        const shrinkX = inward ? 14 : 64;
        /* one smooth glide in: enter from opposite sides, keep drifting
           in while shrinking to couple size (no pauses between moves) */
        tl.fromTo(soloHim, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: "power1.out" }, S + 0.05);
        tl.fromTo(soloHer, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: "power1.out" }, S + 0.05);
        tl.fromTo(soloHim, { x: -200, transformOrigin: "50% 100%" },
          { keyframes: [
            { x: -28, duration: 0.5, ease: "power1.out" },
            { x: -shrinkX, duration: 0.85, ease: "power1.out" }
          ] }, S + 0.05);
        tl.fromTo(soloHer, { x: 200, transformOrigin: "50% 100%" },
          { keyframes: [
            { x: 28, duration: 0.5, ease: "power1.out" },
            { x: shrinkX, duration: 0.85, ease: "power1.out" }
          ] }, S + 0.05);
        tl.fromTo(soloHim, { scale: 1.06 },
          { keyframes: [
            { scale: 1, duration: 0.5, ease: "power1.out" },
            { scale: 0.62, duration: 0.85, ease: "power1.out" }
          ] }, S + 0.05);
        tl.fromTo(soloHer, { scale: 1.06 * herScale },
          { keyframes: [
            { scale: herScale, duration: 0.5, ease: "power1.out" },
            { scale: 0.62 * herScale, duration: 0.85, ease: "power1.out" }
          ] }, S + 0.05);
        tl.fromTo(coupleImg, { autoAlpha: 0, scale: 1.06, transformOrigin: "50% 100%" },
          { autoAlpha: 1, scale: 1, duration: 0.5, ease: "power1.out" }, S + 1.05);
        tl.to(soloHim, { autoAlpha: 0, duration: 0.25, ease: "power1.inOut" }, S + 1.18);
        tl.to(soloHer, { autoAlpha: 0, duration: 0.25, ease: "power1.inOut" }, S + 1.18);
        if (!last) {
          if (inward) {
            tl.to(coupleImg, { autoAlpha: 0, scale: 0.8, transformOrigin: "50% 50%", duration: 0.42, ease: "power2.in" }, S + 1.68);
          } else {
            tl.to(coupleImg, { autoAlpha: 0, y: -34, scale: 0.98, duration: 0.4, ease: "power2.in" }, S + 1.68);
          }
        }
      }

      /* characters: enter separately from opposite sides, meet in the middle */
      const him = scene.querySelector(".portal.him");
      const her = scene.querySelector(".portal.her");
      const heart = scene.querySelector(".meet-heart");
      if (him && her) {
        const enterAt = i === 0 ? 0.03 : S + 0.08;
        tl.fromTo(him, { x: -170, autoAlpha: 0 },
          { x: 0, autoAlpha: 1, duration: i === 0 ? 0.4 : 0.62, ease: "power2.out" }, enterAt);
        tl.fromTo(her, { x: 170, autoAlpha: 0 },
          { x: 0, autoAlpha: 1, duration: i === 0 ? 0.4 : 0.62, ease: "power2.out" }, enterAt);
        /* drift together until they meet */
        tl.to(him, { x: 17, duration: 0.5, ease: "power2.inOut" }, S + 0.8);
        tl.to(her, { x: -17, duration: 0.5, ease: "power2.inOut" }, S + 0.8);
        if (heart) {
          tl.fromTo(heart, { scale: 0, autoAlpha: 0, xPercent: -50, yPercent: -50 },
            { scale: 1, autoAlpha: 1, duration: 0.35, ease: "back.out(2.2)" }, S + 1.14);
        }
        if (!last) {
          tl.to(him, { x: -30, y: -46, autoAlpha: 0, duration: 0.42, ease: "power2.in" }, S + 1.6);
          tl.to(her, { x: 30, y: -46, autoAlpha: 0, duration: 0.42, ease: "power2.in" }, S + 1.6);
          if (heart) tl.to(heart, { scale: 0, autoAlpha: 0, duration: 0.28, ease: "power2.in" }, S + 1.6);
        }
      }

      /* portrait inner parallax */
      scene.querySelectorAll(".portal img, .wide-arch img").forEach(function (img) {
        tl.fromTo(img, { xPercent: -3, scale: 1.17 },
          { xPercent: 3, scale: 1.17, duration: SEG, ease: "none" }, S);
      });

      /* text & cards stagger in, then float out as the scene leaves */
      let textEls = Array.prototype.slice.call(scene.querySelectorAll(".t-el"));
      if (i === 0) textEls = textEls.filter(function (el) { return !el.classList.contains("scroll-hint"); });
      if (soloHim && soloHer) {
        const earlyEls = textEls.filter(function (el) { return el.classList.contains("t-early"); });
        const lateEls = textEls.filter(function (el) { return !el.classList.contains("t-early"); });
        if (earlyEls.length) {
          tl.fromTo(earlyEls, { y: 34, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.1, ease: "power3.out" }, S + 0.18);
        }
        if (lateEls.length) {
          tl.fromTo(lateEls, { y: 38, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.4, stagger: 0.07, ease: "power3.out" }, S + 1.15);
        }
        if (!last && textEls.length) {
          tl.to(textEls, { y: -26, autoAlpha: 0, duration: 0.36, stagger: 0.03, ease: "power2.in" }, S + 1.68);
        }
      } else if (textEls.length) {
        tl.fromTo(textEls, { y: 36, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.09, ease: "power3.out" },
          i === 0 ? 0.12 : S + 0.3);
        if (!last) {
          tl.to(textEls, { y: -28, autoAlpha: 0, duration: 0.4, stagger: 0.04, ease: "power2.in" }, S + 1.64);
        }
      }
    });

    window.addEventListener("load", function () {
      ScrollTrigger.refresh(); onScrollProgress();
      /* start from the very beginning: no auto-jump into the film */
      window.scrollTo(0, 0);
      updateScrollSlowly();
    });
  } else {
    document.body.classList.add("static");
    window.addEventListener("load", function () { window.scrollTo(0, 0); updateScrollSlowly(); });
  }

  /* ---------- background music: auto-start on first interaction ---------- */
  const music = document.getElementById("bgMusic");
  const musicBtn = document.getElementById("musicBtn");
  let musicWanted = true;
  function updateMusicUI() {
    if (!musicBtn || !music) return;
    const on = !music.paused && !music.ended;
    musicBtn.classList.toggle("playing", on);
    musicBtn.setAttribute("aria-label", on ? "Pause music" : "Play music");
  }
  let musicSeeked = false;
  let firstPlayDone = false;
  function seekMusicToStart() {
    if (!music || musicSeeked) return;
    if (music.readyState >= 1) {
      try { music.currentTime = 35; } catch (e) {}
      musicSeeked = true;
    }
  }
  function tryPlayMusic() {
    if (!music) return;
    music.volume = 0.55;
    seekMusicToStart();
    const p = music.play();
    if (p && p.then) {
      p.then(function () {
        /* First successful start: jump to the 35s mark, but only once
           that part of the song is buffered. Seeking into unbuffered
           audio resets playback to 0 on some browsers. */
        if (!firstPlayDone) {
          firstPlayDone = true;
          let tries = 0;
          let lastSeek = 0;
          const iv = setInterval(function () {
            tries++;
            if (music.currentTime >= 34.5 || tries > 120) { clearInterval(iv); return; }
            const now = Date.now();
            if (now - lastSeek < 1200) return;
            let bufferedEnd = 0;
            try {
              if (music.buffered && music.buffered.length) {
                bufferedEnd = music.buffered.end(music.buffered.length - 1);
              }
            } catch (e) {}
            if (music.readyState >= 1 && bufferedEnd > 35.5) {
              lastSeek = now;
              try { music.currentTime = 35; } catch (e) {}
            }
          }, 250);
        }
      }).catch(function () { /* browser needs a tap first */ });
    }
  }
  if (music) {
    music.addEventListener("loadedmetadata", seekMusicToStart);
    music.addEventListener("play", updateMusicUI);
    music.addEventListener("pause", updateMusicUI);
    music.addEventListener("ended", updateMusicUI);
    tryPlayMusic();
    setTimeout(updateMusicUI, 500);
    const kick = function () { if (musicWanted && music.paused) tryPlayMusic(); };
    window.addEventListener("pointerdown", kick, { passive: true });
    window.addEventListener("touchend", kick, { passive: true });
    window.addEventListener("wheel", kick, { passive: true });
    window.addEventListener("keydown", kick);
  }
  if (musicBtn) {
    musicBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (!music) return;
      if (music.paused) { musicWanted = true; tryPlayMusic(); }
      else { musicWanted = false; music.pause(); }
      setTimeout(updateMusicUI, 60);
    });
  }

  /* ---------- add all events to calendar (.ics download) ---------- */
  const addAllBtn = document.getElementById("addAllBtn");
  if (addAllBtn) {
    addAllBtn.addEventListener("click", function () {
      const icsEsc = function (s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,"); };
      const ev = function (uid, sum, loc, start, end) {
        return [
          "BEGIN:VEVENT", "UID:" + uid, "DTSTAMP:20261212T000000Z",
          "DTSTART;TZID=Asia/Kolkata:" + start, "DTEND;TZID=Asia/Kolkata:" + end,
          "SUMMARY:" + icsEsc(sum), "LOCATION:" + icsEsc(loc),
          "DESCRIPTION:" + icsEsc(sum + " — Pragati & Vinkush wedding celebrations"),
          "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(sum), "END:VALARM",
          "END:VEVENT"
        ].join("\r\n");
      };
      const body = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pragati Vinkush Wedding//EN", "CALSCALE:GREGORIAN",
        ev("haldi-20270227@pragati-vinkush", "Phoolon Ki Haldi", "MK Hotel, Amritsar", "20270227T130000", "20270227T153000"),
        ev("shagun-20270227@pragati-vinkush", "Shagun Ceremony", "MK Hotel, Amritsar", "20270227T180000", "20270227T193000"),
        ev("sangeet-20270227@pragati-vinkush", "Sangeet & Engagement Ceremony", "MK Hotel, Amritsar", "20270227T200000", "20270227T223000"),
        ev("wedding-20270228@pragati-vinkush", "Wedding Ceremony", "Sarovar Premier, Amritsar (Formerly known as Circuit House)", "20270228T170000", "20270228T200000"),
        "END:VCALENDAR"
      ].join("\r\n");
      const blob = new Blob(["\ufeff" + body], { type: "text/calendar;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "Pragati-Vinkush-Wedding-Events.ics";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
  }

  /* ---------- play / pause the whole film (5s dwell per scene) ---------- */
  const playBtn = document.getElementById("playBtn");
  let playTl = null, playing = false;
  function setPlayUI() {
    if (!playBtn) return;
    playBtn.classList.toggle("playing", playing);
    const label = playBtn.querySelector(".pb-label");
    if (label) label.textContent = playing ? "Pause" : "Play the film";
    playBtn.setAttribute("aria-label", playing ? "Pause film" : "Play film");
  }
  function pauseFilm() {
    if (playTl && playing) { playTl.pause(); playing = false; setPlayUI(); }
  }
  function startFilm() {
    if (!filmTl || !filmST) return;
    const start = filmST.start, end = filmST.end;
    const span = Math.max(1, end - start);
    const targets = scenes.map(function (s, idx) {
      return start + (filmTl.labels["scene" + idx] / filmTl.duration()) * span;
    });
    let idx = Math.min(scenes.length - 1, Math.max(0, Math.floor(((window.scrollY - start) / span) * scenes.length)));
    if (window.scrollY >= end - 10) idx = 0;
    const proxy = { y: window.scrollY };
    /* scroll point where this scene's characters are fully in (just before exits) */
    const fullIn = scenes.map(function (s, i2) {
      return start + ((i2 * 1.72 + 1.58) / filmTl.duration()) * span;
    });
    playTl = gsap.timeline({
      onComplete: function () { playTl = null; playing = false; setPlayUI(); }
    });
    for (let k = idx; k < scenes.length; k++) {
      const dist = Math.abs(targets[k] - proxy.y);
      const dur = dist < 20 ? 0.01 : Math.max(2.8, Math.min(4.5, dist / 420));
      playTl.to(proxy, {
        y: targets[k], duration: dur, ease: "sine.inOut",
        onUpdate: function () { window.scrollTo(0, proxy.y); }
      });
      playTl.to({}, { duration: 5 });
      if (k < scenes.length - 1) {
        /* ease to the fully-in moment, then rest 2s before anything disappears */
        playTl.to(proxy, {
          y: fullIn[k], duration: 0.7, ease: "sine.inOut",
          onUpdate: function () { window.scrollTo(0, proxy.y); }
        });
        playTl.to({}, { duration: 2 });
      }
    }
    playing = true; setPlayUI();
  }
  if (playBtn) {
    playBtn.addEventListener("click", function () {
      if (playTl && playing) pauseFilm();
      else if (playTl) { playTl.resume(); playing = true; setPlayUI(); }
      else startFilm();
    });
  }
  /* leaving desktop size hides the button and pauses playback */
  const pcQuery = window.matchMedia("(min-width: 900px) and (pointer: fine)");
  if (pcQuery.addEventListener) {
    pcQuery.addEventListener("change", function (e) { if (!e.matches) pauseFilm(); });
  }
  /* manual scrolling interrupts playback (pauses, keeps position) */
  window.addEventListener("wheel", pauseFilm, { passive: true });
  window.addEventListener("touchmove", pauseFilm, { passive: true });

  /* ---------- chapter dots navigate the film ---------- */
  dots.forEach(function (btn) {
    btn.addEventListener("click", function () {
      pauseFilm();
      const idx = parseInt(btn.getAttribute("data-target"), 10) || 0;
      if (filmTl && filmST) {
        const frac = filmTl.labels["scene" + idx] / filmTl.duration();
        const y = filmST.start + frac * (filmST.end - filmST.start);
        window.scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" });
      } else if (scenes[idx]) {
        scenes[idx].scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      }
      setActiveDot(idx);
    });
  });

  /* static mode: dots follow the stacked scene in view */
  if (!filmTl) {
    function setDotFromScroll() {
      const mid = window.scrollY + window.innerHeight * 0.45;
      let idx = 0;
      scenes.forEach(function (el, i) { if (mid >= el.offsetTop) idx = i; });
      setActiveDot(idx);
    }
    window.addEventListener("scroll", setDotFromScroll, { passive: true });
    setDotFromScroll();
  }
})();
