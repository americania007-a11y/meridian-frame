/* Meridian Frame: 3D hero.
   A gold meridian globe (the "meridian") with a ring of film frames (the "frame") orbiting it.
   The film frames show stills from the work further down the page.
   - Drag with a mouse, pen or finger to turn it a full 360°; it keeps turning with inertia,
     then eases back into a slow auto-spin. Arrow keys turn it when it has focus; double-click resets.
   - Lives in its own box inside the hero (#mf3d), never over the text or the buttons.
   - Without WebGL, or if Three.js cannot load, nothing changes: the hero keeps its photo.
   - With prefers-reduced-motion it stays still and only moves when the visitor drags it. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const stage = document.getElementById("mf3d");
const hero = stage ? stage.closest(".hero") : null;
const root = document.documentElement;

// Stills from the "Reels" and "Website samples" sections, cut down to small thumbnails.
// Pages in a subfolder (e.g. /arabic/) set data-asset-base="../" so the same files resolve.
const ASSET_BASE = document.documentElement.getAttribute("data-asset-base") || "";
const FRAMES = [
  "assets/3d/avani-residences.jpg",
  "assets/3d/kaapi-cold-kn-thumb.jpg",
  "assets/3d/sample-al-ansab-oasis.jpg",
  "assets/3d/zipp-e1-hi.jpg",
  "assets/3d/poster-home.jpg",
  "assets/3d/sample-taj-restaurant.jpg",
].map((p) => ASSET_BASE + p);

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) {
    return false;
  }
}

function off() {
  root.classList.remove("mf3d-on");
  if (stage) stage.classList.remove("is-ready");
}

if (stage && hero && hasWebGL()) {
  try {
    start();
  } catch (e) {
    console.warn("3D hero disabled:", e);
    off();
  }
}

function start() {
  const reduceMotion = window.matchMedia("(max-width: 0px)").matches;
  const small = window.matchMedia("(max-width: 899px)").matches;
  const GOLD = 0xd4af37;
  const clock = new THREE.Clock();
  let running = false, visible = true; // loop state, set before anything can call kick()

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const el = renderer.domElement;
  el.setAttribute("tabindex", "0");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", "A gold globe with film frames from our work orbiting it. Drag, or use the arrow keys, to turn it.");
  stage.insertBefore(el, stage.firstChild);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 9.5);

  const key = new THREE.DirectionalLight(0xfff0d0, 2.0);
  key.position.set(3, 4, 5);
  const rim = new THREE.PointLight(0xdcae52, 28, 20);
  rim.position.set(-4, -1, 3);
  scene.add(key, rim, new THREE.AmbientLight(0xffe6b0, 0.3));

  /* ---------- materials ---------- */
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.24 });
  const fineGold = new THREE.MeshStandardMaterial({ color: 0xe9c766, metalness: 1, roughness: 0.3, transparent: true, opacity: 0.85 });
  const darkGold = new THREE.MeshStandardMaterial({ color: 0x8a6520, metalness: 1, roughness: 0.38 });
  const core = new THREE.MeshPhysicalMaterial({
    color: 0x101a36, metalness: 0.25, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2,
    transparent: true, opacity: 0.9,
  });

  /* ---------- the globe ---------- */
  const R = 1.55;
  const globe = new THREE.Group();
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 48, 32), core));

  // meridians: 12 great circles through the poles
  const meridianGeo = new THREE.TorusGeometry(R, 0.009, 6, 128);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(meridianGeo, fineGold);
    m.rotation.y = (i / 12) * Math.PI;
    globe.add(m);
  }
  // parallels, with a heavier equator
  for (const lat of [-60, -30, 0, 30, 60]) {
    const a = THREE.MathUtils.degToRad(lat);
    const p = new THREE.Mesh(new THREE.TorusGeometry(R * Math.cos(a), lat === 0 ? 0.02 : 0.008, 6, 128), lat === 0 ? gold : fineGold);
    p.rotation.x = Math.PI / 2;
    p.position.y = R * Math.sin(a);
    globe.add(p);
  }
  // poles
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), gold);
    cap.position.y = s * R;
    globe.add(cap);
  }

  // a marker on Bengaluru (12.97° N, 77.59° E), where the studio is
  function onSphere(latDeg, lonDeg, r) {
    const lat = THREE.MathUtils.degToRad(latDeg), lon = THREE.MathUtils.degToRad(lonDeg);
    return new THREE.Vector3(r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(lon));
  }
  const homePos = onSphere(12.97, 77.59, R * 1.005);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c2 }));
  pin.position.copy(homePos);
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.1, 40),
    new THREE.MeshBasicMaterial({ color: 0xf3d585, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
  );
  pulse.position.copy(homePos);
  pulse.lookAt(homePos.clone().multiplyScalar(2));
  globe.add(pin, pulse);

  // the meridian ring: a heavier gold ring on the Earth's tilt, with a hub at each pole
  const tilt = new THREE.Group();
  tilt.rotation.z = THREE.MathUtils.degToRad(23.4);
  const meridianRing = new THREE.Mesh(new THREE.TorusGeometry(R + 0.22, 0.04, 12, 160), gold);
  tilt.add(meridianRing);
  for (const s of [-1, 1]) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 20), darkGold);
    hub.position.y = s * (R + 0.12);
    tilt.add(hub);
  }
  // degree ticks on the ring
  const tickGeo = new THREE.BoxGeometry(0.018, 0.1, 0.018);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const t = new THREE.Mesh(tickGeo, darkGold);
    t.position.set(Math.cos(a) * (R + 0.3), Math.sin(a) * (R + 0.3), 0);
    t.rotation.z = a - Math.PI / 2;
    t.scale.y = i % 9 === 0 ? 2 : 1;
    tilt.add(t);
  }

  /* ---------- film frames in orbit ---------- */
  const FW = 1.25, FH = FW * (320 / 512);
  const orbit = new THREE.Group();
  orbit.rotation.x = THREE.MathUtils.degToRad(-14);
  orbit.rotation.z = THREE.MathUtils.degToRad(8);
  const spinner = new THREE.Group();
  orbit.add(spinner);
  const ORBIT_R = 2.75;
  const frameBack = new THREE.MeshStandardMaterial({ color: 0x15120c, metalness: 0.6, roughness: 0.4 });
  const frameGeo = new THREE.PlaneGeometry(FW, FH);
  const edgeGeo = new THREE.BoxGeometry(FW + 0.06, FH + 0.06, 0.03);
  const frames = [];

  function filmTexture(img) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 320;
    const g = c.getContext("2d");
    g.fillStyle = "#0b0b0d";
    g.fillRect(0, 0, 512, 320);
    // the picture
    if (img) g.drawImage(img, 32, 44, 448, 232);
    else {
      const grd = g.createLinearGradient(0, 44, 0, 276);
      grd.addColorStop(0, "#1b2546"); grd.addColorStop(1, "#0d1226");
      g.fillStyle = grd; g.fillRect(32, 44, 448, 232);
    }
    // sprocket holes along the top and bottom edges
    g.fillStyle = "#f3e3b0";
    for (let x = 14; x < 512; x += 30) {
      g.fillRect(x, 12, 16, 18);
      g.fillRect(x, 290, 16, 18);
    }
    // gold hairline around the picture
    g.strokeStyle = "#d4af37";
    g.lineWidth = 4;
    g.strokeRect(30, 42, 452, 236);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  FRAMES.forEach((src, i) => {
    const a = (i / FRAMES.length) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R);
    holder.lookAt(holder.position.clone().multiplyScalar(2)); // face outward
    const mat = new THREE.MeshBasicMaterial({ map: filmTexture(null), toneMapped: false });
    const face = new THREE.Mesh(frameGeo, mat);
    face.position.z = 0.017;
    const edge = new THREE.Mesh(edgeGeo, [darkGold, darkGold, darkGold, darkGold, gold, frameBack]);
    holder.add(edge, face);
    holder.userData.phase = i * 1.1;
    spinner.add(holder);
    frames.push(holder);

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      mat.map.dispose();
      mat.map = filmTexture(img);
      mat.needsUpdate = true;
      kick();
    };
    img.src = src;
  });

  /* ---------- gold dust ---------- */
  const N = small ? 70 : 140;
  const dust = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 2.2 + Math.random() * 2.6, t = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 4.2;
    dust[i * 3] = Math.cos(t) * r; dust[i * 3 + 1] = y; dust[i * 3 + 2] = Math.sin(t) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const sparks = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xf3d585, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false }));

  /* ---------- assembly ---------- */
  const pivot = new THREE.Group();   // what the visitor turns
  pivot.add(globe, tilt, orbit);
  const lift = new THREE.Group();    // scroll depth + idle float
  lift.add(pivot);
  scene.add(lift, sparks);

  /* ---------- rotation state: a quaternion, so it turns freely in every direction ---------- */
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const home = new THREE.Quaternion();
  const tmp = new THREE.Quaternion();
  function rotateBy(dx, dy) {
    q.premultiply(tmp.setFromAxisAngle(AY, dx));
    q.premultiply(tmp.setFromAxisAngle(AX, dy));
  }
  rotateBy(-1.35, 0.22); // open on India (77.6° E), tipped slightly towards the viewer
  home.copy(q);
  let vel = { x: 0, y: 0 };
  let dragging = false, lastMove = 0, resetting = false;
  const IDLE_MS = 2200, SPIN = 0.0032;

  /* ---------- pointer drag (mouse, pen, touch) ---------- */
  // touch-action: pan-y in the CSS keeps vertical page scrolling on phones; sideways swipes turn the globe.
  let last = null;
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button > 0) return;
    dragging = true; resetting = false;
    last = { x: e.clientX, y: e.clientY, t: performance.now() };
    vel = { x: 0, y: 0 };
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* capture unsupported */ }
    stage.classList.add("is-drag");
    kick();
  });
  el.addEventListener("pointermove", (e) => {
    if (!dragging || !last) return;
    const k = 0.0085;
    const dx = (e.clientX - last.x) * k, dy = (e.clientY - last.y) * k;
    rotateBy(dx, dy);
    vel = { x: dx, y: dy };
    last = { x: e.clientX, y: e.clientY, t: performance.now() };
    lastMove = last.t;
    kick();
  });
  function release(e) {
    if (!dragging) return;
    dragging = false;
    // a pause before letting go means no fling
    if (performance.now() - (last ? last.t : 0) > 80) vel = { x: 0, y: 0 };
    last = null;
    lastMove = performance.now();
    stage.classList.remove("is-drag");
    try { el.releasePointerCapture(e.pointerId); } catch (err) { /* not captured */ }
    kick();
  }
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("lostpointercapture", release);
  el.addEventListener("dblclick", () => { resetting = true; vel = { x: 0, y: 0 }; kick(); });
  el.addEventListener("keydown", (e) => {
    const step = 0.18;
    const map = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key === "Home") { resetting = true; kick(); e.preventDefault(); return; }
    const m = map[e.key];
    if (!m) return;
    e.preventDefault();
    resetting = false;
    vel = { x: m[0] * 0.35, y: m[1] * 0.35 };
    lastMove = performance.now();
    kick();
  });

  /* ---------- scroll depth ---------- */
  let scrollP = 0;
  function onScroll() {
    const r = hero.getBoundingClientRect();
    scrollP = Math.min(1, Math.max(0, -r.top / (r.height || 1)));
    if (reduceMotion) return;
    kick();
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- sizing: keep the whole globe and its orbit in view ---------- */
  function placeStage() {
    // Wide screens: the globe (same size as before) is centred between the camera in the hero photo
    // and the "Next step" consultation box.
    const callout = hero.querySelector(".callout");
    if (callout && getComputedStyle(callout).position === "absolute") {
      const hr = hero.getBoundingClientRect(), co = callout.getBoundingClientRect();
      const W = hr.width, H = hr.height;
      const size = Math.min(W * 0.42, 480);           // the original width
      const h = Math.min(Math.max(H - 96, 320), 480);  // about the original height
      // where the camera falls in the photo: about 27% across, object-fit cover at 40% 60%
      let camX = W * 0.27;
      const img = hero.querySelector(".hero__img");
      if (img && img.naturalWidth) {
        const sc = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const iw = img.naturalWidth * sc;
        camX = (W - iw) * 0.40 + iw * 0.27;
      }
      const rtl = co.left < hr.left + W / 2;           // Arabic page: the box is on the left
      const boxEdge = (rtl ? co.right : co.left) - hr.left;
      let left = (camX + boxEdge) / 2 - size / 2;
      left = Math.max(0, left);
      stage.style.setProperty("--mf3d-size", size + "px");
      stage.style.setProperty("--mf3d-h", h + "px");
      stage.style.setProperty("--mf3d-left", left + "px");
      stage.style.setProperty("--mf3d-top", "0px");
      // lift the globe so its centre is level with the "Book a free consultation" button
      const btn = callout.querySelector(".btn");
      const btnY = btn ? btn.getBoundingClientRect().top + btn.offsetHeight / 2 - hr.top : h * 0.3;
      stage.dataset.lift = String(Math.max(0, h / 2 - btnY));
    } else {
      ["--mf3d-top", "--mf3d-left", "--mf3d-size", "--mf3d-h"].forEach((k) => stage.style.removeProperty(k));
      delete stage.dataset.lift;
    }
  }
  function resize() {
    placeStage();
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = ORBIT_R + FW * 0.55; // the orbit's radius plus half a frame
    const fov = THREE.MathUtils.degToRad(camera.fov / 2);
    const zW = half / (Math.tan(fov) * camera.aspect);
    const zH = (half * 0.82) / Math.tan(fov);
    camera.position.z = Math.max(zW, zH) + 0.6;
    // wide screens: lift the globe towards the top of its box, level with the camera in the photo
    if (stage.dataset.lift) camera.setViewOffset(w, h, 0, Number(stage.dataset.lift), w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    kick();
  }
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    ro.observe(hero);
  } else {
    window.addEventListener("resize", resize);
  }

  /* ---------- visibility ---------- */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) kick(); }, { rootMargin: "80px" }).observe(stage);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

  el.addEventListener("webglcontextlost", (e) => { e.preventDefault(); off(); }, false);

  /* ---------- loop ---------- */
  function moving() {
    return dragging || resetting || Math.abs(vel.x) > 1e-4 || Math.abs(vel.y) > 1e-4;
  }
  function frame() {
    if (!visible || document.hidden) { running = false; return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const f = dt * 60; // frame-rate independent factors

    if (!dragging) {
      if (Math.abs(vel.x) > 1e-4 || Math.abs(vel.y) > 1e-4) {
        rotateBy(vel.x * f, vel.y * f);
        const decay = Math.pow(0.93, f);
        vel.x *= decay; vel.y *= decay;
      }
      if (resetting) {
        q.slerp(home, 1 - Math.pow(0.9, f));
        if (q.angleTo(home) < 0.002) { q.copy(home); resetting = false; }
      } else if (!reduceMotion && performance.now() - lastMove > IDLE_MS) {
        // auto-spin about the vertical axis
        q.premultiply(tmp.setFromAxisAngle(AY, SPIN * f));
      }
    }
    pivot.quaternion.copy(q);

    if (!reduceMotion) {
      spinner.rotation.y += 0.0042 * f;                       // the frames orbit
      frames.forEach((fr) => { fr.position.y = Math.sin(t * 0.9 + fr.userData.phase) * 0.12; });
      tilt.rotation.y = t * 0.12;                              // the meridian ring drifts
      const s = 1 + ((t * 0.7) % 1) * 1.6;                     // the Bengaluru pulse
      pulse.scale.set(s, s, s);
      pulse.material.opacity = 0.85 * (1 - ((t * 0.7) % 1));
      sparks.rotation.y = t * 0.03;
      lift.position.y = Math.sin(t * 0.8) * 0.06 - scrollP * 0.9;
      lift.rotation.x = scrollP * 0.5;
      lift.scale.setScalar(1 - scrollP * 0.12);
    }
    renderer.render(scene, camera);

    // Reduced motion: draw only while the visitor is turning it.
    if (reduceMotion && !moving()) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function kick() {
    if (running) return;
    running = true;
    clock.getDelta();
    requestAnimationFrame(frame);
  }

  root.classList.add("mf3d-on");
  resize();
  if (reduceMotion) { pulse.visible = false; }
  kick();
  requestAnimationFrame(() => stage.classList.add("is-ready"));
}
