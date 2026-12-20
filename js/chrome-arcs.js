/* VELTO · chrome-arcs.js : fond d'arcs chromés (WebGL), porté depuis le composant Chrome Arcs de Chartly en JS simple.
   Usage : VeltoArcs.mount(element, { tint:['#d9ab5f','#f7e6bd'], intensity:.8, interactive:false }) -> renvoie une fonction destroy().
   Sans WebGL ou avec animations réduites : l'élément reçoit la classe .arcs-fallback (dégradé CSS). */
(function () {
  'use strict';
  var LOOP = 10, TAU = Math.PI * 2, REF_W = 1179, VIEW_X = 590, VIEW_Y = 984, SWAY = 26, PULL = 0.42, MAX_PIXELS = 2560 * 1600;
  var VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;
  var FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec4 uView;   // view centre (reference px), reference px per device px, ring density
uniform vec3 uMotion; // outward flow (rings, 0..1), light shift (reference px), streak intensity
uniform mat3 uTint;   // maps the dispersed red, green, blue sheen to the tint colours
uniform float uSeed;

// Rings: circles about a centre far off to the lower right. Ring k sits at radius
// R0 - D1 * Q^(k - 1), so the bands widen by 7% per ring towards the centre, as in the reference.
const vec2 C = vec2(3777.39, 2674.21);
const float R0 = 6657.9;
const float D1 = 2264.66;
const float LNQ = 0.0670042;

float sq(float x) { return x * x; }

// Streak shape: white core width and each channel's outer and inner tail (band widths).
const float CORE = 0.24;
const vec2 TAIL_R = vec2(0.40033, 0.33513);
const vec2 TAIL_G = vec2(0.38067, 0.32096);
const vec2 TAIL_B = vec2(0.35736, 0.32278);
const float BLOOM = 2.2;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// The reference rings are not quite concentric: a small cubic nudge, frozen at the frame edge.
float nudge(vec2 p) {
  vec2 q = clamp(p, vec2(0.0), vec2(1179.0, 1967.0)) / 1000.0 - vec2(0.6, 1.0);
  float X = q.x, Y = q.y;
  return -0.01066 + Y * (-0.0588 + Y * (0.02479 + Y * 0.12054))
    + X * (0.00943 + Y * (0.08212 + Y * 0.05649)) + X * X * (0.06149 - 0.00377 * Y) - 0.01411 * X * X * X;
}

// Smooth lighting envelopes over the frame: log brightness as a quadratic in X, Y.
float envelope(vec2 q, float a, float bx, float by, float bxx, float byy, float bxy, float cap) {
  return exp(min(a + bx * q.x + by * q.y + bxx * q.x * q.x + byy * q.y * q.y + bxy * q.x * q.y, cap));
}

// Where the ring of radius ra crosses the line x = x0 + sx (y - 1000): its angle, and y.
vec2 meet(float ra, float x0, float sx) {
  float A = x0 - 1000.0 * sx - C.x;
  float a = sx * sx + 1.0, b = 2.0 * (A * sx - C.y), c = A * A + C.y * C.y - ra * ra;
  float y = (-b - sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a);
  return vec2(atan(y - C.y, x0 + sx * (y - 1000.0) - C.x), y);
}

float radius(float k) { return R0 - D1 * exp(LNQ * (k - 1.0)); }

// Thin-film dispersion: one lobe per channel, red a little further out than green, green than
// blue. Where they overlap the streak burns white; past it red lingers longest outside, blue
// inside, so the fringes deepen to amber and blue as they fade.
float lobe(float d, float outer, float inner) {
  return 1.0 * exp(-sq(d / CORE)) + 0.31106 * exp(-abs(d) / (d > 0.0 ? outer : inner));
}
vec3 sheen(float phi) {
  return vec3(
    16.614 * lobe(phi - 0.11247, TAIL_R.x, TAIL_R.y),
    16.018 * lobe(phi + 0.040111, TAIL_G.x, TAIL_G.y),
    16.169 * lobe(phi + 0.17831, TAIL_B.x, TAIL_B.y));
}

// Linear light of render band kp at fraction t across it (0 = outer edge). env: body, back
// edge, rim and streak brightness here.
vec3 band(float kp, float t, float th, float r, float w, float aa, vec4 env) {
  float m = uView.w, flow = uMotion.x;
  // Where this band sits now, in reference rings.
  float kc = 4.5 + (kp + 0.5 - flow - 4.5) / m;

  // Body: a tube reflecting a broad soft light. It brightens slowly from the outer edge and
  // drops into shadow past the crest.
  float crest = 0.46263 + 0.070742 * (kc - 4.0) - 0.0040818 * (degrees(th) + 150.0);
  float spread = t < crest ? max(0.38553 - 0.071703 * (kc - 4.0), 0.03) : 0.12301;
  vec3 col = vec3(env.x * exp(-sq((t - crest) / spread)));
  // A faint cool lift where the band turns under, before the next rim.
  col += env.y * exp(-sq((1.0 - t) / 0.16965)) * vec3(0.55, 0.7, 1.0);

  // The streak: an arch across the band whose apex sits where the band meets the light line.
  // phi is the distance from the arch in band widths, positive outside.
  float t0 = 0.26151 + 0.032207 * (kc - 4.5);
  float ta = meet(radius(4.5 + (kp + t0 - flow - 4.5) / m), 536.54 + uMotion.y, 0.014062).x;
  float u = (th - ta) * r / w;
  float dt = t - t0;
  float bend = dt < 0.0 ? 8.3036 : 3.5178 - 0.021064 * (kc - 4.5);
  float phi = (-u + bend * dt * dt - 0.37954) * (1.0471 - 0.14429 * (kc - 4.5));
  col += uTint * sheen(phi) * env.w;
  // The apex blooms: a soft warm white glow where the arch turns, as the lens catches it.
  col += BLOOM * env.w * exp(-sq((phi - 0.12) / 0.42) - sq(dt / 0.2)) * vec3(1.0, 0.9, 0.78);

  // Rim: a hairline along the outer edge, widened to the pixel so it never shimmers. It catches
  // its own long glint where it passes the light: white along the glint, then red off the
  // outer end and blue off the inner.
  float rw = sqrt(0.000144 + aa * aa * 0.35);
  float prof = 0.012 / rw * exp(-sq(t / rw));
  if (prof > 1e-4) {
    float rk = radius(4.5 + (kp - flow - 4.5) / m);
    vec2 g = meet(rk, 613.43 + uMotion.y, 0.0);
    float s = (th - g.x) * rk;
    float hl = max(137.51 + 0.37297 * (g.y - 1000.0), 10.0);
    float o = -s - hl, i = s - hl;
    vec3 glint = exp(-max(max(vec3(o - 20.938, o, o + 31.302), vec3(i + 20.938, i, i - 31.302)), 0.0) / 76.225);
    col += prof * (vec3(env.z) + uTint * (25.0 * env.w * glint));
  }
  return col;
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = uView.xy + (fc - 0.5 * uRes) * uView.z;
  vec2 d = p - C;
  float r = length(d);
  float th = atan(d.y, d.x);
  float gap = max(R0 - r, 1.0);
  float m = uView.w;
  float K = 4.5 + (1.0 + log(gap / D1) / LNQ + nudge(p) - 4.5) * m + uMotion.x;
  float w = gap * LNQ / m;
  float aa = uView.z / w;

  vec2 q = clamp(p, vec2(0.0), vec2(1179.0, 1967.0)) / 1000.0 - vec2(0.6, 1.0);
  float body = envelope(q, -3.7092, 2.4996, -4.3156, -4.975, -1.6414, 0.77581, 0.5);
  vec4 env = vec4(
    body,
    min(sqrt(body) * exp(-2.9914), 1.65),
    envelope(q, -9.7404, 26.18, -13.223, -19.901, -6.2186, 16.602, 1.0),
    envelope(q, -1.8032, -1.5862, -0.34234, -12.467, -1.9718, 7.467, 1.0) * uMotion.z
  );

  float kp = floor(K);
  float t = K - kp;
  vec3 col = band(kp, t, th, r, w, aa, env);
  // Analytic coverage across the band boundary: blend in the neighbour within half a pixel.
  if (t < aa * 0.5) col = mix(band(kp - 1.0, t + 1.0, th, r, w, aa, env), col, 0.5 + t / aa);
  else if (t > 1.0 - aa * 0.5) col = mix(band(kp + 1.0, t - 1.0, th, r, w, aa, env), col, 0.5 + (1.0 - t) / aa);

  // Filmic shoulder, then sRGB, then fine grain against banding in the deep blacks.
  col = encode(1.0 - exp(-col * 0.69504));
  col += (hash(fc + uSeed) - 0.5) * (3.0 / 255.0);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

  function compile(gl, type, s) { var o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; }
  function readColor(css, ctx) {
    var h = String(css).trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i);
    if (h) { var x = h[1].length === 3 ? h[1].replace(/./g, '$&$&') : h[1]; return [parseInt(x.slice(0, 2), 16) / 255, parseInt(x.slice(2, 4), 16) / 255, parseInt(x.slice(4, 6), 16) / 255]; }
    if (!ctx) return [.5, .5, .5];
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
    var p = ctx.getImageData(0, 0, 1, 1).data; return [p[0] / 255, p[1] / 255, p[2] / 255];
  }
  var lin = function (v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  function tintMatrix(tint, ctx) {
    if (!tint) return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    var warm = readColor(tint[0], ctx).map(lin), cool = readColor(tint[1], ctx).map(lin);
    var peak = Math.max.apply(null, warm.map(function (v, i) { return v + cool[i]; }).concat([1e-3])), s = Math.min(1, 1 / peak);
    var mid = warm.map(function (v, i) { return Math.max(0, 1 - s * (v + cool[i])); });
    return new Float32Array([].concat(warm.map(function (v) { return v * s; }), mid, cool.map(function (v) { return v * s; })));
  }
  function spring(s, target, dt, w) {
    var f = 1 + 2 * dt * w, oo = w * w, det = 1 / (f + dt * dt * oo);
    var x = (f * s.x + dt * s.v + dt * dt * oo * target) * det;
    s.v = (s.v + dt * oo * (target - s.x)) * det; s.x = x;
  }
  function viewScale(w, h) { var a = w / Math.max(h, 1); return a >= 1 ? (REF_W * Math.sqrt(a)) / w : REF_W / w; }

  function mount(root, opt) {
    opt = opt || {};
    var speed = opt.speed == null ? 1 : opt.speed, rings = opt.rings || 1, intensity = opt.intensity == null ? 1 : opt.intensity, interactive = !!opt.interactive;
    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    var gl = null;
    try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false }); } catch (e) {}
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!gl) { root.classList.add('arcs-fallback'); return function () {}; }
    var prog = gl.createProgram(), vs = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.add('arcs-fallback'); return function () {}; }
    root.appendChild(canvas); root.classList.add('arcs-on');
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var u = function (n) { return gl.getUniformLocation(prog, n); };
    var uRes = u('uRes'), uView = u('uView'), uMotion = u('uMotion'), uTint = u('uTint'), uSeed = u('uSeed');
    var probe = document.createElement('canvas'); probe.width = probe.height = 1;
    gl.uniformMatrix3fv(uTint, false, tintMatrix(opt.tint, probe.getContext('2d', { willReadFrequently: true })));

    var moving = !reduce && speed > 0, cw = 0, ch = 0, ref = 1, scale = 1, raf = 0, visible = true, last = -1, clock = 0, t0 = performance.now();
    var pointer = { x: 0, on: 0 }, shift = { x: 0, v: 0 }, hover = { x: 0, v: 0 };
    function resize() {
      var r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / Math.max(r.width * r.height, 1)));
      cw = Math.max(1, Math.round(r.width * dpr)); ch = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      scale = viewScale(r.width, r.height); ref = (scale * r.width) / cw; gl.viewport(0, 0, cw, ch); kick();
    }
    function frame(now) {
      raf = 0;
      var dt = last < 0 ? 0 : Math.min(Math.max(now - last, 0) / 1000, 1 / 20); last = now;
      if (moving) clock = ((now - t0) / 1000) * speed;
      var lap = (((clock / LOOP) % 1) + 1) % 1, on = interactive ? pointer.on : 0;
      spring(shift, on ? (pointer.x - 537) * PULL : 0, dt, 4); spring(hover, on, dt, 5);
      var sway = moving ? SWAY * Math.sin(TAU * lap) : 0;
      gl.uniform2f(uRes, cw, ch); gl.uniform4f(uView, VIEW_X, VIEW_Y, ref, Math.max(rings, 0.1));
      gl.uniform3f(uMotion, lap, sway + shift.x, intensity * (1 + 0.08 * Math.max(hover.x, 0)));
      gl.uniform1f(uSeed, moving ? Math.floor(clock * 30) % 97 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      var settled = Math.abs(shift.v) + Math.abs(hover.v) + Math.abs(hover.x - on) < 1e-3;
      if (visible && (moving || !settled)) raf = requestAnimationFrame(frame);
    }
    function kick() { if (visible && !raf) raf = requestAnimationFrame(frame); }
    var ro = new ResizeObserver(resize); ro.observe(canvas); resize();
    var io = new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) kick(); }); io.observe(canvas);
    function move(e) { var r = root.getBoundingClientRect(); pointer.x = VIEW_X + (e.clientX - r.left - r.width / 2) * scale; pointer.on = 1; kick(); }
    function leave() { pointer.on = 0; kick(); }
    if (interactive) { root.addEventListener('pointermove', move); root.addEventListener('pointerleave', leave); }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); root.classList.remove('arcs-on'); root.classList.add('arcs-fallback'); });
    kick();
    return function destroy() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      root.removeEventListener('pointermove', move); root.removeEventListener('pointerleave', leave);
      gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); gl.deleteBuffer(buf); canvas.remove();
    };
  }
  window.VeltoArcs = { mount: mount };
})();
