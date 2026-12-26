/**
 * Paints a courier outfit or helmet into the 128 x 128 RGBA atlas. The data is written by art/ps1-look/outfits.py.
 * Plain bytes in top-left image order: no Babylon or DOM imports.
 */
import { outfitSkins } from './outfit-skins.ts';

const ATLAS = 128;

/** Painted pixels of one outfit or helmet: `.` keeps the stock pixel, any other character is a key in `colors`. */
export interface Skin {
  colors: Record<string, string>;
  patches: { x: number; y: number; rows: string[] }[];
}

/** The outfits that paint their hands. The masks are heads of their own (heads.glb). The others keep the stock skin. */
export const masked: readonly string[] = ['bones', 'astro', 'ninja', 'robot'];

/** Writes a skin's painted pixels into an RGBA copy of the atlas, in place. */
export function paintSkin(copy: Uint8Array, skin: Skin) {
  for (const { x, y, rows } of skin.patches) {
    rows.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) {
        const hex = skin.colors[row[dx]];
        if (row[dx] === '.' || !hex) continue;
        const at = (ATLAS * (y + dy) + x + dx) * 4;
        for (let c = 0; c < 3; c++) copy[at + c] = parseInt(hex.slice(1 + 2 * c, 3 + 2 * c), 16);
        copy[at + 3] = 255;
      }
    });
  }
}

/** Paints an outfit's clothes, and its hands when it is masked, in place. Unknown ids change nothing. */
export function paintOutfit(copy: Uint8Array, id: string) {
  if (Object.hasOwn(outfitSkins, id)) paintSkin(copy, outfitSkins[id]);
}
