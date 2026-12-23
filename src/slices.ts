// Slice Trail presentation: the SLICE RAMP and its sign, the five slices with their ribbon burst, glow and road
// shadow, and the collect and full-set effects. Everything is derived from the course and the run; nothing here
// changes play. The textures are cut from the chosen concepts by art/slice-trail/build_assets.py.
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import deckUrl from './assets/slice-trail-deck.png';
import pizzaUrl from './assets/slice-trail-pizza.png';
import sliceUrl from './assets/slice-trail-slice.png';
import starUrl from './assets/slice-trail-star.png';
import sunburstUrl from './assets/slice-trail-sunburst.png';
import { FX, type Sprites } from './effects.ts';
import type { Run } from './game.ts';
import type { Course } from './stage.ts';

/** Height of a resting slice's centre above the road: a rider on the ground passes through it. */
const HOVER = 0.95;
const SIZE = 1.5;
/** The burst: out of the ramp into a fan ahead of the rider, then away to the resting places. */
const FAN_TIME = 0.4;
const BURST_TIME = 0.8;
const BURST_STAGGER = 0.05;
/** Where each slice hangs in the fan: sideways from the ramp line, height and distance ahead of the rider. */
const FAN = [[-4.4, 2.3, 13], [-2.3, 4, 15], [0, 4.8, 17], [2.3, 4, 15], [4.4, 2.3, 13]] as const;
const RIBBON_FADE = 0.9;
const RIBBON_END = 1.35;
const RIBBON_STEPS = 18;
/** A missed slice stays, dimmed, until the rider is this far past it. */
const MISSED_KEPT = 12;
const CATCH_TIME = 0.5;
const SET_TIME = 1.6;
const STARS = 14;
const SIGN_HEIGHT = 6;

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
const RED: Rgb = [200, 24, 24];
const CREAM: Rgb = [255, 244, 214];
const GOLD: Rgb = [255, 200, 70];
const DEEP_GOLD: Rgb = [214, 132, 20];
const PALE_GOLD: Rgb = [255, 248, 190];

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

/** The deck's red and cream checks, two by two, repeated along rails and the lip. */
const checks = (scene: Scene) => pixels(scene, 2, 2, (x, y) => (x + y) % 2 ? CREAM : RED);

function signTexture(scene: Scene) {
  const label = 'SLICE RAMP';
  const columns: { x: number; rows: readonly string[] }[] = [];
  let cursor = 4;
  for (const letter of label) {
    columns.push({ x: cursor, rows: GLYPHS[letter] });
    cursor += GLYPHS[letter][0].length + 1;
  }
  const width = cursor + 3;
  const texture = pixels(scene, width, 22, (x, y) => {
    if (y < 13) {
      if (y < 2 || y > 10 || x < 2 || x > width - 3) return (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? CREAM : RED;
      const glyph = columns.find(column => x >= column.x && x < column.x + column.rows[0].length);
      return glyph && glyph.rows[y - 4]?.[x - glyph.x] === '1' ? RED : CREAM;
    }
    // A downward arrow under the plate, pointing at the ramp.
    const row = y - 14;
    return row >= 0 && Math.abs(x + 0.5 - width / 2) < 8 - row ? GOLD : undefined;
  });
  return { texture, width, height: 22 };
}

function mesh(scene: Scene, name: string, positions: number[], indices: number[], material: StandardMaterial,
  parent: TransformNode, uvs?: number[], updatable = false) {
  const result = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  if (uvs) data.uvs = uvs;
  data.applyToMesh(result, updatable);
  result.material = material;
  result.parent = parent;
  result.isPickable = false;
  return result;
}

/** Upright squares facing the chase camera, one at each depth, in one mesh. */
function cards(scene: Scene, name: string, width: number, height: number, depths: readonly number[],
  material: StandardMaterial, parent: TransformNode) {
  const w = width / 2, h = height / 2;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (const z of depths) {
    const v = positions.length / 3;
    positions.push(-w, -h, z, w, -h, z, w, h, z, -w, h, z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  return mesh(scene, name, positions, indices, material, parent, uvs);
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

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
  const image = (url: string, cutOut = true) => {
    const texture = new Texture(url, scene, false, true, Texture.NEAREST_SAMPLINGMODE);
    texture.hasAlpha = cutOut;
    return texture;
  };
  // A cut-out that fades: once a mesh or material is see-through, Babylon stops alpha testing unless told to, and the
  // cleared pixels would draw as a black square.
  const fading = (material: StandardMaterial) => {
    material.useAlphaFromDiffuseTexture = true;
    material.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    return material;
  };
  const art = image(sliceUrl);
  const face = unlit('slice face', Color3.White(), art);
  const dimFace = unlit('slice face missed', new Color3(0.38, 0.34, 0.45), art);
  // The layers between the two faces: the same cut-out in shadowed crust, which gives the slice its thickness.
  const crust = unlit('slice crust', new Color3(0.78, 0.45, 0.22), art);
  const shade = fading(unlit('slice shadow', Color3.Black(), art));
  shade.diffuseColor = Color3.Black();
  shade.alpha = 0.42;
  const deck = unlit('slice ramp deck', Color3.White(), image(deckUrl, false));
  const check = checks(scene);
  const rail = unlit('slice ramp rail', Color3.White(), check);
  const sign = signTexture(scene);
  const signFace = unlit('slice sign', Color3.White(), sign.texture);
  const star = fading(unlit('slice star', Color3.White(), image(starUrl)));
  const pizza = fading(unlit('slice whole pizza', Color3.White(), image(pizzaUrl)));
  const sunburst = fading(unlit('slice sunburst', Color3.White(), image(sunburstUrl)));
  // A golden ribbon: pale core, deep edges.
  const ribbonPaint = unlit('slice ribbon', Color3.White(), pixels(scene, 6, 1,
    x => x === 0 || x === 5 ? DEEP_GOLD : x === 1 || x === 4 ? GOLD : PALE_GOLD));

  return function mount(root: TransformNode, course: Course, sprites: Sprites) {
    const trail = course.sliceTrail;
    if (!trail) return undefined;
    const { center, elevation } = course;
    const { ramp } = trail;
    const start = ramp.lip - ramp.length;
    const surface = (s: number) => elevation(s) + 0.045 + (s - start) / ramp.length * ramp.rise;

    function ribbon(name: string, from: number, to: number, left: number, right: number,
      height: (s: number) => number, material: StandardMaterial, repeat = to - from, across = 1) {
      const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
      const segments = Math.ceil((to - from) / 2);
      for (let i = 0; i <= segments; i++) {
        const s = from + (to - from) * i / segments;
        positions.push(center(s) + left, height(s), s, center(s) + right, height(s), s);
        uvs.push(0, (s - from) / repeat, across, (s - from) / repeat);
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
      ribbon('slice ramp guide', start - 12, start, edge - 0.14, edge + 0.14, s => elevation(s) + 0.063, rail, 1.4, 0.5);
      ribbon('slice ramp edge', start, ramp.lip, edge - 0.16, edge + 0.16, s => surface(s) + 0.035, rail, 1.4, 0.5);
    }
    const x = center(ramp.lip) + ramp.offset, y = elevation(ramp.lip);
    const top = y + ramp.rise + 0.045;
    mesh(scene, 'slice ramp lip', [x - ramp.halfWidth, y, ramp.lip, x + ramp.halfWidth, y, ramp.lip,
      x + ramp.halfWidth, top, ramp.lip, x - ramp.halfWidth, top, ramp.lip],
    [0, 1, 2, 0, 2, 3], rail, root, [0, 0, ramp.halfWidth * 1.6, 0, ramp.halfWidth * 1.6, ramp.rise * 0.8, 0, ramp.rise * 0.8]);

    const signWidth = 6.4;
    const banner = cards(scene, 'slice ramp sign', signWidth, signWidth * sign.height / sign.width, [0], signFace, root);
    banner.position.set(x, y + SIGN_HEIGHT, ramp.lip);

    const slices = trail.slices.map((slice, index) => {
      const node = new TransformNode('pizza slice', scene);
      node.parent = root;
      const front = cards(scene, 'pizza slice face', SIZE, SIZE, [-0.12, 0.12], face, node);
      const edge = cards(scene, 'pizza slice edge', SIZE, SIZE, [-0.06, 0, 0.06], crust, node);
      const shadow = cards(scene, 'pizza slice shadow', SIZE * 0.8, SIZE * 0.8, [0], shade, root);
      shadow.rotation.x = Math.PI / 2;
      const positions = Array<number>((RIBBON_STEPS + 1) * 6).fill(0);
      const uvs: number[] = [], indices: number[] = [];
      for (let i = 0; i <= RIBBON_STEPS; i++) {
        uvs.push(0, 0, 1, 0);
        const v = i * 2;
        if (i < RIBBON_STEPS) indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
      const trailing = mesh(scene, 'slice ribbon', positions, indices, ribbonPaint, root, uvs, true);
      trailing.alwaysSelectAsActiveMesh = true;
      // Slices and ribbons stay bright in the distance haze, so the burst reads far down the road.
      for (const part of [front, edge, trailing]) part.applyFog = false;
      node.setEnabled(false);
      shadow.setEnabled(false);
      trailing.setEnabled(false);
      return { ...slice, index, node, front, shadow, trailing, positions };
    });
    const launchPoint = new Vector3(x, top + 0.45, ramp.lip);

    /** A golden curve from just ahead of the scooter to the slice, bulging up and out on the way. */
    function drawRibbon(slice: typeof slices[number], source: Vector3, head: Vector3) {
      const { positions, trailing } = slice;
      // The far end stops at the camera's reach.
      const reach = Math.min(1, 140 / Math.max(1, head.z - source.z));
      const midX = source.x + (head.x - source.x) * 0.85, midY = Math.max(source.y, head.y) + 1.6;
      const midZ = source.z + (head.z - source.z) * 0.3;
      for (let i = 0; i <= RIBBON_STEPS; i++) {
        const u = i / RIBBON_STEPS * reach, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u;
        const px = a * source.x + b * midX + c * head.x;
        const py = a * source.y + b * midY + c * head.y;
        const pz = a * source.z + b * midZ + c * head.z;
        const half = 0.06 + 0.2 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.6);
        positions.splice(i * 6, 6, px - half, py - half * 0.5, pz, px + half, py + half * 0.5, pz);
      }
      trailing.updateVerticesData(VertexBuffer.PositionKind, positions);
    }

    const stars = Array.from({ length: STARS }, () => {
      const card = cards(scene, 'slice star', 1, 1, [0], star, root);
      card.billboardMode = Mesh.BILLBOARDMODE_ALL;
      card.applyFog = false;
      card.setEnabled(false);
      return card;
    });
    const prize = new TransformNode('slice full set', scene);
    prize.parent = root;
    const rays = cards(scene, 'slice sunburst', 1.55, 1.55, [0.04], sunburst, prize);
    const whole = cards(scene, 'slice whole pizza', 1.05, 1.05, [0], pizza, prize);
    for (const card of [rays, whole]) {
      card.billboardMode = Mesh.BILLBOARDMODE_ALL;
      card.applyFog = false;
    }
    prize.setEnabled(false);

    const source = new Vector3(), head = new Vector3(), fan = new Vector3();

    return {
      update(run: Run, distance: number, reduced: boolean, rider: Vector3) {
        const mine = run.course.section === course.section;
        const launch = mine ? run.sliceLaunch : undefined;
        // The banner stands down before the camera reaches it.
        banner.setEnabled(mine && distance < ramp.lip - 5 && ramp.lip - distance < 150);
        const at = root.position;
        const since = launch ? run.totalTime - launch.time : Infinity;
        for (const slice of slices) {
          const { index, node, shadow, trailing } = slice;
          const collected = mine && run.slicesCollected.has(index);
          if (!launch || collected || distance > slice.distance + MISSED_KEPT) {
            node.setEnabled(false);
            shadow.setEnabled(false);
            trailing.setEnabled(false);
            continue;
          }
          // Time drives the burst; the rider's flight is a backstop, so every slice is down before they land.
          const flown = clamp01(Math.max((since - index * BURST_STAGGER) / BURST_TIME,
            (run.distance - ramp.lip) / (ramp.landing! - ramp.lip)));
          const t = reduced ? 1 : flown;
          const [side, lift, ahead] = FAN[index % FAN.length];
          const fanZ = Math.min(distance + ahead, slice.distance - 4);
          fan.set(center(fanZ) + ramp.offset * 0.4 + side, elevation(fanZ) + lift, fanZ);
          const split = FAN_TIME / BURST_TIME;
          if (t < split) {
            Vector3.LerpToRef(launchPoint, fan, 1 - (1 - t / split) ** 3, head);
          } else {
            head.set(center(slice.distance) + slice.offset, elevation(slice.distance) + HOVER, slice.distance);
            Vector3.LerpToRef(fan, head, ((t - split) / (1 - split)) ** 2, head);
          }
          const missed = run.distance > slice.distance;
          // Big while it flies, its true size where it waits.
          const scale = 1 + 1.2 * Math.sin(Math.PI * Math.min(1, t));
          node.setEnabled(true);
          node.position.copyFrom(head);
          node.scaling.setAll(t === 1 ? 1 : scale);
          node.rotation.y = reduced || missed ? 0 : run.totalTime * 3.2 + index * 1.1;
          slice.front.material = missed ? dimFace : face;
          shadow.setEnabled(true);
          shadow.position.set(head.x, elevation(head.z) + 0.07, head.z);
          shadow.rotation.y = node.rotation.y;
          const ribbonShown = !reduced && !missed && since < RIBBON_END && distance + 2 < head.z;
          trailing.setEnabled(ribbonShown);
          if (ribbonShown) {
            source.set(rider.x - at.x, rider.y - at.y + 0.7, Math.min(rider.z - at.z + 2.5, head.z));
            drawRibbon(slice, source, head);
            trailing.visibility = clamp01((RIBBON_END - since) / (RIBBON_END - RIBBON_FADE));
          }
          if (!missed) {
            sprites.add(FX.glow + (reduced ? 0 : Math.floor(run.totalTime * 8 + index) % 4),
              at.x + head.x, at.y + head.y, at.z + head.z + 0.3, 2.7 * node.scaling.x, 0.95);
            sprites.add(FX.glint, at.x + head.x + 0.6, at.y + head.y + 0.6, at.z + head.z - 0.2, 0.55,
              reduced ? 0.9 : 0.5 + 0.5 * Math.sin(run.totalTime * 7 + index * 2));
          }
        }

        const taken = mine ? run.sliceCatch : undefined;
        const age = taken ? run.totalTime - taken.time : Infinity;
        const full = !!taken && run.slicesCollected.size === trail.slices.length;
        // The effects ride along with the scooter, which would leave a road-fixed burst behind in a few frames.
        const rx = rider.x - at.x, ry = rider.y - at.y, rz = rider.z - at.z;
        const ringTime = full ? SET_TIME * 0.6 : CATCH_TIME;
        const ring = age >= 0 && age < ringTime;
        for (const [i, card] of stars.entries()) {
          card.setEnabled(ring);
          if (!ring) continue;
          const u = reduced ? 0.45 : age / ringTime;
          const out = 1 - (1 - u) ** 2;
          const angle = i * Math.PI * 2 / STARS;
          const radius = (full ? 1.4 : 0.8) + out * (full ? 3 : 1.5);
          card.position.set(rx + Math.cos(angle) * radius, ry + 1.1 + Math.sin(angle) * radius * 0.85, rz - 0.4);
          card.scaling.setAll((full ? 0.75 : 0.55) * (1 - u * 0.35));
          card.visibility = reduced ? 1 : clamp01((1 - u) * 2.5);
        }
        const winning = full && age >= 0 && age < SET_TIME;
        prize.setEnabled(winning);
        if (winning) {
          // Pops up with a small overshoot, turns its rays, and fades.
          const grow = reduced ? 1 : age < 0.18 ? age / 0.18 * 1.2 : 1.2 - 0.2 * clamp01((age - 0.18) / 0.14);
          prize.position.set(rx, ry + 3.5, rz + 1);
          prize.scaling.setAll(2.4 * Math.max(0.05, grow));
          rays.rotation.z = reduced ? 0 : age * 1.6;
          rays.visibility = whole.visibility = reduced ? 1 : clamp01((SET_TIME - age) / 0.4);
        }
      },
      /** What is drawn, in course coordinates, for browser tests. */
      inspect: () => ({
        sign: banner.isEnabled(false),
        ribbons: slices.filter(slice => slice.trailing.isEnabled(false)).length,
        stars: stars.filter(card => card.isEnabled(false)).length,
        prize: prize.isEnabled(false),
        slices: slices.map(({ node, front }) => ({ shown: node.isEnabled(false), x: node.position.x, y: node.position.y,
          z: node.position.z, yaw: node.rotation.y, dim: front.material === dimFace })),
      }),
    };
  };
}
