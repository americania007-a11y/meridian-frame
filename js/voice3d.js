/* Meridian Voice AI: 3D hero.
   A shaded 3D Earth (blue oceans, green and brown continents, tilted on its axis and turning) inside
   a wireframe sphere with latitude/longitude lines, pale blue orbit rings, sound-wave rings, a circular
   equalizer and a soft blue atmosphere rim, with one cratered Moon orbiting it on a tilted ellipse.
   Textures are self-hosted in /assets (earth-3d.jpg, earth-bump.jpg, earth-rough.jpg, moon-3d.jpg).
   It sits at the top-left of the hero (css/voice3d.css), clear of the headline and buttons.
   - Drag with a mouse, pen or finger to turn it a full 360°; it keeps turning with inertia, then
     eases back into a slow auto-spin. Arrow keys turn it when it has focus; double-click resets.
   - When a sample call plays, the orb pulses to the audio (Web Audio AnalyserNode on the page's own
     <audio> elements). If the audio can't be analysed, it falls back to a simple pulse while playing.
   - Lives in its own box inside the hero (#mf3d), never over the text or the buttons.
   - Without WebGL, or if Three.js cannot load, nothing changes: the hero keeps its photo.
   - With prefers-reduced-motion nothing moves by itself; it turns only when the visitor drags it. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const stage = document.getElementById("mf3d");
const hero = stage ? stage.closest(".hero") : null;
const root = document.documentElement;

const ARIA = {
  en: "A turning 3D Earth with sound-wave rings and the Moon orbiting it. Drag, or use the arrow keys, to turn it.",
};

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
  const ASSETS = new URL("../assets/", import.meta.url).href;
  const clock = new THREE.Clock();
  let running = false, visible = true;

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const el = renderer.domElement;
  el.setAttribute("tabindex", "0");
  el.setAttribute("role", "img");
  stage.insertBefore(el, stage.firstChild);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  // a sun from the upper left: lit day side, a soft terminator, a dark night side
  const key = new THREE.DirectionalLight(0xfff6ea, 3.2);
  key.position.set(-6, 2.5, 3);
  const rim = new THREE.PointLight(0x6fb6ff, 4, 20);
  rim.position.set(4, -1, -2);
  scene.add(key, rim, new THREE.AmbientLight(0x9fbfff, 0.12));

  /* ---------- materials ---------- */
  const texLoader = new THREE.TextureLoader();
  function tex(name, color) {
    const t = texLoader.load(ASSETS + name, () => kick());
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  const gold = new THREE.MeshStandardMaterial({ color: 0x9fdcea, metalness: 0.9, roughness: 0.3 }); // the orbit rings, pale teal
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: tex("earth-3d.jpg", true), bumpMap: tex("earth-bump.jpg"), bumpScale: 0.025,
    roughnessMap: tex("earth-rough.jpg"), roughness: 1, metalness: 0, envMapIntensity: 0.15,
    emissive: 0x2a6cff, emissiveIntensity: 0,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x9cd2ff, transparent: true, opacity: 0.22, depthWrite: false });
  const waveMat = new THREE.LineBasicMaterial({ color: 0xa8e4ff, transparent: true, opacity: 0.75, depthWrite: false });

  function glowTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    // a soft blue halo with a clear centre, so the Earth itself is never washed out
    grd.addColorStop(0, "rgba(120,180,255,0)");
    grd.addColorStop(0.3, "rgba(120,180,255,0)");
    grd.addColorStop(0.36, "rgba(110,175,255,0.5)");
    grd.addColorStop(0.55, "rgba(80,150,255,0.14)");
    grd.addColorStop(1, "rgba(60,120,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ---------- the Earth (what the visitor turns) ---------- */
  const R = 1;
  const pivot = new THREE.Group();
  const EARTH_R = R * 0.9;
  const earthBall = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 64), coreMat);
  const spin = new THREE.Group(); // turns the continents about the Earth's own axis
  spin.add(earthBall);
  const core = new THREE.Group(); // tilted 23.4° on its axis
  core.rotation.z = THREE.MathUtils.degToRad(-23.4);
  core.add(spin);
  const SPIN0 = -1.4; // open on Asia and Africa
  spin.rotation.y = SPIN0;
  // atmosphere: a thin blue rim, brightest at the edge
  const atmoMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uLevel: { value: 0 } },
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float uLevel; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(clamp(0.68 - dot(vN, vV), 0.0, 1.0), 4.0) * (0.9 + uLevel); gl_FragColor = vec4(vec3(0.35, 0.65, 1.0) * f, f); }",
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.1, 64, 48), atmoMat);
  core.add(atmo);
  const wire = new THREE.Group();
  wire.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(R * 1.06, 2)), wireMat));
  // latitude / longitude lines just above the surface, turning with the continents
  const gridMat = new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.22, depthWrite: true });
  const gridR = EARTH_R * 1.006, grid = new THREE.Group();
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [], y = Math.sin(THREE.MathUtils.degToRad(lat)) * gridR, r = Math.cos(THREE.MathUtils.degToRad(lat)) * gridR;
    for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
    grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }
  for (let lon = 0; lon < 180; lon += 30) {
    const pts = [], a0 = THREE.MathUtils.degToRad(lon);
    for (let i = 0; i <= 96; i++) { const b = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(b) * Math.cos(a0) * gridR, Math.sin(b) * gridR, Math.cos(b) * Math.sin(a0) * gridR)); }
    grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }
  spin.add(grid);
  pivot.add(core, wire);

  // three fine pale rings at different tilts
  const cage = new THREE.Group();
  [[Math.PI / 2, 0], [Math.PI / 2, Math.PI / 3], [Math.PI / 2, -Math.PI / 3]].forEach(([rx, ry], i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.22, i === 0 ? 0.022 : 0.012, 8, 160), gold);
    ring.rotation.set(rx, ry, 0);
    if (i > 0) ring.rotation.order = "YXZ";
    cage.add(ring);
  });
  pivot.add(cage);

  // sound-wave rings: closed lines whose radius ripples with the voice
  const SEG = 160;
  const waves = [
    { r: 1.55, k: 6, tilt: [0.25, 0, 0.1], amp: 0.05, speed: 1.4 },
    { r: 1.78, k: 9, tilt: [-0.35, 0, -0.2], amp: 0.04, speed: -1.1 },
  ].map((w) => {
    const pos = new Float32Array(SEG * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const line = new THREE.LineLoop(geo, waveMat);
    line.rotation.set(w.tilt[0], w.tilt[1], w.tilt[2]);
    pivot.add(line);
    return Object.assign(w, { pos, geo });
  });
  function shapeWaves(t, level) {
    waves.forEach((w) => {
      const a = w.amp * (0.4 + level * 4);
      for (let i = 0; i < SEG; i++) {
        const th = (i / SEG) * Math.PI * 2;
        const r = w.r + Math.sin(th * w.k + t * w.speed * (1 + level * 3)) * a + Math.sin(th * (w.k + 5) - t * 2.3) * a * 0.4;
        w.pos[i * 3] = Math.cos(th) * r;
        w.pos[i * 3 + 1] = 0;
        w.pos[i * 3 + 2] = Math.sin(th) * r;
      }
      w.geo.attributes.position.needsUpdate = true;
    });
  }

  /* ---------- the Moon, on a slightly tilted elliptical orbit ---------- */
  const moonOrbit = new THREE.Group();
  moonOrbit.rotation.set(THREE.MathUtils.degToRad(14), 0, THREE.MathUtils.degToRad(-8));
  pivot.add(moonOrbit);
  const MOON_R = 0.24, MOON_A = 1.95, MOON_B = 1.62;
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_R, 48, 32),
    // glowing white Moon: pale silver surface that lights itself, craters kept faint
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex("moon-3d.jpg", true), bumpMap: tex("moon-3d.jpg"), bumpScale: 0.008, roughness: 1, metalness: 0, envMapIntensity: 0.25,
      emissive: 0xf4f6ff, emissiveMap: tex("moon-3d.jpg", true), emissiveIntensity: 0.85 }),
  );
  moonOrbit.add(moon);
  // soft white halo around the Moon (camera-facing sprite, additive)
  const moonHalo = (function () {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,0.85)"); r.addColorStop(0.28, "rgba(245,248,255,0.55)");
    r.addColorStop(0.55, "rgba(225,235,255,0.18)"); r.addColorStop(1, "rgba(220,230,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.9 }));
    sp.scale.set(MOON_R * 5.2, MOON_R * 5.2, 1);
    sp.renderOrder = -1;
    return sp;
  })();
  moon.add(moonHalo);
  function placeMoon(t) {
    const a = t * 0.3;
    moon.position.set(Math.cos(a) * MOON_A, 0, Math.sin(a) * MOON_B);
    moon.rotation.y = -a; // keeps one face to the Earth
  }
  placeMoon(0.6);
  const GR = MOON_A; // the widest point of the scene, for sizing

  /* ---------- camera-facing layer: glow, circular equalizer, ripples ---------- */
  const front = new THREE.Group();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45, toneMapped: false,
  }));
  glow.scale.setScalar(3.2);
  glow.renderOrder = -1;
  front.add(glow);

  const BARS = small ? 40 : 56;
  const barGeo = new THREE.BoxGeometry(0.035, 1, 0.035);
  barGeo.translate(0, 0.5, 0); // grow outward from the base
  const barMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.7, toneMapped: false });
  const bars = new THREE.InstancedMesh(barGeo, barMat, BARS);
  const barM = new THREE.Matrix4(), barQ = new THREE.Quaternion(), barS = new THREE.Vector3(), barP = new THREE.Vector3();
  const ZAX = new THREE.Vector3(0, 0, 1);
  const barH = new Float32Array(BARS);
  function setBars() {
    for (let i = 0; i < BARS; i++) {
      const a = (i / BARS) * Math.PI * 2;
      barP.set(Math.cos(a) * 1.3, Math.sin(a) * 1.3, -0.4);
      barQ.setFromAxisAngle(ZAX, a - Math.PI / 2);
      barS.set(1, 0.06 + barH[i], 1);
      barM.compose(barP, barQ, barS);
      bars.setMatrixAt(i, barM);
    }
    bars.instanceMatrix.needsUpdate = true;
  }
  front.add(bars);

  const RIPPLES = 4;
  const ripples = [];
  for (let i = 0; i < RIPPLES; i++) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1, 96),
      new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    m.position.z = -0.6;
    front.add(m);
    ripples.push(m);
  }
  let ripplePhase = 0;

  /* ---------- dust ---------- */
  const N = small ? 60 : 120;
  const dust = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 1.9 + Math.random() * 2.2, t = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 3.6;
    dust[i * 3] = Math.cos(t) * r; dust[i * 3 + 1] = y; dust[i * 3 + 2] = Math.sin(t) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const sparks = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xdff0ff, size: 0.03, transparent: true, opacity: 0.65, depthWrite: false }));

  /* ---------- assembly ---------- */
  const lift = new THREE.Group(); // scroll depth + idle float
  lift.add(front, pivot);
  scene.add(lift, sparks);

  /* ---------- active language: label ---------- */
  let LANG = root.lang || "en";
  function syncLang() {
    LANG = (root.lang || "en").slice(0, 2);
    const dict = (window.I18N && window.I18N[LANG]) || {};
    el.setAttribute("aria-label", dict.v3d_aria || ARIA.en);
    kick();
  }
  new MutationObserver(syncLang).observe(root, { attributes: true, attributeFilter: ["lang"] });
  syncLang();

  /* ---------- audio: pulse to the sample calls ---------- */
  const audios = [].slice.call(document.querySelectorAll("audio.x-audio"));
  const playingSet = new Set();
  let actx = null, analyser = null, freq = null, wave = null, audioBroken = false;
  const wired = new WeakSet();
  function wireAll() {
    if (!actx || actx.state !== "running" || audioBroken) return;
    audios.forEach((a) => {
      if (wired.has(a)) return;
      try {
        actx.createMediaElementSource(a).connect(analyser);
        wired.add(a);
      } catch (e) {
        audioBroken = true; // fall back to the simple pulse
      }
    });
  }
  function prepAudio() {
    if (audioBroken) return;
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { audioBroken = true; return; }
        actx = new AC();
        analyser = actx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;
        analyser.connect(actx.destination);
        freq = new Uint8Array(analyser.frequencyBinCount);
        wave = new Uint8Array(analyser.fftSize);
      }
      // Only route an <audio> through Web Audio once the context is really running,
      // so a blocked context can never silence the sample calls.
      if (actx.state === "running") wireAll();
      else if (actx.resume) actx.resume().then(wireAll, () => {});
    } catch (e) {
      audioBroken = true;
    }
  }
  // capture phase: runs inside the visitor's click, before the page's own Play handler
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest('.x-call [data-act="play"]');
    if (b) prepAudio();
  }, true);
  audios.forEach((a) => {
    a.addEventListener("playing", () => {
      playingSet.add(a);
      if (actx && actx.state !== "running" && actx.resume) actx.resume().then(wireAll, () => {});
      kick();
    });
    ["pause", "ended", "emptied", "error"].forEach((ev) => a.addEventListener(ev, () => { playingSet.delete(a); kick(); }));
  });

  let level = 0; // 0..~1 loudness, smoothed
  function readAudio(t) {
    const active = playingSet.size > 0;
    let target = 0;
    let usedAnalyser = false;
    if (active && analyser && actx.state === "running") {
      for (const a of playingSet) if (wired.has(a)) { usedAnalyser = true; break; }
    }
    if (usedAnalyser) {
      analyser.getByteTimeDomainData(wave);
      let sum = 0;
      for (let i = 0; i < wave.length; i++) { const v = (wave[i] - 128) / 128; sum += v * v; }
      target = Math.min(1, Math.sqrt(sum / wave.length) * 4.2);
      analyser.getByteFrequencyData(freq);
      const bins = Math.floor(freq.length * 0.6);
      for (let i = 0; i < BARS; i++) {
        // mirror the spectrum so both halves of the circle move together
        const m = Math.abs((i / BARS) * 2 - 1);
        const v = freq[Math.min(bins - 1, Math.floor(m * bins))] / 255;
        barH[i] += (v * 0.75 - barH[i]) * 0.35;
      }
    } else if (active) {
      // simple pulse while a sample plays (no analyser available)
      target = 0.35 + 0.25 * Math.sin(t * 8.5) * Math.sin(t * 3.1);
      for (let i = 0; i < BARS; i++) {
        const v = 0.18 + 0.16 * Math.sin(t * 7 + i * 0.7) * Math.sin(t * 2.3 + i * 0.31);
        barH[i] += (Math.max(0.02, v) - barH[i]) * 0.3;
      }
    } else {
      for (let i = 0; i < BARS; i++) {
        const v = reduceMotion ? 0.04 : 0.05 + 0.04 * Math.sin(t * 1.6 + i * 0.45);
        barH[i] += (v - barH[i]) * 0.12;
      }
    }
    level += (target - level) * (target > level ? 0.45 : 0.12);
    return active;
  }

  /* ---------- rotation state: a quaternion, so it turns freely in every direction ---------- */
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const home = new THREE.Quaternion();
  const tmp = new THREE.Quaternion();
  function rotateBy(dx, dy) {
    q.premultiply(tmp.setFromAxisAngle(AY, dx));
    q.premultiply(tmp.setFromAxisAngle(AX, dy));
  }
  rotateBy(0.35, 0.28);
  home.copy(q);
  let vel = { x: 0, y: 0 };
  let dragging = false, lastMove = 0, resetting = false;
  const IDLE_MS = 2200, SPIN = 0.0034;

  /* ---------- pointer drag (mouse, pen, touch) ---------- */
  // touch-action: pan-y (css) keeps vertical page scrolling on phones; sideways swipes turn the orb.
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
    if (performance.now() - (last ? last.t : 0) > 80) vel = { x: 0, y: 0 }; // paused before letting go: no fling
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

  /* ---------- sizing: keep the Earth, its rings and the Moon in view ---------- */
  function resize() {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = GR + MOON_R + 0.2;
    const fov = THREE.MathUtils.degToRad(camera.fov / 2);
    const zW = half / (Math.tan(fov) * camera.aspect);
    const zH = (half * 0.9) / Math.tan(fov);
    camera.position.z = Math.max(zW, zH) + 0.5;
    camera.updateProjectionMatrix();
    kick();
  }
  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(stage);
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
  let motionT = 0; // time that only advances when motion is allowed
  function frame() {
    if (!visible || document.hidden) { running = false; return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const f = dt * 60;
    if (!reduceMotion) motionT += dt;

    const active = readAudio(t);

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
        q.premultiply(tmp.setFromAxisAngle(AY, SPIN * (1 + level * 2) * f)); // auto-spin, quicker while talking
      }
    }
    pivot.quaternion.copy(q);

    // the voice: glow and brightness always follow it; size and motion only without reduced motion
    coreMat.emissiveIntensity = level * 0.35;
    atmoMat.uniforms.uLevel.value = level;
    glow.material.opacity = 0.4 + level * 0.5;
    wireMat.opacity = 0.22 + level * 0.4;
    core.scale.setScalar(reduceMotion ? 1 : 1 + level * 0.06);
    wire.scale.setScalar(reduceMotion ? 1 : 1 + level * 0.08);
    glow.scale.setScalar(3.2 * (reduceMotion ? 1 : 1 + level * 0.2));
    setBars();
    shapeWaves(motionT, reduceMotion ? 0 : level);

    // ripples spread outward; faster while a sample plays
    if (!reduceMotion) ripplePhase += dt * (0.22 + level * 0.9);
    ripples.forEach((m, i) => {
      const p = (ripplePhase + i / RIPPLES) % 1;
      const s = 1.05 + p * 1.7;
      m.scale.set(s, s, 1);
      m.material.opacity = reduceMotion ? 0 : (1 - p) * (active ? 0.55 : 0.22);
    });

    // the Moon goes round; the Earth turns on its tilted axis
    if (!reduceMotion) { placeMoon(motionT); spin.rotation.y = SPIN0 + motionT * 0.15; }

    if (!reduceMotion) {
      cage.rotation.y = motionT * 0.1;
      sparks.rotation.y = motionT * 0.03;
      lift.position.y = Math.sin(motionT * 0.8) * 0.05 - scrollP * 0.8;
      lift.rotation.x = scrollP * 0.4;
      lift.scale.setScalar(1 - scrollP * 0.12);
    }
    renderer.render(scene, camera);

    // Reduced motion: draw only while the visitor turns it, a sample plays, or a pulse settles.
    if (reduceMotion && !moving() && !active && level < 0.005) { running = false; return; }
    // Otherwise keep going (auto-spin), unless nothing moves at all.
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
  kick();
  requestAnimationFrame(() => stage.classList.add("is-ready"));
}
