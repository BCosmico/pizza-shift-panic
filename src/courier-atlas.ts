/**
 * The courier's 128 x 128 RGBA atlas (art/courier/build_courier.py), repainted for the equipped rider, outfit, jacket
 * print and headgear. Plain bytes in top-left image order: no Babylon or DOM imports.
 */
import { prints } from './jacket-prints.ts';
import { helmetSkins } from './outfit-skins.ts';
import { masked, paintOutfit, paintSkin } from './outfits.ts';
import { paintRider } from './riders.ts';
import { wear } from './wardrobe.ts';
import { hairColors, hatColors } from './wardrobe-colors.ts';
import { isStarter, type CatalogItem } from './unlocks.ts';

export { prints };

export const ATLAS = 128;

/**
 * A jacket print as seen from behind the rider: one string per row, one character per atlas pixel, `.` keeps the
 * jacket underneath. The mesh mirrors the atlas, so composing flips each row. From the chase camera the whole print
 * reads inside x 8 to 55, y 10 to 52 around PRINT_CENTER, and its middle 20 columns face the camera squarely.
 */
export interface Print { colors: Record<string, string>; rows: string[] }

/** Atlas pixel a print is centered on: the middle of the back panel, where the stock slice sits. */
export const PRINT_CENTER = { x: 31, y: 32 };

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

/** Ordered dither from 0 to 1, repeating every 4 pixels like the stock helmet's. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number) => (BAYER[(y % 4) * 4 + x % 4] + .5) / 16;

/** The color under the stock helmet's enamel shading, read from its first four columns, which the bolt never reaches. */
function enamel(stock: Uint8Array, color: number[], x: number, y: number, at = (ATLAS * y + 64 + x % 4) * 4) {
  const shade = stock[at + 1] / 0x88;
  return color.map((c, i) => i === 3 ? c : Math.min(255, Math.round(shade > 1 ? c + (255 - c) * (shade - 1) * .8 : c * shade)));
}

const FLAME = ['#7a1010', '#e8331f', '#ff6a14', '#ff9c18', '#ffd21f', '#fff3a0'].map(rgba);

function paintFlames(copy: Uint8Array, stock: Uint8Array, style: CatalogItem) {
  const base = rgba(style.color);
  for (let y = 0; y < 64; y++) for (let x = 64; x < ATLAS; x++) {
    const phase = (x - 65 + 20) % 20;
    const up = 64 - y;
    const outer = HELMET_FLAMES.orange[phase];
    const core = HELMET_FLAMES.yellow[phase];
    // Dark at the very edge, red to orange inside it, then a yellow core that turns nearly white at the rim.
    const heat = up > core ? 1 + 2 * (outer - 2 - up) / Math.max(1, outer - 2 - core) : 3.4 + 1.8 * (core - up) / core;
    copy.set(up > outer ? enamel(stock, base, x, y) : up > outer - 2 ? FLAME[0]
      : FLAME[Math.min(5, Math.max(1, Math.floor(heat + dither(x, y))))], (ATLAS * y + x) * 4);
  }
  paintSwatches(copy, base);
}

function paintSwatches(copy: Uint8Array, shell: number[], crown = shell.map((c, i) => i < 3 ? Math.round(c + (255 - c) * .25) : c)) {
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

function paintCheese(copy: Uint8Array, stock: Uint8Array, style: CatalogItem) {
  const base = rgba(style.color);
  const [shine, melt, warm, rim] = ['#fffbe0', '#fff0b0', '#ffd860', '#d08a20'].map(rgba);
  for (let y = 0; y < 64; y++) for (let x = 64; x < ATLAS; x++) {
    let color;
    if (cheese(x, y)) {
      // Glossy on the lit side, warmer lower down, with a baked edge that keeps each drip readable from behind.
      color = !cheese(x, y + 2) || !cheese(x - 1, y) ? rim
        : !cheese(x + 2, y) && cheese(x + 1, y) ? shine
          : (y - 8) / 34 > dither(x, y) ? warm : melt;
    } else {
      // The cheese throws a small shadow on the shell.
      const shell = enamel(stock, base, x, y);
      color = cheese(x, y - 3) ? shell.map((c, i) => i < 3 ? Math.round(c * .6) : c) : shell;
    }
    copy.set(color, (ATLAS * y + x) * 4);
  }
  paintSwatches(copy, base, melt);
}

/** The gold bolt on Hot Rod: the stock bolt's own light and shade, moved to stronger yellows. */
function goldBolt(green: number) {
  return rgba(green > 0xf8 ? '#fffbd0' : green > 0xd0 ? '#ffe840' : green > 0xb0 ? '#ffd020' : green > 0x80 ? '#ffa818' : '#c05a10');
}

function paintHelmet(copy: Uint8Array, stock: Uint8Array, style: CatalogItem) {
  // A helmet that matches an outfit is painted pixels, not a recolor of the stock enamel.
  if (style.unlock && 'outfit' in style.unlock) return paintSkin(copy, helmetSkins[style.id]);
  if (style.id === 'rank3') return paintFlames(copy, stock, style);
  if (style.id === 'stamps7') return paintCheese(copy, stock, style);
  const base = rgba(style.color);
  const [ink, cream] = ['#191521', '#fff9da'].map(rgba);
  for (let y = 0; y < 64; y++) for (let x = 64; x < ATLAS; x++) {
    const i = (ATLAS * y + x) * 4;
    if (style.id === 'checker') {
      const dark = (Math.floor(x / 8) + Math.floor(y / 8)) % 2;
      const band = y >= 24 && y < 40;
      // A dark line above and below the checks, and a lit top edge on each one.
      copy.set(y === 22 || y === 23 || y === 40 || y === 41 ? ink
        : band ? dark ? y % 8 === 0 ? [74, 66, 92, 255] : ink : y % 8 === 7 ? [214, 196, 160, 255] : cream
          : enamel(stock, base, x, y), i);
    } else {
      // The bolt is the only warm color on the stock panel. Its dark outline shades the shell.
      copy.set(stock[i] > stock[i + 2] ? goldBolt(stock[i + 1]) : enamel(stock, base, x, y, i), i);
    }
  }
  paintSwatches(copy, base);
}

/** Clears the stock slice off Marco's back. The other riders' jackets have already covered it. */
function clearSlice(copy: Uint8Array) {
  for (let y = SLICE_BOX.y0; y < SLICE_BOX.y1; y++) for (let x = SLICE_BOX.x0; x < SLICE_BOX.x1; x++) {
    copy.set(inside(WEDGE, x + .5, y + .5) ? ORANGE : CLAY, (ATLAS * y + x) * 4);
  }
}

function paintPrint(copy: Uint8Array, print: Print) {
  const left = PRINT_CENTER.x - Math.floor(print.rows[0].length / 2);
  const top = PRINT_CENTER.y - Math.floor(print.rows.length / 2);
  print.rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const color = print.colors[row[dx]];
      if (color) copy.set(rgba(color), (ATLAS * (top + dy) + left + row.length - 1 - dx) * 4);
    }
  });
}

/** The hair and hat colors the wardrobe's meshes point at: 8 x 8 cells in row 64, hair first, then the hat. */
function paintCells(copy: Uint8Array, colors: string[], first: number) {
  colors.forEach((hex, k) => {
    for (let y = 64; y < 72; y++) for (let x = 0; x < 8; x++) copy.set(rgba(hex), (ATLAS * y + (first + k) * 8 + x) * 4);
  });
}

/**
 * One copy of the stock atlas carrying the whole look, or `stock` itself when nothing changes it. A jacket print shows
 * only on the rider's own clothes, and a jacket item without print data keeps the rider's picture.
 */
export function composeAtlas(stock: Uint8Array, { rider = 'marco', outfit, helmet, jacket }:
  { rider?: string; outfit: CatalogItem; helmet: CatalogItem; jacket: CatalogItem }): Uint8Array {
  const worn = wear({ rider, outfit: outfit.id, helmet: helmet.id });
  const own = isStarter(outfit);
  const print = own && !isStarter(jacket) ? prints[jacket.id] : undefined;
  const pieces = Object.keys(worn.nodes).length > 0;
  const marco = worn.rider === 'marco';
  if (marco && own && !print && !pieces && worn.helmet !== 'item') return stock;
  const copy = stock.slice();
  // Outfits hold only what differs from Marco's stock, so the rider's own clothes must not be under them.
  if (!masked.includes(outfit.id)) paintRider(copy, worn.rider, 'skin');
  if (own) {
    paintRider(copy, worn.rider, 'jacket');
    if (!print) paintRider(copy, worn.rider, 'picture');
    else {
      if (marco) clearSlice(copy);
      paintPrint(copy, print);
    }
  } else paintOutfit(copy, outfit.id);
  if (worn.helmet === 'rider') paintRider(copy, worn.rider, 'helmet');
  else if (worn.helmet === 'item') paintHelmet(copy, stock, helmet);
  if (pieces) {
    paintCells(copy, hairColors[worn.rider], 0);
    const hat = worn.nodes.hat?.slice('hat.'.length);
    if (hat) paintCells(copy, hatColors[hat], 8);
    // The dino outfit's back spikes have cells of their own, so any headgear can go with them.
    if (worn.nodes.back) paintCells(copy, hatColors.dino, 6);
  }
  return copy;
}
