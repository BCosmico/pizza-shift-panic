/**
 * What the courier wears: `wear` picks the heads.glb and wardrobe.glb nodes and the helmet for a look, and
 * `createWardrobe` puts them on every drawn body (riding, crash and title). Only types come from Babylon, so Node tests can load this.
 */
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { riderShapes, shapeBody, type Shape } from './riders.ts';
import { riderSkins } from './rider-skins.ts';
import { masked } from './outfits.ts';
import { createSwing, stepSwing, swingKinds, type SwingInput } from './wardrobe-motion.ts';
import { hatColors } from './wardrobe-colors.ts';
import { headNode, type Expression } from './expression.ts';

/** Headgear ids that are a shape of their own (hat.ID). `cap` is Bianca's. */
export const hats: readonly string[] = Object.keys(hatColors);
/** These two are extra shapes worn over the helmet. */
const OVER_HELMET = ['dino', 'shark'];

/** `face` is a beard or the ninja's cloth. */
export type Place = 'head' | 'ears' | 'hair' | 'hairSwing' | 'face' | 'hat' | 'hatSwing' | 'back';
export const places: readonly Place[] = ['head', 'ears', 'hair', 'hairSwing', 'face', 'hat', 'hatSwing', 'back'];
/** Masked outfits with a head of their own. The ninja's cloth goes over the rider's face instead. */
const MASK_HEADS = ['bones', 'astro', 'robot'];
/** Their own hair covers their ears. */
const COVERED_EARS = ['bianca', 'viggo'];

export interface Wear {
  rider: string;
  shape: Shape;
  /** Paint of the courier's Helmet node: the stock teal, the rider's own, or the headgear item's. Unset hides it. */
  helmet?: 'stock' | 'rider' | 'item';
  /** heads.glb and wardrobe.glb node names to show. `head` is the smirk (expression.ts has the others). */
  nodes: Partial<Record<Place, string>>;
}

/** What is drawn for a rider in this outfit and headgear. Unknown riders are Marco. */
export function wear({ rider, outfit, helmet }: { rider: string; outfit: string; helmet: string }): Wear {
  const id = Object.hasOwn(riderShapes, rider) ? rider : 'marco';
  const painted = riderSkins[id]?.helmet ? 'rider' : 'stock';
  // The rider's own look: a helmet, Bianca's cap or just the hair.
  const own = helmet !== 'plain' ? helmet : id === 'marco' || painted === 'rider' ? 'plain' : id === 'bianca' ? 'cap' : 'none';
  const hat = hats.includes(own) ? own : undefined;
  // The dino and shark headgear wear their own painted helmet under the spikes or fin.
  const shell: Wear['helmet'] = own === 'none' || (hat && !OVER_HELMET.includes(hat)) ? undefined
    : own === 'plain' ? painted : own === 'bolt' ? 'stock' : 'item';
  const masks = MASK_HEADS.includes(outfit);
  const nodes: Wear['nodes'] = { head: `head.${masks ? outfit : id}` };
  const bare = own === 'none';
  // Ears would come through a helmet.
  if (!shell && !masks && !(bare && COVERED_EARS.includes(id))) nodes.ears = `ears.${id}`;
  // A masked head in a helmet shows no hair, so a skeleton has no sideburns.
  const hairless = masks && shell !== undefined;
  if (!hairless) nodes.hair = bare ? `hair.${id}` : `hair.${id}.flat`;
  if (!hairless && swingKinds[`hair.${id}.swing`]) nodes.hairSwing = `hair.${id}.swing`;
  // A mask covers the beard, and Santa's would cover the mask.
  if (outfit === 'ninja') nodes.face = 'mask.ninja';
  else if (!masked.includes(outfit)) {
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
  head: TransformNode;
  back: AbstractMesh;
  helmet: AbstractMesh;
  /** Body meshes this figure draws whose geometry no earlier figure shares. */
  bodies: AbstractMesh[];
  arms: AbstractMesh[];
  /** The face it starts with: the smirk when unset. */
  expression?: Expression;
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
 * geometry counts stay flat however often the player switches. `sources` are wardrobe.glb's meshes, which take the coat's
 * `material`, and `heads` those of heads.glb, which keep their own. Both stay hidden. `bodyAt` is where the courier's body
 * mesh sits in their space.
 */
export function createWardrobe(sources: AbstractMesh[], heads: AbstractMesh[], material: Material, bodyAt: AbstractMesh['position']) {
  for (const mesh of sources) mesh.material = material;
  const byName = new Map([...sources, ...heads].map(mesh => {
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return [mesh.name, mesh as Mesh];
  }));
  const home = bodyAt.clone();
  const back = byName.get('back.dino')!;
  const anyHead = byName.get('head.marco')!;
  const shapeBack = reshaper(back);
  const figures: { figure: Figure; holders: Record<Place, Mesh> }[] = [];
  const bodies: ((shape: Shape) => void)[] = [];
  const arms: { mesh: AbstractMesh; x: number; y: number }[] = [];
  const swings = { hairSwing: createSwing(), hatSwing: createSwing() };
  let worn: Wear | undefined;
  const faces = new Map<Figure, Expression>();
  let shape: Shape = 'regular';

  function fit(holders: Record<Place, Mesh>, figure: Figure) {
    if (!worn) return;
    figure.helmet.isVisible = Boolean(worn.helmet);
    for (const place of places) {
      const node = worn.nodes[place];
      put(holders[place], place === 'head' && node ? headNode(node, faces.get(figure)!) : node);
    }
  }

  function put(holder: Mesh, node = '') {
    const source = byName.get(node);
    holder.setEnabled(Boolean(source));
    if (!source) return;
    holder.material = source.material;
    source.geometry!.applyToMesh(holder);
    // One part spanning the new indices: the last shape's would cut this one short.
    holder.subdivide(1);
    source.position.subtractToRef(home, holder.position);
    holder.rotation.setAll(0);
    holder.refreshBoundingInfo({});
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
    /** Meshes to wait for before the first picture: every piece uses one of their shaders. */
    samples: [back, anyHead] as AbstractMesh[],
    add(figure: Figure) {
      const holders = Object.fromEntries(places.map(place => {
        // Hats and beards share a place with pieces of the other file, so `put` sets the material too.
        const holder = (place === 'head' ? anyHead : back).clone(`worn ${place}`, place === 'back' ? figure.back : figure.head, true);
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
      faces.set(figure, figure.expression ?? 'smirk');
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
    /** Changes the riding courier's face. The crash and title ones keep theirs. */
    express(face: Expression) {
      const { figure, holders } = figures[0];
      if (faces.get(figure) === face) return;
      faces.set(figure, face);
      if (worn?.nodes.head) put(holders.head, headNode(worn.nodes.head, face));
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
    inspect: () => ({ ...worn, expression: figures.length ? faces.get(figures[0].figure) : undefined, swing: swings.hairSwing.back || swings.hatSwing.back || swings.hatSwing.spin }),
  };
}
