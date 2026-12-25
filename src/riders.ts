/**
 * A rider's painted layers and body shape. The paint is written by art/ps1-look/riders.py into rider-skins.ts; the
 * shape is the glb() vertex function from art/rider-concepts/outfits/riders2.py. Plain data and functions: no Babylon
 * or DOM imports.
 */
import { paintSkin } from './outfits.ts';
import { riderSkins } from './rider-skins.ts';

export type Shape = 'regular' | 'slim' | 'wide' | 'broad';
export type RiderLayer = 'skin' | 'jacket' | 'picture' | 'helmet';

/** Body shapes from the trial riders: slim for the women, wide for Big Sal and broad for Viggo. */
export const riderShapes: Record<string, Shape> = {
  roxy: 'slim', luna: 'slim', pepper: 'slim', bianca: 'slim', rosa: 'slim', coco: 'slim',
  sal: 'wide', viggo: 'broad',
  marco: 'regular', otis: 'regular', kenji: 'regular', dex: 'regular',
};

/**
 * Writes one layer of a rider into an RGBA copy of the atlas, in place. The layers stack in this order: jacket, then
 * picture, which replaces the jacket's back, then skin and helmet. Marco, unknown ids and missing layers change nothing.
 */
export function paintRider(copy: Uint8Array, id: string, layer: RiderLayer) {
  if (!Object.hasOwn(riderSkins, id)) return;
  const skin = riderSkins[id][layer];
  if (skin) paintSkin(copy, skin);
}

/**
 * Returns a new array of body vertices (x, y, z triples) reshaped for `shape`. Only y below .29 changes, so the head
 * keeps its size. 'regular' returns an equal copy. Symmetric in x: the scale depends on y and z alone.
 */
export function shapeBody(positions: ArrayLike<number>, shape: Shape): Float32Array {
  const out = Float32Array.from(positions);
  if (shape === 'regular') return out;
  for (let i = 0; i < out.length; i += 3) {
    const y = out[i + 1];
    if (shape === 'slim') {
      if (y >= .29) continue;
      // The mockup's slim cut: narrower below the chest, and a little shallower front to back on the legs.
      out[i] *= -.3 < y && y < -.2 ? .8 : y < .25 ? .9 : .92;
      out[i + 2] *= y < 0 ? .92 : 1;
    } else {
      const wide = shape === 'wide' ? 1.16 : 1.08;
      out[i] *= y < .2 ? wide : y < .29 ? 1 + (wide - 1) * .6 : 1;
      out[i + 2] *= y < .1 ? wide + .12 : 1;
    }
  }
  return out;
}
