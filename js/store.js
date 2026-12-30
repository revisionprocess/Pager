// Sites live in IndexedDB on this device (localStorage is too small for photos).
let dbp = null;
const db = () => (dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('fourby', 1); // the app's first name; changing it would lose everyone's saved pages
  r.onupgradeneeded = () => r.result.createObjectStore('sites', { keyPath: 'id' });
  r.onsuccess = () => {
    r.result.onclose = () => { dbp = null; };
    r.result.onversionchange = () => { r.result.close(); dbp = null; };
    ok(r.result);
  };
  r.onerror = () => no(r.error);
}));
async function attempt(mode, fn) {
  const tx = (await db()).transaction('sites', mode);
  const req = fn(tx.objectStore('sites'));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
/** Phones drop the connection while the app is in the background, so a failure is tried once more on a new one. */
const run = async (mode, fn) => {
  try { return await attempt(mode, fn); } catch { dbp = null; return attempt(mode, fn); }
};
export const all = () => run('readonly', (s) => s.getAll());
export const get = (id) => run('readonly', (s) => s.get(id));
export const put = (site) => run('readwrite', (s) => s.put(site));
export const del = (id) => run('readwrite', (s) => s.delete(id));
