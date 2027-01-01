const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { phone, assert, equal, fixture, root, colours, thumbs, apart } = require('./helper');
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
  'Adjust never covers the picture, and everything in it can be reached': async () => {
    const t = await phone({ context: { viewport: { width: 320, height: 568 } } }), { page } = t; await t.live(); const box = () => page.evaluate(() => { const r = document.getElementById('finder').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }), before = await box();
    await page.click('#tuneGo'); await page.waitForTimeout(300); await t.shot('g-15-small-adjust'); equal(await box(), before, 'the same picture'); assert(await page.evaluate(() => document.getElementById('tune').getBoundingClientRect().top >= document.getElementById('finder').getBoundingClientRect().bottom - 1), 'nothing on top of it');
    for (const k of ['stamp', 'vignette']) await page.click(`#tools [data-tool=${k}]`); await page.fill('#dial', '5'); await page.click('#nameGo'); await page.fill('#recipeName', 'Short'); await page.click('#recipe .btn:not(.line)'); equal([await t.text('filmName'), await t.text('o-vignette')], ['Short', '+5'], 'saved as a new film'); await t.done();
  },
  'an opened photo on every film': async () => {
    const t = await phone({ patch: { 'app.js': s => s.replace('let tray, next = 0;', 'let tray, next = 0; window.small = () => tray;') } }), { page } = t; await t.live(); await page.setInputFiles('#file', fixture('photo.jpg')); await t.wait(() => document.body.className === 'editing'); await page.click('#allGo'); const all = await thumbs(page, '#wall'); await t.shot('g-16-edit-all'); equal(all.length, 19, 'films');
    const red = all.find(x => x[0] === 'vivid')[1], grey = all.find(x => x[0] === 'mono')[1], spread = a => a.reduce((n, v, i) => i % 3 ? n : Math.max(n, Math.abs(v - a[i + 2])), 0); assert(spread(red) > 60 && spread(grey) < 6, `the photo in colour and in black and white, got ${spread(red)} and ${spread(grey)}`); 
    // The small picture is the same as the real one.
    await page.click('#wall [data-film=vivid]'); await page.waitForTimeout(400); const real = (await colours(page, '#finder'))[0][1], off = apart(real, red); assert(off < 2, 'a true preview, off by ' + off);
    // The phone may take the graphics away while the app is in the background. The small pictures come back by themselves.
    const one = async () => (await thumbs(page, '#films [aria-selected=true]'))[0][1], row = await one(); await page.evaluate(() => { window.small().g.getExtension('WEBGL_lose_context').loseContext(); document.querySelectorAll('#films canvas').forEach(c => { c.width = c.width; }); }); await page.waitForTimeout(700);
    const again = apart(row, await one()); assert(Math.max(...row) > 60 && again < 1, 'previews after losing the graphics, off by ' + again);
    await page.click('#shutter'); await t.shots(1); await t.done(); return `preview within ${off.toFixed(1)}`;
  },
};
