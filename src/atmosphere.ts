import { createSky } from './city.ts';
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

function palette(sky: string, light: string, ground: string, intensity: number, visibility: number,
  illumination: number, weather?: 'rain' | 'snow') {
  return {
    sky: Color3.FromHexString(sky),
    light: Color3.FromHexString(light),
    ground: Color3.FromHexString(ground),
    intensity, visibility, illumination, weather,
  };
}

const night = palette('#121730', '#a6c2ff', '#57598c', 0.72, 145, 1);

// Each course keeps its condition until the next delivery.
const conditions = [
  palette('#85abc7', '#fff5de', '#8a8294', 1.12, 145, 0), // Daylight
  palette('#794479', '#d2a4ff', '#543b79', 0.86, 145, 0.79), // Dusk
  night,
  palette('#da9d8d', '#ffd6aa', '#827694', 1.04, 145, 0.32), // Dawn
  palette('#53677a', '#b7d0e7', '#646776', 0.88, 98, 0.7, 'rain'),
  palette('#aebdcb', '#e4efff', '#909caf', 1.05, 112, 0.24, 'snow'),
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
  const particles = Array.from({ length: rain ? 150 : 195 }, (_, i) => ({
    depth: (i * 43 % 197) / 197,
    x: (i * 73 % 197) / 197,
    height: (i * 97 % 197) / 197,
    size: (i * 29 % 197) / 197,
    fallSpeed: (i * 67 % 197) / 197,
  }));
  const snowOutline = Array.from({ length: 8 }, (_, i) => {
    const angle = i * Math.PI / 4;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const verticesPerParticle = rain ? 4 : 1 + snowOutline.length;
  const vertexCount = particles.length * verticesPerParticle;
  const positions = new Float32Array(vertexCount * 3);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setIndices(particles.flatMap((_, i) => {
    const vertex = i * verticesPerParticle;
    return rain ? [vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3]
      : snowOutline.flatMap((_, side) => [vertex, vertex + 1 + side,
        vertex + 1 + (side + 1) % snowOutline.length]);
  }));
  if (!rain) {
    // Interpolate from a bright center to transparent edges within each flake.
    const colors = new Float32Array(vertexCount * 4).fill(1);
    particles.forEach(({ size }, i) => {
      for (let vertex = 0; vertex < verticesPerParticle; vertex++) {
        colors[(i * verticesPerParticle + vertex) * 4 + 3] = vertex === 0 ? 0.45 + size * 0.55 : 0;
      }
    });
    mesh.hasVertexAlpha = true;
    mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  }

  const near = 3.5;
  const depthRange = 24;
  const wrap = (value: number) => value - Math.floor(value);
  return (amount: number, time: number, travel: number, speed: number) => {
    mesh.setEnabled(amount > 0);
    if (amount <= 0) return;
    material.alpha = amount * (rain ? 0.42 : 0.83);
    const gust = Math.sin(time * 0.66) * 0.95 + Math.sin(time * 1.53) * 0.3;
    particles.forEach((particle, i) => {
      // Move the volume toward the camera while keeping each particle's size in world units.
      const depth = wrap(particle.depth - travel / depthRange) * depthRange;
      const z = near + depth;
      const fallSpeed = rain ? 9 + 5 * particle.fallSpeed : 0.6 + 1.45 * particle.fallSpeed;
      const height = wrap(particle.height - time * fallSpeed / 18) * 18;
      const y = height - 9;
      const wind = rain ? time * 1.6
        : time * 0.55 + gust + Math.sin(time * (1.1 + particle.fallSpeed) + i) * 0.32;
      const widthPhase = wrap(particle.x + wind / 32) * 32;
      const x = widthPhase - 16;
      // Shrink at the volume edges so particles recycle without popping into view.
      const edge = clamp(Math.min(depth, depthRange - depth, height, 18 - height) / 2, 0, 1);
      const offset = i * verticesPerParticle * 3;
      if (rain) {
        const width = (0.011 + 0.015 * particle.size) * edge;
        const exposure = (0.025 + 0.018 * particle.size) * edge;
        const tailX = x - 1.6 * exposure;
        const tailY = y + fallSpeed * exposure;
        const tailZ = z + speed * exposure;
        positions.set([
          x - width, y, z, x + width, y, z,
          tailX + width, tailY, tailZ, tailX - width, tailY, tailZ,
        ], offset);
      } else {
        const sideFade = clamp(Math.min(widthPhase, 32 - widthPhase) / 2, 0, 1);
        const radius = (0.052 + 0.106 * particle.size ** 2) * edge * sideFade;
        const flutter = 0.8 + Math.sin(time * (2 + particle.fallSpeed * 2) + i) * 0.17;
        positions.set([x, y, z], offset);
        snowOutline.forEach(([dx, dy], point) => {
          const vertex = offset + (point + 1) * 3;
          positions[vertex] = x + dx * radius;
          positions[vertex + 1] = y + dy * radius * flutter;
          positions[vertex + 2] = z;
        });
      }
    });
    mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
  };
}

export function createAtmosphere(scene: Scene, camera: Camera) {
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 47;
  const light = new HemisphericLight('sky light', new Vector3(-0.3, 0.9, -0.5), scene);
  const sky = createSky(scene, conditions.length);
  const rain = precipitation(scene, camera, 'rain');
  const snow = precipitation(scene, camera, 'snow');
  let time = 0;
  let travel = 0;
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
      from = conditions[Math.floor((run.course.seed >>> 0) * conditions.length / 2 ** 32)];
      remaining = conditions.filter((condition) => condition !== from);
      to = drawCondition();
      time = 0;
      travel = 0;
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
    sky(conditions.indexOf(from), conditions.indexOf(to), mix);
    scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
    Color3.LerpToRef(from.light, to.light, mix, light.diffuse);
    Color3.LerpToRef(from.ground, to.ground, mix, light.groundColor);
    light.intensity = from.intensity + (to.intensity - from.intensity) * mix;
    scene.fogEnd = from.visibility + (to.visibility - from.visibility) * mix;

    time += delta;
    const speed = run.phase === 'run' || run.phase === 'delivery' ? run.speed : 0;
    travel += speed * delta;
    const outgoing = reducedMotion ? 0 : 1 - mix;
    const incoming = reducedMotion ? 0 : mix;
    const wet = (from.weather === 'rain' ? outgoing : 0) + (to.weather === 'rain' ? incoming : 0);
    const frost = (from.weather === 'snow' ? outgoing : 0) + (to.weather === 'snow' ? incoming : 0);
    rain(wet, time, travel, speed);
    snow(frost, time, travel, speed);
    return { night: from.illumination * (1 - mix) + to.illumination * mix, wet, frost };
  };
}
