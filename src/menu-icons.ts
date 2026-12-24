/** The main menu's pixel icons, after the approved mockup (art/menu-concepts/build.mjs). */

function icon(name: string, rows: string[], colors: Record<string, string>) {
  const rects = rows.flatMap((row, y) => [...row].map((char, x) =>
    colors[char] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[char]}"/>` : '')).join('');
  return `<svg class="${name}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

const cream = { c: '#fff1d2' };
const slice = icon('icon', ['.oooooooooo.', 'oooooooooooo', '.yyyyyyyyyy.', '.yyrryyyyyy.', '..yrryyrry..', '..yyyyyrry..',
  '...yyyyyy...', '...yrryyy...', '....rryy....', '....yyyy....', '.....yy.....', '.....yy.....'],
{ o: '#a7474c', y: '#fff1d2', r: '#d8433a' });
const gear = icon('icon', ['....cc....', '.c.cccc.c.', '.cccccccc.', '..cc..cc..', 'ccc....ccc', 'ccc....ccc', '..cc..cc..',
  '.cccccccc.', '.c.cccc.c.', '....cc....'], cream);
const speaker = ['....c.....', '...cc.....', 'ccccc.....', 'ccccc.....', 'ccccc.....', 'ccccc.....', '...cc.....', '....c.....'];
const waves = ['..........', '......c...', '.......c..', '......c.c.', '......c.c.', '.......c..', '......c...', '..........'];
const cross = ['..........', '..........', '......c..c', '.......cc.', '.......cc.', '......c..c', '..........', '..........'];
const withMarks = (marks: string[]) => speaker.map((row, y) => [...row].map((c, x) => marks[y][x] === 'c' ? 'c' : c).join(''));
const sound = icon('icon sound-on', withMarks(waves), cream) + icon('icon sound-off', withMarks(cross), cream);
const scooter = icon('icon', ['.........rr..', '........rrk..', '.........r...', 'bbbb.....rr..', 'bbbbkkk..rr..',
  'rrrrrrr..rrr.', 'rrrrrrrrrrrrr', '.kk.rrrrr.kk.', 'kwwk.....kwwk', '.kk.......kk.'],
{ r: '#ff755d', k: '#d3bdb9', b: '#fff1d2', w: '#6c545f' });
const cup = icon('icon', ['.ggggggg.', 'ggggggggg', 'g.ggggg.g', 'g.ggggg.g', '.ggggggg.', '...ggg...', '....g....',
  '...ggg...', '..ggggg..'], { g: '#ffd05c' });

/** The reward at the end of the stamp card. */
export const helmetIcon = icon('helmet', ['...tttttt...', '..tttttttt..', '.ttytttttty.', '.tyyttttttt.', 'ttyyyttttttt',
  'tttyyttttttt', 'tttyttkkkkkk', 'ttttttk.....', 'ttttttk.....', '.tttttkk....'],
{ t: '#1f8f86', y: '#fff1d2', k: '#18151f' });
/** Marks an earned medal or a won helmet by shape, not by color alone. */
export const checkIcon = icon('check', ['kkkkkkkkk', 'kkkkkkkgk', 'kkkkkkggk', 'kgkkkggkk', 'kggkggkkk', 'kkgggkkkk',
  'kkkgkkkkk', 'kkkkkkkkk'], { k: '#18151f', g: '#83f0bd' });

/** Fills the fixed places in index.html. */
export function drawMenuIcons() {
  for (const [selector, art] of [
    ['#play .slice-icon', slice], ['#open-settings', gear], ['#title-sound', sound], ['#garage .scooter-icon', scooter],
    ['#bests .cup-icon', cup],
  ]) document.querySelector(selector)!.innerHTML = art;
}
