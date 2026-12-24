import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import atlasUrl from './assets/effects.png';

/** First atlas cell of each 32 x 32 sprite group (8 columns x 6 rows, see art/effects). */
export const FX = {
  flame: 0, // 6 frames
  spark: 6, // spark, streak
  smoke: 8, // 6 frames
  dust: 14, // 3 frames
  star: 17, // 3 frames
  plank: 20, slice: 21, scrap: 22, glint: 23,
  rain: 24,
  splash: 25, // 3 frames
  flake: 28,
  coin: 29, // 3 frames: face, turning, edge-on. The HUD tips burst draws these on a 2D canvas.
  steam: 32, // 6 frames: Neon Night Market food-cart and stall steam
  glow: 38, // 4 frames: lantern halo flicker
  sand: 42, // 3 frames: Beach Boulevard sand spray (wheels in a drift, sand landings)
  foam: 45, // 2 frames: sea foam wash along the shore
  shadow: 47, // soft ball shadow, drawn flat on the road by beach.ts
  // The turbo's colors, made from the first eight cells when the atlas loads (see `mintRow`).
  mintFlame: 48, // 6 frames
  mintSpark: 54, // spark, streak
} as const;

const COLUMNS = 8;
const CELL = 32;
const ATLAS_ROWS = 6;
/** The atlas image, then one row recolored from its first. */
const ROWS = ATLAS_ROWS + 1;
const STRIDE = 8;

/** Turbo ramp from the flame's dark rim to its hot core: teal, mint, near-white. */
const MINT = [[0, 20, 136, 116], [90, 92, 230, 176], [165, 186, 255, 226], [255, 255, 255, 255]] as const;

/** Recolors the orange flame and spark pixels by how hot they are, which the green channel tracks. Keeps alpha. */
export function mintRow(pixels: Uint8ClampedArray) {
  for (let i = 0; i < pixels.length; i += 4) {
    const heat = pixels[i + 1];
    const upper = Math.max(1, MINT.findIndex(([at]) => heat <= at));
    const from = MINT[upper - 1], to = MINT[upper];
    const t = (heat - from[0]) / (to[0] - from[0]);
    for (let c = 0; c < 3; c++) pixels[i + c] = from[c + 1] + (to[c + 1] - from[c + 1]) * t;
  }
  return pixels;
}

/**
 * One billboarded, vertex-alpha mesh draws every effect sprite. Call `add` any time during a
 * frame and `draw` once after the camera has moved.
 */
export function createSprites(scene: Scene, camera: Camera, capacity = 420) {
  const mesh = new Mesh('effect sprites', scene);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.hasVertexAlpha = true;
  mesh.alphaIndex = 1000;
  const positions = new Float32Array(capacity * 12);
  const uvs = new Float32Array(capacity * 8);
  const colors = new Float32Array(capacity * 16).fill(1);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs, true);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors, true);
  mesh.setIndices(Array.from({ length: capacity }, (_, i) => {
    const v = i * 4;
    return [v, v + 1, v + 2, v, v + 2, v + 3];
  }).flat());

  const texture = new DynamicTexture('effect sprites', { width: COLUMNS * CELL, height: ROWS * CELL }, scene, false, Texture.NEAREST_SAMPLINGMODE);
  const image = new Image();
  image.crossOrigin = 'anonymous'; // As Babylon loads textures, so the pixels stay readable from another host.
  image.onload = () => {
    const context = texture.getContext() as CanvasRenderingContext2D;
    context.drawImage(image, 0, 0);
    const row = context.getImageData(0, 0, COLUMNS * CELL, CELL);
    mintRow(row.data);
    context.putImageData(row, 0, ATLAS_ROWS * CELL);
    texture.update(false);
  };
  image.src = atlasUrl;
  texture.hasAlpha = true;
  const material = new StandardMaterial('effect sprites', scene);
  material.diffuseTexture = texture;
  material.useAlphaFromDiffuseTexture = true;
  material.disableLighting = true;
  // Unlit: with lighting disabled only the emissive channel shows, so it carries the texture.
  material.emissiveTexture = texture;
  material.emissiveColor = Color3.White();
  material.diffuseColor = Color3.Black();
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  mesh.material = material;

  const queue = new Float32Array(capacity * STRIDE);
  let count = 0;
  // Half a texel keeps nearest sampling inside the cell.
  const pad = 0.5 / (COLUMNS * CELL);
  const rowPad = 0.5 / (ROWS * CELL);

  return {
    /** `size` is world units wide; `aspect` stretches the height; `roll` rotates in the screen plane. */
    add(frame: number, x: number, y: number, z: number, size: number, alpha = 1, roll = 0, aspect = 1) {
      if (count >= capacity || alpha <= 0.01 || size <= 0) return;
      queue.set([frame, x, y, z, size, alpha, roll, aspect], count++ * STRIDE);
    },
    /** Sprites still free this frame, so decorative effects can stand down before the batch fills. */
    free() {
      return capacity - count;
    },
    draw() {
      const view = camera.getViewMatrix(true).m;
      const rx = view[0], ry = view[4], rz = view[8];
      const ux = view[1], uy = view[5], uz = view[9];
      for (let i = 0; i < count; i++) {
        const [frame, x, y, z, size, alpha, roll, aspect] = queue.subarray(i * STRIDE, (i + 1) * STRIDE);
        const half = size / 2;
        const cos = Math.cos(roll) * half, sin = Math.sin(roll) * half;
        // Corner order: bottom-left, bottom-right, top-right, top-left.
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        const column = frame % COLUMNS, row = Math.floor(frame / COLUMNS);
        const u0 = column / COLUMNS + pad, u1 = (column + 1) / COLUMNS - pad;
        const v0 = row / ROWS + rowPad, v1 = (row + 1) / ROWS - rowPad;
        corners.forEach(([cx, cy], corner) => {
          const a = cx * cos - cy * aspect * sin;
          const b = cx * sin + cy * aspect * cos;
          const p = (i * 4 + corner) * 3;
          positions[p] = x + rx * a + ux * b;
          positions[p + 1] = y + ry * a + uy * b;
          positions[p + 2] = z + rz * a + uz * b;
          const t = (i * 4 + corner) * 2;
          uvs[t] = cx < 0 ? u0 : u1;
          uvs[t + 1] = cy < 0 ? v1 : v0;
          colors[(i * 4 + corner) * 4 + 3] = alpha;
        });
      }
      positions.fill(0, count * 12);
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
      mesh.updateVerticesData(VertexBuffer.UVKind, uvs);
      mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
      count = 0;
    },
  };
}

export type Sprites = ReturnType<typeof createSprites>;
