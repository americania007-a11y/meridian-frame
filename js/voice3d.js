/* Meridian Voice AI: 3D hero.
   A realistic Earth (NASA Blue Marble texture from the three-globe package on jsDelivr, unpkg as a
   second source, a drawn Earth if both fail) with a white cloud layer and a soft blue atmosphere,
   faint sound-wave rings, a circular equalizer and the three page languages (EN, हि, ಕ) around it.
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
  en: "A turning Earth with sound-wave rings and the page's three languages around it. Drag, or use the arrow keys, to turn it.",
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
  const GOLD = 0xd4af37;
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

  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-4, 2.5, 5);
  const rim = new THREE.PointLight(0x7fb4ff, 10, 20);
  rim.position.set(4, -1, 2);
  scene.add(key, rim, new THREE.AmbientLight(0xbfd4ff, 0.55));

  /* ---------- materials ---------- */
  const BLUE = 0x8fc4ff;
  const wireMat = new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0, depthWrite: false });
  const waveMat = new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.45, depthWrite: false });

  function glowTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, "rgba(150,200,255,0.0)");
    grd.addColorStop(0.36, "rgba(120,180,255,0.0)");
    grd.addColorStop(0.42, "rgba(110,175,255,0.55)");
    grd.addColorStop(0.55, "rgba(80,150,255,0.16)");
    grd.addColorStop(1, "rgba(60,120,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ---------- Earth textures: real ones from a CDN, a drawn one until they arrive (or if they fail) ---------- */
  function noise2(x, y, seed) {
    // cheap value noise, summed over octaves
    let v = 0, amp = 1, f = 1, norm = 0;
    for (let o = 0; o < 5; o++) {
      const xi = Math.floor(x * f), yi = Math.floor(y * f), xf = x * f - xi, yf = y * f - yi;
      const h = (i, j) => { const n = Math.sin((xi + i) * 127.1 + (yi + j) * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); };
      const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
      v += amp * ((h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - w) + (h(0, 1) * (1 - u) + h(1, 1) * u) * w);
      norm += amp; amp *= 0.5; f *= 2;
    }
    return v / norm;
  }
  function drawnEarth() {
    const W = 512, H = 256, c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) {
      const lat = Math.abs(y / H - 0.5) * 2;
      for (let x = 0; x < W; x++) {
        const n = noise2(x / 64, y / 64, 3) + 0.08 * Math.cos((x / W) * Math.PI * 2);
        const i = (y * W + x) * 4;
        if (lat > 0.88) { d[i] = 236; d[i + 1] = 242; d[i + 2] = 248; }
        else if (n > 0.55) {
          const dry = noise2(x / 32, y / 32, 9);
          d[i] = 70 + dry * 110; d[i + 1] = 110 + dry * 50 - lat * 20; d[i + 2] = 50 + dry * 30;
        } else { const deep = 0.55 - n; d[i] = 12 + n * 30; d[i + 1] = 50 + n * 90 - deep * 40; d[i + 2] = 120 + n * 90; }
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function drawnClouds() {
    const W = 512, H = 256, c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = noise2(x / 40, y / 24, 17), i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.max(0, Math.min(255, (n - 0.52) * 900));
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const TEX = [
    "https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/",
    "https://unpkg.com/three-globe@2.31.0/example/",
  ];
  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin("anonymous");
  function loadTex(path, onTex, i = 0) {
    if (i >= TEX.length) return; // keep the drawn texture
    texLoader.load(TEX[i] + path, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      onTex(t); kick();
    }, undefined, () => loadTex(path, onTex, i + 1));
  }

  /* ---------- the Earth (what the visitor turns) ---------- */
  const R = 1;
  const pivot = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({ map: drawnEarth(), metalness: 0, roughness: 0.82, emissive: 0x0a1a33, emissiveIntensity: 0.25 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), coreMat);
  const cloudMat = new THREE.MeshStandardMaterial({ map: drawnClouds(), transparent: true, opacity: 0.85, depthWrite: false, roughness: 1, metalness: 0 });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.018, 64, 48), cloudMat);
  loadTex("img/earth-blue-marble.jpg", (t) => { coreMat.map = t; coreMat.needsUpdate = true; });
  // the real cloud map is large (about 5 MB): wide screens only; phones keep the drawn clouds
  if (!small) loadTex("clouds/clouds.png", (t) => { cloudMat.map = t; cloudMat.needsUpdate = true; });
  // atmosphere: a soft blue rim, brightest at the edge
  const atmoMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uLevel: { value: 0 } },
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float uLevel; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(clamp(0.7 - dot(vN, vV), 0.0, 2.0), 6.0) * (0.45 + uLevel * 0.5); gl_FragColor = vec4(vec3(0.35, 0.62, 1.0) * f, f); }",
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.14, 64, 48), atmoMat);
  const wire = new THREE.Group(); // kept for the pulse code below; nothing drawn
  const earth = new THREE.Group();
  earth.rotation.z = THREE.MathUtils.degToRad(-23.4); // axial tilt
  const spinner = new THREE.Group();
  spinner.add(core, clouds);
  earth.add(spinner);
  pivot.add(earth, atmo, wire);
  const cage = new THREE.Group(); // (was gold rings) kept empty so the loop stays simple
  pivot.add(cage);

  // sound-wave rings: closed lines whose radius ripples with the voice
  const SEG = 160;
  const waves = [
    { r: 1.3, k: 6, tilt: [0.25, 0, 0.1], amp: 0.035, speed: 1.4 },
    { r: 1.45, k: 9, tilt: [-0.35, 0, -0.2], amp: 0.03, speed: -1.1 },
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

  /* ---------- the three languages, floating on an orbit ---------- */
  const glyphOrbit = new THREE.Group();
  glyphOrbit.rotation.set(THREE.MathUtils.degToRad(-12), 0, THREE.MathUtils.degToRad(6));
  pivot.add(glyphOrbit);
  const FONT = "600 108px Geist, 'Nirmala UI', 'Noto Sans Devanagari', 'Noto Sans Kannada', 'Kohinoor Devanagari', 'Tunga', 'Mangal', sans-serif";
  const GLYPHS = [
    { lang: "en", text: "EN" },
    { lang: "hi", text: "हि" },
    { lang: "kn", text: "ಕ" },
  ];
  function glyphTexture(text, canvas) {
    const c = canvas || document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 256, 256);
    g.beginPath();
    g.arc(128, 128, 112, 0, Math.PI * 2);
    g.fillStyle = "rgba(16,22,44,0.72)";
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = "#8fc4ff";
    g.stroke();
    g.fillStyle = "#eaf4ff";
    g.font = FONT;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 134);
    return c;
  }
  const GR = 1.72;
  GLYPHS.forEach((gl, i) => {
    const canvas = glyphTexture(gl.text);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    const a = (i / GLYPHS.length) * Math.PI * 2;
    sprite.position.set(Math.cos(a) * GR, 0, Math.sin(a) * GR);
    sprite.userData.phase = i * 2.1;
    sprite.scale.setScalar(gl.lang === (root.lang || "en").slice(0, 2) ? 0.68 : 0.5);
    glyphOrbit.add(sprite);
    Object.assign(gl, { sprite, canvas, tex });
  });
  // redraw once web fonts are in, so the scripts render in a proper face
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      GLYPHS.forEach((gl) => { glyphTexture(gl.text, gl.canvas); gl.tex.needsUpdate = true; });
      kick();
    });
  }

  /* ---------- camera-facing layer: glow, circular equalizer, ripples ---------- */
  const front = new THREE.Group();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5, toneMapped: false,
  }));
  glow.scale.setScalar(5.2);
  glow.renderOrder = -1;
  front.add(glow);

  const BARS = small ? 40 : 56;
  const barGeo = new THREE.BoxGeometry(0.035, 1, 0.035);
  barGeo.translate(0, 0.5, 0); // grow outward from the base
  const barMat = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.55, toneMapped: false });
  const bars = new THREE.InstancedMesh(barGeo, barMat, BARS);
  const barM = new THREE.Matrix4(), barQ = new THREE.Quaternion(), barS = new THREE.Vector3(), barP = new THREE.Vector3();
  const ZAX = new THREE.Vector3(0, 0, 1);
  const barH = new Float32Array(BARS);
  function setBars() {
    for (let i = 0; i < BARS; i++) {
      const a = (i / BARS) * Math.PI * 2;
      barP.set(Math.cos(a) * 1.2, Math.sin(a) * 1.2, -0.4);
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
      new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    m.position.z = -0.6;
    front.add(m);
    ripples.push(m);
  }
  let ripplePhase = 0;

  /* ---------- gold dust ---------- */
  const N = small ? 60 : 120;
  const dust = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 1.6 + Math.random() * 1.2, t = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 3.6;
    dust[i * 3] = Math.cos(t) * r; dust[i * 3 + 1] = y; dust[i * 3 + 2] = Math.sin(t) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
  const sparks = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xdfeeff, size: 0.025, transparent: true, opacity: 0.55, depthWrite: false }));

  /* ---------- assembly ---------- */
  const lift = new THREE.Group(); // scroll depth + idle float
  lift.add(front, pivot);
  scene.add(lift, sparks);

  /* ---------- active language: label + highlighted glyph ---------- */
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
        window.mfVoiceAnalyser = analyser; // js/ribbons.js reads it to pulse the hero waveform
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

  /* ---------- sizing: keep the orb, its rings and the glyphs in view ---------- */
  function resize() {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = GR + 0.38;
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
    coreMat.emissiveIntensity = 0.25 + level * 0.9;
    atmoMat.uniforms.uLevel.value = level;
    glow.material.opacity = 0.45 + level * 0.5;
    const pulseScale = reduceMotion ? 1 : 1 + level * 0.06;
    earth.scale.setScalar(pulseScale);
    atmo.scale.setScalar(reduceMotion ? 1 : 1 + level * 0.1);
    glow.scale.setScalar(5.2 * (reduceMotion ? 1 : 1 + level * 0.12));
    spinner.rotation.y = motionT * 0.12;
    clouds.rotation.y = motionT * 0.035;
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

    // glyphs: the active language is larger and brighter
    GLYPHS.forEach((gl) => {
      const on = gl.lang === LANG;
      const target = on ? 0.68 : 0.5;
      const cur = gl.sprite.scale.x || target;
      const s = reduceMotion ? target : cur + (target - cur) * Math.min(1, 0.15 * f);
      gl.sprite.scale.set(s, s, 1);
      gl.sprite.material.opacity = on ? 1 : 0.72;
      gl.sprite.position.y = reduceMotion ? 0 : Math.sin(motionT * 0.9 + gl.sprite.userData.phase) * 0.12;
    });

    if (!reduceMotion) {
      glyphOrbit.rotation.y = motionT * 0.25;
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
