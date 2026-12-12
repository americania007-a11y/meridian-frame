/* Meridian Frame: a hero that looks like it is filming.
   - The photo slowly pushes in and breathes focus, and drifts against the mouse, a finger or the
     phone's tilt (parallax).
   - A viewfinder sits over it: thin frame corners, a blinking red REC dot, a running 24 fps
     timecode and a "4K · 24fps" label. A soft light sweep crosses the frame now and then.
   - On the rooftop photo (data-cam="rooftop") the camera itself is lifted onto its own layer and
     pans a little on its tripod, and its red record light blinks.
   - Nothing here takes clicks; the hero's text, buttons, globe or voice orb work as before.
   - prefers-reduced-motion: the viewfinder stays, but still: no movement, no running timecode. */
(function () {
  "use strict";
  var doc = document;
  var hero = doc.querySelector(".hero[data-cam]");
  var img = hero && hero.querySelector(".hero__img");
  if (!img) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  /* ---------- stage: the photo and its layers move together ---------- */
  var stage = doc.createElement("div");
  stage.className = "mf-cam-stage";
  stage.setAttribute("aria-hidden", "false");
  img.parentNode.insertBefore(stage, img);
  stage.appendChild(img);

  var flare = doc.createElement("div");
  flare.className = "mf-cam-flare";
  flare.setAttribute("aria-hidden", "true");

  /* ---------- the rooftop camera on its own layer ---------- */
  var ROOFTOP = {
    // outline of the camera (above the tripod head), as fractions of the photo
    poly: [[0.176, 0.246], [0.214, 0.236], [0.218, 0.216], [0.294, 0.216], [0.300, 0.238], [0.352, 0.262], [0.392, 0.266],
      [0.392, 0.290], [0.362, 0.290], [0.362, 0.388], [0.342, 0.412], [0.212, 0.414], [0.176, 0.362]],
    pivot: [0.259, 0.418],   // tripod head
    tally: [0.2275, 0.3345], // the red record button on the body
    lens: [0.31, 0.33]
  };
  var cam = hero.getAttribute("data-cam") === "rooftop" ? ROOFTOP : null;
  var headWrap = null, head = null, tally = null;
  if (cam) {
    headWrap = doc.createElement("div");
    headWrap.className = "mf-cam-headwrap";
    head = doc.createElement("div");
    head.className = "mf-cam-head";
    tally = doc.createElement("span");
    tally.className = "mf-cam-tally";
    headWrap.appendChild(head);
    headWrap.appendChild(tally);
    stage.appendChild(headWrap);
    // follow the scroll parallax depth.js puts on the photo, so the layer stays glued to it
    var copyTransform = function () { headWrap.style.transform = img.style.transform; };
    if ("MutationObserver" in window) new MutationObserver(copyTransform).observe(img, { attributes: true, attributeFilter: ["style"] });
    copyTransform();
  }
  stage.appendChild(flare);

  function fitCamera() {
    if (!cam) return;
    var W = stage.clientWidth, H = stage.clientHeight;
    var iw = img.naturalWidth, ih = img.naturalHeight;
    if (!W || !H || !iw || !ih) return;
    var s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
    var pos = (getComputedStyle(img).objectPosition || "50% 50%").split(" ");
    var px = parseFloat(pos[0]) / 100, py = parseFloat(pos[1] || pos[0]) / 100;
    if (isNaN(px)) px = 0.5;
    if (isNaN(py)) py = 0.5;
    var ox = (W - dw) * px, oy = (H - dh) * py;
    function X(f) { return ox + f * dw; }
    function Y(f) { return oy + f * dh; }
    head.style.backgroundImage = 'url("' + (img.currentSrc || img.src) + '")';
    head.style.backgroundSize = dw + "px " + dh + "px";
    head.style.backgroundPosition = ox + "px " + oy + "px";
    head.style.clipPath = "polygon(" + cam.poly.map(function (p) { return X(p[0]).toFixed(1) + "px " + Y(p[1]).toFixed(1) + "px"; }).join(",") + ")";
    head.style.transformOrigin = X(cam.pivot[0]).toFixed(1) + "px " + Y(cam.pivot[1]).toFixed(1) + "px";
    tally.style.left = X(cam.tally[0]).toFixed(1) + "px";
    tally.style.top = Y(cam.tally[1]).toFixed(1) + "px";
    tally.style.setProperty("--d", Math.max(5, dw * 0.0075).toFixed(1) + "px");
    flare.style.setProperty("--lx", X(cam.lens[0]).toFixed(1) + "px");
    flare.style.setProperty("--ly", Y(cam.lens[1]).toFixed(1) + "px");
  }
  if (img.complete) fitCamera(); else img.addEventListener("load", fitCamera);
  if ("ResizeObserver" in window) new ResizeObserver(fitCamera).observe(stage);
  else window.addEventListener("resize", fitCamera);
  if (window.matchMedia) {
    var mq = window.matchMedia("(max-width: 899px)");
    if (mq.addEventListener) mq.addEventListener("change", fitCamera);
  }

  /* ---------- viewfinder ---------- */
  var vf = doc.createElement("div");
  vf.className = "mf-vf";
  vf.setAttribute("aria-hidden", "true");
  vf.innerHTML =
    '<span class="mf-vf__c mf-vf__c--tl"></span><span class="mf-vf__c mf-vf__c--tr"></span>' +
    '<span class="mf-vf__c mf-vf__c--bl"></span><span class="mf-vf__c mf-vf__c--br"></span>' +
    '<span class="mf-vf__cross"></span>' +
    '<span class="mf-vf__hud"><span class="mf-vf__rec"><i></i>REC</span>' +
    '<span class="mf-vf__tc">00:00:00:00</span><span class="mf-vf__fmt">4K · 24fps</span></span>';
  hero.insertBefore(vf, stage.nextSibling);
  var tc = vf.querySelector(".mf-vf__tc");
  hero.classList.add("mf-cam-on");
  if (reduce) { hero.classList.add("mf-cam-still"); return; }

  /* ---------- timecode and parallax ---------- */
  var visible = true, running = false, t0 = performance.now(), lastFrame = -1;
  var tx = 0, ty = 0, cx = 0, cy = 0;
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function loop(now) {
    if (!visible || doc.hidden) { running = false; return; }
    var f = Math.floor(((now - t0) / 1000) * 24);
    if (f !== lastFrame) {
      lastFrame = f;
      var s = Math.floor(f / 24);
      tc.textContent = pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60) + ":" + pad(f % 24);
    }
    cx += (tx - cx) * 0.06;
    cy += (ty - cy) * 0.06;
    stage.style.translate = (cx * -14).toFixed(2) + "px " + (cy * -10).toFixed(2) + "px";
    if (head) head.style.translate = (cx * 2.5).toFixed(2) + "px " + (cy * 1).toFixed(2) + "px";
    requestAnimationFrame(loop);
  }
  function go() { if (!running && visible && !doc.hidden) { running = true; requestAnimationFrame(loop); } }
  function aim(clientX, clientY) {
    var r = hero.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, ((clientX - r.left) / (r.width || 1) - 0.5) * 2));
    ty = Math.max(-1, Math.min(1, ((clientY - r.top) / (r.height || 1) - 0.5) * 2));
  }
  hero.addEventListener("pointermove", function (e) { if (e.pointerType !== "touch") aim(e.clientX, e.clientY); }, { passive: true });
  hero.addEventListener("pointerleave", function () { tx = 0; ty = 0; }, { passive: true });
  hero.addEventListener("touchmove", function (e) { var t = e.touches[0]; if (t) aim(t.clientX, t.clientY); }, { passive: true });
  hero.addEventListener("touchend", function () { tx = 0; ty = 0; }, { passive: true });
  if (coarse && "DeviceOrientationEvent" in window && typeof DeviceOrientationEvent.requestPermission !== "function") {
    var base = null;
    window.addEventListener("deviceorientation", function (e) {
      if (e.gamma == null || e.beta == null) return;
      if (!base) base = { g: e.gamma, b: e.beta };
      tx = Math.max(-1, Math.min(1, (e.gamma - base.g) / 20));
      ty = Math.max(-1, Math.min(1, (e.beta - base.b) / 20));
    }, { passive: true });
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; hero.classList.toggle("mf-cam-paused", !visible); go(); }).observe(hero);
  }
  doc.addEventListener("visibilitychange", go);
  go();
})();
