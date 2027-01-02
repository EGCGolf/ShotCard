import { all, get, save, put } from './db.js';
import { setup, play, card, history, rounds, roundLink, shotScreen } from './round.js';
import { exportBackup, importBackup } from './backup.js';
import { CLUBS } from './shots.js';
import { teeName } from './golf.js';
import { syncPanel, syncNow, configured, pending } from './sync.js';
import { stats } from './stats.js';
import seed from './courses.js';

const main = document.querySelector('main');
const pages = { home: 'Home', new: 'New Round', courses: 'Courses', stats: 'Stats', history: 'History', players: 'Players' };
const fields = { white: 'White', yellow: 'Yellow', par: 'Par', si: 'SI', red: 'Green', redPar: 'G Par', redSi: 'G SI' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const sum = a => a.reduce((x, y) => x + Number(y), 0);
const soon = text => `<p class="card">${text}</p>`;

async function players(id) {
  const list = await all('players');
  const p = list.find(x => x.id === id) || {};
  main.innerHTML = `<form class="card">
    <label>Name<input name="name" required value="${esc(p.name)}"></label>
    <label>Playing Handicap<input name="ph" type="number" min="-10" max="54" required value="${esc(p.ph)}"></label>
    <label>Handicap Index (optional; use -2 for +2)<input name="index" type="number" step="0.1" min="-10" max="54" value="${esc(p.index)}"></label>
    <label class="check"><input type="checkbox" name="me" ${p.me ? 'checked' : ''}> This is me (track my shots)</label>
    <label>My clubs, separated by commas<input name="clubs" value="${esc(p.clubs || CLUBS)}"></label>
    <button>${p.id ? 'Save changes' : 'Add player'}</button>
    ${p.id ? '<button type="button" id="del">Delete</button>' : ''}</form>` +
    list.map(x => `<a class="card" href="#players/${x.id}">${esc(x.name)}<b>PH ${esc(x.ph)}</b></a>`).join('');
  main.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.get('me')) for (const o of list) if (o.me && o.id !== p.id) await save('players', { ...o, me: false });
    await save('players', { ...p, me: !!f.get('me'), clubs: f.get('clubs'), name: f.get('name').trim(), ph: Number(f.get('ph')), index: f.get('index') === '' ? null : Number(f.get('index')) });
    p.id ? location.hash = 'players' : players();
  };
  const del = main.querySelector('#del');
  if (del) del.onclick = async () => {
    if (!confirm(`Delete ${p.name}?`)) return;
    await save('players', { ...p, deletedAt: Date.now() });
    location.hash = 'players';
  };
}

async function courses(id) {
  if (!id) {
    main.innerHTML = (await all('courses')).map(c =>
      `<a class="card" href="#courses/${c.id}">${esc(c.name)}<b>Par ${sum(c.par)}</b></a>`).join('') +
      '<a class="card" href="#courses/add">+ Add course</a>';
    return;
  }
  const c = id === 'add'
    ? { name: '', ...Object.fromEntries(Object.keys(fields).map(k => [k, Array(18).fill('')])) }
    : await get('courses', id);
  main.innerHTML = `<form><label>Course name<input name="name" required value="${esc(c.name)}"></label>
    <div class="scroll"><table><tr><th>Hole</th>${Object.values(fields).map(f => `<th>${f}</th>`).join('')}</tr>
    ${c.par.map((_, i) => `<tr><th>${i + 1}</th>${Object.keys(fields).map(k =>
      `<td><input type="number" min="1" required name="${k}" value="${c[k][i]}"></td>`).join('')}</tr>`).join('')}
    </table></div>
    <p>Totals: White ${sum(c.white)} · Yellow ${sum(c.yellow)} · Green ${sum(c.red)} · Par ${sum(c.par)}</p>
    ${['white', 'yellow', 'red'].map(t => `<label class="half">${teeName(t)} course rating<input type="number" step="0.1" name="cr_${t}" value="${esc(c['cr_' + t])}"></label> <label class="half">${teeName(t)} slope<input type="number" min="55" max="155" name="sl_${t}" value="${esc(c['sl_' + t])}"></label>`).join('')}
    <button>Save course</button></form>`;
  main.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const next = { ...c, name: f.get('name').trim() };
    for (const k in fields) next[k] = f.getAll(k).map(Number);
    for (const t of ['white', 'yellow', 'red']) for (const k of ['cr_' + t, 'sl_' + t]) next[k] = Number(f.get(k)) || null;
    const bad = ['si', 'redSi'].some(k => [...next[k]].sort((a, b) => a - b).some((v, i) => v !== i + 1));
    if (bad && !confirm('Stroke Index should use 1 to 18 once each. Save anyway?')) return;
    await save('courses', next);
    location.hash = 'courses';
  };
}

function route() {
  const [page, id] = (location.hash.slice(1) || 'home').split('/');
  document.querySelector('h1').textContent = pages[page] || { play: 'Scoring', card: 'Scorecard', admin: 'Admin', shot: 'Shots' }[page] || 'Home';
  document.querySelector('nav').innerHTML = Object.entries(pages).map(([k, v]) =>
    `<a href="#${k}" class="${k === page ? 'on' : ''}">${v}</a>`).join('');
  if (page === 'players') return players(id);
  if (page === 'courses') return courses(id);
  if (page === 'admin') return admin();
  if (page === 'new') return setup();
  if (page === 'play') return play(id, location.hash.split('/')[2]);
  if (page === 'shot') return shotScreen(id, location.hash.split('/')[2]);
  if (page === 'card') return card(id);
  if (page === 'history') return history();
  if (page === 'stats') return stats();
  return home();
}

async function home() {
  const active = (await rounds()).find(r => r.status === 'active');
  main.innerHTML = '<a class="hero" href="#new">⛳ Start new round</a>' + (active ? roundLink(active) : '') +
    '<a class="card" href="desktop.html">🖥️ Desktop view ›</a>' + (configured() && pending() ? '<a class="card" href="#admin">Changes waiting to sync ›</a>' : '');
}

function admin() {
  main.innerHTML = '<div class="card" id="sync"></div><div class="card"><button id="exp">Export backup</button><label>Restore from backup<input type="file" accept=".json"></label></div>';
  syncPanel(main.querySelector('#sync'), route);
  main.querySelector('#exp').onclick = exportBackup;
  main.querySelector('[type=file]').onchange = async e => {
    try { await importBackup(e.target.files[0]); alert('Backup restored.'); route(); }
    catch (err) { alert('Restore failed: ' + err.message); }
  };
}

// keep the screen on while scoring, and buzz when a button registers
let lock;
async function wake() {
  await lock?.release();
  lock = /^#(play|shot)/.test(location.hash) ? await navigator.wakeLock?.request('screen').catch(() => null) : null;
}
addEventListener('hashchange', wake);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());
document.addEventListener('click', e => e.target.closest('button') && navigator.vibrate?.(15));
wake();

for (const c of seed) if (!await get('courses', c.id)) await put('courses', { ...c, updatedAt: 0 });
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');
async function autoSync() {
  if (!configured() || !navigator.onLine) return;
  await syncNow();
  if (['', '#home', '#history'].includes(location.hash)) route();
}
addEventListener('hashchange', () => {
  route();
  if (pending() && /^#(home|history|card)/.test(location.hash)) autoSync();
});
addEventListener('online', autoSync);
route();
autoSync();
