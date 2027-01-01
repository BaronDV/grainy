// What a phone short of memory does to the app: graphics stop, pictures come back empty, storage is cut off. No photo may be lost or black.
const { phone, assert, equal } = require('./helper');
const inside = s => s.replace(/\}\s*$/, 'window.inner = () => ({ lab, dark, roll, db, fileOf });\n}');
const open = async () => { const t = await phone({ patch: { 'app.js': inside } }); await t.live(); return t; };
// Every photo in the roll, read back from storage: its size and how bright it is.
const photos = page => page.evaluate(async () => { const out = []; for (const s of inner().roll) { s.blob = null; const i = await createImageBitmap(await inner().fileOf(s)), g = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d'); g.drawImage(i, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; out.push([i.width, i.height, Math.round(d.reduce((n, v, k) => k % 4 < 3 ? n + v : n, 0) / 768)]); } return out; });
const whole = (list, n, size = [853, 1280]) => { equal(list.map(p => p.slice(0, 2)), Array(n).fill(size), 'sizes'); assert(list.every(p => p[2] > 60), 'no black photo, got ' + JSON.stringify(list)); };
const lose = which => `inner().${which}.g.getExtension('WEBGL_lose_context').loseContext()`;
const empty = (page, times) => page.evaluate(times => { const old = HTMLCanvasElement.prototype.toBlob; let n = 0; HTMLCanvasElement.prototype.toBlob = function (f, ...a) { return this.width > 240 && n++ < times ? f(null) : old.call(this, f, ...a); }; }, times);
module.exports = {
  'graphics stop between two photos: the next one is not black': async () => {
    const t = await open(), { page } = t; await page.click('#shutter'); await t.shots(1); equal(await page.evaluate(() => inner().dark.canvas.width), 1, 'lets go of the memory after a photo'); await page.evaluate(lose('dark')); await page.click('#shutter'); await t.shots(2); whole(await photos(page), 2); await t.done();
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
