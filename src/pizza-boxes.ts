/**
 * Pizza box models for the scooter's pack: one mesh per design, with its pictures on a 64 x 80 texture. Plain numbers
 * only: no Babylon or DOM imports.
 */
import { boxArt } from './box-art.ts';

/** Texture layout: the top at rows 0 to 47, one side at rows 48 to 71, and 8 x 8 swatches for the extras below. */
export const BOX_TEXTURE = { width: 64, height: 80 };

export interface BoxModel { pixels: Uint8Array; positions: number[]; normals: number[]; uvs: number[]; indices: number[] }

/** Main box in the pack's space: x right, y up from the rack, z forward (the rider side is +z). */
const X = 0.34, Z = 0.245, Y0 = 0, Y1 = 0.225;

/** Extra shapes on top of a box, scaled from the mockup onto the new top. Each entry: bounds and the swatch color. */
const BOWS: Record<string, [number, number, number, number, number, number, string][]> = {
  gift: [
    [-0.16, -0.028, Y1, 0.324, -0.058, 0.058, '#ffd23a'],
    [0.028, 0.16, Y1, 0.324, -0.058, 0.058, '#ffd23a'],
    [-0.038, 0.038, Y1, 0.288, -0.038, 0.038, '#e89a18'],
  ],
  // The chest's lid sits on the top, and the boombox's handle is two posts and a bar.
  chest: [[-0.293, 0.293, Y1, 0.288, -0.183, 0.183, '#9a5a2c']],
  boombox: [
    [-0.283, -0.246, Y1, 0.351, -0.019, 0.019, '#c0c8d8'],
    [0.246, 0.283, Y1, 0.351, -0.019, 0.019, '#c0c8d8'],
    [-0.283, 0.283, 0.351, 0.387, -0.019, 0.019, '#c0c8d8'],
  ],
};

type V3 = [number, number, number];
type UV = [number, number];

/** Pixel corner in texture units, so pictures sample whole pixels. */
const at = (x: number, y: number): UV => [x / BOX_TEXTURE.width, y / BOX_TEXTURE.height];

/** One flat quad with its corners in order around the face, seen from outside. */
function quad(m: BoxModel, c: V3[], n: V3, t: UV[]) {
  const base = m.positions.length / 3;
  for (let k = 0; k < 4; k++) {
    m.positions.push(...c[k]);
    m.normals.push(...n);
    m.uvs.push(...t[k]);
  }
  // Babylon's box winds so that (b - a) x (c - a) points into the box, against the outward normal.
  const e1 = c[1].map((v, i) => v - c[0][i]), e2 = c[2].map((v, i) => v - c[0][i]);
  const dot = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  const order = dot < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  for (const k of order) m.indices.push(base + k);
}

/** A cuboid whose faces all sample one texel (the extras' swatches). */
function solid(m: BoxModel, [x0, x1, y0, y1, z0, z1]: number[], t: UV) {
  const f = [t, t, t, t];
  quad(m, [[x1, y1, z1], [x0, y1, z1], [x0, y0, z1], [x1, y0, z1]], [0, 0, 1], f);
  quad(m, [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], [0, 0, -1], f);
  quad(m, [[x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [x1, y0, z0]], [1, 0, 0], f);
  quad(m, [[x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [x0, y0, z1]], [-1, 0, 0], f);
  quad(m, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], f);
  quad(m, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], f);
}

function paint(pixels: Uint8Array, x: number, y: number, hex: string) {
  const i = (y * BOX_TEXTURE.width + x) * 4;
  pixels.set([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)], i);
}

/** The box model for a design id, or undefined for designs without a picture (kraft, pizzeria, midnight). */
export function boxModel(id: string): BoxModel | undefined {
  if (!Object.hasOwn(boxArt, id)) return undefined;
  const { colors, top, side } = boxArt[id];
  const pixels = new Uint8Array(BOX_TEXTURE.width * BOX_TEXTURE.height * 4);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  const picture = (rows: string[], y0: number) => rows.forEach((row, y) => [...row].forEach((key, x) => paint(pixels, x, y0 + y, colors[key])));
  picture(top, 0);
  picture(side, 48);

  const m: BoxModel = { pixels, positions: [], normals: [], uvs: [], indices: [] };
  // The top keeps the mockup's orientation: image left at -x, image top at +z.
  quad(m, [[-X, Y1, Z], [X, Y1, Z], [X, Y1, -Z], [-X, Y1, -Z]], [0, 1, 0], [at(0, 0), at(64, 0), at(64, 48), at(0, 48)]);
  const side4 = [at(0, 48), at(64, 48), at(64, 72), at(0, 72)];
  quad(m, [[X, Y1, Z], [-X, Y1, Z], [-X, Y0, Z], [X, Y0, Z]], [0, 0, 1], side4);
  quad(m, [[-X, Y1, -Z], [X, Y1, -Z], [X, Y0, -Z], [-X, Y0, -Z]], [0, 0, -1], side4);
  quad(m, [[X, Y1, -Z], [X, Y1, Z], [X, Y0, Z], [X, Y0, -Z]], [1, 0, 0], side4);
  quad(m, [[-X, Y1, Z], [-X, Y1, -Z], [-X, Y0, -Z], [-X, Y0, Z]], [-1, 0, 0], side4);
  // No bottom picture is visible; it takes the side's bottom-row color, since the box tumbles when thrown.
  const bottom = at(32.5, 71.5);
  quad(m, [[-X, Y0, Z], [X, Y0, Z], [X, Y0, -Z], [-X, Y0, -Z]], [0, -1, 0], [bottom, bottom, bottom, bottom]);

  (BOWS[id] ?? []).forEach(([x0, x1, y0, y1, z0, z1, hex], i) => {
    paintSwatch(pixels, i * 8, hex);
    solid(m, [x0, x1, y0, y1, z0, z1], at(i * 8 + 4.5, 76.5));
  });
  return m;
}

/** Fills one 8 x 8 extra swatch below the picture rows. */
function paintSwatch(pixels: Uint8Array, x0: number, hex: string) {
  for (let y = 72; y < 80; y++) for (let x = x0; x < x0 + 8; x++) paint(pixels, x, y, hex);
}
