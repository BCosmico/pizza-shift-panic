import { createSky } from './city.ts';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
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

export function createAtmosphere(scene: Scene) {
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 47;
  const light = new HemisphericLight('sky light', new Vector3(-0.3, 0.9, -0.5), scene);
  const sky = createSky(scene, conditions.length);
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

    const outgoing = reducedMotion ? 0 : 1 - mix;
    const incoming = reducedMotion ? 0 : mix;
    const wet = (from.weather === 'rain' ? outgoing : 0) + (to.weather === 'rain' ? incoming : 0);
    const frost = (from.weather === 'snow' ? outgoing : 0) + (to.weather === 'snow' ? incoming : 0);
    return { night: from.illumination * (1 - mix) + to.illumination * mix, wet, frost };
  };
}
