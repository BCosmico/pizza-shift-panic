/**
 * Recolors the orange turbo flame for the player's scooter, from the stock cells. Plain bytes in top-left image
 * order: no Babylon or DOM imports. The ramps come from art/rider-concepts/outfits/scoots.py.
 */

/** The flame strip: six 32 x 32 cells side by side (atlas cells 56-61, the player's copy of 0-5). */
export const FLAME_CELLS = { width: 192, height: 32 };

/** Dark to light color ramps. `rainbow` is computed per pixel, and its hues skip the Super Turbo blue. */
export const flames: Record<string, string[] | 'rainbow'> = {
  lime: ['#0c3a10', '#1c8a1e', '#54e028', '#c0ff50', '#fbffd8'],
  pink: ['#5a0a48', '#c81e88', '#ff5ab8', '#ffa8dc', '#fff0fa'],
  grape: ['#2a0a5a', '#6a1ec0', '#a850ff', '#dca0ff', '#fbf0ff'],
  gold: ['#6a3a08', '#c8860e', '#ffc81e', '#ffee70', '#ffffe8'],
  red: ['#4a0410', '#b00c20', '#ff2a3a', '#ff8a80', '#ffe8e0'],
  ghost: ['#6a7088', '#a8b0c4', '#dce4ee', '#f6faff', '#ffffff'],
  melon: ['#0c5a24', '#28b048', '#ff4a6a', '#ff9aa8', '#fff0f0'],
  sunset: ['#3a1470', '#a82a90', '#ff5a4a', '#ffb03a', '#fff0a0'],
  shadow: ['#0c0814', '#281a40', '#4a2a78', '#e03aff', '#ffd0ff'],
  mint: ['#0a4a40', '#169a80', '#3ae8b8', '#a8ffe0', '#f4fffb'],
  rainbow: 'rainbow',
};

type RGB = [number, number, number];

const hex = (h: string): RGB => [1, 3, 5].map(at => parseInt(h.slice(at, at + 2), 16)) as RGB;

/** Brightness of a pixel, 0 to 1. */
function lum([r, g, b]: RGB): number {
  return Math.min(1, Math.max(0, (g * 0.75 + b * 0.25 + r * 0.12 - 10) / 245));
}

/** The ramp color at t, 0 to 1: linear between the two neighbouring stops. */
function ramp(colors: RGB[], t: number): RGB {
  const s = t * (colors.length - 1);
  const i = Math.min(Math.floor(s), colors.length - 2);
  const f = s - i;
  return colors[i].map((a, k) => Math.round(a + (colors[i + 1][k] - a) * f)) as RGB;
}

/**
 * Rainbow hue in degrees for a pixel's height and cell. The sweep covers red to green (0-170), then jumps to
 * violet and back to red (265-360). Hues 170-265 are never used, because that is the Super Turbo blue.
 */
function rainbowHue(x: number, y: number): number {
  const h = (y / 32 * 0.95 + Math.floor(x / 32) * 0.16) % 1;
  const d = h * 265;
  return d < 170 ? d : d + 95;
}

function hsvToRgb(hue: number, s: number, v: number): RGB {
  const c = v * s, x = c * (1 - Math.abs((hue / 60) % 2 - 1)), m = v - c;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x]
    : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m].map(v => Math.round(v * 255)) as RGB;
}

/**
 * The stock flame recolored for `id`. Returns `stock` itself for 'orange' or an unknown id. Otherwise returns a copy
 * with the same alpha, and fully transparent pixels copied as they are. `stock` is never modified.
 */
export function flameCells(stock: Uint8Array, id: string): Uint8Array {
  if (id === 'orange' || !Object.hasOwn(flames, id)) return stock;
  const spec = flames[id];
  const colors = Array.isArray(spec) ? spec.map(hex) : null;
  const out = stock.slice();
  for (let i = 0; i < stock.length / 4; i++) {
    const p = i * 4;
    if (!stock[p + 3]) continue;
    const pixel: RGB = [stock[p], stock[p + 1], stock[p + 2]];
    const t = lum(pixel);
    const [r, g, b] = colors
      ? ramp(colors, t)
      : hsvToRgb(rainbowHue(i % FLAME_CELLS.width, Math.floor(i / FLAME_CELLS.width)), 1 - 0.55 * t * t, 0.75 + 0.25 * t);
    out[p] = r;
    out[p + 1] = g;
    out[p + 2] = b;
  }
  return out;
}
