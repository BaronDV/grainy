// The film looks. Each look is baked into a 33×33×33 colour table on the phone's processor, then the graphics chip
// applies it, with grain, vignette and the date stamp, to live video, photos and imported files alike.
const Film = (() => {
  // c: tone curve at 0, ¼, ½, ¾, 1.  sat: colour.  hue: {centre°: [shift°, colour×, lightness+]} in OKLab, where
  // 30 is red, 60 skin, 105 yellow, 145 green, 195 cyan, 255 blue, 325 magenta.  lo / mid / hi: tint of shadows / middle / highlights.
  // deep: how much strong colours darken, [all, blues again].  tune: where this film's own sliders start.
  const LOOKS = [
    // Recipes shared online, matched by eye and by measuring their makers' sample photos.
    { id: 'warm800', name: 'Warm 800', about: 'Portra 800 recipe, Fuji X Weekly', box: ['#e6cf9c', '#3b2c14'], c: [.014, .15, .465, .765, .975], sat: .96, hue: { 30: [-2, 1.08, -.03], 60: [3, .9, 0], 105: [-2, .95, -.02], 145: [-14, .86, -.055], 195: [0, .85, -.02], 255: [-22, .68, -.01] }, lo: [0, .008], mid: [.002, .02], hi: [-.003, .022], deep: [.03, .015], tune: { grain: 1, size: 1, glow: 3 } },
    { id: 'lastsummer', name: 'Last Summer', about: 'recipe by Emadeluca89', box: ['#c8410b', '#fff'], c: [0, .13, .46, .785, .98], sat: 1.1, hue: { 30: [6, 1.12, -.03], 60: [2, .84, 0], 105: [-8, .95, 0], 145: [10, .85, -.05], 195: [-4, .9, -.03], 255: [-10, .86, -.02] }, lo: [0, .004], mid: [.008, .017], hi: [.007, .017], deep: [.03, .04], tune: { grain: 1, size: 0, glow: 0 } },
    { id: 'gold', name: 'Cinematic Gold', about: 'recipe by Gr.scha', box: ['#d3a043', '#211605'], c: [.014, .15, .47, .795, .99], sat: 1.02, hue: { 30: [8, 1.08, -.02], 60: [3, .86, 0], 105: [-10, .98, 0], 145: [6, .75, -.04], 195: [0, .95, -.03], 255: [-6, 1.08, -.04] }, lo: [-.004, .006], mid: [.009, .022], hi: [.008, .022], tune: { grain: 1, size: 0, glow: 2 } },
    { id: 'summerchrome', name: 'Summer Chrome', about: 'recipe by Osanbilgi', box: ['#8fcdc8', '#5a2015'], c: [.02, .19, .48, .755, .955], sat: 1.05, hue: { 30: [6, 1.1, -.02], 60: [1, .88, 0], 105: [-2, 1, 0], 145: [-16, .85, -.03], 195: [-4, .95, -.01], 255: [-32, .78, -.01] }, lo: [.002, .01], mid: [.007, .024], hi: [-.004, .018], deep: [.03, .02], tune: { grain: 1, size: 1, glow: 4 } },
    { id: 'urban1600', name: 'Urban 1600', about: 'Superia 1600 recipe, giuseppearts', box: ['#24504f', '#f0e6d6'], c: [.012, .135, .42, .75, .965], sat: .86, hue: { 30: [4, 1.16, -.04], 60: [1, .98, 0], 105: [-4, .85, 0], 145: [18, .66, -.05], 195: [4, 1, -.03], 255: [-15, .9, -.02] }, lo: [-.012, .003], mid: [-.004, .01], hi: [.005, .017], deep: [0, .03], tune: { grain: 1, size: 0, glow: 4 } },
    { id: 'cubanneg', name: 'Cuban Neg', about: 'recipe by Osanbilgi', box: ['#6e3209', '#f7c878'], c: [.008, .122, .44, .77, .98], sat: 1.08, hue: { 30: [8, 1.08, -.03], 60: [2, .71, 0], 105: [-12, 1, 0], 145: [-4, .8, -.05], 195: [0, .9, -.03], 255: [-12, .92, -.02] }, lo: [.008, .015], mid: [.012, .029], hi: [.008, .014], deep: [.03, .03], tune: { grain: 1, size: 1, glow: 4 } },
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
  const TUNE = { ev: 0, warm: 0, tint: 0, high: 0, low: 0, colour: 0, grain: 1, size: 0, glow: 0, vignette: 0 };   // ev −2…2, grain 0…3, its size 0…2, the rest −5…5 or 0…5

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
    const bands = Object.entries(look.hue || {}).map(([h, v]) => [+h, ...v]), [lo, mid, hi, deep] = ['lo', 'mid', 'hi', 'deep'].map(k => look[k] || [0, 0]);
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
        const blue = Math.abs(H - 245); dl -= smooth(.05, .2, C) * (deep[0] + deep[1] * Math.exp(-((blue / 40) ** 2)));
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
uniform sampler2D img, mark, haze; uniform sampler3D lut; uniform vec4 crop, at; uniform vec2 size; uniform float mirror, grain, big, glow, vig, seed, bw;
float hash(vec2 q){ vec3 a = fract(vec3(q.xyx) * .1031 + seed); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
// The picture at a point. Made smaller, as in the viewfinder, each dot is the average of four, or edges look jagged.
vec3 see(vec2 q){ vec2 at = crop.xy + q * crop.zw, px = crop.zw / size * .25; if (crop.w * float(textureSize(img, 0).y) < size.y * 1.3) return texture(img, at).rgb;
  return (texture(img, at + px).rgb + texture(img, at - px).rgb + texture(img, at + vec2(px.x, -px.y)).rgb + texture(img, at + vec2(-px.x, px.y)).rgb) * .25; }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 q = vec2(mix(uv.x, 1. - uv.x, mirror), uv.y);
  vec3 c = see(q);
  if (glow > 0.) { vec3 h = texture(haze, vec2(q.x, 1. - q.y)).rgb; c = sqrt(mix(c * c, h * h, glow)); }   // like a mist filter: some of the light spreads
  vec2 d = uv - .5; c *= 1. - vig * smoothstep(.12, .62, dot(d, d) * 1.25);
  float n = float(textureSize(lut, 0).x); c = texture(lut, clamp(c, 0., 1.) * ((n - 1.) / n) + .5 / n).rgb;
  if (grain > 0.) {
    float cell = max(size.x, size.y) / 2400. * big;   // fine, like real film. Finer than the screen can show, it looks fainter.
    vec2 g = uv * size / max(cell, 1.);
    float y = dot(c, vec3(.3, .59, .11)), speck = (noise(g) * .55 + noise(g * 2.03 + 17.) * .45 - .5) * 2.;
    vec3 tint = mix(vec3(noise(g * 1.3 + 41.), noise(g * 1.3 + 83.), noise(g * 1.3 + 127.)) - .5, vec3(0), bw);
    c += (speck + tint * .14) * grain * min(1., .25 + .75 * cell) * (.35 + 2.6 * y * (1. - y));
  }
  vec2 s = (uv - at.xy) / at.zw;
  if (at.z > 0. && s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) { vec4 m = texture(mark, s); c = mix(c, m.rgb, m.a * .92); }
  o = vec4(c, 1.);
}`;

  // A small blurred copy of the picture for the glow: one pass across, one down. Squared, so light adds up as it does in a lens.
  const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D img; uniform vec4 crop; uniform vec2 along, across;
void main(){
  vec3 sum = vec3(0); float all = 0.;
  for (int i = -10; i <= 10; i++) for (int j = 0; j < 4; j++) { float w = exp(-float(i * i) / 32.); vec3 c = texture(img, crop.xy + uv * crop.zw + along * float(i) + across * (float(j) - 1.5) * .25).rgb; sum += c * c * w; all += w; }
  o = vec4(sqrt(sum / all), 1.);
}`;

  const STRIP = 512;
  class Lab {
    constructor(canvas = document.createElement('canvas')) {
      const g = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!g) throw Object.assign(Error('no webgl2'), { code: 'unsupported' });
      const make = frag => {
        const prog = g.createProgram(), loc = new Proxy({}, { get: (o, k) => o[k + '$'] ??= g.getUniformLocation(prog, k) });
        for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, frag]]) { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(prog, s); }
        g.bindAttribLocation(prog, 0, 'p'); g.linkProgram(prog);
        if (!g.getProgramParameter(prog, g.LINK_STATUS) && !g.isContextLost()) throw Error(g.getProgramInfoLog(prog) || 'shader');
        return { prog, loc };
      };
      const blur = make(BLUR), { prog, loc } = make(FRAG); g.useProgram(prog);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      const tex = (unit, kind) => { const x = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(kind, x); for (const k of ['WRAP_S', 'WRAP_T', 'WRAP_R']) g.texParameteri(kind, g['TEXTURE_' + k], g.CLAMP_TO_EDGE); g.texParameteri(kind, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(kind, g.TEXTURE_MAG_FILTER, g.LINEAR); return x; };
      const mist = () => ({ key: '', both: [0, 1].map(() => ({ t: tex(3, g.TEXTURE_2D), f: g.createFramebuffer() })) }), img = tex(0, g.TEXTURE_2D); tex(2, g.TEXTURE_2D);
      g.uniform1i(loc.img, 0); g.uniform1i(loc.lut, 1); g.uniform1i(loc.mark, 2); g.uniform1i(loc.haze, 3);
      Object.assign(this, { canvas, g, prog, loc, blur, tex, img, mist: mist(), little: mist(), kept: new Map(), maxSize: g.getParameter(g.MAX_TEXTURE_SIZE) });
      this.look(LOOKS[0]); this.stamp(null);
    }
    // With a key, a smaller colour table is kept for that film, so many films can take turns quickly.
    look(look, tune, key = '') {
      const { g, loc } = this, t = { ...TUNE, ...look.tune, ...tune }, sign = JSON.stringify(t), N = key ? 17 : 33;
      let table = this.kept.get(key); g.activeTexture(g.TEXTURE1);
      if (!table) this.kept.set(key, table = { t: this.tex(1, g.TEXTURE_3D) }); else g.bindTexture(g.TEXTURE_3D, table.t);
      if (table.sign !== sign || !key && table.look !== look) { g.texImage3D(g.TEXTURE_3D, 0, g.RGBA8, N, N, N, 0, g.RGBA, g.UNSIGNED_BYTE, bake(look, t, N)); table.sign = sign; table.look = look; }
      if (!key) this.now = [look, t];
      g.uniform1f(loc.grain, [0, .045, .085, .135][t.grain] * (look.mono ? 1.15 : 1)); g.uniform1f(loc.big, 1 + t.size * .45); g.uniform1f(loc.glow, this.glow = t.glow * .07); g.uniform1f(loc.vig, t.vignette * .11); g.uniform1f(loc.bw, look.mono ? 1 : 0);
    }
    stamp(date) {
      this.mark = date && stamp(date);
      if (this.mark) { const g = this.g; g.activeTexture(g.TEXTURE2); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.mark); }
    }
    room({ t, f }, w, h) { const { g } = this; g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); }
    spread(w, h, crop, mist = this.mist) {
      const { g, blur: { prog, loc } } = this, [a, b] = mist.both, k = 240 / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
      g.activeTexture(g.TEXTURE3);
      if (mist.key !== W + 'x' + H) { mist.key = W + 'x' + H; this.room(a, W, H); this.room(b, W, H); }
      g.useProgram(prog); g.viewport(0, 0, W, H);
      g.bindTexture(g.TEXTURE_2D, null); g.bindFramebuffer(g.FRAMEBUFFER, a.f); g.uniform1i(loc.img, 0); g.uniform4fv(loc.crop, crop); g.uniform2f(loc.along, crop[2] / W, 0); g.uniform2f(loc.across, 0, crop[3] / H); g.drawArrays(g.TRIANGLES, 0, 3);
      g.bindTexture(g.TEXTURE_2D, a.t); g.bindFramebuffer(g.FRAMEBUFFER, b.f); g.uniform1i(loc.img, 3); g.uniform4f(loc.crop, 0, 1, 1, -1); g.uniform2f(loc.along, 0, 1 / H); g.uniform2f(loc.across, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3);
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindTexture(g.TEXTURE_2D, b.t); g.useProgram(this.prog);
    }
    take(source) { const { g } = this; g.activeTexture(g.TEXTURE0); try { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, source); return true; } catch { return false; } }
    rest() { const { g, canvas } = this; canvas.width = canvas.height = 1; g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, null); }   // a full-size picture takes a lot of memory
    // Shrink the loaded picture into a w × h target, averaging, so fine detail doesn't flicker.
    shrink(to, w, h, [x, y, cw, ch], mirror) {
      const { g, blur: { prog, loc } } = this; g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, null); g.useProgram(prog); g.bindFramebuffer(g.FRAMEBUFFER, to.f); g.viewport(0, 0, w, h); g.uniform1i(loc.img, 0);
      g.uniform4f(loc.crop, mirror ? x + cw : x, y + ch, mirror ? -cw : cw, -ch); g.uniform2f(loc.along, cw / w / 8, 0); g.uniform2f(loc.across, 0, ch / h); g.drawArrays(g.TRIANGLES, 0, 3);
    }
    target(w, h) { const { g } = this, x = { t: this.tex(3, g.TEXTURE_2D), f: g.createFramebuffer() }; if (w) this.room(x, w, h); return x; }
    // The loaded picture, shrunk to 24 × 24 dots.
    peek(crop) {
      const { g } = this, N = 24, to = this.dots ??= this.target(N, N), b = new Uint8Array(N * N * 4); this.shrink(to, N, N, crop); g.readPixels(0, 0, N, N, g.RGBA, g.UNSIGNED_BYTE, b); g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(this.prog);
      return b;
    }
    // Is the loaded picture nothing but black? An iPhone's camera sometimes hands over an empty picture.
    black(crop) { return this.peek(crop).every((v, i) => i % 4 === 3 || v < 4); }
    // The same picture on many films, as small w × h images: put(number, image) gets them one by one. films: [{ look, tune }].
    // Works beside the canvas, from the picture already loaded unless there is a new source.
    sheet(source, films, w, h, { crop, mirror }, put) {
      const { g, loc } = this, across = Math.max(1, Math.min(films.length, Math.floor(2048 / w))), W = w * across, H = h * Math.ceil(films.length / across), own = this.now;
      if (source && !this.take(source)) return false;
      const s = this.small ??= { one: this.target(), all: this.target(), image: null };
      g.activeTexture(g.TEXTURE3);
      if (s.image?.width !== w || s.image.height !== h) { this.room(s.one, w, h); s.image = new ImageData(w, h); }
      if (s.W !== W || s.H !== H) { this.room(s.all, W, H); s.W = W; s.H = H; s.bytes = new Uint8Array(W * H * 4); }
      this.shrink(s.one, w, h, crop, mirror);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, s.one.t); this.spread(w, h, [0, 0, 1, 1], this.little);
      g.bindFramebuffer(g.FRAMEBUFFER, s.all.f); g.uniform4f(loc.crop, 0, 0, 1, 1); g.uniform2f(loc.size, w, h); g.uniform1f(loc.mirror, 0); g.uniform4f(loc.at, 0, 0, 0, 0);
      films.forEach(({ look, tune }, i) => { this.look(look, tune, look.id); g.uniform1f(loc.grain, 0); g.viewport(i % across * w, Math.floor(i / across) * h, w, h); g.drawArrays(g.TRIANGLES, 0, 3); });
      g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, s.bytes);
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.img); this.look(...own);
      if (g.isContextLost()) return false;
      films.forEach((f, i) => { for (let r = 0; r < h; r++) { const from = ((Math.floor(i / across) * h + h - 1 - r) * W + i % across * w) * 4; s.image.data.set(s.bytes.subarray(from, from + w * 4), r * w * 4); } put(i, s.image); });   // the graphics chip counts rows from the bottom
      return true;
    }
    aim(w, h, { crop = [0, 0, 1, 1], mirror = false, seed = .37 }) {
      const { g, loc, mark } = this, mh = Math.min(w, h) * .062, mw = mark ? mh * mark.width / mark.height : 0, pad = Math.min(w, h) * .045;
      if (this.glow) this.spread(w, h, crop);
      g.uniform4fv(loc.crop, crop); g.uniform2f(loc.size, w, h); g.uniform1f(loc.mirror, mirror ? 1 : 0); g.uniform1f(loc.seed, seed);
      g.uniform4f(loc.at, (w - mw - pad) / w, (h - mh - pad) / h, mw / w, mh / h);
    }
    // crop: [x, y, w, h] as parts of the picture, 0 to 1. The canvas is w × h pixels.
    draw(source, w, h, how = {}) {
      const { g, canvas } = this; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (!this.take(source)) return false;
      this.aim(w, h, how); g.viewport(0, 0, w, h); g.drawArrays(g.TRIANGLES, 0, 3); return true;
    }
    // The picture that is already loaded, at any size, on an ordinary canvas. Made in strips, so a 12 MP photo needs little graphics memory.
    full(w, h, how = {}) {
      const { g } = this, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), o = c.getContext('2d', { alpha: false, willReadFrequently: true }), S = Math.min(STRIP, h), to = this.target(w, S);
      if (!o) throw Error('out of memory');
      const bytes = new Uint8Array(w * S * 4), image = new ImageData(w, S), line = w * 4; g.bindTexture(g.TEXTURE_2D, null); this.aim(w, h, how); g.bindFramebuffer(g.FRAMEBUFFER, to.f);
      let bad = '';
      for (let y = 0; y < h && !bad; y += S) {   // from the bottom up, as the graphics chip counts
        const n = Math.min(S, h - y), top = h - y - n, mid = [w >> 1, n >> 1]; g.viewport(0, -y, w, h); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, w, n, g.RGBA, g.UNSIGNED_BYTE, bytes);
        for (let r = 0; r < n; r++) image.data.set(bytes.subarray((n - 1 - r) * line, (n - r) * line), r * line);
        o.putImageData(image, 0, top, 0, 0, w, n);
        const was = (mid[1] * w + mid[0]) * 4; if (o.getImageData(mid[0], top + mid[1], 1, 1).data.some((v, i) => Math.abs(v - image.data[was + i]) > 3)) bad = 'out of memory';   // a canvas with no memory stays empty and says nothing
      }
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(to.f); g.deleteTexture(to.t);
      if (g.isContextLost()) bad = 'graphics stopped'; for (let n = 0, e; n < 9 && (e = g.getError()); n++) if (e === g.OUT_OF_MEMORY) bad = 'out of memory';
      if (bad) { c.width = c.height = 0; throw Error(bad); }
      return c;
    }
  }

  // The biggest centred crop of a w × h picture with this shape (long side ÷ short side), then zoomed.
  function frame(w, h, ratio, zoom = 1) {
    const want = w >= h ? ratio : 1 / ratio, have = w / h, cw = (want < have ? want / have : 1) / zoom, ch = (want < have ? 1 : have / want) / zoom;
    return { crop: [(1 - cw) / 2, (1 - ch) / 2, cw, ch], w: cw * w, h: ch * h };
  }
  return { LOOKS, TUNE, Lab, bake, frame, stamp };
})();
