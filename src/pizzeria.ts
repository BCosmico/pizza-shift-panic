/**
 * The title screen's pizzeria at night (timing and framing in title-scene.ts, switching in world.ts). Shapes and places
 * follow art/menu-concepts/scene.py, with its (X, Y, Z) read as (x, z, y). No real lights: every surface is unlit and
 * carries its light as vertex colors, and the glows and wet reflections are additive patches with vertex alpha.
 */
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { FX, type Sprites } from './effects.ts';
import { lightMaterial } from './night-lights.ts';
import { TITLE_HEADING, titleHero, type TitlePose } from './title-scene.ts';

/** The sky behind the roofs, and the one hemispheric light on the scooter and courier (direction in the shop frame). */
export const TITLE_SKY = Color4.FromHexString('#1a1238ff');
export const TITLE_LIGHT = {
  direction: new Vector3(-0.75, 0.6, -0.45),
  diffuse: Color3.FromHexString('#f8b8a2'),
  ground: Color3.FromHexString('#2c469c'),
  intensity: 1.05,
};

/** Depth of the shop front. */
const F = 4;
type RGB = [number, number, number];
type Point = [number, number, number];
type Face = 'front' | 'top' | 'bottom' | 'side';
type Paint = string | ((x: number, y: number, z: number, face: Face) => RGB);

const rgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => {
  const c = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c, a[2] + (b[2] - a[2]) * c];
};
/** A soft round spot: 1 at its centre, about a third one radius out. */
const spot = (dx: number, dy: number, rx: number, ry: number) => Math.exp(-((dx / rx) ** 2 + (dy / ry) ** 2));
/** A color by height: stops are [y, color], lowest first. */
function ramp(...stops: [number, string][]) {
  const colors = stops.map(([y, hex]) => [y, rgb(hex)] as const);
  return (y: number): RGB => {
    const next = colors.findIndex(([at]) => at > y);
    if (next <= 0) return colors[next ? colors.length - 1 : 0][1];
    const [y0, a] = colors[next - 1], [y1, b] = colors[next];
    return mix(a, b, (y - y0) / (y1 - y0));
  };
}
/** How much light each side of a box gets when its paint is a flat color. */
const SHADE: Record<Face, number> = { front: 1, top: 1.22, bottom: 0.55, side: 0.66 };

/** Gathers many shapes into one mesh with a color (and alpha) per vertex. */
function batch() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  function sheet(nu: number, nv: number, at: (u: number, v: number) => Point, paint: (p: Point) => RGB, alpha?: (p: Point) => number) {
    const base = positions.length / 3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const p = at(i / nu, j / nv);
        positions.push(...p);
        colors.push(...paint(p), alpha ? alpha(p) : 1);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + nu + 1;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
  }
  const cells = (length: number, cell: number) => Math.max(1, Math.ceil(length / cell - 0.01));
  return {
    sheet,
    /**
     * A box by centre and size. The far side is never seen and is left out. `tilt` leans it back around x, as the awning
     * does. `cell` is the vertex spacing that carries the painted gradients.
     */
    box(x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint, tilt = 0, cell = 0.45) {
      const flat = typeof paint === 'string' ? rgb(paint) : undefined;
      // A flat color needs no vertices in between.
      if (flat) cell = Infinity;
      const cos = Math.cos(tilt), sin = Math.sin(tilt);
      const place = (dx: number, dy: number, dz: number): Point => [x + dx, y + dy * cos + dz * sin, z - dy * sin + dz * cos];
      const face = (name: Face, a: number, b: number, at: (u: number, v: number) => Point) => sheet(cells(a, cell), cells(b, cell), at,
        p => flat ? flat.map(c => Math.min(1, c * SHADE[name])) as RGB : (paint as Exclude<Paint, string>)(p[0], p[1], p[2], name));
      face('front', w, h, (u, v) => place((u - 0.5) * w, (v - 0.5) * h, -d / 2));
      face('top', w, d, (u, v) => place((u - 0.5) * w, h / 2, (v - 0.5) * d));
      face('bottom', w, d, (u, v) => place((u - 0.5) * w, -h / 2, (v - 0.5) * d));
      for (const side of [-1, 1]) face('side', d, h, (u, v) => place(side * w / 2, (v - 0.5) * h, (u - 0.5) * d));
    },
    /** A glow facing the street: `alpha` shapes it. */
    wall(x0: number, x1: number, y0: number, y1: number, z: number, color: string, alpha: (x: number, y: number) => number, cell = 0.14) {
      const flat = rgb(color);
      sheet(cells(x1 - x0, cell), cells(y1 - y0, cell), (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z], () => flat, p => alpha(p[0], p[1]));
    },
    /** The same lying on the ground at height `y`. */
    floor(x0: number, x1: number, z0: number, z1: number, y: number, color: string, alpha: (x: number, z: number) => number, cell = 0.25) {
      const flat = rgb(color);
      sheet(cells(x1 - x0, cell), cells(z1 - z0, cell), (u, v) => [x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * v], () => flat, p => alpha(p[0], p[2]));
    },
    mesh(name: string, material: StandardMaterial, parent: TransformNode, blended = false, order = 0) {
      const mesh = new Mesh(name, parent.getScene());
      const data = new VertexData();
      data.positions = positions;
      data.indices = indices;
      data.applyToMesh(mesh);
      mesh.setVerticesData(VertexBuffer.ColorKind, colors);
      mesh.hasVertexAlpha = blended;
      mesh.alphaIndex = order;
      mesh.material = material;
      mesh.parent = parent;
      mesh.isPickable = false;
      mesh.applyFog = false;
      return mesh;
    },
  };
}
type Batch = ReturnType<typeof batch>;

type Stroke = [x: number, y: number][];
/** A bent glass tube through these corners: every turn is an arc, as neon cannot fold. */
function bend(corners: Stroke, radius = 0.11): Stroke {
  return corners.flatMap(([x, y], i): Stroke => {
    const before = corners[i - 1], after = corners[i + 1];
    if (!before || !after) return [[x, y]];
    const toward = ([px, py]: [number, number]): [number, number] => {
      const length = Math.hypot(px - x, py - y), k = Math.min(radius, length / 2) / length;
      return [x + (px - x) * k, y + (py - y) * k];
    };
    const [ax, ay] = toward(before), [bx, by] = toward(after);
    return Array.from({ length: 7 }, (_, n): [number, number] => {
      const t = n / 6, u = 1 - t;
      return [u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by];
    });
  });
}
const ring = (x: number, y: number, r: number): Stroke =>
  Array.from({ length: 13 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y + r * Math.sin(i * Math.PI / 6)]);

/** The sign says PIZZA in single strokes, each from its lower left corner. */
const LETTERS = ((): Stroke[] => {
  const low = 4.08, high = 4.98, z: Stroke = [[0, high], [0.56, high], [0, low], [0.56, low]];
  const letters: [at: number, strokes: Stroke[]][] = [
    [-2.1, [[[0, low], [0, high], [0.52, high], [0.52, 4.48], [0, 4.48]]]],
    [-1.33, [[[0, low], [0, high]]]],
    [-1.08, [z]],
    [-0.27, [z]],
    [0.53, [[[0, low], [0.34, high], [0.68, low]], [[0.13, 4.38], [0.55, 4.38]]]],
  ];
  return letters.flatMap(([at, strokes]) => strokes.map(stroke => bend(stroke.map(([x, y]) => [x + at, y]))));
})();

function shopShell(b: Batch) {
  // The brick front: plum, redder where the sign and awning light it.
  const wallTone = ramp([0, '#3e1934'], [1, '#501f3a'], [3.6, '#682444'], [5.6, '#692546'], [7, '#5d2145'], [10.3, '#3f183e']);
  const wall = (x: number, y: number, z: number, face: Face): RGB => {
    const lit = mix(wallTone(y), rgb('#8a2a50'), 0.5 * spot(x, y - 5.6, 4.6, 1.3));
    const k = (face === 'side' ? 0.7 : face === 'top' ? 1.15 : 1) * (1 - 0.2 * Math.min(1, Math.max(0, Math.abs(x) - 3.6) / 2.4));
    return [lit[0] * k, lit[1] * k, lit[2] * k];
  };
  b.box(0, 6.9, F + 3, 11, 6.8, 6, wall);
  for (const [x, w] of [[-5.2, 0.6], [5.2, 0.6], [1.75, 0.5]]) b.box(x, 1.8, F + 0.2, w, 3.6, 0.5, wall);
  b.box(-1.7, 0.45, F + 0.2, 6.7, 0.75, 0.5, (x, y) => mix(rgb('#421a38'), rgb('#6d2a40'), y * 0.9 + 0.3 * spot(x + 1.5, 0, 3, 1)));
  let seed = 7;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let n = 0; n < 80; n++) {
    const i = Math.floor(random() * 22 * 18);
    const x = -5.2 + i % 22 * 0.49, y = 5.75 + Math.floor(i / 22) * 0.24;
    const tone = wall(x, y, F, 'front'), k = random() < 0.5 ? 1.22 : 0.78;
    b.box(x, y, F - 0.012, 0.42, 0.16, 0.04, () => [tone[0] * k, tone[1] * k, tone[2] * k]);
  }
  // Stone courses above and below the sign, pink where the neon catches them.
  for (const [y, h] of [[3.62, 0.22], [5.5, 0.18]]) {
    b.box(0, y, F - 0.1, 11.2, h, 0.4, (x, _y, _z, face) => {
      const tone = mix(rgb('#9c6068'), rgb('#d88c80'), spot(x, 0, 3.6, 1));
      return face === 'bottom' ? mix(tone, rgb('#4a1f36'), 0.55) : face === 'top' ? mix(tone, rgb('#ffb0a4'), 0.35) : tone;
    });
  }
  b.box(0, 10.4, F + 3, 11.6, 0.4, 6.6, '#2b1f3c');
}

function interior(b: Batch) {
  // The back wall glows amber, brightest under the lamps.
  const back = ramp([0, '#8c3f16'], [0.9, '#b8652c'], [1.9, '#e2974c'], [3, '#dc8a46'], [3.7, '#9a5034']);
  b.box(0, 1.9, F + 2.6, 10.4, 3.6, 0.1, (x, y) => {
    let tone = back(y);
    for (const lamp of [-2.2, -0.6, 1]) tone = mix(tone, rgb('#ffc878'), 0.5 * spot(x - lamp, y - 2.55, 0.8, 0.75));
    return mix(tone, rgb('#7d2f2a'), 0.35 * Math.max(0, -x - 3.9));
  }, 0, 0.22);
  b.box(0, 0.1, F + 1.4, 10.4, 0.1, 2.6, '#8a4314');
  // Oven.
  b.box(-3.6, 1.6, F + 2.1, 2.2, 2.2, 0.9, (x, y, _z, face) => mix(rgb(face === 'side' ? '#47191c' : '#6c2720'), rgb('#a8421f'), spot(x + 3.6, y - 1.55, 0.9, 0.6)));
  b.box(-3.6, 1.6, F + 1.62, 1.4, 0.9, 0.06, '#ff7a1c');
  b.box(-3.6, 1.6, F + 1.58, 1.22, 0.74, 0.05, (_x, y) => mix(rgb('#ffa42a'), rgb('#ffd23c'), (y - 1.3) * 2), 0, 0.2);
  b.box(-3.6, 2.12, F + 1.6, 1.6, 0.16, 0.1, '#2b1528');
  // Counter and stacked boxes.
  b.box(-0.3, 0.85, F + 1.3, 3.4, 1.1, 0.6, (x, y) => mix(rgb('#143f45'), rgb('#27676a'), (y - 0.4) * 0.9 + 0.3 * spot(x, 0, 1.5, 1)));
  b.box(-0.3, 1.43, F + 1.25, 3.6, 0.1, 0.75, '#c9a08c');
  for (const [x, n] of [[-1.2, 5], [-0.3, 3], [0.7, 6]]) {
    for (let j = 0; j < n; j++) b.box(x, 1.55 + j * 0.13, F + 1.2, 0.62, 0.11, 0.55, j % 2 ? '#e4c09c' : '#a87048');
  }
  for (const x of [-2.2, -0.6, 1]) {
    b.box(x, 3.2, F + 0.9, 0.03, 0.8, 0.03, '#2b1528');
    b.box(x, 2.78, F + 0.9, 0.36, 0.16, 0.36, '#fff2bd');
  }
  // Mullions and sill.
  for (const x of [-4.9, -2.75, -0.6, 1.5]) b.box(x, 2.15, F, 0.1, 2.9, 0.12, '#2e1d30');
  b.box(-1.7, 3.45, F, 6.7, 0.12, 0.12, '#2e1d30');
  b.box(-1.7, 0.86, F - 0.08, 6.8, 0.12, 0.3, (x, _y, _z, face) => mix(rgb(face === 'top' ? '#e8a478' : '#a86a62'), rgb('#6a3448'), Math.abs(x + 1.7) / 5.5));
  // Door.
  b.box(3.4, 1.7, F + 0.1, 2.7, 3.3, 0.1, '#2b2038');
  b.box(3.4, 1.95, F + 0.03, 1.9, 2.1, 0.1, (x, y) => mix(mix(rgb('#f7bd68'), rgb('#ffdc8a'), (y - 0.9) / 1.6), rgb('#e89a50'), 0.6 * spot(x - 3.4, y - 3.2, 1.6, 0.5)), 0, 0.25);
  b.box(3.4, 0.55, F, 2.1, 0.6, 0.12, '#1f5a60');
  b.box(2.6, 1.6, F - 0.1, 0.08, 0.6, 0.1, '#b8762f');
}

function awning(b: Batch) {
  const tilt = 20 * Math.PI / 180;
  for (let i = 0; i < 16; i++) {
    const x = -4.85 + i * 0.647, red = i % 2 === 1;
    // Pink neon from above in the middle, fading to plum at the ends.
    const lit = spot(x, 0, 3.5, 1);
    const top = mix(rgb(red ? '#96394a' : '#c4a0ba'), rgb(red ? '#ea4358' : '#ffe6f2'), lit);
    const paint = (_x: number, y: number, z: number, face: Face): RGB => {
      if (face === 'bottom') return mix(rgb(red ? '#8a2c22' : '#c0764c'), rgb('#40182c'), (F - z) / 1.8);
      const tone = mix(top, rgb(red ? '#ff6a8c' : '#ffd6f4'), 0.5 * lit * Math.max(0, (y - 3.05) / 0.45));
      return face === 'side' ? mix(tone, rgb('#3c1830'), 0.35) : tone;
    };
    b.box(x, 3.2, F - 0.75, 0.647, 0.1, 1.7, paint, tilt);
    const front = mix(rgb(red ? '#8d3346' : '#bd96b2'), rgb(red ? '#cf3e52' : '#eecbe0'), lit);
    b.box(x, 2.76, F - 1.53, 0.647, 0.3, 0.06, (_x, y) => mix(front, rgb(red ? '#e06a55' : '#ffdcc0'), (2.82 - y) * 1.6));
  }
  // The posts' shadow line under the valance.
  b.box(0, 3.52, F - 0.06, 10.4, 0.1, 0.1, '#3a1832');
}

/** Upstairs windows, the two neighbours and whatever stands beyond them on a very wide screen. */
function street(b: Batch) {
  const window = (x: number, y: number, z: number, w: number, h: number, low: string, high: string) =>
    b.box(x, y, z, w, h, 0.1, (_x, py) => mix(rgb(low), rgb(high), (py - y) / h + 0.5));
  for (const [x, warm] of [[-3.6, 1], [0, 0], [3.6, 1]]) {
    b.box(x, 7.6, F - 0.04, 2.2, 2, 0.2, '#2a1634');
    for (const q of [-0.5, 0.5]) window(x + q, 7.6, F - 0.14, 0.88, 1.7, warm ? '#f2b566' : '#35509a', warm ? '#ffe9a0' : '#4f7ad8');
    b.box(x, 6.5, F - 0.2, 2.5, 0.14, 0.4, '#a0606a');
  }
  for (const [side, wall, stripes] of [[-1, ['#122a40', '#16405a', '#0f223a'], ['#b47b2a', '#372038']], [1, ['#25183f', '#3b2766', '#20163a'], ['#1f6f70', '#b59aa6']]] as const) {
    const x = side * 10.4;
    const tone = ramp([0, wall[0]], [4, wall[1]], [12, wall[2]]);
    b.box(x, 6, F + 3.4, 9, 12, 6, (_x, y, _z, face) => face === 'side' ? mix(tone(y), rgb('#0e0a20'), 0.4) : tone(y));
    b.box(x, 1.75, F + 0.3, 7, 2.9, 0.3, '#1b1130');
    for (let i = 0; i < 3; i++) window(x + (i - 1) * 2.25, 1.7, F + 0.1, 2, 2.5, '#5c4094', '#7b5cbc');
    for (let i = 0; i < 12; i++) b.box(x - 3.7 + i * 0.68, 3.35, F - 0.4, 0.68, 0.1, 1.5, stripes[i % 2], 18 * Math.PI / 180);
    for (let floor = 0; floor < 2; floor++) {
      for (let i = 0; i < 3; i++) {
        const px = x + (i - 1) * 2.8, y = 5.8 + floor * 3, on = (i + floor * 2 + (side > 0 ? 1 : 0)) % 3 !== 0;
        b.box(px, y, F + 0.36, 1.9, 1.9, 0.2, '#1b0f2e');
        window(px, y, F + 0.24, 1.6, 1.6, on ? '#eeb368' : '#1f2f5c', on ? '#ffe095' : '#2e4a80');
      }
    }
    b.box(side * 20, 5, F + 5, 10, 10, 6, side < 0 ? '#131a34' : '#1d1536', 0, 2);
  }
  // Crates and a planter.
  for (let i = 0; i < 3; i++) b.box(4.95, 0.35 + i * 0.42, 2.7, 0.95, 0.38, 0.8, ['#b0724a', '#8a5030', '#b0724a'][i]);
  b.box(-4.7, 0.4, 2.9, 1.2, 0.6, 0.6, '#1f5c6a');
  for (let i = 0; i < 9; i++) {
    b.box(-5.15 + i * 0.11, 0.85 + (i % 2) * 0.14, 2.9 + (i % 3 - 1) * 0.13, 0.26, 0.4, 0.26, i % 2 ? '#276b48' : '#358a5c');
  }
}

/** String light bulbs across the front, with their wire. */
const BULBS = Array.from({ length: 27 }, (_, i) => {
  const x = -9 + i * 0.7;
  return { x, y: 6.05 - 0.5 * (1 - (((x + 9) % 6.3) / 3.15 - 1) ** 2), color: ['#ffd978', '#ff8f7a', '#a8ffd8'][i % 3] };
});

function ground(b: Batch) {
  // Wet asphalt: plum under the shop, bluer and darker to the sides and toward the camera.
  const asphalt = (x: number, z: number): RGB => {
    let tone = mix(rgb('#28224a'), rgb('#4a2e54'), spot(x, z + 1, 6, 6));
    tone = mix(tone, rgb('#241c3c'), Math.max(0, -z - 6) / 5);
    tone = mix(tone, rgb('#7a4a58'), 0.6 * spot(x - 3.2, z + 1.2, 1.3, 1.8));
    tone = mix(tone, rgb('#4a3470'), 0.7 * spot(x + 5.5, z + 2, 2.5, 4));
    // Faint streaks running toward the viewer, as water drags every highlight.
    const k = 1 + 0.045 * Math.sin(x * 7.3) * Math.sin(x * 17.1 + 1.3);
    return [tone[0] * k, tone[1] * k, tone[2] * k];
  };
  b.sheet(96, 48, (u, v) => {
    // Vertices crowd toward the middle, where the camera looks.
    const s = u * 2 - 1;
    return [Math.sign(s) * Math.abs(s) ** 1.6 * 32, 0, -16 * v];
  }, p => asphalt(p[0], p[2]));
  for (let i = -6; i <= 6; i++) b.box(i * 4.2, 0.006, -5.2, 2.2, 0.01, 0.16, () => mix(rgb('#7a5a70'), rgb('#dcae9c'), spot(i * 4.2, 0, 5, 1)));
  // Curb: a coral edge with a bright lip where the window light grazes it.
  b.box(0, -0.4, 0.1, 64, 1.1, 0.3, (x, _y, _z, face) => {
    const tone = mix(rgb('#8e4650'), rgb('#e8736a'), spot(x, 0, 6, 1));
    return face === 'top' ? mix(tone, rgb('#ffc0a0'), 0.6 * spot(x + 0.4, 0, 4.5, 1)) : mix(tone, rgb('#3e2038'), 0.15);
  }, 0, 0.5);
  b.box(0, -0.42, 2.2, 64, 1.1, 4, (x, _y, z) => {
    let tone = mix(rgb('#36235c'), rgb('#6a3a6c'), spot(x, z - 2, 7, 4));
    tone = mix(tone, rgb('#c9707a'), 0.8 * spot(x + 0.6, z - 2.6, 2.4, 1.7));
    tone = mix(tone, rgb('#d98a70'), 0.6 * spot(x - 3.3, z - 3, 1.3, 1.5));
    return mix(tone, rgb('#3a1c40'), Math.max(0, z - 3.5));
  }, 0, 0.35);
  for (let i = -20; i <= 20; i++) {
    const x = i * 1.6;
    b.floor(x - 0.02, x + 0.02, 0.25, 4, 0.133, '#3a2450', () => 1, 4);
  }
}

/** Soft warm light: halos, the glow on the pavement and the amber smears in the wet road. These never flicker. */
function warmGlow(b: Batch) {
  // Window, door and oven.
  b.wall(-5.6, 2.2, 0.2, 3.5, F - 0.2, '#ff9a3c', (x, y) => 0.08 * spot(x + 1.7, y - 1.9, 3.3, 1.5), 0.3);
  b.wall(1.7, 5.2, 0, 3.6, F - 0.2, '#ffb050', (x, y) => 0.16 * spot(x - 3.4, y - 1.9, 1.3, 1.5), 0.3);
  b.wall(-5, -2.2, 0.6, 2.7, F + 1.5, '#ff7a1c', (x, y) => 0.5 * spot(x + 3.6, y - 1.6, 0.85, 0.55));
  for (const x of [-2.2, -0.6, 1]) b.wall(x - 0.7, x + 0.7, 2.2, 3.4, F + 0.8, '#ffdc80', (px, y) => 0.55 * spot(px - x, y - 2.78, 0.3, 0.24), 0.08);
  for (const bulb of BULBS) {
    b.wall(bulb.x - 0.32, bulb.x + 0.32, bulb.y - 0.32, bulb.y + 0.32, 1.13, bulb.color, (x, y) => {
      const d = Math.hypot(x - bulb.x, y - bulb.y);
      return 0.42 * Math.max(0, Math.exp(-((d / 0.15) ** 2)) - 0.012);
    }, 0.08);
  }
  // Upstairs windows spill onto the bricks.
  for (const x of [-3.6, 3.6]) b.wall(x - 1.9, x + 1.9, 6, 9.3, F - 0.3, '#ffb45a', (px, y) => 0.13 * spot(px - x, y - 7.5, 1.2, 1.1), 0.25);
  // Pavement in front of the window and door.
  b.floor(-6, 3, 0.25, 4, 0.14, '#ffa050', (x, z) => 0.14 * spot(x + 1.6, z - 2.8, 2.4, 1.4));
  b.floor(1.5, 5.5, 0.25, 4, 0.14, '#ffb860', (x, z) => 0.22 * spot(x - 3.4, z - 2.8, 1, 1.6));
  // The road: the window's long reflection, with a hot core, and fainter ones for the door and upstairs.
  const streak = (x: number) => 0.9 + 0.1 * Math.sin(x * 11) * Math.sin(x * 29 + 2);
  const smear = (cx: number, cz: number, rx: number, rz: number, color: string, strength: number) =>
    b.floor(cx - rx * 2.4, cx + rx * 2.4, Math.max(-13, cz - rz * 2.4), Math.min(-0.06, cz + rz * 2.4), 0.012, color,
      (x, z) => strength * spot(x - cx, z - cz, rx, rz) * streak(x), 0.14);
  smear(-1.15, -2.7, 1.2, 2.3, '#ff8a26', 0.6);
  smear(-0.95, -2.5, 0.48, 1.5, '#ffbe3c', 0.55);
  smear(-1.5, -5.4, 0.55, 2.2, '#ff8a48', 0.24);
  smear(2.5, -3.2, 0.55, 2.1, '#ffb868', 0.22);
  smear(-4.6, -2.4, 0.7, 2.2, '#7a58d0', 0.2);
  smear(4.9, -3.5, 0.8, 2.6, '#6a70e0', 0.16);
}

/** The sign's own light: halos, the pink wash on wall, awning and pavement, and its reflection. Scales with the neon. */
function neonGlow(b: Batch) {
  // Frame: cyan hugging the tube on both sides.
  const frame = (x: number, y: number) => {
    const dx = Math.abs(x) - 3.05, dy = Math.abs(y - 4.55) - 0.75;
    return dx > 0 || dy > 0 ? Math.hypot(Math.max(0, dx), Math.max(0, dy)) : Math.min(-dx, -dy);
  };
  b.wall(-3.65, 3.65, 3.25, 5.85, 3.57, '#35e8ff', (x, y) => 0.55 * Math.max(0, Math.exp(-frame(x, y) / 0.13) - 0.03), 0.075);
  // Letters: brightness by distance to the nearest tube.
  b.wall(-2.45, 1.5, 3.75, 5.15, 3.575, '#ff3da0', (x, y) => {
    let near = 1;
    for (const stroke of LETTERS) for (let i = 1; i < stroke.length; i++) {
      const [ax, ay] = stroke[i - 1], dx = stroke[i][0] - ax, dy = stroke[i][1] - ay;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      near = Math.min(near, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    return 0.75 * Math.max(0, Math.exp(-Math.max(0, near - 0.05) / 0.12) - 0.03);
  }, 0.05);
  b.wall(1.4, 3.1, 3.7, 5.4, 3.565, '#ffb020', (x, y) => 0.24 * spot(x - 2.25, y - 4.6, 0.55, 0.55), 0.09);
  // On the shop front.
  b.wall(-5.4, 5.4, 5.58, 7.3, F - 0.06, '#ff2f80', (x, y) => 0.2 * spot(x, y - 5.4, 3.4, 0.95), 0.3);
  b.wall(-4.4, 4.4, 3.0, 3.74, 2.3, '#ff4f8d', (x, y) => 0.2 * spot(x - 0.3, y - 3.5, 2.2, 0.32), 0.2);
  b.floor(-4, 5, 0.05, 4, 0.145, '#ff4a6a', (x, z) => 0.3 * spot(x - 0.9, z - 1.6, 1.9, 1.5));
  b.floor(-1, 3.4, 0.3, 3.4, 0.147, '#ff5038', (x, z) => 0.28 * spot(x - 1.2, z - 1.5, 0.9, 0.7));
  b.floor(-5, 5, -0.07, 0.27, 0.165, '#ff7a68', x => 0.35 * spot(x - 0.6, 0, 2.6, 1), 0.3);
  const smear = (cx: number, cz: number, rx: number, rz: number, color: string, strength: number) =>
    b.floor(cx - rx * 2.4, cx + rx * 2.4, Math.max(-13, cz - rz * 2.4), Math.min(-0.06, cz + rz * 2.4), 0.016, color,
      (x, z) => strength * spot(x - cx, z - cz, rx, rz) * (0.9 + 0.1 * Math.sin(x * 13 + 1) * Math.sin(x * 31)), 0.14);
  smear(0.15, -5.7, 0.8, 2.0, '#ff3d8a', 0.42);
  smear(0.45, -5.2, 0.35, 1.3, '#ff6aa8', 0.22);
  smear(0.8, -1.6, 0.9, 1.1, '#ff5070', 0.3);
  smear(2.3, -6.3, 0.45, 1.7, '#36d8ff', 0.1);
}

export interface PizzeriaKit {
  sprites: Sprites;
  /** Mounts the passing vehicle's model under the node, nose toward +Z. */
  mountCar(node: TransformNode): void;
}

export function createPizzeria(scene: Scene, root: TransformNode, kit: PizzeriaKit) {
  const material = (name: string) => {
    const mat = new StandardMaterial(name, scene);
    mat.disableLighting = true;
    mat.emissiveColor = Color3.White();
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    return mat;
  };
  const additive = (name: string) => {
    const mat = lightMaterial(scene, name, '#ffffff');
    mat.alpha = 1;
    mat.disableDepthWrite = true;
    return mat;
  };

  const solid = batch();
  ground(solid);
  shopShell(solid);
  interior(solid);
  awning(solid);
  street(solid);
  for (const bulb of BULBS) {
    solid.box(bulb.x, bulb.y, 1.2, 0.12, 0.16, 0.12, () => rgb(bulb.color));
    solid.box(bulb.x + 0.35, bulb.y + 0.08, 1.2, 0.7, 0.018, 0.018, () => rgb('#2a1a30'));
  }
  solid.box(0, 4.55, F - 0.25, 6.2, 1.62, 0.24, (x, y, _z, face) => face === 'front'
    ? mix(rgb('#281a3e'), rgb('#3a2450'), spot(x + 0.5, y - 4.45, 2.2, 0.7)) : rgb('#1a102c'), 0, 0.2);
  solid.mesh('title shop', material('title shop'), root);

  // The tubes themselves, in one mesh so a flicker dims them together.
  const tubes = batch();
  /** A colored tube with a pale core. The ribbons face the street and miter at every joint. */
  const tube = (stroke: Stroke, width: number, color: string, core: string) => {
    const last = stroke.length - 1;
    const closed = Math.hypot(stroke[0][0] - stroke[last][0], stroke[0][1] - stroke[last][1]) < 1e-6;
    const side = stroke.map(([x, y], i): [number, number] => {
      const from = stroke[i ? i - 1 : closed ? last - 1 : 0], to = stroke[i < last ? i + 1 : closed ? 1 : last];
      const direction = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return [-(to[1] - from[1]) / direction, (to[0] - from[0]) / direction];
    });
    for (const [size, paint, depth] of [[width, color, 0.42], [width * 0.42, core, 0.44]] as const) {
      const flat = rgb(paint);
      tubes.sheet(last, 1, (u, v) => {
        const i = Math.round(u * last), k = (v - 0.5) * size;
        return [stroke[i][0] + side[i][0] * k, stroke[i][1] + side[i][1] * k, F - depth];
      }, () => flat);
    }
  };
  for (const letter of LETTERS) tube(letter, 0.135, '#ff4fd0', '#ffe0fa');
  for (const y of [3.8, 5.3]) tubes.box(0, y, F - 0.42, 6.17, 0.085, 0.06, () => rgb('#80ffff'), 0, 2);
  for (const x of [-3.05, 3.05]) tubes.box(x, 4.55, F - 0.42, 0.085, 1.55, 0.06, () => rgb('#80ffff'), 0, 2);
  // The slice: cheese, crust and three rings of pepperoni.
  tube(bend([[1.78, 4.9], [2.25, 3.98], [2.72, 4.9]], 0.09), 0.09, '#ffc21a', '#fff8c0');
  tube(bend([[1.66, 4.93], [1.95, 5.07], [2.55, 5.07], [2.84, 4.93]], 0.2), 0.15, '#ff8a1f', '#ffe2a0');
  for (const [x, y] of [[2.09, 4.74], [2.42, 4.7], [2.24, 4.4]]) tube(ring(x, y, 0.075), 0.06, '#ff3b3b', '#ffc0b0');
  const tubeMaterial = material('title neon');
  tubes.mesh('title neon', tubeMaterial, root);

  const warm = batch();
  warmGlow(warm);
  warm.mesh('title warm glow', additive('title warm glow'), root, true, 2);
  const pink = batch();
  neonGlow(pink);
  const pinkMaterial = additive('title neon glow');
  pink.mesh('title neon glow', pinkMaterial, root, true, 3);

  // The scooter's soft shadow on the wet road, moved to wherever this window puts it.
  const shade = batch();
  shade.floor(-1.1, 1.1, -1.7, 1.7, 0.02, '#160c26', (x, z) => Math.max(0, 0.66 * spot(x, z, 0.52, 1.05) - 0.03)
    + 0.3 * (spot(x, z - 0.84, 0.22, 0.3) + spot(x, z + 0.82, 0.22, 0.3)), 0.12);
  const shadeMaterial = material('title shade');
  shadeMaterial.disableDepthWrite = true;
  const shadow = shade.mesh('title shadow', shadeMaterial, root, true, 4);
  shadow.rotation.y = TITLE_HEADING;

  // Traffic: a small cab with its head and tail lamps on the road.
  const car = new TransformNode('title traffic', scene);
  car.parent = root;
  const body = new TransformNode('title traffic body', scene);
  body.parent = car;
  body.rotation.y = Math.PI / 2;
  body.scaling.setAll(0.48);
  kit.mountCar(body);
  const lamps = batch();
  lamps.floor(1.3, 5, -1, 1, 0.03, '#ffe6a8', (x, z) => 0.4 * spot(x - 2.5, z, 1.1, 0.5), 0.2);
  lamps.floor(-2.5, -0.8, -0.8, 0.8, 0.03, '#ff3040', (x, z) => 0.45 * spot(x + 1.45, z, 0.5, 0.35), 0.15);
  lamps.wall(1, 1.65, 0.2, 0.7, -0.75, '#fff2c0', (x, y) => 0.8 * spot(x - 1.3, y - 0.43, 0.11, 0.08), 0.05);
  lamps.wall(-1.65, -1, 0.2, 0.75, -0.75, '#ff2038', (x, y) => 0.7 * spot(x + 1.3, y - 0.46, 0.11, 0.08), 0.05);
  lamps.mesh('title traffic lamps', additive('title traffic lamps'), car, true, 5);
  car.position.z = -5.75;
  car.setEnabled(false);

  const puff = new Vector3();
  root.setEnabled(false);
  return {
    setEnabled(on: boolean) { root.setEnabled(on); },
    /** Everything the shop draws, for the renderer's candidate list. */
    meshes: root.getChildMeshes(),
    /** `aspect` picks where the scooter stands, for its shadow and the steam off its pizza box. */
    draw(pose: TitlePose, aspect: number) {
      const hero = titleHero(aspect);
      shadow.position.set(hero.x, 0, hero.z);
      const lit = 0.22 + 0.78 * pose.neon;
      tubeMaterial.emissiveColor.set(lit, lit, lit);
      pinkMaterial.alpha = pose.neon;
      car.setEnabled(pose.traffic !== undefined);
      if (pose.traffic !== undefined) car.position.x = pose.traffic;
      // Steam off the box on the rack, behind the courier.
      const world = root.computeWorldMatrix(true);
      for (const age of pose.steam) {
        const back = 0.95;
        Vector3.TransformCoordinatesFromFloatsToRef(hero.x - Math.sin(TITLE_HEADING) * back + age * 0.28, 1.28 + age * 1.1,
          hero.z - Math.cos(TITLE_HEADING) * back, world, puff);
        kit.sprites.add(FX.steam + Math.min(5, Math.floor(age * 6)), puff.x, puff.y, puff.z, 0.3 + age * 0.55,
          0.45 * Math.sin(Math.PI * Math.min(1, age * 0.92 + 0.08)));
      }
    },
  };
}

/**
 * The waiting courier. The GLB has no head joint: the head is the upper vertices of "Body". Two copies of that mesh
 * split its triangles at the neck, so it can breathe and look around, and a copy of the helmet hangs from the upper one.
 * The originals, which the run, the garage and the crash pieces use, are only hidden.
 */
export function createTitleCourier(original: Mesh, shell: Mesh) {
  const positions = original.getVerticesData(VertexBuffer.PositionKind)!;
  const indices = original.getIndices()!;
  const upper: number[] = [], lower: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = [indices[i], indices[i + 1], indices[i + 2]];
    (triangle.every(vertex => positions[vertex * 3 + 1] > 0.31) ? upper : lower).push(...triangle);
  }
  const [torso, head] = [['title torso', lower], ['title head', upper]].map(([name, part]) => {
    const mesh = original.clone(name as string, original.parent, true);
    mesh.makeGeometryUnique();
    mesh.setIndices(part as number[]);
    mesh.setEnabled(false);
    return mesh;
  });
  head.rotationQuaternion = null;
  head.setPivotPoint(new Vector3(0, 0.33, 0.05));
  const helmet = shell.clone('title headgear', head, true);
  helmet.position = shell.position.subtract(original.position);
  const originals = [original, shell];
  const rest = { head: head.position.y, torso: torso.position.y, scale: torso.scaling.y };
  return {
    torso, head,
    /** The helmet's copy on the title head. */
    helmet,
    pose(look: number, breathe: number) {
      for (const mesh of originals) mesh.setEnabled(false);
      torso.setEnabled(true);
      head.setEnabled(true);
      // The loader's frame is mirrored across x, so a turn to the rider's right is negative here.
      head.rotation.y = -look;
      const rise = 0.024 * breathe;
      // Grow from the hips, which sit 0.36 below the mesh origin, and carry the head up with the chest.
      torso.scaling.y = rest.scale * (1 + rise);
      torso.position.y = rest.torso + rise * 0.36;
      head.position.y = rest.head + rise * 0.69;
    },
    release() {
      torso.setEnabled(false);
      head.setEnabled(false);
      for (const mesh of originals) mesh.setEnabled(true);
    },
  };
}
