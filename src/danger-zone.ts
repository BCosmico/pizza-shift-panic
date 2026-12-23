import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { clamp } from './stage.ts';
import type { Course } from './stage.ts';

/** One marked footprint in course coordinates. `safe` is the side of the road to steer to. */
export interface DangerZone {
  distance: number; offset: number; halfWidth: number; halfDepth: number; safe: -1 | 1;
  /** Rider distance at which the hazard strikes. The pulse quickens towards it. */
  impact: number;
}
type Road = Pick<Course, 'center' | 'elevation'>;
type Point = [x: number, y: number, z: number];

const LIFT = 0.09;
const WALL_HEIGHT = 2.6;
const BORDER = 0.3;
/** Arrow spacing across the road, and how fast the arrows and wall lines move (metres and cycles per second). */
const ARROW = 1.6;
const ARROW_SPEED = 3;
const LINE_SPEED = 1.1;
const LINES = 3;
/** The pulse quickens over this many metres before impact. */
const LEAD = 55;

/** Rows of distance about a metre apart, so the marker bends with the road instead of cutting through hills and curves. */
function rows(from: number, to: number) {
  const count = Math.max(1, Math.ceil(to - from));
  return Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count);
}

/** Pairs of points on the road surface between two offsets, one pair per row. */
export function zoneStrip(road: Road, left: number, right: number, from: number, to: number): [Point, Point][] {
  return rows(from, to).map(z => {
    const x = road.center(z);
    const y = road.elevation(z) + LIFT;
    return [[x + left, y, z], [x + right, y, z]];
  });
}

/** The closed outline of a zone on the road surface. */
export function zoneOutline(road: Road, zone: DangerZone): Point[] {
  const strip = zoneStrip(road, zone.offset - zone.halfWidth, zone.offset + zone.halfWidth,
    zone.distance - zone.halfDepth, zone.distance + zone.halfDepth);
  const loop = [...strip.map(([left]) => left), ...strip.map(([, right]) => right).reverse()];
  return [...loop, loop[0]];
}

/** Pulse phase in cycles: 2 per second when the warning starts, up to 3 (the flash safety limit) at impact, at cruising speed. */
export function zonePulse(distance: number, impact: number) {
  const progress = 1 - (impact - distance) / LEAD;
  return 3.44 * progress + 0.86 * clamp(progress, 0, 1) ** 2;
}

/**
 * Marks where a hazard will land: a red floor with arrows flowing to the safe side, inside low glowing walls that stay
 * readable from far away, where a flat marking shrinks to a sliver. Shared by Helicopter Disaster and Wrecking Ball.
 */
export function buildDangerZones(scene: Scene, parent: TransformNode, road: Road, zones: DangerZone[]) {
  const owned: { dispose(): void }[] = [];
  parent.onDisposeObservable.addOnce(() => owned.forEach(item => item.dispose()));
  const rowDepth = 2 * zones[0].halfDepth / Math.max(1, Math.round(zones[0].halfDepth / 2));

  function texture(name: string, width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
    const map = new DynamicTexture(name, { width, height }, scene, true);
    paint(map.getContext() as unknown as CanvasRenderingContext2D);
    map.update();
    map.anisotropicFilteringLevel = 8;
    owned.push(map);
    return map;
  }
  function glow(name: string, color: string, alpha: number, zOffset = 0) {
    const mat = new StandardMaterial(name, scene);
    mat.disableLighting = true;
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.FromHexString(color);
    mat.alpha = alpha;
    mat.backFaceCulling = false;
    // Haze would hide the warning exactly when the rider needs to read it.
    mat.fogEnabled = false;
    mat.zOffset = zOffset;
    owned.push(mat);
    return mat;
  }

  // One arrow per tile, pointing towards +u.
  const arrows = texture('danger arrows', 128, 256, ctx => {
    ctx.fillStyle = '#e82a20';
    ctx.fillRect(0, 0, 128, 256);
    ctx.scale(128 / ARROW, 256 / rowDepth);
    ctx.strokeStyle = '#fff2d6';
    ctx.lineWidth = 0.38;
    const half = Math.min(rowDepth * 0.4, 1.7);
    for (const x of [-0.5, 0.5, 1.5]) {
      ctx.beginPath();
      ctx.moveTo(x * ARROW - 0.4, rowDepth / 2 - half);
      ctx.lineTo(x * ARROW + 0.4, rowDepth / 2);
      ctx.lineTo(x * ARROW - 0.4, rowDepth / 2 + half);
      ctx.stroke();
    }
  });
  // Dynamic textures clamp by default, which would smear one arrow's edge over the whole floor.
  arrows.wrapU = arrows.wrapV = Texture.WRAP_ADDRESSMODE;
  const fade = texture('danger wall fade', 4, 128, ctx => {
    const gradient = ctx.createLinearGradient(0, 128, 0, 0);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.clearRect(0, 0, 4, 128);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 128);
  });
  fade.hasAlpha = true;
  const floorMat = glow('danger floor', '#000000', 0.88, -2);
  floorMat.emissiveTexture = arrows;
  const borderMat = glow('danger border', '#fff2d6', 1, -4);
  const wallMat = glow('danger wall', '#ff3927', 0.75);
  wallMat.opacityTexture = fade;
  const lineMat = glow('danger wall line', '#fff2d6', 1);

  /** A mesh of quads between consecutive point pairs. */
  function ribbon(name: string, strips: [Point, Point][][], uv: (row: number, side: 0 | 1, point: Point) => [number, number],
    mat: StandardMaterial, order: number, group: TransformNode) {
    const data = new VertexData();
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (const strip of strips) {
      strip.forEach((pair, row) => {
        const at = positions.length / 3;
        pair.forEach((point, side) => {
          positions.push(...point);
          uvs.push(...uv(row, side as 0 | 1, point));
        });
        if (row) indices.push(at - 2, at - 1, at, at - 1, at + 1, at);
      });
    }
    data.positions = positions;
    data.uvs = uvs;
    data.indices = indices;
    const mesh = new Mesh(name, scene);
    data.applyToMesh(mesh);
    mesh.material = mat;
    mesh.parent = group;
    mesh.isPickable = false;
    // Fixed draw order: floor, border, walls, then wall lines, all below the effect sprites.
    mesh.alphaIndex = order;
    return mesh;
  }

  const built = zones.map(zone => {
    const group = new TransformNode('danger zone', scene);
    group.parent = parent;
    group.setEnabled(false);
    const [left, right] = [zone.offset - zone.halfWidth, zone.offset + zone.halfWidth];
    const [near, far] = [zone.distance - zone.halfDepth, zone.distance + zone.halfDepth];
    ribbon('danger floor', [zoneStrip(road, left, right, near, far)], (_, side, [, , z]) =>
      [zone.safe * (side ? 1 : -1) * zone.halfWidth / ARROW, (z - near) / rowDepth], floorMat, 20, group);
    ribbon('danger border', [
      zoneStrip(road, left, left + BORDER, near, far), zoneStrip(road, right - BORDER, right, near, far),
      zoneStrip(road, left + BORDER, right - BORDER, near, near + BORDER),
      zoneStrip(road, left + BORDER, right - BORDER, far - BORDER, far),
    ], () => [0, 0], borderMat, 21, group);
    const outline = zoneOutline(road, zone);
    const upright = (height: number) => outline.map(([x, y, z]): [Point, Point] => [[x, y, z], [x, y + height, z]]);
    ribbon('danger wall', [upright(WALL_HEIGHT)], (_, side) => [0.5, side], wallMat, 22, group);
    const lines = Array.from({ length: LINES }, () =>
      ribbon('danger wall line', [upright(0.09)], () => [0, 0], lineMat, 23, group));
    return { group, lines };
  });

  const cream = Color3.FromHexString('#fff2d6');
  const dark = Color3.FromHexString('#2a1830');
  /** Shows one zone, or none for a negative index. Reduced motion holds everything still at full strength. */
  return (index: number, distance: number, time: number, reduced: boolean) => {
    built.forEach(({ group }, i) => group.setEnabled(i === index));
    if (!built[index]) return;
    const pulse = zonePulse(distance, zones[index].impact);
    const bright = reduced || pulse - Math.floor(pulse) < 0.45;
    borderMat.emissiveColor.copyFrom(bright ? cream : dark);
    wallMat.alpha = bright ? 0.85 : 0.65;
    arrows.uOffset = reduced ? 0 : -(time * ARROW_SPEED / ARROW % 1);
    built[index].lines.forEach((line, k) => {
      const up = reduced ? k / LINES : (time * LINE_SPEED + k / LINES) % 1;
      line.position.y = up * WALL_HEIGHT;
      line.visibility = 0.85 * (1 - up);
    });
  };
}
