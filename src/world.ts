import { buildCollapse } from './collapse.ts';
import { createCamera, eyeFromState, orbit as orbitCamera, release, setSlot, setSlotFocus, step as stepGarage, type Slot as GarageSlot } from './garage-camera.ts';
import { buildDeliveryZone } from './delivery-zone.ts';
import { createDashPads } from './dash-pads.ts';
import { createSliceTrails } from './slices.ts';
import { createMysteryFx } from './mystery-fx.ts';
import { buildBridge, FALL_DROP } from './bridge.ts';
import { buildFlood } from './flood.ts';
import { buildHelicopter } from './helicopter.ts';
import { buildCrane } from './crane.ts';
import { buildTrain, trainClears, trainFraming } from './train.ts';
import { loadTrain } from './train-assets.ts';
import { buildClouds, cloudFloor } from './clouds.ts';
import { boxUvs, dimsAtNight, loadProps, roadPanels, SHOP, stripScale, surface, tiles } from './city.ts';
import type { RoadPanel, Tile } from './city.ts';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { catalog, isStarter, paints, type Look } from './unlocks.ts';
import { PATTERN_SIZE, patterns, patternUVs, scooterTexture } from './scooter-patterns.ts';
import { BOX_TEXTURE, boxModel, type BoxModel } from './pizza-boxes.ts';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { ATLAS, composeAtlas } from './courier-atlas.ts';
import { createWardrobe, hats, wear } from './wardrobe.ts';
import wardrobeUrl from './assets/wardrobe.glb?url';
import headsUrl from './assets/heads.glb?url';
import { expression } from './expression.ts';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import './shaders.ts';
import { loadModel, watchModels } from './models.ts';
import courierUrl from './assets/courier.glb?url';
import scooterUrl from './assets/scooter.glb?url';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { BoundingBox } from '@babylonjs/core/Culling/boundingBox.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { CreateBox, CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { createAtmosphere } from './atmosphere.ts';
import { createLightPatch, createScooterBeam, findLightHit, lightMaterial, scooterLampPitch, scooterLampReach } from './night-lights.ts';
import { clamp, floodDeck, freightPose, roadHeading, BALL_CONTACT_HEIGHT, BALL_RADIUS, beachBallHeight, ALLEY_EDGE, ALLEY_END, ALLEY_START, crossingProgress, BAY_SCORE_END, BAY_SCORE_START, hazardOffset, makeCourse,
  rampSurface, rooftopHeight, tremorStrength, TRACK_END, TRUCK_LEAD, truckDistance, truckPitch, underpassDeck, overBridgeWater } from './stage.ts';
import type { Course } from './stage.ts';
import type { Run } from './game.ts';
import { createComboEffects } from './combo-effects.ts';
import { comboTier, BEAT_SWEEP_IN, BEAT_SWEEP_OUT, BEAT_THROW, DELIVERY_CUT, loosePizzaPose, riderHeight } from './game.ts';
import { closeUpAmount, closeUpView, headTurn } from './delivery-camera.ts';
import { blendView, KICK_TIME, launchKick, RELAUNCH_WHEELIE, relaunchKick, type IntroPose, type View } from './intro-camera.ts';
import { boostWidening, BOOST_FOV, cruiseFov } from './speed-feel.ts';
import { bounceHeight, crashDeck, createWipeout, WIPEOUT_DURATION } from './wipeout.ts';
import { createTruckEffects } from './truck-effects.ts';
import type { ScrapeWall } from './truck-effects.ts';
import { loadVehicles } from './vehicles.ts';
import { CUSTOMER_MODEL, loadPedestrians } from './pedestrians.ts';
import { deliveryVariants } from './celebration.ts';
import { customerTime, customerApproach, customerFollow, customerGoal, customerOffset, customerPlacement, customerPose, riderStopDistance } from './customer.ts';
import { confettiPiece, deliveryBox, riderLean, riderPoseState, throwArc } from './rider-poses.ts';
import { createSprites, FX } from './effects.ts';
import { loadMarket, AWNING_STOWED } from './market.ts';
import { BEACH_GROUND, loadBeach, seawardSide } from './beach.ts';
import type { BeachAssets } from './beach.ts';
import type { CartRig, MarketAssets } from './market.ts';
import { SCENERY } from './scenery.ts';
import type { SceneryKit } from './scenery.ts';
import { createScooterContact } from './scooter-contact.ts';
import { FLAME_DELAY } from './suspension.ts';
import type { Sprites } from './effects.ts';
import { createTurboFx } from './turbo-fx.ts';
import { createTurboRing } from './turbo-ring.ts';
import { BACKFIRE_DURATION, boostCore, createExhaustFx, IGNITION_DURATION, SMOKE_SPRITE_BUDGET } from './exhaust.ts';
import { createLitter, LITTER_SPRITE_BUDGET } from './litter.ts';
import { mountSign } from './signs.ts';
import { createPizzeria, createTitleCourier, NECK, TITLE_LIGHT, TITLE_SKY } from './pizzeria.ts';
import { leaveView, TITLE_HEADING, titleHero, titleView, type FreeArea, type TitlePose } from './title-scene.ts';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import type { SignKind } from './signs.ts';

const WHEEL_RADIUS = 0.36;
/** How long the menu may wait for the first pictures, in milliseconds. After that it opens with what there is. */
const PICTURE_WAIT = 20_000;

/** One frame of the title screen (title-scene.ts): what moves, the push in after DELIVER and the part of the window left free. */
export interface TitleFrame { pose: TitlePose; leave?: number; area?: FreeArea }

type Width = number | ((distance: number) => number);
const offsetAt = (value: Width, distance: number) => typeof value === 'number' ? value : value(distance);

interface Stretch {
  origin: Vector3;
  course: Course;
  root: TransformNode;
  update(run: Run, distance: number, night: number, reducedMotion: boolean, gateOpen: number, wet: number, frost: number): void;
  /** The customer's hands in world space, where the thrown box lands. */
  customerHand(out: Vector3): Vector3;
  /** The Slice Trail's ramp, slices and effects, when this course has one. */
  slices?: ReturnType<ReturnType<typeof createSliceTrails>>;
  /** The Cloud Hop scene, when this stretch has one. */
  clouds: ReturnType<typeof buildClouds> | undefined;
  /** Camera shake strength from the mega event at this distance. */
  quake(distance: number): number;
  updateScooterLight(origin: Vector3, aim: Vector3, onRooftop: boolean, enabled: boolean): number | undefined;
}

function boxMesh(scene: Scene, material: StandardMaterial, width: number, height: number, depth: number,
  x: number, y: number, z: number, parent?: TransformNode) {
  const mesh = CreateBox('block', { width, height, depth }, scene);
  mesh.material = material;
  mesh.position.set(x, y, z);
  mesh.isPickable = false;
  if (parent) mesh.parent = parent;
  return mesh;
}

/**
 * The pizza box designs that come with pictures. One mesh and texture, cloned under each place a box is drawn (rack,
 * thrown box and customers' hands), where it stands in for the two-color box.
 */
function createBoxSkins(scene: Scene) {
  const source = new Mesh('pizza box design', scene);
  source.isPickable = false;
  source.setEnabled(false);
  const material = new StandardMaterial('pizza box design', scene);
  material.specularColor = Color3.Black();
  // The lid's own glow, so a picture is no darker than the plain boxes.
  material.emissiveColor = new Color3(0.26, 0.26, 0.26);
  source.material = material;
  let texture: RawTexture | undefined;
  let shown: string | undefined;
  let holders: { skin: Mesh; plain: AbstractMesh[] }[] = [];

  function load(model: BoxModel) {
    Object.assign(new VertexData(), { positions: model.positions, normals: model.normals, uvs: model.uvs, indices: model.indices })
      .applyToMesh(source, true);
    if (texture) texture.update(model.pixels);
    else material.diffuseTexture = texture = RawTexture.CreateRGBATexture(model.pixels, BOX_TEXTURE.width, BOX_TEXTURE.height,
      scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  }
  function apply({ skin, plain }: typeof holders[number]) {
    skin.setEnabled(Boolean(shown));
    for (const mesh of plain) mesh.setEnabled(!shown);
  }
  // A picture from the start, so the shader is compiled with the rest before the menu opens.
  load(boxModel('melon')!);

  return {
    /** Gives the box under `node` a design mesh, its bottom at `y`. */
    dress(node: TransformNode, y = 0) {
      const plain = node.getChildMeshes(true);
      const skin = source.clone('pizza box design', node);
      skin.position.y = y;
      holders = holders.filter(holder => !holder.skin.isDisposed());
      holders.push({ skin, plain });
      apply(holders[holders.length - 1]);
    },
    show(id: string) {
      const model = boxModel(id);
      if (model) load(model);
      shown = model && id;
      holders = holders.filter(holder => !holder.skin.isDisposed());
      holders.forEach(apply);
    },
    get shown() { return shown; },
  };
}

/** How far the fence behind the buildings stands from the road edge: just past the deepest lot. */
const FENCE = 13.6;

function* buildStretch(scene: Scene, material: (color: string, tile?: Tile) => StandardMaterial,
  course: Course, origin: Vector3, root: TransformNode,
  streetlight: StandardMaterial, headlight: StandardMaterial, neon: StandardMaterial[],
  vehicles: Awaited<ReturnType<typeof loadVehicles>>,
  mountPedestrian: Awaited<ReturnType<typeof loadPedestrians>>,
  prop: Awaited<ReturnType<typeof loadProps>>, sprites: Sprites, mountPads: ReturnType<typeof createDashPads>,
  lid: StandardMaterial, boxSkins: ReturnType<typeof createBoxSkins>, market: MarketAssets, beach: BeachAssets,
  mountSlices: ReturnType<typeof createSliceTrails>): Generator<void, Stretch> {
  const { center, elevation, approach: feature, finish, hazards, ramps, roadWidth } = course;
  const staticMeshes: Mesh[] = [];
  const scenery = new Map<string, Mesh[]>();
  const cube = CreateBoxVertexData({ size: 1 });

  function batchMesh(mesh: Mesh, mat: StandardMaterial, distance: number) {
    const attributes = mesh.getVerticesDataKinds().sort().join(',');
    const key = `${Math.floor(distance / 120)}:${mat.name}:${attributes}`;
    const batch = scenery.get(key) ?? [];
    batch.push(mesh);
    scenery.set(key, batch);
  }

  function box(color: string, width: number, height: number, depth: number, x: number, y: number, z: number, parent?: TransformNode, tile?: Tile, cell = 0) {
    const mat = material(color, tile);
    const mesh = boxMesh(scene, mat, width, height, depth, x, y, z, parent ?? root);
    if (tile) mesh.setVerticesData(VertexBuffer.UVKind, boxUvs(cube.positions!, cube.normals!, width, height, depth, tile, cell));
    if (!parent) batchMesh(mesh, mat, z);
    return mesh;
  }

  function strip(name: string, from: number, to: number, left: Width, right: Width, paint: string | { panel: RoadPanel },
    lift: Width = 0, rightLift = lift, parent?: TransformNode) {
    const tile = typeof paint === 'string' ? surface(name) : 'panels';
    const uvs: number[] = [];
    const positions: number[] = [];
    const indices: number[] = [];
    const segments = Math.ceil((to - from) / 4);
    for (let index = 0; index <= segments; index++) {
      const s = from + (to - from) * index / segments;
      const x = center(s);
      const y = elevation(s);
      positions.push(x + offsetAt(left, s), y + offsetAt(lift, s), s,
        x + offsetAt(right, s), y + offsetAt(rightLift, s), s);
      if (typeof paint !== 'string') {
        const column = roadPanels[paint.panel];
        const v = (s - from) / (paint.panel === 'alley' ? 8 : to - from);
        uvs.push((column + 0.015) / 8, v, (column + 0.985) / 8, v);
      } else if (tile) {
        const scale = stripScale(tile);
        const v = (s + course.section * TRACK_END) / scale;
        // An upright strip runs from its lower to its upper edge.
        const upright = offsetAt(left, s) === offsetAt(right, s);
        if (tile === 'cloudRamp') uvs.push(0, index / segments, 1, index / segments);
        // Hung from its upper edge, so the rail along the deck is always whole.
        else if (tile === 'rampSide') {
          const a = offsetAt(lift, s), b = offsetAt(rightLift, s), top = Math.max(a, b);
          uvs.push(1 + (a - top) / scale, v, 1 + (b - top) / scale, v);
        } else if (upright) uvs.push(offsetAt(lift, s) / scale, v, offsetAt(rightLift, s) / scale, v);
        else uvs.push(offsetAt(left, s) / scale, v, offsetAt(right, s) / scale, v);
      }
      if (index < segments) {
        const i = index * 2;
        indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
    const data = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    if (tile) data.uvs = uvs;
    data.positions = positions;
    data.indices = indices;
    data.normals = normals;
    const mesh = new Mesh(name, scene);
    data.applyToMesh(mesh);
    const mat = material(typeof paint === 'string' ? paint : '#ffffff', tile);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.parent = parent ?? root;
    if (!parent) batchMesh(mesh, mat, (from + to) / 2);
  }

  const from = course.section === 0 ? -35 : 0;
  const roadSegment = (TRACK_END - from) / Math.ceil((TRACK_END - from) / 4);
  function roadHeight(z: number) {
    // Sample the same straight segments as the road mesh.
    const start = from + Math.floor((z - from) / roadSegment) * roadSegment;
    const base = elevation(start);
    return base + (elevation(start + roadSegment) - base) * (z - start) / roadSegment;
  }
  const breaks = course.collapse?.breaks ?? (course.bridge ? [course.bridge.gap] : []);
  const bridgeEvent = course.bridge;
  const receivingDeck = bridgeEvent?.receivingDeck;
  const district = SCENERY[course.districtId];
  /** The low fence at the back of the lots, seen between the buildings. Left out wherever something crosses it. */
  function fence(side: -1 | 1, crossed: (s: number) => boolean) {
    const step = 4, height = 1.15, mat = material(district.land.fence, 'fence');
    for (let block = Math.floor(from / 120); block * 120 < TRACK_END; block++) {
      const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
      for (let s = Math.max(from, block * 120); s < Math.min(TRACK_END, (block + 1) * 120); s += step) {
        if (crossed(s) || crossed(s + step)) continue;
        const first = positions.length / 3;
        for (const z of [s, s + step]) {
          const x = center(z) + side * (roadWidth(z) + FENCE);
          positions.push(x, roadHeight(z) - 0.06, z, x, roadHeight(z) + height, z);
          normals.push(-side, 0, 0, -side, 0, 0);
          uvs.push(z / 2.4, 0, z / 2.4, 1);
        }
        if (side > 0) indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
        else indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
      }
      if (!indices.length) continue;
      const mesh = new Mesh('fence', scene);
      const data = new VertexData();
      Object.assign(data, { positions, normals, uvs, indices });
      data.applyToMesh(mesh);
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.parent = root;
      batchMesh(mesh, mat, block * 120 + 60);
    }
  }
  const open = district.open?.(course);
  /** The land beside the road: paving under and between the buildings, then a lawn or yard. Level with the sidewalk. */
  function land(start: number, end: number) {
    for (const side of [-1, 1] as const) {
      const span = (name: string, near: Width, far: Width, color: string, lift: number) => side < 0
        ? strip(name, start, end, s => -offsetAt(far, s), s => -offsetAt(near, s), color, lift)
        : strip(name, start, end, near, far, color, lift);
      if (open?.side === side) {
        span('ground', roadWidth, 110, open.color, -0.44);
        continue;
      }
      span('sidewalk', roadWidth, s => roadWidth(s) + FENCE, '#62526e', -0.02);
      span(district.land.kind, s => roadWidth(s) + FENCE, 110, district.land.color, -0.06);
    }
  }
  function pavement(start: number, end: number) {
    land(start, end);
    strip('road', start, end, (s) => -roadWidth(s), roadWidth, '#454356');
  }
  let cursor = from;
  for (const gap of breaks) {
    pavement(cursor, gap.start);
    cursor = receivingDeck?.end ?? gap.end;
    land(gap.start, cursor);
    if (gap.safe) {
      strip('road', gap.start, gap.end, gap.safe > 0 ? 0 : s => -roadWidth(s),
        gap.safe > 0 ? roadWidth : 0, '#454356');
    }
  }
  pavement(cursor, TRACK_END);
  const bridge = course.bridge && buildBridge(scene, root, course, course.bridge, strip, box, material, sprites);
  const collapse = course.collapse && buildCollapse(scene, root, course, course.collapse, vehicles, sprites, strip, box);
  const flood = course.flood && buildFlood(scene, root, course, course.flood, vehicles, sprites, strip, box, material);
  const helicopter = course.helicopter && buildHelicopter(scene, root, course, course.helicopter, vehicles, sprites, material);
  const crane = course.crane && buildCrane(scene, root, course, course.crane, vehicles, sprites, material);
  const clouds = course.clouds && buildClouds(scene, root, course, course.clouds, { strip, box, material });
  for (const side of [-1, 1] as const) {
    if (open?.side === side) continue;
    fence(side, s => (course.train !== undefined && trainClears(course.train, side, s, 8))
      // The wrecking crane stands and rolls where the fence would be.
      || (course.crane?.side === side && s > course.crane.site.start - 3 && s < course.crane.site.end + 3)
      || breaks.some(gap => s > gap.start - 6 && s < (receivingDeck?.end ?? gap.end) + 6)
      || hazards.some(hazard => hazard.crossing && Math.abs(hazard.distance - s) < 9));
  }
  const canal = course.bridge?.gap;
  const sidewalkSpans = canal && receivingDeck ? [[from, canal.start], [receivingDeck.end, TRACK_END]] : [[from, TRACK_END]];
  for (const [start, end] of sidewalkSpans) {
    for (const sign of [-1, 1]) {
      strip('curb', start, end, (s) => sign * roadWidth(s) - 0.22, (s) => sign * roadWidth(s) + 0.22, '#e48776', 0.06);
      strip('sidewalk', start, end,
        (s) => sign * roadWidth(s) + (sign < 0 ? -3.2 : 0.2),
        (s) => sign * roadWidth(s) + (sign < 0 ? -0.2 : 3.2), '#62526e', 0.03);
    }
  }
  if (course.alley) {
    strip('fast lane', ALLEY_START, ALLEY_END, ALLEY_EDGE, s => roadWidth(s) - 0.22,
      { panel: 'alley' }, s => roadHeight(s) - elevation(s) + 0.024);
  }
  const bay = course.deliveryOffset;
  const baySide = Math.sign(bay);
  const court = finish?.kind === 'court' ? finish : undefined;
  const aboveRoad = (lift: number) => (s: number) => roadHeight(s) - elevation(s) + lift;
  if (court) {
    strip('court paving', court.start, court.end, (s) => 0.6 - roadWidth(s), (s) => roadWidth(s) - 0.6,
      '#595463', aboveRoad(0.018));
    for (let s = court.start + 4; s < court.end - 3; s += 4) {
      strip('paver joint', s, s + 0.12, (z) => 0.6 - roadWidth(z), (z) => roadWidth(z) - 0.6,
        '#464352', aboveRoad(0.029));
    }
  }
  if (feature?.kind === 'drainage') {
    strip('drainage concrete', feature.start, feature.end, -7, 7, '#4b5360', aboveRoad(0.028));
    for (const side of [-1, 1]) {
      strip('drainage edge', feature.start, feature.end, side * 6.85 - 0.16, side * 6.85 + 0.16, '#92bec2', aboveRoad(0.041));
    }
    for (let s = feature.start + 5; s < feature.end; s += 6) {
      for (const side of [-1, 1]) {
        strip('drain grate', s, s + 0.65, side * 7.3 - 0.34, side * 7.3 + 0.34, '#252839', aboveRoad(0.032));
      }
    }
  }
  if (feature?.kind === 'underpass') {
    const { ramp, piers } = feature;
    for (let i = 0; i < piers.length; i++) {
      const { distance } = piers[i];
      const left = -roadWidth(distance);
      const right = ramp.offset - ramp.halfWidth - 0.3;
      const x = center(distance);
      const y = elevation(distance);
      box('#42455c', right - left, 0.85, 5, x + (left + right) / 2, y + 7.55, distance);
      box('#a9a5b6', 0.8, 7.2, 1.3, x + left, y + 3.6, distance, undefined, 'concrete');
      box('#f9c286', 2.1, 0.1, 0.36, x + (i === 0 ? 2 : -2), y + 7.08, distance - 1.5);
      for (let s = distance - 10; s <= distance + 2; s += 4) {
        const lane = i === 0 ? 2 : -2;
        strip('underpass lane', s, s + 1.4, lane - 0.18, lane + 0.18, '#b6d2c2', aboveRoad(0.035));
      }
    }
  }
  const updateDeliveryZone = buildDeliveryZone(root, course, sprites);
  // Kerbside litter: plain data on its own cosmetic seed, released with the stretch.
  const litter = createLitter(course, sprites, root.position, [FX.scrap, FX.plank, FX.flake]);
  root.onDisposeObservable.addOnce(() => litter.dispose());
  // The gold pad, chevrons, edge rails and start/end lines are painted by buildDeliveryZone from BAY_SCORE_START/END.
  yield;
  for (let s = course.section === 0 ? -18 : 26; s < TRACK_END - 22; s += 11) {
    if (breaks.some(g => s + 8.5 >= g.start && s < g.end)) continue;
    if (receivingDeck && s + 8.5 >= receivingDeck.start && s < receivingDeck.end) continue;
    if (course.features.some((part) => s + 8.5 >= part.start && s < part.end)) continue;
    strip('lane mark', s, s + 3.4, -0.07, 0.07, '#b59684', 0.029);
    if (s < BAY_SCORE_START) {
      strip('road seam', s + 5, s + 8.5, (s) => Math.sin(s * 0.05) * 2.5,
        (s) => Math.sin(s * 0.05) * 2.5 + 0.09, '#3c3a4e', 0.012);
    }
    if (Math.floor(s / 11) % 12 === 0) yield;
  }
  for (let s = 170; s < BAY_SCORE_START - 20; s += 15) {
    if (breaks.some(g => s >= g.start && s < g.end)) continue;
    if (elevation(s + 5) > elevation(s) - 1.6) continue;
    for (const side of [-1, 1]) {
      const shoulder = side * (roadWidth(s) - 0.8);
      strip('grade marker', s, s + 0.55, shoulder - 0.32, shoulder + 0.32, '#febe62', 0.04);
    }
  }
  const updatePads = mountPads(root, course, roadHeight);
  const slices = mountSlices(root, course, sprites);
  const roof = course.rooftop;
  const rooftopRamps = roof ? [roof.ramp] : [];
  let scooterOnRoof = false;
  const scooterSurface = (z: number, x: number) => {
    const deck = scooterOnRoof && roof ? rooftopHeight(z, roof) : 0;
    return roadHeight(z) + deck + rampSurface(z, x - center(z), scooterOnRoof ? rooftopRamps : ramps);
  };
  const scooterBeam = createLightPatch(root, headlight, 'scooter', scooterSurface);
  scooterBeam.mesh.name = 'scooter headlight beam';
  for (const ramp of [...ramps, ...rooftopRamps]) {
    // The Runaway Train's loading ramp is drawn with the rest of its scene (train.ts).
    if (ramp === course.collapse?.ramp || ramp === course.bridge?.ramp || ramp === course.train?.ramp) continue;
    // Likewise the Cloud Hop ramp (clouds.ts).
    if (ramp === course.clouds?.ramp) continue;
    const base = roof && ramp === roof.ramp ? roof.height : 0;
    const upperRoad = feature?.kind === 'underpass' && ramp === feature.ramp;
    const panel = ramp.truckJump ? 'escape' : ramp.tossesPizza ? 'pizza'
      : ramp.landing !== undefined ? 'delivery' : upperRoad || base > 0 ? 'elevated' : 'jump';
    const start = ramp.lip - ramp.length;
    const guideLength = ramp.truckJump ? 24 : ramp.tossesPizza || ramp === roof?.ramp ? 16 : 8;
    const left = ramp.offset - ramp.halfWidth;
    const right = ramp.offset + ramp.halfWidth;
    const surface = (s: number) => base + 0.045 + (s - start) / ramp.length * ramp.rise;
    const side = upperRoad ? '#6c88a0' : ramp.truckJump ? '#2f9cb8' : base > 0 ? '#409c8c' : ramp.tossesPizza ? '#cc7424' : ramp.slices ? '#d03c38' : '#b43c60';
    // A rooftop ramp's sides end on the roof.
    strip('ramp wall', start, ramp.lip, left, left, side, base - 0.02, surface);
    strip('ramp wall', start, ramp.lip, right, right, side, surface, base - 0.02);
    // The SLICE RAMP has its own deck (slices.ts).
    if (ramp.slices) continue;
    if (ramp.shortKick !== undefined) {
      strip('split ramp left', start, ramp.lip, left, ramp.offset, { panel: ramp.offset < 0 ? 'long' : 'short' }, surface);
      strip('split ramp right', start, ramp.lip, ramp.offset, right, { panel: ramp.offset < 0 ? 'short' : 'long' }, surface);
    } else {
      strip('ramp deck', start, ramp.lip, left, right, { panel }, surface);
    }
    box(upperRoad ? '#364751' : ramp.truckJump ? '#124657' : base > 0 ? '#225352' : '#633048',
      ramp.halfWidth * 2, ramp.rise, 0.33, center(ramp.lip) + ramp.offset,
      elevation(ramp.lip) + base + ramp.rise / 2, ramp.lip, undefined, 'concrete');
    for (const edge of [left + 0.07, right - 0.07]) {
      strip('ramp guide', start - guideLength, start, edge - 0.11, edge + 0.11, ramp.truckJump ? '#64f5ff' : '#febe62', base + 0.063);
      strip('ramp edge', start, ramp.lip, edge - 0.11, edge + 0.11, ramp.truckJump ? '#64f5ff' : '#ffb55e', (s) => surface(s) + 0.031);
    }
    yield;
  }
  if (roof) {
    const left = roof.offset - roof.halfWidth;
    const right = roof.offset + roof.halfWidth;
    const surface = (s: number) => rooftopHeight(s, roof);
    strip('rooftop deck', roof.start, roof.descent, left, right, '#256668', surface);
    strip('rooftop descent', roof.descent, roof.end, left, right, '#256668', (s) => surface(s) + 0.02);
    for (const edge of [left, right - 0.15]) {
      strip('rooftop edge', roof.start, roof.descent, edge, edge + 0.15, '#70ffcb', (s) => surface(s) + 0.04);
      strip('rooftop descent edge', roof.descent, roof.end, edge, edge + 0.15, '#70ffcb', (s) => surface(s) + 0.04);
    }
    for (let s = roof.start; s < roof.descent; s += 4) {
      const side = Math.sign(roof.offset);
      const shoulder = side * (roadWidth(s) + 0.7);
      const innerEdge = roof.offset - side * roof.halfWidth;
      box('#376064', Math.abs(shoulder - innerEdge), 0.6, 4, center(s + 2) + (shoulder + innerEdge) / 2,
        Math.min(elevation(s), elevation(s + 4)) + roof.height - 0.39, s + 2);
    }
    for (let s = roof.start + 1; s < roof.end; s += 7) {
      strip('rooftop stripe', s, Math.min(s + 0.65, roof.end), left + 0.2, right - 0.2,
        '#a4ffdc', (distance) => surface(distance) + 0.05);
    }
    for (let s = roof.start; s < roof.descent; s += 7) {
      for (const edge of [-2.2, 2.2]) {
        strip('street landing guide', s, s + 3, edge - 0.1, edge + 0.1, '#e6c6a9', 0.039);
      }
    }
    yield;
  }
  for (const hazard of hazards) {
    if (!hazard.crossing) continue;
    for (const approach of hazard.kind === 'pedestrian' ? [0] : [-7, 7]) {
      const depth = hazard.kind === 'pedestrian' ? 1.7 : 0.54;
      for (let lane = -6; lane <= 6; lane += 2) {
        strip('crosswalk', hazard.distance + approach - depth, hazard.distance + approach + depth,
          lane - 0.64, lane + 0.64, '#b8a99d', 0.032);
      }
    }
  }

  let seed = 8941;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const { facades, wallTile } = district;
  const truckRamp = course.truck?.ramp;
  const scrapeWalls: ScrapeWall[] = [];
  function connector(seam: number) {
    const x = center(seam);
    const y = elevation(seam);
    // Continue both 3 m sidewalks through the tunnel so late catches stay inside its walls.
    const width = 2 * (roadWidth(seam) + 3 + 0.275);
    box('#343247', width + 1, 0.6, 40, x, y + 6.5, seam);
    for (const side of [-1, 1]) {
      box('#8a8598', 0.55, 6.3, 40, x + side * width / 2, y + 3.05, seam, undefined, 'concrete');
      box('#aa7768', 0.1, 0.17, 40, x + side * (width / 2 - 0.29), y + 1.05, seam);
    }
    for (const offset of [-16, -8, 0, 8, 16]) {
      box('#eec387', 4.2, 0.1, 0.36, x, y + 6.15, seam + offset);
    }

    // Hang the shutter from the lintel at the last metre of pavement.
    const gate = new TransformNode('tunnel-shutter', scene);
    gate.parent = root;
    gate.position.set(x, y + 6.2, seam - 0.25);
    box('#343247', width, 6.3, 0.22, 0, -3.15, 0, gate);
    for (let row = 0; row < 7; row++) {
      box('#57546a', width - 0.55, 0.72, 0.08, 0, -0.42 - row * 0.82, -0.13, gate);
    }
    box('#eec387', width - 0.55, 0.32, 0.1, 0, -5.93, -0.15, gate);
    return gate;
  }
  const gate = connector(TRACK_END);
  // Build static facades directly in their final batches. Creating and then merging
  // thousands of temporary Babylon meshes stalls the delivery while the next street loads.
  const facadesByBlock = new Map<string, {
    mat: StandardMaterial; positions: number[]; normals: number[]; uvs: number[]; indices: number[];
  }>();
  function facade(color: string, w: number, h: number, d: number, x: number, y: number, z: number, tile?: Tile, roll = 0, cell = 0) {
    const mat = material(color, tile);
    const key = Math.floor(z / 120) + ':' + mat.uniqueId;
    let batch = facadesByBlock.get(key);
    if (!batch) {
      batch = { mat, positions: [], normals: [], uvs: [], indices: [] };
      facadesByBlock.set(key, batch);
    }
    const start = batch.positions.length / 3;
    const c = Math.cos(roll), s = Math.sin(roll);
    const pos = cube.positions!, n = cube.normals!;
    for (let i = 0; i < pos.length; i += 3) {
      const dx = pos[i] * w, dy = pos[i + 1] * h;
      batch.positions.push(x + c * dx - s * dy, y + s * dx + c * dy, z + pos[i + 2] * d);
      batch.normals.push(c * n[i] - s * n[i + 1], s * n[i] + c * n[i + 1], n[i + 2]);
    }
    batch.uvs.push(...boxUvs(pos, n, w, h, d, tile, cell));
    for (const index of cube.indices!) batch.indices.push(start + index);
  }
  const kit: SceneryKit = {
    scene, course, root, origin, sprites, market, beach, random, facade, box, strip, material, staticMeshes, roadHeight,
    streetlight, neon, baySide, truckRamp,
    glow(mat, x, z, yaw = 0, widthScale = 1) {
      const pool = createLightPatch(root, mat, 'lamp', roadHeight);
      pool.place(x, z, yaw, widthScale);
      batchMesh(pool.mesh, mat, z);
    },
    scrapeWall(x, from, to) { scrapeWalls.push({ x, from, to }); },
  };
  for (let s = -12; s < TRACK_END + 8; s += 9) {
    if (s >= TRACK_END - 25 || (course.section > 0 && s < 25)) continue;
    for (const sign of [-1, 1] as const) {
      const z = s + random() * 2;
      const y = elevation(z);
      // 8 m is the deepest lot.
      const gap = (course.train !== undefined && trainClears(course.train, sign, z, 8)) || hazards.some((hazard) => hazard.crossing && Math.abs(hazard.distance - z) < 10)
        || district.reserved?.(course, sign, z, 8) === true
        || (course.crane !== undefined && sign === course.crane.side && z > course.crane.site.start && z < course.crane.site.end);
      if (gap || (sign === baySide && z > BAY_SCORE_START - 14 && z < BAY_SCORE_END + 14)) continue;
      const depth = 6 + random() * 2;
      const width = 5 + random() * 5;
      const height = district.height(random, sign, course);
      const wall = center(z) + sign * (roadWidth(z) + 3.1);
      const x = wall + sign * width / 2;
      const color = facades[Math.floor(random() * facades.length)];
      const foundation = y - Math.min(y, elevation(z - depth / 2), elevation(z + depth / 2));
      facade(color, width, height + foundation, depth, x, y + (height - foundation) / 2 - 0.5, z, wallTile(color));
      const front = wall - sign * 0.08;
      district.lot(kit, { s, block: Math.floor(s / 9), sign, z, y, depth, width, height, wall, x, front, color, foundation });
    }
    if (Math.floor(s / 9) % 5 === 0) yield;
  }

  // The beach's seaward side stays open: no back row on the sand.
  const train = course.train && buildTrain(scene, root, course, course.train, {
    material, roadHeight, facades, headlight, staticMeshes,
    openSide: course.districtId === 'beach-boulevard' ? seawardSide(course) : undefined,
  });
  const updateScenery = district.street?.(kit);
  for (const { mat, positions, normals, uvs, indices } of facadesByBlock.values()) {
    const mesh = new Mesh('facades', scene);
    staticMeshes.push(mesh);
    const data = new VertexData();
    Object.assign(data, { positions, normals, uvs, indices });
    data.applyToMesh(mesh);
    mesh.material = mat;
    mesh.parent = root;
    mesh.isPickable = false;
    yield;
  }
  facadesByBlock.clear();

  function arch(s: number, color: string, width: number, kind: SignKind) {
    const x = center(s);
    const y = elevation(s);
    for (const side of [-1, 1]) box('#3c263f', 0.48, 8.2, 0.6, x + side * width, y + 4.05, s);
    box('#3c263f', width * 2 + 0.5, 3.4, 0.65, x, y + 7.4, s);
    box(color, width * 2 - 0.65, 0.2, 0.12, x, y + 5.78, s - 0.4);
    // The logo fills the beam: centre it just above the accent strip.
    mountSign(scene, root, kind, x, y + (kind === 'logo' ? 7.57 : 7.4), s - 0.34, baySide);
  }
  if (course.section === 0) arch(9, '#f76c6f', 7.75, 'logo');
  if (course.alley) arch(336, '#69e6af', 9.9, 'alley');
  arch(BAY_SCORE_START, '#ffcb57', court ? roadWidth(BAY_SCORE_START) + 0.4 : 7.75, 'delivery');
  const shop = center(BAY_SCORE_START) + (roadWidth(BAY_SCORE_START) + 4) * baySide;
  const shopY = elevation(BAY_SCORE_START);
  const shopZ = BAY_SCORE_START + 3;
  box('#d64248', 7, 5.7, 8, shop, shopY + 2.7, shopZ, undefined, 'brick');
  box('#702c46', 7.4, 0.35, 8.4, shop, shopY + 5.6, shopZ);
  box('#ffffff', 0.16, 2.7, 6, shop - 3.54 * baySide, shopY + 2.05, shopZ, undefined, 'shop', SHOP.pizzeria);
  box('#ffffff', 3, 3, 0.1, shop, shopY + 3, shopZ - 4.05, undefined, 'slice');
  for (let i = 0; i < 10; i++) {
    box(i % 2 ? '#fff3bf' : '#de5a52', 1.7, 0.24, 0.7,
      shop - 4 * baySide, shopY + 3.6, shopZ - 3.15 + i * 0.7).rotation.z = baySide * 0.24;
  }
  box('#433547', 0.28, 2.7, 0.28, shop, shopY + 6.7, shopZ);
  const pizza = prop('Beacon', root);
  pizza.position.set(shop, shopY + 8.4, shopZ);
  pizza.rotationQuaternion = null;

  // The customer waits on the sidewalk beyond the outer kerb, so the rider can never hit them, and catches the thrown box.
  // On the approach they keep pace along the sidewalk with where the rider would stop, so a late line-up still reaches them.
  const customerHome = customerPlacement(course);
  const customerNode = new TransformNode('customer', scene);
  customerNode.parent = root;
  const customerRig = mountPedestrian(CUSTOMER_MODEL[deliveryVariants(course.seed, course.section + 1).customer], customerNode);
  // Hands sit at chest height, scaled with the pedestrian rig so the box stays in them.
  const customerHandY = 1.25 * customerRig.scale.height;
  const customerHandZ = 0.4 * customerRig.scale.width;
  const customerHandNode = new TransformNode('customer hands', scene);
  customerHandNode.parent = customerNode;
  customerHandNode.position.set(0, customerHandY, customerHandZ);
  const heldBox = new TransformNode('held pizza box', scene);
  heldBox.parent = customerHandNode;
  boxMesh(scene, lid, 0.68, 0.12, 0.47, 0, 0, 0, heldBox);
  boxMesh(scene, material('#ffffff', 'slice'), 0.4, 0.018, 0.36, 0, 0.069, 0, heldBox);
  boxSkins.dress(heldBox, -0.06);
  heldBox.setEnabled(false);
  let customerStop = customerHome.distance;
  // Where the customer stands now, and the clock of the last frame (to pace the run): never faster than CUSTOMER_SPEED.
  let customerAt = customerApproach(0, 0);
  let customerClock = 0;
  let customerSpeed = 0;
  // Customer arm calibration: rotation.x negative swings the hanging arm forward (+Z), toward the rider.
  const CUSTOMER_ARM = -1;
  function updateCustomer(run: Run, reducedMotion: boolean) {
    const delivered = run.deliveries > run.section;
    const now = customerTime(run);
    const dt = Math.min(0.1, Math.max(0, now - customerClock));
    customerClock = now;
    if (delivered && run.phase === 'delivery') customerStop = riderStopDistance(run.distance, run.speed);
    const time = delivered ? run.deliveryTime : 0;
    const variants = deliveryVariants(course.seed, course.section + 1);
    // Reduced motion: no walking; the customer waits mid-pad and appears at the final spot once the delivery lands.
    // Otherwise they always move at a believable sprint: waiting mid-pad, then running to the rider's stop.
    let d: number;
    if (reducedMotion) {
      d = delivered ? customerGoal(customerStop) : customerApproach(0, 0);
      customerAt = d;
      customerSpeed = 0;
    } else {
      const was = customerAt;
      customerAt = customerFollow(customerAt, delivered ? customerGoal(customerStop) : customerApproach(run.distance, run.speed), dt);
      customerSpeed = dt > 0 ? Math.abs(customerAt - was) / dt : 0;
      d = customerAt;
    }
    const state = customerPose(run.totalTime, time, delivered, variants.riderPose, reducedMotion);
    if (customerSpeed > 0.5) state.stride = Math.sin(now * 22) * 0.9 * Math.min(1, customerSpeed / 6);
    customerNode.position.set(center(d) + customerOffset(course, customerHome.side, d), elevation(d) + 0.03, d);
    const idleYaw = Math.atan2(-customerHome.side * 0.7, -0.7);
    customerNode.rotation.y = idleYaw + (-customerHome.side * Math.PI / 2 - idleYaw) * state.attention + state.spin;
    customerRig(state.stride);
    customerRig.leftArm.rotation.x = customerRig.rightArm.rotation.x = 0;
    customerRig.leftArm.rotation.x = CUSTOMER_ARM * state.armL.raise;
    customerRig.rightArm.rotation.x = CUSTOMER_ARM * state.armR.raise;
    customerRig.leftArm.rotation.z = -state.armL.spread;
    customerRig.rightArm.rotation.z = state.armR.spread;
    customerRig.model.position.y += state.hop;
    // The held box follows the hop and the pose (overhead for the arms-up cheer).
    customerHandNode.position.set(0, customerHandY + customerRig.model.position.y + state.box.y, customerHandZ + state.box.z);
    heldBox.setEnabled(state.holding);
  }
  updateCustomer({ deliveries: 0, section: course.section, phase: 'run', deliveryTime: 0, totalTime: 0, distance: 0, speed: 0 } as Run, false);

  const ventPoint = new Vector3();
  const pedestrianWalks = new Map<number, ReturnType<typeof mountPedestrian>>();
  let pedestrianVariant = course.section;
  const crateNodes = new Map<number, TransformNode[]>();
  const cartRigs = new Map<number, CartRig>();
  /** Beach balls: the model, its flat shadow and the presentation-only kick after a bump (see `run.ballBump`). */
  const ballRigs = new Map<number, { model: TransformNode; shadow: Mesh;
    bump: { time: number; offset: number; height: number; side: number; speed: number; seq: number } | undefined }>();
  const beams = new Map<number, { lateral: number; front: number; patches: ReturnType<typeof createLightPatch>[] }>();
  const roadworkLights: Mesh[] = [];
  const hazardNodes = hazards.map((hazard, index) => {
    const node = new TransformNode(hazard.kind, scene);
    node.parent = root;
    node.position.set(center(hazard.distance) + hazard.offset, elevation(hazard.distance), hazard.distance);
    if (hazard.crossing) node.rotation.y = Math.sign(hazard.crossing) * Math.PI / 2;
    if (hazard.kind === 'barricade') {
      // A low concrete plinth over the whole footprint, two striped boards on solid feet and the arrow board.
      box('#c9c4d2', hazard.width * 2, 0.27, hazard.length * 2, 0, 0.14, 0, node, 'concrete');
      for (const y of [0.55, 1.06]) box('#ffffff', hazard.width * 2, 0.42, 0.3, 0, y, 0, node, 'stripes');
      for (const x of [-hazard.width * 0.66, hazard.width * 0.66]) box('#ffc23e', 0.34, 1.1, 0.72, x, 0.72, 0.1, node);
      box('#ffffff', 2, 1.25, 0.28, 0, 1.78, -0.04, node, 'arrow', hazard.offset > 0 ? 1 : 0);
      for (const x of [-0.75, 0.75]) {
        roadworkLights.push(box('#fff4ab', 0.25, 0.14, 0.12, x, 2.19, -0.16, node));
      }
      for (const x of [-3.6, 3.6]) {
        prop('Cone', node).position.set(x, 0.2, -1.55);
      }
    } else if (hazard.kind === 'pier') {
      // Pale concrete inside the collision box: a wider base and one painted warning band.
      box('#c4bfce', hazard.width * 2 - 0.14, 7.2, hazard.length * 2 - 0.14, 0, 3.6, 0, node, 'concrete');
      box('#dedae6', hazard.width * 2, 0.62, hazard.length * 2, 0, 0.31, 0, node, 'concrete');
      box('#ffffff', hazard.width * 2, 0.6, hazard.length * 2, 0, 1.5, 0, node, 'stripes');
    } else if (hazard.kind === 'island') {
      box('#ddab87', hazard.width * 2, 0.35, hazard.length * 2, 0, 0.16, 0, node, 'paving');
      box('#6d5268', hazard.width * 1.65, 0.62, hazard.length * 1.68, 0, 0.55, 0, node);
      for (const z of [-2.6, 0, 2.6]) {
        box('#477565', hazard.width * 1.35, 0.62, 1.8, 0, 1, z, node, 'grass');
        box('#77a477', hazard.width * 0.85, 0.27, 1.35, 0, 1.33, z, node);
      }
    } else if (hazard.kind === 'pedestrian') {
      pedestrianWalks.set(index, mountPedestrian(pedestrianVariant++, node));
    } else if (hazard.kind === 'crates') {
      const crates = [-1, 1].map((side) => {
        const crate = new TransformNode('wooden crate', scene);
        crate.parent = node;
        crate.position.set(side * hazard.width * 0.48, 0.57, 0);
        prop('Crate', crate).scaling.x *= hazard.width * 0.9;
        return crate;
      });
      crateNodes.set(index, crates);
    } else if (hazard.kind === 'barrels') {
      const barrels = hazard.width < 1 ? [0] : [-1, 1];
      const diameter = 2 * hazard.width / barrels.length;
      for (const side of barrels) {
        const drum = prop('Drum', node);
        drum.scaling.x *= diameter;
        drum.scaling.z *= hazard.length * 2;
        drum.position.x = side * diameter / 2;
      }
    } else if (hazard.kind === 'foodcart') {
      cartRigs.set(index, market.mountCart(node));
    } else if (hazard.kind === 'beachball') {
      node.rotation.y = 0;
      ballRigs.set(index, { model: beach.mountBall(node), shadow: beach.mountShadow(node), bump: undefined });
    } else {
      const lamps = vehicles.mountHazard(hazard, node);
      if (lamps) {
        beams.set(index, { ...lamps, patches: [-1, 1].map(() => createLightPatch(root, headlight, 'vehicle', roadHeight)) });
      }
    }
    return node;
  });

  /**
   * Beach ball: drawn from the simulated ground position and height (hazardOffset, beachBallHeight), with a flat shadow on
   * the road. After a bump (`run.ballBump`) the drawn ball is kicked away and bounces off; the simulation is untouched.
   */
  function updateBall(index: number, rig: { model: TransformNode; shadow: Mesh;
    bump: { time: number; offset: number; height: number; side: number; speed: number; seq: number } | undefined },
  hazard: Course['hazards'][number], run: Run, node: TransformNode) {
    const age = run.hazardAges[index];
    let offset = hazardOffset(hazard, age);
    let clearance = beachBallHeight(age) - BALL_RADIUS;
    let along = 0;
    let spin = -Math.sign(hazard.crossing ?? 1) * Math.abs(hazard.crossing ?? 0) * crossingProgress(hazard, age) / BALL_RADIUS;
    const latest = run.ballBump;
    if (run.ballBumps === 0) rig.bump = undefined;
    else if (latest?.hazard === index && rig.bump?.time !== latest.time) {
      rig.bump = { time: latest.time, offset, height: clearance, side: latest.side, speed: latest.speed, seq: latest.seq };
    }
    const kick = rig.bump;
    const t = kick ? run.totalTime - kick.time : -1;
    if (kick && t >= 0) {
      if (t > 1.7) { node.setEnabled(false); return; }
      // Shoved away from the rider and forward, bouncing on the road three times with 55% rebound.
      offset = kick.offset - kick.side * (7.5 * t - 2.2 * t * t);
      along = kick.speed * 0.45 * t * (1 - t / 3.4);
      let rest = t, vy = 4.8, start = kick.height;
      clearance = start;
      for (let bounce = 0; bounce < 4; bounce++) {
        const land = (vy + Math.sqrt(vy * vy + 2 * 9.8 * start)) / 9.8;
        if (rest < land) { clearance = Math.max(0, start + vy * rest - 4.9 * rest * rest); break; }
        vy = 0.55 * Math.sqrt(vy * vy + 2 * 9.8 * start);
        rest -= land;
        start = 0;
        clearance = 0;
      }
      spin += -kick.side * t * 9;
    }
    const z = hazard.distance + along;
    node.position.set(center(z) + offset, elevation(z) + BALL_RADIUS + clearance, z);
    node.rotation.set(0, 0, 0);
    rig.model.rotation.z = spin;
    // The shadow is the timing tell: tight and dark while the ball is low enough to hit, larger and paler as it rises.
    const high = clamp(clearance / 2.2, 0, 1);
    const low = clearance + BALL_RADIUS < BALL_CONTACT_HEIGHT;
    rig.shadow.position.set(0, -(clearance + BALL_RADIUS) + 0.065, 0);
    rig.shadow.scaling.set(1.6 + 0.9 * high, 1, 1.6 + 0.9 * high);
    rig.shadow.visibility = (low ? 1 : 0.85) - 0.3 * high;
  }

  const event = course.freight;
  const hinges: TransformNode[] = [];
  const busRigs: { indicator: TransformNode; other: TransformNode }[] = [];
  const panels = event?.panels.map(panel => {
    const node = new TransformNode(event.kind, scene);
    node.parent = root;
    // The connector shows the next stretch before its first update positions freight.
    node.setEnabled(false);
    const { width, height, depth } = panel;
    if (event.kind === 'squeeze') {
      // Market stall awning: canvas hinged along its curb-side top edge, on a stall mast with a lantern and a pictogram sign.
      const side = panel.side ?? 1;
      hinges.push(market.mountAwning(node, side).hinge);
      hinges[hinges.length - 1].position.set(side * width / 2, height, 0);
      // The mast stands beyond the road edge, so on alley courses it stays out of the bypass lane.
      const mast = Math.max(width / 2 + 0.55, roadWidth(panel.distance) + 0.9 - side * panel.offset);
      const frame = [
        box('#3d2146', 0.4, 9.6, 0.4, side * mast, 4.8, 0, node),
        box('#2a1830', mast - width / 2 + 0.95, 0.24, 0.62, side * (width / 2 + mast + 0.4) / 2, height + 0.12, 0, node),
        box('#ffc94a', 0.5, 0.16, 0.5, side * mast, 9.7, 0, node),
        box('#2a1830', 0.12, 0.12, 1.0, side * mast, 7.2, -0.25, node),
      ];
      const merged = Mesh.MergeMeshes(frame, true, true);
      if (merged) {
        merged.parent = node;
        merged.isPickable = false;
      }
      market.mountLantern(node, panel.distance === event.panels[0].distance ? 0 : 1, side * mast, 7.0, -0.7, 1.25);
      market.mountSign(node, (side + 3) % 4, side * mast, 5.4, -0.55, 1.6);
      return node;
    }
    if (event.kind === 'pullout') {
      // Tour bus: the collision panel is 2.6 x 11 m, yawed about its centre. The model is drawn at that footprint.
      const bus = vehicles.mountTourBus(node);
      node.computeWorldMatrix(true);
      bus.model.computeWorldMatrix(true);
      const lateral = (mesh: TransformNode) => { mesh.computeWorldMatrix(true); return mesh.getAbsolutePosition().x - node.getAbsolutePosition().x; };
      // The lamp toward the road is on the opposite side to the hotel the bus leaves.
      const towardRoad = -(panel.side ?? 1);
      const [near, far] = Math.sign(lateral(bus.left)) === towardRoad ? [bus.left, bus.right] : [bus.right, bus.left];
      near.setEnabled(false);
      far.setEnabled(false);
      busRigs.push({ indicator: near, other: far });
      return node;
    }
    box(event.kind === 'cargo' ? '#ff6f4a' : '#f59934', width, height, depth, 0, height / 2, 0, node, event.kind === 'cargo' ? 'ribs' : 'steel');
    for (const edge of [-1, 1]) {
      box('#ffedac', .18, height, depth + .08, edge * (width / 2 - .13), height / 2, 0, node);
    }
    for (let i = -width / 2 + .75; i < width / 2 - .5; i += 1.15) {
      box('#262038', .5, 1.1, .06, i, 1, -.04 - depth / 2, node).rotation.z = .43;
    }
    return node;
  });
  if (event) {
    const z = event.distance;
    const x = center(z);
    const y = elevation(z);
    if (event.kind === 'squeeze') {
      // Mint guides lead into each open lane. The second lane starts after the first awning, so no guide runs under it.
      event.lanes.forEach((lane, i) => {
        for (let d = i ? event.lanes[i - 1].distance + 2 : lane.distance - 42; d < lane.distance; d += 6) {
          for (const sign of [-1, 1]) {
            const edge = lane.offset + sign * 1.65;
            strip('guide', d, d + 3.5, edge - .15, edge + .15, '#63ffcb', aboveRoad(.05));
          }
        }
      });
    } else {
      const span = roadWidth(z) + .9;
      for (const sign of [-1, 1]) {
        // The tour bus has no gantry: the hotel bay and the bus itself frame the open lane.
        if (event.kind !== 'pullout') box('#433547', .7, 10, .8, x + sign * span, y + 5, z);
        for (let d = z - 42; d < z; d += 6) {
          const lane = event.target + sign * 1.65;
          strip('guide', d, d + 3.5, lane - .15, lane + .15, '#63ffcb', aboveRoad(.05));
        }
      }
      if (event.kind !== 'pullout') box('#ff9b39', span * 2 + .7, .8, .8, x, y + 10, z);
      if (event.kind === 'cargo') {
        for (const sign of [-1, 1]) box('#30283e', .11, 6, .11, x + event.panels[0].offset + sign * 3, y + 7, z);
      }
    }
  }
  const truck = truckRamp && new TransformNode('oncoming truck', scene);
  const truckEffects = course.truck && createTruckEffects(scene, root, course, course.truck.cars, scrapeWalls, sprites);
  if (truck) {
    truck.parent = root;
    truck.setEnabled(false);
    vehicles.mountTruck(truck);
  }

  for (const batch of scenery.values()) {
    const merged = batch.length === 1 ? batch[0] : Mesh.MergeMeshes(batch, true, true);
    if (merged) {
      staticMeshes.push(merged);
      merged.parent = root;
      merged.isPickable = false;
      if (merged.material === streetlight || neon.some(mat => merged.material === mat)) {
        merged.hasVertexAlpha = true;
        merged.applyFog = false;
      }
    }
    yield;
  }
  scenery.clear();
  root.position.copyFrom(origin);
  root.computeWorldMatrix(true);
  for (const mesh of staticMeshes) mesh.freezeWorldMatrix();
  root.setEnabled(true);
  return {
    origin, course, root, slices,
    customerHand(out) {
      customerHandNode.computeWorldMatrix(true);
      return out.copyFrom(customerHandNode.getAbsolutePosition());
    },
    updateScooterLight(origin, aim, onRooftop, enabled) {
      scooterOnRoof = onRooftop;
      const hit = enabled ? findLightHit(origin, aim, scooterSurface) : undefined;
      const z = origin.z + aim.z * (hit ?? 0);
      const x = origin.x + aim.x * (hit ?? 0);
      const offset = x - center(z);
      const overHole = bridgeEvent ? overBridgeWater(bridgeEvent, z, offset)
        : breaks.some(g => z >= g.start && z < g.end && g.safe * offset <= 0);
      scooterBeam.mesh.setEnabled(hit !== undefined && hit > 0 && !overHole);
      if (hit === undefined || hit <= 0) return hit;
      scooterBeam.mesh.visibility = Math.min(1, (scooterLampReach - hit) / 5);
      scooterBeam.place(origin.x + aim.x * hit, origin.z + aim.z * hit, Math.atan2(aim.x, aim.z),
        onRooftop ? 0.55 : 1);
      return hit;
    },
    clouds,
    quake: (distance) => Math.max(flood?.quake(distance) ?? 0, helicopter?.quake(distance) ?? 0),
    update(run, distance, night, reducedMotion, gateOpen, wet, frost) {
      gate.setEnabled(gateOpen < 1);
      gate.scaling.y = 1 - gateOpen;
      // Shift time pauses during the tally. Continue the same animation phase through the connector.
      const delivered = run.deliveries > run.section;
      updateCustomer(run, reducedMotion);
      updateDeliveryZone(distance, run.totalTime + (delivered ? run.deliveryTime : 0), delivered, reducedMotion);
      updatePads(run, reducedMotion);
      collapse?.(distance, reducedMotion);
      bridge?.(distance, run, reducedMotion);
      flood?.update(distance, run.totalTime, reducedMotion);
      helicopter?.update(distance, run.totalTime, reducedMotion);
      crane?.update(distance, run.totalTime, reducedMotion);
      train?.(run, distance, night, reducedMotion);
      clouds?.update(run, distance, reducedMotion);
      if (event && panels) {
        const visible = Math.abs(event.distance - distance) < 165;
        for (const panel of panels) panel.setEnabled(visible);
        if (visible) freightPose(event, distance).forEach(({ offset, lift, fold, distance: at, side, yaw, pull }, i) => {
          if (event.kind === 'pullout') {
            // A rigid box at the road heading plus the pose yaw: game.ts tests the same box through busFrame.
            panels[i].position.set(center(at) + offset, elevation(at), at);
            panels[i].rotation.y = roadHeading(center, at) + yaw;
            // The indicator toward the road blinks while the bus pulls out; it stays lit (no blink) under reduced motion.
            const rig = busRigs[i];
            const pulling = pull > 0 && pull < 1;
            rig.indicator.setEnabled(pulling && (reducedMotion || Math.floor(run.totalTime * 3) % 2 === 0));
            rig.other.setEnabled(false);
          } else if (event.kind === 'squeeze') {
            // Awnings hang from the curbs and follow the road: the collision is measured across the road at the panel's own distance.
            panels[i].position.set(center(at) + offset, elevation(at) + lift, at);
            panels[i].rotation.y = Math.atan2(center(at + 1) - center(at - 1), 2);
            hinges[i].rotation.z = -(side ?? 1) * AWNING_STOWED * (1 - fold);
          } else {
            panels[i].position.set(center(event.distance) + offset, elevation(event.distance) + lift, event.distance);
          }
        });
      }
      updateScenery?.({ distance, night, time: run.totalTime, reducedMotion, wet, frost });
      for (const light of roadworkLights) light.setEnabled(reducedMotion || run.totalTime % 0.8 < 0.5);
      if (truck && truckRamp) {
        const z = truckDistance(truckRamp, distance);
        const visible = distance >= truckRamp.lip - TRUCK_LEAD && z > distance - 70;
        truck.setEnabled(visible);
        truckEffects?.scrape(visible ? z : undefined, run.totalTime, run.speed * 0.7, reducedMotion);
        if (visible) {
          truck.position.set(center(z), elevation(z), z);
          truck.rotation.x = truckPitch(elevation, z);
        }
      }
      hazardNodes.forEach((node, index) => {
        const hazard = hazards[index];
        const yaw = hazard.crossing ? Math.sign(hazard.crossing) * Math.PI / 2 : 0;
        const impact = run.struckTraffic.get(index);
        const age = impact ? run.totalTime - impact.time : Infinity;
        truckEffects?.impact(hazard, impact?.backwards ? age : Infinity, reducedMotion);
        const vehicleBeams = beams.get(index);
        const showBeams = night > 0 && !impact && Math.abs(hazard.distance - distance) < 115;
        vehicleBeams?.patches.forEach(({ mesh }) => mesh.setEnabled(showBeams));
        // Beyond the far plane or behind the chase camera, skip pose updates.
        if (!impact && (hazard.distance - distance > 175 || hazard.distance - distance < -25)) {
          node.setEnabled(false);
          return;
        }
        if (impact) {
          if (impact.backwards) {
            const travel = (impact.speed + 9) * Math.min(age, 0.75) + 3 * Math.min(1, Math.max(0, age - 0.75));
            const wreckZ = hazard.distance - travel;
            node.setEnabled(wreckZ > distance - 15);
            const lift = bounceHeight(age, 0.3, 16.5);
            const roll = Math.min(age, 1.35) * (reducedMotion ? 1.8 : 5.2);
            node.position.set(center(wreckZ) + impact.offset + impact.side * 5 * (1 - Math.exp(-age * 2.7)),
              elevation(wreckZ) + lift + 0.75, wreckZ);
            node.rotation.set(roll * 0.9, yaw + impact.side * roll * 0.55, impact.side * roll);
            return;
          }
          node.setEnabled(age < 1.2);
          if (age >= 1.2) return;
          const weight = hazard.kind === 'van' ? 0.8 : 1;
          const trafficZ = hazard.distance + age * (3 + impact.speed * 0.27);
          const lift = bounceHeight(age, 0, (8 + impact.speed * 0.21) * weight);
          node.rotation.set(age * 5.2 * weight, yaw + impact.side * age * 4.8, impact.side * age * 6.4 * weight);
          node.position.set(center(trafficZ) + impact.offset + impact.side * age * (9 + impact.speed * 0.25),
            elevation(trafficZ) + lift + Math.min(age * 4, 1) * 0.8, trafficZ);
          return;
        }
        const pitch = hazard.kind === 'taxi'
          ? -Math.atan((elevation(hazard.distance + 1) - elevation(hazard.distance - 1)) / 2) : 0;
        node.rotation.set(pitch, yaw, 0);
        node.setEnabled(true);
        node.position.set(center(hazard.distance) + hazardOffset(hazard, run.hazardAges[index]),
          elevation(hazard.distance), hazard.distance);
        const ballRig = ballRigs.get(index);
        if (ballRig) updateBall(index, ballRig, hazard, run, node);
        if (showBeams && vehicleBeams) {
          vehicleBeams.patches.forEach((beam, side) => {
            const lateral = (side === 0 ? -1 : 1) * vehicleBeams.lateral;
            const { front } = vehicleBeams;
            beam.place(node.position.x + Math.cos(yaw) * lateral + Math.sin(yaw) * front,
              node.position.z - Math.sin(yaw) * lateral + Math.cos(yaw) * front, yaw);
          });
        }
        const rig = cartRigs.get(index);
        if (rig) {
          // Wheels turn with the distance rolled across the road; steam rises from the vent, thicker once it moves.
          const age = run.hazardAges[index];
          const progress = crossingProgress(hazard, age);
          rig.roll(Math.abs(hazard.crossing ?? 0) * progress);
          if (hazard.distance - distance < 80) {
            const moving = progress > 0 && progress < 1;
            const vent = rig.vent(ventPoint);
            const back = -Math.sign(hazard.crossing ?? 1);
            for (let i = 0; i < 3; i++) {
              const phase = reducedMotion ? 0.25 + i * 0.25 : (run.totalTime * (moving ? 1.3 : 0.6) + i / 3) % 1;
              sprites.add(FX.steam + Math.min(5, Math.floor(phase * 6)), vent.x + back * phase * (moving ? 1.7 : 0.15),
                vent.y + phase * (moving ? 1.6 : 1.2), vent.z, 0.8 + phase * 1.4, (moving ? 0.95 : 0.7) * (1 - phase * 0.7));
            }
          }
        }
        const walk = pedestrianWalks.get(index);
        if (walk) {
          const age = run.hazardAges[index];
          const progress = crossingProgress(hazard, age);
          const stride = progress > 0 && progress < 1 ? Math.sin(age * 16) : 0;
          walk(stride);
        }
        if (hazard.kind === 'crates') {
          const impacts = run.smashedCrates.get(index);
          crateNodes.get(index)?.forEach((crate, crateIndex) => {
            const impactTime = impacts?.[crateIndex];
            const scatter = impactTime === undefined ? 0 : Math.min(1, (run.totalTime - impactTime) / 0.55);
            const side = crateIndex === 0 ? -1 : 1;
            crate.setEnabled(scatter < 1);
            crate.position.set(side * (hazard.width * 0.48 + scatter * 4.2),
              0.57 + Math.sin(scatter * Math.PI) * 2.25, scatter * 2);
            crate.rotation.z = -side * scatter * (reducedMotion ? 1.5 : 4.4);
          });
        }
      });
      pizza.rotation.y = run.elapsed * 0.9;
      // Decorative litter stands down first when the shared sprite batch is tight.
      if (sprites.free() > LITTER_SPRITE_BUDGET) litter.update(run, distance, reducedMotion);
    },
  };
}

/** `progress` hears how much has loaded, from 0 to 1. It can step back, as the first street may ask for more models. */
export async function createWorld(canvas: HTMLCanvasElement, firstCourse: Course, progress: (share: number) => void = () => {}) {
  watchModels(share => progress(share * 0.7));
  const engine = new Engine(canvas, false, { preserveDrawingBuffer: false, disableWebGL2Support: false }, false);
  if (engine.webGLVersion < 2) {
    engine.dispose();
    throw new Error('WebGL 2 is required.');
  }
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const camera = new UniversalCamera('chase', Vector3.Zero(), scene);
  const updateAtmosphere = createAtmosphere(scene, camera);
  const sprites = createSprites(scene, camera, 600);
  const mountPads = createDashPads(scene);
  const mountSlices = createSliceTrails(scene);
  const streetlight = lightMaterial(scene, 'streetlight pool', '#ffbc62');
  const headlight = lightMaterial(scene, 'headlight beam', '#fdf1bd');
  // The first two are Downtown's shop glow; the last two are the Neon Night Market's warm and red lantern pools.
  const neon = [lightMaterial(scene, 'pink spill', '#ff4582'), lightMaterial(scene, 'cyan spill', '#36eaff'),
    lightMaterial(scene, 'lantern spill', '#ffb45a'), lightMaterial(scene, 'lantern red spill', '#ff5a3c')];
  camera.minZ = 0.3;
  camera.maxZ = 165;
  // Babylon checks material readiness before checking enabled state. Exclude disabled
  // meshes (including the next street under construction) and distant static batches first.
  const candidates = { data: [] as typeof scene.meshes, length: 0 };
  // While the title screen is up this is all there is to draw, so the run's scene is left exactly as it was.
  let titleMeshes: typeof scene.meshes | undefined;
  scene.getActiveMeshCandidates = () => {
    const data = candidates.data;
    let count = 0;
    for (const mesh of titleMeshes ?? scene.meshes) {
      if (!mesh.isEnabled()) continue;
      if (mesh.isWorldMatrixFrozen && !mesh.alwaysSelectAsActiveMesh && !mesh.isInFrustum(scene.frustumPlanes)) continue;
      data[count++] = mesh;
    }
    data.length = candidates.length = count;
    return candidates;
  };
  camera.fov = 0.82;
  let portrait = false;
  type GraphicsMode = 'retro' | 'sharp';
  let graphicsMode: GraphicsMode = 'sharp';
  let mobileCap = Infinity;
  let pixelRatio = window.devicePixelRatio;
  function resize(width: number, height: number) {
    if (!width || !height) return;
    portrait = height > width;
    camera.fovMode = portrait ? Camera.FOVMODE_HORIZONTAL_FIXED : Camera.FOVMODE_VERTICAL_FIXED;
    pixelRatio = window.devicePixelRatio;
    const long = Math.max(width, height);
    const short = Math.min(width, height);
    const scale = graphicsMode === 'sharp'
      ? Math.min(pixelRatio, mobileCap, 1920 / long, 1080 / short)
      : (portrait ? 360 : 480) / long;
    engine.setSize(Math.round(width * scale), Math.round(height * scale));
  }
  function limitMobileResolution() {
    if (mobileCap !== Infinity || pixelRatio <= 1) return;
    mobileCap = 1;
    resize(canvas.clientWidth, canvas.clientHeight);
  }
  function setGraphicsMode(mode: GraphicsMode) {
    mobileCap = Infinity;
    graphicsMode = mode;
    resize(canvas.clientWidth, canvas.clientHeight);
  }
  const displayObserver = new ResizeObserver(([entry]) => {
    resize(entry.contentRect.width, entry.contentRect.height);
    // Resizing clears the canvas after this frame was drawn. The header comes back as a run leaves the title screen, so
    // draw again or the game blinks.
    if (scene.activeCamera && scene.getFrameId()) scene.render();
  });
  resize(canvas.clientWidth, canvas.clientHeight);
  displayObserver.observe(canvas);
  scene.onDisposeObservable.addOnce(() => displayObserver.disconnect());
  const materials = new Map<string, StandardMaterial>();
  const textures = new Map<Tile, Texture>();
  const luminous: StandardMaterial[] = [];
  const walls: StandardMaterial[] = [];
  function material(color: string, tile?: Tile) {
    const key = tile ? color + tile : color;
    const cached = materials.get(key);
    if (cached) return cached;
    const mat = new StandardMaterial(key, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = mat.diffuseColor.scale(0.26);
    mat.specularColor = Color3.Black();
    if (tile) {
      let texture = textures.get(tile);
      if (!texture) {
        texture = new Texture(tiles[tile], scene, false, true, Texture.NEAREST_NEAREST_MIPLINEAR);
        textures.set(tile, texture);
      }
      if (tile === 'panels') {
        mat.disableLighting = true;
        mat.emissiveColor = Color3.Black();
        mat.emissiveTexture = texture;
      } else mat.diffuseTexture = texture;
      if (dimsAtNight(tile)) walls.push(mat);
      if (['arrow', 'bolt', 'disc', 'shop', 'slice', 'windows'].includes(tile)) luminous.push(mat);
    }
    materials.set(key, mat);
    return mat;
  }
  function box(color: string, width: number, height: number, depth: number, x: number, y: number, z: number, parent: TransformNode) {
    return boxMesh(scene, material(color), width, height, depth, x, y, z, parent);
  }
  const snowy: [color: string, tile?: Tile][] = [['#a4473b'], ['#30283e'], [BEACH_GROUND, 'sand'],
    ...Object.values(SCENERY).map(({ land }): [string, Tile] => [land.color, land.kind === 'lawn' ? 'grass' : 'slabs'])];
  const roofs = snowy.map(([color, tile]) => ({ mat: material(color, tile), base: Color3.FromHexString(color) }));
  const snowColor = Color3.FromHexString('#d8efff');
  const road = material('#454356', 'asphalt');
  const dryRoad = road.diffuseColor.clone();
  const wetRoad = Color3.FromHexString('#242338');
  const lampFixtures = [material('#ffce72'), material('#fff3bf'), material('#f9da9b')];
  const fixtureEmissions = lampFixtures.map((fixture) => fixture.emissiveColor.clone());

  const bike = new TransformNode('scooter', scene);
  // Only pizza boxes share these materials, including the customer's copy.
  const lid = material('#ffe6a5').clone('custom lid');
  const carton = material('#e8bc78').clone('custom carton');
  const looseBox = new TransformNode('airborne pizza box', scene);
  boxMesh(scene, lid, 0.68, 0.12, 0.47, 0, 0, 0, looseBox);
  boxMesh(scene, material('#ffffff', 'slice'), 0.4, 0.018, 0.36, 0, 0.069, 0, looseBox);
  const boxSkins = createBoxSkins(scene);
  // The loose and held boxes turn about their middle, so a design hangs from where the thin box's bottom was.
  boxSkins.dress(looseBox, -0.06);
  looseBox.setEnabled(false);
  // Confetti for the both-arms-up pose: a small pool of colored scraps, driven by confettiPiece().
  const confettiColors = ['#ff5d73', '#ffd04a', '#69e6af', '#5bc0ff', '#ffffff', '#c58bff'];
  const confetti = Array.from({ length: 30 }, (_, i) => {
    const piece = boxMesh(scene, material(confettiColors[i % confettiColors.length]), 0.16, 0.025, 0.1, 0, 0, 0);
    piece.setEnabled(false);
    return piece;
  });
  const shadow = CreateCylinder('scooter shadow', { diameter: 1.25, height: 0.012, tessellation: 8 }, scene);
  shadow.material = material('#2f2c42');
  shadow.scaling.z = 1.55;
  const rider = new TransformNode('rider rig', scene);
  rider.parent = bike;
  const [courier, pieces, heads, scooter, vehicles, mountPedestrian, prop, market, beach] = await Promise.all([
    loadModel(courierUrl, scene).then(meshes => meshes[0]),
    loadModel(wardrobeUrl, scene).then(meshes => meshes[0]),
    loadModel(headsUrl, scene).then(meshes => meshes[0]),
    loadModel(scooterUrl, scene).then(meshes => meshes[0]),
    loadVehicles(scene),
    loadPedestrians(scene),
    loadProps(scene),
    loadMarket(scene),
    loadBeach(scene),
  ]);
  const riderArms = ['Arm.L', 'Arm.R'].map(name => {
    const arm = courier.getChildMeshes().find(mesh => mesh.name === name);
    if (!arm) throw new Error(`Missing courier joint ${name}`);
    arm.rotationQuaternion = null;
    return arm;
  });
  for (const model of [courier, scooter]) {
    model.parent = rider;
    for (const mesh of model.getChildMeshes()) mesh.isPickable = false;
  }
  // The GLB uses one palette atlas. Replace only the four enamel chips,
  // preserving the vent pattern, tires, lights and every original UV.
  const enamel = scooter.getChildMeshes()[0].material as PBRMaterial;
  const original = enamel.albedoTexture!;
  const chips = [0xcc403e, 0xed6053, 0x982e37, 0x652c36];
  const pixels = await original.readPixels() as Uint8Array | null;
  const { width, height: atlasHeight } = original.getSize();
  // A patterned paint swaps the scooter's and wheels' texture coordinates as well (scooter-patterns.ts).
  const panels = pixels && (scooter.getChildMeshes() as Mesh[]).filter(mesh => mesh.material === enamel).map(mesh => {
    const plain = Float32Array.from(mesh.getVerticesData(VertexBuffer.UVKind)!);
    mesh.setVerticesData(VertexBuffer.UVKind, plain, true);
    return { mesh, plain, wrapped: patternUVs(mesh.getVerticesData(VertexBuffer.PositionKind)!,
      mesh.getVerticesData(VertexBuffer.NormalKind)!, plain, mesh.getIndices()!, pixels) };
  });
  let skin: RawTexture | undefined;
  let pattern: string | undefined;
  /** Draws the pattern `id` on the panels, or puts the model's coordinates back for a plain paint. */
  function wrap(id: string | undefined) {
    if (!pixels || !panels) return;
    if (id) {
      const picture = scooterTexture(pixels, id);
      if (skin) skin.update(picture);
      else skin = RawTexture.CreateRGBATexture(picture, PATTERN_SIZE, PATTERN_SIZE, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
      enamel.albedoTexture = skin;
    }
    if (!id !== !pattern) for (const { mesh, plain, wrapped } of panels) mesh.updateVerticesData(VertexBuffer.UVKind, id ? wrapped : plain);
    pattern = id;
  }
  const landscape = window.matchMedia('(orientation: landscape)');
  let preview = false;
  // Garage free camera: orbit state lives in garage-camera.ts, the renderer only places the eye.
  const garage = createCamera('paint');
  const baseMinZ = camera.minZ;
  let helmetMeasured = false;
  function setGarageFocus(slot: GarageSlot) { setSlot(garage, slot, reducedMotion.matches); }
  function orbitGarage(dx: number, dy: number) { orbitCamera(garage, dx, dy); }
  function releaseGarage() { release(garage); }
  function resetGarage() { Object.assign(garage, createCamera('paint')); }
  let custom: RawTexture | undefined;
  // The crash and title couriers share this material, so they follow the look too (courier-atlas.ts).
  const coat = courier.getChildMeshes().find(mesh => mesh.name === 'Body')!.material as PBRMaterial;
  const stock = coat.albedoTexture!;
  const atlas = await stock.readPixels() as Uint8Array | null;
  let shell: RawTexture | undefined;
  let worn: string | undefined;
  let outfitWorn = catalog.outfit[0].id;
  // Heads, hair and hats (wardrobe.ts), on the riding courier first and then on the crash and title ones.
  const courierPart = (name: string) => courier.getChildMeshes().find(mesh => mesh.name === name) as Mesh;
  const [body, shellPart] = [courierPart('Body'), courierPart('Helmet')];
  const wardrobe = createWardrobe(pieces.getChildMeshes(), heads.getChildMeshes(), coat, body.position);
  /** Test hook (?manualClock or ?debug): items tried on over the menu's look, including hats not on sale. */
  let tryOn: Partial<Look> = {};
  let asked: (Look & { garage: boolean }) | undefined;
  function paint(next: Look & { garage: boolean }) {
    asked = next;
    const { paint: id, rider: who, helmet, box, jacket, outfit, flame, garage } = { ...next, ...tryOn };
    preview = garage;
    // The menu repaints every so often, mostly with the same look.
    const look = [id, who, helmet, box, jacket, outfit, flame].join();
    if (look === worn) return;
    worn = look;
    sprites.paintFlame(flame);
    boxSkins.show(box);
    const design = catalog.box.find(item => item.id === box) ?? catalog.box[0];
    lid.diffuseColor = Color3.FromHexString(design.color);
    carton.diffuseColor = Color3.FromHexString(design.trim);
    lid.emissiveColor = lid.diffuseColor.scale(.26);
    carton.emissiveColor = carton.diffuseColor.scale(.26);
    coat.albedoTexture = stock;
    if (atlas && stock.getSize().width === ATLAS && stock.getSize().height === ATLAS) {
      const clothes = catalog.outfit.find(item => item.id === outfit) ?? catalog.outfit[0];
      outfitWorn = clothes.id;
      // Some hats have a shape but are not in the catalog yet.
      const headgear = catalog.helmet.find(item => item.id === helmet)
        ?? (hats.includes(helmet) ? { id: helmet, name: helmet, price: 0, color: '#000000' } : catalog.helmet[0]);
      wardrobe.dress(wear({ rider: who, outfit: clothes.id, helmet: headgear.id }));
      const copy = composeAtlas(atlas, { rider: who, outfit: clothes, helmet: headgear,
        jacket: catalog.jacket.find(item => item.id === jacket) ?? catalog.jacket[0] });
      if (copy !== atlas) {
        if (shell) shell.update(copy);
        else shell = RawTexture.CreateRGBATexture(copy, ATLAS, ATLAS, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
        coat.albedoTexture = shell;
      }
    }
    // Patterns held back from the catalog are drawn too.
    wrap(patterns.includes(id) && panels ? id : undefined);
    if (pattern) return;
    const item = paints.find(p => p.id === id);
    if (!item || isStarter(item) || !pixels) {
      enamel.albedoTexture = original;
      return;
    }
    const base = Color3.FromHexString(item.color);
    // A two-tone paint puts its trim on the two shaded chips: cowl flanks, tail cap, sill and fender edges.
    const trim = item.trim ? Color3.FromHexString(item.trim) : undefined;
    const shades = [base, Color3.Lerp(base, Color3.White(), .32), trim ?? base.scale(.72), trim?.scale(.66) ?? base.scale(.48)];
    const copy = pixels.slice();
    for (let i = 0; i < copy.length; i += 4) {
      const index = chips.indexOf(copy[i] << 16 | copy[i + 1] << 8 | copy[i + 2]);
      if (index >= 0) copy.set(shades[index].asArray().map(c => Math.round(c * 255)), i);
    }
    if (custom) custom.update(copy);
    else custom = RawTexture.CreateRGBATexture(copy, width, atlasHeight, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
    enamel.albedoTexture = custom;
  }

  // Both wheels roll about their axles; the tire facets alternate shade so the spin reads.
  const wheels = ['Front wheel', 'Rear wheel'].flatMap((name) =>
    scooter.getDescendants(false, (node) => node.name === name) as TransformNode[]);
  let wheelRoll = 0;
  // Local to the rig, just ahead of the modeled front lens.
  const lampEmitter = new Vector3(0, 1.23, 0.80);
  const lampDirection = new Vector3(0, -Math.sin(scooterLampPitch), Math.cos(scooterLampPitch));
  const lampOrigin = Vector3.Zero();
  const lampAim = Vector3.Zero();
  const scooterLight = createScooterBeam(rider, lampEmitter);
  const pizzaPack = new TransformNode('pizza pack', scene);
  boxMesh(scene, carton, 0.68, 0.11, 0.47, 0, 0.055, 0, pizzaPack);
  boxMesh(scene, lid, 0.65, 0.10, 0.45, 0, 0.16, 0.01, pizzaPack);
  boxMesh(scene, material('#ffffff', 'slice'), 0.4, 0.018, 0.36, 0, 0.219, 0.01, pizzaPack);
  const strapPieces = [-0.245, 0.245].flatMap(x => [
    box('#563e36', 0.043, 0.015, 0.49, x, 0.2175, 0, pizzaPack),
    box('#563e36', 0.043, 0.22, 0.014, x, 0.11, -0.24, pizzaPack),
    box('#563e36', 0.043, 0.22, 0.014, x, 0.11, 0.24, pizzaPack),
  ]);
  const straps = Mesh.MergeMeshes(strapPieces);
  if (straps) straps.parent = pizzaPack;
  boxSkins.dress(pizzaPack);
  // The GLB rack has a level load surface at y = 0.925.
  pizzaPack.parent = rider;
  pizzaPack.position.set(0, 0.925, -0.91);
  // Suspension, rack rattle, landing effects and tyre marks (src/scooter-contact.ts).
  const contact = createScooterContact(scene, sprites, rider, pizzaPack, wheels);
  const mystery = createMysteryFx(scene, sprites, FX, bike, rider, pizzaPack, material('#563e36'));
  // Billboard effects: exhaust smoke, landing dust and rain splashes keep their world position once emitted.
  const puffs: { x: number; y: number; z: number; age: number; kind: 'smoke' | 'dust' | 'tire'; vx: number; size?: number }[] = [];
  const splashes: { x: number; y: number; z: number; age: number }[] = [];
  let splashClock = 0;
  const drawCombo = createComboEffects(sprites);
  const fxPoint = Vector3.Zero();
  const flakes = Array.from({ length: 80 }, (_, i) => ({
    x: (i * 41 % 83) / 83, y: (i * 59 % 79) / 79, z: (i * 23 % 89) / 89, speed: 0.6 + (i * 19 % 11) / 22, size: (i * 7 % 5) / 5 }));
  // Rider arm calibration: sign of rotation.x that lifts an arm, and the swing at raise = 1 (straight up from the grip).
const RIDER_ARM_SIGN = -1;
const RIDER_ARM_RAISE = 2.6;
const WEATHER_DEPTH = 46;
  let puffClock = 0;
  /** Animates the flame shown in the garage, where the run's clock stands still. */
  let previewClock = 0;
  /** Three flame sprites stacked behind the rack. `size` 1 is a level turbo. */
  function flameStack(cells: number, frame: number, size: number, emit: (x: number, y: number, z: number) => Vector3) {
    for (let i = 0; i < 3; i++) {
      const at = emit(0, 0.5 + i * 0.1, -1.45 - i * 0.62);
      sprites.add(cells + (frame + i * 2) % 6, at.x, at.y + 0.25, at.z, (1.7 - i * 0.3) * size, 1 - i * 0.18, 0, 1.2);
    }
  }

  const target = Vector3.Zero();
  const fixedEye = Vector3.Zero();
  const fixedAim = Vector3.Zero();
  let fixedCourse: typeof active.course | undefined;
  const throwTarget = Vector3.Zero();
  let wheelie = 0;
  let brakeDip = 0;
  let lensBase = camera.fov;
  let widening = 0;
  const rigHook = ['manualClock', 'debug'].some(flag => new URLSearchParams(location.search).has(flag));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Test hook (?manualClock or ?debug): scene cost of the last frame, for comparing districts.
  if (rigHook) (window as unknown as { sceneStats?: () => unknown }).sceneStats = () => ({
    // The pizzeria's picture, while that is what is drawn.
    title: titleMeshes && { fov: camera.fov, yaw: camera.rotation.y, pitch: camera.rotation.x },
    // What this frame should show but Babylon leaves out, because a shader or texture is not ready.
    missing: (titleMeshes ?? scene.meshes).filter(mesh => mesh.material && mesh.isEnabled() && !mesh.isReady(true)).map(mesh => mesh.name),
    meshes: scene.meshes.length, enabledMeshes: scene.meshes.filter(mesh => mesh.isEnabled()).length,
    activeMeshes: scene.getActiveMeshes().length, activeIndices: scene.getActiveIndices(),
    drawCalls: (engine as unknown as { _drawCalls: { current: number } })._drawCalls.current,
    pullout: scene.transformNodes.filter(node => node.name === 'pullout').map(node => ({
      enabled: node.isEnabled(), x: node.position.x, y: node.position.y, z: node.position.z, yaw: node.rotation.y,
      indicators: node.getDescendants(false, child => child.name.includes('Indicator')).map(lamp => (lamp as TransformNode).isEnabled(false)),
    })),
    beachballs: scene.transformNodes.filter(node => node.name === 'beachball').map(node => ({
      enabled: node.isEnabled(), x: node.position.x, y: node.position.y, z: node.position.z,
    })),
    squeeze: scene.transformNodes.filter(node => node.name === 'squeeze').map(node => ({
      enabled: node.isEnabled(), x: node.position.x, y: node.position.y, z: node.position.z, yaw: node.rotation.y,
      hinge: (node.getChildren().find(child => child.name === 'awning hinge') as TransformNode | undefined)?.rotation.z,
    })),
  });
  // Test hook (?manualClock or ?debug): park the camera at an offset from the rider for top-down and close-up checks.
  let cameraOverride: { eye: [number, number, number]; aim: [number, number, number]; fov?: number; absolute?: boolean } | undefined;
  if (rigHook) (window as unknown as { setCamera?: (view?: typeof cameraOverride) => void }).setCamera = view => { cameraOverride = view; };
  const wipeout = createWipeout(scene, material, courier);
  // The crash courier shares the body's geometry. It is added after the wipeout has cloned the courier.
  const crashPart = (name: string) => wipeout.parts.find(mesh => mesh.name === name)!;
  // The riding courier's neck: the head pieces and the helmet turn on it.
  const neck = new TransformNode('courier neck', scene);
  neck.parent = body;
  neck.setPivotPoint(NECK);
  shellPart.parent = neck;
  shellPart.position.setAll(0);
  wardrobe.add({ head: neck, back: body, helmet: shellPart, bodies: [body], arms: riderArms });
  wardrobe.add({ head: crashPart('Body'), back: crashPart('Body'), helmet: crashPart('Helmet'), bodies: [],
    arms: [crashPart('Arm.L'), crashPart('Arm.R')], expression: 'shock' });
  if (rigHook) (window as unknown as { tryOn?: (items: Partial<Look>) => void }).tryOn = items => {
    tryOn = items;
    worn = undefined;
    if (asked) paint(asked);
  };
  /** The clocks at the last swing step, so the motion follows the simulation. Only one of them runs at a time. */
  let swingTime = 0;
  let swingBeat = 0;
  let wasAirborne = false;
  // Boost-entry tracking: the ignition puff and backfire fire once per entry, never on a refresh.
  const exhaustFx = createExhaustFx();
  const turboFx = createTurboFx(sprites, FX);
  const turboRing = createTurboRing(scene);
  let flameHold = 0;
  /** Touchdown thump applied to the chase camera last frame, undone before the camera eases again. */
  let thumpApplied = 0;
  /** Where the chase camera is while an opening shot moves the lens elsewhere. It keeps easing underneath. */
  const chaseEye = Vector3.Zero();
  let introShown = false;
  let burnout = 0;
  let tirePuffs = 0;
  function prepare(course: Course, origin: Vector3) {
    const root = new TransformNode(`stretch-${course.section}`, scene);
    root.setEnabled(false);
    return { root, work: buildStretch(scene, material, course, origin, root, streetlight, headlight, neon, vehicles, mountPedestrian, prop, sprites, mountPads, lid, boxSkins, market, beach, mountSlices) };
  }

  function finish(work: Generator<void, Stretch>) {
    let result = work.next();
    while (!result.done) result = work.next();
    return result.value;
  }

  // The train's models load up front only when the first street needs them.
  if (firstCourse.train) await loadTrain(scene);
  let active = finish(prepare(firstCourse, Vector3.Zero()).work);
  let outgoing: Stretch | undefined;
  let upcoming: Stretch | undefined;
  let pending: ReturnType<typeof prepare> | undefined;

  function prepareNext() {
    const course = makeCourse(active.course.section + 1, active.course.seed);
    const origin = active.origin.add(new Vector3(
      active.course.center(TRACK_END) - course.center(0),
      active.course.elevation(TRACK_END) - course.elevation(0),
      TRACK_END,
    ));
    return prepare(course, origin);
  }

  // Weather particles are fixed in the world, so the rider drives through them.
  const weatherZ = (seed: number, z: number) => z - 6 + (((seed * WEATHER_DEPTH - z + 6) % WEATHER_DEPTH) + WEATHER_DEPTH) % WEATHER_DEPTH;
  function drawWeather(wet: number, frost: number, run: Run, x: number, y: number, z: number, step: number) {
    const { elevation } = active.course;
    const ground = (zz: number) => active.origin.y + elevation(zz - active.origin.z);
    // Splash rings where drops reach the road, scattered ahead of the rider and faded with the rain.
    if (wet > 0.02) {
      for (splashClock += step * 26 * wet; splashClock >= 1; splashClock--) {
        if (splashes.length >= 40) break;
        const sz = z + 3 + Math.random() * 30;
        splashes.push({ x: x + (Math.random() - 0.5) * 15, y: ground(sz) + 0.06, z: sz, age: 0 });
      }
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      const splash = splashes[i];
      splash.age += step;
      if (splash.age > 0.33) { splashes.splice(i, 1); continue; }
      sprites.add(FX.splash + Math.min(2, Math.floor(splash.age / 0.11)), splash.x, splash.y, splash.z, 0.9, 0.85 * (1 - splash.age * 2) * Math.min(1, wet * 2));
    }
    if (frost > 0.02) {
      flakes.slice(0, Math.ceil(flakes.length * frost)).forEach((flake, i) => {
        flake.y -= step * 2.6 * flake.speed / 15;
        if (flake.y <= 0) flake.y = 1;
        const dz = weatherZ(flake.z, z);
        const dx = x + (flake.x - 0.5) * 26 + Math.sin(run.totalTime * (0.7 + flake.speed) + i) * 0.8;
        sprites.add(FX.flake, dx, ground(dz) + 0.3 + flake.y * 13, dz, 0.25 + flake.size * 0.3, 0.95 * frost, 0);
      });
    }
  }

  // The title screen: the pizzeria is built on first use and placed around wherever the run parked the scooter.
  let titleFrame: TitleFrame | undefined;
  let framing: { aspect: number; area?: FreeArea; view: View } | undefined;
  let shop: ReturnType<typeof buildShop> | undefined;
  /** What the title screen changed and no later frame would set again. */
  let beforeTitle: { fov: number; minZ: number; lightFrom: Vector3; up: Vector3; roll: number } | undefined;
  /** The street whose meshes were queued for warming, and those still to do. */
  let warmed: Stretch | undefined;
  let cold: typeof scene.meshes = [];
  function setTitle(frame?: TitleFrame) { titleFrame = frame; }

  function buildShop() {
    const root = new TransformNode('pizzeria', scene);
    const pizzeria = createPizzeria(scene, root, {
      sprites,
      mountCar: node => { vehicles.mountHazard({ kind: 'taxi', width: 1.47, length: 2.71 } as Course['hazards'][number], node); },
    });
    const man = createTitleCourier(body, shellPart);
    wardrobe.add({ head: man.head, back: man.torso, helmet: man.helmet, bodies: [man.torso], arms: [] });
    const meshes = [...pizzeria.meshes, ...rider.getChildMeshes(), scene.getMeshByName('effect sprites')!];
    return { root, pizzeria, man, meshes };
  }

  function drawTitle({ pose, leave, area }: TitleFrame, run: Run, delta: number, distance: number, offset: number, surfaceHeight: number) {
    shop ??= buildShop();
    const { center, elevation } = active.course;
    const light = scene.getLightByName('sky light') as HemisphericLight;
    // The first frame has the shop to build.
    const warm = beforeTitle !== undefined && leave === undefined;
    beforeTitle ??= { fov: camera.fov, minZ: camera.minZ, lightFrom: light.direction.clone(), up: camera.upVector.clone(), roll: camera.rotation.z };
    // The scooter stays where the run put it, level and still.
    const x = active.origin.x + center(distance) + offset;
    const y = active.origin.y + elevation(distance) + surfaceHeight;
    const z = active.origin.z + distance;
    bike.position.set(x, y + 0.02, z);
    bike.rotation.y = Math.atan2(center(distance + 2) - center(distance), 2);
    wheelie = brakeDip = widening = flameHold = thumpApplied = 0;
    puffs.length = splashes.length = 0;
    introShown = false;
    contact.body(run, delta, false, true);
    contact.pack(run, delta, false, true, distance, offset, active.course);
    wardrobe.rest();
    rider.setEnabled(true);
    rider.scaling.setAll(1);
    rider.rotation.setAll(0);
    contact.effects(run, delta, { reduced: true, hidden: true, stretch: active, pose: rider.computeWorldMatrix(true),
      distance, offset, height: surfaceHeight, surfaceHeight, speed: 0 });
    for (const arm of riderArms) arm.rotation.x = arm.rotation.z = 0;
    pizzaPack.setEnabled(true);
    scooterLight.mesh.setEnabled(false);
    wipeout.hide();
    shop.man.pose(pose.look, pose.breathe);

    // Turn and place the shop so that its parking spot is under the scooter.
    const aspect = engine.getRenderWidth() / engine.getRenderHeight();
    const hero = titleHero(aspect);
    const turn = bike.rotation.y - TITLE_HEADING;
    shop.root.rotation.y = turn;
    shop.root.position.set(x - hero.x * Math.cos(turn) - hero.z * Math.sin(turn), y,
      z + hero.x * Math.sin(turn) - hero.z * Math.cos(turn));
    shop.pizzeria.setEnabled(true);
    shop.pizzeria.draw(pose, aspect);

    scene.clearColor.copyFrom(TITLE_SKY);
    const from = TITLE_LIGHT.direction;
    light.direction.set(from.x * Math.cos(turn) + from.z * Math.sin(turn), from.y, from.z * Math.cos(turn) - from.x * Math.sin(turn));
    light.diffuse.copyFrom(TITLE_LIGHT.diffuse);
    light.groundColor.copyFrom(TITLE_LIGHT.ground);
    light.intensity = TITLE_LIGHT.intensity;

    // The view is in the scooter's frame, like the opening shots.
    if (!framing || framing.aspect !== aspect || framing.area !== area) framing = { aspect, area, view: titleView(aspect, area) };
    const still = framing.view;
    const view = leave === undefined ? still : leaveView(still, leave);
    const cos = Math.cos(bike.rotation.y), sin = Math.sin(bike.rotation.y);
    const ex = Math.sin(view.yaw) * view.radius, ez = Math.cos(view.yaw) * view.radius;
    camera.minZ = baseMinZ;
    camera.position.set(x + ex * cos + ez * sin, y + view.height, z - ex * sin + ez * cos);
    // Babylon keeps a rolled up vector from an opening shot, which would tilt this view.
    camera.upVector.copyFromFloats(0, 1, 0);
    target.set(x + view.aim.x * cos + view.aim.z * sin, y + view.aim.y, z - view.aim.x * sin + view.aim.z * cos);
    camera.setTarget(target);
    camera.rotation.z = view.roll;
    camera.fov = view.fov;
    // The test hook describes the street, which is not drawn now.
    if (rigHook) (window as unknown as { riderRig?: unknown }).riderRig = undefined;
    if (warm) warmStreet(shop.meshes);
    titleMeshes = shop.meshes;
    sprites.draw();
    scene.render();
  }

  /**
   * Compiles and draws the hidden street a few meshes at a time, under the title frame that covers it. Otherwise the cut
   * to the countdown would do it all at once: a long stutter, with parts missing. At most a few milliseconds a frame.
   */
  function warmStreet(shown: typeof scene.meshes) {
    if (warmed !== active) {
      warmed = active;
      cold = scene.meshes.filter(mesh => mesh.material && mesh.isEnabled() && !shown.includes(mesh));
    }
    const deadline = performance.now() + 4;
    for (let left = cold.length; left > 0 && performance.now() < deadline; left--) {
      const mesh = cold.shift()!;
      // Its shader is still compiling: come back to it on a later frame.
      if (!mesh.isReady(true)) { cold.push(mesh); continue; }
      const always = mesh.alwaysSelectAsActiveMesh;
      mesh.alwaysSelectAsActiveMesh = true;
      titleMeshes = [mesh];
      scene.render();
      mesh.alwaysSelectAsActiveMesh = always;
    }
  }

  /** Puts back what drawTitle changed. True on the first frame after the title screen. */
  function leaveTitle() {
    if (!beforeTitle || !shop) return false;
    shop.pizzeria.setEnabled(false);
    shop.man.release();
    (scene.getLightByName('sky light') as HemisphericLight).direction.copyFrom(beforeTitle.lightFrom);
    camera.fov = beforeTitle.fov;
    camera.minZ = beforeTitle.minZ;
    // Babylon rebuilds the up vector when the roll changes: settle it on the old roll, then put the old vector back.
    camera.rotation.z = beforeTitle.roll;
    camera.getViewMatrix(true);
    camera.upVector.copyFrom(beforeTitle.up);
    titleMeshes = beforeTitle = undefined;
    return true;
  }

  function draw(run: Run, delta: number, distance = run.distance, offset = run.offset, surfaceHeight = riderHeight(run), shot?: IntroPose & { slammed: boolean }) {
    if (graphicsMode === 'sharp' && pixelRatio !== window.devicePixelRatio) {
      resize(canvas.clientWidth, canvas.clientHeight);
    }
    if (run.section < active.course.section || run.course.seed !== active.course.seed) {
      active.root.dispose();
      outgoing?.root.dispose();
      upcoming?.root.dispose();
      pending?.root.dispose();
      outgoing = upcoming = pending = undefined;
      active = finish(prepare(run.course, Vector3.Zero()).work);
      delta = 1;
    } else if (run.section > active.course.section) {
      outgoing?.root.dispose();
      outgoing = active;
      outgoing.updateScooterLight(lampOrigin, lampAim, false, false);
      active = upcoming ?? finish((pending ?? prepareNext()).work);
      upcoming = pending = undefined;
    }

    if (outgoing && distance > 45) {
      outgoing.root.dispose();
      outgoing = undefined;
    }
    if (run.deliveries > run.section && !upcoming) {
      pending ??= prepareNext();
      // Spread geometry creation and merges across frames during the delivery tally.
      const deadline = run.phase === 'delivery' && run.deliveryTime >= DELIVERY_CUT - 0.35
        ? Infinity : performance.now() + 2.5;
      do {
        const result = pending.work.next();
        if (result.done) {
          upcoming = result.value;
          pending = undefined;
          break;
        }
      } while (performance.now() < deadline);
    } else if (run.deliveries <= run.section) {
      // Retrying the first stretch while its successor is still queued clears that work.
      upcoming?.root.dispose();
      pending?.root.dispose();
      upcoming = pending = undefined;
    }

    // The garage preview wins over the title screen.
    if (titleFrame && !preview) {
      drawTitle(titleFrame, run, delta, distance, offset, surfaceHeight);
      return;
    }
    const cameBack = leaveTitle();

    const { center, elevation, ramps } = active.course;
    /** Puts a view in the scooter's frame into the world, for a scooter at `base` facing `heading`. */
    const placeView = (view: View, base: Vector3, heading: number, eye: Vector3, aim: Vector3) => {
      const cos = Math.cos(heading), sin = Math.sin(heading);
      const ex = Math.sin(view.yaw) * view.radius, ez = Math.cos(view.yaw) * view.radius;
      const wz = base.z - ex * sin + ez * cos;
      eye.set(base.x + ex * cos + ez * sin, Math.max(base.y + view.height, active.origin.y + elevation(wz - active.origin.z) + 0.2), wz);
      aim.set(base.x + view.aim.x * cos + view.aim.z * sin, base.y + view.aim.y, base.z - view.aim.x * sin + view.aim.z * cos);
    };
    /** Keeps the delivery close-up on this side of the underpass walls and shop fronts. */
    const keepOnRoad = (eye: Vector3) => {
      const along = eye.z - active.origin.z;
      const middle = active.origin.x + center(along), edge = active.course.roadWidth(along) - 0.4;
      eye.x = Math.max(middle - edge, Math.min(middle + edge, eye.x));
    };
    const x = active.origin.x + center(distance) + offset;
    const y = active.origin.y + elevation(distance);
    const z = active.origin.z + distance;
    const roof = active.course.rooftop;
    const rampHeight = run.onRooftop && roof
      ? rooftopHeight(distance, roof) + rampSurface(distance, offset, [roof.ramp])
      : rampSurface(distance, offset, ramps);
    // Cloud Hop draws level clouds over a hilly road, and they give under the scooter.
    const cloudRide = active.clouds?.ride(run, distance, reducedMotion.matches);
    const height = Math.max(surfaceHeight, rampHeight) + (cloudRide?.lift ?? 0);
    const cutting = run.phase === 'delivery';
    // The box and the win pose belong to the delivery this stretch ends with; a miss never gets here.
    const celebrating = run.deliveries > run.section && active.course.section === run.section;
    const variants = deliveryVariants(active.course.seed, active.course.section + 1);
    const poseState = celebrating ? riderPoseState(variants.riderPose, run.deliveryTime, reducedMotion.matches) : undefined;
    const ease = (value: number) => {
      const time = Math.min(1, Math.max(0, value));
      return time * time * (3 - 2 * time);
    };
    const sweepRemaining = ease((DELIVERY_CUT - run.deliveryTime) / BEAT_SWEEP_OUT);
    const sweep = cutting && !reducedMotion.matches
      ? ease(run.deliveryTime / BEAT_SWEEP_IN) * sweepRemaining : 0;
    const wheelieTarget = run.boost > 0 && run.airHeight <= 0 && !cutting && !reducedMotion.matches ? 1 : 0;
    // Braking nose dip: the front end dives while the scooter sheds speed, then settles level as it comes to a stop.
    const brakeTarget = cutting && !reducedMotion.matches ? ease(run.speed / 14) : 0;
    brakeDip += (brakeTarget - brakeDip) * (1 - Math.exp(-delta * (brakeTarget > brakeDip ? 18 : 12)));
    wheelie += (wheelieTarget - wheelie) * (1 - Math.exp(-delta * (wheelieTarget ? 15 : 5)));
    // Opening shots and the kick at GO. Presentation only: the run stands still until GO and drives as before after it.
    const kicking = run.phase === 'run' && !run.impact && !reducedMotion.matches;
    // The wheelie out of the bay is timed in shift time, so after a late delivery it carries on into the next course.
    const kick = kicking && run.relaunch ? relaunchKick(run.totalTime - run.relaunch.time, run.boost > 0)
      : launchKick(kicking && run.section === 0 && run.elapsed < KICK_TIME ? run.elapsed : -1);
    bike.position.set(x, y + height - FALL_DROP * (run.falling ?? 0) ** 2 + 0.02 + (wheelie + (poseState?.wheelie ?? 0) * 0.6 + kick.wheelie * 1.2) * 0.21, z);
    if (!reducedMotion.matches) wheelRoll = (wheelRoll + run.speed * Math.min(delta, 0.1) / WHEEL_RADIUS) % (Math.PI * 2);
    if (shot) burnout = (burnout + shot.spin * Math.min(delta, 0.1)) % (Math.PI * 2);
    for (const wheel of wheels) wheel.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), wheelRoll + (wheel.name === 'Rear wheel' ? burnout : 0));
    const loose = run.loosePizza;
    looseBox.setEnabled(Boolean(loose));
    pizzaPack.setEnabled(!loose);
    if (loose) {
      const pose = loosePizzaPose(loose);
      looseBox.position.set(x - offset + pose.offset, y + height + pose.lift, z - 0.7);
      looseBox.rotation.set(0.25, loose.age * 4.5, 0.18);
    }
    const crash = run.crash;
    const crashAge = crash ? run.totalTime - crash.time : Infinity;
    const showingCrash = run.falling === undefined && crash?.section === run.section && run.phase === 'run'
      && crashAge < WIPEOUT_DURATION && !reducedMotion.matches;
    rider.setEnabled(!showingCrash || crashAge > 0.48);
    rider.scaling.setAll(showingCrash ? Math.min(1, 0.15 + Math.max(0, crashAge - 0.48) * 7) : 1);
    const stretch = cloudRide?.stretch ?? 0;
    rider.scaling.x *= 1 - stretch * 0.5;
    rider.scaling.y *= 1 + stretch;
    rider.scaling.z *= 1 - stretch * 0.5;
    // Wheels, slices and toppings bounce on the deck the scooter crashed on (rooftop, scaffold or underpass ramp).
    if (showingCrash) wipeout.draw(crash, crashAge, run.hits, active.origin, center, elevation, crashDeck(active.course, crash));
    else wipeout.hide();
    const cloudTop = active.clouds?.under(run, distance, offset);
    shadow.position.set(x, cloudTop !== undefined ? active.origin.y + cloudTop + 0.12
      : y + underpassDeck(active.course, distance, offset) + floodDeck(active.course, distance, offset) + 0.04, z);
    const bridge = active.course.bridge;
    const overGap = bridge ? overBridgeWater(bridge, distance, offset)
      : active.course.collapse?.breaks.some(g => distance >= g.start && distance < g.end);
    shadow.setEnabled(run.airHeight > 0.7 && !overGap);
    const lean = riderLean(run.skid, run.lateral, cutting, run.deliveryTime, poseState?.yaw ?? 0);
    bike.rotation.y = Math.atan2(center(distance + 2) - center(distance) + lean.lateral * 0.12, 2);
    rider.rotation.y = lean.yaw;
    rider.rotation.z = lean.roll;
    const deckSlope = run.onRooftop && roof ? rooftopHeight(distance + 1, roof) - rooftopHeight(distance - 1, roof)
      : underpassDeck(active.course, distance + 1, offset) - underpassDeck(active.course, distance - 1, offset)
        + floodDeck(active.course, distance + 1, offset) - floodDeck(active.course, distance - 1, offset);
    const gradePitch = -Math.atan((elevation(distance + 1) - elevation(distance - 1) + deckSlope) / 2);
    const wheeliePitch = wheelie * (0.24 + Math.sin(run.totalTime * 23) * 0.022) + (poseState?.wheelie ?? 0) * 0.17 + kick.wheelie * 0.3;
    rider.rotation.x = (run.airHeight > 0 ? cloudRide?.pitch ?? Math.max(-0.45, Math.min(0.35, -run.airVelocity * 0.032))
      : gradePitch - (rampSurface(distance + 0.22, offset, ramps) > height ? 0.2 : 0)) - wheeliePitch + brakeDip * 0.1;
    contact.body(run, delta, !showingCrash && !preview && run.falling === undefined, reducedMotion.matches);
    // Hair and hat parts trail the lean and the speed. The garage and a new run show them at rest.
    const airborne = run.airHeight > 0;
    wardrobe.express(preview ? 'smirk' : expression({ falling: run.falling !== undefined, reduced: reducedMotion.matches,
      crashAge: crash?.section === run.section ? crashAge : Infinity, delivered: celebrating ? run.deliveryTime : undefined }));
    if (preview || run.totalTime < swingTime) wardrobe.rest();
    else wardrobe.move({ lean: -rider.rotation.z, speed: run.speed, turbo: run.boost > 0, airborne,
      landing: wasAirborne && !airborne ? 1 : 0 },
    run.totalTime - swingTime + Math.max(0, run.deliveryTime - swingBeat), reducedMotion.matches);
    swingTime = run.totalTime;
    swingBeat = run.deliveryTime;
    wasAirborne = airborne;
    if (shot) {
      if (shot.slammed) contact.knock(9);
      // The body rocks on its springs with the throttle while the tires stay on the road.
      rider.position.y += shot.rev * 0.012 * Math.sin(run.countdown * 97);
      rider.rotation.z += shot.rev * 0.02 * Math.sin(run.countdown * 71);
      rider.rotation.x -= shot.rev * 0.035;
    }
    // Shift time, because `elapsed` stands still from a delivery to the next course while a kept turbo burns.
    const flameFrame = Math.floor(run.totalTime * 18);
    // Test hook (?manualClock or ?debug): what is actually drawn, so browser tests can assert the scooter is level.
    if (rigHook) (window as unknown as { riderRig?: unknown }).riderRig = { time: run.deliveryTime, phase: run.phase,
      riderX: rider.rotation.x, riderY: rider.rotation.y, riderZ: rider.rotation.z, scooterY: bike.rotation.y,
      contact: contact.inspect(), meshes: scene.meshes.length, textures: scene.textures.length, materials: scene.materials.length,
      wardrobe: wardrobe.inspect(), geometries: scene.geometries.length, pattern,
      get mystery() { return mystery.inspect(); },
      look: { outfit: outfitWorn, repainted: coat.albedoTexture !== stock, box: boxSkins.shown, flame: sprites.flame,
        garageFlame: preview && garage.slot === 'flame' }, fov: camera.fov, slices: active.slices?.inspect(), turbo: turboFx.inspect(), flameFrame };
    const step = Math.min(delta, 0.1);
    const pose = rider.computeWorldMatrix(true);
    // Win pose: arms, then the box (tossed, thrown to the customer, or already in their hands) and confetti.
    const raiseSign = RIDER_ARM_SIGN;
    riderArms.forEach((arm, i) => {
      const state = i === 0 ? poseState?.armL : poseState?.armR;
      arm.rotation.x = raiseSign * (state?.raise ?? (i === 0 ? shot?.armL : shot?.armR) ?? 0) * RIDER_ARM_RAISE;
      arm.rotation.z = (i === 0 ? -1 : 1) * (state?.spread ?? 0);
    });
    const boxState = celebrating ? deliveryBox(variants.riderPose, run.deliveryTime, reducedMotion.matches) : undefined;
    pizzaPack.setEnabled(!loose && (!boxState || boxState.stage === 'rack'));
    contact.pack(run, delta, !loose && !showingCrash && !preview && !boxState, reducedMotion.matches, distance, offset, active.course);
    if (boxState && (boxState.stage === 'toss' || boxState.stage === 'flight')) {
      pizzaPack.computeWorldMatrix(true);
      const rack = pizzaPack.getAbsolutePosition();
      looseBox.setEnabled(true);
      if (boxState.stage === 'toss') {
        looseBox.position.set(rack.x, rack.y + 0.05 + boxState.lift, rack.z);
        looseBox.rotation.set(0, boxState.spinY, 0);
      } else {
        const hand = active.customerHand(throwTarget);
        const span = Math.hypot(hand.x - rack.x, hand.z - rack.z);
        const u = boxState.u;
        looseBox.position.set(rack.x + (hand.x - rack.x) * u, rack.y + (hand.y - rack.y) * u + throwArc(u, span), rack.z + (hand.z - rack.z) * u);
        looseBox.rotation.set(boxState.spinX, boxState.spinY, 0.18);
      }
    }
    if (shot?.drop !== undefined) {
      pizzaPack.setEnabled(false);
      pizzaPack.computeWorldMatrix(true);
      const rack = pizzaPack.getAbsolutePosition();
      looseBox.setEnabled(true);
      looseBox.position.set(rack.x, rack.y + 0.06 + shot.drop, rack.z);
      looseBox.rotation.set(shot.drop * 0.16, bike.rotation.y + shot.drop * 1.1, shot.drop * 0.1);
    }
    confetti.forEach((piece, i) => {
      const age = (poseState?.confettiAge ?? 0) - i * 0.012;
      piece.setEnabled(Boolean(poseState?.confetti) && age > 0);
      if (!piece.isEnabled()) return;
      const at = confettiPiece(i, age);
      piece.position.set(x + at.x, y + height + at.y, z + at.z);
      piece.rotation.set(at.spin, at.spin * 0.7, at.spin * 0.4);
    });
    const emit = (px: number, py: number, pz: number) => Vector3.TransformCoordinatesToRef(new Vector3(px, py, pz), pose, fxPoint);
    // Exhaust: the boost entry (never a refresh) fires one ignition puff and a 70 ms backfire.
    // A touchdown holds the flame for FLAME_DELAY so the impact reads before the landing boost. The exhaust tracker is
    // not advanced meanwhile, so a fresh boost still fires its ignition puff and backfire once the hold ends.
    flameHold = contact.touchedDown && !reducedMotion.matches ? FLAME_DELAY : Math.max(0, flameHold - step);
    const exhaust = flameHold > 0 ? { entry: false, backfire: 0, ignition: 0 } : exhaustFx.frame(run, step, cutting);
    // The turbo's flame, sparks, road ring and wipeout puff (src/turbo-fx.ts). Its size carries the stacking.
    // It burns low while the scooter rears up out of the bay, so the wheelie shows.
    const flame = turboFx.frame(run, step, run.totalTime, { held: flameHold > 0, reduced: reducedMotion.matches, resting: cutting })
      * (run.relaunch ? 1 - 0.7 * kick.wheelie / RELAUNCH_WHEELIE : 1);
    if (!preview && !cutting) turboFx.draw(emit, (px, py, pz) => {
      const { x: bx, y: by, z: bz } = bike.position;
      const sin = Math.sin(bike.rotation.y), cos = Math.cos(bike.rotation.y);
      return { x: bx + px * cos + pz * sin, y: by + py, z: bz - px * sin + pz * cos };
    });
    turboRing(cutting || run.airHeight > 0 ? undefined : turboFx.ring, bike.position, y + height, gradePitch, bike.rotation.y, turboFx.blue);
    // Turbo: stacked flame sprites behind the rack, plus smoke that stays where it was left.
    if (flame > 0 && !cutting && !preview) {
      const frame = flameFrame;
      // Super Turbo is blue for everyone, because the color says which turbo it is.
      const fire = turboFx.blue ? FX.superFlame : FX.playerFlame;
      flameStack(fire, frame, flame, emit);
      if (!reducedMotion.matches) {
        // A brighter core while the turbo is fresh, inside the stack so the silhouette is unchanged.
        const core = boostCore(run.boost);
        if (core > 0) {
          const at = emit(0, 0.52, -1.5);
          sprites.add(fire + frame % 3, at.x, at.y + 0.25, at.z, (0.6 + core * 0.35) * flame, 0.5 + core * 0.5, 0, 1.1);
        }
        if (exhaust.ignition > 0) {
          const t = 1 - exhaust.ignition / IGNITION_DURATION;
          const at = emit(0, 0.58, -1.75);
          sprites.add(FX.smoke + Math.min(5, Math.floor(t * 6)), at.x, at.y + t * 0.4, at.z,
            0.6 + t * 1.2, 0.85 * (1 - t));
        }
        if (exhaust.backfire > 0) {
          const t = 1 - exhaust.backfire / BACKFIRE_DURATION;
          const at = emit(0, 0.6, -1.45);
          sprites.add(fire, at.x, at.y + 0.22, at.z, 1.5 - t * 0.6, 1 - t * 0.45, 0, 1.3);
        }
        if (sprites.free() > SMOKE_SPRITE_BUDGET) {
          for (puffClock += step * 28; puffClock >= 1; puffClock--) {
            const at = emit((Math.random() - 0.5) * 0.3, 0.55, -2.2);
            puffs.push({ x: at.x, y: at.y, z: at.z, age: 0, kind: 'smoke', vx: 0 });
          }
        }
      }
    }
    if (kick.flame > 0 && run.boost <= 0) {
      const at = emit(0, 0.55, -1.45);
      sprites.add(FX.playerFlame + Math.floor(run.totalTime * 24) % 6, at.x, at.y + 0.2, at.z, 0.7 + kick.flame * 0.7, kick.flame, 0, 1.2);
    }
    if (preview && garage.slot === 'flame') {
      previewClock += step;
      flameStack(FX.playerFlame, reducedMotion.matches ? 0 : Math.floor(previewClock * 18), 1, emit);
    }
    // Tire smoke from a spinning rear wheel in the opening shots, and off the line at GO.
    const smoking = Math.max(kick.smoke, shot ? Math.min(1, shot.spin / 30) : 0);
    if (smoking > 0) {
      // Close shots need small puffs; from the chase view the cloud has to clear the scooter's outline.
      const tireSize = shot && shot.chase < 0.2 ? 1 : 2.3;
      for (tirePuffs += step * 24 * smoking; tirePuffs >= 1; tirePuffs--) {
        const at = emit((Math.random() - 0.5) * 0.3, 0.12, -1.05);
        puffs.push({ x: at.x, y: at.y, z: at.z, age: 0, kind: 'tire', vx: (Math.random() - 0.5) * 1.2 * tireSize, size: tireSize });
      }
    }
    if (!showingCrash && !preview) drawCombo(pose, comboTier(run.comboCount), run.totalTime, reducedMotion.matches, turboFx.blue);
    // Rain is read before the landing effects so a touchdown picks this frame's surface style.
    const { night, wet, frost } = updateAtmosphere(run, delta, reducedMotion.matches);
    contact.setRain(wet);
    // Touchdown: dust, spray or sparks and a tyre mark from the fixed-step landing record, plus the skid ribbon.
    contact.effects(run, delta, { reduced: reducedMotion.matches, hidden: showingCrash || preview, stretch: active, pose,
      distance, offset, height, surfaceHeight, speed: run.speed });
    for (let i = puffs.length - 1; i >= 0; i--) {
      const puff = puffs[i];
      puff.age += step;
      const life = puff.kind === 'smoke' ? 0.65 : 0.45;
      if (puff.age > life) { puffs.splice(i, 1); continue; }
      if (puff.age < 0) continue;
      const t = puff.age / life;
      if (puff.kind === 'tire') {
        // Small grey puffs thrown back from the contact patch, thin enough to see the wheel through.
        sprites.add(FX.smoke + Math.min(5, Math.floor(t * 6)), puff.x + puff.vx * puff.age, puff.y + 0.1 + t * 0.35, puff.z - 1.8 * puff.age,
          (0.35 + t * 1.1) * (puff.size ?? 1), 0.6 * (1 - t));
      } else if (puff.kind === 'smoke') {
        // Decorative smoke stands down first when the shared batch is nearly full.
        if (sprites.free() > SMOKE_SPRITE_BUDGET) {
          sprites.add(FX.smoke + Math.min(5, Math.floor(t * 6)), puff.x, puff.y + t * 1.1, puff.z, 0.9 + t * 2.2, 0.85 * (1 - t));
        }
      } else {
        sprites.add(FX.dust + Math.min(2, Math.floor(t * 3)), puff.x + puff.vx * puff.age * (1 - t * 0.5), puff.y + t * 0.4, puff.z, 1.6 + t * 2.6, 1 - t);
      }
    }
    // Skid sparks fly out behind the rear wheel.
    if (Math.abs(run.skid) > 0.18 && run.speed > 2 && surfaceHeight < 0.15) {
      const yaw = bike.rotation.y;
      for (let i = 0; i < 10; i++) {
        const age = (run.totalTime * 6 + run.deliveryTime * 6 + i / 10) % 1;
        const lx = -run.skid * age * 0.85, lz = -0.7 - 2.45 * age;
        sprites.add(FX.spark + i % 2, x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
          bike.position.y + 0.1 + Math.sin(age * Math.PI) * 0.42,
          z - lx * Math.sin(yaw) + lz * Math.cos(yaw), 0.9 * (1.3 - age), 1, age * 7);
      }
    }
    // Wipeout: an impact flash with flying scraps.
    if (showingCrash && crashAge < 0.8) {
      if (crashAge < 0.35) sprites.add(FX.star + Math.min(2, Math.floor(crashAge * 9)), x, y + height + 1.1, z, 3 + crashAge * 11, 1 - crashAge * 2.4, crashAge * 2);
      for (let i = 0; i < 8; i++) {
        const angle = i * 2.4 + run.hits;
        const speed = 5 + i % 3 * 2;
        sprites.add([FX.glint, FX.scrap, FX.slice, FX.plank][i % 4], x + Math.cos(angle) * speed * crashAge,
          y + height + 1 + (4 + i % 3) * crashAge - 12 * crashAge ** 2, z + Math.sin(angle) * speed * crashAge + 1,
          i % 4 === 0 ? 0.9 : 1.2, 1 - Math.max(0, crashAge - 0.5) / 0.3, crashAge * (i % 2 ? 9 : -9));
      }
      // Road scuff where the slices and toppings land, low so the way ahead stays clear.
      if (crashAge > 0.1 && crashAge < 0.55) {
        for (let i = 0; i < 3; i++) {
          const t = (crashAge - 0.1 - i * 0.05) / 0.45;
          if (t <= 0) continue;
          sprites.add(FX.dust + Math.min(2, Math.floor(t * 3)), x + (i - 1) * 0.8, y + 0.14, z + 0.6 + i * 0.35,
            1.1 + t * 1.6, (1 - t) * 0.7);
        }
      }
    }
    // Sand drift: grains thrown out behind the rear wheel while the wheels are in sand. A still puff under reduced motion.
    if (run.sand && run.airHeight <= 0 && !showingCrash && !preview) {
      const yaw = bike.rotation.y;
      for (let i = 0; i < 8; i++) {
        const age = reducedMotion.matches ? 0.15 + (i % 4) * 0.22 : (run.totalTime * 4.5 + i / 8) % 1;
        const lx = (i % 2 ? 1 : -1) * (0.3 + age * 1.1), lz = -0.75 - 2.2 * age;
        sprites.add(FX.sand + Math.min(2, Math.floor(age * 3)), x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
          bike.position.y + 0.12 + Math.sin(age * Math.PI) * 0.6, z - lx * Math.sin(yaw) + lz * Math.cos(yaw), 0.9 + age * 1.3, 0.95 * (1 - age * age));
      }
    }
    drawWeather(wet, frost, run, x, y, z, step);
    for (const { mat, base } of roofs) Color3.LerpToRef(base, snowColor, frost, mat.diffuseColor);
    Color3.LerpToRef(dryRoad, wetRoad, wet, road.diffuseColor);
    for (const glow of neon) glow.alpha = night * 0.19 + wet * 0.32;
    for (const mat of walls) mat.diffuseColor.scaleToRef(0.26 - 0.22 * night, mat.emissiveColor);
    for (const mat of luminous) mat.diffuseColor.scaleToRef(0.25 + 0.72 * night, mat.emissiveColor);
    market.update(night, wet, frost);
    streetlight.alpha = night * 0.48;
    headlight.alpha = night * 0.54;
    lampFixtures.forEach((fixture, index) =>
      Color3.LerpToRef(fixtureEmissions[index], fixture.diffuseColor, night, fixture.emissiveColor));
    // Never reveal an unfinished stretch. Keep the passage clear through the handoff.
    const gateOpen = celebrating && upcoming ? (reducedMotion.matches ? Number(!cutting) : 1 - sweepRemaining) : 0;
    active.update(run, distance, night, reducedMotion.matches, gateOpen, wet, frost);
    active.slices?.update(run, distance, reducedMotion.matches, bike.position);
    // The box ahead: this course's until it is taken, then the incoming course's from the delivery on.
    const delivered = run.deliveries > run.section;
    const boxed = delivered ? (active.course.section > run.section ? active : upcoming)
      : run.mystery === 'none' ? active : undefined;
    const spot = run.mysteryHere ? boxed?.course.mystery : undefined;
    mystery.update(run, {
      road: spot && boxed && {
        x: boxed.origin.x + boxed.course.center(spot.distance) + spot.offset,
        y: boxed.origin.y + boxed.course.elevation(spot.distance),
        z: boxed.origin.z + spot.distance,
        ahead: boxed.origin.z + spot.distance - z,
      },
      preview, reduced: reducedMotion.matches, crash: showingCrash ? crashAge : undefined,
      drop: FALL_DROP * (run.falling ?? 0) ** 2, skin: boxSkins.shown,
    });
    const scooterLit = night > 0 && !showingCrash;
    scooterLight.mesh.setEnabled(scooterLit);
    if (scooterLit) {
      const pose = rider.computeWorldMatrix(true);
      Vector3.TransformCoordinatesToRef(lampEmitter, pose, lampOrigin).subtractInPlace(active.origin);
      Vector3.TransformNormalToRef(lampDirection, pose, lampAim).normalize();
    }
    const hit = active.updateScooterLight(lampOrigin, lampAim, run.onRooftop, scooterLit);
    if (scooterLit) {
      const reach = Math.min(hit ?? 12, 12);
      scooterLight.material.alpha = night * 0.19;
      scooterLight.mesh.scaling.set(0.25 + reach * 0.075, 0.25 + reach * 0.075, reach);
    }
    // After the title screen the chase camera is already in place: it must not ease over from the pavement.
    const blend = cameBack ? 1 : 1 - Math.exp(-delta * 9);
    // During the hero sweep, frame the rider, the customer and the box together: aim between the two.
    let focusX = 0, focusZ = 0, gapReach = 0, gapOrbit = 0, closeUp = 0;
    // The framing blends in by the throw (before the orbit has moved much), so the throw and catch are always seen.
    // Reduced motion: the close-up as one fixed framing for the whole beat (a cut in and out, no swing, no zoom).
    const staticBeat = celebrating && cutting && reducedMotion.matches;
    const pairFraming = celebrating && !reducedMotion.matches ? ease(run.deliveryTime / (BEAT_THROW * 0.6)) * sweepRemaining : 0;
    if (pairFraming > 0) {
      const hand = active.customerHand(throwTarget);
      // Aim between the two. A late entry leaves the customer up to ~20 m ahead of the rider: pull the camera back (and, in
      // portrait, round behind the rider so the gap runs into the screen) until both stay in frame.
      const dx = hand.x - x, dz = hand.z - z;
      const gap = Math.hypot(dx, dz);
      if (cutting) closeUp = closeUpAmount(run.deliveryTime, gap);
      const pull = (Math.max(0.5 - 2 / Math.max(gap, 4), Math.min(0.55, 2.4 / Math.max(0.01, gap)))) * pairFraming;
      focusX = dx * pull;
      focusZ = dz * pull;
      const wide = Math.max(0, gap - 5) * (ease(run.deliveryTime / 0.12) * sweepRemaining);
      gapReach = wide * (portrait ? 0.7 : 0.85);
      gapOrbit = portrait ? Math.min(1, wide / 12) : 0;
    }
    // The loader's frame is mirrored across x, so a turn to the rider's right is negative.
    neck.rotation.y = -headTurn(offset > 0 ? -1 : 1, staticBeat ? 1 : closeUp);
    if (introShown) camera.position.copyFrom(chaseEye);
    introShown = false;
    // Undo last frame's touchdown thump so the eased camera never accumulates it.
    camera.position.y -= thumpApplied;
    thumpApplied = 0;
    const behind = x + focusX - (center(distance + 4) - center(distance)) * 0.65;
    const orbit = sweep * (1.7 - gapOrbit * 1.1) * -Math.sign(offset || run.skid || 1);
    // Runaway Train: while the locomotive runs alongside, look toward its side and open the lens so it stays in frame.
    const trainEvent = active.course.train;
    const alongside = trainEvent ? trainFraming(trainEvent, distance) : 0;
    const trainShift = alongside * (trainEvent?.side ?? 0);
    const reach = (run.airHeight > 0 ? 11 : portrait ? 8.8 : 9.4) - sweep * (celebrating ? (portrait ? 0 : 0.4) : 3.2) + gapReach
      + alongside * (portrait ? 2.6 : 1);
    camera.position.x += (behind + trainShift * (portrait ? 2 : 1) + Math.sin(orbit) * reach - camera.position.x) * blend;
    const cameraGround = active.origin.y + elevation(distance - Math.cos(orbit) * reach);
    // Cloud Hop: the cloud under the flight counts as the camera's ground, so it keeps its usual height above the
    // cloud and the next top stays in view. It follows the rider down on a miss and eases back over the last drop.
    const clouds = run.section === active.course.section && run.cloudFlight ? active.course.clouds : undefined;
    const floor = clouds ? Math.min(cloudFloor(clouds, distance), height) : 0;
    // Follow only part of a cloud hop, so the rider visibly rises and drops on screen.
    const follow = clouds ? 0.4 : 0.79;
    const desiredY = y + (portrait ? 4.9 : 4.35) + floor + (height - floor) * follow - sweep * (celebrating ? 1.1 : 2.3);
    camera.position.y += (Math.max(desiredY, cameraGround + 1.75) - camera.position.y) * blend;
    camera.position.z = z + focusZ - Math.cos(orbit) * reach;
    const quake = reducedMotion.matches ? 0 : Math.max(active.course.collapse?.breaks.reduce(
      (strength, gap) => Math.max(strength, tremorStrength(gap.start - distance)), 0) ?? 0, active.quake(distance));
    const shake = reducedMotion.matches ? 0 : run.impact > 0.43
      ? Math.sin(run.impact * 107) * (run.impact - 0.43) : quake * (.24 * Math.sin(distance * 1.12) + .11 * Math.sin(distance * 2.3));
    const lookAhead = 1 - Math.max(sweep, pairFraming * 0.85);
    const lookElevation = (elevation(distance + 13) - elevation(distance)) * 0.72 * lookAhead;
    // Ease the aircraft into the landscape frame while keeping the rider and road in view.
    const flight = active.course.helicopter;
    const framing = flight && !portrait
      ? Math.max(0, Math.min(1, (distance - flight.start) / 24, (flight.crash.distance + 18 - distance) / 30)) : 0;
    target.set(x + focusX + trainShift * (portrait ? 5.5 : 3.2) + ((center(distance + 16) - center(distance)) * 0.76 + shake) * lookAhead,
      y + lookElevation + framing * 2.8 + quake * .18 * Math.sin(distance * 1.55) + (portrait ? -0.5 : 0.5) + floor + (height - floor) * (clouds ? 0.3 : 0.48) + sweep * (celebrating ? (portrait ? 0.7 : -0.25) : 1.6), z + focusZ + 17 * lookAhead);
    if (active.course.bridge && run.falling !== undefined && !reducedMotion.matches) {
      target.y -= 1.15 * ease(run.falling / 0.23);
    }
    // Touchdown thump: the whole view drops briefly with the landing (zero under reduced motion).
    thumpApplied = contact.cameraDrop;
    camera.position.y += thumpApplied;
    target.y += thumpApplied;
    camera.setTarget(target);
    const normalFov = cruiseFov(portrait, run.speed, reducedMotion.matches);
    // Landscape opens the lens a little through the beat so the braking rider is not clipped by the frame edge.
    const beatFov = celebrating && !portrait && !reducedMotion.matches ? 0.11 * pairFraming : 0;
    lensBase += (normalFov + framing * 0.19 + alongside * (portrait ? 0.3 : 0.08) + beatFov - sweep * (celebrating ? 0 : 0.19) - lensBase) * blend;
    // Boost widens the lens on its own faster curve, at most BOOST_FOV above cruising, and never during the beat.
    widening = boostWidening(widening, run.boost > 0 && !cutting && !reducedMotion.matches, step);
    camera.fov = lensBase + widening * BOOST_FOV + kick.fov;
    if (staticBeat) {
      // Lock the shot at entry. The scooter brakes into the frame while the lens stays still.
      if (fixedCourse !== active.course) {
        fixedCourse = active.course;
        const stop = riderStopDistance(distance, run.speed);
        const view = closeUpView(offset > 0 ? -1 : 1, engine.getAspectRatio(camera));
        const base = new Vector3(active.origin.x + center(stop) + offset, active.origin.y + elevation(stop), active.origin.z + stop);
        placeView(view, base, Math.atan2(center(stop + 1) - center(stop - 1), 2), fixedEye, fixedAim);
        keepOnRoad(fixedEye);
      }
      camera.position.copyFrom(fixedEye);
      camera.setTarget(fixedAim);
      camera.fov = lensBase = closeUpView(1, engine.getAspectRatio(camera)).fov;
      widening = 0;
      thumpApplied = 0;
    } else {
      fixedCourse = undefined;
    }
    if (preview) {
      if (!helmetMeasured) {
        // Measure the helmet once from the courier mesh, in rider space.
        helmetMeasured = true;
        const [body, shell] = ['Body', 'Helmet'].map(name => courier.getChildMeshes().find(m => m.name === name));
        if (body && shell) {
          // Both share the body's origin, so their own boxes join into one.
          const a = body.getBoundingInfo().boundingBox, b = shell.getBoundingInfo().boundingBox;
          const box = new BoundingBox(Vector3.Minimize(a.minimum, b.minimum), Vector3.Maximize(a.maximum, b.maximum),
            body.computeWorldMatrix(true));
          const top = Vector3.TransformCoordinates(new Vector3(box.centerWorld.x, box.maximumWorld.y, box.centerWorld.z),
            rider.computeWorldMatrix(true).clone().invert());
          setSlotFocus('helmet', { x: top.x, y: top.y - 0.13, z: top.z });
          // The results can open straight on the helmet, before it was measured.
          if (garage.slot === 'helmet') setSlot(garage, 'helmet', reducedMotion.matches);
        }
      }
      stepGarage(garage, Math.min(delta, 0.1), { reducedMotion: reducedMotion.matches });
      const view = eyeFromState(garage);
      // Shift the frame beside the landscape controls or above the portrait drawer. The shift is on the
      // target and sideways in camera space, so orbiting stays centred on the item.
      const shift = landscape.matches ? 1.05 : 0;
      const scale = garage.distance / 3.84;
      const dirX = view.target.x - view.eye.x;
      const dirZ = view.target.z - view.eye.z;
      const flat = Math.hypot(dirX, dirZ) || 1;
      // Close views need a larger share of the shift than the distance ratio alone gives, or the item sits under the drawer.
      const close = 1 - Math.min(1, scale);
      const side = -shift * (scale + .2 * close);
      const sideX = (dirZ / flat) * side;
      const sideZ = (-dirX / flat) * side;
      const lift = (shift ? .42 : -.42) * scale - .3 * close;
      camera.minZ = 0.1;
      // The shift can end in the air, on a deck or on a slope, so follow the rider's pose and not the road.
      const item = Vector3.TransformCoordinates(new Vector3(view.target.x, view.target.y, view.target.z), rider.computeWorldMatrix(true));
      const arm = new Vector3(view.eye.x - view.target.x, view.eye.y - view.target.y, view.eye.z - view.target.z);
      camera.position.set(item.x + arm.x + sideX, Math.max(y + height + .2, item.y + arm.y), item.z + arm.z + sideZ);
      target.set(item.x + sideX, item.y + lift, item.z + sideZ);
      camera.setTarget(target);
      camera.fov = lensBase = shift ? .91 : 1.04;
      widening = 0;
      thumpApplied = 0;
    } else {
      camera.minZ = baseMinZ;
    }
    const closeShot = shot && !preview && shot.chase < 1 ? shot
      : closeUp > 0 ? { view: closeUpView(offset > 0 ? -1 : 1, engine.getAspectRatio(camera), run.deliveryTime), chase: 1 - closeUp } : undefined;
    if (closeShot) {
      chaseEye.copyFrom(camera.position);
      introShown = true;
      const heading = bike.rotation.y;
      const cos = Math.cos(heading), sin = Math.sin(heading);
      const local = (p: Vector3) => ({ x: (p.x - x) * cos - (p.z - z) * sin, y: p.y - y, z: (p.x - x) * sin + (p.z - z) * cos });
      const eye = local(camera.position);
      // The chase camera looks far down the road. The same line of sight passes the rider here, so a blend between
      // the two keeps the scooter in frame all the way round.
      const look = local(target);
      // During the delivery stop it may already be beside the rider, so take the point of that line nearest to them.
      const dx = look.x - eye.x, dz = look.z - eye.z;
      const pass = closeShot === shot ? Math.min(1, eye.z / (eye.z - look.z))
        : Math.min(1, Math.max(0, -(eye.x * dx + eye.z * dz) / (dx * dx + dz * dz)));
      const chase: View = { yaw: Math.atan2(eye.x, eye.z), radius: Math.hypot(eye.x, eye.z), height: eye.y, fov: camera.fov, roll: 0,
        aim: { x: eye.x + (look.x - eye.x) * pass, y: eye.y + (look.y - eye.y) * pass, z: eye.z + (look.z - eye.z) * pass } };
      const view = blendView(closeShot.view, chase, closeShot.chase);
      camera.minZ = 0.1;
      placeView(view, new Vector3(x, y, z), heading, camera.position, target);
      if (closeShot !== shot) keepOnRoad(camera.position);
      camera.setTarget(target);
      camera.rotation.z = view.roll;
      camera.fov = view.fov;
    }
    if (cameraOverride) {
      const [rx, ry, rz] = cameraOverride.absolute ? [active.origin.x, active.origin.y, active.origin.z] : [x, y, z];
      camera.position.set(rx + cameraOverride.eye[0], ry + cameraOverride.eye[1], rz + cameraOverride.eye[2]);
      target.set(rx + cameraOverride.aim[0], ry + cameraOverride.aim[1], rz + cameraOverride.aim[2]);
      camera.setTarget(target);
      if (cameraOverride.fov) camera.fov = cameraOverride.fov;
    }
    if (rigHook) {
      const rig = (window as unknown as { riderRig?: { garageCamera?: unknown; intro?: unknown } }).riderRig;
      if (rig) rig.intro = { chase: shot?.chase ?? 1, drop: shot?.drop, fov: camera.fov, kick,
        eye: [camera.position.x - x, camera.position.y - y, camera.position.z - z] };
      if (rig) rig.garageCamera = preview ? { slot: garage.slot, yaw: garage.yaw, pitch: garage.pitch, distance: garage.distance,
        focus: { ...garage.focus }, eye: camera.position.asArray(), target: target.asArray() } : undefined;
    }
    sprites.draw();
    scene.render();
  }

  /**
   * Waits until the title screen and the first street can be drawn whole. Babylon leaves out any mesh whose shader or
   * textures are not ready, so opening the menu earlier shows a shop without its scooter.
   */
  async function picturesReady() {
    shop ??= buildShop();
    // The Mystery Box is hidden until a course has one, so it is listed to be compiled with the rest.
    const shown = new Set([...shop.meshes, ...wardrobe.samples, ...mystery.meshes, ...scene.meshes.filter(mesh => mesh.isEnabled())]);
    let waiting = [...shown].filter(mesh => mesh.material);
    const total = waiting.length;
    const deadline = performance.now() + PICTURE_WAIT;
    while (performance.now() < deadline) {
      // A texture that failed to load never becomes ready. It must not hold up the rest.
      waiting = waiting.filter(mesh => !mesh.isReady(true)
        && !mesh.material!.getActiveTextures().some(texture => texture.loadingError));
      progress(1 - 0.3 * waiting.length / total);
      if (!waiting.length) return;
      await new Promise(resolve => setTimeout(resolve, 16));
    }
    console.warn('Still loading:', waiting.map(mesh => mesh.name));
  }
  watchModels();
  await picturesReady();

  // Project the pack through the same camera as the rendered frame, in normalized screen coordinates.
  function riderScreenPosition() {
    return Vector3.Project(pizzaPack.position, rider.getWorldMatrix(), scene.getTransformMatrix(), camera.viewport);
  }

  return { engine, draw, setTitle, riderScreenPosition, setGraphicsMode, paint, limitMobileResolution, setGarageFocus, orbitGarage, releaseGarage, resetGarage };
}
