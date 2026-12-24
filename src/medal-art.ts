/** The medal and stamp pixel art as inline SVG, after the owner's chosen concepts (art/daily-medals). */
import type { Medal } from './unlocks.ts';

// r, w: the ribbon. d: the rim and slice. o: the metal.
const MEDAL = [
  '..rwr......rwr..',
  '..wrwr....rwrw..',
  '...wrwr..rwrw...',
  '....wrwrrwrw....',
  '.....dddddd.....',
  '...ddoooooodd...',
  '..dooooooooood..',
  '.dooddddddddood.',
  '.doodoooooodood.',
  '.dooododdodoood.',
  '.dooodoooodoood.',
  '.doooodoodooood.',
  '..dooodoodoood..',
  '..dooooddooood..',
  '...ddoooooodd...',
  '.....dddddd.....',
];
const METAL: Record<Medal, { o: string; d: string }> = {
  bronze: { o: '#c97b33', d: '#6f3b0c' },
  silver: { o: '#dde2e6', d: '#6f7880' },
  gold: { o: '#ffe23a', d: '#a9760a' },
};
const RIBBON = { r: '#e0262c', w: '#fffbe8' };
const STAMP = [
  '.rrrrrrr.',
  'rrrrrrrrr',
  '.r.....r.',
  '.r.rr..r.',
  '..r..rr..',
  '..r.r.r..',
  '...r.r...',
  '...rrr...',
  '....r....',
];

type Pixel = [x: number, y: number, color: string];
const pixels = (rows: string[], color: (char: string, x: number, y: number) => string | undefined, dx = 0, dy = 0) =>
  rows.flatMap((row, y) => [...row].flatMap((char, x): Pixel[] => {
    const fill = char === '.' ? undefined : color(char, x, y);
    return fill ? [[x + dx, y + dy, fill]] : [];
  }));
function svg(name: string, width: number, height: number, list: Pixel[]) {
  const rects = list.map(([x, y, fill]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`).join('');
  return `<svg class="${name}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

/** An unearned medal is only its outline, so it differs by shape as well as by color. */
export function medalSvg(id: Medal, earned: boolean) {
  const colors: Record<string, string> = { ...METAL[id], ...RIBBON };
  const empty = (x: number, y: number) => (MEDAL[y]?.[x] ?? '.') === '.';
  const edge = (x: number, y: number) => empty(x - 1, y) || empty(x + 1, y) || empty(x, y - 1) || empty(x, y + 1);
  return svg('medal', 16, MEDAL.length, pixels(MEDAL, (char, x, y) =>
    earned ? colors[char] : edge(x, y) ? '#b497a2' : undefined));
}

/** One slot of the stamp card: a dashed ring when empty, a ring with a pizza slice when stamped. */
export function stampSvg(filled: boolean) {
  const ring: Pixel[] = [];
  for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
    const radius = Math.hypot(x - 7, y - 7);
    const dash = Math.floor((Math.atan2(y - 7, x - 7) / Math.PI + 1) * 10) % 2;
    if (radius >= 6.3 && radius < 7.4 && (filled || dash)) ring.push([x, y, '#d0141c']);
  }
  return svg('stamp', 15, 15, filled ? ring.concat(pixels(STAMP, () => '#d0141c', 3, 3)) : ring);
}
