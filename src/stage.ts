export const DELIVERY_START = 940;
export const DELIVERY_END = 954;
export const DELIVERY_HALF_WIDTH = 1.35;
export const TRACK_END = 1000;
export const STEP = 1 / 60;
export const ALLEY_START = 357;
export const ALLEY_END = 520;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smooth(from: number, to: number, value: number) {
  const fraction = clamp((value - from) / (to - from), 0, 1);
  return fraction * fraction * (3 - 2 * fraction);
}

export function center(distance: number) {
  return 38 * smooth(70, 180, distance)
    - 82 * smooth(225, 390, distance)
    + 74 * smooth(460, 615, distance)
    - 55 * smooth(668, 805, distance)
    + 30 * smooth(859, 950, distance);
}

export function elevation(distance: number) {
  return 21 * smooth(72, 152, distance) - 35 * smooth(170, 274, distance)
    + 14 * smooth(290, 362, distance) + 17 * smooth(465, 565, distance)
    - 13 * smooth(630, 699, distance) + 18 * smooth(705, 790, distance)
    - 24 * smooth(818, 928, distance);
}

export function roadWidth(distance: number) {
  return 8 + 5 * (smooth(310, ALLEY_START, distance) - smooth(ALLEY_END, 558, distance))
    + 1.6 * (smooth(105, 130, distance) - smooth(173, 194, distance))
    - 1.25 * (smooth(618, 640, distance) - smooth(688, 706, distance))
    + 1.4 * (smooth(774, 800, distance) - smooth(867, 902, distance));
}

export function inAlley(distance: number, offset: number) {
  return distance >= ALLEY_START && distance <= ALLEY_END && offset > 8.3;
}

export interface Hazard {
  distance: number;
  offset: number;
  width: number;
  length: number;
  kind: 'van' | 'cart' | 'barrels' | 'taxi' | 'crates' | 'pedestrian';
  crossing?: number;
  crossingLead?: number;
  crossingDuration?: number;
  paint?: string;
}

export const hazards: readonly Hazard[] = [
  { distance: 72, offset: 0, width: 1.65, length: 1.25, kind: 'crates' },
  { distance: 95, offset: 4.1, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 129, offset: -3.2, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 149, offset: -9.8, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 19.6 },
  { distance: 176, offset: 4.6, width: 1.7, length: 1.1, kind: 'crates' },
  { distance: 207, offset: -11, width: 1.65, length: 2.9, kind: 'van', crossing: 22 },
  { distance: 235, offset: -4.5, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 267, offset: 2.9, width: 1.6, length: 1, kind: 'barrels' },
  { distance: 301, offset: -3.4, width: 1.8, length: 1.1, kind: 'crates' },
  { distance: 325, offset: -10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 20 },
  { distance: 350, offset: 1.4, width: 1.2, length: 1.8, kind: 'cart' },
  { distance: 389, offset: -2.9, width: 1.5, length: 2.6, kind: 'taxi' },
  { distance: 411, offset: 9.1, width: 0.85, length: 1, kind: 'barrels' },
  { distance: 449, offset: 12.35, width: 0.65, length: 1, kind: 'barrels' },
  { distance: 457, offset: 1, width: 1.55, length: 1.05, kind: 'crates' },
  { distance: 514, offset: -2.6, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 544, offset: 10, width: 1.1, length: 1.6, kind: 'cart', crossing: -20 },
  { distance: 573, offset: 10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: -20 },
  { distance: 622, offset: -3.7, width: 1.6, length: 2.8, kind: 'taxi' },
  { distance: 657, offset: 3.8, width: 1.8, length: 1.2, kind: 'crates' },
  { distance: 697, offset: 3, width: 1.55, length: 1.25, kind: 'barrels' },
  { distance: 721, offset: -10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 20 },
  { distance: 766, offset: -10, width: 1.6, length: 2.9, kind: 'van', crossing: 20 },
  { distance: 836, offset: -3, width: 1.6, length: 1.2, kind: 'barrels' },
  { distance: 866, offset: 4.5, width: 1.5, length: 2.6, kind: 'taxi' },
  { distance: 885, offset: 10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: -20 },
];

export interface Ramp {
  lip: number;
  offset: number;
  halfWidth: number;
  length: number;
  rise: number;
  kick: number;
  shortKick?: number;
  landing?: number;
}

export const ramps: readonly Ramp[] = [
  { lip: 54, offset: 0, halfWidth: 2.35, length: 9, rise: 1.5, kick: 11 },
  { lip: 158, offset: 3.5, halfWidth: 2.15, length: 11, rise: 2.4, kick: 14.5 },
  { lip: 262, offset: -3.8, halfWidth: 2.1, length: 10, rise: 1.65, kick: 12 },
  { lip: 383, offset: 10.1, halfWidth: 2.1, length: 12, rise: 2.8, kick: 16 },
  { lip: 437, offset: 1, halfWidth: 2.2, length: 10, rise: 1.75, kick: 12 },
  { lip: 608, offset: -3.7, halfWidth: 2.15, length: 11, rise: 2.1, kick: 14 },
  { lip: 745, offset: 0.7, halfWidth: 2.45, length: 13, rise: 3.2, kick: 17 },
];

const deliveryRamp: Ramp = {
  lip: 922, offset: 5.85, halfWidth: 1.05, length: 8, rise: 0.65, kick: 4.65, landing: DELIVERY_START + 4,
};
const rooftopRamp: Ramp = { lip: 831, offset: -6.05, halfWidth: 0.65, length: 8, rise: 2, kick: 15.3 };
const rooftop = {
  launch: ramps[6].lip,
  start: 780,
  descent: 850,
  end: 875,
  offset: -5.2,
  halfWidth: 1.65,
  height: 4.4,
  ramp: rooftopRamp,
};

const jumps = {
  pizza: ramps[4].lip,
  vans: ramps[5].lip,
  delivery: deliveryRamp,
};
const vanRamp = { ...ramps[5], shortKick: 7 };
const vans = [
  { distance: 623, offset: 7.5, width: 1.65, length: 2.9, kind: 'van', crossing: -14.5,
    crossingLead: 52, crossingDuration: 0.78, paint: '#f97756' },
  { distance: 647, offset: -8, width: 1.65, length: 2.9, kind: 'van', crossing: 15,
    crossingLead: 52, crossingDuration: 0.78, paint: '#4fe5cc' },
] satisfies readonly Hazard[];

function withVanPair(courseHazards: readonly Hazard[], side: number) {
  return courseHazards.flatMap((hazard, index) => hazards[index].distance === 622
    ? vans.map((van) => ({ ...van, offset: van.offset * side, crossing: van.crossing * side }))
    : [hazard]);
}

export function rooftopHeight(distance: number, roof: typeof rooftop) {
  return roof.height * clamp((roof.end - distance) / (roof.end - roof.descent), 0, 1);
}

export function rampSurface(distance: number, offset: number, courseRamps = ramps) {
  const ramp = courseRamps.find(({ lip, halfWidth, length, offset: lane }) =>
    distance >= lip - length && distance < lip && Math.abs(offset - lane) <= halfWidth);
  return ramp ? ramp.rise * (distance - (ramp.lip - ramp.length)) / ramp.length : 0;
}

export const pads = [
  { distance: 289, offset: -4, width: 2.2 },
  { distance: 374, offset: 10.6, width: 1.8 },
  { distance: 495, offset: 10.6, width: 1.8 },
  { distance: 587, offset: 4, width: 2 },
  { distance: 735, offset: -4, width: 2 },
];

export function hazardOffset(hazard: Hazard, age: number) {
  return hazard.offset + (hazard.crossing ?? 0) * crossingProgress(hazard, age);
}

export function crossingProgress(hazard: Hazard, age: number) {
  if (hazard.crossingDuration !== undefined) return clamp(age / hazard.crossingDuration, 0, 1);
  return hazard.kind === 'pedestrian' ? clamp((age - 0.35) / 4.2, 0, 1) : clamp((age - 0.7) / 2.6, 0, 1);
}

export function makeCourse(section: number) {
  const deliveryOffset = section % 2 === 0 ? 4 : -4;
  if (section === 0) return {
    section, center, elevation, hazards: withVanPair(hazards, 1),
    ramps: [...ramps.slice(0, 5), vanRamp, ramps[6], deliveryRamp], pads, deliveryOffset, rooftop, jumps,
  };

  let seed = Math.imul(section, 0x9e3779b1);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  // Keep the approaches flat and clear. Vary the bends and positions within their existing road sections.
  const bends = [38, -82, 74, -55].map((turn) => turn * (0.72 + random() * 0.52));
  const slope = 0.72 + random() * 0.34;
  const rollers = (random() - 0.5) * 13;
  const lane = (distance: number, offset: number) => {
    const side = offset > 8 ? 1 : random() < 0.5 ? -1 : 1;
    return clamp(offset * side + (random() - 0.5) * 2, -roadWidth(distance) + 1.5, roadWidth(distance) - 1.5);
  };
  const side = Math.sign(deliveryOffset);
  const delivery = { ...deliveryRamp, offset: deliveryRamp.offset * side };
  return {
    section,
    deliveryOffset,
    center: (distance: number) => bends[0] * smooth(70, 180, distance)
      + bends[1] * smooth(225, 390, distance) + bends[2] * smooth(460, 615, distance)
      + bends[3] * smooth(668, 805, distance) + 30 * smooth(859, 950, distance),
    elevation: (distance: number) => slope * elevation(distance)
      + rollers * (smooth(362, 425, distance) - smooth(531, 584, distance))
      - rollers * (smooth(688, 745, distance) - smooth(841, 902, distance)),
    hazards: withVanPair(hazards.map((hazard) => {
      const distance = hazard.distance + (random() - 0.5) * 16;
      if (hazard.crossing) {
        const side = random() < 0.5 ? -1 : 1;
        return { ...hazard, distance, offset: side * hazard.offset, crossing: side * hazard.crossing };
      }
      return { ...hazard, distance, offset: lane(distance, hazard.offset) };
    }), side),
    ramps: [...ramps.map((ramp, index) => {
      const lip = ramp.lip + (random() - 0.5) * 10;
      const offset = index === 0 ? 0 : lane(lip, ramp.offset);
      if (ramp.lip === jumps.pizza || ramp.lip === rooftop.launch) return { ...ramp, offset: ramp.offset * side };
      if (ramp.lip === jumps.vans) return { ...vanRamp, offset: vanRamp.offset * side };
      return { ...ramp, lip, offset };
    }), delivery],
    pads: pads.map((pad) => {
      const offset = lane(pad.distance, pad.offset);
      // Keep the approach to the split ramp clear of an automatic speed boost.
      return { ...pad, offset: pad.distance === 587 ? Math.abs(pad.offset) * side : offset };
    }),
    rooftop: { ...rooftop, offset: rooftop.offset * side, ramp: { ...rooftop.ramp, offset: rooftop.ramp.offset * side } },
    jumps: { ...jumps, delivery },
  };
}

export type Course = ReturnType<typeof makeCourse>;
