/* Meridian Frame: glass buttons tilt towards the mouse and their gold highlight follows the cursor
   (css/buttons3d.css holds the look). On touch, a tap adds .mfb-touch for a moment so the gold glow
   shows under the finger. Tilt is off with the reduced-motion query. */
(function () {
  "use strict";
  if (!window.matchMedia) return;
  var SEL = ".btn, .x-tog, .lang-switch button, .x-lang button, .x-form button[type='submit'], input[type='submit'], .theme-btn, .mf-pages a, .photo-card__body > .link, .photo-card__link";
  var noTilt = window.matchMedia("(max-width: 0px)").matches;
  /* the gold shifts with the pointer: champagne -> amber -> rose-gold -> bright gold, left to right */
  var STOPS = [[243, 220, 166], [242, 169, 59], [234, 162, 140], [255, 210, 74]];
  function tone(fx, fy) {
    var t = Math.min(1, Math.max(0, fx * 0.8 + fy * 0.2)) * (STOPS.length - 1);
    var i = Math.min(STOPS.length - 2, Math.floor(t)), f = t - i, a = STOPS[i], b = STOPS[i + 1];
    return "rgb(" + [0, 1, 2].map(function (k) { return Math.round(a[k] + (b[k] - a[k]) * f); }).join(" ") + ")";
  }

  /* touch: glow while the finger is down, and a beat after */
  document.addEventListener("touchstart", function (e) {
    var el = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (!el || el.disabled) return;
    var t = e.touches && e.touches[0];
    if (t) {
      var r = el.getBoundingClientRect();
      el.style.setProperty("--mx", (((t.clientX - r.left) / (r.width || 1)) * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (((t.clientY - r.top) / (r.height || 1)) * 100).toFixed(1) + "%");
      el.style.setProperty("--mfb-tone", tone((t.clientX - r.left) / (r.width || 1), (t.clientY - r.top) / (r.height || 1)));
    }
    el.classList.add("mfb-touch");
    var off = function () {
      setTimeout(function () { el.classList.remove("mfb-touch"); ["--mx", "--my", "--mfb-tone"].forEach(function (k) { el.style.removeProperty(k); }); }, 350);
      document.removeEventListener("touchend", off);
      document.removeEventListener("touchcancel", off);
    };
    document.addEventListener("touchend", off, { passive: true });
    document.addEventListener("touchcancel", off, { passive: true });
  }, { passive: true });

  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  var cur = null, raf = 0, px = 0, py = 0;
  function apply() {
    raf = 0;
    if (!cur) return;
    var r = cur.getBoundingClientRect();
    var fx = (px - r.left) / (r.width || 1), fy = (py - r.top) / (r.height || 1);
    cur.style.setProperty("--mx", (fx * 100).toFixed(1) + "%");
    cur.style.setProperty("--my", (fy * 100).toFixed(1) + "%");
    cur.style.setProperty("--mfb-tone", tone(fx, fy));
    if (noTilt) return;
    cur.style.setProperty("--by", ((fx - 0.5) * 16).toFixed(2) + "deg");
    cur.style.setProperty("--bx", (-(fy - 0.5) * 22).toFixed(2) + "deg");
  }
  function reset(el) { ["--bx", "--by", "--mx", "--my", "--mfb-tone"].forEach(function (k) { el.style.removeProperty(k); }); }
  document.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;
    var el = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (el && el.disabled) el = null;
    if (el !== cur) { if (cur) reset(cur); cur = el; }
    if (!cur) return;
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(apply);
  }, { passive: true });
  document.addEventListener("pointerleave", function () { if (cur) reset(cur); cur = null; });
})();
