import { all } from './db.js';
import { esc, tee, points, strokes } from './golf.js';
import { tracked } from './shots.js';
import { picture } from './picture.js';
const main = document.querySelector('main');
let course = '', last = 0;
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => a.length ? (sum(a) / a.length).toFixed(1) : '–';
const pct = (a, f) => a.length ? `${Math.round(100 * a.filter(f).length / a.length)}% (${a.filter(f).length}/${a.length})` : '–';
const table = (title, head, rows) => rows.length ? `<h3>${title}</h3><div class="scroll"><table class="sc"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${
  rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>` : '';
const block = (title, rows) => `<h3>${title}</h3><div class="card">${rows.map(([k, v]) => `<div class="stat">${k}<b>${v}</b></div>`).join('')}</div>`;
const group = (a, key) => a.reduce((m, x) => ((m[key(x)] ||= []).push(x), m), {});
const missed = (list, m) => pct(list, s => s.outcome.includes(m));

export async function stats() {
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
        key: `${r.course.name} ${i + 1}`, par, g, n, pts: points(g, par, n), putts: p.putts?.[i] ?? null, pl: p.pl?.[i] || [],
        shots: shots.filter(s => s.roundId === r.id && s.playerId === p.playerId && s.hole === i).sort((a, b) => a.seq - b.seq)
      });
    }
    holes.push(...mine);
    if (p.scores.every(g => g > 0)) full.push({ course: r.course.name, date: r.date, gross: sum(p.scores), nett: sum(p.scores) - p.ph, pts: sum(mine.map(h => h.pts)) });
  }
  const scored = holes.filter(h => h.g > 0), putted = holes.filter(h => h.putts != null);
  const gir = scored.filter(h => h.putts != null), hit = h => h.g - h.putts <= h.par - 2, noGir = gir.filter(h => !hit(h));
  const every = holes.flatMap(h => h.shots.map((s, j) => {
    const next = h.shots[j + 1];
    const len = s.dist || (next && s.toGo && next.toGo && !['Water', 'Out of bounds'].includes(s.end) ? s.toGo - next.toGo : 0);
    return { ...s, par: h.par, first: j === 0, len };
  }));
  const drives = every.filter(s => s.first && s.par > 3), appr = every.filter(s => s.target === 'Green' || s.target === 'Pin');
  const short = noGir.map(h => ({ h, s: h.shots.at(-1) })).filter(x => x.s && (x.s.toGo <= 50 || ['Greenside bunker', 'Fringe'].includes(x.s.lie)));
  const sand = scored.filter(h => h.shots.some(s => s.lie === 'Greenside bunker'));
  const misses = putted.flatMap(h => h.pl).filter(p => !p.holed);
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
      ...['Short', 'Long', 'Left', 'Right'].map(m => [`Missed putts ${m.toLowerCase()}`, pct(misses, p => p.miss.includes(m))])]) +
    block('Scoring', [['Complete rounds', full.length], ['Average gross', avg(full.map(r => r.gross))], ['Average nett', avg(full.map(r => r.nett))], ['Average points', avg(full.map(r => r.pts))],
      ['Birdie or better', pct(scored, h => h.g < h.par)], ['Par', pct(scored, h => h.g === h.par)], ['Bogey', pct(scored, h => h.g === h.par + 1)], ['Double or worse', pct(scored, h => h.g > h.par + 1)],
      ...[3, 4, 5].map(n => [`Par ${n} average`, avg(scored.filter(h => h.par === n).map(h => h.g))])]) +
    block('Tee shots (par 4 and 5)', [['Fairways hit', pct(drives, s => s.end === 'Fairway')], ['Missed left', missed(drives, 'Missed left')], ['Missed right', missed(drives, 'Missed right')],
      ['Average distance, yds', avg(drives.map(s => s.len).filter(x => x > 0))]]) + '<div class="pic" id="pf"></div>' +
    block('Approaches', [['Greens in regulation', pct(gir, hit)], ['On green from approach', pct(appr, onGreen)],
      ...['Missed left', 'Missed right', 'Short', 'Long'].map(m => [m, missed(appr, m)])]) + '<div class="pic" id="pg"></div>' +
    apprBy('By distance', s => band(s.toGo)) + apprBy('By lie', s => s.lie) +
    block('Short game', [['Scrambling', pct(noGir, h => h.g <= h.par)], ['Up and down', pct(short, x => x.h.putts < 2)], ['Sand saves', pct(sand, h => h.g <= h.par)],
      ['Chips finishing on green', pct(short.map(x => x.s), onGreen)]]) +
    table('Clubs', ['Club', 'Shots', 'Avg yds', 'Successful'], Object.entries(group(every, s => s.club)).map(([k, a]) => [k, a.length, avg(a.map(s => s.len).filter(x => x > 0)), pct(a, s => s.outcome.includes('Successful'))])) +
    table('Rounds', ['Date', 'Course', 'Gross', 'Points'], full.map(r => [new Date(r.date).toLocaleDateString('en-GB'), r.course, r.gross, r.pts])) +
    (ranked.length ? block('Best and worst holes', [['Best', esc(ranked[0][0])], ['Worst', esc(ranked.at(-1)[0])]]) : '') +
    table('By hole', ['Hole', 'Score', 'Points', 'Putts'], byHole);
  for (const [id, view, list] of [['#pf', 'fairway', drives], ['#pg', 'green', appr]]) {
    const el = main.querySelector(id);
    picture(el, view, null, () => {});
    el.firstChild.onclick = null;
    el.firstChild.insertAdjacentHTML('beforeend', list.filter(s => s.pos?.view === view).map(s => `<circle cx="${+s.pos.x}" cy="${+s.pos.y}" r="5" fill="#d62828" stroke="#fff"/>`).join(''));
  }
  main.querySelector('#c').onchange = e => { course = e.target.value; stats(); };
  main.querySelector('#l').onchange = e => { last = Number(e.target.value); stats(); };
}
