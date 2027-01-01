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
const tune = () => ({ ...TUNE, ...film().tune, ...mine.tunes[film().id] });

/* ---------- viewfinder ---------- */
const cam = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
cam.className = 'feed'; document.body.append(cam);   // Safari may stop a video that isn't on the page
let lab, dark, stream, facing = 'environment', lensId = '', lenses = [], zoom = 1, edit = null, rec = null, busy = false, dirty = true, starting = 0;
let noteTimer;
const note = (text, ms = 3500) => { clearTimeout(noteTimer); $('note').textContent = text || ''; $('note').hidden = !text; if (text && ms) noteTimer = setTimeout(() => { $('note').hidden = true; }, ms); };
const source = () => edit ? edit.el : cam;
const sizeOf = s => [s.videoWidth || s.naturalWidth || s.width, s.videoHeight || s.naturalHeight || s.height];
const shapeNow = () => edit ? edit.shape : mine.shape[mine.mode];
const crop = () => { const [w, h] = sizeOf(source()); return frame(w, h, SHAPES[shapeNow()] || Math.max(w, h) / Math.min(w, h), edit ? 1 : zoom); };

function paint() {
  const s = source(), [w, h] = sizeOf(s);
  if (!w || !lab) return;
  const f = crop(), box = $('view').getBoundingClientRect(), fit = Math.min(box.width / f.w, box.height / f.h), cw = Math.floor(f.w * fit), ch = Math.floor(f.h * fit);
  let pw, ph;
  if (mine.mode === 'video' && !edit) [pw, ph] = rec?.size || movieSize(f);   // what is on screen is exactly what is recorded
  else { const k = Math.min(Math.min(devicePixelRatio || 1, 2), 1600 / Math.max(cw, ch), Math.max(f.w, f.h) / Math.max(cw, ch)); pw = Math.round(cw * k); ph = Math.round(ch * k); }
  if (dirty) { lab.look(film(), tune()); lab.stamp(mine.stamp ? edit?.date || new Date() : null); dirty = false; }
  // Selfies look like a mirror on screen. For video only the screen is flipped, so words in the recording read correctly.
  const selfie = !edit && facing === 'user'; $('finder').classList.toggle('flipped', selfie && mine.mode === 'video');
  lab.draw(s, pw, ph, { crop: f.crop, mirror: selfie && mine.mode === 'photo', seed: Math.floor(performance.now() / 66) % 61 / 61 });
  const c = $('finder'), key = cw + 'x' + ch;
  if (c.dataset.fit !== key) { c.dataset.fit = key; c.style.width = cw + 'px'; c.style.height = ch + 'px'; $('lines').style.width = cw + 'px'; $('lines').style.height = ch + 'px'; }
  if (!rec) { const mp = f.w * f.h / 1e6, text = edit ? '' : mine.mode === 'video' ? `${Math.min(pw, ph)}p` : `${mp < 9.5 ? mp.toFixed(1) : Math.round(mp)} MP`; $('view').dataset.size = text; $('info').hidden = true; }
}
const movieSize = f => { const k = Math.min(1, 1920 / Math.max(f.w, f.h)); return [Video.even(f.w * k), Video.even(f.h * k)]; };
let last = -1, painted = 0;
function loop() {
  requestAnimationFrame(loop);
  const s = source(); if (document.hidden || busy && !rec) return;
  if (!edit && cam.currentTime === last && !dirty && performance.now() - painted < 60) return;   // nothing new from the camera yet
  last = cam.currentTime; painted = performance.now(); if (!edit || edit.kind === 'video' || dirty || edit.fresh) { if (edit) edit.fresh = false; paint(); }
}
addEventListener('resize', () => { dirty = true; });

/* ---------- the camera ---------- */
function halt() { stream?.getTracks().forEach(t => t.stop()); stream = null; cam.srcObject = null; $('torch').hidden = true; }
function tell(title, text, go) { $('sayTitle').textContent = title; $('sayText').textContent = text; $('sayGo').textContent = go || 'Turn on the camera'; $('sayGo').hidden = go === ''; $('say').hidden = false; $('view').dataset.size = ''; }
async function start() {
  const turn = ++starting; halt(); last = -1;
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
    $('say').hidden = true;
    const t = s.getVideoTracks()[0]; t.onended = () => { if (stream === s && !document.hidden) start(); };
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
const fingers = new Map(); let pinch;
$('view').addEventListener('pointerdown', e => { fingers.set(e.pointerId, e); if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom }; } });
$('view').addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, e); if (pinch && fingers.size === 2 && !edit) { const [a, b] = [...fingers.values()]; zoom = Math.min(5, Math.max(1, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); drawLens(); } });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('view').addEventListener(t, e => { fingers.delete(e.pointerId); pinch = null; });
$('torch').onclick = async () => { const on = $('torch').getAttribute('aria-pressed') !== 'true'; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); $('torch').setAttribute('aria-pressed', on); } catch { note('The light could not be switched on.'); } };
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; lensId = ''; zoom = 1; start(); };
$('sayGo').onclick = start;

/* ---------- film, exposure, adjustments ---------- */
const SLIDERS = [['warm', 'Warmth', -5, 5], ['tint', 'Tint', -5, 5], ['high', 'Highlights', -5, 5], ['low', 'Shadows', -5, 5], ['colour', 'Colour', -5, 5], ['grain', 'Grain', 0, 3], ['size', 'Grain size', 0, 2], ['glow', 'Glow', 0, 5], ['vignette', 'Vignette', 0, 5]];
const WORDS = { grain: ['Off', 'Low', 'Mid', 'High'], size: ['S', 'M', 'L'] };
const signed = v => v > 0 ? '+' + v : String(v).replace('-', '−');
function change(k, v) { const f = film(); mine.tunes[f.id] = { ...mine.tunes[f.id], [k]: v }; dirty = true; keep(); drawTune(); }
// Words on a film's colour: its own second colour if that reads well, otherwise black or white.
const light = hex => { const n = hex.length < 5 ? [...hex.slice(1)].map(c => c + c) : hex.slice(1).match(/../g), [r, g, b] = n.map(v => (v = parseInt(v, 16) / 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b + .05; };
const apart = (a, b) => Math.max(light(a) / light(b), light(b) / light(a)), onto = (a, b) => apart(a, b) >= 4.5 ? b : apart(a, '#111111') > apart(a, '#ffffff') ? '#111111' : '#ffffff';
function drawFilms() {
  $('films').replaceChildren(...films().map(f => {
    const b = document.createElement('button'); b.textContent = f.name;
    b.style.setProperty('--a', f.box[0]); b.style.setProperty('--b', onto(...f.box)); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', f.id === film().id); b.dataset.film = f.id;
    b.onclick = () => { mine.film = f.id; dirty = true; keep(); for (const x of $('films').children) x.setAttribute('aria-selected', x === b); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); drawTune(); };
    return b;
  }));
  drawTune();
}
function drawTune() {
  const f = film(), t = tune();
  $('filmName').textContent = f.name; $('filmLike').textContent = f.mine ? f.like : f.like ? `like ${f.like}` : f.about || '';
  $('evNow').textContent = t.ev ? signed(Math.round(t.ev * 10) / 10) : '0'; $('evDown').disabled = t.ev <= -2; $('evUp').disabled = t.ev >= 2;
  for (const [k] of SLIDERS) { $('s-' + k).value = t[k]; $('o-' + k).textContent = WORDS[k]?.[t[k]] ?? signed(t[k]); }
  $('forget').hidden = !f.mine; $('stamp').checked = mine.stamp; $('grid').checked = mine.grid; $('lines').hidden = !mine.grid;
}
for (const [k, name, min, max] of SLIDERS) {
  const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'range', id: 's-' + k, min, max, step: 1 }), o = Object.assign(document.createElement('output'), { id: 'o-' + k });
  l.append(name, i, o); i.oninput = () => change(k, +i.value); $('sliders').append(l);
}
const expose = d => change('ev', Math.max(-2, Math.min(2, Math.round((tune().ev + d / 3) * 3) / 3)));
$('evDown').onclick = () => expose(-1); $('evUp').onclick = () => expose(1);
$('tuneGo').onclick = () => { $('tune').hidden = false; }; $('tuneDone').onclick = () => { $('tune').hidden = true; };
$('stamp').onchange = () => { mine.stamp = $('stamp').checked; dirty = true; keep(); };
$('grid').onchange = () => { mine.grid = $('grid').checked; keep(); drawTune(); };
$('reset').onclick = () => { delete mine.tunes[film().id]; dirty = true; keep(); drawTune(); };
$('recipe').onsubmit = e => {
  e.preventDefault(); const name = $('recipeName').value.trim(); if (!name) return $('recipeName').focus();
  const f = film(), r = { id: 'r' + Date.now(), base: f.base || f.id, name, tune: tune(), box: f.box };
  mine.recipes.unshift(r); mine.film = r.id; $('recipeName').value = ''; $('recipeName').blur(); dirty = true; keep(); drawFilms(); $('films').scrollLeft = 0; $('tune').hidden = true; note(`${name} saved as a film.`);
};
$('forget').onclick = () => { const f = film(); mine.recipes = mine.recipes.filter(r => r.id !== f.id); delete mine.tunes[f.id]; mine.film = f.base; dirty = true; keep(); drawFilms(); note(`${f.name} deleted.`); };

$('shape').onclick = () => {
  const list = [...(edit ? ['Full'] : []), ...Object.keys(SHAPES)], next = list[(list.indexOf(shapeNow()) + 1) % list.length];
  if (edit) edit.shape = next; else { mine.shape[mine.mode] = next; keep(); }
  dirty = true; drawMode();
};
let delay = 0, counting;
$('timer').onclick = () => { delay = { 0: 3, 3: 10, 10: 0 }[delay]; $('timer').querySelector('b').textContent = delay || ''; $('timer').setAttribute('aria-label', `Self-timer, ${delay ? delay + ' seconds' : 'off'}`); };

function drawMode() {
  document.body.className = [mine.mode === 'video' && !edit ? 'video' : '', rec ? 'recording' : '', edit ? 'editing' : ''].join(' ').trim();
  $('mode').hidden = $('flip').hidden = $('timer').hidden = !!edit; $('cancel').hidden = !edit; $('shape').textContent = shapeNow();
  $('mPhoto').checked = mine.mode === 'photo'; $('mVideo').checked = mine.mode === 'video';
  $('mode').classList.toggle('off', !!rec || busy); for (const i of ['shape', 'flip', 'timer', 'rollGo', 'cancel']) $(i).disabled = !!rec || busy && i !== 'cancel'; $('open').hidden = !!rec || !!edit;
  $('shutter').setAttribute('aria-label', edit ? 'Keep it with this film' : rec ? 'Stop recording' : mine.mode === 'video' ? 'Start recording' : 'Take a photo'); drawLens();
}
for (const i of ['mPhoto', 'mVideo']) $(i).onchange = () => { mine.mode = $(i).value; keep(); drawMode(); dirty = true; start(); };

/* ---------- taking it ---------- */
const jpeg = canvas => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(Error('no picture')), 'image/jpeg', .93));
async function small(el) { const [w, h] = sizeOf(el), c = document.createElement('canvas'), k = Math.min(w, h); c.width = c.height = 240; c.getContext('2d').drawImage(el, (w - k) / 2, (h - k) / 2, k, k, 0, 0, 240, 240); return new Promise(r => c.toBlob(r, 'image/jpeg', .8)); }
function develop(el) {   // full size, on a second canvas so the viewfinder never flickers
  const f = crop(), k = Math.min(1, Math.sqrt(MAX / (f.w * f.h))), d = dark ??= new Lab();
  d.look(film(), tune()); d.stamp(mine.stamp ? edit?.date || new Date() : null);
  if (!d.draw(el, Math.round(f.w * k), Math.round(f.h * k), { crop: f.crop, seed: Math.random() })) throw Error('not drawn');
  return d.canvas;
}
async function photo() {
  document.body.classList.remove('snap'); void $('blink').offsetWidth; document.body.classList.add('snap');
  const c = develop(cam); await add({ kind: 'photo', blob: await jpeg(c), thumb: await small(c), w: c.width, h: c.height });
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
  const go = async () => { if (mine.mode === 'video') return record(); try { await photo(); } catch (e) { console.error(e); note('That photo could not be taken. Try again.'); } };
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
    edit = { kind, el, file, url, date, shape: 'Full', fresh: true }; starting++; halt(); $('say').hidden = true; dirty = true; drawMode(); note('Pick a film, then tap Keep.');
  } catch (e) { console.warn(e); URL.revokeObjectURL(url); document.querySelectorAll('.feed').forEach(x => x !== cam && x.remove()); note('That file could not be opened as a photo or video.', 6000); }
};
function closeEdit() { edit?.job?.abort(); edit?.el.pause?.(); if (edit?.kind === 'video') edit.el.remove(); URL.revokeObjectURL(edit?.url); edit = null; dirty = true; drawMode(); start(); }
$('cancel').onclick = () => { if (edit?.job) edit.job.abort(); else { closeEdit(); note(''); } };
async function keepEdit() {
  if (busy) return; busy = true; $('shutter').disabled = true; const e = edit; drawMode();
  try {
    if (e.kind === 'photo') { const c = develop(e.el); await add({ kind: 'photo', blob: await jpeg(c), thumb: await small(c), w: c.width, h: c.height }); }
    else {
      e.job = new AbortController(); e.el.pause(); stayAwake(); const f = crop(), size = movieSize(f), d = dark ??= new Lab(); d.look(film(), tune()); d.stamp(mine.stamp ? e.date : null);
      note('Developing 0%', 0); const thumb = await small(lab.canvas);
      const blob = await Video.develop(e.file, d, size, f.crop, p => note(`Developing ${Math.round(p * 100)}%. Keep Grainy open.`, 0), e.job.signal);
      if (e.job.signal.aborted) throw Object.assign(Error(), { code: 'cancelled' });
      await add({ kind: 'video', blob, thumb, w: size[0], h: size[1], seconds: e.el.duration });
    }
    busy = false; closeEdit(); note('Added to your roll.');
  } catch (x) {
    const off = x.code === 'cancelled' || e.job?.signal.aborted; e.job = null; if (!off) console.error(x);
    e.el.play?.().catch?.(() => {}); note(off ? 'Stopped.' : e.kind === 'video' ? 'This phone could not develop that video. Try a shorter one.' : 'That photo could not be developed. Try again.', 6000);
  }
  busy = false; $('shutter').disabled = false; relax(); drawMode();
}

/* ---------- the roll: shots wait here until they are saved ---------- */
let roll = []; const urls = new Map(), url = (id, blob) => { if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob)); return urls.get(id); };
// Kept as plain bytes in 8 MB pieces, because Safari can lose stored Blobs and a long video is too big to read whole.
// The pieces go in first and the shot's own row last, so a row always means a complete file.
const PIECE = 8 * 2 ** 20;
let opening; const db = () => opening ??= new Promise((ok, no) => { const r = indexedDB.open('grainy', 1); r.onupgradeneeded = () => { r.result.createObjectStore('roll', { keyPath: 'id' }); r.result.createObjectStore('files'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = async (names, mode, work) => { const t = (await db()).transaction(names, mode), q = work(...names.map(n => t.objectStore(n))); return new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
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
  Object.assign(shot, { type: shot.blob.type, id: Date.now() * 100 + count++ % 100, saved: false, name: `Grainy ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}-${two(count % 100)}.${shot.kind === 'photo' ? 'jpg' : shot.blob.type.includes('webm') ? 'webm' : 'mp4'}`, film: film().name });
  roll.unshift(shot); drawRoll();
  storing++; $('rollGo').ariaBusy = 'true';
  try { await keepShot(shot); } catch (e) { console.warn('roll:', e); erase(shot.id).catch(() => {}); note(`${e?.name === 'QuotaExceededError' ? 'Your phone is low on space' : 'Grainy couldn’t keep a copy'}. Save this before you close the app.`, 9000); }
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
  $('big').replaceChildren(el); $('shotText').textContent = `${s.film}, ${s.w} × ${s.h}`; $('saveOne').textContent = s.saved ? 'Save again' : 'Save'; $('shotWhere').textContent = where([s]); $('shotAlbum').hidden = !ios; calm(); $('shot').showModal();
}
const calm = () => { clearTimeout(sure); sure = 0; $('drop').textContent = 'Delete'; };
$('drop').onclick = async () => { if (!sure) { $('drop').textContent = 'Delete for good?'; sure = setTimeout(calm, 4000); return; } calm(); await remove([seen]); $('shot').close(); };
$('shot').onclose = () => { $('big').replaceChildren(); calm(); };
$('shotDone').onclick = () => $('shot').close(); $('saveOne').onclick = () => save([seen], $('shotText'));
for (const id of ['rollAlbum', 'shotAlbum']) $(id).onclick = () => $('album').showModal(); $('albumDone').onclick = () => $('album').close();
$('rollGo').onclick = () => { drawRoll(); $('roll').showModal(); }; $('rollDone').onclick = () => $('roll').close();
$('saveAll').onclick = () => save(waiting().slice(0, BATCH), $('rollText')); $('clear').onclick = () => remove(roll.filter(s => s.saved));

/* ---------- starting up ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (rec) stop(); if (!edit && !rec) halt(); }
  else if (!edit && !stream && $('say').hidden) start();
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
$('finder').addEventListener('webglcontextlost', e => { e.preventDefault(); if (!rec) location.reload(); });
if (ios && !home) setTimeout(() => { if ($('say').hidden) note('For the full screen: tap Share, then Add to Home Screen.', 6000); }, 4000);
offline().catch(e => console.warn('offline:', e));
}
