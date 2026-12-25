/**
 * Everything drawn for Mystery Boxes: the box on the road with its beam, the small one strapped to the scooter and the
 * pictures on the opening card. The pictures are plain bytes. Presentation only: nothing here changes a run.
 */
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { boxModel } from './pizza-boxes.ts';
import { paintOutfit } from './outfits.ts';
import { flameCells } from './flames.ts';
import { scooterTexture } from './scooter-patterns.ts';
import { MYSTERY_REACH } from './stage.ts';
import type { Run } from './game.ts';
import type { Prize } from './mystery.ts';
import type { Sprites } from './effects.ts';

/** Picture pixels in top-left order. */
export interface Picture { width: number; height: number; data: Uint8Array }

const picture = (width: number, height: number): Picture => ({ width, height, data: new Uint8Array(width * height * 4) });

function dot({ width, height, data }: Picture, x: number, y: number, color: string) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  data.set([1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16)).concat(255), (y * width + x) * 4);
}

function fill(target: Picture, x0: number, y0: number, width: number, height: number, color: string) {
  for (let y = y0; y < y0 + height; y++) for (let x = x0; x < x0 + width; x++) dot(target, x, y, color);
}

const MARK = [
  '.#####.',
  '##...##',
  '##...##',
  '....##.',
  '...##..',
  '...##..',
  '.......',
  '...##..',
  '...##..',
];

/** The big question mark, `size` pixels to a cell, with a dark outline and a lit top half. */
function mark(target: Picture, x0: number, y0: number, size: number) {
  const cells = MARK.flatMap((row, j) => [...row].flatMap((key, i) => key === '#' ? [[x0 + i * size, y0 + j * size, j]] : []));
  for (const [x, y] of cells) fill(target, x - 1, y - 1, size + 2, size + 3, '#2a0a52');
  for (const [x, y, row] of cells) fill(target, x, y, size, size, row < 4 ? '#ffffff' : row < 7 ? '#fff0b0' : '#ffd454');
}

/** A violet panel with a bevel, lit from the top left, and gold corners. */
function panel(target: Picture, x0: number, y0: number, width: number, height: number) {
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const t = (x + y) / (width + height);
    const shade = t < 0.35 ? '#a654f2' : t < 0.7 ? '#8a36dc' : '#7228c0';
    // A checker dither where two shades meet, as on the pre-rendered textures.
    const step = Math.abs(t - 0.35) < 0.03 || Math.abs(t - 0.7) < 0.03;
    dot(target, x0 + x, y0 + y, step && (x + y) % 2 ? '#963fe6' : shade);
  }
  fill(target, x0, y0, width, 2, '#d49cff');
  fill(target, x0, y0, 2, height, '#c084ff');
  fill(target, x0, y0 + height - 2, width, 2, '#46148a');
  fill(target, x0 + width - 2, y0, 2, height, '#521a98');
  for (const [cx, cy] of [[0, 0], [width - 5, 0], [0, height - 5], [width - 5, height - 5]]) {
    fill(target, x0 + cx, y0 + cy, 5, 5, '#ffc62e');
    fill(target, x0 + cx, y0 + cy, 3, 2, '#fff0a0');
    fill(target, x0 + cx + 1, y0 + cy + 4, 4, 1, '#c87a10');
  }
}

/** The box's texture: the face with the question mark on the left, the lid's edge on the right. */
export function boxTexture(): Picture {
  const art = picture(64, 32);
  panel(art, 0, 0, 32, 32);
  mark(art, 5, 3, 3);
  panel(art, 32, 0, 32, 32);
  // The lid seam and the gold ribbon of a pizza box's side.
  fill(art, 32, 9, 32, 2, '#2a0a52');
  fill(art, 32, 11, 32, 1, '#d49cff');
  fill(art, 44, 0, 8, 32, '#ffc62e');
  fill(art, 44, 0, 2, 32, '#fff0a0');
  fill(art, 50, 0, 2, 32, '#c87a10');
  fill(art, 44, 9, 8, 2, '#8a4a08');
  return art;
}

/** The closed box as the opening card shows it: front, lid and side. */
export function closedBoxPicture(): Picture {
  const art = picture(64, 64);
  const face = boxTexture();
  const copy = (sx: number, sy: number, x: number, y: number) => {
    const from = (sy * face.width + sx) * 4;
    if (x >= 0 && y >= 0 && x < 64 && y < 64) art.data.set(face.data.subarray(from, from + 4), (y * 64 + x) * 4);
  };
  // Lid and side, sheared back, then the front over them.
  for (let d = 12; d > 0; d--) {
    for (let x = 0; x < 42; x++) {
      fill(art, 6 + x + d, 18 - d, 1, 1, x < 2 || x > 39 ? '#e8c0ff' : x > 16 && x < 26 ? '#ffe27a' : '#b36cf4');
      fill(art, 47 + d, 18 - d + x, 1, 1, x > 16 && x < 26 ? '#c87a10' : '#521a98');
    }
  }
  for (let y = 0; y < 42; y++) for (let x = 0; x < 42; x++) {
    copy(Math.floor(x * 32 / 42), Math.floor(y * 32 / 42), 6 + x, 18 + y);
  }
  return art;
}

const HATS: Record<string, [Record<string, string>, string[]]> = {
  party: [{ a: '#ff4a9a', b: '#ffd23a', c: '#c01868' }, [
    '.......bb.......', '......bbbb......', '.......aa.......', '......aaaa......', '......abaa......', '.....aaaaac.....',
    '.....aaabac.....', '....abaaaaac....', '....aaaaaacc....', '...aaaabaaacc...', '...abaaaaabac...', '..bbbbbbbbbbbb..']],
  prop: [{ a: '#e8332f', b: '#2c6ee8', c: '#ffd23a', d: '#2a1a30' }, [
    '..ccccc..ccccc..', '...ccccddcccc...', '.......dd.......', '.......dd.......', '.....aabbaa.....', '...aaaabbbbcc...',
    '..aaaaabbbcccc..', '..aaaaabbbcccc..', '.aaaaaabbcccccc.', '.dddddddddddddd.', '..bbbbbbbbbbbbbb']],
  cowboy: [{ a: '#b87838', b: '#e0a860', c: '#6a3a18' }, [
    '.....bbbbbb.....', '....baaaaaaa....', '....baa..aaa....', '....baaaaaaa....', '....cccccccc....', 'bb..aaaaaaaa..bb',
    'baabaaaaaaaabaab', '.aaaaaaaaaaaaaa.', '...cccccccccc...']],
  slice: [{ a: '#ffd24a', b: '#c87a20', c: '#e0302c', d: '#fff0a0' }, [
    '..bbbbbbbbbbbb..', '.bbbbbbbbbbbbbb.', '..aaaaaaaaaaaa..', '..adccaaaaaaaa..', '...accaaaccaa...', '...aaaaaaccaa...',
    '....aaaaaaaa....', '....aaccaaaa....', '.....accaaa.....', '.....aaaaaa.....', '......aaaa......', '.......aa.......']],
  wizard: [{ a: '#5a3ac8', b: '#8a68f0', c: '#ffd23a', d: '#2a1a70' }, [
    '.........bb.....', '........baa.....', '.......baaa.....', '.......baad.....', '......baaaad....', '......bacaad....',
    '.....baaaaaad...', '.....baaaacad...', '....bacaaaaaad..', '....cccccccccc..', '.bbaaaaaaaaaaddd', '..dddddddddddd..']],
  king: [{ a: '#ffc62e', b: '#fff0a0', c: '#e0302c', d: '#c87a10' }, [
    '.b.....bb.....b.', 'baa...baaa...baa', 'baaa..baaa..aaaa', 'baaaabaaaaaaaaaa', 'baaaaaaaaaaaaaaa', 'baacaaaccaaacaad',
    'baaaaaaccaaaaaad', 'baaaaaaaaaaaaaad', 'dddddddddddddddd']],
  cone: [{ a: '#ff6a1c', b: '#ffffff', c: '#c04008', d: '#2a1a30' }, [
    '.......aa.......', '......aaac......', '......aaac......', '.....bbbbbb.....', '.....bbbbbb.....', '....aaaaaaac....',
    '....aaaaaaac....', '...bbbbbbbbbb...', '...aaaaaaaaac...', '..aaaaaaaaaaac..', '.cccccccccccccc.', '.dddddddddddddd.']],
  duck: [{ a: '#ffd42a', b: '#fff6a0', c: '#ff8a1c', d: '#2a1a30' }, [
    '.....bbbb.......', '....baaaaa......', '....aadaaa......', '.ccccaaaaa......', '..cccaaaa.......', '.....aaaa.....a.',
    '...baaaaaaaaaaa.', '..baaaaaaaaaaaa.', '..aaaaabbbbaaaa.', '...aaaaaaaaaaa..', '....aaaaaaaaa...']],
};
const COINS: [Record<string, string>, string[]] = [{ a: '#ffc62e', b: '#fff0a0', c: '#c87a10', d: '#6a3a08' }, [
  '.....ddddd......', '....dbbbbbd.....', '...dbaaaaacd....', '...dbaabaacd....', '...dbaabaacd....', '...dcaaaaacd....',
  '....dcccccddddd.', '.dddddddddbbbbbd', 'dbbbbbddbaaaaacd', 'dbaaaaadbaabaacd', 'dcccccadbaabaacd', 'dbbbbbcddcaaaaad',
  'dcccccd..dcccccd', '.ddddd....ddddd.']];

function sprite([colors, rows]: [Record<string, string>, string[]]) {
  const art = picture(16, 16);
  const top = Math.floor((16 - rows.length) / 2);
  rows.forEach((row, y) => [...row].forEach((key, x) => { if (colors[key]) dot(art, x, top + y, colors[key]); }));
  return art;
}

function crop(data: Uint8Array, stride: number, x: number, y: number, width: number, height: number): Picture {
  const art = picture(width, height);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * stride + x) * 4;
    art.data.set(data.subarray(from, from + width * 4), row * width * 4);
  }
  return art;
}

/** Cuts the jacket's back to its shape, sleeves and collar, with a dark outline. */
function jacket(art: Picture, outline = '#18151f') {
  const inside = (x: number, y: number) => {
    const side = Math.min(x, 63 - x);
    return x >= 0 && x < 64 && y >= Math.max(0, 14 - side * 0.7) && y < (side < 11 ? 40 : 64)
      && !(side > 22 && y < 6 - (31.5 - side) * 0.4);
  };
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    if (!inside(x, y)) art.data.fill(0, (y * 64 + x) * 4, (y * 64 + x) * 4 + 4);
    else if (![[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].every(([nx, ny]) => inside(nx, ny))
      || Math.min(x, 63 - x) === 11 && y > 22) dot(art, x, y, outline);
  }
  return art;
}

/**
 * A prize's picture. `flame` is the player flame's stock cells (192 x 32); without it a flame has no picture.
 */
export function prizePicture(prize: Prize, flame?: Uint8Array): Picture | undefined {
  if ('tips' in prize) return sprite(COINS);
  const { slot, id } = prize;
  if (slot === 'helmet') return HATS[id] && sprite(HATS[id]);
  if (slot === 'box') {
    const model = boxModel(id);
    // The lid and one side.
    return model && crop(model.pixels, 64, 0, 0, 64, 72);
  }
  if (slot === 'paint') return crop(scooterTexture(new Uint8Array(64 * 64 * 4), id), 256, 24, 0, 64, 64);
  if (slot === 'outfit') {
    const atlas = new Uint8Array(128 * 128 * 4);
    paintOutfit(atlas, id);
    const back = crop(atlas, 128, 0, 0, 64, 64);
    if (id !== 'dapper') return jacket(back);
    // Sharp Dresser's back is plain, so it shows the front with the bow tie, and a pale outline on the dark card.
    const front = crop(atlas, 128, 76, 104, 52, 24);
    for (let y = 0; y < 48; y++) {
      const from = (y >> 1) * 52 * 4;
      back.data.set(front.data.subarray(from + 5 * 4, from + 47 * 4), ((y + 4) * 64 + 11) * 4);
    }
    return jacket(back, '#a79fc4');
  }
  if (slot === 'flame' && flame) return crop(flameCells(flame, id), 192, 0, 0, 32, 32);
}

/** The guidance line's lowest priority: the box just ahead, with the way to it. */
export function boxHint(run: Run) {
  const box = run.course.mystery;
  if (!box || !run.mysteryHere || run.mystery === 'carried' || run.phase !== 'run' || run.deliveries > run.section) return '';
  const ahead = box.distance - run.distance;
  if (ahead <= 0 || ahead > 75) return '';
  const gap = box.offset - run.offset;
  return Math.abs(gap) < MYSTERY_REACH * 0.7 ? 'MYSTERY BOX ↑' : gap > 0 ? 'MYSTERY BOX →' : '← MYSTERY BOX';
}

/** Where the strapped box rests: the height of the pizza box's top above the rack, bows and handles included. */
export const boxTop = (skin?: string) => ({ gift: 0.324, chest: 0.288, boombox: 0.387 })[skin ?? ''] ?? 0.228;

const RACK = { y: 0.925, z: -0.91 };
const SMALL = { width: 0.46, height: 0.34, depth: 0.36 };
/** The road box floats this high above the road. */
const FLOAT = 1.5;
const BURST = 0.7;

/** One mesh from rings of points around a centre, each with its own radius, height and color. */
function rings(scene: Scene, name: string, material: StandardMaterial, shells: { radius: number; y: number; color: Color4 }[][]) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const sides = 12;
  for (const shell of shells) {
    shell.forEach(({ radius, y, color }, level) => {
      for (let i = 0; i < sides; i++) {
        const angle = i / sides * Math.PI * 2;
        positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        colors.push(color.r, color.g, color.b, color.a);
        if (level) {
          const a = positions.length / 3 - 1 - sides, b = positions.length / 3 - 1;
          const next = i === sides - 1 ? 1 - sides : 1;
          indices.push(a, a + next, b, a + next, b + next, b);
        }
      }
    });
  }
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, colors, indices }).applyToMesh(mesh);
  mesh.material = material;
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.applyFog = false;
  mesh.alphaIndex = 900;
  return mesh;
}

export interface MysteryFrame {
  /** The road box on the course it belongs to, in world space, and how far ahead of the rider it is. */
  road?: { x: number; y: number; z: number; ahead: number };
  /** The garage preview shows the plain scooter. */
  preview: boolean;
  reduced: boolean;
  /** Seconds since a crash that is being shown, when one is. */
  crash?: number;
  /** How far a fall has taken the scooter down, in metres. The strapped box stays up. */
  drop: number;
  /** The pizza box design in use. */
  skin?: string;
}

/** Built once and reused on every course. */
export function createMysteryFx(scene: Scene, sprites: Sprites, FX: { glint: number; star: number }, bike: TransformNode,
  rider: TransformNode, pack: TransformNode, strap: StandardMaterial) {
  // Unlit, so it glows the same by day and at night. The faces' colors give it its shading.
  const skin = new StandardMaterial('mystery box', scene);
  const art = boxTexture();
  skin.emissiveTexture = RawTexture.CreateRGBATexture(art.data, art.width, art.height, scene, false, true, Texture.NEAREST_SAMPLINGMODE);
  skin.disableLighting = true;
  skin.diffuseColor = Color3.Black();
  skin.specularColor = Color3.Black();
  const light = new StandardMaterial('mystery light', scene);
  light.emissiveColor = Color3.White();
  light.diffuseColor = Color3.Black();
  light.specularColor = Color3.Black();
  light.disableLighting = true;
  light.backFaceCulling = false;
  light.disableDepthWrite = true;

  const face = new Vector4(0.004, 0, 0.496, 1), edge = new Vector4(0.504, 0, 0.996, 1);
  const grey = (v: number) => new Color4(v, v, v, 1);
  function box(name: string, size: { width: number; height: number; depth: number }, faces: Vector4[], parent: TransformNode) {
    const mesh = CreateBox(name, { ...size, faceUV: faces, wrap: true,
      faceColors: [grey(1), grey(1), grey(0.72), grey(0.72), grey(1.15), grey(0.5)] }, scene);
    mesh.material = skin;
    mesh.parent = parent;
    mesh.isPickable = false;
    mesh.applyFog = false;
    return mesh;
  }

  const road = new TransformNode('mystery on the road', scene);
  const float = new TransformNode('mystery float', scene);
  float.parent = road;
  const big = box('mystery box', { width: 1.55, height: 1.55, depth: 0.62 }, [face, face, edge, edge, edge, edge], float);
  const violet = (a: number) => new Color4(0.74, 0.32, 1, a), pale = (a: number) => new Color4(0.97, 0.82, 1, a);
  const beam = rings(scene, 'mystery beam', light, [
    [{ radius: 1.1, y: 2.3, color: violet(0) }, { radius: 1.15, y: 3.4, color: violet(0.6) }, { radius: 0.95, y: 8, color: violet(0.45) },
      { radius: 0.7, y: 18, color: violet(0) }],
    [{ radius: 0.4, y: 2.3, color: pale(0) }, { radius: 0.42, y: 3.4, color: pale(0.8) }, { radius: 0.34, y: 9, color: pale(0.55) },
      { radius: 0.24, y: 17, color: pale(0) }],
  ]);
  beam.parent = road;
  const ringShape = [[{ radius: 0.85, y: 0.07, color: violet(0) }, { radius: 1.35, y: 0.07, color: pale(0.9) },
    { radius: 2, y: 0.07, color: violet(0) }]];
  const ring = rings(scene, 'mystery ring', light, ringShape);
  ring.parent = road;
  const burst = rings(scene, 'mystery burst', light, ringShape);

  // The strapped box follows the rider's pose from beside it, so a crash that hides the rider leaves the box.
  const holder = new TransformNode('strapped mystery box', scene);
  holder.parent = bike;
  const seat = new TransformNode('mystery seat', scene);
  seat.parent = holder;
  const small = box('strapped box', SMALL, [face, face, edge, edge, face, edge], seat);
  const straps = [-0.185, 0.185].map(x => {
    const piece = CreateBox('mystery strap', { width: 0.035, height: SMALL.height + 0.012, depth: SMALL.depth + 0.012 }, scene);
    piece.material = strap;
    piece.position.x = x;
    piece.parent = seat;
    piece.isPickable = false;
    return piece;
  });

  const meshes = [big, beam, ring, burst, small, ...straps];
  let lastRun: Run | undefined;
  let carried = false;
  let grabbedAt = -Infinity;
  let height = 0;
  road.setEnabled(false);
  holder.setEnabled(false);
  burst.setEnabled(false);

  function glint(x: number, y: number, z: number, size: number, alpha: number) {
    if (sprites.free() > 40) sprites.add(FX.glint, x, y, z, size, alpha);
  }

  function update(run: Run, f: MysteryFrame) {
    // A clock that also runs through the countdown and the delivery beat.
    const time = run.totalTime + run.deliveryTime - run.countdown;
    const has = run.mystery === 'carried';
    if (run !== lastRun) {
      lastRun = run;
      carried = has;
      grabbedAt = -Infinity;
    }
    if (has && !carried) grabbedAt = time;
    carried = has;

    const at = f.preview ? undefined : f.road;
    road.setEnabled(Boolean(at && at.ahead > -4));
    if (at && road.isEnabled()) {
      road.position.set(at.x, at.y, at.z);
      float.position.y = FLOAT + (f.reduced ? 0 : Math.sin(time * 2.6) * 0.14);
      float.rotation.y = f.reduced ? 0.35 : time * 1.5;
      // The beam finds the box from far away, and steps back once the box itself is large on screen.
      beam.visibility = Math.max(0, Math.min(1, (at.ahead - 5) / 14));
      beam.setEnabled(beam.visibility > 0);
      const pulse = f.reduced ? 0 : Math.sin(time * 5);
      beam.scaling.set(1 + pulse * 0.1, 1, 1 + pulse * 0.1);
      ring.scaling.setAll(1 + pulse * 0.07);
      if (!f.reduced) {
        for (let i = 0; i < 3; i++) {
          const angle = time * 2.2 + i * 2.1;
          glint(at.x + Math.cos(angle) * 1.05, at.y + FLOAT + Math.sin(angle * 1.7) * 0.6, at.z + Math.sin(angle) * 1.05, 0.55, 0.9);
        }
      }
    }

    holder.setEnabled(has && !f.preview);
    const age = time - grabbedAt;
    const bursting = has && !f.preview && !f.reduced && age >= 0 && age < BURST;
    burst.setEnabled(bursting);
    if (!holder.isEnabled()) return;
    const crash = f.reduced ? undefined : f.crash;
    holder.position.copyFrom(rider.position);
    holder.position.y += f.drop;
    holder.rotation.copyFrom(rider.rotation);
    holder.scaling.copyFrom(rider.scaling);
    // On top of the pizza box, and down on the rack once that has left it.
    const loaded = pack.isEnabled(false);
    const want = loaded ? boxTop(f.skin) : 0.02;
    height = f.reduced || Math.abs(want - height) > 0.6 ? want : height + (want - height) * 0.45;
    seat.position.set(0, (loaded ? pack.position.y : RACK.y) + height + SMALL.height / 2, RACK.z);
    seat.rotation.set(loaded ? pack.rotation.x : 0, 0, 0);
    // It pops on at the grab.
    seat.scaling.setAll(!bursting || age > 0.36 ? 1 : age < 0.18 ? 0.4 + age / 0.18 * 1.2 : 1.6 - (age - 0.18) / 0.18 * 0.6);
    if (crash !== undefined) {
      // It hops and wobbles where the scooter was, then the scooter is under it again.
      const fade = Math.max(0, 1 - crash / 0.9);
      holder.scaling.setAll(1);
      holder.rotation.set(0, 0, 0);
      seat.position.y += Math.sin(Math.min(1, crash / 0.55) * Math.PI) * 0.55;
      seat.rotation.z = Math.sin(crash * 24) * 0.55 * fade;
      seat.scaling.setAll(1 + 0.55 * fade);
    }
    seat.computeWorldMatrix(true);
    const spot = seat.getAbsolutePosition();
    if (crash !== undefined && crash < 0.6) {
      for (let i = 0; i < 4; i++) {
        const angle = crash * 7 + i * Math.PI / 2;
        glint(spot.x + Math.cos(angle) * 0.55, spot.y + Math.sin(angle) * 0.4, spot.z - 0.2, 0.45, 0.9);
      }
    }
    if (bursting) {
      const t = age / BURST;
      if (t < 0.3) sprites.add(FX.star + Math.min(2, Math.floor(t * 10)), spot.x, spot.y, spot.z - 0.3, 1.2 + t * 4, 1 - t * 2.5);
      for (let i = 0; i < 9; i++) {
        const angle = i * 2.399963;
        const reach = 0.4 + t * (1.6 + (i % 3) * 0.5);
        glint(spot.x + Math.cos(angle) * reach, spot.y + Math.abs(Math.sin(angle)) * reach * 0.9 - t * t, spot.z - 0.2,
          0.75 - t * 0.35, 1 - t * t);
      }
      burst.position.set(spot.x, bike.position.y, spot.z);
      burst.scaling.setAll(0.5 + t * 2);
      burst.visibility = 1 - t;
    }
  }

  return {
    meshes,
    update,
    inspect: () => ({ road: road.isEnabled(), strapped: holder.isEnabled(), y: holder.isEnabled() ? seat.getAbsolutePosition().y : 0 }),
  };
}
