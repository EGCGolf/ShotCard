import { all, get, save } from './db.js';
import { esc, shotLength } from './golf.js';
import { collect, setFilter, pattern } from './stats.js';
import { tracked, LIES, ENDS, CLUBS } from './shots.js';
import { syncNow, configured } from './sync.js';
const main = document.querySelector('main');
const $ = s => main.querySelector(s);
const TABS = ['Putting & short game', 'Tee & approach', 'Clubs', 'Holes', 'Rounds'];
let tab = TABS[0], course = '', last = 0, d;
const pct = (a, f) => a.length ? Math.round(100 * a.filter(f).length / a.length) + '%' : '–';
const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '–';
const group = (a, f) => a.reduce((m, x) => ((m[f(x)] ||= []).push(x), m), {});
const day = t => new Date(Number(t)).toLocaleDateString('en-GB');
const box = (title, body, wide) => `<section class="${wide ? 'wide' : ''}"><h3>${title}</h3>${body}</section>`;
const kpis = list => `<div class="kpis">${list.map(([k, v]) => `<div class="kpi"><b>${v}</b>${k}</div>`).join('')}</div>`;
const table = (head, rows, keyed) => `<div class="scroll"><table class="sc"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r =>
  `<tr ${keyed ? `data-k="${esc(r[0])}"` : ''}>${(keyed ? r.slice(1) : r).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>`;
const text = (t, x, y, size = 14, fill = '#16221c') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" fill="${fill}">${t}</text>`;

function compass(label, centre, list, f) {
  const wedge = (path, name, x, y, colour) => `<path d="M150 150L${path}Z" fill="${colour}" stroke="#fff" stroke-width="3"/>${text(name, x, y, 14, '#fff')}${text(pct(list, f(name)), x, y + 18, 16, '#fff')}`;
  return `<svg viewBox="0 0 300 300">${wedge('51 51A140 140 0 0 1 249 51', 'Long', 150, 42, '#5b7fc4')}${wedge('249 51A140 140 0 0 1 249 249', 'Right', 244, 146, '#d9631e')}
    ${wedge('249 249A140 140 0 0 1 51 249', 'Short', 150, 250, '#5b7fc4')}${wedge('51 249A140 140 0 0 1 51 51', 'Left', 56, 146, '#d9631e')}
    <circle cx="150" cy="150" r="55" fill="#1f8a55"/>${text(label, 150, 144, 13, '#fff')}${text(centre, 150, 168, 20, '#fff')}</svg>`;
}
function trend(points) {
  if (!points.length) return '<p>No data yet.</p>';
  const v = points.map(p => p[1]), lo = Math.min(...v), span = Math.max(...v) - lo || 1;
  const xy = points.map((p, i) => [points.length > 1 ? 30 + i * 540 / (points.length - 1) : 300, 140 - (p[1] - lo) / span * 110]);
  return `<svg viewBox="0 0 600 175"><polyline points="${xy.join(' ')}" fill="none" stroke="#1f8a55" stroke-width="3"/>${xy.map(([x, y], i) =>
    `<circle cx="${x}" cy="${y}" r="5" fill="#0f4d30"/>${text(+points[i][1].toFixed(1), x, y - 10)}${points.length < 9 ? text(day(points[i][0]).slice(0, 5), x, 170, 11) : ''}`).join('')}</svg>`;
}

const views = {
  'Putting & short game': () => {
    const per = Object.entries(group(d.putted, h => h.date)).sort((a, b) => a[0] - b[0]);
    return kpis([['Putts per 18', d.putted.length ? (18 * avg(d.putted.map(h => h.putts))).toFixed(1) : '–'], ['Three-putts', pct(d.putted, h => h.putts > 2)],
      ['Scrambling', pct(d.noGir, h => h.g <= h.par)], ['Up and down', pct(d.short, x => x.h.putts < 2)], ['Sand saves', pct(d.sand, h => h.g <= h.par)]]) +
      '<div class="grid">' + box('Putts per 18, round by round', trend(per.map(([t, a]) => [t, 18 * a.reduce((s, h) => s + h.putts, 0) / a.length])), true) +
      box('Where missed putts finish', compass('One putt', pct(d.putted, h => h.putts < 2), d.misses, m => p => p.miss.includes(m))) +
      box('Putts per hole', table(['Putts', 'Holes'], Object.entries(group(d.putted, h => h.putts)).map(([k, a]) => [k, `${a.length} (${pct(d.putted, h => h.putts == k)})`]))) + '</div>';
  },
  'Tee & approach': () => kpis([['Fairways', pct(d.drives, s => s.end === 'Fairway')], ['Drives left', pct(d.drives, s => s.outcome.includes('Missed left'))],
    ['Drives right', pct(d.drives, s => s.outcome.includes('Missed right'))], ['Greens in regulation', pct(d.gir, d.hit)]]) +
    '<div class="grid">' + box('Approach shots', compass('On green', pct(d.appr, s => s.end === 'Green'), d.appr, m => s => s.outcome.includes(m === 'Left' ? 'Missed left' : m === 'Right' ? 'Missed right' : m))) +
    box('Tee shot pattern', '<div class="pic" id="pf"></div>') + box('Approach pattern', '<div class="pic" id="pg"></div>') + '</div>',
  Clubs: () => {
    const list = Object.entries(group(d.every, s => s.club)).map(([c, a]) => { const y = a.map(s => s.len).filter(x => x > 0); return [c, c, a.length, avg(y), y.length ? Math.max(...y) : '–', pct(a, s => s.outcome.includes('Successful'))]; });
    return box('Club distances (click a club)', table(['Club', 'Shots', 'Average yds', 'Longest', 'Successful'], list.sort((a, b) => (+b[3] || 0) - (+a[3] || 0)), true));
  },
  Holes: () => box('Hole by hole (click a hole)', table(['Hole', 'Played', 'Average score', 'Points', 'Putts'],
    Object.entries(group(d.scored, h => h.key)).map(([k, a]) => [k, k, a.length, avg(a.map(h => h.g)), avg(a.map(h => h.pts)), avg(a.filter(h => h.putts != null).map(h => h.putts))]), true)),
  Rounds: () => box('Points trend', trend([...d.full].reverse().map(r => [r.date, r.pts]))) + box('Rounds (click one to correct it)', table(['Date', 'Title', 'Course', 'Status'],
    d.list.map(r => [r.id, day(r.date), r.title || '', r.course.name, r.status === 'done' ? 'Finished' : 'In progress']), true))
};

const detail = {
  Clubs: club => box(esc(club), table(['Date', 'Lie', 'Finish', 'Miss', 'Yards'], d.holes.flatMap(h => h.shots.map((s, j) => s.club === club ? [day(h.date), s.lie, s.end, s.outcome.join(', '), shotLength(s, h.shots[j + 1]) || ''] : null).filter(Boolean)))),
  Holes: key => box(esc(key), table(['Date', 'Score', 'Points', 'Putts', 'Shots'], d.holes.filter(h => h.key === key && h.g !== null).map(h => [day(h.date), h.g || 'P/U', h.pts, h.putts ?? '', h.shots.map(s => `${s.club} → ${s.end}`).join('; ')])))
};

// keep putt directions in step with a corrected putt count
function resize(list, n) {
  const holed = list.filter(t => t.holed), miss = list.filter(t => !t.holed), need = n - (holed.length ? 1 : 0);
  while (miss.length < need) miss.push({ x: 150, y: 195, miss: [] });
  return n ? [...miss.slice(0, need), ...holed] : [];
}
async function edit(id) {
  const r = await get('rounds', id), { me, k } = await tracked(r), p = r.players[k];
  const shots = (await all('shots')).filter(s => s.roundId === id && s.playerId === p.playerId).sort((a, b) => a.hole - b.hole || a.seq - b.seq);
  const clubs = (me?.clubs || CLUBS).split(',').map(s => s.trim()).filter(Boolean);
  const pick = (name, list, v) => `<select name="${name}">${[...new Set([...list, v])].map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const num = (name, v) => `<input type="number" min="0" name="${name}" value="${v ?? ''}">`;
  const cells = rows => rows.map(c => `<tr>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('');
  $('#detail').innerHTML = box(`Correct ${esc(p.name)}, ${day(r.date)}`, `${r.status === 'done' ? '' : '<p><b>This round is still in progress. Finish it on your phone before correcting it here.</b></p>'}<form>
    <table class="sc"><tr><th>Hole</th><th>Score (0 = pick up)</th><th>Putts</th></tr>${cells(p.scores.map((g, i) => [i + 1, num('g' + i, g), num('u' + i, p.putts?.[i])]))}</table>
    <h3>Shots</h3><table class="sc"><tr><th>Hole</th><th>Lie</th><th>Club</th><th>Finish</th><th>Yards to green</th><th>Delete</th></tr>${cells(shots.map((s, j) =>
      [s.hole + 1, pick('lie' + j, LIES, s.lie), pick('club' + j, clubs, s.club), pick('end' + j, ENDS, s.end), num('y' + j, s.toGo), `<input type="checkbox" name="x${j}">`]))}</table>
    <button ${r.status === 'done' ? '' : 'disabled'}>Save corrections</button></form>`, true);
  $('#detail form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), val = n => f.get(n) === '' ? null : Number(f.get(n)), before = JSON.stringify(r);
    for (let i = 0; i < 18; i++) {
      p.scores[i] = val('g' + i);
      const n = val('u' + i);
      if (n !== (p.putts?.[i] ?? null)) {
        (p.putts ||= Array(18).fill(null))[i] = n;
        (p.pl ||= Array(18).fill(null))[i] = n === null ? null : resize(p.pl[i] || [], n);
      }
    }
    if (JSON.stringify(r) !== before) await save('rounds', r);
    for (const [j, s] of shots.entries()) {
      const next = { ...s, lie: f.get('lie' + j), club: f.get('club' + j), end: f.get('end' + j), toGo: val('y' + j) };
      if (f.get('x' + j)) next.deletedAt = Date.now();
      if (JSON.stringify(next) !== JSON.stringify(s)) await save('shots', next);
    }
    if (configured()) await syncNow();
    alert('Saved.');
    render();
  };
}

async function render() {
  setFilter(course, last);
  d = await collect();
  const everything = (await all('rounds')).sort((a, b) => b.date - a.date);
  d.list = everything.filter(r => !course || r.course.name === course).slice(0, last || undefined);
  main.innerHTML = `<div class="filters"><select id="c"><option value="">All courses</option>${[...new Set(everything.map(r => r.course.name))].map(n => `<option ${n === course ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <select id="l">${[0, 5, 10, 20].map(n => `<option value="${n}" ${n === last ? 'selected' : ''}>${n ? 'Last ' + n + ' rounds' : 'All rounds'}</option>`).join('')}</select>
    <div class="tabs">${TABS.map(t => `<button class="${t === tab ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    ${configured() ? '' : '<p>To see your phone’s data here, set up sync: <a href="index.html#admin">Admin page</a>.</p>'}${views[tab]()}<div id="detail"></div>`;
  if ($('#pf')) { pattern($('#pf'), 'fairway', d.drives); pattern($('#pg'), 'green', d.appr); }
  $('#c').onchange = e => { course = e.target.value; render(); };
  $('#l').onchange = e => { last = Number(e.target.value); render(); };
  $('.tabs').onclick = e => { if (e.target.tagName === 'BUTTON') { tab = e.target.textContent; render(); } };
  main.querySelectorAll('tr[data-k]').forEach(row => row.onclick = async () => {
    if (tab === 'Rounds') await edit(row.dataset.k);
    else $('#detail').innerHTML = detail[tab](row.dataset.k);
    $('#detail').scrollIntoView({ behavior: 'smooth' });
  });
}
if (configured()) await syncNow();
render();
