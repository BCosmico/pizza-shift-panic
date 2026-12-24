import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { FX } from './effects.ts';
import type { Sprites } from './effects.ts';
import type { Run, Touchdown } from './game.ts';
import { createLandingFx, landingStyle } from './landing-fx.ts';
import { createSkidMesh } from './skid-mesh.ts';
import { DECK_LIFT, inConnector, onBayPad, ROAD_LIFT } from './skid-marks.ts';
import { cornerSlip, RIBBON_SLIP } from './speed-feel.ts';
import type { Course } from './stage.ts';
import {
  createEdge, createPack, createSpring, createTouchdownTracker, hitSpring, packLanding, packRattle, packTakeoff, resetPack, resetSpring,
  seamsCrossed, stepPack, stepSpring, thumpOffset, thumpSize,
} from './suspension.ts';

/** Rear tyre contact in the rider rig's own frame (the GLB's rear axle sits at z = -0.82). */
const REAR_CONTACT = new Vector3(0, 0.02, -0.82);
/** Touchdowns at least this hard (downward m/s) leave a short tyre mark. */
const MARK_IMPACT = 3;

export interface ContactStretch { origin: Vector3; course: Course }

/**
 * Presentation of weight and road contact, driven by the fixed-step touchdown record. world.ts calls `body` before the
 * rider's matrix is built, `pack` once the delivery box has been decided and `effects` where the old landing dust was.
 * Everything runs on elapsed render time; nothing here reads or writes the simulation.
 */
export function createScooterContact(scene: Scene, sprites: Sprites, rider: TransformNode, pack: TransformNode, wheels: TransformNode[]) {
  const spring = createSpring();
  const rack = createPack();
  const tracker = createTouchdownTracker();
  const takeoff = createEdge();
  const landing = createLandingFx(sprites, FX);
  const marks = createSkidMesh(scene);
  const packBase = pack.position.clone();
  const wheelBase = wheels.map(wheel => wheel.position.clone());
  const inverse = new Matrix();
  const lift = new Vector3();
  const rear = new Vector3();
  let lastRun: Run | undefined;
  let lastDistance = 0;
  let landed: Touchdown | undefined;
  let rain = 0;
  let thumpAge = Infinity;
  let thump = 0;
  let drop = 0;
  let seams = 0;
  let packDirty = false;
  let wheelsDirty = false;

  function reset() {
    resetSpring(spring);
    resetPack(rack);
    landing.clear();
    marks.reset();
    landed = undefined;
    seams = 0;
    thumpAge = Infinity;
    thump = drop = 0;
  }

  function restorePack() {
    if (!packDirty) return;
    pack.position.copyFrom(packBase);
    pack.rotation.set(0, 0, 0);
    packDirty = false;
  }

  return {
    /** The atmosphere's rain wetness (0 to 1) from the latest frame. A dry road only turns to spray while it is high. */
    setRain(wet: number) { rain = wet; },
    /** Visible state for tests and debugging. */
    inspect: () => ({ spring: spring.offset, pack: { ...rack }, particles: landing.active, marks: marks.ribbon.live, meshes: 1, thump: drop, dust: landing.trail,
      rider: { x: rider.absolutePosition.x, y: rider.absolutePosition.y, z: rider.absolutePosition.z } }),
    /** A knock from the opening shots: dips the body and bounces the box without a touchdown. */
    knock(impact: number) {
      hitSpring(spring, impact);
      packLanding(rack, impact);
    },
    /** True on the drawn frame that consumed a touchdown. */
    get touchedDown() { return landed !== undefined; },
    /** Chase-camera drop for this frame in metres (<= 0): the touchdown thump. */
    get cameraDrop() { return drop; },
    /**
     * Before the rider's world matrix: consume the touchdown once and dip the sprung body. `free` is false while a
     * crash, fall or garage preview owns the rider, and reduced motion never oscillates the body.
     */
    body(run: Run, delta: number, free: boolean, reduced: boolean) {
      if (run !== lastRun) {
        lastRun = run;
        reset();
      }
      const dt = Math.min(delta, 0.1);
      landed = tracker(run);
      if (landed && free && !reduced) {
        hitSpring(spring, landed.impact);
        thumpAge = 0;
        thump = thumpSize(landed.impact);
      } else if (thumpAge !== Infinity) thumpAge += dt;
      if (reduced || thumpAge >= 1) thumpAge = Infinity;
      drop = thumpAge === Infinity ? 0 : thumpOffset(thumpAge, thump);
      if (free && !reduced) rider.position.y = stepSpring(spring, dt);
      else {
        resetSpring(spring);
        rider.position.y = 0;
      }
    },
    /** The pizza box on its rack. `free` is false whenever the loose pizza, the delivery toss, a crash or the garage preview owns it. */
    pack(run: Run, delta: number, free: boolean, reduced: boolean, distance: number, offset: number, course: Course) {
      const dt = Math.min(delta, 0.1);
      const lifted = takeoff(run, run.airHeight > 0);
      const roof = course.rooftop?.ramp;
      const crossed = seamsCrossed(roof ? [...course.ramps, roof] : course.ramps, offset, lastDistance, distance);
      lastDistance = distance;
      if (!free || reduced) {
        restorePack();
        resetPack(rack);
        return;
      }
      if (lifted) packTakeoff(rack);
      if (landed) packLanding(rack, landed.impact);
      for (let i = 0; i < crossed; i++) packRattle(rack, ++seams % 2 ? 1 : -1);
      stepPack(rack, dt);
      pack.position.set(packBase.x, packBase.y + rack.y, packBase.z);
      pack.rotation.set(rack.tilt, 0, 0);
      packDirty = rack.y !== 0 || rack.tilt !== 0;
    },
    /**
     * Landing dust, spray or sparks, a hard-landing tyre mark and the skid ribbon. Keeps the wheels on the deck while the body dips.
     * `pose` is the rider's world matrix, `height` the deck the bike rides on, `surfaceHeight` the rider height used by the skid sparks.
     */
    effects(run: Run, delta: number, f: {
      reduced: boolean; hidden: boolean; stretch: ContactStretch; pose: Matrix;
      distance: number; offset: number; height: number; surfaceHeight: number; speed: number;
    }) {
      const dt = Math.min(delta, 0.1);
      const { origin, course } = f.stretch;
      const { center, elevation } = course;
      // Unsprung wheels: the world position stays put while the body above them moves.
      const compress = -rider.position.y;
      if (compress !== 0 || wheelsDirty) {
        const parent = wheels[0]?.parent as TransformNode | null;
        if (parent) {
          parent.computeWorldMatrix(true);
          parent.getWorldMatrix().invertToRef(inverse);
          Vector3.TransformNormalFromFloatsToRef(0, compress, 0, inverse, lift);
          wheels.forEach((wheel, i) => wheel.position.copyFrom(wheelBase[i]).addInPlace(lift));
          wheelsDirty = compress !== 0;
        }
      }
      // Travel per metre of course distance: distance runs along z and the centre line drifts in x, so the scooter moves
      // (slope, 1). Landing bursts are carried along it; the drawn yaw also carries the steering lean, so it is not used here.
      const slope = center(f.distance + 1) - center(f.distance);
      const heading = Math.atan2(slope, 1);
      const sideX = Math.cos(heading), sideZ = -Math.sin(heading);
      const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
      if (landed && !f.hidden) {
        const here = landed.section === course.section;
        const d = here ? landed.distance : f.distance;
        const cx = origin.x + center(d) + (here ? landed.offset : f.offset);
        const cz = origin.z + d;
        const cy = origin.y + elevation(d) + (here ? landed.deck : f.height);
        if (!f.reduced) landing.spawn(landingStyle(landed, rain), landed.impact, cx, cy + 0.04, cz, sideX, sideZ, slope, 1, f.speed);
        const rearX = cx - forwardX * 0.82, rearZ = cz - forwardZ * 0.82;
        const rearDistance = rearZ - origin.z;
        const hard = landed.impact >= MARK_IMPACT && landed.surface !== 'wet' && landed.surface !== 'metal';
        if (hard && !inConnector(rearDistance) && !onBayPad(rearDistance, rearX - origin.x - center(rearDistance), course.deliveryOffset)) {
          marks.ribbon.stamp(rearX, cy + (landed.deck > 0 ? DECK_LIFT : ROAD_LIFT), rearZ, forwardX, forwardZ,
            0.5 + Math.min(0.9, landed.impact / 10));
        }
      }
      landing.draw(dt);
      // Rear tyre ribbon while the scooter skids on the ground: the delivery brake skid, or hard cornering slip.
      const sliding = Math.abs(run.skid) > 0.18 || (run.phase === 'run' && run.impact === 0 && cornerSlip(run) > RIBBON_SLIP);
      const skidding = sliding && run.speed > 2 && f.surfaceHeight < 0.15 && run.airHeight <= 0 && !f.hidden
        && run.falling === undefined && (run.phase === 'run' || run.phase === 'delivery');
      if (skidding) {
        Vector3.TransformCoordinatesToRef(REAR_CONTACT, f.pose, rear);
        const rearDistance = rear.z - origin.z;
        const rearOffset = rear.x - origin.x - center(rearDistance);
        if (inConnector(rearDistance) || onBayPad(rearDistance, rearOffset, course.deliveryOffset)) marks.ribbon.breakChain();
        else {
          const onDeck = run.onRooftop || f.height > 0.05;
          marks.ribbon.sample(rear.x, origin.y + elevation(rearDistance) + f.height + (onDeck ? DECK_LIFT : ROAD_LIFT), rear.z,
            run.onRooftop ? course : origin, rearDistance);
        }
      } else marks.ribbon.breakChain();
      marks.update(dt);
    },
  };
}

export type ScooterContact = ReturnType<typeof createScooterContact>;
