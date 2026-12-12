/* Meridian Frame: floating light ribbons.
   Thin, crisp ribbons of light (many sine strands, additive blend) drawn on a <canvas> laid exactly
   over a photo. No haze, no fog, no tint: only the lines themselves are drawn.

   Opt in with data-ribbon on an element that holds a photo:
   - data-ribbon="voice"  the AI Agents hero: the photo's painted voice waveform (above the headset) is
                          brought to life. The canvas follows the photo's object-fit / object-position,
                          the camera push-in (js/camlive.js) and the scroll parallax (js/depth.js), so the
                          moving strands sit on the painted ones; a cleaned patch of the photo
                          (ai-agents/wave-clean.jpg) fades the still waveform under them. It swells
                          toward the pointer or finger and pulses with the sample calls (AnalyserNode
                          from js/voice3d.js when there is one, a gentle pulse otherwise).
   - data-ribbon="sky"    a hero photo: one subtle ribbon drifting across the sky.
   - data-ribbon (empty)  a card photo or image button: one crisp ribbon that drifts across the photo
                          and brightens / swells on hover.
   The canvas never takes clicks. Only ribbons on screen are drawn (IntersectionObserver), nothing
   runs in a background tab, the pixel ratio is capped and phones draw fewer strands. */
(function () {
  "use strict";
  var doc = document;

  function start() {
    var hosts = [].slice.call(doc.querySelectorAll("[data-ribbon]"));
    if (!hosts.length || !("IntersectionObserver" in window)) return;
    var LOW = (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || Math.min(screen.width, screen.height) < 600;
    var DPR = Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2);
    var TAU = Math.PI * 2;
    var items = [];

    /* ---------- audio level for the voice ribbon ---------- */
    var audios = [].slice.call(doc.querySelectorAll("audio.x-audio"));
    var playing = 0, level = 0, buf = null;
    audios.forEach(function (a) {
      a.addEventListener("playing", function () { playing++; kick(); });
      ["pause", "ended", "emptied", "error"].forEach(function (ev) {
        a.addEventListener(ev, function () { playing = Math.max(0, playing - 1); });
      });
    });
    function readLevel(t) {
      var target = 0;
      if (playing > 0) {
        var an = window.mfVoiceAnalyser, got = 0;
        if (an) {
          if (!buf || buf.length !== an.fftSize) buf = new Uint8Array(an.fftSize);
          an.getByteTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; sum += v * v; }
          got = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
        }
        target = got > 0.02 ? got : 0.35 + 0.22 * Math.sin(t * 8.5) * Math.sin(t * 3.1);
      }
      level += (target - level) * (target > level ? 0.4 : 0.1);
      return level;
    }

    /* ---------- the photo's cover box (object-fit: cover + object-position) ---------- */
    function coverBox(img, W, H) {
      var iw = img.naturalWidth, ih = img.naturalHeight;
      if (!iw || !ih) return { ox: 0, oy: 0, dw: W, dh: H };
      var s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
      var pos = (getComputedStyle(img).objectPosition || "50% 50%").split(" ");
      var px = parseFloat(pos[0]) / 100, py = parseFloat(pos[1] || pos[0]) / 100;
      if (isNaN(px)) px = 0.5;
      if (isNaN(py)) py = 0.5;
      return { ox: (W - dw) * px, oy: (H - dh) * py, dw: dw, dh: dh };
    }

    /* ---------- palettes ---------- */
    var GOLD = [255, 176, 72], AMBER = [255, 132, 52], WHITE = [255, 246, 230], TEAL = [86, 232, 214], PINK = [255, 118, 178], SKY = [140, 200, 255];
    function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a.toFixed(3) + ")"; }
    function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k | 0, a[1] + (b[1] - a[1]) * k | 0, a[2] + (b[2] - a[2]) * k | 0]; }

    /* ---------- set up each host ---------- */
    hosts.forEach(function (host) {
      var mode = host.getAttribute("data-ribbon") || "card";
      var img = host.querySelector(mode === "card" ? "img" : ".hero__img");
      if (!img) return;
      var cv = doc.createElement("canvas");
      cv.className = "mf-ribbon mf-ribbon--" + mode;
      cv.setAttribute("aria-hidden", "true");
      var it = { host: host, img: img, cv: cv, ctx: cv.getContext("2d"), mode: mode, on: false, W: 0, H: 0,
        px: -1, py: -1, hover: 0, hoverT: 0, seed: Math.random() * 10, patch: null };
      if (mode === "card") {
        // overlay just the photo's box inside the card / button
        if (getComputedStyle(host).position === "static") host.style.position = "relative";
        host.appendChild(cv);
      } else {
        // heroes: inside camlive's stage when it exists, so the push-in and parallax carry it
        var parent = img.parentNode;
        parent.insertBefore(cv, img.nextSibling);
        var copyTransform = function () { cv.style.transform = img.style.transform; };
        if ("MutationObserver" in window) new MutationObserver(copyTransform).observe(img, { attributes: true, attributeFilter: ["style"] });
        copyTransform();
      }
      if (mode === "voice") {
        var p = new Image();
        p.onload = function () { it.patch = featherPatch(p); kick(); };
        p.src = host.getAttribute("data-ribbon-patch") || "wave-clean.jpg?v=3";
      }
      var target = mode === "card" ? host : host;
      target.addEventListener("pointermove", function (e) {
        var r = cv.getBoundingClientRect();
        it.px = (e.clientX - r.left) / (r.width || 1);
        it.py = (e.clientY - r.top) / (r.height || 1);
        it.hoverT = 1;
      }, { passive: true });
      target.addEventListener("pointerleave", function () { it.hoverT = 0; }, { passive: true });
      target.addEventListener("touchmove", function (e) {
        var t = e.touches[0], r = cv.getBoundingClientRect();
        if (!t) return;
        it.px = (t.clientX - r.left) / (r.width || 1);
        it.py = (t.clientY - r.top) / (r.height || 1);
        it.hoverT = 1;
      }, { passive: true });
      target.addEventListener("touchend", function () { it.hoverT = 0; }, { passive: true });
      items.push(it);
      if (img.complete) size(it); else img.addEventListener("load", function () { size(it); });
      if ("ResizeObserver" in window) new ResizeObserver(function () { size(it); }).observe(mode === "card" ? img : host);
    });
    if (!items.length) return;
    window.addEventListener("resize", function () { items.forEach(size); });

    // the cleaned photo patch with soft, feathered edges (so it blends into the photo)
    var PATCH = { x0: 760 / 1584, y0: 110 / 672, x1: 1310 / 1584, y1: 350 / 672 };
    function featherPatch(p) {
      var c = doc.createElement("canvas");
      c.width = p.naturalWidth; c.height = p.naturalHeight;
      var g = c.getContext("2d");
      g.drawImage(p, 0, 0);
      g.globalCompositeOperation = "destination-in";
      var w = c.width, h = c.height;
      g.save();
      g.translate(w / 2, h / 2);
      g.scale(1, h / w);
      var grd = g.createRadialGradient(0, 0, w * 0.3, 0, 0, w * 0.5);
      grd.addColorStop(0, "rgba(0,0,0,1)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd;
      g.fillRect(-w / 2, -w / 2, w, w);
      g.restore();
      return c;
    }

    function size(it) {
      var W, H;
      if (it.mode === "card") {
        W = it.img.offsetWidth; H = it.img.offsetHeight;
        var cs = getComputedStyle(it.img);
        it.cv.style.left = it.img.offsetLeft + "px";
        it.cv.style.top = it.img.offsetTop + "px";
        it.cv.style.width = W + "px";
        it.cv.style.height = H + "px";
        it.cv.style.borderRadius = cs.borderRadius;
        // the photo may sit inside a wrapper: measure against the host
        var hr = it.host.getBoundingClientRect(), ir = it.img.getBoundingClientRect();
        it.cv.style.left = (ir.left - hr.left - it.host.clientLeft) + "px";
        it.cv.style.top = (ir.top - hr.top - it.host.clientTop) + "px";
      } else {
        W = it.cv.clientWidth; H = it.cv.clientHeight;
      }
      if (!W || !H) return;
      it.W = W; it.H = H;
      it.cv.width = Math.round(W * DPR);
      it.cv.height = Math.round(H * DPR);
      it.box = coverBox(it.img, W, H);
      kick();
    }

    /* ---------- drawing ---------- */
    function smooth(e0, e1, x) { var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }

    // one ribbon: N strands between x0..x1 (photo fractions), baseline y0..y1, envelope env(u)
    function ribbon(g, it, o) {
      var b = it.box, N = o.n, STEPS = o.steps;
      var X0 = b.ox + o.x0 * b.dw, X1 = b.ox + o.x1 * b.dw;
      var cols = o.cols;
      var grad = g.createLinearGradient(X0, 0, X1, 0);
      cols.forEach(function (c, i) { grad.addColorStop(i / (cols.length - 1), c); });
      var pts = new Float32Array((STEPS + 1) * 2);
      for (var s = 0; s < N; s++) {
        var k = N > 1 ? s / (N - 1) : 0.5;             // 0..1 across the ribbon
        var twist = Math.cos(k * Math.PI);              // -1..1: the ribbon's width
        var ph = o.phase + k * o.spread;
        for (var j = 0; j <= STEPS; j++) {
          var u = j / STEPS, x = X0 + (X1 - X0) * u;
          var env = o.env(u) * (1 + o.swell(u));
          var w = Math.sin(TAU * o.k * u - o.t * o.speed + ph) * (0.62 + 0.38 * twist * Math.cos(o.t * 0.7 + u * 4.2 + o.seed))
                + 0.28 * Math.sin(TAU * o.k * 1.9 * u + o.t * o.speed * 0.6 + ph * 1.7) * twist;
          var y = b.oy + (o.y0 + (o.y1 - o.y0) * u) * b.dh + env * b.dh * w;
          pts[j * 2] = x; pts[j * 2 + 1] = y;
        }
        var a = o.alpha * (0.45 + 0.55 * (1 - Math.abs(twist) * 0.6));
        // soft glow pass, then the crisp core line
        g.strokeStyle = grad;
        g.globalAlpha = a * 0.16;
        g.lineWidth = o.glowW;
        line(g, pts, STEPS);
        g.globalAlpha = a;
        g.lineWidth = o.lineW * (s % 5 === 0 ? 1.5 : 1);
        line(g, pts, STEPS);
      }
      g.globalAlpha = 1;
    }
    function line(g, pts, STEPS) {
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (var j = 1; j <= STEPS; j++) g.lineTo(pts[j * 2], pts[j * 2 + 1]);
      g.stroke();
    }

    // dotted spray of light at the right tip (as in the photo)
    function sparks(g, it, x, y, n, t, lvl) {
      var b = it.box, X = b.ox + x * b.dw, Y = b.oy + y * b.dh;
      for (var i = 0; i < n; i++) {
        var r = ((i * 0.6180339 + t * 0.05 * (1 + (i % 3))) % 1);
        var ang = (i * 2.399) % TAU;
        var dx = (r * 0.07 - 0.03) * b.dw;
        var dy = Math.sin(ang + t * 0.8) * (0.012 + r * 0.05) * b.dh * (1 + lvl);
        var a = (1 - r) * 0.85;
        var c = i % 3 === 0 ? PINK : i % 3 === 1 ? TEAL : WHITE;
        g.fillStyle = rgba(c, a);
        var rad = (0.6 + (i % 4) * 0.35) * (1 - r * 0.5);
        g.beginPath();
        g.arc(X + dx, Y + dy, rad, 0, TAU);
        g.fill();
      }
    }

    function draw(it, t) {
      var g = it.ctx, W = it.W, H = it.H;
      if (!W || !H || !it.box) return;
      it.hover += (it.hoverT - it.hover) * 0.08;
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      g.clearRect(0, 0, W, H);
      g.lineCap = "round";
      g.lineJoin = "round";
      var b = it.box, hv = it.hover, pu = it.px;

      if (it.mode === "voice") {
        var lvl = readLevel(t);
        // fade the painted waveform under the moving one
        if (it.patch) {
          g.globalCompositeOperation = "source-over";
          g.globalAlpha = 0.92;
          g.drawImage(it.patch, b.ox + PATCH.x0 * b.dw, b.oy + PATCH.y0 * b.dh, (PATCH.x1 - PATCH.x0) * b.dw, (PATCH.y1 - PATCH.y0) * b.dh);
          g.globalAlpha = 1;
        }
        g.globalCompositeOperation = "lighter";
        var x0 = 0.505, x1 = 0.80;
        // pointer position along the wave (0..1), only while it is over the wave's span
        var cu = (pu * W - b.ox) / b.dw; cu = (cu - x0) / (x1 - x0);
        var swell = function (u) { return hv * 0.55 * Math.exp(-Math.pow((u - cu) / 0.16, 2)) + lvl * 0.9; };
        var env = function (u) {
          var e = 0.118 * Math.exp(-Math.pow((u - 0.36) / 0.19, 2)) + 0.062 * Math.exp(-Math.pow((u - 0.72) / 0.12, 2)) + 0.016;
          return e * smooth(0, 0.16, u) * (1 - smooth(0.9, 1, u));
        };
        var hueShift = Math.max(0, Math.min(1, hv * Math.exp(-Math.pow((0.5 - cu) / 0.5, 2))));
        var common = { x0: x0, x1: x1, y0: 0.372, y1: 0.338, env: env, swell: swell, t: t, seed: it.seed, steps: LOW ? 90 : 150,
          lineW: LOW ? 0.9 : 1.05, glowW: LOW ? 3 : 4.5 };
        // gold / orange mesh
        ribbon(g, it, Object.assign({}, common, { n: LOW ? 9 : 18, k: 2.35, speed: 1.25 + lvl * 2, phase: 0, spread: 1.4, alpha: 0.5 + lvl * 0.3,
          cols: [rgba(AMBER, 0), rgba(GOLD, 1), rgba(mix(GOLD, PINK, hueShift * 0.6), 1), rgba(WHITE, 1), rgba(mix(TEAL, PINK, 0.35), 0.9), rgba(PINK, 0)] }));
        // teal strands, offset
        ribbon(g, it, Object.assign({}, common, { n: LOW ? 4 : 7, k: 2.1, speed: 1.05 + lvl * 2, phase: 1.9, spread: 0.9, alpha: 0.55 + lvl * 0.3,
          cols: [rgba(TEAL, 0), rgba(TEAL, 0.9), rgba(mix(TEAL, PINK, hueShift), 0.9), rgba(TEAL, 1), rgba(WHITE, 0)] }));
        // pink / violet thin strands toward the right
        ribbon(g, it, Object.assign({}, common, { n: LOW ? 3 : 5, k: 2.7, speed: 1.5 + lvl * 2, phase: 3.4, spread: 0.8, alpha: 0.42 + lvl * 0.3,
          cols: [rgba(PINK, 0), rgba(PINK, 0.4), rgba(PINK, 0.9), rgba(mix(PINK, TEAL, 0.5), 0.9), rgba(TEAL, 0)] }));
        // the bright white core line through the middle, and the beam out to the right tip
        ribbon(g, it, Object.assign({}, common, { n: 2, k: 2.35, speed: 1.25 + lvl * 2, phase: 0.7, spread: 0.2, alpha: 0.85,
          env: function (u) { return env(u) * 0.35; }, lineW: 1.4, glowW: 6,
          cols: [rgba(GOLD, 0.2), rgba(WHITE, 1), rgba(WHITE, 1), rgba(WHITE, 1), rgba(TEAL, 0.6)] }));
        ribbon(g, it, Object.assign({}, common, { n: 1, x0: 0.73, x1: 0.80, y0: 0.346, y1: 0.338, k: 0.6, speed: 1, phase: 0, spread: 0, alpha: 0.9,
          env: function () { return 0.002; }, lineW: 1.4, glowW: 7, cols: [rgba(TEAL, 0.5), rgba(WHITE, 1), rgba(WHITE, 0)] }));
        sparks(g, it, 0.775, 0.34, LOW ? 26 : 60, t, lvl);
      } else if (it.mode === "sky") {
        g.globalCompositeOperation = "lighter";
        var drift = (t * 0.018) % 1;
        var envS = function (u) { return 0.035 * Math.sin(Math.PI * u) * (1 + 0.3 * Math.sin(t * 0.4)); };
        ribbon(g, it, { x0: 0.38 + 0.02 * Math.sin(t * 0.2), x1: 0.99, y0: 0.13, y1: 0.07, env: envS,
          swell: function (u) { return hv * 0.6 * Math.exp(-Math.pow((u - ((pu * W - b.ox) / b.dw - 0.38) / 0.61) / 0.2, 2)); },
          t: t, seed: it.seed + drift, n: LOW ? 4 : 7, steps: LOW ? 70 : 120, k: 1.6, speed: 0.7, phase: 0, spread: 1.1,
          alpha: 0.34 + hv * 0.2, lineW: 1, glowW: 3.5,
          cols: [rgba(GOLD, 0), rgba(GOLD, 0.8), rgba(WHITE, 0.9), rgba(TEAL, 0.8), rgba(SKY, 0)] });
      } else {
        g.globalCompositeOperation = "lighter";
        var envC = function (u) { return (0.05 + hv * 0.03) * Math.sin(Math.PI * u); };
        var yy = 0.56 + 0.04 * Math.sin(t * 0.3 + it.seed);
        ribbon(g, it, { x0: -0.02, x1: 1.02, y0: yy + 0.04, y1: yy - 0.06, env: envC,
          swell: function (u) { return hv * 0.5 * Math.exp(-Math.pow((u - pu) / 0.25, 2)); },
          t: t, seed: it.seed, n: LOW ? 3 : 5, steps: LOW ? 50 : 80, k: 1.3, speed: 0.9 + hv * 0.8, phase: it.seed, spread: 1,
          alpha: 0.3 + hv * 0.35, lineW: 1, glowW: 3.5,
          cols: [rgba(GOLD, 0), rgba(GOLD, 0.9), rgba(WHITE, 0.95), rgba(TEAL, 0.85), rgba(PINK, 0)] });
      }
      g.globalCompositeOperation = "source-over";
    }

    /* ---------- one loop for every ribbon on screen ---------- */
    var running = false, t0 = performance.now();
    function frame(now) {
      if (doc.hidden) { running = false; return; }
      var t = (now - t0) / 1000, any = false;
      for (var i = 0; i < items.length; i++) if (items[i].on) { any = true; draw(items[i], t); }
      if (!any) { running = false; return; }
      requestAnimationFrame(frame);
    }
    function kick() { if (!running) { running = true; requestAnimationFrame(frame); } }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        for (var i = 0; i < items.length; i++) if (items[i].host === e.target) items[i].on = e.isIntersecting;
      });
      kick();
    }, { rootMargin: "60px" });
    items.forEach(function (it) { io.observe(it.host); });
    doc.addEventListener("visibilitychange", kick);
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})();
