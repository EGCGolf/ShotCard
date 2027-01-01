// Generic fairway and green pictures. Tapping gives the finish, the miss direction and the position.
const C = { Trees: '#14532d', 'Deep rough': '#2f6b35', Rough: '#4d8f3f', 'First cut': '#6aab4c', Fairway: '#93cf63', Fringe: '#79bd54', Green: '#b5e585', 'Fairway bunker': '#e8d59a', 'Greenside bunker': '#e8d59a' };
const box = (z, x, w, y = 0, h = 360) => `<rect data-z="${z}" x="${x}" y="${y}" width="${w}" height="${h}" fill="${C[z]}"/>`;
const oval = (z, x, y, rx, ry) => `<ellipse data-z="${z}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C[z]}"/>`;
const art = {
  fairway: box('Deep rough', 0, 300) + box('Rough', 45, 210) + box('First cut', 82, 136) + box('Fairway', 97, 106) +
    oval('Fairway bunker', 80, 130, 20, 30) + oval('Fairway bunker', 220, 200, 20, 30),
  green: box('Rough', 0, 300) + box('Fairway', 105, 90, 250, 110) + oval('Fringe', 150, 150, 98, 98) + oval('Green', 150, 150, 82, 82) +
    oval('Greenside bunker', 42, 185, 22, 38) + oval('Greenside bunker', 258, 130, 22, 38) + oval('Greenside bunker', 205, 262, 34, 18) +
    '<path d="M150 150v-45l28 10-28 10" stroke="#fff" stroke-width="3" fill="#f2c14e" pointer-events="none"/>'
};
export const viewFor = target => target === 'Green' || target === 'Pin' ? 'green' : 'fairway';

function misses(view, zone, x, y) {
  if (view === 'fairway') return [zone === 'Fairway' ? 'Successful' : x < 150 ? 'Missed left' : 'Missed right'];
  if (zone === 'Green') return ['Successful'];
  const out = [];
  if (Math.abs(x - 150) > 45) out.push(x < 150 ? 'Missed left' : 'Missed right');
  if (Math.abs(y - 150) > 45) out.push(y > 150 ? 'Short' : 'Long');
  return out;
}

export function picture(el, view, pos, onPick) {
  const mark = pos?.view === view ? pos : null;
  el.innerHTML = `<svg viewBox="0 0 300 360" role="img" aria-label="Tap where the ball finished">${art[view]}
    <circle r="8" fill="#d62828" stroke="#fff" stroke-width="3" pointer-events="none" cx="${mark?.x ?? -20}" cy="${mark?.y ?? -20}"/></svg>`;
  const svg = el.firstChild;
  svg.onclick = e => {
    const zone = e.target.dataset.z;
    if (!zone) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const x = Math.round(pt.x), y = Math.round(pt.y);
    svg.lastElementChild.setAttribute('cx', x);
    svg.lastElementChild.setAttribute('cy', y);
    onPick({ view, x, y }, zone, misses(view, zone, x, y));
  };
}
