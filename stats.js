import { all } from './db.js';
import { esc, tee, points, strokes, shotLength } from './golf.js';
import { tracked, short as code } from './shots.js';
import { picture } from './picture.js';
const main = document.querySelector('main');
let course = '', last = 0, tab = 'Putting';
const TABS = { Putting: 'Putting', Clubs: 'Clubs', 'Best and worst holes': 'Holes', 'By hole': 'Holes' };
const rings = items => `<div class="rings">${items.map(([k, a, f]) => {
  const v = a.length ? Math.round(100 * a.filter(f).length / a.length) : 0;
  return `<div><b style="--v:${v}">${a.length ? v + '%' : '–'}</b>${k}</div>`;
}).join('')}</div>`;
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => a.length ? (sum(a) / a.length).toFixed(1) : '–';
const pct = (a, f) => a.length ? `${Math.round(100 * a.filter(f).length / a.length)}% (${a.filter(f).length}/${a.length})` : '–';
const table = (title, head, rows) => rows.length ? `<h3>${title}</h3><div class="scroll"><table class="sc"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${
  rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>` : '';
const block = (title, rows, top = '') => `<h3>${title}</h3><div class="card">${top}${rows.map(([k, v]) => `<div class="stat">${k}<b>${v}</b>${
  /^\d+%/.test(v) ? `<progress max="100" value="${parseInt(v)}"></progress>` : ''}</div>`).join('')}</div>`;
const group = (a, key) => a.reduce((m, x) => ((m[key(x)] ||= []).push(x), m), {});
const missed = (list, m) => pct(list, s => s.outcome.includes(m));

function clubBars(every) {
  const list = Object.entries(group(every, s => s.club)).map(([club, a]) => ({ club, a, yds: Number(avg(a.map(s => s.len).filter(x => x > 0))) || 0 })).sort((x, y) => y.yds - x.yds);
  const max = Math.max(1, ...list.map(c => c.yds));
  return list.length ? `<h3>Clubs</h3><div class="card">${list.map(c => `<div class="club"><b>${esc(code(c.club))}</b><div><i style="width:${Math.max(3, 100 * c.yds / max)}%"></i>${
    c.yds ? Math.round(c.yds) + ' yds · ' : ''}${c.a.length} shots · ${pct(c.a, s => s.outcome.includes('Successful'))} successful</div></div>`).join('')}</div>` : '';
}

export const setFilter = (c, l) => { course = c; last = l; };
export async function collect() {
  let rounds = (await all('rounds')).sort((a, b) => b.date - a.date).filter(r => !course || r.course.name === course);
  if (last) rounds = rounds.slice(0, last);
  const shots = await all('shots'), holes = [], full = [];
  for (const r of rounds) {
    const { k } = await tracked(r);
    if (k < 0) continue;
    const p = r.players[k], t = tee(r.course, p.tee), mine = [];
    for (let i = 0; i < 18; i++) {
      const g = p.scores[i], par = t.par[i], n = strokes(p.ph, t.si[i]);
      mine.push({
        date: r.date, key: `${r.course.name} ${i + 1}`, par, g, n, pts: points(g, par, n), putts: p.putts?.[i] ?? null, pl: p.pl?.[i] || [],
        shots: shots.filter(s => s.roundId === r.id && s.playerId === p.playerId && s.hole === i).sort((a, b) => a.seq - b.seq)
      });
    }
    holes.push(...mine);
    if (p.scores.every(g => g > 0)) full.push({ course: r.course.name, date: r.date, gross: sum(p.scores), nett: sum(p.scores) - p.ph, pts: sum(mine.map(h => h.pts)) });
  }
  const scored = holes.filter(h => h.g > 0), putted = holes.filter(h => h.putts != null);
  const gir = scored.filter(h => h.putts != null), hit = h => h.g - h.putts <= h.par - 2, noGir = gir.filter(h => !hit(h));
  const every = holes.flatMap(h => h.shots.map((s, j) => {
    const len = shotLength(s, h.shots[j + 1]);
    return { ...s, par: h.par, first: j === 0, len };
  }));
  const drives = every.filter(s => s.first && s.par > 3), appr = every.filter(s => s.target === 'Green' || s.target === 'Pin');
  const short = noGir.map(h => ({ h, s: h.shots.at(-1) })).filter(x => x.s && (x.s.toGo <= 50 || ['Greenside bunker', 'Fringe'].includes(x.s.lie)));
  const sand = scored.filter(h => h.shots.some(s => s.lie === 'Greenside bunker'));
  const misses = putted.flatMap(h => h.pl).filter(p => !p.holed);
  return { holes, full, scored, putted, gir, hit, noGir, every, drives, appr, short, sand, misses };
}

export async function stats() {
  const { holes, full, scored, putted, gir, hit, noGir, every, drives, appr, short, sand, misses } = await collect();
  const band = y => !y ? 'Unknown' : y < 75 ? 'Under 75' : y < 125 ? '75–124' : y < 175 ? '125–174' : '175+';
  const onGreen = s => s.end === 'Green';
  const apprBy = (title, key) => table(title, [title.split(' ').pop(), 'Shots', 'On green'], Object.entries(group(appr, key)).map(([k, a]) => [k, a.length, pct(a, onGreen)]));
  const byHole = Object.entries(group(scored, h => h.key)).map(([k, a]) => [k, avg(a.map(h => h.g)), avg(a.map(h => h.pts)), avg(a.filter(h => h.putts != null).map(h => h.putts))]);
  const ranked = [...byHole].sort((a, b) => b[2] - a[2]);
  const names = [...new Set((await all('rounds')).map(r => r.course.name))];
  main.innerHTML = `<div class="card"><label class="half">Course<select id="c"><option value="">All</option>${names.map(n => `<option ${n === course ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <label class="half">Rounds<select id="l">${[0, 5, 10, 20].map(n => `<option value="${n}" ${n === last ? 'selected' : ''}>${n ? 'Last ' + n : 'All'}</option>`).join('')}</select></label></div>` +
    block('Putting', [['Putts per 18 holes', putted.length ? (18 * sum(putted.map(h => h.putts)) / putted.length).toFixed(1) : '–'], ['Putts per hole', avg(putted.map(h => h.putts))],
      ['One-putt or better', pct(putted, h => h.putts < 2)], ['Two-putt', pct(putted, h => h.putts === 2)], ['Three-putt or more', pct(putted, h => h.putts > 2)],
      ...['Short', 'Long', 'Left', 'Right'].map(m => [`Missed putts ${m.toLowerCase()}`, pct(misses, p => p.miss.includes(m))])], rings([['One putt', putted, h => h.putts < 2], ['Two putts', putted, h => h.putts === 2], ['Three +', putted, h => h.putts > 2]])) +
    block('Scoring', [['Complete rounds', full.length], ['Average gross', avg(full.map(r => r.gross))], ['Average nett', avg(full.map(r => r.nett))], ['Average points', avg(full.map(r => r.pts))],
      ['Birdie or better', pct(scored, h => h.g < h.par)], ['Par', pct(scored, h => h.g === h.par)], ['Bogey', pct(scored, h => h.g === h.par + 1)], ['Double or worse', pct(scored, h => h.g > h.par + 1)],
      ...[3, 4, 5].map(n => [`Par ${n} average`, avg(scored.filter(h => h.par === n).map(h => h.g))])]) +
    block('Tee shots (par 4 and 5)', [['Fairways hit', pct(drives, s => s.end === 'Fairway')], ['Missed left', missed(drives, 'Missed left')], ['Missed right', missed(drives, 'Missed right')],
      ['Average distance, yds', avg(drives.map(s => s.len).filter(x => x > 0))]], rings([['Left', drives, s => s.outcome.includes('Missed left')], ['Fairway', drives, s => s.end === 'Fairway'], ['Right', drives, s => s.outcome.includes('Missed right')]])) + '<div class="pic" id="pf"></div>' +
    block('Approaches', [['Greens in regulation', pct(gir, hit)], ['On green from approach', pct(appr, onGreen)],
      ...['Missed left', 'Missed right', 'Short', 'Long'].map(m => [m, missed(appr, m)])]) + '<div class="pic" id="pg"></div>' +
    apprBy('By distance', s => band(s.toGo)) + apprBy('By lie', s => s.lie) +
    block('Short game', [['Scrambling', pct(noGir, h => h.g <= h.par)], ['Up and down', pct(short, x => x.h.putts < 2)], ['Sand saves', pct(sand, h => h.g <= h.par)],
      ['Chips finishing on green', pct(short.map(x => x.s), onGreen)]]) +
    clubBars(every) +
    table('Rounds', ['Date', 'Course', 'Gross', 'Points'], full.map(r => [new Date(r.date).toLocaleDateString('en-GB'), r.course, r.gross, r.pts])) +
    (ranked.length ? block('Best and worst holes', [['Best', esc(ranked[0][0])], ['Worst', esc(ranked.at(-1)[0])]]) : '') +
    table('By hole', ['Hole', 'Score', 'Points', 'Putts'], byHole);
  for (const [id, view, list] of [['#pf', 'fairway', drives], ['#pg', 'green', appr]]) {
    pattern(main.querySelector(id), view, list);
  }
  const bar = document.createElement('div');
  bar.className = 'tabs';
  bar.innerHTML = [...new Set(Object.values(TABS))].map(t => `<button>${t}</button>`).join('');
  main.firstElementChild.after(bar);
  const showTab = () => {
    let on;
    for (const el of [...main.children].slice(2)) {
      if (el.tagName === 'H3') on = TABS[el.textContent];
      el.hidden = on !== tab;
    }
    for (const b of bar.children) b.className = b.textContent === tab ? 'on' : '';
  };
  bar.onclick = e => { if (e.target.tagName === 'BUTTON') { tab = e.target.textContent; showTab(); } };
  showTab();
  main.querySelector('#c').onchange = e => { course = e.target.value; stats(); };
  main.querySelector('#l').onchange = e => { last = Number(e.target.value); stats(); };
}
export function pattern(el, view, list) {
  picture(el, view, null, () => {});
  el.firstChild.onclick = null;
  el.firstChild.insertAdjacentHTML('beforeend', list.filter(s => s.pos?.view === view).map(s => `<circle cx="${+s.pos.x}" cy="${+s.pos.y}" r="5" fill="#d62828" stroke="#fff"/>`).join(''));
}
