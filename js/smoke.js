/* Meridian Frame: coloured smoke.
   A small WebGL fluid simulation (Navier-Stokes: advection, curl/vorticity confinement, pressure
   projection), written for this site after Pavel Dobryakov's WebGL-Fluid-Simulation (MIT,
   https://github.com/PavelDoGreat/WebGL-Fluid-Simulation). Gold, teal, violet and rose smoke
   drifts on its own; moving the mouse or a finger over the image swirls it and leaves colour along
   the path; a tap or click adds a burst.

   - Elements opt in with data-smoke (a hero, a card's photo stage, an image button). The smoke is
     drawn into a <canvas class="mf-smoke"> placed over the image; the canvas never takes clicks.
   - One shared WebGL context runs every simulation and copies each frame into its element's 2D
     canvas, so there is never more than one extra GL context on the page.
   - Only elements on screen are simulated (IntersectionObserver); nothing runs off screen or in a
     background tab. Phones get lower resolution and fewer solver passes; pixel ratio is capped.
   - prefers-reduced-motion: no simulation, a still, soft colour haze instead.
   - No WebGL or no float render targets: the script quietly does nothing. */
(function () {
  "use strict";
  var doc = document;
  var hosts = [].slice.call(doc.querySelectorAll("[data-smoke]"));
  if (!hosts.length) return;

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    hosts.forEach(function (h) {
      var haze = doc.createElement("div");
      haze.className = "mf-smoke mf-smoke--haze";
      haze.setAttribute("aria-hidden", "true");
      place(h, haze);
    });
    return;
  }
  if (!("IntersectionObserver" in window)) return;

  var LOW = (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || Math.min(screen.width, screen.height) < 600;
  var CFG = {
    SIM: LOW ? 32 : 64,
    DYE: LOW ? 160 : 320,
    OUT_SCALE: LOW ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.5) * 0.6,
    OUT_MAX: LOW ? 360 : 720,
    PRESSURE_ITER: LOW ? 8 : 14,
    DENSITY_DISSIPATION: 0.3,
    VELOCITY_DISSIPATION: 0.22,
    PRESSURE: 0.8,
    CURL: 22,
    RADIUS: 0.22,
    FORCE: 5200
  };
  var PALETTE = [
    [0.86, 0.64, 0.20], // gold
    [0.13, 0.74, 0.70], // teal
    [0.56, 0.34, 0.98], // violet
    [0.97, 0.38, 0.58]  // rose
  ];

  /* ---------- one shared GL context ---------- */
  var glc = doc.createElement("canvas");
  glc.width = 2; glc.height = 2;
  var params = { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true };
  var gl = null, isGL2 = false;
  try {
    gl = glc.getContext("webgl2", params);
    isGL2 = !!gl;
    if (!gl) gl = glc.getContext("webgl", params) || glc.getContext("experimental-webgl", params);
  } catch (e) { gl = null; }
  if (!gl) return;

  var halfType, linear, internalFmt;
  if (isGL2) {
    gl.getExtension("EXT_color_buffer_float");
    linear = !!gl.getExtension("OES_texture_float_linear") || true; // half floats filter linearly in WebGL2
    halfType = gl.HALF_FLOAT;
    internalFmt = gl.RGBA16F;
  } else {
    var hf = gl.getExtension("OES_texture_half_float");
    if (!hf) return;
    linear = !!gl.getExtension("OES_texture_half_float_linear");
    halfType = hf.HALF_FLOAT_OES;
    internalFmt = gl.RGBA;
  }
  if (!renderable()) {
    if (isGL2) { internalFmt = gl.RGBA32F; halfType = gl.FLOAT; linear = !!gl.getExtension("OES_texture_float_linear"); }
    if (!isGL2 || !renderable()) return;
  }
  function renderable() {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, 4, 4, 0, gl.RGBA, halfType, null);
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(f); gl.deleteTexture(t);
    return ok;
  }

  /* ---------- shaders ---------- */
  var VS = "precision highp float;attribute vec2 aPos;varying vec2 vUv,vL,vR,vT,vB;uniform vec2 texel;" +
    "void main(){vUv=aPos*.5+.5;vL=vUv-vec2(texel.x,0.);vR=vUv+vec2(texel.x,0.);vT=vUv+vec2(0.,texel.y);vB=vUv-vec2(0.,texel.y);gl_Position=vec4(aPos,0.,1.);}";
  var HEAD = "precision highp float;precision highp sampler2D;varying vec2 vUv,vL,vR,vT,vB;";
  var FS = {
    clear: HEAD + "uniform sampler2D uT;uniform float value;void main(){gl_FragColor=value*texture2D(uT,vUv);}",
    splat: HEAD + "uniform sampler2D uT;uniform float aspect,radius;uniform vec3 color;uniform vec2 point;" +
      "void main(){vec2 p=vUv-point;p.x*=aspect;vec3 s=exp(-dot(p,p)/radius)*color;gl_FragColor=vec4(texture2D(uT,vUv).xyz+s,1.);}",
    advect: HEAD + "uniform sampler2D uVel,uSrc;uniform vec2 texel,dyeTexel;uniform float dt,dissipation;" +
      (linear ? "" : "#define MANUAL\n") +
      "vec4 bilerp(sampler2D s,vec2 uv,vec2 ts){vec2 st=uv/ts-.5;vec2 i=floor(st);vec2 f=fract(st);" +
      "vec4 a=texture2D(s,(i+vec2(.5,.5))*ts),b=texture2D(s,(i+vec2(1.5,.5))*ts),c=texture2D(s,(i+vec2(.5,1.5))*ts),d=texture2D(s,(i+vec2(1.5,1.5))*ts);" +
      "return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}" +
      "void main(){\n#ifdef MANUAL\nvec2 c=vUv-dt*bilerp(uVel,vUv,texel).xy*texel;vec4 r=bilerp(uSrc,c,dyeTexel);\n#else\n" +
      "vec2 c=vUv-dt*texture2D(uVel,vUv).xy*texel;vec4 r=texture2D(uSrc,c);\n#endif\n" +
      "gl_FragColor=r/(1.+dissipation*dt);}",
    divergence: HEAD + "uniform sampler2D uVel;void main(){float L=texture2D(uVel,vL).x,R=texture2D(uVel,vR).x,T=texture2D(uVel,vT).y,B=texture2D(uVel,vB).y;" +
      "vec2 C=texture2D(uVel,vUv).xy;if(vL.x<0.)L=-C.x;if(vR.x>1.)R=-C.x;if(vT.y>1.)T=-C.y;if(vB.y<0.)B=-C.y;gl_FragColor=vec4(.5*(R-L+T-B),0.,0.,1.);}",
    curl: HEAD + "uniform sampler2D uVel;void main(){float L=texture2D(uVel,vL).y,R=texture2D(uVel,vR).y,T=texture2D(uVel,vT).x,B=texture2D(uVel,vB).x;" +
      "gl_FragColor=vec4(.5*(R-L-T+B),0.,0.,1.);}",
    vorticity: HEAD + "uniform sampler2D uVel,uCurl;uniform float curl,dt;void main(){float L=texture2D(uCurl,vL).x,R=texture2D(uCurl,vR).x,T=texture2D(uCurl,vT).x,B=texture2D(uCurl,vB).x,C=texture2D(uCurl,vUv).x;" +
      "vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L));f/=length(f)+.0001;f*=curl*C;f.y*=-1.;vec2 v=texture2D(uVel,vUv).xy+f*dt;v=clamp(v,-1000.,1000.);gl_FragColor=vec4(v,0.,1.);}",
    pressure: HEAD + "uniform sampler2D uP,uDiv;void main(){float L=texture2D(uP,vL).x,R=texture2D(uP,vR).x,T=texture2D(uP,vT).x,B=texture2D(uP,vB).x,d=texture2D(uDiv,vUv).x;" +
      "gl_FragColor=vec4((L+R+B+T-d)*.25,0.,0.,1.);}",
    gradient: HEAD + "uniform sampler2D uP,uVel;void main(){float L=texture2D(uP,vL).x,R=texture2D(uP,vR).x,T=texture2D(uP,vT).x,B=texture2D(uP,vB).x;" +
      "vec2 v=texture2D(uVel,vUv).xy-vec2(R-L,T-B);gl_FragColor=vec4(v,0.,1.);}",
    display: HEAD + "uniform sampler2D uT;void main(){vec3 c=texture2D(uT,vUv).rgb*1.6;c=c/(1.+c*.45);float a=clamp(max(c.r,max(c.g,c.b)),0.,1.);" +
      "a=smoothstep(0.,1.,a);gl_FragColor=vec4(min(c,vec3(a)),a);}"
  };

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var vs, P = {};
  try {
    vs = compile(gl.VERTEX_SHADER, VS);
    Object.keys(FS).forEach(function (k) {
      var p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FS[k]));
      gl.bindAttribLocation(p, 0, "aPos");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      P[k] = { p: p, u: u };
    });
  } catch (e) {
    if (window.console) console.warn("Smoke disabled:", e);
    return;
  }

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  gl.disable(gl.BLEND);

  function use(k) { gl.useProgram(P[k].p); return P[k].u; }
  function draw(target) {
    if (target) { gl.viewport(0, 0, target.w, target.h); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); }
    else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function fbo(w, h, filter) {
    gl.activeTexture(gl.TEXTURE0);
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, halfType, null);
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex: t, fbo: f, w: w, h: h, tx: 1 / w, ty: 1 / h,
      bind: function (unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); return unit; } };
  }
  function dfbo(w, h, filter) {
    var a = fbo(w, h, filter), b = fbo(w, h, filter);
    return { w: w, h: h, tx: a.tx, ty: a.ty, get read() { return a; }, get write() { return b; }, swap: function () { var t = a; a = b; b = t; } };
  }
  function size(base, w, h) {
    var a = w / h, lo = Math.round(base), hi = Math.round(base * (a >= 1 ? a : 1 / a));
    return a >= 1 ? { w: hi, h: lo } : { w: lo, h: hi };
  }

  /* ---------- simulations, one per element ---------- */
  function Sim(host) {
    this.host = host;
    this.canvas = doc.createElement("canvas");
    this.canvas.className = "mf-smoke";
    this.canvas.setAttribute("aria-hidden", "true");
    this.area = place(host, this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.visible = false;
    this.ready = false;
    this.colorIdx = Math.floor(Math.random() * PALETTE.length);
    this.nextAmbient = 0;
    this.last = null;
    this.big = host.classList.contains("hero");
    this.listen();
  }
  Sim.prototype.layout = function () {
    var a = this.area, c = this.canvas;
    var w = a.offsetWidth || 1, h = a.offsetHeight || 1;
    if (a !== this.host) {
      c.style.left = a.offsetLeft + "px"; c.style.top = a.offsetTop + "px";
      c.style.width = w + "px"; c.style.height = h + "px";
    }
    var s = CFG.OUT_SCALE, ow = Math.max(8, Math.round(w * s)), oh = Math.max(8, Math.round(h * s));
    var k = Math.min(1, CFG.OUT_MAX / Math.max(ow, oh));
    ow = Math.round(ow * k); oh = Math.round(oh * k);
    if (c.width !== ow || c.height !== oh) { c.width = ow; c.height = oh; }
    this.cssW = w; this.cssH = h;
    var simR = size(CFG.SIM, w, h), dyeR = size(this.big ? CFG.DYE : CFG.DYE * 0.75, w, h);
    if (!this.ready || this.simR.w !== simR.w || this.simR.h !== simR.h || this.dyeR.w !== dyeR.w || this.dyeR.h !== dyeR.h) {
      this.free();
      var f = linear ? gl.LINEAR : gl.NEAREST;
      this.simR = simR; this.dyeR = dyeR;
      this.vel = dfbo(simR.w, simR.h, f);
      this.dye = dfbo(dyeR.w, dyeR.h, f);
      this.div = fbo(simR.w, simR.h, gl.NEAREST);
      this.curl = fbo(simR.w, simR.h, gl.NEAREST);
      this.prs = dfbo(simR.w, simR.h, gl.NEAREST);
      this.ready = true;
      this.seed();
    }
  };
  Sim.prototype.free = function () {
    if (!this.ready) return;
    [this.vel.read, this.vel.write, this.dye.read, this.dye.write, this.div, this.curl, this.prs.read, this.prs.write].forEach(function (o) {
      gl.deleteTexture(o.tex); gl.deleteFramebuffer(o.fbo);
    });
    this.ready = false;
  };
  Sim.prototype.color = function (k) {
    var c = PALETTE[this.colorIdx];
    return [c[0] * k, c[1] * k, c[2] * k];
  };
  Sim.prototype.splat = function (x, y, dx, dy, color, radius) {
    var aspect = this.cssW / this.cssH, u = use("splat");
    gl.uniform2f(u.texel, this.vel.tx, this.vel.ty);
    gl.uniform1i(u.uT, this.vel.read.bind(0));
    gl.uniform1f(u.aspect, aspect);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0);
    var r = (radius || CFG.RADIUS) / 100;
    if (aspect > 1) r *= aspect;
    gl.uniform1f(u.radius, r);
    draw(this.vel.write); this.vel.swap();
    gl.uniform1i(u.uT, this.dye.read.bind(0));
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    draw(this.dye.write); this.dye.swap();
  };
  Sim.prototype.seed = function () {
    for (var i = 0; i < 5; i++) {
      this.colorIdx = (this.colorIdx + 1) % PALETTE.length;
      var a = Math.random() * Math.PI * 2;
      this.splat(0.15 + Math.random() * 0.7, 0.1 + Math.random() * 0.6, Math.cos(a) * 260, 220 + Math.random() * 300, this.color(0.6), 0.5);
    }
  };
  Sim.prototype.ambient = function (now) {
    if (now < this.nextAmbient) return;
    this.nextAmbient = now + 520 + Math.random() * 900;
    this.colorIdx = (this.colorIdx + 1) % PALETTE.length;
    // smoke rising from low on the image, leaning sideways, sometimes curling in from a side
    var side = Math.random() < 0.25, x, y, dx, dy;
    if (side) {
      var left = Math.random() < 0.5;
      x = left ? 0.02 : 0.98; y = 0.2 + Math.random() * 0.6;
      dx = (left ? 1 : -1) * (300 + Math.random() * 300); dy = (Math.random() - 0.3) * 260;
    } else {
      x = 0.08 + Math.random() * 0.84; y = 0.02 + Math.random() * 0.25;
      dx = (Math.random() - 0.5) * 420; dy = 260 + Math.random() * 380;
    }
    this.splat(x, y, dx, dy, this.color(0.42 + Math.random() * 0.28), 0.35 + Math.random() * 0.35);
  };
  Sim.prototype.step = function (dt) {
    var vel = this.vel, u;
    gl.disable(gl.BLEND);
    u = use("curl"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform1i(u.uVel, vel.read.bind(0)); draw(this.curl);
    u = use("vorticity"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform1i(u.uVel, vel.read.bind(0)); gl.uniform1i(u.uCurl, this.curl.bind(1));
    gl.uniform1f(u.curl, CFG.CURL); gl.uniform1f(u.dt, dt); draw(vel.write); vel.swap();
    u = use("divergence"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform1i(u.uVel, vel.read.bind(0)); draw(this.div);
    u = use("clear"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform1i(u.uT, this.prs.read.bind(0)); gl.uniform1f(u.value, CFG.PRESSURE); draw(this.prs.write); this.prs.swap();
    u = use("pressure"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform1i(u.uDiv, this.div.bind(0));
    for (var i = 0; i < CFG.PRESSURE_ITER; i++) { gl.uniform1i(u.uP, this.prs.read.bind(1)); draw(this.prs.write); this.prs.swap(); }
    u = use("gradient"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform1i(u.uP, this.prs.read.bind(0)); gl.uniform1i(u.uVel, vel.read.bind(1)); draw(vel.write); vel.swap();
    u = use("advect"); gl.uniform2f(u.texel, vel.tx, vel.ty); gl.uniform2f(u.dyeTexel, vel.tx, vel.ty);
    var vu = vel.read.bind(0); gl.uniform1i(u.uVel, vu); gl.uniform1i(u.uSrc, vu);
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.dissipation, CFG.VELOCITY_DISSIPATION); draw(vel.write); vel.swap();
    gl.uniform2f(u.dyeTexel, this.dye.tx, this.dye.ty);
    gl.uniform1i(u.uVel, vel.read.bind(0)); gl.uniform1i(u.uSrc, this.dye.read.bind(1));
    gl.uniform1f(u.dissipation, CFG.DENSITY_DISSIPATION); draw(this.dye.write); this.dye.swap();
  };
  Sim.prototype.render = function () {
    var c = this.canvas, w = c.width, h = c.height;
    if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); }
    var u = use("display");
    gl.uniform2f(u.texel, 1 / w, 1 / h);
    gl.uniform1i(u.uT, this.dye.read.bind(0));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h);
  };
  Sim.prototype.listen = function () {
    var self = this, area = this.area;
    function uv(cx, cy) {
      var r = self.canvas.getBoundingClientRect();
      return [(cx - r.left) / (r.width || 1), 1 - (cy - r.top) / (r.height || 1)];
    }
    function move(cx, cy) {
      if (!self.ready || !self.visible) return;
      var p = uv(cx, cy);
      if (p[0] < -0.05 || p[0] > 1.05 || p[1] < -0.05 || p[1] > 1.05) { self.last = null; return; }
      var now = performance.now();
      if (self.last && now - self.last.t < 120) {
        var dx = p[0] - self.last.x, dy = p[1] - self.last.y;
        if (Math.abs(dx) + Math.abs(dy) > 0.0005) {
          if (now - (self.lastShift || 0) > 900) { self.colorIdx = (self.colorIdx + 1) % PALETTE.length; self.lastShift = now; }
          var aspect = self.cssW / self.cssH;
          self.splat(p[0], p[1], dx * CFG.FORCE * (aspect > 1 ? aspect : 1), dy * CFG.FORCE / (aspect < 1 ? aspect : 1), self.color(0.55), 0.16);
        }
      }
      self.last = { x: p[0], y: p[1], t: now };
      wake();
    }
    function burst(cx, cy) {
      if (!self.ready || !self.visible) return;
      var p = uv(cx, cy);
      for (var i = 0; i < 6; i++) {
        self.colorIdx = (self.colorIdx + 1) % PALETTE.length;
        var a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
        self.splat(p[0], p[1], Math.cos(a) * 700, Math.sin(a) * 700, self.color(0.7), 0.2);
      }
      wake();
    }
    area.addEventListener("pointermove", function (e) { if (e.pointerType !== "touch") move(e.clientX, e.clientY); }, { passive: true });
    area.addEventListener("pointerdown", function (e) { if (e.pointerType !== "touch") burst(e.clientX, e.clientY); }, { passive: true });
    area.addEventListener("pointerleave", function () { self.last = null; }, { passive: true });
    area.addEventListener("touchstart", function (e) { var t = e.touches[0]; if (t) { self.last = null; burst(t.clientX, t.clientY); move(t.clientX, t.clientY); } }, { passive: true });
    area.addEventListener("touchmove", function (e) { var t = e.touches[0]; if (t) move(t.clientX, t.clientY); }, { passive: true });
    area.addEventListener("touchend", function () { self.last = null; }, { passive: true });
  };

  /* ---------- place a canvas over its image ---------- */
  function areaOf(host) {
    return host.querySelector("[data-smoke-area]") || (host.getAttribute("data-smoke") === "img" ? host.querySelector("img") : null) || host;
  }
  function place(host, el) {
    var area = areaOf(host), after = null;
    host.classList.add("has-smoke");
    if (host.classList.contains("hero")) {
      // In a hero the smoke sits right above the photo, under the scrim and the text.
      [].slice.call(host.children).some(function (k) { if (k.matches(".hero__img, .mf-cam-stage")) { after = k; return true; } return false; });
    } else if (area !== host && area.parentNode === host) {
      after = area;
    }
    host.insertBefore(el, after ? after.nextSibling : host.firstChild);
    if (area !== host) {
      el.style.left = area.offsetLeft + "px"; el.style.top = area.offsetTop + "px";
      el.style.width = area.offsetWidth + "px"; el.style.height = area.offsetHeight + "px";
    }
    return area;
  }

  /* ---------- the loop ---------- */
  var sims = [], running = false, lastT = 0;
  function wake() { if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    var any = false;
    var dt = Math.min((now - lastT) / 1000, 1 / 30);
    lastT = now;
    if (!doc.hidden) {
      for (var i = 0; i < sims.length; i++) {
        var s = sims[i];
        if (!s.visible || !s.ready) continue;
        any = true;
        s.ambient(now);
        s.step(dt);
        s.render();
      }
    }
    if (any && !gl.isContextLost()) requestAnimationFrame(frame);
    else running = false;
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var s = e.target.__mfSmoke;
      if (!s) return;
      s.visible = e.isIntersecting;
      if (s.visible && !s.ready) s.layout();
    });
    wake();
  }, { rootMargin: "80px 0px" });

  var ro = "ResizeObserver" in window ? new ResizeObserver(function (entries) {
    entries.forEach(function (e) { var s = e.target.__mfSmokeOwner; if (s && s.ready) s.layout(); });
  }) : null;

  hosts.forEach(function (h) {
    var s = new Sim(h);
    h.__mfSmoke = s;
    sims.push(s);
    io.observe(h);
    if (ro) { s.area.__mfSmokeOwner = s; ro.observe(s.area); }
  });
  if (!ro) window.addEventListener("resize", function () { sims.forEach(function (s) { if (s.ready) s.layout(); }); });
  doc.addEventListener("visibilitychange", function () { if (!doc.hidden) wake(); });

  glc.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    sims.forEach(function (s) { s.ready = false; s.canvas.style.display = "none"; });
  });
  doc.documentElement.classList.add("mf-smoke-on");
})();
