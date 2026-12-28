// The main app: what you see and what the buttons do.
import { get, all, put, setting, setSetting, saveDream, throwAway } from './store.js';
import { record, transcribe } from './voice.js';
import * as cloud from './sync.js';

/* ---------- Small helpers ---------- */
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const button = (text, cls, click) => { const b = el('button', text, cls); b.type = 'button'; b.onclick = click; return b; };
const chip = (text, on, click) => { const b = button(text, 'chip', click); if (on !== null) b.setAttribute('aria-pressed', on); return b; };
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const show = (s, options) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, options); };
const clock = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const join = (a, b) => a + (a && !/\s$/.test(a) ? ' ' : '') + b;
/* Counts how often each value appears, most used first */
const ranked = values => { const n = new Map(); values.filter(Boolean).forEach(v => n.set(v, (n.get(v) || 0) + 1)); return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };

let toastTimer;
function toast(message, undo) {
  const t = $('toast'), b = t.querySelector('button'), hide = () => { try { t.hidePopover(); } catch {} };
  t.querySelector('span').textContent = message;
  b.hidden = !undo; b.onclick = () => { hide(); undo(); };
  hide(); try { t.showPopover(); } catch {}
  clearTimeout(toastTimer); toastTimer = setTimeout(hide, undo ? 9000 : 4000);
}

/* ---------- Tonight's moon ---------- */
{
  const age = ((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588) % 1;
  const c = Math.cos(2 * Math.PI * age);
  $('lit').setAttribute('d', `M0-50A50 50 0 0 1 0 50A${Math.abs(c) * 50} 50 0 0 ${c > 0 ? 0 : 1} 0-50Z`);
  if (age >= .5) $('lit').setAttribute('transform', 'scale(-1 1)');
  // The darker the moon, the more stars come out. At new moon the moon disappears.
  const light = (1 - c) / 2;   // 0 is a new moon, 1 is a full moon
  $('glow').setAttribute('opacity', light * .06);
  $('shade').setAttribute('opacity', Math.min(1, light * 12));
  $('lit').setAttribute('opacity', Math.min(1, light * 40));
  const spot = (i, step) => (i * step) % 1;   // spreads the stars out, the same way every night
  for (let i = 0; i < Math.round(6 + 84 * (1 - light) ** 2); i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const x = 2 + 96 * spot(i + 1, .7548777), y = 3 + 70 * spot(i + 1, .5698403);
    s.setAttribute('cx', x + '%'); s.setAttribute('cy', y + '%');
    if (x < 58 && y > 8 && y < 48) s.setAttribute('fill-opacity', .3);   // fainter behind the words
    s.setAttribute('r', [.8, 1.1, .7, 1.6, .9, 1.2, 2][i % 7]); s.style.animationDelay = -(i * 1.7 % 10) + 's';
    $('stars').append(s);
  }
  const names = ['new moon', 'waxing crescent', 'first quarter moon', 'waxing gibbous moon', 'full moon', 'waning gibbous moon', 'last quarter moon', 'waning crescent'];
  $('tonight').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + ', under a ' + names[Math.round(age * 8) % 8];
}

/* ---------- The list of dreams ---------- */
const FILTERS = ['search', 'ftag', 'fplace', 'from', 'to'];
let dreams = [], limit = 50;
const opened = new Set();
const blank = () => ({ title: '', text: '', date: '', place: '', lat: null, lon: null, tags: [], quick: false, created: '', audio: [] });

async function load() {
  dreams = (await all('dreams')).filter(d => !d.deleted).map(d => ({ ...blank(), ...d.data, id: d.id }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
  fillChoices('ftag', dreams.flatMap(d => d.tags));
  fillChoices('fplace', dreams.map(d => d.place));
  draw();
}
/* Fills a drop-down in A to Z order, with how many dreams have each choice */
function fillChoices(id, values) {
  const list = $(id), was = list.value, found = ranked(values).sort((a, b) => a[0].localeCompare(b[0]));
  list.replaceChildren(new Option('Any', ''), ...found.map(([v, n]) => new Option(`${v} (${n})`, v)));
  list.value = found.some(([v]) => v === was) ? was : '';
}
function matches() {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  return dreams.filter(d => {
    const text = [d.title, d.text, d.place, ...d.tags].join(' ').toLowerCase();
    return words.every(w => text.includes(w)) && (!$('ftag').value || d.tags.includes($('ftag').value))
      && (!$('fplace').value || d.place === $('fplace').value)
      && (!$('from').value || d.date >= $('from').value) && (!$('to').value || d.date <= $('to').value);
  });
}
function pickTag(t) { if (phone.matches) openSearch(); $('ftag').value = $('ftag').value === t ? '' : t; limit = 50; draw(); }

function draw() {
  const found = matches(), n = dreams.length, filtering = FILTERS.some(id => $(id).value), out = [];
  let month = '';
  for (const d of found.slice(0, limit)) {
    const m = show(d.date, { month: 'long', year: 'numeric' });
    if (m !== month) out.push(el('h2', month = m));
    out.push(card(d));
  }
  $('list').replaceChildren(...out);
  $('more').hidden = found.length <= limit; $('clear').hidden = !filtering;
  $('status').textContent = !n ? 'No dreams saved yet. Your first one will appear here.'
    : filtering ? (found.length ? `${found.length} of ${n} dreams match` : 'No dreams match. Try fewer words or clear the filters.')
    : `${n} ${n === 1 ? 'dream' : 'dreams'} saved`;
}

function card(d) {
  const a = el('article'), day = el('div', show(d.date, { weekday: 'short', day: 'numeric' }), 'day'), body = el('div'), row = el('div', '', 'row');
  day.append(el('span', show(d.date, { month: 'short', year: 'numeric' })));
  if (d.title) body.append(el('h3', d.title));
  const long = d.text.length > 280 || d.text.split('\n').length > 4;
  const p = el('p', d.text || (d.audio.some(x => !x.done) ? 'Voice recording, not turned into text yet' : 'Voice recording'), long && !opened.has(d.id) ? 'short' : ''); body.append(p);
  if (d.place) body.append(el('p', d.place, 'facts'));
  d.audio.forEach(x => body.append(player(x)));
  d.tags.forEach(t => row.append(chip(t, $('ftag').value === t, () => pickTag(t))));
  if (long) {
    const b = button(opened.has(d.id) ? 'Show less' : 'Read all', 'link', () => { const o = !opened.has(d.id); o ? opened.add(d.id) : opened.delete(d.id); p.className = o ? '' : 'short'; b.textContent = o ? 'Show less' : 'Read all'; });
    row.append(b);
  }
  row.append(button(d.quick ? 'Add details' : 'Edit', 'link', () => openEditor(d)), button('Delete', 'link', () => remove(d)));
  body.append(row); a.append(day, body);
  return a;
}

/* A recording with its Play button, and a way to make the text if that has not happened */
function player(x, onRemove) {
  const box = el('div', '', 'player');
  const play = button(`Play recording (${clock(x.seconds || 0)})`, '', async () => {
    play.disabled = true;
    try {
      const sound = el('audio'); sound.controls = true;
      sound.src = URL.createObjectURL(await cloud.audio(x.id));
      play.replaceWith(sound); sound.play().catch(() => {});
    } catch { play.disabled = false; toast('This recording is on your other device or online. Connect and sign in to play it.'); }
  });
  box.append(play);
  if (working.has(x.id)) { const s = el('span', working.get(x.id), 'hint'); s.dataset.job = x.id; box.append(s); }
  else if (!x.done) box.append(button('Turn into text', '', () => toText(x)));
  if (onRemove) box.append(button('Remove', 'link', onRemove));
  return box;
}

async function remove({ id }) {
  const { data } = await get('dreams', id);
  await saveDream(id, data, true); await throwAway(data.audio); await load(); syncSoon();
  toast('Dream deleted', async () => { await saveDream(id, data); await load(); syncSoon(); });
}

/* ---------- Turning speech into text ---------- */
const working = new Map();   // recordings being worked on, with a progress message
function progress(id, message) {
  const shown = document.querySelectorAll(`[data-job="${id}"]`), known = working.has(id);
  message ? working.set(id, message) : working.delete(id);
  if (message && known) return shown.forEach(s => s.textContent = message);
  if (form) drawRecordings(); else draw();
}
async function toText(x) {
  if (working.has(x.id)) return;
  progress(x.id, 'Getting ready…');
  let text;
  try { text = await transcribe(await cloud.audio(x.id), await setting('model') || 'base.en', m => progress(x.id, m)); }
  catch (e) { console.warn(e); progress(x.id); toast('Could not turn it into text yet. The recording is safe, so you can try again.'); return; }
  while (saving) await new Promise(r => setTimeout(r, 100));
  // Put the words where the recording is now: the open editor, or a dream already saved
  const here = form?.audio.find(a => a.id === x.id), draft = await setting('draft');
  if (here) {
    here.done = true; form.text = $('text').value = join(form.text, text); keepDraft();
  } else if (draft?.audio.some(a => a.id === x.id)) {
    draft.audio.find(a => a.id === x.id).done = true; draft.text = join(draft.text, text); await setSetting('draft', draft);
  } else {
    const rec = (await all('dreams')).find(d => !d.deleted && d.data.audio?.some(a => a.id === x.id));
    if (rec) {
      await saveDream(rec.id, { ...rec.data, text: join(rec.data.text, text), audio: rec.data.audio.map(a => a.id === x.id ? { ...a, done: true } : a) });
      await load(); syncSoon();
    }
  }
  if (!text) toast('No words were heard in that recording.');
  progress(x.id);
}

/* ---------- Writing screen ---------- */
let form = null, before = [], recorder = null, starting = false, saving = false;

function keepDraft() { if (form && !form.id) setSetting('draft', form.text.trim() || form.title || form.tags.length || form.audio.length ? form : null); }
async function drawDraft() {
  const draft = await setting('draft');
  $('new').textContent = draft ? 'Continue your draft' : 'Write a dream';
  if ($('newlabel')) $('newlabel').textContent = draft ? 'Your draft' : 'New dream';
}

async function openEditor(dream, quick) {
  form = dream ? { ...structuredClone(dream), quick: false } : { ...blank(), ...await setting('draft'), quick: !!quick };
  before = form.audio.map(a => a.id);
  $('editor').className = form.quick ? 'quick' : '';
  $('edtitle').textContent = form.id ? 'Edit dream' : form.quick ? 'Night capture' : 'New dream';
  $('close').textContent = form.id ? 'Cancel' : 'Close';
  $('discard').hidden = !!form.id; $('error').hidden = true;
  for (const k of ['text', 'title', 'place']) $(k).value = form[k];
  $('date').value = form.date || today();
  $('tag').value = $('geohint').textContent = $('rechint').textContent = '';
  drawChoices(); drawRecordings();
  if (!$('editor').open) $('editor').showModal();
  // Leave the keyboard closed for new dreams so the Record button is easy to reach
  (form.id || form.text ? $('text') : $('record')).focus();
  if (!form.id && form.lat === null && await setting('autogeo')) locate();
}
function drawChoices() {
  $('mytags').replaceChildren(...form.tags.map(t => {
    const b = chip(t + ' ×', true, () => { form.tags = form.tags.filter(x => x !== t); changed(); });
    b.setAttribute('aria-label', 'Remove tag ' + t); return b;
  }));
  const typed = $('tag').value.trim().toLowerCase();
  $('suggest').replaceChildren(...ranked(dreams.flatMap(d => d.tags)).map(([t]) => t).filter(t => !form.tags.includes(t) && t.includes(typed)).slice(0, 8)
    .map(t => chip('+ ' + t, null, () => { $('tag').value = ''; addTags(t); })));
  $('places').replaceChildren(...ranked(dreams.map(d => d.place)).slice(0, 6).map(([p]) => chip(p, form.place === p, () => {
    const known = dreams.find(d => d.place === p && d.lat !== null);
    form.place = $('place').value = p; form.lat = known?.lat ?? null; form.lon = known?.lon ?? null; $('geohint').textContent = ''; changed();
  })));
}
function drawRecordings() {
  $('recordings').replaceChildren(...form.audio.filter(x => x.id !== recorder?.x.id).map(x => player(x, () => {
    form.audio = form.audio.filter(a => a.id !== x.id); drawRecordings(); keepDraft();
    if (!form.id) throwAway([x]);   // when editing, this waits until Save
  })));
}
function changed() { drawChoices(); keepDraft(); }
function addTags(text) {
  for (const t of text.toLowerCase().split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean)) if (!form.tags.includes(t)) form.tags.push(t);
  changed();
}
function takeTag() { const t = $('tag').value; $('tag').value = ''; if (t.trim()) addTags(t); }
function problem(message) { $('error').textContent = message; $('error').hidden = false; $('error').scrollIntoView({ block: 'center' }); }

async function startRecording() {
  if (starting) return;
  starting = true; $('rechint').textContent = 'Starting the microphone…';
  const x = { id: crypto.randomUUID(), seconds: 0, done: false }, target = form;
  try {
    const r = await record({
      onTime: s => { if (recorder?.x !== x) return; x.seconds = s; $('record').textContent = `Stop recording (${clock(s)})`; },
      onSoFar: async blob => { if (recorder?.x !== x) return; await put('audio', { id: x.id, blob }); keepDraft(); }
    });
    if (form !== target) { r.stop(); return; }   // the screen was closed meanwhile
    recorder = { x, stop: r.stop }; form.audio.push(x);
    $('record').classList.add('on'); $('record').textContent = 'Stop recording (0:00)'; $('rechint').textContent = 'Listening. The screen stays on until you stop.';
    r.ended.then(() => { if (recorder?.x === x) finishRecording(); });   // the phone may end it itself, for a call
  } catch (e) {
    $('rechint').textContent = e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in your browser settings, or type instead.' : 'No microphone could be started. You can type instead.';
  } finally { starting = false; }
}
let finishing;
function finishRecording() {
  return finishing ||= (async () => {
    const { x, stop } = recorder, { blob, seconds } = await stop();
    x.seconds = seconds; await put('audio', { id: x.id, blob });
    recorder = null; $('record').classList.remove('on'); $('record').textContent = 'Record more'; $('rechint').textContent = '';
    keepDraft(); drawRecordings(); toText(x);
  })().finally(() => finishing = null);
}

async function closeEditor() {
  if (recorder) await finishRecording();
  if (form.id) await throwAway(form.audio.filter(a => !before.includes(a.id))); else keepDraft();
  form = null; endEditor();
}
function endEditor() { $('editor').close(); $('record').textContent = 'Record your dream'; drawDraft(); draw(); }

async function save() {
  if (saving) return;
  saving = true; $('save').disabled = true; $('error').hidden = true;
  try {
    if (recorder) await finishRecording();
    takeTag();
    if (!form.text.trim() && !form.audio.length) return problem('Record, or write at least a few words first.');
    // The id is chosen once, so pressing Save again never makes a second copy
    form.newId ||= form.id || crypto.randomUUID();
    const { id, newId, ...data } = structuredClone(form), old = id && await get('dreams', id);
    await saveDream(newId, { ...data, title: data.title.trim(), text: data.text.trim(), place: data.place.trim(), date: data.date || today(), created: data.created || new Date().toISOString() });
    if (id) await throwAway(old?.data.audio?.filter(a => !data.audio.some(b => b.id === a.id)));
    else await setSetting('draft', null);
    form = null; await load(); endEditor(); toast('Dream saved'); syncSoon();
    navigator.storage?.persist?.();   // ask the browser never to clear this
  } catch (e) { console.warn(e); problem('That did not save. This device may be out of space. Your words are still here, so try again.'); }
  finally { saving = false; $('save').disabled = false; }
}

/* ---------- Location: learns your places by itself, without a map company ---------- */
const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));
function locate() {
  const target = form;
  if (!navigator.geolocation) return $('geohint').textContent = 'This browser does not share location. You can type it.';
  $('geohint').textContent = 'Finding where you are…';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    setSetting('autogeo', true);
    if (form !== target) return;
    form.lat = +coords.latitude.toFixed(5); form.lon = +coords.longitude.toFixed(5);
    const near = dreams.filter(d => d.place && d.lat !== null).map(d => [metres(form, d), d.place]).sort((a, b) => a[0] - b[0])[0];
    if (!form.place && near?.[0] < 300) form.place = $('place').value = near[1];
    $('geohint').textContent = form.place ? 'Location saved with this dream.' : 'New place. Give it a name and it will fill in by itself next time you are here.';
    changed();
  }, e => { if (form === target) $('geohint').textContent = e.code === 1 ? 'Location is blocked for this site. You can type it.' : 'Could not find your location. You can type it.'; },
  { timeout: 15000, maximumAge: 300000 });
}

/* ---------- Syncing ---------- */
let syncTimer;
function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 800); }
async function syncNow() {
  if (!cloud.configured || !await cloud.account()) { cloud.emptyTrash().catch(() => {}); return drawSync(); }
  $('syncstate').textContent = 'Syncing…';
  try { await cloud.sync(); drawSync('Synced at ' + new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })); }
  catch (e) { console.warn(e); drawSync(!navigator.onLine || e instanceof TypeError ? 'Not synced yet: could not reach your storage. Your dreams are safe on this device.' : 'Not synced yet: ' + e.message + '. Your dreams are safe on this device.'); }
  await load();
}
async function drawSync(message) {
  const who = await cloud.account();
  $('syncstate').textContent = message || (who ? 'Signed in' : cloud.configured ? 'Saved on this device only. To sync, press the gear and sign in.' : 'Saved on this device only.');
  $('syncinfo').textContent = !cloud.configured ? 'Not set up yet. The README file that came with this app has the steps. Until then, dreams stay on this device.'
    : who ? 'Signed in as ' + who.email + '.' : 'Sign in with the account you made in Supabase.';
  $('signin').hidden = !cloud.configured || !!who; $('signedin').hidden = !who;
}
$('signin').onsubmit = async e => {
  e.preventDefault(); $('syncinfo').textContent = 'Signing in…';
  try { await cloud.signIn($('email').value.trim(), $('password').value); $('password').value = ''; await drawSync(); toast('Signed in'); syncNow(); }
  catch (x) { $('syncinfo').textContent = x instanceof TypeError ? 'Could not reach your storage. Check your connection and the address in config.js.' : 'Could not sign in: ' + x.message; }
};
$('signout').onclick = async () => { await cloud.signOut(); drawSync(); };
$('syncnow').onclick = async () => { await syncNow(); toast($('syncstate').textContent); };

/* ---------- Backup ---------- */
const toUrl = blob => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
$('export').onclick = async () => {
  $('backhint').textContent = 'Preparing your backup…';
  const recordings = {}; let missing = 0;
  if ($('withaudio').checked) for (const a of dreams.flatMap(d => d.audio)) try { recordings[a.id] = await toUrl(await cloud.audio(a.id)); } catch { missing++; }
  const a = el('a'); a.download = `dream-journal-${today()}.json`;
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'dream-journal', dreams, recordings }, null, 2)], { type: 'application/json' }));
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  $('backhint').textContent = `Backup made. Dreams in it: ${dreams.length}.` + (missing ? ` Recordings that could not be reached and are not in it: ${missing}.` : '');
};
$('import').onclick = () => $('file').click();
const text = v => typeof v === 'string' ? v : '';
const isDate = v => /^\d{4}-\d\d-\d\d$/.test(v);
$('file').onchange = async () => {
  const f = $('file').files[0]; if (!f) return;
  try {
    const { app, dreams: list, recordings = {} } = JSON.parse(await f.text());
    if (app !== 'dream-journal' || !Array.isArray(list)) throw new Error('Not a backup');
    let added = 0;
    for (const d of list) {
      if (!/^[\da-f-]{36}$/i.test(d.id)) continue;
      const old = await get('dreams', d.id); if (old && !old.deleted) continue;
      const audio = (Array.isArray(d.audio) ? d.audio : []).filter(a => /^[\da-f-]{36}$/i.test(a?.id)).map(a => ({ id: a.id, seconds: +a.seconds || 0, done: !!a.done }));
      for (const a of audio) if (text(recordings[a.id]).startsWith('data:audio/')) await put('audio', { id: a.id, blob: await (await fetch(recordings[a.id])).blob() });
      await saveDream(d.id, { title: text(d.title), text: text(d.text), date: isDate(d.date) ? d.date : today(), place: text(d.place), lat: d.lat ?? null, lon: d.lon ?? null, tags: (d.tags || []).map(String), quick: !!d.quick, created: text(d.created), audio });
      added++;
    }
    $('backhint').textContent = `Dreams added: ${added}.` + (list.length > added ? ` Skipped because they were already here or could not be read: ${list.length - added}.` : '');
    await load(); syncSoon();
  } catch (e) { console.warn(e); $('backhint').textContent = 'That file could not be read as a dream journal backup.'; }
  $('file').value = '';
};
$('bring').onclick = async () => {
  let added = 0, skipped = 0;
  for (const part of $('paste').value.replace(/\r/g, '').split(/\n\n-{10}\n\n/)) {
    const [head, ...rest] = part.trim().split('\n'), m = head.match(/^(\d{4}-\d\d-\d\d)(?:: (.*))?$/);
    if (!m) { if (part.trim()) skipped++; continue; }
    const facts = [];   // the Place and Tags lines come before the dream itself
    while (rest.length && /^(Place: .*|Tags: .*|)$/.test(rest[0])) facts.push(rest.shift());
    const body = rest.join('\n').trim();
    const fact = name => facts.find(f => f.startsWith(name + ': '))?.slice(name.length + 2) || '';
    if (dreams.some(d => d.date === m[1] && d.text === body)) { skipped++; continue; }
    await saveDream(crypto.randomUUID(), { ...blank(), title: m[2] || '', text: body, date: m[1], place: fact('Place'), tags: fact('Tags').split(', ').filter(Boolean), created: new Date().toISOString() });
    added++;
  }
  $('pastehint').textContent = `Dreams added: ${added}.` + (skipped ? ` Skipped because they were already here or could not be read: ${skipped}.` : '');
  if (added) { $('paste').value = ''; await load(); syncSoon(); }
};

/* ---------- Buttons and boxes ---------- */
$('new').onclick = () => openEditor();
$('quick').onclick = () => openEditor(null, true);
$('record').onclick = () => recorder ? finishRecording() : startRecording();
$('close').onclick = closeEditor;
$('editor').addEventListener('cancel', e => { e.preventDefault(); if (!saving) closeEditor(); });
$('save').onclick = save;
$('discard').onclick = async () => {
  if (recorder) await finishRecording();
  const old = structuredClone(form); form = null; await setSetting('draft', null); await throwAway(old.audio); endEditor();
  if (old.text.trim() || old.audio.length) toast('Draft discarded', async () => { await setSetting('draft', old); openEditor(null, old.quick); });
};
for (const k of ['text', 'title', 'place', 'date']) $(k).oninput = () => { if (!form) return; form[k] = $(k).value; if (k === 'place') drawChoices(); keepDraft(); };
$('tag').oninput = () => $('tag').value.includes(',') ? takeTag() : drawChoices();
$('tag').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); takeTag(); } };
$('addtag').onclick = () => { takeTag(); $('tag').focus(); };
$('locate').onclick = locate;
for (const id of FILTERS) $(id).oninput = () => { limit = 50; draw(); };
$('clear').onclick = () => { for (const id of FILTERS) $(id).value = ''; draw(); };
$('more').onclick = () => { limit += 50; draw(); };
$('settings').onclick = async () => { $('model').value = await setting('model') || 'base.en'; $('autogeo').checked = !!await setting('autogeo'); await drawSync($('syncstate').textContent); $('panel').showModal(); };

/* ---------- Phone menu bar and Search screen ---------- */
const phone = matchMedia('(max-width:600px)');   // the same width as in style.css
let homeScroll = 0;
function openSearch() {
  if (document.body.classList.contains('searching')) return;
  homeScroll = scrollY; history.scrollRestoration = 'manual';
  history.pushState('search', '');   // so the phone's Back button returns to the front page
  document.body.classList.add('searching'); scrollTo(0, 0);
}
addEventListener('popstate', () => {
  if (!document.body.classList.contains('searching')) return;
  document.body.classList.remove('searching'); $('clear').click(); scrollTo(0, homeScroll);
});
// Each button presses the one named in its data-press. Search and home are screens, so they work differently
for (const b of document.querySelectorAll('[data-press]')) b.onclick = () => {
  const name = b.dataset.press;
  if (name === 'home') history.back();
  else if (name === 'search') { openSearch(); scrollTo(0, 0); $('search').focus({ preventScroll: true }); }
  else $(name).click();
};
$('panclose').onclick = () => $('panel').close();
$('model').onchange = () => setSetting('model', $('model').value);
$('autogeo').onchange = () => setSetting('autogeo', $('autogeo').checked);

/* ---------- Start up ---------- */
try { await load(); drawDraft(); syncNow(); }
catch (e) { console.warn(e); $('status').textContent = 'This browser would not open the journal storage. Try a normal window, not a private one.'; }
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncNow());
addEventListener('online', syncNow);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
