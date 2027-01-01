// An iPhone asks for the camera again when it was turned off for a while. So Grainy should rarely turn it off, and ask for it once.
const { phone, assert, equal, fixture } = require('./helper');
// Counts how often the camera is asked for, and plays an iPhone that pauses it while the app is away: muted, and black.
const spy = () => {
  window.asked = 0; window.tracks = []; window.paused = false; const m = navigator.mediaDevices, old = m.getUserMedia.bind(m); m.getUserMedia = async c => { window.asked++; window.paused = false; const s = await old(c); window.tracks.push(...s.getVideoTracks()); return s; };
  Object.defineProperty(MediaStreamTrack.prototype, 'muted', { get() { return window.paused; } });
  const P = WebGL2RenderingContext.prototype, up = P.texImage2D; P.texImage2D = function (...a) { const v = a.at(-1); if (window.paused && v instanceof HTMLVideoElement) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').fillRect(0, 0, 1, 1); a[a.length - 1] = c; } return up.apply(this, a); };
  let away = false; Object.defineProperty(document, 'hidden', { get: () => away }); window.leave = yes => { away = yes; if (yes) window.paused = true; document.dispatchEvent(new Event('visibilitychange')); };
};
const open = async (iphone = true) => { const t = await phone({ iphone, init: spy }); await t.live(); await t.page.waitForTimeout(500); return t; };
const light = page => page.evaluate(() => { const g = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d'); g.drawImage(document.getElementById('finder'), 0, 0, 8, 8); return Math.round(g.getImageData(0, 0, 8, 8).data.reduce((n, v, i) => i % 4 < 3 ? n + v : n, 0) / 192); });
const state = page => page.evaluate(() => [window.asked, window.tracks.map(t => t.readyState).join()]);
module.exports = {
  'iPhone: leaving and coming back does not ask again, or show black': async () => {
    const t = await open(), { page } = t; equal(await state(page), [1, 'live'], 'asked once');
    for (let i = 0; i < 2; i++) { await page.evaluate(() => leave(true)); await page.waitForTimeout(300); assert(await light(page) > 50, 'no black while paused'); await page.evaluate(() => leave(false)); await page.waitForTimeout(500); assert(await light(page) > 50, 'no black while waking up'); await page.evaluate(() => { window.paused = false; }); await page.waitForTimeout(2600); }
    equal(await state(page), [1, 'live'], 'still asked once'); await page.click('#shutter'); await t.shots(1); await t.done();
  },
  'iPhone: a camera that stays paused is started again': async () => {
    const t = await open(), { page } = t; await page.evaluate(() => { leave(true); leave(false); }); await t.wait(() => window.asked === 2); await page.waitForTimeout(700); equal(await state(page), [2, 'ended,live'], 'a new one, and the old one is off'); assert(await light(page) > 50, 'a picture'); await t.done();
  },
  'iPhone: a photo taken while the camera is paused waits for it': async () => {
    const t = await open(), { page } = t; await page.evaluate(() => { window.paused = true; }); await page.click('#shutter'); await page.waitForTimeout(700); await page.evaluate(() => { window.paused = false; }); await t.shots(1);
    const mean = await page.evaluate(async () => { const i = document.querySelector('#last'); await i.decode(); const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); g.drawImage(i, 0, 0, 1, 1); return Math.max(...g.getImageData(0, 0, 1, 1).data.slice(0, 3)); }); assert(mean > 50, 'not black, got ' + mean); equal((await state(page))[0], 1, 'asked once'); await t.done();
  },
  'iPhone: opening a photo and going back does not ask again': async () => {
    const t = await open(), { page } = t; await page.setInputFiles('#file', fixture('photo.jpg')); await t.wait(() => document.body.className === 'editing'); await page.waitForTimeout(300); await page.click('#cancel'); await page.waitForTimeout(3000); equal(await state(page), [1, 'live'], 'asked once'); assert(await light(page) > 50, 'a picture'); await t.done();
  },
  'graphics that stop and come back: no restart': async () => {
    const t = await open(), { page } = t; await page.evaluate(() => { window.same = true; const x = document.getElementById('finder').getContext('webgl2').getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 400); }); await page.waitForTimeout(3200); equal([await page.evaluate(() => window.same), (await state(page))[0]], [true, 1], 'the same page, asked once'); assert(await light(page) > 50, 'a picture again'); await page.click('#shutter'); await t.shots(1); await t.done();
  },
  'other phones: the camera is off while the app is away': async () => {
    const t = await open(false), { page } = t; await page.evaluate(() => leave(true)); equal(await state(page), [1, 'ended'], 'off'); await page.evaluate(() => leave(false)); await t.wait(() => window.asked === 2); await page.waitForTimeout(600); equal(await state(page), [2, 'ended,live'], 'on again'); await t.done();
  },
};
