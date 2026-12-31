/* Hero figure: one person, five roles. Between poses the figure breaks into the hero's
   funnel lines, and the next role arrives from them. Drawn with WebGL 2; without it, on slow
   graphics, or with reduced motion, the standing photo simply stays in place. */
(() => {
  const fig = document.querySelector('[data-poses]');
  if (!fig || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // box: left, top, right, bottom of the person inside the 2:3 frame
  const POSES = [
    { name: 'stand', role: 'Marketer', box: [.231, .013, .765, .992] },
    { name: 'laptop', role: 'Developer', box: [.165, .198, .935, .992] },
    { name: 'camera', role: 'Creative', box: [.176, .048, .824, .992] },
    { name: 'read', role: 'Strategist', box: [.232, .023, .741, .992] },
    { name: 'write', role: 'Copywriter', box: [.140, .152, .812, .992] }
  ];

  const HOLD = 2700;
  const PAD = { x: .42, top: .16, foot: .05 }; // room around the frame for the pieces

  const vert = `#version 300 es
  in vec2 a; out vec2 q; void main(){ q = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

  // Units: heights of the frame. x is 0 at the centre, y is 0 at the feet and 1 at the top.
  const times = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float grain(vec2 p){ return hash(floor(p * 130.)) * .6 + hash(floor(p * 34.) + 7.) * .4; }
  float leaves(vec2 p){ return clamp((.32 - p.x) * .34 + (grain(p) - .5) * .13 + abs(p.y - .55) * .05, .015, .5); }
  float lands(vec2 p){ return clamp(.60 + (.32 - p.x) * .32 + (grain(p) - .5) * .13 + abs(p.y - .55) * .05, .52, .97); }`;

  // Funnel particles, part 1: the solid photo, eaten away and filled back in
  const dissolve = `#version 300 es
  precision highp float;
  in vec2 q; out vec4 o;
  uniform sampler2D A, B; uniform vec4 view; uniform float t, lite;
  ${times}
  vec4 at(sampler2D s, vec2 p){
    vec2 u = vec2(p.x * 1.5 + .5, 1. - p.y);
    // Read first, then cut: reading inside the condition leaves a hairline round the frame on some phones
    vec4 c = texture(s, u); vec2 m = step(vec2(.004), u) * step(u, vec2(.996));
    return c * m.x * m.y;
  }
  void main(){
    vec2 p = view.xy + q * view.zw;
    if (t <= 0.) { o = at(A, p); return; }
    vec3 blue = mix(vec3(.45, .76, 1.), vec3(.02, .39, .73), lite);
    float gone = t - leaves(p), here = t - lands(p);
    vec4 a = at(A, p) * step(gone, 0.), b = at(B, p) * step(0., here);
    a.rgb = mix(a.rgb, blue * a.a, .8 * smoothstep(-.035, 0., gone));
    b.rgb = mix(b.rgb, blue * b.a, .7 * (1. - smoothstep(0., .06, here)));
    o = b + a * (1. - b.a);
  }`;
  // Part 2: the pieces. The old pose streams off along the lanes, the new one arrives from them
  const flyVert = `#version 300 es
  precision highp float;
  in vec2 a; in vec2 spot; in vec3 ink;
  out vec4 col; out vec2 k;
  uniform vec4 view; uniform float t, lite, coming; uniform vec2 lane;
  ${times}
  float away(float time){ return coming > .5 ? (lands(spot) - time) / .36 : (time - leaves(spot)) / .36; }
  vec2 place(float s){
    float r = hash(spot * 91.7), r2 = hash(spot * 37.3 + 4.);
    float e = smoothstep(0., .72, s), way = coming > .5 ? -1. : 1.;
    float x = spot.x + way * (s * s * (1.05 + r * .55) + s * .05);
    float mid = lane.x + sin(x * 3.1 + r * .5) * .022;
    float y = mix(spot.y, mid + (r2 * 2. - 1.) * lane.y, e);
    y += sin(s * 7. + r * 6.28) * .05 * s * (1. - e) + sin(x * 11. + r2 * 6.28) * .012 * (1. - e) * min(1., s * 6.);
    return vec2(x, y);
  }
  void main(){
    float s = away(t);
    if (s <= 0. || s >= 1.) { gl_Position = vec4(2., 2., 0., 1.); return; }
    float back = max(0., s - .055 - .05 * s);
    vec2 head = place(s), tail = place(back), way = head - tail;
    float len = length(way), r = hash(spot * 17.9);
    way = len > 1e-5 ? way / len : vec2(1., 0.);
    float thick = mix(.0021, mix(.0009, .0017, r), smoothstep(0., .35, s));
    vec2 mid = (head + tail) * .5, side = vec2(-way.y, way.x);
    vec2 p = mid + way * a.x * (len * .5 + thick) + side * a.y * thick;
    vec3 blue = mix(vec3(.345, .682, .988), vec3(.02, .39, .73), lite);
    vec3 hot = mix(vec3(.86, .95, 1.), vec3(.02, .25, .55), lite);
    vec3 c = mix(ink, r > .86 ? hot : blue, smoothstep(.08, .55, s));
    // Most pieces melt away on the way, so the stream thins into fine lines and fades at the canvas edge
    float rare = hash(spot * 53.1 + 2.), last = rare > .93 ? 1. : .16 + rare * .34;
    float alpha = (1. - smoothstep(last * .55, last, s)) * mix(1., .8, smoothstep(.1, .5, s));
    alpha *= 1. - smoothstep(.36, .58, abs(mid.x));
    col = vec4(c, alpha); k = vec2(a.x, len / thick);
    gl_Position = vec4((p - view.xy) / view.zw * 2. - 1., 0., 1.);
  }`;
  const flyFrag = `#version 300 es
  precision highp float;
  in vec4 col; in vec2 k; out vec4 o;
  uniform float coming;
  void main(){ // bright at the front, fading along the trail
    float f = mix(1., smoothstep(-1.1, .9, coming > .5 ? -k.x : k.x), smoothstep(3., 12., k.y));
    float a = col.a * f; o = vec4(col.rgb * a, a);
  }`;

  const TURN = 2100, FLIP = .62; // length of a change in ms, and when the role label follows

  const cv = document.createElement('canvas');
  let gl;
  cv.className = 'turn'; cv.setAttribute('aria-hidden', 'true');
  const small = innerWidth * Math.min(devicePixelRatio, 2) < 1300;
  const base = fig.dataset.poses;

  const tex = [];
  const upload = im => {
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return x;
  };
  // Funnel particles: about 24,000 pieces per pose, picked from where the figure is solid
  let fly = null;
  const PIECES = small ? 13000 : 24000, swarms = [];
  const swarm = im => {
    const w = 160, h = 240, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, solid = [];
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 150) solid.push(i);
    const out = new Float32Array(PIECES * 5);
    for (let n = 0; n < PIECES; n++) {
      const i = solid[Math.floor(n / PIECES * solid.length)], X = i % w, Y = (i / w) | 0;
      out.set([((X + Math.random()) / w - .5) * 2 / 3, 1 - (Y + Math.random()) / h, d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255], n * 5);
    }
    return out;
  };
  const flight = () => {
    const pr = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, flyVert], [gl.FRAGMENT_SHADER, flyFrag]]) {
      const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); return; }
    const loc = Object.fromEntries(['view', 't', 'lite', 'coming', 'lane'].map(n => [n, gl.getUniformLocation(pr, n)]));
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const sets = swarms.map(data => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      const set = (name, n, stride, off, each) => {
        const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(l, each);
      };
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); set('a', 2, 0, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      set('spot', 2, 20, 0, 1); set('ink', 3, 20, 8, 1);
      gl.bindVertexArray(null); return v;
    });
    fly = t => {
      // Meet the background lines where home.js draws them (see funnel() there)
      const hero = fig.closest('.hero'), H = hero.clientHeight, W = hero.clientWidth, f = fig.clientHeight;
      const line = H * (W > 899 && W > H ? .4 : .24), top = fig.offsetTop;
      gl.useProgram(pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform4f(loc.view, -(1 / 3) * (1 + 2 * PAD.x), -PAD.foot, (2 / 3) * (1 + 2 * PAD.x), 1 + PAD.top + PAD.foot);
      gl.uniform1f(loc.t, t); gl.uniform2f(loc.lane, 1 - (line - top) / f, H * (W < 900 ? .055 : .085) / f);
      gl.uniform1f(loc.lite, document.documentElement.dataset.theme === 'light' ? 1 : 0);
      [at, next].forEach((n, i) => {
        gl.uniform1f(loc.coming, i); gl.bindVertexArray(sets[n]);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, PIECES);
      });
      gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.useProgram(prog);
    };
  };
  const load = async src => createImageBitmap(await (await fetch(src)).blob(), { premultiplyAlpha: 'premultiply' });

  let prog, u, at = 0, next = 0, begun = 0, since = 0, on = false, ready = false, busy = false, asked = false, sharp = 1, frames = 0, tried = null, settled = false;
  const build = async () => {
    prog = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, dissolve]]) {
      const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    const side = gl.getExtension('KHR_parallel_shader_compile'); // lets the page carry on while it compiles
    while (side && !gl.getProgramParameter(prog, side.COMPLETION_STATUS_KHR)) await new Promise(k => setTimeout(k, 30));
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    u = Object.fromEntries(['A', 'B', 'view', 't', 'lite'].map(n => [n, gl.getUniformLocation(prog, n)]));
    ['A', 'B'].forEach((n, i) => gl.uniform1i(u[n], i));
    gl.uniform4f(u.view, -(1 / 3) * (1 + 2 * PAD.x), -PAD.foot, (2 / 3) * (1 + 2 * PAD.x), 1 + PAD.top + PAD.foot);
    return true;
  };
  const size = () => {
    const w = fig.clientWidth, h = fig.clientHeight, d = Math.min(devicePixelRatio || 1, 2) * sharp;
    const W = Math.round(w * (1 + 2 * PAD.x) * d), H = Math.round(h * (1 + PAD.top + PAD.foot) * d);
    if (!W || (cv.width === W && cv.height === H)) return;
    cv.width = W; cv.height = H; gl.viewport(0, 0, W, H);
    if (ready) paint(begun ? (performance.now() - begun) / TURN : 0);
  };
  const paint = t => {
    [tex[at], tex[next]].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.uniform1f(u.t, t >= 1 ? 0 : t);
    gl.uniform1f(u.lite, document.documentElement.dataset.theme === 'light' ? 1 : 0);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (fly && t > 0 && t < 1) fly(t);
  };

  // The selection box hugs whoever is standing there
  const sel = fig.querySelector('.sel'), tag = fig.querySelector('[data-roles]');
  const hug = b => {
    const m = .022;
    sel.style.inset = `${(b[1] - m) * 100}% ${(1 - b[2] - m * 1.5) * 100}% ${(1 - b[3] - .012) * 100}% ${(b[0] - m * 1.5) * 100}%`;
  };
  const start = now => {
    next = (at + 1) % POSES.length; begun = now; asked = false; frames = 0;
    hug([.15, .02, .85, .992]); sel.dispatchEvent(new Event('nudge'));
  };
  const step = now => {
    if (!on || document.hidden) { busy = false; return; }
    if (begun) {
      const t = (now - begun) / TURN; frames++;
      if (t > FLIP && fig.dataset.role !== POSES[next].name) {
        fig.dataset.role = POSES[next].name; hug(POSES[next].box);
        tag.dispatchEvent(new CustomEvent('role', { detail: POSES[next].role }));
      }
      if (t >= 1) {
        const took = (now - begun) / frames, was = sharp; // ms per frame
        at = next; begun = 0; since = now;
        // Stuttered: draw the next change with fewer pixels. If that did not help, pixels are not the cause: go back
        if (!settled) {
          if (tried && took > tried.took * .75) { sharp = tried.sharp; settled = true; }
          else if (took > 40 && sharp > .5) { tried = { took, sharp }; sharp = Math.max(.5, sharp * .7); }
          else settled = true;
        }
        if (sharp !== was) size(); else paint(0);
      } else paint(Math.max(.0001, t));
    } else if (asked || now - since > HOLD) start(now);
    requestAnimationFrame(step);
  };
  const go = () => {
    if (busy || !on || !ready || document.hidden) return;
    busy = true;
    if (begun) { at = next; begun = 0; paint(0); } // finish a change that was cut short
    since = performance.now(); requestAnimationFrame(step);
  };

  // Ask a background worker which graphics this device has, as the question alone can freeze a slow computer
  const software = () => new Promise(done => {
    if (!window.Worker || !window.OffscreenCanvas) return done(false);
    const code = `const g = new OffscreenCanvas(1, 1).getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info');
      postMessage(g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : '')`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), w = new Worker(url);
    const end = v => { w.terminate(); URL.revokeObjectURL(url); done(v); };
    w.onmessage = e => end(/swiftshader|llvmpipe|software|basic render/i.test(e.data));
    w.onerror = () => end(false);
  });
  const init = async () => {
    if (await software()) return;
    gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: true }); // no graphics chip: keep the photo
    if (!gl) return;
    if (!await build()) return;
    // Time the change at two sizes before loading the poses. The difference is the cost of the pixels alone,
    // without the fixed delay of asking the graphics chip for an answer, which is long in some browsers
    const dot = new Uint8Array(4), trial = async n => {
      cv.width = cv.height = n; gl.viewport(0, 0, n, n);
      let best = 1e9; // best of a few, so one hiccup does not count as a slow device
      for (let i = 0; i < 5; i++) {
        const began = performance.now();
        for (let k = 0; k < 4; k++) paint(.45);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
        if (i) best = Math.min(best, performance.now() - began); // the first one only warms up
        if (i && (best < 1 || best > 60)) break;
        await new Promise(k => setTimeout(k, 0));
      }
      return best;
    };
    const little = await trial(64), large = await trial(512);
    const full = fig.clientWidth * fig.clientHeight * 2.2 * Math.min(devicePixelRatio || 1, 2) ** 2;
    const cost = Math.max(0, large - little) / 4 / (512 ** 2 - 64 ** 2) * full; // ms for one full-size frame
    if (cost > 480) return; // over 120 ms even at half resolution: keep the photo
    if (cost > 30) sharp = Math.max(.5, Math.sqrt(30 / cost));
    const w = small ? 520 : 800;
    try {
      const all = await Promise.all(POSES.map(p => load(`${base}${p.name}-${w}.webp?v=2`)));
      for (const im of all) { swarms.push(swarm(im)); tex.push(upload(im)); im.close(); await new Promise(k => setTimeout(k, 20)); } // one at a time
    } catch (e) { return; } // a missing picture leaves the photo in place
    flight();
    fig.append(cv); size();
    ready = true; paint(0);
    fig.classList.add('turning'); fig.dataset.role = 'stand'; hug(POSES[0].box);
    new ResizeObserver(size).observe(fig);
    new IntersectionObserver(([e]) => { on = e.isIntersecting; go(); }, { threshold: .15 }).observe(fig);
    document.addEventListener('visibilitychange', go);
    fig.addEventListener('click', () => { if (!begun) asked = true; });
    cv.addEventListener('webglcontextlost', () => { fig.classList.remove('turning'); ready = on = false; cv.remove(); });
    fig.preview = (from, t) => { ready = false; on = false; at = from; next = (from + 1) % POSES.length; paint(t); };
  };
  // Start once the page has loaded, or after 4 seconds if something else on it is still loading
  let called = false;
  const soon = ms => setTimeout(() => { if (!called) { called = true; init(); } }, ms);
  if (document.readyState === 'complete') soon(600); else { addEventListener('load', () => soon(600)); soon(4000); }
})();
