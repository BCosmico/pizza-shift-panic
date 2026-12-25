import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import atlasUrl from './assets/effects.png';
import { FLAME_CELLS, flameCells } from './flames.ts';

/** First atlas cell of each 32 x 32 sprite group (8 columns x 8 rows, see art/effects). */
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
  superFlame: 48, // 6 frames: the flame in blue, for Super Turbo
  playerFlame: 56, // 6 frames: the player's turbo flame, recolored for the garage (flames.ts)
} as const;

const COLUMNS = 8;
const ROWS = 8;
const STRIDE = 8;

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

  const texture = new Texture(atlasUrl, scene, true, false, Texture.NEAREST_SAMPLINGMODE);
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

  // The player's flame is repainted on the pixels of this one atlas, so no design adds a texture. If they cannot be
  // read, the flame stays orange.
  const size = COLUMNS * 32;
  const firstTexel = Math.floor(FX.playerFlame / COLUMNS) * 32 * size + FX.playerFlame % COLUMNS * 32;
  const rowBytes = FLAME_CELLS.width * 4;
  let atlas: Uint8Array | undefined;
  let cells: Uint8Array | undefined;
  let dyed: RawTexture | undefined;
  let wanted = 'orange';
  let shown = 'orange';
  texture.onLoadObservable.addOnce(() => {
    void texture.readPixels()?.then(data => {
      atlas = new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice();
      cells = new Uint8Array(rowBytes * FLAME_CELLS.height);
      for (let row = 0; row < FLAME_CELLS.height; row++) {
        const at = (firstTexel + row * size) * 4;
        cells.set(atlas.subarray(at, at + rowBytes), row * rowBytes);
      }
      dye();
    }).catch(() => {});
  });
  function dye() {
    if (!atlas || !cells || wanted === shown) return;
    const tinted = flameCells(cells, wanted);
    for (let row = 0; row < FLAME_CELLS.height; row++) {
      atlas.set(tinted.subarray(row * rowBytes, (row + 1) * rowBytes), (firstTexel + row * size) * 4);
    }
    if (dyed) dyed.update(atlas);
    else {
      dyed = RawTexture.CreateRGBATexture(atlas, size, ROWS * 32, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
      dyed.hasAlpha = true;
      material.diffuseTexture = material.emissiveTexture = dyed;
    }
    shown = wanted;
  }

  const queue = new Float32Array(capacity * STRIDE);
  let count = 0;
  // Half a texel keeps nearest sampling inside the cell.
  const pad = 0.5 / (COLUMNS * 32);

  return {
    /** Recolors the player's flame cells, as soon as the atlas has loaded. */
    paintFlame(id: string) {
      wanted = id;
      dye();
    },
    /** The flame color in the atlas now. */
    get flame() { return shown; },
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
        // Smoke that looms large on screen would cover the road with big solid pixels, so it thins out up close.
        const depth = x * view[2] + y * view[6] + z * view[10] + view[14];
        const shown = frame >= FX.smoke && frame < FX.smoke + 6 ? alpha * Math.min(1, Math.max(0, (depth / size - 1.5) / 3)) : alpha;
        const cos = Math.cos(roll) * half, sin = Math.sin(roll) * half;
        // Corner order: bottom-left, bottom-right, top-right, top-left.
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        const column = frame % COLUMNS, row = Math.floor(frame / COLUMNS);
        const u0 = column / COLUMNS + pad, u1 = (column + 1) / COLUMNS - pad;
        const v0 = row / ROWS + pad, v1 = (row + 1) / ROWS - pad;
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
          colors[(i * 4 + corner) * 4 + 3] = shown;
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
