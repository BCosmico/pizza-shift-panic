// Slice Trail presentation (greybox): the SLICE RAMP, its sign, the five slices with their burst, glow and road shadow,
// and the collect and full-set effects. Everything is derived from the course and the run; nothing here changes play.
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import sliceUrl from './assets/slice.png';
import { FX, type Sprites } from './effects.ts';
import type { Run } from './game.ts';
import type { Course } from './stage.ts';

/** Height of a resting slice's centre above the road: a rider on the ground passes through it. */
const HOVER = 0.95;
const BURST_TIME = 0.65;
const BURST_STAGGER = 0.06;
const BURST_ARC = 2.4;
/** A missed slice stays, dimmed, until the rider is this far past it. */
const MISSED_KEPT = 12;
const CATCH_TIME = 0.45;
const SET_TIME = 1.5;
const SIGN_HEIGHT = 6;

/** The outline of the pizza in slice.png, in its 64 x 64 pixels, so the red backdrop is cut away. */
const OUTLINE = [[4, 8], [60, 8], [61, 10], [61, 15], [60, 17], [56, 18], [32, 59], [8, 18], [4, 17], [3, 15], [3, 10]];
const UNIT = 1.5 / 58;

const GLYPHS: Record<string, readonly string[]> = {
  S: ['01111', '10000', '01110', '00001', '11110'],
  L: ['10000', '10000', '10000', '10000', '11111'],
  I: ['111', '010', '010', '010', '111'],
  C: ['01111', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '11110', '10000', '11111'],
  R: ['11110', '10001', '11110', '10010', '10001'],
  A: ['01110', '10001', '11111', '10001', '10001'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  P: ['11110', '10001', '11110', '10000', '10000'],
  ' ': ['00', '00', '00', '00', '00'],
};

type Rgb = readonly [number, number, number];
const VIOLET: Rgb = [70, 32, 128];
const LILAC: Rgb = [199, 125, 255];
const CREAM: Rgb = [255, 241, 210];
const GOLD: Rgb = [255, 200, 70];
const PEPPERONI: Rgb = [214, 62, 62];

/** Pixel art from a colour-per-pixel function; y = 0 is the top row. */
function pixels(scene: Scene, width: number, height: number, paint: (x: number, y: number) => Rgb | undefined) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = paint(x, y);
      if (color) data.set([...color, 255], ((height - 1 - y) * width + x) * 4);
    }
  }
  const texture = RawTexture.CreateRGBATexture(data, width, height, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  texture.hasAlpha = true;
  return texture;
}

/** Violet deck with cream rails and three slices pointing up the ramp: unlike any arrow panel. */
function deckTexture(scene: Scene) {
  return pixels(scene, 32, 64, (x, y) => {
    if (x < 2 || x > 29) return CREAM;
    if (x < 4 || x > 27) return LILAC;
    for (let i = 0; i < 3; i++) {
      // Tip at the top (up the ramp), crust at the bottom.
      const row = y - (5 + i * 20);
      const dx = Math.abs(x - 15.5);
      if (row < 0 || row > 15 || dx > 1 + row * 0.6) continue;
      if (row > 12) return CREAM;
      if ((row >= 6 && row <= 7 && dx < 1.5) || (row >= 10 && row <= 11 && dx > 3 && dx < 5)) return PEPPERONI;
      return GOLD;
    }
    return VIOLET;
  });
}

function signTexture(scene: Scene) {
  const label = 'SLICE RAMP';
  const columns: { x: number; rows: readonly string[] }[] = [];
  let cursor = 3;
  for (const letter of label) {
    columns.push({ x: cursor, rows: GLYPHS[letter] });
    cursor += GLYPHS[letter][0].length + 1;
  }
  const width = cursor + 2;
  const texture = pixels(scene, width, 20, (x, y) => {
    if (y < 11) {
      if (y === 0 || y === 10 || x === 0 || x === width - 1) return LILAC;
      const glyph = columns.find(column => x >= column.x && x < column.x + column.rows[0].length);
      return glyph && glyph.rows[y - 3]?.[x - glyph.x] === '1' ? CREAM : VIOLET;
    }
    // A downward arrow under the plate, pointing at the ramp.
    const row = y - 12;
    return row >= 0 && Math.abs(x + 0.5 - width / 2) < 8 - row ? GOLD : undefined;
  });
  return { texture, width, height: 20 };
}

function mesh(scene: Scene, name: string, positions: number[], indices: number[], material: StandardMaterial,
  parent: TransformNode, uvs?: number[]) {
  const result = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  if (uvs) data.uvs = uvs;
  data.applyToMesh(result);
  result.material = material;
  result.parent = parent;
  result.isPickable = false;
  return result;
}

/** A upright quad facing the chase camera, centred on its origin. */
function quad(scene: Scene, name: string, width: number, height: number, material: StandardMaterial, parent: TransformNode) {
  const w = width / 2, h = height / 2;
  return mesh(scene, name, [-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0], [0, 1, 2, 0, 2, 3], material, parent,
    [0, 0, 1, 0, 1, 1, 0, 1]);
}

/** Materials and textures are made once; meshes belong to a course's stretch and are disposed with it. */
export function createSliceTrails(scene: Scene) {
  function unlit(name: string, color: Color3, texture?: Texture) {
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true;
    material.diffuseColor = texture ? Color3.White() : Color3.Black();
    material.specularColor = Color3.Black();
    material.emissiveColor = color;
    if (texture) material.diffuseTexture = texture;
    material.backFaceCulling = false;
    return material;
  }
  const art = new Texture(sliceUrl, scene, false, true, Texture.NEAREST_SAMPLINGMODE);
  const face = unlit('slice face', Color3.White(), art);
  const dimFace = unlit('slice face missed', new Color3(0.38, 0.34, 0.45), art);
  const crust = unlit('slice crust', Color3.FromHexString('#b8601f'));
  const shade = unlit('slice shadow', Color3.Black());
  shade.alpha = 0.42;
  const deck = unlit('slice ramp deck', Color3.White(), deckTexture(scene));
  const lip = unlit('slice ramp lip', Color3.FromHexString('#3c1d70'));
  const rail = unlit('slice ramp rail', Color3.FromHexString('#c77dff'));
  const sign = signTexture(scene);
  const signFace = unlit('slice sign', Color3.White(), sign.texture);
  signFace.useAlphaFromDiffuseTexture = true;

  return function mount(root: TransformNode, course: Course, sprites: Sprites) {
    const trail = course.sliceTrail;
    if (!trail) return undefined;
    const { center, elevation } = course;
    const { ramp } = trail;
    const start = ramp.lip - ramp.length;
    const surface = (s: number) => elevation(s) + 0.045 + (s - start) / ramp.length * ramp.rise;

    function ribbon(name: string, from: number, to: number, left: number, right: number,
      height: (s: number) => number, material: StandardMaterial) {
      const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
      const segments = Math.ceil((to - from) / 2);
      for (let i = 0; i <= segments; i++) {
        const s = from + (to - from) * i / segments;
        positions.push(center(s) + left, height(s), s, center(s) + right, height(s), s);
        uvs.push(0, i / segments, 1, i / segments);
        if (i < segments) {
          const v = i * 2;
          indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
      return mesh(scene, name, positions, indices, material, root, uvs);
    }

    const left = ramp.offset - ramp.halfWidth, right = ramp.offset + ramp.halfWidth;
    ribbon('slice ramp deck', start, ramp.lip, left, right, surface, deck);
    for (const edge of [left + 0.09, right - 0.09]) {
      ribbon('slice ramp guide', start - 12, start, edge - 0.14, edge + 0.14, s => elevation(s) + 0.063, rail);
      ribbon('slice ramp edge', start, ramp.lip, edge - 0.14, edge + 0.14, s => surface(s) + 0.035, rail);
    }
    const x = center(ramp.lip) + ramp.offset, y = elevation(ramp.lip);
    mesh(scene, 'slice ramp lip', [x - ramp.halfWidth, y, ramp.lip, x + ramp.halfWidth, y, ramp.lip,
      x + ramp.halfWidth, y + ramp.rise + 0.045, ramp.lip, x - ramp.halfWidth, y + ramp.rise + 0.045, ramp.lip],
    [0, 1, 2, 0, 2, 3], lip, root);

    const signWidth = 6.2;
    const banner = quad(scene, 'slice ramp sign', signWidth, signWidth * sign.height / sign.width, signFace, root);
    banner.position.set(x, y + SIGN_HEIGHT, ramp.lip);

    // One slice: the cut-out face front and back, joined by a crust-coloured edge, so it stays solid while spinning.
    const points = OUTLINE.map(([px, py]) => [(px - 32) * UNIT, (33 - py) * UNIT, px / 64, 1 - py / 64]);
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    const sides: number[] = [], sideIndices: number[] = [];
    for (const z of [-0.08, 0.08]) {
      const base = positions.length / 3;
      positions.push(0, (33 - 24) * UNIT, z);
      uvs.push(0.5, 1 - 24 / 64);
      for (const [px, py, u, v] of points) {
        positions.push(px, py, z);
        uvs.push(u, v);
      }
      points.forEach((_, i) => indices.push(base, base + 1 + i, base + 1 + (i + 1) % points.length));
    }
    points.forEach(([px, py], i) => {
      const [qx, qy] = points[(i + 1) % points.length];
      const v = sides.length / 3;
      sides.push(px, py, -0.08, qx, qy, -0.08, qx, qy, 0.08, px, py, 0.08);
      sideIndices.push(v, v + 1, v + 2, v, v + 2, v + 3);
    });
    const disc: number[] = [0, 0, 0], discIndices: number[] = [];
    for (let i = 0; i < 12; i++) {
      disc.push(Math.cos(i * Math.PI / 6) * 0.62, 0, Math.sin(i * Math.PI / 6) * 0.62);
      discIndices.push(0, 1 + i, 1 + (i + 1) % 12);
    }

    const slices = trail.slices.map((slice, index) => {
      const node = new TransformNode('pizza slice', scene);
      node.parent = root;
      const front = mesh(scene, 'pizza slice face', positions, indices, face, node, uvs);
      mesh(scene, 'pizza slice edge', sides, sideIndices, crust, node);
      const shadow = mesh(scene, 'pizza slice shadow', disc, discIndices, shade, root);
      node.setEnabled(false);
      shadow.setEnabled(false);
      return { ...slice, index, node, front, shadow };
    });
    const from = { x, y: y + ramp.rise + 0.5, z: ramp.lip };

    return {
      update(run: Run, distance: number, reduced: boolean, rider: Vector3) {
        const mine = run.course.section === course.section;
        const launch = mine ? run.sliceLaunch : undefined;
        // The banner stands down before the camera reaches it.
        banner.setEnabled(mine && distance < ramp.lip - 5 && ramp.lip - distance < 150);
        const at = root.position;
        for (const slice of slices) {
          const { index, node, shadow } = slice;
          const collected = mine && run.slicesCollected.has(index);
          if (!launch || collected || distance > slice.distance + MISSED_KEPT) {
            node.setEnabled(false);
            shadow.setEnabled(false);
            continue;
          }
          // Time drives the burst; the rider's flight is a backstop, so every slice is down before they land.
          const flown = Math.max((run.totalTime - launch.time - index * BURST_STAGGER) / BURST_TIME,
            (run.distance - ramp.lip) / (ramp.landing! - ramp.lip));
          const t = reduced ? 1 : Math.min(1, Math.max(0, flown));
          const move = 1 - (1 - t) ** 2;
          const tx = center(slice.distance) + slice.offset, ty = elevation(slice.distance) + HOVER;
          const px = from.x + (tx - from.x) * move;
          const pz = from.z + (slice.distance - from.z) * move;
          const py = from.y + (ty - from.y) * move + Math.sin(move * Math.PI) * BURST_ARC;
          const missed = run.distance > slice.distance;
          node.setEnabled(true);
          node.position.set(px, py, pz);
          node.rotation.y = reduced || missed ? 0 : run.totalTime * 3.2 + index * 1.1;
          slice.front.material = missed ? dimFace : face;
          shadow.setEnabled(true);
          shadow.position.set(px, elevation(pz) + 0.07, pz);
          if (!missed) {
            sprites.add(FX.glow + (reduced ? 0 : Math.floor(run.totalTime * 8 + index) % 4),
              at.x + px, at.y + py, at.z + pz + 0.3, 2.7, 0.95);
            sprites.add(FX.glint, at.x + px + 0.55, at.y + py + 0.55, at.z + pz - 0.2, 0.55,
              reduced ? 0.9 : 0.5 + 0.5 * Math.sin(run.totalTime * 7 + index * 2));
          }
        }

        const taken = mine ? run.sliceCatch : undefined;
        if (!taken) return;
        const age = run.totalTime - taken.time;
        const full = run.slicesCollected.size === trail.slices.length;
        if (age < 0 || age > (full ? SET_TIME : CATCH_TIME)) return;
        // The effects ride along with the scooter, which leaves a road-fixed burst behind in a few frames.
        const t = age / (full ? SET_TIME : CATCH_TIME);
        const fade = Math.min(1, (1 - t) * 2);
        if (age < CATCH_TIME) {
          const u = reduced ? 0.4 : age / CATCH_TIME;
          for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI / 4;
            sprites.add(FX.glint, rider.x + Math.cos(angle) * (0.6 + u * 1.7), rider.y + 1 + Math.sin(angle) * (0.5 + u * 1.2),
              rider.z, 0.75 - u * 0.35, reduced ? 0.9 : 1 - u * u);
          }
          if (!full) sprites.add(FX.slice, rider.x, rider.y + 2.3 + (reduced ? 0 : u * 0.9), rider.z, 0.9, reduced ? 1 : 1 - u * u);
        }
        if (!full) return;
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const spread = reduced ? 2.1 : 0.8 + (1 - (1 - t) ** 2) * (2.2 + i % 2);
          sprites.add(i % 2 ? FX.slice : FX.star, rider.x + Math.cos(angle) * spread,
            rider.y + 1.6 + Math.sin(angle) * spread * 0.7 - (reduced ? 0 : t * t * 1.5), rider.z + 0.4,
            i % 2 ? 0.95 : 0.75, reduced ? 1 : fade, reduced ? 0 : age * (i % 4 === 1 ? 7 : -7));
        }
      },
      /** What is drawn, in course coordinates, for browser tests. */
      inspect: () => ({
        sign: banner.isEnabled(false),
        slices: slices.map(({ node, front }) => ({ shown: node.isEnabled(false), x: node.position.x, y: node.position.y,
          z: node.position.z, yaw: node.rotation.y, dim: front.material === dimFace })),
      }),
    };
  };
}
