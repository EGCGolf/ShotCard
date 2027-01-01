// Team scores are temporary: kept on this device only, never synced, backed up or used in stats
const key = id => 'shotcard-team-' + id;
export const teamScores = id => JSON.parse(localStorage.getItem(key(id)));
export const setTeam = (id, v) => v ? localStorage.setItem(key(id), JSON.stringify(v)) : localStorage.removeItem(key(id));
export const saveTeamHole = (id, hole, value) => setTeam(id, { ...teamScores(id), [hole]: value });
export const clearTeams = () => Object.keys(localStorage).filter(k => k.startsWith(key(''))).forEach(k => localStorage.removeItem(k));
export function teamTotal(scores, holes) {
  const v = holes.map(i => scores[i]).filter(x => x !== undefined && x !== '');
  return v.length ? Math.round(v.reduce((a, x) => a + Number(x), 0) * 100) / 100 : '';
}
