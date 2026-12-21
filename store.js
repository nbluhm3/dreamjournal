// Saves everything on this device, in the browser's built-in database (IndexedDB).
let opening;
function open() {
  return opening ||= new Promise((done, fail) => {
    const r = indexedDB.open('dream-journal', 1);
    r.onupgradeneeded = () => { for (const s of ['dreams', 'audio', 'trash']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('settings'); };
    r.onsuccess = () => done(r.result);
    r.onerror = () => { opening = null; fail(r.error); };
  });
}
async function run(name, mode, work) {
  const db = await open();
  return new Promise((done, fail) => {
    const t = db.transaction(name, mode), r = work(t.objectStore(name));
    t.oncomplete = () => done(r.result);
    t.onerror = t.onabort = () => fail(t.error || r.error);
  });
}
export const get = (name, id) => run(name, 'readonly', s => s.get(id));
export const all = name => run(name, 'readonly', s => s.getAll());
export const put = (name, value, key) => run(name, 'readwrite', s => key === undefined ? s.put(value) : s.put(value, key));
export const del = (name, id) => run(name, 'readwrite', s => s.delete(id));
export const setting = key => get('settings', key);
export const setSetting = (key, value) => put('settings', value, key);

// One saved dream: { id, data, updated, base, dirty, deleted }
// "dirty" means it has changes that are not synced yet.
// "base" is the version last seen on the server.
export async function saveDream(id, data, deleted = false) {
  const old = await get('dreams', id);
  const rec = { id, data, deleted, dirty: true, base: old?.base, updated: Math.max(Date.now(), (old?.updated || 0) + 1) };
  await put('dreams', rec);
  return rec;
}
// Recordings nobody uses any more are deleted a minute later, so Undo can still save them
export const throwAway = async audios => { for (const a of audios || []) await put('trash', { id: a.id, at: Date.now() }); };
