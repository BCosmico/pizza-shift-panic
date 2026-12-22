import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { FX } from './effects.ts';
import type { Sprites } from './effects.ts';
import { clamp, CRANE_REST, craneBall } from './stage.ts';
import type { Course } from './stage.ts';
import type { loadVehicles } from './vehicles.ts';

type Material = (color: string) => StandardMaterial;

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** The crane base stands this far past the road edge, behind the facade, on the cleared demolition lot. */
const BASE_OUT = 14;
/** The facade front stands just past the sidewalk, where the building line would be. */
const FACADE_OUT = 3.4;
/** The ball strikes the facade this far ahead of each pass, exactly when the real swing begins (`CRANE_APPROACH`). */
const BREAK_AHEAD = 22;
/** Before the strike the ball is hauled back over the road (`PULL` m from its parked spot, `LIFT` m higher), then released. */
const WIND_UP = 30;
const WIND_APEX = 12;
const PULL = 6.5;
const LIFT = 2.5;
const BREAK_LENGTH = 9;
const DEBRIS_FRAMES = [FX.plank, FX.glint, FX.scrap];
/** Crawler base height at which the mast starts (the top of the body). */
const MAST_START = 1.6;

/**
 * Wrecking Ball: a crawler crane on the demolition lot swings its ball across one half of the street per pass. Before each
 * pass the ball is hauled back, swings out into a pastel facade on the lot, which breaks it away over a parked taxi, and then
 * swings on across the lane. The wind-up, facade and car are
 * scenery: the simulation only knows the ball pose from `craneBall`.
 */
export function buildCrane(scene: Scene, root: TransformNode, course: Course,
  event: NonNullable<Course['crane']>, vehicles: Awaited<ReturnType<typeof loadVehicles>>, sprites: Sprites,
  material: Material) {
  const { center, elevation, roadWidth } = course;
  const { side, warning, passes, radius, recover } = event;
  const owned: StandardMaterial[] = [];
  const textures: DynamicTexture[] = [];
  root.onDisposeObservable.addOnce(() => {
    owned.forEach(mat => mat.dispose());
    textures.forEach(texture => texture.dispose());
  });
  function node(name: string, parent: TransformNode = root) {
    const group = new TransformNode(name, scene);
    group.parent = parent;
    return group;
  }
  function paint(name: string, color: string, alpha: number) {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = Color3.FromHexString(color).scale(0.5);
    mat.specularColor = Color3.Black();
    mat.alpha = alpha;
    owned.push(mat);
    return mat;
  }
  function bar(mat: StandardMaterial, width: number, depth: number, x: number, z: number, parent: TransformNode) {
    const mesh: Mesh = CreateBox('crane marking', { width, height: 0.04, depth }, scene);
    mesh.material = mat;
    mesh.position.set(x, 0, z);
    mesh.parent = parent;
    mesh.isPickable = false;
    return mesh;
  }
  /**
   * Imported GLB parts live in the model root's own frame (the loader mirrors it). Map a point or direction given in
   * `space` (a node of ours) into that frame, so parts can be placed and aimed by plain scene coordinates.
   */
  function frame(space: TransformNode, model: TransformNode) {
    const toModel = new Matrix();
    const refresh = () => {
      space.computeWorldMatrix(true);
      model.computeWorldMatrix(true);
      space.getWorldMatrix().multiplyToRef(model.getWorldMatrix().clone().invert(), toModel);
    };
    return {
      refresh,
      point: (v: Vector3) => Vector3.TransformCoordinates(v, toModel),
      direction: (v: Vector3) => Vector3.TransformNormal(v, toModel),
    };
  }

  // --- The crawler crane: base, mast, boom and cable are stretched and re-aimed each frame; the ball hangs from the cable. ---
  const group = node('wrecking ball');
  group.setEnabled(false);
  const rig = vehicles.mountCrane(group);
  const toRig = frame(group, rig.model);
  const standAt = new Vector3();
  const mastTop = new Vector3();
  const tip = new Vector3();
  const centre = new Vector3();
  const hang = new Vector3();
  /** Stretch a unit-length part from a to b (given in group space). */
  function span(part: TransformNode, a: Vector3, b: Vector3) {
    const local = toRig.point(a);
    part.position.copyFrom(local);
    part.scaling.z = Vector3.Distance(a, b);
    part.lookAt(toRig.point(b));
  }

  // --- Swing shadow (a soft disc) and the same lane markers as the helicopter's landing zone. ---
  const shadowTexture = new DynamicTexture('crane shadow', 64, scene, false);
  textures.push(shadowTexture);
  {
    const ctx = shadowTexture.getContext();
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.75)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    shadowTexture.hasAlpha = true;
    shadowTexture.update();
  }
  const shadowMat = new StandardMaterial('crane shadow', scene);
  shadowMat.diffuseTexture = shadowTexture;
  shadowMat.useAlphaFromDiffuseTexture = true;
  shadowMat.diffuseColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.specularColor = Color3.Black();
  shadowMat.backFaceCulling = false;
  owned.push(shadowMat);
  const shadow = CreateGround('wrecking shadow', { width: 1, height: 1 }, scene);
  shadow.material = shadowMat;
  shadow.parent = group;
  shadow.isPickable = false;

  const red = paint('crane danger', '#ff3927', 1);
  const white = paint('crane cross', '#fff2d6', 1);
  const markers = passes.map(pass => {
    const marker = node('crane landing zone', group);
    marker.setEnabled(false);
    // The red outline is the ball's real reach, from just past the center line to the far edge of the swing; the
    // white X sits in the middle, as on the helicopter's landing zone.
    const halfWidth = 2.2;
    const halfDepth = 8;
    const middle = pass.side * 2.1;
    const z = pass.distance - 2;
    marker.position.set(center(z) + middle, elevation(z) + 0.09, z);
    marker.rotation.x = -Math.atan((elevation(z + 1) - elevation(z - 1)) / 2);
    for (const sign of [-1, 1]) {
      bar(red, halfWidth * 2, 0.32, 0, sign * halfDepth, marker);
      bar(red, 0.28, halfDepth * 2, sign * halfWidth, 0, marker);
      bar(white, 5.4, 0.36, 0, 0, marker).rotation.y = sign * 0.78;
    }
    return marker;
  });

  // --- Demolition: one facade per pass, with a parked taxi it falls on. ---
  type Wreck = (distance: number, time: number, reduced: boolean) => void;
  const demolitions = passes.map((pass, index) => {
    const z = pass.distance;
    const frontX = center(z) + side * (roadWidth(z) + FACADE_OUT);
    const wreckY = elevation(z);
    const strike = z - BREAK_AHEAD;
    const base = node(`demolition ${index}`);
    base.setEnabled(false);
    const front = node('facade', base);
    front.position.set(frontX, wreckY, z);
    // The model's front looks toward +Z; turn it to face the road.
    front.rotation.y = -side * Math.PI / 2;
    const { model, pieces, top } = vehicles.mountFacade(front);
    const toFacade = frame(base, model);
    const rest = [...pieces, top].map(part => part.position.clone());
    const rubble = node('demolition rubble', base);
    rubble.position.set(frontX - side * 1.9, wreckY, z);
    rubble.rotation.y = -side * Math.PI / 2 + 0.2;
    vehicles.mountRubble(rubble);
    const intact = node('parked taxi', base);
    intact.position.set(center(z) + side * (roadWidth(z) + 1.75), wreckY, z + 0.4);
    intact.rotation.y = side * 0.04;
    vehicles.mountHazard({ kind: 'taxi', width: 1.45, length: 2.72, offset: 0, distance: 0 }, intact);
    const crushed = node('crushed taxi', base);
    crushed.position.copyFrom(intact.position);
    crushed.rotation.y = intact.rotation.y;
    vehicles.mountCrushedTaxi(crushed);
    const progress = (distance: number) => clamp((distance - strike) / BREAK_LENGTH, 0, 1.4);
    const velocity = (k: number) => new Vector3(-side * (3 + k % 4 * 1.2), 5 + (k * 7) % 5 * 0.9, ((k % 4) - 1.5) * 2.4);
    const spin = Quaternion.Identity();
    const toward = new Vector3();
    const wreck: Wreck = (distance, time, reduced) => {
      const near = z - distance < 170 && z - distance > -30;
      base.setEnabled(near);
      if (!near) return;
      const p = progress(distance);
      toFacade.refresh();
      [...pieces, top].forEach((part, k) => {
        const u = reduced ? Math.min(p, 0.35) * 1.4 : p * 2.2;
        const v = velocity(k);
        toward.set(v.x * u * 0.6, Math.max(0, v.y * u - 6 * u * u), v.z * u * 0.6);
        const local = toFacade.direction(toward);
        part.position.set(rest[k].x + local.x, rest[k].y + local.y, rest[k].z + local.z);
        Quaternion.RotationYawPitchRollToRef(u * 3 * (k % 2 ? 1 : -1), u * (k % 3 + 1), u * 4, spin);
        part.rotationQuaternion = reduced ? Quaternion.Identity() : spin.clone();
        part.setEnabled(p < 1.1);
      });
      top.setEnabled(p < 0.3);
      rubble.setEnabled(p > 0.25);
      intact.setEnabled(p < 0.3);
      crushed.setEnabled(p >= 0.3);
      if (p > 0 && p < 1.2 && !reduced) {
        for (let k = 0; k < 6; k++) {
          const age = clamp(p - k * 0.04, 0, 1.2);
          if (age <= 0) continue;
          const spread = age * (3 + k % 3 * 2);
          sprites.add(FX.dust + Math.min(2, Math.floor(age * 3)), root.position.x + frontX - side * spread * 0.6,
            root.position.y + wreckY + 1.2 + age * (2.5 + k % 3), root.position.z + z + Math.cos(k * 2.1) * spread,
            2.4 + age * 4, 0.9 * (1 - age / 1.2));
          if (k < 3) sprites.add(DEBRIS_FRAMES[k], root.position.x + frontX - side * spread * 0.9,
            root.position.y + wreckY + 2 + age * 6 - age * age * 9, root.position.z + z + age * (3 + k * 2), 0.9, 1 - age / 1.2, age * 9);
        }
      }
      void time;
    };
    // How far the ball must lunge past its parked position to meet the facade front.
    const frontOffset = side * (roadWidth(z) + FACADE_OUT);
    const lunge = Math.max(0, (Math.abs(frontOffset) - radius + 0.8) - CRANE_REST);
    return { wreck, strike, lunge };
  });

  /**
   * Scenery-only motion before each strike, in metres outward from the road: the ball is hauled back over the road, swings
   * out into the facade and lodges in it for an instant, then the real swing carries it across the lane. Collisions never
   * see this: the simulated ball stays parked beside the road until the strike.
   */
  const windUp = (distance: number) => demolitions.reduce((best, { strike, lunge }) => {
    const apex = strike - WIND_APEX;
    const release = clamp((distance - apex) / WIND_APEX, 0, 1);
    const haul = smooth(strike - WIND_UP, apex, distance) * (1 - release * release);
    const hit = lunge * smooth(strike - 3, strike, distance) * (1 - smooth(strike, strike + 4, distance));
    return { out: best.out + hit - PULL * haul, lift: best.lift + LIFT * haul };
  }, { out: 0, lift: 0 });

  function update(distance: number, time = 0, reduced = false) {
    for (const { wreck } of demolitions) wreck(distance, time, reduced);
    const visible = distance > passes[0].distance - 170 && distance < recover + 30;
    group.setEnabled(visible);
    if (!visible) return;
    const pose = craneBall(event, distance);
    const z = pose.distance;
    const swing = reduced ? { out: 0, lift: 0 } : windUp(distance);
    const offset = pose.offset + side * swing.out;
    const height = pose.height + swing.lift;
    const across = Math.min(Math.abs(offset - event.pivot), event.cable);
    const pivotHeight = height + Math.sqrt(event.cable ** 2 - across ** 2);
    toRig.refresh();
    // The base stands on the cleared lot behind the facade, rolling with the ball between passes.
    const standX = center(z) + side * (roadWidth(z) + BASE_OUT);
    standAt.set(standX, elevation(z), z);
    rig.base.position.copyFrom(toRig.point(standAt));
    mastTop.set(standX, elevation(z) + pivotHeight, z);
    rig.mast.position.copyFrom(toRig.point(standAt.add(new Vector3(0, MAST_START, 0))));
    rig.mast.scaling.y = pivotHeight - MAST_START;
    const bz = pose.distance;
    centre.set(center(bz) + offset, elevation(bz) + height, bz);
    tip.set(center(bz) + event.pivot, elevation(bz) + pivotHeight, bz);
    rig.ball.position.copyFrom(toRig.point(centre));
    span(rig.boom, mastTop, tip);
    hang.copyFrom(centre);
    hang.y += radius + 0.5;
    span(rig.cable, tip, hang);
    // The shadow stays under the ball, tighter and darker the lower it swings.
    const low = 1 - clamp((height - radius) / 5, 0, 1);
    shadow.setEnabled(low > 0.001);
    shadow.position.set(centre.x, elevation(bz) + 0.06, bz);
    const size = radius * 2.2 * (0.7 + 0.8 * low);
    shadow.scaling.set(size, 1, size);
    shadowMat.alpha = 0.15 + 0.5 * low;
    const showMarkers = distance >= warning && distance < recover;
    markers.forEach((marker, i) => marker.setEnabled(showMarkers && i === pose.index));
  }
  update(-1000);
  return { update };
}
