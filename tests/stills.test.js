// Photos are real ones, not frames of live video. A phone may hand them over sideways or mirrored, or not at all.
const { phone, assert, equal, apart } = require('./helper');
const inside = s => s.replace(/\}\s*$/, 'window.inner = () => ({ roll, fileOf, store, turns });\n}');
// A pretend phone: its photo is twice the size of the live picture, and turned. way: [quarter turns, mirrored], 'other', 'small', 'fail' or 'never'.
const real = () => {
  window.way = [0, false]; window.taken = 0;
  // One still picture, so that photos can be compared exactly.
  const m = navigator.mediaDevices, old = m.getUserMedia.bind(m); m.getUserMedia = async c => {
    const s = await old(c), v = Object.assign(document.createElement('video'), { muted: true, srcObject: s }); await v.play(); const p = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight }), k = Object.assign(document.createElement('canvas'), { width: p.width, height: p.height }), g = k.getContext('2d');
    p.getContext('2d').drawImage(v, 0, 0); s.getTracks().forEach(t => t.stop()); window.still = p; setInterval(() => g.drawImage(p, 0, 0), 30); return k.captureStream(30);
  };
  ImageCapture.prototype.takePhoto = async function () {
    window.taken++; if (window.way === 'fail') throw Error('no photo'); if (window.way === 'never') return new Promise(() => {});
    const v = window.still, [q, flip] = Array.isArray(window.way) ? window.way : [0, false], k = window.way === 'small' ? .5 : 2, W = v.width * k, H = v.height * k, c = document.createElement('canvas'), g = c.getContext('2d');
    [c.width, c.height] = q % 2 ? [H, W] : [W, H]; g.translate(c.width / 2, c.height / 2); g.rotate(-q * Math.PI / 2); if (flip) g.scale(-1, 1);
    if (window.way === 'other') { for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#fff' : '#123'; g.fillRect(-W / 2, -H / 2 + H * i / 40, W, H / 40); } } else g.drawImage(v, -W / 2, -H / 2, W, H);
    return new Promise(r => c.toBlob(r, 'image/jpeg', .95));
  };
};
const open = async o => { const t = await phone({ patch: { 'app.js': inside }, init: real, ...o }); await t.live(); await t.page.waitForTimeout(300); return t; };
// Takes a photo and compares it with the viewfinder: how far apart they are, upright and turned around. Then the photo's size.
const take = async (t, n) => {
  const look = () => t.page.evaluate(async () => { const s = inner().roll[0], dots = x => { const g = Object.assign(document.createElement('canvas'), { width: 12, height: 12 }).getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(x, 0, 0, 12, 12); return [...g.getImageData(0, 0, 12, 12).data]; }; return { live: dots(document.getElementById('finder')), photo: s && dots(await createImageBitmap(await inner().fileOf(s))), size: s && [s.w, s.h] }; });
  const { live } = await look(); await t.page.click('#shutter'); await t.shots(n); const { photo, size } = await look();
  const around = live.map((_, i) => live[(143 - (i >> 2)) * 4 + i % 4]); return { near: apart(live, photo), far: apart(around, photo), size };
};
const BIG = [1707, 2560], LIVE = [853, 1280];
module.exports = {
  'a real photo, handed over upright, sideways, upside down or mirrored: always the right way up': async () => {
    const t = await open(), { page } = t; let n = 0, worst = 0;
    for (const way of [[0, false], [1, false], [3, false], [2, false], [1, true]]) { await page.evaluate(w => { window.way = w; }, way); const r = await take(t, ++n); equal(r.size, BIG, 'size, turned ' + way); assert(r.near < 5 && r.near < r.far / 4, `the picture in the viewfinder, turned ${way}, got ${r.near.toFixed(1)} and ${r.far.toFixed(1)}`); worst = Math.max(worst, r.near); }
    equal(await page.evaluate(() => window.taken), 5, 'real photos'); await t.done(); return 'at most ' + worst.toFixed(1) + ' apart';
  },
  'zoomed in: the real photo shows the same part': async () => {
    const t = await open(), { page } = t; await page.evaluate(() => { window.way = [1, false]; }); await page.click('#lens button:last-child'); await page.waitForTimeout(300); const r = await take(t, 1); equal(r.size, [853, 1280], 'twice as many dots as the live picture'); assert(r.near < 5 && r.near < r.far / 4, `the same part, got ${r.near.toFixed(1)} and ${r.far.toFixed(1)}`); await t.done();
  },
  'a wrong, small or missing real photo: the live picture is used': async () => {
    const t = await open(), { page } = t; let n = 0;
    for (const way of ['other', 'small', 'fail', 'fail', 'fail']) { await page.evaluate(w => { window.way = w; }, way); const r = await take(t, ++n); equal(r.size, LIVE, 'size, ' + way); assert(r.near < 5, `the picture in the viewfinder, ${way}, got ${r.near.toFixed(1)}`); }
    equal(await page.evaluate(() => window.taken), 4, 'not tried again after failing twice'); await t.done();
  },
  'a real photo that never comes: the live picture, and no more waiting': async () => {
    const t = await open(), { page } = t; await page.evaluate(() => { window.way = 'never'; }); const a = Date.now(); equal((await take(t, 1)).size, LIVE, 'size'); const b = Date.now(); await take(t, 2); const c = Date.now(); assert(c - b < b - a - 2500, `quicker the next time, got ${b - a} and then ${c - b} ms`); equal(await page.evaluate(() => window.taken), 1, 'asked once'); await t.done(); return `${b - a} and then ${c - b} ms`;
  },
  'blurry little pictures from older versions become sharp': async () => {
    const t = await open({ patch: { 'app.js': s => inside(s).replace('SMALL = 480', 'SMALL = 240') } }), { page } = t; await page.click('#shutter'); await t.shots(1); t.server.patch['app.js'] = t.server.patch['app.js'].replace('SMALL = 240', 'SMALL = 480');
    await page.evaluate(async () => { for (const r of await navigator.serviceWorker?.getRegistrations() || []) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); }); await page.reload(); await t.live(); await t.shots(1);
    const width = () => page.evaluate(async () => { const i = document.querySelector('#shots img'); await i.decode(); return i.naturalWidth; }); equal(await width(), 240, 'before'); await page.click('#rollGo'); await t.wait(() => document.querySelector('#shots img').naturalWidth === 480);
    await page.reload(); await t.live(); await t.shots(1); equal(await width(), 480, 'kept'); await t.done();
  },
  'grain is as strong in the photo as in the viewfinder': async () => {
    const t = await open(), { page } = t;
    const r = await page.evaluate(() => { const grey = Object.assign(document.createElement('canvas'), { width: 64, height: 96 }), x = grey.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 64, 96); const lab = new Film.Lab(), W = 800, H = 1200;
      const spread = c => { const g = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); const d = g.getImageData(100, 100, 400, 400).data, v = []; for (let i = 1; i < d.length; i += 4) v.push(d[i]); const m = v.reduce((a, b) => a + b) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
      return [0, 2].map(size => { lab.look(Film.LOOKS.find(l => l.id === 'standard'), { grain: 2, size }); lab.draw(grey, W, H); const a = spread(lab.canvas); lab.take(grey); return [a, spread(lab.full(2688, 4032))]; }); });
    for (const [a, b] of r) assert(a / b < 1.35 && b / a < 1.35 && b > 1, 'about the same, got ' + JSON.stringify(r)); await t.done(); return JSON.stringify(r.map(p => p.map(v => +v.toFixed(1))));
  },
};
