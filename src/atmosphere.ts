import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Scene } from '@babylonjs/core/scene.js';
import { DELIVERY_CUT } from './game.ts';
import type { Run } from './game.ts';
import { clamp } from './stage.ts';

function palette(sky: string, light: string, ground: string, intensity: number, visibility = 145,
  weather?: 'rain' | 'snow') {
  return {
    sky: Color3.FromHexString(sky),
    light: Color3.FromHexString(light),
    ground: Color3.FromHexString(ground),
    intensity, visibility, weather,
  };
}

// Each course keeps its condition until the next delivery.
const conditions = [
  palette('#85abc7', '#fff5de', '#8a8294', 1.12), // Daylight
  palette('#864865', '#ffc49e', '#6b527a', 0.98), // Dusk
  palette('#121730', '#a6c2ff', '#57598c', 0.72), // Night
  palette('#da9d8d', '#ffd6aa', '#827694', 1.04), // Dawn
  palette('#53677a', '#b7d0e7', '#646776', 0.88, 98, 'rain'),
  palette('#aebdcb', '#e4efff', '#909caf', 1.05, 112, 'snow'),
];

function precipitation(scene: Scene, camera: Camera, kind: 'rain' | 'snow') {
  const rain = kind === 'rain';
  const material = new StandardMaterial(kind, scene);
  material.disableLighting = true;
  material.backFaceCulling = false;
  material.emissiveColor = Color3.FromHexString(rain ? '#b7d9f4' : '#f5fbff');
  const mesh = new Mesh(kind, scene);
  mesh.parent = camera;
  mesh.setEnabled(false);
  mesh.isPickable = false;
  mesh.applyFog = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.material = material;
  const particles = Array.from({ length: 60 }, (_, i) => ({
    depth: 2.3 + (i * 43 % 61) / 61 * 6,
    x: (i * 37 % 61) / 61 - 0.5,
    y: (i * 19 % 61) / 61,
  }));
  const positions = new Float32Array(particles.length * 12);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setIndices(particles.flatMap((_, i) => {
    const vertex = i * 4;
    return [vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3];
  }));

  return (amount: number, time: number) => {
    mesh.setEnabled(amount > 0);
    if (amount <= 0) return;
    material.alpha = amount * (rain ? 0.48 : 0.82);
    particles.forEach(({ depth, x, y }, i) => {
      const fall = (y + time * (rain ? 1.7 : 0.24)) % 1;
      const drift = rain ? (0.5 - fall) * 0.28 : Math.sin(time * 1.3 + y * 18) * 0.085;
      const centerX = (x * 2.8 + drift) * depth;
      const centerY = (0.65 - fall * 1.3) * depth;
      const halfWidth = depth * (rain ? 0.004 : 0.009);
      const halfHeight = depth * (rain ? 0.055 : 0.009);
      const lean = rain ? halfHeight * 0.22 : 0;
      positions.set([
        centerX - halfWidth + lean, centerY + halfHeight, depth,
        centerX + halfWidth + lean, centerY + halfHeight, depth,
        centerX + halfWidth - lean, centerY - halfHeight, depth,
        centerX - halfWidth - lean, centerY - halfHeight, depth,
      ], i * 12);
    });
    mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
  };
}

export function createAtmosphere(scene: Scene, camera: Camera) {
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 47;
  const light = new HemisphericLight('sky light', new Vector3(-0.3, 0.9, -0.5), scene);
  const rain = precipitation(scene, camera, 'rain');
  const snow = precipitation(scene, camera, 'snow');
  let time = 0;
  let activeRun: Run | undefined;
  let section = 0;
  let from = conditions[0];
  let to = from;
  let remaining = conditions.slice(1);

  function drawCondition() {
    if (remaining.length === 0) {
      // Refill with the last condition at the end and exclude it from this draw.
      remaining = conditions.filter((condition) => condition !== from);
      remaining.push(from);
      return remaining.splice(Math.floor(Math.random() * (remaining.length - 1)), 1)[0];
    }
    return remaining.splice(Math.floor(Math.random() * remaining.length), 1)[0];
  }

  return (run: Run, delta: number, reducedMotion: boolean) => {
    if (run !== activeRun) {
      activeRun = run;
      section = 0;
      from = conditions[0];
      remaining = conditions.slice(1);
      to = drawCondition();
      time = 0;
    }
    while (section < run.section) {
      section++;
      from = to;
      to = drawCondition();
    }
    // Keep the new condition through the connector until section catches up.
    const progress = run.deliveries === run.section ? 0
      : run.phase === 'delivery' ? clamp(run.deliveryTime / DELIVERY_CUT, 0, 1) : 1;
    const mix = progress * progress * (3 - 2 * progress);
    Color3.LerpToRef(from.sky, to.sky, mix, scene.fogColor);
    scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
    Color3.LerpToRef(from.light, to.light, mix, light.diffuse);
    Color3.LerpToRef(from.ground, to.ground, mix, light.groundColor);
    light.intensity = from.intensity + (to.intensity - from.intensity) * mix;
    scene.fogEnd = from.visibility + (to.visibility - from.visibility) * mix;

    time += delta;
    const outgoing = reducedMotion ? 0 : 1 - mix;
    const incoming = reducedMotion ? 0 : mix;
    rain((from.weather === 'rain' ? outgoing : 0) + (to.weather === 'rain' ? incoming : 0), time);
    snow((from.weather === 'snow' ? outgoing : 0) + (to.weather === 'snow' ? incoming : 0), time);
  };
}
