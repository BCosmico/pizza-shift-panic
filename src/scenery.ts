import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { SHOP, shopCell, WINDOW, windowCell, type Tile } from './city.ts';
import type { BeachAssets } from './beach.ts';
import { beachScenery } from './beach.ts';
import type { Sprites } from './effects.ts';
import type { MarketAssets } from './market.ts';
import { marketScenery } from './market.ts';
import type { Course, DistrictId, Ramp } from './stage.ts';
import { TRUCK_LEAD } from './stage.ts';

type Width = number | ((distance: number) => number);

/** The street-building helpers of one stretch (see `buildStretch` in world.ts), handed to each district's builder. */
export interface SceneryKit {
  scene: Scene;
  course: Course;
  root: TransformNode;
  /** World position of the stretch origin, for effects that draw in world space. */
  origin: Vector3;
  sprites: Sprites;
  market: MarketAssets;
  beach: BeachAssets;
  /** The stretch's seeded stream, shared with the lot loop so a district only changes what it draws. */
  random(): number;
  /** A static box merged into the stretch's facade batches. `cell` picks from the 'windows' and 'shop' atlases (city.ts). */
  facade(color: string, w: number, h: number, d: number, x: number, y: number, z: number, tile?: Tile, roll?: number,
    cell?: number): void;
  /** A free-standing box that is batched with the other scenery. */
  box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, parent?: TransformNode, tile?: Tile,
    cell?: number): Mesh;
  strip(name: string, from: number, to: number, left: Width, right: Width, paint: string, lift?: Width): void;
  material(color: string, tile?: Tile): StandardMaterial;
  /** Static meshes of this stretch: they are frozen once the stretch is complete. */
  staticMeshes: Mesh[];
  roadHeight(z: number): number;
  /** Lays a light pool on the road with `material` (an additive light material) and batches it. */
  glow(material: StandardMaterial, x: number, z: number, yaw?: number, widthScale?: number): void;
  streetlight: StandardMaterial;
  neon: readonly StandardMaterial[];
  baySide: number;
  truckRamp: Ramp | undefined;
  scrapeWall(x: number, from: number, to: number): void;
}

/** One building lot beside the road, with the numbers every builder uses. */
export interface Lot {
  /** The loop position the lot was cut from; `block` repeats every 9 m. */
  s: number;
  block: number;
  sign: -1 | 1;
  z: number;
  y: number;
  depth: number;
  width: number;
  height: number;
  /** Lateral position of the building line, and of the lot's centre and its street-facing wall. */
  wall: number;
  x: number;
  front: number;
  color: string;
  foundation: number;
}

export type LotBuilder = (kit: SceneryKit, lot: Lot) => void;
/** Called once per stretch after the lots. May return a per-frame update for effects such as steam and lantern glow. */
export type StreetBuilder = (kit: SceneryKit) => ((frame: SceneryFrame) => void) | void;

export interface SceneryFrame {
  distance: number;
  night: number;
  time: number;
  reducedMotion: boolean;
  /** Rain and snow amounts (0 to 1), already zero under reduced motion like the sky. */
  wet: number;
  frost: number;
}

export interface DistrictScenery {
  facades: readonly string[];
  /** The wall texture of a facade colour. One per colour, so variety never adds a material. */
  wallTile(color: string): Tile;
  /** Lot height; `sign` is the side of the road and `course` lets a district build one side low and open. */
  height(random: () => number, sign?: -1 | 1, course?: Course): number;
  lot: LotBuilder;
  street?: StreetBuilder;
  /** The land behind the buildings: a lawn or a paved yard, and the paint on its fence. */
  land: { kind: 'lawn' | 'yard'; color: string; fence: string };
  /** A side with its own land, which the district draws itself (the beach's sand and sea), and its ground colour. */
  open?(course: Course): { side: -1 | 1; color: string };
  /** True where a lot must be left out because the district builds something else there (e.g. a hotel bay). */
  reserved?(course: Course, sign: -1 | 1, z: number, depth: number): boolean;
}

const downtown: DistrictScenery = {
  facades: ['#d87864', '#90769e', '#e7aa7b', '#c95958', '#459293', '#efbe85'],
  land: { kind: 'lawn', color: '#8fce62', fence: '#ffffff' },
  wallTile: color => color === '#90769e' || color === '#efbe85' ? 'plaster' : color === '#c95958' || color === '#e7aa7b' ? 'bigBrick' : 'brick',
  height: random => 4 + random() * 15,
  lot(kit, { s, block, sign, z, y, depth, width, height, wall, x, front }) {
    const { facade, random, neon, streetlight, truckRamp } = kit;
    const panes = windowCell(block, sign);
    facade('#ffffff', 0.16, 2.15, depth - 1, front, y + 1.15, z, 'shop', 0, shopCell(block, sign));
    if (block % 2 === 0) facade('#433547', 0.25, 0.24, depth, front, y + 2.48, z);
    if ((block + sign) % 3 === 0) {
      const panel = wall - sign * 1.05;
      facade('#29263e', 2.12, 2.42, 0.3, panel, y + 4.65, z);
      facade('#ffffff', 1.85, 2.15, 0.32, panel, y + 4.65, z, block % 2 ? 'bolt' : 'disc');
      kit.glow(neon[Math.abs(block % 2)], wall - sign * 3.8, z, 0, 0.6);
    }
    // The short end faces the chase camera between neighbouring shops.
    facade('#bdcbdf', width * 0.74, 1.65, 0.1, x, y + 1.7, z - depth / 2, 'windows', 0, panes);
    if (truckRamp && Math.abs(z - truckRamp.lip) < TRUCK_LEAD + 25) kit.scrapeWall(wall, z - depth / 2, z + depth / 2);
    facade(height < 9 ? '#a4473b' : '#30283e', width + 0.25, 0.38, depth + 0.3, x, y + height - 0.45, z);
    for (let floor = 4; floor < height - 1.3; floor += 3.2) {
      facade('#bdcbdf', 0.15, 1.6, depth - 1.2, front, y + floor, z, 'windows', 0, panes);
      if (random() > 0.42) {
        facade('#ffffff', width * 0.74, 1.6, 0.1, x, y + floor, z - depth / 2, 'shop', 0, SHOP.lit);
      }
    }
    if ((s > 330 && s < 480) || random() > 0.75) {
      const awning = sign < 0 ? '#de5a52' : '#3f9f92';
      for (let i = 0; i < 6; i++) {
        facade(i % 2 ? '#ddc295' : awning, 2.4, 0.16, 0.66,
          wall - sign * 0.95, y + 2.6, z - 1.65 + i * 0.66, undefined, sign * 0.18);
      }
    }
    if (s % 3 === 0 && Math.floor(s / 9) % 4 === 0) {
      const pole = wall - sign * 2;
      facade('#433547', 0.13, 5.2, 0.13, pole, y + 2.6, z);
      facade('#433547', 0.42, 0.65, 0.42, pole, y + 0.32, z);
      facade('#433547', 1.48, 0.18, 0.52, pole - sign * 0.63, y + 5.3, z);
      facade('#ffce72', 1.18, 0.2, 0.44, pole - sign * 0.54, y + 5.12, z);
      kit.glow(streetlight, pole - sign * 3, z);
    }
  },
};

const docks: DistrictScenery = {
  facades: ['#23526b', '#396d7a', '#446581', '#27475c'],
  land: { kind: 'yard', color: '#7f9aa8', fence: '#b9dbe4' },
  wallTile: color => color === '#396d7a' ? 'bigBrick' : 'brick',
  height: random => 5 + random() * 4,
  lot(kit, { block, sign, z, y, depth, width, height, wall, x, front }) {
    const { facade, streetlight, truckRamp } = kit;
    // Ribbed warehouses, stacked shipping containers and quayside cranes.
    const paint = block % 2 ? '#f37540' : '#2ab9bc';
    facade('#30283e', .2, 3.8, depth - 1, front, y + 1.9, z, 'steel');
    facade('#64ffed', .3, .18, depth, front, y + 4, z);
    facade('#bdcbdf', width * .8, 1.15, .12, x, y + 3.5, z - depth / 2, 'windows', 0, WINDOW.blinds);
    if (block % 4 === 0) kit.glow(streetlight, wall - sign * 3.8, z);
    facade(paint, width + .2, .4, depth + .2, x, y + height - .45, z);
    if (block % 3 === 0) {
      for (let tier = 0; tier < 2; tier++) {
        facade(tier ? '#c75743' : paint, 2.2, 2, 5, wall - sign * 1.15, y + 1 + tier * 2, z, 'steel');
        facade('#ffe290', 2.2, .13, 5.1, wall - sign * 1.15, y + .25 + tier * 2, z);
      }
    }
    // A crane jib hangs across the street, where a Cloud Hop flies.
    const flight = kit.course.clouds;
    if ((block + sign) % 7 === 0 && !(flight && z > flight.ramp.lip - 16 && z < flight.landing + 6)) {
      const mast = wall + sign * 1.8;
      facade('#ff9b39', 1.2, 15, 1.2, mast, y + 7.5, z);
      facade('#ff9b39', 13, .8, .9, mast - sign * 3, y + 13, z);
      facade('#29263e', 2.8, 2.1, 2, mast - sign * 1.5, y + 11.6, z, 'windows');
      for (const cable of [-.6, .6]) facade('#30283e', .08, 3, .08, mast - sign * 8 + cable, y + 11.5, z);
      facade(paint, 3.3, 1.5, 1.7, mast - sign * 8, y + 9.6, z, 'steel');
    }
    if (truckRamp) kit.scrapeWall(wall, z - depth / 2, z + depth / 2);
  },
};

/** One builder per district, all with the same signature. */
export const SCENERY: Record<DistrictId, DistrictScenery> = {
  downtown,
  'port-electric': docks,
  'night-market': marketScenery,
  'beach-boulevard': beachScenery,
};
