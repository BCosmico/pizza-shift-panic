// Flat-shaded static geometry for the Runaway Train, merged into one mesh per material and 60 m of street.
import type { Material } from '@babylonjs/core/Materials/material.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

export type Point = [number, number, number];

interface Batch { material: Material; positions: number[]; normals: number[]; uvs: number[]; indices: number[] }

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const middle = (points: readonly Point[]): Point =>
  [0, 1, 2].map(axis => points.reduce((sum, p) => sum + p[axis], 0) / points.length) as Point;

export function createShapes(scene: Scene, root: TransformNode) {
  const batches = new Map<string, Batch>();

  /** A flat convex polygon, lit and visible from the side facing away from `inside`. */
  function face(material: Material, points: readonly Point[], inside: Point, tile = 1) {
    const centre = middle(points);
    let normal: Point = [0, 0, 0];
    for (let i = 1; i + 1 < points.length; i++) {
      const n = cross(sub(points[i], points[0]), sub(points[i + 1], points[0]));
      normal = [normal[0] + n[0], normal[1] + n[1], normal[2] + n[2]];
    }
    const size = Math.hypot(...normal);
    if (size < 1e-6) return;
    // Babylon draws a triangle whose right-hand normal points away from the viewer.
    const flip = dot(normal, sub(centre, inside)) > 0;
    const out = normal.map(v => v / size * (flip ? 1 : -1)) as Point;
    const key = `${material.uniqueId}:${Math.floor(centre[2] / 60)}`;
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = { material, positions: [], normals: [], uvs: [], indices: [] });
    const start = batch.positions.length / 3;
    const [ax, ay, az] = out.map(Math.abs);
    for (const p of points) {
      batch.positions.push(...p);
      batch.normals.push(...out);
      const [u, v] = ay >= ax && ay >= az ? [p[0], p[2]] : ax >= az ? [p[2], p[1]] : [p[0], p[1]];
      batch.uvs.push(u / tile, v / tile);
    }
    for (let i = 1; i + 1 < points.length; i++) {
      if (flip) batch.indices.push(start, start + i + 1, start + i);
      else batch.indices.push(start, start + i, start + i + 1);
    }
  }

  /** Extrusion between two matching convex outlines. `skip` leaves out the first end cap (hidden undersides). */
  function prism(material: Material, from: readonly Point[], to: readonly Point[], tile = 1, skip = false) {
    const inside = middle([...from, ...to]);
    if (!skip) face(material, from, inside, tile);
    face(material, to, inside, tile);
    for (let i = 0; i < from.length; i++) {
      const j = (i + 1) % from.length;
      face(material, [from[i], from[j], to[j], to[i]], inside, tile);
    }
  }

  /** A six-sided block from a mapping of its unit corners, without the bottom face. */
  function block(material: Material, at: (a: number, b: number, c: number) => Point, tile = 1) {
    const ring = (b: number) => [at(0, b, 0), at(1, b, 0), at(1, b, 1), at(0, b, 1)];
    prism(material, ring(0), ring(1), tile, true);
  }

  function build(staticMeshes: Mesh[]) {
    for (const { material, positions, normals, uvs, indices } of batches.values()) {
      const mesh = new Mesh(material.name, scene);
      Object.assign(new VertexData(), { positions, normals, uvs, indices }).applyToMesh(mesh);
      mesh.material = material;
      mesh.parent = root;
      mesh.isPickable = false;
      staticMeshes.push(mesh);
    }
    batches.clear();
  }

  return { face, prism, block, build };
}
