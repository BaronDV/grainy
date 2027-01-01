const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { phone, assert, equal, fixture, root } = require('./helper');
const probe = f => { const s = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', f])).streams, v = s.find(x => x.codec_type === 'video'); return [v.codec_name, v.width, v.height, +v.nb_read_frames, s.find(x => x.codec_type === 'audio')?.codec_name]; };
module.exports = {
  'develop a photo and videos from the phone': async () => {
    const t = await phone(), { page } = t; await t.live();
    await page.setInputFiles('#file', fixture('photo.jpg')); await t.wait(() => document.body.className === 'editing'); await page.click('#films [data-film=amber]'); await page.waitForTimeout(400); await t.shot('g-6-edit'); await page.click('#shutter'); await t.shots(1); await t.live();
    await page.setInputFiles('#file', fixture('wide.mp4')); await t.wait(() => document.body.className === 'editing'); await page.waitForTimeout(300); await page.click('#shutter'); await t.shots(2); await t.live();
    await page.setInputFiles('#file', fixture('turned.mov')); await t.wait(() => document.body.className === 'editing'); await page.waitForTimeout(300); await page.click('#shutter'); await t.shots(3); await t.live();
    const files = await t.save(); const got = files.map(probe).map(x => x.slice(0, 3).concat(x[0] === 'h264' ? x.slice(3) : [])).sort(); equal(got, [['h264', 1280, 720, 90, 'aac'], ['h264', 720, 1280, 90, 'aac'], ['mjpeg', 768, 512]], 'files');
    if (process.env.SHOTS) for (const f of files) if (probe(f)[0] === 'h264') execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1', '-i', f, '-frames:v', '1', `${process.env.SHOTS}/g-dev-${probe(f)[1]}.png`]);
    await t.done();
  },
  'a junk file, and Cancel': async () => { const t = await phone(), { page } = t; await t.live(); await page.setInputFiles('#file', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no') }); await t.wait(() => /could not be opened/.test(document.getElementById('note').textContent)); await page.setInputFiles('#file', fixture('photo.jpg')); await t.wait(() => document.body.className === 'editing'); await page.click('#cancel'); await t.live(); equal(await page.locator('#shots button').count(), 0, 'nothing kept'); await t.done(); },
  'no permission, no camera': async () => {
    const t = await phone({ init: () => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; } }); await t.wait(() => !document.getElementById('say').hidden); equal(await t.text('sayTitle'), 'Grainy needs your camera', 'title'); await t.shot('g-7-denied');
    await t.page.setInputFiles('#file', fixture('photo.jpg')); await t.wait(() => document.body.className === 'editing'); await t.page.click('#shutter'); await t.shots(1); await t.done();
  },
  'opens offline, fits small and sideways screens': async () => {
    const t = await phone(), { page } = t; await t.live(); await page.evaluate(() => navigator.serviceWorker.ready); await t.wait(() => !!navigator.serviceWorker.controller); await t.context.setOffline(true); await page.reload(); await t.live(); await t.context.setOffline(false);
    for (const [name, width, height] of [['small', 320, 568], ['side', 760, 360], ['desk', 1200, 800]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(400); await t.shot('g-8-' + name); equal(await page.evaluate(() => { const r = [...document.querySelectorAll('#plate > :not([hidden]):not(input)')].map(e => e.getBoundingClientRect()).sort((a, b) => a.left - b.left); return r.slice(1).filter((x, i) => x.left < r[i].right - .5).length; }), 0, 'overlaps in the top row, ' + name); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#plate > :not([hidden]):not(input), #shutter, #tuneGo')].every(e => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.left >= 0; })), 'everything on screen at ' + name); }
    await t.done();
  },
  'the preview stays visible behind Adjust on a short phone': async () => {
    const t = await phone({ context: { viewport: { width: 320, height: 568 } } }), { page } = t; await t.live(); await page.click('#tuneGo'); await page.waitForTimeout(400); const b = await page.screenshot();
    const bright = await page.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const k = i.naturalWidth / 320, x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); x.drawImage(i, 122 * k, 75 * k, 76 * k, 70 * k, 0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[0]; }, b.toString('base64')); assert(bright > 50, 'a picture above the sheet, brightness ' + bright);
    await page.fill('#recipeName', 'Short'); await page.click('#recipe .btn'); equal(await t.text('filmName'), 'Short', 'the last control can be reached'); await t.done();
  },
  'film names read well on every film colour': async () => {
    const t = await phone(), { page } = t; await t.live();
    const low = await page.evaluate(() => { const lum = c => { const [r, g, b] = c.match(/\d+/g).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b + .05; }; return [...document.querySelectorAll('#films button')].map(b => { b.click(); const s = getComputedStyle(b), a = lum(s.backgroundColor), c = lum(s.color); return [b.textContent, +(Math.max(a, c) / Math.min(a, c)).toFixed(1)]; }).filter(x => x[1] < 4.5); });
    equal(low, [], 'films that are hard to read'); await t.done();
  },
};
