// A tiny static server and a phone-sized page with a pretend camera.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium, webkit, devices } = require('playwright');
const root = path.join(__dirname, '..'), fixture = n => path.join(__dirname, 'fixtures', n);
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const serve = () => new Promise(ok => { const patch = {}, s = http.createServer((q, r) => {
  const name = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/app\//, '') || 'index.html', file = path.join(root, name);
  if (!q.url.startsWith('/app/') || !file.startsWith(root) || !fs.existsSync(file)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] || 'application/octet-stream' }); r.end(patch[name] ?? fs.readFileSync(file));
}).listen(0, () => ok({ url: `http://localhost:${s.address().port}/app/`, patch, close: () => { s.closeAllConnections(); s.close(); } })); });
const assert = (ok, what) => { if (!ok) throw Error('Expected: ' + what); };
const equal = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw Error(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
async function phone(o = {}) {
  const server = await serve(); for (const [f, edit] of Object.entries(o.patch || {})) server.patch[f] = edit(fs.readFileSync(path.join(root, f), 'utf8'));
  const args = ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${fixture('camera.mjpeg')}`, ...(o.deny ? [] : ['--use-fake-ui-for-media-stream'])];
  const browser = o.engine === 'webkit' ? await webkit.launch() : await chromium.launch({ args, ...(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {}) }), problems = [];
  const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 760 }, acceptDownloads: true, ...(o.iphone ? { userAgent: IPHONE } : {}), ...o.context });
  if (!o.deny && o.engine !== 'webkit') await context.grantPermissions(['camera', 'microphone']);
  if (o.iphone) await context.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); window.shared = []; window.reply = null; navigator.canShare = () => true; navigator.share = async d => { if (window.reply) { const n = window.reply; window.reply = null; throw new DOMException('', n); } window.shared.push(d.files); }; });
  if (o.init) await context.addInitScript(o.init);
  const page = await context.newPage();
  page.on('pageerror', e => problems.push('uncaught ' + e.message)); page.on('console', m => { if ((m.type() === 'error' || process.env.LOUD) && !(o.allow || /$^/).test(m.text())) problems.push(m.text()); });
  await page.goto(server.url);
  const wait = (f, a, ms = 12000) => page.waitForFunction(f, a, { timeout: ms }), text = id => page.textContent('#' + id);
  return {
    page, context, browser, server, wait, text, problems,
    live: () => wait(() => /MP|p$/.test(document.getElementById('view').dataset.size)),
    // That many shots in the roll, all of them safely stored.
    shots: n => wait(n => document.querySelectorAll('#shots button').length === n && document.getElementById('rollGo').ariaBusy !== 'true', n, 40000),
    shot: async f => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${f}.png` }); },
    // Saves everything in the roll and returns the files.
    async save() {
      await page.click('#rollGo'); const n = await page.evaluate(() => document.querySelectorAll('#shots button').length), got = [];
      page.on('download', d => got.push(d)); await page.click('#saveAll'); while (got.length < n) await page.waitForTimeout(100);
      return Promise.all(got.map(d => d.path()));
    },
    done: async () => { await context.close(); await browser.close(); server.close(); if (problems.length) throw Error('The page reported: ' + problems.join(' | ')); },
  };
}
const pixels = (page, tune, extra = '') => page.evaluate(([tune, extra]) => {   // a white square on black, through the glow
  const c = Object.assign(document.createElement('canvas'), { width: 400, height: 300 }), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#fff'; g.fillRect(40, 30, 100, 80);
  const lab = new Film.Lab(); lab.look(Film.LOOKS.find(l => l.id === 'standard'), { grain: 0, ...tune }); lab.draw(c, 400, 300, extra ? { mirror: true } : {}); const o = Object.assign(document.createElement('canvas'), { width: 400, height: 300 }).getContext('2d'); o.drawImage(lab.canvas, 0, 0);
  return [[90, 70], [150, 70], [90, 120], [250, 70], [90, 230], [310, 70], [310, 120]].map(([x, y]) => o.getImageData(x, y, 1, 1).data[1]);
}, [tune, extra]);
// Sets one of the adjustments, as a person would: pick it, then move the slider.
const adjust = async (page, tool, value) => { await page.click(`#tools [data-tool=${tool}]`); await page.fill('#dial', String(value)); };
// What a canvas shows, as the exact average colour of each of 8 × 8 parts.
const colours = (page, css) => page.evaluate(css => [...document.querySelectorAll(css)].map(c => {
  const G = 8, g = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }).getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, sum = new Float64Array(G * G * 3), n = new Float64Array(G * G);
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { const q = Math.floor(y / c.height * G) * G + Math.floor(x / c.width * G); n[q]++; for (let j = 0; j < 3; j++) sum[q * 3 + j] += d[i + j]; }
  return [c.film?.id, [...sum].map((v, i) => v / n[Math.floor(i / 3)])];
}), css);
// Every film's small picture, once all of them are drawn.
const thumbs = async (page, root) => { await page.waitForFunction(r => [...document.querySelectorAll(r + ' canvas')].every(c => c.width !== 300), root, { timeout: 15000 }); await page.waitForTimeout(300); return colours(page, root + ' canvas'); };
const apart = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
module.exports = { adjust, colours, thumbs, apart, pixels, phone, serve, assert, equal, fixture, root };
