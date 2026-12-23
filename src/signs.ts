import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import alley from './assets/sign-alley.png';
import arrow from './assets/sign-arrow.png';
import delivery from './assets/sign-delivery.png';
import logo from './assets/sign-logo.png';

export type SignKind = 'logo' | 'alley' | 'delivery';

const sources = { logo, alley, delivery, arrow } as const;
const pixels = { logo: [63, 36], alley: [96, 32], delivery: [128, 32], arrow: [20, 20] } as const;
/** World height of one 32-pixel sign row, so every sign keeps the same pixel size.
 *  The title logo is slightly taller, about the height of its gantry beam. */
const SIGN_HEIGHT = 3;
const UNIT = SIGN_HEIGHT / 32;
/** Distance from the sign edge to the arrow's centre, in texture pixels. */
const ARROW_INSET = 12;

const cache = new WeakMap<Scene, Record<keyof typeof sources, StandardMaterial>>();

function materials(scene: Scene) {
  let found = cache.get(scene);
  if (!found) {
    found = Object.fromEntries(Object.entries(sources).map(([name, url]) => {
      const texture = new Texture(url, scene, true, true, Texture.NEAREST_SAMPLINGMODE);
      const cutout = name === 'arrow' || name === 'logo';
      texture.hasAlpha = cutout;
      const mat = new StandardMaterial(`${name} sign`, scene);
      mat.diffuseTexture = texture;
      mat.useAlphaFromDiffuseTexture = cutout;
      mat.disableLighting = true;
      mat.emissiveTexture = texture;
      mat.emissiveColor = Color3.White();
      mat.diffuseColor = Color3.Black();
      mat.specularColor = Color3.Black();
      mat.backFaceCulling = !cutout;
      return [name, mat];
    })) as Record<keyof typeof sources, StandardMaterial>;
    cache.set(scene, found);
  }
  return found;
}

/** Hangs a textured gantry sign facing the approaching rider. The delivery arrow points to `side`. */
export function mountSign(scene: Scene, parent: TransformNode, kind: SignKind,
  x: number, y: number, z: number, side = 1) {
  const mats = materials(scene);
  const [width, height] = pixels[kind];
  const plane = CreatePlane(`${kind} sign`, { width: width * UNIT, height: height * UNIT }, scene);
  plane.material = mats[kind];
  plane.parent = parent;
  plane.position.set(x, y, z);
  plane.isPickable = false;
  if (kind !== 'delivery') return;
  const arrowPlane = CreatePlane('delivery arrow', { width: pixels.arrow[0] * UNIT, height: pixels.arrow[1] * UNIT }, scene);
  arrowPlane.material = mats.arrow;
  arrowPlane.parent = parent;
  arrowPlane.isPickable = false;
  arrowPlane.scaling.x = side;
  arrowPlane.position.set(x + side * (width / 2 - ARROW_INSET) * UNIT, y, z - 0.01);
}

export const signWidth = (kind: SignKind) => pixels[kind][0] * UNIT;
