export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
// WHS: Playing Handicap comes from the unrounded Course Handicap; .5 rounds upwards
export function handicap(index, rating, slope, par, allowance = 100) {
  const ch = index * slope / 113 + (rating - par);
  return { course: Math.round(ch), playing: Math.round(ch * allowance / 100) };
}
export function strokes(ph, si) {
  const n = Math.abs(ph), full = Math.floor(n / 18), rest = n % 18;
  return ph >= 0 ? full + (si <= rest ? 1 : 0) : 0 - (full + (si > 18 - rest ? 1 : 0));
}
export const points = (gross, par, shots) => gross ? Math.max(0, 2 + par - (gross - shots)) : 0;
// the Green (winter) tee is stored as 'red' so saved data still works
export const teeName = t => ({ white: 'White', yellow: 'Yellow', red: 'Green' })[t];
export const tee = (course, t) => t === 'red'
  ? { par: course.redPar, si: course.redSi, yards: course.red }
  : { par: course.par, si: course.si, yards: course[t] };
export function totals(course, p, holes) {
  const t = tee(course, p.tee);
  let gross = 0, pts = 0, nett = 0, nr = false;
  for (const i of holes) {
    const g = p.scores[i];
    if (g === 0) nr = true;
    if (!g) continue;
    const s = strokes(p.ph, t.si[i]);
    gross += g; nett += g - s; pts += points(g, t.par[i], s);
  }
  return { gross: nr ? 'NR' : gross, nett: nr ? 'NR' : nett, pts };
}
// Distance of a shot, worked out from the yards to the green before and after it
export function shotLength(s, next) {
  if (s.dist) return s.dist;
  if (!s.toGo || ['Water', 'Out of bounds'].includes(s.end)) return 0;
  if (!next) return ['Green', 'Fringe'].includes(s.end) ? s.toGo : 0;
  if (next.toGo == null || next.toGo === '') return 0;
  const past = ['Green', 'Pin'].includes(s.target) && (s.outcome || []).includes('Long');
  return Math.max(0, past ? s.toGo + Number(next.toGo) : s.toGo - next.toGo);
}
// first name only, plus an initial when two players share it
export function shortNames(players) {
  const words = players.map(p => p.name.trim().split(/\s+/));
  return words.map(w => words.filter(o => o[0] === w[0]).length > 1 && w.length > 1 ? `${w[0]} ${w.at(-1)[0]}` : w[0]);
}
// Score / Shots / Scorecard buttons at the top of the round screens
export const switcher = (id, n, on, shots = true) => `<div class="seg">${[['play', 'Score'], ['shot', 'Shots & putts'], ['card', 'Scorecard']]
  .filter(([p]) => shots || p !== 'shot').map(([p, label]) => `<a class="${p === on ? 'on' : ''}" href="#${p}/${id}${p === 'card' ? '' : '/' + n}">${label}</a>`).join('')}</div>`;
