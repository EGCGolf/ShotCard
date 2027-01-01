import { all, get, save } from './db.js';
import { esc, tee } from './golf.js';
import { picture, viewFor } from './picture.js';
const main = document.querySelector('main');
export const CLUBS = 'Driver, 3 Wood, 5 Wood, 4 Iron, 5 Iron, 6 Iron, 7 Iron, 8 Iron, 9 Iron, PW, 48° Gap, 54° Wedge, 60° Wedge';
const LIES = ['Tee', 'Fairway', 'First cut', 'Rough', 'Deep rough', 'Fairway bunker', 'Greenside bunker', 'Green', 'Fringe', 'Recovery'];
const ENDS = [...LIES.slice(1, -1), 'Water', 'Out of bounds', 'Trees', 'Other'];
const TARGETS = ['Fairway', 'Green', 'Pin', 'Lay-up', 'Recovery'];
const OUTCOMES = ['Successful', 'Missed left', 'Missed right', 'Short', 'Long', 'Fat', 'Thin', 'Topped', 'Recovery', 'Penalty', 'Lost ball'];
const LOST = ['Water', 'Out of bounds'];
const chips = (name, list, on = [], type = 'radio') => `<div class="chips">${list.map(v =>
  `<label><input type="${type}" name="${name}" value="${esc(v)}" ${[].concat(on).includes(v) ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>`;

// the player marked "This is me", otherwise the first player
export async function tracked(r) {
  const me = (await all('players')).find(p => p.me);
  return { me, k: me ? r.players.findIndex(p => p.playerId === me.id) : 0 };
}

export async function shotScreen(id, n = 0) {
  const r = await get('rounds', id), { me, k } = await tracked(r), p = r.players[k];
  const i = (Number(n) + r.start - 1) % 18, t = tee(r.course, p.tee);
  const clubs = (me?.clubs || CLUBS).split(',').map(s => s.trim()).filter(Boolean);
  const undo = [];
  let editing, list;
  p.putts ||= Array(18).fill(null);
  p.misses ||= Array(18).fill(null);
  main.innerHTML = `<p><a href="#play/${id}/${n}">‹ Back to scoring</a></p><h2>Hole ${i + 1} · ${esc(p.name)}</h2><div id="shots"></div><div id="putts" class="card"></div>`;
  const box = main.querySelector('#shots'), green = main.querySelector('#putts');

  async function change(rec, old) {
    await save('shots', rec);
    undo.push(old || { ...rec, deletedAt: Date.now() });
    editing = null;
    await draw();
  }
  function putts() {
    const count = p.putts[i], miss = p.misses[i] || {};
    const pens = list.filter(s => LOST.includes(s.end) || s.outcome.some(o => o === 'Penalty' || o === 'Lost ball')).length;
    const total = list.length + count + pens;
    green.innerHTML = `<b>Putts: ${count ?? '–'}</b><div class="score"><button data-p="-1">−</button><button data-p="1">+</button></div>
      <div class="score">Missed: ${['Short', 'Long', 'Left', 'Right'].map(m => `<button data-m="${m}">${m} ${miss[m] || ''}</button>`).join('')}<button data-m="">Clear</button></div>
      ${list.length && count != null ? `<button id="use">Set score to ${total} (${list.length} shots, ${count} putts, ${pens} penalty)</button>` : ''}`;
    const done = () => { save('rounds', r); putts(); };
    green.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { p.putts[i] = Math.max(0, (count ?? (b.dataset.p > 0 ? 0 : 1)) + Number(b.dataset.p)); done(); });
    green.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const m = b.dataset.m;
      p.misses[i] = m ? { ...miss, [m]: (miss[m] || 0) + 1 } : null;
      done();
    });
    const use = green.querySelector('#use');
    if (use) use.onclick = async () => { p.scores[i] = total; await save('rounds', r); location.hash = `play/${id}/${n}`; };
  }
  async function draw() {
    list = (await all('shots')).filter(s => s.roundId === id && s.hole === i).sort((a, b) => a.seq - b.seq);
    const last = list.at(-1), cur = list.find(s => s.id === editing);
    const replay = last && LOST.includes(last.end);
    const d = cur || {
      lie: !last ? 'Tee' : replay ? last.lie : last.end,
      toGo: !last ? t.yards[i] : replay ? last.toGo : '',
      target: !last && t.par[i] > 3 ? 'Fairway' : 'Green', outcome: []
    };
    const length = (s, x) => s.dist || (x && s.toGo && x.toGo && !LOST.includes(s.end) ? s.toGo - x.toGo : 0);
    box.innerHTML = list.map((s, j) => `<div class="card"><span>${j + 1}. <b>${esc(s.club)}</b> ${esc(s.lie)} → ${esc(s.end)}
      ${length(s, list[j + 1]) > 0 ? `· ≈${length(s, list[j + 1])} yds` : ''}</span>
      <span><button data-e="${s.id}">Edit</button> <button data-x="${s.id}">Delete</button></span></div>`).join('') +
      `<form class="card"><b>${cur ? 'Edit shot' : 'Shot ' + (list.length + 1)}</b>
      <label>Yards to green<input type="number" name="toGo" min="0" value="${d.toGo}"></label>
      <details><summary>Lie: <span id="lie">${esc(d.lie || 'choose')}</span> (change)</summary>${chips('lie', LIES, d.lie)}</details>
      Club ${chips('club', clubs, d.club)} Target ${chips('target', TARGETS, d.target)}
      <b id="fin"></b><div class="pic"></div>
      <details><summary>Trees, water, out of bounds and other finishes</summary>${chips('end', ENDS, d.end)}</details>
      <details><summary>Outcome and distance (optional)</summary>${chips('outcome', OUTCOMES, d.outcome, 'checkbox')}
      <label>Shot distance, yards<input type="number" name="dist" min="0" value="${d.dist || ''}"></label></details>
      <button>Save shot</button>${undo.length ? '<button type="button" id="undo">Undo</button>' : ''}</form>`;
    const form = box.querySelector('form');
    let pos = d.pos;
    const label = () => {
      const f = new FormData(form);
      form.querySelector('#fin').textContent = f.get('end') ? 'Finish: ' + f.get('end') : 'Tap where it finished';
      form.querySelector('#lie').textContent = f.get('lie') || 'choose';
    };
    const show = () => picture(form.querySelector('.pic'), viewFor(new FormData(form).get('target')), pos, (at, zone, miss) => {
      pos = at;
      form.querySelector(`[name=end][value="${zone}"]`).checked = true;
      for (const o of ['Successful', 'Missed left', 'Missed right', 'Short', 'Long'])
        form.querySelector(`[name=outcome][value="${o}"]`).checked = miss.includes(o);
      label();
    });
    form.onchange = e => { if (e.target.name === 'target') show(); label(); };
    show();
    label();
    box.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      if (!f.get('club') || !f.get('end') || !f.get('lie')) return alert('Choose a lie, club and finish.');
      e.submitter.disabled = true;
      await change({ ...(cur || { roundId: id, playerId: p.playerId, hole: i, seq: (last?.seq || 0) + 1 }),
        lie: f.get('lie'), club: f.get('club'), target: f.get('target'), end: f.get('end'), outcome: f.getAll('outcome'), pos: pos || null,
        toGo: Number(f.get('toGo')) || null, dist: Number(f.get('dist')) || null }, cur && { ...cur });
    };
    box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { editing = b.dataset.e; draw(); });
    box.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
      const s = list.find(x => x.id === b.dataset.x);
      change({ ...s, deletedAt: Date.now() }, s);
    });
    const u = box.querySelector('#undo');
    if (u) u.onclick = async () => { await save('shots', undo.pop()); editing = null; await draw(); };
    putts();
  }
  await draw();
}
