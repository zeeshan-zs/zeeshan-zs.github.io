/* Hero figure: one person, five roles. Between poses the figure spins up into a whirlwind of
   their own colours, then snaps out as the next role. Drawn with WebGL 2; without it, on slow
   graphics, or with reduced motion, the standing photo simply stays in place. */
(() => {
  const fig = document.querySelector('[data-poses]');
  if (!fig || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Order follows a full turn: front, facing right, side, (back), facing left, front
  // box: left, top, right, bottom of the person inside the 2:3 frame
  const POSES = [
    { name: 'stand', role: 'Marketer', box: [.231, .013, .765, .992] },
    { name: 'laptop', role: 'Developer', box: [.114, .163, .940, .992] },
    { name: 'camera', role: 'Creative', box: [.176, .048, .824, .992] },
    { name: 'read', role: 'Strategist', box: [.184, .033, .752, .992] },
    { name: 'write', role: 'Copywriter', box: [.159, .165, .781, .992] }
  ];
  const VIEWS = ['right', 'back', 'left'];
  const HOLD = 2700;
  const PAD = { x: .42, top: .16, foot: .05 }; // room around the frame for the whirlwind

  const vert = `#version 300 es
  in vec2 a; out vec2 q; void main(){ q = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

  // Units: heights of the frame. x is 0 at the centre, y is 0 at the feet and 1 at the top.
  const tornado = `#version 300 es
  precision highp float;
  in vec2 q; out vec4 o;
  uniform sampler2D A, B, R, K, L;   // from, to, right side, back, left side
  uniform vec4 view;                 // canvas in frame units: x0, y0, width, height
  uniform float t, spin, lite;       // t: 0 to 1 through the change
  const float PI = 3.14159265, ASPECT = 2. / 3., FOOT = .008;

  float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float noise(float x){ float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
  vec4 at(sampler2D s, vec2 p){
    vec2 u = vec2(p.x / ASPECT + .5, 1. - p.y);
    if (u.x <= 0. || u.x >= 1. || u.y <= 0. || u.y >= 1.) return vec4(0.);
    return texture(s, u);
  }
  vec4 side(float n, vec2 p){ // the four sides, in turning order, slightly soft
    vec2 u = vec2(p.x / ASPECT + .5, 1. - p.y);
    n = mod(n, 4.);
    return n < 1. ? textureLod(B, u, 3.) : n < 2. ? textureLod(R, u, 1.5) : n < 3. ? textureLod(K, u, 1.5) : textureLod(L, u, 1.5);
  }
  // A person, with speed blur. wide squeezes them as they turn away
  vec4 person(int which, vec2 p, float wide, float blur){
    if (blur < .002 && which < 2) return which == 0 ? at(A, vec2(p.x / wide, p.y)) : at(B, vec2(p.x / wide, p.y));
    vec4 c = vec4(0.); float j = hash(gl_FragCoord.x * .37 + gl_FragCoord.y * 1.93) - .5;
    for (int i = 0; i < 14; i++) {
      vec2 u = vec2((p.x + ((float(i) + j) / 13. - .5) * blur) / wide, p.y);
      c += which == 0 ? at(A, u) : which == 1 ? at(B, u) : which == 2 ? at(R, u) : which == 3 ? at(K, u) : at(L, u);
    }
    return c / 14.;
  }
  void main(){
    vec2 p = view.xy + q * view.zw;
    if (t <= 0.) { o = at(A, p); return; }

    // Swirl: climbs from the feet, then unwraps from the head down
    float up = smoothstep(0., 1., (t - .20) / .16 - p.y * .85);
    float off = smoothstep(0., 1., (t - .60) / .13 - (1. - p.y) * .85);
    float swirl = up * (1. - off);

    // Wind up: crouch and twist the other way. Landing: overshoot, then settle like a spring
    float crouch = smoothstep(0., .11, t) * (1. - smoothstep(.11, .24, t));
    float land = max(0., t - .70);
    float ring = t > .70 ? exp(-land * 15.) * cos(land * 46.) : 0.;
    float tall = 1. - crouch * .07 + ring * .10;
    float slim = 1. + crouch * .06 - ring * .13;
    vec2 g = vec2(p.x, (p.y - FOOT) / tall + FOOT);
    g.x += crouch * .05 * g.y * g.y - ring * .05 * g.y * g.y;

    // The person: from, a glimpse of each side as they turn, to
    float speed = smoothstep(.12, .34, t) * (1. - smoothstep(.62, .80, t));
    vec4 body;
    float s = t;
    float blur = speed * .11;
    if (s < .17) body = person(0, g, slim * mix(1., .62, smoothstep(.12, .17, s)), blur);
    else if (s < .25) body = person(2, g, mix(.8, 1.05, (s - .17) / .08), blur + .012);
    else if (s < .33) body = person(3, g, mix(.7, 1., (s - .25) / .08), blur + .02);
    else if (s < .41) body = person(4, g, 1., blur + .03);
    else if (s < .60) body = person(3, g, .8, .16);
    else if (s < .655) body = person(4, g, 1., .07);
    else body = person(1, g, slim * mix(.55, 1., smoothstep(.655, .72, s)), blur * .8);

    // The whirlwind: a tapering column, spun from the colours of the person inside it
    float y = clamp((p.y + .015) / 1.05, 0., 1.);
    float grow = smoothstep(.18, .42, t) * (1. - smoothstep(.62, .80, t) * .5);
    float radius = mix(.035, .235, pow(y, .72)) * mix(.75, 1.1, grow);
    radius *= 1. + .10 * sin(y * 17. - spin * 1.7) + .07 * (noise(y * 46. + spin * 3.) - .5);
    float axis = (.030 * sin(y * 5.2 - spin * .8) + .012 * sin(y * 11. + spin * 1.3)) * grow;
    float d = (p.x - axis) / radius;
    vec4 wind = vec4(0.);
    if (abs(d) < 1. && p.y > -.02 && p.y < 1.05) {
      float around = asin(d) / PI;                      // -.5 to .5 across the front
      float helix = p.y + around * .085;                // bands lean as they wrap
      vec4 c = vec4(0.);
      float j = hash(dot(gl_FragCoord.xy, vec2(.0671, .1173))) - .5;
      for (int i = 0; i < 12; i++) {
        float k = ((float(i) + j) / 11. - .5) * .42;
        float turn = around + k + spin * .32;
        float n = floor(mod(turn * 2., 4.));
        c += side(n, vec2((fract(turn * 2.) - .5) * .24, clamp(helix * .955 + .012, .012, .955)));
      }
      vec3 rgb = mix(vec3(.16, .27, .45), c.rgb / max(c.a, .01), smoothstep(.02, .45 * 12., c.a));
      float strand = noise(helix * 95. + noise(around * 5. + spin * 2.) * 2.4);
      float ribbon = noise(helix * 26. - spin * .9 + around * 1.4);
      rgb *= .62 + .62 * ribbon;
      rgb = mix(rgb, vec3(.35, .68, .99), smoothstep(.80, .97, strand) * .75);
      rgb = mix(rgb, vec3(1.), smoothstep(.93, 1., strand) * .55);
      rgb *= mix(1., .52, pow(abs(d), 3.));
      rgb += vec3(.02, .24, .50) * pow(abs(d), 7.) * (1. - lite * .5);
      float edge = 1. - smoothstep(.80 + .16 * noise(helix * 60. + spin * 4.), 1., abs(d));
      float ends = smoothstep(-.02, .015, p.y) * (1. - smoothstep(-.05, .012, p.y - .955 - .05 * sqrt(1. - d * d) - .03 * noise(p.x * 26. + spin * 5.)));
      float a = edge * ends;
      wind = vec4(rgb * a, a);
    }
    vec4 c = mix(body, wind, swirl);

    // Loose lines of light orbiting the column, dimmer when they pass behind
    float reach = smoothstep(.16, .40, t) * (1. - smoothstep(.62, .90, t));
    vec4 glow = vec4(0.);
    vec3 blue = mix(vec3(.345, .682, .988), vec3(.02, .39, .73), lite);
    for (int i = 0; i < 9; i++) {
      float f = float(i), h = (f + .5) / 9.;
      float wide = (mix(.07, .27, pow(h, .7)) + .035 * hash(f + 3.)) * (1. + 1.1 * smoothstep(.62, .90, t));
      float x = (p.x - axis) / wide;
      if (abs(x) > 1.) continue;
      float depth = sqrt(1. - x * x), ph = spin * (2.3 + hash(f) * .9) + f * 2.4;
      for (int z = 0; z < 2; z++) {
        float front = z == 0 ? 1. : -1.;
        float line = h + .035 * sin(f * 1.7 + spin * .6) - front * depth * wide * .20 + x * wide * .16;
        float w = .0016 + .0014 * hash(f + 9.);
        float ink = 1. - smoothstep(w, w + .0022, abs(p.y - line));
        float ang = atan(front * depth, x), tail = fract((ph - ang) / (2. * PI));
        ink *= pow(1. - tail, 2.2) * reach * (z == 0 ? .95 : .4 * (1. - c.a));
        glow = max(glow, vec4(blue, 1.) * ink);
      }
    }
    o = c * (1. - glow.a) + glow;
  }`;

  // Shared by the two particle programs: when each spot of the figure breaks away, and when it lands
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
    return u.x <= 0. || u.x >= 1. || u.y <= 0. || u.y >= 1. ? vec4(0.) : texture(s, u);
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

  // Sliced spin: the figure is cut into rings that turn one after another
  const slices = `#version 300 es
  precision highp float;
  in vec2 q; out vec4 o;
  uniform sampler2D A, B, R, K, L; uniform vec4 view; uniform float t, lite;
  const float N = 20., PI = 3.14159265;
  float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  vec4 at(sampler2D s, vec2 p){
    vec2 u = vec2(p.x * 1.5 + .5, 1. - p.y);
    return u.x <= 0. || u.x >= 1. || u.y <= 0. || u.y >= 1. ? vec4(0.) : textureLod(s, u, 0.);
  }
  vec4 face(float n, vec2 p){ return n < .5 ? at(A, p) : n < 1.5 ? at(R, p) : n < 2.5 ? at(K, p) : n < 3.5 ? at(L, p) : at(B, p); }
  float turnAt(float i, out float busy){
    float wait = (1. - i / N) * .36 + mod(i, 2.) * .055 + hash(i + 2.) * .03;   // top first, neighbours out of step
    float s = clamp((t - wait) / .54, 0., 1.);
    busy = smoothstep(0., .12, s) * (1. - smoothstep(.74, 1., s));
    float e = s < .5 ? 4. * s * s * s : 1. - pow(-2. * s + 2., 3.) / 2.;
    return e + .035 * sin(clamp((s - .62) / .38, 0., 1.) * PI) ;                     // a touch past, then back
  }
  vec4 ring(float i, vec2 p, out float busy){
    float turn = turnAt(i, busy) * 4., n = clamp(floor(turn + .5), 0., 4.);
    float ang = (turn - n) * PI * .5, wide = max(cos(ang), .3);
    float drift = busy * (mod(i, 2.) * 2. - 1.) * .022;                          // rings slide apart as they turn
    float x = (p.x - drift - sin(ang) * .045) / wide;
    float blur = busy * .030;
    vec4 c = vec4(0.);
    for (int j = 0; j < 7; j++) c += face(n, vec2(x + (float(j) / 6. - .5) * blur, p.y));
    c /= 7.;
    c.rgb *= mix(1., .72 + .38 * cos(ang * 1.6), busy);
    return c;
  }
  void main(){
    vec2 p = view.xy + q * view.zw;
    if (t <= 0.) { o = at(A, p); return; }
    vec3 blue = mix(vec3(.345, .682, .988), vec3(.02, .39, .73), lite);
    float i = floor(clamp(p.y, 0., .9999) * N), v = p.y * N - i, busy, other;
    vec4 c = ring(i, p, busy);
    // The cut: a dark gap with a lit blue edge, open only while the ring is moving
    float gap = busy * .13, low = smoothstep(gap - .03, gap + .01, v);
    float edge = busy * (1. - smoothstep(.0, .075, abs(v - gap - .03)));
    vec4 cap = ring(i, vec2(p.x, (i + .16) / N), other);
    c *= mix(1., low, step(.001, busy));
    float line = edge * smoothstep(.25, .75, cap.a);
    c = c * (1. - line) + vec4(blue, 1.) * line;
    // Thin rings of light that travel with each turning slice
    float arc = busy * step(mod(i, 3.), .5), w = .20 + .05 * hash(i), x = p.x / w;
    if (abs(x) < 1. && arc > 0.) {
      float dep = sqrt(1. - x * x), y0 = (i + .5) / N, sp = t * 22. + i;
      for (int z = 0; z < 2; z++) {
        float f = z == 0 ? 1. : -1.;
        float g = 1. - smoothstep(.0011, .0032, abs(p.y - y0 + f * dep * .022));
        g *= pow(1. - fract((sp - atan(f * dep, x)) / 6.2831853), 2.4) * arc * (z == 0 ? .95 : .4 * (1. - c.a));
        c = c * (1. - g) + vec4(blue, 1.) * g;
      }
    }
    o = c;
  }`;

  const EFFECTS = {
    particles: { frag: dissolve, turn: 2100, flip: .62, flying: true },
    slices: { frag: slices, turn: 1700, flip: .52 },
    tornado: { frag: tornado, turn: 1500, flip: .64 }
  };
  const picked = new URLSearchParams(location.search).get('turn');
  const fx = EFFECTS[picked] || EFFECTS.tornado, TURN = fx.turn;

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

  let prog, u, at = 0, next = 0, begun = 0, since = 0, on = false, ready = false, busy = false, spun = 0, asked = false;
  const build = async () => {
    prog = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, fx.frag]]) {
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
    u = Object.fromEntries(['A', 'B', 'R', 'K', 'L', 'view', 't', 'spin', 'lite'].map(n => [n, gl.getUniformLocation(prog, n)]));
    ['A', 'B', 'R', 'K', 'L'].forEach((n, i) => gl.uniform1i(u[n], i));
    gl.uniform4f(u.view, -(1 / 3) * (1 + 2 * PAD.x), -PAD.foot, (2 / 3) * (1 + 2 * PAD.x), 1 + PAD.top + PAD.foot);
    return true;
  };
  const size = () => {
    const w = fig.clientWidth, h = fig.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(w * (1 + 2 * PAD.x) * d), H = Math.round(h * (1 + PAD.top + PAD.foot) * d);
    if (!W || (cv.width === W && cv.height === H)) return;
    cv.width = W; cv.height = H; gl.viewport(0, 0, W, H);
    if (ready) paint(begun ? (performance.now() - begun) / TURN : 0);
  };
  const paint = t => {
    [tex[at], tex[next], tex[5], tex[6], tex[7]].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.uniform1f(u.t, t >= 1 ? 0 : t); gl.uniform1f(u.spin, spun + t * 26);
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
    next = (at + 1) % POSES.length; begun = now; asked = false;
    hug([.15, .02, .85, .992]); sel.dispatchEvent(new Event('nudge'));
  };
  const step = now => {
    if (!on || document.hidden) { busy = false; return; }
    if (begun) {
      const t = (now - begun) / TURN;
      if (t > fx.flip && fig.dataset.role !== POSES[next].name) {
        fig.dataset.role = POSES[next].name; hug(POSES[next].box);
        tag.dispatchEvent(new CustomEvent('role', { detail: POSES[next].role }));
      }
      if (t >= 1) { at = next; begun = 0; since = now; spun += 26; paint(0); } else paint(Math.max(.0001, t));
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
    // Time a small whirlwind frame before loading the poses. Too slow at full size: keep the photo
    const dot = new Uint8Array(4), trial = () => { paint(.45); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); };
    cv.width = cv.height = 256; gl.viewport(0, 0, 256, 256); trial();
    const began = performance.now(); trial(); trial();
    const full = fig.clientWidth * fig.clientHeight * 2.2 * Math.min(devicePixelRatio || 1, 2) ** 2;
    if ((performance.now() - began) / 2 / 65536 * full > 120) return;
    const w = small ? 520 : 800;
    try {
      const all = await Promise.all([...POSES.map(p => load(`${base}${p.name}-${w}.webp`)), ...VIEWS.map(v => load(`${base}${v}-320.webp`))]);
      for (const im of all) { if (fx.flying && swarms.length < POSES.length) swarms.push(swarm(im)); tex.push(upload(im)); im.close(); await new Promise(k => setTimeout(k, 20)); } // one at a time
    } catch (e) { return; } // a missing picture leaves the photo in place
    if (fx.flying) flight();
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
  // PREVIEW ONLY: switch between the transitions. Remove before publishing
  if (location.hostname === 'localhost') {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;z-index:90;left:50%;top:76px;transform:translateX(-50%);display:flex;gap:4px;padding:5px;border-radius:99px;background:#16181c;font:500 14px Geist,sans-serif;white-space:nowrap';
    [['particles', 'Particles'], ['slices', 'Sliced spin'], ['tornado', 'Tornado']].forEach(([k, n]) => {
      const a = document.createElement('a'); a.href = `?turn=${k}`; a.textContent = n;
      a.style.cssText = `padding:9px 16px;border-radius:99px;text-decoration:none;color:#fff;background:${fx === EFFECTS[k] ? '#0563bb' : 'none'}`; bar.append(a);
    });
    document.body.append(bar);
  }

  const soon = () => setTimeout(init, 600);
  if (document.readyState === 'complete') soon(); else addEventListener('load', soon);
})();
