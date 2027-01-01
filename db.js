let db;
const open = () => db ||= new Promise((ok, no) => {
  const r = indexedDB.open('shotcard', 1);
  r.onupgradeneeded = () => ['players', 'courses', 'rounds', 'shots']
    .forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(store, mode, fn) {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const all = async s => (await run(s, 'readonly', o => o.getAll())).filter(x => !x.deletedAt);
export const get = (s, id) => run(s, 'readonly', o => o.get(id));
export const save = (s, rec) => {
  rec.id ||= crypto.randomUUID();
  rec.updatedAt = Date.now();
  localStorage.setItem('shotcard-changed', rec.updatedAt);
  return run(s, 'readwrite', o => o.put(rec));
};
export const dump = s => run(s, 'readonly', o => o.getAll());
export const put = (s, rec) => run(s, 'readwrite', o => o.put(rec));
