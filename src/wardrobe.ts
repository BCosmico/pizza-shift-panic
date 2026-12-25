/**
 * What the courier wears: `wear` picks the wardrobe.glb nodes and the helmet for a look, and `createWardrobe` puts them
 * on every drawn body (riding, crash and title). Only types come from Babylon, so Node tests can load this.
 */
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { riderShapes, shapeBody, type Shape } from './riders.ts';
import { riderSkins } from './rider-skins.ts';
import { masked } from './outfits.ts';
import { createSwing, stepSwing, swingKinds, type SwingInput } from './wardrobe-motion.ts';
import { hairColors, hatColors } from './wardrobe-colors.ts';

/** Headgear ids that are a shape of their own (hat.ID). `cap` is Bianca's. */
export const hats: readonly string[] = Object.keys(hatColors);
/** These two are extra shapes worn over the helmet. */
const OVER_HELMET = ['dino', 'shark'];

export type Place = 'hair' | 'hairSwing' | 'face' | 'hat' | 'hatSwing' | 'back';
export const places: readonly Place[] = ['hair', 'hairSwing', 'face', 'hat', 'hatSwing', 'back'];

export interface Wear {
  rider: string;
  shape: Shape;
  /** Paint of the courier's Helmet node: the stock teal, the rider's own, or the headgear item's. Unset hides it. */
  helmet?: 'stock' | 'rider' | 'item';
  /** wardrobe.glb node names to show. */
  nodes: Partial<Record<Place, string>>;
}

/** What is drawn for a rider in this outfit and headgear. Unknown riders are Marco. */
export function wear({ rider, outfit, helmet }: { rider: string; outfit: string; helmet: string }): Wear {
  const id = Object.hasOwn(hairColors, rider) ? rider : 'marco';
  const painted = riderSkins[id]?.helmet ? 'rider' : 'stock';
  // The rider's own look: a helmet, Bianca's cap or just the hair.
  const own = helmet !== 'plain' ? helmet : id === 'marco' || painted === 'rider' ? 'plain' : id === 'bianca' ? 'cap' : 'none';
  const hat = hats.includes(own) ? own : undefined;
  // The dino and shark headgear wear their own painted helmet under the spikes or fin.
  const shell: Wear['helmet'] = own === 'none' || (hat && !OVER_HELMET.includes(hat)) ? undefined
    : own === 'plain' ? painted : own === 'bolt' ? 'stock' : 'item';
  const nodes: Wear['nodes'] = {};
  // Marco's head already carries what shows under a helmet, so his stays exactly as it was.
  if (own === 'none') nodes.hair = `hair.${id}`;
  else if (id !== 'marco' || !shell) nodes.hair = `hair.${id}.flat`;
  if (swingKinds[`hair.${id}.swing`]) nodes.hairSwing = `hair.${id}.swing`;
  // A mask covers the beard, and Santa's would cover the mask's eyes.
  if (!masked.includes(outfit)) {
    if (hat === 'santa') nodes.face = 'face.santa';
    else if (id === 'sal' || id === 'viggo') nodes.face = `face.${id}`;
  }
  if (hat) nodes.hat = `hat.${hat}`;
  if (hat && swingKinds[`hat.${hat}.swing`]) nodes.hatSwing = `hat.${hat}.swing`;
  // The dino outfit's spikes run down the jacket's back, whatever the headgear.
  if (outfit === 'dino') nodes.back = 'back.dino';
  return { rider: id, shape: riderShapes[id] ?? 'regular', helmet: shell, nodes };
}

/** One drawn courier. Head pieces hang from `head`, back pieces from `back`, both in the courier body mesh's space. */
export interface Figure {
  head: AbstractMesh;
  back: AbstractMesh;
  helmet: AbstractMesh;
  /** Body meshes this figure draws whose geometry no earlier figure shares. */
  bodies: AbstractMesh[];
  arms: AbstractMesh[];
}

const POSITION = 'position', NORMAL = 'normal';

/** Reshapes a mesh in place from the vertices it was loaded with. Normals follow the stretch. */
function reshaper(mesh: AbstractMesh) {
  const positions = Float32Array.from(mesh.getVerticesData(POSITION)!);
  const normals = Float32Array.from(mesh.getVerticesData(NORMAL)!);
  return (shape: Shape) => {
    const moved = shapeBody(positions, shape);
    const turned = Float32Array.from(normals);
    for (let i = 0; i < turned.length; i += 3) {
      const x = Math.abs(positions[i]) > 1e-4 ? moved[i] / positions[i] : 1;
      const z = Math.abs(positions[i + 2]) > 1e-4 ? moved[i + 2] / positions[i + 2] : 1;
      if (x === 1 && z === 1) continue;
      const nx = turned[i] / x, ny = turned[i + 1], nz = turned[i + 2] / z;
      const length = Math.hypot(nx, ny, nz) || 1;
      turned.set([nx / length, ny / length, nz / length], i);
    }
    mesh.setVerticesData(POSITION, moved, true);
    mesh.setVerticesData(NORMAL, turned, true);
    mesh.refreshBoundingInfo({});
  };
}

/**
 * Each figure gets one fixed mesh per place, and a look change swaps the geometry under them, so mesh, material and
 * geometry counts stay flat however often the player switches. `sources` are wardrobe.glb's meshes, which stay hidden;
 * `bodyAt` is where the courier's body mesh sits in their space.
 */
export function createWardrobe(sources: AbstractMesh[], material: Material, bodyAt: AbstractMesh['position']) {
  const byName = new Map(sources.map(mesh => {
    mesh.material = material;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return [mesh.name, mesh as Mesh];
  }));
  const home = bodyAt.clone();
  const back = byName.get('back.dino')!;
  const shapeBack = reshaper(back);
  const figures: { figure: Figure; holders: Record<Place, Mesh> }[] = [];
  const bodies: ((shape: Shape) => void)[] = [];
  const arms: { mesh: AbstractMesh; x: number; y: number }[] = [];
  const swings = { hairSwing: createSwing(), hatSwing: createSwing() };
  let worn: Wear | undefined;
  let shape: Shape = 'regular';

  function fit(holders: Record<Place, Mesh>, figure: Figure) {
    if (!worn) return;
    figure.helmet.isVisible = Boolean(worn.helmet);
    for (const place of places) {
      const holder = holders[place];
      const source = byName.get(worn.nodes[place] ?? '');
      holder.setEnabled(Boolean(source));
      if (!source) continue;
      source.geometry!.applyToMesh(holder);
      // One part spanning the new indices: the last shape's would cut this one short.
      holder.subdivide(1);
      source.position.subtractToRef(home, holder.position);
      holder.rotation.setAll(0);
      holder.refreshBoundingInfo({});
    }
  }

  function reshape(next: Shape) {
    if (next === shape) return;
    shape = next;
    for (const body of bodies) body(shape);
    shapeBack(shape);
    // The shoulders move with the jacket.
    for (const arm of arms) arm.mesh.position.x = shapeBody([arm.x, arm.y - home.y, 0], shape)[0];
  }

  function turn(holders: Record<Place, Mesh>) {
    for (const place of ['hairSwing', 'hatSwing'] as const) {
      const kind = swingKinds[worn?.nodes[place] ?? ''];
      if (!kind) continue;
      const { side, back: lift, spin } = swings[place];
      // The loader's frame is mirrored across x. Hanging parts and upright ones bend opposite ways about their hinge.
      const up = kind === 'feelers' ? -1 : 1;
      holders[place].rotation.set(lift * up, kind === 'rotor' ? spin : 0, -side * up);
    }
  }

  return {
    /** A mesh to wait for before the first picture: its shader is the one every piece uses. */
    sample: back as AbstractMesh,
    add(figure: Figure) {
      const holders = Object.fromEntries(places.map(place => {
        const holder = back.clone(`worn ${place}`, place === 'back' ? figure.back : figure.head, true);
        holder.rotationQuaternion = null;
        holder.isPickable = false;
        holder.setEnabled(false);
        return [place, holder];
      })) as Record<Place, Mesh>;
      for (const body of figure.bodies) {
        const next = reshaper(body);
        bodies.push(next);
        if (shape !== 'regular') next(shape);
      }
      for (const mesh of figure.arms) {
        const arm = { mesh, x: mesh.position.x, y: mesh.position.y };
        arms.push(arm);
        mesh.position.x = shapeBody([arm.x, arm.y - home.y, 0], shape)[0];
      }
      figures.push({ figure, holders });
      fit(holders, figure);
    },
    dress(next: Wear) {
      worn = next;
      Object.assign(swings.hairSwing, createSwing());
      Object.assign(swings.hatSwing, createSwing());
      reshape(next.shape);
      for (const { figure, holders } of figures) fit(holders, figure);
    },
    /** Swings the first figure's hinged parts. The others hold their rest pose. */
    move(input: SwingInput, dt: number, reduced: boolean) {
      for (const place of ['hairSwing', 'hatSwing'] as const) {
        const kind = swingKinds[worn?.nodes[place] ?? ''];
        if (kind) stepSwing(swings[place], kind, input, dt, reduced);
      }
      if (figures.length) turn(figures[0].holders);
    },
    rest() {
      Object.assign(swings.hairSwing, createSwing());
      Object.assign(swings.hatSwing, createSwing());
      if (figures.length) turn(figures[0].holders);
    },
    /** What the first figure has on, for tests. */
    inspect: () => ({ ...worn, swing: swings.hairSwing.back || swings.hatSwing.back || swings.hatSwing.spin }),
  };
}
