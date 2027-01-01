const { execFileSync } = require('child_process'), { phone, assert, equal } = require('./helper');
const probe = f => { const s = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', f])), v = s.streams.find(x => x.codec_type === 'video'), a = s.streams.find(x => x.codec_type === 'audio'); return { codec: v.codec_name, w: v.width, h: v.height, frames: +v.nb_read_frames, seconds: +s.format.duration, sound: a?.codec_name }; };
module.exports = {
  'record a video with sound, changing film partway': async () => {
    const t = await phone(), { page } = t; await t.live(); await page.check('#mVideo', { force: true }); await t.wait(() => /p$/.test(document.getElementById('view').dataset.size)); await page.waitForTimeout(500);
    await page.click('#shutter'); await t.wait(() => document.getElementById('info').textContent === '0:02'); await t.shot('g-5-record'); await page.click('#films [data-film=mono]'); await t.wait(() => document.getElementById('info').textContent === '0:03'); await page.click('#shutter'); await t.shots(1);
    await page.reload(); await t.live(); await t.shots(1); const [f] = await t.save(), v = probe(f); equal([v.codec, v.sound, (v.h / v.w).toFixed(1)], ['h264', 'aac', '1.8'], 'video'); assert(v.seconds > 2.5 && v.seconds < 5 && v.frames > 20, 'about 3 seconds, got ' + JSON.stringify(v)); await t.done(); return JSON.stringify(v);
  },
  'selfies: mirrored on screen, never in the recording': async () => {
    const t = await phone(), { page } = t; await t.live(); await page.click('#flip'); await page.waitForTimeout(800); await t.live();
    const draws = () => page.evaluate(() => new Promise(ok => { const p = Film.Lab.prototype, old = p.draw; p.draw = function (s, w, h, o) { p.draw = old; ok(!!o.mirror); return old.call(this, s, w, h, o); }; }));
    const css = () => page.evaluate(() => getComputedStyle(document.getElementById('finder')).transform);
    equal([await draws(), await css()], [true, 'none'], 'photo mode'); await page.check('#mVideo', { force: true }); await page.waitForTimeout(800); await t.live(); equal([await draws(), await css()], [false, 'matrix(-1, 0, 0, 1, 0, 0)'], 'video mode'); await t.done();
  },
  'timer counts down and can be stopped': async () => { const t = await phone(), { page } = t; await t.live(); await page.click('#timer'); await page.click('#shutter'); equal(await t.text('count'), '3', 'count'); await page.click('#shutter'); await page.waitForTimeout(3300); equal(await page.locator('#shots button').count(), 0, 'stopped'); await page.click('#shutter'); await t.shots(1); await t.done(); },
};
