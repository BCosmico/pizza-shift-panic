import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import busUrl from './assets/city-bus.glb?url';
import taxiUrl from './assets/city-taxi.glb?url';
import vanUrl from './assets/crossing-van.glb?url';
import coralVanUrl from './assets/crossing-van-coral.glb?url';
import tealVanUrl from './assets/crossing-van-teal.glb?url';
import cartUrl from './assets/utility-cart.glb?url';
import tealHatchUrl from './assets/event-hatch-teal.glb?url';
import pinkHatchUrl from './assets/event-hatch-pink.glb?url';
import goldHatchUrl from './assets/event-hatch-gold.glb?url';
import truckUrl from './assets/oncoming-truck.glb?url';
import helicopterUrl from './assets/cargo-helicopter.glb?url';
import containerUrl from './assets/shipping-container.glb?url';
import dumpsterUrl from './assets/dumpster.glb?url';
import stallUrl from './assets/market-stall.glb?url';
import tourBusUrl from './assets/tour-bus.glb?url';
import craneUrl from './assets/wrecking-crane.glb?url';
import facadeUrl from './assets/breakaway-facade.glb?url';
import rubbleUrl from './assets/rubble-pile.glb?url';
import crushedTaxiUrl from './assets/crushed-taxi.glb?url';
import type { Hazard } from './stage.ts';

// Exported half-extents and lamp positions in model units.
const shapes = {
  taxi: { url: taxiUrl, width: 1.47, length: 2.71, lamps: [0.92, 2.65] as const },
  hatch: { width: 1.445, length: 2.722, lamps: [0.94, 2.66] as const },
  van: { url: vanUrl, width: 1.56, length: 2.82, lamps: [0.96, 2.78] as const },
  cart: { url: cartUrl, width: 1.09, length: 1.785, lamps: undefined },
};
const paintVariants = new Map([
  ['#f97756', { ...shapes.van, url: coralVanUrl }], ['#4fe5cc', { ...shapes.van, url: tealVanUrl }],
  ['#52d3b9', { ...shapes.hatch, url: tealHatchUrl }], ['#ef72a1', { ...shapes.hatch, url: pinkHatchUrl }],
  ['#ffbc57', { ...shapes.hatch, url: goldHatchUrl }],
]);
const urls = [busUrl, taxiUrl, vanUrl, cartUrl, truckUrl, helicopterUrl, containerUrl, dumpsterUrl, stallUrl, tourBusUrl, craneUrl, facadeUrl, rubbleUrl, crushedTaxiUrl, ...Array.from(paintVariants.values(), ({ url }) => url)];

export async function loadVehicles(scene: Scene) {
  const templates = new Map(await Promise.all(urls.map(async (url) => {
    const { meshes } = await ImportMeshAsync(url, scene, { pluginExtension: '.glb' });
    const template = meshes[0];
    template.setEnabled(false);
    for (const mesh of meshes) mesh.isPickable = false;
    return [url, template] as const;
  })));

  function mount(url: string, parent: TransformNode) {
    const model = templates.get(url)!.clone(`${parent.name} model`, parent)!;
    model.setEnabled(true);
    return model;
  }

  /** Event props keep their named parts (rotors, beacon) as clone children; find them by suffix. */
  function part(model: TransformNode, name: string) {
    const node = model.getDescendants(false, (child) => child.name.endsWith(name))[0] as TransformNode | undefined;
    if (!node) throw new Error(`Missing model part ${name}`);
    return node;
  }

  return {
    /** Origin at the cargo hook; nose toward +Z. */
    mountHelicopter(parent: TransformNode) {
      const model = mount(helicopterUrl, parent);
      return { model, rotor: part(model, 'Main rotor'), tail: part(model, 'Tail rotor') };
    },
    /** Origin at the base centre, 6 long along X, 2.9 high; sling apex 5.6 up. */
    mountContainer(parent: TransformNode) {
      const model = mount(containerUrl, parent);
      return { model, light: part(model, 'Warning light') };
    },
    mountDumpster(parent: TransformNode) {
      mount(dumpsterUrl, parent);
    },
    mountStall(parent: TransformNode) {
      mount(stallUrl, parent);
    },
    mountBus(parent: TransformNode) {
      mount(busUrl, parent);
    },
    /** Beach Boulevard open-top tour bus: origin at ground level in the middle of its 2.6 x 11 m footprint, nose toward +Z.
     * `Indicator.L` and `Indicator.R` are the blinking lamp nodes; callers pick the one toward the road. */
    mountTourBus(parent: TransformNode) {
      const model = mount(tourBusUrl, parent);
      return { model, left: part(model, 'Indicator.L'), right: part(model, 'Indicator.R') };
    },
    /** Wrecking Ball crawler crane (art/wrecking-ball/build_models.py). Unit-size `Mast` (1 m tall), `Boom` and `Cable`
     * (1 m along +Z) are stretched by the caller; `Wrecking ball` has its origin at the ball centre (radius 2). */
    mountCrane(parent: TransformNode) {
      const model = mount(craneUrl, parent);
      return { model, base: part(model, 'Crawler base'), mast: part(model, 'Mast'), boom: part(model, 'Boom'),
        cable: part(model, 'Cable'), ball: part(model, 'Wrecking ball') };
    },
    /** Origin at the ground centre of the front face (looks toward +Z). `Piece 01` to `Piece 12` break away from it. */
    mountFacade(parent: TransformNode) {
      const model = mount(facadeUrl, parent);
      const pieces = Array.from({ length: 12 }, (_, i) => part(model, `Piece ${String(i + 1).padStart(2, '0')}`));
      return { model, pieces, top: part(model, 'Debris top') };
    },
    mountRubble(parent: TransformNode) {
      mount(rubbleUrl, parent);
    },
    mountCrushedTaxi(parent: TransformNode) {
      mount(crushedTaxiUrl, parent);
    },
    mountTruck(parent: TransformNode) {
      mount(truckUrl, parent);
    },
    mountHazard(hazard: Hazard, parent: TransformNode) {
      if (hazard.kind !== 'taxi' && hazard.kind !== 'van' && hazard.kind !== 'cart') return;
      const shape = (hazard.paint && paintVariants.get(hazard.paint)) || shapes[hazard.kind];
      const model = mount(shape.url, parent);
      const widthScale = hazard.width / shape.width;
      const lengthScale = hazard.length / shape.length;
      model.scaling.x *= widthScale;
      model.scaling.z *= lengthScale;
      if (shape.lamps) {
        return { lateral: shape.lamps[0] * widthScale, front: shape.lamps[1] * lengthScale };
      }
    },
  };
}
