// Safari's engine, as far as Linux has it: the film looks, the roll and the screens. The camera and Photos on a real
// iPhone still need a person. Skipped where that engine isn't installed.
const fs = require('fs'), { phone, equal, assert, fixture, pixels, thumbs, apart } = require('./helper'), engine = process.env.SAFARI_AS || 'webkit';
module.exports = {
  'develop a photo, keep it, reopen, save': async () => {
    if (engine === 'webkit' && !fs.existsSync(require('playwright').webkit.executablePath())) return 'skipped, not installed here';
    const t = await phone({ engine, iphone: true, allow: /./, init: () => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; } }), { page } = t;
    await t.wait(() => !document.getElementById('say').hidden); await page.setInputFiles('#file', fixture('photo.jpg')); await t.wait(() => document.body.className === 'editing'); await page.click('#allGo'); const all = await thumbs(page, '#wall'), of = id => all.find(x => x[0] === id)[1]; assert(all.length === 19 && apart(of('vivid'), of('mono')) > 8 && apart(of('cubanneg'), of('urban1600')) > 3, 'a different small picture for each film'); await page.click('#wall [data-film=mono]'); await page.waitForTimeout(300); await page.click('#shutter'); await t.shots(1);
    await page.reload(); await t.shots(1); await page.click('#rollGo'); await page.click('#saveAll'); await t.wait(() => /Done, if you chose/.test(document.getElementById('rollText').textContent));
    const [w, h, spread, range] = await page.evaluate(async () => { const b = await createImageBitmap(window.shared[0][0]), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data; let s = 0, lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { s = Math.max(s, Math.abs(d[i] - d[i + 2])); lo = Math.min(lo, d[i + 1]); hi = Math.max(hi, d[i + 1]); } return [b.width, b.height, s, hi - lo]; });
    equal([w, h], [768, 512], 'size'); assert(spread < 14 && range > 180, `a real black and white photo, got ${spread} and ${range}`);
    const glow = await pixels(page, { glow: 4 }); assert(glow[0] > 200 && glow[1] > 15 && glow[2] > 15 && glow[3] < 6 && glow[4] < 6, 'glow beside the white square and nowhere else, got ' + glow);
    const can = await page.evaluate(() => [window.MediaRecorder && ['video/mp4', 'video/webm'].filter(t => MediaRecorder.isTypeSupported(t)), 'VideoEncoder' in window].join(' ')); await t.done(); return `(video tools: ${can})`;
  },
};
