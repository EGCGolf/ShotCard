import { all, get, save } from './db.js';
import { teamScores, setTeam, saveTeamHole, clearTeams, teamTotal } from './team.js';
import { tracked, shotScreen } from './shots.js';
export { shotScreen };
import { teeName, esc, handicap, strokes, points, tee, totals } from './golf.js';

const main = document.querySelector('main');
const holes = [...Array(18).keys()];
const order = r => holes.map(i => (i + r.start - 1) % 18);
const sum = a => a.reduce((x, y) => x + y, 0);
export const roundLink = r => `<a class="card" href="#${r.status === 'done' ? 'card' : 'play'}/${r.id}">
  ${esc(r.course.name)} · ${new Date(r.date).toLocaleDateString('en-GB')}<b>${r.status === 'done'
    ? r.players.map(p => `${esc(p.name)} ${totals(r.course, p, holes).pts} pts`).join(', ') : 'Resume ›'}</b></a>`;
export const rounds = async () => (await all('rounds')).sort((a, b) => b.date - a.date);

export async function history() {
  main.innerHTML = (await rounds()).map(roundLink).join('') || '<p class="card">No rounds yet.</p>';
}

export async function setup() {
  const [courses, players] = [await all('courses'), await all('players')];
  const teeSelect = n => `<select name="${n}"><option value="white">White</option><option value="yellow">Yellow</option><option value="red">Green</option></select>`;
  const row = (p, i) => `<div class="card"><label class="check"><input type="checkbox" name="in" value="${i}">
    ${p ? esc(p.name) : 'Guest'}</label>${p ? '' : '<label>Guest name<input name="guest"></label>'}
    <label class="half">Tee${teeSelect('tee' + i)}</label>
    <label class="half">Playing Hcp<input type="number" name="ph${i}" min="-10" max="54" value="${esc(p?.ph)}"></label></div>`;
  main.innerHTML = `<form><div class="card"><label>Course<select name="course">${courses.map(c =>
    `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
    <label class="half">Start<select name="start"><option value="1">Hole 1</option><option value="10">Hole 10</option></select></label>
    <label class="half">Allowance %<input name="allow" type="number" value="100" min="1" max="100"></label></div>
    ${[...players, null].map(row).join('')}
    <p>If a player has a Handicap Index and the tee has a rating and slope, the handicap is calculated. Otherwise the figure above is used as a manual handicap.</p>
    <button>Start round</button></form>`;
  main.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), picked = f.getAll('in').map(Number);
    if (picked.length < 1 || picked.length > 4) return alert('Choose 1 to 4 players.');
    const course = courses.find(c => c.id === f.get('course'));
    const list = [];
    for (const i of picked) {
      const p = players[i], t = f.get('tee' + i), name = p ? p.name : f.get('guest').trim();
      const rating = course['cr_' + t], slope = course['sl_' + t];
      const whs = p && p.index != null && rating && slope;
      if (!name || (!whs && f.get('ph' + i) === '')) return alert('Each player needs a name and handicap.');
      const ph = whs ? handicap(p.index, rating, slope, sum(tee(course, t).par), Number(f.get('allow'))).playing : Number(f.get('ph' + i));
      list.push({ playerId: p?.id, name, tee: t, ph, manual: !whs, scores: Array(18).fill(null) });
    }
    const r = { date: Date.now(), course, start: Number(f.get('start')), players: list, status: 'active' };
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
    main.innerHTML = `<h2>Hole ${i + 1}</h2>` + r.players.map((p, k) => {
      const t = tee(r.course, p.tee), s = strokes(p.ph, t.si[i]), g = p.scores[i];
      return `<div class="card"><span><b>${esc(p.name)}</b><br><small>Par ${t.par[i]} · ${t.yards[i]} yds · SI ${t.si[i]} · shots ${s}</small></span>
        <span>${totals(r.course, p, holes).pts} pts</span><div class="score">
        <button data-k="${k}" data-d="-1">−</button><output>${g === null ? '–' : g || 'P/U'}</output>
        <button data-k="${k}" data-d="1">+</button><button data-k="${k}" data-d="0">Pick up</button>
        <small>${g === null ? '' : points(g, t.par[i], s) + ' pts'}</small></div></div>`;
    }).join('') + (teamScores(r.id) ? `<label class="card">Team score, hole ${i + 1}<input id="team" type="number" step="any" value="${esc(teamScores(r.id)[i])}"></label>` : '') + `${mine >= 0 ? `<a class="card" href="#shot/${r.id}/${n}">Record shots and putts ›</a>` : ''}<p class="bar"><button id="prev" ${n ? '' : 'disabled'}>‹ Prev</button>
      <a href="#card/${r.id}">Scorecard</a><button id="next">${n < 17 ? 'Next ›' : 'Finish'}</button></p>`;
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
  const team = teamScores(r.id);
  const line = (label, set, key, part) => `<tr class="sub"><th>${label}</th><td>${key === 'gross' ? sum(set.map(i => first.par[i])) : ''}</td><td></td>${
    r.players.map(p => `<td>${totals(r.course, p, set)[key]}</td>`).join('')}${team ? `<td ${part ? `data-sum="${part}"` : ''}></td>` : ''}</tr>`;
  const row = i => `<tr><th><a href="#play/${r.id}/${seq.indexOf(i)}">${i + 1}</a></th><td>${first.par[i]}</td><td>${first.si[i]}</td>${
    r.players.map(p => {
      const t = tee(r.course, p.tee), g = p.scores[i];
      return `<td>${g === null ? '' : `${g || '–'} <sup>${points(g, t.par[i], strokes(p.ph, t.si[i]))}</sup>`}</td>`;
    }).join('')}${team ? `<td><input type="number" step="any" data-h="${i}" aria-label="Team score hole ${i + 1}" value="${esc(team[i])}"></td>` : ''}</tr>`;
  main.innerHTML = `<p>${esc(r.course.name)} · ${new Date(r.date).toLocaleDateString('en-GB')}<br>${r.players.map(p =>
    `${esc(p.name)}: ${teeName(p.tee)} tees, PH ${p.ph}${p.manual ? ' (manual)' : ''}`).join('<br>')}</p>
    <table class="sc"><tr><th>Hole</th><th>Par</th><th>SI</th>${r.players.map(p => `<th>${esc(p.name)}</th>`).join('')}${team ? '<th>Team</th>' : ''}</tr>
    ${holes.slice(0, 9).map(row).join('')}${line('Out', holes.slice(0, 9), 'gross')}${line('Out pts', holes.slice(0, 9), 'pts', 'out')}
    ${holes.slice(9).map(row).join('')}${line('In', holes.slice(9), 'gross')}${line('In pts', holes.slice(9), 'pts', 'in')}
    ${line('Gross', holes, 'gross')}${line('Nett', holes, 'nett')}${line('Total pts', holes, 'pts', 'all')}<tr class="sub"><th>Putts</th><td></td><td></td>${r.players.map(p => `<td>${p.putts?.some(x => x !== null) ? sum(p.putts.map(Number)) : ''}</td>`).join('')}${team ? '<td></td>' : ''}</tr></table>
    <p><small>Small figures are Stableford points. Par and SI shown for ${esc(r.players[0].name)}’s tee. Tap a hole number to edit.</small></p>
    <button id="tm">${team ? 'Remove' : 'Add'} team score</button> <button id="del">Delete round</button>`;
  const parts = { out: holes.slice(0, 9), in: holes.slice(9), all: holes };
  const add = () => main.querySelectorAll('[data-sum]').forEach(c => c.textContent = teamTotal(teamScores(r.id), parts[c.dataset.sum]));
  if (team) add();
  main.querySelectorAll('[data-h]').forEach(b => b.oninput = () => { saveTeamHole(r.id, b.dataset.h, b.value); add(); });
  main.querySelector('#tm').onclick = () => {
    if (team && !confirm('Remove the team score?')) return;
    setTeam(r.id, team ? null : {});
    card(id);
  };
  main.querySelector('#del').onclick = async () => {
    if (!confirm('Delete this round?')) return;
    setTeam(r.id, null);
    await save('rounds', { ...r, deletedAt: Date.now() });
    location.hash = 'history';
  };
}
