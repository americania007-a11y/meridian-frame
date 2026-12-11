/* Meridian Frame: depth on scroll and 3D tilt on cards.
   - Cards (work, reels, website samples, services, steps) rise into place with a little depth
     as they scroll into view.
   - With a mouse, cards tilt towards the pointer in 3D. Touch screens keep flat cards.
   - The hero photo drifts slower than the page (parallax).
   Nothing here runs with prefers-reduced-motion, and nothing is hidden if the script fails:
   cards only start hidden once this script has run and IntersectionObserver is there to show them. */
(function () {
  "use strict";
  var doc = document, root = doc.documentElement;
  if (!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var SELECTOR = ".photo-card, .x-reel, .x-feature, .x-shot, .x-call, .cards > div, .step";

  function start() {
    var items = [].slice.call(doc.querySelectorAll(SELECTOR));

    /* ---------- rise into place ---------- */
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
      var fold = window.innerHeight;
      items.forEach(function (el) {
        if (el.getBoundingClientRect().top < fold) return; // already on screen: leave it be
        var sibs = el.parentNode ? [].indexOf.call(el.parentNode.children, el) : 0;
        el.style.setProperty("--mf-delay", Math.min(sibs, 5) * 70 + "ms");
        el.classList.add("mf-reveal");
        io.observe(el);
      });
      // safety net: anything still hidden after a while is shown
      setTimeout(function () {
        items.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("is-in"); });
      }, 2500);
    }

    /* ---------- 3D tilt (fine pointers only) ---------- */
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      items.forEach(function (el) {
        var hasVideo = !!el.querySelector("video, audio");
        var max = hasVideo ? 3 : 6; // gentler on cards with video controls
        var raf = 0, px = 0, py = 0;
        el.classList.add("mf-tilt");
        function apply() {
          raf = 0;
          var r = el.getBoundingClientRect();
          var x = (px - r.left) / (r.width || 1) - 0.5;
          var y = (py - r.top) / (r.height || 1) - 0.5;
          el.style.setProperty("--ry", (x * max * 2).toFixed(2) + "deg");
          el.style.setProperty("--rx", (-y * max * 2).toFixed(2) + "deg");
          el.style.setProperty("--gx", ((x + 0.5) * 100).toFixed(1) + "%");
          el.style.setProperty("--gy", ((y + 0.5) * 100).toFixed(1) + "%");
        }
        el.addEventListener("pointerenter", function () { el.classList.add("is-tilting"); });
        el.addEventListener("pointermove", function (e) {
          if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
          px = e.clientX; py = e.clientY;
          if (!raf) raf = requestAnimationFrame(apply);
        });
        el.addEventListener("pointerleave", function () {
          el.classList.remove("is-tilting");
          el.style.setProperty("--rx", "0deg");
          el.style.setProperty("--ry", "0deg");
        });
      });
    }

    /* ---------- hero photo parallax ---------- */
    var hero = doc.querySelector(".hero"), img = hero && hero.querySelector(".hero__img");
    if (img) {
      var ticking = false;
      var move = function () {
        ticking = false;
        var r = hero.getBoundingClientRect();
        if (r.bottom < 0) return;
        var p = Math.max(0, -r.top);
        img.style.transform = "translate3d(0," + (p * 0.25).toFixed(1) + "px,0) scale(1.06)";
      };
      window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; requestAnimationFrame(move); }
      }, { passive: true });
      move();
    }
    root.classList.add("mf-depth");
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})();
