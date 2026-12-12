/* Meridian Frame: 3D buttons tilt towards the mouse (css/buttons3d.css holds the look).
   Mouse and pen only; touch keeps the press-down effect from CSS. Off with prefers-reduced-motion. */
(function () {
  "use strict";
  if (!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  var SEL = ".btn, .x-tog, .lang-switch button, .x-lang button, .x-form button[type='submit'], input[type='submit'], .mf-pages a, .photo-card__body > .link, .photo-card__link";
  var cur = null, raf = 0, px = 0, py = 0;
  function apply() {
    raf = 0;
    if (!cur) return;
    var r = cur.getBoundingClientRect();
    var x = (px - r.left) / (r.width || 1) - 0.5, y = (py - r.top) / (r.height || 1) - 0.5;
    cur.style.setProperty("--by", (x * 16).toFixed(2) + "deg");
    cur.style.setProperty("--bx", (-y * 22).toFixed(2) + "deg");
  }
  function reset(el) { el.style.removeProperty("--bx"); el.style.removeProperty("--by"); }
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
