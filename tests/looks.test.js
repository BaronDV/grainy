// The colour tables themselves, without a browser.
const fs = require('fs'), path = require('path'), { assert, equal } = require('./helper');
const Film = new Function(fs.readFileSync(path.join(__dirname, '../film.js'), 'utf8') + '; return Film;')(), N = 33;
const bakes = Object.fromEntries(Film.LOOKS.map(l => [l.id, Film.bake(l)]));
const through = (id, rgb) => { const [r, g, b] = rgb.map(v => Math.round(v / 255 * (N - 1))), i = (b * N * N + g * N + r) * 4; return [...bakes[id].slice(i, i + 3)]; };
const lch = rgb => { const [r, g, b] = rgb.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b), A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, Z = .0259040371 * l + .7827717662 * m - .808675766 * s; return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, Z), (Math.atan2(Z, A) * 180 / Math.PI + 360) % 360]; };
const colour = Film.LOOKS.filter(l => !l.mono), snap = rgb => rgb.map(v => Math.round(Math.round(v / 255 * (N - 1)) / (N - 1) * 255));
module.exports = {
  'skin stays natural on every colour film': async () => {
    const worst = [0, 0];
    for (const skin of [[236, 196, 172], [212, 164, 136], [188, 140, 112], [148, 100, 76], [100, 68, 52]]) for (const l of colour) {
      const [, c0, h0] = lch(snap(skin)), [, c1, h1] = lch(through(l.id, skin)), turn = Math.abs(h1 - h0), more = c1 / c0; worst[0] = Math.max(worst[0], turn); worst[1] = Math.max(worst[1], more);
      assert(turn < 20 && more < 1.55, `natural skin on ${l.name} for ${skin}, got ${turn.toFixed(0)} degrees and ${more.toFixed(2)} times the colour`);
    }
    return `at most ${worst[0].toFixed(0)} degrees and ${worst[1].toFixed(2)} times the colour`;
  },
  'Downtown: teal sky, warm grey, deeper shadows, clean white': async () => {
    const sky = lch(through('downtown', [136, 176, 232])), before = lch(snap([136, 176, 232])), grey = through('downtown', [128, 128, 128]), dark = lch(through('downtown', [64, 64, 64]))[0], white = through('downtown', [255, 255, 255]);
    assert(sky[2] < before[2] - 20 && sky[1] > .04, 'a teal sky, got ' + sky); assert(grey[0] > grey[2] + 12, 'a warm grey, got ' + grey); assert(dark < lch(snap([64, 64, 64]))[0] - .03, 'deeper shadows, got ' + dark); assert(Math.min(...white) > 236, 'a clean white, got ' + white);
  },
  'recipes: warm greys, creamy whites, each one different': async () => {
    const all = Film.LOOKS.filter(l => l.tune); equal(all.map(l => l.name), ['Warm 800', 'Last Summer', 'Cinematic Gold', 'Summer Chrome', 'Urban 1600', 'Cuban Neg'], 'recipes');
    for (const l of all) { const white = through(l.id, [255, 255, 255]), grey = through(l.id, [128, 128, 128]); assert(grey[0] > grey[2] + 4 && white[0] > white[2] + 8 && Math.min(...white) > 220, `a warm grey and a creamy white on ${l.name}, got ${grey} and ${white}`); }
    const cards = [[128, 128, 128], [136, 176, 232], [90, 130, 60], [190, 50, 40], [212, 164, 136], [40, 40, 44]], far = (a, b) => cards.reduce((d, c) => { const x = through(a, c), y = through(b, c); return d + Math.hypot(...x.map((v, i) => v - y[i])); }, 0) / cards.length; let close = [99];
    for (const a of all) for (const b of Film.LOOKS) if (a !== b) { const d = far(a.id, b.id); if (d < close[0]) close = [d, a.name, b.name]; } assert(close[0] > 6, 'films you can tell apart, got ' + close); return `closest pair: ${close[1]} and ${close[2]}, ${close[0].toFixed(0)} apart`;
  },
  'tones never flip over': async () => { for (const l of Film.LOOKS) for (let i = 1, last = -1; i < N; i++) { const k = (i * N * N + i * N + i) * 4, y = bakes[l.id][k] * .2126 + bakes[l.id][k + 1] * .7152 + bakes[l.id][k + 2] * .0722; assert(y >= last - .5, `brighter stays brighter on ${l.name}`); last = y; } },
};
