const { execFileSync, spawnSync } = require('child_process'), { phone, assert, equal, pixels } = require('./helper');
const probe = f => { const s = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', f])), v = s.streams.find(x => x.codec_type === 'video'), a = s.streams.find(x => x.codec_type === 'audio'); return { codec: v.codec_name, w: v.width, h: v.height, frames: +v.nb_read_frames, seconds: +s.format.duration, sound: a?.codec_name }; };
// Average colour of a picture or a video's second frame, as [r, g, b].
const mean = f => [...spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-frames:v', '1', '-vf', 'scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
module.exports = {
  'glow spreads light in the right place, and only when asked': async () => {
    const t = await phone(), { page } = t; await t.live(); const off = await pixels(page, {}), on = await pixels(page, { glow: 4 }), turned = await pixels(page, { glow: 4 }, 'mirror');
    assert(off[0] > 250 && off[1] < 3 && off[2] < 3, 'no glow by itself, got ' + off); assert(on[1] > 15 && on[2] > 15 && on[3] < 6 && on[4] < 6, 'light beside the square and nowhere else, got ' + on); assert(turned[5] > 200 && turned[6] > 15 && turned[2] < 6, 'glow follows a mirrored picture, got ' + turned); await t.done();
  },
  'a recipe film brings its own grain and glow': async () => {
    const t = await phone(), { page } = t; await t.live(); await page.click('#films [data-film=cubanneg]'); equal([await t.text('filmName'), await t.text('filmLike'), await t.text('o-glow'), await t.text('o-size')], ['Cuban Neg', 'recipe by Osanbilgi', '+4', 'M'], 'recipe film');
    await page.waitForTimeout(300); await t.shot('g-10-recipe'); await page.click('#tuneGo'); await page.fill('#s-glow', '1'); equal(await t.text('o-glow'), '+1', 'changed'); await page.waitForTimeout(200); await t.shot('g-11-glow'); await page.click('#reset'); equal(await t.text('o-glow'), '+4', 'back to the recipe'); await page.click('#tuneDone');
    await page.click('#films [data-film=chrome]'); equal(await t.text('o-glow'), '0', 'other films have none'); await t.done();
  },
  'take photos on two films, keep them after closing, save them': async () => {
    // Small pieces, so a photo is stored in several and has to be put back together.
    const t = await phone({ patch: { 'app.js': s => s.replace('PIECE = 8 * 2 ** 20', 'PIECE = 5e4') } }), { page } = t; await t.live(); await page.waitForTimeout(400); await t.shot('g-1-camera'); equal(await page.getAttribute('#view', 'data-size'), '1.1 MP', 'size');
    await page.click('#shutter'); await t.shots(1); await page.click('#films [data-film=downtown]'); equal([await t.text('filmName'), await t.text('filmLike')], ['Downtown', 'teal sky, warm stone'], 'Downtown'); await page.waitForTimeout(300); await t.shot('g-9-downtown'); await page.click('#films [data-film=mono]'); equal(await t.text('filmLike'), 'like Acros', 'film name'); await page.waitForTimeout(300); await page.click('#shutter'); await t.shots(2); equal(await t.text('left'), '2', 'unsaved count');
    await page.reload(); await t.live(); await t.shots(2); await page.click('#rollGo'); await page.click('#shots button'); await t.wait(() => document.querySelector('#big img')?.naturalWidth === 853); await page.click('#shotDone'); await page.click('#rollDone'); equal(await page.getAttribute('#films [aria-selected=true]', 'data-film'), 'mono', 'film remembered');
    const files = await t.save(), sizes = files.map(f => [probe(f).w, probe(f).h]); equal(sizes, [[853, 1280], [853, 1280]], 'size at 3:2'); for (const f of files) equal(spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'null', '-']).stderr.toString(), '', 'a whole file');
    const colours = files.map(mean).map(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b)); assert(Math.min(...colours) <= 3 && Math.max(...colours) > 3, 'one mono and one colour photo, got ' + colours);
    await t.wait(() => document.getElementById('left').hidden); await t.shot('g-2-roll'); equal(await t.text('rollText'), 'Done.', 'message');
    await page.click('#clear'); await t.shots(0); await page.reload(); await t.live(); equal(await page.locator('#shots button').count(), 0, 'cleared for good'); await t.done();
  },
  'adjust a film, save it as a recipe, stamp the date': async () => {
    const t = await phone(), { page } = t; await t.live(); await page.click('#films [data-film=negative]');
    const bright = () => page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.filter = 'blur(0)'; const s = document.createElement('canvas'); s.width = s.height = 32; s.getContext('2d').drawImage(document.getElementById('finder'), 0, 0, 32, 32); const d = s.getContext('2d').getImageData(0, 0, 32, 32).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n / 3072; });
    await page.waitForTimeout(300); const before = await bright(); for (let i = 0; i < 4; i++) await page.click('#evUp'); equal(await t.text('evNow'), '+1.3', 'exposure'); await page.waitForTimeout(300); assert(await bright() > before + 12, 'a brighter picture');
    await page.click('#tuneGo'); await page.fill('#s-warm', '4'); await page.fill('#s-grain', '3'); await page.check('#stamp'); await page.check('#grid'); await page.waitForTimeout(300); await t.shot('g-3-tune');
    await page.fill('#recipeName', 'Summer'); await page.press('#recipeName', 'Enter'); equal([await t.text('filmName'), await t.text('filmLike')], ['Summer', 'your recipe, on Negative'], 'recipe'); await page.waitForTimeout(400); await t.shot('g-4-recipe');
    await page.reload(); await t.live(); equal([await t.text('filmName'), await t.text('evNow')], ['Summer', '+1.3'], 'after reopening'); await page.click('#tuneGo'); await page.click('#forget'); equal(await t.text('filmName'), 'Negative', 'after deleting'); await page.click('#reset'); equal(await t.text('evNow'), '0', 'reset'); await t.done();
  },
  'iPhone: save to Photos, backing out, second tap': async () => {
    const t = await phone({ iphone: true }), { page } = t; await t.live(); await page.click('#shutter'); await t.shots(1); await page.click('#rollGo'); equal(await t.text('saveAll'), 'Save', 'button'); assert(/tap Save Image for Photos, or Save to Files to pick a folder/.test(await t.text('rollWhere')), 'says how to pick a folder'); await t.shot('g-2-iphone'); await page.click('#rollAlbum'); await t.wait(() => document.getElementById('album').open); equal(await page.getAttribute('#album a', 'href'), 'shortcuts://create-shortcut', 'opens Shortcuts'); await t.shot('g-12-album'); await page.click('#albumDone');
    await page.evaluate(() => { window.reply = 'AbortError'; }); await page.click('#saveAll'); await t.wait(() => /Not saved/.test(document.getElementById('rollText').textContent)); await page.evaluate(() => { window.reply = 'NotAllowedError'; }); await page.click('#saveAll'); await t.wait(() => /Tap once more/.test(document.getElementById('rollText').textContent));
    await page.click('#saveAll'); await t.wait(() => /Done, if you chose a place/.test(document.getElementById('rollText').textContent)); equal(await page.evaluate(() => window.shared.map(f => [f.length, f[0].type])), [[1, 'image/jpeg']], 'shared'); await t.done();
  },
};
