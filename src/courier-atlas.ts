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

/** Placeholder shapes until the owner picks the art (Courier Tickets T2). Final art replaces only this data. */
export const prints: Record<string, Print> = {
  flame: {
    colors: { r: '#b84635', o: '#ff6a2b', y: '#ffe5ac' },
    rows: [
      '..............rr............',
      '.............rrr............',
      '............rrrr............',
      '...........rrrrr............',
      '...........rrrrrr...........',
      '..........rrrrrrr.....rr....',
      '.........rrrrrrrrr...rrr....',
      '....rr...rrrrorrrr..rrrr....',
      '....rrr.rrrroorrrrrrrrrr....',
      '...rrrrrrrrooorrrrrrrrrrr...',
      '...rrrrrrroooorrrrrorrrrr...',
      '..rrrrorrrooooorrrooorrrrr..',
      '..rrrooorooooooorroooorrrr..',
      '.rrrrooooooooooooooooorrrrr.',
      '.rrrooooooooyoooooooooorrrr.',
      '.rrroooooooyyoooooooooorrrr.',
      'rrrroooooyyyyooooooooooorrrr',
      'rrroooooyyyyyyooooyooooorrrr',
      'rrrooooyyyyyyyyooyyyooooorrr',
      'rrrooooyyyyyyyyyyyyyooooorrr',
      'rrroooyyyyyyyyyyyyyyyoooorrr',
      '.rrooooyyyyyyyyyyyyyyooorrr.',
      '.rrroooyyyyyyyyyyyyyooorrrr.',
      '..rrroooyyyyyyyyyyyooorrrr..',
      '...rrroooyyyyyyyyyooorrrr...',
      '....rrroooooyyyyooooorrr....',
      '......rrrooooooooorrrr......',
      '.........rrrrrrrrrr.........',
    ],
  },
  bolt: {
    colors: { k: '#25303c', y: '#ffe14d' },
    rows: [
      '.........kkkkkkkkkkkkkk.',
      '.........kyyyyyyyyyyyyk.',
      '........kyyyyyyyyyyyyk..',
      '........kyyyyyyyyyyyk...',
      '.......kyyyyyyyyyyyk....',
      '.......kyyyyyyyyyyk.....',
      '......kyyyyyyyyyyk......',
      '......kyyyyyyyyyk.......',
      '.....kyyyyyyyyyk........',
      '.....kyyyyyyyykkkkkkkk..',
      '....kyyyyyyyyyyyyyyyyk..',
      '....kyyyyyyyyyyyyyyyk...',
      '...kyyyyyyyyyyyyyyyk....',
      '...kyyyyyyyyyyyyyyk.....',
      '..kkkkkkkkyyyyyyyk......',
      '.........kyyyyyyk.......',
      '.........kyyyyyk........',
      '........kyyyyyk.........',
      '........kyyyyk..........',
      '.......kyyyyk...........',
      '.......kyyyk............',
      '......kyyyk.............',
      '......kyyk..............',
      '.....kyyk...............',
      '.....kyk................',
      '....kyk.................',
      '....kk..................',
    ],
  },
  crown: {
    colors: { k: '#25303c', g: '#ffd35c', r: '#b84635' },
    rows: [
      '...............kk...............',
      '..............kggk..............',
      '..............kggk..............',
      '.kk..........kggggk..........kk.',
      'kggk.........kggggk.........kggk',
      'kggk........kggggggk........kggk',
      'kgggk.......kggggggk.......kgggk',
      'kggggk.....kggggggggk.....kggggk',
      'kgggggk....kggggggggk....kgggggk',
      'kggggggk..kggggggggggk..kggggggk',
      'kgggggggkkggggggggggggkkgggggggk',
      'kggggggggggggggggggggggggggggggk',
      'kggggggggggggggggggggggggggggggk',
      'kggggggggggggggrrggggggggggggggk',
      'kggggggrrgggggrrrrgggggrrggggggk',
      'kggggggrrggggggrrggggggrrggggggk',
      'kggggggggggggggggggggggggggggggk',
      'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
      'kggggggggggggggggggggggggggggggk',
      'kggggggggggggggggggggggggggggggk',
      'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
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

function paintHelmet(copy: Uint8Array, stock: Uint8Array, style: CatalogItem) {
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
