// What a phone short of memory does to the app: graphics stop, pictures come back empty, storage is cut off. No photo may be lost or black.
const { phone, assert, equal } = require('./helper');
const inside = s => s.replace(/\}\s*$/, 'window.inner = () => ({ lab, dark, roll, db, fileOf });\n}');
// Camera pictures arrive black, for every canvas or for all but the first one made (the viewfinder).
const black = () => { window.blackFor = ''; const P = WebGL2RenderingContext.prototype, old = P.texImage2D; let first; P.texImage2D = function (...a) { first ??= this; const v = a.at(-1); if (v instanceof HTMLVideoElement && (window.blackFor === 'all' || window.blackFor === 'others' && this !== first)) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.fillRect(0, 0, c.width, c.height); a[a.length - 1] = c; } return old.apply(this, a); }; };
const open = async init => { const t = await phone({ patch: { 'app.js': inside }, init }); await t.live(); return t; };
// Every photo in the roll, read back from storage: its size and how bright it is.
const photos = page => page.evaluate(async () => { const out = []; for (const s of inner().roll) { s.blob = null; const i = await createImageBitmap(await inner().fileOf(s)), g = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d'); g.drawImage(i, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; out.push([i.width, i.height, Math.round(d.reduce((n, v, k) => k % 4 < 3 ? n + v : n, 0) / 768)]); } return out; });
const whole = (list, n, size = [853, 1280]) => { equal(list.map(p => p.slice(0, 2)), Array(n).fill(size), 'sizes'); assert(list.every(p => p[2] > 60), 'no black photo, got ' + JSON.stringify(list)); };
const lose = which => `inner().${which}.g.getExtension('WEBGL_lose_context').loseContext()`;
const empty = (page, times) => page.evaluate(times => { const old = HTMLCanvasElement.prototype.toBlob; let n = 0; HTMLCanvasElement.prototype.toBlob = function (f, ...a) { return this.width !== this.height && n++ < times ? f(null) : old.call(this, f, ...a); }; }, times);
module.exports = {
  'an iPhone that gives black the second time it is asked: the photo is what was in the viewfinder': async () => {
    const t = await open(black), { page } = t; await page.evaluate(() => { window.blackFor = 'others'; }); for (let i = 0; i < 3; i++) await page.click('#shutter'); await t.shots(3); whole(await photos(page), 3); await t.done();
  },
  'the camera itself goes black for a moment: the photo waits for a picture': async () => {
    const t = await open(black), { page } = t; await page.evaluate(() => { window.blackFor = 'all'; }); await page.waitForTimeout(150); await page.click('#shutter'); await page.waitForTimeout(400); await page.evaluate(() => { window.blackFor = ''; }); await t.shots(1); whole(await photos(page), 1);
    // With a covered camera there is nothing to wait for. It is taken, and it says so.
    await page.evaluate(() => { window.blackFor = 'all'; }); await page.waitForTimeout(150); await page.click('#shutter'); await t.shots(2); assert(/all black/.test(await t.text('note')), 'says so'); await t.done();
  },
  'a photo made in strips is exactly the picture on screen': async () => {
    const t = await phone({ patch: { 'film.js': s => s.replace('STRIP = 512', 'STRIP = 77') } }), { page } = t; await t.live();
    const off = await page.evaluate(async () => {
      const src = Object.assign(document.createElement('canvas'), { width: 600, height: 400 }), x = src.getContext('2d'); for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${i * 37 % 360} 80% ${20 + i * 13 % 60}%)`; x.fillRect(i * 71 % 600, i * 53 % 400, 60, 40); }
      const lab = new Film.Lab(), how = { crop: [.1, .05, .8, .9], seed: .5 }; lab.look(Film.LOOKS.find(l => l.id === 'cubanneg'), { grain: 3, vignette: 4 }); lab.stamp(new Date(2027, 0, 1)); lab.draw(src, 480, 360, how);
      const read = c => { const g = Object.assign(document.createElement('canvas'), { width: 480, height: 360 }).getContext('2d'); g.drawImage(c, 0, 0); return g.getImageData(0, 0, 480, 360).data; }, a = read(lab.canvas), b = read(lab.full(480, 360, how)); let most = 0, sum = 0; a.forEach((v, i) => { most = Math.max(most, Math.abs(v - b[i])); sum += v; }); return [most, sum > 1e6];
    }); assert(off[0] <= 1 && off[1], 'the same, got ' + off); await t.done();
  },
  'no picture comes back: tried again, then smaller, then says why': async () => {
    const t = await open(), { page } = t; await empty(page, 1); await page.click('#shutter'); await t.shots(1); whole(await photos(page), 1);
    await empty(page, 2); await page.click('#shutter'); await t.shots(2); const list = await photos(page); equal(list[0].slice(0, 2), [512, 768], 'smaller'); assert(list[0][2] > 60, 'not black'); assert(/smaller/.test(await t.text('note')), 'says so');
    t.problems.length = 0; await empty(page, 99); await page.click('#shutter'); await t.wait(() => /could not be taken \(no picture\)/.test(document.getElementById('note').textContent)); t.problems.length = 0; await t.done();
  },
  'graphics stop while a photo is being stored: it is still there after the restart': async () => {
    const t = await open(), { page } = t; const again = page.waitForNavigation({ timeout: 15000 }); await page.click('#shutter'); await page.evaluate(lose('lab')); await again; await t.live(); await t.shots(1); whole(await photos(page), 1); await t.done();
  },
  'storage is cut off: photos are still kept': async () => {
    const t = await open(), { page } = t; await page.evaluate(async () => (await inner().db()).close()); await page.click('#shutter'); await t.shots(1); assert(!/keep a copy/.test(await t.text('note')), 'no warning'); await page.reload(); await t.live(); await t.shots(1); whole(await photos(page), 1); await t.done();
  },
  'five quick taps: five good photos': async () => {
    const t = await open(), { page } = t; for (let i = 0; i < 5; i++) { await page.click('#shutter'); await page.waitForTimeout(50); } await t.shots(5); whole(await photos(page), 5); await t.done();
  },
};
