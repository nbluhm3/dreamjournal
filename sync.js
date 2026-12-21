// Keeps your devices matching, through your own Supabase project.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { get, all, put, del, setting, setSetting } from './store.js';

const base = SUPABASE_URL.trim().replace(/\/(rest\/v1\/?)?$/, ''), key = SUPABASE_KEY.trim();
export const configured = !!(base && key);
export const account = () => setting('session');

async function call(path, { token, headers, ...options } = {}) {
  const r = await fetch(base + path, { ...options, headers: { apikey: key, ...(token && { Authorization: 'Bearer ' + token }), ...headers } });
  if (r.ok) return r;
  const body = await r.json().catch(() => ({}));
  throw Object.assign(new Error(body.msg || body.message || body.error_description || 'Error ' + r.status), { status: r.status });
}
const json = body => ({ method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });

async function keep(r) {
  const s = await r.json();
  const session = { token: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000, user: s.user.id, email: s.user.email };
  await setSetting('session', session);
  return session;
}
export const signIn = async (email, password) => keep(await call('/auth/v1/token?grant_type=password', json({ email, password })));
export const signOut = () => setSetting('session', null);

let renewing;
async function session() {
  const s = await account();
  if (!s) throw Object.assign(new Error('Not signed in'), { status: 401 });
  if (s.until - Date.now() > 60000) return s;
  return renewing ||= call('/auth/v1/token?grant_type=refresh_token', json({ refresh_token: s.refresh })).then(keep)
    .catch(async e => { if (e.status === 400 || e.status === 401) await signOut(); throw e; })
    .finally(() => renewing = null);
}

// Get a recording from this device, or fetch it from the server the first time
export async function audio(id) {
  const here = await get('audio', id);
  if (here) return here.blob;
  const s = await session();
  const blob = await (await call(`/storage/v1/object/authenticated/recordings/${s.user}/${id}`, { token: s.token })).blob();
  await put('audio', { id, blob, uploaded: true });
  return blob;
}

const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

let running, again;
export function sync() {
  if (running) { again = true; return running; }
  return running = (async () => { do { again = false; await once(); } while (again); })().finally(() => running = null);
}

async function once() {
  const s = await session(), token = s.token;
  // 1. What does the server have that this device has not seen?
  const remote = [];
  for (let from = 0; ; from += 1000) {
    const page = await (await call(`/rest/v1/dreams?select=id,updated&order=id&limit=1000&offset=${from}`, { token })).json();
    remote.push(...page);
    if (page.length < 1000) break;
  }
  const mine = new Map((await all('dreams')).map(d => [d.id, d]));
  const wanted = remote.filter(r => mine.get(r.id)?.base !== r.updated).map(r => r.id);
  for (let i = 0; i < wanted.length; i += 50) {
    const rows = await (await call(`/rest/v1/dreams?select=id,data,updated,deleted&id=in.(${wanted.slice(i, i + 50)})`, { token })).json();
    for (const row of rows) await receive(row);
  }
  // 2. Send what changed here
  for (const d of (await all('dreams')).filter(d => d.dirty)) {
    if (!d.deleted) for (const a of d.data.audio || []) {
      const rec = await get('audio', a.id);
      if (!rec || rec.uploaded) continue;
      await call(`/storage/v1/object/recordings/${s.user}/${a.id}`, { method: 'POST', token, body: rec.blob, headers: { 'Content-Type': rec.blob.type, 'x-upsert': 'true' } });
      await put('audio', { ...rec, uploaded: true });
    }
    const send = json({ id: d.id, data: d.deleted ? {} : d.data, updated: d.updated, deleted: d.deleted });
    await call('/rest/v1/dreams?on_conflict=id', { ...send, token, headers: { ...send.headers, Prefer: 'resolution=merge-duplicates,return=minimal' } });
    const now = await get('dreams', d.id);   // it may have been edited while we were sending
    await put('dreams', { ...now, base: d.updated, dirty: now.updated !== d.updated });
  }
  await emptyTrash(s);
}

async function receive(row) {
  const here = await get('dreams', row.id);
  const theirs = { ...row, base: row.updated, dirty: false };
  if (!here || !here.dirty || same(here.data, row.data)) {
    if (row.deleted) for (const a of here?.data.audio || []) await put('trash', { id: a.id, at: 0 });
    return put('dreams', theirs);
  }
  // Changed on both devices. An edit always beats a delete; two edits are both kept.
  if (row.deleted) return put('dreams', { ...here, base: row.updated });
  if (here.deleted) return put('dreams', theirs);
  const newer = here.updated > row.updated, extra = newer ? row.data : here.data;
  await put('dreams', { id: crypto.randomUUID(), data: { ...extra, title: ((extra.title || '') + ' (other version)').trim() }, updated: Date.now(), dirty: true, deleted: false });
  return put('dreams', newer ? { ...here, base: row.updated } : theirs);
}

export async function emptyTrash(s) {
  const old = (await all('trash')).filter(t => Date.now() - t.at > 60000);
  if (!old.length) return;
  const inUse = new Set((await all('dreams')).filter(d => !d.deleted).flatMap(d => (d.data.audio || []).map(a => a.id)));
  ((await setting('draft'))?.audio || []).forEach(a => inUse.add(a.id));
  for (const { id } of old) {
    if (!inUse.has(id)) {
      if (s) await call('/storage/v1/object/recordings', { ...json({ prefixes: [`${s.user}/${id}`] }), method: 'DELETE', token: s.token });
      await del('audio', id);
    }
    await del('trash', id);
  }
}
