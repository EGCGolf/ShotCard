import { all, get, save } from './db.js';
import { teamScores, setTeam, saveTeamHole, clearTeams, teamTotal } from './team.js';
import { tracked, shotScreen } from './shots.js';
export { shotScreen };
import { switcher, shortNames, teeName, esc, handicap, strokes, points, tee, totals } from './golf.js';

const main = document.querySelector('main');
const holes = [...Array(18).keys()];
const order = r => holes.map(i => (i + r.start - 1) % 18);
const mark = (g, par) => !g || g === par ? '' : g < par - 1 ? 'e' : g < par ? 'b' : g === par + 1 ? 'o' : 'd';
const sum = a => a.reduce((x, y) => x + y, 0);
export const roundLink = r => `<a class="card" href="#${r.status === 'done' ? 'card' : 'play'}/${r.id}">
  ${r.title ? `<strong>${esc(r.title)}</strong> · ` : ''}${esc(r.course.name)} · ${new Date(r.date).toLocaleDateString('en-GB')}<b>${r.status === 'done'
    ? r.players.map((p, k) => `${esc(shortNames(r.players)[k])} ${totals(r.course, p, holes).pts} pts`).join(', ') : 'Resume ›'}</b></a>`;
export const rounds = async () => (await all('rounds')).sort((a, b) => b.date - a.date);

export async function history() {
  main.innerHTML = (await rounds()).map(roundLink).join('') || '<p class="card">No rounds yet.</p>';
}

export async function setup() {
  const [courses, players] = [await all('courses'), (await all('players')).sort((a, b) => !!b.me - !!a.me)];
  const teeSelect = (n, same) => `<select name="${n}">${same ? '<option value="">Same as above</option>' : ''}<option value="white">White</option><option value="yellow">Yellow</option><option value="red">Green</option></select>`;
  const row = (p, i) => `<div class="card">${p?.me ? `<input type="hidden" name="in" value="${i}"><b>✓ ${esc(p.name)} (you)</b>` : `<label class="check"><input type="checkbox" name="in" value="${i}">
    ${p ? esc(p.name) : 'Guest'}</label>`}${p ? '' : '<label>Guest name<input name="guest"></label>'}
    <label class="half">Tee${teeSelect('tee' + i, true)}</label>
    <label class="half">Playing Hcp<input type="number" name="ph${i}" min="-10" max="54" value="${esc(p?.ph)}"></label></div>`;
  main.innerHTML = `<form><div class="card"><label>Round title (optional)<input name="title" maxlength="60" placeholder="e.g. January Monthly Medal"></label><label>Course<select name="course">${courses.map(c =>
    `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
    <label>Tee for all players${teeSelect('tee')}</label>
    <label class="half">Start<select name="start"><option value="1">Hole 1</option><option value="10">Hole 10</option></select></label>
    <label class="half">Allowance %<input name="allow" type="number" value="100" min="1" max="100"></label></div>
    ${[...players, null].map(row).join('')}
    <p>If a player has a Handicap Index and the tee has a rating and slope, the handicap is calculated. Otherwise the figure above is used as a manual handicap.</p>
    <button>Start round</button></form>`;
  main.querySelector('[name=tee]').value = (await rounds())[0]?.players[0].tee || 'yellow';
  main.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), picked = f.getAll('in').map(Number);
    if (picked.length < 1 || picked.length > 4) return alert('Choose 1 to 4 players.');
    const course = courses.find(c => c.id === f.get('course'));
    const list = [];
    for (const i of picked) {
      const p = players[i], t = f.get('tee' + i) || f.get('tee'), name = p ? p.name : f.get('guest').trim();
      const rating = course['cr_' + t], slope = course['sl_' + t];
      const whs = p && p.index != null && rating && slope;
      if (!name || (!whs && f.get('ph' + i) === '')) return alert('Each player needs a name and handicap.');
      const ph = whs ? handicap(p.index, rating, slope, sum(tee(course, t).par), Number(f.get('allow'))).playing : Number(f.get('ph' + i));
      list.push({ playerId: p?.id, name, tee: t, ph, manual: !whs, scores: Array(18).fill(null) });
    }
    const r = { title: f.get('title').trim(), date: Date.now(), course, start: Number(f.get('start')), players: list, status: 'active' };
    clearTeams();
    await save('rounds', r);
    location.hash = `play/${r.id}`;
  };
}

export async function play(id, at) {
  const r = await get('rounds', id), seq = order(r);
  let n = at != null ? Number(at) : Math.max(0, seq.findIndex(i => r.players.some(p => p.scores[i] === null)));
  const { k: mine } = await tracked(r);
  const draw = () => {
    const i = seq[n];
    main.innerHTML = switcher(r.id, n, 'play', mine >= 0) + `<h2>Hole ${i + 1}</h2><div class="dots">${seq.map((h, j) => `<i class="${j === n ? 'now' : r.players.every(p => p.scores[h] !== null) ? 'done' : ''}"></i>`).join('')}</div>` + r.players.map((p, k) => {
      const t = tee(r.course, p.tee), s = strokes(p.ph, t.si[i]), g = p.scores[i];
      return `<div class="card"><span><b>${esc(shortNames(r.players)[k])}</b><br><small>Par ${t.par[i]} · ${t.yards[i]} yds · SI ${t.si[i]} · shots ${s}</small></span>
        <span>${totals(r.course, p, holes).pts} pts</span><div class="score">
        <button data-k="${k}" data-d="-1">−</button><output>${g === null ? '–' : g || 'P/U'}</output>
        <button data-k="${k}" data-d="1">+</button><button data-k="${k}" data-d="0">Pick up</button>
        <small>${g === null ? '' : points(g, t.par[i], s) + ' pts'}</small></div></div>`;
    }).join('') + (teamScores(r.id) ? `<label class="card">Team score, hole ${i + 1}<input id="team" type="number" step="any" value="${esc(teamScores(r.id)[i])}"></label>` : '') + `<p class="bar"><button id="prev" ${n ? '' : 'disabled'}>‹ Prev</button>
      <button id="next">${n < 17 ? 'Next ›' : 'Finish'}</button></p>`;
    main.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const p = r.players[b.dataset.k], d = Number(b.dataset.d), par = tee(r.course, p.tee).par[i];
      p.scores[i] = !d ? 0 : p.scores[i] ? Math.max(1, p.scores[i] + d) : par;
      save('rounds', r); draw();
    });
    const box = main.querySelector('#team');
    if (box) box.oninput = () => saveTeamHole(r.id, i, box.value);
    main.querySelector('#prev').onclick = () => { n--; draw(); };
    main.querySelector('#next').onclick = async () => {
      if (n < 17) { n++; return draw(); }
      if (r.players.some(p => p.scores.includes(null)) && !confirm('Some holes have no score. Finish anyway?')) return;
      r.status = 'done';
      await save('rounds', r);
      location.hash = `card/${r.id}`;
    };
  };
  draw();
}

export async function card(id) {
  const r = await get('rounds', id), first = tee(r.course, r.players[0].tee), seq = order(r);
  const team = teamScores(r.id), names = shortNames(r.players);
  const line = (label, set, key, part) => `<tr class="sub">${key === 'gross' && set.length < 18 ? `<th>${label}</th><td>${sum(set.map(i => first.par[i]))}</td><td></td>` : `<th colspan="3">${label}</th>`}${
    r.players.map(p => `<td>${totals(r.course, p, set)[key]}</td>`).join('')}${team ? `<td ${part ? `data-sum="${part}"` : ''}></td>` : ''}</tr>`;
  const row = i => `<tr><th><a href="#play/${r.id}/${seq.indexOf(i)}">${i + 1}</a></th><td>${first.par[i]}</td><td>${first.si[i]}</td>${
    r.players.map(p => {
      const t = tee(r.course, p.tee), g = p.scores[i];
      return `<td>${g === null ? '' : `<i class="s ${mark(g, t.par[i])}">${g || '–'}</i> <sup>${points(g, t.par[i], strokes(p.ph, t.si[i]))}</sup>`}</td>`;
    }).join('')}${team ? `<td><input type="number" step="any" data-h="${i}" aria-label="Team score hole ${i + 1}" value="${esc(team[i])}"></td>` : ''}</tr>`;
  const next = Math.max(0, seq.findIndex(i => r.players.some(p => p.scores[i] === null))), { k: mine } = await tracked(r);
  main.innerHTML = (r.status === 'done' ? '' : switcher(r.id, next, 'card', mine >= 0)) + `${r.title ? `<h2>${esc(r.title)}</h2>` : ''}<p>${esc(r.course.name)} · ${new Date(r.date).toLocaleDateString('en-GB')}<br>${r.players.map((p, k) =>
    `${esc(names[k])}: ${teeName(p.tee)} tees, PH ${p.ph}${p.manual ? ' (manual)' : ''}`).join('<br>')}</p>
    <table class="sc holes"><colgroup><col span="3">${names.map((_, k) => `<col class="c${k % 4}">`).join('')}</colgroup><tr><th>Hole</th><th>Par</th><th>SI</th>${names.map(n => `<th>${esc(n)}</th>`).join('')}${team ? '<th>Team</th>' : ''}</tr>
    ${holes.slice(0, 9).map(row).join('')}${line('Out', holes.slice(0, 9), 'gross')}${line('Out pts', holes.slice(0, 9), 'pts', 'out')}
    ${holes.slice(9).map(row).join('')}${line('In', holes.slice(9), 'gross')}${line('In pts', holes.slice(9), 'pts', 'in')}
    ${line('Gross', holes, 'gross')}${line('Nett', holes, 'nett')}${line('Total pts', holes, 'pts', 'all')}<tr class="sub"><th colspan="3">Putts</th>${r.players.map(p => `<td>${p.putts?.some(x => x !== null) ? sum(p.putts.map(Number)) : ''}</td>`).join('')}${team ? '<td></td>' : ''}</tr></table>
    <p><small>Small figures are Stableford points. Par and SI shown for ${esc(names[0])}’s tee. Tap a hole number to edit.</small></p>
    <button id="name">Edit title</button> <button id="tm">${team ? 'Remove' : 'Add'} team score</button> <button id="del">Delete round</button>`;
  const parts = { out: holes.slice(0, 9), in: holes.slice(9), all: holes };
  const add = () => main.querySelectorAll('[data-sum]').forEach(c => c.textContent = teamTotal(teamScores(r.id), parts[c.dataset.sum]));
  if (team) add();
  main.querySelectorAll('[data-h]').forEach(b => b.oninput = () => { saveTeamHole(r.id, b.dataset.h, b.value); add(); });
  main.querySelector('#tm').onclick = () => {
    if (team && !confirm('Remove the team score?')) return;
    setTeam(r.id, team ? null : {});
    card(id);
  };
  main.querySelector('#name').onclick = async () => {
    const title = prompt('Round title', r.title || '');
    if (title === null) return;
    await save('rounds', { ...r, title: title.trim().slice(0, 60) });
    card(id);
  };
  main.querySelector('#del').onclick = async () => {
    if (!confirm('Delete this round?')) return;
    setTeam(r.id, null);
    await save('rounds', { ...r, deletedAt: Date.now() });
    location.hash = 'history';
  };
}
