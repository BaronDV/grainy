{
const $ = id => document.getElementById(id), { LOOKS, TUNE, Lab, frame } = Film;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const home = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const SHAPES = { '3:2': 3 / 2, '4:3': 4 / 3, '1:1': 1, '16:9': 16 / 9 }, LIMIT = 5 * 60, MAX = 16e6;
// Safari can't choose a folder or album for a web app, but the iPhone's own save menu can, and a shortcut can add an album to it.
const where = list => { const kinds = new Set(list.map(s => s.kind)), word = kinds.size > 1 ? 'Item' : kinds.has('video') ? 'Video' : 'Image'; return ios ? `Next, tap Save ${list.length > 1 ? `${list.length} ${word}s` : word} for Photos, or Save to Files to pick a folder.` : 'Saves to your downloads folder.'; };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ---------- what is remembered ---------- */
const mine = { film: 'chrome', tunes: {}, recipes: [], stamp: false, grid: false, shape: { photo: '3:2', video: '16:9' }, mode: 'photo' };
try { Object.assign(mine, JSON.parse(localStorage.getItem('grainy') || '{}')); } catch {}
const keep = () => { try { localStorage.setItem('grainy', JSON.stringify(mine)); } catch {} };
const films = () => [...mine.recipes.map(r => ({ ...LOOKS.find(l => l.id === r.base), ...r, like: `your recipe, on ${LOOKS.find(l => l.id === r.base).name}`, mine: true })), ...LOOKS];
const film = () => films().find(f => f.id === mine.film) || LOOKS.find(l => l.id === 'chrome');
const tuneOf = f => ({ ...TUNE, ...f.tune, ...mine.tunes[f.id] }), tune = () => tuneOf(film());

/* ---------- viewfinder ---------- */
const cam = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
cam.className = 'feed'; document.body.append(cam);   // Safari may stop a video that isn't on the page
let lab, dark, stream, facing = 'environment', lensId = '', lenses = [], zoom = 1, edit = null, rec = null, busy = false, dirty = true, starting = 0;
let noteTimer;
const note = (text, ms = 3500) => { clearTimeout(noteTimer); $('note').textContent = text || ''; $('note').hidden = !text; if (text && ms) noteTimer = setTimeout(() => { $('note').hidden = true; }, ms); };
const show = id => { $(id).showModal(); $(id).querySelector('[tabindex]').focus(); };
const source = () => edit ? edit.el : cam;
const sizeOf = s => [s.videoWidth || s.naturalWidth || s.width, s.videoHeight || s.naturalHeight || s.height];
const shapeNow = () => edit ? edit.shape : mine.shape[mine.mode];
const crop = () => { const [w, h] = sizeOf(source()); return frame(w, h, SHAPES[shapeNow()] || Math.max(w, h) / Math.min(w, h), edit ? 1 : zoom); };

function paint() {
  const s = source(), [w, h] = sizeOf(s);
  if (!w || !lab) return;
  const f = crop();
  // A paused camera, or one that is still waking up, gives black. The last real picture stays until there is a new one.
  if (!edit && (asleep() || (snapping || performance.now() < warm) && (!lab.take(s) || lab.black(f.crop)))) { fed = null; return; }
  if (!edit) warm = 0;
  const box = $('view').getBoundingClientRect(), fit = Math.min(box.width / f.w, box.height / f.h), cw = Math.floor(f.w * fit), ch = Math.floor(f.h * fit);
  let pw, ph;
  if (mine.mode === 'video' && !edit) [pw, ph] = rec?.size || movieSize(f);   // what is on screen is exactly what is recorded
  else { const k = Math.min(Math.min(devicePixelRatio || 1, 3), 1600 / Math.max(cw, ch), Math.max(f.w, f.h) / Math.max(cw, ch)); pw = Math.round(cw * k); ph = Math.round(ch * k); }
  if (dirty) { lab.look(film(), tune()); lab.stamp(mine.stamp ? edit?.date || new Date() : null); dirty = false; }
  // Selfies look like a mirror on screen. For video only the screen is flipped, so words in the recording read correctly.
  const selfie = !edit && facing === 'user'; $('finder').classList.toggle('flipped', selfie && mine.mode === 'video');
  fed = lab.draw(s, pw, ph, { crop: f.crop, mirror: selfie && mine.mode === 'photo', seed: Math.floor(performance.now() / 66) % 61 / 61 }) ? s : null;
  const c = $('finder'), key = cw + 'x' + ch;
  if (c.dataset.fit !== key) { c.dataset.fit = key; c.style.width = cw + 'px'; c.style.height = ch + 'px'; $('lines').style.width = cw + 'px'; $('lines').style.height = ch + 'px'; }
  if (!rec) { const mp = f.w * f.h / 1e6, text = edit ? '' : mine.mode === 'video' ? `${Math.min(pw, ph)}p` : `${mp < 9.5 ? mp.toFixed(1) : Math.round(mp)} MP`; $('view').dataset.size = text; $('info').hidden = true; }
}
const movieSize = f => { const k = Math.min(1, 1920 / Math.max(f.w, f.h)); return [Video.even(f.w * k), Video.even(f.h * k)]; };
let last = -1, painted = 0, fed = null;   // fed: whose picture is loaded
function loop() {
  requestAnimationFrame(loop);
  const s = source(); if (document.hidden || busy && !rec) return;
  // Skipped when there is nothing new from the camera yet.
  if (!$('all').open && (edit || cam.currentTime !== last || dirty || performance.now() - painted >= 60)) { last = cam.currentTime; painted = performance.now(); if (!edit || edit.kind === 'video' || dirty || edit.fresh) { if (edit) edit.fresh = false; paint(); } }
  try { preview(); } catch (e) { console.warn('previews:', e); next = performance.now() + 2000; }   // never at the cost of the viewfinder
}
addEventListener('resize', () => { dirty = true; if ($('all').open) drawWall(); });

/* ---------- the camera ---------- */
const asleep = () => !edit && !!stream?.getVideoTracks()[0]?.muted;
let warm = 0, waking = 0;   // warm: until when black means that the camera is still starting
function halt() { stream?.getTracks().forEach(t => t.stop()); stream = null; cam.srcObject = null; $('torch').hidden = true; }
function tell(title, text, go) { $('sayTitle').textContent = title; $('sayText').textContent = text; $('sayGo').textContent = go || 'Turn on the camera'; $('sayGo').hidden = go === ''; $('say').hidden = false; $('view').dataset.size = ''; }
// An iPhone asks for permission again some time after the camera was turned off. So there Grainy keeps the camera, and the iPhone pauses it while the app is away.
// Coming back: wait for a real picture, and only if none comes, start the camera again.
async function wake() {
  const s = stream, turn = ++waking; if (!s) return start();
  warm = performance.now() + 2500; cam.play().catch(() => {});
  while (performance.now() < warm) { await pause(100); if (stream !== s || turn !== waking || edit || document.hidden) return; }
  if (warm) start();
}
async function start() {
  const turn = ++starting; if (snapping) { await shots; if (turn !== starting) return; } halt(); last = -1; warm = performance.now() + 3000;
  if (!lab) return;
  if (!navigator.mediaDevices?.getUserMedia) return tell('The camera isn’t available here', ios ? 'Open this page in Safari, not inside another app. You can still open photos and videos from your phone.' : 'Open this page in Chrome or Safari. You can still open photos and videos from your phone.', '');
  const movie = mine.mode === 'video', video = { ...(lensId ? { deviceId: { exact: lensId } } : { facingMode: { ideal: facing } }), width: { ideal: movie ? 1920 : 4032 }, height: { ideal: movie ? 1080 : 3024 }, frameRate: { ideal: 30 } };
  const ask = audio => navigator.mediaDevices.getUserMedia({ video, audio });
  try {
    let s;
    try { s = await ask(movie && { echoCancellation: false, noiseSuppression: false, autoGainControl: false }); }
    catch (e) { if (!movie) throw e; s = await ask(false); note('No microphone, so videos will be silent.'); }
    if (turn !== starting) return s.getTracks().forEach(t => t.stop());   // another start overtook this one
    stream = s; cam.srcObject = new MediaStream(s.getVideoTracks()); await cam.play().catch(() => {});
    $('say').hidden = true; if (!mine.met && !movie) { mine.met = true; keep(); note('Drag up or down on the picture to change brightness.', 6000); }
    const t = s.getVideoTracks()[0]; t.onended = () => { if (stream === s) edit || document.hidden ? halt() : start(); };
    t.onmute = () => setTimeout(() => { if (stream === s && t.muted && !rec && !edit && !snapping && !document.hidden) wake(); }, 800);
    $('torch').hidden = !t.getCapabilities?.().torch; $('torch').setAttribute('aria-pressed', 'false');
    lenses = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); drawLens();
  } catch (e) {
    console.warn('camera:', e.name, e.message); if (turn !== starting) return;
    if (e.name === 'NotAllowedError') tell('Grainy needs your camera', ios ? 'Tap the button and choose Allow. If nothing appears, open Settings > Apps > Safari > Camera and choose Ask or Allow.' : 'Tap the button and choose Allow. If nothing appears, allow the camera in your browser’s site settings.');
    else if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') { if (lensId) { lensId = ''; return start(); } tell('No camera found', 'You can still open photos and videos and give them a film look.', 'Try again'); }
    else tell('The camera is busy', 'Close other apps that use the camera, then try again.', 'Try again');
  }
}
function drawLens() {
  const wide = lenses.find(d => /ultra wide/i.test(d.label)), tele = lenses.find(d => /telephoto/i.test(d.label));
  const list = facing === 'user' ? [['1', '', 1], ['2', '', 2]] : [...(wide ? [['.5', wide.deviceId, 1]] : []), ['1', '', 1], ['2', '', 2], ...(tele ? [['Tele', tele.deviceId, 1]] : [])];
  $('lens').replaceChildren(...list.map(([text, id, z]) => {
    const b = document.createElement('button'), on = id === lensId && Math.abs(zoom - z) < .05; b.textContent = text; b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', text === 'Tele' ? 'Telephoto lens' : `${text} times zoom`);
    b.onclick = () => { zoom = z; if (id !== lensId) { if (rec) return; lensId = id; start(); } drawLens(); };
    return b;
  })); $('lens').hidden = !!edit;
}
// Two fingers zoom. One finger up or down changes the brightness.
const fingers = new Map(); let pinch, drag, sunTimer;
$('view').addEventListener('pointerdown', e => {
  if (e.target.closest('button, label') || !$('say').hidden) return;
  fingers.set(e.pointerId, e); drag = fingers.size === 1 && { x: e.x, y: e.y, ev: tune().ev };
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom }; }
});
$('view').addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, e);
  if (pinch && fingers.size === 2 && !edit) { const [a, b] = [...fingers.values()]; zoom = Math.min(5, Math.max(1, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); drawLens(); }
  if (!drag) return; const up = drag.y - e.y;
  if (!drag.on) { if (Math.abs(up) < 16 || Math.abs(up) < Math.abs(e.x - drag.x) * 1.5) return; drag.on = true; drag.y = e.y; }
  change('ev', thirds(drag.ev * 3 + (drag.y - e.y) / 26)); clearTimeout(sunTimer); $('sunNow').textContent = words('ev', tune().ev); $('sun').hidden = false; $('note').hidden = true;
});
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('view').addEventListener(t, e => { fingers.delete(e.pointerId); pinch = null; if (drag?.on) sunTimer = setTimeout(() => { $('sun').hidden = true; }, 700); drag = null; });
$('torch').onclick = async () => { const on = $('torch').getAttribute('aria-pressed') !== 'true'; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); $('torch').setAttribute('aria-pressed', on); } catch { note('The light could not be switched on.'); } };
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; lensId = ''; zoom = 1; start(); };
$('sayGo').onclick = start;

/* ---------- films ---------- */
const TOOLS = [['ev', 'Brightness', -6, 6], ['warm', 'Warmth', -5, 5], ['tint', 'Tint', -5, 5], ['high', 'Highlights', -5, 5], ['low', 'Shadows', -5, 5], ['colour', 'Colour', -5, 5], ['grain', 'Grain', 0, 3], ['size', 'Grain size', 0, 2], ['glow', 'Glow', 0, 5], ['vignette', 'Vignette', 0, 5], ['stamp', 'Date stamp'], ['grid', 'Grid lines']];   // brightness goes in thirds
const WORDS = { grain: ['Off', 'Low', 'Mid', 'High'], size: ['S', 'M', 'L'] };
const signed = v => v > 0 ? '+' + v : String(v).replace('-', '−');
const words = (k, v) => k === 'stamp' || k === 'grid' ? v ? 'On' : 'Off' : WORDS[k]?.[v] ?? (k === 'ev' ? v ? signed(Math.round(v * 10) / 10) : '0' : signed(v));
let tool = TOOLS[0];
function change(k, v) { const f = film(); if (tune()[k] === v) return; mine.tunes[f.id] = { ...mine.tunes[f.id], [k]: v }; dirty = true; keep(); drawTune(); }
const thirds = n => Math.max(-6, Math.min(6, Math.round(n))) / 3;

function pick(id) {
  mine.film = id; dirty = true; keep(); drawTune();
  for (const b of $('films').children) { const on = b.dataset.film === id; b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
}
// A film as a small live picture. Its own colour shows until the camera does.
function card(f) {
  const b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span');
  c.film = f; c.style.backgroundColor = f.box[0]; t.textContent = f.name; b.dataset.film = f.id; b.append(c, t); return b;
}
function drawFilms() {
  $('films').replaceChildren(...films().map(f => { const b = card(f); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', f.id === film().id); b.onclick = () => pick(f.id); return b; }));
  drawTune();
}
const GROUPS = [['Yours', f => f.mine], ['Recipes', f => f.tune && !f.mine, 'By Fuji X Weekly, Emadeluca89, Gr.scha, Osanbilgi and giuseppearts'], ['Colour', f => !f.tune && !f.mono], ['Black and white', f => f.mono && !f.mine]];
function drawWall() {
  const f = crop(), ratio = f.w / f.h || 2 / 3, wall = $('wall'), all = films(), big = !!mine.big, W = wall.clientWidth - 32, H = wall.clientHeight - 20;
  const cards = list => list.map(f => { const b = card(f); b.setAttribute('aria-pressed', f.id === film().id); b.onclick = () => { $('all').close(); pick(f.id); }; return b; }), grid = list => { const d = document.createElement('div'); d.append(...cards(list)); return d; };
  // Every film on one screen: the fewest columns that fit without scrolling, so each is as large as it can be. Never so narrow that names are cut off.
  let n = 2; while ((W - n * 8) / (n + 1) >= 62 && Math.ceil(all.length / n) * ((W - (n - 1) * 8) / n / ratio + 8) - 8 > H) n++;
  wall.style.setProperty('--shape', ratio); wall.style.setProperty('--across', big ? W < 560 ? ratio > 1 ? 2 : 3 : 5 : n); wall.classList.toggle('big', big); $('allSize').textContent = big ? 'See all at once' : 'Bigger';
  wall.replaceChildren(...!big ? [grid(all)] : GROUPS.flatMap(([name, mine, by]) => {
    const list = all.filter(mine); if (!list.length) return [];
    const s = document.createElement('section'), h = document.createElement('h3'); h.textContent = name; s.append(h);
    if (by) s.append(Object.assign(document.createElement('p'), { className: 'fine', textContent: by })); s.append(grid(list)); return [s];
  }));
  wall.scrollTop = 0; wall.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); next = 0;
}
$('allGo').onclick = () => { show('all'); drawWall(); }; $('allSize').onclick = () => { mine.big = !mine.big; keep(); drawWall(); };
$('allDone').onclick = () => $('all').close(); $('all').onclose = () => { $('wall').replaceChildren(); dirty = true; };

/* ---------- every film, live ---------- */
let next = 0;
function preview() {
  if (asleep()) return;
  const at = performance.now(), wall = $('all').open, root = $(wall ? 'wall' : 'films'), s = source(), [w] = sizeOf(s);
  if (at < next || !w || !lab || rec || busy || taking || !wall && (!$('tune').hidden || fed !== s)) return;
  const box = root.getBoundingClientRect(), still = edit?.kind === 'photo' && edit.url + shapeNow();
  // Only films in view, and with an opened photo only those that have changed.
  const cells = [...root.querySelectorAll('canvas')].filter(c => { const r = c.getBoundingClientRect(); if (r.right < box.left || r.left > box.right || r.bottom < box.top || r.top > box.bottom) return false; c.now = tuneOf(c.film); return !still || c.done !== still + JSON.stringify(c.now); });
  next = at + 125; if (!cells.length) return;
  const k = Math.min(devicePixelRatio || 1, 2), cw = Math.round(cells[0].clientWidth * k), ch = Math.round(cells[0].clientHeight * k); if (!cw || !ch) return;
  const f = crop(), [x, y, fw, fh] = f.crop, want = cw / ch, have = f.w / f.h, pw = Math.min(1, want / have) * fw, ph = Math.min(1, have / want) * fh;
  const fresh = fed !== s || wall && !still; fed = s;
  const ok = lab.sheet(fresh ? s : null, cells.map(c => ({ look: c.film, tune: c.now })), cw, ch, { crop: [x + (fw - pw) / 2, y + (fh - ph) / 2, pw, ph], mirror: !edit && facing === 'user' }, (i, image) => {
    const c = cells[i]; if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; } c.getContext('2d').putImageData(image, 0, 0); c.done = still && still + JSON.stringify(c.now);
  });
  if (!ok) fed = null;
  next = at + Math.max(wall ? 66 : 125, (performance.now() - at) * (wall ? 3 : 6));   // slower phones get fewer updates, never a slower viewfinder
}

/* ---------- adjusting: one slider under the picture, so the picture is never covered ---------- */
$('tools').append(...TOOLS.map(x => {
  const [k, name] = x, b = document.createElement('button'), o = document.createElement('b'), t = document.createElement('span'); o.id = 'o-' + k; t.textContent = name; b.dataset.tool = k; b.append(o, t);
  b.onclick = () => { if (x.length < 3) { mine[k] = !mine[k]; dirty = true; keep(); } else { tool = x; b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } drawTune(); }; return b;
}));
function drawTune() {
  const f = film(), t = tune(), own = { ...TUNE, ...f.tune }, changed = Object.keys(own).some(k => t[k] !== own[k]), [key, name, min, max] = tool, n = key === 'ev' ? Math.round(t.ev * 3) : t[key], part = v => (v - min) / (max - min) * 100;
  $('filmName').textContent = f.name; $('filmLike').textContent = f.mine ? f.like : f.like ? `like ${f.like}` : f.about || '';
  $('reset').hidden = $('nameGo').hidden = !changed; $('forget').hidden = !f.mine || changed; $('lines').hidden = !mine.grid;
  for (const b of $('tools').children) { const k = b.dataset.tool, flag = k === 'stamp' || k === 'grid', o = b.firstChild; o.textContent = words(k, flag ? mine[k] : t[k]); o.classList.toggle('set', flag ? mine[k] : t[k] !== own[k]); b.setAttribute('aria-pressed', flag ? mine[k] : k === key); b.classList.toggle('on', k === key); }
  const d = $('dial'); d.min = min; d.max = max; d.value = n; d.setAttribute('aria-label', name); d.setAttribute('aria-valuetext', words(key, t[key])); $('dialNow').textContent = words(key, t[key]);
  d.style.setProperty('--from', Math.min(part(0), part(n)) + '%'); d.style.setProperty('--to', Math.max(part(0), part(n)) + '%');
}
$('dial').oninput = () => change(tool[0], tool[0] === 'ev' ? thirds(+$('dial').value) : +$('dial').value);
$('tuneGo').onclick = () => { $('tune').hidden = false; document.body.classList.add('tuning'); };
const closeTune = () => { $('tune').hidden = true; document.body.classList.remove('tuning'); calmForget(); }; $('tuneDone').onclick = closeTune;
$('reset').onclick = () => { delete mine.tunes[film().id]; dirty = true; keep(); drawTune(); };
$('nameGo').onclick = () => { $('namingText').textContent = `Keeps your changes to ${film().name} as a film of your own.`; $('naming').showModal(); $('recipeName').focus(); };
$('namingStop').onclick = () => $('naming').close();
$('recipe').onsubmit = e => {
  e.preventDefault(); const name = $('recipeName').value.trim(); if (!name) return $('recipeName').focus();
  const f = film(), r = { id: 'r' + Date.now(), base: f.base || f.id, name, tune: tune(), box: f.box };
  mine.recipes.unshift(r); delete mine.tunes[f.id]; mine.film = r.id; $('recipeName').value = ''; $('naming').close(); dirty = true; keep(); drawFilms(); $('films').scrollLeft = 0; closeTune(); note(`${name} is now one of your films.`);
};
let sureForget; function calmForget() { clearTimeout(sureForget); sureForget = 0; $('forget').textContent = 'Delete'; }
$('forget').onclick = () => {
  if (!sureForget) { $('forget').textContent = 'Delete for good?'; sureForget = setTimeout(calmForget, 4000); return; }
  const f = film(); calmForget(); mine.recipes = mine.recipes.filter(r => r.id !== f.id); delete mine.tunes[f.id]; mine.film = f.base; dirty = true; keep(); drawFilms(); pick(mine.film); note(`${f.name} deleted.`);
};

$('shape').onclick = () => {
  const list = [...(edit ? ['Full'] : []), ...Object.keys(SHAPES)], next = list[(list.indexOf(shapeNow()) + 1) % list.length];
  if (edit) edit.shape = next; else { mine.shape[mine.mode] = next; keep(); }
  dirty = true; drawMode();
};
let delay = 0, counting;
$('timer').onclick = () => { delay = { 0: 3, 3: 10, 10: 0 }[delay]; $('timer').querySelector('b').textContent = delay || ''; $('timer').setAttribute('aria-label', `Self-timer, ${delay ? delay + ' seconds' : 'off'}`); };

function drawMode() {
  document.body.className = [mine.mode === 'video' && !edit ? 'video' : '', rec ? 'recording' : '', edit ? 'editing' : '', $('tune').hidden ? '' : 'tuning'].join(' ').trim();
  $('mode').hidden = $('flip').hidden = $('timer').hidden = !!edit; $('cancel').hidden = !edit; $('shape').textContent = shapeNow();
  $('mPhoto').checked = mine.mode === 'photo'; $('mVideo').checked = mine.mode === 'video';
  $('mode').classList.toggle('off', !!rec || busy); for (const i of ['shape', 'flip', 'timer', 'rollGo', 'allGo', 'cancel']) $(i).disabled = !!rec || busy && i !== 'cancel'; $('open').hidden = !!rec || !!edit;
  $('shutter').setAttribute('aria-label', edit ? 'Keep it with this film' : rec ? 'Stop recording' : mine.mode === 'video' ? 'Start recording' : 'Take a photo'); drawLens();
}
for (const i of ['mPhoto', 'mVideo']) $(i).onchange = () => { mine.mode = $(i).value; keep(); drawMode(); dirty = true; start(); };

/* ---------- taking it ---------- */
const jpeg = canvas => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(Error('no picture')), 'image/jpeg', .95));
const SMALL = 480;   // sharp on a phone, where the roll shows them at about 430 dots
async function small(el) { const [w, h] = sizeOf(el), c = document.createElement('canvas'), k = Math.min(w, h), g = c.getContext('2d'); c.width = c.height = SMALL; g.imageSmoothingQuality = 'high'; g.drawImage(el, (w - k) / 2, (h - k) / 2, k, k, 0, 0, SMALL, SMALL); return new Promise(r => c.toBlob(r, 'image/jpeg', .85)); }
const pause = ms => new Promise(r => setTimeout(r, ms));
/* A real photo: the phone takes away noise, evens out the light and sharpens it. The frames of live video in the viewfinder get none of that. */
const within = (p, ms) => Promise.race([p, pause(ms).then(() => { throw Error('too slow'); })]);
// The greys of 24 × 24 dots, evened out, so that two pictures can be compared whatever their light. flat: there is nothing to compare.
function greys(b) { const y = Array.from({ length: b.length / 4 }, (_, i) => b[i * 4] * .3 + b[i * 4 + 1] * .59 + b[i * 4 + 2] * .11), m = y.reduce((a, v) => a + v) / y.length, d = Math.hypot(...y.map(v => v - m)); return { flat: d / Math.sqrt(y.length) < 4, y: y.map(v => (v - m) / (d || 1)) }; }
const alike = (a, b) => a.y.reduce((n, v, i) => n + v * b.y[i], 0);   // 1: the same picture
let snapping = 0, shots = Promise.resolve(); const turns = {};   // turns: how each camera hands its photos over
async function snap() {
  const t = stream?.getVideoTracks()[0], [w, h] = sizeOf(cam);
  if (!window.ImageCapture?.prototype.takePhoto || t?.readyState !== 'live' || t.failed > 1 || fed !== cam || asleep()) return null;
  snapping++;
  try {
    const f = crop(), was = greys(lab.peek(f.crop)), from = new ImageCapture(t), { width = 0, height = 0 } = t.getSettings(), now = Math.max(width, height); let size;
    if (now < 3900) { const c = await within(from.getPhotoCapabilities(), 1500).catch(() => null), W = Math.min(4032, c?.imageWidth?.max || 0), H = Math.min(3024, c?.imageHeight?.max || 0); if (Math.max(W, H) > now * 1.1 && Math.min(W, H)) size = { imageWidth: W, imageHeight: H }; }
    return { blob: await within(from.takePhoto(size), 5000), f, was, w, h, key: [facing, lensId, w > h].join() };
  } catch (e) { console.warn('real photo:', e.message); t.failed = e.message === 'too slow' ? 2 : (t.failed || 0) + 1; return null; }
  finally { if (!--snapping && asleep() && !document.hidden) wake(); }
}
// A phone may hand its photo over sideways or mirrored. So it is compared with what was in the viewfinder, and turned to match. Gives a canvas with just the part that was in the viewfinder.
async function upright({ blob, f, was, w, h, key }, part) {
  const i = new Image(), from = URL.createObjectURL(blob);
  try {
    i.src = from; await within(i.decode(), 5000); const iw = i.naturalWidth, ih = i.naturalHeight, long = Math.max(w, h) / Math.min(w, h);
    const place = q => { const [pw, ph] = q % 2 ? [ih, iw] : [iw, ih], [x, y, cw, ch] = frame(pw, ph, long).crop; return { pw, ph, x: (x + cw * f.crop[0]) * pw, y: (y + ch * f.crop[1]) * ph, w: cw * f.crop[2] * pw, h: ch * f.crop[3] * ph }; };
    const draw = (pic, [q, flip], W, H) => {
      const p = place(q), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.scale(W / p.w, H / p.h); g.translate(p.pw / 2 - p.x, p.ph / 2 - p.y); if (flip) g.scale(-1, 1); g.rotate(q * Math.PI / 2); g.drawImage(pic, -iw / 2, -ih / 2, iw, ih); return c;
    };
    const k = 256 / Math.max(iw, ih), little = Object.assign(document.createElement('canvas'), { width: Math.round(iw * k), height: Math.round(ih * k) }), g = little.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, little.width, little.height);
    const ways = [0, 1, 2, 3].filter(q => { const p = place(q); return p.pw >= p.ph === w >= h; }).flatMap(q => [[q, false], [q, true]]);
    const score = way => alike(was, greys(draw(little, way, 24, 24).getContext('2d').getImageData(0, 0, 24, 24).data)), known = turns[key], usual = ways.find(x => String(x) === String(known)) || ways[0];
    let way = usual;
    if (!was.flat) { const first = score(usual), all = ways.map(x => [score(x), x]).sort((a, b) => b[0] - a[0]), best = all[0]; if (best[0] > first + .1) way = best[1]; if (best[0] < .35) throw Error('not the same picture'); if (best[0] > .6) turns[key] = way; }
    else if (!known) throw Error('not sure which way is up');
    const p = place(way[0]); if (p.w * p.h < f.w * f.h * .9) throw Error('smaller than the live picture');
    const s = Math.min(1, Math.sqrt(MAX / (p.w * p.h)), lab.maxSize / Math.max(p.w, p.h)) * part; return draw(i, way, Math.round(p.w * s), Math.round(p.h * s));
  } finally { i.src = ''; URL.revokeObjectURL(from); }
}
// Without a real photo, it is made from the picture that is in the viewfinder. Asking the camera for it a second time sometimes gives black on an iPhone.
// A phone short of memory gives back nothing, so then it is made again, smaller if need be.
const settings = () => ({ date: mine.stamp ? edit?.date || new Date() : null, look: film(), t: tune() });
async function develop(el, { date, look, t } = settings(), still = null) {
  const seed = Math.random(); let why, waits = 0;
  for (const part of [1, 1, .6, .35]) {
    let c, real;
    try {
      if (still) try { real = await upright(still, part); } catch (e) { console.warn('real photo:', e.message); still = null; }
      if (!real && !sizeOf(el)[0]) throw Error('camera stopped');
      let f = real ? { crop: [0, 0, 1, 1], w: real.width, h: real.height } : crop(), d = lab; if (lab.g.isContextLost()) { if (!dark || dark.g.isContextLost()) dark = new Lab(); d = dark; }   // the viewfinder is gone, but the camera may still be there
      if (real) {
        if (d === lab) fed = null; const good = d.take(real) && !d.black(f.crop); real.width = real.height = 0;
        if (!good) { real = still = null; if (!sizeOf(el)[0]) throw Error('camera stopped'); f = crop(); }
      }
      if (!real) {
      if (d !== lab || fed !== el) { if (!d.take(el)) throw Error('no picture'); if (d === lab) fed = el; }
      while (waits < (asleep() ? 30 : 8) && (asleep() || d.black(f.crop))) { waits++; await pause(120); if (!sizeOf(el)[0]) throw Error('camera stopped'); f = crop(); if (d !== lab || fed !== el) d.take(el); }   // the viewfinder loads a new picture meanwhile
      if (el === cam && asleep()) throw Error('camera paused');
      }
      const k = real ? 1 : Math.min(1, Math.sqrt(MAX / (f.w * f.h))) * part, w = Math.round(f.w * k), h = Math.round(f.h * k);
      d.look(look, t); d.stamp(date); dirty = true; c = d.full(w, h, { crop: f.crop, seed });
      const blob = await jpeg(c), thumb = await small(c); return { kind: 'photo', blob, thumb, w, h, edge: SMALL, film: look.name, less: part < 1, dark: waits > 7 };
    } catch (e) { why = e; console.warn('photo:', e.message); await pause(150); }
    finally { for (const x of [c, real]) if (x) x.width = x.height = 0; dark?.rest(); }   // a full-size picture takes a lot of memory
  }
  throw why;
}
// Quick taps wait their turn, so the phone never has to hold two full-size pictures.
let taking = 0, line = Promise.resolve();
function photo() {
  if (taking > 5) return; taking++;
  document.body.classList.remove('snap'); void $('blink').offsetWidth; document.body.classList.add('snap');
  const how = settings(), still = shots = shots.then(snap);   // taken at once, and developed when it is its turn
  line = line.then(async () => { const { less, dark, ...shot } = await develop(cam, how, await still); await add(shot); if (dark) note('That photo is all black. Is something covering the camera?', 7000); else if (less) note('Your phone is low on memory, so that photo is smaller.', 6000); })
    .catch(e => { console.error(e); note(`That photo could not be taken (${e.message}). Close other apps, then try again.`, 9000); }).finally(() => { taking--; });
}
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
let awake; const stayAwake = async () => { try { awake = await navigator.wakeLock?.request('screen'); } catch {} }, relax = () => { awake?.release().catch(() => {}); awake = null; };
function record() {
  const mimeType = window.MediaRecorder && TYPES.find(t => MediaRecorder.isTypeSupported(t));
  if (!mimeType || !lab.canvas.captureStream) return note('This phone’s browser can’t record with film looks. Film with your normal camera, then open the video here.', 7000);
  const size = movieSize(crop()); rec = { size, chunks: [], at: performance.now() }; paint();
  const tracks = [...lab.canvas.captureStream(30).getVideoTracks(), ...(stream?.getAudioTracks() || []).filter(t => t.readyState === 'live')];
  const r = rec, m = r.recorder = new MediaRecorder(new MediaStream(tracks), { mimeType, videoBitsPerSecond: 12e6, audioBitsPerSecond: 160e3 });
  m.ondataavailable = e => { if (e.data.size) r.chunks.push(e.data); };
  m.onerror = () => stop(); m.onstop = () => finish(r, mimeType);
  small(lab.canvas).then(t => { r.thumb = t; }); m.start(1000); stayAwake(); drawMode();
  r.tick = setInterval(() => { const s = (performance.now() - r.at) / 1000; $('info').hidden = false; $('info').textContent = clock(s); if (s >= LIMIT) stop(); }, 200);
}
function stop() { if (!rec || rec.stopped) return; rec.stopped = true; clearInterval(rec.tick); try { rec.recorder.stop(); } catch { finish(rec, ''); } }
async function finish(r, type) {
  const seconds = (performance.now() - r.at) / 1000; rec = null; busy = true; drawMode(); note('Finishing your video', 0);
  try {
    if (!r.chunks.length) throw Error('nothing recorded');
    const blob = await Video.tidy(new Blob(r.chunks, { type: type.split(';')[0] }));
    await add({ kind: 'video', blob, thumb: r.thumb, w: r.size[0], h: r.size[1], seconds }); note('');
  } catch (e) { console.error(e); note('That video could not be saved. Try a shorter one.', 7000); }
  busy = false; relax(); drawMode();
}
$('shutter').onclick = async () => {
  if (edit) return keepEdit();
  if (rec) return stop();
  if (counting) { clearInterval(counting); counting = 0; $('count').textContent = ''; return; }
  if (!cam.videoWidth || busy) return note($('say').hidden ? 'The camera is still starting.' : 'Turn on the camera first.');
  const go = () => { if (mine.mode === 'video') return record(); photo(); };
  if (!delay) return go();
  let n = delay; $('count').textContent = n;
  counting = setInterval(() => { $('count').textContent = --n || ''; if (!n) { clearInterval(counting); counting = 0; go(); } }, 1000);
};

/* ---------- a photo or video from the phone ---------- */
$('file').onchange = async () => {
  const file = $('file').files[0]; $('file').value = ''; if (!file || rec || busy) return;
  const kind = file.type.startsWith('video') || /\.(mov|mp4|m4v|webm)$/i.test(file.name) ? 'video' : 'photo', url = URL.createObjectURL(file), date = new Date(file.lastModified || Date.now());
  note('Opening', 0);
  try {
    let el;
    if (kind === 'photo') {   // through a canvas once, which turns it the right way up and limits huge files
      const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, Math.sqrt(MAX / (i.naturalWidth * i.naturalHeight)), (lab?.maxSize || 4096) / Math.max(i.naturalWidth, i.naturalHeight));
      el = document.createElement('canvas'); el.width = Math.round(i.naturalWidth * k); el.height = Math.round(i.naturalHeight * k); el.getContext('2d').drawImage(i, 0, 0, el.width, el.height);
    } else {
      el = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, src: url, className: 'feed' }); document.body.append(el);
      await new Promise((ok, no) => { el.onloadeddata = ok; el.onerror = () => no(Error('video')); el.load(); }); el.play().catch(() => {});
    }
    edit = { kind, el, file, url, date, shape: 'Full', fresh: true }; starting++; if (!ios || kind === 'video') halt(); $('say').hidden = true; dirty = true; drawMode(); next = 0; note('Pick a film, then tap Keep.');
  } catch (e) { console.warn(e); URL.revokeObjectURL(url); document.querySelectorAll('.feed').forEach(x => x !== cam && x.remove()); note('That file could not be opened as a photo or video.', 6000); }
};
function closeEdit() { edit?.job?.abort(); edit?.el.pause?.(); if (edit?.kind === 'video') edit.el.remove(); URL.revokeObjectURL(edit?.url); edit = null; dirty = true; drawMode(); wake(); }
$('cancel').onclick = () => { if (edit?.job) edit.job.abort(); else { closeEdit(); note(''); } };
async function keepEdit() {
  if (busy) return; busy = true; $('shutter').disabled = true; const e = edit; drawMode();
  try {
    if (e.kind === 'photo') { const { less, dark: _, ...shot } = await develop(e.el); await add(shot); }
    else {
      e.job = new AbortController(); e.el.pause(); stayAwake(); if (dark?.g.isContextLost()) dark = null; const f = crop(), size = movieSize(f), d = dark ??= new Lab(); d.look(film(), tune()); d.stamp(mine.stamp ? e.date : null);
      note('Developing 0%', 0); const thumb = await small(lab.canvas);
      const blob = await Video.develop(e.file, d, size, f.crop, p => note(`Developing ${Math.round(p * 100)}%. Keep Grainy open.`, 0), e.job.signal);
      if (e.job.signal.aborted) throw Object.assign(Error(), { code: 'cancelled' });
      await add({ kind: 'video', blob, thumb, w: size[0], h: size[1], seconds: e.el.duration });
    }
    busy = false; closeEdit(); note('Added to your roll.');
  } catch (x) {
    const off = x.code === 'cancelled' || e.job?.signal.aborted; e.job = null; if (!off) console.error(x);
    e.el.play?.().catch?.(() => {}); note(off ? 'Stopped.' : e.kind === 'video' ? 'This phone could not develop that video. Try a shorter one.' : `That photo could not be developed (${x.message}). Close other apps, then try again.`, 6000);
  }
  dark?.rest(); busy = false; $('shutter').disabled = false; relax(); drawMode();
}

/* ---------- the roll: shots wait here until they are saved ---------- */
let roll = []; const urls = new Map(), url = (id, blob) => { if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob)); return urls.get(id); };
// Kept as plain bytes in 8 MB pieces, because Safari can lose stored Blobs and a long video is too big to read whole.
// The pieces go in first and the shot's own row last, so a row always means a complete file.
const PIECE = 8 * 2 ** 20;
let opening; const db = () => opening ??= new Promise((ok, no) => { const r = indexedDB.open('grainy', 1); r.onupgradeneeded = () => { r.result.createObjectStore('roll', { keyPath: 'id' }); r.result.createObjectStore('files'); }; r.onsuccess = () => { r.result.onclose = () => { opening = null; }; ok(r.result); }; r.onerror = () => no(r.error); });
// An iPhone can cut the connection to storage while the app is in the background, so a failure is tried again on a new one.
async function store(names, mode, work) {
  for (let n = 0; ; n++) {
    try { const t = (await db()).transaction(names, mode), q = work(...names.map(n => t.objectStore(n))); return await new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); }
    catch (e) { if (n > 1 || e?.name === 'QuotaExceededError') throw e; console.warn('storage:', e?.name, e?.message); const old = opening; opening = null; old?.then(d => d.close(), () => {}); await pause(100 + n * 400); }
  }
}
const row = ({ blob, thumb, ...s }) => s;   // the thumbnail is kept in it as bytes, in `small`
async function keepShot(s) {
  s.type = s.blob.type; s.pieces = Math.ceil(s.blob.size / PIECE); s.small = await s.thumb.arrayBuffer();
  for (let n = 0; n < s.pieces; n++) { const bytes = await s.blob.slice(n * PIECE, (n + 1) * PIECE).arrayBuffer(); await store(['files'], 'readwrite', f => f.put(bytes, [s.id, n])); }
  await store(['roll'], 'readwrite', r => r.put(row(s)));
}
async function fileOf(s) {
  if (!s.blob) { const parts = []; for (let n = 0; n < s.pieces; n++) { const bytes = await store(['files'], 'readonly', f => f.get([s.id, n])); if (!bytes) throw Error('piece missing'); parts.push(new Blob([bytes])); } s.blob = new Blob(parts, { type: s.type }); }
  return s.blob;
}
const erase = id => store(['roll', 'files'], 'readwrite', (r, f) => { r.delete(id); f.delete(IDBKeyRange.bound([id, 0], [id, Infinity])); });
async function recall() {
  const all = await store(['roll'], 'readonly', r => r.getAll()); for (const s of all) s.thumb = new Blob([s.small], { type: 'image/jpeg' });
  roll = [...roll, ...all.reverse().filter(s => !roll.some(r => r.id === s.id))]; drawRoll();
  // Pieces left behind when the app was closed while saving.
  const keys = await store(['files'], 'readonly', f => f.getAllKeys()), old = (Date.now() - 36e5) * 100;
  for (const id of new Set(keys.map(k => k[0]))) if (id < old && !roll.some(s => s.id === id)) await erase(id);
}
let count = 0, storing = 0;
async function add(shot) {
  const now = new Date(), two = n => String(n).padStart(2, '0');
  Object.assign(shot, { type: shot.blob.type, id: Date.now() * 100 + count++ % 100, saved: false, name: `Grainy ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}-${two(count % 100)}.${shot.kind === 'photo' ? 'jpg' : shot.blob.type.includes('webm') ? 'webm' : 'mp4'}`, film: shot.film || film().name });
  roll.unshift(shot); drawRoll();
  storing++; $('rollGo').ariaBusy = 'true';
  try { await keepShot(shot); } catch (e) { console.warn('roll:', e); erase(shot.id).catch(() => {}); note(`${e?.name === 'QuotaExceededError' ? 'Your phone is low on space' : `Grainy couldn’t keep a copy (${e?.name || 'unknown'})`}. Save this before you close the app.`, 9000); }
  if (!--storing) $('rollGo').ariaBusy = 'false';
}
const waiting = () => roll.filter(s => !s.saved), BATCH = 20;
function drawRoll() {
  const n = waiting().length, top = roll[0], videos = waiting().filter(s => s.kind === 'video').length;
  $('last').hidden = !top; $('none').hidden = !!top; if (top) $('last').src = url('t' + top.id, top.thumb); $('left').hidden = !n; $('left').textContent = n; $('rollGo').setAttribute('aria-label', `Your roll, ${n ? n + ' not saved yet' : roll.length ? 'all saved' : 'empty'}`);
  $('rollText').textContent = !roll.length ? 'Nothing here yet. Your photos and videos wait here until you save them.' : n ? `${n} not saved yet. Until you save, ${n === 1 ? 'it’s' : 'they’re'} only in Grainy.` : 'All saved.';
  $('saveAll').hidden = !n; $('saveAll').textContent = n > BATCH ? `Save the next ${BATCH}` : n === 1 ? 'Save' : `Save all ${n}`; $('rollWhere').hidden = !n; $('rollAlbum').hidden = !n || !ios; $('rollWhere').textContent = where(waiting().slice(0, BATCH)); $('clear').hidden = roll.length === n;
  $('shots').replaceChildren(...roll.map(s => { const b = document.createElement('button'), i = document.createElement('img'), t = document.createElement('span'); i.alt = ''; i.src = url('t' + s.id, s.thumb); t.textContent = s.kind === 'video' ? clock(s.seconds) : ''; b.setAttribute('aria-label', `${s.kind}, ${s.film}${s.saved ? ', saved' : ''}`); b.append(i, t); if (s.saved) b.insertAdjacentHTML('beforeend', '<svg><use href="#i-done"/></svg>'); b.onclick = () => view(s); return b; }));
}
// Resolves true once handed over, false if the person backed out. Throws 'again' if the phone wants a fresh tap.
async function send(files) {
  if (ios && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; if (e.name === 'NotAllowedError') throw Object.assign(Error(), { code: 'again' }); throw e; }
  }
  for (const f of files) { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); if (files.length > 1) await new Promise(r => setTimeout(r, 350)); }
  return true;
}
async function save(list, told) {
  try {
    const files = []; for (const s of list) files.push(new File([await fileOf(s)], s.name, { type: s.type }));
    if (!await send(files)) return void (told.textContent = 'Not saved. Tap again when you’re ready.');
    for (const s of list) { s.saved = true; if (s.small) store(['roll'], 'readwrite', r => r.put(row(s))).catch(() => {}); }
    drawRoll(); told.textContent = ios ? 'Done, if you chose a place to save.' : 'Done.';
  } catch (e) { console.warn(e); told.textContent = e.code === 'again' ? 'Ready. Tap once more to save.' : 'That could not be saved. Try fewer at once.'; }
}
async function remove(list) { for (const s of list) { await erase(s.id).catch(() => {}); for (const k of [s.id, 't' + s.id]) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } } roll = roll.filter(s => !list.includes(s)); drawRoll(); }
let seen, sure;
function view(s) {
  seen = s; const el = document.createElement(s.kind === 'photo' ? 'img' : 'video'); if (s.kind === 'video') Object.assign(el, { controls: true, playsInline: true, loop: true }); else el.alt = `Photo on ${s.film}`;
  fileOf(s).then(b => { if (seen === s) el.src = url(s.id, b); }, e => { console.warn(e); $('shotText').textContent = 'This one could not be opened.'; });
  $('big').replaceChildren(el); $('shotText').textContent = `${s.film}, ${s.w} × ${s.h}`; $('saveOne').textContent = s.saved ? 'Save again' : 'Save'; $('shotWhere').textContent = where([s]); $('shotAlbum').hidden = !ios; calm(); show('shot');
}
const calm = () => { clearTimeout(sure); sure = 0; $('drop').textContent = 'Delete'; };
$('drop').onclick = async () => { if (!sure) { $('drop').textContent = 'Delete for good?'; sure = setTimeout(calm, 4000); return; } calm(); await remove([seen]); $('shot').close(); };
$('shot').onclose = () => { $('big').replaceChildren(); calm(); };
$('shotDone').onclick = () => $('shot').close(); $('saveOne').onclick = () => save([seen], $('shotText'));
for (const id of ['rollAlbum', 'shotAlbum']) $(id).onclick = () => show('album'); $('albumDone').onclick = () => $('album').close();
// Photos from older versions have a blurry little picture. Each gets a sharp one, the first time the roll is opened.
let tidying = false;
async function sharpen() {
  if (tidying) return; tidying = true;
  for (const s of [...roll]) if (s.kind === 'photo' && s.edge !== SMALL && s.small && $('roll').open) {
    const had = !!s.blob, i = new Image(), from = URL.createObjectURL(await fileOf(s).catch(() => new Blob()));
    try {
      i.src = from; await i.decode(); const thumb = await small(i); if (!thumb || !roll.includes(s)) continue;
      s.thumb = thumb; s.small = await thumb.arrayBuffer(); s.edge = SMALL; await store(['roll'], 'readwrite', r => r.put(row(s)));
      const k = 't' + s.id; URL.revokeObjectURL(urls.get(k)); urls.delete(k); for (const i of [$('shots').children[roll.indexOf(s)]?.firstChild, roll[0] === s && $('last')]) if (i) i.src = url(k, thumb);
    } catch (e) { console.warn('small picture:', e.message); } finally { i.src = ''; URL.revokeObjectURL(from); if (!had) s.blob = null; }
  }
  tidying = false;
}
$('rollGo').onclick = () => { drawRoll(); show('roll'); sharpen(); }; $('rollDone').onclick = () => $('roll').close();
$('saveAll').onclick = () => save(waiting().slice(0, BATCH), $('rollText')); $('clear').onclick = () => remove(roll.filter(s => s.saved));

/* ---------- starting up ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (rec) stop(); if (!ios && !edit && !rec) halt(); }
  else if (!edit && $('say').hidden) wake();
});
async function offline() {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('sw.js'), had = !!navigator.serviceWorker.controller;
  const offer = w => { if (!had) return; note('An update is ready.', 0); const b = Object.assign(document.createElement('button'), { className: 'btn', textContent: 'Update' }); b.onclick = () => w.postMessage('update'); $('note').append(b); };
  if (reg.waiting) offer(reg.waiting);
  reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  let once; if (had) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!once) { once = true; location.reload(); } });
}
drawFilms(); drawMode(); drawRoll();
document.querySelector('#films [aria-selected=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
recall().catch(e => console.warn('roll:', e));
try { lab = new Lab($('finder')); loop(); start(); } catch (e) { console.error(e); tell('This browser can’t show film looks', 'Grainy needs iOS 15 or later, or an up-to-date Chrome.', ''); }
// The phone took the graphics away. It usually gives them back. If not, start again, once everything taken is safely stored.
let gone;
$('finder').addEventListener('webglcontextlost', e => { e.preventDefault(); if (rec) stop(); const again = () => { gone = setTimeout(() => rec || busy || taking || storing ? again() : location.reload(), 2000); }; again(); });
$('finder').addEventListener('webglcontextrestored', () => { clearTimeout(gone); lab = new Lab($('finder')); fed = null; dirty = true; if (edit) edit.fresh = true; });
if (ios && !home) setTimeout(() => { if ($('say').hidden) note('For the full screen: tap Share, then Add to Home Screen.', 6000); }, 4000);
offline().catch(e => console.warn('offline:', e));
}
