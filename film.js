// The film looks. Each look is baked into a 33×33×33 colour table on the phone's processor, then the graphics chip
// applies it, with grain, vignette and the date stamp, to live video, photos and imported files alike.
const Film = (() => {
  // c: tone curve at 0, ¼, ½, ¾, 1.  sat: colour.  hue: {centre°: [shift°, colour×, lightness+]} in OKLab, where
  // 30 is red, 60 skin, 105 yellow, 145 green, 195 cyan, 255 blue, 325 magenta.  lo / mid / hi: tint of shadows / middle / highlights.
  const LOOKS = [
    // Measured from the same city scenes shot on an iPhone and a Fujifilm, then adjusted by eye for whites and skin.
    { id: 'downtown', name: 'Downtown', about: 'teal sky, warm stone', box: ['#1d6f86', '#f0b67a'], c: [.006, .158, .465, .72, .978], sat: 1.05, hue: { 30: [-2, 1, 0], 60: [-14, .9, -.015], 105: [-12, .84, -.04], 145: [-6, .86, -.02], 255: [-24, 1.16, -.05] }, lo: [-.003, .008], mid: [.008, .025], hi: [-.001, .008] },
    { id: 'standard', name: 'Standard', like: 'Provia', box: ['#1f7a4d', '#fff'], c: [0, .215, .5, .785, 1], sat: 1.08, hue: { 255: [0, 1.06, -.01] } },
    { id: 'vivid', name: 'Vivid', like: 'Velvia', box: ['#c8102e', '#ffd23f'], c: [0, .165, .48, .81, 1], sat: 1.38, hue: { 30: [0, .9, -.01], 60: [-1, .66, .01], 145: [3, 1.1, -.03], 255: [4, 1.1, -.05] } },
    { id: 'soft', name: 'Soft', like: 'Astia', box: ['#f4b8c0', '#5b1e2b'], c: [.01, .25, .535, .8, .995], sat: 1.1, hue: { 60: [-3, .88, .018], 30: [-1, .98, .01], 255: [0, 1.06, 0] }, hi: [.004, 0] },
    { id: 'chrome', name: 'Chrome', like: 'Classic Chrome', box: ['#8a8d86', '#fff'], c: [.008, .175, .47, .74, .97], sat: .74, hue: { 30: [5, .92, -.03], 105: [-5, .92, -.02], 145: [-14, .74, -.03], 195: [8, .95, -.03], 255: [-15, .96, -.055] }, lo: [-.003, -.006], hi: [.001, .009] },
    { id: 'negative', name: 'Negative', like: 'Classic Neg', box: ['#2f6f73', '#f6e7c8'], c: [.02, .165, .485, .8, .98], sat: .92, hue: { 30: [8, 1.14, -.045], 60: [3, 1, 0], 105: [-9, .9, 0], 145: [16, .72, -.05], 195: [0, .9, -.03], 255: [-20, .82, -.035] }, lo: [-.016, -.008], hi: [.007, .011] },
    { id: 'amber', name: 'Amber', like: 'Nostalgic Neg', box: ['#e08a1e', '#2a1605'], c: [.022, .215, .51, .775, .97], sat: 1.02, hue: { 30: [5, 1.02, 0], 60: [-7, .84, .012], 145: [-10, .9, 0], 255: [-12, .8, -.01] }, lo: [.006, .004], hi: [.009, .026] },
    { id: 'real', name: 'Real', like: 'Reala Ace', box: ['#dfe7ea', '#20424f'], c: [0, .19, .495, .785, .99], sat: .97, hue: { 60: [-2, .96, .006], 145: [4, .92, -.01], 255: [-4, .96, -.015] } },
    { id: 'cinema', name: 'Cinema', like: 'Eterna', box: ['#41506b', '#e7e2d6'], c: [.035, .255, .475, .695, .925], sat: .72, hue: { 30: [3, .96, 0], 145: [6, .86, 0], 255: [-8, .9, -.01] }, lo: [-.006, -.009], hi: [-.001, .007] },
    { id: 'bleach', name: 'Bleach', like: 'Eterna Bleach Bypass', box: ['#b9bdb6', '#111'], c: [0, .125, .46, .83, 1], sat: .36, hue: {}, lo: [-.004, -.004], hi: [-.002, .006] },
    { id: 'mono', name: 'Mono', like: 'Acros', box: ['#111', '#fff'], c: [.004, .18, .49, .8, 1], mono: [.28, .6, .12] },
    { id: 'monored', name: 'Mono red', like: 'Acros with a red filter', box: ['#111', '#ff5a4d'], c: [0, .165, .48, .81, 1], mono: [.78, .2, .02] },
    { id: 'sepia', name: 'Sepia', about: 'faded brown', box: ['#8b6239', '#fdeed2'], c: [.03, .22, .5, .77, .96], mono: [.3, .59, .11], lo: [.012, .026], mid: [.016, .046], hi: [.008, .034] },
  ];
  const TUNE = { ev: 0, warm: 0, tint: 0, high: 0, low: 0, colour: 0, grain: 1, vignette: 0 };   // ev −2…2, grain 0…3, the rest −5…5 or 0…5

  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const toLinear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, toGamma = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // A monotone curve through five evenly spaced points, so tones can never flip over.
  function curve(y) {
    const d = [0, 1, 2, 3].map(i => (y[i + 1] - y[i]) * 4), m = [d[0], ...[1, 2, 3].map(i => d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])), d[3]];
    return x => { const i = Math.min(3, Math.floor(clamp(x) * 4)), t = clamp(x) * 4 - i, u = 1 - t; return y[i] * (1 + 2 * t) * u * u + m[i] / 4 * t * u * u + y[i + 1] * t * t * (3 - 2 * t) + m[i + 1] / 4 * t * t * (t - 1); };
  }

  function bake(look, tune = TUNE, N = 33) {
    const out = new Uint8Array(N ** 3 * 4), t = { ...TUNE, ...tune }, c = look.c.slice();
    c[1] = clamp(c[1] - t.low * .016, c[0] + .01, c[2] - .03); c[0] = clamp(c[0] - t.low * .004, 0, .1);
    c[3] = clamp(c[3] + t.high * .016, c[2] + .03, c[4] - .01); c[4] = clamp(c[4] + Math.min(0, t.high) * .01, .8, 1);
    const tone = curve(c), gain = 2 ** t.ev, sat = (look.sat ?? 1) * (1 + t.colour * .09), lin = Float64Array.from({ length: N }, (_, i) => toLinear(i / (N - 1)));
    const wr = gain * (1 + t.warm * .035 + t.tint * .012), wg = gain * (1 - t.tint * .024), wb = gain * (1 - t.warm * .045 + t.tint * .012);
    const bands = Object.entries(look.hue || {}).map(([h, v]) => [+h, ...v]), [lo, mid, hi] = ['lo', 'mid', 'hi'].map(k => look[k] || [0, 0]);
    let p = 0;
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
      let R = lin[r] * wr, G = lin[g] * wg, B = lin[b] * wb;
      const over = Math.max(R, G, B);
      if (over > .8) { const k = (.8 + .2 * (1 - Math.exp(-(over - .8) / .2 * (t.ev > 0 || t.warm || t.tint ? 1 : 1.6)))) / over, f = smooth(1, 3, over); R = R * k + f * (k * over - R * k); G = G * k + f * (k * over - G * k); B = B * k + f * (k * over - B * k); }   // bright parts roll off instead of clipping
      if (look.mono) { R = G = B = R * look.mono[0] + G * look.mono[1] + B * look.mono[2]; }
      // the curve: mostly on brightness, partly per channel, which is how film gains colour with contrast
      const Y = .2126 * R + .7152 * G + .0722 * B, ty = toLinear(tone(toGamma(clamp(Y)))), k = Y > 1e-5 ? ty / Y : 0;
      const add = Y > 1e-5 ? 0 : ty, mix = .45, ch = v => toLinear(tone(toGamma(clamp(v)))) * mix + (v * k + add) * (1 - mix);
      R = ch(R); G = ch(G); B = ch(B);
      // OKLab, where hue and colour can be moved without changing brightness
      const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B), m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B), s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
      let L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, Z = .0259040371 * l + .7827717662 * m - .808675766 * s;
      let C = Math.hypot(A, Z), H = Math.atan2(Z, A) * 180 / Math.PI; if (H < 0) H += 360;
      if (!look.mono) {
        let dh = 0, mc = 1, dl = 0; const near = smooth(.015, .09, C);
        for (const [h0, sh, cm, li] of bands) { let d = Math.abs(H - h0); if (d > 180) d = 360 - d; const w = Math.exp(-((d / 30) ** 2)) * near; dh += sh * w; mc += (cm - 1) * w; dl += li * w; }
        C *= sat * mc; if (sat > 1) C = C < .2 ? C : .2 + (C - .2) * .8;
        L += dl; H = (H + dh) * Math.PI / 180; A = C * Math.cos(H); Z = C * Math.sin(H);
      }
      const dark = 1 - smooth(.12, .62, L), light = smooth(.5, .95, L) * (1 - smooth(.97, 1.02, L) * .5);
      const body = smooth(.1, .45, L) * (1 - smooth(.75, 1, L));
      A += lo[0] * dark + mid[0] * body + hi[0] * light; Z += lo[1] * dark + mid[1] * body + hi[1] * light;
      const l2 = (L + .3963377774 * A + .2158037573 * Z) ** 3, m2 = (L - .1055613458 * A - .0638541728 * Z) ** 3, s2 = (L - .0894841775 * A - 1.291485548 * Z) ** 3;
      out[p++] = clamp(toGamma(Math.max(0, 4.0767416621 * l2 - 3.3077115913 * m2 + .2309699292 * s2))) * 255 + .5;
      out[p++] = clamp(toGamma(Math.max(0, -1.2684380046 * l2 + 2.6097574011 * m2 - .3413193965 * s2))) * 255 + .5;
      out[p++] = clamp(toGamma(Math.max(0, -.0041960863 * l2 - .7034186147 * m2 + 1.707614701 * s2))) * 255 + .5;
      out[p++] = 255;
    }
    return out;
  }

  /* ---------- the date, in the orange segments of an old compact camera ---------- */
  const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
  const LINES = { a: [0, 0, 1, 0], b: [1, 0, 1, 1], c: [1, 1, 1, 2], d: [0, 2, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1], g: [0, 1, 1, 1] };
  function stamp(date) {
    const text = `'${String(date.getFullYear()).slice(2)} ${date.getMonth() + 1} ${date.getDate()}`, c = document.createElement('canvas'), g = c.getContext('2d'), u = 26;
    c.width = text.length * u * 1.75 + u; c.height = u * 3.4;
    g.lineCap = 'round'; g.lineWidth = u * .17; g.strokeStyle = '#ff9a3c'; g.shadowColor = '#ff4a00'; g.shadowBlur = u * .45;
    [...text].forEach((ch, i) => {
      const x = u * (.7 + i * 1.7), y = u * .7, gap = .13;
      if (ch === "'") { g.beginPath(); g.moveTo(x + u * .8, y); g.lineTo(x + u * .7, y + u * .45); g.stroke(); }
      for (const s of SEG[ch] || '') { const [x0, y0, x1, y1] = LINES[s], h = y0 === y1; g.beginPath(); g.moveTo(x + u * (x0 + (h ? gap : 0)), y + u * (y0 + (h ? 0 : gap))); g.lineTo(x + u * (x1 - (h ? gap : 0)), y + u * (y1 - (h ? 0 : gap))); g.stroke(); }
    });
    return c;
  }

  /* ---------- the graphics chip ---------- */
  const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
  const FRAG = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 o;
uniform sampler2D img, mark; uniform sampler3D lut; uniform vec4 crop, at; uniform vec2 size; uniform float mirror, grain, vig, seed, bw;
float hash(vec2 q){ vec3 a = fract(vec3(q.xyx) * .1031 + seed); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 q = vec2(mix(uv.x, 1. - uv.x, mirror), uv.y);
  vec3 c = texture(img, crop.xy + q * crop.zw).rgb;
  vec2 d = uv - .5; c *= 1. - vig * smoothstep(.12, .62, dot(d, d) * 1.25);
  c = texture(lut, clamp(c, 0., 1.) * (32. / 33.) + .5 / 33.).rgb;
  if (grain > 0.) {
    vec2 g = uv * size / (max(size.x, size.y) / 1500.);
    float y = dot(c, vec3(.3, .59, .11)), n = (noise(g) * .55 + noise(g * 2.03 + 17.) * .45 - .5) * 2.;
    vec3 tint = mix(vec3(noise(g * 1.3 + 41.), noise(g * 1.3 + 83.), noise(g * 1.3 + 127.)) - .5, vec3(0), bw);
    c += (n + tint * .35) * grain * (.35 + 2.6 * y * (1. - y));
  }
  vec2 s = (uv - at.xy) / at.zw;
  if (at.z > 0. && s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) { vec4 m = texture(mark, s); c = mix(c, m.rgb, m.a * .92); }
  o = vec4(c, 1.);
}`;

  class Lab {
    constructor(canvas = document.createElement('canvas')) {
      const g = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!g) throw Object.assign(Error('no webgl2'), { code: 'unsupported' });
      const prog = g.createProgram();
      for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(prog, s); }
      g.bindAttribLocation(prog, 0, 'p'); g.linkProgram(prog);
      if (!g.getProgramParameter(prog, g.LINK_STATUS) && !g.isContextLost()) throw Error(g.getProgramInfoLog(prog) || 'shader');
      g.useProgram(prog); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      const tex = (unit, kind) => { const x = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(kind, x); for (const k of ['WRAP_S', 'WRAP_T', 'WRAP_R']) g.texParameteri(kind, g['TEXTURE_' + k], g.CLAMP_TO_EDGE); g.texParameteri(kind, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(kind, g.TEXTURE_MAG_FILTER, g.LINEAR); return x; };
      tex(0, g.TEXTURE_2D); tex(1, g.TEXTURE_3D); tex(2, g.TEXTURE_2D);
      const loc = new Proxy({}, { get: (o, k) => o[k + '$'] ??= g.getUniformLocation(prog, k) });
      g.uniform1i(loc.img, 0); g.uniform1i(loc.lut, 1); g.uniform1i(loc.mark, 2);
      Object.assign(this, { canvas, g, loc, maxSize: g.getParameter(g.MAX_TEXTURE_SIZE) });
      this.look(LOOKS[0]); this.stamp(null);
    }
    look(look, tune = TUNE) {
      const { g, loc } = this, t = { ...TUNE, ...tune };
      g.activeTexture(g.TEXTURE1); g.texImage3D(g.TEXTURE_3D, 0, g.RGBA8, 33, 33, 33, 0, g.RGBA, g.UNSIGNED_BYTE, bake(look, t));
      g.uniform1f(loc.grain, [0, .045, .085, .135][t.grain] * (look.mono ? 1.15 : 1)); g.uniform1f(loc.vig, t.vignette * .11); g.uniform1f(loc.bw, look.mono ? 1 : 0);
    }
    stamp(date) {
      this.mark = date && stamp(date);
      if (this.mark) { const g = this.g; g.activeTexture(g.TEXTURE2); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.mark); }
    }
    // crop: [x, y, w, h] as parts of the picture, 0 to 1. The canvas is w × h pixels.
    draw(source, w, h, { crop = [0, 0, 1, 1], mirror = false, seed = .37 } = {}) {
      const { g, loc, canvas, mark } = this;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      g.viewport(0, 0, w, h); g.activeTexture(g.TEXTURE0);
      try { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, source); } catch { return false; }
      const mh = Math.min(w, h) * .062, mw = mark ? mh * mark.width / mark.height : 0, pad = Math.min(w, h) * .045;
      g.uniform4fv(loc.crop, crop); g.uniform2f(loc.size, w, h); g.uniform1f(loc.mirror, mirror ? 1 : 0); g.uniform1f(loc.seed, seed);
      g.uniform4f(loc.at, (w - mw - pad) / w, (h - mh - pad) / h, mw / w, mh / h);
      g.drawArrays(g.TRIANGLES, 0, 3); return true;
    }
  }

  // The biggest centred crop of a w × h picture with this shape (long side ÷ short side), then zoomed.
  function frame(w, h, ratio, zoom = 1) {
    const want = w >= h ? ratio : 1 / ratio, have = w / h, cw = (want < have ? want / have : 1) / zoom, ch = (want < have ? 1 : have / want) / zoom;
    return { crop: [(1 - cw) / 2, (1 - ch) / 2, cw, ch], w: cw * w, h: ch * h };
  }
  return { LOOKS, TUNE, Lab, bake, frame, stamp };
})();
