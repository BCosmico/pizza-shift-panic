/**
 * The courier's 128 x 128 RGBA atlas (art/courier/build_courier.py), repainted for the equipped helmet and jacket
 * print. Plain bytes in top-left image order: no Babylon or DOM imports.
 */
import { isStarter, type CatalogItem } from './unlocks.ts';

export const ATLAS = 128;

/**
 * A jacket print as seen from behind the rider: one string per row, one character per atlas pixel, `.` keeps the
 * jacket underneath. The mesh mirrors the atlas, so composing flips each row. From the chase camera the whole print
 * reads inside x 8 to 55, y 10 to 52 around PRINT_CENTER, and its middle 20 columns face the camera squarely.
 */
export interface Print { colors: Record<string, string>; rows: string[] }

/** Atlas pixel a print is centered on: the middle of the back panel, where the stock slice sits. */
export const PRINT_CENTER = { x: 31, y: 32 };

/** The earned prints: our own pixel art after the owner's chosen concepts (art/courier-tickets). */
export const prints: Record<string, Print> = {
  flame: {
    colors: { k: '#25303c', r: '#d7261e', y: '#ffd21f', c: '#c9741f', z: '#ffe28a', p: '#c4281f' },
    rows: [
      '.....................kk...................',
      '....................krrk..................',
      '...................krrrk..................',
      '...................krrrk..............k...',
      '.....k............krryrrk............krk..',
      '....krk..........krryyrrk............krk..',
      '....krrk........krryyyrrk...........krrk..',
      '....krrk.......krryyyyrrk...........krrk..',
      '...krrrrk......krryyyyyrrk.........krrrk..',
      '...krryrrk....krryyyyyyyrrkk.......krrrk..',
      '...krryrrk...krryyyyyyyyyrrrk.....krryrrk.',
      '...krryyrrkk.krryyyyyyyyyyrrrk....krryrrk.',
      '..krryyyyrrrkrryyyyyyyyyyyyyrrk.kkrryyrrk.',
      '..krryyyyyrrrryyykkkkkkkkyyyrrrkrrryyyrrk.',
      '..krryyyyyyyryykkcccccccckkyyrrrrryyyyrrk.',
      '..krryyyyyyyykkcccccccccccckkyrryyyyyyrrk.',
      '..krryyyyyyykcccczzzzzzzzcccckyyyyyyyyrrk.',
      '...krryyyyykccczzzzzzzzzzzzccckyyyyyyrrk..',
      '...krryyyykcczzzzzzppppzzzzzzcckyyyyyrrk..',
      '...krryyyykcczzzzzppppppzzzzzcckyyyyyrrk..',
      '...krryyykcczzzzzzppppppzzzzzzcckyyyyrrk..',
      '...krryyykcczzzzzzppppppzzppzzcckyyyyrrk..',
      '....krrykcczzzpppzzppppzzppppzzcckyyyrrk..',
      '....krrrkcczzpppppzzzzzzppppppzcckyrrrk...',
      '....krrrkcczzpppppzzzzzzppppppzcckrrrrk...',
      '.....krrkcczzpppppzzzzzzzppppzzcckrrkrk...',
      '.....krkcczzzpppppzzzzzzzzppzzzzcckrkk....',
      '.....krrkcczzzpppzzzzzzzzzzzzzzcckrrk.....',
      '.....krrkcczzzzzzzzzzzzzpppzzzzcckrrk.....',
      '......krkcczzzzzzppppzzpppppzzzcckrk......',
      '......krkcczzzzzppppppzpppppzzzcckrk......',
      '......krrkcczzzzppppppzpppppzzcckrrk......',
      '.......krkcczzzzppppppzpppppzzcckrk.......',
      '........krkcczzzzppppzzzpppzzcckrk........',
      '........krkcczzzzzzzzzzzzzzzzcckrk........',
      '.........krkccczzzzzzzzzzzzccckrk.........',
      '..........krkcccczzzzzzzzcccckrk..........',
      '...........kkkkcccccccccccckkkk...........',
      '.............krkkcccccccckkrk.............',
      '..............kkkkkkkkkkkkkk..............',
    ],
  },
  bolt: {
    colors: { k: '#1b2150', y: '#ffd93d' },
    rows: [
      '..................kkkkkkkk..................',
      '..............kkkkkkkkkkkkkkkk..............',
      '............kkkkkkyyyyyyyykkkkkk............',
      '...........kkkyyyyyyyyyykkkkkkkkk...........',
      '.........kkkyyyyyyyyyyykkkkkkkkykkk.........',
      '........kkkyyyyyyyyyyyykkkkkkkkyykkk........',
      '.......kkyyyyyyyyyyyyykkkkkkkkyyyyykk.......',
      '......kkyyyyyyyyyyyyykkkkkkkkkyyyyyykk......',
      '......kkyyyyyyyyyyyyykkkkkkkkyyyyyyykk......',
      '.....kkyyyyyyyyyyyyykkkkkkkkkyyyyyyyykk.....',
      '....kkyyyyyyyyyyyyyykkkkkkkkyyyyyyyyyykk....',
      '....kkyyyyyyyyyyyyykkkkkkkkkyyyyyyyyyykk....',
      '...kkyyyyyyyyyyyyykkkkkkkkkyyyyyyyyyyyykk...',
      '...kkyyyyyyyyyyyyykkkkkkkkkyyyyyyyyyyyykk...',
      '...kkyyyyyyyyyyyykkkkkkkkkyyyyyyyyyyyyykk...',
      '...kkyyyyyyyyyyykkkkkkkkkkyyyyyyyyyyyyykk...',
      '..kkyyyyyyyyyyyykkkkkkkkkkkkkkkkkyyyyyyykk..',
      '..kkyyyyyyyyyyykkkkkkkkkkkkkkkkkyyyyyyyykk..',
      '..kkyyyyyyyyyyykkkkkkkkkkkkkkkkyyyyyyyyykk..',
      '..kkyyyyyyyyyykkkkkkkkkkkkkkkkyyyyyyyyyykk..',
      '..kkyyyyyyyyykkkkkkkkkkkkkkkkkyyyyyyyyyykk..',
      '..kkyyyyyyyyykkkkkkkkkkkkkkkkyyyyyyyyyyykk..',
      '..kkyyyyyyyykkkkkkkkkkkkkkkkyyyyyyyyyyyykk..',
      '..kkyyyyyyyyyyyyyyykkkkkkkkyyyyyyyyyyyyykk..',
      '..kkyyyyyyyyyyyyyykkkkkkkkyyyyyyyyyyyyyykk..',
      '..kkyyyyyyyyyyyyyykkkkkkkyyyyyyyyyyyyyyykk..',
      '..kkyyyyyyyyyyyyyykkkkkkyyyyyyyyyyyyyyyykk..',
      '...kkyyyyyyyyyyyyykkkkkkyyyyyyyyyyyyyyykk...',
      '...kkyyyyyyyyyyyykkkkkkyyyyyyyyyyyyyyyykk...',
      '...kkyyyyyyyyyyyykkkkkyyyyyyyyyyyyyyyyykk...',
      '....kkyyyyyyyyyyykkkkyyyyyyyyyyyyyyyyykk....',
      '.....kkyyyyyyyyykkkkyyyyyyyyyyyyyyyyykk.....',
      '.....kkyyyyyyyyykkkyyyyyyyyyyyyyyyyyykk.....',
      '......kkyyyyyyyykkkyyyyyyyyyyyyyyyyykk......',
      '.......kkkyyyyyykkyyyyyyyyyyyyyyyykkk.......',
      '........kkkyyyykkyyyyyyyyyyyyyyyykkk........',
      '..........kkkkykyyyyyyyyyyyyyykkkk..........',
      '...........kkkkkkyyyyyyyyyykkkkkk...........',
      '..............kkkkkkkkkkkkkkkk..............',
      '.................kkkkkkkkkk.................',
    ],
  },
  crown: {
    colors: { k: '#5e1220', g: '#ffc62e', l: '#ffe98a', r: '#d62f2f' },
    rows: [
      '..................kkkkkkkk..................',
      '.................kkggggggkk.................',
      '.................kkgllllgkk.................',
      '.................kkgllllgkk.................',
      '..kkkkkk.........kkgllllgkk.........kkkkkk..',
      '.kkkkkkkk........kkgllllgkk........kkkkkkkk.',
      'kkggggggkk.......kkgllllgkk.......kkggggggkk',
      'kkgllllgkk.......kkgllllgkk.......kkgllllgkk',
      'kkgllllgkk......kkgllllllgkk......kkgllllgkk',
      'kkgllllgkk......kkgllllllgkk......kkgllllgkk',
      'kkglllllgkk....kkgllllllllgkk....kkglllllgkk',
      '.kkglllllgkk...kkgllllllllgkk...kkglllllgkk.',
      '.kkglllllgkk...kkgllllllllgkk...kkglllllgkk.',
      '.kkggggggggkk.kkggggggggggggkk.kkggggggggkk.',
      '.kkgggggggggkkkkggggggggggggkkkkgggggggggkk.',
      '.kkggggggggggkkggggggggggggggkkggggggggggkk.',
      '.kkggggggggggkkggggggggggggggkkggggggggggkk.',
      '.kkggggggggggggggggggggggggggggggggggggggkk.',
      '.kkggggggggggggggggggggggggggggggggggggggkk.',
      '.kkggggggggggggggggggggggggggggggggggggggkk.',
      'kkggggggggggggggggggggggggggggggggggggggggkk',
      'kkggggggggggggggggggggggggggggggggggggggggkk',
      'kkggggggggggggggggggggggggggggggggggggggggkk',
      'kkggggggggggggggggggggggggggggggggggggggggkk',
      'kkggggggggggggggggggggggggggggggggggggggggkk',
      'kkgggllllllllllllllllllllllllllllllllllgggkk',
      'kkgggllllllllllllllllllllllllllllllllllgggkk',
      'kkgkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkgkk',
      'kkgkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkgkk',
      '.kkrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrkk.',
      '.kkrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrkk.',
      '.kkrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrkk.',
      '.kkrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrkk.',
      '.kkrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrkk.',
      '.kkrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrkk.',
      '..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk..',
      '...kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk...',
      '............................................',
    ],
  },
};

const rgba = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)).concat(255);

// The back panel as build_courier.py paints it under the slice.
const CLAY = rgba('#cf6841');
const ORANGE = rgba('#e6864b');
const WEDGE = [[0, 0], [64, 0], [64, 12], [34, 17], [0, 12]];
/** Holds every pixel of the stock slice and nothing else but clay and wedge. */
export const SLICE_BOX = { x0: 8, x1: 56, y0: 12, y1: 53 };

/** Even-odd rule, the same fill the atlas was built with. */
function inside(points: number[][], x: number, y: number) {
  let odd = false;
  for (let i = 0; i < points.length; i++) {
    const [a, b] = points[i];
    const [c, d] = points[(i + 1) % points.length];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) odd = !odd;
  }
  return odd;
}

/**
 * Hot Streak's flames: for each column of one 20 px period, how far the orange tongue and its yellow core reach up
 * from the bottom of the helmet panels. Each back face shows one period and each side face three.
 */
export const HELMET_FLAMES = {
  orange: [18, 22, 28, 35, 31, 26, 32, 38, 43, 47, 43, 36, 30, 25, 30, 36, 32, 27, 22, 18],
  yellow: [9, 11, 15, 20, 16, 12, 16, 22, 27, 31, 27, 21, 15, 11, 15, 21, 17, 13, 10, 9],
};
/** The helmet's flat colors are the teal and light swatches of the atlas, used by nothing else. */
const SHELL_SWATCH = { x: 64, y: 88 };
const CROWN_SWATCH = { x: 80, y: 88 };

function paintFlames(copy: Uint8Array, style: CatalogItem) {
  const base = rgba(style.color);
  const light = base.map((c, i) => i < 3 ? Math.round(c + (255 - c) * .25) : c);
  const red = rgba('#e8331f'), orange = rgba('#ff8a14'), yellow = rgba('#ffd21f');
  for (let y = 0; y < 64; y++) for (let x = 64; x < ATLAS; x++) {
    const phase = (x - 65 + 20) % 20;
    const up = 64 - y;
    const outer = HELMET_FLAMES.orange[phase];
    copy.set(up <= HELMET_FLAMES.yellow[phase] ? yellow : up <= outer - 3 ? orange : up <= outer ? red : base,
      (ATLAS * y + x) * 4);
  }
  paintSwatches(copy, base, light);
}

function paintSwatches(copy: Uint8Array, shell: number[], crown: number[]) {
  for (const [swatch, color] of [[SHELL_SWATCH, shell], [CROWN_SWATCH, crown]] as const) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) copy.set(color, (ATLAS * (swatch.y + y) + swatch.x + x) * 4);
  }
}

/**
 * Extra Cheese: melted cheese down to `base` on every column, plus the drips of one 20 px period. Each drip is a neck
 * ending in a blob. Atlas pixels are about twice as tall as wide on the shell, so round blobs are tall here.
 */
export const HELMET_CHEESE = {
  base: 18,
  drips: [
    { x: 5, neck: 3.5, end: 40, rx: 4.5, ry: 8 },
    { x: 15, neck: 2.5, end: 27, rx: 3.2, ry: 6 },
  ],
};
function cheese(x: number, y: number) {
  const phase = (x - 65 + 20) % 20;
  return y < HELMET_CHEESE.base || HELMET_CHEESE.drips.some(drip => {
    const dx = Math.min(Math.abs(phase - drip.x), 20 - Math.abs(phase - drip.x));
    return (dx <= drip.neck && y < drip.end) || (dx / drip.rx) ** 2 + ((y - drip.end) / drip.ry) ** 2 <= 1;
  });
}

function paintCheese(copy: Uint8Array, style: CatalogItem) {
  const base = rgba(style.color);
  const melt = rgba('#fff0b0'), shade = rgba('#f2d072');
  for (let y = 0; y < 64; y++) for (let x = 64; x < ATLAS; x++) {
    // The darker rim under each drip edge keeps the shape readable from behind.
    copy.set(!cheese(x, y) ? base : cheese(x, y + 2) ? melt : shade, (ATLAS * y + x) * 4);
  }
  paintSwatches(copy, base, melt);
}

function paintHelmet(copy: Uint8Array, stock: Uint8Array, style: CatalogItem) {
  if (style.id === 'rank3') return paintFlames(copy, style);
  if (style.id === 'stamps7') return paintCheese(copy, style);
  const base = rgba(style.color);
  for (let y = 0; y < 58; y++) for (let x = 64; x < ATLAS; x++) {
    const i = (ATLAS * y + x) * 4;
    if (style.id === 'checker') {
      const dark = (Math.floor(x / 8) + Math.floor(y / 8)) % 2;
      copy.set(y >= 24 && y < 40 ? dark ? [25, 21, 33, 255] : [255, 249, 218, 255] : base, i);
    } else {
      // Keep the original lightning motif in gold.
      copy.set(stock[i] > 170 ? [255, 212, 30, 255] : base, i);
    }
  }
}

function paintPrint(copy: Uint8Array, print: Print) {
  for (let y = SLICE_BOX.y0; y < SLICE_BOX.y1; y++) for (let x = SLICE_BOX.x0; x < SLICE_BOX.x1; x++) {
    copy.set(inside(WEDGE, x + .5, y + .5) ? ORANGE : CLAY, (ATLAS * y + x) * 4);
  }
  const left = PRINT_CENTER.x - Math.floor(print.rows[0].length / 2);
  const top = PRINT_CENTER.y - Math.floor(print.rows.length / 2);
  print.rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const color = print.colors[row[dx]];
      if (color) copy.set(rgba(color), (ATLAS * (top + dy) + left + row.length - 1 - dx) * 4);
    }
  });
}

/**
 * One copy of the stock atlas carrying both the helmet and the jacket print, or `stock` itself when both are the
 * starters. A jacket item without print data keeps the slice.
 */
export function composeAtlas(stock: Uint8Array, helmet: CatalogItem, jacket: CatalogItem): Uint8Array {
  const print = isStarter(jacket) ? undefined : prints[jacket.id];
  if (isStarter(helmet) && !print) return stock;
  const copy = stock.slice();
  if (!isStarter(helmet)) paintHelmet(copy, stock, helmet);
  if (print) paintPrint(copy, print);
  return copy;
}
