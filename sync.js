import { dump } from './db.js';
import { merge, stores } from './backup.js';
const read = k => localStorage.getItem('shotcard-' + k) || '';
const set = (k, v) => localStorage.setItem('shotcard-' + k, v);
let running;

export const configured = () => !!read('url');
export const pending = () => Number(read('changed')) > Number(read('synced'));
export const syncNow = () => running ||= run().finally(() => running = null);

async function run() {
  const started = Date.now();
  try {
    const body = { key: read('key') };
    for (const s of stores) body[s] = await dump(s);
    // a plain text body avoids a pre-flight request, which Apps Script cannot answer
    const res = await fetch(read('url'), { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    await merge(data);
    set('synced', started);
    set('error', '');
  } catch (e) { set('error', e.message); }
}

export function syncPanel(el, done) {
  const status = !configured() ? 'Not set up'
    : read('error') ? `Sync failed: ${read('error')}. Your data is still on this device.`
    : pending() || !read('synced') ? 'Changes waiting to sync'
    : `Synced ${new Date(Number(read('synced'))).toLocaleString('en-GB')}`;
  el.innerHTML = `<b>Google Sheets sync</b><p></p>${configured() ? '<button id="now">Sync now</button>' : ''}
    <details ${configured() ? '' : 'open'}><summary>Sync settings</summary>
    <label>Web app URL<input name="url" type="url"></label><label>Sync key<input name="key" type="password"></label>
    <button id="keep">Save and sync</button></details>`;
  el.querySelector('p').textContent = status;
  const q = s => el.querySelector(s);
  q('[name=url]').value = read('url');
  q('[name=key]').value = read('key');
  const go = async b => { b.disabled = true; b.textContent = 'Syncing…'; await syncNow(); done(); };
  if (q('#now')) q('#now').onclick = e => go(e.target);
  q('#keep').onclick = e => {
    const url = q('[name=url]').value.trim();
    if (url && !url.startsWith('https://')) return alert('The URL should start with https://');
    set('url', url); set('key', q('[name=key]').value); set('synced', '');
    url ? go(e.target) : done();
  };
}
