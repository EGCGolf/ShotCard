import { all, get, save } from './db.js';
import { esc, tee, shotLength } from './golf.js';
import { picture, viewFor } from './picture.js';
const main = document.querySelector('main');
export const CLUBS = 'Driver, 3 Wood, 5 Wood, 4 Iron, 5 Iron, 6 Iron, 7 Iron, 8 Iron, 9 Iron, PW, 48° Gap, 54° Wedge, 60° Wedge';
export const LIES = ['Tee', 'Fairway', 'First cut', 'Rough', 'Deep rough', 'Fairway bunker', 'Greenside bunker', 'Green', 'Fringe', 'Recovery'];
export const ENDS = [...LIES.slice(1, -1), 'Water', 'Out of bounds', 'Trees', 'Other'];
const TARGETS = ['Fairway', 'Green', 'Pin', 'Lay-up', 'Recovery'];
const OUTCOMES = ['Successful', 'Missed left', 'Missed right', 'Short', 'Long', 'Fat', 'Thin', 'Topped', 'Recovery', 'Penalty', 'Lost ball'];
const LOST = ['Water', 'Out of bounds'];
const chips = (name, list, on = [], type = 'radio') => `<div class="chips">${list.map(v =>
  `<label><input type="${type}" name="${name}" value="${esc(v)}" ${[].concat(on).includes(v) ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>`;

export const short = c => c === 'Driver' ? 'D' : c.replace(' Wood', 'w').replace(' Hybrid', 'h').replace(' Iron', 'i').replace(/ (Gap|Wedge)/, '');
const bag = (clubs, on) => `<div class="chips clubs">${clubs.map(c => `<label class="${/driver|wood|hybrid/i.test(c) ? 'wood' : /iron/i.test(c) ? 'iron' : 'wedge'}"><input type="radio" name="club" value="${esc(c)}" ${c === on ? 'checked' : ''}><span>${esc(short(c))}</span></label>`).join('')}</div>`;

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
  main.innerHTML = `<p><a href="#play/${id}/${n}">‹ Back to scoring</a></p><h2>Hole ${i + 1} · ${esc(p.name)}</h2><div id="shots"></div><div id="putts" class="card"></div>`;
  const box = main.querySelector('#shots'), green = main.querySelector('#putts');

  async function change(rec, old) {
    await save('shots', rec);
    undo.push(old || { ...rec, deletedAt: Date.now() });
    editing = null;
    await draw();
  }
  function putts() {
    p.pl ||= Array(18).fill(null);
    const taken = p.pl[i] || [], count = p.putts[i], holed = taken.at(-1)?.holed;
    const pens = list.filter(s => LOST.includes(s.end) || s.outcome.some(o => o === 'Penalty' || o === 'Lost ball')).length;
    const total = list.length + count + pens;
    const word = (t, x, y) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="18" fill="#fff">${t}</text>`;
    green.innerHTML = `<b>Putts: ${count ?? '–'}</b><span>${holed || count === 0 ? 'Hole complete' : 'Tap where each putt finishes, or the hole if it drops'}</span>
      <div class="pic"><svg viewBox="0 0 300 300"><rect width="300" height="300" fill="#4d8f3f"/><circle cx="150" cy="150" r="145" fill="#93cf63"/>
      ${word('Long', 150, 30)}${word('Short', 150, 285)}${word('Left', 30, 155)}${word('Right', 268, 155)}<circle cx="150" cy="150" r="22" fill="#111"/>
      ${taken.map((t, j) => `<circle cx="${+t.x}" cy="${+t.y}" r="11" fill="#d62828"/>${word(j + 1, +t.x, +t.y + 6)}`).join('')}</svg></div>
      <div>${taken.map((t, j) => `Putt ${j + 1}: ${t.holed ? 'Holed' : t.miss.join(' and ')}`).join('<br>')}</div>
      <div class="score"><button data-a="back">Remove last putt</button><button data-a="none">No putts (holed from off green)</button></div>
      ${list.length && (holed || count === 0) ? `<button id="use">Set score to ${total} (${list.length} shots, ${count} putts, ${pens} penalty)</button>` : ''}`;
    const done = next => { p.pl[i] = next; p.putts[i] = next ? next.length : null; save('rounds', r); putts(); };
    const svg = green.querySelector('svg');
    svg.onclick = e => {
      if (holed) return;
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      const dx = pt.x - 150, dy = pt.y - 150;
      if (Math.hypot(dx, dy) <= 30) return done([...taken, { x: 150, y: 150, holed: true, miss: [] }]);
      const miss = [];
      if (Math.abs(dy) > 25) miss.push(dy > 0 ? 'Short' : 'Long');
      if (Math.abs(dx) > 25) miss.push(dx > 0 ? 'Right' : 'Left');
      done([...taken, { x: Math.round(pt.x), y: Math.round(pt.y), miss }]);
    };
    green.querySelector('[data-a=back]').onclick = () => done(taken.length > 1 ? taken.slice(0, -1) : null);
    green.querySelector('[data-a=none]').onclick = () => { p.pl[i] = []; p.putts[i] = 0; save('rounds', r); putts(); };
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
    box.innerHTML = list.map((s, j) => `<div class="card"><span>${j + 1}. <b>${esc(s.club)}</b> ${esc(s.lie)} → ${esc(s.end)}
      ${shotLength(s, list[j + 1]) ? `· <b>≈${shotLength(s, list[j + 1])} yds</b>` : ''}</span>
      <span><button data-e="${s.id}">Edit</button> <button data-x="${s.id}">Delete</button></span></div>`).join('') +
      `<form class="card"><b>${cur ? 'Edit shot' : 'Shot ' + (list.length + 1)}</b>
      <label>Yards to green<input type="number" name="toGo" min="0" value="${d.toGo}"></label><b id="went"></b>
      <details><summary>Lie: <span id="lie">${esc(d.lie || 'choose')}</span> (change)</summary>${chips('lie', LIES, d.lie)}</details>
      Club ${bag(clubs, d.club)} Target ${chips('target', TARGETS, d.target)}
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
    // show how far the previous shot went as the yardage is typed
    if (last && !cur) form.elements.toGo.oninput = e => {
      const yds = e.target.value && shotLength(last, { toGo: e.target.value });
      form.querySelector('#went').textContent = yds ? `Your ${last.club} went about ${yds} yds` : '';
    };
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
    if (list.at(-1)?.end === 'Green') box.before(green); else box.after(green);
    putts();
  }
  await draw();
}
